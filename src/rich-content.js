import DOMPurify from 'dompurify'
import { richTags, richAttributes, safeRichImage, safeRichLink, safeRichAlignment } from './rich-content-policy.js'

export function sanitizeRichHtml(html) {
  const clean = DOMPurify.sanitize(String(html || ''), { ALLOWED_TAGS: richTags, ALLOWED_ATTR: richAttributes, ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false })
  const template = document.createElement('template')
  template.innerHTML = clean
  for (const node of template.content.querySelectorAll('[style]')) {
    const alignment = safeRichAlignment(node.getAttribute('style'))
    if (alignment) node.setAttribute('style', alignment)
    else node.removeAttribute('style')
  }
  for (const link of template.content.querySelectorAll('a')) {
    if (!safeRichLink(link.getAttribute('href'))) link.removeAttribute('href')
    link.setAttribute('rel', 'noopener noreferrer')
  }
  for (const image of template.content.querySelectorAll('img')) {
    if (!safeRichImage(image.getAttribute('src'))) image.remove()
  }
  for (const input of template.content.querySelectorAll('input')) {
    if (input.getAttribute('type') !== 'checkbox') input.remove()
    else input.setAttribute('disabled', '')
  }
  return template.innerHTML
}

export function htmlToParagraphs(html) {
  const element = document.createElement('div')
  element.innerHTML = sanitizeRichHtml(html)
  for (const br of element.querySelectorAll('br')) br.replaceWith('\n')
  const blocks = [...element.querySelectorAll('p, h2, h3, h4, li, pre, blockquote, tr')]
    .filter((node) => !node.querySelector('p, h2, h3, h4, li, pre, blockquote, tr'))
  const texts = (blocks.length ? blocks.map((node) => node.textContent) : [element.textContent])
    .map((text) => text.trim()).filter(Boolean)
  return texts.flatMap((text) => text.match(/[\s\S]{1,20000}/g) || [])
}
