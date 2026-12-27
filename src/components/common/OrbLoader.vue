<script setup>
import { ThinkingOrb } from 'thinking-orbs-vue'
defineProps({ label: { type: String, default: 'در حال بارگذاری…' }, size: { type: Number, default: 56 }, theme: { type: String, default: 'auto' }, decorative: Boolean })
</script>

<template>
  <div class="orb-loader" :style="{ '--orb-size': size + 'px' }" :role="decorative ? undefined : 'status'" :aria-hidden="decorative ? 'true' : undefined">
    <ThinkingOrb state="working" :size="size <= 32 ? 20 : 64" :theme="theme" color="#679467" :aria-label="label" />
    <span v-if="!decorative">{{ label }}</span>
  </div>
</template>

<style scoped>
.orb-loader { display: flex; align-items: center; justify-content: center; gap: .6rem; color: inherit; }
.orb-loader :deep(canvas) { width: var(--orb-size) !important; height: var(--orb-size) !important; }
</style>
