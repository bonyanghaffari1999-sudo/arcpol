<script setup>
import AdminSectionHeader from './AdminSectionHeader.vue'
import AdminEmptyState from './AdminEmptyState.vue'

import { computed, defineAsyncComponent, ref, watch } from 'vue'
const AdminRichEditor = defineAsyncComponent(() => import('./AdminRichEditor.vue'))
import { paragraphsToHtml } from '../../rich-content-policy.js'
import { htmlToParagraphs } from '../../rich-content.js'
const props = defineProps({ overrides: Object, saveOverrides: Function, uploadImage: Function })
const emit = defineEmits(['dirty-change'])
const selected = ref(''), draft = ref(null), baseline = ref(''), error = ref(''), notice = ref(''), busy = ref(false)
const records = computed(() => props.overrides.customPages || [])
const dirty = computed(() => Boolean(draft.value) && JSON.stringify(draft.value) !== baseline.value)
watch(dirty, (v) => emit('dirty-change', v))
function choose(record) {
  if (dirty.value && !confirm('تغییرهای ذخیره‌نشده کنار گذاشته شوند؟')) return
  selected.value = record.id; draft.value = JSON.parse(JSON.stringify({ description: '', paragraphs: [], image: '', en: { title: '', description: '', paragraphs: [], published: false }, ...record })); baseline.value = JSON.stringify(draft.value); error.value = ''; notice.value = ''
}
function add() { choose({ id: crypto.randomUUID(), slug: '', title: '', description: '', paragraphs: [], image: '', adminStatus: 'draft', en: { title: '', description: '', paragraphs: [], published: false } }) }
async function save() {
  busy.value = true; error.value = ''; notice.value = ''
  try {
    const next = JSON.parse(JSON.stringify(props.overrides)), item = { ...draft.value, updatedAt: new Date().toISOString() }
    if (!item.title.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)) throw new Error('عنوان و آدرس یکتا با حروف کوچک انگلیسی و خط تیره را وارد کنید.')
    next.customPages ||= []
    const i = next.customPages.findIndex((p) => p.id === item.id)
    if (i < 0) next.customPages.push(item); else next.customPages[i] = item
    await props.saveOverrides(next)
    const stored = props.overrides.customPages.find((p) => p.id === item.id) || item
    draft.value = JSON.parse(JSON.stringify(stored)); baseline.value = JSON.stringify(draft.value); notice.value = 'صفحه ذخیره شد؛ نسخه‌های منتشرشده در سایت و نقشهٔ سایت به‌روز می‌شوند.'
  } catch (e) { error.value = e.message } finally { busy.value = false }
}
async function remove() { if (!confirm('صفحه از سایت حذف شود؟ امکان بازگردانی در همین بخش وجود دارد.')) return; draft.value.deletedAt = new Date().toISOString(); await save() }
async function upload(event) { const file = event.target.files?.[0]; if (!file) return; try { draft.value.image = await props.uploadImage(file) } catch (e) { error.value = e.message } }
const persianBody = computed({
  get: () => draft.value?.contentHtml ?? paragraphsToHtml(draft.value?.paragraphs),
  set: (html) => { draft.value.contentHtml = html; draft.value.paragraphs = htmlToParagraphs(html) },
})
const englishBody = computed({
  get: () => draft.value?.en?.contentHtml ?? paragraphsToHtml(draft.value?.en?.paragraphs),
  set: (html) => { draft.value.en.contentHtml = html; draft.value.en.paragraphs = htmlToParagraphs(html) },
})
</script>
<template>
  <section class="custom-manager">
    <AdminSectionHeader title="صفحه‌های مستقل فارسی و انگلیسی" eyebrow="انتشار محتوا" icon="i-lucide-files"
      description="هر زبان پس از انتشار خودکار وارد نقشهٔ سایت می‌شود. آدرس صفحه پس از نخستین انتشار ثابت می‌ماند.">
      <template #actions><UButton icon="i-lucide-plus" @click="add">صفحهٔ جدید</UButton></template>
    </AdminSectionHeader>
    <div class="custom-layout">
      <aside><button v-for="record in records" :key="record.id" class="custom-row" :class="{selected: selected === record.id}" @click="choose(record)"><strong>{{ record.title }}</strong><span dir="ltr">/pages/{{ record.slug }}/</span><small>{{ record.deletedAt ? 'حذف‌شده؛ قابل بازگردانی' : record.adminStatus === 'published' ? 'منتشرشده' : 'پیش‌نویس' }}</small></button><p v-if="!records.length">برای ساخت نخستین صفحه، «صفحهٔ جدید» را انتخاب کنید.</p></aside>
      <form v-if="draft" @submit.prevent="save">
        <label class="admin-field">عنوان فارسی<input v-model="draft.title" maxlength="180" required></label>
        <label class="admin-field">آدرس صفحه<input v-model="draft.slug" dir="ltr" :readonly="Boolean(draft.publishedAt)" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="100" required placeholder="engineering-consultation"><small dir="ltr">/pages/{{ draft.slug }}/</small></label>
        <label class="admin-field">توضیح فارسی برای گوگل<textarea v-model="draft.description" maxlength="360" rows="3"></textarea></label>
        <AdminRichEditor v-model="persianBody" :upload-image="uploadImage" label="متن فارسی صفحه" />
        <label class="admin-field">مسیر تصویر عمومی<input v-model="draft.image" dir="ltr" placeholder="/uploads/admin/..."></label>
        <label class="admin-field">بارگذاری تصویر<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" @change="upload"></label>
        <label class="admin-field">وضعیت فارسی<select v-model="draft.adminStatus"><option value="draft">پیش‌نویس</option><option value="published">منتشر شود</option></select></label>
        <fieldset><legend>ترجمهٔ انگلیسی</legend><label class="admin-field">عنوان انگلیسی<input v-model="draft.en.title" dir="ltr" maxlength="180"></label><label class="admin-field">توضیح انگلیسی برای گوگل<textarea v-model="draft.en.description" dir="ltr" maxlength="360" rows="3"></textarea></label><AdminRichEditor v-model="englishBody" :upload-image="uploadImage" direction="ltr" label="متن انگلیسی صفحه" /><label><input type="checkbox" v-model="draft.en.published"> انتشار ترجمهٔ انگلیسی</label></fieldset>
        <div v-if="draft.deletedAt" class="admin-notice">این صفحه حذف شده است. <button type="button" class="admin-button" @click="delete draft.deletedAt">بازگردانی؛ سپس ذخیره</button></div>
        <div class="record-actions"><button class="admin-button admin-button-primary" :disabled="busy || !dirty">ذخیرهٔ صفحه</button><button type="button" class="admin-button admin-button-danger" :disabled="busy || Boolean(draft.deletedAt)" @click="remove">حذف قابل‌بازگردانی</button><a v-if="draft.publishedAt" class="admin-button" :href="'/pages/' + draft.slug + '/'" target="_blank">مشاهدهٔ صفحه</a></div>
        <p v-if="error" class="admin-error" role="alert">{{ error }}</p><p v-if="notice" class="admin-notice" role="status">{{ notice }}</p>
      </form>
      <AdminEmptyState v-else title="صفحه‌ای انتخاب نشده" description="از فهرست یک صفحه را انتخاب کنید یا صفحهٔ تازه بسازید." icon="i-lucide-file-pen-line" />
    </div>
  </section>
</template>
<style scoped>
.custom-manager { grid-column: 2 / -1; padding: var(--space-6); min-width: 0; }
header { display: flex; justify-content: space-between; gap: var(--space-4); align-items: start; margin-bottom: var(--space-6); } h2 { font-size: var(--text-section-title); } p, small { color: var(--text-secondary); line-height: var(--line-body); }
.custom-layout { display: grid; grid-template-columns: minmax(12rem, 1fr) 3fr; gap: var(--space-6); } form, fieldset { display: grid; gap: var(--space-4); min-width: 0; } fieldset { border: 1px solid var(--border-subtle); padding: var(--space-4); }
.custom-row { width: 100%; display: grid; text-align: start; padding: var(--space-4); min-height: 44px; gap: var(--space-2); background: var(--surface-paper); border: 1px solid var(--border-subtle); } .custom-row.selected { background: var(--surface-mint); }
@media(max-width: 800px) { .custom-layout { grid-template-columns: 1fr; } .custom-manager { grid-column: 1 / -1; padding: var(--space-4); } header { flex-wrap: wrap; } }
</style>
