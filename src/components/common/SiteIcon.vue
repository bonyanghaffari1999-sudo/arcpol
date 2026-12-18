<script setup>
defineProps({
  name: { type: String, required: true },
})
</script>

<template>
  <svg class="site-icon" :class="`site-icon-${name}`" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
    <path v-if="name === 'arrow-up-right'" d="M7 17 17 7M7 7h10v10" />
    <path v-else-if="name === 'arrow-left'" d="M19 12H5m0 0 7-7m-7 7 7 7" />
    <path v-else-if="name === 'arrow-right'" d="M5 12h14m0 0-7-7m7 7-7 7" />
    <path v-else-if="name === 'arrow-up'" d="M12 19V5m0 0-7 7m7-7 7 7" />
    <path v-else-if="name === 'arrow-down'" d="M12 5v14m0 0-7-7m7 7 7-7" />
    <path v-else-if="name === 'arrow-down-left'" d="M17 7 7 17m10 0H7V7" />
    <path v-else-if="name === 'search'" d="m20 20-4.3-4.3M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" />
    <path v-else-if="name === 'close'" d="m18 6-12 12M6 6l12 12" />
    <path v-else-if="name === 'chevron-down'" d="m6 9 6 6 6-6" />
    <path v-else-if="name === 'rotate-left'" d="M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5" />
    <path v-else-if="name === 'plus'" d="M12 5v14M5 12h14" />
    <path v-else-if="name === 'star'" class="site-icon-star-shape" d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9L12 2.8Z" />
  </svg>
</template>

<style scoped>
.site-icon { display: inline-block; width: 1em; height: 1em; flex: 0 0 auto; vertical-align: -0.14em; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.site-icon-star-shape { fill: currentColor; stroke: none; }
</style>
