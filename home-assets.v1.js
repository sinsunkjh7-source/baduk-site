(() => {
  'use strict';
  const home = document.getElementById('home-screen');
  if (!home) return;
  let started = false, loaded = false;
  let scriptCount = 0;
  function loadHome() {
    if (started || home.hidden) return;
    started = true;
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
