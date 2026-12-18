import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import mariadb from 'mariadb'
import { createMariaDbStore } from './mariadb-store.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sources = {
  'source-site-content-v1': 'src/content.js',
  'source-service-details-v1': 'src/service-details.js',
  'source-building-content-v1': 'src/components/building/building-content.js',
  'source-en-other-pages-v1': 'src/i18n/other-pages-en.js',
  'source-en-services-v1': 'src/i18n/services-en.js',
  'source-en-building-v1': 'src/i18n/building-en.js',
}

async function walk(dir) {
  const result = []
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const item = path.join(dir, entry.name)
    if (entry.isDirectory()) result.push(...await walk(item))
    else if (entry.isFile()) result.push(item)
  }
  return result.sort()
}

async function main() {
  const env = await fs.readFile(path.join(root, '.env.mariadb'), 'utf8')
  const file = env.match(/^MARIADB_URL_FILE=(.+)$/m)?.[1]
  if (!file) throw new Error('Expected MARIADB_URL_FILE in .env.mariadb')
  const url = new URL((await fs.readFile(file, 'utf8')).trim())
  const conn = await mariadb.createConnection({ host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database: decodeURIComponent(url.pathname.slice(1)), charset: 'utf8mb4', bigIntAsNumber: true })
  const store = createMariaDbStore(root)
  try {
    await conn.query(`CREATE TABLE IF NOT EXISTS arcpol_stored_files (file_path VARCHAR(512) PRIMARY KEY, media_type VARCHAR(100) NOT NULL, byte_length BIGINT UNSIGNED NOT NULL, sha256 CHAR(64) NOT NULL, chunk_count INT UNSIGNED NOT NULL, imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`)
    await conn.query(`CREATE TABLE IF NOT EXISTS arcpol_stored_file_chunks (file_path VARCHAR(512) NOT NULL, chunk_index INT UNSIGNED NOT NULL, contents MEDIUMBLOB NOT NULL, PRIMARY KEY (file_path, chunk_index), CONSTRAINT fk_arcpol_stored_file FOREIGN KEY (file_path) REFERENCES arcpol_stored_files(file_path)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`)
    for (const [key, relative] of Object.entries(sources)) {
      const exports = await import(pathToFileURL(path.join(root, relative)).href)
      const value = Object.fromEntries(Object.entries(exports).filter(([, item]) => typeof item !== 'function'))
      const previous = await store.getDocument(key)
      if (previous !== null && JSON.stringify(previous) !== JSON.stringify(value)) throw new Error(`Existing data differs: ${key}; refusing to overwrite`)
      if (previous === null) await store.putDocument(key, value)
      console.log(`Content snapshot: ${key}`)
    }
    const translations = JSON.parse(await fs.readFile(path.join(root, 'src/i18n/archive-en.json'), 'utf8'))
    const translationKey = 'source-en-archive-v1'
    const previous = await store.getDocument(translationKey)
    if (previous !== null && JSON.stringify(previous) !== JSON.stringify(translations)) throw new Error(`Existing data differs: ${translationKey}; refusing to overwrite`)
    if (previous === null) await store.putDocument(translationKey, translations)

    // Preserve text embedded in templates and modules as an archival snapshot.
    // Runtime code is not changed to read this snapshot.
    const sourceFiles = (await walk(path.join(root, 'src'))).filter((file) => /\.(?:vue|js|json|css)$/i.test(file))
    sourceFiles.push(path.join(root, 'index.html'))
    const sourceSnapshot = {}
    for (const file of sourceFiles) sourceSnapshot[path.relative(root, file).split(path.sep).join('/')] = await fs.readFile(file, 'utf8')
    const sourceKey = 'source-project-text-files-v1'
    const priorSnapshot = await store.getDocument(sourceKey)
    if (priorSnapshot === null) {
      await store.putDocument(sourceKey, sourceSnapshot)
      console.log(`Archived ${Object.keys(sourceSnapshot).length} source text files`)
    } else {
      console.log(`Source text snapshot already exists; leaving it unchanged`)
    }

    for (const absolute of await walk(path.join(root, 'public/documents'))) {
      const relative = path.relative(root, absolute).split(path.sep).join('/')
      const stat = await fs.stat(absolute)
      const hash = createHash('sha256')
      for await (const part of createReadStream(absolute)) hash.update(part)
      const expected = hash.digest('hex')
      const existing = await conn.query('SELECT byte_length, sha256 FROM arcpol_stored_files WHERE file_path = ?', [relative])
      if (existing.length) {
        if (existing[0].sha256 !== expected || Number(existing[0].byte_length) !== stat.size) throw new Error(`Existing file differs: ${relative}; refusing to overwrite`)
        console.log(`Already imported: ${relative}`)
        continue
      }
      await conn.beginTransaction()
      try {
        const chunkCount = Math.ceil(stat.size / (1024 * 1024))
        await conn.query('INSERT INTO arcpol_stored_files (file_path, media_type, byte_length, sha256, chunk_count) VALUES (?, ?, ?, ?, ?)', [relative, 'application/pdf', stat.size, expected, chunkCount])
        let index = 0, bytes = 0
        const imported = createHash('sha256')
        for await (const chunk of createReadStream(absolute, { highWaterMark: 1024 * 1024 })) {
          imported.update(chunk); bytes += chunk.length
          await conn.query('INSERT INTO arcpol_stored_file_chunks (file_path, chunk_index, contents) VALUES (?, ?, ?)', [relative, index++, chunk])
        }
        if (bytes !== stat.size || index !== chunkCount || imported.digest('hex') !== expected) throw new Error(`File changed while importing: ${relative}`)
        await conn.commit()
        console.log(`Imported: ${relative}`)
      } catch (error) { await conn.rollback(); throw error }
    }
  } finally { await store.close(); await conn.end() }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1 })
