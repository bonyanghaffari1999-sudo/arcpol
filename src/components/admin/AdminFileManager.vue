<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import AdminSectionHeader from './AdminSectionHeader.vue'
import AdminDataTable from './AdminDataTable.vue'
import AdminEmptyState from './AdminEmptyState.vue'
import OrbLoader from '../common/OrbLoader.vue'

const props = defineProps({ recordKey: { type: String, default: '' } })
const emit = defineEmits(['open-record', 'close-record', 'dirty-change'])
const items = ref([]), counts = ref({}), total = ref(0), selected = ref(null)
const scope = ref('all'), type = ref('all'), query = ref(''), offset = ref(0), view = ref('grid')
const loading = ref(false), detailLoading = ref(false), busy = ref(false), error = ref(''), notice = ref(''), name = ref('')
const broken = ref(new Set())
const pageSize = 48
const scopeLabels = { all: 'همهٔ فایل‌ها', uploaded: 'تصاویر و فایل‌های بارگذاری‌شده', managed: 'فایل‌های خصوصی من',
  private: 'رسانهٔ خصوصی و پیوست‌ها', catalog: 'کاتالوگ پروژه‌ها', optimized: 'تصاویر بهینه‌شده',
  site: 'رسانهٔ سایت', source: 'منابع اولیه', workspace: 'نسخهٔ پروژه', technical: 'فایل‌های فنی عمومی',
  backup: 'پشتیبان‌ها', trash: 'حذف‌شده‌ها' }
const typeLabels = { all: 'همهٔ انواع', image: 'تصویر', document: 'سند', video: 'ویدیو', audio: 'صوت', font: 'فونت', technical: 'فنی', other: 'سایر' }
const scopeOptions = computed(() => Object.entries(scopeLabels).map(([value,label]) => ({ value, label: label + (counts.value[value] == null ? '' : ' · ' + number(counts.value[value])) })))
const typeOptions = Object.entries(typeLabels).map(([value,label]) => ({value,label}))
const dirty = computed(() => Boolean(selected.value?.kind === 'managed' && name.value !== selected.value.name))
watch(dirty, value => emit('dirty-change', value), { immediate: true })
const rows = computed(() => items.value.map(f => ({ id: f.id, title: f.name, subtitle: f.path,
  meta: size(f.bytes), status: scopeLabels[f.origin] || typeLabels[f.type] })))
function number(n) { return Number(n || 0).toLocaleString('fa-IR') }
function size(bytes) {
  if (bytes == null) return '—'
  return bytes >= 1048576 ? (bytes / 1048576).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + ' مگابایت'
    : number(Math.max(1, Math.round(bytes / 1024))) + ' کیلوبایت'
}
function date(value) {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'medium', timeStyle: 'short' })
}
function fileUrl(action, file) { return '/api/admin/files/' + action + '?' + new URLSearchParams({ id: file.id }) }
function href(id) { return '/admin/?' + new URLSearchParams({ section: 'files', record: id }) }
function follow(event, id) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault(); emit('open-record', id)
}
function imageFailed(id) { broken.value = new Set([...broken.value, id]) }
async function api(url, method = 'GET', body, signal) {
  const r = await fetch(url, { method, signal, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error || 'عملیات انجام نشد.')
  return data
}
let listController, detailController, debounce, mounted = false
async function loadList(refresh = false) {
  listController?.abort()
  const controller = new AbortController(); listController = controller
  loading.value = true; error.value = ''
  try {
    const params = new URLSearchParams({ scope: scope.value, type: type.value, q: query.value, offset: offset.value, limit: pageSize })
    if (refresh) params.set('refresh', '1')
    const data = await api('/api/admin/files?' + params, 'GET', undefined, controller.signal)
    if (controller.signal.aborted) return
    items.value = data.items; total.value = data.total; counts.value = data.counts
    if (offset.value >= data.total && offset.value > 0) { offset.value = 0; loadList() }
  } catch (e) { if (e.name !== 'AbortError') error.value = e.message }
  finally { if (listController === controller) loading.value = false }
}
async function loadDetail() {
  detailController?.abort()
  selected.value = null; name.value = ''
  if (!props.recordKey) { detailLoading.value = false; return }
  const controller = new AbortController(); detailController = controller
  detailLoading.value = true; error.value = ''
  try {
    const file = await api('/api/admin/files/info?' + new URLSearchParams({ id: props.recordKey }), 'GET', undefined, controller.signal)
    if (controller.signal.aborted) return
    selected.value = file; name.value = file.name
  } catch (e) { if (e.name !== 'AbortError') error.value = e.message }
  finally { if (detailController === controller) detailLoading.value = false }
}
watch([scope, type, query], () => {
  offset.value = 0
  if (!mounted) return
  clearTimeout(debounce); debounce = setTimeout(loadList, 250)
})
watch(offset, () => { if (mounted) { clearTimeout(debounce); loadList() } })
watch(() => props.recordKey, () => { if (mounted) loadDetail() })
async function refresh() { await loadList(true); if (props.recordKey) await loadDetail() }
async function action(fn, message, close = false) {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    await fn()
    await loadList()
    if (close) { emit('dirty-change', false); emit('close-record') }
    else if (props.recordKey) await loadDetail()
    notice.value = message
  } catch (e) { error.value = e.message }
  finally { busy.value = false }
}
async function upload(event) {
  const file = event.target.files?.[0]; event.target.value = ''
  if (!file) return
  if (file.size > 12 * 1024 * 1024) { error.value = 'حجم فایل باید حداکثر ۱۲ مگابایت باشد.'; return }
  await action(async () => {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('خواندن فایل انجام نشد.'))
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
      reader.readAsDataURL(file)
    })
    await api('/api/admin/files', 'POST', { name: file.name, data })
    scope.value = 'managed'; type.value = 'all'; query.value = ''; offset.value = 0
  }, 'فایل به فضای خصوصی افزوده شد.')
}
const id = () => selected.value?.id.split(':')[1]
function rename() { return action(() => api('/api/admin/files/' + id(), 'PATCH', { name: name.value }), 'نام فایل ذخیره شد.') }
function trash() {
  if (window.confirm('این فایل خصوصی به حذف‌شده‌ها منتقل شود؟')) action(() => api('/api/admin/files/' + id(), 'DELETE'), 'فایل به حذف‌شده‌ها منتقل شد.', true)
}
function restore() { action(() => api('/api/admin/files/' + id() + '/restore', 'POST'), 'فایل بازگردانده شد.', true) }
function copy() {
  action(async () => {
    const file = await api('/api/admin/files/copy', 'POST', { id: selected.value.id })
    scope.value = 'managed'; type.value = 'all'; query.value = ''; offset.value = 0
    emit('open-record', file.id)
  }, 'یک نسخه در فضای خصوصی ساخته شد.')
}
onMounted(() => { mounted = true; loadList(); loadDetail() })
onUnmounted(() => { mounted = false; clearTimeout(debounce); listController?.abort(); detailController?.abort() })
</script>

<template>
  <section class="files-workspace" dir="rtl">
    <AdminSectionHeader title="مدیریت فایل‌ها" eyebrow="فضای فایل ARCPOL" icon="i-lucide-folder-open"
      description="رسانه‌های بارگذاری‌شده، کاتالوگ، تصاویر سایت و فایل‌های خصوصی را جست‌وجو و بررسی کنید.">
      <template #actions>
        <UButton color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="loading || detailLoading" :disabled="dirty || busy" @click="refresh">بازخوانی</UButton>
        <label v-if="!recordKey" class="file-upload"><UIcon name="i-lucide-upload" /> افزودن فایل خصوصی
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.avif,.docx,.xlsx,.pptx,.zip,.txt,.csv" :disabled="busy" @change="upload">
        </label>
      </template>
    </AdminSectionHeader>
    <p v-if="error" class="files-error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <template v-if="!recordKey">
      <div class="files-filters">
        <USelect v-model="scope" :items="scopeOptions" aria-label="منبع فایل" />
        <USelect v-model="type" :items="typeOptions" aria-label="نوع فایل" />
        <UInput v-model="query" icon="i-lucide-search" placeholder="جست‌وجوی نام یا مسیر" />
        <div class="file-views">
          <UButton :color="view === 'grid' ? 'primary' : 'neutral'" variant="outline" @click="view = 'grid'">تصویری</UButton>
          <UButton :color="view === 'list' ? 'primary' : 'neutral'" variant="outline" @click="view = 'list'">فهرست</UButton>
        </div>
      </div>
      <p class="file-count" role="status">{{ number(total) }} فایل پیدا شد</p>
      <OrbLoader v-if="loading && !items.length" label="در حال خواندن فایل‌ها…" />
      <AdminDataTable v-else-if="view === 'list'" :rows="rows" section="files" @open="emit('open-record', $event)" />
      <div v-else-if="items.length" class="file-grid">
        <a v-for="file in items" :key="file.id" :href="href(file.id)" class="file-tile" @click="follow($event, file.id)">
          <div class="file-thumb">
            <img v-if="file.preview && !broken.has(file.id)" :src="fileUrl('preview', file)" :alt="file.name" loading="lazy" decoding="async" @error="imageFailed(file.id)">
            <UIcon v-else :name="file.type === 'image' ? 'i-lucide-image' : 'i-lucide-file'" />
          </div>
          <strong :title="file.name">{{ file.name }}</strong>
          <small>{{ scopeLabels[file.origin] || typeLabels[file.type] }} · {{ size(file.bytes) }}</small>
        </a>
      </div>
      <AdminEmptyState v-else title="فایلی پیدا نشد" description="منبع، نوع یا عبارت جست‌وجو را تغییر دهید." />
      <nav v-if="total > pageSize" class="file-pages" aria-label="صفحه‌های فایل">
        <UButton color="neutral" variant="outline" :disabled="offset === 0 || loading" @click="offset = Math.max(0, offset - pageSize)">قبلی</UButton>
        <span>{{ number(Math.floor(offset / pageSize) + 1) }} از {{ number(Math.ceil(total / pageSize)) }}</span>
        <UButton color="neutral" variant="outline" :disabled="offset + pageSize >= total || loading" @click="offset += pageSize">بعدی</UButton>
      </nav>
      <small>فایل‌های فنی عمومی و نسخه‌های پروژه در فیلتر منبع قرار دارند. پشتیبان‌ها و حذف‌شده‌ها جدا نمایش داده می‌شوند.</small>
    </template>
    <OrbLoader v-else-if="detailLoading" label="در حال دریافت جزئیات فایل…" />
    <UCard v-else-if="selected">
      <div class="file-detail">
        <h3>{{ selected.name }}</h3>
        <img v-if="selected.preview && !broken.has(selected.id)" class="detail-preview" :src="fileUrl('preview', selected)" :alt="selected.name" @error="imageFailed(selected.id)">
        <dl class="file-facts">
          <div><dt>منبع</dt><dd>{{ scopeLabels[selected.origin] || '—' }}</dd></div>
          <div><dt>نوع</dt><dd>{{ typeLabels[selected.type] || '—' }}</dd></div>
          <div><dt>اندازه</dt><dd>{{ size(selected.bytes) }}</dd></div>
          <div><dt>آخرین تغییر</dt><dd>{{ date(selected.updatedAt) }}</dd></div>
          <div v-if="selected.path"><dt>مسیر سایت</dt><dd dir="ltr">{{ selected.path }}</dd></div>
        </dl>
        <label v-if="selected.kind === 'managed'" class="file-name">نام فایل
          <UInput v-model="name" maxlength="150" />
        </label>
        <div class="file-actions">
          <a :href="fileUrl('download', selected)" class="download-link">دریافت فایل</a>
          <UButton v-if="['site','workspace','private'].includes(selected.kind)" color="neutral" variant="outline" :loading="busy" @click="copy">کپی به فضای خصوصی</UButton>
          <UButton v-if="selected.kind === 'managed'" :disabled="!dirty || busy" @click="rename">ذخیرهٔ نام</UButton>
          <UButton v-if="selected.kind === 'managed'" color="error" variant="outline" :disabled="busy" @click="trash">انتقال به حذف‌شده‌ها</UButton>
          <UButton v-if="selected.kind === 'trash'" color="neutral" variant="outline" :loading="busy" @click="restore">بازگردانی</UButton>
        </div>
      </div>
    </UCard>
    <AdminEmptyState v-else title="فایل پیدا نشد" />
  </section>
</template>
<style scoped>
.files-workspace, .file-detail { display: grid; gap: 1rem; min-width: 0; align-content: start; }
.files-filters, .file-actions, .file-views, .file-pages { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; }
.file-pages { justify-content: center; }
.file-upload, .download-link { display: inline-flex; position: relative; overflow: hidden; align-items: center; gap: .4rem; border-radius: .5rem; padding: .5rem .85rem; background: var(--ui-primary); color: var(--ui-bg); cursor: pointer; }
.file-upload input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
.file-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr)); gap: .75rem; }
.file-tile { display: grid; gap: .35rem; padding: .5rem; border: 1px solid var(--ui-border); background: var(--ui-bg-elevated); border-radius: .65rem; min-width: 0; }
.file-tile:hover { border-color: var(--ui-primary); }
.file-thumb { aspect-ratio: 4 / 3; background: var(--ui-bg-muted); border-radius: .4rem; overflow: hidden; display: grid; place-items: center; font-size: 2rem; color: var(--ui-text-muted); }
.file-thumb img { width: 100%; height: 100%; object-fit: cover; }
.file-tile strong, .file-tile small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.files-workspace small, .file-count { color: var(--ui-text-muted); }
.files-error { color: var(--ui-error); }
.file-name, .file-facts { display: grid; gap: .4rem; }
.file-facts div { display: flex; gap: .75rem; flex-wrap: wrap; }
.file-facts dt { color: var(--ui-text-muted); }
.file-facts dd { overflow-wrap: anywhere; }
.detail-preview { width: 100%; max-height: 28rem; object-fit: contain; background: var(--ui-bg-muted); border-radius: .6rem; }
</style>
