import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { forgingEstimateHandler } from './forging-estimator-api.mjs'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const allowedOrigin = process.env.ARCPOL_FORGING_ALLOWED_ORIGIN
if (!allowedOrigin || !/^https:\/\/[^/]+$/i.test(allowedOrigin)) {
  throw new Error('Set ARCPOL_FORGING_ALLOWED_ORIGIN to the HTTPS site origin.')
}
const port = Number(process.env.ARCPOL_FORGING_PORT || 8787)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port.')
const handler = forgingEstimateHandler({ projectRoot, production: true, allowedOrigin })
http.createServer((request, response) => {
  handler(request, response, () => { response.writeHead(404); response.end() })
}).listen(port, '127.0.0.1', () => {
  console.log(`Forging estimator listening on 127.0.0.1:${port}`)
})
