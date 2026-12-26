<script setup>
import ForgingEstimator from './ForgingEstimator.vue'
import { serviceSlug } from '../../service-routes.js'

defineProps({
  locale: { type: String, default: 'fa' },
  company: { type: Object, required: true },
})
const service = 'فورجینگ سر‌به‌سر میلگرد'
const servicePath = '/services/' + serviceSlug(service) + '/'
const contactPath = '/contact?service=' + encodeURIComponent(service)
</script>

<template>
  <div class="page-container estimator-page" :lang="locale === 'en' ? 'en' : 'fa'" :dir="locale === 'en' ? 'ltr' : 'rtl'">
    <a class="back-link" :href="servicePath + (locale === 'en' ? '?lang=en' : '')">
      <span aria-hidden="true">{{ locale === 'en' ? '←' : '→' }}</span>
      {{ locale === 'en' ? 'Back to rebar forging' : 'بازگشت به خدمت فورجینگ' }}
    </a>
    <header>
      <span class="eyebrow">{{ locale === 'en' ? 'ARCPOL / PROJECT TOOLS' : 'ابزارهای پروژه / ARCPOL' }}</span>
      <h1>{{ locale === 'en' ? 'Rebar forging cost estimator' : 'محاسبه‌گر هزینه فورجینگ میلگرد' }}</h1>
      <p>{{ locale === 'en' ? 'Get a preliminary estimate for butt-spliced reinforcing bars and prepare a request for a project quote.' : 'هزینه اولیه اجرای فورجینگ (جوش سر‌به‌سر میلگرد) را برآورد کنید و خلاصه پروژه را برای استعلام آماده کنید.' }}</p>
    </header>
    <ForgingEstimator :locale="locale" :company="company" :contact-href="contactPath + (locale === 'en' ? '&lang=en' : '')" />
  </div>
</template>

<style scoped>
.estimator-page { padding-block: var(--space-8) var(--space-16); }
.back-link { min-height: 44px; display: inline-flex; align-items: center; gap: var(--space-2); color: var(--brand-green); font-size: var(--text-small); }
header { padding-block: var(--space-6) var(--space-8); border-bottom: 1px solid var(--border-subtle); }
h1 { margin: var(--space-3) 0; color: var(--brand-forest); font-size: clamp(2rem, 4vw, 3.4rem); font-weight: 500; line-height: 1.5; }
header p { max-width: 720px; margin: 0; color: var(--text-secondary); font-size: var(--text-lead); line-height: var(--line-reading); }
</style>
