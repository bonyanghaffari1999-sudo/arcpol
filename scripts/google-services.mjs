import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { ProxyAgent, fetch as httpFetch } from 'undici'
import { keywordPerformance } from './seo-workspace.mjs'

const SCOPES = ['https://www.googleapis.com/auth/webmasters', 'https://www.googleapis.com/auth/analytics.readonly']
const fail = (message, status = 400) => Object.assign(new Error(message), { status })
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)) }
export function seal(value, key) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const bytes = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return [iv, cipher.getAuthTag(), bytes].map((b) => b.toString('base64url')).join('.')
}
export function unseal(value, key) {
  const [iv, tag, bytes] = value.split('.').map((v) => Buffer.from(v, 'base64url'))
  const cipher = crypto.createDecipheriv('aes-256-gcm', key, iv); cipher.setAuthTag(tag)
  return JSON.parse(Buffer.concat([cipher.update(bytes), cipher.final()]).toString())
}
export function reportRange(params, today = new Date()) {
  const end = params.get('end') || new Date(today.getTime() - 86400000).toISOString().slice(0, 10)
  const days = Number(params.get('days') || 28)
  if (!Number.isInteger(days) || days < 1 || days > 481) throw fail('تعداد روزهای گزارش معتبر نیست.')
  const start = params.get('start') || new Date(Date.parse(end) - (days - 1) * 86400000).toISOString().slice(0, 10)
  if (![start, end].every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v) || start > end || (Date.parse(end) - Date.parse(start)) / 86400000 > 480 || end > today.toISOString().slice(0, 10)) throw fail('بازهٔ تاریخ معتبر نیست؛ حداکثر ۴۸۱ روز انتخاب کنید.')
  const length = Date.parse(end) - Date.parse(start) + 86400000
  return { startDate: start, endDate: end, previous: { startDate: new Date(Date.parse(start) - length).toISOString().slice(0, 10), endDate: new Date(Date.parse(start) - 86400000).toISOString().slice(0, 10) } }
}
export function validateSiteUrl(value, origin) {
  if (value === `sc-domain:${new URL(origin).hostname}`) return value
  try { const url = new URL(value); if (url.origin === origin && !url.username && !url.password && !url.search && !url.hash) return url.href } catch {}
  throw fail('Property باید متعلق به دامنهٔ همین سایت باشد.')
}

export async function readGoogleConfig(root) {
  const values = {}
  const source = await fs.readFile(path.join(root, '.env.google'), 'utf8').catch(() => '')
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*?)\s*$/)
    if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return { ...values, ...process.env }
}

export function createGoogleServices({ root, database, readJson, publish, seoWorkspace, origin = 'https://arcpol.com' }) {
  const directory = path.join(root, '.local-data')
  const pending = new Map(), cache = new Map()
  let refreshPromise, keyPromise
  async function encryptionKey(config) {
    if (config.GOOGLE_TOKEN_ENCRYPTION_KEY) {
      const key = Buffer.from(config.GOOGLE_TOKEN_ENCRYPTION_KEY, 'base64')
      if (key.length !== 32) throw fail('کلید رمزگذاری گوگل باید ۳۲ بایت به‌صورت base64 باشد.', 503)
      return key
    }
    if (!keyPromise) keyPromise = (async () => {
      await fs.mkdir(directory, { recursive: true, mode: 0o700 })
      const file = path.join(directory, 'google-token.key')
      try { await fs.writeFile(file, crypto.randomBytes(32), { flag: 'wx', mode: 0o600 }) } catch (e) { if (e.code !== 'EEXIST') throw e }
      return fs.readFile(file)
    })()
    return keyPromise
  }
  async function readConnection(config) {
    const raw = await database.isConfigured() ? await database.getDocument('google-connection') : await fs.readFile(path.join(directory, 'google-connection.json'), 'utf8').then(JSON.parse, () => null)
    return raw?.encrypted ? unseal(raw.encrypted, await encryptionKey(config)) : {}
  }
  async function saveConnection(config, value) {
    const record = { encrypted: seal(value, await encryptionKey(config)) }
    if (await database.isConfigured()) await database.putDocument('google-connection', record)
    else {
      await fs.mkdir(directory, { recursive: true, mode: 0o700 })
      const file = path.join(directory, 'google-connection.json'), tmp = `${file}.${crypto.randomUUID()}`
      await fs.writeFile(tmp, JSON.stringify(record), { mode: 0o600 }); await fs.rename(tmp, file)
    }
    cache.clear()
  }
  async function request(config, url, options = {}, retried = false) {
    const dispatcher = config.GOOGLE_HTTPS_PROXY ? new ProxyAgent(config.GOOGLE_HTTPS_PROXY) : undefined
    try {
      const response = await httpFetch(url, { ...options, dispatcher, signal: AbortSignal.timeout(60000) })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        if (!retried && [429, 500, 502, 503].includes(response.status)) {
          await new Promise((r) => setTimeout(r, 800))
          return request(config, url, options, true)
        }
        const messages = { 401: 'دسترسی گوگل منقضی شده است؛ دوباره متصل شوید.', 403: 'گوگل دسترسی را رد کرد؛ مجوز Property، فعال‌بودن API و اتصال شبکهٔ سرور را بررسی کنید.', 429: 'سهمیهٔ گوگل موقتاً پر شده است؛ کمی بعد تلاش کنید.' }
        throw fail(messages[response.status] || 'دریافت اطلاعات از گوگل انجام نشد؛ تنظیمات اتصال و شناسه‌ها را بررسی کنید.', response.status === 401 ? 401 : 502)
      }
      return body
    } catch (e) { if (e.status) throw e; throw fail('سرور به گوگل دسترسی ندارد یا زمان پاسخ تمام شد؛ تنظیم پراکسی خروجی در بخش راهنما موجود است.', 502) }
    finally { if (dispatcher) await dispatcher.close() }
  }
  async function connection(config) {
    let saved = await readConnection(config)
    if (!saved.refresh_token) throw fail('ابتدا حساب گوگل را متصل کنید.', 409)
    if (!saved.access_token || saved.expiresAt < Date.now() + 60000) {
      if (!refreshPromise) refreshPromise = (async () => {
        const tokens = await request(config, 'https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: config.GOOGLE_CLIENT_ID, client_secret: config.GOOGLE_CLIENT_SECRET, refresh_token: saved.refresh_token, grant_type: 'refresh_token' }) })
        saved = { ...saved, ...tokens, expiresAt: Date.now() + tokens.expires_in * 1000 }; await saveConnection(config, saved); return saved
      })().finally(() => { refreshPromise = null })
      saved = await refreshPromise
    }
    return saved
  }
  const api = async (config, saved, url, body, method = body ? 'POST' : 'GET') => request(config, url, { method, headers: { Authorization: `Bearer ${saved.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  async function cached(key, ttl, loader) {
    const previous = cache.get(key)
    if (previous && previous.until > Date.now()) return previous.value
    try {
      const data = await loader(), value = { ...data, fetchedAt: new Date().toISOString(), stale: false }
      if (cache.size > 200) cache.delete(cache.keys().next().value)
      cache.set(key, { value, until: Date.now() + ttl }); return value
    } catch (e) { if (previous) return { ...previous.value, stale: true, warning: e.message }; throw e }
  }
  async function properties(config, saved) {
    const results = await Promise.allSettled([
      api(config, saved, 'https://searchconsole.googleapis.com/webmasters/v3/sites'),
      api(config, saved, 'https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200'),
    ])
    if (results.every((r) => r.status === 'rejected')) throw results[0].reason
    const sites = results[0].status === 'fulfilled' ? results[0].value : {}
    const accounts = results[1].status === 'fulfilled' ? results[1].value : {}
    const warnings = results.filter((r) => r.status === 'rejected').map((r) => r.reason.message)
    const summaries = [...(accounts.accountSummaries || [])]
    let next = accounts.nextPageToken
    while (next) { const more = await api(config, saved, `https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200&pageToken=${encodeURIComponent(next)}`); summaries.push(...(more.accountSummaries || [])); next = more.nextPageToken }
    const relevantSites = (sites.siteEntry || []).filter((s) => { try { validateSiteUrl(s.siteUrl, origin); return s.permissionLevel !== 'siteUnverifiedUser' } catch { return false } })
    return { warnings, sites: relevantSites, properties: summaries.flatMap((a) => (a.propertySummaries || []).map((p) => ({ ...p, accountName: a.displayName }))) }
  }
  async function handle(req, res, url) {
    if (!url.pathname.startsWith('/api/admin/google/')) return false
    const config = await readGoogleConfig(root)
    const endpoint = url.pathname.slice('/api/admin/google/'.length)
    try {
      if (endpoint === 'status' && req.method === 'GET') {
        const saved = await readConnection(config)
        json(res, 200, { configured: Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET), connected: Boolean(saved.refresh_token), selection: saved.selection || {}, callbackUrl: `${origin}/api/admin/google/callback`, pageSpeedConfigured: Boolean(config.GOOGLE_PAGESPEED_API_KEY), proxyConfigured: Boolean(config.GOOGLE_HTTPS_PROXY) }); return true
      }
      if (endpoint === 'connect' && req.method === 'POST') {
        if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) throw fail('ابتدا GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET را در فایل خصوصی .env.google تنظیم کنید.', 503)
        for (const [key, item] of pending) if (item.until < Date.now()) pending.delete(key)
        if (pending.size > 100) throw fail('تعداد درخواست‌های اتصال زیاد است؛ کمی بعد تلاش کنید.', 429)
        const state = crypto.randomBytes(32).toString('base64url'), verifier = crypto.randomBytes(48).toString('base64url')
        pending.set(state, { verifier, until: Date.now() + 600000 })
        res.setHeader('Set-Cookie', `arcpol_google_state=${state}; HttpOnly; SameSite=Lax; Path=/api/admin/google/; Max-Age=600${origin.startsWith('https:') ? '; Secure' : ''}`)
        const params = new URLSearchParams({ client_id: config.GOOGLE_CLIENT_ID, redirect_uri: `${origin}/api/admin/google/callback`, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', state, code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url') })
        json(res, 200, { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` }); return true
      }
      if (endpoint === 'callback' && req.method === 'GET') {
        res.setHeader('Referrer-Policy', 'no-referrer')
        const state = url.searchParams.get('state'), item = pending.get(state)
        const cookie = req.headers.cookie?.split(';').map((s) => s.trim()).find((s) => s.startsWith('arcpol_google_state='))?.split('=')[1]
        if (!state || state !== cookie || !item || item.until < Date.now()) throw fail('درخواست اتصال نامعتبر یا منقضی شده است؛ از پنل دوباره آغاز کنید.')
        pending.delete(state)
        res.setHeader('Set-Cookie', 'arcpol_google_state=; HttpOnly; SameSite=Lax; Path=/api/admin/google/; Max-Age=0; Secure')
        if (url.searchParams.has('error')) { res.writeHead(303, { Location: '/admin/?section=google&google=cancelled' }); res.end(); return true }
        const tokens = await request(config, 'https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: url.searchParams.get('code') || '', client_id: config.GOOGLE_CLIENT_ID, client_secret: config.GOOGLE_CLIENT_SECRET, redirect_uri: `${origin}/api/admin/google/callback`, grant_type: 'authorization_code', code_verifier: item.verifier }) })
        if (!tokens.refresh_token) throw fail('گوگل دسترسی پس‌زمینه صادر نکرد؛ اتصال را دوباره انجام دهید.')
        await saveConnection(config, { ...tokens, expiresAt: Date.now() + tokens.expires_in * 1000 })
        res.writeHead(303, { Location: '/admin/?section=google&google=connected' }); res.end(); return true
      }
      if (endpoint === 'disconnect' && req.method === 'POST') {
        const saved = await readConnection(config)
        // Do not clear the local connection if remote revocation failed: the user can retry.
        if (saved.refresh_token) await request(config, 'https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: saved.refresh_token }) })
        await saveConnection(config, {}); const publication = await publish(); json(res, 200, { disconnected: true, warning: publication?.state === 'failed' ? publication.message : undefined }); return true
      }
      if (endpoint === 'speed' && req.method === 'POST') {
        const body = await readJson(req), target = new URL(body.url || '/', origin)
        if (target.origin !== origin || target.username || target.password || target.pathname.startsWith('/admin') || target.pathname.startsWith('/api/')) throw fail('فقط صفحهٔ عمومی همین سایت قابل بررسی است.')
        const strategy = body.strategy === 'desktop' ? 'desktop' : 'mobile'
        const report = await cached(`speed:${target.href}:${strategy}`, 3600000, async () => {
          const params = new URLSearchParams({ url: target.href, strategy, category: 'performance' }); if (config.GOOGLE_PAGESPEED_API_KEY) params.set('key', config.GOOGLE_PAGESPEED_API_KEY)
          const data = await request(config, `https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`)
          const l = data.lighthouseResult
          return { url: target.href, strategy, score: Math.round(l.categories.performance.score * 100), metrics: Object.fromEntries(['largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time', 'speed-index', 'first-contentful-paint'].map((k) => [k, l.audits[k]?.displayValue || '—'])), opportunities: Object.values(l.audits).filter((a) => a.score !== null && a.score < 0.9 && a.details?.type === 'opportunity').slice(0, 12).map((a) => ({ title: a.title, displayValue: a.displayValue })), fieldData: data.loadingExperience || null }
        }); json(res, 200, report); return true
      }
      const saved = await connection(config)
      if (endpoint === 'properties' && req.method === 'GET') { json(res, 200, await properties(config, saved)); return true }
      if (endpoint === 'streams' && req.method === 'GET') {
        const id = url.searchParams.get('property')
        if (!/^\d+$/.test(id || '')) throw fail('شناسهٔ Analytics معتبر نیست.')
        const found = await properties(config, saved)
        if (!found.properties.some((p) => p.property === `properties/${id}`)) throw fail('این Property در حساب شما وجود ندارد.', 403)
        json(res, 200, await api(config, saved, `https://analyticsadmin.googleapis.com/v1beta/properties/${id}/dataStreams?pageSize=200`)); return true
      }
      if (endpoint === 'selection' && req.method === 'PUT') {
        const body = await readJson(req), found = await properties(config, saved)
        const siteUrl = body.siteUrl ? validateSiteUrl(body.siteUrl, origin) : ''
        if (siteUrl && !found.sites.some((s) => s.siteUrl === siteUrl)) throw fail('دسترسی به Property انتخاب‌شده تأیید نشد.', 403)
        if (!siteUrl && !body.propertyId) throw fail('حداقل یکی از سرویس‌های گوگل را انتخاب کنید.')
        const selection = { siteUrl }
        if (body.propertyId) {
          if (!/^\d+$/.test(body.propertyId) || !found.properties.some((p) => p.property === `properties/${body.propertyId}`)) throw fail('شناسهٔ GA4 معتبر نیست.')
          const streams = await api(config, saved, `https://analyticsadmin.googleapis.com/v1beta/properties/${body.propertyId}/dataStreams?pageSize=200`)
          const stream = streams.dataStreams?.find((s) => s.name === body.streamId && s.type === 'WEB_DATA_STREAM')
          if (!stream || new URL(stream.webStreamData.defaultUri).origin !== origin) throw fail('Web Stream باید برای همین دامنه باشد.')
          Object.assign(selection, { propertyId: body.propertyId, streamId: stream.name, measurementId: stream.webStreamData.measurementId })
        }
        await saveConnection(config, { ...saved, selection }); const publication = await publish()
        let warning = publication?.state === 'failed' ? publication.message : undefined
        try { if (siteUrl) await api(config, saved, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(`${origin}/sitemap.xml`)}`, undefined, 'PUT') } catch (e) { warning = e.message }
        json(res, 200, { selection, warning }); return true
      }
      const selection = saved.selection || {}
      if (endpoint === 'keyword-performance' && req.method === 'POST') {
        if (!selection.siteUrl || !seoWorkspace) throw fail('ابتدا Property سرچ کنسول را در بخش اتصال گوگل انتخاب کنید.', 409)
        const range = reportRange(new URLSearchParams({ days: '28' }))
        const workspace = await seoWorkspace.get()
        const report = await cached(`keyword-performance:${selection.siteUrl}:${range.startDate}:${range.endDate}`, 900000, async () => {
          const rows = []
          for (const startRow of [0, 25000]) {
            const result = await api(config, saved, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(selection.siteUrl)}/searchAnalytics/query`, {
              startDate: range.startDate, endDate: range.endDate, dimensions: ['query', 'page'],
              type: 'web', dataState: 'final', rowLimit: 25000, startRow,
            })
            rows.push(...(result.rows || []))
            if ((result.rows || []).length < 25000) break
          }
          return { rows, capped: rows.length >= 50000 }
        })
        if (report.stale) throw fail(report.warning || 'دریافت دادهٔ تازه از گوگل انجام نشد.', 502)
        const snapshot = {
          date: range.endDate, startDate: range.startDate, endDate: range.endDate,
          fetchedAt: report.fetchedAt, capped: report.capped,
          results: keywordPerformance(workspace.keywords, report.rows, new URL(origin).origin),
        }
        const history = await seoWorkspace.saveSnapshot(snapshot)
        json(res, 200, { history }); return true
      }
      if (endpoint === 'sitemaps' && ['GET', 'POST'].includes(req.method)) {
        if (!selection.siteUrl) throw fail('ابتدا Property سایت را انتخاب کنید.', 409)
        const base = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(selection.siteUrl)}/sitemaps`
        if (req.method === 'POST') await api(config, saved, `${base}/${encodeURIComponent(`${origin}/sitemap.xml`)}`, undefined, 'PUT')
        json(res, 200, await api(config, saved, base)); return true
      }
      if (endpoint === 'inspect' && req.method === 'POST') {
        const body = await readJson(req), target = new URL(body.url || '/', origin)
        if (!selection.siteUrl || target.origin !== origin || target.username || target.password || /^\/(admin|api)(\/|$)/.test(target.pathname)) throw fail('نشانی عمومی همین سایت و Property آن را انتخاب کنید.')
        json(res, 200, await cached(`inspect:${target.href}`, 86400000, () => api(config, saved, 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: target.href, siteUrl: selection.siteUrl, languageCode: 'fa-IR' }))); return true
      }
      if (endpoint === 'search' && req.method === 'GET') {
        if (!selection.siteUrl) throw fail('Property مربوط به Search Console را انتخاب کنید.', 409)
        const range = reportRange(url.searchParams)
        const filters = ['page', 'query', 'country', 'device'].filter((k) => url.searchParams.get(k)).map((dimension) => ({ dimension, operator: ['country', 'device'].includes(dimension) ? 'equals' : 'contains', expression: ['country', 'device'].includes(dimension) ? url.searchParams.get(dimension).slice(0, 500).toLowerCase() : url.searchParams.get(dimension).slice(0, 500) }))
        const get = (dimensions, dates) => api(config, saved, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(selection.siteUrl)}/searchAnalytics/query`, { ...dates, dimensions, type: 'web', dataState: 'final', rowLimit: 250, ...(filters.length ? { dimensionFilterGroups: [{ filters }] } : {}) })
        const data = await cached(`search:${JSON.stringify(selection)}:${url.searchParams}`, 900000, async () => {
          const [totals, previous, daily, queries, pages, countries, devices] = await Promise.all([get([], { startDate: range.startDate, endDate: range.endDate }), get([], range.previous), ...['date', 'query', 'page', 'country', 'device'].map((d) => get([d], { startDate: range.startDate, endDate: range.endDate }))])
          return { range, totals: totals.rows?.[0] || null, previous: previous.rows?.[0] || null, daily: daily.rows || [], queries: queries.rows || [], pages: pages.rows || [], countries: countries.rows || [], devices: devices.rows || [], timezone: 'America/Los_Angeles', note: 'دادهٔ نهایی گوگل؛ جدول‌ها حداکثر ۲۵۰ ردیف برتر را نشان می‌دهند و عبارت‌های ناشناس در API قابل دریافت نیستند.' }
        }); json(res, 200, data); return true
      }
      if (endpoint === 'traffic' && req.method === 'GET') {
        if (!selection.propertyId) throw fail('ابتدا Property و Web Stream مربوط به GA4 را انتخاب کنید.', 409)
        const range = reportRange(url.searchParams)
        const data = await cached(`traffic:${selection.propertyId}:${url.searchParams}`, 900000, async () => {
          const metrics = ['activeUsers', 'sessions', 'screenPageViews', 'engagedSessions', 'averageSessionDuration']
          const reports = [{}, { previous: true }, { dimension: 'date' }, { dimension: 'pagePath' }, { dimension: 'sessionDefaultChannelGroup' }, { dimension: 'country' }, { dimension: 'deviceCategory' }].map((r) => ({ dateRanges: [r.previous ? range.previous : { startDate: range.startDate, endDate: range.endDate }], metrics: metrics.map((name) => ({ name })), dimensions: r.dimension ? [{ name: r.dimension }] : [], limit: 250, ...(r.dimension ? { orderBys: r.dimension === 'date' ? [{ dimension: { dimensionName: 'date' } }] : [{ metric: { metricName: 'screenPageViews' }, desc: true }] } : {}) }))
          reports.push({ dateRanges: [{ startDate: range.startDate, endDate: range.endDate }], dimensions: [{ name: 'eventName' }], metrics: [{ name: 'eventCount' }], dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: ['contact_click', 'file_download', 'generate_lead'] } } }, limit: 20 })
          const batches = []
          for (let i = 0; i < reports.length; i += 5) batches.push(...(await api(config, saved, `https://analyticsdata.googleapis.com/v1beta/properties/${selection.propertyId}:batchRunReports`, { requests: reports.slice(i, i + 5) })).reports)
          const [totals, previous, daily, pages, sources, countries, devices, events] = batches
          return { range, metrics, totals, previous, daily, pages, sources, countries, devices, events, timezone: totals.metadata?.timeZone || 'Property timezone' }
        }); json(res, 200, data); return true
      }
      if (endpoint === 'realtime' && req.method === 'GET') {
        if (!selection.propertyId) throw fail('ابتدا GA4 را انتخاب کنید.', 409)
        json(res, 200, await cached(`realtime:${selection.propertyId}`, 60000, () => api(config, saved, `https://analyticsdata.googleapis.com/v1beta/properties/${selection.propertyId}:runRealtimeReport`, { metrics: [{ name: 'activeUsers' }] }))); return true
      }
      json(res, 404, { error: 'مسیر گوگل وجود ندارد.' }); return true
    } catch (e) { json(res, e.status || 500, { error: e.status ? e.message : 'عملیات گوگل انجام نشد؛ تنظیمات خصوصی سرور را بررسی کنید.' }); return true }
  }
  async function publicTracking() { try { const config = await readGoogleConfig(root), saved = await readConnection(config); return { measurementId: saved.selection?.measurementId || '' } } catch { return { measurementId: '' } } }
  return { handle, publicTracking }
}
