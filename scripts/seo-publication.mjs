import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const exec = promisify(execFile), queues = new Map()

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const processIsRunning = (pid) => {
  if (!Number.isSafeInteger(pid) || pid < 1) return false
  try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' }
}

export async function withSeoPublicationLock(root, output, publish) {
  const outputId = crypto.createHash('sha256').update(path.resolve(output)).digest('hex').slice(0, 16)
  const lock = path.join(root, '.local-data', `seo-publication-${outputId}.lock`)
  const token = crypto.randomUUID()
  const deadline = Date.now() + 300000
  await fs.mkdir(path.dirname(lock), { recursive: true })

  while (true) {
    try {
      await fs.mkdir(lock, { mode: 0o700 })
      await fs.writeFile(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, token, startedAt: Date.now() }), { flag: 'wx', mode: 0o600 })
      break
    } catch (error) {
      if (error.code !== 'EEXIST') {
        await fs.rm(lock, { recursive: true, force: true })
        throw error
      }
      let existing = null
      let directoryStat = null
      try {
        existing = JSON.parse(await fs.readFile(path.join(lock, 'owner.json'), 'utf8'))
        directoryStat = await fs.stat(lock)
      } catch {
        try { directoryStat = await fs.stat(lock) } catch { continue }
      }
      const stale = existing ? !processIsRunning(existing.pid) : Date.now() - directoryStat.mtimeMs > 30000
      if (stale) {
        let stillStale = false
        if (existing) {
          try {
            const current = JSON.parse(await fs.readFile(path.join(lock, 'owner.json'), 'utf8'))
            stillStale = current.token === existing.token && !processIsRunning(current.pid)
          } catch { /* The lock owner may be creating or releasing the lock. */ }
        } else {
          try {
            const current = await fs.stat(lock)
            stillStale = current.dev === directoryStat.dev && current.ino === directoryStat.ino && Date.now() - current.mtimeMs > 30000
          } catch { /* Another publisher already released it. */ }
        }
        if (stillStale) {
          const staleLock = `${lock}.stale-${crypto.randomUUID()}`
          try { await fs.rename(lock, staleLock); await fs.rm(staleLock, { recursive: true, force: true }) } catch (renameError) { if (renameError.code !== 'ENOENT') throw renameError }
          continue
        }
      }
      if (Date.now() >= deadline) throw new Error('Timed out waiting for the SEO publication lock.')
      await sleep(250)
    }
  }

  try { return await publish() } finally {
    try {
      const owner = JSON.parse(await fs.readFile(path.join(lock, 'owner.json'), 'utf8'))
      if (owner.token === token && owner.pid === process.pid) await fs.rm(lock, { recursive: true, force: true })
    } catch { /* The lock was already recovered after an interrupted publisher. */ }
  }
}

export async function publicationStatus(root) {
  return JSON.parse(await fs.readFile(path.join(root, '.local-data/seo-publication.json'), 'utf8').catch(() => '{"state":"not-built"}'))
}
export function regenerateSeoOutput(root) {
  const output = path.resolve(process.env.SEO_OUTPUT_DIR || path.join(root, 'dist'))
  const job = (queues.get(output) || Promise.resolve()).catch(() => {}).then(async () => {
    const file = path.join(root, '.local-data/seo-publication.json')
    await fs.mkdir(path.dirname(file), { recursive: true })
    const update = async (state) => { const tmp = `${file}.${process.pid}.tmp`; await fs.writeFile(tmp, JSON.stringify(state)); await fs.rename(tmp, file); return state }
    if (!await fs.access(path.join(output, 'index.html')).then(() => true, () => false)) return update({ state: 'not-built', message: 'محتوا ذخیره شد؛ ابتدا نسخهٔ تولید را بسازید.' })
    await update({ state: 'publishing', startedAt: new Date().toISOString() })
    try {
      await exec(process.execPath, [path.join(root, 'scripts/generate-seo-output.mjs')], { cwd: root, env: { ...process.env, SEO_OUTPUT_DIR: output }, timeout: 360000, maxBuffer: 1024 * 1024 })
      return await update({ state: 'published', publishedAt: new Date().toISOString() })
    } catch {
      return update({ state: 'failed', failedAt: new Date().toISOString(), message: 'محتوا ذخیره شد، اما انتشار خروجی انجام نشد؛ از بخش سلامت سئو دوباره انتشار را اجرا کنید.' })
    }
  })
  queues.set(output, job)
  job.finally(() => { if (queues.get(output) === job) queues.delete(output) })
  return job
}
