import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { deleteCollectionRecord, idAdminKey, mergeAdminCollection, normalizeAdminOverrides, setCollectionRecord } from '../src/admin-data.js'

const ISSUER = 'https://arcpol.com'
const RESOURCE = 'https://arcpol.com/mcp'
const RESOURCE_METADATA = `${ISSUER}/.well-known/oauth-protected-resource/mcp`
const SCOPES = ['arcpol:read', 'arcpol:write', 'arcpol:media:write']
const ACCESS_TTL_MS = 15 * 60 * 1000
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000
const MAX_BODY_BYTES = 18 * 1024 * 1024
const loginTickets = new Map()
const loginFailures = new Map()
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const ALLOWED_ORIGINS = new Set(['https://arcpol.com', 'https://chatgpt.com', 'https://chat.openai.com'])
const PROTOCOL_VERSIONS = new Set(['2026-07-28', '2025-11-25', '2025-06-18', '2024-11-05'])

function hash(value) { return crypto.createHash('sha256').update(value).digest('hex') }
function randomToken(bytes = 32) { return crypto.randomBytes(bytes).toString('base64url') }
function sendJson(response, status, value, headers = {}) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  for (const [name, value] of Object.entries(headers)) response.setHeader(name, value)
  response.end(JSON.stringify(value))
}
function sendText(response, status, value, type = 'text/plain; charset=utf-8') {
  response.statusCode = status
  response.setHeader('Content-Type', type)
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.end(value)
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
}
async function readForm(request, maxBytes = 16 * 1024) {
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    bytes += chunk.length
    if (bytes > maxBytes) throw Object.assign(new Error('درخواست بیش از اندازه بزرگ است.'), { status: 413 })
    chunks.push(chunk)
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}
function parseTokenScopes(scope) { return new Set(String(scope || '').split(/\s+/).filter(Boolean)) }
function safeRedirectUri(value) {
  try {
    const url = new URL(value)
    if (url.username || url.password || url.hash) return false
    if (url.protocol === 'https:') return true
    return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname) && Boolean(url.port)
  } catch { return false }
}
function appendQuery(uri, values) {
  const url = new URL(uri)
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
  return url.toString()
}
function parseMcpBody(text) {
  try { return JSON.parse(text) } catch { return null }
}

export function createArcpolMcpGateway({ projectRoot, database, validateAdminLogin, callAdminApi }) {
  const tools = [
    {
      name: 'arcpol_overview',
      description: 'خلاصهٔ وضعیت پنل، مقاله‌ها، پروژه‌ها، صفحات و رسانه‌های آرک‌پول را می‌دهد.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_admin_routes',
      description: 'فهرست بخش‌ها و مسیرهای پنل را می‌دهد تا ابزار arcpol_admin_request را برای هر کار موجود در پنل به کار ببرید.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_articles_list',
      description: 'مقاله‌های فعلی و پیش‌نویس‌های پنل را همراه متن و تصویرشان می‌خواند.',
      inputSchema: { type: 'object', properties: { query: { type: 'string', maxLength: 200 }, limit: { type: 'integer', minimum: 1, maximum: 200 } }, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_article_save',
      description: 'مقاله را می‌سازد یا ویرایش می‌کند. انتشار فوری است مگر status را draft بگذارید. متن غنی و تصویر از مسیر عمومی سایت پذیرفته می‌شود.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: ['integer', 'string'] },
          status: { type: 'string', enum: ['published', 'draft'] },
          article: { type: 'object', properties: { title: { type: 'string', minLength: 1, maxLength: 240 }, author: { type: 'string' }, date: { type: 'string' }, excerpt: { type: 'string', maxLength: 4000 }, path: { type: 'string' }, image: { type: 'string' }, type: { type: 'string' } }, required: ['title'], additionalProperties: true },
          details: { type: 'object', description: 'جزئیات مقاله، مانند contentHtml یا paragraphs و فایل‌ها.', additionalProperties: true },
        },
        required: ['article'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_article_delete',
      description: 'مقاله را از سایت حذف و تغییر را فوراً منتشر می‌کند. شناسهٔ مقاله لازم است.',
      inputSchema: { type: 'object', properties: { id: { type: ['integer', 'string'] } }, required: ['id'], additionalProperties: false },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    {
      name: 'arcpol_admin_request',
      description: 'یکی از APIهای موجود پنل آرک‌پول را اجرا می‌کند. مسیر باید با /api/admin/ شروع شود. GET برای خواندن، PUT برای ذخیره، POST برای ساخت/عملیات، و DELETE برای حذف است. ساختار داده و اعتبارسنجی همان پنل اعمال می‌شود. از arcpol_admin_routes برای مسیرها استفاده کنید.',
      inputSchema: {
        type: 'object',
        properties: {
          method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'DELETE'] },
          path: { type: 'string', minLength: 12, maxLength: 2048 },
          body: { oneOf: [{ type: 'object' }, { type: 'array' }, { type: 'string' }], description: 'بدنهٔ JSON برای POST یا PUT؛ برای GET و DELETE خالی بگذارید.' },
        },
        required: ['method', 'path'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    {
      name: 'arcpol_generate_image',
      description: 'با OpenAI تصویری می‌سازد و آن را در کتابخانهٔ رسانهٔ آرک‌پول ذخیره می‌کند. سپس مسیر عمومی تصویر را برمی‌گرداند. کلید API باید روی سرور تنظیم شده باشد.',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: { type: 'string', minLength: 5, maxLength: 12000 },
          size: { type: 'string', enum: ['1024x1024', '1536x1024', '1024x1536'] },
          quality: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
        required: ['prompt'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    {
      name: 'arcpol_edit_image',
      description: 'یک تصویر موجود از مسیر عمومی سایت را با OpenAI ویرایش می‌کند و نسخهٔ جدید را در کتابخانهٔ رسانه ذخیره می‌کند. برای انتخاب تصویر از arcpol_admin_request با GET روی /api/admin/media استفاده کنید.',
      inputSchema: {
        type: 'object',
        properties: {
          source_path: { type: 'string', minLength: 2, maxLength: 500 },
          prompt: { type: 'string', minLength: 5, maxLength: 12000 },
          size: { type: 'string', enum: ['1024x1024', '1536x1024', '1024x1536'] },
          quality: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
        required: ['source_path', 'prompt'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
  ]

  function routeCatalog() {
    return {
      content: [
        { section: 'پنل و دادهٔ پایه', routes: ['GET /api/admin/status', 'GET /api/admin/documents', 'GET|PUT /api/admin/content', 'POST /api/admin/restore-last'] },
        { section: 'مقاله، پروژه و صفحه', routes: ['GET /api/admin/documents برای دادهٔ اصلی، جزئیات مقاله، پروژه و تنظیمات', 'GET|PUT /api/admin/content برای ثبت مقاله، پروژه، متن سایت، صفحه‌های مستقل و SEO overrides'] },
        { section: 'تصویر و رسانه', routes: ['GET /api/admin/media', 'POST /api/admin/upload', 'POST /api/admin/private-media/upload', 'POST /api/admin/private-media/replace', 'POST /api/admin/private-media/restore', 'POST /api/admin/private-media/restore-last', 'DELETE /api/admin/private-media/:name'] },
        { section: 'سئو و کارهای محتوا', routes: ['GET|PUT /api/admin/seo/workspace', 'GET /api/admin/seo/health', 'POST /api/admin/seo/publish', 'GET|PUT /api/admin/notes', 'GET|PUT /api/admin/forging-tariff'] },
        { section: 'تلگرام و تعامل‌ها', routes: ['GET /api/admin/telegram-inbox', 'POST /api/admin/telegram-inbox/link', 'GET|PUT /api/admin/feedback', 'GET|PUT /api/admin/contact-requests'] },
        { section: 'عملیات و سرویس‌های متصل', routes: ['GET /api/admin/operations', 'GET|PUT /api/admin/sms/settings', 'GET /api/admin/sms/account', 'POST /api/admin/sms/test', '/api/admin/google/* طبق مسیرهای فعال پنل'] },
      ],
      note: 'برای هر مسیر از arcpol_admin_request استفاده کنید. APIهای ورود پنل از این ابزار در دسترس نیستند؛ OAuth خودش ورود را انجام می‌دهد.',
    }
  }

  function hasScope(granted, needed) { return granted.has(needed) }
  function requiredAdminScope(method, pathname) {
    if (method === 'GET') return 'arcpol:read'
    return /(?:^|\/)(?:media|private-media|upload)(?:\/|$)/.test(pathname) ? 'arcpol:media:write' : 'arcpol:write'
  }
  function bearerChallenge(scope = 'arcpol:read') {
    return `Bearer resource_metadata="${RESOURCE_METADATA}", scope="${scope}"`
  }
  async function authenticateMcp(request, response) {
    const authorization = String(request.headers.authorization || '')
    const match = authorization.match(/^Bearer ([A-Za-z0-9_-]{32,100})$/)
    if (!match) {
      sendJson(response, 401, { error: 'unauthorized' }, { 'WWW-Authenticate': bearerChallenge() })
      return null
    }
    const record = await database.getMcpToken(hash(match[1]))
    if (!record || record.tokenType !== 'access' || record.resource !== RESOURCE) {
      sendJson(response, 401, { error: 'invalid_token' }, { 'WWW-Authenticate': bearerChallenge() })
      return null
    }
    return { clientId: record.clientId, scopes: parseTokenScopes(record.scope) }
  }

  function validMcpOrigin(request) {
    const origin = request.headers.origin
    if (!origin) return true
    try {
      const parsed = new URL(origin)
      return ALLOWED_ORIGINS.has(parsed.origin)
        || (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname))
    } catch { return false }
  }

  async function readMcpRequest(request) {
    const chunks = []
    let bytes = 0
    for await (const chunk of request) {
      bytes += chunk.length
      if (bytes > MAX_BODY_BYTES) throw Object.assign(new Error('درخواست MCP بیش از اندازه بزرگ است.'), { status: 413 })
      chunks.push(chunk)
    }
    const value = parseMcpBody(Buffer.concat(chunks).toString('utf8'))
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Object.assign(new Error('درخواست JSON-RPC معتبر نیست.'), { status: 400 })
    return value
  }

  async function generateImage(input, sourceImage) {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new Error('کلید OpenAI API روی سرور تنظیم نشده است. آن را در /etc/arcpol/mcp.env با نام OPENAI_API_KEY ثبت کنید.')
    const model = 'gpt-image-2.6-flare'
    const options = { model, prompt: input.prompt, size: input.size || '1536x1024', quality: input.quality || 'medium', output_format: 'png', safety_identifier: hash('arcpol-mcp-owner') }
    let endpoint = 'https://api.openai.com/v1/images/generations'
    let requestBody = JSON.stringify(options)
    const headers = { Authorization: `Bearer ${apiKey}` }
    if (sourceImage) {
      endpoint = 'https://api.openai.com/v1/images/edits'
      const form = new FormData()
      for (const [key, value] of Object.entries(options)) form.append(key, value)
      form.append('image', new Blob([sourceImage.bytes], { type: sourceImage.mime }), sourceImage.name)
      requestBody = form
    } else headers['Content-Type'] = 'application/json'
    const response = await fetch(endpoint, { method: 'POST', headers, body: requestBody, signal: AbortSignal.timeout(180000) })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(`OpenAI تصویر را نساخت: ${String(result.error?.message || response.statusText).slice(0, 500)}`)
    const encoded = result.data?.[0]?.b64_json
    if (typeof encoded !== 'string') throw new Error('پاسخ OpenAI تصویر قابل‌ذخیره نداشت.')
    const webp = await sharp(Buffer.from(encoded, 'base64')).webp({ quality: 86 }).toBuffer()
    const uploaded = await callAdminApi('/api/admin/upload', 'POST', { type: 'image/webp', data: webp.toString('base64') })
    if (uploaded.status < 200 || uploaded.status >= 300) throw new Error(uploaded.body?.error || 'ذخیرهٔ تصویر در کتابخانهٔ سایت انجام نشد.')
    return { path: uploaded.body.path, model, bytes: webp.length }
  }

  async function handleTool(name, input, auth) {
    if (name === 'arcpol_admin_routes') return routeCatalog()
    if (name === 'arcpol_articles_list' || name === 'arcpol_article_save' || name === 'arcpol_article_delete') {
      const read = await callAdminApi('/api/admin/documents', 'GET')
      if (read.status < 200 || read.status >= 300) throw new Error(read.body?.error || 'مقاله‌ها خوانده نشدند.')
      const docs = read.body
      const overrides = normalizeAdminOverrides(docs.adminOverrides)
      const base = Array.isArray(docs.siteData?.articles) ? docs.siteData.articles : []
      const baseDetails = Array.isArray(docs.articleDetails) ? docs.articleDetails : []
      const articles = mergeAdminCollection(base, overrides.articles, idAdminKey)
      const details = mergeAdminCollection(baseDetails, overrides.articleDetails, idAdminKey)
      const save = async (next) => {
        const result = await callAdminApi('/api/admin/content', 'PUT', next)
        if (result.status < 200 || result.status >= 300) throw new Error(result.body?.error || 'ذخیره یا انتشار مقاله انجام نشد.')
        return result.body
      }
      if (name === 'arcpol_articles_list') {
        const query = String(input.query || '').trim().toLocaleLowerCase('fa-IR')
        const limit = Math.max(1, Math.min(200, Number.isInteger(input.limit) ? input.limit : 100))
        const found = articles.filter((record) => !query || `${record.title || ''} ${record.excerpt || ''} ${record.author || ''}`.toLocaleLowerCase('fa-IR').includes(query))
        return { total: found.length, truncated: found.length > limit, articles: found.slice(0, limit).map((record) => ({ ...record, details: details.find((item) => String(item.id) === String(record.id)) || null })) }
      }
      if (name === 'arcpol_article_save') {
        const requestedId = input.id ?? input.article.id
        const id = requestedId === undefined ? Math.max(0, ...articles.map((record) => Number(record.id) || 0)) + 1 : Number(requestedId)
        if (!Number.isSafeInteger(id) || id < 1) throw new Error('شناسهٔ مقاله معتبر نیست.')
        const baseRecord = base.find((record) => String(record.id) === String(id)) || null
        const current = articles.find((record) => String(record.id) === String(id)) || null
        if (requestedId !== undefined && !current) throw new Error('مقاله‌ای با این شناسه پیدا نشد.')
        const record = {
          ...(current || { id, type: 'مقاله', author: '', date: new Date().toISOString().slice(0, 10), excerpt: '', path: '', image: '' }),
          ...input.article,
          id,
          adminStatus: input.status || 'published',
        }
        const baseDetail = baseDetails.find((item) => String(item.id) === String(id)) || null
        const currentDetail = details.find((item) => String(item.id) === String(id)) || null
        const detail = { ...(currentDetail || { id, paragraphs: [], files: [] }), ...(input.details || {}), id }
        const next = structuredClone(overrides)
        next.articles = setCollectionRecord(next.articles, String(id), baseRecord || record, record, !baseRecord)
        next.articleDetails = setCollectionRecord(next.articleDetails, String(id), baseDetail || detail, detail, !baseDetail)
        await save(next)
        return { id, title: record.title, status: record.adminStatus, url: `/articles/${id}`, published: record.adminStatus === 'published' }
      }
      const id = String(input.id)
      const record = articles.find((item) => String(item.id) === id)
      if (!record) throw new Error('مقاله‌ای با این شناسه پیدا نشد.')
      const next = structuredClone(overrides)
      next.articles = deleteCollectionRecord(next.articles, record, id)
      const detail = details.find((item) => String(item.id) === id)
      if (detail) next.articleDetails = deleteCollectionRecord(next.articleDetails, detail, id)
      await save(next)
      return { id, deleted: true }
    }
    if (name === 'arcpol_overview') {
      const result = await callAdminApi('/api/admin/documents', 'GET')
      if (result.status < 200 || result.status >= 300) throw new Error(result.body?.error || 'دادهٔ پنل خوانده نشد.')
      const docs = result.body
      const overrides = docs.adminOverrides || {}
      return {
        storage: (await callAdminApi('/api/admin/status', 'GET')).body,
        baseArticles: docs.siteData?.articles?.length || 0,
        editedArticles: Object.keys(overrides.articles?.patches || {}).length,
        addedArticles: overrides.articles?.added?.length || 0,
        projects: docs.siteData?.projects?.length || 0,
        editedProjects: Object.keys(overrides.projects?.patches || {}).length,
        addedProjects: overrides.projects?.added?.length || 0,
        customPages: overrides.customPages?.length || 0,
      }
    }
    if (name === 'arcpol_admin_request') {
      const method = String(input.method || '').toUpperCase()
      if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) throw new Error('روش درخواست معتبر نیست.')
      let parsed
      try { parsed = new URL(String(input.path || ''), 'https://arcpol.com') } catch { throw new Error('مسیر پنل معتبر نیست.') }
      if (parsed.origin !== ISSUER || !parsed.pathname.startsWith('/api/admin/') || /^\/api\/admin\/(?:login|logout|session)(?:\/|$)/.test(parsed.pathname)) {
        throw new Error('این ابزار فقط مسیرهای مدیریت پنل را می‌پذیرد؛ مسیر ورود OAuth جداگانه است.')
      }
      const needed = requiredAdminScope(method, parsed.pathname)
      if (!hasScope(auth.scopes, needed)) throw Object.assign(new Error(`این عملیات به دامنهٔ ${needed} نیاز دارد.`), { status: 403, scope: needed })
      const route = `${parsed.pathname}${parsed.search}`
      const result = await callAdminApi(route, method, input.body)
      if (result.status < 200 || result.status >= 300) throw Object.assign(new Error(result.body?.error || `درخواست پنل با کد ${result.status} انجام نشد.`), { status: result.status })
      return result.body
    }
    if (name === 'arcpol_generate_image') {
      if (!hasScope(auth.scopes, 'arcpol:media:write')) throw Object.assign(new Error('این عملیات به دامنهٔ arcpol:media:write نیاز دارد.'), { status: 403 })
      return generateImage(input)
    }
    if (name === 'arcpol_edit_image') {
      if (!hasScope(auth.scopes, 'arcpol:media:write')) throw Object.assign(new Error('این عملیات به دامنهٔ arcpol:media:write نیاز دارد.'), { status: 403 })
      const source = String(input.source_path || '')
      const relativePath = source.replace(/^\/+/, '')
      const file = path.resolve(projectRoot, 'public', relativePath)
      const publicRoot = path.resolve(projectRoot, 'public')
      if (!file.startsWith(`${publicRoot}${path.sep}`) || /(?:^|\/)(?:\.local-data|private|tmp)(?:\/|$)/i.test(relativePath)) throw new Error('تصویر باید از رسانهٔ عمومی سایت انتخاب شود.')
      const extension = path.extname(file).toLowerCase()
      const mime = ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif' })[extension]
      if (!mime) throw new Error('نوع تصویر برای ویرایش پشتیبانی نمی‌شود.')
      const bytes = await fs.readFile(file)
      if (!bytes.length || bytes.length > 12 * 1024 * 1024) throw new Error('تصویر باید حداکثر ۱۲ مگابایت باشد.')
      return generateImage(input, { bytes, mime, name: path.basename(file) })
    }
    throw new Error(`ابزار ناشناخته است: ${name}`)
  }

  async function handleMcp(request, response) {
    if (!validMcpOrigin(request)) return sendJson(response, 403, { error: 'origin_not_allowed' })
    if (request.method !== 'POST') {
      response.statusCode = 405
      response.setHeader('Allow', 'POST')
      return response.end()
    }
    const auth = await authenticateMcp(request, response)
    if (!auth) return
    let message
    try { message = await readMcpRequest(request) } catch (error) { return sendJson(response, error.status || 400, { error: 'invalid_request', message: error.message }) }
    const requestVersion = String(request.headers['mcp-protocol-version'] || '')
    if (requestVersion && !PROTOCOL_VERSIONS.has(requestVersion)) return sendJson(response, 400, { error: 'unsupported_protocol_version' })
    const requestedVersion = message.method === 'initialize' ? String(message.params?.protocolVersion || '') : requestVersion
    const protocolVersion = PROTOCOL_VERSIONS.has(requestedVersion) ? requestedVersion : '2025-11-25'
    response.setHeader('MCP-Protocol-Version', protocolVersion)
    const id = message.id
    const method = message.method
    if (typeof method !== 'string') return sendJson(response, 400, { jsonrpc: '2.0', id: id ?? null, error: { code: -32600, message: 'درخواست JSON-RPC نامعتبر است.' } })
    if (method.startsWith('notifications/')) {
      response.statusCode = 202
      return response.end()
    }
    const respond = (result) => sendJson(response, 200, { jsonrpc: '2.0', id, result })
    try {
      if (method === 'initialize') {
        return respond({ protocolVersion: message.params?.protocolVersion || '2025-11-25', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'arcpol', version: '2.0.0' }, instructions: 'برای خواندن وضعیت arcpol_overview و arcpol_admin_routes را شروع کنید. ابزار arcpol_admin_request از API اعتبارسنجی‌شدهٔ پنل استفاده می‌کند. انتشار تغییرات همان لحظه انجام می‌شود. ساخت و ویرایش تصویر با arcpol_generate_image و arcpol_edit_image انجام می‌شود.' })
      }
      if (method === 'ping') return respond({})
      if (method === 'tools/list') return respond({ tools })
      if (method === 'tools/call') {
        const name = message.params?.name
        const input = message.params?.arguments || {}
        const tool = tools.find((item) => item.name === name)
        if (!tool) return respond({ isError: true, content: [{ type: 'text', text: `ابزار ناشناخته است: ${String(name)}` }] })
        const requestPath = (() => { try { return new URL(String(input.path || ''), ISSUER).pathname } catch { return '' } })()
        const needed = name === 'arcpol_admin_routes' || name === 'arcpol_overview' ? 'arcpol:read' : name === 'arcpol_admin_request' ? requiredAdminScope(String(input.method || '').toUpperCase(), requestPath) : name.includes('image') ? 'arcpol:media:write' : 'arcpol:write'
        if (!hasScope(auth.scopes, needed)) return sendJson(response, 403, { error: 'insufficient_scope', scope: needed }, { 'WWW-Authenticate': bearerChallenge(needed) })
        try {
          const value = await handleTool(name, input, auth)
          return respond({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] })
        } catch (error) {
          if (error.status === 403 && error.scope) return sendJson(response, 403, { error: 'insufficient_scope', scope: error.scope }, { 'WWW-Authenticate': bearerChallenge(error.scope) })
          return respond({ isError: true, content: [{ type: 'text', text: error.message || 'عملیات انجام نشد.' }] })
        }
      }
      return sendJson(response, 200, { jsonrpc: '2.0', id, error: { code: -32601, message: `روش پشتیبانی نمی‌شود: ${method}` } })
    } catch (error) {
      return sendJson(response, 200, { jsonrpc: '2.0', id, error: { code: -32603, message: error.message || 'خطای داخلی MCP.' } })
    }
  }

  async function authorizationMetadata(request, response) {
    return sendJson(response, 200, {
      issuer: ISSUER,
      authorization_response_iss_parameter_supported: true,
      authorization_endpoint: `${ISSUER}/oauth/authorize`,
      token_endpoint: `${ISSUER}/oauth/token`,
      registration_endpoint: `${ISSUER}/oauth/register`,
      revocation_endpoint: `${ISSUER}/oauth/revoke`,
      token_endpoint_auth_methods_supported: ['none'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      response_types_supported: ['code'],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: SCOPES,
    })
  }
  async function protectedResourceMetadata(request, response) {
    return sendJson(response, 200, { resource: RESOURCE, authorization_servers: [ISSUER], scopes_supported: SCOPES, resource_documentation: `${ISSUER}/admin/` })
  }

  function oauthError(response, status, error, description) { return sendJson(response, status, { error, error_description: description }) }
  function requestIsMcpOrigin(request) {
    if (!request.headers.origin) return true
    try { return new URL(request.headers.origin).origin === ISSUER } catch { return false }
  }
  function authorizationErrorRedirect(response, redirectUri, state, error) {
    return redirect(response, appendQuery(redirectUri, { error, state, iss: ISSUER }))
  }
  function redirect(response, location) {
    response.statusCode = 303
    response.setHeader('Location', location)
    response.setHeader('Cache-Control', 'no-store')
    response.end()
  }

  async function authorize(request, response, url) {
    if (request.method === 'GET') {
      const clientId = url.searchParams.get('client_id') || ''
      const redirectUri = url.searchParams.get('redirect_uri') || ''
      const client = await database.getMcpClient(clientId)
      if (!client || !client.redirectUris.includes(redirectUri) || !safeRedirectUri(redirectUri)) return sendText(response, 400, 'درخواست اتصال OAuth معتبر نیست.')
      const state = url.searchParams.get('state') || ''
      const challenge = url.searchParams.get('code_challenge') || ''
      const resource = url.searchParams.get('resource') || ''
      const requestedScopes = parseTokenScopes(url.searchParams.get('scope'))
      if (!requestedScopes.size) SCOPES.forEach((scope) => requestedScopes.add(scope))
      const invalid = url.searchParams.get('response_type') !== 'code' || !state || state.length > 1024
        || url.searchParams.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)
        || resource !== RESOURCE || [...requestedScopes].some((scope) => !SCOPES.includes(scope))
      if (invalid) return authorizationErrorRedirect(response, redirectUri, state, 'invalid_request')
      const ticket = randomToken()
      loginTickets.set(ticket, { clientId, clientName: client.clientName, redirectUri, state, challenge, resource, scope: [...requestedScopes].join(' '), expiresAt: Date.now() + 5 * 60 * 1000 })
      for (const [key, value] of loginTickets) if (value.expiresAt <= Date.now()) loginTickets.delete(key)
      const scopes = [...requestedScopes].map((scope) => `<li>${escapeHtml(scope)}</li>`).join('')
      const html = `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>اتصال به آرک‌پول</title><style>body{font:16px sans-serif;max-width:560px;margin:8vh auto;padding:24px;color:#18342d;background:#f6f7f3}main{background:white;border:1px solid #d5ded8;border-radius:16px;padding:24px}label{display:block;margin:14px 0}input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #89998f;border-radius:8px}button{padding:12px 20px;margin:8px 8px 0 0;border:0;border-radius:8px;background:#1f5a48;color:white;cursor:pointer}.deny{background:#626b67}</style><main><h1>اتصال به آرک‌پول</h1><p><strong>${escapeHtml(client.clientName)}</strong> می‌خواهد با حساب مدیر شما به پنل وصل شود.</p><p>دسترسی‌های درخواستی:</p><ul>${scopes}</ul><form method="post" action="/oauth/authorize"><input type="hidden" name="ticket" value="${escapeHtml(ticket)}"><label>نام کاربری مدیر<input name="username" autocomplete="username" required></label><label>گذرواژه<input type="password" name="password" autocomplete="current-password" required></label><button name="consent" value="allow">تأیید و اتصال</button><button class="deny" name="consent" value="deny" formnovalidate>رد</button></form></main></html>`
      return sendText(response, 200, html, 'text/html; charset=utf-8')
    }
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'GET, POST'); return response.end() }
    if (!requestIsMcpOrigin(request)) return sendText(response, 403, 'مبدأ درخواست معتبر نیست.')
    const form = await readForm(request)
    const ticketId = form.get('ticket') || ''
    const ticket = loginTickets.get(ticketId)
    loginTickets.delete(ticketId)
    if (!ticket || ticket.expiresAt <= Date.now()) return sendText(response, 400, 'درخواست ورود منقضی شده است. دوباره از برنامهٔ MCP اتصال را شروع کنید.')
    if (form.get('consent') !== 'allow') return authorizationErrorRedirect(response, ticket.redirectUri, ticket.state, 'access_denied')
    const address = String(request.headers['x-real-ip'] || request.socket?.remoteAddress || 'unknown').slice(0, 128)
    const now = Date.now()
    const failure = loginFailures.get(address)
    if (failure?.blockedUntil > now) return sendText(response, 429, 'تلاش‌های ورود زیاد بوده است. ۱۵ دقیقه بعد دوباره امتحان کنید.')
    const valid = await validateAdminLogin(form.get('username') || '', form.get('password') || '')
    if (!valid) {
      const entry = failure?.startedAt > now - 15 * 60 * 1000 ? failure : { startedAt: now, failures: 0, blockedUntil: 0 }
      entry.failures += 1
      if (entry.failures >= 5) entry.blockedUntil = now + 15 * 60 * 1000
      loginFailures.set(address, entry)
      return sendText(response, 401, 'نام کاربری یا گذرواژه درست نیست.')
    }
    loginFailures.delete(address)
    const code = randomToken()
    await database.saveMcpAuthorizationCode({ codeHash: hash(code), clientId: ticket.clientId, redirectUri: ticket.redirectUri, resource: ticket.resource, codeChallenge: ticket.challenge, scope: ticket.scope, expiresAt: new Date(now + 5 * 60 * 1000) })
    return redirect(response, appendQuery(ticket.redirectUri, { code, state: ticket.state, iss: ISSUER }))
  }

  async function registerClient(request, response) {
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'POST'); return response.end() }
    let metadata
    try {
      if (String(request.headers['content-type'] || '').includes('application/json')) metadata = await readJsonBody(request)
      else metadata = JSON.parse((await readForm(request, 32 * 1024)).get('metadata') || '')
    } catch { return oauthError(response, 400, 'invalid_client_metadata', 'بدنهٔ JSON ثبت کلاینت معتبر نیست.') }
    const redirectUris = metadata.redirect_uris
    if (!Array.isArray(redirectUris) || !redirectUris.length || redirectUris.length > 10 || redirectUris.some((uri) => typeof uri !== 'string' || !safeRedirectUri(uri))) return oauthError(response, 400, 'invalid_redirect_uri', 'نشانی بازگشت باید HTTPS یا نشانی localhost باشد.')
    if (metadata.token_endpoint_auth_method && metadata.token_endpoint_auth_method !== 'none') return oauthError(response, 400, 'invalid_client_metadata', 'فقط کلاینت عمومی مبتنی بر PKCE پشتیبانی می‌شود.')
    const clientId = `${ISSUER}/oauth/clients/${randomToken(24)}`
    const clientName = String(metadata.client_name || 'MCP client').slice(0, 200)
    try { await database.saveMcpClient({ clientId, clientName, redirectUris }) } catch { return oauthError(response, 500, 'server_error', 'ثبت کلاینت انجام نشد.') }
    return sendJson(response, 201, { client_id: clientId, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: clientName, redirect_uris: redirectUris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] })
  }

  async function readJsonBody(request, maxBytes = 32 * 1024) {
    const chunks = []
    let bytes = 0
    for await (const chunk of request) { bytes += chunk.length; if (bytes > maxBytes) throw new Error('large'); chunks.push(chunk) }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  }
  function createTokenRecords(clientId, resource, scope) {
    const accessToken = randomToken()
    const refreshToken = randomToken()
    const now = Date.now()
    return {
      accessToken,
      refreshToken,
      access: { tokenHash: hash(accessToken), tokenType: 'access', clientId, resource, scope, expiresAt: new Date(now + ACCESS_TTL_MS) },
      refresh: { tokenHash: hash(refreshToken), tokenType: 'refresh', clientId, resource, scope, expiresAt: new Date(now + REFRESH_TTL_MS) },
    }
  }
  function tokenResponse(response, tokens, scope) {
    return sendJson(response, 200, { access_token: tokens.accessToken, token_type: 'Bearer', expires_in: ACCESS_TTL_MS / 1000, refresh_token: tokens.refreshToken, scope })
  }
  async function token(request, response) {
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'POST'); return response.end() }
    let form
    try { form = await readForm(request, 32 * 1024) } catch { return oauthError(response, 400, 'invalid_request', 'درخواست توکن معتبر نیست.') }
    const grantType = form.get('grant_type') || ''
    const clientId = form.get('client_id') || ''
    if (!clientId) return oauthError(response, 400, 'invalid_client', 'شناسهٔ کلاینت لازم است.')
    const client = await database.getMcpClient(clientId)
    if (!client) return oauthError(response, 400, 'invalid_client', 'کلاینت پیدا نشد.')
    if (grantType === 'authorization_code') {
      const code = form.get('code') || ''
      const redirectUri = form.get('redirect_uri') || ''
      const resource = form.get('resource') || ''
      const verifier = form.get('code_verifier') || ''
      if (!code || !verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || resource !== RESOURCE) return oauthError(response, 400, 'invalid_grant', 'کد، PKCE یا مخاطب درخواست معتبر نیست.')
      const record = await database.consumeMcpAuthorizationCode(hash(code))
      if (!record || record.clientId !== clientId || record.redirectUri !== redirectUri || record.resource !== resource || !client.redirectUris.includes(redirectUri)) return oauthError(response, 400, 'invalid_grant', 'کد اتصال معتبر یا قابل‌استفاده نیست.')
      const calculated = crypto.createHash('sha256').update(verifier).digest('base64url')
      const expected = Buffer.from(record.codeChallenge)
      const actual = Buffer.from(calculated)
      if (expected.length !== actual.length || !crypto.timingSafeEqual(actual, expected)) return oauthError(response, 400, 'invalid_grant', 'بررسی PKCE ناموفق بود.')
      const tokens = createTokenRecords(clientId, resource, record.scope)
      await database.saveMcpTokenPair(tokens.access, tokens.refresh)
      return tokenResponse(response, tokens, record.scope)
    }
    if (grantType === 'refresh_token') {
      const oldToken = form.get('refresh_token') || ''
      const resource = form.get('resource') || ''
      if (!oldToken || resource !== RESOURCE) return oauthError(response, 400, 'invalid_grant', 'توکن بازنشانی یا مخاطب معتبر نیست.')
      const tokens = createTokenRecords(clientId, resource, '')
      const rotated = await database.rotateMcpRefreshToken(hash(oldToken), clientId, tokens.access, tokens.refresh)
      if (!rotated || rotated.resource !== resource) return oauthError(response, 400, 'invalid_grant', 'توکن بازنشانی معتبر یا قابل‌استفاده نیست.')
      return tokenResponse(response, tokens, rotated.scope)
    }
    return oauthError(response, 400, 'unsupported_grant_type', 'نوع تبادل توکن پشتیبانی نمی‌شود.')
  }

  async function revoke(request, response) {
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'POST'); return response.end() }
    let form
    try { form = await readForm(request, 32 * 1024) } catch { return sendJson(response, 200, {}) }
    const tokenValue = form.get('token') || ''
    if (tokenValue) await database.revokeMcpToken(hash(tokenValue))
    return sendJson(response, 200, {})
  }

  async function handle(request, response, url) {
    const pathname = url.pathname
    if (pathname === '/.well-known/oauth-authorization-server') return authorizationMetadata(request, response)
    if (pathname === '/.well-known/oauth-protected-resource' || pathname === '/.well-known/oauth-protected-resource/mcp') return protectedResourceMetadata(request, response)
    if (pathname === '/oauth/register') return registerClient(request, response)
    if (pathname === '/oauth/authorize') return authorize(request, response, url)
    if (pathname === '/oauth/token') return token(request, response)
    if (pathname === '/oauth/revoke') return revoke(request, response)
    if (pathname !== '/mcp') return false
    return handleMcp(request, response)
  }

  return { handle }
}
