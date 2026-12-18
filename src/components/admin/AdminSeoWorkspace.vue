<script setup>
import AdminSectionHeader from './AdminSectionHeader.vue'
import AdminEmptyState from './AdminEmptyState.vue'

import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { keywordIntents, normalizeKeyword, priorities, taskStatuses } from '../../seo-workspace-data.js'

const props = defineProps({ pages: { type: Array, default: () => [] }, compact: Boolean })
const emit = defineEmits(['dirty-change', 'open-google', 'open-workspace', 'open-seo'])
const workspace = ref(null), history = ref([]), loading = ref(false), busy = ref(false)
const message = ref(''), failure = ref(''), conflict = ref(false)
const tab = ref('overview'), query = ref(''), statusFilter = ref('all'), priorityFilter = ref('all')
const editor = ref(null), baseline = ref('')
const taskKeyword = computed({
  get: () => editor.value?.draft.keywordId || '__none',
  set: (value) => { if (editor.value) editor.value.draft.keywordId = value === '__none' ? '' : value },
})
const dirty = computed(() => Boolean(editor.value && JSON.stringify(editor.value) !== baseline.value))
watch(dirty, (value) => emit('dirty-change', value), { immediate: true })
const copy = (value) => JSON.parse(JSON.stringify(value))
const options = (values) => Object.entries(values).map(([value, label]) => ({ value, label }))
const priorityOptions = options(priorities), intentOptions = options(keywordIntents), statusOptions = options(taskStatuses)
const tabs = [{ id: 'overview', label: 'نمای کلی', icon: 'i-lucide-layout-dashboard' },
  { id: 'keywords', label: 'کلمات کلیدی', icon: 'i-lucide-key-round' },
  { id: 'tasks', label: 'تسک‌ها', icon: 'i-lucide-list-checks' }]
const keywords = computed(() => workspace.value?.keywords || [])
const tasks = computed(() => workspace.value?.tasks || [])
const openTasks = computed(() => tasks.value.filter((t) => t.status !== 'done'))
const doneTasks = computed(() => tasks.value.filter((t) => t.status === 'done'))
const keywordById = computed(() => new Map(keywords.value.map((k) => [k.id, k])))
const latest = computed(() => history.value[0] || null)
const metricsById = computed(() => new Map((latest.value?.results || []).map((r) => [r.id, r])))
function metric(keyword) {
  const result = metricsById.value.get(keyword.id)
  return result?.phrase === keyword.phrase && result?.targetPath === keyword.targetPath ? result : null
}
const cards = computed(() => [
  { title: 'کلمات کلیدی', value: keywords.value.length, icon: 'i-lucide-key-round' },
  { title: 'کلمات با اولویت بالا', value: keywords.value.filter((k) => k.priority === 'high').length, icon: 'i-lucide-target' },
  { title: 'تسک‌های باز', value: openTasks.value.length, icon: 'i-lucide-list-todo' },
  { title: 'تسک‌های انجام‌شده', value: doneTasks.value.length, icon: 'i-lucide-circle-check' },
])
const priorityOrder = { high: 0, medium: 1, low: 2 }
const orderedTasks = computed(() => [...tasks.value].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done')
  || priorityOrder[a.priority] - priorityOrder[b.priority] || (a.dueDate || '9999').localeCompare(b.dueDate || '9999')))
const filteredKeywords = computed(() => keywords.value.filter((k) => {
  const q = normalizeKeyword(query.value)
  return (!q || normalizeKeyword([k.phrase, k.group, k.targetPath].join(' ')).includes(q))
    && (priorityFilter.value === 'all' || k.priority === priorityFilter.value)
}))
const filteredTasks = computed(() => orderedTasks.value.filter((t) => {
  const q = normalizeKeyword(query.value)
  return (!q || normalizeKeyword([t.title, t.assignee, keywordById.value.get(t.keywordId)?.phrase].join(' ')).includes(q))
    && (statusFilter.value === 'all' || t.status === statusFilter.value)
    && (priorityFilter.value === 'all' || t.priority === priorityFilter.value)
}))
const pageOptions = computed(() => props.pages.filter((p) => p.locale === 'fa' && ['page', 'service', 'custom'].includes(p.type)))
const number = (v, digits = 0) => v == null ? '—' : Number(v).toLocaleString('fa-IR', { maximumFractionDigits: digits })
function dateLabel(value) {
  if (!value) return '—'
  const d = new Date(value.length === 10 ? value + 'T12:00:00Z' : value)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' })
}
async function api(url, method = 'GET', body) {
  const response = await fetch(url, { method, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const value = await response.json()
  if (!response.ok) throw Object.assign(new Error(value.error || 'عملیات انجام نشد.'), { status: response.status })
  return value
}
async function load() {
  loading.value = true; failure.value = ''; conflict.value = false
  try {
    const data = await api('/api/admin/seo/workspace')
    workspace.value = data.workspace; history.value = data.history || []
  } catch (e) { failure.value = e.message }
  finally { loading.value = false }
}
function canDiscard() { return !dirty.value || window.confirm('تغییرهای ذخیره‌نشده دور ریخته شوند؟') }
function changeTab(next) {
  if (tab.value === next || !canDiscard()) return
  editor.value = null; tab.value = next; query.value = ''; statusFilter.value = 'all'; priorityFilter.value = 'all'
  message.value = ''; failure.value = ''
}
function edit(kind, item = null, keywordId = '') {
  if (!canDiscard()) return
  const id = item?.id || crypto.randomUUID()
  const draft = item ? copy(item) : kind === 'keyword'
    ? { id, phrase: '', group: '', targetPath: '/', priority: 'medium', intent: 'commercial', notes: '' }
    : { id, title: '', priority: 'medium', status: 'todo', keywordId, assignee: '', dueDate: '', notes: '' }
  editor.value = { kind, isNew: !item, draft }
  baseline.value = JSON.stringify(editor.value)
  tab.value = kind === 'keyword' ? 'keywords' : 'tasks'
  message.value = ''; failure.value = ''
}
function cancel() { if (canDiscard()) editor.value = null }
async function save(next) {
  if (busy.value) return false
  busy.value = true; failure.value = ''; message.value = ''; conflict.value = false
  try {
    workspace.value = await api('/api/admin/seo/workspace', 'PUT', next)
    message.value = 'تغییرها ذخیره شدند.'
    return true
  } catch (e) { failure.value = e.message; conflict.value = e.status === 409; return false }
  finally { busy.value = false }
}
async function saveEditor() {
  if (!editor.value || !workspace.value) return
  const { kind, isNew, draft } = editor.value
  const next = copy(workspace.value), collection = kind === 'keyword' ? next.keywords : next.tasks
  if (isNew) collection.push(copy(draft))
  else {
    const index = collection.findIndex((item) => item.id === draft.id)
    if (index < 0) { failure.value = 'رکورد پیدا نشد. بازخوانی کنید.'; return }
    collection[index] = copy(draft)
  }
  if (await save(next)) editor.value = null
}
async function remove(kind, item) {
  const linked = kind === 'keyword' ? tasks.value.filter((t) => t.keywordId === item.id).length : 0
  if (!window.confirm(linked ? 'کلمه حذف شود؟ تسک‌های مرتبط باقی می‌مانند و پیوندشان برداشته می‌شود.' : 'این مورد حذف شود؟')) return
  const next = copy(workspace.value), key = kind === 'keyword' ? 'keywords' : 'tasks'
  next[key] = next[key].filter((r) => r.id !== item.id)
  if (kind === 'keyword') next.tasks.forEach((t) => { if (t.keywordId === item.id) t.keywordId = '' })
  await save(next)
}
async function setStatus(task, status) {
  const next = copy(workspace.value), record = next.tasks.find((t) => t.id === task.id)
  if (!record) return
  record.status = status
  await save(next)
}
async function refreshGoogle() {
  if (busy.value || dirty.value) return
  busy.value = true; failure.value = ''; message.value = ''
  try {
    const data = await api('/api/admin/google/keyword-performance', 'POST')
    history.value = data.history || []
    message.value = 'گزارش سرچ کنسول دریافت و ذخیره شد.'
  } catch (e) { failure.value = e.message }
  finally { busy.value = false }
}
async function reload() { if (canDiscard()) { editor.value = null; await load() } }
function beforeUnload(event) { if (dirty.value) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => { load(); window.addEventListener('beforeunload', beforeUnload) })
onUnmounted(() => { window.removeEventListener('beforeunload', beforeUnload); emit('dirty-change', false) })
</script>

<template>
  <section class="seo-workspace-ui" aria-label="مدیریت سئو">
    <div v-if="loading && !workspace" class="seo-empty" role="status">در حال بارگذاری برنامهٔ سئو…</div>
    <div v-if="failure" class="seo-alert" role="alert">
      <span>{{ failure }}</span>
      <UButton v-if="conflict || !workspace" size="sm" color="neutral" variant="outline" @click="reload">بازخوانی</UButton>
      <UButton v-else-if="tab === 'overview' || compact" size="sm" color="neutral" variant="outline" @click="emit('open-google')">تنظیم اتصال گوگل</UButton>
    </div>
    <p v-if="message" class="seo-message" role="status">{{ message }}</p>
    <template v-if="workspace">
      <AdminSectionHeader :title="compact ? 'وضعیت سئو' : 'مدیریت سئو'" eyebrow="برنامه‌ریزی و پیگیری" icon="i-lucide-list-checks"
        description="کلمات هدف، صفحه‌های مرتبط و کارهای سئو را در یک محل پیگیری کنید.">
        <template v-if="compact" #actions><UButton icon="i-lucide-arrow-up-left" color="neutral" variant="outline" @click="emit('open-workspace')">باز کردن برنامهٔ سئو</UButton></template>
      </AdminSectionHeader>
      <UPageGrid v-if="compact || tab === 'overview'" class="seo-cards">
        <UPageCard v-for="card in cards" :key="card.title" :title="card.title" :icon="card.icon" variant="subtle">
          <strong class="seo-number">{{ number(card.value) }}</strong>
        </UPageCard>
      </UPageGrid>
      <template v-if="!compact">
        <div class="seo-tabs">
          <UButton v-for="item in tabs" :key="item.id" :icon="item.icon" :color="tab === item.id ? 'primary' : 'neutral'"
            :variant="tab === item.id ? 'subtle' : 'ghost'" :aria-pressed="tab === item.id" @click="changeTab(item.id)">{{ item.label }}</UButton>
        </div>
        <template v-if="editor">
          <UCard>
            <form class="seo-form" @submit.prevent="saveEditor">
              <h3>{{ editor.isNew ? 'افزودن' : 'ویرایش' }} {{ editor.kind === 'keyword' ? 'کلمهٔ کلیدی' : 'تسک' }}</h3>
              <template v-if="editor.kind === 'keyword'">
                <UFormField label="عبارت کلیدی" required><UInput v-model="editor.draft.phrase" required maxlength="180" /></UFormField>
                <UFormField label="گروه خدمات" required><UInput v-model="editor.draft.group" required maxlength="100" placeholder="مثلاً سازه" /></UFormField>
                <UFormField label="مسیر صفحهٔ هدف" required>
                  <UInput v-model="editor.draft.targetPath" dir="ltr" list="seo-page-paths" required maxlength="500" />
                  <datalist id="seo-page-paths"><option v-for="page in pageOptions" :key="page.path" :value="page.path">{{ page.label }}</option></datalist>
                </UFormField>
                <UFormField label="هدف جست‌وجو"><USelect v-model="editor.draft.intent" :items="intentOptions" /></UFormField>
              </template>
              <template v-else>
                <UFormField label="عنوان تسک" required><UInput v-model="editor.draft.title" required maxlength="240" /></UFormField>
                <UFormField label="کلمهٔ مرتبط"><USelect v-model="taskKeyword" :items="[{ value: '__none', label: 'بدون کلمهٔ مرتبط' }, ...keywords.map(k => ({ value: k.id, label: k.phrase }))]" /></UFormField>
                <UFormField label="وضعیت"><USelect v-model="editor.draft.status" :items="statusOptions" /></UFormField>
                <UFormField label="مسئول"><UInput v-model="editor.draft.assignee" maxlength="100" /></UFormField>
                <UFormField label="تاریخ سررسید"><UInput v-model="editor.draft.dueDate" type="date" dir="ltr" /></UFormField>
              </template>
              <UFormField label="اولویت"><USelect v-model="editor.draft.priority" :items="priorityOptions" /></UFormField>
              <UFormField label="یادداشت"><UTextarea v-model="editor.draft.notes" :maxlength="editor.kind === 'keyword' ? 2000 : 3000" :rows="3" /></UFormField>
              <div class="seo-actions"><UButton type="submit" :loading="busy">ذخیره</UButton><UButton color="neutral" variant="outline" :disabled="busy" @click="cancel">انصراف</UButton></div>
            </form>
          </UCard>
        </template>
        <template v-else-if="tab === 'overview'">
          <UCard>
            <template #header><div class="seo-actions"><h3>کارهای در اولویت</h3><UButton size="sm" color="neutral" variant="ghost" @click="changeTab('tasks')">همهٔ تسک‌ها</UButton></div></template>
            <p v-if="!openTasks.length">تسک بازی وجود ندارد.</p>
            <button v-for="task in orderedTasks.filter(t => t.status !== 'done').slice(0, 5)" :key="task.id" class="seo-row-button" @click="edit('task', task)">
              <span>{{ task.title }}</span><UBadge :color="task.priority === 'high' ? 'warning' : 'neutral'" variant="subtle">{{ priorities[task.priority] }}</UBadge>
            </button>
          </UCard>
          <UCard>
            <template #header><h3>داده‌های Search Console</h3></template>
            <p v-if="latest">آخرین بازه از {{ dateLabel(latest.startDate) }} تا {{ dateLabel(latest.endDate) }} ثبت شده است.</p>
            <p v-else>هنوز گزارشی دریافت نشده است. پس از اتصال حساب گوگل، داده‌های ۲۸ روز اخیر را دریافت کنید.</p>
            <div class="seo-actions"><UButton icon="i-lucide-refresh-cw" :loading="busy" @click="refreshGoogle">دریافت گزارش</UButton>
              <UButton color="neutral" variant="outline" @click="emit('open-google')">اتصال و آمار گوگل</UButton></div>
          </UCard>
          <UCard>
            <template #header><h3>پیشنهاد انتخاب کلمات</h3></template>
            <p>اولویت‌ها بر اساس خدمات ثبت‌شدهٔ دفتر و موقعیت کرج پیشنهاد شده‌اند. حجم جست‌وجو هنوز تأیید نشده است. عبارت‌های مشابه را به صفحهٔ مرتبط وصل کنید و با دادهٔ واقعی بازبینی کنید.</p>
            <UButton color="neutral" variant="outline" @click="changeTab('keywords')">مدیریت کلمات</UButton>
          </UCard>
        </template>
        <template v-else>
          <div class="seo-actions seo-filters">
            <UInput v-model="query" icon="i-lucide-search" placeholder="جست‌وجو…" />
            <USelect v-model="priorityFilter" :items="[{ value: 'all', label: 'همهٔ اولویت‌ها' }, ...priorityOptions]" />
            <USelect v-if="tab === 'tasks'" v-model="statusFilter" :items="[{ value: 'all', label: 'همهٔ وضعیت‌ها' }, ...statusOptions]" />
            <UButton v-if="tab === 'keywords'" icon="i-lucide-plus" @click="edit('keyword')">کلمهٔ جدید</UButton>
            <UButton v-else icon="i-lucide-plus" @click="edit('task')">تسک جدید</UButton>
          </div>
          <template v-if="tab === 'keywords'">
            <p v-if="latest" class="seo-note">بازهٔ گزارش {{ dateLabel(latest.startDate) }} تا {{ dateLabel(latest.endDate) }}. آمار برای عبارت و صفحهٔ هدف است.</p>
            <p v-else class="seo-note">برای دیدن کلیک، نمایش و جایگاه، گزارش سرچ کنسول را دریافت کنید.</p>
            <UCard v-for="keyword in filteredKeywords" :key="keyword.id">
              <div class="seo-item-head"><div><h3>{{ keyword.phrase }}</h3><p>{{ keyword.group }} · {{ keywordIntents[keyword.intent] }}</p></div>
                <UBadge :color="keyword.priority === 'high' ? 'warning' : 'neutral'" variant="subtle">اولویت {{ priorities[keyword.priority] }}</UBadge></div>
              <a class="seo-path" :href="keyword.targetPath" target="_blank" rel="noopener noreferrer" dir="ltr">{{ keyword.targetPath }}</a>
              <div v-if="metric(keyword)?.target" class="seo-metrics">
                <span>کلیک {{ number(metric(keyword).target.clicks) }}</span><span>نمایش {{ number(metric(keyword).target.impressions) }}</span>
                <span>جایگاه میانگین {{ number(metric(keyword).target.position, 1) }}</span><span>CTR {{ number(metric(keyword).target.ctr == null ? null : metric(keyword).target.ctr * 100, 1) }}٪</span>
              </div>
              <p v-else class="seo-note">داده‌ای برای این عبارت و صفحهٔ هدف گزارش نشده است.</p>
              <details v-if="metric(keyword)?.pages?.some(p => p.page !== keyword.targetPath)">
                <summary>صفحه‌های دیگر در گزارش</summary>
                <p v-for="page in metric(keyword).pages.filter(p => p.page !== keyword.targetPath)" :key="page.page" class="seo-path" dir="ltr">{{ page.page }} · {{ number(page.impressions) }}</p>
              </details>
              <div class="seo-actions">
                <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-pencil" @click="edit('keyword', keyword)">ویرایش</UButton>
                <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-list-plus" @click="edit('task', null, keyword.id)">افزودن تسک</UButton>
                <UButton size="sm" color="error" variant="ghost" icon="i-lucide-trash-2" :disabled="busy" @click="remove('keyword', keyword)">حذف</UButton>
              </div>
            </UCard>
            <AdminEmptyState v-if="!filteredKeywords.length" title="کلمه‌ای پیدا نشد" description="فیلترها را تغییر دهید یا کلمهٔ تازه اضافه کنید." icon="i-lucide-key-round" />
          </template>
          <template v-else>
            <UCard v-for="task in filteredTasks" :key="task.id">
              <div class="seo-item-head"><div><h3>{{ task.title }}</h3><p>{{ keywordById.get(task.keywordId)?.phrase || 'بدون کلمهٔ مرتبط' }}</p></div>
                <UBadge :color="task.status === 'done' ? 'success' : 'neutral'" variant="subtle">{{ taskStatuses[task.status] }}</UBadge></div>
              <p class="seo-note">اولویت {{ priorities[task.priority] }} · مسئول {{ task.assignee || 'تعیین نشده' }} · سررسید {{ dateLabel(task.dueDate) }}</p>
              <p v-if="task.notes">{{ task.notes }}</p>
              <div class="seo-actions">
                <USelect :model-value="task.status" :items="statusOptions" :disabled="busy" @update:model-value="setStatus(task, $event)" />
                <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-pencil" @click="edit('task', task)">ویرایش</UButton>
                <UButton size="sm" color="error" variant="ghost" icon="i-lucide-trash-2" :disabled="busy" @click="remove('task', task)">حذف</UButton>
              </div>
            </UCard>
            <AdminEmptyState v-if="!filteredTasks.length" title="تسکی پیدا نشد" description="فیلترها را تغییر دهید یا تسک تازه بسازید." icon="i-lucide-list-checks" />
          </template>
        </template>
        <p v-if="latest?.capped" class="seo-note">گزارش گوگل به ۵۰ هزار ردیف محدود شده است و ممکن است همهٔ عبارت‌ها را شامل نشود.</p>
      </template>
    </template>
  </section>
</template>

<style scoped>
.seo-workspace-ui, .seo-form { display: grid; gap: 1rem; min-width: 0; align-content: start; }
.seo-heading, .seo-item-head, .seo-actions { display: flex; align-items: center; justify-content: space-between; gap: .75rem; flex-wrap: wrap; }
.seo-heading h2 { font-size: 1.6rem; font-weight: 700; color: var(--ui-text-highlighted); }
.seo-heading p, .seo-item-head p, .seo-note { color: var(--ui-text-muted); font-size: .9rem; }
.seo-kicker { font-weight: 600; }
.seo-cards { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .75rem; }
.seo-number { font-size: 1.8rem; color: var(--ui-text-highlighted); }
.seo-tabs { display: flex; gap: .5rem; border-bottom: 1px solid var(--ui-border); padding-bottom: .75rem; }
.seo-workspace-ui h3 { font-weight: 600; font-size: 1.05rem; }
.seo-actions { justify-content: flex-start; margin-top: .5rem; }
.seo-filters { margin: 0; }
.seo-item-head { align-items: flex-start; }
.seo-path { display: block; overflow-wrap: anywhere; color: var(--ui-primary); font-family: monospace; font-size: .8rem; text-align: left; }
.seo-metrics { display: flex; flex-wrap: wrap; gap: .75rem; margin-block: .5rem; font-size: .85rem; }
.seo-alert, .seo-message, .seo-empty { padding: .8rem 1rem; border-radius: .5rem; background: var(--ui-bg-elevated); }
.seo-alert { color: var(--ui-error); display: flex; justify-content: space-between; gap: .75rem; }
.seo-message { color: var(--ui-success); }
.seo-row-button { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: .75rem; padding: .75rem 0; text-align: start; border-bottom: 1px solid var(--ui-border); }
.seo-row-button:last-child { border-bottom: 0; }
@media (max-width: 850px) { .seo-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 480px) { .seo-filters > * { max-width: 100%; } }
</style>
