// Transcribed from the supplied image-based company catalog, pages 2–21.
// The user confirmed that its stated company roles also apply to ARCPOL.
// Page numbers are retained for internal verification; private names and addresses are omitted.
const standardRoles = ['طراحی', 'نظارت', 'اجرا']
const neighborhoods = ['جهانشهر', 'جهانشهر', 'منطقهٔ ۸', 'منطقهٔ ۱', 'منطقهٔ ۱', 'منطقهٔ ۱', 'عظیمیه', 'عظیمیه', 'منطقهٔ ۱', 'گوهردشت، فاز ۳', 'منطقهٔ ۳', 'منطقهٔ ۴', 'منطقهٔ ۱۰', 'منطقهٔ ۱۰', 'منطقهٔ ۱۰', 'منطقهٔ ۵', 'منطقهٔ ۷', 'گلشهر', 'منطقهٔ ۲', 'منطقهٔ ۲']
// Adapted from the descriptive text on the corresponding catalog pages.
const narratives = [
  'کنار هم نشستن سنگ‌های روشن و تیره، به نما تضادی چشمگیر و هویتی مدرن بخشیده است.',
  'تفاوت رنگ آجرهای سفید و طوسی به تفکیک سطوح نما و ایجاد عمق بصری کمک می‌کند؛ بافت آجر نیز به ترکیب ساختمان انسجام می‌دهد.',
  'سنگ‌های روشن در کنار خطوط تیرهٔ پروفیل‌ها، هندسه و حجم‌های نما را برجسته می‌کنند و به ساختمان جلوه‌ای منظم می‌دهند.',
  'تضاد سنگ سفید و مشکی، در کنار هماهنگی خطوط و حجم‌ها، ظاهری شاخص و متعادل به نما بخشیده است.',
  'ترکیب سطوح سنگی با بافت آجر سفید، تنوعی از رنگ و بافت را در نمای ساختمان ایجاد می‌کند.',
  'خطوط تیرهٔ پروفیل در کنار سنگ روشن، بر هندسهٔ نما و تفکیک حجم‌های ساختمان تأکید دارند.',
  'سنگ سفید ازنا در کنار سنگ مشکی، ترکیبی متعادل از رنگ و بافت می‌سازد و جزئیات معماری نما را برجسته می‌کند.',
  'بافت طبیعی تراورتن در کنار سطح گرانیت طوسی، به نمای ساختمان تنوعی بصری و ظاهری متعادل بخشیده است.',
  'ترکیب سنگ‌های طوسی، مشکی و سفید با فرم مکعبی و خطوط صاف، به نما جلوه‌ای ساده و معاصر می‌دهد.',
  'آجر سفید در کنار سنگ مشکی، تضادی از رنگ و بافت ایجاد می‌کند و به نمای ساختمان هویتی هماهنگ می‌بخشد.',
  'شیارهای سنگ سفید ازنا در کنار بافت سنگ طوسی و گرانیت مشکی، به نما تنوعی در رنگ و پرداخت سطح داده‌اند.',
  'ترکیب بافت آجری و سطوح سنگی روشن و تیره، به تفکیک حجم‌ها و شکل‌گیری نمایی متعادل کمک می‌کند.',
  'آجرهای سفید و طوسی در کنار سنگ‌های تیره، با ایجاد تنوع در رنگ و بافت به تفکیک سطوح نما کمک می‌کنند.',
  'بافت گرم آجر سفید در کنار سنگ مشکی، تضادی چشمگیر ایجاد کرده و به تعریف حجم‌های معماری نما کمک می‌کند.',
  'هم‌نشینی مصالح آجری و سنگی با رنگ‌های روشن و تیره، به تفکیک بخش‌های نما و ایجاد ترکیبی متوازن کمک می‌کند.',
  'تفاوت بافت آجر و سنگ سفید در یک طیف رنگی روشن، جزئیاتی ظریف و ظاهری ساده و هماهنگ به نما داده است.',
  'سنگ مشکی در کنار سطوح روشن سنگ و آجر، بر خطوط و حجم‌های معماری تأکید می‌کند و به نما جلوه‌ای شاخص می‌دهد.',
  'بافت آجر سفید در کنار سطح سنگ مشکی، کنتراستی چشمگیر در ظاهر ساختمان ایجاد کرده است.',
  'هماهنگی سطوح آجری با سنگ سفید تراش‌خورده و سنگ طوسی، به جزئیات نما عمق و تنوع بافت می‌بخشد.',
  'آجر سفید در کنار سنگ‌های روشن و تیره، ترکیبی از بافت‌ها و رنگ‌ها را در نمای ساختمان شکل می‌دهد.',
]
const data = {
  'CAT-SA-01': { page: 2, floors: 5, units: 10, use: 'مسکونی', roof: 'وافل', facade: 'سنگ بازالت، سنگ سفید ازنا و گرانیت مشکی چرمی', roles: ['طراحی', 'نظارت', 'مجری', 'اجرا'] },
  'CAT-SA-02': { page: 3, floors: 5, structure: 'بتن‌آرمه', facade: 'آجر سفید و آجر طوسی', roles: ['طراحی', 'نظارت', 'اجرا', 'مجری'] },
  'CAT-SA-03': { page: 4, floors: 5, structure: 'فلزی', facade: 'سنگ سفید، سنگ طوسی و پروفیل مشکی', roles: ['طراحی', 'نظارت', 'مجری'] },
  'CAT-SA-04': { page: 5, floors: 5, units: 10, use: 'مسکونی', structure: 'بتن‌آرمه', facade: 'سنگ سفید و سنگ مشکی', roles: standardRoles },
  'CAT-SA-05': { page: 6, floors: 4, units: 4, use: 'مسکونی', structure: 'بتن‌آرمه', facade: 'سنگ طوسی، سنگ مشکی و آجر سفید', roles: standardRoles },
  'CAT-SA-06': { page: 7, floors: 5, units: 10, use: 'مسکونی', structure: 'بتن‌آرمه', facade: 'سنگ سفید و پروفیل مشکی', roles: standardRoles },
  'CAT-SA-07': { page: 8, floors: 5, structure: 'بتن‌آرمه', facade: 'سنگ سفید ازنا و سنگ مشکی', roles: standardRoles },
  'CAT-SA-08': { page: 9, floors: 5, structure: 'بتن‌آرمه', facade: 'سنگ تراورتن و گرانیت طوسی', roles: standardRoles },
  'CAT-SA-09': { page: 10, floors: 4, structure: 'بتن‌آرمه', facade: 'سنگ طوسی، مشکی و سفید', roles: standardRoles },
  'CAT-SA-10': { page: 11, floors: 5, structure: 'فلزی', facade: 'آجر سفید و سنگ مشکی', roles: standardRoles },
  'CAT-SA-11': { page: 12, floors: 5, units: 18, use: 'مسکونی', structure: 'بتن‌آرمه', facade: 'گرانیت مشکی، سنگ سفید ازنا شیاردار و سنگ طوسی اسکرچ', roles: standardRoles },
  'CAT-SA-12': { page: 13, floors: 3, structure: 'بتن‌آرمه', facade: 'آجر سفید، سنگ سفید و سنگ مشکی', roles: standardRoles },
  'CAT-SA-13': { page: 14, floors: 4, structure: 'بتن‌آرمه', unitsPerFloor: 'یک واحد در هر طبقه', facade: 'آجر سفید، آجر طوسی، سنگ طوسی و سنگ مشکی', roles: standardRoles },
  'CAT-SA-14': { page: 15, floors: 5, units: 10, use: 'مسکونی', structure: 'بتن‌آرمه', facade: 'آجر سفید و سنگ مشکی', roles: standardRoles },
  'CAT-SA-15': { page: 16, floors: 4, structure: 'بتن‌آرمه', facade: 'آجر سفید، آجر طوسی، سنگ سفید و سنگ مشکی', roles: standardRoles },
  'CAT-SA-16': { page: 17, floors: 4, structure: 'بتن‌آرمه', unitsPerFloor: 'یک واحد در هر طبقه', facade: 'آجر سفید و سنگ سفید', roles: standardRoles },
  'CAT-SA-17': { page: 18, floors: 6, structure: 'بتن‌آرمه', facade: 'سنگ سفید، آجر سفید و سنگ مشکی', roles: standardRoles },
  'CAT-SA-18': { page: 19, floors: 5, structure: 'بتن‌آرمه', facade: 'آجر سفید و سنگ مشکی', roles: standardRoles },
  'CAT-SA-19': { page: 20, floors: 4, units: 4, use: 'مسکونی', structure: 'بتن‌آرمه', facade: 'آجر سفید، سنگ سفید تراش‌خورده و سنگ طوسی', roles: standardRoles },
  'CAT-SA-20': { page: 21, floors: 4, units: 12, use: 'مسکونی', structure: 'بتن‌آرمه', facade: 'سنگ سفید، آجر سفید و سنگ مشکی', roles: ['طراحی', 'نظارت'] },
}

export function catalogProjectDetails(project) {
  const details = project?.source === 'manual' ? data[project.code] : null
  if (!details) return null
  const index = details.page - 2
  return { ...details, neighborhood: neighborhoods[index], narrative: narratives[index] }
}
