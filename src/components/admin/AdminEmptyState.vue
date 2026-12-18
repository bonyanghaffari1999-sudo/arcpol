<script setup>
defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  icon: { type: String, default: 'i-lucide-inbox' },
})
</script>

<template>
  <UEmpty class="admin-empty-state" :icon="icon" :title="title" :description="description" variant="subtle">
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
  </UEmpty>
</template>
