<script setup>
import AdminSectionHeader from './AdminSectionHeader.vue'
import AdminEmptyState from './AdminEmptyState.vue'

import { computed, ref, watch } from 'vue'
import { canonicalOrigin } from '../../service-routes.js'
import { normalizeSeoPagePath, resolveSeoMetadata } from '../../seo-pages.js'

const props = defineProps({
  pages: { type: Array, required: true },
  initialPath: { type: String, default: '/' },
  overrides: { type: Object, required: true },
  saveOverrides: { type: Function, required: true },
})
const emit = defineEmits(['dirty-change'])

const selectedPath = ref(normalizeSeoPagePath(props.initialPath))
const languageFilter = ref(props.initialPath.startsWith('/en') ? 'en' : 'fa')
const search = ref('')
const typeFilter = ref('all')
const visibleLimit = ref(80)
const draft = ref({})
const baseline = ref('')
const busy = ref(false)
const successMessage = ref('')
const errorMessage = ref('')

const seoOverrides = computed(() => props.overrides.seo?.pages || {})
const selectedPage = computed(() => props.pages.find((page) => normalizeSeoPagePath(page.path) === selectedPath.value) || props.pages[0] || null)
const dirty = computed(() => JSON.stringify(draft.value) !== baseline.value)
const filteredPages = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('fa-IR')
  return props.pages.filter((page) => {
    if (languageFilter.value !== 'all' && page.locale !== languageFilter.value) return false
    if (typeFilter.value !== 'all' && page.type !== typeFilter.value) return false
    return !query || `${page.label} ${page.title} ${page.path}`.toLocaleLowerCase('fa-IR').includes(query)
  })
})
const visiblePages = computed(() => filteredPages.value.slice(0, visibleLimit.value))
const indexableCount = computed(() => props.pages.filter((page) => resolveSeoMetadata(page, seoOverrides.value).indexable).length)
const sitemapUrl = `${canonicalOrigin}/sitemap.xml`
const canonicalUrl = computed(() => {
  if (!selectedPage.value) return ''
  const path = normalizeSeoPagePath(selectedPage.value.path)
  return `${canonicalOrigin}${path === '/' ? '/' : `${path}/`}`
})
const previewImage = computed(() => draft.value.shareImage || selectedPage.value?.shareImage || '/share-preview-v8.png')
const previewHostname = computed(() => {
  try { return new URL(canonicalUrl.value).hostname } catch { return 'arcpol.com' }
})
const previewPath = computed(() => {
  try { return new URL(canonicalUrl.value).pathname.replace(/\/$/, '') || '/' } catch { return '/' }
})

function readPage(page) {
  if (!page) return
  const value = resolveSeoMetadata(page, seoOverrides.value)
  draft.value = {
    title: value.title,
    description: value.description,
    shareTitle: value.shareTitle,
    shareDescription: value.shareDescription,
    shareImage: value.shareImage,
    shareImageAlt: value.shareImageAlt,
    indexable: value.indexable,
    englishParagraphs: (props.overrides.translations?.en?.[page.basePath]?.paragraphs || []).join('\n'),
  }
  baseline.value = JSON.stringify(draft.value)
  errorMessage.value = ''
}

watch([selectedPath, () => props.pages, () => props.overrides], () => {
  if (!dirty.value) readPage(selectedPage.value)
}, { immediate: true, deep: true })
watch(() => props.initialPath, (path) => {
  if (!path) return
  selectedPath.value = normalizeSeoPagePath(path)
  languageFilter.value = path.startsWith('/en') ? 'en' : 'fa'
  visibleLimit.value = 80
})
watch(dirty, (value) => emit('dirty-change', value), { immediate: true })

function selectPage(page) {
  const path = normalizeSeoPagePath(page.path)
  if (path === selectedPath.value) return
  if (dirty.value && !window.confirm('تغییرهای ذخیره‌نشده دور ریخته شوند؟')) return
  selectedPath.value = path
  successMessage.value = ''
  errorMessage.value = ''
}

function updateFilter(value) {
  typeFilter.value = value
  visibleLimit.value = 80
}

function resetToDefaults() {
  if (!selectedPage.value) return
  const page = selectedPage.value
  draft.value = {
    title: page.title,
    description: page.description,
    shareTitle: page.shareTitle,
    shareDescription: page.shareDescription,
    shareImage: page.shareImage,
    shareImageAlt: page.shareImageAlt,
    indexable: page.indexable,
    englishParagraphs: '',
  }
  errorMessage.value = ''
  successMessage.value = ''
}

async function savePage() {
  if (!selectedPage.value || busy.value) return
  if (draft.value.shareImage && (!draft.value.shareImage.startsWith('/') || draft.value.shareImage.startsWith('//'))) {
    errorMessage.value = 'مسیر تصویر باید از همین سایت باشد و با / شروع شود.'
    return
  }

  const page = selectedPage.value
  const values = {
    title: page.title,
    description: page.description,
    shareTitle: page.shareTitle,
    shareDescription: page.shareDescription,
    shareImage: page.shareImage,
    shareImageAlt: page.shareImageAlt,
    indexable: page.indexable,
  }
  const override = {}
  for (const key of ['title', 'description', 'shareTitle', 'shareDescription', 'shareImage', 'shareImageAlt']) {
    const value = String(draft.value[key] || '').trim()
    if (value && value !== values[key]) override[key] = value
  }
  if (Boolean(draft.value.indexable) !== Boolean(values.indexable)) override.indexable = Boolean(draft.value.indexable)

  const pages = { ...seoOverrides.value }
  const path = normalizeSeoPagePath(page.path)
  if (Object.keys(override).length) pages[path] = override
  else delete pages[path]

  const next = JSON.parse(JSON.stringify(props.overrides))
  next.seo = { ...(next.seo || {}), pages }
  if (page.locale === 'en') {
    next.translations ||= { en: {} }
    next.translations.en ||= {}
    next.translations.en[page.basePath] = { ...(next.translations.en[page.basePath] || {}), paragraphs: String(draft.value.englishParagraphs || '').split('\n').filter(Boolean) }
  }
  busy.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    await props.saveOverrides(next)
    baseline.value = JSON.stringify(draft.value)
    emit('dirty-change', false)
    successMessage.value = 'تنظیمات این پیوند ذخیره شد؛ در پنل دامنهٔ عمومی، متادیتا و نقشهٔ سایت به‌روز می‌شوند.'
  } catch (error) {
    errorMessage.value = error?.message || 'ذخیرهٔ تنظیمات انجام نشد.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="seo-manager" aria-labelledby="seo-manager-title">
    <AdminSectionHeader title="مدیریت سئوی صفحه‌ها و سایت‌مپ" eyebrow="جست‌وجو و پیش‌نمایش لینک" icon="i-lucide-file-search"
      heading-id="seo-manager-title" description="عنوان، توضیح و پیش‌نمایش اشتراک‌گذاری هر نشانی را مدیریت کنید. تنظیمات، ظاهر صفحهٔ سایت را تغییر نمی‌دهند.">
      <template #actions><UButton to="https://search.google.com/search-console" target="_blank" color="neutral" variant="outline" trailing-icon="i-lucide-arrow-up-right">Search Console</UButton></template>
    </AdminSectionHeader>

    <div class="seo-manager-summary">
      <article><span>پیوندهای قابل‌مدیریت</span><strong>{{ pages.length.toLocaleString('fa-IR') }}</strong><small>صفحه‌های اصلی، خدمات، پروژه‌ها و مقاله‌های منتشرشده</small></article>
      <article><span>در sitemap</span><strong>{{ indexableCount.toLocaleString('fa-IR') }}</strong><small>پیوندهایی که اجازهٔ index دارند</small></article>
      <article class="seo-sitemap-link"><span>نقشهٔ سایت</span><a :href="sitemapUrl" target="_blank" rel="noreferrer" dir="ltr">{{ sitemapUrl }}</a><small>پس از انتشار یا تغییر محتوا، خودکار به‌روز می‌شود</small></article>
    </div>

    <div class="seo-workspace">
      <aside class="seo-page-list" aria-label="فهرست پیوندها برای تنظیم SEO">
        <label class="admin-field">زبان<select v-model="languageFilter"><option value="fa">فارسی</option><option value="en">English</option><option value="all">هر دو زبان</option></select></label>
        <label class="admin-search"><span class="sr-only">جست‌وجوی نشانی‌ها</span><input v-model="search" type="search" placeholder="جست‌وجوی عنوان یا URL"><span aria-hidden="true"><SiteIcon name="search" /></span></label>
        <div class="seo-filter" aria-label="نوع پیوند">
          <button v-for="item in [{id:'all',label:'همه'}, {id:'page',label:'صفحه‌ها'}, {id:'service',label:'خدمات'}, {id:'project',label:'پروژه‌ها'}, {id:'article',label:'مقاله‌ها'}, {id:'custom',label:'صفحات مستقل'}]" :key="item.id" type="button" :aria-pressed="typeFilter === item.id" @click="updateFilter(item.id)">{{ item.label }}</button>
        </div>
        <div class="seo-link-list">
          <button v-for="page in visiblePages" :key="page.path" type="button" class="seo-link-row" :class="{ selected: normalizeSeoPagePath(page.path) === selectedPath }" :aria-pressed="normalizeSeoPagePath(page.path) === selectedPath" @click="selectPage(page)">
            <span><strong>{{ page.label }}</strong><small dir="ltr">{{ page.path }}</small></span>
            <small class="seo-index-state" :class="{ muted: !resolveSeoMetadata(page, seoOverrides).indexable }">{{ resolveSeoMetadata(page, seoOverrides).indexable ? 'Index' : 'Noindex' }}</small>
          </button>
          <p v-if="!visiblePages.length" class="seo-empty">پیوندی با این جست‌وجو پیدا نشد.</p>
        </div>
        <button v-if="visiblePages.length < filteredPages.length" class="admin-button admin-button-secondary seo-more" type="button" @click="visibleLimit += 80">نمایش پیوندهای بیشتر</button>
      </aside>

      <div v-if="selectedPage" class="seo-editor">
        <div class="seo-selected-heading">
          <div><span class="admin-eyebrow">{{ selectedPage.label }}</span><h3 dir="ltr">{{ selectedPage.path }}</h3></div>
          <a :href="canonicalUrl" target="_blank" rel="noreferrer">بازکردن صفحه <SiteIcon name="arrow-up-right" /></a>
        </div>

        <label class="seo-index-toggle">
          <input v-model="draft.indexable" type="checkbox">
          <span><strong>اجازهٔ نمایش در Google و افزودن به sitemap</strong><small>خاموش‌کردن این گزینه صفحه را noindex می‌کند و از نقشهٔ سایت کنار می‌گذارد؛ ایندکس‌شدن نهایی به تصمیم گوگل بستگی دارد.</small></span>
        </label>

        <div class="seo-fields">
          <label class="admin-field">عنوان نتیجهٔ Google <small>{{ (draft.title || '').length.toLocaleString('fa-IR') }} نویسه</small><input v-model="draft.title" maxlength="120" placeholder="عنوان روشن و مخصوص همین صفحه"></label>
          <label class="admin-field">توضیح نتیجهٔ Google <small>{{ (draft.description || '').length.toLocaleString('fa-IR') }} نویسه</small><textarea v-model="draft.description" rows="3" maxlength="360" placeholder="خلاصه‌ای دقیق از محتوای همین صفحه"></textarea></label>
          <label class="admin-field">عنوان پیش‌نمایش اشتراک‌گذاری<input v-model="draft.shareTitle" maxlength="120"></label>
          <label class="admin-field">توضیح پیش‌نمایش اشتراک‌گذاری<textarea v-model="draft.shareDescription" rows="3" maxlength="360"></textarea></label>
          <label class="admin-field">مسیر تصویر پیش‌نمایش<input v-model="draft.shareImage" dir="ltr" placeholder="/share-preview.png"><small>مسیر عمومی از همین سایت، مانند /share-preview.png</small></label>
          <label class="admin-field">متن جایگزین تصویر<input v-model="draft.shareImageAlt" maxlength="180"></label>
        </div>

        <p v-if="selectedPage.locale === 'en' && selectedPage.translationReady === false" class="admin-error" role="status">محتوای این صفحه هنوز ترجمهٔ انگلیسی کامل ندارد؛ صفحهٔ فارسی قابل‌نمایش است و نسخهٔ انگلیسی تا تکمیل محتوا از نتایج Google و sitemap کنار گذاشته می‌شود.</p>
        <label v-if="selectedPage.locale === 'en' && ['project', 'article'].includes(selectedPage.type)" class="admin-field">متن انگلیسی جایگزین؛ هر بند در یک سطر<textarea v-model="draft.englishParagraphs" rows="8" dir="ltr" placeholder="Leave empty to use the existing translation"></textarea><small>برای مقاله و پروژه؛ با خالی‌کردن، ترجمهٔ فعلی استفاده می‌شود.</small></label>
        <div class="seo-previews">
          <section class="seo-google-preview" aria-label="پیش‌نمایش نتیجهٔ جست‌وجوی Google">
            <h4>پیش‌نمایش نتیجهٔ جست‌وجو</h4>
            <div class="google-result" :class="{ 'google-result-rtl': selectedPage.locale !== 'en' }">
              <span class="google-result-site"><span class="google-favicon"><img src="/favicon.svg" alt=""></span><span>{{ previewHostname }}<small dir="ltr">{{ previewPath }}</small></span></span>
              <strong>{{ draft.title || 'عنوان صفحه' }}</strong>
              <p>{{ draft.description || 'توضیح صفحه در نتیجهٔ جست‌وجو اینجا نمایش داده می‌شود.' }}</p>
            </div>
            <small class="seo-preview-note">Google ممکن است برای عبارت‌های جست‌وجوی مختلف، عنوان یا خلاصهٔ دیگری انتخاب کند.</small>
          </section>
          <section class="seo-share-preview" aria-label="پیش‌نمایش کارت اشتراک‌گذاری">
            <h4>پیش‌نمایش اشتراک‌گذاری لینک</h4>
            <article class="share-card">
              <img :src="previewImage" :alt="draft.shareImageAlt || ''" loading="lazy" @error="$event.target.hidden = true">
              <div><small>{{ previewHostname }}</small><strong>{{ draft.shareTitle || 'عنوان کارت لینک' }}</strong><p>{{ draft.shareDescription || 'توضیح کارت لینک' }}</p></div>
            </article>
          </section>
        </div>

        <div v-if="successMessage" class="admin-notice" role="status">{{ successMessage }}</div>
        <div v-if="errorMessage" class="admin-error" role="alert">{{ errorMessage }}</div>
        <div class="seo-actions">
          <button class="admin-button admin-button-secondary" type="button" :disabled="busy" @click="resetToDefaults">بازگرداندن پیش‌فرض‌های این صفحه</button>
          <button class="admin-button admin-button-primary" type="button" :disabled="busy || !dirty" @click="savePage">{{ busy ? 'در حال ذخیره…' : 'ذخیرهٔ تنظیمات این پیوند' }}</button>
        </div>
      </div>
      <AdminEmptyState v-else title="پیوندی برای ویرایش پیدا نشد" icon="i-lucide-file-search" />
    </div>
  </section>
</template>

<style scoped>
.seo-manager { grid-column: 2 / -1; display: grid; align-content: start; gap: var(--space-5); min-width: 0; padding: var(--space-6); }
.seo-manager-head, .seo-selected-heading, .seo-actions { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); }
.seo-manager-head h2 { margin: var(--space-1) 0; color: var(--text-primary); font-size: var(--text-section-title); }
.seo-manager-head p { max-width: 48rem; margin: 0; color: var(--text-secondary); font-size: var(--text-small); line-height: var(--line-body); }
.seo-manager-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.seo-manager-summary article { display: grid; min-height: 7.5rem; align-content: space-between; gap: var(--space-2); min-width: 0; padding: var(--space-4); border: 1px solid var(--border-subtle); background: var(--surface-paper); }
.seo-manager-summary span, .seo-manager-summary small { color: var(--text-secondary); font-size: var(--text-caption); }
.seo-manager-summary strong { color: var(--brand-forest); font-size: var(--text-card-title); font-weight: var(--weight-semibold); }
.seo-sitemap-link a { overflow-wrap: anywhere; color: var(--brand-green); font-family: var(--font-mono); font-size: var(--text-caption); }
.seo-workspace { display: grid; grid-template-columns: minmax(230px, .68fr) minmax(0, 1.6fr); min-height: 40rem; border: 1px solid var(--border-subtle); background: var(--surface-paper); }
.seo-page-list { display: flex; min-height: 0; flex-direction: column; gap: var(--space-3); padding: var(--space-3); border-inline-end: 1px solid var(--border-subtle); }
.seo-page-list .admin-search { margin: 0; }
.seo-page-list .admin-field { display: grid; gap: var(--space-2); color: var(--text-primary); font-size: var(--text-small); }
.seo-page-list .admin-field select { width: 100%; min-height: 42px; padding: var(--space-2) var(--space-3); border: 1px solid var(--border-subtle); border-radius: var(--radius-control); background: var(--surface-paper); color: var(--text-primary); font: inherit; }
.seo-filter { display: flex; flex-wrap: wrap; gap: var(--space-1); }
.seo-filter button { min-height: 38px; padding: 0 var(--space-2); border: 1px solid var(--border-subtle); border-radius: var(--radius-control); background: transparent; color: var(--text-secondary); font: inherit; font-size: var(--text-caption); cursor: pointer; }
.seo-filter button[aria-pressed="true"] { border-color: var(--brand-green); background: var(--surface-mint); color: var(--brand-forest); }
.seo-link-list { display: grid; align-content: start; gap: 2px; max-height: 64vh; overflow: auto; }
.seo-link-row { display: flex; width: 100%; min-height: 58px; align-items: center; justify-content: space-between; gap: var(--space-2); padding: var(--space-2); border: 1px solid transparent; border-bottom-color: var(--border-subtle); background: transparent; color: var(--text-primary); text-align: right; font: inherit; cursor: pointer; }
.seo-link-row:hover, .seo-link-row.selected { border-color: var(--border-subtle); background: var(--surface-mint); }
.seo-link-row > span { display: grid; min-width: 0; gap: 4px; }
.seo-link-row strong { overflow: hidden; font-size: var(--text-caption); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.seo-link-row > span > small { overflow: hidden; color: var(--text-subtle); font-family: var(--font-mono); font-size: .68rem; text-overflow: ellipsis; white-space: nowrap; }
.seo-index-state { flex: 0 0 auto; color: var(--brand-green); font-family: var(--font-mono); font-size: .68rem; }
.seo-index-state.muted { color: var(--text-subtle); }
.seo-more { flex: 0 0 auto; }
.seo-editor { display: grid; align-content: start; gap: var(--space-4); min-width: 0; padding: var(--space-5); }
.seo-selected-heading { flex-wrap: wrap; }
.seo-selected-heading h3 { margin: var(--space-1) 0 0; color: var(--text-secondary); font-family: var(--font-mono); font-size: var(--text-small); overflow-wrap: anywhere; }
.seo-selected-heading > a { color: var(--brand-green); font-size: var(--text-caption); white-space: nowrap; }
.seo-index-toggle { display: flex; align-items: flex-start; gap: var(--space-3); padding: var(--space-3) var(--space-4); border: 1px solid var(--border-subtle); background: var(--surface-ivory); cursor: pointer; }
.seo-index-toggle input { flex: 0 0 auto; width: 20px; height: 20px; margin-top: 2px; accent-color: var(--brand-green); }
.seo-index-toggle span { display: grid; gap: var(--space-1); }
.seo-index-toggle strong { color: var(--text-primary); font-size: var(--text-small); font-weight: 500; }
.seo-index-toggle small, .seo-fields .admin-field small, .seo-editor > .admin-field small { color: var(--text-secondary); font-size: var(--text-caption); line-height: var(--line-body); }
.seo-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); }
.seo-fields .admin-field, .seo-editor > .admin-field { display: grid; align-content: start; gap: var(--space-2); width: 100%; min-width: 0; color: var(--text-primary); font-size: var(--text-small); line-height: var(--line-body); }
.seo-fields .admin-field input, .seo-fields .admin-field textarea, .seo-editor > .admin-field textarea { display: block; width: 100%; min-width: 0; min-height: 46px; padding: var(--space-2) var(--space-3); border: 1px solid var(--border-strong); border-radius: var(--radius-control); background: var(--surface-paper); color: var(--text-primary); font: inherit; font-size: var(--text-body); line-height: var(--line-body); }
.seo-fields .admin-field textarea, .seo-editor > .admin-field textarea { min-height: 112px; resize: vertical; }
.seo-fields .admin-field input[dir="ltr"] { direction: ltr; text-align: left; font-family: var(--font-mono); font-size: var(--text-small); }
.seo-previews { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
.seo-previews > section { min-width: 0; padding: var(--space-4); border: 1px solid var(--border-subtle); background: var(--surface-ivory); }
.seo-previews h4 { margin: 0 0 var(--space-3); color: var(--text-secondary); font-size: var(--text-caption); font-weight: 500; }
.google-result { display: grid; gap: 5px; min-height: 9rem; padding: var(--space-3); background: white; color: #202124; font: 14px/1.65 Arial, sans-serif; direction: ltr; text-align: left; }
.google-result-rtl { direction: rtl; text-align: right; font-family: Arial, Tahoma, sans-serif; }
.google-result-site { display: flex; align-items: center; gap: 9px; min-width: 0; color: #202124; font-size: 12px; }
.google-result-site > span:last-child { display: grid; min-width: 0; overflow-wrap: anywhere; }
.google-result-site small { color: #5f6368; font-size: 11px; direction: ltr; text-align: start; }
.google-favicon { display: grid; width: 26px; height: 26px; flex: 0 0 auto; place-items: center; border: 1px solid #dadce0; border-radius: 50%; }
.google-favicon img { width: 18px; height: 18px; }
.google-result > strong { overflow: hidden; color: #1a0dab; font-size: 18px; font-weight: 400; text-overflow: ellipsis; white-space: nowrap; }
.google-result > p { display: -webkit-box; overflow: hidden; margin: 0; color: #4d5156; font-size: 13px; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.seo-preview-note { display: block; margin-top: var(--space-2); color: var(--text-secondary); font-size: .7rem; line-height: var(--line-body); }
.share-card { overflow: hidden; border: 1px solid var(--border-subtle); background: var(--surface-paper); }
.share-card img { display: block; width: 100%; aspect-ratio: 1.91; object-fit: cover; background: var(--surface-soft); }
.share-card div { display: grid; gap: 4px; padding: var(--space-3); }
.share-card small { color: var(--text-secondary); font-size: .7rem; }
.share-card strong { overflow: hidden; color: var(--text-primary); font-size: var(--text-caption); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.share-card p { display: -webkit-box; overflow: hidden; margin: 0; color: var(--text-secondary); font-size: .72rem; line-height: var(--line-body); -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.seo-actions { flex-wrap: wrap; padding-top: var(--space-3); border-top: 1px solid var(--border-subtle); }
.seo-empty, .seo-empty-editor { margin: auto; padding: var(--space-4); color: var(--text-secondary); text-align: center; }
.seo-empty-editor { grid-column: 2 / -1; align-self: stretch; display: grid; place-content: center; }
@media (max-width: 1120px) { .seo-workspace { grid-template-columns: minmax(205px, .56fr) minmax(0, 1.44fr); } .seo-previews { grid-template-columns: 1fr; } }
@media (max-width: 980px) { .seo-fields { grid-template-columns: 1fr; } }
@media (max-width: 820px) { .seo-manager { grid-column: 1 / -1; padding: var(--space-3); } .seo-manager-head { align-items: flex-start; flex-direction: column; } .seo-manager-summary { grid-template-columns: 1fr; } .seo-manager-summary article { min-height: 6rem; } .seo-workspace { grid-template-columns: 1fr; } .seo-page-list { border-inline-end: 0; border-bottom: 1px solid var(--border-subtle); } .seo-link-list { max-height: 30vh; } .seo-fields { grid-template-columns: 1fr; } .seo-actions { align-items: stretch; flex-direction: column; } .seo-actions .admin-button { width: 100%; } .seo-editor { padding: var(--space-4); } }
</style>
