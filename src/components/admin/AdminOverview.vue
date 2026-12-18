<script setup>
import { adminGroups, adminIcon } from '../../admin-navigation.js'
import AdminSectionHeader from './AdminSectionHeader.vue'

defineProps({ metrics: { type: Array, required: true } })
const emit = defineEmits(['select'])
const metricIcons = ['building-2', 'clipboard-list', 'book-open', 'file-pen-line']
</script>

<template>
  <section class="admin-overview-page">
    <div class="admin-welcome">
      <div class="admin-welcome-content">
        <span class="admin-welcome-label"><span></span> فضای مدیریت ARCPOL</span>
        <h1>نمای کلی مدیریت</h1>
        <p>از اینجا به محتوای سایت، برنامهٔ سئو و درخواست‌های مشاوره دسترسی دارید.</p>
        <div class="admin-welcome-actions">
          <UButton color="neutral" variant="solid" icon="i-lucide-list-checks" @click="emit('select', 'seo-workspace')">برنامهٔ سئو</UButton>
          <UButton color="neutral" variant="outline" icon="i-lucide-book-open" @click="emit('select', 'articles')">مدیریت مقاله‌ها</UButton>
        </div>
      </div>
      <div class="admin-welcome-art" aria-hidden="true"><span></span><i></i><b></b></div>
    </div>

    <div class="admin-overview-metrics" aria-label="آمار محتوای سایت">
      <UCard v-for="(metric, index) in metrics" :key="metric.label" class="admin-metric-card" variant="outline">
        <div class="admin-metric-top"><span>{{ metric.label }}</span><span class="admin-metric-icon"><UIcon :name="adminIcon(metricIcons[index])" /></span></div>
        <strong>{{ metric.value.toLocaleString('fa-IR') }}</strong>
        <small v-if="metric.note">{{ metric.note }}</small>
      </UCard>
    </div>

    <slot />

    <AdminSectionHeader eyebrow="دسترسی سریع" title="بخش‌های مدیریت" description="بخش مورد نیازتان را مستقیماً باز کنید." icon="i-lucide-grid-2x2" />
    <div v-for="group in adminGroups.slice(1)" :key="group.label" class="admin-overview-group">
      <h3>{{ group.label }}</h3>
      <div class="admin-overview-links">
        <UPageCard as="button" type="button" v-for="item in group.items" :key="item.id" :icon="adminIcon(item.icon)" :title="item.label" :description="item.detail"
          variant="outline" orientation="horizontal" class="admin-link-card" @click="emit('select', item.id)">
          <template #footer><span class="admin-link-card-arrow" aria-hidden="true"><UIcon name="i-lucide-arrow-up-left" /></span></template>
        </UPageCard>
      </div>
    </div>
  </section>
</template>
