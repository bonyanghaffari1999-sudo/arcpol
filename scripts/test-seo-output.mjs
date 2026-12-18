import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { emptyAdminOverrides } from '../src/admin-data.js'
const exec = promisify(execFile)

test('publishing generates crawlable bilingual HTML, preserves lastmod and removes deleted routes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arcpol-publish-')), output = path.join(root, 'output')
  await fs.mkdir(path.join(root, 'src/i18n'), { recursive: true }); await fs.mkdir(path.join(root, 'public'), { recursive: true }); await fs.mkdir(output)
  await fs.copyFile('index.html', path.join(output, 'index.html'))
  await sharp({ create: { width: 16, height: 10, channels: 3, background: '#17392b' } }).png().toFile(path.join(root, 'public/share-preview.png'))
  const overrides = emptyAdminOverrides()
  overrides.projects.added.push({ id: 99, adminStatus: 'draft', description: 'PRIVATE-DRAFT-CANARY' })
  overrides.customPages.push({ id: 'welcome', slug: 'welcome', title: 'صفحهٔ مستقل', description: 'معرفی صفحهٔ مستقل', paragraphs: ['متن واقعی صفحه'], adminStatus: 'published', en: { title: 'PRIVATE-ENGLISH-DRAFT-CANARY', description: 'draft', paragraphs: ['private'], published: false } })
  const docs = { 'site-data': { projects: [{ id: 1, code: 'G-1', usage: 'مسکونی', type: 'نظارت', images: ['/share-preview.png'], description: 'گزارش تصویری پروژه‌های شرکت.' }], articles: [] }, 'article-details': [], 'telegram-projects': [], 'telegram-reports': [], 'telegram-sync-meta': {}, 'admin-overrides': overrides }
  for (const [name, data] of Object.entries(docs)) await fs.writeFile(path.join(root, 'src', `${name}.json`), JSON.stringify(data))
  await fs.writeFile(path.join(root, 'src/i18n/archive-en.json'), '{}')
  const environment = { ...process.env, ARCPOL_CONTENT_ROOT: root, SEO_OUTPUT_DIR: output, VITE_SITE_ORIGIN: 'https://arcpol.com', MARIADB_URL: '', MYSQL_URL: '', DATABASE_URL: '', MARIADB_HOST: '', MARIADB_DATABASE: '', MARIADB_URL_FILE: '' }
  const publish = () => exec(process.execPath, [path.resolve('scripts/generate-seo-output.mjs')], { env: environment, timeout: 60000 })
  const manifest = async () => JSON.parse(await fs.readFile(path.join(output, '.seo-manifest.json'), 'utf8'))
  try {
    await publish()
    const en = await fs.readFile(path.join(output, 'en/projects/1/index.html'), 'utf8'), fa = await fs.readFile(path.join(output, 'projects/1/index.html'), 'utf8')
    assert.match(en, /<html lang="en" dir="ltr">/); assert.match(fa, /<html lang="fa" dir="rtl">/)
    assert.match(en, /rel="canonical" href="https:\/\/arcpol.com\/en\/projects\/1\/"/)
    assert.match(en, /hreflang="fa" href="https:\/\/arcpol.com\/projects\/1\/"/)
    assert.match(en, /<div id="app"><main/); assert.ok(!en.includes('<noscript id="seo-fallback-slot">'))
    assert.match(en, /application\/ld\+json/); assert.match(en, /BreadcrumbList/)
    assert.match(en, /<meta name="arcpol-page-data" content="/)
    assert.ok(!en.includes('<script>window.__ARCPOL_PAGE__='))
    const first = await manifest(), content = await fs.readFile(path.join(output, 'content', first.version, 'bootstrap.json'), 'utf8')
    assert.ok(!content.includes('PRIVATE-DRAFT-CANARY')); assert.ok(!content.includes('PRIVATE-ENGLISH-DRAFT-CANARY'))
    assert.equal(first.entries['/en/pages/welcome'].indexable, false)
    assert.match(await fs.readFile(path.join(output, 'sitemap.xml'), 'utf8'), /<sitemapindex/)
    await publish(); assert.equal((await manifest()).entries['/projects/1'].modified, first.entries['/projects/1'].modified)
    docs['site-data'].projects[0].usage = 'تجاری'; await fs.writeFile(path.join(root, 'src/site-data.json'), JSON.stringify(docs['site-data']))
    await publish(); const changed = await manifest(); assert.notEqual(changed.entries['/projects/1'].modified, first.entries['/projects/1'].modified)
    overrides.projects.deleted.push('company:1'); await fs.writeFile(path.join(root, 'src/admin-overrides.json'), JSON.stringify(overrides)); await publish()
    assert.equal((await manifest()).entries['/projects/1'], undefined)
    assert.equal(await fs.access(path.join(output, 'projects/1/index.html')).then(() => true, () => false), false)
    assert.equal(await fs.access(path.join(output, 'en/projects/1/index.html')).then(() => true, () => false), false)
    assert.match(await fs.readFile(path.join(output, 'robots.txt'), 'utf8'), /Disallow: \/admin\//)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})
