<script setup>
import PageIntro from '../patterns/PageIntro.vue'
import { termsVersion } from '../../terms-version.js'

defineProps({ locale: { type: String, default: 'fa' } })
</script>

<template>
  <div class="terms-page" :lang="locale === 'en' ? 'en' : 'fa'" :dir="locale === 'en' ? 'ltr' : 'rtl'">
    <PageIntro title-id="terms-page-title">
      <template #eyebrow>{{ locale === 'en' ? 'COPYRIGHT · TERMS · PRIVACY' : 'حقوق نشر · شرایط استفاده · حریم خصوصی' }}</template>
      <template #title><template v-if="locale === 'en'">Respect the work<br><em>behind every page.</em></template><template v-else>حقوق اثر را،<br><em>در هر صفحه رعایت کنیم.</em></template></template>
      <template #description>{{ locale === 'en' ? 'These terms explain how ARCPOL website materials may be used and what requires written permission.' : 'این شرایط، شیوهٔ استفاده از محتوای وب‌سایت ARCPOL و مواردی را که به اجازهٔ کتبی نیاز دارند روشن می‌کند.' }}</template>
      <template #meta>{{ locale === 'en' ? `Version ${termsVersion}` : `نسخهٔ ${termsVersion}` }}</template>
    </PageIntro>

    <section class="page-container terms-content" aria-labelledby="terms-content-title">
      <h2 id="terms-content-title" class="sr-only">{{ locale === 'en' ? 'Terms of use' : 'شرایط استفاده' }}</h2>
      <header class="terms-notice">
        <span class="terms-notice-mark" aria-hidden="true">©</span>
        <p v-if="locale === 'en'"><strong>All rights reserved.</strong> Use of original site materials requires prior written permission from the relevant rights holder, subject to applicable law and third-party licences.</p>
        <p v-else><strong>تمامی حقوق محفوظ است.</strong> استفاده از آثار اختصاصی سایت، با رعایت قانون و مجوزهای اشخاص ثالث، نیازمند اجازهٔ کتبی قبلی صاحب حق مربوط است.</p>
      </header>

      <div class="terms-sections">
        <article>
          <span class="terms-number" dir="ltr">01</span>
          <div>
            <h2>{{ locale === 'en' ? 'Ownership and protected material' : 'مالکیت و محتوای مشمول حقوق' }}</h2>
            <p v-if="locale === 'en'">Original materials published by Ghaffari Consulting Engineers (ARCPOL), to the extent owned by or licensed to the group, are subject to applicable intellectual-property rules. They may include original design, code, branding, writing, illustrations, photographs and arrangements of site records. Rights depend on the work, applicable law and agreements with its creators.</p>
            <p v-else>آثار اختصاصی منتشرشده از سوی گروه مهندسین مشاور غفاری (ARCPOL)، تا جایی که حقوق آن‌ها متعلق به مجموعه یا در اختیار آن باشد، تابع مقررات مالکیت فکری است. این آثار می‌توانند شامل طراحی، کد، هویت بصری، نوشته، تصویر و تنظیم سوابق باشند. دامنهٔ حقوق هر اثر به قانون و توافق با پدیدآورندگان آن بستگی دارد.</p>
            <p v-if="locale === 'en'">Some documents, standards, articles, photographs or other materials may belong to their respective authors or publishers. Their appearance here does not transfer ownership to ARCPOL; use them under the rights and terms stated by their owners.</p>
            <p v-else>ممکن است مالک برخی سندها، استانداردها، مقاله‌ها، عکس‌ها یا محتوای دیگر، نویسنده یا ناشر مربوط باشد. نمایش آن‌ها در این وب‌سایت مالکیتشان را به ARCPOL منتقل نمی‌کند؛ استفاده از آن‌ها باید تابع حقوق و شرایط اعلام‌شده از سوی مالکشان باشد.</p>
          </div>
        </article>

        <article>
          <span class="terms-number" dir="ltr">02</span>
          <div>
            <h2>{{ locale === 'en' ? 'What is not permitted' : 'موارد نیازمند اجازهٔ کتبی' }}</h2>
            <p v-if="locale === 'en'">Except where permitted by law or an applicable licence, prior written permission from the relevant rights holder is required to reproduce, adapt, publish or redistribute protected site materials, including copying protected page designs or code, bulk extraction, or reusing original photographs, text and project records. Presenting these materials as your own is prohibited.</p>
            <p v-else>جز در موارد مجاز قانونی یا مجوز معتبر، بازتولید، اقتباس، انتشار یا بازتوزیع آثار مشمول حمایت سایت به اجازهٔ کتبی قبلی صاحب حق نیاز دارد؛ از جمله کپی طراحی یا کد مشمول حمایت، استخراج انبوه و استفادهٔ مجدد از عکس‌ها، نوشته‌ها و سوابق اختصاصی. معرفی این آثار به نام خود مجاز نیست.</p>
            <p v-if="locale === 'en'">You may link to public ARCPOL pages and quote a short excerpt for personal, informational or review purposes if the source is clearly credited and the quotation is not misleading. This limited permission does not allow copying a substantial part of the site.</p>
            <p v-else>پیوند دادن به صفحه‌های عمومی ARCPOL و نقل کوتاهی از محتوا برای آگاهی‌رسانی یا نقد، با ذکر روشن منبع و بدون تحریف معنا مجاز است. این اجازهٔ محدود، مجوز کپی بخش قابل‌توجهی از سایت نیست.</p>
          </div>
        </article>

        <article>
          <span class="terms-number" dir="ltr">03</span>
          <div>
            <h2>{{ locale === 'en' ? 'Using information and documents' : 'استفاده از اطلاعات و سندها' }}</h2>
            <p v-if="locale === 'en'">Technical information is provided for general reference. Check the original regulations, standards and documents and obtain project-specific advice before relying on it. An online description is not a design, inspection, construction instruction or professional engagement.</p>
            <p v-else>اطلاعات فنی برای آگاهی عمومی ارائه شده است. پیش از اتکا به آن، متن اصلی مقررات، استانداردها و سندها را بررسی کنید و برای تصمیم‌های پروژه مشاورهٔ متناسب بگیرید. توضیح آنلاین جایگزین طراحی، بازرسی، دستور اجرای پروژه یا قرارداد خدمات حرفه‌ای نیست.</p>
            <p v-if="locale === 'en'">The website may change, move or remove content. External websites and files are provided as references and remain subject to their own terms.</p>
            <p v-else>محتوای سایت ممکن است تغییر کند، جابه‌جا شود یا برداشته شود. وب‌سایت‌ها و فایل‌های بیرونی صرفاً به‌عنوان مرجع معرفی می‌شوند و شرایط استفادهٔ خود را دارند.</p>
          </div>
        </article>

        <article>
          <span class="terms-number" dir="ltr">04</span>
          <div>
            <h2>{{ locale === 'en' ? 'Forms and acceptance' : 'فرم‌ها و پذیرش شرایط' }}</h2>
            <p v-if="locale === 'en'">When you submit a consultation request or feedback, the details you enter may be stored on your device or in ARCPOL’s administration system, depending on the site configuration. They are used to review feedback or follow up on a request. By checking the acceptance box on a form and submitting it, you confirm that you have read these terms. The accepted version and timestamp are stored with that submission.</p>
            <p v-else>با ثبت درخواست مشاوره یا بازخورد، بسته به تنظیمات سایت، اطلاعاتی که وارد می‌کنید ممکن است روی دستگاه شما یا در سامانهٔ مدیریت ARCPOL ذخیره شود تا درخواست پیگیری یا بازخورد بررسی شود. با علامت‌زدن گزینهٔ پذیرش و ارسال فرم، تأیید می‌کنید که این شرایط را خوانده‌اید؛ نسخهٔ پذیرفته‌شده و زمان پذیرش نیز همراه همان درخواست ذخیره می‌شود.</p>
            <p v-if="locale === 'en'">For permission to reuse original ARCPOL material, contact <a href="mailto:info@arcpol.com">info@arcpol.com</a>.</p>
            <p v-else>برای درخواست اجازهٔ استفاده از آثار اختصاصی ARCPOL، به نشانی <a href="mailto:info@arcpol.com" dir="ltr">info@arcpol.com</a> پیام دهید.</p>
          </div>
        </article>

        <article>
          <span class="terms-number" dir="ltr">05</span>
          <div>
            <h2>{{ locale === 'en' ? 'Privacy, analytics and browser storage' : 'حریم خصوصی، آمار بازدید و ذخیره‌سازی مرورگر' }}</h2>
            <p v-if="locale === 'en'">If Google Analytics is enabled for the site, it receives page views (page path, title and language) and limited event details such as contact method, the section a consultation request came from, or the name of a downloaded file. The site’s analytics code does not send the name, phone number, message or other text entered into a form.</p>
            <p v-else>اگر Google Analytics برای سایت فعال باشد، اطلاعات بازدید صفحه (مسیر، عنوان و زبان صفحه) و جزئیات محدودی از رویدادها مانند روش تماس، بخش آغازکنندهٔ درخواست مشاوره یا نام فایل دریافت‌شده را می‌گیرد. کد آمارگیری سایت، نام، شمارهٔ تلفن، پیام یا متن واردشده در فرم را برای آمارگیری نمی‌فرستد.</p>
            <p v-if="locale === 'en'">The browser stores your language choice. To request access, correction or deletion of information held by ARCPOL, contact <a href="mailto:info@arcpol.com">info@arcpol.com</a>. Google’s processing is subject to its <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>. Avoid submitting sensitive personal information in free-text fields.</p>
            <p v-else>مرورگر، انتخاب زبان سایت را نگه می‌دارد. برای درخواست دسترسی، اصلاح یا حذف اطلاعاتی که در اختیار ARCPOL است، به <a href="mailto:info@arcpol.com" dir="ltr">info@arcpol.com</a> پیام دهید. پردازش داده توسط گوگل تابع <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">سیاست حریم خصوصی گوگل</a> است. از واردکردن اطلاعات حساس شخصی در متن آزاد خودداری کنید.</p>
            <p v-if="locale === 'en'">These terms may be revised; the current version and its date are shown above.</p>
            <p v-else>ممکن است این شرایط بازبینی شود؛ نسخهٔ جاری و تاریخ آن در بالای صفحه درج شده است.</p>
          </div>
        </article>
      </div>

      <footer class="terms-page-footer">
        <span>{{ locale === 'en' ? `Version ${termsVersion} · Ghaffari Consulting Engineers` : `نسخهٔ ${termsVersion} · گروه مهندسین مشاور غفاری` }}</span>
        <a :href="locale === 'en' ? '/en/contact/' : '/contact/'">{{ locale === 'en' ? 'Contact ARCPOL' : 'تماس با ARCPOL' }} <span aria-hidden="true"><SiteIcon name="arrow-up-right" /></span></a>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.terms-content { max-width: 980px; padding-block: var(--space-8) var(--space-16); }
.terms-notice { display: flex; align-items: flex-start; gap: var(--space-4); padding: var(--space-6); border: 1px solid var(--border-strong); background: var(--surface-mint); color: var(--brand-forest); }
.terms-notice-mark { flex: 0 0 auto; font-family: var(--font-mono); font-size: 24px; }
.terms-notice p { margin: 0; line-height: var(--line-reading); }
.terms-notice strong { font-weight: var(--weight-semibold); }
.terms-sections { display: grid; }
.terms-sections article { display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: var(--space-4); padding-block: var(--space-6); border-bottom: 1px solid var(--border-subtle); }
.terms-number { color: var(--brand-green); font-family: var(--font-mono); font-size: var(--text-small); }
.terms-sections h2 { margin: 0 0 var(--space-3); color: var(--brand-forest); font-size: var(--text-section-title); font-weight: var(--weight-semibold); }
.terms-sections p { margin: 0 0 var(--space-3); color: var(--text-secondary); line-height: var(--line-reading); }
.terms-sections p:last-child { margin-bottom: 0; }
.terms-sections a { color: var(--brand-forest); text-decoration: underline; text-underline-offset: 3px; }
.terms-page-footer { display: flex; justify-content: space-between; gap: var(--space-4); padding-top: var(--space-6); color: var(--text-subtle); font-size: var(--text-small); }
.terms-page-footer a { display: inline-flex; align-items: center; gap: var(--space-2); color: var(--brand-forest); }
@media (max-width: 560px) {
  .terms-content { padding-block: var(--space-6) var(--space-12); }
  .terms-notice { padding: var(--space-4); }
  .terms-sections article { grid-template-columns: 32px minmax(0, 1fr); gap: var(--space-3); padding-block: var(--space-6); }
  .terms-sections h2 { font-size: var(--text-card-title); }
  .terms-page-footer { flex-direction: column; }
}
</style>
