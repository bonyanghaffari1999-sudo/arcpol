import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { initialSeoWorkspace, normalizeKeyword } from '../src/seo-workspace-data.js'
import { serviceGroups, additionalServices } from '../src/content.js'
import { serviceSlug } from '../src/service-routes.js'
import { createSeoWorkspaceStore, keywordPerformance, validateSeoWorkspace } from './seo-workspace.mjs'

test('suggested targets refer to existing services and linked tasks exist', () => {
  const workspace = initialSeoWorkspace()
  assert.deepEqual(validateSeoWorkspace(workspace), workspace)
  const paths = new Set([...serviceGroups.flatMap((g) => g.items), ...additionalServices].map((s) => '/services/' + serviceSlug(s)))
  for (const k of workspace.keywords) if (k.targetPath.startsWith('/services/')) assert.ok(paths.has(k.targetPath), k.phrase)
  for (const t of workspace.tasks) if (t.keywordId) assert.ok(workspace.keywords.some((k) => k.id === t.keywordId))
})
test('Persian variants are normalized and duplicates are rejected', () => {
  assert.equal(normalizeKeyword('طراحي‌ معماري'), normalizeKeyword('طراحی معماری'))
  const value = initialSeoWorkspace()
  value.keywords.push({ ...value.keywords[0], id: 'duplicate' })
  assert.throws(() => validateSeoWorkspace(value))
})
test('private and external targets and broken task links are rejected', () => {
  for (const targetPath of ['//example.org', '/admin/', '/api/admin/', '/%61dmin/', '/services/../admin', '/%2e%2e/admin']) {
    const value = initialSeoWorkspace()
    value.keywords[0].targetPath = targetPath
    assert.throws(() => validateSeoWorkspace(value), targetPath)
  }
  const value = initialSeoWorkspace()
  value.tasks[0].keywordId = 'missing'
  assert.throws(() => validateSeoWorkspace(value))
})
test('storage persists and rejects stale revisions', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-seo-test-'))
  try {
    const store = createSeoWorkspaceStore(root, { isConfigured: async () => false })
    const initial = await store.get()
    const saved = await store.save(initial)
    assert.equal(saved.revision, 1)
    await assert.rejects(store.save(initial), (e) => e.status === 409)
    assert.deepEqual(await store.get(), saved)
    await store.saveSnapshot({ date: '2026-12-17', results: [] })
    await store.saveSnapshot({ date: '2026-12-17', results: [1] })
    assert.deepEqual(await store.history(), [{ date: '2026-12-17', results: [1] }])
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})
test('performance separates target pages and weights position by impressions', () => {
  const keywords = [{ id: 'k', phrase: 'طراحی معماری', targetPath: '/services/a' }, { id: 'n', phrase: 'خاک', targetPath: '/' }]
  const rows = [
    { keys: ['طراحي معماري', 'https://arcpol.com/services/a/'], clicks: 2, impressions: 10, position: 4 },
    { keys: ['طراحی معماری', 'https://arcpol.com/services/a'], clicks: 1, impressions: 30, position: 8 },
    { keys: ['طراحی معماری', 'https://arcpol.com/other'], clicks: 1, impressions: 4, position: 3 },
    { keys: ['طراحی معماری', 'https://example.org/services/a'], clicks: 100, impressions: 100, position: 1 },
  ]
  const [a, b] = keywordPerformance(keywords, rows, 'https://arcpol.com')
  assert.deepEqual(a.target, { clicks: 3, impressions: 40, ctr: .075, position: 7 })
  assert.equal(a.pages.length, 2)
  assert.equal(b.target, undefined)
})
