export const richTags = ['p', 'br', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'a', 'img', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'colgroup', 'col', 'div', 'label', 'input']
export const richAttributes = ['href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'start', 'data-type', 'data-checked', 'type', 'checked', 'disabled', 'style']

export function safeRichAlignment(style) {
  const match = /^\s*text-align:\s*(left|right|center|justify)\s*;?\s*$/i.exec(style || '')
  return match ? `text-align: ${match[1].toLowerCase()}` : ''
}

export function safeRichLink(value) {
  if (typeof value !== 'string' || !value || /[\u0000-\u0020\\]/.test(value) || value.startsWith('//')) return false
  if (value.startsWith('/') || value.startsWith('#')) return true
  try { return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(value).protocol) } catch { return false }
}

export function safeRichImage(value) {
  if (typeof value !== 'string' || !/^\/(?!\/)/.test(value) || /[\u0000-\u0020\\]/.test(value)) return false
  try {
    const url = new URL(value, 'https://arcpol.com')
    const decoded = decodeURIComponent(url.pathname)
    return url.origin === 'https://arcpol.com' && !/^\/(api|admin)(\/|$)/i.test(decoded)
      && !decoded.split('/').some((part) => part === '..' || part === '.')
      && /\.(jpe?g|png|webp|avif|gif)$/i.test(decoded)
  } catch { return false }
}

export function paragraphsToHtml(paragraphs = []) {
  const escape = (text) => String(text ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  return (Array.isArray(paragraphs) ? paragraphs : []).map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('')
}
