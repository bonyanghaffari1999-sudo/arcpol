import { serviceGuides } from './service-guides.js'
import { englishGuides } from './service-guides-en.js'
import { localizedPath } from './locale-paths.js'
import { serviceSlug } from './service-routes.js'

export function serviceGuideNavigation(title, allNames, sameCategory, locale = 'fa') {
  const fa = serviceGuides[title]
  const guide = locale === 'en' ? englishGuides[title] : fa
  const explicit = title === 'فورجینگ سر‌به‌سر میلگرد'
    ? ['آزمایش مصالح ساختمانی', 'کنترل و بازرسی جوش', 'آزمایش‌های کارگاهی'] : fa?.related || []
  const allowed = new Set(allNames)
  const unique = (names) => [...new Set(names)].filter(name => name !== title && allowed.has(name))
  const related = unique(explicit)
  const category = unique(sameCategory).filter(name => !related.includes(name)).slice(0, 4)
  const link = name => ({ name, href: localizedPath('/services/' + serviceSlug(name) + '/', locale) })
  return { guide, related: related.map(link), category: category.map(link) }
}
