<script setup>
defineProps({
  currentPage: { type: String, required: true },
  locale: { type: String, default: 'fa' },
})

const items = [
  { key: 'home', path: '/', fa: 'خانه', en: 'Home', icon: 'home' },
  { key: 'services', path: '/services', fa: 'خدمات', en: 'Services', icon: 'services' },
  { key: 'projects', path: '/projects', fa: 'پروژه‌ها', en: 'Projects', icon: 'projects' },
  { key: 'articles', path: '/articles', fa: 'دانش', en: 'Knowledge', icon: 'articles' },
  { key: 'contact', path: '/contact', fa: 'تماس', en: 'Contact', icon: 'contact' },
]

function isActive(item, currentPage) {
  return currentPage === item.key || (item.key === 'services' && currentPage === 'building')
}
</script>

<template>
  <nav class="mobile-bottom-nav" :dir="locale === 'en' ? 'ltr' : 'rtl'" :aria-label="locale === 'en' ? 'Primary navigation' : 'ناوبری اصلی'">
    <a
      v-for="item in items"
      :key="item.key"
      class="mobile-bottom-nav-link"
      :class="{ 'is-active': isActive(item, currentPage) }"
      :href="`#${item.path}`"
      :aria-current="isActive(item, currentPage) ? 'page' : undefined"
    >
      <span class="mobile-bottom-nav-icon" aria-hidden="true">
        <svg v-if="item.icon === 'home'" viewBox="0 0 24 24" fill="none"><path d="m3.5 10 8.5-7 8.5 7v10.5h-6v-6h-5v6h-6V10Z" /></svg>
        <svg v-else-if="item.icon === 'services'" viewBox="0 0 24 24" fill="none"><path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9L12 3Z" /><path d="m3.8 7.7 8.2 4.5 8.2-4.5M12 12.2V21" /></svg>
        <svg v-else-if="item.icon === 'projects'" viewBox="0 0 24 24" fill="none"><path d="M4 20.5V8l8-4.5 8 4.5v12.5M4 12h16M8 9v11.5m8-11.5v11.5M12 4v16.5" /></svg>
        <svg v-else-if="item.icon === 'articles'" viewBox="0 0 24 24" fill="none"><path d="M6 3.5h8l4 4v13H6v-17Z" /><path d="M14 3.8v4h4M9 12h6M9 15.5h6" /></svg>
        <svg v-else viewBox="0 0 24 24" fill="none"><path d="M4 5.5h16v11H11l-5 4v-4H4v-11Z" /><path d="M8 10h8M8 13h5" /></svg>
      </span>
      <span class="mobile-bottom-nav-label">{{ locale === 'en' ? item.en : item.fa }}</span>
    </a>
  </nav>
</template>
