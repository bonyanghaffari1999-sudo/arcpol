<script setup>
import { computed, ref, watch } from 'vue'
import PageIntro from '../patterns/PageIntro.vue'
import FeaturedProjects from '../patterns/FeaturedProjects.vue'
import { projectDateLabel, projectTerm, projectTextLanguage, projectTitleLabel } from '../../i18n/projects-en.js'

const props = defineProps({
  projects: { type: Array, required: true },
  featuredProjectIds: { type: Array, default: () => [] },
  locale: { type: String, default: 'fa' },
  projectStatus: { type: Function, required: true },
  statusClass: { type: Function, required: true },
  projectCategory: { type: Function, required: true },
  projectTitle: { type: Function, required: true },
  projectCover: { type: Function, required: true },
  displayNumber: { type: Function, required: true },
  fallbackImage: { type: Function, required: true },
})

const sourceFilter = ref('featured')
const statusFilter = ref('all')
const buildingTypeFilter = ref('all')
const usageFilter = ref('all')
const locationFilter = ref('all')
const serviceFilter = ref('all')
const search = ref('')
const areaFrom = ref('')
const areaTo = ref('')
const yearFrom = ref('')
const yearTo = ref('')
const selectedProject = ref(null)
const galleryIndex = ref(0)
const page = ref(1)
const pageSize = 6

const fa = computed(() => props.locale !== 'en')
const sourceOptions = computed(() => [
  { value: 'featured', label: fa.value ? 'نمونه‌کارهای منتخب' : 'Featured projects' },
  { value: 'company', label: fa.value ? 'آرشیو پروژه‌های شرکت' : 'Company archive' },
  { value: 'reports', label: fa.value ? 'گزارش‌های کارگاهی' : 'Site reports' },
])

function isCompanyProject(project) {
  return !project.source || project.source === 'manual'
}

function sourceMatches(project, source) {
  if (source === 'company') return isCompanyProject(project)
  if (source === 'reports') return !isCompanyProject(project)
  return false
}

function buildingType(project) {
  return project.verifiedBuildingType || ''
}

function buildingUse(project) {
  if (project.verifiedUse) return project.verifiedUse
  if (isCompanyProject(project)) return project.usage || ''
  return ''
}

function recordedServices(project) {
  if (Array.isArray(project.verifiedServices) && project.verifiedServices.length) return project.verifiedServices
  if (isCompanyProject(project) && project.type) return [project.type]
  return []
}

function projectArea(project) {
  const value = Number(project.grossFloorArea ?? project.area ?? project.buildingArea)
  return Number.isFinite(value) && value > 0 ? value : null
}

function projectStartYear(project) {
  const value = project.startDate || project.planningStart || project.planning?.start
  const match = String(value || '').match(/(?:19|20)\d{2}/u)
  return match ? Number(match[0]) : null
}

function projectEndYear(project) {
  const value = project.completionDate || project.planningEnd || project.planning?.end
  const match = String(value || '').match(/(?:19|20)\d{2}/u)
  return match ? Number(match[0]) : null
}

const featuredProjects = computed(() => {
  const companyProjects = props.projects.filter(isCompanyProject)
  const selectedIds = props.featuredProjectIds.map(Number)
  const selected = companyProjects.filter((project) => selectedIds.includes(Number(project.id)))
  return selected.length ? selected : companyProjects.slice(0, 3)
})
const sourceProjects = computed(() => sourceFilter.value === 'featured'
  ? featuredProjects.value
  : props.projects.filter((project) => sourceMatches(project, sourceFilter.value)))
const sourceCounts = computed(() => Object.fromEntries(sourceOptions.value.map((option) => [
  option.value,
  option.value === 'featured'
    ? featuredProjects.value.length
    : props.projects.filter((project) => sourceMatches(project, option.value)).length,
])))
const buildingTypeOptions = computed(() => [...new Set(sourceProjects.value.map(buildingType).filter(Boolean))].sort())
const buildingUseOptions = computed(() => [...new Set(sourceProjects.value.map(buildingUse).filter(Boolean))].sort())
const locationOptions = computed(() => [...new Set(sourceProjects.value.map((project) => project.address).filter(Boolean))].sort())
const serviceOptions = computed(() => [...new Set(sourceProjects.value.flatMap(recordedServices))].sort())
const hasAreaData = computed(() => sourceProjects.value.some((project) => projectArea(project) !== null))
const hasScheduleData = computed(() => sourceProjects.value.some((project) => projectStartYear(project) || projectEndYear(project)))

function normalized(value) {
  return String(value || '').toLocaleLowerCase('fa').replace(/[ي]/gu, 'ی').replace(/[ك]/gu, 'ک').trim()
}

const filteredProjects = computed(() => sourceProjects.value.filter((project) => {
  if (statusFilter.value !== 'all' && project.status !== statusFilter.value) return false
  if (buildingTypeFilter.value !== 'all' && buildingType(project) !== buildingTypeFilter.value) return false
  if (usageFilter.value !== 'all' && buildingUse(project) !== usageFilter.value) return false
  if (locationFilter.value !== 'all' && project.address !== locationFilter.value) return false
  if (serviceFilter.value !== 'all' && !recordedServices(project).includes(serviceFilter.value)) return false

  const area = projectArea(project)
  if (areaFrom.value && (area === null || area < Number(areaFrom.value))) return false
  if (areaTo.value && (area === null || area > Number(areaTo.value))) return false
  const start = projectStartYear(project)
  const end = projectEndYear(project)
  if (yearFrom.value && (!start && !end || (end || start) < Number(yearFrom.value))) return false
  if (yearTo.value && (!start && !end || (start || end) > Number(yearTo.value))) return false

  const needle = normalized(search.value)
  if (!needle) return true
  const timelineText = (project.timeline || []).flatMap((entry) => [entry.title, entry.summary, entry.focus]).join(' ')
  const searchable = [project.publicTitle, project.title, project.name, project.code, project.address, buildingType(project), buildingUse(project), ...recordedServices(project), timelineText]
  return normalized(searchable.join(' ')).includes(needle)
}))

const pageCount = computed(() => Math.max(1, Math.ceil(filteredProjects.value.length / pageSize)))
const visibleProjects = computed(() => sourceFilter.value === 'featured'
  ? filteredProjects.value
  : filteredProjects.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const activeFilterCount = computed(() => [
  statusFilter.value !== 'all', buildingTypeFilter.value !== 'all', usageFilter.value !== 'all', locationFilter.value !== 'all', serviceFilter.value !== 'all',
  Boolean(search.value), Boolean(areaFrom.value || areaTo.value), Boolean(yearFrom.value || yearTo.value),
].filter(Boolean).length)

function clearFilters() {
  sourceFilter.value = 'featured'
  statusFilter.value = 'all'
  buildingTypeFilter.value = 'all'
  usageFilter.value = 'all'
  locationFilter.value = 'all'
  serviceFilter.value = 'all'
  search.value = ''
  areaFrom.value = ''
  areaTo.value = ''
  yearFrom.value = ''
  yearTo.value = ''
  page.value = 1
}

function chooseSource(value) {
  sourceFilter.value = value
  statusFilter.value = 'all'
  buildingTypeFilter.value = 'all'
  usageFilter.value = 'all'
  locationFilter.value = 'all'
  serviceFilter.value = 'all'
  areaFrom.value = ''
  areaTo.value = ''
  yearFrom.value = ''
  yearTo.value = ''
  page.value = 1
  selectedProject.value = null
}

watch([sourceFilter, statusFilter, buildingTypeFilter, usageFilter, locationFilter, serviceFilter, search, areaFrom, areaTo, yearFrom, yearTo], () => {
  page.value = 1
})

watch(pageCount, (count) => {
  if (page.value > count) page.value = count
})

function safeTitle(project) {
  const title = project.publicTitle || project.approvedTitle || project.title || project.name
  if (title) return title
  if (project.code) return `${fa.value ? 'رکورد' : 'Record'} ${project.code}`
  return projectTitleLabel(project, props.locale, props.projectTitle)
}

function serviceLabel(project) {
  return recordedServices(project).join(fa.value ? '، ' : ', ')
}

function statusLabel(project) {
  if (project.status === 'history') return fa.value ? 'گزارش تصویری' : 'Photo record'
  if (!fa.value) return project.status === 'in-progress' ? 'In progress' : 'Completed'
  return props.projectStatus(project.status)
}

const selectedImages = computed(() => {
  const images = selectedProject.value?.images || []
  if (images.length) return images
  return (selectedProject.value?.timeline || []).map((entry) => entry.image).filter(Boolean)
})
const selectedImage = computed(() => selectedImages.value[galleryIndex.value] || '')

watch(selectedProject, () => { galleryIndex.value = 0 })
watch(filteredProjects, (items) => {
  if (selectedProject.value && !items.some((project) => project.id === selectedProject.value.id && project.source === selectedProject.value.source)) {
    selectedProject.value = null
  }
})

function moveGallery(step) {
  if (!selectedImages.value.length) return
  galleryIndex.value = (galleryIndex.value + step + selectedImages.value.length) % selectedImages.value.length
}

function publicTeam(project) {
  return Array.isArray(project.publicTeam) ? project.publicTeam : []
}

function publicDocuments(project) {
  return Array.isArray(project.publicDocuments) ? project.publicDocuments : []
}

function publicTeamLabel(member) {
  return typeof member === 'string' ? member : member.role || member.name || ''
}
</script>

<template>
  <div class="projects-preview-page">
    <p class="preview-banner page-container" role="status">{{ fa ? 'پیش‌نمایش محلی · برای بازبینی ساختار پروژه‌ها' : 'LOCAL PREVIEW · PROJECT SECTION REVIEW' }}</p>
    <PageIntro title-id="projects-preview-title">
      <template #eyebrow>{{ fa ? 'پیش‌نمایش ساختار پیشنهادی' : 'PROPOSED PROJECTS PREVIEW' }}</template>
      <template #title><template v-if="fa">پروژه‌ها،<br><em>روشن و مستند.</em></template><template v-else>Projects,<br><em>clear and documented.</em></template></template>
      <template #description>{{ fa ? 'ابتدا چند نمونهٔ منتخب را ببین. آرشیو پروژه‌ها و گزارش‌های کارگاهی جداگانه در دسترس‌اند.' : 'Start with selected work. Browse the company archive and site reports separately.' }}</template>
      <template #meta>{{ fa ? `${displayNumber(filteredProjects.length)} مورد در این بخش` : `${displayNumber(filteredProjects.length)} items in this section` }}</template>
    </PageIntro>

    <section v-if="!selectedProject" class="page-container projects-preview-body" :aria-label="fa ? 'فیلتر پروژه‌ها' : 'Project filters'">
      <div class="preview-source-row">
        <div class="preview-source-tabs" role="group" :aria-label="fa ? 'نوع رکورد' : 'Record source'">
          <button v-for="option in sourceOptions" :key="option.value" type="button" :aria-pressed="sourceFilter === option.value" @click="chooseSource(option.value)">
            {{ option.label }} <small>{{ displayNumber(sourceCounts[option.value]) }}</small>
          </button>
        </div>
        <button class="preview-clear" type="button" :disabled="!activeFilterCount && sourceFilter === 'featured'" @click="clearFilters">
          {{ fa ? 'پاک‌کردن فیلترها' : 'Clear filters' }}
        </button>
      </div>

      <div class="preview-filter-grid">
        <label class="preview-field">
          <span>{{ fa ? 'نوع ساختمان' : 'Building type' }}</span>
          <select v-model="buildingTypeFilter" :disabled="!buildingTypeOptions.length">
            <option value="all">{{ buildingTypeOptions.length ? (fa ? 'همهٔ انواع' : 'All types') : (fa ? 'با دادهٔ تأییدشده فعال می‌شود' : 'Available after verification') }}</option>
            <option v-for="option in buildingTypeOptions" :key="option" :value="option">{{ projectTerm(option, locale) }}</option>
          </select>
        </label>
        <label class="preview-field">
          <span>{{ fa ? 'کاربری ثبت‌شده' : 'Recorded use' }}</span>
          <select v-model="usageFilter">
            <option value="all">{{ fa ? 'همهٔ موارد' : 'All' }}</option>
            <option v-for="option in buildingUseOptions" :key="option" :value="option">{{ projectTerm(option, locale) }}</option>
          </select>
        </label>
        <label class="preview-field">
          <span>{{ fa ? 'موقعیت کلی' : 'General location' }}</span>
          <select v-model="locationFilter">
            <option value="all">{{ fa ? 'همهٔ موقعیت‌ها' : 'All locations' }}</option>
            <option v-for="option in locationOptions" :key="option" :value="option">{{ projectTerm(option, locale) }}</option>
          </select>
        </label>
        <label class="preview-field">
          <span>{{ fa ? 'خدمت ثبت‌شده' : 'Recorded service' }}</span>
          <select v-model="serviceFilter">
            <option value="all">{{ fa ? 'همهٔ خدمات' : 'All services' }}</option>
            <option v-for="option in serviceOptions" :key="option" :value="option">{{ projectTerm(option, locale) }}</option>
          </select>
        </label>
        <label class="preview-field">
          <span>{{ fa ? 'وضعیت اجرا' : 'Project status' }}</span>
          <select v-model="statusFilter">
            <option value="all">{{ fa ? 'همهٔ وضعیت‌ها' : 'All statuses' }}</option>
            <option value="in-progress">{{ fa ? 'در حال اجرا' : 'In progress' }}</option>
            <option value="completed">{{ fa ? 'تکمیل‌شده' : 'Completed' }}</option>
            <option value="history">{{ fa ? 'گزارش تصویری' : 'Photo record' }}</option>
          </select>
        </label>
        <label class="preview-search preview-field">
          <span>{{ fa ? 'جست‌وجو در عنوان و موقعیت' : 'Search title and location' }}</span>
          <input v-model="search" type="search" :placeholder="fa ? 'عنوان، شهر یا خدمت' : 'Title, location or service'">
        </label>
      </div>

      <details class="preview-advanced-filters">
        <summary>{{ fa ? 'فیلترهای تکمیلی · متراژ و بازهٔ زمانی' : 'More filters · area and schedule' }}</summary>
        <div class="preview-advanced-grid">
          <label class="preview-field" :class="{ 'field-unavailable': !hasAreaData }">
            <span>{{ fa ? 'حداقل متراژ (مترمربع)' : 'Minimum area (m²)' }}</span>
            <input v-model="areaFrom" type="number" min="0" :disabled="!hasAreaData" :placeholder="hasAreaData ? (fa ? 'مثلاً ۱۰۰۰' : 'e.g. 1000') : (fa ? 'با دادهٔ تأییدشده فعال می‌شود' : 'Available after verification')">
          </label>
          <label class="preview-field" :class="{ 'field-unavailable': !hasAreaData }">
            <span>{{ fa ? 'حداکثر متراژ (مترمربع)' : 'Maximum area (m²)' }}</span>
            <input v-model="areaTo" type="number" min="0" :disabled="!hasAreaData" :placeholder="hasAreaData ? (fa ? 'مثلاً ۵۰۰۰' : 'e.g. 5000') : (fa ? 'با دادهٔ تأییدشده فعال می‌شود' : 'Available after verification')">
          </label>
          <label class="preview-field" :class="{ 'field-unavailable': !hasScheduleData }">
            <span>{{ fa ? 'از سال ثبت‌شده' : 'From recorded year' }}</span>
            <input v-model="yearFrom" type="number" min="1900" max="2100" :disabled="!hasScheduleData" :placeholder="hasScheduleData ? '1400' : (fa ? 'هنوز ثبت نشده' : 'Not recorded yet')">
          </label>
          <label class="preview-field" :class="{ 'field-unavailable': !hasScheduleData }">
            <span>{{ fa ? 'تا سال ثبت‌شده' : 'To recorded year' }}</span>
            <input v-model="yearTo" type="number" min="1900" max="2100" :disabled="!hasScheduleData" :placeholder="hasScheduleData ? '1405' : (fa ? 'هنوز ثبت نشده' : 'Not recorded yet')">
          </label>
        </div>
        <p>{{ fa ? 'بازهٔ زمانی بر پایهٔ تاریخ پروژه خواهد بود؛ تاریخ گزارش‌های کارگاهی به‌عنوان زمان اجرای پروژه استفاده نمی‌شود.' : 'The range uses project dates. Site-report dates are not treated as project duration.' }}</p>
      </details>

      <div class="preview-results-heading" aria-live="polite">
        <p>{{ fa ? 'نتایج' : 'Results' }} <strong>{{ displayNumber(filteredProjects.length) }}</strong></p>
        <p v-if="sourceFilter === 'reports'" class="preview-source-note">{{ fa ? 'گزارش‌های تصویری کارگاهی، جدا از نمونه‌کارهای شرکت نمایش داده می‌شوند.' : 'Site photo reports are shown separately from company portfolio records.' }}</p>
      </div>

      <FeaturedProjects
        v-if="sourceFilter === 'featured' && visibleProjects.length"
        :projects="visibleProjects"
        :project-status="projectStatus"
        :status-class="statusClass"
        :project-cover="projectCover"
        :locale="locale"
        @open-project="selectedProject = $event"
      />
      <div v-else-if="visibleProjects.length" class="preview-project-grid">
        <button v-for="project in visibleProjects" :key="`${project.source || 'company'}-${project.id}`" class="preview-project-card" type="button" @click="selectedProject = project">
          <span class="preview-card-image">
            <img v-if="projectCover(project)" :src="projectCover(project)" :alt="fa ? `تصویر ثبت‌شده برای ${projectTerm(safeTitle(project), locale)}` : `Recorded image for ${projectTerm(safeTitle(project), locale)}`" loading="lazy" @error="fallbackImage">
            <span class="preview-card-kind">{{ isCompanyProject(project) ? (fa ? 'نمونهٔ شرکت' : 'Company record') : (fa ? 'گزارش تصویری' : 'Photo archive') }}</span>
            <span class="preview-card-arrow" aria-hidden="true">↗</span>
          </span>
          <span class="preview-card-copy">
            <span class="preview-card-meta">
              <span><i :class="['status-dot', statusClass(project.status)]"></i>{{ statusLabel(project) }}</span>
              <span v-if="serviceLabel(project)">{{ projectTerm(serviceLabel(project), locale) }}</span>
            </span>
            <strong :lang="projectTextLanguage(safeTitle(project), locale)" dir="auto">{{ projectTerm(safeTitle(project), locale) }}</strong>
            <span class="preview-card-place" dir="auto">{{ [projectTerm(project.address, locale), projectTerm(buildingType(project), locale), projectTerm(buildingUse(project), locale)].filter(Boolean).join(' · ') }}</span>
            <span v-if="project.arcpolRole" class="preview-card-role">{{ fa ? 'نقش ارک‌پل' : 'ARCPOL role' }} · {{ projectTerm(project.arcpolRole, locale) }}</span>
          </span>
        </button>
      </div>
      <div v-else class="preview-empty">
        <h2>{{ fa ? 'رکوردی پیدا نشد' : 'No records found' }}</h2>
        <p>{{ fa ? 'فیلترها را تغییر بده یا پاک کن.' : 'Change or clear the filters.' }}</p>
      </div>

      <nav v-if="sourceFilter !== 'featured' && pageCount > 1" class="preview-pagination" :aria-label="fa ? 'صفحه‌بندی پروژه‌ها' : 'Project pagination'">
        <button type="button" :disabled="page <= 1" @click="page--">{{ fa ? 'قبلی' : 'Previous' }}</button>
        <span>{{ fa ? `صفحهٔ ${displayNumber(page)} از ${displayNumber(pageCount)}` : `Page ${page} of ${pageCount}` }}</span>
        <button type="button" :disabled="page >= pageCount" @click="page++">{{ fa ? 'بعدی' : 'Next' }}</button>
      </nav>

      <div v-if="sourceFilter === 'featured' && featuredProjects.length < sourceCounts.company" class="preview-archive-link">
        <span>{{ fa ? 'برای دیدن فهرست کامل، آرشیو پروژه‌های شرکت را باز کن.' : 'Open the company archive to browse every project.' }}</span>
        <button type="button" @click="chooseSource('company')">{{ fa ? 'رفتن به آرشیو' : 'Browse archive' }} ↗</button>
      </div>

      <aside class="preview-data-note">
        <span aria-hidden="true">i</span>
        <p>{{ fa ? 'متراژ و زمان اجرای پروژه در داده‌های فعلی ثبت نشده‌اند؛ فیلترهایشان تا ورود اطلاعات تأییدشده غیرفعال است. خدمت فقط از رکوردهای شرکت یا فیلد صریح تأییدشده خوانده می‌شود.' : 'Area and project schedule are not present in the current data. Those filters stay disabled until verified values are added. Services are shown only from company records or explicitly verified fields.' }}</p>
      </aside>
    </section>

    <article v-else class="page-container preview-detail">
      <div class="preview-detail-topline">
        <button class="preview-back" type="button" @click="selectedProject = null">{{ fa ? '→ بازگشت به پروژه‌ها' : '← Back to projects' }}</button>
        <span>{{ selectedProject.code || (isCompanyProject(selectedProject) ? (fa ? 'سابقهٔ شرکت' : 'Company record') : (fa ? 'آرشیو گزارش' : 'Report archive')) }}</span>
      </div>

      <header class="preview-detail-hero">
        <div class="preview-detail-copy">
          <p class="eyebrow">{{ isCompanyProject(selectedProject) ? (fa ? 'نمونه‌کار شرکت' : 'COMPANY PORTFOLIO') : (fa ? 'آرشیو گزارش تصویری' : 'PHOTO REPORT ARCHIVE') }}</p>
          <p class="preview-detail-status"><i :class="['status-dot', statusClass(selectedProject.status)]"></i>{{ statusLabel(selectedProject) }}</p>
          <h1 :lang="projectTextLanguage(safeTitle(selectedProject), locale)" dir="auto">{{ projectTerm(safeTitle(selectedProject), locale) }}</h1>
          <p v-if="selectedProject.description" class="preview-detail-description" :lang="projectTextLanguage(selectedProject.description, locale)" dir="auto">{{ projectTerm(selectedProject.description, locale) }}</p>
          <div class="preview-detail-tags">
            <span v-if="buildingType(selectedProject)">{{ projectTerm(buildingType(selectedProject), locale) }}</span>
            <span v-if="buildingUse(selectedProject)">{{ projectTerm(buildingUse(selectedProject), locale) }}</span>
            <span v-for="service in recordedServices(selectedProject)" :key="service">{{ projectTerm(service, locale) }}</span>
          </div>
        </div>
        <figure class="preview-detail-image">
          <img v-if="selectedImage" :src="selectedImage" :alt="fa ? `تصویر ثبت‌شده برای ${projectTerm(safeTitle(selectedProject), locale)}` : `Recorded image for ${projectTerm(safeTitle(selectedProject), locale)}`" @error="fallbackImage">
          <div v-else class="preview-image-empty">{{ fa ? 'تصویر مجاز پروژه ثبت نشده' : 'No approved project image recorded' }}</div>
          <figcaption>{{ fa ? 'تصویر ثبت‌شده در آرشیو شرکت' : 'Image from the company archive' }}</figcaption>
          <div v-if="selectedImages.length > 1" class="preview-gallery-controls">
            <button type="button" :aria-label="fa ? 'تصویر قبلی' : 'Previous image'" @click="moveGallery(-1)">{{ fa ? '→' : '←' }}</button>
            <span>{{ displayNumber(galleryIndex + 1) }} / {{ displayNumber(selectedImages.length) }}</span>
            <button type="button" :aria-label="fa ? 'تصویر بعدی' : 'Next image'" @click="moveGallery(1)">{{ fa ? '←' : '→' }}</button>
          </div>
        </figure>
      </header>

      <div class="preview-detail-columns">
        <section class="preview-detail-timeline">
          <p class="eyebrow">{{ fa ? 'اطلاعات ثبت‌شده' : 'RECORDED INFORMATION' }}</p>
          <h2>{{ fa ? 'مشخصات پروژه' : 'Project facts' }}</h2>
          <dl class="preview-facts-list">
            <div v-if="selectedProject.address"><dt>{{ fa ? 'موقعیت کلی' : 'General location' }}</dt><dd dir="auto">{{ projectTerm(selectedProject.address, locale) }}</dd></div>
            <div v-if="buildingType(selectedProject)"><dt>{{ fa ? 'نوع ساختمان' : 'Building type' }}</dt><dd dir="auto">{{ projectTerm(buildingType(selectedProject), locale) }}</dd></div>
            <div v-if="buildingUse(selectedProject)"><dt>{{ fa ? 'کاربری ثبت‌شده' : 'Recorded use' }}</dt><dd dir="auto">{{ projectTerm(buildingUse(selectedProject), locale) }}</dd></div>
            <div v-if="serviceLabel(selectedProject)"><dt>{{ fa ? 'خدمت ثبت‌شده' : 'Recorded service' }}</dt><dd dir="auto">{{ projectTerm(serviceLabel(selectedProject), locale) }}</dd></div>
            <div v-if="projectArea(selectedProject)"><dt>{{ fa ? 'زیربنا' : 'Gross floor area' }}</dt><dd>{{ displayNumber(projectArea(selectedProject)) }} {{ fa ? 'مترمربع' : 'm²' }}</dd></div>
            <div v-if="projectStartYear(selectedProject)"><dt>{{ fa ? 'شروع برنامه‌ریزی/اجرا' : 'Planning / start' }}</dt><dd>{{ displayNumber(projectStartYear(selectedProject)) }}</dd></div>
            <div v-if="projectEndYear(selectedProject)"><dt>{{ fa ? 'پایان ثبت‌شده' : 'Recorded completion' }}</dt><dd>{{ displayNumber(projectEndYear(selectedProject)) }}</dd></div>
            <div v-if="selectedProject.arcpolRole"><dt>{{ fa ? 'نقش ارک‌پل' : 'ARCPOL role' }}</dt><dd dir="auto">{{ projectTerm(selectedProject.arcpolRole, locale) }}</dd></div>
            <div v-if="selectedProject.publicClient"><dt>{{ fa ? 'کارفرما' : 'Client' }}</dt><dd>{{ selectedProject.publicClient }}</dd></div>
            <div v-if="selectedProject.publicProjectManager"><dt>{{ fa ? 'مدیر پروژه' : 'Project manager' }}</dt><dd>{{ selectedProject.publicProjectManager }}</dd></div>
            <div v-for="member in publicTeam(selectedProject)" :key="publicTeamLabel(member)"><dt>{{ fa ? 'عضو تیم' : 'Team member' }}</dt><dd>{{ publicTeamLabel(member) }}</dd></div>
            <div v-if="!selectedProject.address && !buildingType(selectedProject) && !buildingUse(selectedProject) && !serviceLabel(selectedProject)"><dt>{{ fa ? 'مشخصات' : 'Facts' }}</dt><dd>{{ fa ? 'اطلاعات تأییدشده‌ای برای نمایش ثبت نشده است.' : 'No verified facts are available for display.' }}</dd></div>
          </dl>
          <p class="preview-detail-proof">{{ fa ? 'هر فیلد فنی، نقش شرکت، نام یا سند فقط پس از تأیید و مجوز انتشار در این صفحه ظاهر می‌شود.' : 'Technical facts, company roles, names and documents appear only after verification and publication approval.' }}</p>

          <section v-if="publicDocuments(selectedProject).length" class="preview-documents">
            <h3>{{ fa ? 'مستندات مجاز' : 'Approved documents' }}</h3>
            <a v-for="document in publicDocuments(selectedProject)" :key="document.url || document.href || document.label" :href="document.url || document.href" target="_blank" rel="noreferrer">{{ document.label || document.title }}</a>
          </section>
        </section>

        <aside class="preview-detail-rail">
          <div class="preview-detail-count"><span>{{ fa ? 'تصاویر ثبت‌شده' : 'Recorded images' }}</span><strong>{{ displayNumber(selectedImages.length) }}</strong></div>
          <div v-if="selectedProject.updatedAt" class="preview-detail-count"><span>{{ fa ? 'آخرین گزارش تصویری' : 'Latest photo report' }}</span><strong>{{ projectDateLabel(selectedProject.updatedAt, locale) }}</strong></div>
          <a class="button button-dark preview-contact" href="/contact">{{ fa ? 'گفت‌وگو دربارهٔ همکاری' : 'Discuss a project' }} <span aria-hidden="true">↗</span></a>
        </aside>
      </div>

      <section v-if="selectedProject.timeline?.length" class="preview-report-timeline">
        <p class="eyebrow">{{ fa ? 'آرشیو تصویری' : 'PHOTO ARCHIVE' }}</p>
        <h2>{{ fa ? 'گزارش‌های کارگاهی ثبت‌شده' : 'Recorded site reports' }}</h2>
        <div class="preview-report-grid">
          <article v-for="(entry, index) in selectedProject.timeline.slice(0, 6)" :key="`${entry.date}-${index}`">
            <img v-if="entry.image" :src="entry.image" :alt="fa ? 'تصویر گزارش کارگاهی ثبت‌شده' : 'Recorded site report photograph'" loading="lazy" @error="fallbackImage">
            <time :datetime="entry.date || undefined">{{ projectDateLabel(entry.date, locale) }}</time>
            <h3 :lang="projectTextLanguage(entry.title, locale)" dir="auto">{{ projectTerm(entry.title, locale) }}</h3>
            <p v-if="entry.summary" :lang="projectTextLanguage(entry.summary, locale)" dir="auto">{{ projectTerm(entry.summary, locale) }}</p>
          </article>
        </div>
      </section>
    </article>
  </div>
</template>

<style scoped>
.preview-banner { margin-top: 12px; margin-bottom: -20px; color: var(--text-secondary); font-family: var(--font-mono); font-size: 10px; letter-spacing: .04em; }
.projects-preview-body { padding-block: 28px 90px; }
.preview-source-row { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-bottom: 20px; }
.preview-source-tabs { display: flex; flex-wrap: wrap; gap: 5px; }
.preview-source-tabs button, .preview-clear { min-height: 42px; padding: 0 13px; border: 1px solid var(--border-subtle); background: transparent; color: var(--text-secondary); font-size: 11px; }
.preview-source-tabs button[aria-pressed="true"] { border-color: var(--brand-green); background: var(--surface-mint); color: var(--brand-forest); }
.preview-source-tabs small { margin-inline-start: 5px; color: var(--brand-green); font-family: var(--font-mono); }
.preview-clear { flex: 0 0 auto; color: var(--brand-forest); }
.preview-clear:disabled { opacity: .48; cursor: default; }
.preview-filter-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 18px; border: 1px solid var(--border-subtle); background: var(--surface-paper); }
.preview-field { display: grid; align-content: start; gap: 7px; color: var(--text-secondary); font-size: 11px; }
.preview-field select, .preview-field input { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--border-subtle); border-radius: var(--radius-control); background: var(--surface-ivory); color: var(--text-primary); font-size: 12px; }
.preview-field select:focus-visible, .preview-field input:focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
.preview-field.field-unavailable input { color: var(--text-subtle); background: #f0f1eb; cursor: not-allowed; }
.preview-field input::placeholder { color: var(--text-subtle); opacity: 1; }
.preview-search { grid-column: span 2; }
.preview-advanced-filters { margin-top: 9px; border-bottom: 1px solid var(--border-subtle); color: var(--text-secondary); font-size: 11px; }
.preview-advanced-filters summary { width: fit-content; padding: 12px 0; color: var(--brand-forest); cursor: pointer; }
.preview-advanced-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 4px 0 12px; }
.preview-advanced-filters > p { margin: 0 0 12px; color: var(--text-secondary); font-size: 10px; }
.preview-results-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; margin: 28px 0 15px; padding-bottom: 12px; border-bottom: 1px solid var(--border-subtle); }
.preview-results-heading p { margin: 0; color: var(--text-secondary); font-size: 12px; }
.preview-results-heading strong { margin-inline-start: 7px; color: var(--brand-forest); font-family: var(--font-mono); }
.preview-source-note { max-width: 470px; text-align: end; }
.preview-project-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 30px 18px; }
.preview-project-card { min-width: 0; padding: 0; border: 0; background: transparent; text-align: start; }
.preview-card-image { position: relative; display: block; height: clamp(190px, 23vw, 300px); overflow: hidden; background: var(--surface-soft); }
.preview-card-image img { width: 100%; height: 100%; object-fit: cover; transition: transform .35s var(--ease-standard); }
.preview-project-card:hover .preview-card-image img { transform: scale(1.025); }
.preview-card-kind { position: absolute; inset-block-start: 12px; inset-inline-start: 12px; padding: 5px 9px; background: rgba(255, 254, 250, .94); color: var(--brand-forest); font-size: 10px; }
.preview-card-arrow { position: absolute; inset-block-end: 12px; inset-inline-end: 14px; color: white; font-family: var(--font-mono); font-size: 18px; text-shadow: 0 1px 5px rgba(0,0,0,.4); }
.preview-card-copy { display: grid; gap: 5px; padding-top: 11px; }
.preview-card-meta { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--text-secondary); font-size: 10px; }
.preview-card-meta > span:first-child { display: inline-flex; align-items: center; gap: 7px; }
.preview-card-meta > span:last-child { color: var(--brand-green); }
.preview-card-copy > strong { color: var(--brand-forest); font-size: 16px; font-weight: 500; }
.preview-card-place { color: var(--text-secondary); font-size: 11px; }
.preview-card-role { color: var(--brand-green); font-size: 10px; }
.preview-empty { padding-block: 65px; text-align: center; color: var(--text-secondary); }
.preview-empty h2 { margin: 0 0 6px; color: var(--brand-forest); font-size: 22px; font-weight: 500; }
.preview-empty p { margin: 0; font-size: 12px; }
.preview-pagination, .preview-archive-link { display: flex; align-items: center; justify-content: center; gap: 15px; margin-top: 32px; color: var(--text-secondary); font-size: 11px; }
.preview-pagination button, .preview-archive-link button { min-height: 42px; padding: 0 15px; border: 1px solid var(--border-subtle); background: var(--surface-paper); color: var(--brand-forest); }
.preview-pagination button:disabled { opacity: .4; cursor: default; }
.preview-archive-link { justify-content: space-between; margin-top: 36px; padding-top: 17px; border-top: 1px solid var(--border-subtle); }
.preview-archive-link button { border-color: var(--brand-green); background: var(--brand-forest); color: white; }
.preview-data-note { display: flex; align-items: flex-start; gap: 12px; margin-top: 38px; padding: 15px 18px; border: 1px solid var(--border-subtle); background: var(--surface-soft); }
.preview-data-note > span { display: grid; width: 22px; height: 22px; flex: 0 0 auto; place-items: center; border: 1px solid var(--brand-sage); border-radius: 50%; color: var(--brand-forest); font-family: var(--font-mono); font-size: 11px; }
.preview-data-note p { margin: 0; color: var(--text-secondary); font-size: 11px; line-height: 1.9; }
.preview-detail { padding-block: 25px 100px; }
.preview-detail-topline { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 13px; border-bottom: 1px solid var(--border-subtle); color: var(--text-subtle); font-family: var(--font-mono); font-size: 10px; }
.preview-back { min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--brand-forest); font-family: var(--font-body); font-size: 12px; }
.preview-detail-hero { display: grid; grid-template-columns: .9fr 1.1fr; align-items: center; gap: clamp(30px, 6vw, 80px); padding-block: 35px 58px; }
.preview-detail-copy { max-width: 520px; }
.preview-detail-copy h1 { margin: 10px 0 12px; color: var(--brand-forest); font-size: clamp(34px, 4vw, 54px); font-weight: 400; line-height: 1.4; }
.preview-detail-status { display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: 11px; }
.preview-detail-status .status-dot { flex: 0 0 auto; }
.preview-detail-description { color: var(--text-secondary); font-size: 12px; line-height: 2; }
.preview-detail-tags { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 18px; }
.preview-detail-tags span { padding: 5px 9px; border: 1px solid var(--border-subtle); color: var(--brand-forest); font-size: 10px; }
.preview-detail-image { position: relative; min-width: 0; height: clamp(300px, 38vw, 460px); margin: 0; overflow: hidden; background: var(--surface-soft); }
.preview-detail-image img { width: 100%; height: 100%; object-fit: cover; }
.preview-image-empty { display: grid; width: 100%; height: 100%; place-items: center; padding: 20px; color: var(--text-secondary); }
.preview-detail-image figcaption { position: absolute; inset-inline: 18px; inset-block-end: 15px; color: white; font-size: 10px; text-shadow: 0 1px 5px rgba(0,0,0,.5); }
.preview-gallery-controls { position: absolute; inset-block-start: 12px; inset-inline-end: 12px; display: flex; align-items: center; gap: 6px; padding: 4px; background: rgba(23, 57, 43, .9); color: white; font-family: var(--font-mono); font-size: 10px; }
.preview-gallery-controls button { width: 38px; height: 38px; border: 1px solid rgba(255,255,255,.55); background: transparent; color: white; }
.preview-detail-columns { display: grid; grid-template-columns: minmax(0, 1fr) 270px; align-items: start; gap: 50px; padding-top: 34px; border-top: 1px solid var(--border-subtle); }
.preview-detail-timeline h2, .preview-report-timeline h2 { margin: 8px 0 18px; color: var(--brand-forest); font-size: 28px; font-weight: 400; }
.preview-facts-list { margin: 0; border-top: 1px solid var(--border-subtle); }
.preview-facts-list > div { display: grid; grid-template-columns: minmax(120px, .7fr) 1.3fr; gap: 16px; padding: 11px 0; border-bottom: 1px solid var(--border-subtle); }
.preview-facts-list dt { color: var(--text-secondary); font-size: 11px; }
.preview-facts-list dd { margin: 0; color: var(--brand-forest); font-size: 12px; }
.preview-detail-proof { max-width: 670px; margin-top: 18px; color: var(--text-secondary); font-size: 11px; line-height: 1.9; }
.preview-detail-rail { position: sticky; inset-block-start: 105px; padding: 18px; border: 1px solid var(--border-subtle); background: var(--surface-soft); }
.preview-detail-count { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding-block: 9px; border-bottom: 1px solid var(--border-subtle); color: var(--text-secondary); font-size: 10px; }
.preview-detail-count strong { color: var(--brand-forest); font-family: var(--font-mono); font-size: 12px; font-weight: 400; }
.preview-contact { display: flex; width: 100%; align-items: center; justify-content: space-between; margin-top: 16px; }
.preview-documents { display: grid; gap: 8px; margin-top: 24px; }
.preview-documents h3 { margin: 0; color: var(--brand-forest); font-size: 15px; font-weight: 500; }
.preview-documents a { width: fit-content; color: var(--brand-green); text-decoration: underline; text-underline-offset: 3px; }
.preview-report-timeline { margin-top: 55px; padding-top: 28px; border-top: 1px solid var(--border-subtle); }
.preview-report-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.preview-report-grid article { min-width: 0; padding-top: 10px; border-top: 1px solid var(--border-subtle); }
.preview-report-grid img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; margin-bottom: 9px; }
.preview-report-grid time { color: var(--text-secondary); font-family: var(--font-mono); font-size: 10px; }
.preview-report-grid h3 { margin: 6px 0; color: var(--brand-forest); font-size: 14px; font-weight: 500; }
.preview-report-grid p { margin: 0; color: var(--text-secondary); font-size: 11px; line-height: 1.8; }
@media (max-width: 980px) {
  .preview-project-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .preview-filter-grid, .preview-advanced-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .preview-detail-columns { grid-template-columns: minmax(0, 1fr) 235px; gap: 28px; }
}
@media (max-width: 700px) {
  .projects-preview-body { padding-block: 18px 62px; }
  .preview-source-row { align-items: stretch; flex-direction: column; }
  .preview-source-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .preview-source-tabs button { text-align: start; }
  .preview-clear { align-self: flex-start; }
  .preview-filter-grid { padding: 13px; gap: 10px; }
  .preview-advanced-grid { gap: 10px; }
  .preview-search { grid-column: span 2; }
  .preview-results-heading { align-items: flex-start; flex-direction: column; gap: 5px; }
  .preview-source-note { text-align: start; }
  .preview-project-grid { gap: 21px 11px; }
  .preview-card-image { height: 180px; }
  .preview-card-copy > strong { font-size: 14px; }
  .preview-card-meta { align-items: flex-start; flex-direction: column; gap: 2px; }
  .preview-detail { padding-block: 18px 64px; }
  .preview-detail-hero { grid-template-columns: 1fr; gap: 20px; padding-block: 24px 36px; }
  .preview-detail-image { height: min(85vw, 380px); }
  .preview-detail-columns { grid-template-columns: 1fr; gap: 24px; }
  .preview-detail-rail { position: static; order: -1; }
  .preview-report-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 420px) {
  .preview-filter-grid, .preview-advanced-grid { grid-template-columns: 1fr; }
  .preview-search { grid-column: auto; }
  .preview-source-tabs button { font-size: 10px; padding-inline: 9px; }
  .preview-project-grid { grid-template-columns: 1fr; }
  .preview-card-image { height: 220px; }
  .preview-facts-list > div { grid-template-columns: 1fr; gap: 4px; }
  .preview-report-grid { grid-template-columns: 1fr; }
}
</style>
