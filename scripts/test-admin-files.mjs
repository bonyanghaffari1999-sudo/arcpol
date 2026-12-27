import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { handleAdminFiles } from './admin-files.mjs'

test('private file lifecycle and site file boundaries', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-files-test-'))
  const siteRoot = path.join(temp, 'site'), base = path.join(temp, 'private')
  await fs.mkdir(path.join(siteRoot, 'documents'), { recursive: true })
  await fs.writeFile(path.join(siteRoot, 'documents', 'test.pdf'), '%PDF-1.4 test')
  for (const [dir, name] of [['telegram', 'photo.jpg'], ['optimized', 'render.webp'], ['catalog-projects', 'plan.webp'], ['icons', '1234567890abcdef']]) {
    await fs.mkdir(path.join(siteRoot, dir), { recursive: true })
    await fs.writeFile(path.join(siteRoot, dir, name), 'image fixture')
  }
  await fs.mkdir(path.join(temp, 'public', 'images'), { recursive: true })
  await fs.writeFile(path.join(temp, 'public', 'images', 'draft.png'), 'draft fixture')
  await fs.mkdir(path.join(temp, '.local-data', 'attachments'), { recursive: true })
  await fs.writeFile(path.join(temp, '.local-data', 'attachments', 'attachment.png'), 'attachment fixture')
  await fs.writeFile(path.join(temp, 'secret.pdf'), '%PDF-1.4 secret')
  await fs.symlink(path.join(temp, 'secret.pdf'), path.join(siteRoot, 'documents', 'link.pdf'))
  const sendJson = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)) }
  const readJson = async req => { const chunks = []; for await (const chunk of req) chunks.push(chunk); return JSON.parse(Buffer.concat(chunks).toString()) }
  const server = http.createServer(async (req, res) => {
    try { await handleAdminFiles(req, res, new URL(req.url, 'http://localhost'), { base, siteRoot, projectRoot: temp, readJson, sendJson }) }
    catch (e) { if (!res.headersSent) sendJson(res, e.status || 500, { error: e.message }); else res.destroy() }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  const request = async (url, method = 'GET', body) => fetch(origin + url, { method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  try {
    let r = await request('/api/admin/files'), data = await r.json()
    assert.ok(data.site.some(f => f.id === 'site:documents/test.pdf'))
    r = await request('/api/admin/files?scope=all&type=image&limit=2&offset=0')
    data = await r.json()
    assert.equal(data.total, 6)
    assert.equal(data.items.length, 2)
    assert.equal(data.counts.uploaded, 1)
    assert.equal(data.counts.private, 1)
    r = await request('/api/admin/files?scope=uploaded&q=photo')
    const photo = (await r.json()).items[0]
    assert.equal(photo.id, 'site:telegram/photo.jpg')
    r = await request('/api/admin/files/info?' + new URLSearchParams({ id: photo.id }))
    assert.equal((await r.json()).preview, true)
    r = await request('/api/admin/files/preview?' + new URLSearchParams({ id: 'site:icons/1234567890abcdef' }))
    assert.equal(r.headers.get('content-type'), 'image/svg+xml')
    assert.match(r.headers.get('content-security-policy'), /sandbox/)
    await r.text()
    for (const id of ['site:documents/../secret.pdf', 'site:documents/link.pdf', 'site:../secret.pdf', 'private:constructor/secret.pdf', 'private:attachments/../secret.pdf']) {
      assert.equal((await request('/api/admin/files/download?' + new URLSearchParams({ id }))).status, 404)
    }
    r = await request('/api/admin/files/copy', 'POST', { id: 'site:documents/test.pdf' })
    assert.equal(r.status, 201)
    const file = await r.json(), id = file.id.split(':')[1]
    r = await request('/api/admin/files/' + id, 'PATCH', { name: 'renamed.pdf' })
    assert.equal(r.status, 200)
    assert.equal((await request('/api/admin/files/' + id, 'PATCH', { name: '../bad.pdf' })).status, 400)
    assert.equal((await request('/api/admin/files/' + id, 'PATCH', { name: 'bad.txt' })).status, 400)
    assert.equal((await request('/api/admin/files/' + id, 'DELETE')).status, 200)
    r = await request('/api/admin/files/download?' + new URLSearchParams({ id: 'trash:' + id }))
    assert.equal(await r.text(), '%PDF-1.4 test')
    assert.match(r.headers.get('content-disposition'), /attachment/)
    assert.equal((await request('/api/admin/files/' + id + '/restore', 'POST')).status, 200)
    r = await request('/api/admin/files', 'POST', { name: 'bad.pdf', data: Buffer.from('<script>').toString('base64') })
    assert.equal(r.status, 400)
    r = await request('/api/admin/files', 'POST', { name: 'notes.txt', data: Buffer.from('سلام').toString('base64') })
    assert.equal(r.status, 201)
    data = await (await request('/api/admin/files')).json()
    assert.equal(data.managed.length, 2)
    assert.equal(data.trash.length, 0)
  } finally {
    await new Promise(resolve => server.close(resolve))
    await fs.rm(temp, { recursive: true, force: true })
  }
})
