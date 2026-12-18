import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'
export async function optimizeImages(root, output, sources) {
  const manifest = {}, missing = []
  const unique = [...new Set(sources.filter((p) => typeof p === 'string' && /^\/(?!\/|api\/)/.test(p) && /\.(jpe?g|png|webp|avif)$/i.test(p)))]
  for (let i = 0; i < unique.length; i += 4) await Promise.all(unique.slice(i, i + 4).map(async (source) => {
    const file = path.resolve(root, 'public', source.slice(1)), publicRoot = path.resolve(root, 'public') + path.sep
    if (!file.startsWith(publicRoot)) return
    const stat = await fs.stat(file).catch(() => null)
    if (!stat) { missing.push(source); return }
    try {
      const meta = await sharp(file).metadata()
      if (!meta.width || !meta.height) return
      const name = crypto.createHash('sha256').update(`${source}:${stat.size}:${stat.mtimeMs}`).digest('hex').slice(0, 20)
      const widths = [...new Set([Math.min(480, meta.width), Math.min(960, meta.width), ...(source.includes('share-preview') ? [meta.width] : [])])].sort((a, b) => a - b)
      await fs.mkdir(path.join(output, 'optimized'), { recursive: true })
      for (const width of widths) {
        const target = path.join(output, 'optimized', `${name}-${width}.webp`)
        if (!await fs.access(target).then(() => true, () => false)) { const tmp = `${target}.${process.pid}.tmp`; await sharp(file).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(tmp); await fs.rename(tmp, target) }
      }
      manifest[source] = { src: `/optimized/${name}-${widths.at(-1)}.webp`, srcset: widths.map((w) => `/optimized/${name}-${w}.webp ${w}w`).join(', '), width: meta.width, height: meta.height }
    } catch { missing.push(source) }
  }))
  return { manifest, missing }
}
