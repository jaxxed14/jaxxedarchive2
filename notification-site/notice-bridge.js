/* notice-bridge.js: goes on the NOTIFICATION page (jaxxedarchive.netlify.app), not the home page.
   When that page is inside an iframe, it tells the parent where its visible boxes are, so the
   parent can make just those areas clickable. Add this just before </body>:
       <script src="notice-bridge.js"></script>
*/
(() => {
  'use strict';
  if (window.parent === window) return;            // opened directly: nothing to do

  const PAD = 24;                                  // extra room around each box for shadows / glow
  const SOLID = new Set(['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'SUMMARY',
                         'IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'SVG']);
  const clear = (c) => !c || c === 'transparent' || /(,|\/)\s*0\)$/.test(c);

  /* does this element draw something itself? (empty see-through wrappers don't count) */
  function paints(el, s) {
    if (SOLID.has(el.tagName.toUpperCase())) return true;
    if (!clear(s.backgroundColor) || s.backgroundImage !== 'none' || s.boxShadow !== 'none') return true;
    if (s.backdropFilter && s.backdropFilter !== 'none') return true;
    if (['Top', 'Right', 'Bottom', 'Left'].some((side) =>
      parseFloat(s['border' + side + 'Width']) > 0 && s['border' + side + 'Style'] !== 'none' &&
      !clear(s['border' + side + 'Color']))) return true;
    return [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  }

  function collect(root, out) {
    for (const el of root.children) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || parseFloat(s.opacity) < 0.02) continue;
      // pointer-events: none marks decoration (confetti layers etc.), which shouldn't block clicks
      if (s.visibility === 'visible' && s.pointerEvents !== 'none' && paints(el, s)) {
        const r = el.getBoundingClientRect();
        if (r.width > 1 && r.height > 1) {
          const x1 = Math.max(0, Math.floor(r.left - PAD)), y1 = Math.max(0, Math.floor(r.top - PAD));
          const x2 = Math.min(innerWidth, Math.ceil(r.right + PAD)), y2 = Math.min(innerHeight, Math.ceil(r.bottom + PAD));
          if (x2 > x1 && y2 > y1) out.push([x1, y1, x2, y2]);
        }
      }
      if (el.shadowRoot) collect(el.shadowRoot, out);
      if (el.tagName.toUpperCase() !== 'SVG') collect(el, out);
    }
  }

  let last = '', lastSent = 0;
  function report() {
    if (!document.body) return;
    const found = [];
    collect(document.body, found);
    // drop boxes that sit completely inside another one
    const inside = (a, b) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
    const kept = [];
    found.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
    for (const a of found) if (!kept.some((b) => inside(a, b))) kept.push(a);
    const rects = kept.map(([x1, y1, x2, y2]) => [x1, y1, x2 - x1, y2 - y1]);
    const key = JSON.stringify(rects);
    if (key === last && Date.now() - lastSent < 1000) return;     // re-send now and then in case one was missed
    last = key; lastSent = Date.now();
    parent.postMessage({ noticeRects: rects }, '*');              // only screen positions, nothing private
  }

  setInterval(report, 100);
  addEventListener('resize', report);
  report();
})();
