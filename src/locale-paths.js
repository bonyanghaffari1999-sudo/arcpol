export function stripLocale(path = '/') {
  return path.replace(/^\/en(?=\/|\?|$)/, '') || '/'
}

export function pathLocale(path = '/') {
  return /^\/en(?:\/|\?|$)/.test(path) ? 'en' : 'fa'
}

export function localizedPath(path = '/', locale = 'fa') {
  const [pathname, query = ''] = stripLocale(path).split('?')
  const clean = `/${pathname.split('/').filter(Boolean).join('/')}`
  const params = new URLSearchParams(query)
  params.delete('lang')
  const base = locale === 'en' && !clean.startsWith('/admin') ? `/en${clean === '/' ? '/' : clean}` : clean
  return `${base === '/' ? '/' : `${base.replace(/\/$/, '')}/`}${params.size ? `?${params}` : ''}`
}
