<script setup>
import { computed } from 'vue'
import { serviceGuideNavigation } from '../../service-guide-navigation.js'
import { serviceNamesEn } from '../../i18n/services-en.js'
import { localizedPath } from '../../locale-paths.js'
const props = defineProps({ title: String, locale: { type: String, default: 'fa' }, allNames: { type: Array, default: () => [] }, sameCategory: { type: Array, default: () => [] }, contactHref: { type: String, required: true } })
const en = computed(() => props.locale === 'en')
const tr = (fa, english) => en.value ? english : fa
const model = computed(() => serviceGuideNavigation(props.title, props.allNames, props.sameCategory, props.locale))
const label = name => en.value ? serviceNamesEn[name] || name : name
const faq = computed(() => {
  const guide = model.value.guide
  return guide ? [[guide.question, guide.answer], ...(guide.faq || [])].filter(([q,a]) => q && a) : []
})
</script>
<template>
  <div class="service-guide">
    <template v-if="model.guide">
      <section><h2>{{ tr('معرفی و دامنه خدمات', 'Service overview and scope') }}</h2><p>{{ model.guide.intro }}</p><ul><li v-for="item in model.guide.scope" :key="item">{{ item }}</li></ul></section>
      <section v-if="model.guide.stages?.length"><h2>{{ tr('مراحل همکاری و اجرا', 'Work stages') }}</h2><ol class="guide-stages"><li v-for="([title,info]) in model.guide.stages" :key="title"><strong>{{ title }}</strong><p>{{ info }}</p></li></ol></section>
      <section v-if="model.guide.costFactors?.length"><h2>{{ tr('عوامل تعیین هزینه', 'Cost factors') }}</h2><ul><li v-for="item in model.guide.costFactors" :key="item">{{ item }}</li></ul></section>
      <section><h2>{{ tr('مدارک و اطلاعات لازم برای استعلام', 'Information needed for a quotation') }}</h2><p>{{ model.guide.prepare }}</p></section>
      <section v-if="faq.length"><h2>{{ tr('سؤالات متداول', 'Frequently asked questions') }}</h2><details v-for="([q,a]) in faq" :key="q"><summary>{{ q }}</summary><p>{{ a }}</p></details></section>
      <section v-if="model.guide.references?.length"><h2>{{ tr('منابع فنی و مطالعه بیشتر', 'Technical references and further reading') }}</h2><ul><li v-for="item in model.guide.references" :key="item.href"><a :href="localizedPath(item.href, locale)">{{ item.title }}</a></li></ul></section>
      <section v-if="model.guide.article"><h2>{{ tr('مطالعه مرتبط', 'Related reading') }}</h2><a :href="localizedPath('/articles/' + model.guide.article.id + '/', locale)">{{ model.guide.article.title }}</a></section>
    </template>
    <section v-if="model.related.length"><h2>{{ tr('خدمات مرتبط', 'Related services') }}</h2><div class="guide-links"><a v-for="item in model.related" :key="item.name" :href="item.href" dir="auto">{{ label(item.name) }}</a></div></section>
    <section v-if="model.category.length"><h2>{{ tr('سایر خدمات این دسته', 'Other services in this category') }}</h2><div class="guide-links"><a v-for="item in model.category" :key="item.name" :href="item.href" dir="auto">{{ label(item.name) }}</a></div></section>
    <section class="guide-contact"><h2>{{ tr('استعلام و هماهنگی خدمت', 'Request a quotation') }}</h2><p>{{ tr('دامنه کار و هزینه پس از بررسی مشخصات پروژه هماهنگ می‌شود.', 'The scope and cost are agreed after reviewing project details.') }}</p><a class="button button-dark" :href="contactHref">{{ tr('درخواست استعلام', 'Request a quote') }}</a></section>
  </div>
</template>
<style scoped>
.service-guide { color: var(--text-secondary); line-height: var(--line-reading); }
section { margin-block: var(--space-10); }
h2 { color: var(--brand-forest); font-size: var(--text-section-title); margin: 0 0 var(--space-3); }
p, ul { max-width: 760px; }
li { margin-block: var(--space-2); }
details { border-bottom: 1px solid var(--border-subtle); padding-block: var(--space-3); max-width: 850px; }
summary { cursor: pointer; color: var(--brand-forest); font-weight: 600; }
.guide-links { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 220px),1fr)); gap: var(--space-3); }
.guide-links a { color: var(--brand-forest); border: 1px solid var(--border-subtle); padding: var(--space-4); background: var(--surface-paper); text-decoration: none; }
.guide-links a:focus-visible, .guide-links a:hover { border-color: var(--brand-green); text-decoration: underline; }
.guide-stages { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,260px),1fr)); gap: var(--space-3); padding-inline-start: var(--space-6); }
.guide-stages li { padding: var(--space-3); background: var(--surface-soft); }
.guide-contact { padding: var(--space-6); background: var(--surface-mint); }
</style>
