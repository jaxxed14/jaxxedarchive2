// One snowfall feeds every surface. Only airborne particles use the fixed canvas.
// Each drift belongs to its element so scrolling, hover transforms and reveals move it too.
(() => {
  'use strict';
  if (/[?&]snow=(off|0|no|false)(&|#|$)/i.test(location.search)) return;
  const off = () => !!window.jxSeason || document.documentElement.classList.contains('jx-no-snow');
  const rand = (a, b) => a + Math.random() * (b - a);
  const flakes = [], bits = [], falling = [], surfaces = [];
  const MAX_RADIUS = 26, GRAVITY = 700;
  const BANK_HEIGHT = 16, PILE_HEIGHT = 32;
  const search = document.getElementById('site-search');
  const ground = document.querySelector('.winter-ground');
  let groundY; // Page bottom in the same viewport coordinates as airborne snow.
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

  // Keep a shallow strip at the end of the document. Its height samples are reused
  // regardless of how many flakes have landed or how long the page stays open.
  const bank = {
    canvas: layer(ground, 'position:absolute;bottom:-4px;left:-8px;z-index:99998'),
    max: PILE_HEIGHT, base: PILE_HEIGHT + 2 * MAX_RADIUS + 6, radius: 0, nextPaint: 0
  };
  bank.canvas.className = 'jx-drift';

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
    const r = f.r * (f.source ? 1.3 : .95);
    const exposure = Math.min(.005, r * .6 / Math.hypot(vx, f.vy));
    for (let i = 3; i >= 0; i--) {
      const t = i * exposure;
      ctx.globalAlpha = alpha * (.72 - i * .2);
      ctx.drawImage(sprite, f.x - vx * t - r, f.y - f.vy * t - r, 2 * r, 2 * r);
    }
  }

  function spawn(f, anywhere) {
    // Distant flakes are smaller, dimmer and slower than those in front.
    const near = Math.random() ** 1.6;
    f.r = 1 + near * 1.45;
    f.x = rand(-35, width + 35);
    f.y = anywhere ? rand(0, height) : rand(-60, -8);
    f.vy = 62 + near * 66 + rand(0, 18);
    f.drift = rand(-20, 20);
    f.sway = rand(12, 32);
    f.freq = rand(.6, 1.5);
    f.phase = rand(0, Math.PI * 2);
    f.alpha = .42 + near * .43;
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    width = document.documentElement.clientWidth;
    height = innerHeight;
    groundY = ground.getBoundingClientRect().bottom;
    size(sky, width, height);
    // Pad the ends so the bank meets both sides of the viewport.
    release();
    const oldWidth = bank.w ? bank.w - 16 : width;
    const resting = parked.splice(0);
    profile(bank, width + 16);
    for (const ball of resting) {
      ball.x = 8 + (ball.x - 8) * width / oldWidth;
      park(ball);
    }
    const count = Math.max(24, Math.min(140, Math.round(width * height / 10300)));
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
  function deposit(s, x, radius, amount, natural = false) {
    const start = Math.max(1, Math.floor((x - radius) / s.step));
    for (let i = start; i < s.depth.length - 1 && i * s.step < x + radius; i++) {
      const u = (i * s.step - x) / radius;
      if (Math.abs(u) >= 1) continue;
      const rise = (1 - u * u) ** 2 * amount * rand(.83, 1.17);
      const limit = s === bank || natural ? s.limits[i] : (s.snowLimit ?? s.max);
      if (s.depth[i] >= limit) continue;
      const next = s.depth[i] + rise * (1 - s.depth[i] / limit);
      s.depth[i] = limit - next < .05 ? limit : next;
      s.dirty = true;
    }
  }

  function fit(s) {
    const el = s.el, w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    const radius = getComputedStyle(el).borderTopLeftRadius;
    s.radius = Math.min(w / 2, h / 2, radius.endsWith('%') ? Math.min(w, h) * parseFloat(radius) / 100 : parseFloat(radius));
    const inset = el !== s.canvas.parentNode;
    s.canvas.style.left = (inset ? el.offsetLeft : 0) + 'px';
    s.base = s.max + 4 + (s.rollable ? MAX_RADIUS * 2 : 0);
    s.canvas.style.top = ((inset ? el.offsetTop : 0) - s.base) + 'px';
    profile(s, w);
  }

  function profile(s, w) {
    size(s.canvas, w, s.base + s.radius + 4);
    if (s.ball) s.ball.x = Math.max(s.ball.r, Math.min(w - s.ball.r, s.ball.x * w / s.w));
    s.w = w;
    const n = Math.max(4, Math.round(w / (s === bank ? 4 : 3)));
    s.step = w / n;
    // Thin, gently undulating frost from snowfall. Snow moved by hand can pile higher.
    const phase = s.phase ??= rand(0, 2 * Math.PI);
    s.limits = Float32Array.from({length: n + 1}, (_, i) => {
      const x = i * s.step;
      if (s === bank) {
        return BANK_HEIGHT - 4 + 2 * Math.sin(x / 43) + 1.3 * Math.sin(x / 17) + .6 * Math.sin(x / 6);
      }
      return (s.rollable ? 4.4 : 3) + .38 * Math.sin(x / 30 + phase) + .19 * Math.sin(x / 9 + phase);
    });
    if (!s.depth) {
      s.depth = new Float32Array(n + 1);
      if (s === bank) {
        for (let i = 1; i < n; i++) s.depth[i] = rand(4, 7);
      } else {
        for (let i = 1; i < n; i++) {
          const cover = s.rollable ? .44 : .24 + .15 * Math.sin(i * s.step / 22 + phase);
          s.depth[i] = s.limits[i] * cover + rand(-.14, .14);
        }
        const patches = Math.max(1, Math.round(w / 125));
        for (let i = 0; i < patches; i++) {
          deposit(s, rand(.1, .9) * w, rand(22, 48), rand(.4, 1.1), true);
        }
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
    const g = s.canvas.getContext('2d'), base = s.base;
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
    const shade = g.createLinearGradient(0, base - (s === bank ? 10 : 2), 0, base + 1);
    shade.addColorStop(0, '#fafafa');
    shade.addColorStop(.62, '#ededed');
    shade.addColorStop(1, '#bcbcbc');
    g.fillStyle = shade;
    g.fill();
    if (s === bank) paintBankBalls(g);
    if (s.ball) drawBall(g, s.ball, base + ballY(s));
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
    // Leave room above the natural snow line for a ridge pushed by the shovel.
    const snowLimit = el === search ? 22 : 8;
    const s = {el, canvas, menu: el.closest('.jx-dock-items'), snowLimit, max: snowLimit + 10, melt: 0};
    s.rollable = el === search || el.matches('.suggest');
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

  // A resting ball is painted on the element's own canvas, just like its drift.
  function ballY(s) {
    const {x, r} = s.ball;
    return rim(s, x) - depth(s, x) - r + .6;
  }

  // Form a slightly lumpy outline once per ball. The same outline rotates
  // and grows with it, avoiding frame-to-frame noise.
  function packedSnow() {
    const path = new Path2D();
    const points = Array.from({length: 18}, (_, i) => {
      const a = i * Math.PI / 9;
      const r = 1 + .032 * Math.sin(3 * a) + rand(-.05, .05);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    for (let i = 0; i <= points.length; i++) {
      const [x, y] = points[i % points.length];
      const [nx, ny] = points[(i + 1) % points.length];
      const mx = (x + nx) / 2, my = (y + ny) / 2;
      if (i === 0) path.moveTo(mx, my);
      else path.quadraticCurveTo(x, y, mx, my);
    }
    path.closePath();
    return path;
  }

  function drawBall(g, ball, y) {
    const {x, r, angle} = ball;
    g.save();
    g.globalAlpha = 1;
    g.translate(x, y);
    g.scale(r, r);
    g.rotate(angle);
    const light = -2.2 - angle;
    const shade = g.createRadialGradient(.5 * Math.cos(light), .5 * Math.sin(light), 0, 0, 0, 1.1);
    shade.addColorStop(0, '#fff');
    shade.addColorStop(.65, '#f3f3f3');
    shade.addColorStop(1, '#bababa');
    g.fillStyle = shade;
    g.fill(ball.outline);
    g.restore();
  }

  function gather(s, ball, start, end, padding) {
    const from = Math.max(1, Math.floor((Math.min(start, end) - padding) / s.step));
    const to = Math.min(s.depth.length - 2, Math.ceil((Math.max(start, end) + padding) / s.step));
    const capacity = MAX_RADIUS ** 3;
    let volume = ball.r ** 3;
    for (let i = from; i <= to; i++) {
      if (volume >= capacity) break;
      const take = Math.min(depth(s, i * s.step) * .72, (capacity - volume) / (s.step * 2.6));
      s.depth[i] -= take;
      volume += take * s.step * 2.6;
    }
    ball.r = Math.min(MAX_RADIUS, Math.cbrt(volume));
    s.dirty = true;
  }

  // Only the bottom strip lets you grab snowballs. Parked
  // balls share its cached canvas, including the theme filter and snow switch.
  const parked = [];
  let grip = null, previousX = null;
  const strip = bank.canvas;
  strip.style.pointerEvents = 'auto';
  strip.style.touchAction = 'none';
  strip.style.userSelect = 'none';
  strip.style.cursor = 'grab';
  strip.title = 'Drag along the snow to roll, then lift and flick to throw';

  function paintBankBalls(g) {
    // Keep the transparent part of the canvas click-through above the bank.
    const top = bank.base - Math.max(BANK_HEIGHT, ...bank.depth);
    const edge = ['0px ' + top + 'px'];
    parked.sort((a, b) => a.x - b.x);
    for (const ball of parked) {
      const y = bank.base - depth(bank, ball.x) - ball.r + 1;
      const left = ball.x - ball.r - 2, right = ball.x + ball.r + 2;
      const high = Math.min(top, y - ball.r - 3);
      edge.push(left + 'px ' + top + 'px', left + 'px ' + high + 'px',
        right + 'px ' + high + 'px', right + 'px ' + top + 'px');
      drawBall(g, ball, y);
    }
    strip.style.clipPath = 'polygon(' + edge.join(',') + ',100% ' + top + 'px,100% 100%,0 100%)';
  }

  function onBank(x) {
    return parked.find(ball => Math.abs(ball.x - x) <= ball.r + 4);
  }

  function pack(x) {
    const ball = {x, r: 0, angle: 0, outline: packedSnow()};
    gather(bank, ball, x, x, 18);
    return ball.r >= 2 ? ball : null;
  }

  function park(ball) {
    ball.x = Math.max(8 + ball.r, Math.min(bank.w - 8 - ball.r, ball.x));
    for (let i = parked.length - 1; i >= 0; i--) {
      const other = parked[i];
      if (Math.abs(ball.x - other.x) > other.r + ball.r + 5) continue;
      ball.r = Math.min(MAX_RADIUS, Math.cbrt(ball.r ** 3 + other.r ** 3));
      parked.splice(i, 1);
    }
    if (parked.length >= 6) {
      const old = parked.shift();
      deposit(bank, old.x, old.r * 2, old.r);
    }
    ball.x = Math.max(8 + ball.r, Math.min(bank.w - 8 - ball.r, ball.x));
    parked.push(ball);
    bank.dirty = true;
    bank.nextPaint = 0;
  }

  function roll(ball, x) {
    const start = ball.x;
    x = Math.max(8, Math.min(bank.w - 8, x));
    gather(bank, ball, start, x, 6);
    ball.x = x;
    ball.angle += (x - start) / ball.r;
    bank.nextPaint = 0;
  }

  // Push the snow under the blade into a tapered ridge ahead of it. Only
  // remove what fits, so a full ridge or the end of a ledge stops the plow.
  function plow(s, x, dx) {
    const dir = Math.sign(dx);
    if (!dir) return;
    const distance = Math.abs(dx);
    const edge = x + 13 * dir;
    if (s === bank) {
      const ball = onBank(edge) || onBank(x);
      if (ball && (ball.x - x) * dir >= 0) {
        // A blade lowered onto a ball must not snap it out of the way.
        const overlap = (edge - ball.x) * dir + ball.r;
        if (overlap > 0) {
          parked.splice(parked.indexOf(ball), 1);
          roll(ball, ball.x + dir * Math.min(distance, overlap));
          park(ball);
        }
      }
    } else if (s.ball && (s.ball.x - x) * dir >= 0) {
      const contact = s.ball.x - dir * (s.ball.r + 3);
      push(s, contact + dir * Math.min(distance, (edge - contact) * dir), ballY(s), dx);
    }

    const last = s.depth.length - 2;
    const front = Math.round((x + 7 * dir) / s.step);
    if (front < 1 || front > last) return;
    const back = Math.min(last, Math.max(1, front - dir * Math.ceil(14 / s.step)));
    let available = 0;
    for (let i = front; i !== back; i -= dir) available += s.depth[i];
    if (available < .01) return;

    // Displace a fraction per pixel of travel, independent of pointer event rate.
    const displaced = available * (1 - Math.exp(-distance / 4.5));
    const span = Math.ceil(56 / s.step);
    let moved = 0;
    for (let k = 1; k <= span && moved < displaced; k++) {
      const i = front + dir * k;
      if (i < 1 || i > last) break;
      const room = s.max - s.depth[i];
      const share = (displaced - moved) * Math.min(1, 2 / Math.min(7, span - k + 1));
      const amount = Math.min(room, share);
      s.depth[i] += amount;
      moved += amount;
    }
    if (!moved) return;
    // Let steep faces slump forward, preserving the snow in adjacent samples.
    const settle = Math.min(.5, distance / 4);
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 1; k <= span + 6; k++) {
        const i = front + dir * k, next = i + dir;
        if (next < 1 || next > last) break;
        const excess = s.depth[i] - s.depth[next] - s.step * .65;
        if (excess <= 0) continue;
        s.depth[i] -= excess * settle;
        s.depth[next] += excess * settle;
      }
    }
    const keep = 1 - moved / available;
    for (let i = front; i !== back; i -= dir) s.depth[i] *= keep;
    s.dirty = true;
    if (s === bank) bank.nextPaint = 0;
  }

  function moveGrip(e) {
    const x = e.clientX + 8, ball = grip.ball;
    const y = e.clientY + grip.offset;
    if (y >= groundY - Math.max(18, depth(bank, x) + 3)) roll(ball, x);
    else ball.x = x;
    const t = e.timeStamp;
    grip.trail.push({x, y: e.clientY, t});
    while (grip.trail.length > 2 && t - grip.trail[0].t > 100) grip.trail.shift();
    grip.y = y;
  }

  function release(e) {
    if (!grip || (e && grip.id !== e.pointerId)) return;
    const {id, ball, trail, offset} = grip;
    grip = null;
    previousX = null;
    if (strip.hasPointerCapture(id)) strip.releasePointerCapture(id);
    strip.style.cursor = 'grab';
    if (!e || e.type !== 'pointerup' || e.clientY + offset >= groundY - Math.max(18, depth(bank, ball.x) + 3)) {
      park(ball);
      return;
    }
    const first = trail[0], last = trail[trail.length - 1];
    const dt = Math.max(16, e.timeStamp - first.t);
    const speed = e.timeStamp - last.t > 90 ? 0 : 1000 / dt;
    // Limit the speed of a quick flick without changing its direction.
    const vx = (e.clientX + 8 - first.x) * speed, vy = (e.clientY - first.y) * speed;
    const limit = Math.min(850, Math.sqrt(2 * GRAVITY * Math.max(60, e.clientY - 2 * ball.r)) * .92);
    const scale = limit / Math.max(limit, Math.hypot(vx, vy));
    falling.push({...ball, source: bank, x: e.clientX, y: e.clientY + offset - ball.r,
      vx: vx * scale, vy: vy * scale});
  }

  strip.addEventListener('pointerdown', e => {
    if (off() || grip || !e.isPrimary || e.button !== 0) return;
    const x = e.clientX + 8;
    const ball = onBank(x) || pack(x);
    if (!ball) return;
    e.preventDefault();
    strip.setPointerCapture(e.pointerId);
    if (parked.includes(ball)) parked.splice(parked.indexOf(ball), 1);
    strip.style.cursor = 'grabbing';
    bank.dirty = true;
    bank.nextPaint = 0;
    // Hold the ball where it was grabbed, even near the top of a large ball.
    const offset = Math.max(0, Math.min(2 * ball.r, groundY - depth(bank, ball.x) - e.clientY));
    grip = {id: e.pointerId, ball, offset, trail: []};
    moveGrip(e);
  });
  strip.addEventListener('pointermove', e => {
    if (off() || !e.isPrimary) return;
    if (grip) {
      if (grip.id === e.pointerId) moveGrip(e);
      return;
    }
    const x = e.clientX + 8, dx = previousX === null ? 0 : x - previousX;
    previousX = x;
    if (!dx || e.buttons || e.pointerType === 'touch') return;
    if (e.clientY < groundY - Math.max(12, depth(bank, x) + 3) || Math.abs(dx) > 75) return;
    const ball = onBank(x) || onBank(x - dx);
    if (ball) {
      if ((ball.x - x + dx) * dx < 0) return;
      parked.splice(parked.indexOf(ball), 1);
      roll(ball, x + Math.sign(dx) * (ball.r + 1));
      park(ball);
    } else if (e.clientY >= groundY - depth(bank, x) - 3) {
      const fresh = pack(x);
      if (fresh) park(fresh);
    }
  });
  strip.addEventListener('pointerleave', () => { previousX = null; });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) strip.addEventListener(type, release);
  window.addEventListener('blur', () => release());

  // The handle and blade are linked masses. Contact at one end tips the
  // other down onto the bank. Once both settle there's no per-frame work.
  let stepShovel;
  function initShovel() {
    const panel = document.querySelector('dialog.jx-panel');
    const row = panel?.querySelector('input[data-name="snow"]')?.closest('label');
    if (!row) return;
    const shelf = document.createElement('div');
    shelf.className = 'jx-snow-row';
    row.before(shelf);
    const tool = document.createElement('button');
    tool.className = 'jx-shovel';
    tool.type = 'button';
    tool.title = 'Drag the shovel onto the snow';
    tool.setAttribute('aria-label', tool.title);
    tool.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><g stroke="#182c39" stroke-width="1.4"><path fill="#daae76" d="M16 8h4v17h-4z"/><path fill="#e95649" d="M11 1h14v4q-7 11-14 0z"/><path fill="#add6e9" d="M7 21h22v10q-11 7-22 0z"/><path stroke="#6792ab" d="M12 23v7m6-7v9m6-9v7"/></g></svg>';
    shelf.append(row, tool);

    const handle = {r: 10}, blade = {r: 16};
    const ends = [handle, blade], length = 38;
    let drag = null, moving = false, still = 0;

    function draw() {
      const angle = Math.atan2(handle.x - blade.x, blade.y - handle.y);
      const x = handle.x + (blade.x - handle.x) * .56;
      const y = handle.y + (blade.y - handle.y) * .56;
      tool.style.transform = 'translate(' + (x - 32) + 'px,' + (y - 32) + 'px) rotate(' + angle + 'rad)';
    }

    function putBack() {
      drag = null;
      moving = false;
      tool.removeAttribute('style');
      shelf.appendChild(tool);
    }

    function collide(p) {
      if (p.x < p.r || p.x > width - p.r) {
        p.x = Math.max(p.r, Math.min(width - p.r, p.x));
        p.vx *= -.32;
      }
      const ceiling = p.r - ground.clientHeight;
      if (p.y < ceiling) {
        p.y = ceiling;
        p.vy = Math.abs(p.vy) * .25;
      }
      const floor = -depth(bank, p.x + 8) - p.r + 2;
      if (p.y >= floor) {
        p.y = floor;
        if (p.vy > 0) p.vy = p.vy > 55 ? -p.vy * .23 : 0;
        p.vx *= .76;
      }
    }

    stepShovel = dt => {
      if (!moving || drag || !dt) return;
      const steps = Math.ceil(dt * 120), t = dt / steps;
      for (let i = 0; i < steps; i++) {
        for (const p of ends) {
          p.vy += 1350 * t;
          p.x += p.vx * t;
          p.y += p.vy * t;
          collide(p);
        }
        const dx = blade.x - handle.x, dy = blade.y - handle.y;
        const distance = Math.hypot(dx, dy) || 1;
        const nx = dx / distance, ny = dy / distance;
        const stretch = distance - length;
        const speed = nx * (blade.vx - handle.vx) + ny * (blade.vy - handle.vy);
        for (const p of ends) {
          const weight = p === handle ? .65 : -.35;
          p.x += nx * stretch * weight;
          p.y += ny * stretch * weight;
          p.vx += nx * speed * weight;
          p.vy += ny * speed * weight;
          collide(p);
        }
      }
      draw();
      still = ends.every(p => Math.hypot(p.vx, p.vy) < 6) ? still + dt : 0;
      if (still > .2) moving = false;
    };

    // Start each contact at rest. A small amount of play filters hand jitter
    // on placement and reversal while still accumulating slow, deliberate drags.
    function contact(s, x) {
      if (drag.surface !== s) {
        drag.surface = s;
        drag.anchor = drag.lastX = x;
        drag.direction = 0;
        return;
      }
      const dx = x - drag.lastX;
      if (dx * drag.direction < 0) {
        drag.anchor = drag.lastX;
        drag.direction = 0;
      }
      drag.lastX = x;
      if (drag.direction) return plow(s, x, dx);
      const delta = x - drag.anchor;
      if (Math.abs(delta) <= 3) return;
      drag.direction = Math.sign(delta);
      plow(s, x, delta - 3 * drag.direction);
    }

    function sweep(x, y) {
      if (y >= groundY - bank.max) return contact(bank, x + 8);
      for (const s of visible) {
        const b = s.box;
        if (x < b.left || x > b.right) continue;
        const local = (x - b.left) * s.w / b.width;
        const edge = b.top + rim(s, local);
        if (y < edge - s.max - 5 || y > edge + 8) continue;
        return contact(s, local);
      }
      drag.surface = null;
    }

    function hold(e) {
      const dt = Math.max(12, e.timeStamp - drag.time);
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      const oldX = blade.x || 0, oldY = blade.y || 0;
      // A steady grip keeps the blade aligned with the pointer even at low speeds.
      const angle = .46;
      handle.x = e.clientX;
      handle.y = Math.min(groundY - length * Math.cos(angle) - blade.r, e.clientY);
      blade.x = handle.x - length * Math.sin(angle);
      blade.y = handle.y + length * Math.cos(angle);
      for (const p of ends) {
        p.vx = Math.max(-680, Math.min(680, dx * 1000 / dt));
        p.vy = Math.max(-680, Math.min(680, dy * 1000 / dt));
      }
      draw();
      // Sample the swept blade on fast drags without digging from the last drop.
      const x = blade.x;
      if (!drag.moved || Math.abs(dx) < Math.abs(dy) * .3) {
        drag.surface = null;
        sweep(x, blade.y + 11);
      } else {
        const steps = Math.max(1, Math.ceil(Math.hypot(x - oldX, blade.y - oldY) / 2));
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          sweep(oldX + (x - oldX) * u, oldY + 11 + (blade.y - oldY) * u);
        }
      }
      Object.assign(drag, {x: e.clientX, y: e.clientY, time: e.timeStamp, moved: true});
    }

    tool.addEventListener('pointerdown', e => {
      if (off() || grip || drag || !e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      tool.setPointerCapture(e.pointerId);
      drag = {id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, moved: false};
    });
    tool.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
      if (tool.parentNode !== document.body) {
        if (panel.open) panel.close();
        document.body.appendChild(tool);
        tool.style.width = tool.style.height = '64px';
        tool.setPointerCapture(e.pointerId);
      }
      hold(e);
    });
    function drop(e) {
      if (!drag || (e && drag.id !== e.pointerId)) return;
      const last = drag;
      drag = null;
      if (!last.moved) return;
      if (e && (e.clientX <= 0 || e.clientX >= width || e.clientY <= 0)) return putBack();
      if (!e || e.timeStamp - last.time > 80) {
        for (const p of ends) p.vx = p.vy = 0;
      }
      // Held positions follow the pointer. On release switch to coordinates
      // measured up from the page bottom, including while falling offscreen.
      const bottom = ground.getBoundingClientRect().bottom;
      for (const p of ends) p.y -= bottom;
      ground.appendChild(tool);
      draw();
      still = 0;
      moving = true;
    }
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
    window.addEventListener('blur', () => drop());
    window.addEventListener('resize', () => {
      if (!panel.contains(tool) && !drag) { moving = true; still = 0; }
    });
    window.addEventListener('jx-settings', () => { if (off()) putBack(); });
  }

  // Only a sideways sweep against the trailing face can move a ball. No
  // capture or held state: leaving it alone or moving away leaves it in place.
  function push(s, x, y, dx) {
    const dir = Math.sign(dx);
    let ball = s.ball;
    if (ball) {
      const gap = (ball.x - x) * dir;
      if (gap > ball.r + 3 || gap + Math.abs(dx) < 0 ||
          y < ballY(s) - ball.r - 7 || y > rim(s, ball.x) + 6) return false;
    } else {
      // Leave the last stretch clear so the end of one sweep cannot launch a second ball.
      const runway = dir > 0 ? s.w - x : x;
      if (runway < MAX_RADIUS * 2 + 4 || x < 3 || x > s.w - 3 || depth(s, x) < .75 ||
          y < rim(s, x) - depth(s, x) - 5 || y > rim(s, x) + 4) return false;
      ball = s.ball = {x, r: 0, angle: 0, outline: packedSnow()};
    }

    // Sweep through all crossed columns, even when pointer events are far apart.
    const start = ball.x;
    const end = Math.max(0, Math.min(s.w, x + dir * (ball.r + 4)));
    gather(s, ball, start, end, 4);
    ball.x = Math.max(ball.r, Math.min(s.w - ball.r, x + dir * (ball.r + 3)));
    ball.angle += (ball.x - start) / Math.max(1, ball.r);
    s.dirty = true;
    if (ball.x <= ball.r || ball.x >= s.w - ball.r) {
      const b = s.box;
      falling.push({...ball, source: s, x: b.left + ball.x * b.width / s.w,
        y: b.top + ballY(s), vx: dir * (100 + 5 * ball.r), vy: 0});
      s.ball = null;
    }
    return true;
  }

  function burst(ball, target, x) {
    const area = Math.PI * ball.r ** 2;
    const count = Math.ceil(5 + ball.r * 1.6);
    if (target) {
      const spread = ball.r * 2.6;
      deposit(target, x, spread, area * .4 / spread);
    }
    for (let i = 0; i < count && bits.length < 220; i++) {
      bits.push({
        source: ball.source, x: ball.x + rand(-.6, .6) * ball.r,
        y: ball.y + rand(-.5, .5) * ball.r, vx: ball.vx * .2 + rand(-200, 200),
        vy: rand(-205, -35), r: rand(1, 2.7), amount: area * (target ? .6 : 1) / count
      });
    }
  }

  // The tree lives behind the snowbank. Store each branch in SVG units so
  // its snow stays on the same needles across viewport changes.
  const tree = document.querySelector('.holiday-tree');
  const branches = [];
  let treeBox;

  function initTree() {
    if (!tree) return;
    const overlay = tree.querySelector('.tree-snow');
    overlay.classList.add('jx-drift');
    const boughs = tree.querySelector('.boughs');
    treeBox = tree.getBoundingClientRect();

    // Follow the exposed part of each fir tier's quadratic edge
    // (M0 0 Q15 28 44 47), mirrored on the left.
    const tiers = [...boughs.querySelectorAll('use')].reverse();
    tiers.forEach((tier, level) => {
      const {a, d, e, f} = tier.transform.baseVal.consolidate().matrix;
      const inner = [5, 15, 23][level];
      const span = 44 * a - inner;
      const n = Math.ceil(span / 2);
      for (const side of [-1, 1]) {
        const path = document.createElementNS(overlay.namespaceURI, 'path');
        overlay.appendChild(path);
        const s = {path, side, inner, span, step: span / n, center: e, max: 7,
          depth: new Float32Array(n + 1), edge: []};
        for (let i = 0; i <= n; i++) {
          const x = (inner + i * s.step) / a;
          const t = (Math.sqrt(900 + 56 * x) - 30) / 28;
          s.edge.push(f + d * (56 * t - 9 * t * t));
        }
        deposit(s, span * .54, span * .6, rand(3, 5));
        branches.push(s);
      }
    });

    const syncTree = () => { tree.disabled = off(); };
    syncTree();
    window.addEventListener('jx-settings', syncTree);
    tree.addEventListener('click', () => {
      if (off()) return;
      treeBox = tree.getBoundingClientRect();
      if (!document.documentElement.classList.contains('jx-still') &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        boughs.getAnimations().forEach(anim => anim.cancel());
        boughs.animate([0, -6, 5, -3, 2, 0].map(deg => ({transform: 'rotate(' + deg + 'deg)'})),
          {duration: 440, easing: 'ease-out'});
      }
      for (const s of branches) {
        for (let i = 1; i < s.depth.length - 1; i++) {
          const h = s.depth[i];
          if (h < .15 || bits.length >= 220) continue;
          const x = s.center + s.side * (s.inner + i * s.step);
          bits.push({source: tree, x: treeBox.left + (x - 37) * treeBox.width / 132,
            y: treeBox.top + (s.edge[i] - h) * treeBox.height / 122,
            vx: s.side * rand(20, 130), vy: rand(-145, -25), r: rand(1, 2.7), amount: h * s.step});
        }
        s.depth.fill(0);
        s.path.removeAttribute('d');
        s.dirty = false;
      }
    });
  }

  function paintBranch(s) {
    const x = i => s.center + s.side * (s.inner + i * s.step);
    let path = 'M' + x(0) + ' ' + s.edge[0];
    for (let i = 1; i < s.depth.length; i++) {
      path += 'L' + x(i) + ' ' + (s.edge[i] - s.depth[i]);
    }
    for (let i = s.depth.length - 2; i > 0; i--) {
      path += 'L' + x(i) + ' ' + (s.edge[i] + s.depth[i] * .38);
    }
    s.path.setAttribute('d', path + 'Z');
    s.dirty = false;
  }

  function catchOnTree(p, previousY, radius) {
    if (!treeBox || p.source === tree || p.y + radius < treeBox.top ||
        p.x + radius < treeBox.left || p.x - radius > treeBox.right) return false;
    const scale = treeBox.width / 132;
    const x = (p.x - treeBox.left) / scale + 37;
    for (const s of branches) {
      const at = (x - s.center) * s.side - s.inner;
      if (at < -radius / scale || at > s.span + radius / scale) continue;
      const local = Math.max(0, Math.min(s.span, at));
      const i = Math.round(local / s.step);
      const y = treeBox.top + (s.edge[i] - s.depth[i]) * treeBox.height / 122 - radius;
      if (previousY >= y || p.y < y) continue;
      if (radius) {
        p.y = y;
        burst(p, s, local);
      } else {
        deposit(s, local, 6 + p.r * 3, p.source ? p.amount / 6 : 1 + p.r);
      }
      return true;
    }
    return false;
  }

  function land(f, previousY, radius = 0) {
    if (catchOnTree(f, previousY, radius)) return true;
    for (const s of visible) {
      if (s === f.source) continue;
      const b = s.box;
      if (f.x + radius < b.left + 2 || f.x - radius > b.right - 2 ||
          f.y + radius < b.top - s.max || previousY + radius > b.top + s.radius) continue;
      // The side of a large ball can clip a rounded corner even when its centre misses.
      const contact = Math.max(b.left + 2, Math.min(b.right - 2, f.x));
      const reach = radius ? Math.sqrt(Math.max(0, radius ** 2 - (contact - f.x) ** 2)) : 0;
      const x = (contact - b.left) * s.w / b.width;
      const y = b.top + rim(s, x) - depth(s, x) - reach;
      if (previousY >= y || f.y < y) continue;
      if (radius) {
        f.y = y;
        burst(f, s, x);
      } else if (f.source) {
        const spread = 4 + f.r * 2;
        deposit(s, x, spread, f.amount / spread);
      } else {
        if (Math.random() > (s === bar ? .82 : .42)) continue;
        deposit(s, x, 12 + f.r * 6, .34 + f.r * .32, true);
      }
      return true;
    }
    // Catch flakes and loose pieces even if a fast frame crossed the whole
    // bank. A ball bursts here, and its fragments can settle back on the bank.
    if (f.x < 0 || f.x > width) return false;
    // When the footer is out of view, credit exiting flakes to the bank
    // without simulating or drawing their journey down the unseen page.
    const belowView = !radius && groundY - bank.max > height && f.y >= height;
    if (!belowView && f.y + radius < groundY - bank.max) return false;
    const x = f.x + 8;
    const surface = groundY - depth(bank, x);
    if (!belowView && f.y + radius < surface) return false;
    if (radius) {
      f.y = surface - radius;
      burst(f, bank, x);
    } else if (f.source) {
      const spread = 5 + f.r * 2;
      deposit(bank, x, spread, f.amount / spread);
    } else {
      deposit(bank, x, 10 + f.r * 5, 1.2 + f.r);
    }
    return true;
  }

  function frame(ms) {
    if (window.jxSeason) return;
    requestAnimationFrame(frame);
    const now = ms / 1000, dt = Math.min(.05, now - last);
    last = now;
    if (off()) return;
    groundY = ground.getBoundingClientRect().bottom;
    if (tree) treeBox = tree.getBoundingClientRect();
    visible = surfaces.filter(s => {
      if (!s.depth || (s.menu && !s.menu.closest('.jx-dock.open'))) return false;
      const b = s.box = s.el.getBoundingClientRect();
      return b.width && b.top < height + s.base && b.top + s.radius >= 0;
    });
    ctx.clearRect(0, 0, width, height);
    // A shared breeze bends the trails together without synchronizing the flakes.
    const wind = 19 * Math.sin(now * .55) + 10 * Math.sin(now * 1.1 + 1);
    for (const f of flakes) {
      const py = f.y;
      const vx = wind + f.drift + Math.cos(now * f.freq + f.phase) * f.sway;
      f.x += vx * dt;
      f.y += f.vy * dt;
      if (f.y > height + 12 || f.x < -50 || f.x > width + 50 || land(f, py)) spawn(f, false);
      else streak(f, vx, f.alpha);
    }
    fall(dt);
    stepShovel?.(dt);
    for (const s of branches) if (s.dirty) paintBranch(s);
    if (grip?.ball) {
      const ball = grip.ball;
      const h = depth(bank, ball.x);
      const y = grip.y >= groundY - Math.max(18, h + 3) ? groundY - h : grip.y;
      drawBall(ctx, {...ball, x: ball.x - 8}, y - ball.r);
    }
    // Batch bursts into a single redraw. Idle or full banks need no painting.
    if (bank.dirty && groundY - bank.base <= height && now >= bank.nextPaint) {
      paint(bank);
      bank.nextPaint = now + .1;
    }
    for (const s of visible) {
      if (s !== bar) {
        s.melt += dt;
        if (s.melt >= .25) {
          for (let i = 1; i < s.depth.length - 1; i++) {
            if (s.depth[i] <= 0) continue;
            s.depth[i] = Math.max(0, s.depth[i] - s.melt * .025);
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
    for (let i = falling.length - 1; i >= 0; i--) {
      const ball = falling[i], py = ball.y;
      ball.vy += GRAVITY * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.angle += ball.vx * dt / ball.r;
      if (!land(ball, py, ball.r)) {
        if (ball.x - ball.r <= 0 || ball.x + ball.r >= width || ball.y + ball.r >= height ||
            (ball.source === bank && ball.y <= ball.r)) {
          // Break at the boundary while the inward spray is still visible.
          burst(ball);
        } else {
          drawBall(ctx, ball, ball.y);
          continue;
        }
      }
      falling.splice(i, 1);
    }

    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i], py = p.y;
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -12 || p.x > width + 12 || (p.vy > 0 && land(p, py)) || p.y > height + 12) {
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
    if (off() || grip?.ball || (!dx && !dy)) return;
    if (e.target === strip || e.target.closest('.jx-shovel')) return;
    if (e.target.closest('dialog,[role="dialog"],.aiinfo-panel,.jx-panel')) return;
    const dock = e.target.closest('.jx-dock');
    for (let i = visible.length - 1; i >= 0; i--) {
      const s = visible[i], b = s.box;
      if (dock && !dock.contains(s.el)) continue;
      const x = (e.clientX - b.left) * s.w / b.width;
      const oldY = e.clientY - dy - b.top;
      if (s.rollable && Math.abs(dx) > Math.abs(dy) && oldY >= -s.base && oldY <= 6 &&
          push(s, x, e.clientY - b.top, dx)) break;
      if (x <= 2 || x >= s.w - 2 || e.clientY < b.top - s.max - 6 || e.clientY > b.top + s.radius + 5) continue;
      const edge = b.top + rim(s, x), h = depth(s, x);
      if (h < .5 || e.clientY < edge - h - 6 || e.clientY > edge + 5) continue;
      loosen(s, b, x, 10, Math.max(-170, Math.min(170, dx * 6)));
      break;
    }
  }, {passive: true});

  document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => {
    if (window.jxSeason) return;
    resize();
    initShovel();
    initTree();
    const targets = '#site-search, .card-media, .suggest, .jx-dock-btn, .jx-dock-items > button, .jx-dock .aiinfo-btn';
    document.querySelectorAll(targets).forEach(attach);
    window.addEventListener('resize', resize);
    requestAnimationFrame(frame);
  }));
})();
