// The service decides when a menu decoration is public. A browser clock,
// URL or local setting cannot unlock unpublished artwork.
(() => {
  'use strict';
  const url = 'https://jaxxed-season.jaxxed4rea1-business.workers.dev/active';
  let timer, busy = false, launched = false;

  function apply(theme) {
    if (window.jxSeason) return;
    const style = document.createElement('style');
    style.textContent = theme.css;
    document.head.appendChild(style);
    window.jxSeason = theme;
    document.querySelector('input[data-name="snow"]')?.closest('label')
      ?.querySelector('span')?.replaceChildren(theme.effects);
    window.dispatchEvent(new Event('jx-greeting'));
    window.dispatchEvent(new Event('jx-settings'));
    window.dispatchEvent(new Event('jx-season'));
  }

  async function check() {
    if (busy || launched || document.hidden) return;
    busy = true;
    clearTimeout(timer);
    let delay = 15000;
    try {
      const response = await fetch(url, {cache:'no-store', signal:AbortSignal.timeout(8500)});
      if (!response.ok) return;
      const data = await response.json();
      if (data.css) {
        apply(data);
        launched = true;
      } else if (Number.isFinite(data.wait)) {
        delay = Math.max(30, Math.min(data.wait, 2147483000));
      }
    } catch { /* Keep the current menu usable and retry after a connection loss. */ }
    finally {
      busy = false;
      if (!launched) timer = setTimeout(check, delay);
    }
  }

  if (window.top.__jxPreview) {
    document.addEventListener('DOMContentLoaded', () => apply(window.top.__jxPreview), {once:true});
    return;
  }

  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', e => { if (e.persisted) check(); });
  window.addEventListener('online', check);
  check();
})();
