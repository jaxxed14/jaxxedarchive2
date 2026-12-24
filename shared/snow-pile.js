// One snowfall feeds every surface. Only airborne particles use the fixed canvas.
// Each drift belongs to its element so scrolling, hover transforms and reveals move it too.
(() => {
  'use strict';
  if (/[?&]snow=(off|0|no|false)(&|#|$)/i.test(location.search)) return;
  const off = () => document.documentElement.classList.contains('jx-no-snow');
  const rand = (a, b) => a + Math.random() * (b - a);
  const flakes = [], bits = [], surfaces = [];
  const search = document.getElementById('site-search');
  let visible = [];
  let bar, width, height, dpr, last = 0;

  function layer(parent, style) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'pointer-events:none;' + style;
    parent.appendChild(canvas);
    return canvas;
  }
  const sky = layer(document.body, 'position:fixed;left:0;top:0;z-index:2147483000');
  sky.id = 'jx-snow';
  const ctx = sky.getContext('2d');
  if (!ctx) return sky.remove();

  function size(c, w, h) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Stamp a soft flake along its velocity over a short, frame-rate independent exposure.
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 32;
  const ink = sprite.getContext('2d');
  const glow = ink.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, '#f5f5f5');
  glow.addColorStop(.4, 'rgba(245,245,245,.85)');
  glow.addColorStop(1, 'rgba(245,245,245,0)');
  ink.fillStyle = glow;
  ink.fillRect(0, 0, 32, 32);

  function streak(f, vx, alpha) {
    const r = f.r * 1.65;
    const exposure = Math.min(.009, r * .72 / Math.hypot(vx, f.vy));
    for (let i = 4; i >= 0; i--) {
      const t = i * exposure;
      ctx.globalAlpha = alpha * (.56 - i * .11);
      ctx.drawImage(sprite, f.x - vx * t - r, f.y - f.vy * t - r, 2 * r, 2 * r);
    }
  }

  function spawn(f, anywhere) {
    f.r = .85 + Math.random() ** 2 * 1.9;
    f.x = rand(-35, width + 35);
    f.y = anywhere ? rand(0, height) : rand(-60, -8);
    f.vy = 42 + f.r * 29 + rand(0, 16);
    f.drift = rand(-9, 9);
    f.sway = rand(9, 26);
    f.freq = rand(.5, 1.4);
    f.phase = rand(0, Math.PI * 2);
    f.alpha = .27 + f.r * .19;
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    width = document.documentElement.clientWidth;
    height = innerHeight;
    size(sky, width, height);
    const count = Math.max(22, Math.min(120, Math.round(width * height / 14500)));
    while (flakes.length < count) {
      const f = {};
      spawn(f, true);
      flakes.push(f);
    }
    flakes.length = count;
    for (const s of surfaces) fit(s);
  }

  // A height profile, sampled about every three pixels. Neighbouring deposits
  // overlap and form a continuous ridge instead of a row of separate flakes.
  function deposit(s, x, radius, amount) {
    const start = Math.max(1, Math.floor((x - radius) / s.step));
    for (let i = start; i < s.depth.length - 1 && i * s.step < x + radius; i++) {
      const u = (i * s.step - x) / radius;
      if (Math.abs(u) >= 1) continue;
      const rise = (1 - u * u) ** 2 * amount * rand(.83, 1.17);
      s.depth[i] = Math.min(s.max, s.depth[i] + rise * (1 - s.depth[i] / s.max));
    }
    s.dirty = true;
  }

  function fit(s) {
    const el = s.el, w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    const radius = getComputedStyle(el).borderTopLeftRadius;
    s.radius = Math.min(w / 2, h / 2, radius.endsWith('%') ? Math.min(w, h) * parseFloat(radius) / 100 : parseFloat(radius));
    const inset = el !== s.canvas.parentNode;
    s.canvas.style.left = (inset ? el.offsetLeft : 0) + 'px';
    s.canvas.style.top = ((inset ? el.offsetTop : 0) - s.max - 2) + 'px';
    size(s.canvas, w, s.max + s.radius + 6);
    s.w = w;
    const n = Math.max(4, Math.round(w / 3));
    s.step = w / n;
    if (!s.depth) {
      s.depth = new Float32Array(n + 1);
      if (s === bar) {
        for (let i = 1; i < n; i++) s.depth[i] = rand(4, 7);
      }
      const patches = Math.max(1, Math.round(w / rand(55, 150)));
      for (let i = 0; i < patches; i++) {
        const x = rand(.1, .9) * w;
        deposit(s, x, rand(13, 36), rand(1.5, 4));
        deposit(s, x + rand(-18, 18), rand(6, 17), rand(.8, 2.6));
      }
    } else if (s.depth.length !== n + 1) {
      const old = s.depth;
      s.depth = Float32Array.from({length: n + 1}, (_, i) => old[Math.round(i / n * (old.length - 1))]);
    }
    paint(s);
  }

  // Follow the rounded rim, thinning the snow where the sides get steep.
  function rim(s, x) {
    const d = Math.max(0, s.radius - Math.min(x, s.w - x));
    return s.radius - Math.sqrt(Math.max(0, s.radius ** 2 - d ** 2));
  }
  function depth(s, x) {
    const taper = Math.min(1, Math.min(x, s.w - x) / Math.max(4, s.radius * .7));
    return s.depth[Math.round(x / s.step)] * taper;
  }

  function paint(s) {
    const g = s.canvas.getContext('2d'), base = s.max + 2;
    g.clearRect(0, 0, s.w, base + s.radius + 4);
    g.beginPath();
    let start = -1;
    for (let i = 1; i < s.depth.length; i++) {
      if (s.depth[i] > .15) {
        if (start < 0) {
          start = i - 1;
          g.moveTo(start * s.step, base + rim(s, start * s.step));
        }
        const x = i * s.step, next = x + s.step;
        const y = base + rim(s, x) - depth(s, x);
        g.quadraticCurveTo(x, y, (x + next) / 2, (y + base + rim(s, next) - depth(s, next)) / 2);
      } else if (start >= 0) {
        g.lineTo(i * s.step, base + rim(s, i * s.step));
        for (let j = i - 1; j > start; j--) {
          const x = j * s.step;
          g.lineTo(x, base + rim(s, x) + Math.min(1.6, depth(s, x) * .26));
        }
        g.closePath();
        start = -1;
      }
    }
    const shade = g.createLinearGradient(0, base - 4, 0, base + 2);
    shade.addColorStop(0, '#fafafa');
    shade.addColorStop(.62, '#ededed');
    shade.addColorStop(1, '#bcbcbc');
    g.fillStyle = shade;
    g.fill();
    s.dirty = false;
  }

  const observer = new ResizeObserver(entries => {
    for (const entry of entries) fit(surfaces.find(s => s.el === entry.target));
  });

  // The hover lift dislodges a small patch, favouring deeper snow near the pointer.
  function shake(s, e) {
    const now = performance.now();
    if (off() || !s.depth || now < s.nextShake) return;
    const b = s.el.getBoundingClientRect();
    if (!b.width) return;
    const at = (e.clientX - b.left) * s.w / b.width;
    let center = 0, best = 0;
    for (let i = 1; i < s.depth.length - 1; i++) {
      const x = i * s.step, h = depth(s, x);
      if (h < .6) continue;
      const score = h / (1 + Math.abs(x - at) / 45);
      if (score > best) { best = score; center = x; }
    }
    if (!best) return;
    // A tap can trigger both pointerenter and pointerdown.
    s.nextShake = now + 350;
    const radius = Math.min(24, s.w * .36);
    const direction = center < s.w / 2 ? -1 : 1;
    loosen(s, b, center, radius, direction * 60);
  }

  // Give loose snow a source and an amount so it can settle elsewhere without
  // turning every tiny chip into a full flake's worth of new snow.
  function loosen(s, b, center, radius, kick) {
    const start = Math.max(1, Math.floor((center - radius) / s.step));
    for (let i = start; i < s.depth.length - 1 && i * s.step < center + radius; i++) {
      const x = i * s.step, d = (x - center) / radius;
      if (Math.abs(d) >= 1) continue;
      const h = depth(s, x), fraction = .55 * (1 - d * d) ** 2;
      s.depth[i] *= 1 - fraction;
      if (h * fraction < .3 || bits.length >= 180) continue;
      bits.push({
        source: s, x: b.left + x * b.width / s.w, y: b.top + rim(s, x) - h,
        vx: kick + rand(-40, 40) + d * 55, vy: rand(-115, 10), r: rand(1, 2.3),
        amount: h * fraction * s.step
      });
    }
    s.dirty = true;
  }

  function attach(el) {
    const host = el.closest('.card, .search') || el;
    const canvas = layer(host, 'position:absolute;z-index:2');
    canvas.className = 'jx-drift';
    const s = {el, canvas, menu: el.closest('.jx-dock-items'), max: el === search ? 22 : 8, melt: 0};
    if (el === search) bar = s;
    else {
      s.nextShake = 0;
      const dislodge = e => shake(s, e);
      host.addEventListener('pointerenter', dislodge);
      host.addEventListener('pointerdown', dislodge, {passive: true});
    }
    surfaces.push(s);
    observer.observe(el);
  }

  function land(f, previousY) {
    for (const s of visible) {
      if (s === f.source) continue;
      const b = s.box;
      if (f.x < b.left + 2 || f.x > b.right - 2 || f.y < b.top - s.max || previousY > b.top + s.radius) continue;
      const x = (f.x - b.left) * s.w / b.width;
      const y = b.top + rim(s, x) - depth(s, x);
      if (previousY >= y || f.y < y) continue;
      if (f.source) {
        const radius = 4 + f.r * 2;
        deposit(s, x, radius, f.amount / radius);
      } else {
        if (Math.random() > (s === bar ? .82 : .42)) continue;
        deposit(s, x, 7 + f.r * 5, 1.1 + f.r * .95);
      }
      return true;
    }
    return false;
  }

  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000, dt = Math.min(.05, now - last);
    last = now;
    if (off()) return;
    visible = surfaces.filter(s => {
      if (!s.depth || (s.menu && !s.menu.closest('.jx-dock.open'))) return false;
      const b = s.box = s.el.getBoundingClientRect();
      return b.width && b.top < height + s.max && b.top + s.radius >= 0;
    });
    ctx.clearRect(0, 0, width, height);
    for (const f of flakes) {
      const py = f.y;
      const vx = f.drift + Math.cos(now * f.freq + f.phase) * f.sway;
      f.x += vx * dt;
      f.y += f.vy * dt;
      if (f.y > height + 12 || f.x < -50 || f.x > width + 50 || land(f, py)) spawn(f, false);
      else streak(f, vx, f.alpha);
    }
    fall(dt);
    for (const s of visible) {
      if (s !== bar) {
        s.melt += dt;
        if (s.melt >= .25) {
          for (let i = 1; i < s.depth.length - 1; i++) {
            if (s.depth[i] <= 0) continue;
            s.depth[i] = Math.max(0, s.depth[i] - s.melt * .085);
            s.dirty = true;
          }
          s.melt = 0;
        }
      }
      if (s.dirty) paint(s);
    }
  }

  // Test only the downward path. A chip flying up through its own drift
  // should clear it, then fall until another rim catches it or it leaves view.
  function fall(dt) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i], py = p.y;
      p.vy += 700 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > height + 12 || p.x < -12 || p.x > width + 12 || (p.vy > 0 && land(p, py))) {
        bits.splice(i, 1);
      } else {
        streak(p, p.vx, .9);
      }
    }
  }

  // The drift extends outside the button, so hit-test its rim in viewport
  // coordinates. Leave the underlying links, clicks and scrolling alone.
  let before = null;
  window.addEventListener('pointermove', e => {
    const dx = before ? e.clientX - before.x : 0;
    const dy = before ? e.clientY - before.y : 0;
    before = {x: e.clientX, y: e.clientY};
    if (off() || (!dx && !dy) || e.target.closest('dialog,[role="dialog"],.aiinfo-panel,.jx-panel')) return;
    const dock = e.target.closest('.jx-dock');
    for (let i = visible.length - 1; i >= 0; i--) {
      const s = visible[i], b = s.box;
      if (e.clientX <= b.left + 2 || e.clientX >= b.right - 2 ||
          e.clientY < b.top - s.max - 6 || e.clientY > b.top + s.radius + 5) continue;
      if (dock && !dock.contains(s.el)) continue;
      const x = (e.clientX - b.left) * s.w / b.width;
      const edge = b.top + rim(s, x), h = depth(s, x);
      if (h < .5 || e.clientY < edge - h - 6 || e.clientY > edge + 5) continue;
      loosen(s, b, x, 10, Math.max(-170, Math.min(170, dx * 6)));
      break;
    }
  }, {passive: true});

  document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => {
    resize();
    const targets = '#site-search, .card-media, .suggest, .jx-dock-btn, .jx-dock-items > button, .jx-dock .aiinfo-btn';
    document.querySelectorAll(targets).forEach(attach);
    window.addEventListener('resize', resize);
    requestAnimationFrame(frame);
  }));
})();
