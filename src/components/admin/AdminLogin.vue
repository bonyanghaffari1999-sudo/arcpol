<script setup>
import { ref } from 'vue'

const props = defineProps({
  locale: { type: String, default: 'fa' },
  logoImage: { type: String, default: '/images/logo-w.svg' },
  error: { type: String, default: '' },
  loading: { type: Boolean, default: false },
})
const emit = defineEmits(['login'])
const username = ref('')
const password = ref('')
const visible = ref(false)
const isEnglish = () => props.locale === 'en'

function submit() {
  emit('login', { username: username.value, password: password.value })
}
</script>

<template>
  <section class="admin-login" :lang="isEnglish() ? 'en' : 'fa'" :dir="isEnglish() ? 'ltr' : 'rtl'">
    <div class="admin-login-shell">
      <aside class="admin-login-brand">
        <img :src="logoImage" alt="ARCPOL" class="admin-login-logo">
        <span class="admin-login-kicker">{{ isEnglish() ? 'ARCPOL · ADMINISTRATION' : 'ARCPOL · مدیریت سایت' }}</span>
        <h1>{{ isEnglish() ? 'A clear view of every detail.' : 'مدیریت دقیق، با نگاهی روشن.' }}</h1>
        <p>{{ isEnglish() ? 'Sign in to manage the site, projects and company information.' : 'برای مدیریت محتوای سایت، پروژه‌ها و اطلاعات شرکت وارد شوید.' }}</p>
        <div class="admin-login-brand-line"><span>ENGINEERING</span><i></i><span>CONSTRUCTION</span></div>
      </aside>

      <div class="admin-login-form-wrap">
        <span class="admin-login-step">01 <span>{{ isEnglish() ? 'SECURE ACCESS' : 'ورود امن' }}</span></span>
        <h2>{{ isEnglish() ? 'Welcome back' : 'خوش آمدید' }}</h2>
        <p class="admin-login-intro">{{ isEnglish() ? 'Enter your administration credentials to continue.' : 'برای ادامه، نام کاربری و گذرواژهٔ پنل را وارد کنید.' }}</p>

        <form class="admin-login-form" @submit.prevent="submit">
          <label>
            <span>{{ isEnglish() ? 'Username' : 'نام کاربری' }}</span>
            <input v-model="username" name="username" type="text" autocomplete="username" required autofocus :placeholder="isEnglish() ? 'Your username' : 'نام کاربری پنل'">
          </label>
          <label>
            <span>{{ isEnglish() ? 'Password' : 'گذرواژه' }}</span>
            <span class="admin-login-password">
              <input v-model="password" name="password" :type="visible ? 'text' : 'password'" autocomplete="current-password" required :placeholder="isEnglish() ? 'Your password' : 'گذرواژهٔ پنل'">
              <button type="button" class="admin-login-reveal" :aria-label="visible ? (isEnglish() ? 'Hide password' : 'پنهان‌کردن گذرواژه') : (isEnglish() ? 'Show password' : 'نمایش گذرواژه')" @click="visible = !visible">{{ visible ? (isEnglish() ? 'Hide' : 'پنهان') : (isEnglish() ? 'Show' : 'نمایش') }}</button>
            </span>
          </label>
          <p v-if="error" class="admin-login-error" role="alert">{{ error }}</p>
          <button class="admin-login-submit" type="submit" :disabled="loading">
            <span>{{ loading ? (isEnglish() ? 'Signing in…' : 'در حال ورود…') : (isEnglish() ? 'Sign in securely' : 'ورود به پنل') }}</span><span aria-hidden="true">↗</span>
          </button>
        </form>
        <p class="admin-login-foot">{{ isEnglish() ? 'ARCPOL · Engineering & Construction' : 'گروه مهندسین مشاور غفاری · مهندسی و ساخت' }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.admin-login { min-height: calc(100vh - 112px); display: grid; place-items: center; padding: clamp(24px, 5vw, 72px) 20px; background: var(--surface-ivory); }
.admin-login-shell { width: min(100%, 1040px); min-height: 570px; display: grid; grid-template-columns: .92fr 1.08fr; overflow: hidden; border: 1px solid var(--border-subtle); border-radius: 26px; background: var(--surface-paper); box-shadow: 0 24px 70px rgb(23 57 43 / 9%); }
.admin-login-brand { position: relative; display: flex; flex-direction: column; justify-content: center; padding: clamp(32px, 5vw, 66px); overflow: hidden; background: #17392b; color: #fff; }
.admin-login-brand::after { position: absolute; inset-inline-end: -120px; bottom: -180px; width: 390px; height: 390px; border: 1px solid rgb(219 234 221 / 15%); border-radius: 50%; box-shadow: 0 0 0 36px rgb(219 234 221 / 4%), 0 0 0 72px rgb(219 234 221 / 3%); content: ''; pointer-events: none; }
.admin-login-logo { width: 116px; max-height: 74px; object-fit: contain; object-position: right center; margin-bottom: 54px; }
.admin-login-kicker, .admin-login-step, .admin-login-brand-line { font-family: var(--font-mono, monospace); font-size: .73rem; letter-spacing: .12em; }
.admin-login-kicker { color: #b8cdbd; }
.admin-login-brand h1 { max-width: 430px; margin: 22px 0 12px; font-size: clamp(2rem, 3.8vw, 3.1rem); font-weight: 500; line-height: 1.55; }
.admin-login-brand > p { max-width: 380px; margin: 0; color: #cedbd1; font-size: 1rem; line-height: 2; }
.admin-login-brand-line { display: flex; align-items: center; gap: 12px; margin-top: 56px; color: #a7bba9; font-size: .62rem; }
.admin-login-brand-line i { width: 30px; height: 1px; background: #728c79; }
.admin-login-form-wrap { display: flex; flex-direction: column; justify-content: center; padding: clamp(32px, 6vw, 76px); }
.admin-login-step { display: flex; align-items: center; gap: 12px; color: #47785d; }
.admin-login-step > span { color: #8d9990; font-family: inherit; letter-spacing: .02em; }
.admin-login-form-wrap h2 { margin: 32px 0 4px; color: #17392b; font-size: clamp(1.8rem, 3vw, 2.45rem); font-weight: 600; }
.admin-login-intro { margin: 0; color: #68766d; line-height: 1.9; }
.admin-login-form { display: grid; gap: 22px; margin-top: 34px; }
.admin-login-form label { display: grid; gap: 9px; color: #294638; font-size: .9rem; font-weight: 600; }
.admin-login-form input { width: 100%; min-height: 52px; padding: 12px 14px; border: 1px solid var(--border-subtle); border-radius: 9px; outline: none; background: var(--surface-sand-tint); color: var(--text-primary); font: inherit; font-weight: 400; }
.admin-login-form input:focus { border-color: #47785d; box-shadow: 0 0 0 3px rgb(71 120 93 / 12%); }
.admin-login-password { position: relative; display: block; }
.admin-login-password input { padding-inline-end: 72px; }
.admin-login-reveal { position: absolute; inset-inline-end: 12px; top: 50%; transform: translateY(-50%); border: 0; background: transparent; color: #47785d; font: inherit; font-size: .78rem; cursor: pointer; }
.admin-login-error { margin: -6px 0 0; color: #a43d38; font-size: .88rem; }
.admin-login-submit { display: flex; align-items: center; justify-content: space-between; min-height: 54px; padding: 0 18px; border: 0; border-radius: 9px; background: #244b38; color: white; font: inherit; font-weight: 600; cursor: pointer; transition: background .2s ease, transform .2s ease; }
.admin-login-submit:hover:not(:disabled) { transform: translateY(-1px); background: #17392b; }
.admin-login-submit:disabled { opacity: .7; cursor: wait; }
.admin-login-foot { margin: 34px 0 0; padding-top: 18px; border-top: 1px solid var(--border-subtle); color: var(--text-subtle); font-size: .76rem; }
@media (max-width: 720px) { .admin-login { min-height: calc(100vh - 92px); padding: 18px 14px 28px; } .admin-login-shell { grid-template-columns: 1fr; min-height: auto; border-radius: 18px; } .admin-login-brand { min-height: 225px; padding: 26px 26px 30px; } .admin-login-logo { width: 86px; max-height: 54px; margin-bottom: 22px; } .admin-login-brand h1 { max-width: 360px; margin: 12px 0 5px; font-size: 1.65rem; } .admin-login-brand > p { font-size: .86rem; } .admin-login-brand-line { display: none; } .admin-login-form-wrap { padding: 30px 26px; } .admin-login-form-wrap h2 { margin-top: 22px; font-size: 1.8rem; } .admin-login-form { gap: 18px; margin-top: 25px; } .admin-login-foot { margin-top: 26px; } }
@media (prefers-reduced-motion: reduce) { .admin-login-submit { transition: none; } }
</style>
