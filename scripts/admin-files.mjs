import fs from 'node:fs/promises'
import { constants } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pipeline } from 'node:stream/promises'

const siteRoots = new Map([
  ['Uploads', 'uploaded'], ['uploads', 'uploaded'], ['telegram', 'uploaded'],
  ['catalog-projects', 'catalog'], ['optimized', 'optimized'], ['images', 'site'],
  ['documents', 'site'], ['source-assets', 'source'], ['icons', 'site'],
  ['fonts', 'technical'], ['assets', 'technical'], ['content', 'technical'], ['sitemaps', 'technical'],
])
const rootFiles = new Set(['favicon.svg', 'empty-image.svg', 'share-preview.svg', 'share-preview.png',
  'share-preview-v6.png', 'share-preview-v7.png', 'share-preview-v8.png', 'manifest.webmanifest', 'robots.txt', 'bootstrap.js', 'sw.js', 'sitemap.xml', 'offline.html'])
const privateRoots = {
  team: ['tmp/private-team-assets', 'private'],
  attachments: ['.local-data/attachments', 'private'],
  'team-backup': ['.local-data/private-team-media-backup', 'backup'],
  'team-trash': ['.local-data/private-team-media-trash', 'trash'],
}
const types = {
  image: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg', 'heic', 'heif', 'bmp', 'tif', 'tiff', 'ico'],
  document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'zip', 'rar', '7z', 'dwg', 'dxf'],
  video: ['mp4', 'webm', 'mov', 'm4v'], audio: ['mp3', 'wav', 'ogg', 'm4a'],
  font: ['woff', 'woff2', 'ttf', 'otf'], technical: ['js', 'css', 'webmanifest', 'xml', 'json', 'html'],
}
const typeMap = new Map(Object.entries(types).flatMap(([type, exts]) => exts.map(ext => ['.' + ext, type])))
const uploadExtensions = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.avif', '.docx', '.xlsx', '.pptx', '.zip', '.txt', '.csv'])
const previewTypes = new Map([['.jpg','image/jpeg'], ['.jpeg','image/jpeg'], ['.png','image/png'], ['.webp','image/webp'],
  ['.avif','image/avif'], ['.gif','image/gif'], ['.svg','image/svg+xml'], ['.ico','image/x-icon']])
const maxBytes = 12 * 1024 * 1024
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const hashImage = /^[a-f0-9]{16}$/
const sourceSvg = /^[a-f0-9]{16}-svg-\d+$/
const caches = new Map()
const priority = { uploaded: 0, managed: 1, private: 2, catalog: 3, optimized: 4, site: 5, source: 6, technical: 8, workspace: 9, backup: 10, trash: 11 }
const problem = (status, message) => Object.assign(new Error(message), { status })
const ext = name => path.extname(name).toLowerCase()
function fileType(name) {
  if (hashImage.test(name) || sourceSvg.test(name)) return 'image'
  return typeMap.get(ext(name)) || 'other'
}
function safeName(value) {
  const name = String(value || '').normalize('NFC').trim()
  if (!name || name.length > 150 || /[\u0000-\u001f\u007f/\\]/u.test(name) || name.startsWith('.') || !typeMap.has(ext(name))) {
    throw problem(400, 'نام یا پسوند فایل معتبر نیست.')
  }
  return name
}
function managedId(value) {
  const id = String(value || '').replace(/^managed:/, '')
  if (!uuid.test(id)) throw problem(404, 'فایل پیدا نشد.')
  return id
}
function safeParts(value) {
  const parts = String(value || '').split('/')
  if (!parts.length || parts.some(p => !p || p.startsWith('.') || /[\u0000-\u001f\u007f\\]/u.test(p)) || parts.length > 16) throw problem(404, 'فایل پیدا نشد.')
  return parts
}
function publicPath(value) {
  const parts = safeParts(value), name = parts.at(-1)
  if (parts.length === 1 ? !(rootFiles.has(name) || hashImage.test(name)) : !siteRoots.has(parts[0])) throw problem(404, 'فایل پیدا نشد.')
  if (!typeMap.has(ext(name)) && !hashImage.test(name) && !sourceSvg.test(name)) throw problem(404, 'فایل پیدا نشد.')
  return parts.join('/')
}
async function checkedFile(root, rel) {
  try {
    const realRoot = await fs.realpath(root), target = path.join(realRoot, rel)
    if (await fs.realpath(target) !== target) throw new Error('symlink')
    const stat = await fs.lstat(target)
    if (!stat.isFile()) throw new Error('not a file')
    return { target, stat }
  } catch { throw problem(404, 'فایل پیدا نشد.') }
}
function item(id, name, stat, kind, origin, publicPath = '') {
  return { id, name, kind, origin, type: fileType(name), preview: previewTypes.has(ext(name)) || hashImage.test(name) || sourceSvg.test(name), bytes: stat?.size ?? null, updatedAt: stat?.mtime.toISOString() ?? null, ...(publicPath ? { path: '/' + publicPath } : {}) }
}
async function walk(root, starts, make) {
  const result = []
  async function visit(dir, rel) {
    let entries
    try { entries = await fs.readdir(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const next = rel ? rel + '/' + entry.name : entry.name, target = path.join(dir, entry.name)
      if (entry.isDirectory()) { await visit(target, next); continue }
      if (!entry.isFile()) continue
      try {
        const value = make(next, entry.name)
        if (value) result.push(item(value.id, entry.name, null, value.kind, value.origin, value.path))
      } catch {}
    }
  }
  for (const start of starts) {
    try {
      const dir = path.join(root, start)
      if ((await fs.lstat(dir)).isDirectory()) await visit(dir, start)
    } catch {}
  }
  return result
}
async function listPublic(root, kind) {
  const items = await walk(root, [...siteRoots.keys()], (rel, name) => {
    publicPath(rel)
    return { id: kind + ':' + rel, kind, origin: kind === 'workspace' ? 'workspace' : siteRoots.get(rel.split('/')[0]), path: rel }
  })
  // Root assets are explicitly limited. Do not enumerate generated HTML or configuration.
  let entries = []
  try { entries = await fs.readdir(root, { withFileTypes: true }) } catch {}
  for (const entry of entries) {
    if (!entry.isFile() || !(rootFiles.has(entry.name) || hashImage.test(entry.name))) continue
    try {
      items.push(item(kind + ':' + entry.name, entry.name, null, kind,
        kind === 'workspace' ? 'workspace' : hashImage.test(entry.name) || fileType(entry.name) === 'image' ? 'site' : 'technical', entry.name))
    } catch {}
  }
  return items
}
async function listPrivate(projectRoot) {
  const result = []
  for (const [key, [relative, origin]] of Object.entries(privateRoots)) {
    const root = path.join(projectRoot, relative)
    let entries
    try { if (!(await fs.lstat(root)).isDirectory()) continue; entries = await fs.readdir(root, { withFileTypes: true }) } catch { continue }
    // walk from the parent so the same symlink-free traversal is used for nested attachments.
    const parent = path.dirname(root), folder = path.basename(root)
    const files = await walk(parent, [folder], (rel, name) => {
      if (!typeMap.has(ext(name))) return null
      return { id: 'private:' + key + '/' + rel.slice(folder.length + 1), kind: 'private', origin }
    })
    result.push(...files)
  }
  return result
}
async function readMeta(base, id, area) {
  try {
    const meta = JSON.parse(await fs.readFile(path.join(base, area, managedId(id), 'meta.json'), 'utf8'))
    const name = safeName(meta.name)
    return { ...meta, name, id: (area === 'trash' ? 'trash:' : 'managed:') + managedId(id),
      kind: area === 'trash' ? 'trash' : 'managed', origin: area === 'trash' ? 'trash' : 'managed', type: fileType(name), preview: previewTypes.has(ext(name)) }
  } catch { throw problem(404, 'فایل پیدا نشد.') }
}
async function listManaged(base, area) {
  let entries
  try { entries = await fs.readdir(path.join(base, area), { withFileTypes: true }) } catch { return [] }
  const items = await Promise.all(entries.filter(e => e.isDirectory() && uuid.test(e.name)).map(e => readMeta(base, e.name, area).catch(() => null)))
  return items.filter(Boolean).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))
}
async function createFile(base, name, data) {
  const id = randomUUID(), dir = path.join(base, 'active', id)
  const meta = { name: safeName(name), bytes: data.length, updatedAt: new Date().toISOString() }
  await fs.mkdir(dir, { recursive: true, mode: 0o700 })
  try {
    await fs.writeFile(path.join(dir, 'data'), data, { flag: 'wx', mode: 0o600 })
    await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta), { flag: 'wx', mode: 0o600 })
  } catch (error) { await fs.rm(dir, { recursive: true, force: true }); throw error }
  return readMeta(base, id, 'active')
}
async function openFile({ base, siteRoot, projectRoot }, id) {
  if (id.startsWith('site:') || id.startsWith('workspace:')) {
    const workspace = id.startsWith('workspace:'), rel = publicPath(id.slice(workspace ? 10 : 5))
    return { ...(await checkedFile(workspace ? path.join(projectRoot, 'public') : siteRoot, rel)), name: path.basename(rel) }
  }
  if (id.startsWith('private:')) {
    const parts = safeParts(id.slice(8)), key = parts.shift()
    if (!Object.hasOwn(privateRoots, key) || !parts.length || !typeMap.has(ext(parts.at(-1)))) throw problem(404, 'فایل پیدا نشد.')
    const root = privateRoots[key]
    return { ...(await checkedFile(path.join(projectRoot, root[0]), parts.join('/'))), name: parts.at(-1) }
  }
  const area = id.startsWith('trash:') ? 'trash' : 'active'
  const value = area === 'trash' ? id.slice(6) : id
  if (area === 'active' && !id.startsWith('managed:')) throw problem(404, 'فایل پیدا نشد.')
  const meta = await readMeta(base, value, area)
  return { target: path.join(base, area, managedId(value), 'data'), name: meta.name, bytes: meta.bytes, updatedAt: meta.updatedAt }
}
async function hydrate(config, file) {
  if (file.bytes != null) return file
  try {
    const { stat } = await openFile(config, file.id)
    file.bytes = stat.size
    file.updatedAt = stat.mtime.toISOString()
  } catch {}
  return file
}
async function hydrateMany(config, files) {
  for (let i = 0; i < files.length; i += 64) await Promise.all(files.slice(i, i + 64).map(f => hydrate(config, f)))
  return files
}
function validSignature(buffer, extension) {
  const head = buffer.subarray(0, 16)
  if (extension === '.pdf') return head.subarray(0, 5).toString() === '%PDF-'
  if (extension === '.jpg' || extension === '.jpeg') return head[0] === 255 && head[1] === 216 && head[2] === 255
  if (extension === '.png') return head.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
  if (extension === '.webp') return head.subarray(0, 4).toString() === 'RIFF' && head.subarray(8, 12).toString() === 'WEBP'
  if (extension === '.avif') return head.subarray(4, 8).toString() === 'ftyp' && /avif|avis/.test(head.subarray(8).toString())
  if (['.zip', '.docx', '.xlsx', '.pptx'].includes(extension)) return head.subarray(0, 4).equals(Buffer.from([80,75,3,4]))
  if (['.txt', '.csv'].includes(extension)) {
    try { return !new TextDecoder('utf-8', { fatal: true }).decode(buffer).includes('\0') } catch { return false }
  }
  return false
}
export function invalidateAdminFiles(siteRoot, projectRoot) {
  caches.delete(siteRoot + '|' + projectRoot)
}
async function inventory(config, refresh = false) {
  const key = config.siteRoot + '|' + config.projectRoot
  if (refresh) caches.delete(key)
  let cache = caches.get(key)
  if (!cache || Date.now() - cache.time > 300000) {
    const promise = (async () => {
      const [site, workspace, privateFiles] = await Promise.all([
        listPublic(config.siteRoot, 'site'), listPublic(path.join(config.projectRoot, 'public'), 'workspace'), listPrivate(config.projectRoot),
      ])
      return [...site, ...workspace, ...privateFiles]
    })()
    cache = { time: Date.now(), promise }
    caches.set(key, cache)
    promise.catch(() => { if (caches.get(key) === cache) caches.delete(key) })
  }
  const [discovered, managed, trash] = await Promise.all([cache.promise, listManaged(config.base, 'active'), listManaged(config.base, 'trash')])
  return [...discovered, ...managed, ...trash]
}
function matchesScope(f, scope) {
  if (scope === 'all') return !['trash', 'backup'].includes(f.origin)
  return f.origin === scope
}
function searchItems(items, params) {
  const scope = params.get('scope') || 'all', type = params.get('type') || 'all'
  const q = (params.get('q') || '').trim().toLocaleLowerCase('fa').slice(0, 200)
  const offset = Math.max(0, Math.min(1000000, Number.parseInt(params.get('offset')) || 0))
  const limit = Math.max(1, Math.min(100, Number.parseInt(params.get('limit')) || 48))
  const scopes = ['all', 'uploaded', 'managed', 'private', 'catalog', 'optimized', 'site', 'source', 'workspace', 'technical', 'backup', 'trash']
  const counts = Object.fromEntries(scopes.map(s => [s, items.filter(f => matchesScope(f, s)).length]))
  const filtered = items.filter(f => matchesScope(f, scope) && (type === 'all' || f.type === type)
    && (!q || (f.name + ' ' + (f.path || '')).toLocaleLowerCase('fa').includes(q)))
  filtered.sort((a,b) => (priority[a.origin] ?? 9) - (priority[b.origin] ?? 9) || a.name.localeCompare(b.name, 'fa') || a.id.localeCompare(b.id))
  return { items: filtered.slice(offset, offset + limit), total: filtered.length, counts, offset, limit }
}
export async function handleAdminFiles(request, response, url, config) {
  const { base, readJson, sendJson } = config
  const route = url.pathname
  if (route === '/api/admin/files' && request.method === 'GET') {
    const all = await inventory(config, url.searchParams.get('refresh') === '1')
    if (!url.search) {
      const managed = all.filter(f => f.kind === 'managed'), trash = all.filter(f => f.origin === 'trash')
      const site = all.filter(f => f.kind === 'site' && /^\/(?:Uploads|uploads|images|documents|source-assets)\//.test(f.path || ''))
      await hydrateMany(config, [...managed, ...trash, ...site])
      return sendJson(response, 200, { managed, trash, site })
    }
    const result = searchItems(all, url.searchParams)
    await hydrateMany(config, result.items)
    return sendJson(response, 200, result)
  }
  if (route === '/api/admin/files/info' && request.method === 'GET') {
    const id = url.searchParams.get('id') || ''
    const found = (await inventory(config)).find(f => f.id === id)
    if (!found) throw problem(404, 'فایل پیدا نشد.')
    return sendJson(response, 200, await hydrate(config, found))
  }
  if (['/api/admin/files/download', '/api/admin/files/preview'].includes(route) && request.method === 'GET') {
    const file = await openFile(config, url.searchParams.get('id') || '')
    const mime = previewTypes.get(ext(file.name)) || (hashImage.test(file.name) || sourceSvg.test(file.name) ? 'image/svg+xml' : '')
    const preview = route.endsWith('/preview')
    if (preview && !mime) throw problem(404, 'پیش‌نمایش این فایل در دسترس نیست.')
    let handle
    try { handle = await fs.open(file.target, constants.O_RDONLY | constants.O_NOFOLLOW) } catch { throw problem(404, 'فایل پیدا نشد.') }
    try {
      if (!(await handle.stat()).isFile()) throw problem(404, 'فایل پیدا نشد.')
      response.setHeader('Content-Type', preview ? mime : 'application/octet-stream')
      response.setHeader('Content-Disposition', (preview ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(file.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)))
      response.setHeader('Cache-Control', 'no-store')
      response.setHeader('X-Content-Type-Options', 'nosniff')
      response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
      await pipeline(handle.createReadStream(), response)
    } finally { await handle.close().catch(() => {}) }
    return true
  }
  if (route === '/api/admin/files' && request.method === 'POST') {
    const input = await readJson(request, Math.ceil(maxBytes * 1.4) + 65536)
    const name = safeName(input.name), extension = ext(name)
    if (!uploadExtensions.has(extension) || typeof input.data !== 'string' || input.data.length > Math.ceil(maxBytes / 3) * 4
      || !/^[A-Za-z0-9+/]*={0,2}$/.test(input.data)) throw problem(400, 'نوع یا حجم فایل مجاز نیست.')
    const data = Buffer.from(input.data, 'base64')
    if (!data.length || data.length > maxBytes || !validSignature(data, extension)) throw problem(400, 'محتوای فایل معتبر نیست یا حجم آن بیش از ۱۲ مگابایت است.')
    return sendJson(response, 201, await createFile(base, name, data))
  }
  if (route === '/api/admin/files/copy' && request.method === 'POST') {
    const input = await readJson(request, 16384)
    if (!/^(site|workspace|private):/.test(String(input.id || ''))) throw problem(400, 'فایل منبع را انتخاب کنید.')
    const file = await openFile(config, input.id)
    const handle = await fs.open(file.target, constants.O_RDONLY | constants.O_NOFOLLOW)
    try {
      const stat = await handle.stat()
      if (!stat.isFile() || stat.size > maxBytes) throw problem(400, 'حجم فایل برای کپی بیش از ۱۲ مگابایت است.')
      return sendJson(response, 201, await createFile(base, (hashImage.test(file.name) || sourceSvg.test(file.name)) ? file.name + '.svg' : file.name, await handle.readFile()))
    } finally { await handle.close() }
  }
  const match = route.match(/^\/api\/admin\/files\/([0-9a-f-]{36})(\/restore)?$/)
  if (match) {
    const id = managedId(match[1]), from = match[2] ? 'trash' : 'active'
    const meta = await readMeta(base, id, from)
    if (request.method === 'PATCH' && !match[2]) {
      const input = await readJson(request, 16384), name = safeName(input.name)
      if (ext(name) !== ext(meta.name)) throw problem(400, 'پسوند فایل را تغییر ندهید.')
      const dir = path.join(base, 'active', id), temp = path.join(dir, randomUUID() + '.tmp')
      await fs.writeFile(temp, JSON.stringify({ name, bytes: meta.bytes, updatedAt: new Date().toISOString() }), { flag: 'wx', mode: 0o600 })
      await fs.rename(temp, path.join(dir, 'meta.json'))
      return sendJson(response, 200, await readMeta(base, id, 'active'))
    }
    if ((request.method === 'DELETE' && !match[2]) || (request.method === 'POST' && match[2])) {
      const dest = match[2] ? 'active' : 'trash'
      await fs.mkdir(path.join(base, dest), { recursive: true, mode: 0o700 })
      await fs.rename(path.join(base, from, id), path.join(base, dest, id))
      return sendJson(response, 200, { saved: true })
    }
  }
  throw problem(404, 'این مسیر مدیریت فایل وجود ندارد.')
}
