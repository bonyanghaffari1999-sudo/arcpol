import { localizedPath } from './locale-paths.js'

export function normalizeSeoPagePath(value) {
  const path = String(value || '/').split('?')[0].split('#')[0]
  const normalized = `/${path.split('/').filter(Boolean).join('/')}`
  return normalized === '/' ? '/' : normalized
}

export function resolveSeoMetadata(page, overrides = {}) {
  const value = overrides?.[normalizeSeoPagePath(page.path)] || {}
  const title = typeof value.title === 'string' && value.title.trim() ? value.title.trim() : page.title
  const description = typeof value.description === 'string' && value.description.trim() ? value.description.trim() : page.description
  const isHome = normalizeSeoPagePath(page.path) === '/'
  return {
    ...page,
    title,
    description,
    shareTitle: typeof value.shareTitle === 'string' && value.shareTitle.trim() ? value.shareTitle.trim() : (isHome ? page.shareTitle : title),
    shareDescription: typeof value.shareDescription === 'string' && value.shareDescription.trim() ? value.shareDescription.trim() : (isHome ? page.shareDescription : description),
    shareImage: typeof value.shareImage === 'string' && value.shareImage.trim() ? value.shareImage.trim() : page.shareImage,
    shareImageAlt: typeof value.shareImageAlt === 'string' && value.shareImageAlt.trim() ? value.shareImageAlt.trim() : page.shareImageAlt,
    indexable: typeof value.indexable === 'boolean' ? value.indexable : page.indexable,
  }
}

export function seoStructuredData(page, origin) {
  const canonical = new URL(localizedPath(page.path, page.locale), origin).href
  const org = { '@type': 'Organization', '@id': `${origin}/#organization`, name: 'Ghaffari Consulting Engineers / مهندسین مشاور غفاری', alternateName: 'ARCPOL', url: `${origin}/`, logo: `${origin}/favicon.svg` }
  const graph = [org, { '@type': 'WebSite', '@id': `${origin}/#website`, url: `${origin}/`, name: 'ARCPOL', publisher: { '@id': org['@id'] } }, { '@type': 'WebPage', '@id': `${canonical}#webpage`, url: canonical, name: page.title, description: page.description, inLanguage: page.locale, isPartOf: { '@id': `${origin}/#website` } }, { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: page.locale === 'en' ? 'Home' : 'خانه', item: new URL(localizedPath('/', page.locale), origin).href }, ...(page.basePath !== '/' ? [{ '@type': 'ListItem', position: 2, name: page.label, item: canonical }] : [])] }]
  if (page.type === 'service') graph.push({ '@type': 'Service', name: page.label, description: page.description, url: canonical, provider: { '@id': org['@id'] } })
  if (page.type === 'article') graph.push({ '@type': 'Article', headline: page.title, description: page.description, mainEntityOfPage: canonical, inLanguage: page.locale, publisher: { '@id': org['@id'] }, image: new URL(page.shareImage || '/share-preview.png', origin).href })
  return { '@context': 'https://schema.org', '@graph': graph }
}
