<script setup>
import { computed } from 'vue'
import { sanitizeRichHtml } from '../../rich-content.js'
import '../../styles/rich-content.css'
const props = defineProps({ html: { type: String, required: true } })
const content = computed(() => sanitizeRichHtml(props.html))
</script>
<template>
  <div class="rich-content" v-html="content"></div>
</template>
