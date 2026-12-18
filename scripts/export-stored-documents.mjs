import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import mariadb from 'mariadb'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const output = process.argv[2]
if (!output) throw new Error('Provide a new empty output directory as the first argument.')
const destination = path.resolve(output)
await fs.mkdir(destination, { recursive: false, mode: 0o700 })
const env = await fs.readFile(path.join(root, '.env.mariadb'), 'utf8')
const config = env.match(/^MARIADB_URL_FILE=(.+)$/m)?.[1]
if (!config) throw new Error('Expected MARIADB_URL_FILE in .env.mariadb')
const url = new URL((await fs.readFile(config, 'utf8')).trim())
const db = await mariadb.createConnection({ host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database: decodeURIComponent(url.pathname.slice(1)), charset: 'utf8mb4', bigIntAsNumber: true })
try {
  const files = await db.query('SELECT file_path, byte_length, sha256, chunk_count FROM arcpol_stored_files ORDER BY file_path')
  for (const file of files) {
    if (!/^public\/documents\/[a-zA-Z0-9_./-]+\.pdf$/.test(file.file_path) || file.file_path.split('/').includes('..')) throw new Error('Invalid stored document path')
    const target = path.join(destination, file.file_path)
    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 })
    const handle = await fs.open(target, 'wx', 0o600)
    let length = 0
    const hash = createHash('sha256')
    try {
      for (let index = 0; index < file.chunk_count; index++) {
        const rows = await db.query('SELECT contents FROM arcpol_stored_file_chunks WHERE file_path = ? AND chunk_index = ?', [file.file_path, index])
        if (rows.length !== 1) throw new Error(`Missing chunk: ${file.file_path}`)
        const bytes = rows[0].contents
        await handle.writeFile(bytes)
        length += bytes.length; hash.update(bytes)
      }
      if (length !== Number(file.byte_length) || hash.digest('hex') !== file.sha256) throw new Error(`Document verification failed: ${file.file_path}`)
    } finally { await handle.close() }
  }
  console.log(`Exported and verified ${files.length} documents to ${destination}`)
} finally { await db.end() }
