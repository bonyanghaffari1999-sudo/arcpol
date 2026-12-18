import { describeService } from './service-details.js'
import { serviceSlug } from './service-routes.js'
import { serviceNamesEn, serviceDescriptionsEn } from './i18n/services-en.js'
import { articleTitle } from './i18n/other-pages-en.js'
import { projectTitleLabel, projectTerm } from './i18n/projects-en.js'
import { localizedPath } from './locale-paths.js'

const sourceImage = '/share-preview.png'

export function normalizeSeoPagePath(value) {
  const path = String(value || '/').split('?')[0].split('#')[0]
  const normalized = `/${path.split('/').filter(Boolean).join('/')}`
  return normalized === '/' ? '/' : normalized
}

export function projectSeoTitle(project) {
  if (project.source === 'telegram-report') return `گزارش مستقل ${project.code || project.id}`.trim()
  if (project.source === 'field-reports' && !/^G-\d+$/iu.test(project.code || '')) return `گزارش تصویریِ بدون کد پروژه ${project.id}`
  if (project.source === 'field-reports') return `پروژه ${project.code}`
  if (project.code) return `پروژه ${project.code}`
  return project.usage ? `پروژهٔ ${project.usage} ${project.id}` : `رکورد پروژهٔ شرکت ${project.id}`
}

export function automaticProjectSeo(project, locale = 'fa') {
  const originalLabel = locale === 'en' ? projectTitleLabel(project, 'en', projectSeoTitle) : projectSeoTitle(project)
  const label = !project.code ? `${originalLabel} — ${locale === 'en' ? 'archive record' : 'سابقهٔ آرشیوی'} ${project.id}` : originalLabel
  const services = (project.services?.length ? project.services : [project.type]).filter(Boolean)
  const translate = (s) => serviceNamesEn[s] || projectTerm(s, 'en')
  const scope = services.map((s) => locale === 'en' ? translate(s) : s).filter((s) => locale !== 'en' || !/[\u0600-\u06ff]/.test(s)).join(locale === 'en' ? ' and ' : ' و ')
  const usage = locale === 'en' ? projectTerm(project.usage || '', 'en') : project.usage || ''
  const independent = project.source === 'telegram-report' || (project.source === 'field-reports' && !/^G-\d+$/.test(project.code || ''))
  const description = locale === 'en'
    ? `Explore ${label}${usage && !/[\u0600-\u06ff]/.test(usage) ? `, a ${usage.toLowerCase()} record` : ''}${scope ? ` covering ${scope.toLowerCase()}` : ''}. View documented photographs${independent ? ' and site observations' : ' and the recorded construction timeline'} in the ARCPOL archive.`
    : `مشخصات و تصاویر ${label}${usage ? ` با کاربری ${usage}` : ''}${scope ? `؛ ${scope}` : ''} را ببینید. ${independent ? 'مشاهدهٔ گزارش تصویری و نکات ثبت‌شدهٔ بازدید کارگاه' : 'مرور مستندات و روند ثبت‌شدهٔ فعالیت‌های ساختمانی'} در آرشیو مهندسین مشاور غفاری.`
  const detailedTitle = `${label}${scope ? ` | ${scope}` : ''} | ARCPOL`
  return { title: detailedTitle.length <= 95 ? detailedTitle : `${label} | ARCPOL`, description }
}

function describeServiceForSeo(name, locale) {
  const description = locale === 'en'
    ? serviceDescriptionsEn[name] || serviceNamesEn[name] || projectTerm(name, 'en')
    : describeService(name)
  return locale === 'en'
    ? `${description} Review how this service fits your project documentation and related building disciplines, then contact ARCPOL to discuss the scope.`
    : `${description} دامنهٔ خدمت را در ارتباط با مدارک پروژه و رشته‌های مهندسی ساختمان بررسی کنید و برای روشن‌شدن جزئیات همکاری با Arcpol گفت‌وگو کنید.`
}

function describeArticleForSeo(article, locale) {
  const title = locale === 'en' ? articleTitle(article) : article?.title || 'مقالهٔ فنی'
  const excerpt = String(article?.excerpt || '').replace(/\s+/g, ' ').trim()
  if (locale === 'en') {
    const intro = excerpt.length >= 70 ? `${excerpt.slice(0, 190).trimEnd()}${excerpt.length > 190 ? '…' : ''}` : `Explore ${title} in the ARCPOL technical archive.`
    return `${intro} Review the registered details and any available documents or reference links for this engineering resource.`
  }
  const intro = excerpt.length >= 70 ? `${excerpt.slice(0, 190).trimEnd()}${excerpt.length > 190 ? '…' : ''}` : `مقالهٔ «${title}» را در آرشیو فنی مهندسین مشاور غفاری (ARCPOL) ببینید.`
  return `${intro} اطلاعات ثبت‌شده، تصویر و سندهای در دسترس این عنوان را بررسی کنید؛ پیوند منابع اصلی، در صورت ثبت، در صفحه آمده است.`
}

const corePages = [
  { path: '/', type: 'page', label: 'صفحهٔ اصلی', title: 'Arcpol | مهندسی و ساخت ساختمان', description: 'مهندسین مشاور غفاری (ARCPOL)؛ خدمات طراحی معماری و سازه، مطالعات خاک، آزمایش، نظارت و اجرای ساختمان. سوابق پروژه‌ها را ببینید و برای همکاری مشاوره بگیرید.', bodyText: 'معرفی خدمات مهندسی و ساخت ساختمان Arcpol؛ از طراحی و آزمایش تا نظارت و اجرا.', shareTitle: 'مهندسین مشاور غفاری', shareDescription: 'از مطالعات ژئوتکنیک و طراحی مهندسی تا نظارت و اجرا؛ راهکارهای یکپارچه برای ساختی دقیق و مطمئن.', shareImage: '/share-preview.png', shareImageAlt: 'نشان ARCPOL و نشان‌های انگلیسی و فارسی غفاری کنار مدل سه‌بعدی ساختمان، با واترمارک بزرگ نشان غفاری در پس‌زمینه' },
  { path: '/services', type: 'page', label: 'خدمات', title: 'خدمات مهندسی ساختمان | Arcpol', description: 'خدمات مهندسین مشاور غفاری در طراحی، ژئوتکنیک و آزمایشگاه، نظارت، اجرا و مدیریت ساخت؛ دامنهٔ هر خدمت و نمونه‌های مستند مرتبط را بررسی و درخواست مشاوره ثبت کنید.', bodyText: 'خدمات مهندسی و ساخت ساختمان؛ مسیرهای طراحی، ژئوتکنیک، آزمایش، اجرا و مدیریت پروژه.' },
  { path: '/building', type: 'page', label: 'ساختمان تعاملی', title: 'ساختمان تعاملی | Arcpol', description: 'مراحل ساخت ساختمان را در مدل سه‌بعدی مفهومی ARCPOL کشف کنید؛ از خاک و پی تا سازه، تأسیسات و تکمیل بنا، خدمات مهندسی مرتبط با هر بخش را ببینید.', bodyText: 'مدل مفهومی سه‌بعدی ساختمان و خدماتی که در مراحل مختلف ساخت به آن مرتبط‌اند.' },
  { path: '/projects', type: 'page', label: 'آرشیو پروژه‌ها', title: 'آرشیو پروژه‌ها | Arcpol', description: 'آرشیو پروژه‌های مهندسین مشاور غفاری و گزارش‌های تصویری کارگاه را مرور کنید؛ جست‌وجو بر اساس نوع خدمت و کاربری، مشاهدهٔ تصاویر و روند ثبت‌شدهٔ فعالیت‌ها.', bodyText: 'مرور سوابق تصویری و رکوردهای مستند آرشیو عمومی Arcpol.' },
  { path: '/about', type: 'page', label: 'دربارهٔ شرکت', title: 'دربارهٔ Arcpol | مهندسی و ساخت', description: 'با مهندسین مشاور غفاری (ARCPOL)، تیم و رشته‌های معماری، سازه، مکانیک و برق آشنا شوید؛ معرفی اصول کاری و روش همکاری در طراحی، نظارت و ساخت ساختمان.', bodyText: 'آشنایی با گروه مهندسین مشاور غفاری و دامنهٔ خدمات مهندسی و ساخت ساختمان.' },
  { path: '/articles', type: 'page', label: 'مقاله‌ها', title: 'مقالات و دانش فنی | Arcpol', description: 'مقاله‌ها و منابع فنی مهندسی ساختمان در ARCPOL؛ مرور مباحث مقررات ملی، آیین‌نامه‌ها و مستندات تخصصی، همراه پیوند منابع و فایل‌های موجود در آرشیو.', bodyText: 'مقاله‌ها و منابع فنی ثبت‌شده در آرشیو Arcpol.' },
  { path: '/contact', type: 'page', label: 'تماس', title: 'تماس با Arcpol | دفتر و خدمات مهندسی', description: 'برای مشاوره دربارهٔ طراحی، آزمایش، نظارت و اجرای ساختمان با مهندسین مشاور غفاری تماس بگیرید؛ شماره‌های رسمی، نشانی دفتر و راه‌های درخواست همکاری در ARCPOL.', bodyText: 'راه‌های رسمی تماس با Arcpol برای گفت‌وگو دربارهٔ خدمات مهندسی و ساخت.' },
  { path: '/feedback', type: 'page', label: 'ثبت بازخورد', title: 'ثبت بازخورد | Arcpol', description: 'تجربهٔ همکاری، پیشنهاد یا بازخورد خود دربارهٔ خدمات مهندسی و ساخت ARCPOL را ثبت کنید؛ دیدگاه شما به بهبود کیفیت ارتباط و ارائهٔ خدمات کمک می‌کند.', bodyText: 'فرم ثبت بازخورد برای تجربه‌ها و پیشنهادهای مربوط به همکاری با Arcpol.' },
  { path: '/terms', type: 'page', label: 'حقوق نشر، شرایط استفاده و حریم خصوصی', title: 'حقوق نشر، شرایط استفاده و حریم خصوصی | Arcpol', description: 'حقوق آثار اختصاصی، شرایط بازنشر، نحوهٔ ثبت پذیرش فرم‌ها و اطلاعات آمار بازدید در ARCPOL.', bodyText: 'شرایط استفاده، حقوق نشر و اطلاع‌رسانی حریم خصوصی وب‌سایت Arcpol.' },
  { path: '/portal', type: 'page', label: 'نمونهٔ پنل مشتریان', title: 'نمونهٔ پنل مشتریان | Arcpol', description: 'پیش‌نمایش نمایشیِ پنل مشتریان؛ اطلاعات این صفحه ساختگی است و به پروژهٔ واقعی متصل نیست.', bodyText: 'پیش‌نمایش ساختگی پنل مشتریان؛ این صفحه به پروژه یا مشتری واقعی متصل نیست.', indexable: false },
]

export function createSeoPageCatalog({ services = [], projects = [], articles = [], customPages = [], translations = {}, translate = (text) => projectTerm(text, 'en'), bilingual = true } = {}) {
  const pages = corePages.map((page) => ({
    ...page,
    image: sourceImage,
    shareTitle: page.shareTitle || page.title,
    shareDescription: page.shareDescription || page.description,
    shareImage: page.shareImage || sourceImage,
    shareImageAlt: page.shareImageAlt || page.title,
    indexable: page.indexable !== false,
  }))

  for (const name of services) {
    if (!name) continue
    const path = `/services/${serviceSlug(name)}`
    const title = `${name} | خدمات Arcpol`
    const description = describeServiceForSeo(name, 'fa')
    pages.push({ path, type: 'service', label: name, title, description, bodyText: description, image: sourceImage, shareTitle: title, shareDescription: description, shareImage: sourceImage, shareImageAlt: title, indexable: true })
  }

  const projectPhotoCount = (project) => new Set([...(project.images || []), ...(project.timeline || []).map((entry) => entry.image)].filter(Boolean)).size
  for (const project of [...projects].sort((left, right) => projectPhotoCount(right) - projectPhotoCount(left))) {
    const path = `/projects/${project.id}`
    const displayTitle = projectSeoTitle(project)
    const { title, description } = automaticProjectSeo(project)
    const image = [project.coverImage, ...(project.images || []), ...(project.timeline || []).map((entry) => entry.image)].find((value) => typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')) || sourceImage
    pages.push({ path, type: 'project', label: displayTitle, title, description, bodyText: description, image, shareTitle: title, shareDescription: description, shareImage: image, shareImageAlt: title, indexable: true })
  }

  for (const article of articles) {
    const path = `/articles/${article.id}`
    const title = `${article.title} | Arcpol`
    const description = describeArticleForSeo(article, 'fa')
    const image = typeof article.image === 'string' && article.image.startsWith('/') && !article.image.startsWith('//') ? article.image : sourceImage
    pages.push({ path, type: 'article', label: article.title, title, description, bodyText: description, image, shareTitle: title, shareDescription: description, shareImage: image, shareImageAlt: title, indexable: true })
  }

  pages.push({ path: '/pages', type: 'page', label: 'صفحه‌های سایت', title: 'صفحه‌های سایت | Arcpol', description: 'فهرست صفحه‌های منتشرشدهٔ مهندسین مشاور غفاری (ARCPOL)؛ خدمات مهندسی، سوابق پروژه‌ها، مقاله‌های فنی و صفحه‌های معرفی را ببینید و به بخش موردنظر بروید.', indexable: true })
  for (const record of customPages.filter((p) => p.adminStatus === 'published' && !p.deletedAt)) {
    pages.push({ path: `/pages/${record.slug}`, type: 'custom', label: record.title, title: `${record.title} | Arcpol`, description: record.description || record.paragraphs?.[0] || record.title, bodyText: (record.paragraphs || []).join('\n'), image: record.image || sourceImage, indexable: true, record })
  }
  const englishCore = {
    '/': ['ARCPOL | Engineering & Construction', 'Ghaffari Consulting Engineers (ARCPOL): architecture, structural design, ground studies, testing, supervision and construction. Explore our portfolio and discuss your project.'],
    '/services': ['Engineering Services | ARCPOL', 'Explore ARCPOL’s engineering services: architecture, structural and building services design, ground studies, testing, supervision and construction management.'],
    '/building': ['Interactive Building | ARCPOL', 'Explore a conceptual 3D building from ground preparation and foundations to structure, building services and finishes. Find ARCPOL services for each stage.'],
    '/projects': ['Project Archive | ARCPOL', 'Browse ARCPOL’s documented company projects and independent site reports. Filter by service and building use, and explore photographs and recorded timelines.'],
    '/about': ['About ARCPOL', 'Meet Ghaffari Consulting Engineers: our architecture, structural, mechanical and electrical teams, working principles and approach to engineering and construction.'],
    '/articles': ['Technical Articles & Resources | ARCPOL', 'Browse ARCPOL’s technical archive of engineering articles, Iranian building regulations and reference documents, with available files and original source links.'],
    '/contact': ['Contact ARCPOL', 'Discuss design, testing, supervision or construction with Ghaffari Consulting Engineers. Find ARCPOL’s official phone numbers, office address and contact channels.'],
    '/feedback': ['Share Feedback | ARCPOL', 'Share feedback or suggestions about working with ARCPOL. Your experience helps us improve communication and the delivery of engineering and construction services.'],
    '/terms': ['Copyright, Terms & Privacy | ARCPOL', 'Copyright notice, reuse restrictions, form consent and website analytics information for ARCPOL.'],
    '/portal': ['Client Portal Demo | ARCPOL', 'A fictional demonstration of a client portal. No real customer or project data is displayed.'],
    '/pages': ['Site Pages | ARCPOL', 'Browse published ARCPOL pages, including engineering services, documented projects, technical articles and company information.'],
  }
  const fa = pages.map((p) => ({ ...p, locale: 'fa', basePath: p.path, shareTitle: p.shareTitle || p.title, shareDescription: p.shareDescription || p.description, shareImage: p.shareImage || p.image || sourceImage, shareImageAlt: p.shareImageAlt || p.title }))
  if (!bilingual) return fa
  const en = fa.map((p) => {
    let title, description
    if (englishCore[p.path]) [title, description] = englishCore[p.path]
    else if (p.type === 'service') { title = `${serviceNamesEn[p.label] || translate(p.label)} | ARCPOL`; description = describeServiceForSeo(p.label, 'en') }
    else if (p.type === 'article') { const a = articles.find((a) => `/articles/${a.id}` === p.path); title = `${articleTitle(a)} | ARCPOL`; description = describeArticleForSeo(a, 'en') }
    else if (p.type === 'project') { const r = projects.find((r) => `/projects/${r.id}` === p.path); ({ title, description } = automaticProjectSeo(r, 'en')) }
    else { title = p.record?.en?.title || ''; description = p.record?.en?.description || p.record?.en?.paragraphs?.[0] || '' }
    const content = translations.en?.[p.path] || {}
    title = content.title || title
    description = content.description || description
    const hasPersian = (value) => /[\u0600-\u06ff]/.test(String(translate(value || '')))
    const manualBody = Array.isArray(content.paragraphs) && content.paragraphs.length > 0 && content.paragraphs.every((text) => !/[\u0600-\u06ff]/.test(text))
    let bodyReady = true
    if (p.type === 'project' && !manualBody) {
      const record = projects.find((r) => `/projects/${r.id}` === p.path)
      bodyReady = ![record?.description, ...(record?.timeline || []).flatMap((e) => [e.title, e.summary, e.focus])].some(hasPersian)
    }
    if (p.type === 'article' && !manualBody) {
      const record = articles.find((r) => `/articles/${r.id}` === p.path)
      bodyReady = Number(record?.id) === 1 || !hasPersian(record?.excerpt)
    }
    const ready = Boolean(title && description && !/[\u0600-\u06ff]/.test(`${title} ${description}`) && bodyReady && (p.type !== 'custom' || p.record?.en?.published))
    return { ...p, locale: 'en', path: localizedPath(p.path, 'en').replace(/\/$/, ''), title, label: title, description, bodyText: description, shareTitle: title, shareDescription: description, shareImageAlt: title, indexable: p.indexable && ready, translationReady: ready }
  })
  return [...fa, ...en]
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
