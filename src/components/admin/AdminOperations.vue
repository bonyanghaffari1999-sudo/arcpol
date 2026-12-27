<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AdminSectionHeader from './AdminSectionHeader.vue'
import AdminEmptyState from './AdminEmptyState.vue'
import AdminDataTable from './AdminDataTable.vue'
import OrbLoader from '../common/OrbLoader.vue'

const props = defineProps({ recordKey: { type: String, default: '' } })
const emit = defineEmits(['open-record', 'close-record'])
const snapshot = ref(null), busy = ref(false), error = ref(''), query = ref(''), source = ref('all'), level = ref('all')
const sources = { admin: 'سرویس مدیریت', nginx: 'وب‌سرور' }
const levels = { error: 'خطا', warning: 'هشدار', info: 'اطلاع' }
const serviceNames = { 'arcpol-admin.service': 'پنل مدیریت', 'nginx.service': 'وب‌سرور', 'mariadb.service': 'پایگاه داده' }
const serviceStates = { active: 'فعال', inactive: 'غیرفعال', failed: 'ناموفق', activating: 'در حال راه‌اندازی', unknown: 'نامشخص' }
const routes = { home: 'خانه', articles: 'مقاله‌ها', projects: 'پروژه‌ها', services: 'خدمات', about: 'دربارهٔ ما', contact: 'تماس', other: 'سایر' }
const number = n => n == null ? '—' : Number(n).toLocaleString('fa-IR', { maximumFractionDigits: 1 })
const bytes = n => n == null ? '—' : number(n / 1024 ** 3) + ' گیگابایت'
function date(value) {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'medium' })
}
const percent = (used, total) => total ? Math.max(0, Math.min(100, Math.round(used / total * 100))) : 0
const stale = computed(() => snapshot.value && Date.now() - new Date(snapshot.value.generatedAt).getTime() > 120000)
const healthy = computed(() => snapshot.value && !stale.value && snapshot.value.services.every(s => s.state === 'active')
  && snapshot.value.probes.every(p => p.status >= 200 && p.status < 400))
const diskWarning = computed(() => snapshot.value?.host?.diskTotal &&
  (1 - snapshot.value.host.diskFree / snapshot.value.host.diskTotal) >= .9)
const resources = computed(() => {
  const h = snapshot.value?.host
  if (!h) return []
  return [
    { label: 'حافظهٔ میزبان', value: percent(h.memoryTotal - h.memoryAvailable, h.memoryTotal), detail: bytes(h.memoryAvailable) + ' آزاد' },
    { label: 'فضای دیسک میزبان', value: percent(h.diskTotal - h.diskFree, h.diskTotal), detail: bytes(h.diskFree) + ' آزاد' },
  ]
})
const events = computed(() => (snapshot.value?.events || []).filter(e => (source.value === 'all' || e.source === source.value)
  && (level.value === 'all' || e.level === level.value)
  && [e.summary, e.code, e.route, e.method, e.location, ...(e.frames || []), sources[e.source]].join(' ').toLocaleLowerCase('fa').includes(query.value.trim().toLocaleLowerCase('fa'))))
const rows = computed(() => events.value.map(e => ({ id: e.id, title: e.summary, subtitle: [sources[e.source], e.code].filter(Boolean).join(' · '), meta: date(e.time), status: levels[e.level] })))
const selected = computed(() => snapshot.value?.events.find(e => e.id === props.recordKey))
async function load() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try {
    const response = await fetch('/api/admin/operations', { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'دریافت گزارش انجام نشد.')
    snapshot.value = data
  } catch (e) { error.value = e.message || 'ارتباط با سرویس برقرار نشد.' }
  finally { busy.value = false }
}
let timer
function refreshVisible() { if (!document.hidden) load() }
onMounted(() => { load(); timer = setInterval(refreshVisible, 30000); document.addEventListener('visibilitychange', refreshVisible) })
onUnmounted(() => { clearInterval(timer); document.removeEventListener('visibilitychange', refreshVisible) })
</script>

<template>
  <section class="ops-workspace" dir="rtl">
    <AdminSectionHeader title="سلامت و لاگ‌های ARCPOL" eyebrow="پایش سایت" icon="i-lucide-activity"
      description="وضعیت سرویس‌های مورد نیاز سایت، ظرفیت میزبان و رخدادهای همین سایت.">
      <template #actions><UButton icon="i-lucide-refresh-cw" color="neutral" variant="outline" :loading="busy" @click="load">بازخوانی</UButton></template>
    </AdminSectionHeader>
    <p v-if="error" class="ops-alert" role="alert">{{ error }}</p>
    <OrbLoader v-if="busy && !snapshot" label="در حال دریافت گزارش سلامت…" />
    <template v-if="snapshot">
      <div class="ops-status" :class="{ 'ops-warning': !healthy }" role="status">
        <UIcon :name="healthy ? 'i-lucide-circle-check' : 'i-lucide-triangle-alert'" />
        <strong>{{ stale ? 'گزارش قدیمی است' : healthy ? 'سرویس‌های سایت در دسترس‌اند' : 'نیاز به بررسی وضعیت سایت' }}</strong>
        <small>آخرین دریافت {{ date(snapshot.generatedAt) }}</small>
      </div>
      <p v-if="diskWarning" class="ops-alert" role="status">فضای آزاد دیسک میزبان کم است. ظرفیت میزبان را بررسی کنید.</p>
      <template v-if="!recordKey">
        <div class="ops-cards">
          <UCard v-for="service in snapshot.services" :key="service.name">
            <div class="ops-card-head"><strong>{{ serviceNames[service.name] || 'سرویس سایت' }}</strong>
              <UBadge :color="service.state === 'active' ? 'success' : 'warning'" variant="subtle">{{ serviceStates[service.state] || 'نامشخص' }}</UBadge></div>
            <p v-if="service.memoryBytes != null">حافظه {{ bytes(service.memoryBytes) }}</p>
          </UCard>
        </div>
        <div class="ops-cards">
          <UCard v-for="resource in resources" :key="resource.label">
            <div class="ops-card-head"><strong>{{ resource.label }}</strong><span>{{ number(resource.value) }}٪</span></div>
            <div class="ops-meter" role="meter" :aria-label="resource.label" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="resource.value"><i :style="{ width: resource.value + '%' }"></i></div>
            <p>{{ resource.detail }}</p>
          </UCard>
          <UCard><strong>بار پردازنده</strong><p>میانگین ۱ دقیقه {{ number(snapshot.host.load?.[0]) }} از {{ number(snapshot.host.cpuCount) }} هسته</p></UCard>
        </div>
        <UCard>
          <template #header><strong>پاسخ سایت در ۱۵ دقیقهٔ اخیر</strong></template>
          <div class="ops-stats">
            <span>درخواست‌ها <b>{{ number(snapshot.requests.total) }}</b></span>
            <span>خطاهای ۴xx <b>{{ number(snapshot.requests.clientErrors) }}</b></span>
            <span>خطاهای ۵xx <b>{{ number(snapshot.requests.serverErrors) }}</b></span>
            <span>میانگین پاسخ <b>{{ number(snapshot.requests.averageMs) }} میلی‌ثانیه</b></span>
          </div>
          <p v-if="snapshot.requests.limited">به‌دلیل حجم لاگ، گزارش بر اساس آخرین بخش ثبت‌شده محاسبه شده است.</p>
          <div class="ops-probes">
            <span v-for="probe in snapshot.probes" :key="probe.path" dir="ltr">{{ probe.path }} · {{ probe.status || '—' }} · {{ probe.seconds == null ? '—' : number(probe.seconds * 1000) + ' ms' }}</span>
          </div>
        </UCard>
        <section class="ops-logs">
          <AdminSectionHeader title="رخدادهای ۲۴ ساعت اخیر" icon="i-lucide-scroll-text" description="حداکثر ۲۰۰ گروه رخداد از نمونهٔ اخیر لاگ‌ها، بدون اطلاعات شخصی." />
          <div class="ops-filters">
            <UInput v-model="query" icon="i-lucide-search" placeholder="جست‌وجوی رخداد" />
            <USelect v-model="source" :items="[{label:'همهٔ منابع',value:'all'}, ...Object.entries(sources).map(([value,label]) => ({value,label}))]" />
            <USelect v-model="level" :items="[{label:'همهٔ سطح‌ها',value:'all'}, ...Object.entries(levels).map(([value,label]) => ({value,label}))]" />
          </div>
          <AdminDataTable :rows="rows" section="operations" empty="رخدادی پیدا نشد" @open="emit('open-record', $event)" />
          <p v-if="!rows.length">در گزارش فعلی رخدادی با این فیلترها وجود ندارد.</p>
        </section>
      </template>
      <section v-else class="ops-detail">
        <UCard v-if="selected">
          <template #header><strong>جزئیات رخداد</strong></template>
          <div class="ops-detail-content">
            <strong>{{ selected.summary }}</strong>
            <dl class="ops-facts">
              <div><dt>منبع</dt><dd>{{ sources[selected.source] || '—' }}</dd></div>
              <div><dt>سطح</dt><dd>{{ levels[selected.level] || '—' }}</dd></div>
              <div v-if="selected.code"><dt>کد رخداد</dt><dd dir="ltr">{{ selected.code }}</dd></div>
              <div v-if="selected.status"><dt>وضعیت HTTP</dt><dd>{{ number(selected.status) }}</dd></div>
              <div v-if="selected.route"><dt>مسیر درخواست</dt><dd dir="ltr">{{ selected.method }} {{ selected.route }}</dd></div>
              <div><dt>اولین مشاهده</dt><dd>{{ date(selected.firstTime || selected.time) }}</dd></div>
              <div><dt>آخرین مشاهده</dt><dd>{{ date(selected.time) }}</dd></div>
              <div><dt>تعداد در نمونهٔ گزارش</dt><dd>{{ number(selected.occurrences || 1) }}</dd></div>
            </dl>
            <div v-if="selected.frames?.length || selected.location">
              <strong>محل گزارش‌شده در برنامه</strong>
              <ul class="ops-frames" dir="ltr"><li v-for="frame in selected.frames || [selected.location]" :key="frame"><code>{{ frame }}</code></li></ul>
            </div>
            <p v-if="selected.advice">{{ selected.advice }}</p>
            <small>نشانی‌های حساس و متن خام لاگ در این گزارش نمایش داده نمی‌شوند.</small>
          </div>
        </UCard>
        <AdminEmptyState v-else title="رخداد پیدا نشد" description="ممکن است رخداد از بازهٔ ۲۴ ساعت خارج شده باشد." />
      </section>
    </template>
  </section>
</template>
<style scoped>
.ops-workspace, .ops-logs, .ops-detail { display: grid; gap: 1rem; min-width: 0; align-content: start; }
.ops-status, .ops-card-head, .ops-stats, .ops-filters, .ops-probes { display: flex; align-items: center; flex-wrap: wrap; gap: .75rem; }
.ops-status { padding: 1rem; border: 1px solid var(--ui-border); border-radius: .75rem; background: var(--ui-bg-elevated); color: var(--ui-success); }
.ops-status small { margin-inline-start: auto; color: var(--ui-text-muted); }
.ops-warning, .ops-alert { color: var(--ui-warning); }
.ops-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(13rem, 100%), 1fr)); gap: .75rem; }
.ops-card-head { justify-content: space-between; }
.ops-workspace p { margin-block-start: .4rem; color: var(--ui-text-muted); }
.ops-meter { height: .45rem; border-radius: 1rem; background: var(--ui-bg-muted); overflow: hidden; margin-block: .8rem; }
.ops-meter i { display: block; height: 100%; background: var(--ui-primary); border-radius: inherit; }
.ops-stats span { display: grid; gap: .25rem; flex: 1 1 8rem; }
.ops-stats b { font-size: 1.15rem; }
.ops-probes { margin-top: .75rem; color: var(--ui-text-muted); font-size: .8rem; }
.ops-detail > button { justify-self: start; }
.ops-detail-content, .ops-facts { display: grid; gap: .75rem; }
.ops-facts { grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); }
.ops-facts dt, .ops-detail-content small { color: var(--ui-text-muted); }
.ops-facts dd, .ops-frames { overflow-wrap: anywhere; }
.ops-frames { margin-block: .4rem; text-align: left; list-style: none; }
</style>
