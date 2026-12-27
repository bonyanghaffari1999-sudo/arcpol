<script setup>
import { computed } from 'vue'
import AdminEmptyState from './AdminEmptyState.vue'

const props = defineProps({ rows: { type: Array, required: true }, section: { type: String, required: true }, empty: { type: String, default: 'موردی پیدا نشد' } })
const emit = defineEmits(['open'])
const columns = [{ accessorKey: 'title', header: 'عنوان' }, { accessorKey: 'meta', header: 'جزئیات' }, { accessorKey: 'status', header: 'وضعیت' }, { id: 'arrow', header: '' }]
function href(id) {
  const url = new URL('/admin/', window.location.origin)
  url.searchParams.set('section', props.section)
  url.searchParams.set('record', String(id))
  return url.pathname + url.search
}
const data = computed(() => props.rows.map(row => ({ ...row, id: String(row.id) })))
function open(row) { emit('open', row.id) }
function follow(event, row) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  event.stopPropagation()
  open(row)
}
</script>

<template>
  <div class="admin-data-table">
    <template v-if="data.length">
      <UTable class="admin-data-desktop" :data="data" :columns="columns" :get-row-id="row => row.id" :on-select="(_, row) => open(row.original)">
        <template #title-cell="{ row }">
          <a class="admin-data-title" :href="href(row.original.id)" @click="follow($event, row.original)">{{ row.original.title }}</a>
          <small v-if="row.original.subtitle" class="admin-data-subtitle">{{ row.original.subtitle }}</small>
        </template>
        <template #meta-cell="{ row }">{{ row.original.meta || '—' }}</template>
        <template #status-cell="{ row }"><UBadge v-if="row.original.status" color="neutral" variant="subtle">{{ row.original.status }}</UBadge></template>
        <template #arrow-cell><UIcon name="i-lucide-arrow-up-left" aria-hidden="true" /></template>
      </UTable>
      <div class="admin-data-mobile">
        <a v-for="row in data" :key="row.id" :href="href(row.id)" @click="follow($event, row)">
          <span><strong>{{ row.title }}</strong><small v-if="row.subtitle || row.meta">{{ row.subtitle || row.meta }}</small></span>
          <UIcon name="i-lucide-arrow-up-left" aria-hidden="true" />
        </a>
      </div>
    </template>
    <AdminEmptyState v-else :title="empty" description="عبارت جست‌وجو یا فیلترها را بررسی کنید." icon="i-lucide-search" />
  </div>
</template>

<style scoped>
.admin-data-table { min-width: 0; border: 1px solid var(--ui-border); border-radius: .8rem; overflow: hidden; background: var(--ui-bg-elevated); }
.admin-data-title { color: var(--ui-text-highlighted); font-weight: 650; }
.admin-data-title:hover { text-decoration: underline; }
.admin-data-subtitle, .admin-data-mobile small { display: block; color: var(--ui-text-muted); margin-top: .2rem; }
.admin-data-desktop :deep(tr[data-selectable="true"]) { cursor: pointer; }
.admin-data-desktop :deep(tr[data-selectable="true"]:hover) { background: var(--ui-bg-muted); }
.admin-data-mobile { display: none; }
@media (max-width: 700px) {
  .admin-data-desktop { display: none; }
  .admin-data-mobile { display: grid; }
  .admin-data-mobile a { display: flex; align-items: center; justify-content: space-between; gap: .75rem; padding: 1rem; border-bottom: 1px solid var(--ui-border); }
  .admin-data-mobile a:last-child { border-bottom: 0; }
}
</style>
