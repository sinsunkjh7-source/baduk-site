(() => {
  'use strict';
  const card = document.querySelector('.school-card-play');
  if (!card) return;
  // Native prerender activates only for this card after clear navigation intent.
  // Existing file hints below remain the fallback when prerender is unavailable.
  if (HTMLScriptElement.supports?.('speculationrules')) {
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({ prerender: [{
      where: { selector_matches: '.school-card-play' }, eagerness: 'moderate'
    }] });
    document.head.append(rules);
  }
  let prepared = false;
  function prepare() {
    if (prepared) return;
    prepared = true;
    function hint(href, rel, as) {
      const link = document.createElement('link');
      link.rel = rel;
      if (as) link.as = as;
      link.href = href;
      document.head.append(link);
    }
    hint(card.href, 'prefetch', 'document');
    hint('/games/chess/style.css?v=school-name-v1', 'prefetch', 'style');
    hint('/games/chess/engine.js?v=20261111-v5-final', 'prefetch', 'script');
    hint('/games/chess/game.js?v=school-name-v1', 'prefetch', 'script');
    ['wk','wq','wr','wb','wn','wp','bk','bq','br','bb','bn','bp'].forEach(piece => {
      hint('/games/chess/assets/pieces-3d/' + piece + '.webp?v=3d-v1', 'preload', 'image');
    });
  }
  card.addEventListener('pointerenter', prepare, { once: true });
  card.addEventListener('focus', prepare, { once: true });
  card.addEventListener('touchstart', prepare, { once: true, passive: true });
})();
