<script setup>
import { computed } from 'vue'
import { sanitizeRichHtml } from '../../rich-content.js'
import { articleSections } from '../../article-reading.js'
import '../../styles/rich-content.css'

const props = defineProps({ html: { type: String, required: true } })
const content = computed(() => articleSections(sanitizeRichHtml(props.html)))
</script>

<template>
  <nav v-if="content.sections.length" class="article-toc" aria-label="فهرست مطالب">
    <h2>فهرست مطالب</h2>
    <ol>
      <li v-for="section in content.sections" :key="section.id">
        <a :href="`#${section.id}`">{{ section.label }}</a>
      </li>
    </ol>
  </nav>
  <div class="rich-content" v-html="content.html"></div>
</template>

<style scoped>
.article-toc { margin-block: var(--space-6); padding: var(--space-5); border: 1px solid var(--border-subtle); border-radius: .75rem; background: #f4f8f6; }
.article-toc h2 { font-size: 1.15rem; font-weight: 700; margin-block-end: .5rem; }
.article-toc ol { list-style: decimal; padding-inline-start: 1.6rem; }
.article-toc li { padding-block: .2rem; }
.article-toc a { color: #275b45; text-decoration: underline; text-underline-offset: .2em; }
.rich-content :deep(h2[id]) { scroll-margin-top: 6rem; }
</style>
