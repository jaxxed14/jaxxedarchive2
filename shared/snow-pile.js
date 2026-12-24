// Snow collects on the games page's search bar and brushes off as the cursor moves through it.
(() => {
  'use strict';
  if (/[?&]snow=(off|0|no|false)(&|#|$)/i.test(location.search)) return;
  const bar = document.getElementById('site-search');
  if (!bar) return;

  const CELL = 4;          // width of one column of snow
  const DEEPEST = 22;      // how high the snow can pile
  const GRAVITY = 1400;

  const canvas = document.createElement('canvas');
  canvas.id = 'jx-pile';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:40';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas.remove();

  let W = 0, H = 0, box = bar.getBoundingClientRect(), depth = [], bits = [], flakes = [];
  let last = 0;
  const off = () => document.documentElement.classList.contains('jx-no-snow');
  const rand = (a, b) => a + Math.random() * (b - a);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = document.documentElement.clientWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Positions are kept as x from the bar's left end and y from its top (up is negative), so
  // everything stays put on the bar while the page scrolls.
  const columns = () => {
    const n = Math.max(1, Math.round(box.width / CELL));
    if (depth.length !== n) depth = Array.from({ length: n }, (_, i) => depth[i] || rand(5, 9));
  };
  // the bar's rounded ends
  function edge(x) {
    const r = box.height / 2, d = Math.min(x, box.width - x);
    return d >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d)));
  }
  const col = (x) => Math.floor(x / box.width * depth.length);
  const surface = (x) => edge(x) - (depth[col(x)] || 0);

  function add(x, amount) {
    const i = col(x);
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      if (j < 1 || j >= depth.length - 1) continue;
      depth[j] = Math.min(DEEPEST, depth[j] + amount * (1 - Math.abs(k) / 3));
    }
  }
  // takes snow away around x and says how much came off
  function dig(x, radius, keep) {
    let got = 0;
    for (let i = col(x - radius); i <= col(x + radius); i++) {
      if (depth[i] === undefined) continue;
      const take = depth[i] * (1 - keep);
      depth[i] -= take; got += take;
    }
    return got;
  }
  function spray(x, y, n, vx, vy) {
    for (let i = 0; i < n && bits.length < 160; i++) {
      bits.push({ x, y, vx: vx + rand(-90, 90), vy: vy + rand(-160, 20), r: rand(1, 2.6), life: rand(.5, 1.1) });
    }
  }

  function circle(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }

  let snowing = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000, dt = last ? Math.min(.033, now - last) : .016;
    last = now;
    ctx.clearRect(0, 0, W, H);
    if (off()) return;
    box = bar.getBoundingClientRect();
    if (!box.width) return;
    columns();

    // snowfall onto the bar
    snowing += dt * box.width / 30;
    while (snowing >= 1) { snowing--; flakes.push({ x: rand(3, box.width - 3), y: rand(-90, -45), v: rand(22, 46), r: rand(1, 2.2) }); }
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.y += f.v * dt;
      if (f.y >= surface(f.x)) { add(f.x, f.r * .55); flakes.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(.8, (f.y + 90) / 40);
      circle(box.left + f.x, box.top + f.y, f.r, '#f2f4f8');
    }
    ctx.globalAlpha = 1;
    // steep bits slide down to their neighbours
    for (let i = 1; i < depth.length; i++) {
      const d = depth[i] - depth[i - 1];
      if (Math.abs(d) > 2.5) { depth[i] -= d * .15; depth[i - 1] += d * .15; }
    }

    // the pile
    ctx.fillStyle = '#eef1f6';
    ctx.beginPath();
    const n = depth.length, at = (i) => (i + .5) / n * box.width;
    ctx.moveTo(box.left + 3, box.top + edge(3) + 1);
    for (let i = 1; i < n - 1; i++) ctx.lineTo(box.left + at(i), box.top + edge(at(i)) - depth[i]);
    ctx.lineTo(box.left + box.width - 3, box.top + edge(box.width - 3) + 1);
    for (let i = n - 2; i > 0; i--) ctx.lineTo(box.left + at(i), box.top + edge(at(i)) + 1.5);
    ctx.fill();

    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i];
      p.life -= dt;
      if (p.life <= 0) { bits.splice(i, 1); continue; }
      p.vy += GRAVITY * .5 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, p.life * 2);
      circle(box.left + p.x, box.top + p.y, p.r, '#f2f4f8');
    }
    ctx.globalAlpha = 1;
  }

  const local = (e) => ({ x: e.clientX - box.left, y: e.clientY - box.top });
  const inSnow = (p) => p.x > 2 && p.x < box.width - 2 && depth[col(p.x)] > 1.5 &&
    p.y > surface(p.x) - 8 && p.y < edge(p.x) + 5;
  // Not while the pointer is on a button, a link or a window that is over the page.
  function free(el) {
    if (off() || !el || !el.closest || el.closest('a,button,select,textarea,dialog,[role="dialog"]')) return false;
    for (let n = el; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return false;
    return true;
  }

  let before = null;
  window.addEventListener('pointermove', (e) => {
    if (off()) return;
    const p = local(e);
    if (before && free(e.target)) {
      // brushing the cursor through the snow knocks it off
      const dx = p.x - before.x;
      if (Math.abs(dx) > 1 && inSnow(p)) {
        const got = dig(p.x, 8, .55);
        if (got > 3) spray(p.x, surface(p.x), Math.min(7, 1 + got / 8), dx * 6, -30);
      }
    }
    before = p;
  }, { passive: true });

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
