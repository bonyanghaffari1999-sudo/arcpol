import test from 'node:test'
import assert from 'node:assert/strict'
import { articleSections, articleImage } from '../src/article-reading.js'
import { sanitizeRichContent } from './rich-content.mjs'
import { createSeoPageCatalog } from '../src/seo-pages.js'

test('table of contents targets sanitized headings and remains stable after reordering', () => {
  const first = articleSections(sanitizeRichContent('<h2>آزمایش &amp; بازرسی</h2><p>متن</p><h2>گزارش</h2>'))
  const reordered = articleSections(sanitizeRichContent('<h2>گزارش</h2><h2>آزمایش &amp; بازرسی</h2>'))
  assert.equal(first.sections[0].label, 'آزمایش & بازرسی')
  assert.equal(first.sections[0].id, reordered.sections[1].id)
  for (const section of first.sections) assert.ok(first.html.includes(`id="${section.id}"`))
})

test('repeated headings receive unique targets', () => {
  const result = articleSections(sanitizeRichContent('<h2>گزارش</h2><h2>گزارش</h2>'))
  assert.equal(new Set(result.sections.map(s => s.id)).size, 2)
})

test('Persian covers do not replace English covers', () => {
  const article = { image: '/original.webp', imageFa: '/persian.webp' }
  assert.equal(articleImage(article, 'fa'), '/persian.webp')
  assert.equal(articleImage(article, 'en'), '/original.webp')
  assert.equal(articleImage({ image: '/original.webp' }, 'fa'), '/original.webp')
  const pages = createSeoPageCatalog({ articles: [{ id: 1, title: 'مقاله', image: '/original.webp', imageFa: '/persian.webp' }] })
  assert.equal(pages.find(p => p.path === '/articles/1').shareImage, '/persian.webp')
  assert.equal(pages.find(p => p.path === '/en/articles/1').shareImage, '/original.webp')
})
