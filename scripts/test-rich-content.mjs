import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { sanitizeRichContent, sanitizeOverrideRichContent } from './rich-content.mjs'
import { createAdminNotesStore } from './admin-notes.mjs'
import { paragraphsToHtml, safeRichImage, safeRichLink } from '../src/rich-content-policy.js'

test('rich content retains formatting and removes executable content', () => {
  const html = sanitizeRichContent('<h2>عنوان</h2><p style="text-align: center; color:red" onclick="alert(1)"><strong>متن</strong></p><script>alert(1)</script><a href="javascript:alert(1)">پیوند</a><img src="//evil.test/a.jpg"><img src="/uploads/admin/a.png" onerror="alert(1)"><table><tbody><tr><td>خانه</td></tr></tbody></table>')
  assert.match(html, /<h2>عنوان<\/h2>/)
  assert.match(html, /<strong>متن<\/strong>/)
  assert.match(html, /<table>/)
  assert.match(html, /\/uploads\/admin\/a.png/)
  assert.doesNotMatch(html, /script|onclick|onerror|javascript:|evil.test|color:/i)
})
test('links and images are restricted to safe destinations', () => {
  assert.equal(safeRichLink('https://example.com/a'), true)
  assert.equal(safeRichLink('javascript:alert(1)'), false)
  assert.equal(safeRichLink('//evil.test'), false)
  assert.equal(safeRichImage('/Uploads/PrjData/a.jpg'), true)
  assert.equal(safeRichImage('/api/admin/image.jpg'), false)
  assert.equal(safeRichImage('https://evil.test/image.jpg'), false)
  assert.equal(paragraphsToHtml(['<متن>']), '<p>&lt;متن&gt;</p>')
})
test('override patches and translated pages are sanitized', () => {
  const value = { articles: { added: [], patches: {} }, articleDetails: { added: [], patches: { 1: { fields: { contentHtml: '<p onclick="x()">متن</p>' } } } }, customPages: [{ contentHtml: '<script>x()</script><p>صفحه</p>', en: { contentHtml: '<b>Text</b>' } }] }
  sanitizeOverrideRichContent(value)
  assert.equal(value.articleDetails.patches[1].fields.contentHtml, '<p>متن</p>')
  assert.equal(value.customPages[0].contentHtml, '<p>صفحه</p>')
  assert.equal(value.customPages[0].en.contentHtml, '<b>Text</b>')
})
test('private notes persist, sanitize and reject stale edits', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-notes-test-'))
  const store = createAdminNotesStore(root, { isConfigured: async () => false })
  try {
    const empty = await store.get()
    const saved = await store.save({ ...empty, notes: [{ id: 'note-1', title: 'یادداشت', contentHtml: '<p>متن</p><script>x()</script>', tags: ['سئو'] }] })
    assert.equal(saved.revision, 1)
    assert.equal(saved.notes[0].contentHtml, '<p>متن</p>')
    assert.deepEqual(await store.get(), saved)
    await assert.rejects(store.save(empty), (error) => error.status === 409)
    const second = await store.save(saved)
    assert.equal(second.notes[0].updatedAt, saved.notes[0].updatedAt)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})
