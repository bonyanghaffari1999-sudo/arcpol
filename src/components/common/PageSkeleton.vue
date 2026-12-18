<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: { type: String, default: 'home' },
  locale: { type: String, default: 'fa' },
})

const isEnglish = computed(() => props.locale === 'en')
const statusText = computed(() => isEnglish.value ? 'Loading page content…' : 'در حال بارگذاری محتوای صفحه…')
</script>

<template>
  <section class="page-skeleton page-container" :class="`page-skeleton-${variant}`" :lang="locale" :dir="isEnglish ? 'ltr' : 'rtl'" role="status" aria-busy="true" :aria-label="statusText">
    <span class="sr-only">{{ statusText }}</span>
    <div class="skeleton-content" aria-hidden="true">
      <template v-if="variant === 'home'">
        <div class="skeleton-home-hero">
          <div class="skeleton-home-copy"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-heading sk-medium"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy sk-medium"></i><div class="sk-actions"><i class="sk-button"></i><i class="sk-button sk-button-light"></i></div></div>
          <i class="sk-block skeleton-home-image"></i>
        </div>
        <div class="skeleton-stats"><i v-for="item in 3" :key="item" class="sk-block"></i></div>
        <div class="sk-section-heading"><i class="sk-line sk-short"></i><i class="sk-line sk-heading sk-medium"></i></div>
        <div class="skeleton-cards skeleton-four-cards"><i v-for="item in 4" :key="item" class="sk-block"></i></div>
      </template>

      <template v-else-if="variant === 'projects' || variant === 'articles'">
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-heading sk-medium"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy sk-medium"></i></div>
        <i class="sk-block skeleton-search"></i>
        <div v-if="variant === 'projects'" class="skeleton-filters"><i v-for="item in 5" :key="item" class="sk-block"></i></div>
        <div class="skeleton-cards skeleton-three-cards"><div v-for="item in 6" :key="item" class="skeleton-card"><i class="sk-block skeleton-card-image"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-card-title"></i><i class="sk-line sk-short"></i></div></div>
      </template>

      <template v-else-if="variant === 'project-detail' || variant === 'article-detail'">
        <div class="skeleton-intro skeleton-detail-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-heading sk-medium"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-detail-feature"><i class="sk-block skeleton-detail-image"></i><div class="skeleton-detail-copy"><i class="sk-line sk-short"></i><i class="sk-line sk-card-title"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy sk-medium"></i></div></div>
        <div class="skeleton-detail-lines"><i v-for="item in 5" :key="item" class="sk-line sk-copy"></i></div>
      </template>

      <template v-else-if="variant === 'services'">
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-heading sk-medium"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-filters"><i v-for="item in 4" :key="item" class="sk-block"></i></div>
        <div class="skeleton-service-grid"><div v-for="item in 6" :key="item" class="skeleton-service-card"><i class="sk-line sk-short"></i><i class="sk-line sk-card-title"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy sk-medium"></i></div></div>
      </template>

      <template v-else-if="variant === 'service-detail'">
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-heading sk-medium"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-detail-feature"><i class="sk-block skeleton-detail-image"></i><div class="skeleton-detail-copy"><i class="sk-line sk-short"></i><i class="sk-line sk-card-title"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy sk-medium"></i><i class="sk-button"></i></div></div>
        <div class="skeleton-cards skeleton-three-cards"><i v-for="item in 3" :key="item" class="sk-block skeleton-card-image"></i></div>
      </template>

      <template v-else-if="variant === 'building'">
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-building"><i class="sk-block skeleton-model"></i><div class="skeleton-building-aside"><i class="sk-line sk-card-title"></i><i v-for="item in 5" :key="item" class="sk-block"></i></div></div>
      </template>

      <template v-else-if="variant === 'about'">
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-heading sk-medium"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-detail-feature"><i class="sk-block skeleton-detail-image"></i><div class="skeleton-detail-copy"><i class="sk-line sk-card-title"></i><i v-for="item in 5" :key="item" class="sk-line sk-copy"></i></div></div>
        <div class="sk-section-heading"><i class="sk-line sk-short"></i><i class="sk-line sk-heading sk-medium"></i></div>
        <div class="skeleton-cards skeleton-four-cards"><i v-for="item in 4" :key="item" class="sk-block skeleton-card-image"></i></div>
      </template>

      <template v-else-if="variant === 'contact' || variant === 'feedback'">
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-heading sk-medium"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-form-layout"><div class="skeleton-form-card"><i class="sk-line sk-card-title"></i><i v-for="item in 4" :key="item" class="sk-block skeleton-input"></i><i class="sk-block skeleton-textarea"></i><i class="sk-button"></i></div><div class="skeleton-form-aside"><i class="sk-line sk-card-title"></i><i v-for="item in 5" :key="item" class="sk-line sk-copy"></i></div></div>
      </template>

      <template v-else-if="variant === 'portal'">
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-stats"><i v-for="item in 4" :key="item" class="sk-block"></i></div>
        <div class="skeleton-service-grid"><div v-for="item in 4" :key="item" class="skeleton-service-card"><i class="sk-line sk-short"></i><i class="sk-line sk-card-title"></i><i class="sk-line sk-copy"></i><i class="sk-line sk-copy sk-medium"></i></div></div>
      </template>

      <template v-else>
        <div class="skeleton-intro"><i class="sk-line sk-short"></i><i class="sk-line sk-heading"></i><i class="sk-line sk-copy"></i></div>
        <div class="skeleton-admin-layout"><i class="sk-block skeleton-admin-nav"></i><div class="skeleton-admin-content"><i class="sk-block skeleton-admin-toolbar"></i><i v-for="item in 5" :key="item" class="sk-block skeleton-admin-row"></i></div></div>
      </template>
    </div>
  </section>
</template>

<style>
.page-skeleton { min-height: 62vh; padding-block: clamp(36px, 7vw, 92px); color: var(--brand-forest, #17392b); }
.skeleton-content { display: grid; gap: clamp(28px, 5vw, 64px); }
.sk-line, .sk-block { display: block; overflow: hidden; position: relative; background: linear-gradient(100deg, var(--surface-sage-soft) 20%, var(--surface-paper) 38%, var(--surface-sage-soft) 58%); background-size: 220% 100%; animation: page-skeleton-shimmer 1.6s ease-in-out infinite; }
.sk-line { width: 100%; height: 12px; }
.sk-heading { width: min(100%, 520px); height: clamp(25px, 4vw, 44px); margin-block: 4px 8px; }
.sk-card-title { width: 70%; height: 18px; margin-block: 14px 8px; }
.sk-copy { width: min(100%, 460px); height: 10px; margin-top: 10px; }
.sk-short { width: 110px; height: 9px; }
.sk-medium { width: 65%; }
.sk-button { width: 132px; height: 42px; background-color: var(--surface-sand-deep); }
.sk-button-light { background-color: var(--surface-soft); }
.skeleton-intro { display: grid; justify-items: start; gap: 8px; max-width: 680px; margin-inline: auto; text-align: start; }
.skeleton-intro > .sk-line { margin-inline: auto; }
.skeleton-intro > .sk-short { margin-bottom: 8px; }
.skeleton-home-hero, .skeleton-detail-feature, .skeleton-building, .skeleton-form-layout { display: grid; grid-template-columns: 1fr 1fr; align-items: center; gap: clamp(24px, 5vw, 72px); }
.skeleton-home-copy, .skeleton-detail-copy { display: grid; justify-items: start; align-content: center; }
.skeleton-home-copy .sk-heading { margin-block: 5px; }
.skeleton-home-image { min-height: clamp(250px, 36vw, 460px); }
.sk-actions { display: flex; gap: 12px; margin-top: 24px; }
.skeleton-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; background: var(--border-subtle); border: 1px solid var(--border-subtle); }
.skeleton-stats > .sk-block { min-height: 100px; }
.sk-section-heading { display: grid; justify-items: start; gap: 14px; }
.skeleton-cards { display: grid; gap: 18px; }
.skeleton-four-cards { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.skeleton-three-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.skeleton-card-image { min-height: 180px; }
.skeleton-search { height: 48px; max-width: 460px; margin-inline-start: auto; }
.skeleton-filters { display: flex; flex-wrap: wrap; gap: 9px; }
.skeleton-filters > .sk-block { width: 92px; height: 38px; }
.skeleton-card { display: grid; align-content: start; }
.skeleton-card .sk-line { margin-top: 12px; }
.skeleton-detail-intro { margin-inline: 0; }
.skeleton-detail-image { min-height: clamp(260px, 40vw, 500px); }
.skeleton-detail-copy { gap: 8px; }
.skeleton-detail-lines { display: grid; gap: 12px; max-width: 760px; }
.skeleton-detail-lines .sk-line:nth-child(2n) { width: 92%; }
.skeleton-service-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.skeleton-service-card { display: grid; align-content: start; min-height: 160px; padding: 22px; border: 1px solid var(--border-subtle); }
.skeleton-service-card > .sk-line { margin-top: 12px; }
.skeleton-model { min-height: clamp(330px, 44vw, 560px); }
.skeleton-building-aside { display: grid; align-content: start; gap: 12px; }
.skeleton-building-aside > .sk-block { height: 48px; }
.skeleton-form-card, .skeleton-form-aside { display: grid; align-content: start; justify-items: start; gap: 12px; padding: clamp(20px, 4vw, 40px); border: 1px solid var(--border-subtle); }
.skeleton-input { width: 100%; height: 48px; }
.skeleton-textarea { width: 100%; height: 112px; }
.skeleton-admin-layout { display: grid; grid-template-columns: minmax(160px, 240px) 1fr; gap: 20px; }
.skeleton-admin-nav { min-height: 420px; }
.skeleton-admin-content { display: grid; align-content: start; gap: 12px; }
.skeleton-admin-toolbar { height: 64px; }
.skeleton-admin-row { height: 72px; }
@keyframes page-skeleton-shimmer { to { background-position-x: -220%; } }
@media (max-width: 760px) {
  .page-skeleton { min-height: 56vh; }
  .skeleton-home-hero, .skeleton-detail-feature, .skeleton-building, .skeleton-form-layout { grid-template-columns: 1fr; }
  .skeleton-home-image { grid-row: 1; min-height: 220px; }
  .skeleton-four-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .skeleton-three-cards, .skeleton-service-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .skeleton-detail-image { min-height: 230px; }
  .skeleton-building-aside { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .skeleton-building-aside > .sk-card-title { grid-column: 1 / -1; }
  .skeleton-admin-layout { grid-template-columns: 1fr; }
  .skeleton-admin-nav { min-height: 56px; }
}
@media (max-width: 480px) {
  .skeleton-home-hero { gap: 18px; }
  .skeleton-stats { grid-template-columns: 1fr; }
  .skeleton-stats > .sk-block { min-height: 64px; }
  .skeleton-three-cards, .skeleton-service-grid { grid-template-columns: 1fr; }
  .skeleton-card-image { min-height: 190px; }
  .skeleton-filters > .sk-block { width: 76px; }
}
@media (prefers-reduced-motion: reduce) {
  .sk-line, .sk-block { animation: none; background: var(--surface-sage-soft); }
}
</style>
