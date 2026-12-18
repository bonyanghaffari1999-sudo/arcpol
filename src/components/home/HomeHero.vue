<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import Eyebrow from '../common/Eyebrow.vue'
import ButtonLink from '../common/ButtonLink.vue'
import { localizeDigits } from '../../i18n/numbers.js'
import { projectTerm } from '../../i18n/projects-en.js'
import { localizedPath } from '../../locale-paths.js'

const props = defineProps({
  company: { type: Object, required: true },
  image: { type: String, default: '/images/hero-building.jpg' },
  imageAlt: { type: String, default: 'تصویر مفهومی معماری و ساخت؛ نمونهٔ پروژهٔ شرکت نیست.' },
  imageCaption: { type: String, default: 'تصویر مفهومی' },
  projects: { type: Array, default: () => [] },
  projectCover: { type: Function, default: () => null },
  locale: { type: String, default: 'fa' },
})

const emit = defineEmits(['request-consultation', 'open-project'])
const activeIndex = ref(0)
const playbackOverride = ref(null)
const hovered = ref(false)
const focused = ref(false)
const announcement = ref('')
const failedProjectIds = ref([])
const slides = computed(() => props.projects.filter((project) => props.projectCover(project) && !failedProjectIds.value.includes(String(project.id))))
const activeProject = computed(() => slides.value[activeIndex.value] || null)
const paused = computed(() => Boolean(playbackOverride.value) || hovered.value || focused.value)
let slideTimer

watch(() => slides.value.map((project) => project.id).join(','), () => {
  activeIndex.value = slides.value.length ? activeIndex.value % slides.value.length : 0
})

function announceCurrentSlide() {
  if (!activeProject.value) return
  const position = `${localizeDigits(activeIndex.value + 1, props.locale)} / ${localizeDigits(slides.value.length, props.locale)}`
  announcement.value = props.locale === 'en'
    ? `Project ${position}: ${projectCaption(activeProject.value)}`
    : `پروژهٔ ${position}: ${projectCaption(activeProject.value)}`
}

function moveSlide(step, announce = false) {
  if (slides.value.length < 2) return
  activeIndex.value = (activeIndex.value + step + slides.value.length) % slides.value.length
  if (announce) announceCurrentSlide()
  else announcement.value = ''
}

function selectSlide(index) {
  activeIndex.value = index
  announceCurrentSlide()
}

function projectImageAlt(project) {
  const use = projectTerm(project.usage, props.locale)
  const area = projectTerm(project.address, props.locale)
  return props.locale === 'en'
    ? `${use || 'Building'} project exterior${area ? ` in ${area}` : ''}`
    : `نمای پروژهٔ ${use || 'ساختمانی'}${area ? ` در ${area}` : ''}`
}

function projectCaption(project) {
  const use = projectTerm(project.usage, props.locale)
  const area = projectTerm(project.address, props.locale)
  return [use, area].filter(Boolean).join(props.locale === 'en' ? ' · ' : '، ')
    || (props.locale === 'en' ? 'Company project' : 'پروژهٔ شرکت')
}

function slideNumber(value) {
  return localizeDigits(String(value).padStart(2, '0'), props.locale)
}

function projectLinkLabel(project) {
  const number = localizeDigits(project.code || project.id, props.locale)
  return props.locale === 'en'
    ? `View details for project ${number}: ${projectCaption(project)}. ${projectImageAlt(project)}`
    : `مشاهدهٔ جزئیات پروژهٔ ${number}: ${projectCaption(project)}؛ ${projectImageAlt(project)}`
}

function onFocusout(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) focused.value = false
}

function togglePlayback() {
  playbackOverride.value = !paused.value
}

function openProject(event, project) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  emit('open-project', project, event)
}

function handleImageError(project, event) {
  const id = String(project.id)
  if (!failedProjectIds.value.includes(id)) failedProjectIds.value = [...failedProjectIds.value, id]
  if (event.currentTarget) event.currentTarget.hidden = true
}

onMounted(() => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) playbackOverride.value = true
  slideTimer = window.setInterval(() => {
    if (!paused.value && document.visibilityState === 'visible') moveSlide(1)
  }, 6000)
})

onUnmounted(() => window.clearInterval(slideTimer))
</script>

<template>
  <section class="hero page-container" aria-labelledby="home-hero-title">
    <div class="hero-copy">
      <Eyebrow line>{{ locale === 'en' ? 'ENGINEERING & CONSTRUCTION / ARCPOL' : 'مهندسی و ساخت ساختمان / ARCPOL' }}</Eyebrow>
      <h1 id="home-hero-title"><template v-if="locale === 'en'">From the ground<br><em>to delivery.</em></template><template v-else>از زمین،<br><em>تا تحویل.</em></template></h1>
      <p class="hero-lede" :lang="locale" dir="auto">{{ localizeDigits(locale === 'en' && company.positioning === 'از نقشه و آزمایش تا نظارت و اجرا؛ متناسب با نیاز پروژه.' ? 'From drawings and testing to supervision and construction, tailored to your project.' : company.positioning, locale) }}</p>
      <div class="hero-actions">
        <button class="button button-dark" type="button" @click="emit('request-consultation')">{{ locale === 'en' ? 'Request a consultation' : 'درخواست مشاوره' }} <span aria-hidden="true"><SiteIcon name="arrow-up-right" /></span></button>
        <ButtonLink href="/contact" variant="outline" icon="arrow-up-right">{{ locale === 'en' ? 'Contact us' : 'تماس با ما' }}</ButtonLink>
        <a class="text-link" href="/services">{{ locale === 'en' ? 'Find a service' : 'پیدا کردن خدمت' }} <span aria-hidden="true"><SiteIcon :name="locale === 'en' ? 'arrow-right' : 'arrow-left'" /></span></a>
      </div>
      <div class="hero-proof"><span class="proof-dot"></span><span>{{ locale === 'en' ? 'One service or several coordinated stages.' : 'یک خدمت مشخص یا چند مرحلهٔ هماهنگ.' }}</span></div>
    </div>
    <div class="hero-visual">
      <div class="hero-grid-mark" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      <div class="hero-carousel" :role="slides.length > 1 ? 'region' : undefined" :aria-roledescription="slides.length > 1 ? 'carousel' : undefined" :aria-label="slides.length > 1 ? (locale === 'en' ? 'Company project slideshow' : 'اسلاید پروژه‌های شرکت') : undefined" @pointerenter="hovered = true" @pointerleave="hovered = false" @focusin="focused = true" @focusout="onFocusout">
        <figure class="hero-photo" :role="slides.length > 1 ? 'group' : undefined" :aria-roledescription="slides.length > 1 ? 'slide' : undefined" :aria-label="slides.length > 1 ? (locale === 'en' ? `Project ${localizeDigits(activeIndex + 1, locale)} of ${localizeDigits(slides.length, locale)}` : `پروژهٔ ${localizeDigits(activeIndex + 1, locale)} از ${localizeDigits(slides.length, locale)}`) : undefined">
          <Transition name="hero-fade" mode="out-in">
            <a
              v-if="activeProject"
              :key="activeProject.id"
              class="hero-project-link"
              :href="localizedPath(`/projects/${activeProject.id}`, locale)"
              :aria-label="projectLinkLabel(activeProject)"
              @click="openProject($event, activeProject)"
            >
              <img :src="projectCover(activeProject)" :alt="projectImageAlt(activeProject)" fetchpriority="high" @error="handleImageError(activeProject, $event)">
              <span class="hero-project-shade" aria-hidden="true"></span>
              <span class="hero-project-count" aria-hidden="true"><b>{{ slideNumber(activeIndex + 1) }}</b><i>/</i><span>{{ slideNumber(slides.length) }}</span></span>
              <span class="hero-project-caption" dir="auto">
                <strong>{{ projectCaption(activeProject) }}</strong>
                <span v-if="activeProject.type || activeProject.services?.length" class="hero-project-service">{{ locale === 'en' ? 'Recorded service: ' : 'خدمت ثبت‌شده: ' }}{{ projectTerm(activeProject.type || activeProject.services?.[0], locale) }}</span>
                <span class="hero-project-detail">{{ locale === 'en' ? 'View project details' : 'مشاهدهٔ جزئیات پروژه' }} <SiteIcon name="arrow-up-right" /></span>
              </span>
            </a>
            <img v-else key="hero-fallback" :src="image || '/images/hero-building.jpg'" :alt="localizeDigits(locale === 'en' && imageAlt === 'عکس واقعی از نمای بیرونی یکی از پروژه‌های ثبت‌شدهٔ شرکت.' ? 'Exterior photograph of a project recorded by the company.' : imageAlt, locale)" :lang="locale === 'en' && imageAlt === 'عکس واقعی از نمای بیرونی یکی از پروژه‌های ثبت‌شدهٔ شرکت.' ? 'en' : 'fa'" fetchpriority="high" @error="$event.currentTarget.hidden = true">
          </Transition>
          <div class="hero-crane" aria-hidden="true">
            <svg viewBox="0 0 100 90" fill="none">
              <path class="hero-crane-mast" d="M44 21v49m-9 1h18m-14-1 5-49 5 49m-8-16h9m-8-16h7" />
              <g>
                <path d="M44 21H94M44 21 27 10H12M12 10H94M27 10l5 11m7-11 4 11m11-11-1 11m12-11-3 11m14-11-4 11m14-11-5 11m23-11v11M12 10v11h32" />
              </g>
              <g class="hero-crane-hoist">
                <path class="hero-crane-cable" d="M77 15v34" />
                <path class="hero-crane-hook" d="M73 49h8l-1 7c-1 4-6 4-7 0l-1-3" />
              </g>
            </svg>
          </div>
          <figcaption v-if="!activeProject"><span :lang="locale === 'en' && imageCaption === 'یک نمونه از پروژه‌های شرکت' ? 'en' : 'fa'" dir="auto">{{ localizeDigits(locale === 'en' && imageCaption === 'یک نمونه از پروژه‌های شرکت' ? 'A project from the company archive' : imageCaption, locale) }}</span><strong dir="ltr">ENGINEERING &amp; CONSTRUCTION</strong></figcaption>
        </figure>
        <div v-if="slides.length > 1" class="hero-carousel-controls" role="group" :aria-label="locale === 'en' ? 'Project slideshow controls' : 'کنترل اسلاید پروژه‌ها'">
          <button type="button" :aria-label="locale === 'en' ? 'Previous project' : 'پروژهٔ قبلی'" @click="moveSlide(-1, true)"><SiteIcon :name="locale === 'en' ? 'arrow-left' : 'arrow-right'" /></button>
          <div class="hero-carousel-dots" role="group" :aria-label="locale === 'en' ? 'Choose a project' : 'انتخاب پروژه'">
            <button v-for="(project, index) in slides" :key="project.id" type="button" :class="{ 'is-active': index === activeIndex }" :aria-label="locale === 'en' ? `Show project ${localizeDigits(index + 1, locale)}: ${projectCaption(project)}` : `نمایش پروژهٔ ${localizeDigits(index + 1, locale)}: ${projectCaption(project)}`" :aria-current="index === activeIndex ? 'true' : undefined" @click="selectSlide(index)"></button>
          </div>
          <button type="button" :aria-label="locale === 'en' ? 'Next project' : 'پروژهٔ بعدی'" @click="moveSlide(1, true)"><SiteIcon :name="locale === 'en' ? 'arrow-right' : 'arrow-left'" /></button>
          <button class="hero-carousel-toggle" type="button" :aria-label="paused ? (locale === 'en' ? 'Play slideshow' : 'ادامهٔ نمایش اسلایدی') : (locale === 'en' ? 'Pause slideshow' : 'توقف نمایش اسلایدی')" @click="togglePlayback">{{ paused ? '▶' : 'Ⅱ' }}</button>
        </div>
        <span class="sr-only" aria-live="polite" aria-atomic="true">{{ announcement }}</span>
      </div>
      <div class="hero-index"><span>ENGINEERING</span><b>ARCPOL</b></div>
    </div>
  </section>
</template>
