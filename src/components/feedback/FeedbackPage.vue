<script setup>
import PageIntro from '../patterns/PageIntro.vue'
import { localizeDigits } from '../../i18n/numbers.js'
import { termsVersion } from '../../terms-version.js'

const props = defineProps({
  locale: { type: String, default: 'fa' },
  rating: { type: String, required: true },
  saved: { type: Boolean, required: true },
  error: { type: Boolean, default: false },
})

const emit = defineEmits(['update:rating', 'save-feedback'])
const ratings = ['1', '2', '3', '4', '5']
const isEnglish = () => props.locale === 'en'
</script>

<template>
  <div class="feedback-page" :lang="isEnglish() ? 'en' : 'fa'" :dir="isEnglish() ? 'ltr' : 'rtl'">
    <PageIntro title-id="feedback-page-title">
      <template #eyebrow>{{ isEnglish() ? 'Feedback' : 'بازخورد' }} <span class="en-label" dir="ltr">/ FEEDBACK</span></template>
      <template #title><template v-if="isEnglish()">Share your feedback<br><em>with our team.</em></template><template v-else>بازخوردتان را،<br><em>با ما در میان بگذارید.</em></template></template>
      <template #description>{{ isEnglish() ? 'Share a suggestion or an experience from working with us.' : 'پیشنهاد یا تجربهٔ همکاری‌تان را ثبت کنید.' }}</template>
      <template #meta>{{ isEnglish() ? 'Feedback form' : 'فرم بازخورد' }}</template>
    </PageIntro>

    <section class="page-container feedback-section" :aria-label="isEnglish() ? 'Feedback form' : 'فرم بازخورد'">
      <form class="feedback-form" @submit.prevent="emit('save-feedback', $event)">
        <div class="feedback-form-grid">
          <label>{{ isEnglish() ? 'Full name' : 'نام و نام خانوادگی' }}<input name="name" required autocomplete="name"></label>
          <label>{{ isEnglish() ? 'Feedback topic' : 'موضوع بازخورد' }}<input name="subject" required></label>
          <label class="field-wide">{{ isEnglish() ? 'Details' : 'توضیحات' }}<textarea name="details" rows="5" required></textarea></label>
          <fieldset class="field-wide rating-field">
            <legend>{{ isEnglish() ? 'Your rating' : 'ارزیابی شما' }}</legend>
            <label v-for="value in ratings" :key="value">
              <input :checked="rating === value" type="radio" name="rating" :value="value" @change="emit('update:rating', value)">
              <span>{{ localizeDigits(value, locale) }}<small aria-hidden="true"><SiteIcon name="star" /></small></span>
            </label>
          </fieldset>
          <div class="feedback-terms field-wide"><input id="feedback-terms-acceptance" type="checkbox" name="termsAccepted" :value="termsVersion" required><label for="feedback-terms-acceptance">{{ isEnglish() ? 'I accept the terms and consent to storing and using my feedback for review as described in the privacy notice.' : 'شرایط را می‌پذیرم و با ذخیره و استفاده از اطلاعات بازخورد برای بررسی، طبق متن حریم خصوصی، موافقم.' }}</label><a :href="isEnglish() ? '/en/terms/' : '/terms/'" target="_blank" rel="noopener noreferrer">{{ isEnglish() ? 'Read terms' : 'مشاهدهٔ شرایط' }}</a></div>
        </div>
        <button class="button button-dark" type="submit">{{ isEnglish() ? 'Save feedback' : 'ثبت بازخورد' }} <span aria-hidden="true"><SiteIcon name="arrow-up-right" /></span></button>
        <p v-if="saved" class="feedback-success" role="status">{{ isEnglish() ? 'Your feedback was saved for review.' : 'بازخورد شما برای بررسی ثبت شد.' }}</p>
        <p v-if="error" role="alert">{{ isEnglish() ? 'Your feedback could not be saved. Please try again.' : 'بازخورد ثبت نشد؛ لطفاً دوباره تلاش کنید.' }}</p>
      </form>
      <aside class="feedback-info"><span class="note-icon" aria-hidden="true">i</span><p>{{ isEnglish() ? 'Your feedback is stored for review by the team. Please do not include sensitive personal information.' : 'بازخورد شما برای بررسی مجموعه ذخیره می‌شود. لطفاً اطلاعات حساس شخصی وارد نکنید.' }}</p></aside>
    </section>
  </div>
</template>
