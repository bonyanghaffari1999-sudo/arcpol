import sanitizeHtml from 'sanitize-html'
import { richTags, safeRichImage, safeRichLink } from '../src/rich-content-policy.js'

export function sanitizeRichContent(html) {
  if (typeof html !== 'string' || html.length > 300000) throw Object.assign(new Error('متن قالب‌بندی‌شده معتبر نیست یا بیش از حد طولانی است.'), { status: 400 })
  return sanitizeHtml(html, {
    allowedTags: richTags,
    allowedAttributes: {
      a: ['href', 'title'], img: ['src', 'alt', 'title'], ol: ['start'],
      th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'], col: ['span'],
      div: ['data-type'], ul: ['data-type'], li: ['data-type', 'data-checked'],
      input: ['type', 'checked', 'disabled'],
      p: ['style'], h2: ['style'], h3: ['style'], h4: ['style'],
    },
    allowedStyles: { '*': { 'text-align': [/^(left|right|center|justify)$/] } },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attrs) => ({ tagName, attribs: safeRichLink(attrs.href) ? { href: attrs.href, ...(attrs.title ? { title: attrs.title } : {}) } : {} }),
      input: (tagName, attrs) => ({ tagName, attribs: attrs.type === 'checkbox' ? { type: 'checkbox', disabled: '', ...(Object.hasOwn(attrs, 'checked') ? { checked: '' } : {}) } : {} }),
    },
    exclusiveFilter: (frame) => (frame.tag === 'img' && !safeRichImage(frame.attribs.src)) || (frame.tag === 'input' && frame.attribs.type !== 'checkbox'),
  })
}

export function sanitizeOverrideRichContent(value) {
  const clean = (record) => {
    if (!record) return
    for (const key of ['contentHtml', 'englishContentHtml']) {
      if (Object.hasOwn(record, key)) record[key] = sanitizeRichContent(record[key])
    }
  }
  for (const item of value.articles.added || []) clean(item)
  for (const item of value.articleDetails.added || []) clean(item)
  for (const collection of [value.articles, value.articleDetails]) {
    for (const patch of Object.values(collection.patches || {})) clean(patch?.fields || patch)
  }
  for (const page of value.customPages || []) { clean(page); clean(page.en) }
}
