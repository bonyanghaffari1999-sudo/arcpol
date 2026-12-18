<script setup>
import AdminSectionHeader from './AdminSectionHeader.vue'

import { computed, onMounted, ref, watch } from 'vue'

const emit = defineEmits(['dirty-change'])

const emptySettings = () => ({
  hasApiKey: false,
  enabled: false,
  lineNumber: '',
  autoNotify: false,
  notificationPhone: '',
  notificationTemplate: 'درخواست تازه از سایت\nنام: {name}\nشماره: {phone}\nموضوع: {service}\nپیام: {details}',
})

const settings = ref(emptySettings())
const savedSettings = ref(emptySettings())
const apiKey = ref('')
const removeApiKey = ref(false)
const testMobile = ref('')
const testMessage = ref('این یک پیامک آزمایشی از پنل مدیریت سایت است.')
const account = ref(null)
const loading = ref(true)
const saving = ref(false)
const checking = ref(false)
const sending = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

function snapshot(value) {
  return JSON.stringify({
    enabled: value.enabled,
    lineNumber: value.lineNumber,
    autoNotify: value.autoNotify,
    notificationPhone: value.notificationPhone,
    notificationTemplate: value.notificationTemplate,
  })
}

const dirty = computed(() => snapshot(settings.value) !== snapshot(savedSettings.value) || Boolean(apiKey.value) || removeApiKey.value)
const canCheck = computed(() => settings.value.hasApiKey || Boolean(apiKey.value.trim()))

watch(dirty, (value) => emit('dirty-change', value), { immediate: true })

async function request(url, options) {
  const response = await fetch(url, options)
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'درخواست انجام نشد.')
  return result
}

async function loadSettings() {
  loading.value = true
  errorMessage.value = ''
  try {
    const result = await request('/api/admin/sms/settings', { cache: 'no-store' })
    settings.value = { ...emptySettings(), ...result, notificationTemplate: result.notificationTemplate || emptySettings().notificationTemplate }
    savedSettings.value = { ...settings.value }
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    loading.value = false
  }
}

async function saveSettings() {
  saving.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    const result = await request('/api/admin/sms/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...settings.value, apiKey: apiKey.value, removeApiKey: removeApiKey.value }),
    })
    settings.value = { ...emptySettings(), ...result }
    savedSettings.value = { ...settings.value }
    apiKey.value = ''
    removeApiKey.value = false
    successMessage.value = 'تنظیمات پیامک ذخیره شد.'
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    saving.value = false
  }
}

async function checkAccount() {
  checking.value = true
  errorMessage.value = ''
  successMessage.value = ''
  account.value = null
  try {
    if (apiKey.value.trim() || dirty.value) await saveSettings()
    if (errorMessage.value) return
    account.value = await request('/api/admin/sms/account', { cache: 'no-store' })
    if (!settings.value.lineNumber && account.value.lines.length) settings.value.lineNumber = account.value.lines[0]
    successMessage.value = 'اتصال برقرار است؛ خط ارسال و اعتبار حساب دریافت شد.'
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    checking.value = false
  }
}

async function sendTest() {
  sending.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    if (dirty.value || apiKey.value.trim()) await saveSettings()
    if (errorMessage.value) return
    await request('/api/admin/sms/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: testMobile.value, messageText: testMessage.value }),
    })
    successMessage.value = 'پیامک آزمایشی برای ارسال ثبت شد.'
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    sending.value = false
  }
}

onMounted(loadSettings)
</script>

<template>
  <section class="sms-settings">
    <AdminSectionHeader title="تنظیم پیامک‌های سایت" eyebrow="اتصال امن به سرویس پیامک" icon="i-lucide-message-square"
      description="کلید API پنل SMS.ir را وارد کنید. کلید فقط روی سرور ذخیره می‌شود.">
      <template #actions><UBadge :color="settings.enabled ? 'success' : 'neutral'" variant="subtle">{{ settings.enabled ? 'ارسال فعال' : 'ارسال غیرفعال' }}</UBadge></template>
    </AdminSectionHeader>

    <p v-if="loading" class="sms-message" role="status">در حال دریافت تنظیمات پیامک…</p>
    <template v-else>
      <p v-if="errorMessage" class="sms-message is-error" role="alert">{{ errorMessage }}</p>
      <p v-if="successMessage" class="sms-message is-success" role="status">{{ successMessage }}</p>

      <div class="sms-card">
        <div class="sms-card-head">
          <div><h3>اتصال SMS.ir</h3><p>در پنل SMS.ir از بخش برنامه‌نویسان یک کلید API بسازید و خط ارسال فعال را انتخاب کنید.</p></div>
          <div class="sms-links"><a href="https://sms.ir/web-service/" target="_blank" rel="noreferrer">پنل SMS.ir</a><a href="https://api.sms.ir/swagger/index.html" target="_blank" rel="noreferrer">مستندات API</a></div>
        </div>

        <label class="sms-field">
          کلید API
          <input v-model="apiKey" type="password" dir="ltr" autocomplete="new-password" :placeholder="settings.hasApiKey ? 'کلید ذخیره شده؛ برای تغییر، کلید تازه را وارد کنید' : 'کلید API را اینجا وارد کنید'">
          <small>{{ settings.hasApiKey ? 'یک کلید به‌صورت امن ذخیره شده است.' : 'پس از ذخیره، مقدار کلید در صفحه نمایش داده نمی‌شود.' }}</small>
        </label>
        <label v-if="settings.hasApiKey" class="sms-check sms-remove-key"><input v-model="removeApiKey" type="checkbox"><span>با ذخیره، کلید ذخیره‌شده حذف شود</span></label>

        <div class="sms-form-grid">
          <label class="sms-field">
            شمارهٔ خط ارسال
            <input v-model="settings.lineNumber" list="sms-ir-sender-lines" inputmode="numeric" dir="ltr" placeholder="بعد از بررسی اتصال، یک خط انتخاب کنید">
            <datalist id="sms-ir-sender-lines"><option v-for="line in account?.lines || []" :key="line" :value="line"></option></datalist>
          </label>
          <div class="sms-account-check">
            <button class="admin-button admin-button-secondary" type="button" :disabled="checking || !canCheck" @click="checkAccount">{{ checking ? 'در حال بررسی…' : 'بررسی اتصال و دریافت خط‌ها' }}</button>
            <span v-if="account">اعتبار: {{ Number(account.credit || 0).toLocaleString('fa-IR') }} · {{ account.lines.length.toLocaleString('fa-IR') }} خط فعال</span>
          </div>
        </div>

        <label class="sms-check sms-enable"><input v-model="settings.enabled" type="checkbox"><span><strong>فعال‌کردن ارسال پیامک</strong><small>برای ارسال آزمایشی یا اعلان خودکار، این گزینه را روشن و ذخیره کنید.</small></span></label>
      </div>

      <div class="sms-card">
        <div class="sms-card-head">
          <div><h3>اعلان ثبت درخواست تماس</h3><p>با ثبت فرم تماس سایت، یک پیامک اطلاع‌رسانی برای مدیر می‌فرستد. به متقاضی پیامک نمی‌فرستد.</p></div>
        </div>
        <label class="sms-check sms-enable"><input v-model="settings.autoNotify" type="checkbox"><span><strong>اعلان خودکار برای مدیر</strong><small>فقط پس از ثبت موفق درخواست در سایت اجرا می‌شود.</small></span></label>
        <div class="sms-form-grid">
          <label class="sms-field">موبایل مدیر برای دریافت اعلان<input v-model="settings.notificationPhone" inputmode="tel" dir="ltr" placeholder="09123456789"></label>
          <label class="sms-field sms-template">متن اعلان
            <textarea v-model="settings.notificationTemplate" rows="5" maxlength="500"></textarea>
            <small>جای‌گذاری متغیرها: {name} نام، {phone} شماره، {service} موضوع، {details} توضیحات · {{ settings.notificationTemplate.length.toLocaleString('fa-IR') }}/۵۰۰</small>
          </label>
        </div>
      </div>

      <div class="sms-card">
        <div class="sms-card-head"><div><h3>ارسال آزمایشی</h3><p>این دکمه یک پیام واقعی می‌فرستد و ممکن است از اعتبار حساب کم کند. پیامک باید فعال و ذخیره شده باشد.</p></div></div>
        <div class="sms-form-grid">
          <label class="sms-field">شمارهٔ دریافت‌کننده<input v-model="testMobile" inputmode="tel" dir="ltr" placeholder="09123456789"></label>
          <label class="sms-field sms-template">متن پیامک<textarea v-model="testMessage" rows="3" maxlength="500"></textarea></label>
        </div>
        <div class="sms-actions">
          <button class="admin-button admin-button-primary" type="button" :disabled="sending || !settings.enabled || !settings.hasApiKey || !settings.lineNumber" @click="sendTest">{{ sending ? 'در حال ارسال…' : 'ارسال پیامک آزمایشی' }}</button>
          <button class="admin-button admin-button-secondary" type="button" :disabled="saving || !dirty" @click="saveSettings">{{ saving ? 'در حال ذخیره…' : 'ذخیرهٔ تنظیمات' }}</button>
        </div>
      </div>

      <p class="sms-footnote">متن اعلان و کلید API در فایل خصوصی سرور ذخیره می‌شوند. ارسال گروهی و پیامک تبلیغاتی در این بخش فعال نیست.</p>
    </template>
  </section>
</template>

<style scoped>
.sms-settings { grid-column: 2 / -1; display: grid; align-content: start; gap: var(--space-4); min-width: 0; padding: var(--space-6); }
.sms-head, .sms-card-head, .sms-actions { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); }
.sms-head h2 { margin: var(--space-1) 0; color: var(--text-primary); font-size: var(--text-section-title); }
.sms-head p, .sms-card p, .sms-footnote { margin: 0; color: var(--text-secondary); font-size: var(--text-small); line-height: var(--line-body); }
.sms-status { flex: 0 0 auto; padding: var(--space-2) var(--space-3); border: 1px solid var(--border-subtle); color: var(--text-secondary); font-size: var(--text-caption); }
.sms-status.is-on { border-color: var(--brand-sage); background: var(--surface-mint); color: var(--brand-forest); }
.sms-message { margin: 0; padding: var(--space-3) var(--space-4); border-inline-start: 3px solid var(--brand-green); background: var(--surface-mint); color: var(--brand-forest); }
.sms-message.is-error { border-color: var(--status-danger); background: var(--surface-danger); color: var(--status-danger); }
.sms-message.is-success { border-color: var(--brand-green); }
.sms-card { display: grid; gap: var(--space-4); padding: var(--space-5); border: 1px solid var(--border-subtle); background: var(--surface-paper); }
.sms-card h3 { margin: 0 0 var(--space-1); color: var(--text-primary); font-size: var(--text-body); }
.sms-card-head { align-items: center; }
.sms-links { display: flex; flex: 0 0 auto; flex-wrap: wrap; gap: var(--space-3); }
.sms-links a { color: var(--brand-forest); font-size: var(--text-small); }
.sms-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); }
.sms-field { display: grid; align-content: start; gap: var(--space-2); min-width: 0; color: var(--text-primary); font-size: var(--text-small); }
.sms-field input, .sms-field textarea { width: 100%; min-width: 0; min-height: 44px; padding: var(--space-2) var(--space-3); border: 1px solid var(--border-subtle); border-radius: var(--radius-control); background: var(--surface-paper); color: var(--text-primary); font: inherit; font-size: var(--text-body); line-height: var(--line-body); }
.sms-field input[dir="ltr"] { text-align: left; font-family: var(--font-mono); }
.sms-field textarea { resize: vertical; }
.sms-field small, .sms-check small { color: var(--text-secondary); font-size: var(--text-caption); line-height: var(--line-body); }
.sms-account-check { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
.sms-account-check span { color: var(--text-secondary); font-size: var(--text-small); }
.sms-check { display: flex; align-items: flex-start; gap: var(--space-3); color: var(--text-primary); font-size: var(--text-small); }
.sms-check input { flex: 0 0 auto; width: 18px; height: 18px; margin-top: 2px; accent-color: var(--brand-forest); }
.sms-enable span { display: grid; gap: var(--space-1); }
.sms-remove-key { color: var(--status-danger); }
.sms-actions { align-items: center; justify-content: flex-start; flex-wrap: wrap; }
.sms-footnote { padding-inline: var(--space-1); }
@media (max-width: 900px) { .sms-settings { grid-column: 1 / -1; padding: var(--space-4); } }
@media (max-width: 620px) { .sms-form-grid { grid-template-columns: 1fr; } .sms-head, .sms-card-head { flex-wrap: wrap; } .sms-card { padding: var(--space-4); } }
</style>
