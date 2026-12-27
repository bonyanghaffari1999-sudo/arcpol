const key = 'arcpol_first_visit_v1'
const lifetime = 30 * 24 * 60 * 60 * 1000

export function captureFirstVisit() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    if (saved && Date.now() >= saved.at && Date.now() - saved.at < lifetime) return saved
    const params = new URLSearchParams(location.search)
    let referrer = ''
    try { if (document.referrer) referrer = new URL(document.referrer).hostname } catch { /* unavailable */ }
    const data = { at: Date.now(), landing: location.pathname.slice(0, 300), referrer: referrer.slice(0, 200) }
    for (const name of ['utm_source', 'utm_medium', 'utm_campaign']) data[name] = (params.get(name) || '').slice(0, 100)
    localStorage.setItem(key, JSON.stringify(data))
    return data
  } catch { return null }
}
