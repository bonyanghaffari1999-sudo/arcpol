<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { formatNumber, toLatinDigits } from '../../i18n/numbers.js'
import { whatsappHref } from '../../contact-utils.js'
import { forgingPricingEnabled } from '../../forging-feature.js'
import ForgingInteractivePreview from './ForgingInteractivePreview.vue'

const props = defineProps({
  locale: { type: String, default: 'fa' },
  company: { type: Object, required: true },
  contactHref: { type: String, required: true },
  embedded: Boolean,
})
const english = computed(() => props.locale === 'en')
const tr = (fa, en) => english.value ? en : fa
const num = (value) => formatNumber(value, props.locale)
const diameters = [18, 20, 22, 25, 28, 32]
const group = () => ({ diameter: '20', otherDiameter: '', members: '12', bars: '12', count: '' })
const initial = () => ({
  mode: 'floors', floors: '5', levels: '4', levelsEdited: false, groups: [group()],
  rootCm: '80', barM: '3', location: 'karaj', difficultSite: false, mixedConditions: false,
})
const form = reactive(initial())
const result = ref(null)
const error = ref('')
const busy = ref(false)
let version = 0
let timer

watch(() => form.floors, (value) => {
  if (form.levelsEdited) return
  const floors = parseValue(value)
  form.levels = floors && Number.isInteger(floors) ? String(Math.max(1, floors - 1)) : ''
})
watch(form, () => {
  version++
  result.value = null
  error.value = ''
  busy.value = false
  schedule()
}, { deep: true, flush: 'sync' })

function schedule() {
  clearTimeout(timer)
  if (valid(payload())) timer = setTimeout(() => calculate(true), 350)
}
onMounted(schedule)
onUnmounted(() => { clearTimeout(timer); version++ })

function parseValue(value) {
  const text = toLatinDigits(value).trim().replace('٫', '.')
  return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : null
}
function reset() { Object.assign(form, initial()) }
function addGroup() {
  if (form.groups.length >= 12) return
  const next = diameters.find((diameter) => !form.groups.some((item) => Number(item.diameter) === diameter)) || 20
  form.groups.push({ ...group(), diameter: String(next) })
}
function removeGroup(index) { if (form.groups.length > 1) form.groups.splice(index, 1) }
function changeFloors(delta) {
  const current = parseValue(form.floors) || 1
  form.floors = String(Math.max(1, Math.min(500, Math.round(current) + delta)))
}
function payload() {
  return {
    mode: form.mode, floors: parseValue(form.floors), levels: parseValue(form.levels),
    rootCm: parseValue(form.rootCm), barM: parseValue(form.barM), location: form.location,
    difficultSite: form.difficultSite, mixedConditions: form.mixedConditions,
    groups: form.groups.map((item) => ({
      diameter: Number(item.diameter), otherDiameter: item.otherDiameter ? Number(item.otherDiameter) : null,
      members: parseValue(item.members), bars: parseValue(item.bars), count: parseValue(item.count),
    })),
  }
}
function valid(value) {
  const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max
  if (!value.location || !value.rootCm || value.rootCm > 1000 || !value.barM || value.barM > 100) return false
  if (value.mode === 'floors' && (!int(value.floors, 1, 500) || !int(value.levels, 1, value.floors + 1))) return false
  const groupsValid = value.groups.every((item) => item.diameter !== item.otherDiameter && (value.mode === 'floors'
    ? int(item.members, 1, 10000) && int(item.bars, 1, 500) : int(item.count, 1, 10000000)))
  if (!groupsValid) return false
  const count = value.groups.reduce((sum, item) => sum + (value.mode === 'floors' ? value.levels * item.members * item.bars : item.count), 0)
  return int(count, 1, 10000000)
}
const currentValue = computed(payload)
const quantityLines = computed(() => {
  const value = currentValue.value
  const int = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max
  if (value.mode === 'floors' && (!int(value.floors, 500) || !int(value.levels, value.floors + 1))) return []
  const counts = new Map()
  for (const item of value.groups) {
    if (!diameters.includes(item.diameter) || (item.otherDiameter && (!diameters.includes(item.otherDiameter) || item.diameter === item.otherDiameter))) return []
    if (value.mode === 'floors' ? !int(item.members, 10000) || !int(item.bars, 500) : !int(item.count, 10000000)) return []
    const diameter = Math.max(item.diameter, item.otherDiameter || 0)
    const count = value.mode === 'floors' ? value.levels * item.members * item.bars : item.count
    counts.set(diameter, (counts.get(diameter) || 0) + count)
  }
  const lines = [...counts].sort(([a], [b]) => a - b).map(([diameter, count]) => ({ diameter, count }))
  return lines.reduce((sum, line) => sum + line.count, 0) <= 10000000 ? lines : []
})
const jointTotal = computed(() => quantityLines.value.length ? quantityLines.value.reduce((sum, line) => sum + line.count, 0) : null)
const canCalculate = computed(() => valid(currentValue.value))

async function calculate(silent = false) {
  clearTimeout(timer)
  error.value = ''
  result.value = null
  const value = payload()
  if (!valid(value)) {
    if (!silent) error.value = tr('همهٔ فیلدهای لازم را با عدد معتبر پر کنید و قطرهای تبدیل را متفاوت انتخاب کنید.', 'Complete the required fields with valid numbers and choose distinct conversion diameters.')
    return
  }
  if (!forgingPricingEnabled) {
    result.value = { status: 'review', totalJoints: jointTotal.value, lines: quantityLines.value, reasons: ['quoteRequired'], outsideTravel: value.location === 'outside' }
    return
  }
  const current = ++version
  busy.value = true
  try {
    const response = await fetch('/api/forging-estimate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
    })
    if (!response.ok) throw new Error('unavailable')
    const data = await response.json()
    if (!['estimate', 'review'].includes(data.status)) throw new Error('unavailable')
    if (version === current) result.value = data
  } catch {
    if (version === current) error.value = tr('محاسبه‌گر فعلاً در دسترس نیست. برای برآورد با شرکت تماس بگیرید.', 'The estimator is currently unavailable. Please contact the company for a quote.')
  } finally { if (version === current) busy.value = false }
}
const reasonLabels = computed(() => ({
  quoteRequired: tr('برای اعلام هزینه، تعرفه و شرایط پروژه را از ارک پل استعلام کنید.', 'Request a quotation for pricing based on the project conditions.'),
  rootBoundary: tr('طول ریشه روی مرز تعرفه است.', 'The starter length is on a tariff boundary.'),
  barLength: tr('طول میلگرد نیاز به بررسی تعرفه دارد.', 'The bar length needs tariff review.'),
  multipleDifficulties: tr('چند شرط دشواری هم‌زمان وجود دارد.', 'Several site conditions apply together.'),
  mixedMinimum: tr('حداقل هزینه برای ترکیب قطرها باید بررسی شود.', 'The minimum charge for mixed diameters needs review.'),
  smallWithDifficulty: tr('ترکیب حداقل هزینه و شرایط دشواری باید بررسی شود.', 'The minimum charge and site conditions need joint review.'),
  mixedConditions: tr('شرایط متفاوت در بخش‌های پروژه نیاز به بررسی دارد.', 'Different conditions across the project need review.'),
}))
const dateLabel = computed(() => {
  if (!result.value?.tariffDate) return ''
  return new Intl.DateTimeFormat(english.value ? 'en-GB' : 'fa-IR', {
    dateStyle: 'medium', timeZone: 'Asia/Tehran', ...(english.value ? {} : { calendar: 'persian' }),
  }).format(new Date(result.value.tariffDate + 'T12:00:00Z'))
})
const money = (value) => tr(num(value) + ' تومان', num(value) + ' toman')
const summary = computed(() => {
  if (!result.value) return ''
  const data = result.value
  const lines = [
    tr('درخواست بررسی فورجینگ میلگرد', 'Rebar forging estimate request'),
    form.mode === 'floors'
      ? tr('طبقات و ترازهای اتصال: ', 'Floors and joint levels: ') + num(parseValue(form.floors)) + ' / ' + num(parseValue(form.levels))
      : tr('روش ورود: تعداد مستقیم سرجوش', 'Method: direct joint count'),
    ...form.groups.map((item) => {
      const diameter = num(Number(item.diameter)) + (item.otherDiameter ? ' / ' + num(Number(item.otherDiameter)) : '')
      return tr('قطر: ', 'Diameter: ') + diameter + ' · ' + (form.mode === 'floors'
        ? tr('اعضا × میلگرد هر عضو: ', 'Members × bars per member: ') + num(parseValue(item.members)) + ' × ' + num(parseValue(item.bars))
        : tr('تعداد: ', 'Count: ') + num(parseValue(item.count)))
    }),
    tr('تعداد سرجوش: ', 'Joints: ') + num(data.totalJoints),
    tr('طول ریشه (سانتی‌متر): ', 'Starter length (cm): ') + num(parseValue(form.rootCm)),
    tr('طول میلگرد (متر): ', 'Bar length (m): ') + num(parseValue(form.barM)),
    form.location === 'karaj' ? tr('محل: کرج', 'Location: Karaj') : tr('محل: خارج از کرج', 'Location: outside Karaj'),
    tr('نیاز به داربست در ارتفاع، رمپ یا سقف تجاری: ', 'Scaffolding for height, ramp or commercial roof: ') + (form.difficultSite ? tr('بله', 'Yes') : tr('خیر', 'No')),
    tr('شرایط متفاوت در بخش‌های پروژه: ', 'Varying site conditions: ') + (form.mixedConditions ? tr('بله', 'Yes') : tr('خیر', 'No')),
  ]
  if (data.status === 'estimate') {
    lines.push(tr('برآورد اجرا: ', 'Estimated execution cost: ') + money(data.estimatedTotal))
    if (data.outsideTravel) lines.push(tr('هزینه رفت‌وآمد جداگانه بررسی می‌شود.', 'Travel is assessed separately.'))
  } else lines.push(tr('نیازمند بررسی کارشناس', 'Requires expert review'), ...data.reasons.map((reason) => reasonLabels.value[reason]))
  lines.push(tr('برآورد اولیه است و امکان اجرا به بررسی نقشه و مشخصات میلگرد بستگی دارد.', 'This is preliminary. Feasibility depends on the drawings and bar specifications.'))
  if (data.preview) lines.push(tr('پیش‌نمایش محلی، فاقد اعتبار استعلام', 'Local preview, not a quotation'))
  return lines.join('\n')
})
const whatsappLink = computed(() => whatsappHref(props.company.directPhone, summary.value))
function download() {
  const url = URL.createObjectURL(new Blob([summary.value], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'arcpol-forging-estimate.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <section id="forging-estimator" class="estimator" aria-labelledby="estimator-title">
    <div class="estimator-heading">
      <div>
        <span class="eyebrow">{{ tr('ابزار برآورد پروژه', 'PROJECT ESTIMATOR') }}</span>
        <h2 id="estimator-title">{{ embedded ? tr('محاسبه‌گر تعاملی فورجینگ', 'Interactive forging estimator') : tr('اطلاعات پروژه', 'Project details') }}</h2>
      </div>
      <p>{{ tr('طبقات و میلگردها را تغییر دهید و اثر آن را همان لحظه در مدل و برآورد ببینید. مقادیر اولیه نمونه‌اند و تعداد نهایی به نقشه سازه بستگی دارد.', 'Change floors and bars to see their effect on the model and estimate immediately. Initial values are examples. Final quantities depend on the structural drawings.') }}</p>
    </div>

    <div class="workspace">
    <form class="estimator-form" @submit.prevent="calculate()">
      <fieldset>
        <legend>{{ tr('۱. روش تعیین تعداد', '1. Quantity method') }}</legend>
        <div class="mode-options">
          <label><input v-model="form.mode" type="radio" value="floors">{{ tr('برآورد از طبقات و اعضا', 'Estimate from floors and members') }}</label>
          <label><input v-model="form.mode" type="radio" value="direct">{{ tr('تعداد سرجوش را می‌دانم', 'Enter joint count directly') }}</label>
        </div>
        <p v-if="form.mode === 'floors'" class="hint">{{ tr('فرض اولیه نمونه است. تعداد اعضا، تعداد و قطر میلگردها و شرایط اجرا را مطابق پروژه تغییر دهید.', 'The initial values are an example. Adjust member counts, bars, diameters and site conditions to match the project.') }}</p>
        <div v-if="form.mode === 'floors'" class="fields">
          <div class="field">
            <label for="forging-floors">{{ tr('تعداد طبقات ساختمان', 'Number of floors') }}</label>
            <div class="stepper">
              <button type="button" :aria-label="tr('کاهش طبقات', 'Decrease floors')" :disabled="parseValue(form.floors) <= 1" @click="changeFloors(-1)">−</button>
              <input id="forging-floors" v-model="form.floors" inputmode="numeric" placeholder="5" autocomplete="off">
              <button type="button" :aria-label="tr('افزایش طبقات', 'Increase floors')" :disabled="parseValue(form.floors) >= 500" @click="changeFloors(1)">+</button>
            </div>
          </div>
          <label>{{ tr('تعداد ترازهای دارای اتصال', 'Levels with joints') }}
            <input v-model="form.levels" inputmode="numeric" placeholder="4" autocomplete="off" @input="form.levelsEdited = true">
          </label>
          <p class="hint full">{{ tr('ترازها ابتدا یک کمتر از تعداد طبقات، با حداقل یک تراز، در نظر گرفته می‌شوند. تعداد واقعی ترازهای اتصال را طبق نقشه وارد کنید.', 'The initial level count is one less than the floor count, with a minimum of one. Adjust it to the actual number of joint levels shown on the drawings.') }}</p>
        </div>
        <div v-for="(item, index) in form.groups" :key="index" class="group">
          <div class="group-heading">
            <strong>{{ tr('گروه میلگرد', 'Bar group') }} {{ num(index + 1) }}</strong>
            <button v-if="form.groups.length > 1" type="button" class="text-button" @click="removeGroup(index)">{{ tr('حذف گروه', 'Remove group') }}</button>
          </div>
          <div class="fields">
            <div class="diameter-field full">
              <span>{{ tr('قطر میلگرد (میلی‌متر)', 'Bar diameter (mm)') }}</span>
              <div class="diameter-options" role="group" :aria-label="tr('انتخاب قطر میلگرد', 'Choose bar diameter')">
                <button v-for="d in diameters" :key="d" type="button" :aria-pressed="item.diameter === String(d)"
                  :disabled="item.otherDiameter === String(d)" @click="item.diameter = String(d)">
                  <i aria-hidden="true" :style="{ width: (d / 2 + 5) + 'px', height: (d / 2 + 5) + 'px' }"></i>{{ num(d) }}
                </button>
              </div>
            </div>
            <label>{{ tr('قطر دوم در تبدیل (اختیاری)', 'Second diameter for transition (optional)') }}
              <select v-model="item.otherDiameter">
                <option value="">{{ tr('بدون تبدیل', 'No transition') }}</option>
                <option v-for="d in diameters.filter((d) => String(d) !== item.diameter)" :key="d" :value="String(d)">{{ num(d) }}</option>
              </select>
            </label>
            <template v-if="form.mode === 'floors'">
              <label>{{ tr('تعداد اعضای مشابه در هر تراز', 'Similar members per level') }}
                <input v-model="item.members" inputmode="numeric" placeholder="12" autocomplete="off">
              </label>
              <label>{{ tr('تعداد میلگرد هر عضو در این قطر', 'Bars of this diameter per member') }}
                <input v-model="item.bars" inputmode="numeric" placeholder="12" autocomplete="off">
              </label>
            </template>
            <label v-else>{{ tr('تعداد سرجوش این گروه', 'Joint count for this group') }}
              <input v-model="item.count" inputmode="numeric" placeholder="200" autocomplete="off">
            </label>
          </div>
        </div>
        <button type="button" class="text-button" :disabled="form.groups.length >= 12" @click="addGroup">+ {{ tr('افزودن گروه با قطر دیگر', 'Add another bar group') }}</button>
        <p class="hint">{{ tr('برای تبدیل، قطر هر دو میلگرد را انتخاب کنید.', 'For a transition, select both diameters.') }}</p>
      </fieldset>

      <fieldset>
        <legend>{{ tr('۲. شرایط اجرا', '2. Site conditions') }}</legend>
        <div class="fields">
          <label>{{ tr('طول ریشه (سانتی‌متر)', 'Starter length (cm)') }}
            <input v-model="form.rootCm" inputmode="decimal" placeholder="80" autocomplete="off">
          </label>
          <label>{{ tr('طول میلگرد مورد اجرا (متر)', 'Bar length (m)') }}
            <input v-model="form.barM" inputmode="decimal" placeholder="3" autocomplete="off">
          </label>
          <label>{{ tr('محل پروژه', 'Project location') }}
            <select v-model="form.location">
              <option value="">{{ tr('انتخاب کنید', 'Select a location') }}</option>
              <option value="karaj">{{ tr('کرج', 'Karaj') }}</option>
              <option value="outside">{{ tr('خارج از کرج', 'Outside Karaj') }}</option>
            </select>
          </label>
        </div>
        <label class="check"><input v-model="form.difficultSite" type="checkbox">{{ tr('اجرا در ارتفاع، رمپ یا سقف تجاری با نیاز به داربست', 'Work at height, on a ramp or commercial roof requiring scaffolding') }}</label>
        <label class="check"><input v-model="form.mixedConditions" type="checkbox">{{ tr('شرایط اجرا در بخش‌های پروژه متفاوت است', 'Site conditions vary across the project') }}</label>
      </fieldset>
      <div class="form-actions">
        <button class="button button-dark" type="submit">{{ tr('محاسبه دوباره', 'Recalculate') }}</button>
        <button class="text-button" type="button" @click="reset">{{ tr('بازنشانی به نمونه', 'Reset to example') }}</button>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }} <a :href="contactHref">{{ tr('تماس با شرکت', 'Contact the company') }}</a></p>
    </form>
    <ForgingInteractivePreview :locale="locale" :value="currentValue" :lines="quantityLines" :total="jointTotal"
      :result="result" :busy="busy" :valid="canCalculate" :error="error" />
    </div>

    <div v-if="result" class="result" role="status" aria-live="polite">
      <p v-if="result.preview" class="preview">{{ tr('پیش‌نمایش محلی با تعرفهٔ تأییدنشده برای انتشار', 'Local preview using a tariff not approved for publication') }}</p>
      <h3>{{ result.status === 'estimate' ? tr('نتیجه برآورد', 'Estimate result') : tr('خلاصه پروژه برای استعلام', 'Project summary for quotation') }}</h3>
      <p>{{ tr('تعداد تقریبی سرجوش', 'Estimated joints') }} <strong>{{ num(result.totalJoints) }}</strong></p>
      <ul class="line-list">
        <li v-for="line in result.lines" :key="line.diameter">{{ tr('قطر', 'Diameter') }} {{ num(line.diameter) }} · {{ num(line.count) }} {{ tr('سرجوش', 'joints') }}</li>
      </ul>
      <template v-if="result.status === 'estimate'">
        <p>{{ tr('هزینه پایه اجرا', 'Base execution cost') }} <strong>{{ money(result.baseAmount) }}</strong></p>
        <p v-if="result.difficultyAmount">{{ tr('افزایش بابت شرایط اجرا', 'Site condition surcharge') }} <strong>{{ money(result.difficultyAmount) }}</strong></p>
        <p v-if="result.small" class="hint">{{ tr('حداقل هزینه اجرای این گروه اعمال شده است.', 'The minimum charge for this group has been applied.') }}</p>
        <p class="total">{{ tr('جمع برآورد اجرا', 'Estimated execution total') }} <strong>{{ money(result.estimatedTotal) }}</strong></p>
        <p v-if="result.outsideTravel" class="hint">{{ tr('هزینه رفت‌وآمد خارج از کرج جداگانه است و در جمع نیامده است.', 'Travel outside Karaj is separate and excluded from the total.') }}</p>
      </template>
      <ul v-else><li v-for="reason in result.reasons" :key="reason">{{ reasonLabels[reason] }}</li></ul>
      <p class="hint"><template v-if="dateLabel">{{ tr('مبنای تعرفه', 'Tariff date') }} {{ dateLabel }}. </template>{{ tr('امکان اجرا به بررسی نقشه و مشخصات میلگرد بستگی دارد. هزینه آزمایش، مالیات و کارهای خارج از اجرای اتصال جداگانه بررسی می‌شوند.', 'Feasibility depends on the drawings and bar specifications. Testing, taxes and work outside joint execution are assessed separately.') }}</p>
      <div class="form-actions">
        <a v-if="whatsappLink" class="button button-dark" :href="whatsappLink" target="_blank" rel="noopener noreferrer">{{ tr('آماده‌سازی پیام واتساپ', 'Prepare WhatsApp message') }}</a>
        <a :href="contactHref" class="text-button">{{ tr('درخواست استعلام', 'Request a quote') }}</a>
        <button type="button" class="text-button" @click="download">{{ tr('دریافت خلاصه', 'Download summary') }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.estimator { padding-top: var(--space-12); scroll-margin-top: 6rem; }
.estimator-heading { display: flex; justify-content: space-between; align-items: end; gap: var(--space-6); margin-bottom: var(--space-4); }
.estimator-heading h2 { margin: var(--space-2) 0 0; color: var(--brand-forest); font-size: var(--text-section-title); font-weight: 500; }
.estimator-heading p { max-width: 430px; margin: 0; color: var(--text-secondary); font-size: var(--text-small); }
.workspace { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, .94fr); align-items: start; gap: clamp(1rem, 2.4vw, 2rem); }
.estimator-form, .result { min-width: 0; padding: clamp(1rem, 2.5vw, 2rem); background: var(--surface-paper); border: 1px solid var(--border-subtle); border-radius: 16px; }
fieldset { min-width: 0; margin: 0 0 var(--space-6); padding: 0 0 var(--space-6); border: 0; border-bottom: 1px solid var(--border-subtle); }
legend, .group-heading strong { color: var(--brand-forest); font-weight: 600; }
legend { margin-bottom: var(--space-3); font-size: var(--text-card-title); }
.mode-options, .form-actions, .group-heading { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
.mode-options { margin-bottom: var(--space-4); }
.mode-options label, .check { display: flex; align-items: center; gap: .55rem; }
.mode-options label { padding: .6rem .9rem; border: 1px solid var(--border-subtle); }
input[type=radio], input[type=checkbox] { accent-color: var(--brand-green); width: 1.1rem; height: 1.1rem; flex: 0 0 auto; }
.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
.fields label, .field, .diameter-field { display: grid; align-content: start; gap: .4rem; min-width: 0; color: var(--text-primary); font-size: var(--text-small); }
.fields input, .fields select { box-sizing: border-box; width: 100%; min-width: 0; min-height: 44px; padding: .55rem .7rem; border: 1px solid var(--border-subtle); border-radius: 0; background: var(--surface-ivory); color: var(--text-primary); font: inherit; }
.fields input:focus-visible, .fields select:focus-visible, button:focus-visible, a:focus-visible { outline: 2px solid var(--brand-green); outline-offset: 2px; }
.stepper { display: grid; grid-template-columns: 38px minmax(0, 1fr) 38px; min-height: 44px; border: 1px solid var(--border-strong); border-radius: 8px; overflow: hidden; }
.stepper input { border: 0; text-align: center; padding-inline: .2rem; background: var(--surface-paper); }
.stepper button { border: 0; color: var(--brand-forest); background: var(--surface-soft); font: inherit; font-size: 1.25rem; cursor: pointer; }
.diameter-options { display: flex; flex-wrap: wrap; gap: .35rem; }
.diameter-options button { flex: 1 0 42px; display: grid; justify-items: center; align-content: center; gap: .2rem; min-height: 55px; border: 1px solid var(--border-subtle); border-radius: 8px; color: var(--text-secondary); background: white; font: inherit; font-size: .8rem; cursor: pointer; }
.diameter-options button[aria-pressed=true] { border-color: var(--brand-green); color: var(--brand-forest); background: var(--surface-mint); font-weight: 600; }
.diameter-options i { display: block; box-sizing: border-box; border: 2px solid #769481; border-radius: 50%; background: #e4eee6; }
.diameter-options button[aria-pressed=true] i { border-color: var(--brand-green); background: var(--brand-green); }
.full { grid-column: 1 / -1; }
.hint { color: var(--text-secondary); font-size: var(--text-caption); line-height: var(--line-reading); margin: var(--space-2) 0 0; }
.group { padding: var(--space-4); margin: var(--space-4) 0 var(--space-2); background: var(--surface-soft); }
.group-heading { justify-content: space-between; margin-bottom: var(--space-3); }
.text-button { border: 0; background: transparent; padding: .45rem .15rem; color: var(--brand-green); font: inherit; font-size: var(--text-small); text-decoration: underline; cursor: pointer; }
button:disabled { opacity: .6; cursor: not-allowed; }
.check { margin-top: var(--space-3); color: var(--text-secondary); font-size: var(--text-small); }
.error { color: #962e20; }
.error a { text-decoration: underline; }
.result { margin-top: var(--space-4); background: var(--surface-mint); }
.result h3 { margin: var(--space-2) 0; color: var(--brand-forest); }
.result p { margin-block: .4rem; }
.result strong { color: var(--brand-forest); margin-inline-start: .5rem; }
.preview { color: var(--text-secondary); font-size: var(--text-caption); }
.total { padding-block: .75rem; border-block: 1px solid var(--border-subtle); }
.line-list { margin-block: .5rem; }
.result .form-actions { margin-top: var(--space-4); }
@media (max-width: 900px) {
  .workspace { grid-template-columns: minmax(0, 1fr); }
  .workspace :deep(.preview-panel) { grid-row: 1; }
}
@media (max-width: 760px) {
  .estimator-heading { align-items: start; flex-direction: column; gap: var(--space-2); }
  .fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 480px) { .fields { grid-template-columns: 1fr; } .group { padding: var(--space-3); } }
</style>
