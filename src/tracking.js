import { pathLocale, localizedPath } from './locale-paths.js'
let trackingId = '', lastPage = '', active = false
const admin = () => /^\/admin(?:\/|$)/.test(location.pathname) || location.hash.startsWith('#/admin')
export function trackEvent(name, params = {}) {
  if (!trackingId || admin()) return
  window.gtag?.('event', name, params)
}
export function trackPage(path, title) {
  if (admin() || !trackingId || path === lastPage) return
  lastPage = path
  // Filters, search terms and form data are never sent in the page URL.
  trackEvent('page_view', { page_location: `${location.origin}${path.split('?')[0]}`, page_title: title, language: pathLocale(path) })
}
export function startTracking(measurementId) {
  if (!/^G-[A-Z0-9]+$/.test(measurementId || '') || admin() || active) return
  active = true; trackingId = measurementId
  window.dataLayer = window.dataLayer || []
  window.gtag = function () { window.dataLayer.push(arguments) }
  window.gtag('js', new Date())
  window.gtag('config', trackingId, { send_page_view: false })
  const script = document.createElement('script'); script.async = true; script.src = `https://www.googletagmanager.com/gtag/js?id=${trackingId}`; document.head.append(script)
  document.addEventListener('click', (event) => {
    const a = event.target.closest?.('a[href]'); if (!a) return
    const href = a.getAttribute('href')
    if (/^(tel:|mailto:|https:\/\/wa\.me\/)/.test(href)) trackEvent('contact_click', { contact_method: href.startsWith('tel:') ? 'phone' : href.startsWith('mailto:') ? 'email' : 'whatsapp' })
    else if (/\.pdf(?:[?#]|$)/i.test(href)) trackEvent('file_download', { file_extension: 'pdf', file_name: new URL(href, location.origin).pathname.split('/').at(-1) })
  })
}
// Real hrefs remain crawlable and retain the current language, including async components.
export function localizeLinks(root = document, locale = pathLocale(location.pathname)) {
  for (const img of root.querySelectorAll('img[src]')) {
    const asset = window.__ARCPOL_IMAGES__?.[img.getAttribute('src')]
    if (!asset) continue
    img.src = asset.src; img.srcset = asset.srcset; img.sizes ||= '(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 480px'; img.width ||= asset.width; img.height ||= asset.height
    img.decoding = 'async'
    if (img.fetchPriority !== 'high' && !img.closest('.project-detail-cover')) img.loading = 'lazy'
  }
  for (const link of root.querySelectorAll('a[href^="/"]')) {
    const href = link.getAttribute('href')
    if (!/^\/(?:en\/)?(?:$|services(?:[/?]|$)|projects(?:[/?]|$)|articles(?:[/?]|$)|pages(?:[/?]|$)|building(?:[/?]|$)|about(?:[/?]|$)|contact(?:[/?]|$)|feedback(?:[/?]|$)|portal(?:[/?]|$)|terms(?:[/?]|$))/.test(href)) continue
    const next = localizedPath(href, locale)
    if (next !== href) link.setAttribute('href', next)
  }
}
