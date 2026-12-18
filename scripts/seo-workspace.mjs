import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { initialSeoWorkspace, normalizeKeyword, keywordIntents, priorities, taskStatuses } from '../src/seo-workspace-data.js'

const error = (message, status = 400) => Object.assign(new Error(message), { status })
const text = (value, limit, required = false) => {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) throw error('یکی از فیلدهای فرم معتبر نیست.')
  return value.trim()
}
const id = (value) => {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) throw error('شناسهٔ رکورد معتبر نیست.')
  return value
}
const choice = (value, options) => {
  if (!Object.hasOwn(options, value)) throw error('گزینهٔ انتخاب‌شده معتبر نیست.')
  return value
}
export function validateSeoWorkspace(value) {
  if (!value || value.version !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 0
    || !Array.isArray(value.keywords) || value.keywords.length > 1000
    || !Array.isArray(value.tasks) || value.tasks.length > 2000) throw error('ساختار اطلاعات سئو معتبر نیست.')
  const keywords = value.keywords.map((k) => {
    if (!k || typeof k !== 'object' || Array.isArray(k)) throw error('کلمهٔ کلیدی معتبر نیست.')
    const targetPath = text(k.targetPath, 500, true)
    let decoded
    try { decoded = decodeURIComponent(targetPath) } catch { throw error('مسیر صفحه معتبر نیست.') }
    if (!/^\/(?!\/)[^?#\s\\]*$/.test(targetPath) || /^\/(admin|api)(\/|$)/i.test(decoded)
      || decoded.split('/').some((part) => part === '..' || part === '.') || /[?#\s\\]/.test(decoded)) throw error('مسیر صفحه باید یک نشانی عمومی در همین سایت باشد.')
    return { id: id(k.id), phrase: text(k.phrase, 180, true), group: text(k.group, 100, true),
      targetPath: targetPath.replace(/\/$/, '') || '/', priority: choice(k.priority, priorities),
      intent: choice(k.intent, keywordIntents), notes: text(k.notes, 2000) }
  })
  const keywordIds = new Set(keywords.map((k) => k.id))
  if (keywordIds.size !== keywords.length || new Set(keywords.map((k) => normalizeKeyword(k.phrase))).size !== keywords.length) throw error('کلمهٔ کلیدی یا شناسهٔ تکراری وجود دارد.')
  const tasks = value.tasks.map((t) => {
    if (!t || typeof t !== 'object' || Array.isArray(t)) throw error('تسک معتبر نیست.')
    const keywordId = t.keywordId ? id(t.keywordId) : ''
    if (keywordId && !keywordIds.has(keywordId)) throw error('کلمهٔ مرتبط با تسک پیدا نشد.')
    const dueDate = text(t.dueDate, 10)
    if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0, 10) !== dueDate)) throw error('تاریخ سررسید معتبر نیست.')
    return { id: id(t.id), title: text(t.title, 240, true), priority: choice(t.priority, priorities),
      status: choice(t.status, taskStatuses), keywordId, dueDate, assignee: text(t.assignee, 100), notes: text(t.notes, 3000) }
  })
  if (new Set(tasks.map((t) => t.id)).size !== tasks.length) throw error('شناسهٔ تسک تکراری است.')
  return { version: 1, revision: value.revision, keywords, tasks }
}

export function createSeoWorkspaceStore(root, database) {
  let queue = Promise.resolve()
  const serialized = (work) => {
    const result = queue.then(work)
    queue = result.catch(() => {})
    return result
  }
  async function read(key, fallback) {
    if (await database.isConfigured()) return (await database.getDocument(key)) ?? fallback
    try { return JSON.parse(await fs.readFile(path.join(root, '.local-data', key + '.json'), 'utf8')) }
    catch (e) { if (e.code === 'ENOENT') return fallback; throw e }
  }
  async function write(key, value) {
    if (await database.isConfigured()) return database.putDocument(key, value, { backup: true })
    const dir = path.join(root, '.local-data')
    await fs.mkdir(dir, { recursive: true, mode: 0o700 })
    const file = path.join(dir, key + '.json'), temp = file + '.' + crypto.randomUUID()
    await fs.writeFile(temp, JSON.stringify(value), { flag: 'wx', mode: 0o600 })
    await fs.rename(temp, file)
  }
  async function get() { return read('seo-workspace', initialSeoWorkspace()) }
  async function save(value) {
    const checked = validateSeoWorkspace(value)
    return serialized(async () => {
      const current = await get()
      if (checked.revision !== current.revision) throw error('اطلاعات در پنجرهٔ دیگری تغییر کرده است. ابتدا بازخوانی کنید.', 409)
      const next = { ...checked, revision: current.revision + 1 }
      await write('seo-workspace', next)
      return next
    })
  }
  async function history() { return read('seo-keyword-history', []) }
  async function saveSnapshot(snapshot) {
    return serialized(async () => {
      const prior = await history()
      const next = [snapshot, ...prior.filter((item) => item.date !== snapshot.date)].slice(0, 12)
      await write('seo-keyword-history', next)
      return next
    })
  }
  return { get, save, history, saveSnapshot }
}

// Search Console returns page-level rows. Aggregate only exact normalized
// queries and keep the target page separate from other ranking pages.
export function keywordPerformance(keywords, rows, origin) {
  const byPhrase = new Map(keywords.map((k) => [normalizeKeyword(k.phrase), k]))
  const grouped = new Map()
  for (const row of rows) {
    const keyword = byPhrase.get(normalizeKeyword(row.keys?.[0]))
    if (!keyword || !row.keys?.[1]) continue
    let url
    try { url = new URL(row.keys[1]) } catch { continue }
    if (url.origin !== origin) continue
    const page = url.pathname.replace(/\/$/, '') || '/'
    const pages = grouped.get(keyword.id) || new Map()
    const previous = pages.get(page) || { clicks: 0, impressions: 0, positionTotal: 0 }
    const impressions = Number(row.impressions) || 0
    previous.clicks += Number(row.clicks) || 0
    previous.impressions += impressions
    previous.positionTotal += (Number(row.position) || 0) * impressions
    pages.set(page, previous)
    grouped.set(keyword.id, pages)
  }
  const metrics = (v) => v && ({ clicks: v.clicks, impressions: v.impressions,
    ctr: v.impressions ? v.clicks / v.impressions : null,
    position: v.impressions ? v.positionTotal / v.impressions : null })
  return keywords.map((k) => {
    const pages = grouped.get(k.id)
    return { id: k.id, phrase: k.phrase, targetPath: k.targetPath,
      target: metrics(pages?.get(k.targetPath)),
      pages: [...(pages || [])].map(([page, value]) => ({ page, ...metrics(value) })).sort((a, b) => b.impressions - a.impressions).slice(0, 5) }
  })
}
