<script setup>
import { computed, ref, watch } from 'vue'
import { fa_ir } from '@nuxt/ui/locale'
import { adminGroups, adminIcon } from '../../admin-navigation.js'

const props = defineProps({ sections: { type: Array, required: true }, section: { type: String, required: true } })
const emit = defineEmits(['select', 'logout'])
const open = ref(false)
const dark = ref(false)
try { dark.value = localStorage.getItem('arcpol-admin-theme') === 'dark' } catch {}
watch(dark, (value) => { try { localStorage.setItem('arcpol-admin-theme', value ? 'dark' : 'light') } catch {} })

const groups = computed(() => adminGroups.map((group) => ({
  id: group.id,
  label: group.label,
  items: group.items.filter((item) => props.sections.some((section) => section.id === item.id)).map((item) => ({
    value: item.id, label: item.label, icon: adminIcon(item.icon), active: props.section === item.id,
    class: props.section === item.id ? 'admin-nav-active' : undefined,
    onSelect: () => { open.value = false; emit('select', item.id) },
  })),
})).filter((group) => group.items.length))
const title = computed(() => props.sections.find((item) => item.id === props.section)?.label || 'نمای کلی')
const currentGroup = computed(() => groups.value.find((group) => group.items.some((item) => item.value === props.section))?.label || 'فضای کار')
</script>

<template>
  <div class="admin-dashboard" :class="{ dark }" dir="rtl" lang="fa">
    <UApp :locale="fa_ir" dir="rtl" portal=".admin-dashboard">
      <UDashboardGroup unit="rem" storage="local" storage-key="arcpol-dashboard">
        <UDashboardSidebar v-model:open="open" id="arcpol-sidebar" side="right" toggle-side="right" collapsible resizable :default-size="17" :min-size="14" :max-size="22" class="admin-side">
          <template #header="{ collapsed }">
            <div class="admin-dashboard-brand">
              <span class="admin-brand-mark" aria-hidden="true">A</span>
              <span v-if="!collapsed"><strong>ARCPOL</strong><small>فضای مدیریت</small></span>
            </div>
          </template>
          <template #default="{ collapsed }">
            <UDashboardSearchButton :collapsed="collapsed" label="جست‌وجو در پنل" class="admin-search-button" />
            <nav class="admin-navigation" aria-label="بخش‌های مدیریت">
              <div v-for="group in groups" :key="group.label" class="admin-nav-group">
                <p v-if="!collapsed">{{ group.label }}</p>
                <UNavigationMenu :collapsed="collapsed" :items="group.items" orientation="vertical" tooltip />
              </div>
            </nav>
          </template>
          <template #footer="{ collapsed }">
            <div class="admin-side-footer">
              <UButton :icon="dark ? 'i-lucide-sun' : 'i-lucide-moon'" color="neutral" variant="ghost" :label="collapsed ? undefined : (dark ? 'حالت روشن' : 'حالت تیره')" :aria-label="dark ? 'حالت روشن' : 'حالت تیره'" @click="dark = !dark" />
            </div>
          </template>
        </UDashboardSidebar>
        <UDashboardSearch :groups="groups" placeholder="جست‌وجو در پنل مدیریت…" :color-mode="false" />
        <UDashboardPanel id="arcpol-main">
          <template #header>
            <UDashboardNavbar :title="title">
              <template #leading><UDashboardSidebarCollapse /></template>
              <template #right>
                <UButton to="/" external color="neutral" variant="ghost" icon="i-lucide-external-link" label="مشاهدهٔ سایت" />
                <UButton color="neutral" variant="outline" icon="i-lucide-log-out" label="خروج" @click="emit('logout')" />
              </template>
            </UDashboardNavbar>
            <UDashboardToolbar class="admin-toolbar">
              <template #left>
                <UBreadcrumb :items="[{ label: currentGroup }, { label: title }]" :ui="{ link: 'text-sm' }" />
              </template>
              <template #right><slot name="toolbar" /></template>
            </UDashboardToolbar>
          </template>
          <template #body><slot /></template>
        </UDashboardPanel>
      </UDashboardGroup>
    </UApp>
  </div>
</template>
