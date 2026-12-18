import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import { PassThrough } from 'node:stream'
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from 'undici'
import { emptyAdminOverrides } from '../src/admin-data.js'
import { createSeoPageCatalog, automaticProjectSeo, resolveSeoMetadata, seoStructuredData } from '../src/seo-pages.js'
import { localizedPath, stripLocale, pathLocale } from '../src/locale-paths.js'
import { publishableDocuments } from './public-content.mjs'
import { validateCustomPages, validOverrides, localAdminApi } from './local-admin-api.mjs'
import { seal, unseal, reportRange, validateSiteUrl, createGoogleServices } from './google-services.mjs'
const origin = 'https://arcpol.com'
const project = { id: 1, code: 'G-001', source: 'field-reports', type: 'نظارت', usage: 'مسکونی', services: ['نظارت'], images: ['/test.jpg'], timeline: [{ title: 'گزارش کارگاهی', date: '2024-01-01T00:00:00Z', image: '/test.jpg' }] }
const documents = () => ({ siteData: { projects: [], articles: [{ id: 1, title: 'فورجینگ', excerpt: 'متن آرشیو' }] }, articleDetails: [{ id: 1, paragraphs: ['متن'], files: [] }, { id: 99, paragraphs: ['private orphan'] }], telegramProjects: [project], telegramReports: [], telegramSyncMeta: {}, adminOverrides: emptyAdminOverrides() })

test('locale URLs are stable and queries are preserved without duplicate language parameters', () => {
  assert.equal(localizedPath('/services/?service=a&lang=en', 'en'), '/en/services/?service=a')
  assert.equal(localizedPath('/en/', 'fa'), '/')
  assert.equal(localizedPath('/en/projects/12/', 'en'), '/en/projects/12/')
  assert.equal(localizedPath('/admin/', 'en'), '/admin/')
  assert.equal(pathLocale('/engineering/'), 'fa'); assert.equal(stripLocale('/en/articles/1/'), '/articles/1/')
})
test('automatic project SEO is unique, follows edited scope and respects manual SEO', () => {
  const a = automaticProjectSeo(project), b = automaticProjectSeo({ ...project, usage: 'تجاری', services: ['اجرا'] })
  assert.notEqual(a.description, b.description); assert.match(b.description, /تجاری/)
  assert.match(automaticProjectSeo(project, 'en').description, /residential/)
  assert.notEqual(automaticProjectSeo({ ...project, code: '', id: 2 }).title, automaticProjectSeo({ ...project, code: '', id: 3 }).title)
  const p = createSeoPageCatalog({ projects: [project] }).find((p) => p.path === '/projects/1')
  assert.equal(resolveSeoMetadata(p, { '/projects/1': { title: 'عنوان دستی' } }).title, 'عنوان دستی')
  assert.equal(resolveSeoMetadata(p).description, a.description)
})
test('all main pages have authored previews in both languages and safe structured data', () => {
  const catalog = createSeoPageCatalog()
  for (const locale of ['fa', 'en']) for (const route of ['/', '/services', '/contact', '/about', '/projects', '/articles', '/building', '/feedback']) {
    const p = catalog.find((p) => p.basePath === route && p.locale === locale)
    assert.ok(p.title && p.description.length >= 100, `${locale} ${route}: complete description`)
    assert.equal(seoStructuredData(p, origin)['@graph'].find((s) => s['@type'] === 'WebPage').url, origin + localizedPath(p.path, locale))
    assert.equal(p.indexable, true)
  }
  assert.ok(catalog.filter((p) => p.basePath === '/portal').every((p) => !p.indexable))
})
test('public snapshot never includes drafts, deleted records, orphan details or private URLs', () => {
  const d = documents(); d.adminOverrides.projects.added.push({ id: 100, adminStatus: 'draft', description: 'private draft token' })
  d.adminOverrides.articles.deleted = ['1']; d.adminOverrides.siteContent = { siteMedia: { team: '/api/admin/private-media/preview/a.jpg' } }
  const result = publishableDocuments(d), text = JSON.stringify(result.bootstrap)
  assert.equal(result.projects.length, 1); assert.equal(result.bootstrap.articleDetails.length, 0)
  assert.ok(!text.includes('private draft token')); assert.ok(!text.includes('/api/admin/'))
  assert.deepEqual(result.bootstrap.adminOverrides.projects, { patches: {}, deleted: [], added: [] })
})
test('standalone pages validate drafts, English publication, stable slugs and duplicate IDs', () => {
  const v = emptyAdminOverrides(), page = { id: 'test', slug: 'new-page', title: 'صفحه', description: 'توضیح', paragraphs: ['متن'], adminStatus: 'published', en: { title: 'Page', description: 'Description', paragraphs: ['Content'], published: true } }
  v.customPages.push(page); assert.equal(validOverrides(v), true); validateCustomPages(v, emptyAdminOverrides()); assert.ok(page.publishedAt)
  const changed = structuredClone(v); changed.customPages[0].slug = 'renamed'; assert.throws(() => validateCustomPages(changed, v), /ثابت/)
  const unchanged = structuredClone(v); delete unchanged.customPages[0].publishedAt; validateCustomPages(unchanged, v); assert.equal(unchanged.customPages[0].publishedAt, page.publishedAt)
  const bad = structuredClone(v); bad.customPages.push({ ...page, id: 'other' }); assert.throws(() => validateCustomPages(bad, v), /یکتا/)
  const catalog = createSeoPageCatalog({ customPages: [page] }); assert.ok(catalog.find((p) => p.path === '/en/pages/new-page').indexable)
  page.en.published = false; assert.equal(createSeoPageCatalog({ customPages: [page] }).find((p) => p.locale === 'en' && p.type === 'custom').indexable, false)
})
test('reports compare equal length date ranges and reject invalid or future dates', () => {
  const range = reportRange(new URLSearchParams({ days: '7', end: '2026-11-16' }), new Date('2026-11-17T12:00Z'))
  assert.deepEqual(range.previous, { startDate: '2026-11-03', endDate: '2026-11-09' })
  for (const input of ['days=NaN', 'start=bad&end=2026-11-16', 'start=2026-02-30&end=2026-11-16', 'start=2026-11-18&end=2026-11-19']) assert.throws(() => reportRange(new URLSearchParams(input), new Date('2026-11-17T12:00Z')))
})
test('tokens are encrypted with authentication; foreign Search Console properties are rejected', () => {
  const key = crypto.randomBytes(32), encrypted = seal({ refresh_token: 'private-canary' }, key)
  assert.ok(!encrypted.includes('private-canary')); assert.deepEqual(unseal(encrypted, key), { refresh_token: 'private-canary' })
  assert.throws(() => unseal(encrypted, crypto.randomBytes(32)))
  assert.equal(validateSiteUrl('sc-domain:arcpol.com', origin), 'sc-domain:arcpol.com')
  assert.throws(() => validateSiteUrl('https://arcpol.com.evil.test/', origin))
})
test('OAuth is bound to the browser, one use only, and stores encrypted credentials', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-google-'))
  await fs.writeFile(path.join(root, '.env.google'), 'GOOGLE_CLIENT_ID=test-client\nGOOGLE_CLIENT_SECRET=server-secret\n')
  const mock = new MockAgent(); mock.disableNetConnect(); const original = getGlobalDispatcher(); setGlobalDispatcher(mock)
  const readJson = async (req) => { const parts = []; for await (const p of req) parts.push(p); return JSON.parse(Buffer.concat(parts)) }
  const services = createGoogleServices({ root, database: { isConfigured: async () => false }, readJson, publish: async () => {}, origin })
  const server = http.createServer((req, res) => services.handle(req, res, new URL(req.url, origin)))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  // node:http intentionally does not use the mocked outbound Google transport.
  const call = (route, method = 'GET', cookie) => new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: '/api/admin/google/' + route, method, headers: cookie ? { Cookie: cookie } : {} }, (res) => { const chunks = []; res.on('data', (b) => chunks.push(b)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() })) }); req.on('error', reject); req.end()
  })
  try {
    const begin = await call('connect', 'POST'), auth = new URL(JSON.parse(begin.body).url), state = auth.searchParams.get('state'), cookie = begin.headers['set-cookie'][0].split(';')[0]
    assert.equal(auth.searchParams.get('code_challenge_method'), 'S256'); assert.ok(!begin.body.includes('server-secret'))
    const invalid = await call(`callback?state=${state}&code=code`); assert.equal(invalid.status, 400)
    mock.get('https://oauth2.googleapis.com').intercept({ path: '/token', method: 'POST' }).reply(200, { access_token: 'access-canary', refresh_token: 'refresh-canary', expires_in: 3600 }, { headers: { 'Content-Type': 'application/json' } })
    const complete = await call(`callback?state=${state}&code=code`, 'GET', cookie); assert.equal(complete.status, 303)
    const saved = await fs.readFile(path.join(root, '.local-data/google-connection.json'), 'utf8'); assert.ok(!saved.includes('refresh-canary'))
    const status = await call('status'); assert.equal(JSON.parse(status.body).connected, true); assert.ok(!status.body.includes('canary'))
    const replay = await call(`callback?state=${state}&code=code`, 'GET', cookie); assert.equal(replay.status, 400)
    mock.assertNoPendingInterceptors()
  } finally { await new Promise((r) => server.close(r)); setGlobalDispatcher(original); await mock.close(); await fs.rm(root, { recursive: true, force: true }) }
})
test('admin middleware rejects remote hosts and cross-origin writes', async () => {
  let middleware
  localAdminApi(process.cwd()).configureServer({ middlewares: { use: (fn) => { middleware = fn } } })
  const response = () => ({ headers: {}, setHeader(k,v) { this.headers[k] = v }, end(v) { this.body = v } })
  const remote = response(); await middleware({ url: '/api/admin/content', method: 'GET', socket: { remoteAddress: '8.8.8.8' }, headers: { host: 'arcpol.localhost' } }, remote, () => {}); assert.equal(remote.statusCode, 403)
  const cross = response(); await middleware({ url: '/api/admin/content', method: 'PUT', socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost:8000', origin: 'https://evil.test' } }, cross, () => {}); assert.equal(cross.statusCode, 403)
})

test('remote administration requires the trusted proxy key for local API calls', async () => {
  const oldRemote = process.env.ARCPOL_REMOTE_ADMIN
  const oldKey = process.env.ARCPOL_ADMIN_PROXY_KEY
  process.env.ARCPOL_REMOTE_ADMIN = 'true'
  process.env.ARCPOL_ADMIN_PROXY_KEY = 'test-only-proxy-key'
  try {
    let middleware
    localAdminApi(process.cwd()).configureServer({ middlewares: { use: (fn) => { middleware = fn } } })
    const response = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v }, end(v) { this.body = v } })
    const request = (key) => ({ url: '/api/admin/unknown-probe', method: 'GET', socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'arcpol.localhost', ...(key ? { 'x-arcpol-admin-proxy-key': key } : {}) } })
    const missing = response(); await middleware(request(), missing, () => {}); assert.equal(missing.statusCode, 403)
    const wrong = response(); await middleware(request('wrong'), wrong, () => {}); assert.equal(wrong.statusCode, 403)
    const valid = response(); await middleware(request('test-only-proxy-key'), valid, () => {}); assert.equal(valid.statusCode, 401)
  } finally {
    if (oldRemote === undefined) delete process.env.ARCPOL_REMOTE_ADMIN; else process.env.ARCPOL_REMOTE_ADMIN = oldRemote
    if (oldKey === undefined) delete process.env.ARCPOL_ADMIN_PROXY_KEY; else process.env.ARCPOL_ADMIN_PROXY_KEY = oldKey
  }
})

test('admin login issues an HttpOnly session and protects admin endpoints', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-admin-login-'))
  const credentialFile = path.join(directory, 'admin-login.json')
  const password = 'test-password-for-login'
  const salt = crypto.randomBytes(24)
  const iterations = 310000
  const hash = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256')
  await fs.writeFile(credentialFile, JSON.stringify({ username: 'test-admin', salt: salt.toString('base64'), hash: hash.toString('base64'), iterations }))
  const oldRemote = process.env.ARCPOL_REMOTE_ADMIN
  const oldKey = process.env.ARCPOL_ADMIN_PROXY_KEY
  const oldCredentialFile = process.env.ARCPOL_ADMIN_LOGIN_FILE
  process.env.ARCPOL_REMOTE_ADMIN = 'true'
  process.env.ARCPOL_ADMIN_PROXY_KEY = 'test-only-proxy-key'
  process.env.ARCPOL_ADMIN_LOGIN_FILE = credentialFile
  try {
    let middleware
    localAdminApi(process.cwd()).configureServer({ middlewares: { use: (fn) => { middleware = fn } } })
    const response = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v }, end(v) { this.body = v } })
    const request = ({ url, method = 'GET', body, cookie, origin = 'https://arcpol.com' }) => {
      const result = new PassThrough()
      result.url = url
      result.method = method
      result.socket = { remoteAddress: '127.0.0.1' }
      result.headers = { host: 'arcpol.localhost', origin, 'x-arcpol-admin-proxy-key': 'test-only-proxy-key', ...(cookie ? { cookie } : {}) }
      if (body !== undefined) result.end(JSON.stringify(body))
      return result
    }
    const login = response()
    await middleware(request({ url: '/api/admin/login', method: 'POST', body: { username: 'test-admin', password } }), login, () => {})
    assert.equal(login.statusCode, 200)
    assert.match(login.headers['Set-Cookie'], /HttpOnly; SameSite=Strict/)
    const cookie = login.headers['Set-Cookie'].split(';')[0]
    const session = response()
    await middleware(request({ url: '/api/admin/session', cookie }), session, () => {})
    assert.deepEqual(JSON.parse(session.body), { authenticated: true })
    const protectedResponse = response()
    await middleware(request({ url: '/api/admin/unknown-probe', cookie }), protectedResponse, () => {})
    assert.equal(protectedResponse.statusCode, 404)
  } finally {
    if (oldRemote === undefined) delete process.env.ARCPOL_REMOTE_ADMIN; else process.env.ARCPOL_REMOTE_ADMIN = oldRemote
    if (oldKey === undefined) delete process.env.ARCPOL_ADMIN_PROXY_KEY; else process.env.ARCPOL_ADMIN_PROXY_KEY = oldKey
    if (oldCredentialFile === undefined) delete process.env.ARCPOL_ADMIN_LOGIN_FILE; else process.env.ARCPOL_ADMIN_LOGIN_FILE = oldCredentialFile
    await fs.rm(directory, { recursive: true, force: true })
  }
})
