/* Tidebreak: fling sea critters at the junkbots. Physics by Matter.js (MIT), everything else drawn and synthesised here. */
(function () {
'use strict';
var M = Matter, Bodies = M.Bodies, Body = M.Body, Composite = M.Composite, Engine = M.Engine;
var W = 1600, H = 900, GROUND = 800, SX = 250, SY = 640, PULL = 150, POWER = 0.158, STEP = 1000 / 60;
function $(id) { return document.getElementById(id); }
function load(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

/* ---------- critters and materials ---------- */
var CRITTERS = {
  c: { name: 'Pinch the crab', r: 27, density: .006, color: '#f08a24', power: 'Tap: slam straight down' },
  p: { name: 'Puff the pufferfish', r: 24, density: .004, color: '#e9c63b', power: 'Tap: puff up huge' },
  e: { name: 'Volt the eel', r: 23, density: .004, color: '#7a5cd6', power: 'Tap: zap everything nearby' },
  t: { name: 'Shellby the turtle', r: 25, density: .0055, color: '#3fa66a', power: 'Tap: shell spin, fly back the other way' }
};
var MATS = {
  wood:  { hp: 60,  density: .0014, fill: '#b9814b', edge: '#6f4524', pts: 500 },
  glass: { hp: 28,  density: .0011, fill: 'rgba(150,228,232,.8)', edge: '#3b9aa8', pts: 400 },
  stone: { hp: 150, density: .0028, fill: '#8e98a3', edge: '#535c66', pts: 800 },
  boom:  { hp: 22,  density: .0014, fill: '#d8483c', edge: '#7c1f19', pts: 1000 },
  bot:   { hp: 26,  density: .0012, fill: '#aebbc4', edge: '#4d5a63', pts: 5000 }
};

/* ---------- levels: x, height above the sand (bottom edge), width, height ---------- */
function B(mat, x, y, w, h) { return { m: mat, x: x, y: y, w: w, h: h }; }
function bot(x, y) { return { m: 'bot', x: x, y: y || 0, w: 46, h: 46 }; }
function hut(x, y, m, w, h) {            // two posts and a roof; its top is y + h + 22
  w = w || 130; h = h || 90;
  return [B(m, x - w / 2 + 13, y, 24, h), B(m, x + w / 2 - 13, y, 24, h), B(m, x, y + h, w + 20, 22)];
}
function L(ammo) { return { ammo: ammo, items: [].concat.apply([], [].slice.call(arguments, 1)) }; }
var LEVELS = [
  L('ccc', hut(1050, 0, 'wood'), [bot(1050), bot(1050, 112)]),
  L('ccc', hut(960, 0, 'glass'), hut(1200, 0, 'wood'), [bot(960), bot(1200), bot(1200, 112)]),
  L('ccp', hut(1100, 0, 'wood', 180), hut(1100, 112, 'glass'), [bot(1100), bot(1100, 112), bot(1100, 224)]),
  L('ppc', [B('stone', 930, 0, 40, 130), bot(1040), bot(1100), bot(1160)], hut(1100, 46, 'glass', 220, 80), [bot(1100, 148)]),
  L('cpc', hut(1000, 0, 'wood'), hut(1280, 0, 'wood'), [B('wood', 1140, 112, 320, 22), bot(1000), bot(1280), bot(1140, 134), B('boom', 1140, 0, 46, 46)]),
  L('eec', hut(980, 0, 'glass'), hut(1130, 0, 'glass'), hut(1280, 0, 'glass'), [bot(980), bot(1130), bot(1280), bot(1130, 112)]),
  L('ecp', hut(1100, 0, 'stone', 160), hut(1100, 112, 'wood'), [bot(1100), bot(1100, 112), bot(1100, 224), bot(1320)]),
  L('ttc', [B('stone', 1010, 0, 36, 190), bot(1085), bot(1300)], hut(1300, 46, 'wood', 120, 70), [B('boom', 1210, 0, 46, 46)]),
  L('cetp', hut(950, 0, 'wood'), hut(950, 112, 'wood'), hut(1250, 0, 'stone'), hut(1250, 112, 'glass'), [bot(950), bot(950, 224), bot(1250), bot(1250, 224), B('boom', 1100, 0, 46, 46)]),
  L('pecc', hut(1150, 0, 'stone', 300, 70), hut(1080, 92, 'wood', 120, 80), hut(1220, 92, 'wood', 120, 80), [bot(1080), bot(1220), bot(1080, 92), bot(1220, 92), bot(1150, 194)]),
  L('tpec', [B('stone', 900, 0, 40, 100), B('stone', 900, 100, 40, 100)], hut(1080, 0, 'glass'), hut(1080, 112, 'glass'), hut(1330, 0, 'wood'), [bot(1080), bot(1080, 112), bot(1330), bot(1330, 112), B('boom', 1205, 0, 46, 46)]),
  L('cpetc', hut(980, 0, 'stone'), hut(1180, 0, 'stone'), hut(1380, 0, 'stone'), hut(1080, 112, 'wood', 170), hut(1280, 112, 'wood', 170), hut(1180, 224, 'glass'),
    [bot(980), bot(1180), bot(1380), bot(1080, 112), bot(1280, 112), bot(1180, 336), B('boom', 1280, 0, 46, 46)])
];

var progress;
try { progress = JSON.parse(load('jxTidebreakProgress', '{}')) || {}; } catch (e) { progress = {}; }

/* ---------- sound and music (all synthesised) ---------- */
var ac = null, sfxOn = load('jxTidebreakSound', '1') === '1', musicOn = load('jxTidebreakMusic', '1') === '1', beat = 0, nextAt = 0;
function audio() {
  if (!ac) {
    var A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ac = new A(); setInterval(schedule, 60);
  }
  if (ac.state === 'suspended') ac.resume();
}
function note(f, at, dur, type, vol, to) {
  var o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + dur);
  o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + dur + .02);
}
function sfx(f, to, dur, type, vol) { if (ac && sfxOn) note(f, ac.currentTime, dur, type || 'triangle', vol || .12, to); }
var BASS = [48, 48, 55, 55, 53, 53, 55, 50];
var TUNE = [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 67, 0, 69, 72, 0, 0, 77, 0, 76, 74, 0, 72, 74, 0, 79, 0, 76, 0, 74, 0, 0, 0];
function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
function schedule() {
  if (!ac || !musicOn || document.hidden) return;
  if (nextAt < ac.currentTime) nextAt = ac.currentTime + .05;
  while (nextAt < ac.currentTime + .25) {
    var n = TUNE[beat % TUNE.length];
    if (n) note(hz(n), nextAt, .22, 'sine', .045);
    if (beat % 2 === 0) note(hz(BASS[Math.floor(beat / 4) % BASS.length] - (beat % 4 ? -7 : 0)), nextAt, .2, 'triangle', .06);
    beat++; nextAt += .21;
  }
}

/* ---------- state ---------- */
var engine, level = 0, things = [], ammo = [], shot = null, extras = [], state = 'menu';
var score = 0, drag = null, parts = [], trail = [], zaps = [], settleT = 0, shotT = 0, endT = 0, ticks = 0, live = false;

function add(body) { Composite.add(engine.world, body); return body; }
function start(n) {
  level = n;
  engine = Engine.create(); engine.positionIterations = 10; engine.velocityIterations = 8;
  add(Bodies.rectangle(W, GROUND + 100, W * 6, 200, { isStatic: true, friction: .9, label: 'ground' }));
  things = LEVELS[n].items.map(function (it) {
    var cx = it.x, cy = GROUND - it.y - it.h / 2;
    var o = { friction: .8, frictionStatic: 1.2, restitution: .05, density: MATS[it.m].density, slop: .02 };
    var b = it.m === 'bot' ? Bodies.rectangle(cx, cy, it.w, it.h, Object.assign(o, { chamfer: { radius: 8 } })) : Bodies.rectangle(cx, cy, it.w, it.h, o);
    var t = { body: b, m: it.m, w: it.w, h: it.h, hp: MATS[it.m].hp, dead: false };
    b.thing = t; add(b); return t;
  });
  ammo = LEVELS[n].ammo.split('');
  shot = null; extras = []; parts = []; trail = []; zaps = []; drag = null; score = 0; endT = 0; ticks = 0;
  live = false;                                    // let the stacks settle before anything can get hurt
  for (var i = 0; i < 60; i++) Engine.update(engine, STEP);
  live = true;
  M.Events.on(engine, 'collisionStart', onHit);
  state = 'aim';
  $('menu').classList.remove('show'); $('end').classList.remove('show');
}

function onHit(ev) {
  if (!live) return;
  ev.pairs.forEach(function (pair) {
    var a = pair.bodyA, b = pair.bodyB;
    var va = a.isStatic ? { x: 0, y: 0 } : a.velocity, vb = b.isStatic ? { x: 0, y: 0 } : b.velocity;
    var speed = Math.hypot(va.x - vb.x, va.y - vb.y);
    if (speed < 2.6) return;
    var m = a.isStatic ? b.mass : b.isStatic ? a.mass : a.mass * b.mass / (a.mass + b.mass);
    var dmg = (speed - 2) * (3 + Math.min(m, 14) * 1.5);
    hurt(a.thing, dmg); hurt(b.thing, dmg);
    if (speed > 4) sfx(150, 60, .09, 'square', Math.min(.09, speed / 200));
  });
}
function hurt(t, dmg) {
  if (!t || t.dead) return;
  t.hp -= dmg;
  if (t.hp <= 0) destroy(t);
}
function destroy(t) {
  t.dead = true;
  var p = t.body.position, mat = MATS[t.m], pts = mat.pts * (window.jxBoost ? window.jxBoost('score') : 1);
  score += pts;
  Composite.remove(engine.world, t.body);
  burst(p.x, p.y, t.m === 'glass' ? '#bdf3f5' : mat.fill, t.m === 'bot' ? 18 : 10);
  if (t.m === 'bot') { parts.push({ x: p.x, y: p.y - 20, vx: 0, vy: -1.2, life: 60, text: '+' + pts }); sfx(700, 140, .3, 'sawtooth', .1); }
  else sfx(t.m === 'glass' ? 1500 : 260, t.m === 'glass' ? 800 : 80, .12, 'triangle');
  if (t.m === 'boom') explode(p.x, p.y, 190, 130, 20);
}
function explode(x, y, radius, dmg, kick) {
  burst(x, y, '#ffb13b', 40); sfx(120, 30, .5, 'sawtooth', .25);
  things.forEach(function (t) {
    if (t.dead) return;
    var dx = t.body.position.x - x, dy = t.body.position.y - y, d = Math.hypot(dx, dy);
    if (d > radius) return;
    var f = 1 - d / radius * .6;
    Body.setVelocity(t.body, { x: t.body.velocity.x + dx / (d || 1) * kick * f, y: t.body.velocity.y + dy / (d || 1) * kick * f - 3 });
    hurt(t, dmg * f);
  });
}
function burst(x, y, color, n) {
  for (var i = 0; i < n; i++) parts.push({ x: x, y: y, vx: (Math.random() - .5) * 9, vy: -Math.random() * 7, life: 25 + Math.random() * 25, color: color, s: 3 + Math.random() * 6 });
}

/* ---------- shooting ---------- */
function launch(dx, dy) {            // dx, dy: how far the critter is pulled from the sling
  var kind = ammo.shift(), c = CRITTERS[kind];
  var b = Bodies.circle(SX + dx, SY + dy, c.r, { density: c.density, friction: .6, restitution: .3, frictionAir: 0 });
  add(b);
  Body.setVelocity(b, { x: -dx * POWER, y: -dy * POWER });
  shot = { kind: kind, body: b, r: c.r, used: false, age: 0 };
  trail = []; shotT = 0; settleT = 0; state = 'fly';
  sfx(220, 660, .22, 'triangle', .16);
}
function power() {
  if (!shot || shot.used || state !== 'fly') return;
  shot.used = true;
  var b = shot.body, p = b.position, v = b.velocity;
  if (shot.kind === 'c') { Body.setVelocity(b, { x: v.x * .25, y: 30 }); sfx(600, 80, .3, 'square'); }
  else if (shot.kind === 'p') {
    Body.scale(b, 2.6, 2.6); shot.r *= 2.6; Body.setDensity(b, .0016);
    Body.setVelocity(b, { x: v.x, y: v.y }); sfx(120, 500, .35, 'sine', .2);
  } else if (shot.kind === 'e') {
    things.forEach(function (t) {
      if (!t.dead && Math.hypot(t.body.position.x - p.x, t.body.position.y - p.y) < 190) zaps.push({ a: { x: p.x, y: p.y }, b: { x: t.body.position.x, y: t.body.position.y }, life: 16 });
    });
    explode(p.x, p.y, 190, 62, 7); sfx(1800, 200, .35, 'square', .14);
  } else { Body.setVelocity(b, { x: -Math.max(Math.abs(v.x), 16) * Math.sign(v.x || 1), y: Math.min(v.y, -3) }); sfx(300, 900, .3, 'sine', .16); }
  burst(p.x, p.y, '#fff', 12);
}
function botsLeft() { return things.filter(function (t) { return t.m === 'bot' && !t.dead; }).length; }

function step() {
  if (state === 'menu' || state === 'done') return;
  Engine.update(engine, STEP); ticks++;
  things.forEach(function (t) {
    if (!t.dead && (t.body.position.x > W + 100 || t.body.position.x < -100)) destroy(t);
  });
  if (shot) {
    var p = shot.body.position, v = shot.body.velocity;
    shot.age++;
    if (shot.age % 3 === 0 && shot.age < 150) trail.push({ x: p.x, y: p.y });
    if (p.y > GROUND - shot.r - 3) Body.setVelocity(shot.body, { x: v.x * .975, y: v.y });   // sand drag
    var calm = Math.hypot(v.x, v.y) < .7 && things.every(function (t) { return t.dead || t.body.speed < .6; });
    settleT = calm ? settleT + 1 : 0;
    if (p.x > W + 80 || p.x < -80 || settleT > 40 || shot.age > 600) {
      burst(p.x, p.y, CRITTERS[shot.kind].color, 14);
      Composite.remove(engine.world, shot.body); shot = null;
      state = ammo.length ? 'aim' : 'wait';
    }
  }
  if (botsLeft() === 0) { if (++endT > 70) finish(true); }
  else if (state === 'wait') {
    var still = things.every(function (t) { return t.dead || t.body.speed < .6; });
    if (++endT > 240 || (still && endT > 60)) finish(false);
  }
}
function finish(won) {
  var stars = 0;
  if (won) {
    var spare = ammo.length;
    stars = spare >= 2 ? 3 : spare === 1 ? 2 : 1;
    score += spare * 10000 * (window.jxBoost ? window.jxBoost('score') : 1);
    var old = progress[level] || { stars: 0, best: 0 };
    progress[level] = { stars: Math.max(stars, old.stars), best: Math.max(score, old.best) };
    save('jxTidebreakProgress', JSON.stringify(progress));
    [523, 659, 784, 1047].forEach(function (f, i) { if (ac && sfxOn) note(f, ac.currentTime + i * .12, .3, 'triangle', .12); });
  } else sfx(300, 90, .7, 'sawtooth', .1);
  state = 'done';
  var last = level === LEVELS.length - 1;
  $('endTitle').textContent = won ? (last ? 'The beach is yours!' : 'Level ' + (level + 1) + ' cleared') : 'The junkbots survived';
  $('stars').textContent = won ? '★★★'.slice(0, stars) + '☆☆☆'.slice(stars) : '';
  $('endText').textContent = won ? 'Score ' + score.toLocaleString() + '  ·  Best ' + progress[level].best.toLocaleString() : botsLeft() + ' still standing. Try a different angle.';
  $('eNext').style.display = won && !last ? '' : 'none';
  $('end').classList.add('show');
}
function showLevels() {
  state = 'menu';
  var g = $('grid'); g.textContent = '';
  LEVELS.forEach(function (_, i) {
    var b = document.createElement('button'), p = progress[i];
    b.type = 'button'; b.disabled = i > 0 && !progress[i - 1];
    b.textContent = i + 1;
    var s = document.createElement('small'); s.textContent = p ? '★★★'.slice(0, p.stars) : '·'; b.appendChild(s);
    b.onclick = function () { audio(); start(i); };
    g.appendChild(b);
  });
  $('end').classList.remove('show'); $('menu').classList.add('show');
}

/* ---------- drawing ---------- */
var cv = $('cv'), ctx = cv.getContext('2d'), scale = 1, ox = 0, oy = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  scale = Math.min(innerWidth / W, innerHeight / H);
  ox = (innerWidth - W * scale) / 2;
  oy = innerHeight - H * scale;                    // sand stays at the bottom of the screen
}
addEventListener('resize', resize); resize();

function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); }
function line(pts, color, w) {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
function eyes(r, y, gap, size) {
  [-1, 1].forEach(function (s) { circle(s * gap * r + r * .12, y * r, size * r, '#fff'); circle(s * gap * r + r * .2, y * r, size * r * .5, '#16222c'); });
}
function critter(kind, x, y, r, angle, puffed) {
  var c = CRITTERS[kind], i, a;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
  if (kind === 'c') {
    [-1, 1].forEach(function (s) {
      for (i = 0; i < 3; i++) line([s * r * .7, r * (.2 + i * .22), s * r * 1.2, r * (.45 + i * .25)], '#b85c10', r * .14);
      line([s * r * .7, -r * .4, s * r * 1.05, -r * .85], '#b85c10', r * .18);
      circle(s * r * 1.1, -r * 1, r * .3, c.color); line([s * r * 1.1, -r, s * r * 1.15, -r * 1.35], '#123a52', r * .12);
    });
    circle(0, 0, r, c.color); eyes(r, -.25, .34, .27);
  } else if (kind === 'p') {
    for (i = 0; i < 14; i++) { a = i / 14 * 6.283; line([Math.cos(a) * r * .9, Math.sin(a) * r * .9, Math.cos(a) * r * (puffed ? 1.22 : 1.14), Math.sin(a) * r * (puffed ? 1.22 : 1.14)], '#a5851a', r * .11); }
    circle(0, 0, r, c.color); circle(0, r * .4, r * .55, '#fff0b8'); eyes(r, -.25, .36, .24);
    circle(r * .15, r * .28, r * .13, '#8a3b2a');
  } else if (kind === 'e') {
    line([-r * .6, r * .2, -r * 1.3, -r * .25, -r * 1.75, r * .35, -r * 2.3, -r * .05], c.color, r * .55);
    circle(0, 0, r, c.color); eyes(r, -.2, .34, .26);
    line([-r * .15, -r * 1.45, -r * .45, -r * .95, -r * .05, -r * 1.05, -r * .25, -r * .6], '#ffe34d', r * .16);
    line([-r * .15, r * .45, r * .55, r * .45], '#35206e', r * .1);
  } else {
    [[-.8, .7], [.6, .8], [-.9, -.5]].forEach(function (f) { circle(f[0] * r, f[1] * r, r * .3, '#9bd87a'); });
    circle(r * .85, -r * .15, r * .55, '#9bd87a');
    circle(-r * .08, 0, r * .92, c.color);
    for (i = 0; i < 5; i++) { a = i / 5 * 6.283; circle(-r * .08 + Math.cos(a) * r * .5, Math.sin(a) * r * .5, r * .2, '#2b7c4c'); }
    circle(-r * .08, 0, r * .2, '#2b7c4c');
    circle(r * 1, -r * .3, r * .17, '#fff'); circle(r * 1.05, -r * .3, r * .09, '#16222c');
  }
  ctx.restore();
}
function drawThing(t) {
  var p = t.body.position, mat = MATS[t.m], w = t.w, h = t.h, hurtness = 1 - t.hp / mat.hp;
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t.body.angle);
  if (t.m === 'bot') {
    line([0, -h / 2, 4, -h / 2 - 12], '#4d5a63', 3); circle(4, -h / 2 - 14, 5, ticks % 60 < 30 ? '#ff5d5d' : '#8c2f2f');
    ctx.fillStyle = mat.fill; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#20303b'; ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w - 12, 18);
    ctx.fillStyle = hurtness > .3 ? '#ffb13b' : '#6dffc2'; ctx.fillRect(-13, -h / 2 + 13, 8, 8); ctx.fillRect(5, -h / 2 + 13, 8, hurtness > .3 ? 3 : 8);
    line([-11, 12, -5, 8, 1, 12, 7, 8, 12, 12], '#4d5a63', 3);
    ctx.strokeStyle = mat.edge; ctx.lineWidth = 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = mat.fill; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = mat.edge; ctx.lineWidth = 3; ctx.strokeRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3);
    var wide = w > h;
    if (t.m === 'wood') [-.18, .2].forEach(function (k) { line(wide ? [-w * .4, h * k, w * .35, h * k] : [w * k, -h * .4, w * k, h * .35], 'rgba(90,52,20,.5)', 2); });
    if (t.m === 'glass') line([-w * .3, h * .25, -w * .05, -h * .3], 'rgba(255,255,255,.9)', 3);
    if (t.m === 'stone') [[-.25, -.2], [.2, .25], [.3, -.3]].forEach(function (s) { circle(s[0] * w, s[1] * h, 2.5, '#697380'); });
    if (t.m === 'boom') { ctx.fillStyle = '#ffd45c'; ctx.font = '900 28px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 1); }
    if (hurtness > .3) line([-w * .2, -h * .45, 0, -h * .05, -w * .15, h * .1, w * .1, h * .45], 'rgba(20,20,20,.55)', 2);
  }
  ctx.restore();
}
function background() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  var vw = innerWidth, vh = innerHeight, horizon = oy + 660 * scale;
  var sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#2b4a7d'); sky.addColorStop(.6, '#e9809a'); sky.addColorStop(1, '#ffc977');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, vw, horizon);
  circle(vw * .72, horizon, 90 * scale, '#ffe6a3');
  var sea = ctx.createLinearGradient(0, horizon, 0, vh);
  sea.addColorStop(0, '#2f8f9d'); sea.addColorStop(1, '#155a70');
  ctx.fillStyle = sea; ctx.fillRect(0, horizon, vw, vh - horizon);
  var t = performance.now() / 1000;
  for (var i = 0; i < 14; i++) {
    var x = ((i * 197 + t * 14) % (vw + 80)) - 40, y = horizon + 12 + (i * 37 % 100) * scale;
    line([x, y, x + 28 * scale, y], 'rgba(255,255,255,.3)', 2);
  }
  ctx.fillStyle = '#e8c078'; ctx.fillRect(0, oy + GROUND * scale, vw, vh);
  ctx.fillStyle = '#f6d999'; ctx.fillRect(0, oy + GROUND * scale, vw, 10 * scale);
}
function pulled() {
  if (!drag) return null;
  var dx = drag.x - SX, dy = drag.y - SY, d = Math.hypot(dx, dy);
  if (d > PULL) { dx *= PULL / d; dy *= PULL / d; }
  return { x: dx, y: dy };
}
function draw() {
  background();
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  if (!engine) return;
  var pull = pulled(), kind = state === 'aim' ? ammo[0] : null;
  var hx = SX + (pull ? pull.x : 0), hy = SY + (pull ? pull.y : 0);
  // back post and band
  line([SX + 30, GROUND, SX + 24, 700, SX + 40, SY - 14], '#6f4524', 18);
  if (kind) line([SX + 40, SY - 10, hx, hy], '#2f7d4f', 10);
  trail.forEach(function (p) { circle(p.x, p.y, 4, 'rgba(255,255,255,.55)'); });
  things.forEach(function (t) { if (!t.dead) drawThing(t); });
  if (kind) critter(kind, hx, hy, CRITTERS[kind].r, 0);
  if (kind) line([hx, hy, SX - 38, SY - 8], '#3d9c63', 10);
  line([SX - 22, GROUND, SX - 16, 700, SX - 40, SY - 14], '#8a5a30', 18);
  if (shot) critter(shot.kind, shot.body.position.x, shot.body.position.y, shot.r, shot.kind === 'e' ? Math.atan2(shot.body.velocity.y, shot.body.velocity.x) : shot.body.angle, shot.kind === 'p' && shot.used);
  // waiting crew
  var x = SX - 75;
  for (var i = kind ? 1 : 0; i < ammo.length; i++) { var r = CRITTERS[ammo[i]].r * .85; critter(ammo[i], x, GROUND - r, r, 0); x -= 56; }
  // aim dots
  if (pull && kind) {
    var px = SX + pull.x, py = SY + pull.y, vx = -pull.x * POWER, vy = -pull.y * POWER, g = engine.gravity.y * engine.gravity.scale * STEP * STEP;
    for (var k = 1; k <= 36; k++) { vy += g; px += vx; py += vy; if (k % 4 === 0 && py < GROUND) circle(px, py, 6 - k / 12, '#fff'); }
  }
  zaps.forEach(function (z) {
    var mx = (z.a.x + z.b.x) / 2 + (Math.random() - .5) * 50, my = (z.a.y + z.b.y) / 2 + (Math.random() - .5) * 50;
    line([z.a.x, z.a.y, mx, my, z.b.x, z.b.y], '#ffe34d', 4);
  });
  parts.forEach(function (p) {
    if (p.text) { ctx.fillStyle = '#fff'; ctx.font = '800 28px system-ui'; ctx.textAlign = 'center'; ctx.fillText(p.text, p.x, p.y); }
    else { ctx.fillStyle = p.color; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
  });
  // score and hint
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '900 40px system-ui'; ctx.fillText(score.toLocaleString(), W / 2, 60);
  ctx.font = '700 22px system-ui'; ctx.fillText('Level ' + (level + 1) + '  ·  Junkbots left: ' + botsLeft(), W / 2, 92);
  var who = state === 'aim' ? ammo[0] : shot && !shot.used ? shot.kind : null;
  if (who) ctx.fillText(CRITTERS[who].name + '  —  ' + CRITTERS[who].power, W / 2, 124);
}

/* ---------- loop and input ---------- */
var last = 0, acc = 0;
function frame(now) {
  acc += Math.min(100, now - (last || now)); last = now;
  while (acc >= STEP) {
    step();
    parts = parts.filter(function (p) { p.x += p.vx; p.y += p.vy; if (!p.text) p.vy += .3; return --p.life > 0; });
    zaps = zaps.filter(function (z) { return --z.life > 0; });
    acc -= STEP;
  }
  draw();
  requestAnimationFrame(frame);
}
function world(e) { return { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale }; }
cv.addEventListener('pointerdown', function (e) {
  audio();
  var p = world(e);
  if (state === 'fly') power();
  // start anywhere on the left side, so it works on small screens too; the pull is measured from that point
  else if (state === 'aim' && p.x < 600) { drag = { x: SX, y: SY, from: p }; try { cv.setPointerCapture(e.pointerId); } catch (err) {} }
});
cv.addEventListener('pointermove', function (e) {
  if (!drag) return;
  var p = world(e);
  drag.x = SX + p.x - drag.from.x; drag.y = SY + p.y - drag.from.y;
});
cv.addEventListener('pointerup', function () {
  var pull = pulled(); drag = null;
  if (pull && state === 'aim' && Math.hypot(pull.x, pull.y) > 25) launch(pull.x, pull.y);
});
cv.addEventListener('pointercancel', function () { drag = null; });
addEventListener('keydown', function (e) {
  if (e.code === 'KeyR' && state !== 'menu') start(level);
  if (e.code === 'Space' && state === 'fly') { e.preventDefault(); power(); }
});
function toggles() { $('bMusic').style.opacity = musicOn ? 1 : .4; $('bSound').innerHTML = sfxOn ? '&#128266;' : '&#128263;'; }
$('bMusic').onclick = function () { musicOn = !musicOn; save('jxTidebreakMusic', musicOn ? '1' : '0'); audio(); toggles(); this.blur(); };
$('bSound').onclick = function () { sfxOn = !sfxOn; save('jxTidebreakSound', sfxOn ? '1' : '0'); audio(); toggles(); this.blur(); };
$('bRetry').onclick = function () { if (state !== 'menu') start(level); this.blur(); };
$('bLevels').onclick = function () { showLevels(); this.blur(); };
$('eLevels').onclick = showLevels;
$('eRetry').onclick = function () { start(level); };
$('eNext').onclick = function () { start(level + 1); };
toggles(); showLevels(); requestAnimationFrame(frame);

// used by the play-test script
if (window.__yfTest) window.__yf = { start: start, launch: launch, power: power, step: step, levels: LEVELS.length,
  info: function () { return { state: state, bots: botsLeft(), ammo: ammo.length, age: shot ? shot.age : -1, alive: things.filter(function (t) { return !t.dead; }).length, total: things.length }; } };
})();
