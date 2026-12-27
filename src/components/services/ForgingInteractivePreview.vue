<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { formatNumber } from '../../i18n/numbers.js'
import ForgingBuildingVisual from './ForgingBuildingVisual.vue'

const props = defineProps({
  locale: { type: String, default: 'fa' },
  value: { type: Object, required: true },
  lines: { type: Array, default: () => [] },
  total: { type: Number, default: null },
  result: { type: Object, default: null },
  error: { type: String, default: '' },
  busy: Boolean,
  valid: Boolean,
})
const tr = (fa, en) => props.locale === 'en' ? en : fa
const num = (n) => formatNumber(n, props.locale)
const view = ref('building')
const selectedLevel = ref(1)
const selectedGroup = ref(0)
const host = ref(null)
const software = ref(null)
const anchor = ref(null)
const compact = ref(false)
const loading = ref(true)
const failed = ref(false)
let scene = null
let alive = true
let generation = 0
let scrollFrame = 0
function updateCompact() {
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    const top = anchor.value?.getBoundingClientRect().top ?? Infinity
    compact.value = window.innerWidth <= 900 && (compact.value ? top < 95 : top < 65)
  })
}
const floors = computed(() => Number.isInteger(props.value.floors) && props.value.floors > 0 && props.value.floors <= 500 ? props.value.floors : 5)
const hasFloors = computed(() => Number.isInteger(props.value.floors) && props.value.floors > 0 && props.value.floors <= 500)
const levels = computed(() => hasFloors.value && Number.isInteger(props.value.levels) && props.value.levels > 0 && props.value.levels <= floors.value + 1 ? props.value.levels : 0)
const isDirect = computed(() => props.value.mode === 'direct')
const groups = computed(() => props.value.groups || [])
const visualGroups = computed((previous) => {
  const next = groups.value.map(({ diameter, otherDiameter, members, bars }) => ({ diameter, otherDiameter, members, bars }))
  return JSON.stringify(previous) === JSON.stringify(next) ? previous : next
})
const diameter = computed(() => groups.value[selectedGroup.value]?.diameter || 20)
const otherDiameter = computed(() => groups.value[selectedGroup.value]?.otherDiameter || null)
const selectedBarGroup = computed(() => groups.value[selectedGroup.value] || null)
const activeView = computed(() => isDirect.value ? 'detail' : view.value)
const modelState = computed(() => ({
  progress: 8, reducedMotion: true, view: activeView.value, floors: floors.value,
  levels: isDirect.value ? 0 : levels.value, selectedLevel: selectedLevel.value,
  groups: visualGroups.value, diameter: diameter.value, otherDiameter: otherDiameter.value,
}))
const compressed = computed(() => floors.value > 10 || levels.value > 11 || groups.value.reduce((sum, group) => sum + (group.members || 0), 0) > 16 || groups.value.some((group) => group.bars > 12))
const share = (count) => props.total ? count / props.total * 100 : 0
watch(levels, (n) => { selectedLevel.value = Math.max(1, Math.min(selectedLevel.value, n || 1)) })
watch(() => groups.value.length, (n) => { selectedGroup.value = Math.max(0, Math.min(selectedGroup.value, n - 1)) })
watch(modelState, (state) => scene?.setState(state), { deep: true, flush: 'post' })

async function initialize() {
  const token = ++generation
  scene?.dispose()
  scene = null
  loading.value = true
  failed.value = false
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' })
    if (!context) { failed.value = true; loading.value = false; return }
    const [{ createBuildingScene }, { createForgingModel }] = await Promise.all([
      import('../building/building-scene.js'), import('./forging-model.js'),
    ])
    if (!alive || token !== generation || !host.value) return
    const css = getComputedStyle(host.value)
    const palette = {
      background: css.getPropertyValue('--model-background').trim() || '#F2F6F3',
      earth: '#8C9C8F',
    }
    scene = createBuildingScene(host.value, {
      palette, canvas, context, createModel: createForgingModel,
      lighting: { exposure: 1.0, sunPosition: [-5, 40, 8], shadowOpacity: 0.035 },
      onReady: () => { loading.value = false },
      onError: () => { failed.value = true; loading.value = false; scene?.dispose(); scene = null },
      onSelectPart: (level) => { if (level && levels.value) selectedLevel.value = Math.min(level, levels.value) },
    })
    scene.setState(modelState.value)
  } catch {
    failed.value = true
    loading.value = false
    host.value?.querySelector('canvas')?.remove()
  }
}
function modelAction(action, amount) {
  const renderer = failed.value ? software.value : scene
  renderer?.[action]?.(amount)
}
function onKeydown(event) {
  const actions = {
    ArrowLeft: () => modelAction('rotate', -0.2), ArrowRight: () => modelAction('rotate', 0.2),
    ArrowUp: () => modelAction('elevate', 0.12), ArrowDown: () => modelAction('elevate', -0.12),
    '+': () => modelAction('zoom', -0.1), '=': () => modelAction('zoom', -0.1), '-': () => modelAction('zoom', 0.1), Home: () => modelAction('reset'),
  }
  if (actions[event.key]) { event.preventDefault(); actions[event.key]() }
}
onMounted(() => {
  initialize()
  window.addEventListener('scroll', updateCompact, { passive: true })
  window.addEventListener('resize', updateCompact)
  updateCompact()
})
onUnmounted(() => {
  alive = false; generation++; scene?.dispose()
  window.removeEventListener('scroll', updateCompact)
  window.removeEventListener('resize', updateCompact)
  if (scrollFrame) cancelAnimationFrame(scrollFrame)
})
</script>

<template>
  <span ref="anchor" class="preview-anchor" aria-hidden="true"></span>
  <aside class="preview-panel" :class="{ compact }" :aria-label="tr('پیش‌نمایش تعاملی پروژه', 'Interactive project preview')">
    <div class="preview-heading">
      <div><span class="live-dot" aria-hidden="true"></span><strong>{{ tr('نمای تعاملی شماتیک', 'Interactive schematic') }}</strong></div>
      <span class="live-label">{{ tr('تغییر زنده', 'Live preview') }}</span>
    </div>
    <div class="view-tabs" :aria-label="tr('نوع نمایش', 'View type')">
      <button v-if="!isDirect" type="button" :aria-pressed="activeView === 'building'" @click="view = 'building'">{{ tr('ساختمان', 'Building') }}</button>
      <button type="button" :aria-pressed="activeView === 'detail'" @click="view = 'detail'">{{ tr('جزئیات اتصال', 'Joint detail') }}</button>
    </div>
    <div class="canvas-frame" :class="{ fallback: failed }">
      <div ref="host" class="canvas-host" tabindex="0" role="group" :aria-label="tr('مدل سه‌بعدی؛ با کشیدن یا کلیدهای جهت بچرخانید و با مثبت و منفی بزرگ‌نمایی کنید.', '3D model. Drag or use arrow keys to rotate, and plus or minus to zoom.')" @keydown="onKeydown"></div>
      <div v-if="loading" class="canvas-message" role="status">{{ tr('در حال آماده‌سازی مدل…', 'Preparing model…') }}</div>
      <div v-if="failed" class="canvas-message fallback-content">
        <ForgingBuildingVisual ref="software" :view="activeView" :floors="floors" :levels="levels" :selected-level="selectedLevel"
          :locale="locale" :diameter="diameter" :other-diameter="otherDiameter" :groups="visualGroups" @select-level="selectedLevel = $event" />
      </div>
      <span v-if="!loading" class="drag-hint">{{ tr('برای چرخش بکشید', 'Drag to rotate') }}</span>
      <span v-if="!loading && (activeView === 'detail' || levels)" class="model-badge"><i aria-hidden="true"></i>{{ activeView === 'detail'
        ? tr('محل اتصال', 'Joint location') : tr('تراز ', 'Level ') + num(selectedLevel) }}</span>
    </div>
    <div class="model-toolbar">
      <span>{{ activeView === 'building' ? (hasFloors ? num(floors) + tr(' طبقه', ' floors') : tr('نمای نمونه', 'Sample view')) : tr('قطر ', 'Diameter ') + num(diameter) + (otherDiameter ? tr(' و ', ' / ') + num(otherDiameter) : '') + tr(' میلی‌متر', ' mm') }}</span>
      <div class="controls">
        <button type="button" :disabled="loading" :aria-label="tr('چرخش به چپ', 'Rotate left')" :title="tr('چرخش به چپ', 'Rotate left')" @click="modelAction('rotate', -0.35)"><svg viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/></svg></button>
        <button type="button" :disabled="loading" :aria-label="tr('چرخش به راست', 'Rotate right')" :title="tr('چرخش به راست', 'Rotate right')" @click="modelAction('rotate', 0.35)"><svg viewBox="0 0 24 24"><path d="M20 10a8 8 0 1 0-1 8M20 4v6h-6"/></svg></button>
        <button type="button" :disabled="loading" :aria-label="tr('بزرگ‌نمایی', 'Zoom in')" :title="tr('بزرگ‌نمایی', 'Zoom in')" @click="modelAction('zoom', -0.1)"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>
        <button type="button" :disabled="loading" :aria-label="tr('کوچک‌نمایی', 'Zoom out')" :title="tr('کوچک‌نمایی', 'Zoom out')" @click="modelAction('zoom', 0.1)"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
        <button type="button" :disabled="loading" :aria-label="tr('بازنشانی نما', 'Reset view')" :title="tr('بازنشانی نما', 'Reset view')" @click="modelAction('reset')"><svg viewBox="0 0 24 24"><path d="m12 3 9 5v9l-9 5-9-5V8l9-5Zm0 10 9-5M12 13 3 8m9 5v9"/></svg></button>
      </div>
    </div>
    <div v-if="activeView === 'building' && levels" class="level-control">
      <label for="joint-level"><i aria-hidden="true"></i>{{ tr('تراز اتصال انتخاب‌شده', 'Selected joint level') }} <strong>{{ num(selectedLevel) + tr(' از ', ' of ') + num(levels) }}</strong></label>
      <input id="joint-level" v-model.number="selectedLevel" type="range" min="1" :max="levels" step="1" :disabled="levels === 1">
    </div>
    <label v-if="groups.length > 1" class="group-select">{{ tr('گروه میلگرد در محاسبه و جزئیات اتصال', 'Bar group for calculation and joint detail') }}
      <select v-model.number="selectedGroup"><option v-for="(group, index) in groups" :key="index" :value="index">{{ num(index + 1) }} · {{ num(group.diameter) }} mm</option></select>
    </label>
    <div class="live-summary">
      <div v-if="!isDirect && selectedBarGroup" class="formula" :aria-label="tr('روش محاسبه تعداد', 'Quantity calculation')">
        <div><strong>{{ levels ? num(levels) : '—' }}</strong><span>{{ tr('تراز اتصال', 'Joint levels') }}</span></div><b aria-hidden="true">×</b>
        <div><strong>{{ selectedBarGroup.members ? num(selectedBarGroup.members) : '—' }}</strong><span>{{ tr('عضو در تراز', 'Members per level') }}</span></div><b aria-hidden="true">×</b>
        <div><strong>{{ selectedBarGroup.bars ? num(selectedBarGroup.bars) : '—' }}</strong><span>{{ tr('میلگرد در عضو', 'Bars per member') }}</span></div>
      </div>
      <div class="summary-count"><span>{{ tr('تعداد تقریبی سرجوش', 'Estimated joints') }}</span><strong>{{ total == null ? '—' : num(total) }}</strong></div>
      <div v-if="lines.length" class="diameter-graph" :aria-label="tr('سهم هر قطر از تعداد اتصالات', 'Joint count by diameter')">
        <div class="stacked-bar" aria-hidden="true"><i v-for="(line, index) in lines" :key="line.diameter" :style="{ width: share(line.count) + '%', background: 'var(--graph-' + index % 6 + ')' }"></i></div>
        <div class="graph-legend"><span v-for="(line, index) in lines" :key="line.diameter"><i :style="{ background: 'var(--graph-' + index % 6 + ')' }"></i>{{ num(line.diameter) }} mm · {{ num(line.count) }}</span></div>
      </div>
      <div class="price" aria-live="off">
        <span>{{ tr('هزینه اجرا', 'Execution cost') }}</span>
        <strong v-if="result?.status === 'estimate'">{{ num(result.estimatedTotal) }} <small>{{ tr('تومان', 'toman') }}</small></strong>
        <strong v-else-if="result?.status === 'review'">{{ tr('استعلام قیمت', 'Request a quote') }}</strong>
        <strong v-else-if="error">{{ tr('برآورد در دسترس نیست', 'Estimate unavailable') }}</strong>
        <strong v-else>{{ busy ? tr('در حال محاسبه…', 'Calculating…') : '—' }}</strong>
      </div>
      <p v-if="result?.preview" class="preview-note">{{ tr('تعرفه پیش‌نمایش محلی، فاقد اعتبار استعلام', 'Local preview tariff, not a quotation') }}</p>
      <p v-if="!valid" class="preview-note">{{ tr('برای برآورد، ورودی‌های فرم را کامل کنید.', 'Complete the form to obtain an estimate.') }}</p>
    </div>
    <p v-if="compressed" class="compressed-note">{{ tr('نمایش محدود به ۱۰ طبقه، ۱۶ عضو و ۱۲ میلگرد در هر عضو است. محاسبه از همه ورودی‌ها انجام می‌شود.', 'The view shows up to 10 floors, 16 members and 12 bars per member. Calculations use all inputs.') }}</p>
    <p class="model-note">{{ tr('مدل شماتیک است و نقشه اجرایی محسوب نمی‌شود.', 'The model is conceptual and is not a construction drawing.') }}</p>
  </aside>
</template>

<style scoped>
.preview-anchor { position: absolute; top: 0; width: 1px; height: 1px; pointer-events: none; }
.preview-panel { --graph-0: #47785d; --graph-1: #789c76; --graph-2: #c88949; --graph-3: #527e88; --graph-4: #8c789e; --graph-5: #aa6654; align-self: start; padding: clamp(1rem, 2vw, 1.5rem); background: var(--surface-paper); border: 1px solid var(--border-subtle); border-radius: 16px; }
.preview-heading, .preview-heading > div, .model-toolbar, .summary-count, .price { display: flex; align-items: center; justify-content: space-between; gap: .55rem; }
.preview-heading > div { justify-content: flex-start; }
.preview-heading strong { color: var(--brand-forest); font-size: 1.1rem; }
.live-dot { width: .65rem; height: .65rem; border-radius: 50%; background: #4b9365; box-shadow: 0 0 0 3px #e0f1e4; }
.live-label { color: var(--brand-green); font-size: .73rem; white-space: nowrap; }
.view-tabs { display: flex; gap: .25rem; padding: .23rem; margin-block: .9rem .65rem; border: 1px solid var(--border-subtle); background: var(--surface-soft); border-radius: 10px; }
.view-tabs button { flex: 1; min-height: 36px; border: 0; border-radius: 7px; color: var(--text-secondary); font: inherit; font-size: .85rem; background: transparent; cursor: pointer; }
.view-tabs button[aria-pressed=true] { color: var(--brand-forest); background: white; box-shadow: 0 1px 3px #17392b22; font-weight: 600; }
.canvas-frame { position: relative; height: clamp(230px, min(27vw, calc(100svh - 590px)), 360px); overflow: hidden; border: 1px solid var(--border-subtle); border-radius: 12px; background: var(--model-background); }
.canvas-host { width: 100%; height: 100%; cursor: grab; touch-action: pan-y; }
.canvas-host:active { cursor: grabbing; }
.canvas-host :deep(canvas) { display: block; width: 100%; height: 100%; touch-action: pan-y; }
.canvas-message { position: absolute; inset: 0; display: grid; place-content: center; background: var(--model-background); color: var(--text-secondary); font-size: .85rem; }
.fallback-content { display: block; overflow: hidden; }
.fallback-content { background-color: var(--model-background); background-image: linear-gradient(#DCE7DE 1px, transparent 1px), linear-gradient(90deg, #DCE7DE 1px, transparent 1px); background-size: 24px 24px; }
.drag-hint { position: absolute; bottom: .45rem; inset-inline-start: .65rem; color: var(--text-secondary); font-size: .7rem; pointer-events: none; }
.model-badge { position: absolute; top: .55rem; inset-inline-start: .65rem; display: flex; align-items: center; gap: .3rem; padding: .25rem .45rem; border: 1px solid #D6B38B; border-radius: 6px; background: #FFF4E4; color: #774517; font-size: .72rem; pointer-events: none; }
.model-badge i { width: .55rem; height: .55rem; border-radius: 50%; background: #D78638; }
.model-toolbar { margin-top: .2rem; color: var(--brand-forest); font-size: .82rem; }
.controls { display: flex; direction: ltr; }
.controls button { display: grid; place-items: center; width: 38px; height: 38px; padding: .4rem; border: 0; border-radius: 7px; color: var(--brand-forest); background: transparent; cursor: pointer; }
.controls button:hover:not(:disabled) { background: var(--surface-mint); }
.controls button:disabled { opacity: .4; cursor: default; }
.controls svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
button:focus-visible, input:focus-visible, select:focus-visible, .canvas-host:focus-visible { outline: 2px solid var(--brand-green); outline-offset: 2px; }
.level-control, .group-select { display: grid; gap: .3rem; padding-block: .4rem; color: var(--text-secondary); font-size: .8rem; }
.level-control label { display: flex; align-items: center; gap: .4rem; }
.level-control i { width: .65rem; height: .65rem; border-radius: 50%; background: #e89a4c; }
.level-control strong { margin-inline-start: auto; color: var(--brand-forest); }
.level-control input { width: 100%; margin: 0; accent-color: var(--brand-green); }
.group-select select { min-height: 34px; border: 1px solid var(--border-subtle); border-radius: 6px; color: var(--text-primary); background: white; font: inherit; }
.live-summary { border-top: 1px solid var(--border-subtle); margin-top: .65rem; padding-top: .8rem; }
.formula { display: flex; align-items: center; justify-content: space-between; gap: .3rem; padding: .5rem; margin-bottom: .45rem; background: var(--surface-soft); border-radius: 8px; }
.formula div { display: grid; flex: 1; text-align: center; gap: .05rem; }
.formula strong { color: var(--brand-forest); font-size: 1rem; }
.formula span, .formula b { color: var(--text-secondary); font-size: .72rem; }
.summary-count, .price { color: var(--text-secondary); font-size: .85rem; }
.summary-count strong { font-size: 1.35rem; color: var(--brand-forest); }
.stacked-bar { display: flex; height: 8px; overflow: hidden; border-radius: 5px; background: var(--surface-soft); direction: ltr; }
.stacked-bar i { display: block; }
.graph-legend { display: flex; flex-wrap: wrap; gap: .2rem .65rem; margin-top: .35rem; }
.graph-legend span { display: flex; align-items: center; gap: .25rem; color: var(--text-secondary); font-size: .7rem; }
.graph-legend i { width: .5rem; height: .5rem; border-radius: 50%; }
.price { margin-top: .8rem; padding: .75rem; background: var(--surface-mint); border-radius: 9px; flex-wrap: wrap; }
.price strong { color: var(--brand-forest); font-size: 1.2rem; }
.price small { font-size: .8rem; }
.preview-note, .model-note, .compressed-note { color: var(--text-secondary); font-size: .7rem; line-height: 1.6; margin: .35rem 0 0; }
.model-note { border-top: 1px solid var(--border-subtle); padding-top: .5rem; margin-top: .65rem; }
@media (min-width: 901px) { .preview-panel { position: sticky; top: 90px; } }
@media (max-width: 900px) {
  .preview-panel { position: sticky; top: 70px; z-index: 4; padding: .65rem .8rem; border-radius: 12px; box-shadow: 0 3px 12px #17392b15; }
  .preview-heading strong { font-size: .9rem; }
  .view-tabs { margin-block: .35rem; }
  .view-tabs button { min-height: 30px; font-size: .75rem; }
  .canvas-frame { height: clamp(150px, 24svh, 230px); }
  .compact .canvas-frame { height: clamp(110px, 16svh, 150px); }
  .model-toolbar { margin-top: 0; }
  .controls button { width: 32px; height: 32px; }
  .model-badge { top: .3rem; inset-inline-start: .35rem; font-size: .6rem; padding: .15rem .3rem; }
  .level-control { padding-block: .1rem; }
  .live-summary { margin-top: .3rem; padding-top: .3rem; }
  .formula { padding: .15rem; margin-bottom: .2rem; }
  .formula div { display: flex; justify-content: center; align-items: center; gap: .2rem; }
  .formula strong, .formula span, .formula b { font-size: .65rem; }
  .summary-count strong { font-size: 1rem; }
  .price { margin-top: .3rem; padding: .35rem .5rem; }
  .price strong { font-size: .95rem; }
  .diameter-graph { display: block; }
  .graph-legend, .model-note { display: none; }
  .compact .live-label { display: none; }
  .preview-note { font-size: .63rem; margin-top: .1rem; }
}
@media (max-height: 600px) and (max-width: 900px) { .preview-panel { position: static; } }
</style>
