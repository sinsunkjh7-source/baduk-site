(() => {
  'use strict';
  const root = document.currentScript?.src || location.href;
  async function boot() {
    const scene = document.querySelector('.hero-art');
    const hero = scene?.parentElement;
    if (!scene || !hero) return;
    window.BKSFloorGaps?.destroy?.();
    const patch = new Image();
    patch.alt = '';
    patch.draggable = false;
    patch.id = 'bks-floor-approved-gaps';
    patch.setAttribute('aria-hidden', 'true');
    patch.style.cssText = 'position:absolute;display:block;pointer-events:none;user-select:none;z-index:4;max-width:none!important;object-fit:fill';
    patch.src = new URL('assets/hero-floor-approved-gaps-v1.png', root).href;
    try {
      await Promise.all([scene.decode(), patch.decode()]);
      if (scene.naturalWidth !== 3344 || scene.naturalHeight !== 1320 ||
          patch.naturalWidth !== 3344 || patch.naturalHeight !== 1320) {
        throw new Error('Unexpected hero or floor patch dimensions');
      }
      hero.append(patch);
      function sync() {
        const rect = scene.getBoundingClientRect();
        Object.assign(patch.style, {
          left: scene.offsetLeft + 'px', top: scene.offsetTop + 'px',
          width: rect.width + 'px', height: rect.height + 'px'
        });
      }
      const observer = new ResizeObserver(sync);
      observer.observe(scene);
      window.addEventListener('resize', sync);
      window.BKSFloorGaps = {
        status: () => ({ ready: true, version: 'approved-gaps-v1', animated: false }),
        destroy() {
          observer.disconnect();
          window.removeEventListener('resize', sync);
          patch.remove();
        }
      };
      sync();
    } catch (error) {
      patch.remove();
      console.warn('[Hero floor gaps]', error.message);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
