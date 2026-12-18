<script setup>
defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  eyebrow: { type: String, default: '' },
  icon: { type: String, default: '' },
  headingId: { type: String, default: undefined },
})
</script>

<template>
  <header class="admin-section-header">
    <div class="admin-section-heading">
      <span v-if="icon" class="admin-section-icon" aria-hidden="true"><UIcon :name="icon" /></span>
      <div>
        <p v-if="eyebrow" class="admin-section-eyebrow">{{ eyebrow }}</p>
        <h2 :id="headingId">{{ title }}</h2>
        <p v-if="description" class="admin-section-description">{{ description }}</p>
      </div>
    </div>
    <div v-if="$slots.actions" class="admin-section-actions"><slot name="actions" /></div>
  </header>
</template>
