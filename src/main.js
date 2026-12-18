import { createApp } from 'vue'
import App from './App.vue'
import SiteIcon from './components/common/SiteIcon.vue'
import './styles/tokens.css'
import './style.css'
import { setProjectTranslations } from './i18n/projects-en.js'
import { startTracking } from './tracking.js'

try {
  const pageData = document.querySelector('meta[name="arcpol-page-data"]')?.content
  if (pageData) window.__ARCPOL_PAGE__ = JSON.parse(pageData)
} catch {
  // Static SEO metadata remains available even if page bootstrap data is invalid.
}

async function read(url) {
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw new Error('Content unavailable')
  return response.json()
}
try {
  const isAdmin = /^\/admin(?:\/|$)/.test(location.pathname) || location.hash.startsWith('#/admin')
  const app = createApp(App).component('SiteIcon', SiteIcon)
  if (isAdmin) {
    const { installAdminDashboard } = await import('./admin-nuxt.js')
    installAdminDashboard(app)
  }
  const version = window.__ARCPOL_PAGE__?.contentVersion
  const prefix = version ? `/content/${version}` : '/content'
  // Mount the login screen from public bootstrap data first. Protected admin
  // documents are fetched only after the user has an authenticated session.
  const documents = isAdmin
    ? await read(`${prefix}/bootstrap.json`).catch(() => ({}))
    : await read(`${prefix}/bootstrap.json`)
  documents.loadArchive = () => read(isAdmin ? '/api/admin/documents' : `${prefix}/archive.json`)
  documents.loadTranslations = async () => { const dictionary = await read(`${prefix}/archive-en.json`); setProjectTranslations(dictionary); return dictionary }
  if (/^\/en\/(projects|articles)(\/|$)/.test(location.pathname)) await documents.loadTranslations()
  window.__ARCPOL_IMAGES__ = documents.imageManifest || {}
  startTracking(documents.tracking?.measurementId)
  app.provide('siteContentDocuments', documents).mount('#app')
} catch (error) {
  console.error('ARCPOL content could not be loaded. The static page remains available.')
  const notice = document.createElement('p')
  notice.className = 'page-container'; notice.setAttribute('role', 'alert')
  notice.textContent = 'بارگذاری بخش تعاملی انجام نشد؛ صفحه را دوباره بارگذاری کنید. / Please reload to restore interactive features.'
  document.body.append(notice)
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {})
  }, { once: true })
}
