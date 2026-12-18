import fs from 'node:fs/promises'
import path from 'node:path'
import { createMariaDbStore } from './mariadb-store.mjs'
import { applyAdminPatch, emptyAdminOverrides, idAdminKey, mergeAdminCollection, normalizeAdminOverrides, projectAdminKey } from '../src/admin-data.js'
import * as defaults from '../src/content.js'

export async function readContentDocuments(root) {
  const files = { siteData: 'site-data', articleDetails: 'article-details', telegramProjects: 'telegram-projects', telegramReports: 'telegram-reports', telegramSyncMeta: 'telegram-sync-meta', adminOverrides: 'admin-overrides' }
  const store = createMariaDbStore(root)
  try {
    const stored = await store.isConfigured() ? await store.listDocuments(Object.values(files)) : {}
    return Object.fromEntries(await Promise.all(Object.entries(files).map(async ([key, file]) => [key, stored[file] ?? JSON.parse(await fs.readFile(path.join(root, 'src', `${file}.json`), 'utf8'))])))
  } finally { await store.close() }
}

export function publishableDocuments(documents) {
  const overrides = normalizeAdminOverrides(documents.adminOverrides)
  const pictured = (record) => {
    const timeline = (record.timeline || []).filter((entry) => entry.image && !entry.image.startsWith('/api/')).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    return timeline.length ? { ...record, timeline, images: timeline.map((entry) => entry.image) } : null
  }
  const projects = mergeAdminCollection([...documents.siteData.projects, ...[...documents.telegramProjects, ...documents.telegramReports].map(pictured).filter(Boolean)], overrides.projects, projectAdminKey).filter((r) => r.adminStatus !== 'draft')
  const articles = mergeAdminCollection(documents.siteData.articles, overrides.articles, idAdminKey).filter((r) => r.adminStatus !== 'draft')
  const articleIds = new Set(articles.map((r) => String(r.id)))
  const details = mergeAdminCollection(documents.articleDetails, overrides.articleDetails, idAdminKey).filter((r) => articleIds.has(String(r.id)))
  const customPages = overrides.customPages.filter((p) => p.adminStatus === 'published' && !p.deletedAt).map((p) => ({ ...p, en: p.en?.published ? p.en : { title: '', description: '', paragraphs: [], published: false } }))
  const siteContent = applyAdminPatch(Object.fromEntries(['company', 'disciplines', 'engagementModels', 'mission', 'principles', 'serviceGroups', 'additionalServices', 'sourceAboutProfile', 'teamDirectory', 'teamResponsibilities', 'vision'].map((k) => [k, defaults[k]])), overrides.siteContent)
  const paths = new Set(['/', '/services', '/building', '/projects', '/about', '/articles', '/contact', '/feedback', '/portal', '/terms', '/pages', ...projects.map((p) => `/projects/${p.id}`), ...articles.map((p) => `/articles/${p.id}`), ...customPages.map((p) => `/pages/${p.slug}`)])
  const publicOverrides = emptyAdminOverrides()
  publicOverrides.siteContent = overrides.siteContent
  publicOverrides.customPages = customPages
  publicOverrides.seo.pages = Object.fromEntries(Object.entries(overrides.seo.pages).filter(([p]) => paths.has(p.replace(/^\/en(?=\/|$)/, '') || '/') || /^\/(en\/)?services\//.test(p)))
  publicOverrides.translations.en = Object.fromEntries(Object.entries(overrides.translations.en).filter(([p]) => paths.has(p) || p.startsWith('/services/')))
  // Never serialize drafts, tombstones, credentials or private-media URLs into public files.
  const clean = (value) => JSON.parse(JSON.stringify(value, (key, item) => typeof item === 'string' && /^(?:\/api\/admin\/|tmp\/private|\.local-data\/)/.test(item) ? '' : item))
  const bootstrap = clean({ siteData: { projects: projects.filter((r) => !['field-reports', 'telegram-report'].includes(r.source)), articles }, articleDetails: details, telegramSyncMeta: { ...documents.telegramSyncMeta, publishedLinkedRecords: projects.filter((r) => r.source === 'field-reports' && /^G-\d+$/.test(r.code)).length, publishedIndependentReports: projects.filter((r) => r.source === 'telegram-report').length }, adminOverrides: publicOverrides })
  return { bootstrap, archive: clean({ telegramProjects: projects.filter((r) => r.source === 'field-reports'), telegramReports: projects.filter((r) => r.source === 'telegram-report') }), projects, articles, details, siteContent, overrides: publicOverrides, customPages }
}
