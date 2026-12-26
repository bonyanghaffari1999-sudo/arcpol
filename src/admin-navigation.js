export const adminGroups = [
  { id: 'workspace', label: 'فضای کار', items: [
    { id: 'overview', label: 'نمای کلی', icon: 'layout-dashboard', detail: 'خلاصهٔ فعالیت و دسترسی سریع' },
    { id: 'notes', label: 'یادداشت‌های خصوصی', icon: 'notebook-pen', detail: 'ثبت و مرتب‌سازی یادداشت‌های شخصی' },
  ] },
  { id: 'content', label: 'محتوا و رسانه', items: [
    { id: 'projects', label: 'پروژه‌ها و گزارش‌ها', icon: 'building-2', detail: 'مدیریت سوابق و گزارش‌های پروژه' },
    { id: 'articles', label: 'مقاله‌ها', icon: 'book-open', detail: 'ویرایش و انتشار مقاله‌های سایت' },
    { id: 'custom-pages', label: 'صفحه‌های مستقل', icon: 'files', detail: 'ساخت و ویرایش صفحه‌های فارسی و انگلیسی' },
    { id: 'site', label: 'اطلاعات و خدمات سایت', icon: 'settings-2', detail: 'ویرایش معرفی، خدمات و اطلاعات مجموعه' },
    { id: 'media', label: 'رسانه‌ها و تصویرها', icon: 'images', detail: 'مدیریت تصاویر و جایگاه‌های سایت' },
    { id: 'forging-tariff', label: 'تعرفه فورجینگ', icon: 'calculator', detail: 'تنظیم پیش‌نویس محلی نرخ‌های محاسبه‌گر' },
    { id: 'telegram-inbox', label: 'صندوق تلگرام', icon: 'inbox', detail: 'بررسی گزارش‌ها و ساخت پیش‌نویس پروژه' },
  ] },
  { id: 'seo', label: 'سئو و تحلیل', items: [
    { id: 'seo-workspace', label: 'برنامهٔ سئو و تسک‌ها', icon: 'list-checks', detail: 'پیگیری کلمات کلیدی و کارهای سئو' },
    { id: 'seo', label: 'سئوی صفحه‌ها و سایت‌مپ', icon: 'file-search', detail: 'مدیریت عنوان‌ها، توضیحات و ایندکس' },
    { id: 'google', label: 'آمار و اتصال گوگل', icon: 'chart-line', detail: 'گزارش جست‌وجو، بازدید و سلامت سایت' },
  ] },
  { id: 'operations', label: 'درخواست‌ها و تنظیمات', items: [
    { id: 'contact-requests', label: 'سرنخ‌های مشاوره', icon: 'contact', detail: 'پیگیری درخواست‌های مشاوره' },
    { id: 'sms', label: 'تنظیم پیامک‌ها', icon: 'message-square', detail: 'تنظیم اتصال و اعلان پیامکی' },
    { id: 'feedback', label: 'بازخوردهای محلی', icon: 'message-circle', detail: 'مرور بازخوردهای ذخیره‌شده' },
    { id: 'trash', label: 'حذف‌شده‌ها', icon: 'trash-2', detail: 'بازگردانی محتوای حذف‌شده' },
  ] },
]

export const adminSections = adminGroups.flatMap((group) => group.items)
export const adminIcon = (name) => `i-lucide-${name}`
