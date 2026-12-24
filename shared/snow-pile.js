// Snow that settles on top of the games page's search bar. Brush it with the cursor, press and drag
// through it to roll a snowball, throw it, or stack snowballs into a snowman. Follows the Snow
// setting (and ?snow=off). Nothing is saved: a reload starts fresh.
(() => {
  'use strict';
  if (/[?&]snow=(off|0|no|false)(&|#|$)/i.test(location.search)) return;
  const bar = document.getElementById('site-search');
  if (!bar) return;

  const CELL = 4;          // width of one column of snow
  const DEEPEST = 22;      // how high the snow can pile
  const MAX_BALLS = 14;
  const MIN_R = 6, MAX_R = 24;
  const GRAVITY = 1400;

  const canvas = document.createElement('canvas');
  canvas.id = 'jx-pile';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:40';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas.remove();

  let W = 0, H = 0, box = bar.getBoundingClientRect(), depth = [], balls = [], bits = [], flakes = [];
  let held = null, grab = { x: 0, y: 0 }, trail = [], last = 0;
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

  const carried = (b) => balls.filter((c) => c.on === b).flatMap((c) => [c, ...carried(c)]);
  function burst(b) {
    spray(b.x, b.y, Math.round(b.r * 1.6), b.vx * .15, -40);
    balls.splice(balls.indexOf(b), 1);
    balls.forEach((c) => { if (c.on === b) { c.on = null; c.vx = 0; c.vy = 0; } });
  }
  function move(b, x, y) {
    const dx = x - b.x, dy = y - b.y;
    for (const c of carried(b)) { c.x += dx; c.y += dy; }
    b.x = x; b.y = y;
  }

  function fall(b, dt) {
    b.vy += GRAVITY * dt;
    let x = b.x + b.vx * dt, y = b.y + b.vy * dt;
    const speed = Math.hypot(b.vx, b.vy);
    // onto another ball: stacks if it comes down gently near the top, otherwise bumps off
    for (const o of balls) {
      if (o === b || o === held || carried(b).includes(o)) continue;
      const dx = x - o.x, dy = y - o.y, gap = (b.r + o.r) * .86;
      if (dx * dx + dy * dy >= gap * gap) continue;
      if (speed > 750) { burst(b); return; }
      if (dy < 0 && Math.abs(dx) < o.r * .85 && b.r <= o.r * 1.15 && !balls.some((c) => c.on === o)) {
        b.on = o; b.vx = b.vy = 0;
        move(b, o.x + dx * .25, o.y - (b.r + o.r) * .8);
        spray(b.x, b.y + b.r, 4, 0, 0);
        return;
      }
      b.vx = (dx < 0 ? -1 : 1) * Math.max(60, Math.abs(b.vx) * .5);
      x = b.x + b.vx * dt;
      if (dy < 0) b.vy = Math.min(b.vy, -60);
    }
    // onto the bar
    const floor = surface(x) - b.r * .8;
    if (x > 0 && x < box.width && b.y <= floor + 6 && y >= floor) {
      if (speed > 900) { add(x, b.r * .4); burst(b); return; }
      b.on = 'bar'; b.vx = b.vy = 0;
      move(b, x, floor);
      return;
    }
    move(b, x, y);
    // hit the side of the window hard: splat
    const sx = box.left + b.x;
    if (sx < b.r || sx > W - b.r) {
      if (Math.abs(b.vx) > 500) burst(b); else b.vx *= -.4;
    }
    if (box.top + b.y > H + 80) balls.splice(balls.indexOf(b), 1);
  }

  function circle(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
  function line(x1, y1, x2, y2, width, color) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function drawBall(b) {
    const x = box.left + b.x, y = box.top + b.y;
    const g = ctx.createRadialGradient(x - b.r * .35, y - b.r * .4, b.r * .1, x, y, b.r);
    g.addColorStop(0, '#fff'); g.addColorStop(.7, '#e8edf4'); g.addColorStop(1, '#b9c4d6');
    circle(x, y, b.r, g);
  }
  // Two or more balls in a stack make a snowman: a face on the top one, arms and buttons below.
  function dress(base) {
    const stack = [base];
    for (let c; (c = balls.find((o) => o.on === stack[stack.length - 1] && o !== held));) stack.push(c);
    if (stack.length < 2) return;
    const head = stack[stack.length - 1], body = stack[stack.length - 2];
    const hx = box.left + head.x, hy = box.top + head.y, r = head.r;
    const bx = box.left + body.x, by = box.top + body.y;
    for (const side of [-1, 1]) {
      const ex = bx + side * body.r * 1.75, ey = by - body.r * .6;
      line(bx + side * body.r * .85, by, ex, ey, 2, '#8a5a34');
      line(bx + side * body.r * 1.4, by - body.r * .37, ex, by - body.r * .05, 1.5, '#8a5a34');
      circle(hx + side * r * .33, hy - r * .22, Math.max(1.2, r * .12), '#1b1b1f');
    }
    for (let i = -1; i <= 1; i++) circle(bx, by + i * body.r * .38, Math.max(1.1, body.r * .09), '#1b1b1f');
    ctx.fillStyle = '#ff8b2b';
    ctx.beginPath(); ctx.moveTo(hx, hy - r * .06); ctx.lineTo(hx + r * .95, hy + r * .14); ctx.lineTo(hx, hy + r * .24); ctx.fill();
  }

  let snowing = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const now = ms / 1000, dt = last ? Math.min(.033, now - last) : .016;
    last = now;
    ctx.clearRect(0, 0, W, H);
    if (off()) { held = null; return; }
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

    for (const b of balls.slice()) if (b !== held && !b.on && balls.includes(b)) fall(b, dt);
    // a ball whose snow was dug out from under it drops again
    for (const b of balls) if (b.on === 'bar' && surface(b.x) - b.r * .8 > b.y + 3) b.on = null;

    const bottom = balls.filter((b) => !(b.on && b.on !== 'bar'));
    balls.forEach(drawBall);
    bottom.forEach((b) => { if (b !== held) dress(b); });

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
  const ballAt = (p) => [...balls].reverse().find((b) => Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 5);
  const inSnow = (p) => p.x > 2 && p.x < box.width - 2 && depth[col(p.x)] > 1.5 &&
    p.y > surface(p.x) - 8 && p.y < edge(p.x) + 5;
  // Not while the pointer is on a button, a link or a window that is over the page.
  function free(el) {
    if (off() || !el || !el.closest || el.closest('a,button,select,textarea,dialog,[role="dialog"]')) return false;
    for (let n = el; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return false;
    return true;
  }

  let grabbed = false;
  window.addEventListener('pointerdown', (e) => {
    grabbed = false;
    if (e.button || !free(e.target)) return;
    const p = local(e);
    let b = ballAt(p);
    if (b) {
      b.on = null;
      grab = { x: b.x - p.x, y: b.y - p.y };
    } else if (inSnow(p) && balls.length < MAX_BALLS) {
      const got = dig(p.x, 10, .15);
      b = { x: p.x, y: p.y, r: Math.min(MAX_R, MIN_R + got * .08), vx: 0, vy: 0, on: null, fresh: true };
      balls.push(b);
      grab = { x: 0, y: 0 };
    } else return;
    held = b; grabbed = true; trail = [{ ...p, t: e.timeStamp }];
    // drawn on top, along with anything stacked on it
    const group = [b, ...carried(b)];
    balls = balls.filter((c) => !group.includes(c)).concat(group);
    e.preventDefault(); e.stopPropagation();
  }, true);
  // a press that picked up snow must not also click what is underneath, or scroll a phone
  window.addEventListener('mousedown', (e) => { if (grabbed) e.preventDefault(); }, true);
  window.addEventListener('click', (e) => { if (grabbed) { grabbed = false; e.preventDefault(); e.stopPropagation(); } }, true);
  window.addEventListener('touchstart', (e) => { if (held) e.preventDefault(); }, { capture: true, passive: false });
  window.addEventListener('touchmove', (e) => { if (held) e.preventDefault(); }, { capture: true, passive: false });

  let before = null, pointing = '';
  window.addEventListener('pointermove', (e) => {
    if (off()) return;
    const p = local(e);
    if (held) {
      // rolling it through the snow makes it bigger
      if (held.on === null && !carried(held).length && inSnow(p)) {
        const got = dig(p.x, held.r * .6, .7);
        held.r = Math.min(MAX_R, Math.sqrt(held.r * held.r + got * 1.5));
      }
      move(held, p.x + grab.x, p.y + grab.y);
      trail.push({ ...p, t: e.timeStamp });
      while (trail.length > 2 && e.timeStamp - trail[0].t > 90) trail.shift();
    } else if (before && free(e.target)) {
      // brushing the cursor through the snow knocks it off
      const dx = p.x - before.x;
      if (Math.abs(dx) > 1 && inSnow(p)) {
        const got = dig(p.x, 8, .55);
        if (got > 3) spray(p.x, surface(p.x), Math.min(7, 1 + got / 8), dx * 6, -30);
      }
    }
    before = p;
    const want = held ? 'grabbing' : free(e.target) && (ballAt(p) || inSnow(p)) ? 'grab' : '';
    if (want !== pointing) { pointing = want; document.documentElement.style.cursor = want; bar.style.cursor = want; }
  }, { passive: true });

  function release(e) {
    if (!held) return;
    const a = trail[0], p = local(e), t = Math.max(16, e.timeStamp - a.t);
    const still = e.timeStamp - trail[trail.length - 1].t > 120 || e.type === 'pointercancel';
    held.vx = still ? 0 : Math.max(-1600, Math.min(1600, (p.x - a.x) / t * 1000));
    held.vy = still ? 0 : Math.max(-1600, Math.min(1600, (p.y - a.y) / t * 1000));
    // let go of it pushed down into the snow: set it on top
    if (held.x > 0 && held.x < box.width && held.y > surface(held.x) - held.r * .8 && held.y < box.height) {
      move(held, held.x, surface(held.x) - held.r * .8);
    }
    held = null; pointing = ''; document.documentElement.style.cursor = bar.style.cursor = '';
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
