import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { estimateForging, publicTariffIsUsable, validateTariff } from './forging-estimator.mjs'

export function tariffFile(projectRoot) {
  return process.env.ARCPOL_FORGING_TARIFF_FILE || path.join(projectRoot, '.local-data', 'forging-tariff.json')
}
export async function readTariff(file) {
  return validateTariff(JSON.parse(await fs.readFile(file, 'utf8')))
}
export async function saveDraftTariff(file, value) {
  const tariff = validateTariff({ ...value, publicEstimatesApproved: false })
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    await fs.writeFile(temporary, JSON.stringify(tariff, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    try { await fs.copyFile(file, `${file}.bak`); await fs.chmod(`${file}.bak`, 0o600) }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    await fs.rename(temporary, file)
  } finally { await fs.rm(temporary, { force: true }) }
  return tariff
}
export function jsonResponse(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(value))
}
export function readSmallJson(request, limit = 8192) {
  return new Promise((resolve, reject) => {
    let length = 0
    const chunks = []
    request.on('data', (chunk) => {
      length += chunk.length
      if (length <= limit) chunks.push(chunk)
    })
    request.on('end', () => {
      if (length > limit) return reject(new Error('body_too_large'))
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch { reject(new Error('invalid_input')) }
    })
    request.on('error', reject)
  })
}
function isLocalRequest(request) {
  const address = String(request.socket.remoteAddress || '').replace(/^::ffff:/, '')
  const host = String(request.headers.host || '').toLowerCase()
  const proxied = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-real-ip'].some((name) => request.headers[name])
  return process.env.ARCPOL_REMOTE_ADMIN !== 'true' && !proxied && ['127.0.0.1', '::1'].includes(address)
    && /^(?:localhost|127\.0\.0\.1|arcpol|arcpol\.localhost)(?::\d+)?$/.test(host)
}
function sameOrigin(request, allowedOrigin) {
  try {
    const origin = new URL(request.headers.origin || '')
    if (allowedOrigin) return origin.origin === new URL(allowedOrigin).origin
    return ['http:', 'https:'].includes(origin.protocol) && origin.host.toLowerCase() === String(request.headers.host).toLowerCase()
  } catch { return false }
}

// The development integration is loopback-only. A production instance requires an
// approved, unexpired tariff and a configured public origin.
export function forgingEstimateHandler({ projectRoot, production = false, allowedOrigin = '' }) {
  return async (request, response, next) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1')
    if (url.pathname !== '/api/forging-estimate') return next()
    if (request.method !== 'POST') return jsonResponse(response, 405, { error: 'method_not_allowed' })
    if ((!production && !isLocalRequest(request)) || (production && !allowedOrigin) || !sameOrigin(request, allowedOrigin)) {
      return jsonResponse(response, 403, { error: 'forbidden' })
    }
    if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) {
      return jsonResponse(response, 415, { error: 'invalid_input' })
    }
    try {
      const input = await readSmallJson(request)
      const tariff = await readTariff(tariffFile(projectRoot))
      if (production && !publicTariffIsUsable(tariff)) return jsonResponse(response, 503, { error: 'unavailable' })
      const result = estimateForging(input, tariff)
      return jsonResponse(response, 200, { ...result, preview: !production })
    } catch (error) {
      if (['invalid_input', 'body_too_large'].includes(error.message)) return jsonResponse(response, 400, { error: 'invalid_input' })
      return jsonResponse(response, 503, { error: 'unavailable' })
    }
  }
}

export function forgingEstimatePlugin(projectRoot) {
  const install = (server) => { server.middlewares.use(forgingEstimateHandler({ projectRoot })) }
  return { name: 'arcpol-forging-estimator', configureServer: install, configurePreviewServer: install }
}
