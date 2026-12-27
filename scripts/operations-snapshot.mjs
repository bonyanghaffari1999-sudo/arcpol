import { open } from 'node:fs/promises'

export async function readOperationsSnapshot(file = '/run/arcpol-observability/snapshot.json') {
  const handle = await open(file, 'r')
  try {
    const stat = await handle.stat()
    if (stat.size > 512 * 1024) throw new Error('Invalid snapshot size')
    const data = JSON.parse(await handle.readFile('utf8'))
    if (!data.generatedAt || !Array.isArray(data.services) || !Array.isArray(data.events)) throw new Error('Invalid snapshot')
    return data
  } finally { await handle.close() }
}

const errorCodes = new Map([
  ['ENOSPC', 'ENOSPC'], ['EACCES', 'EACCES'], ['EPERM', 'EACCES'], ['ENOENT', 'ENOENT'],
  ['ECONNREFUSED', 'ECONNREFUSED'], ['ETIMEDOUT', 'ETIMEDOUT'], ['EIO', 'UNKNOWN'],
  ['ER_ACCESS_DENIED_ERROR', 'DB_AUTH'], ['ER_NO_SUCH_TABLE', 'DB_TABLE'],
  ['ERR_MODULE_NOT_FOUND', 'MODULE'], ['MODULE_NOT_FOUND', 'MODULE'],
])
const routes = new Set(['content', 'notes', 'seo', 'google', 'media', 'upload', 'sms', 'documents', 'feedback',
  'contact-requests', 'operations', 'files', 'session', 'login', 'logout', 'private-media', 'telegram-media', 'telegram-inbox', 'status'])
export function logAdminFailure(path, method, error) {
  const status = Number(error?.status) || 500
  if (status < 500) return
  const candidate = path.match(/^\/api\/admin\/([a-z-]+)/)?.[1]
  const route = routes.has(candidate) ? '/api/admin/' + candidate : '/api/admin/'
  const code = errorCodes.get(error?.code) || ({ TypeError: 'TYPE', ReferenceError: 'REFERENCE', SyntaxError: 'SYNTAX' }[error?.name]) || (error?.status ? 'HTTP' : 'UNKNOWN')
  const frames = []
  const stack = String(error?.stack || '')
  const pattern = /(?:(?:file:\/\/\/home\/bonyan\/arcpol\/|\/home\/bonyan\/arcpol\/)?((?:scripts|src)\/[A-Za-z0-9_./-]+\.(?:mjs|js|vue))|(?:\/home\/bonyan\/arcpol\/)?(vite\.config\.js)):(\d{1,7})(?::(\d{1,6}))?/g
  for (const match of stack.matchAll(pattern)) {
    const file = match[1] || match[2]
    if (file.split('/').includes('..')) continue
    const frame = file + ':' + match[3] + (match[4] ? ':' + match[4] : '')
    if (!frames.includes(frame)) frames.push(frame)
    if (frames.length === 5) break
  }
  console.error(JSON.stringify({ event: 'admin_request_failed', route,
    method: ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].includes(method) ? method : '',
    status: status >= 500 && status <= 599 ? status : 500, code, frames }))
}
