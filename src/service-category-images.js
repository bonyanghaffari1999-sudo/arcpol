// Concept images for the service overview. These are not project records.
export const serviceCategoryImages = {
  design: {
    fa: 'ماکت معماری و نقشه‌های فنی روی میز طراحی',
    en: 'Architectural scale model and technical drawings on a design desk',
  },
  geotechnical: {
    fa: 'نمونهٔ خاک و تجهیزات آزمایشگاهی ژئوتکنیک',
    en: 'Soil sample and geotechnical laboratory equipment',
  },
  construction: {
    fa: 'اسکلت بتنی ساختمان در حال ساخت و جرثقیل برجی',
    en: 'Concrete building frame under construction with a tower crane',
  },
  management: {
    fileStem: 'management-team-v2',
    captionFa: 'تصویر مفهومی با هوش مصنوعی',
    captionEn: 'AI-generated concept image',
    fa: 'بازسازی مفهومی بنیان و بهادر غفاری در حال بررسی نقشه در کارگاه',
    en: 'Conceptual depiction of Bonyan and Bahador Ghaffari reviewing plans on site',
  },
  complementary: {
    fa: 'نمای ساختمان با پنل‌های خورشیدی روی بام',
    en: 'Building facade with rooftop solar panels',
  },
}

export function categoryImagePath(id, width) {
  return `/images/services/${serviceCategoryImages[id]?.fileStem || id}-${width}.webp`
}
