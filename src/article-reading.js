// Input must already be sanitized. Generated IDs remain stable when sections move.
function headingText(html) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', zwnj: '\u200c' }
  return html.replace(/<[^>]*>/g, ' ').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? match
    const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match
  }).replace(/\s+/g, ' ').trim()
}

function headingKey(text) {
  let hash = 2166136261
  for (const char of text.normalize('NFKC')) {
    hash ^= char.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

export function articleSections(sanitizedHtml) {
  const sections = []
  const used = new Set()
  const html = String(sanitizedHtml || '').replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, (match, attrs, body) => {
    const label = headingText(body)
    if (!label) return match
    const base = `article-section-${headingKey(label)}`
    let id = base, suffix = 2
    while (used.has(id)) id = `${base}-${suffix++}`
    used.add(id)
    sections.push({ id, label })
    return `<h2${attrs} id="${id}" tabindex="-1">${body}</h2>`
  })
  return { html, sections }
}

export function articleImage(article, locale) {
  return (locale === 'fa' && article?.imageFa) || article?.image || ''
}
