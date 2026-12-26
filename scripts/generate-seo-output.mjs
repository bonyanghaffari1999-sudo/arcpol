import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { readContentDocuments, publishableDocuments } from './public-content.mjs'
import { createSeoPageCatalog, resolveSeoMetadata, seoStructuredData } from '../src/seo-pages.js'
import { canonicalOrigin } from '../src/service-routes.js'
import { localizedPath } from '../src/locale-paths.js'
import { projectTerm, setProjectTranslations } from '../src/i18n/projects-en.js'
import { createGoogleServices } from './google-services.mjs'
import { optimizeImages } from './optimize-seo-images.mjs'
import { createMariaDbStore } from './mariadb-store.mjs'
import { withSeoPublicationLock } from './seo-publication.mjs'
import { sanitizeRichContent } from './rich-content.mjs'
import { loadEnv } from 'vite'

const root = path.resolve(process.env.ARCPOL_CONTENT_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
const output = path.resolve(process.env.SEO_OUTPUT_DIR || path.join(root, 'dist'))
const publicEstimatorEnabled = loadEnv('production', root, 'VITE_FORGING_ESTIMATOR_ENABLED').VITE_FORGING_ESTIMATOR_ENABLED === 'true'
await withSeoPublicationLock(root, output, async () => {
const origin = (process.env.VITE_SITE_ORIGIN || canonicalOrigin).replace(/\/$/, '')
const state = publishableDocuments(await readContentDocuments(root))
const dictionary = JSON.parse(await fs.readFile(path.join(root, 'src/i18n/archive-en.json'), 'utf8').catch(() => '{}'))
setProjectTranslations(dictionary)
const translate = (text) => dictionary[text] || projectTerm(text, 'en')
const services = [...new Set([...(state.siteContent.serviceGroups || []).flatMap((g) => g.items || []), ...(state.siteContent.additionalServices || [])])]
const catalog = createSeoPageCatalog({ services, projects: state.projects, articles: state.articles, customPages: state.customPages, translations: state.overrides.translations, translate }).map((p) => resolveSeoMetadata(p, state.overrides.seo.pages))
if (publicEstimatorEnabled) {
  const fa = {
    path: '/forging-estimator', basePath: '/forging-estimator', locale: 'fa', type: 'page', label: 'محاسبه‌گر فورجینگ',
    title: 'محاسبه‌گر هزینه فورجینگ میلگرد | ARCPOL',
    description: 'برآورد اولیه تعداد سرجوش و هزینه اجرای فورجینگ میلگرد بر اساس طبقات و شرایط پروژه. برآورد قطعی نیازمند بررسی نقشه است.',
    bodyText: 'برای برآورد اولیه هزینه اجرای فورجینگ، تعداد طبقات، مشخصات میلگرد و شرایط اجرا را وارد کنید. برآورد قطعی نیازمند بررسی نقشه است.',
    image: '/share-preview.png', shareTitle: 'محاسبه‌گر هزینه فورجینگ میلگرد | ARCPOL',
    shareDescription: 'برآورد اولیه هزینه اجرای فورجینگ میلگرد بر اساس مشخصات پروژه.',
    shareImage: '/share-preview.png', shareImageAlt: 'محاسبه‌گر هزینه فورجینگ میلگرد در ARCPOL', indexable: true, translationReady: true,
  }
  const en = {
    ...fa, path: localizedPath('/forging-estimator', 'en').replace(/\/$/, ''), locale: 'en',
    label: 'Rebar forging cost estimator', title: 'Rebar Forging Cost Estimator | ARCPOL',
    description: 'Estimate rebar forging joint quantities and execution costs using project details. A final quote requires drawing review.',
    bodyText: 'Enter the floor count, rebar details and execution conditions to prepare a preliminary rebar forging estimate.',
    shareTitle: 'Rebar Forging Cost Estimator | ARCPOL', shareDescription: 'Prepare a preliminary rebar forging cost estimate from project details.',
    shareImageAlt: 'ARCPOL rebar forging cost estimator',
  }
  catalog.push(resolveSeoMetadata(fa, state.overrides.seo.pages), resolveSeoMetadata(en, state.overrides.seo.pages))
}
if (catalog.some((p) => p.path.split('/').filter(Boolean).some((s) => !/^[a-zA-Z0-9-]+$/.test(s)))) throw new Error('Invalid public route segment.')
if (new Set(catalog.map((p) => p.path)).size !== catalog.length) throw new Error('Public canonical routes must be unique.')
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const safeJson = (value) => JSON.stringify(value).replaceAll('<', '\\u003c')
const urlFor = (route) => new URL(localizedPath(route, /^\/en(?:\/|$)/.test(route) ? 'en' : 'fa'), origin).href
const localImage = (value) => typeof value === 'string' && /^\/(?!\/|api\/)/.test(value) ? value : ''
const hash = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')
async function atomic(file, value) { await fs.mkdir(path.dirname(file), { recursive: true }); const tmp = `${file}.${crypto.randomUUID()}.tmp`; await fs.writeFile(tmp, value); await fs.rename(tmp, file) }
const previous = JSON.parse(await fs.readFile(path.join(output, '.seo-manifest.json'), 'utf8').catch(() => '{}'))
const shellFile = path.join(output, '.seo-shell.html')
let shell = await fs.readFile(shellFile, 'utf8').catch(() => null)
if (!shell) { shell = await fs.readFile(path.join(output, 'index.html'), 'utf8'); await atomic(shellFile, shell) }
const database = createMariaDbStore(root)
let tracking
try { tracking = await createGoogleServices({ root, database, origin }).publicTracking() } finally { await database.close() }
for (const page of catalog) {
  const exists = localImage(page.shareImage) && await fs.access(path.join(root, 'public', page.shareImage.slice(1))).then(() => true, () => false)
  if (!exists) page.shareImage = '/share-preview.png'
}
const images = await optimizeImages(root, output, [state.siteContent.siteMedia?.heroImage || '/Uploads/PrjData/bdff6df7-b413-4f86-8b8b-c89fe695d30d.jpg', ...state.projects.map((p) => p.images?.[0]), ...state.articles.map((a) => a.image), ...state.customPages.map((p) => p.image), ...catalog.map((p) => p.shareImage)])
state.bootstrap.imageManifest = images.manifest
state.bootstrap.tracking = tracking
const version = hash({ bootstrap: state.bootstrap, archive: state.archive, dictionary, tracking }).slice(0, 16)
const contentRoot = path.join(output, 'content', version)
await atomic(path.join(contentRoot, 'bootstrap.json'), safeJson(state.bootstrap))
await atomic(path.join(contentRoot, 'archive.json'), safeJson(state.archive))
await atomic(path.join(contentRoot, 'archive-en.json'), safeJson(dictionary))
await atomic(path.join(output, 'content/bootstrap.json'), safeJson({ ...state.bootstrap, contentVersion: version }))
const entries = {}, writes = []
const fullCatalog = new Map(catalog.map((p) => [p.path, p]))
function textMarkup(page) {
  const en = page.locale === 'en', trans = (s) => en ? translate(s) : s
  const route = page.basePath
  let paragraphs = [], links = [], richHtml = ''
  if (page.type === 'article') {
    const detail = state.details.find((a) => `/articles/${a.id}` === route)
    paragraphs = (detail?.paragraphs || []).map(trans)
    const html = en ? detail?.englishContentHtml : detail?.contentHtml
    if (html) richHtml = sanitizeRichContent(html)
    links = (detail?.files || []).filter((f) => f.sourceUrl && /^(https?:\/\/|\/(?!\/))/.test(f.sourceUrl)).map((f) => ({ href: f.sourceUrl, label: trans(f.name || f.sourceLabel) }))
  } else if (page.type === 'project') {
    const project = state.projects.find((p) => `/projects/${p.id}` === route)
    paragraphs = [trans(project.description || ''), ...(project.timeline || []).map((event) => [event.date?.slice(0, 10), trans(event.title), trans(event.summary)].filter(Boolean).join(' — '))]
  } else if (page.type === 'custom') {
    paragraphs = en ? page.record.en?.paragraphs || [] : page.record.paragraphs || []
    const html = en ? page.record.en?.contentHtml : page.record.contentHtml
    if (html) richHtml = sanitizeRichContent(html)
  }
  const manual = state.overrides.translations.en[route]
  if (en && manual?.paragraphs?.length) { paragraphs = manual.paragraphs; richHtml = '' }
  if (['/projects', '/articles', '/services', '/pages'].includes(route)) {
    const type = { '/projects': 'project', '/articles': 'article', '/services': 'service', '/pages': 'custom' }[route]
    links.push(...catalog.filter((p) => p.type === type && p.locale === page.locale && p.indexable).map((p) => ({ href: localizedPath(p.path, page.locale), label: p.title.replace(/ \|.*$/, '') })))
  }
  if (publicEstimatorEnabled && page.type === 'service' && page.label === 'فورجینگ سر‌به‌سر میلگرد') {
    links.push({ href: localizedPath('/forging-estimator', page.locale), label: page.locale === 'en' ? 'Estimate forging cost' : 'محاسبه هزینه فورجینگ' })
  }
  links.push(...['/', '/services', '/projects', '/articles', '/about', '/contact', '/pages'].filter((r) => r !== route).map((r) => ({ href: localizedPath(r, page.locale), label: fullCatalog.get((en ? '/en' : '') + (r === '/' && en ? '' : r))?.title || r })))
  const image = localImage(page.image || page.shareImage), optimized = images.manifest[image]
  return `<main id="seo-fallback" class="seo-fallback" lang="${page.locale}" dir="${en ? 'ltr' : 'rtl'}"><article><p class="seo-eyebrow">ARCPOL / ${escape(page.type.toUpperCase())}</p><h1>${escape(page.title.replace(/ \|.*$/, ''))}</h1><p>${escape(page.description)}</p>${image ? `<img src="${escape(optimized?.src || image)}" ${optimized ? `srcset="${escape(optimized.srcset)}" sizes="(max-width: 640px) 100vw, 760px"` : ''} alt="${escape(page.shareImageAlt)}" width="960" height="600" fetchpriority="high" style="max-width:100%;height:auto">` : ''}${richHtml || paragraphs.filter(Boolean).map((s) => `<p>${escape(s)}</p>`).join('')}<nav aria-label="${en ? 'Related pages' : 'صفحه‌های مرتبط'}"><ul>${links.map((l) => `<li><a href="${escape(l.href)}">${escape(l.label)}</a></li>`).join('')}</ul></nav></article></main>`
}
for (const page of catalog) {
  const text = textMarkup(page), fingerprint = hash({ page, text })
  const old = previous.entries?.[page.path]
  const modified = old?.hash === fingerprint ? old.modified : new Date().toISOString()
  const counterpart = fullCatalog.get(page.locale === 'en' ? page.basePath : (page.basePath === '/' ? '/en' : `/en${page.basePath}`))
  const alternates = [page, counterpart].filter((p) => p?.indexable)
  let html = shell.replace(/<html[^>]*>/, `<html lang="${page.locale}" dir="${page.locale === 'en' ? 'ltr' : 'rtl'}">`)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escape(page.title)}</title>`)
  const meta = (kind, key, value) => { const pattern = new RegExp(`<meta\\s+${kind}="${key}"\\s+content="[^"]*"\\s*\\/?>`); const tag = `<meta ${kind}="${key}" content="${escape(value)}" />`; html = pattern.test(html) ? html.replace(pattern, tag) : html.replace('</head>', `${tag}\n</head>`) }
  meta('name', 'description', page.description); meta('name', 'robots', page.indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow')
  for (const [key, value] of Object.entries({ title: page.shareTitle, description: page.shareDescription, url: urlFor(page.path), image: new URL(page.shareImage, origin).href, 'image:alt': page.shareImageAlt, locale: page.locale === 'en' ? 'en_US' : 'fa_IR' })) meta('property', `og:${key}`, value)
  for (const [key, value] of Object.entries({ title: page.shareTitle, description: page.shareDescription, image: new URL(page.shareImage, origin).href, 'image:alt': page.shareImageAlt })) meta('name', `twitter:${key}`, value)
  html = html.replace(/<link\s+rel="canonical"[^>]*>/, `<link rel="canonical" href="${escape(urlFor(page.path))}" />`)
    .replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<link[^>]*hreflang="[^"]*"[^>]*>/g, '')
    .replace(/<noscript id="seo-fallback-slot">[\s\S]*?<\/noscript>/, '')
    .replace(/<div id="app">[\s\S]*?(?=\n    <script\b)/, `<div id="app">${text}</div>`)
    .replace('</head>', `${alternates.map((p) => `<link rel="alternate" hreflang="${p.locale}" href="${escape(urlFor(p.path))}">`).join('\n')}\n${alternates.length === 2 ? `<link rel="alternate" hreflang="x-default" href="${escape(urlFor(page.basePath))}">` : ''}\n<script type="application/ld+json">${safeJson(seoStructuredData(page, origin))}</script>\n<meta name="arcpol-page-data" content="${escape(safeJson({ ...page, record: undefined, contentVersion: version }))}">\n</head>`)
  const relative = `${page.path.split('/').filter(Boolean).join('/')}${page.path === '/' ? '' : '/'}index.html`
  writes.push([path.join(output, relative), html])
  entries[page.path] = { file: relative, hash: fingerprint, modified, locale: page.locale, type: page.type, title: page.title, description: page.description, indexable: page.indexable, translationReady: page.translationReady !== false }
}
// Stage every file before replacing any published HTML. Sitemap is committed last.
const stage = await fs.mkdtemp(path.join(output, '.seo-stage-'))
try {
  for (let i = 0; i < writes.length; i++) await fs.writeFile(path.join(stage, String(i)), writes[i][1])
  for (let i = 0; i < writes.length; i++) { await fs.mkdir(path.dirname(writes[i][0]), { recursive: true }); await fs.rename(path.join(stage, String(i)), writes[i][0]) }
} finally { await fs.rm(stage, { recursive: true, force: true }) }
for (const [route, old] of Object.entries(previous.entries || {})) if (!entries[route] && old.file && !old.file.includes('..') && old.file.endsWith('/index.html')) await fs.rm(path.join(output, old.file), { force: true })
const maps = []
for (const locale of ['fa', 'en']) for (const type of ['page', 'service', 'project', 'article', 'custom']) {
  const pages = catalog.filter((p) => p.locale === locale && p.type === type && p.indexable)
  for (let start = 0; start < pages.length; start += 45000) {
    const filename = `sitemaps/${locale}-${type}-${Math.floor(start / 45000) + 1}.xml`
    const content = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.slice(start, start + 45000).map((p) => `<url><loc>${escape(urlFor(p.path))}</loc><lastmod>${entries[p.path].modified}</lastmod></url>`).join('\n')}</urlset>`
    await atomic(path.join(output, filename), content); maps.push(filename)
  }
}
await atomic(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nDisallow: /.\nSitemap: ${origin}/sitemap.xml\n`)
await atomic(path.join(output, '404.html'), shell.replace(/<title>[\s\S]*?<\/title>/, '<title>404 | ARCPOL</title>').replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex,follow">').replace(/<div id="app">[\s\S]*?(?=\n    <script\b)/, '<div id="app"><main class="seo-fallback"><h1>۴۰۴ — Page not found</h1><a href="/">خانه / Home</a></main></div>'))
const issues = [], titles = new Map(), descriptions = new Map()
for (const p of catalog.filter((p) => p.indexable)) {
  if (!p.description || p.description.length < 60) issues.push({ path: p.path, code: 'short-description', message: 'توضیح کوتاه یا ناقص است.' })
  if (p.title.length > 100) issues.push({ path: p.path, code: 'long-title', message: 'عنوان طولانی است و ممکن است در نتایج کوتاه شود.' })
  for (const [key, map] of [['title', titles], ['description', descriptions]]) { if (map.has(p[key])) issues.push({ path: p.path, code: `duplicate-${key}`, message: key === 'title' ? 'عنوان تکراری است.' : 'توضیح تکراری است.' }); else map.set(p[key], p.path) }
}
const manifest = { generatedAt: new Date().toISOString(), version, entries, sitemapCount: catalog.filter((p) => p.indexable).length, maps, issues, missingImages: images.missing, pendingTranslations: catalog.filter((p) => p.locale === 'en' && !p.translationReady).map((p) => p.basePath) }
await atomic(path.join(output, '.seo-manifest.json'), JSON.stringify(manifest))
await atomic(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${maps.map((name) => `<sitemap><loc>${origin}/${name}</loc></sitemap>`).join('\n')}</sitemapindex>`)
console.log(`Published ${catalog.length} localized routes; ${manifest.sitemapCount} sitemap URLs in ${maps.length} maps; ${issues.length} SEO notices.`)
})
