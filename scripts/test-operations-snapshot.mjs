import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { logAdminFailure, readOperationsSnapshot } from './operations-snapshot.mjs'

test('admin errors retain diagnostic context without secrets', () => {
  const messages = [], original = console.error
  console.error = message => messages.push(message)
  try {
    logAdminFailure('/api/admin/files?token=secret', 'POST', {
      code: 'ENOSPC', stack: 'Error: secret\n at /home/bonyan/arcpol/scripts/admin-files.mjs:12:3\n at /etc/private:1:2',
    })
    logAdminFailure('/api/admin/files', 'GET', { status: 404 })
  } finally { console.error = original }
  assert.equal(messages.length, 1)
  const event = JSON.parse(messages[0])
  assert.deepEqual([event.code, event.route, event.method, event.status], ['ENOSPC', '/api/admin/files', 'POST', 500])
  assert.deepEqual(event.frames, ['scripts/admin-files.mjs:12:3'])
  assert.doesNotMatch(messages[0], /secret|\/etc\/private/)
})

test('snapshot reader rejects invalid and oversized reports', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-snapshot-test-')), file = path.join(dir, 'snapshot.json')
  try {
    await fs.writeFile(file, JSON.stringify({ generatedAt: '2026-12-18T00:00:00Z', services: [], events: [] }))
    assert.deepEqual((await readOperationsSnapshot(file)).events, [])
    await fs.writeFile(file, '{}'); await assert.rejects(readOperationsSnapshot(file))
    await fs.writeFile(file, 'x'.repeat(512 * 1024 + 1)); await assert.rejects(readOperationsSnapshot(file))
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})
