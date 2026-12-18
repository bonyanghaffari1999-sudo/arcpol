<script setup>
import AdminSectionHeader from './AdminSectionHeader.vue'
import AdminEmptyState from './AdminEmptyState.vue'

import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
const AdminRichEditor = defineAsyncComponent(() => import('./AdminRichEditor.vue'))

const emit = defineEmits(['dirty-change'])
const workspace = ref(null), draft = ref(null), baseline = ref(''), query = ref('')
const busy = ref(false), error = ref(''), message = ref(''), conflict = ref(false), tags = ref('')
const copy = (value) => JSON.parse(JSON.stringify(value))
const state = () => JSON.stringify([draft.value, tags.value])
const dirty = computed(() => Boolean(draft.value) && state() !== baseline.value)
watch(dirty, (value) => emit('dirty-change', value))
const notes = computed(() => [...(workspace.value?.notes || [])]
  .filter((note) => [note.title, ...(note.tags || []), note.contentHtml?.replace(/<[^>]*>/g, ' ')].join(' ').toLocaleLowerCase('fa').includes(query.value.trim().toLocaleLowerCase('fa')))
  .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)))
async function request(method = 'GET', body) {
  const response = await fetch('/api/admin/notes', { method, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const result = await response.json()
  if (!response.ok) throw Object.assign(new Error(result.error || 'عملیات انجام نشد.'), { status: response.status })
  return result
}
function canDiscard() { return !dirty.value || window.confirm('تغییرهای ذخیره‌نشده کنار گذاشته شوند؟') }
function choose(note) {
  if (!canDiscard()) return
  draft.value = copy(note); tags.value = (note.tags || []).join('، '); baseline.value = state()
  error.value = ''; message.value = ''
}
function add() { choose({ id: crypto.randomUUID(), title: '', contentHtml: '', tags: [], pinned: false }) }
async function load() {
  if (!canDiscard()) return
  busy.value = true; error.value = ''; conflict.value = false; message.value = ''
  try { workspace.value = await request(); draft.value = null; tags.value = ''; baseline.value = '' }
  catch (e) { error.value = e.message }
  finally { busy.value = false }
}
async function save() {
  if (!draft.value?.title.trim()) { error.value = 'عنوان یادداشت را وارد کنید.'; return }
  const next = copy(workspace.value)
  const item = { ...copy(draft.value), tags: tags.value.split(/[,،]/).map((tag) => tag.trim()).filter(Boolean) }
  const index = next.notes.findIndex((note) => note.id === item.id)
  if (index < 0) next.notes.push(item); else next.notes[index] = item
  busy.value = true; error.value = ''; message.value = ''
  try {
    workspace.value = await request('PUT', next)
    draft.value = copy(workspace.value.notes.find((note) => note.id === item.id))
    tags.value = draft.value.tags.join('، '); baseline.value = state()
    message.value = 'یادداشت خصوصی ذخیره شد.'; conflict.value = false
  } catch (e) { error.value = e.message; conflict.value = e.status === 409 }
  finally { busy.value = false }
}
async function remove() {
  if (!window.confirm('این یادداشت برای همیشه حذف شود؟')) return
  if (!workspace.value.notes.some((note) => note.id === draft.value.id)) { draft.value = null; return }
  const next = copy(workspace.value); next.notes = next.notes.filter((note) => note.id !== draft.value.id)
  busy.value = true; error.value = ''
  try { workspace.value = await request('PUT', next); draft.value = null; message.value = 'یادداشت حذف شد.' }
  catch (e) { error.value = e.message; conflict.value = e.status === 409 }
  finally { busy.value = false }
}
function beforeUnload(event) { if (dirty.value) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => { load(); window.addEventListener('beforeunload', beforeUnload) })
onUnmounted(() => { window.removeEventListener('beforeunload', beforeUnload); emit('dirty-change', false) })
</script>
<template>
  <section class="notes-workspace" dir="rtl">
    <AdminSectionHeader title="یادداشت‌های خصوصی" eyebrow="فضای کار" icon="i-lucide-notebook-pen"
      description="یادداشت‌ها فقط در پنل مدیریت نگهداری می‌شوند و در سایت منتشر نمی‌شوند.">
      <template #actions><UButton icon="i-lucide-plus" :disabled="busy || !workspace" @click="add">یادداشت جدید</UButton></template>
    </AdminSectionHeader>
    <p v-if="error" class="notes-error" role="alert">{{ error }} <UButton v-if="conflict || !workspace" color="neutral" variant="outline" @click="load">بازخوانی</UButton></p>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="busy && !workspace" role="status">در حال بارگذاری…</p>
    <div v-if="workspace" class="notes-layout">
      <aside><UInput v-model="query" icon="i-lucide-search" placeholder="جست‌وجوی یادداشت" />
        <button v-for="note in notes" :key="note.id" type="button" class="note-row" :class="{ selected: draft?.id === note.id }" @click="choose(note)">
          <strong>{{ note.pinned ? '📌 ' : '' }}{{ note.title }}</strong><small>{{ new Date(note.updatedAt).toLocaleDateString('fa-IR') }} · {{ note.tags.join('، ') }}</small>
        </button>
        <p v-if="!notes.length">یادداشتی پیدا نشد.</p>
      </aside>
      <div v-if="draft" class="note-form">
        <label>عنوان<input v-model="draft.title" maxlength="180"></label>
        <label>برچسب‌ها<input v-model="tags" placeholder="سئو، جلسه، ایده"></label>
        <label class="note-pin"><input v-model="draft.pinned" type="checkbox"> سنجاق کردن</label>
        <AdminRichEditor v-model="draft.contentHtml" label="متن یادداشت" />
        <div class="note-actions"><UButton :disabled="busy || !dirty" @click="save">ذخیره یادداشت</UButton><UButton color="error" variant="outline" :disabled="busy" @click="remove">حذف یادداشت</UButton></div>
      </div>
      <AdminEmptyState v-else title="یادداشتی انتخاب نشده" description="یک یادداشت را انتخاب کنید یا یادداشت جدید بسازید." icon="i-lucide-notebook-pen" />
    </div>
  </section>
</template>
<style scoped>
.notes-workspace, .note-form, aside { display: grid; gap: 1rem; min-width: 0; }
header, .note-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
h2 { font-size: 1.4rem; font-weight: 700; } p, small { color: var(--ui-text-muted); }
.notes-layout { display: grid; grid-template-columns: minmax(12rem, 1fr) minmax(0, 3fr); gap: 1.25rem; align-items: start; }
aside, .note-form { padding: 1rem; border: 1px solid var(--ui-border); border-radius: .75rem; }
aside { align-content: start; gap: .5rem; }
.note-row { display: grid; text-align: start; gap: .25rem; padding: .65rem; border: 1px solid var(--ui-border); border-radius: .4rem; }
.note-row.selected { background: var(--ui-bg-elevated); border-color: var(--ui-primary); }
.note-form label { display: grid; gap: .3rem; } .note-form input:not([type="checkbox"]) { border: 1px solid var(--ui-border); padding: .5rem; border-radius: .4rem; }
.note-form .note-pin { display: flex; align-items: center; gap: .5rem; }
.notes-error { color: var(--ui-error); }
@media (max-width: 800px) { .notes-layout { grid-template-columns: 1fr; } }
</style>
