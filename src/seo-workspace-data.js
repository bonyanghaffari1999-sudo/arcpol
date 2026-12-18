import { serviceSlug } from './service-routes.js'

export const keywordIntents = { commercial: 'درخواست خدمت', informational: 'آموزشی', navigational: 'نام و برند' }
export const priorities = { high: 'بالا', medium: 'متوسط', low: 'کم' }
export const taskStatuses = { todo: 'انجام‌نشده', doing: 'در حال انجام', done: 'انجام‌شده' }

const suggestions = [
  ['دفتر خدمات مهندسی کرج', 'عمومی و محلی', '/', 'high', 'commercial'],
  ['مهندسین مشاور غفاری', 'برند', '/', 'high', 'navigational'],
  ['ARCPOL', 'برند', '/', 'high', 'navigational'],
  ['خدمات مهندسی ساختمان', 'عمومی و محلی', '/services', 'high', 'commercial'],
  ['طراحی معماری کرج', 'معماری', 'طراحی معماری', 'high', 'commercial'],
  ['طراحی نقشه معماری ساختمان', 'معماری', 'طراحی معماری', 'high', 'commercial'],
  ['طراحی مفهومی ساختمان', 'معماری', 'طراحی مفهومی و فاز صفر', 'medium', 'commercial'],
  ['نقشه‌های مصوب ساختمان', 'نقشه و مدارک', 'تهیهٔ نقشه‌های مصوب', 'high', 'commercial'],
  ['نقشه اجرایی ساختمان', 'نقشه و مدارک', 'تهیهٔ نقشه‌های اجرایی چهار رشته', 'high', 'commercial'],
  ['نقشه چون‌ساخت ساختمان', 'نقشه و مدارک', 'تهیهٔ نقشه‌های چون‌ساخت (As-built)', 'medium', 'commercial'],
  ['محاسبات سازه ساختمان', 'سازه', 'محاسبات و طراحی سازه', 'high', 'commercial'],
  ['طراحی سازه کرج', 'سازه', 'محاسبات و طراحی سازه', 'high', 'commercial'],
  ['طراحی تأسیسات مکانیکی ساختمان', 'تأسیسات', 'طراحی تأسیسات مکانیکی', 'high', 'commercial'],
  ['طراحی برق ساختمان', 'تأسیسات', 'طراحی تأسیسات برقی', 'high', 'commercial'],
  ['آزمایش مکانیک خاک کرج', 'ژئوتکنیک', 'مطالعات و آزمایش مکانیک خاک', 'high', 'commercial'],
  ['آزمایش بتن ساختمان', 'آزمایشگاه', 'نمونه‌گیری و کنترل بتن', 'high', 'commercial'],
  ['آزمایش مصالح ساختمانی', 'آزمایشگاه', 'آزمایش مصالح ساختمانی', 'medium', 'commercial'],
  ['پایدارسازی گود', 'ژئوتکنیک', 'پایدارسازی گودهای عمیق', 'high', 'commercial'],
  ['نیلینگ و انکراژ', 'ژئوتکنیک', 'نیلینگ و انکراژ', 'medium', 'commercial'],
  ['نظارت کارگاهی ساختمان', 'نظارت و اجرا', 'نظارت مقیم و کارگاهی', 'high', 'commercial'],
  ['نظارت عالیه ساختمان', 'نظارت و اجرا', 'نظارت عالیه', 'medium', 'commercial'],
  ['مدیریت ساخت ساختمان', 'نظارت و اجرا', 'مدیریت پروژه و ساخت', 'high', 'commercial'],
  ['مجری ذی‌صلاح ساختمان', 'نظارت و اجرا', 'مجری ذی‌صلاح', 'medium', 'commercial'],
  ['کنترل و بازرسی جوش', 'آزمایشگاه', 'کنترل و بازرسی جوش', 'medium', 'commercial'],
  ['مقاوم‌سازی ساختمان', 'بازسازی', 'بازسازی و مقاوم‌سازی', 'medium', 'commercial'],
  ['مراحل تهیه نقشه اجرایی ساختمان', 'نقشه و مدارک', 'تهیهٔ نقشه‌های اجرایی چهار رشته', 'medium', 'informational'],
]

export function normalizeKeyword(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase('fa-IR')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[\u200c\u200d\s]+/g, ' ').trim()
}

export function initialSeoWorkspace() {
  const keywords = suggestions.map(([phrase, group, target, priority, intent], index) => ({
    id: 'kw-' + (index + 1), phrase, group,
    targetPath: target.startsWith('/') ? target : '/services/' + serviceSlug(target),
    priority, intent, notes: '',
  }))
  const tasks = [
    ['بررسی داده‌های جست‌وجوی ۲۸ روز اخیر در سرچ کنسول', 'high', '', 'اتصال گوگل را بررسی و داده‌های واقعی را با پیشنهادها مقایسه کنید.'],
    ['بازبینی عنوان و توضیح صفحهٔ اصلی', 'high', 'kw-1', 'خدمات مهندسی ساختمان و موقعیت دفتر را در متن طبیعی بررسی کنید.'],
    ['تطبیق صفحهٔ خدمات با هدف جست‌وجوی کاربران', 'high', 'kw-4', 'برای هر خدمت یک صفحهٔ مرتبط و محتوای مفید مشخص کنید.'],
    ['تکمیل شواهد واقعی برای خدمات اولویت‌دار', 'high', '', 'از نمونه‌های مستند و مجاز پروژه استفاده کنید.'],
    ['بررسی اطلاعات تماس و نشانی دفتر', 'medium', 'kw-1', 'نام، نشانی کرج و شماره تماس را با اطلاعات رسمی تطبیق دهید.'],
    ['بررسی وضعیت ایندکس و سایت‌مپ', 'medium', '', 'وضعیت را در Search Console بررسی کنید.'],
  ].map(([title, priority, keywordId, notes], index) => ({
    id: 'task-' + (index + 1), title, priority, keywordId, notes, status: 'todo', assignee: '', dueDate: '',
  }))
  return { version: 1, revision: 0, keywords, tasks }
}
