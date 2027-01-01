(() => {
  'use strict';
  const home = document.getElementById('home-screen');
  if (!home) return;
  let started = false, loaded = false;
  let scriptCount = 0;
  function prepareHero() {
    const art = home.querySelector('.hero-art');
    if (!art) return;
    const hero = art.parentElement;
    const mask = document.createElement('style');
    mask.textContent = '#home-screen .hero > :not(.hero-actions) { opacity: 0 !important }';
    document.head.append(mask);
    function reveal() {
      hero.removeEventListener('load', ready, true);
      art.removeEventListener('load', fallback);
      observer.disconnect();
      clearTimeout(timeout);
      mask.remove();
    }
    function ready() {
      if (hero.querySelector('.bks-dog-body') &&
          hero.querySelector('#bks-floor-approved-gaps') &&
          hero.querySelector('#bks-hamster-mouth-fix') &&
          hero.querySelector('.bks-rock-robot img')?.naturalWidth) reveal();
    }
    const observer = new MutationObserver(ready);
    observer.observe(hero, {childList:true, subtree:true});
    hero.addEventListener('load', ready, true);
    let timeout;
    function fallback() { timeout = setTimeout(reveal, 2000); }
    art.addEventListener('load', fallback, {once:true});
    art.addEventListener('error', reveal, {once:true});
    for (const src of [
      'assets/bullterrier-body-3d-v2.webp',
      'assets/bullterrier-background-floor-restored-v6.webp',
      'assets/bullterrier-tail.png?v=bullterrier-water-20261031-5',
      'assets/bullterrier-tongue.png?v=bullterrier-water-20261031-5',
      'assets/hero-floor-approved-gaps-v1.png',
      'assets/hero-hamster-small-teeth-v2.webp',
      'hero-rock-robot.v1.png'
    ]) {
      const image = new Image();
      image.src = src;
    }
  }
  function loadHome() {
    if (started || home.hidden) return;
    started = true;
    prepareHero();
    home.querySelectorAll('img[data-home-src]').forEach(image => {
      image.src = image.dataset.homeSrc;
      image.removeAttribute('data-home-src');
    });
    const scripts = [...document.querySelectorAll('script[data-home-src]')];
    scriptCount = scripts.length;
    // Dynamic classic scripts fetch together but execute in their original order.
    // Their existing visibility guards and animation clocks remain unchanged.
    Promise.all(scripts.map(marker => new Promise(resolve => {
      const script = document.createElement('script');
      script.async = false;
      script.onload = resolve;
      script.onerror = () => {
        console.warn('[Home assets] Failed to load', marker.dataset.homeSrc);
        resolve();
      };
      script.src = marker.dataset.homeSrc;
      marker.before(script);
    }))).then(() => { loaded = true; });
  }
  const observer = new MutationObserver(loadHome);
  observer.observe(home, { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('hashchange', loadHome);
  window.BKSHomeAssets = { status: () => ({ started, loaded, scriptCount }) };
  loadHome();
})();
