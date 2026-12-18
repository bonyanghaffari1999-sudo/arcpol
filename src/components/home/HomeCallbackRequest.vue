<script setup>
import { nextTick, ref } from 'vue'
import { trackEvent } from '../../tracking.js'
import { termsVersion } from '../../terms-version.js'

const props = defineProps({
  locale: { type: String, default: 'fa' },
})

const state = ref('idle')
const detailsElement = ref(null)
const phoneInput = ref(null)

async function openRequest() {
  state.value = 'idle'
  await nextTick()
  if (!detailsElement.value) return
  detailsElement.value.open = true
  detailsElement.value.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'center',
  })
  await nextTick()
  phoneInput.value?.focus({ preventScroll: true })
}

defineExpose({ openRequest })

async function submitRequest(event) {
  if (state.value === 'saving') return
  const form = event.currentTarget
  const formData = new FormData(form)
  state.value = 'saving'
  try {
    const response = await fetch('/api/contact-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: String(formData.get('name') || ''),
        phone: String(formData.get('phone') || ''),
        service: String(formData.get('service') || ''),
        details: String(formData.get('details') || ''),
        termsAccepted: formData.get('termsAccepted') === termsVersion,
        termsVersion,
      }),
    })
    if (!response.ok) throw new Error('contact-request-save-failed')
    form.reset()
    state.value = 'saved'
  } catch {
    state.value = 'unavailable'
    return
  }

  trackEvent('generate_lead', { origin: 'homepage_consultation' })
}
</script>

<template>
  <section class="home-callback page-container" :aria-label="locale === 'en' ? 'Consultation request' : 'درخواست مشاوره'">
    <details id="consultation-request" ref="detailsElement" class="callback-details">
      <summary>
        <span class="callback-summary-icon" aria-hidden="true"><SiteIcon name="arrow-up-right" /></span>
        <span class="callback-summary-copy"><strong>{{ locale === 'en' ? 'Request a consultation' : 'درخواست مشاوره' }}</strong><small>{{ locale === 'en' ? 'Leave your number and our team will follow up about your project.' : 'شماره‌تان را وارد کنید تا برای گفت‌وگو دربارهٔ پروژه با شما تماس بگیریم.' }}</small></span>
        <span class="callback-summary-toggle" aria-hidden="true"><SiteIcon name="plus" /></span>
      </summary>
      <form v-if="state !== 'saved'" class="callback-form" @submit.prevent="submitRequest">
        <div class="callback-fields">
          <label>{{ locale === 'en' ? 'Phone number' : 'شمارهٔ تماس' }} <span aria-hidden="true">*</span><input ref="phoneInput" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="32" :placeholder="locale === 'en' ? 'Phone number' : 'مثلاً ۰۹۱۲…'" required></label>
          <label>{{ locale === 'en' ? 'Name' : 'نام' }} <small>{{ locale === 'en' ? 'Optional' : 'اختیاری' }}</small><input name="name" autocomplete="name" maxlength="80" :placeholder="locale === 'en' ? 'Your name' : 'نام شما'"></label>
          <label>{{ locale === 'en' ? 'Topic' : 'موضوع گفت‌وگو' }} <small>{{ locale === 'en' ? 'Optional' : 'اختیاری' }}</small>
            <select name="service">
              <option value="">{{ locale === 'en' ? 'Not selected' : 'انتخاب نشده' }}</option>
              <option value="طراحی و تهیهٔ نقشه">{{ locale === 'en' ? 'Design and drawings' : 'طراحی و تهیهٔ نقشه' }}</option><option value="نظارت">{{ locale === 'en' ? 'Supervision' : 'نظارت' }}</option><option value="اجرا و ساخت">{{ locale === 'en' ? 'Construction' : 'اجرا و ساخت' }}</option><option value="آزمایش و ژئوتکنیک">{{ locale === 'en' ? 'Testing and geotechnics' : 'آزمایش و ژئوتکنیک' }}</option><option value="سایر خدمات">{{ locale === 'en' ? 'Other services' : 'سایر خدمات' }}</option>
            </select>
          </label>
          <label class="callback-note">{{ locale === 'en' ? 'Short note' : 'توضیح کوتاه' }} <small>{{ locale === 'en' ? 'Optional' : 'اختیاری' }}</small><input name="details" maxlength="500" :placeholder="locale === 'en' ? 'Preferred time or a short note' : 'زمان مناسب یا شرح کوتاه درخواست'"></label>
        </div>
        <div class="callback-terms"><input id="callback-terms-acceptance" type="checkbox" name="termsAccepted" :value="termsVersion" required><label for="callback-terms-acceptance">{{ locale === 'en' ? 'I accept the terms and consent to storing and using my details to follow up this request as described in the privacy notice.' : 'شرایط را می‌پذیرم و با ذخیره و استفاده از اطلاعاتم برای پیگیری این درخواست، طبق متن حریم خصوصی، موافقم.' }}</label><a :href="locale === 'en' ? '/en/terms/' : '/terms/'" target="_blank" rel="noopener noreferrer">{{ locale === 'en' ? 'Read terms' : 'مشاهدهٔ شرایط' }}</a></div>
        <div class="callback-submit-row">
          <button class="button button-dark" type="submit" :disabled="state === 'saving'"><template v-if="state === 'saving'">{{ locale === 'en' ? 'Submitting…' : 'در حال ثبت درخواست…' }}</template><template v-else>{{ locale === 'en' ? 'Submit request' : 'ثبت درخواست' }}</template> <span aria-hidden="true"><SiteIcon name="arrow-up-right" /></span></button>
          <p>{{ locale === 'en' ? 'Your contact details and note will be stored in the admin panel so our team can follow up.' : 'شماره و توضیحات شما برای پیگیری در پنل مدیریت مجموعه ثبت می‌شود.' }}</p>
        </div>
        <p v-if="state === 'unavailable'" class="callback-message" role="alert">{{ locale === 'en' ? 'Your request could not be saved. Please try again or contact us from the contact page.' : 'درخواست شما ثبت نشد؛ لطفاً دوباره تلاش کنید یا از صفحهٔ تماس با ما پیام دهید.' }}</p>
      </form>
      <div v-else class="callback-success">
        <p role="status">{{ locale === 'en' ? 'Your consultation request was submitted. The team will follow up using the phone number you provided.' : 'درخواست مشاوره ثبت شد. همکاران ما با شماره‌ای که وارد کردید پیگیری می‌کنند.' }}</p>
        <button class="text-link" type="button" @click="state = 'idle'">{{ locale === 'en' ? 'Submit another request' : 'ثبت درخواست دیگر' }}</button>
      </div>
    </details>
  </section>
</template>

<style scoped>
.home-callback { margin-block: 8px 34px; }
.callback-details { border: 1px solid var(--border-subtle); background: var(--surface-paper); }
.callback-details summary { min-height: 78px; display: flex; align-items: center; gap: var(--space-4); padding: 14px 20px; cursor: pointer; list-style: none; }
.callback-details summary::-webkit-details-marker { display: none; }
.callback-summary-icon { width: 38px; height: 38px; display: grid; flex: 0 0 auto; place-items: center; border: 1px solid var(--border-strong); color: var(--brand-forest); font-size: 18px; }
.callback-summary-copy { display: grid; gap: 3px; }
.callback-summary-copy strong { font-size: var(--text-body); font-weight: 600; }
.callback-summary-copy small { color: var(--text-secondary); font-size: var(--text-small); }
.callback-summary-toggle { margin-inline-start: auto; color: var(--brand-green); font-size: 22px; transition: transform var(--duration-fast) ease; }
.callback-details[open] .callback-summary-toggle { transform: rotate(45deg); }
.callback-form { padding: 0 20px 20px; border-top: 1px solid var(--border-subtle); }
.callback-fields { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-4); padding-block: var(--space-4); }
.callback-fields label { display: grid; gap: 6px; color: var(--text-secondary); font-size: var(--text-small); }
.callback-fields label > span { color: var(--status-danger); }
.callback-fields label > small { display: inline; color: var(--text-subtle); font-weight: 400; }
.callback-fields input, .callback-fields select { width: 100%; min-height: 44px; padding: 9px 11px; border: 1px solid var(--border-subtle); border-radius: var(--radius-control); background: var(--surface-ivory); color: var(--text-primary); font-size: var(--text-small); }
.callback-fields input:focus, .callback-fields select:focus { border-color: var(--focus-ring); outline: 2px solid var(--focus-ring); outline-offset: 1px; }
.callback-terms { display: flex; align-items: flex-start; gap: 9px; padding-block: 0 var(--space-4); color: var(--text-secondary); font-size: var(--text-caption); line-height: 1.8; }
.callback-terms input { width: 16px; height: 16px; flex: 0 0 auto; margin: 2px 0 0; accent-color: var(--brand-green); }
.callback-terms label { flex: 0 1 auto; cursor: pointer; }
.callback-terms a { color: var(--brand-forest); text-decoration: underline; text-underline-offset: 3px; }
.callback-note { grid-column: 1 / -1; }
.callback-submit-row { display: flex; align-items: center; gap: var(--space-4); }
.callback-submit-row p { max-width: 520px; margin: 0; color: var(--text-subtle); font-size: var(--text-caption); line-height: 1.8; }
.callback-success { display: grid; justify-items: start; gap: var(--space-3); padding: var(--space-4) 20px; border-top: 1px solid var(--border-subtle); }
.callback-success p { margin: 0; color: var(--brand-forest); line-height: var(--line-body); }
.callback-message { margin: var(--space-3) 0 0; color: var(--status-danger); font-size: var(--text-small); }
.callback-message.is-success { color: var(--brand-forest); }
.button:disabled { cursor: wait; opacity: .65; }
@media (max-width: 760px) {
  .home-callback { margin-bottom: var(--space-6); }
  .callback-details summary { padding-inline: 14px; }
  .callback-form { padding-inline: 14px; }
  .callback-success { padding-inline: 14px; }
  .callback-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .callback-submit-row { align-items: flex-start; flex-direction: column; }
}
@media (max-width: 480px) {
  .callback-fields { grid-template-columns: 1fr; }
  .callback-note { grid-column: auto; }
  .callback-summary-copy small { line-height: 1.7; }
}
</style>
