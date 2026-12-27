<script setup>
import { computed } from 'vue'
import { forgingContent, forgingImages, forgingReading, forgingReferences, forgingVideo } from '../../forging-content.js'
import { localizedPath } from '../../locale-paths.js'
import ForgingEstimator from './ForgingEstimator.vue'

const props = defineProps({ locale: { type: String, default: 'fa' }, company: { type: Object, required: true }, contactHref: { type: String, required: true } })
const en = computed(() => props.locale === 'en')
const copy = computed(() => forgingContent[en.value ? 'en' : 'fa'])
const tr = (fa, english) => en.value ? english : fa
</script>

<template>
  <div class="forging-content">
    <ForgingEstimator embedded :locale="locale" :company="company" :contact-href="contactHref" />
    <section>
      <h2>{{ tr('مراحل اجرا', 'Execution stages') }}</h2>
      <ol class="stages">
        <li v-for="([title, text], index) in copy.stages" :key="title">
          <span class="stage-number">{{ index + 1 }}</span><div><h3>{{ title }}</h3><p>{{ text }}</p></div>
        </li>
      </ol>
    </section>
    <section><h2>{{ tr('شرایط فنی و مزایا', 'Technical considerations and benefits') }}</h2><p>{{ copy.technical }}</p></section>
    <section><h2>{{ tr('برآورد هزینه', 'Cost estimates') }}</h2><p>{{ copy.cost }}</p>
      <a class="button button-outline" href="#forging-estimator">{{ tr('محاسبه تعداد اتصال', 'Estimate joint quantities') }}</a>
    </section>
    <section><h2>{{ tr('برای شروع همکاری', 'Getting started') }}</h2><p>{{ copy.prepare }}</p>
      <a class="button button-dark" :href="contactHref">{{ tr('استعلام قیمت فورجینگ', 'Request a forging quote') }}</a>
    </section>
    <section><h2>{{ tr('نمونه‌کار', 'Project images') }}</h2><p>{{ copy.gallery }}</p>
      <div class="gallery">
        <figure v-for="(image, index) in forgingImages" :key="image">
          <a :href="image" target="_blank" rel="noopener"><img :src="image" :alt="copy.captions[index]" loading="lazy" width="640" height="480"></a>
          <figcaption>{{ copy.captions[index] }}</figcaption>
        </figure>
      </div>
      <figure class="video">
        <video controls playsinline preload="none" :poster="forgingImages[0]">
          <source :src="forgingVideo" type="video/mp4">
        </video>
        <figcaption>{{ tr('نمای ویدئویی ریشه‌های میلگرد در کارگاه', 'Site video showing projecting starter bars') }}</figcaption>
      </figure>
    </section>
    <section><h2>{{ tr('سؤالات متداول', 'Frequently asked questions') }}</h2>
      <details v-for="([question, answer]) in copy.faq" :key="question">
        <summary>{{ question }}</summary><p>{{ answer }}</p>
      </details>
    </section>
    <section class="reading"><h2>{{ tr('مقالات و منابع مرتبط', 'Related articles and resources') }}</h2>
      <div class="reading-grid">
        <a v-for="item in forgingReading" :key="item.path" :href="localizedPath(item.path, locale)">
          <img v-if="item.image" :src="item.image" alt="" width="1200" height="675" loading="lazy">
          <span>{{ item.kind === 'article' ? tr('مقاله', 'Article') : tr('منبع فنی', 'Technical resource') }}</span>
          <strong>{{ item[locale].title }}</strong><small>{{ item[locale].description }}</small>
        </a>
      </div>
    </section>
    <section class="related"><h2>{{ tr('منابع فنی', 'Technical references') }}</h2>
      <p>{{ tr('این منابع برای آشنایی با روش‌ها و آزمون‌ها هستند. ضوابط قابل‌اعمال هر پروژه باید جداگانه بررسی شوند.', 'These references describe methods and testing. Applicable requirements must be checked for each project.') }}</p>
      <a v-for="reference in forgingReferences" :key="reference.url" :href="reference.url" target="_blank" rel="noopener noreferrer" dir="ltr">{{ reference.title }}</a>
    </section>
  </div>
</template>

<style scoped>
.forging-content { color: var(--text-secondary); line-height: var(--line-reading); }
section { margin-block: var(--space-10); }
h2 { color: var(--brand-forest); font-size: var(--text-section-title); margin: 0 0 var(--space-3); }
h3 { color: var(--brand-forest); font-size: var(--text-card-title); margin: 0; }
p { max-width: 760px; margin: 0 0 var(--space-4); }
.stages { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); }
.stages li { display: flex; gap: var(--space-3); padding: var(--space-4); background: var(--surface-soft); }
.stage-number { color: var(--brand-green); font-family: var(--font-mono); }
.stages p { margin: var(--space-2) 0 0; }
.gallery { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-3); }
figure { margin: 0; border: 1px solid var(--border-subtle); background: var(--surface-paper); }
figure img { display: block; width: 100%; height: auto; aspect-ratio: 9 / 16; object-fit: contain; background: var(--surface-soft); }
.video { max-width: 340px; margin-top: var(--space-4); }
.video video { display: block; width: 100%; aspect-ratio: 9 / 16; background: var(--surface-soft); }
figcaption { padding: var(--space-3); font-size: var(--text-small); }
details { border-bottom: 1px solid var(--border-subtle); padding-block: var(--space-3); max-width: 850px; }
summary { cursor: pointer; color: var(--brand-forest); font-weight: 600; min-height: 36px; }
details p { margin: var(--space-2) 0 0; }
.related a { display: inline-block; margin-inline-end: var(--space-4); color: var(--brand-green); text-decoration: underline; }
.reading-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.reading-grid a { display: grid; align-content: start; gap: var(--space-2); padding: var(--space-4); border: 1px solid var(--border-subtle); background: var(--surface-paper); color: var(--text-secondary); text-decoration: none; }
.reading-grid a:hover, .reading-grid a:focus-visible { border-color: var(--brand-green); }
.reading-grid img { width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; }
.reading-grid span, .reading-grid small { font-size: var(--text-small); }
.reading-grid strong { color: var(--brand-forest); font-size: var(--text-card-title); }
@media (max-width: 760px) { .stages, .gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 760px) { .reading-grid { grid-template-columns: 1fr; } }
@media (max-width: 480px) { .stages { grid-template-columns: 1fr; } }
</style>
