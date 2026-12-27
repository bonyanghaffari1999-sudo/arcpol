import fs from 'node:fs/promises'
import path from 'node:path'

export async function savePublishedImage(sourceDirectory, liveDirectory, filename, image, saveMetadata) {
  const source = path.join(sourceDirectory, filename)
  const published = path.join(liveDirectory, filename), staged = path.join(liveDirectory, `.${filename}.tmp`)
  const sourceHandle = await fs.open(source, 'wx')
  let stagedWritten = false, linked = false
  try {
    try { await sourceHandle.writeFile(image) } finally { await sourceHandle.close() }
    if (published !== source) {
      const stagedHandle = await fs.open(staged, 'wx')
      stagedWritten = true
      try { await stagedHandle.writeFile(image); await stagedHandle.chmod(0o644) } finally { await stagedHandle.close() }
      await fs.link(staged, published)
      linked = true
      await fs.unlink(staged)
      stagedWritten = false
    }
    await saveMetadata()
  } catch (error) {
    await fs.unlink(source).catch(() => {})
    if (stagedWritten) await fs.unlink(staged).catch(() => {})
    if (linked) await fs.unlink(published).catch(() => {})
    throw error
  }
}
