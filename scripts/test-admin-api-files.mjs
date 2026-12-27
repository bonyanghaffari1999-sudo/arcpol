import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { localAdminApi } from './local-admin-api.mjs'

test('authenticated image upload reaches the live inventory', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-api-files-'))
  const live = path.join(root, 'live'), login = path.join(root, 'login.json')
  const password = crypto.randomBytes(24).toString('hex'), salt = crypto.randomBytes(24)
  await fs.mkdir(path.join(live, 'uploads', 'admin'), { recursive: true })
  await fs.writeFile(login, JSON.stringify({ username: 'test', salt: salt.toString('base64'),
    hash: crypto.pbkdf2Sync(password, salt, 200000, 32, 'sha256').toString('base64'), iterations: 200000 }), { mode: 0o600 })
  for (const key of ['CREDENTIALS_DIRECTORY', 'MARIADB_URL_FILE', 'MARIADB_URL', 'MYSQL_URL', 'DATABASE_URL', 'MARIADB_HOST']) delete process.env[key]
  Object.assign(process.env, { ARCPOL_ADMIN_LOGIN_FILE: login, ARCPOL_REMOTE_ADMIN: 'false', SEO_OUTPUT_DIR: live })
  let middleware
  localAdminApi(root).configureServer({ middlewares: { use(fn) { middleware = fn } } })
  const server = http.createServer((req, res) => middleware(req, res, () => { res.writeHead(404); res.end() }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  const request = (route, body, cookie) => fetch(origin + route, { method: body ? 'POST' : 'GET',
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) })
  try {
    assert.equal((await request('/api/admin/files?scope=all')).status, 401)
    const signedIn = await request('/api/admin/login', { username: 'test', password })
    assert.equal(signedIn.status, 200)
    const cookie = signedIn.headers.get('set-cookie').split(';')[0]
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
    const uploaded = await request('/api/admin/upload', { type: 'image/png', data: png.toString('base64') }, cookie)
    assert.equal(uploaded.status, 201)
    const { path: publicPath } = await uploaded.json()
    assert.deepEqual(await fs.readFile(path.join(live, publicPath)), png)
    assert.deepEqual(await fs.readFile(path.join(root, 'public', publicPath)), png)
    const list = await (await request('/api/admin/files?scope=uploaded&type=image', null, cookie)).json()
    assert.equal(list.items[0].path, publicPath)
    const preview = await request('/api/admin/files/preview?' + new URLSearchParams({ id: list.items[0].id }), null, cookie)
    assert.equal(preview.headers.get('content-type'), 'image/png')
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), png)
  } finally {
    await new Promise(resolve => server.close(resolve))
    await fs.rm(root, { recursive: true, force: true })
  }
})
