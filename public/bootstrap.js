(() => {
  document.documentElement.classList.add('js')
  const requestedLanguage = new URLSearchParams(window.location.search).get('lang')
  const isEnglish = /^\/en(?:\/|$)/.test(window.location.pathname) || requestedLanguage === 'en'
  const skeleton = document.querySelector('.boot-skeleton')
  if (skeleton && isEnglish) {
    skeleton.setAttribute('aria-label', 'Preparing page')
    skeleton.setAttribute('lang', 'en')
    skeleton.setAttribute('dir', 'ltr')
    skeleton.querySelector('.boot-skeleton-sr').textContent = 'Loading page…'
  }
})()
