import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { savePublishedImage } from './admin-upload.mjs'

test('published uploads are atomic and roll back on failure', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-upload-test-'))
  const source = path.join(root, 'source'), live = path.join(root, 'live')
  await Promise.all([fs.mkdir(source), fs.mkdir(live)])
  try {
    await savePublishedImage(source, live, 'image.jpg', Buffer.from('image'), async () => {})
    assert.equal(await fs.readFile(path.join(live, 'image.jpg'), 'utf8'), 'image')
    assert.equal((await fs.stat(path.join(live, 'image.jpg'))).mode & 0o777, 0o644)
    await assert.rejects(savePublishedImage(source, live, 'failed.jpg', Buffer.from('image'), async () => { throw new Error('database') }))
    for (const dir of [source, live]) await assert.rejects(fs.access(path.join(dir, 'failed.jpg')))
    await fs.writeFile(path.join(live, 'existing.jpg'), 'keep')
    await assert.rejects(savePublishedImage(source, live, 'existing.jpg', Buffer.from('image'), async () => {}))
    assert.equal(await fs.readFile(path.join(live, 'existing.jpg'), 'utf8'), 'keep')
    await assert.rejects(fs.access(path.join(source, 'existing.jpg')))
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})
