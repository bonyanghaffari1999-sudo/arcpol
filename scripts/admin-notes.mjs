import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { sanitizeRichContent } from './rich-content.mjs'

export function createAdminNotesStore(root, database) {
  let queue = Promise.resolve()
  const file = path.join(root, '.local-data', 'admin-notes.json')
  const empty = () => ({ version: 1, revision: 0, notes: [] })
  async function get() {
    if (await database.isConfigured()) return (await database.getDocument('admin-notes')) ?? empty()
    try { return JSON.parse(await fs.readFile(file, 'utf8')) }
    catch (error) { if (error.code === 'ENOENT') return empty(); throw error }
  }
  async function save(input) {
    if (!input || input.version !== 1 || !Number.isSafeInteger(input.revision) || !Array.isArray(input.notes) || input.notes.length > 1000) {
      throw Object.assign(new Error('ساختار یادداشت‌ها معتبر نیست.'), { status: 400 })
    }
    const ids = new Set()
    const notes = input.notes.map((note) => {
      if (!note || !/^[a-zA-Z0-9-]{1,100}$/.test(note.id) || ids.has(note.id)
        || typeof note.title !== 'string' || !note.title.trim() || note.title.length > 180
        || (note.tags && (!Array.isArray(note.tags) || note.tags.length > 20 || note.tags.some((tag) => typeof tag !== 'string' || tag.length > 60)))) {
        throw Object.assign(new Error('عنوان یا برچسب یادداشت معتبر نیست.'), { status: 400 })
      }
      ids.add(note.id)
      return { id: note.id, title: note.title.trim(), contentHtml: sanitizeRichContent(note.contentHtml || ''),
        tags: (note.tags || []).map((tag) => tag.trim()).filter(Boolean), pinned: Boolean(note.pinned) }
    })
    const work = queue.then(async () => {
      const current = await get()
      if (current.revision !== input.revision) throw Object.assign(new Error('یادداشت‌ها در پنجرهٔ دیگری تغییر کرده‌اند. بازخوانی کنید.'), { status: 409 })
      for (const note of notes) {
        const old = current.notes.find((item) => item.id === note.id)
        const unchanged = old && ['title', 'contentHtml', 'tags', 'pinned'].every((key) => JSON.stringify(old[key]) === JSON.stringify(note[key]))
        note.updatedAt = unchanged ? old.updatedAt : new Date().toISOString()
      }
      const next = { version: 1, revision: current.revision + 1, notes }
      if (await database.isConfigured()) await database.putDocument('admin-notes', next, { backup: true })
      else {
        await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
        const temp = file + '.' + crypto.randomUUID()
        await fs.writeFile(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600 })
        await fs.rename(temp, file)
      }
      return next
    })
    queue = work.catch(() => {})
    return work
  }
  return { get, save }
}
