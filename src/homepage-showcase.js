const showcaseServices = [
  {
    title: "طراحی معماری",
    englishTitle: "Architectural design",
    description: "طراحی فضاها و مدارک معماری متناسب با نیاز پروژه، با هماهنگی مدارک سایر رشته‌ها.",
    englishDescription: "Architectural spaces and documents shaped around project needs, coordinated with other disciplines.",
    href: "/services/trahy-mamary-1ynoq22/",
    image: "/Uploads/PrjData/9fd4a69e-fb65-4781-9c5d-042ee6db4041.jpg"
  },
  {
    title: "مطالعات و آزمایش مکانیک خاک",
    englishTitle: "Soil studies and testing",
    description: "بررسی و آزمایش خاک برای شناخت ویژگی‌های بستر پروژه و پشتیبانی از تصمیم‌های مهندسی.",
    englishDescription: "Soil studies and testing to understand site conditions and support engineering decisions.",
    href: "/services/mtalaat-v-azmaysh-mkanyk-khak-0faxe4e/",
    image: "/Uploads/PrjData/bdff6df7-b413-4f86-8b8b-c89fe695d30d.jpg"
  },
  {
    title: "اجرای سازه و اسکلت ساختمان",
    englishTitle: "Structural construction",
    description: "اجرای بخش‌های سازه‌ای و اسکلت بتنی یا فلزی بر اساس نقشه‌ها و دامنهٔ پروژه.",
    englishDescription: "Concrete or steel structural work delivered against the project drawings and agreed scope.",
    href: "/services/ajray-sazh-hay-hvayy-v-asklt-btny-v-flzy-1t2lvzd/",
    image: "/Uploads/PrjData/f3917f63-bd7d-45f9-9016-cf40a752ad95.jpg"
  },
  {
    title: "اجرای تأسیسات مکانیکی و برقی",
    englishTitle: "Mechanical and electrical systems",
    description: "اجرای تأسیسات مکانیکی و برقی با هماهنگی مدارک و نیازهای پروژه.",
    englishDescription: "Mechanical and electrical installations coordinated with project documents and requirements.",
    href: "/services/ajray-t-sysat-mkanyky-v-brqy-0g0edub/",
    image: "/Uploads/PrjData/6c4b63eb-fdab-4d99-88aa-e975fb04d1eb.jpg"
  },
  {
    title: "مدیریت پروژه و ساخت",
    englishTitle: "Project management and construction",
    description: "هماهنگی فعالیت‌ها و پیگیری موضوعات پروژه بر اساس محدودهٔ همکاری.",
    englishDescription: "Coordinating project activities and following through on agreed work scopes.",
    href: "/services/mdyryt-prvzhh-v-sakht-0wt1c4s/",
    image: "/Uploads/PrjData/65c23182-9fdf-4601-9860-5d8da29730e9.jpg"
  },
  {
    title: "بازسازی و مقاوم‌سازی",
    englishTitle: "Renovation and strengthening",
    description: "بررسی و اجرای خدمات بازسازی و مقاوم‌سازی متناسب با نیاز پروژه.",
    englishDescription: "Renovation and strengthening services suited to each project’s needs.",
    href: "/services/bazsazy-v-mqavm-sazy-08ki6hf/",
    image: "/Uploads/PrjData/36efcaad-306f-4f1b-9be2-f0ae53ed4bce.jpg"
  }
];

const rotatingCopy = {
  fa: ["همه‌چیز", "طراحی", "سازه", "تأسیسات برقی", "اجرا", "نظارت", "مدیریت پروژه"],
  en: ["everything", "design", "structure", "building systems", "construction", "supervision", "project management"]
};

let activeHero = null;
let rotationTimer = null;
let rotationAbort = null;
let motionPreference = null;

function isEnglish() {
  return document.documentElement.lang === "en"
    || /^\/en(?:\/|$)/.test(window.location.pathname)
    || new URLSearchParams(window.location.search).get("lang") === "en";
}

function localizedHref(href, english) {
  if (!english) return href;
  const url = new URL(href, window.location.origin);
  url.searchParams.set("lang", "en");
  return `${url.pathname}${url.search}`;
}

function stopRotation() {
  if (rotationTimer) window.clearInterval(rotationTimer);
  rotationTimer = null;
}

function startRotation(word, words) {
  if (rotationTimer || motionPreference?.matches || document.hidden) return;
  rotationTimer = window.setInterval(() => {
    const next = (Number(word.dataset.index || 0) + 1) % words.length;
    word.classList.remove("is-changing");
    void word.offsetWidth;
    word.textContent = words[next];
    word.dataset.index = String(next);
    word.classList.add("is-changing");
  }, 3400);
}

function teardownHero() {
  stopRotation();
  rotationAbort?.abort();
  rotationAbort = null;
  if (motionPreference) motionPreference.removeEventListener?.("change", handleMotionChange);
  motionPreference = null;
  activeHero = null;
  document.body.classList.remove("arcpol-home-immersive");
  document.documentElement.classList.remove("arcpol-home-immersive");
  document.documentElement.style.removeProperty("--home-header-stack");
}

function handleMotionChange() {
  if (!activeHero) return;
  const word = activeHero.querySelector(".hero-rotating-word");
  const words = rotatingCopy[isEnglish() ? "en" : "fa"];
  if (motionPreference?.matches) stopRotation();
  else if (word) startRotation(word, words);
}

function buildHeroTitle(hero, english) {
  const title = hero.querySelector("#home-hero-title");
  if (!title || title.dataset.rotatingTitle === (english ? "en" : "fa")) return;

  const intro = document.createElement("span");
  intro.className = "hero-rotating-intro";
  intro.textContent = english ? "From ground to handover," : "از زمین تا تحویل،";

  const line = document.createElement("span");
  line.className = "hero-rotating-line";
  line.dir = english ? "ltr" : "rtl";
  line.setAttribute("aria-hidden", "true");

  const prefix = document.createElement("span");
  prefix.className = "hero-rotating-prefix";
  prefix.textContent = english ? "We handle" : "";

  const word = document.createElement("span");
  word.className = "hero-rotating-word";
  word.textContent = rotatingCopy[english ? "en" : "fa"][0];
  word.dataset.index = "0";

  const suffix = document.createElement("span");
  suffix.className = "hero-rotating-suffix";
  suffix.textContent = english ? "." : "با ماست.";

  line.append(prefix, word, suffix);
  title.replaceChildren(intro, line);
  title.setAttribute("aria-label", english
    ? "From ground to handover, we handle everything."
    : "از زمین تا تحویل، همه‌چیز با ماست.");
  title.dataset.rotatingTitle = english ? "en" : "fa";

  if (!hero.querySelector(".home-hero-photo-credit")) {
    const credit = document.createElement("span");
    credit.className = "home-hero-photo-credit";
    credit.textContent = english ? "Conceptual image" : "تصویر مفهومی";
    hero.append(credit);
  }
}

function buildServiceCards(home, english) {
  if (home.querySelector("[data-home-service-showcase]")) return;
  const stats = home.querySelector(".stats-band");
  if (!stats) return;

  const section = document.createElement("section");
  section.className = "home-service-showcase page-container";
  section.dataset.homeServiceShowcase = "true";
  section.lang = english ? "en" : "fa";
  section.dir = english ? "ltr" : "rtl";
  section.setAttribute("aria-labelledby", "home-service-showcase-title");

  const heading = document.createElement("div");
  heading.className = "home-service-showcase-heading";

  const copy = document.createElement("div");
  const eyebrow = document.createElement("p");
  eyebrow.className = "home-service-showcase-eyebrow";
  eyebrow.textContent = english ? "ENGINEERING SERVICES / WHAT WE DO" : "خدمات مهندسی / ENGINEERING SERVICES";
  const title = document.createElement("h2");
  title.id = "home-service-showcase-title";
  title.textContent = english ? "From one service to a coordinated project." : "از یک خدمت مشخص، تا همراهی چندمرحله‌ای.";
  const description = document.createElement("p");
  description.className = "home-service-showcase-lede";
  description.textContent = english
    ? "We shape the scope around each project, from a single service to several coordinated stages."
    : "دامنهٔ همکاری با توجه به نیاز پروژه تعریف می‌شود؛ خدمات مستقل یا در چند مرحلهٔ هماهنگ.";
  copy.append(eyebrow, title, description);

  const allServices = document.createElement("a");
  allServices.className = "home-service-showcase-all";
  allServices.href = localizedHref("/services/", english);
  allServices.innerHTML = `${english ? "View all services" : "دیدن و جست‌وجوی همهٔ خدمات"}<span aria-hidden="true">↗</span>`;
  heading.append(copy, allServices);

  const grid = document.createElement("div");
  grid.className = "home-service-card-grid";
  const fragment = document.createDocumentFragment();
  showcaseServices.forEach((service, index) => {
    const card = document.createElement("a");
    card.className = "home-service-showcase-card";
    card.href = localizedHref(service.href, english);
    card.setAttribute("aria-label", english ? `${service.englishTitle}: view service` : `${service.title}؛ مشاهدهٔ خدمت`);

    const meta = document.createElement("span");
    meta.className = "home-service-card-meta";
    const number = document.createElement("span");
    number.textContent = String(index + 1).padStart(2, "0");
    const arrow = document.createElement("span");
    arrow.className = "home-service-card-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";
    meta.append(number, arrow);

    const name = document.createElement("strong");
    name.textContent = english ? service.englishTitle : service.title;
    const summary = document.createElement("span");
    summary.className = "home-service-card-description";
    summary.textContent = english ? service.englishDescription : service.description;

    card.append(meta, name, summary);
    fragment.append(card);
  });
  grid.append(fragment);
  section.append(heading, grid);
  stats.insertAdjacentElement("afterend", section);
}

function enhanceHome() {
  const home = document.querySelector(".home-page");
  const hero = home?.querySelector(":scope > .hero");
  if (!home || !hero) {
    if (activeHero) teardownHero();
    return;
  }

  const english = isEnglish();
  document.body.classList.add("arcpol-home-immersive");
  document.documentElement.classList.add("arcpol-home-immersive");
  const topline = document.querySelector(".topline");
  const header = document.querySelector(".site-header");
  const stackHeight = (topline?.getBoundingClientRect().height || 0) + (header?.getBoundingClientRect().height || 0);
  document.documentElement.style.setProperty("--home-header-stack", `${Math.round(stackHeight)}px`);

  const existingShowcase = home.querySelector("[data-home-service-showcase]");
  if (existingShowcase && existingShowcase.lang !== (english ? "en" : "fa")) existingShowcase.remove();
  buildServiceCards(home, english);
  hero.classList.add("home-hero-immersive");
  if (activeHero !== hero) {
    teardownHero();
    activeHero = hero;
    document.body.classList.add("arcpol-home-immersive");
    document.documentElement.classList.add("arcpol-home-immersive");
    document.documentElement.style.setProperty("--home-header-stack", `${Math.round(stackHeight)}px`);
    rotationAbort = new AbortController();
    motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  }
  buildHeroTitle(hero, english);

  const word = hero.querySelector(".hero-rotating-word");
  const words = rotatingCopy[english ? "en" : "fa"];
  if (word && !hero.dataset.rotationReady) {
    hero.dataset.rotationReady = "true";
    const signal = rotationAbort.signal;
    hero.addEventListener("focusin", stopRotation, { signal });
    hero.addEventListener("focusout", (event) => {
      if (!hero.contains(event.relatedTarget)) startRotation(word, words);
    }, { signal });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopRotation();
      else startRotation(word, words);
    }, { signal });
    motionPreference.addEventListener?.("change", handleMotionChange, { signal });
  }
  if (word && !motionPreference?.matches) startRotation(word, words);
}

// Observe the app for changes to the home page itself. Unrelated renders and
// rotating text should not trigger layout reads across the document.
let pendingFrame = 0;
function scheduleEnhancement() {
  if (pendingFrame) return;
  pendingFrame = window.requestAnimationFrame(() => {
    pendingFrame = 0;
    enhanceHome();
  });
}
scheduleEnhancement();
const app = document.getElementById("app");
if (app) {
  const observer = new MutationObserver((mutations) => {
    if (activeHero && !activeHero.isConnected) { scheduleEnhancement(); return; }
    const selector = ".home-page, .home-page > .hero, .home-page .stats-band, #home-hero-title";
    if (mutations.some((mutation) => [...mutation.addedNodes].some((node) =>
      node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))
    ))) scheduleEnhancement();
  });
  observer.observe(app, { subtree: true, childList: true });
}
new MutationObserver(scheduleEnhancement).observe(document.documentElement, {
  attributes: true, attributeFilter: ["lang"],
});
window.addEventListener("resize", () => { if (activeHero) scheduleEnhancement(); }, { passive: true });
