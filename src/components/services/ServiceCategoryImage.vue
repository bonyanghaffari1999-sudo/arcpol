<script setup>
import { computed } from 'vue'
import '../../service-category-images.css'
import { categoryImagePath, serviceCategoryImages } from '../../service-category-images.js'

const props = defineProps({
  category: { type: String, required: true },
  locale: { type: String, default: 'fa' },
})

const image = computed(() => serviceCategoryImages[props.category])
const imageAlt = computed(() => image.value?.[props.locale === 'en' ? 'en' : 'fa'] || '')
const sourceSet = computed(() => [768, 1536].map((width) => `${categoryImagePath(props.category, width)} ${width}w`).join(', '))
</script>

<template>
  <figure v-if="image" class="service-category-image">
    <img
      :src="categoryImagePath(category, 768)"
      :srcset="sourceSet"
      sizes="(max-width: 760px) calc(100vw - 48px), (max-width: 1100px) 46vw, 520px"
      :alt="imageAlt"
      width="1536"
      height="1024"
      loading="lazy"
      decoding="async"
    >
    <figcaption>{{ (locale === 'en' ? image.captionEn : image.captionFa) || (locale === 'en' ? 'Concept image' : 'تصویر مفهومی') }}</figcaption>
  </figure>
</template>
