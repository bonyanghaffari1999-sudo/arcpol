import crypto from 'node:crypto'
import { Readable, Writable } from 'node:stream'
import { sanitizeOverrideRichContent } from './rich-content.mjs'
import { createAdminNotesStore } from './admin-notes.mjs'
import { handleAdminFiles } from './admin-files.mjs'
import { readOperationsSnapshot } from './operations-snapshot.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { regenerateSeoOutput, publicationStatus } from './seo-publication.mjs'
import { readContentDocuments, publishableDocuments } from './public-content.mjs'
import { createGoogleServices } from './google-services.mjs'
import { createMariaDbStore } from './mariadb-store.mjs'
import { createSeoWorkspaceStore } from './seo-workspace.mjs'
import { termsVersion } from '../src/terms-version.js'
import { readTariff, saveDraftTariff, tariffFile } from './forging-estimator-api.mjs'
import { createArcpolMcpGateway } from './arcpol-mcp-gateway.mjs'

const MAX_JSON_BYTES = 12 * 1024 * 1024
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024
const LOCAL_HOSTS = new Set(['127.0.0.1', '::1', 'localhost', 'arcpol', 'arcpol.localhost'])
const ADMIN_SESSION_COOKIE = 'arcpol_admin_session'
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000
const adminSessions = new Map()
const adminLoginAttempts = new Map()

function parseCookies(header = '') {
  return Object.fromEntries(String(header).split(';').map((part) => {
    const index = part.indexOf('=')
    return index < 0 ? ['', ''] : [part.slice(0, index).trim(), part.slice(index + 1).trim()]
  }).filter(([name]) => name))
}

function adminSessionFor(request) {
  const token = parseCookies(request.headers.cookie)[ADMIN_SESSION_COOKIE]
  if (!token || !/^[\w-]{40,60}$/.test(token)) return null
  const key = crypto.createHash('sha256').update(token).digest('hex')
  const session = adminSessions.get(key)
  if (!session || session.expiresAt <= Date.now()) {
    adminSessions.delete(key)
    return null
  }
  return { key, session }
}

function constantTimeTextEqual(left, right) {
  const a = Buffer.from(String(left), 'utf8')
  const b = Buffer.from(String(right), 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

async function verifyAdminCredentials(username, password) {
  const credentialsDirectory = process.env.CREDENTIALS_DIRECTORY || ''
  const credentialFile = credentialsDirectory ? path.join(credentialsDirectory, 'admin-login') : process.env.ARCPOL_ADMIN_LOGIN_FILE
  let configured
  try { configured = JSON.parse(await fs.promises.readFile(credentialFile, 'utf8')) } catch { return null }
  const salt = Buffer.from(String(configured.salt || ''), 'base64')
  const expected = Buffer.from(String(configured.hash || ''), 'base64')
  const iterations = Number(configured.iterations)
  if (!username || !password || salt.length < 16 || expected.length !== 32 || !Number.isInteger(iterations) || iterations < 200000) return false
  const actual = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256')
  return constantTimeTextEqual(username, configured.username) && actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}


function sendJson(response, status, value) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(value))
}

function requestIsLocal(request) {
  const address = String(request.socket?.remoteAddress || '').replace(/^::ffff:/, '').toLowerCase()
  const host = String(request.headers.host || '').replace(/^\[|\](:\d+)?$/g, '').split(':')[0].toLowerCase()
  return LOCAL_HOSTS.has(address) && LOCAL_HOSTS.has(host)
}

function trustedAdminProxy(request) {
  if (process.env.ARCPOL_REMOTE_ADMIN !== 'true') return true
  let expected = process.env.ARCPOL_ADMIN_PROXY_KEY || ''
  if (process.env.CREDENTIALS_DIRECTORY) {
    try { expected = fs.readFileSync(path.join(process.env.CREDENTIALS_DIRECTORY, 'admin-proxy-key'), 'utf8').trim() } catch { return false }
  }
  const supplied = request.headers['x-arcpol-admin-proxy-key']
  if (!expected || typeof supplied !== 'string') return false
  const left = Buffer.from(expected, 'utf8')
  const right = Buffer.from(supplied, 'utf8')
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

function sameOriginLocalRequest(request) {
  const origin = request.headers.origin
  if (!origin) return false
  try {
    const parsed = new URL(origin)
    if (process.env.ARCPOL_REMOTE_ADMIN === 'true' && parsed.origin === new URL(process.env.VITE_SITE_ORIGIN || 'https://arcpol.com').origin) return true
    return LOCAL_HOSTS.has(parsed.hostname.toLowerCase())
      && parsed.host.toLowerCase() === String(request.headers.host || '').toLowerCase()
  } catch {
    return false
  }
}

function normalizeContactPhone(value) {
  const digits = String(value ?? '').replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  const compact = digits.replace(/[\s()\-]/g, '')
  return /^\+?\d{7,15}$/.test(compact) ? compact : ''
}

function normalizeSmsMobile(value) {
  const digits = String(value ?? '').replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/\D/g, '')
  const local = digits.startsWith('0098') ? `0${digits.slice(4)}`
    : digits.startsWith('98') && digits.length === 12 ? `0${digits.slice(2)}`
      : digits.length === 10 && digits.startsWith('9') ? `0${digits}` : digits
  return /^09\d{9}$/.test(local) ? local : ''
}

function publicSmsSettings(value = {}) {
  return {
    hasApiKey: Boolean(value.apiKey),
    enabled: value.enabled === true,
    lineNumber: String(value.lineNumber || ''),
    autoNotify: value.autoNotify === true,
    notificationPhone: String(value.notificationPhone || ''),
    notificationTemplate: String(value.notificationTemplate || ''),
  }
}

async function smsIrRequest(apiKey, endpoint, options = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(`https://api.sms.ir/v1${endpoint}`, {
      ...options,
      headers: { 'X-API-KEY': apiKey, Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
      signal: controller.signal,
      redirect: 'error',
    })
    const result = await response.json().catch(() => null)
    if (!response.ok || !result || result.status !== 1) {
      throw Object.assign(new Error(typeof result?.message === 'string' && result.message.trim() ? result.message.slice(0, 240) : 'پاسخ سرویس SMS.ir موفق نبود.'), { status: 502 })
    }
    return result
  } catch (error) {
    if (error.status) throw error
    throw Object.assign(new Error(error.name === 'AbortError' ? 'اتصال به SMS.ir بیش از حد طول کشید.' : 'اتصال امن به SMS.ir برقرار نشد.'), { status: 502 })
  } finally {
    clearTimeout(timeout)
  }
}

async function sendSmsIr(apiKey, lineNumber, mobile, messageText) {
  return smsIrRequest(apiKey, '/send/bulk', {
    method: 'POST',
    body: JSON.stringify({ lineNumber: Number(lineNumber), messageText, mobiles: [mobile] }),
  })
}

function plainText(value, limit) {
  return typeof value === 'string' ? value.replace(/[<>]/g, '').trim().slice(0, limit) : ''
}

function readJson(request, limit = MAX_JSON_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let length = 0
    request.on('data', (chunk) => {
      length += chunk.length
      if (length > limit) {
        reject(Object.assign(new Error('درخواست از اندازهٔ مجاز بزرگ‌تر است.'), { status: 413 }))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(Object.assign(new Error('ساختار JSON معتبر نیست.'), { status: 400 }))
      }
    })
    request.on('error', reject)
  })
}

async function readJsonFile(file, fallback) {
  try {
    return JSON.parse(await fs.promises.readFile(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}

async function writeJsonFile(file, value, backup = false) {
  await fs.promises.mkdir(path.dirname(file), { recursive: true })
  if (backup) {
    try { await fs.promises.copyFile(file, `${file}.bak`) } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  const temporary = `${file}.${crypto.randomUUID()}.tmp`
  await fs.promises.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' })
  await fs.promises.rename(temporary, file)
}

export function validOverrides(value) {
  const validSeoPages = (pages) => pages && typeof pages === 'object' && !Array.isArray(pages)
    && Object.entries(pages).every(([route, fields]) => route.startsWith('/') && !route.startsWith('//') && !route.includes('?') && !route.includes('#')
      && fields && typeof fields === 'object' && !Array.isArray(fields)
      && ['title', 'description', 'shareTitle', 'shareDescription', 'shareImage', 'shareImageAlt'].every((key) => fields[key] === undefined || (typeof fields[key] === 'string' && fields[key].length <= 1000))
      && (fields.indexable === undefined || typeof fields.indexable === 'boolean'))
  return value && typeof value === 'object' && !Array.isArray(value)
    && value.version === 1
    && ['projects', 'articles', 'articleDetails'].every((name) => {
      const collection = value[name]
      return collection && typeof collection === 'object' && !Array.isArray(collection)
        && collection.patches && typeof collection.patches === 'object' && !Array.isArray(collection.patches)
        && Array.isArray(collection.deleted) && Array.isArray(collection.added)
    })
    && (value.siteContent === null || (value.siteContent && typeof value.siteContent === 'object' && !Array.isArray(value.siteContent)))
    && (value.customPages === undefined || (Array.isArray(value.customPages) && value.customPages.length <= 2000))
    && (value.translations === undefined || (value.translations && typeof value.translations === 'object' && !Array.isArray(value.translations) && value.translations.en && typeof value.translations.en === 'object' && !Array.isArray(value.translations.en)))
    && (value.seo === undefined || (value.seo && typeof value.seo === 'object' && !Array.isArray(value.seo)
      && (value.seo.pages === undefined || validSeoPages(value.seo.pages))))
}

function imageSignatureIsValid(buffer, mimeType) {
  if (mimeType === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  if (mimeType === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  if (mimeType === 'image/webp') return buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP'
  if (mimeType === 'image/avif') return buffer.subarray(4, 8).toString() === 'ftyp' && /avif|avis/.test(buffer.subarray(8, 20).toString())
  return false
}

const MEDIA_MIME_BY_EXTENSION = new Map([
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'],
  ['.webp', 'image/webp'], ['.avif', 'image/avif'], ['.gif', 'image/gif'], ['.svg', 'image/svg+xml'],
])
const PRIVATE_IMAGE_MIME = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/avif', 'avif'],
])

function safeMediaName(value) {
  const name = String(value || '')
  return name !== '.' && name !== '..' && name.length <= 180 && /^[\w.-]+$/u.test(name) && path.basename(name) === name ? name : null
}

function safeTelegramAttachmentName(value) {
  const name = String(value || '')
  return name !== '.' && name !== '..' && name.length <= 180 && /^[\w.@+-]+$/u.test(name) && path.basename(name) === name ? name : null
}

function mediaCategory(relativePath) {
  const value = relativePath.replaceAll('\\', '/').toLowerCase()
  if (value.startsWith('uploads/prjdata/')) return 'company'
  if (value.startsWith('uploads/postsdata/')) return 'articles'
  if (value.startsWith('telegram/')) return 'reports'
  if (value.startsWith('uploads/admin/')) return 'uploaded'
  if (value.startsWith('source-assets/')) return 'source'
  if (value === 'favicon.svg' || value.startsWith('images/')) return 'site'
  return 'other'
}

async function collectPublicMedia(publicDirectory) {
  const files = []
  const pending = [publicDirectory]
  while (pending.length) {
    const directory = pending.pop()
    let entries
    try { entries = await fs.promises.readdir(directory, { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        pending.push(absolute)
        continue
      }
      if (!entry.isFile()) continue
      const extension = path.extname(entry.name).toLowerCase()
      const type = MEDIA_MIME_BY_EXTENSION.get(extension)
      if (!type) continue
      const relative = path.relative(publicDirectory, absolute).split(path.sep).join('/')
      files.push({ absolute, relative, name: entry.name, type })
    }
  }
  const assets = []
  const batchSize = 192
  for (let index = 0; index < files.length; index += batchSize) {
    const batch = await Promise.all(files.slice(index, index + batchSize).map(async (file) => {
      try {
        const stat = await fs.promises.stat(file.absolute)
        return { path: `/${file.relative}`, name: file.name, type: file.type, bytes: stat.size, category: mediaCategory(file.relative), private: false }
      } catch {
        return null
      }
    }))
    assets.push(...batch.filter(Boolean))
  }
  return assets.sort((left, right) => left.path.localeCompare(right.path))
}

async function listPrivateImages(directory) {
  let entries
  try { entries = await fs.promises.readdir(directory, { withFileTypes: true }) } catch { return [] }
  const assets = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const type = MEDIA_MIME_BY_EXTENSION.get(path.extname(entry.name).toLowerCase())
    if (!type || type === 'image/svg+xml' || type === 'image/gif') continue
    const stat = await fs.promises.stat(path.join(directory, entry.name))
    assets.push({ name: entry.name, path: `/api/admin/private-media/preview/${encodeURIComponent(entry.name)}`, type, bytes: stat.size, private: true })
  }
  return assets.sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
}

async function listPrivateTrash(directory) {
  let entries
  try { entries = await fs.promises.readdir(directory, { withFileTypes: true }) } catch { return [] }
  const assets = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const name = entry.name.split('--').at(-1)
    const type = MEDIA_MIME_BY_EXTENSION.get(path.extname(name).toLowerCase())
    if (!type || type === 'image/svg+xml' || type === 'image/gif') continue
    const stat = await fs.promises.stat(path.join(directory, entry.name))
    assets.push({ name, trashId: entry.name, type, bytes: stat.size, private: true })
  }
  return assets.sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
}

async function readPrivateImage(request, response, file) {
  const type = MEDIA_MIME_BY_EXTENSION.get(path.extname(file).toLowerCase())
  if (!type || type === 'image/svg+xml' || type === 'image/gif') return sendJson(response, 404, { error: 'تصویر پیدا نشد.' })
  try {
    const image = await fs.promises.readFile(file)
    response.statusCode = 200
    response.setHeader('Content-Type', type)
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.end(image)
  } catch {
    sendJson(response, 404, { error: 'تصویر پیدا نشد.' })
  }
}

async function parseUploadedImage(request) {
  const value = await readJson(request, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 64 * 1024)
  const extension = PRIVATE_IMAGE_MIME.get(value?.type)
  if (!extension || typeof value.data !== 'string') throw Object.assign(new Error('فقط تصویر JPG، PNG، WebP یا AVIF پذیرفته می‌شود.'), { status: 400 })
  const image = Buffer.from(value.data, 'base64')
  if (!image.length || image.length > MAX_UPLOAD_BYTES || !imageSignatureIsValid(image, value.type)) {
    throw Object.assign(new Error('محتوای تصویر معتبر نیست یا از ۱۲ مگابایت بزرگ‌تر است.'), { status: 400 })
  }
  return { image, extension }
}

export function localAdminApi(projectRoot) {
  const database = createMariaDbStore(projectRoot)
  const overridesFile = path.join(projectRoot, 'src', 'admin-overrides.json')
  const feedbackFile = path.join(projectRoot, 'data', 'admin-feedback.json')
  const contactRequestsFile = path.join(projectRoot, '.local-data', 'contact-requests.json')
  const smsSettingsFile = path.join(projectRoot, '.local-data', 'sms-settings.json')
  const telegramInboxFile = path.join(projectRoot, '.local-data', 'telegram-live-inbox.json')
  const telegramReviewFile = path.join(projectRoot, '.local-data', 'telegram-reviewed.json')
  const telegramPublicationFile = path.join(projectRoot, '.local-data', 'telegram-publication-state.json')
  const telegramDraftLinksFile = path.join(projectRoot, '.local-data', 'telegram-draft-links.json')
  const telegramAttachmentsDirectory = path.join(projectRoot, '.local-data', 'attachments')
  const mediaDirectory = path.join(projectRoot, 'public', 'uploads', 'admin')
  const publicDirectory = path.join(projectRoot, 'public')
  const privateMediaDirectory = path.join(projectRoot, 'tmp', 'private-team-assets')
  const privateMediaBackupDirectory = path.join(projectRoot, '.local-data', 'private-team-media-backup')
  const privateMediaTrashDirectory = path.join(projectRoot, '.local-data', 'private-team-media-trash')
  const emptyFeedback = []
  const contactRequestRateLimits = new Map()
  const seoWorkspace = createSeoWorkspaceStore(projectRoot, database)
  const adminNotes = createAdminNotesStore(projectRoot, database)
  const google = createGoogleServices({ root: projectRoot, database, readJson, seoWorkspace, publish: () => regenerateSeoOutput(projectRoot), origin: process.env.VITE_SITE_ORIGIN || 'https://arcpol.com' })
  let mcpGateway
  let internalAdminToken = ''
  let internalAdminExpiresAt = 0

  function contactRequestIsRateLimited(request) {
    const now = Date.now()
    const windowMs = 10 * 60 * 1000
    const address = String(request.headers['x-real-ip'] || request.socket?.remoteAddress || 'unknown').slice(0, 128)
    for (const [key, value] of contactRequestRateLimits) {
      if (now - value.startedAt >= windowMs) contactRequestRateLimits.delete(key)
    }
    const current = contactRequestRateLimits.get(address)
    if (!current || now - current.startedAt >= windowMs) {
      contactRequestRateLimits.set(address, { startedAt: now, count: 1 })
      return false
    }
    if (current.count >= 5) return true
    current.count += 1
    return false
  }

  const middleware = async (request, response, next) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1')
    if (mcpGateway && (url.pathname === '/mcp' || url.pathname.startsWith('/oauth/') || url.pathname === '/.well-known/oauth-authorization-server' || url.pathname.startsWith('/.well-known/oauth-protected-resource'))) {
      if (await mcpGateway.handle(request, response, url) !== false) return
    }
    if (request.method === 'GET' && url.pathname.startsWith('/content/') && ['bootstrap.json', 'archive.json', 'archive-en.json'].includes(url.pathname.split('/').at(-1))) {
      try {
        const name = url.pathname.split('/').at(-1)
        if (name === 'archive-en.json') return sendJson(response, 200, await readJsonFile(path.join(projectRoot, 'src/i18n/archive-en.json'), {}))
        const publicState = publishableDocuments(await readContentDocuments(projectRoot))
        const data = name === 'bootstrap.json' ? { ...publicState.bootstrap, tracking: await google.publicTracking() } : publicState.archive
        return sendJson(response, 200, data)
      } catch { return sendJson(response, 503, { error: 'محتوای عمومی آماده نیست.' }) }
    }
    if (!url.pathname.startsWith('/api/admin/') && url.pathname !== '/api/site-content' && url.pathname !== '/api/feedback' && url.pathname !== '/api/contact-request') return next()
    if (!requestIsLocal(request)) return sendJson(response, 403, { error: 'پنل فقط از همین رایانه در دسترس است.' })
    if ((url.pathname.startsWith('/api/admin/') || url.pathname === '/api/site-content') && !trustedAdminProxy(request)) {
      return sendJson(response, 403, { error: 'دسترسی مدیریتی معتبر نیست.' })
    }

    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)
    if (isMutation && !sameOriginLocalRequest(request)) {
      return sendJson(response, 403, { error: 'مبدأ درخواست معتبر نیست.' })
    }

    try {
      if (request.method === 'GET' && url.pathname === '/api/admin/session') {
        return sendJson(response, 200, { authenticated: Boolean(adminSessionFor(request)) })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/login') {
        const address = String(request.headers['x-real-ip'] || request.socket?.remoteAddress || 'unknown').slice(0, 128)
        const now = Date.now()
        const attempts = adminLoginAttempts.get(address)
        if (attempts?.blockedUntil > now) return sendJson(response, 429, { error: 'تلاش‌های ورود زیاد بود. کمی بعد دوباره امتحان کنید.' })
        const input = await readJson(request, 8 * 1024)
        const username = typeof input?.username === 'string' ? input.username.trim() : ''
        const password = typeof input?.password === 'string' ? input.password : ''
        const valid = await verifyAdminCredentials(username, password)
        if (valid === null) {
          return sendJson(response, 503, { error: 'تنظیمات ورود پنل آماده نیست.' })
        }
        if (!valid) {
          const failure = attempts?.windowStartedAt > now - 15 * 60 * 1000 ? attempts : { windowStartedAt: now, failures: 0, blockedUntil: 0 }
          failure.failures += 1
          if (failure.failures >= 5) failure.blockedUntil = now + 15 * 60 * 1000
          adminLoginAttempts.set(address, failure)
          return sendJson(response, 401, { error: 'نام کاربری یا گذرواژه درست نیست.' })
        }
        adminLoginAttempts.delete(address)
        const token = crypto.randomBytes(32).toString('base64url')
        const key = crypto.createHash('sha256').update(token).digest('hex')
        adminSessions.set(key, { createdAt: now, expiresAt: now + ADMIN_SESSION_TTL_MS })
        response.setHeader('Set-Cookie', `${ADMIN_SESSION_COOKIE}=${token}; Path=/; Max-Age=${ADMIN_SESSION_TTL_MS / 1000}; Secure; HttpOnly; SameSite=Strict`)
        return sendJson(response, 200, { authenticated: true })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/logout') {
        const current = adminSessionFor(request)
        if (current) adminSessions.delete(current.key)
        response.setHeader('Set-Cookie', `${ADMIN_SESSION_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict`)
        return sendJson(response, 200, { authenticated: false })
      }
      if (url.pathname.startsWith('/api/admin/') && !adminSessionFor(request)) {
        return sendJson(response, 401, { error: 'برای ادامه وارد پنل مدیریت شوید.' })
      }
      if (url.pathname.startsWith('/api/admin/files')) {
        const outputDirectory = path.resolve(process.env.SEO_OUTPUT_DIR || path.join(projectRoot, 'dist'))
        await handleAdminFiles(request, response, url, {
          base: path.join(projectRoot, '.local-data', 'admin-file-manager'),
          siteRoot: outputDirectory,
          projectRoot,
          readJson,
          sendJson,
        })
        return
      }
      if (url.pathname === '/api/admin/forging-tariff') {
        if (request.method === 'GET') {
          try { return sendJson(response, 200, { tariff: await readTariff(tariffFile(projectRoot)) }) }
          catch (error) {
            if (error.code === 'ENOENT') return sendJson(response, 200, { tariff: null })
            throw error
          }
        }
        if (request.method === 'PUT') {
          const value = await readJson(request, 16 * 1024)
          try { return sendJson(response, 200, { tariff: await saveDraftTariff(tariffFile(projectRoot), value) }) }
          catch (error) {
            if (error.message === 'invalid_tariff') return sendJson(response, 400, { error: 'تعرفه معتبر نیست.' })
            throw error
          }
        }
        return sendJson(response, 405, { error: 'روش درخواست مجاز نیست.' })
      }
      if (await google.handle(request, response, url)) return
      if (url.pathname === '/api/admin/notes' && request.method === 'GET') return sendJson(response, 200, await adminNotes.get())
      if (url.pathname === '/api/admin/notes' && request.method === 'PUT') {
        try { return sendJson(response, 200, await adminNotes.save(await readJson(request, 8 * 1024 * 1024))) }
        catch (error) { if (error.status) return sendJson(response, error.status, { error: error.message }); throw error }
      }
      if (url.pathname === '/api/admin/seo/workspace' && request.method === 'GET') {
        return sendJson(response, 200, { workspace: await seoWorkspace.get(), history: await seoWorkspace.history() })
      }
      if (url.pathname === '/api/admin/seo/workspace' && request.method === 'PUT') {
        try { return sendJson(response, 200, await seoWorkspace.save(await readJson(request, 2 * 1024 * 1024))) }
        catch (error) {
          if (error.status) return sendJson(response, error.status, { error: error.message })
          throw error
        }
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/documents') return sendJson(response, 200, await readContentDocuments(projectRoot))
      if (request.method === 'GET' && url.pathname === '/api/admin/seo/health') {
        const output = path.resolve(process.env.SEO_OUTPUT_DIR || path.join(projectRoot, 'dist'))
        return sendJson(response, 200, { publication: await publicationStatus(projectRoot), manifest: await readJsonFile(path.join(output, '.seo-manifest.json'), null) })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/seo/publish') return sendJson(response, 200, await regenerateSeoOutput(projectRoot))
      if (request.method === 'GET' && url.pathname === '/api/admin/status') {
        const mariaDbEnabled = await database.isConfigured()
        if (mariaDbEnabled) await database.ping()
        const hasBackup = mariaDbEnabled
          ? await database.hasDocumentBackup('admin-overrides')
          : await fs.promises.access(`${overridesFile}.bak`).then(() => true, () => false)
        const remoteAccess = process.env.ARCPOL_REMOTE_ADMIN === 'true'
        return sendJson(response, 200, { enabled: true, localOnly: !remoteAccess, remoteAccess, hasBackup, storage: mariaDbEnabled ? 'mariadb' : 'json' })
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/operations') {
        try { return sendJson(response, 200, await readOperationsSnapshot()) }
        catch { return sendJson(response, 503, { error: 'گزارش عملیات هنوز آماده نیست؛ جمع‌آوری بعدی را بررسی کنید.' }) }
      }
      if (request.method === 'GET' && url.pathname === '/api/site-content') {
        const includeProjectArchive = url.searchParams.get('includeProjectArchive') === '1'
        const mariaDbEnabled = await database.isConfigured()
        if (mariaDbEnabled) {
          const documentNames = ['site-data', 'article-details', 'telegram-sync-meta', 'admin-overrides']
          if (includeProjectArchive) documentNames.push('telegram-projects', 'telegram-reports')
          const documents = await database.listDocuments(documentNames)
          if (!documents['site-data'] || !documents['admin-overrides']) {
            return sendJson(response, 503, { error: 'مهاجرت اولیهٔ اطلاعات سایت به MariaDB هنوز انجام نشده است.' })
          }
          const responseDocuments = {
            siteData: documents['site-data'],
            articleDetails: documents['article-details'] || [],
            telegramSyncMeta: documents['telegram-sync-meta'] || {},
            adminOverrides: documents['admin-overrides'],
          }
          if (includeProjectArchive) {
            responseDocuments.telegramProjects = documents['telegram-projects'] || []
            responseDocuments.telegramReports = documents['telegram-reports'] || []
          }
          return sendJson(response, 200, responseDocuments)
        }
        const [siteData, articleDetails, telegramSyncMeta, adminOverrides, telegramProjects, telegramReports] = await Promise.all([
          readJsonFile(path.join(projectRoot, 'src', 'site-data.json'), null),
          readJsonFile(path.join(projectRoot, 'src', 'article-details.json'), []),
          readJsonFile(path.join(projectRoot, 'src', 'telegram-sync-meta.json'), {}),
          readJsonFile(overridesFile, null),
          includeProjectArchive ? readJsonFile(path.join(projectRoot, 'src', 'telegram-projects.json'), []) : Promise.resolve([]),
          includeProjectArchive ? readJsonFile(path.join(projectRoot, 'src', 'telegram-reports.json'), []) : Promise.resolve([]),
        ])
        if (!siteData || !adminOverrides) return sendJson(response, 503, { error: 'اطلاعات پایهٔ سایت پیدا نشد.' })
        const responseDocuments = { siteData, articleDetails, telegramSyncMeta, adminOverrides }
        if (includeProjectArchive) {
          responseDocuments.telegramProjects = telegramProjects
          responseDocuments.telegramReports = telegramReports
        }
        return sendJson(response, 200, responseDocuments)
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/telegram-inbox') {
        const mariaDbEnabled = await database.isConfigured()
        const [inbox, links, decisions, journal] = await Promise.all([
          mariaDbEnabled ? database.getDocument('telegram-live-inbox').then((value) => value ?? []) : readJsonFile(telegramInboxFile, []),
          mariaDbEnabled ? database.getDocument('telegram-draft-links').then((value) => value ?? {}) : readJsonFile(telegramDraftLinksFile, {}),
          mariaDbEnabled ? database.getDocument('telegram-reviewed').then((value) => value ?? []) : readJsonFile(telegramReviewFile, []),
          mariaDbEnabled ? database.getDocument('telegram-publication-state').then((value) => value ?? { published: {} }) : readJsonFile(telegramPublicationFile, { published: {} }),
        ])
        if (!Array.isArray(inbox)) return sendJson(response, 500, { error: 'صندوق تلگرام ساختار معتبری ندارد.' })
        const decisionByKey = new Map((Array.isArray(decisions) ? decisions : []).map((decision) => [decision.recordKey, decision]))
        const items = inbox.map((record) => {
          const photoNames = [...new Set((record.photoPaths || (record.photoPath ? [record.photoPath] : []))
            .map((value) => path.basename(String(value).replaceAll('\\\\', '/')))
            .filter((name) => safeTelegramAttachmentName(name) && PRIVATE_IMAGE_MIME.has(MEDIA_MIME_BY_EXTENSION.get(path.extname(name).toLowerCase()))))]
          const reviewSource = {
            recordKey: record.recordKey,
            sourceUpdateId: record.sourceUpdateId ?? null,
            sourceMessageId: record.sourceMessageId ?? null,
            sourceMessageIds: record.sourceMessageIds ?? [],
            sourceChatId: record.sourceChatId ?? null,
            replyToMessageId: record.replyToMessageId ?? null,
            replyContext: record.replyContext ?? '',
            mediaGroupId: record.mediaGroupId ?? null,
            date: record.date ?? null,
            editedAt: record.editedAt ?? null,
            from: record.from ?? '',
            text: record.text ?? '',
            photoPaths: record.photoPaths ?? [],
            hasDocument: Boolean(record.hasDocument),
            hasVideo: Boolean(record.hasVideo),
          }
          const sourceRevision = createHash('sha256').update(JSON.stringify([reviewSource])).digest('hex')
          const decision = decisionByKey.get(record.recordKey)
          const decisionCurrent = decision?.sourceRevision === sourceRevision
          let publicationCurrent = false
          const publishedRevision = journal?.published?.[record.recordKey]
          if (typeof publishedRevision === 'string') {
            try { publicationCurrent = JSON.parse(publishedRevision)?.sourceRevision === sourceRevision } catch {}
          }
          const draftProjectId = Number(links?.[record.recordKey])
          const reviewState = Number.isSafeInteger(draftProjectId) && draftProjectId > 0
            ? 'draft'
            : publicationCurrent
              ? 'published'
              : decisionCurrent
                ? decision.approved === true ? 'approved' : 'held'
                : 'pending'
          return {
            recordKey: String(record.recordKey || ''),
            date: record.date || null,
            editedAt: record.editedAt || null,
            text: typeof record.text === 'string' ? record.text.slice(0, 6000) : '',
            project: typeof record.project === 'string' ? record.project.slice(0, 160) : '',
            category: typeof record.category === 'string' ? record.category.slice(0, 120) : '',
            status: typeof record.status === 'string' ? record.status.slice(0, 80) : '',
            hasDocument: Boolean(record.hasDocument),
            hasVideo: Boolean(record.hasVideo),
            photoUrls: photoNames.map((name) => `/api/admin/telegram-media/preview/${encodeURIComponent(name)}`),
            draftProjectId: Number.isSafeInteger(draftProjectId) && draftProjectId > 0 ? draftProjectId : null,
            reviewState,
          }
        }).filter((record) => record.recordKey).sort((left, right) => (Date.parse(right.date) || 0) - (Date.parse(left.date) || 0))
        return sendJson(response, 200, { items, total: items.length })
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/admin/telegram-media/preview/')) {
        const name = safeTelegramAttachmentName(decodeURIComponent(url.pathname.slice('/api/admin/telegram-media/preview/'.length)))
        if (!name) return sendJson(response, 404, { error: 'تصویر پیدا نشد.' })
        return readPrivateImage(request, response, path.join(telegramAttachmentsDirectory, name))
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/telegram-inbox/link') {
        const value = await readJson(request, 8 * 1024)
        const recordKey = typeof value?.recordKey === 'string' ? value.recordKey.trim() : ''
        const projectId = Number(value?.projectId)
        if (!recordKey || recordKey.length > 240 || !Number.isSafeInteger(projectId) || projectId < 1) {
          return sendJson(response, 400, { error: 'شناسهٔ گزارش یا پیش‌نویس معتبر نیست.' })
        }
        const mariaDbEnabled = await database.isConfigured()
        const [inbox, overrides] = await Promise.all([
          mariaDbEnabled ? database.getDocument('telegram-live-inbox') : readJsonFile(telegramInboxFile, []),
          mariaDbEnabled ? database.getDocument('admin-overrides') : readJsonFile(overridesFile, null),
        ])
        if (!Array.isArray(inbox) || !inbox.some((record) => String(record.recordKey || '') === recordKey)) {
          return sendJson(response, 404, { error: 'گزارش تلگرام پیدا نشد.' })
        }
        const draft = overrides?.projects?.added?.find((record) => Number(record.id) === projectId && record.adminStatus === 'draft')
        if (!draft) return sendJson(response, 400, { error: 'پیش‌نویس پروژه پیدا نشد.' })
        const links = mariaDbEnabled ? (await database.getDocument('telegram-draft-links') || {}) : await readJsonFile(telegramDraftLinksFile, {})
        if (links?.[recordKey] && Number(links[recordKey]) !== projectId) {
          return sendJson(response, 409, { error: 'این گزارش قبلاً به پیش‌نویس دیگری وصل شده است.' })
        }
        links[recordKey] = projectId
        if (mariaDbEnabled) await database.putDocument('telegram-draft-links', links)
        else await writeJsonFile(telegramDraftLinksFile, links)
        return sendJson(response, 200, { recordKey, projectId })
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/content') {
        const mariaDbEnabled = await database.isConfigured()
        const value = mariaDbEnabled ? await database.getDocument('admin-overrides') : await readJsonFile(overridesFile, null)
        if (!value) return sendJson(response, 500, { error: 'فایل اطلاعات مدیریتی پیدا نشد.' })
        return sendJson(response, 200, value)
      }
      if (request.method === 'PUT' && url.pathname === '/api/admin/content') {
        const value = await readJson(request)
        if (!validOverrides(value)) return sendJson(response, 400, { error: 'ساختار اطلاعات مدیریتی معتبر نیست.' })
        const publishesPrivateTelegramPhoto = (value.projects.added || []).some((record) => record.adminStatus !== 'draft'
          && (record.images || []).some((image) => String(image).startsWith('/api/admin/telegram-media/preview/')))
        if (publishesPrivateTelegramPhoto) {
          return sendJson(response, 400, { error: 'عکس‌های تلگرام هنوز خصوصی هستند. پیش از انتشار، آن‌ها را با عکس مجاز عمومی جایگزین کنید یا از پیش‌نویس بردارید.' })
        }
        const mariaDbEnabled = await database.isConfigured()
        const previous = mariaDbEnabled ? await database.getDocument('admin-overrides') : await readJsonFile(overridesFile, null)
        sanitizeOverrideRichContent(value)
        validateCustomPages(value, previous)
        if (mariaDbEnabled) await database.putDocument('admin-overrides', value, { backup: true })
        else await writeJsonFile(overridesFile, value, true)
        const publication = await regenerateSeoOutput(projectRoot)
        response.setHeader('X-Publication-State', publication.state)
        return sendJson(response, 200, value)
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/restore-last') {
        if (await database.isConfigured()) {
          const current = await database.getDocument('admin-overrides')
          const previous = await database.restoreDocument('admin-overrides')
          if (!previous || !validOverrides(previous)) return sendJson(response, 404, { error: 'نسخهٔ قبلی برای بازگردانی وجود ندارد.' })
          await regenerateSeoOutput(projectRoot)
          return sendJson(response, 200, previous)
        }
        const backupFile = `${overridesFile}.bak`
        const previous = await readJsonFile(backupFile, null)
        if (!previous || !validOverrides(previous)) return sendJson(response, 404, { error: 'نسخهٔ قبلی برای بازگردانی وجود ندارد.' })
        const current = await readJsonFile(overridesFile, null)
        await writeJsonFile(overridesFile, previous, false)
        await writeJsonFile(backupFile, current || emptyOverrides(), false)
        await regenerateSeoOutput(projectRoot)
        return sendJson(response, 200, previous)
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/media') {
        const mariaDbEnabled = await database.isConfigured()
        const [publicAssets, privateAssets, privateTrash] = await Promise.all(mariaDbEnabled
          ? database.listMediaAssets().then((assets) => [assets.filter((asset) => !asset.private), assets.filter((asset) => asset.private), listPrivateTrash(privateMediaTrashDirectory)])
          : Promise.all([collectPublicMedia(publicDirectory), listPrivateImages(privateMediaDirectory), listPrivateTrash(privateMediaTrashDirectory)]))
        const privateBackups = await fs.promises.readdir(privateMediaBackupDirectory).catch(() => [])
        return sendJson(response, 200, { publicAssets, privateAssets, privateBackups, privateTrash })
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/admin/private-media/preview/')) {
        const name = safeMediaName(decodeURIComponent(url.pathname.slice('/api/admin/private-media/preview/'.length)))
        if (!name) return sendJson(response, 404, { error: 'تصویر پیدا نشد.' })
        return readPrivateImage(request, response, path.join(privateMediaDirectory, name))
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/private-media/upload') {
        const { image, extension } = await parseUploadedImage(request)
        await fs.promises.mkdir(privateMediaDirectory, { recursive: true })
        const filename = `staff-${crypto.randomUUID()}.${extension}`
        const target = path.join(privateMediaDirectory, filename)
        await fs.promises.writeFile(target, image, { flag: 'wx' })
        if (await database.isConfigured()) await database.upsertMediaAssets([{ path: `/api/admin/private-media/preview/${encodeURIComponent(filename)}`, name: filename, type: MEDIA_MIME_BY_EXTENSION.get(`.${extension}`), bytes: image.length, category: 'private-team', private: true, storagePath: path.relative(projectRoot, target).split(path.sep).join('/') }])
        return sendJson(response, 201, { name: filename })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/private-media/replace') {
        const value = await readJson(request, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 64 * 1024)
        const name = safeMediaName(value?.name)
        const extension = PRIVATE_IMAGE_MIME.get(value?.type)
        const image = typeof value?.data === 'string' ? Buffer.from(value.data, 'base64') : Buffer.alloc(0)
        if (!name || !extension || !image.length || image.length > MAX_UPLOAD_BYTES || !imageSignatureIsValid(image, value.type)) {
          return sendJson(response, 400, { error: 'نام یا محتوای تصویر معتبر نیست.' })
        }
        const storedExtension = path.extname(name).slice(1).toLowerCase()
        if (!(storedExtension === extension || (extension === 'jpg' && storedExtension === 'jpeg'))) {
          return sendJson(response, 400, { error: 'فرمت تصویر جایگزین باید با فرمت فایل فعلی یکسان باشد.' })
        }
        const target = path.join(privateMediaDirectory, name)
        await fs.promises.access(target)
        await fs.promises.mkdir(privateMediaBackupDirectory, { recursive: true })
        const backup = path.join(privateMediaBackupDirectory, name)
        await fs.promises.copyFile(target, backup)
        const temporary = `${target}.${crypto.randomUUID()}.tmp`
        await fs.promises.writeFile(temporary, image, { flag: 'wx' })
        await fs.promises.rename(temporary, target)
        if (await database.isConfigured()) await database.upsertMediaAssets([{ path: `/api/admin/private-media/preview/${encodeURIComponent(name)}`, name, type: value.type, bytes: image.length, category: 'private-team', private: true, storagePath: path.relative(projectRoot, target).split(path.sep).join('/') }])
        return sendJson(response, 200, { name, restorable: true })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/private-media/restore-last') {
        const value = await readJson(request, 4 * 1024)
        const name = safeMediaName(value?.name)
        if (!name) return sendJson(response, 400, { error: 'نام تصویر معتبر نیست.' })
        const target = path.join(privateMediaDirectory, name)
        const backup = path.join(privateMediaBackupDirectory, name)
        const current = await fs.promises.readFile(target)
        const previous = await fs.promises.readFile(backup).catch(() => null)
        if (!previous) return sendJson(response, 404, { error: 'نسخهٔ قبلی این تصویر پیدا نشد.' })
        const temporary = `${target}.${crypto.randomUUID()}.tmp`
        await fs.promises.writeFile(temporary, previous, { flag: 'wx' })
        await fs.promises.writeFile(backup, current)
        await fs.promises.rename(temporary, target)
        if (await database.isConfigured()) await database.upsertMediaAssets([{ path: `/api/admin/private-media/preview/${encodeURIComponent(name)}`, name, type, bytes: previous.length, category: 'private-team', private: true, storagePath: path.relative(projectRoot, target).split(path.sep).join('/') }])
        return sendJson(response, 200, { name, restorable: true })
      }
      if (request.method === 'DELETE' && url.pathname.startsWith('/api/admin/private-media/')) {
        const name = safeMediaName(decodeURIComponent(url.pathname.slice('/api/admin/private-media/'.length)))
        if (!name) return sendJson(response, 400, { error: 'نام تصویر معتبر نیست.' })
        const source = path.join(privateMediaDirectory, name)
        await fs.promises.mkdir(privateMediaTrashDirectory, { recursive: true })
        const trashId = `${Date.now()}--${crypto.randomUUID()}--${name}`
        await fs.promises.rename(source, path.join(privateMediaTrashDirectory, trashId))
        if (await database.isConfigured()) await database.deleteMediaAsset(`/api/admin/private-media/preview/${encodeURIComponent(name)}`)
        return sendJson(response, 200, { name, trashId })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/private-media/restore') {
        const value = await readJson(request, 4 * 1024)
        const trashId = safeMediaName(value?.trashId)
        if (!trashId || !trashId.includes('--')) return sendJson(response, 400, { error: 'شناسهٔ تصویر معتبر نیست.' })
        const name = trashId.split('--').at(-1)
        if (!safeMediaName(name)) return sendJson(response, 400, { error: 'نام تصویر معتبر نیست.' })
        const destination = path.join(privateMediaDirectory, name)
        try { await fs.promises.access(destination); return sendJson(response, 409, { error: 'تصویری با این نام از قبل وجود دارد.' }) } catch {}
        await fs.promises.rename(path.join(privateMediaTrashDirectory, trashId), destination)
        if (await database.isConfigured()) {
          const type = MEDIA_MIME_BY_EXTENSION.get(path.extname(name).toLowerCase())
          const stat = await fs.promises.stat(destination)
          await database.upsertMediaAssets([{ path: `/api/admin/private-media/preview/${encodeURIComponent(name)}`, name, type, bytes: stat.size, category: 'private-team', private: true, storagePath: path.relative(projectRoot, destination).split(path.sep).join('/') }])
        }
        return sendJson(response, 200, { name })
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/feedback') {
        const records = await database.isConfigured() ? await database.listFeedback() : await readJsonFile(feedbackFile, emptyFeedback)
        return sendJson(response, 200, records)
      }
      if (request.method === 'PUT' && url.pathname === '/api/admin/feedback') {
        const value = await readJson(request, 2 * 1024 * 1024)
        if (!Array.isArray(value)) return sendJson(response, 400, { error: 'فهرست بازخورد معتبر نیست.' })
        if (await database.isConfigured()) await database.replaceFeedback(value)
        else await writeJsonFile(feedbackFile, value, true)
        return sendJson(response, 200, value)
      }
      if (request.method === 'POST' && url.pathname === '/api/feedback') {
        const value = await readJson(request, 64 * 1024)
        if (!value || typeof value !== 'object' || !value.name || !value.subject || !value.details) {
          return sendJson(response, 400, { error: 'نام، موضوع و متن بازخورد لازم است.' })
        }
        if (value.termsAccepted !== true || value.termsVersion !== termsVersion) return sendJson(response, 400, { error: 'پذیرش نسخهٔ جاری شرایط استفاده لازم است.' })
        const acceptedAt = new Date().toISOString()
        const record = { name: plainText(value.name, 80), subject: plainText(value.subject, 200), details: plainText(value.details, 10000), rating: ['1', '2', '3', '4', '5'].includes(value.rating) ? value.rating : '', termsAccepted: true, termsVersion, termsAcceptedAt: acceptedAt, savedAt: acceptedAt }
        if (!record.name || !record.subject || !record.details) return sendJson(response, 400, { error: 'نام، موضوع و متن بازخورد لازم است.' })
        if (await database.isConfigured()) await database.addFeedback(record)
        else {
          const feedback = await readJsonFile(feedbackFile, emptyFeedback)
          await writeJsonFile(feedbackFile, [...feedback, record])
        }
        return sendJson(response, 201, { saved: true })
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/contact-requests') {
        const records = await database.isConfigured() ? await database.listContactRequests() : await readJsonFile(contactRequestsFile, [])
        return sendJson(response, 200, records)
      }
      if (request.method === 'PUT' && url.pathname === '/api/admin/contact-requests') {
        const value = await readJson(request, 2 * 1024 * 1024)
        if (!Array.isArray(value) || value.length > 1000 || value.some((entry) => !entry || typeof entry.id !== 'string' || !normalizeContactPhone(entry.phone) || !['new', 'contacted'].includes(entry.status))) {
          return sendJson(response, 400, { error: 'فهرست درخواست‌های تماس معتبر نیست.' })
        }
        if (await database.isConfigured()) await database.replaceContactRequests(value)
        else await writeJsonFile(contactRequestsFile, value, true)
        return sendJson(response, 200, value)
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/sms/settings') {
        return sendJson(response, 200, publicSmsSettings(await readJsonFile(smsSettingsFile, {})))
      }
      if (request.method === 'PUT' && url.pathname === '/api/admin/sms/settings') {
        const value = await readJson(request, 16 * 1024)
        if (!value || typeof value !== 'object' || Array.isArray(value)) return sendJson(response, 400, { error: 'تنظیمات پیامک معتبر نیست.' })
        const current = await readJsonFile(smsSettingsFile, {})
        const submittedKey = value.apiKey === undefined ? '' : typeof value.apiKey === 'string' ? value.apiKey.trim() : null
        if (submittedKey === null || (submittedKey && (submittedKey.length < 8 || submittedKey.length > 512 || /[\r\n\0]/.test(submittedKey)))) {
          return sendJson(response, 400, { error: 'کلید API معتبر نیست.' })
        }
        const apiKey = value.removeApiKey === true ? '' : submittedKey || current.apiKey || ''
        const lineNumber = String(value.lineNumber || '').replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).trim()
        if (lineNumber && (!/^\d{4,15}$/.test(lineNumber) || !Number.isSafeInteger(Number(lineNumber)))) return sendJson(response, 400, { error: 'شمارهٔ خط ارسال معتبر نیست.' })
        const enabled = value.enabled === true
        const autoNotify = value.autoNotify === true
        const notificationPhone = normalizeSmsMobile(value.notificationPhone)
        const notificationTemplate = typeof value.notificationTemplate === 'string' ? value.notificationTemplate.trim() : ''
        if (notificationTemplate.length > 500) return sendJson(response, 400, { error: 'متن اعلان نباید بیشتر از ۵۰۰ نویسه باشد.' })
        if (enabled && (!apiKey || !lineNumber)) return sendJson(response, 400, { error: 'برای فعال‌سازی، کلید API و خط ارسال را وارد کنید.' })
        if (autoNotify && (!enabled || !notificationPhone || !notificationTemplate)) return sendJson(response, 400, { error: 'برای اعلان خودکار، پیامک، شمارهٔ موبایل مدیر و متن پیام را کامل کنید.' })
        const next = { apiKey, enabled, lineNumber, autoNotify, notificationPhone, notificationTemplate }
        await fs.promises.mkdir(path.dirname(smsSettingsFile), { recursive: true, mode: 0o700 })
        await fs.promises.chmod(path.dirname(smsSettingsFile), 0o700)
        const temporary = `${smsSettingsFile}.${crypto.randomUUID()}.tmp`
        await fs.promises.writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, { flag: 'wx', mode: 0o600 })
        await fs.promises.rename(temporary, smsSettingsFile)
        await fs.promises.chmod(smsSettingsFile, 0o600)
        return sendJson(response, 200, publicSmsSettings(next))
      }
      if (request.method === 'GET' && url.pathname === '/api/admin/sms/account') {
        const settings = await readJsonFile(smsSettingsFile, {})
        if (!settings.apiKey) return sendJson(response, 400, { error: 'ابتدا کلید API را ذخیره کنید.' })
        const [credit, lines] = await Promise.all([
          smsIrRequest(settings.apiKey, '/credit'),
          smsIrRequest(settings.apiKey, '/line'),
        ])
        return sendJson(response, 200, { credit: credit.data, lines: Array.isArray(lines.data) ? lines.data.map(String) : [] })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/sms/test') {
        const value = await readJson(request, 8 * 1024)
        const mobile = normalizeSmsMobile(value?.mobile)
        const messageText = typeof value?.messageText === 'string' ? value.messageText.trim() : ''
        const settings = await readJsonFile(smsSettingsFile, {})
        if (!settings.enabled) return sendJson(response, 400, { error: 'ارسال پیامک غیرفعال است؛ آن را در پنل فعال و ذخیره کنید.' })
        if (!settings.apiKey || !settings.lineNumber) return sendJson(response, 400, { error: 'کلید API و خط ارسال را ابتدا ذخیره کنید.' })
        if (!mobile) return sendJson(response, 400, { error: 'شماره باید یک موبایل معتبر ایران باشد؛ نمونه: 09123456789.' })
        if (!messageText || messageText.length > 500) return sendJson(response, 400, { error: 'متن پیامک را وارد کنید (حداکثر ۵۰۰ نویسه).' })
        const result = await sendSmsIr(settings.apiKey, settings.lineNumber, mobile, messageText)
        return sendJson(response, 200, { sent: true, messageId: result.data?.messageId || null })
      }
      if (request.method === 'POST' && url.pathname === '/api/contact-request') {
        if (contactRequestIsRateLimited(request)) return sendJson(response, 429, { error: 'درخواست‌های پی‌درپی ثبت نمی‌شوند؛ کمی بعد دوباره تلاش کنید.' })
        const value = await readJson(request, 16 * 1024)
        if (value?.termsAccepted !== true || value?.termsVersion !== termsVersion) return sendJson(response, 400, { error: 'پذیرش نسخهٔ جاری شرایط استفاده لازم است.' })
        const phone = normalizeContactPhone(value?.phone)
        if (!phone) return sendJson(response, 400, { error: 'شمارهٔ تماس معتبر نیست.' })
        const requests = await database.isConfigured() ? await database.listContactRequests() : await readJsonFile(contactRequestsFile, [])
        if (!Array.isArray(requests) || requests.length >= 1000) return sendJson(response, 409, { error: 'ثبت درخواست تازه فعلاً ممکن نیست.' })
        const record = {
          id: crypto.randomUUID(),
          name: plainText(value.name, 80),
          phone,
          service: plainText(value.service, 100),
          details: plainText(value.details, 500),
          message: plainText(value.message, 1200),
          termsAccepted: true,
          termsVersion,
          termsAcceptedAt: new Date().toISOString(),
          source: 'homepage-consultation',
          createdAt: new Date().toISOString(),
          status: 'new',
        }
        if (await database.isConfigured()) await database.addContactRequest(record)
        else await writeJsonFile(contactRequestsFile, [record, ...requests])
        void (async () => {
          try {
            const settings = await readJsonFile(smsSettingsFile, {})
            if (!settings.enabled || !settings.autoNotify || !settings.apiKey || !settings.lineNumber || !settings.notificationPhone || !settings.notificationTemplate) return
            const messageText = settings.notificationTemplate
              .replaceAll('{name}', record.name || 'نام وارد نشده')
              .replaceAll('{phone}', record.phone)
              .replaceAll('{service}', record.service || 'موضوع مشخص نشده')
              .replaceAll('{details}', record.details || 'بدون توضیح')
              .slice(0, 500)
            await sendSmsIr(settings.apiKey, settings.lineNumber, settings.notificationPhone, messageText)
          } catch (error) {
            console.warn('ارسال اعلان پیامکی درخواست تازه انجام نشد:', error.message)
          }
        })()
        return sendJson(response, 201, { saved: true })
      }
      if (request.method === 'POST' && url.pathname === '/api/admin/upload') {
        const value = await readJson(request, Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 64 * 1024)
        const allowedTypes = new Map([
          ['image/jpeg', 'jpg'],
          ['image/png', 'png'],
          ['image/webp', 'webp'],
          ['image/avif', 'avif'],
        ])
        const extension = allowedTypes.get(value?.type)
        if (!extension || typeof value.data !== 'string') return sendJson(response, 400, { error: 'فقط تصویر JPG، PNG، WebP یا AVIF پذیرفته می‌شود.' })
        const image = Buffer.from(value.data, 'base64')
        if (!image.length || image.length > MAX_UPLOAD_BYTES || !imageSignatureIsValid(image, value.type)) {
          return sendJson(response, 400, { error: 'محتوای تصویر معتبر نیست یا از ۱۲ مگابایت بزرگ‌تر است.' })
        }
        await fs.promises.mkdir(mediaDirectory, { recursive: true })
        const filename = `${crypto.randomUUID()}.${extension}`
        const sourceTarget = path.join(mediaDirectory, filename)
        const outputDirectory = path.resolve(process.env.SEO_OUTPUT_DIR || path.join(projectRoot, 'dist'))
        const outputTarget = path.join(outputDirectory, 'uploads', 'admin', filename)
        let sourceWritten = false
        let outputWritten = false
        try {
          await fs.promises.writeFile(sourceTarget, image, { flag: 'wx' })
          sourceWritten = true
          if (path.resolve(outputTarget) !== path.resolve(sourceTarget)) {
            await fs.promises.mkdir(path.dirname(outputTarget), { recursive: true })
            await fs.promises.writeFile(outputTarget, image, { flag: 'wx' })
            outputWritten = true
          }
          if (await database.isConfigured()) await database.upsertMediaAssets([{ path: `/uploads/admin/${filename}`, name: filename, type: value.type, bytes: image.length, category: 'uploaded', private: false, storagePath: `public/uploads/admin/${filename}` }])
        } catch (error) {
          if (sourceWritten) await fs.promises.unlink(sourceTarget).catch(() => {})
          if (outputWritten) await fs.promises.unlink(outputTarget).catch(() => {})
          throw error
        }
        return sendJson(response, 201, { path: `/uploads/admin/${filename}` })
      }
      return sendJson(response, 404, { error: 'این مسیر مدیریتی وجود ندارد.' })
    } catch (error) {
      if (!response.headersSent) sendJson(response, error.status || 500, { error: error.status ? error.message : 'ذخیره‌سازی انجام نشد.' })
    }
  }

  async function callAdminApi(route, method, body) {
    const now = Date.now()
    if (!internalAdminToken || internalAdminExpiresAt <= now) {
      internalAdminToken = crypto.randomBytes(32).toString('base64url')
      internalAdminExpiresAt = now + ADMIN_SESSION_TTL_MS - 60_000
      const key = crypto.createHash('sha256').update(internalAdminToken).digest('hex')
      adminSessions.set(key, { createdAt: now, expiresAt: internalAdminExpiresAt })
      for (const [sessionKey, session] of adminSessions) if (session.expiresAt <= now) adminSessions.delete(sessionKey)
    }
    const credentialsDirectory = process.env.CREDENTIALS_DIRECTORY || ''
    let proxyKey = process.env.ARCPOL_ADMIN_PROXY_KEY || ''
    if (credentialsDirectory) {
      try { proxyKey = fs.readFileSync(path.join(credentialsDirectory, 'admin-proxy-key'), 'utf8').trim() } catch { proxyKey = '' }
    }
    if (!proxyKey) return { status: 503, body: { error: 'تنظیمات دسترسی داخلی پنل آماده نیست.' } }
    const serialized = body === undefined ? null : Buffer.from(JSON.stringify(body))
    const internalRequest = Readable.from(serialized ? [serialized] : [])
    Object.assign(internalRequest, {
      method,
      url: route,
      headers: {
        host: 'arcpol.localhost:8000',
        origin: 'https://arcpol.com',
        cookie: `${ADMIN_SESSION_COOKIE}=${internalAdminToken}`,
        'x-arcpol-admin-proxy-key': proxyKey,
        'x-real-ip': '127.0.0.1',
        ...(serialized ? { 'content-type': 'application/json', 'content-length': String(serialized.length) } : {}),
      },
      socket: { remoteAddress: '127.0.0.1' },
    })
    const responseChunks = []
    const responseHeaders = new Map()
    let responseBytes = 0
    let responseTooLarge = false
    const maxInternalResponseBytes = 16 * 1024 * 1024
    const internalResponse = new Writable({
      write(chunk, encoding, callback) {
        internalResponse.headersSent = true
        const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding)
        responseBytes += value.length
        if (responseBytes <= maxInternalResponseBytes) responseChunks.push(value)
        else responseTooLarge = true
        callback()
      },
    })
    internalResponse.statusCode = 200
    internalResponse.headersSent = false
    internalResponse.setHeader = (name, value) => responseHeaders.set(String(name).toLowerCase(), value)
    internalResponse.getHeader = (name) => responseHeaders.get(String(name).toLowerCase())
    internalResponse.writeHead = (status, headers = {}) => {
      internalResponse.statusCode = status
      for (const [name, value] of Object.entries(headers)) internalResponse.setHeader(name, value)
      internalResponse.headersSent = true
      return internalResponse
    }
    const writableEnd = internalResponse.end.bind(internalResponse)
    internalResponse.end = (...args) => {
      internalResponse.headersSent = true
      return writableEnd(...args)
    }
    await middleware(internalRequest, internalResponse, () => { internalResponse.statusCode = 404; internalResponse.end(JSON.stringify({ error: 'این مسیر مدیریتی وجود ندارد.' })) })
    if (!internalResponse.writableFinished) {
      await new Promise((resolve, reject) => {
        internalResponse.once('finish', resolve)
        internalResponse.once('error', reject)
      })
    }
    if (responseTooLarge) return { status: 413, body: { error: 'پاسخ فایل بزرگ‌تر از حد مجاز MCP است.' } }
    const bytes = Buffer.concat(responseChunks)
    const contentType = String(responseHeaders.get('content-type') || '')
    let parsed = bytes
    if (/\bjson\b/i.test(contentType)) {
      try { parsed = JSON.parse(bytes.toString('utf8')) } catch { parsed = bytes.toString('utf8') }
    } else if (!contentType || /^(?:text\/|application\/(?:xml|javascript|x-www-form-urlencoded))/i.test(contentType)) {
      parsed = bytes.toString('utf8')
    }
    return { status: internalResponse.statusCode, body: parsed, contentType }
  }

  mcpGateway = createArcpolMcpGateway({
    projectRoot,
    database,
    validateAdminLogin: async (username, password) => (await verifyAdminCredentials(String(username || '').trim(), String(password || ''))) === true,
    callAdminApi,
  })

  return {
    name: 'arcpol-local-admin-api',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
  }
}

function emptyOverrides() {
  return {
    version: 1,
    projects: { patches: {}, deleted: [], added: [] },
    articles: { patches: {}, deleted: [], added: [] },
    articleDetails: { patches: {}, deleted: [], added: [] },
    siteContent: null,
    seo: { pages: {} },
  }
}

export function validateCustomPages(value, previous) {
  const slugs = new Set(), ids = new Set()
  for (const record of value.customPages || []) {
    const bad = (message) => { throw Object.assign(new Error(message), { status: 400 }) }
    if (!record || typeof record !== 'object' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.slug || '') || record.slug.length > 100) bad('آدرس صفحه باید از حروف کوچک انگلیسی، عدد و خط تیره تشکیل شود.')
    if (slugs.has(record.slug) || ids.has(record.id) || !/^[a-zA-Z0-9-]{1,100}$/.test(String(record.id || ''))) bad('شناسه و آدرس صفحه باید یکتا باشند.')
    ids.add(record.id); slugs.add(record.slug)
    if (typeof record.title !== 'string' || !record.title.trim() || record.title.length > 180 || !['draft', 'published'].includes(record.adminStatus)) bad('عنوان یا وضعیت صفحه معتبر نیست.')
    if (typeof record.description !== 'string' || record.description.length > 1000 || !Array.isArray(record.paragraphs) || record.paragraphs.some((p) => typeof p !== 'string' || p.length > 20000)) bad('ساختار متن صفحه معتبر نیست.')
    if (record.image && (!record.image.startsWith('/') || record.image.startsWith('//') || record.image.startsWith('/api/'))) bad('تصویر باید عمومی و متعلق به همین سایت باشد.')
    const old = previous?.customPages?.find((p) => p.id === record.id)
    if (old?.publishedAt && old.slug !== record.slug) bad('برای حفظ آدرس گوگل، آدرس صفحه پس از اولین انتشار ثابت است.')
    if (old?.publishedAt) record.publishedAt = old.publishedAt
    if (record.adminStatus === 'published' && !record.publishedAt) record.publishedAt = new Date().toISOString()
    if (record.en && (typeof record.en.title !== 'string' || typeof record.en.description !== 'string' || !Array.isArray(record.en.paragraphs) || record.en.paragraphs.some((p) => typeof p !== 'string' || p.length > 20000))) bad('ساختار ترجمهٔ انگلیسی صفحه معتبر نیست.')
    if (record.en?.published && (!record.en.title.trim() || !record.en.description.trim() || !record.en.paragraphs.length)) bad('پیش از انتشار انگلیسی، عنوان، توضیح و متن ترجمه را کامل کنید.')
  }
  for (const [route, content] of Object.entries(value.translations?.en || {})) {
    if (!route.startsWith('/') || route.startsWith('//') || route.includes('?') || route.includes('#') || !content || typeof content !== 'object' || Array.isArray(content)) throw Object.assign(new Error('مسیر یا ترجمهٔ صفحه معتبر نیست.'), { status: 400 })
    if (['title', 'description'].some((k) => content[k] !== undefined && (typeof content[k] !== 'string' || content[k].length > 1000)) || (content.paragraphs && (!Array.isArray(content.paragraphs) || content.paragraphs.some((p) => typeof p !== 'string' || p.length > 20000)))) throw Object.assign(new Error('متن ترجمهٔ صفحه معتبر نیست.'), { status: 400 })
  }
}
