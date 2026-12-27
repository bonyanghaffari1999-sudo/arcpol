<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import { toLatinDigits } from '../../i18n/numbers.js'

const emit = defineEmits(['dirty-change'])
let snapshot = ''
const diameters = [18, 20, 22, 25, 28, 32]
const form = reactive({
  tariffDate: '', validThrough: '', smallCountLimit: '', smallAmount: '', difficultyPercent: '',
  rates: Object.fromEntries(diameters.map((d) => [d, ''])),
})
const loading = ref(true)
const saving = ref(false)
const message = ref('')
const error = ref('')
function fill(tariff) {
  if (!tariff) return
  for (const key of ['tariffDate', 'validThrough', 'smallCountLimit', 'smallAmount', 'difficultyPercent']) {
    form[key] = tariff[key] == null ? '' : String(tariff[key])
  }
  for (const d of diameters) form.rates[d] = String(tariff.rates[d])
  snapshot = JSON.stringify(form)
  emit('dirty-change', false)
}
async function load() {
  loading.value = true
  snapshot = JSON.stringify(form)
  error.value = ''
  try {
    const response = await fetch('/api/admin/forging-tariff')
    if (!response.ok) throw new Error()
    fill((await response.json()).tariff)
  } catch { error.value = 'دریافت تعرفه محلی انجام نشد.' }
  finally { loading.value = false }
}
function number(value) {
  const text = toLatinDigits(value).replace(/[٬,\s]/g, '')
  return /^\d+$/.test(text) ? Number(text) : null
}
async function save() {
  error.value = ''
  message.value = ''
  saving.value = true
  try {
    const body = {
      tariffDate: form.tariffDate, validThrough: form.validThrough || null,
      smallCountLimit: number(form.smallCountLimit), smallAmount: number(form.smallAmount),
      difficultyPercent: number(form.difficultyPercent),
      rates: Object.fromEntries(diameters.map((d) => [d, number(form.rates[d])])),
    }
    const response = await fetch('/api/admin/forging-tariff', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (!response.ok) throw new Error()
    fill((await response.json()).tariff)
    message.value = 'پیش‌نویس تعرفه در فایل خصوصی سامانه ذخیره شد. تأیید انتشار غیرفعال است.'
  } catch { error.value = 'ذخیره انجام نشد. تاریخ و همهٔ اعداد تعرفه را بررسی کنید.' }
  finally { saving.value = false }
}
watch(form, () => { if (!loading.value) emit('dirty-change', JSON.stringify(form) !== snapshot) }, { deep: true })
onMounted(load)
</script>

<template>
  <section class="tariff-editor" dir="rtl">
    <div class="record-list-head">
      <div><span class="admin-eyebrow">اطلاعات محلی و خصوصی</span><h2>تعرفه محاسبه‌گر فورجینگ</h2>
      <p>مبالغ به تومان هستند. ذخیره فقط پیش‌نویس خصوصی را تغییر می‌دهد و مجوز انتشار ایجاد نمی‌کند.</p></div>
    </div>
    <p v-if="loading" role="status">در حال دریافت تعرفه…</p>
    <form v-else @submit.prevent="save">
      <div class="tariff-fields">
        <label>تاریخ مبنای تعرفه (میلادی)<input v-model="form.tariffDate" type="date" required></label>
        <label>اعتبار تا (اختیاری، میلادی)<input v-model="form.validThrough" type="date"></label>
        <label v-for="d in diameters" :key="d">نرخ هر سرجوش قطر {{ d }} (تومان)
          <input v-model="form.rates[d]" inputmode="numeric" required>
        </label>
        <label>آستانه تعداد برای حداقل هزینه (کمتر از)<input v-model="form.smallCountLimit" inputmode="numeric" required></label>
        <label>حداقل هزینه برای قطرهای ۱۸ و ۲۰ (تومان)<input v-model="form.smallAmount" inputmode="numeric" required></label>
        <label>درصد افزایش بابت یک شرط دشواری<input v-model="form.difficultyPercent" inputmode="numeric" required></label>
      </div>
      <button class="admin-button admin-button-primary" type="submit" :disabled="saving">ذخیره پیش‌نویس تعرفه</button>
    </form>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.tariff-editor { color: var(--text-primary); }
.tariff-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 1rem; margin-block: 1rem; }
.tariff-fields label { display: grid; gap: .4rem; font-size: .9rem; }
.tariff-fields input { min-height: 44px; min-width: 0; padding: .5rem; border: 1px solid var(--border-subtle); background: var(--surface-paper); color: var(--text-primary); font: inherit; }
.tariff-fields input:focus-visible { outline: 2px solid var(--brand-green); outline-offset: 2px; }
</style>
