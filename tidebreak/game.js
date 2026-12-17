/* Tidebreak: fire heavy rounds at the war mechs. Physics by Matter.js (MIT), everything else drawn and synthesised here. */
(function () {
'use strict';
var M = Matter, Bodies = M.Bodies, Body = M.Body, Composite = M.Composite, Engine = M.Engine;
var W = 1600, H = 900, GROUND = 800, SX = 250, SY = 640, PULL = 150, POWER = 0.158, STEP = 1000 / 60;
function $(id) { return document.getElementById(id); }
function load(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

/* ---------- critters and materials ---------- */
var CRITTERS = {
  c: { name: 'SLUG', r: 25, density: .0062, color: '#8b929b', power: 'Tap: drop like an anvil' },
  p: { name: 'MINE', r: 24, density: .004, color: '#3c434b', power: 'Tap: detonate' },
  e: { name: 'ARC', r: 22, density: .004, color: '#35d7ff', power: 'Tap: EMP burst' },
  t: { name: 'RIPSAW', r: 26, density: .0055, color: '#c9ced4', power: 'Tap: reverse direction' }
};
var MATS = {
  wood:  { hp: 60,  density: .0014, fill: '#5a4130', edge: '#21160f', pts: 500 },
  glass: { hp: 28,  density: .0011, fill: 'rgba(90,160,185,.55)', edge: '#8fd6ea', pts: 400 },
  stone: { hp: 150, density: .0028, fill: '#4b535c', edge: '#1b2026', pts: 800 },
  iron:  { hp: 1e9, density: .006,  fill: '#2a2f38', edge: '#e8662a', pts: 0 },
  boom:  { hp: 22,  density: .0014, fill: '#8f2a1f', edge: '#2b0a07', pts: 1000 },
  bot:   { hp: 26,  density: .0012, fill: '#47515d', edge: '#9aa8b8', pts: 5000 }
};

/* ---------- levels: x, height above the sand (bottom edge), width, height ---------- */
function B(mat, x, y, w, h) { return { m: mat, x: x, y: y, w: w, h: h }; }
function iron(x, y, w, h) { return { m: 'iron', x: x, y: y, w: w, h: h }; }   // armour: bolted in place, never breaks
function bot(x, y) { return { m: 'bot', x: x, y: y || 0, w: 46, h: 46 }; }
function hut(x, y, m, w, h) {            // two posts and a roof; its top is y + h + 22
  w = w || 130; h = h || 90;
  return [B(m, x - w / 2 + 13, y, 24, h), B(m, x + w / 2 - 13, y, 24, h), B(m, x, y + h, w + 20, 22)];
}
function L(ammo) { return { ammo: ammo, items: [].concat.apply([], [].slice.call(arguments, 1)) }; }
var LEVELS = [
  // ordered from easiest to hardest, as measured by a bot playing thousands of random shots
  L('ccc', hut(1050, 0, 'wood'), [bot(1050), bot(1050, 112)]),
  L('ccc', hut(960, 0, 'glass'), hut(1200, 0, 'wood'), [bot(960), bot(1200), bot(1200, 112)]),
  L('ppc', [B('stone', 930, 0, 40, 130), bot(1040), bot(1100), bot(1160)], hut(1100, 46, 'glass', 220, 80), [bot(1100, 148)]),
  L('ccp', hut(1100, 0, 'wood', 180), hut(1100, 112, 'glass'), [bot(1100), bot(1100, 112), bot(1100, 224)]),
  L('cpc', hut(1000, 0, 'wood'), hut(1280, 0, 'wood'), [B('wood', 1140, 112, 320, 22), bot(1000), bot(1280), bot(1140, 134), B('boom', 1140, 0, 46, 46)]),
  L('cetp', hut(950, 0, 'wood'), hut(950, 112, 'wood'), hut(1250, 0, 'stone'), hut(1250, 112, 'glass'), [bot(950), bot(950, 224), bot(1250), bot(1250, 224), B('boom', 1100, 0, 46, 46)]),
  L('ecp', hut(1100, 0, 'stone', 160), hut(1100, 112, 'wood'), [bot(1100), bot(1100, 112), bot(1100, 224), bot(1320)]),
  L('tpec', [B('stone', 900, 0, 40, 100), B('stone', 900, 100, 40, 100)], hut(1080, 0, 'glass'), hut(1080, 112, 'glass'), hut(1330, 0, 'wood'), [bot(1080), bot(1080, 112), bot(1330), bot(1330, 112), B('boom', 1205, 0, 46, 46)]),
  L('ttc', [B('stone', 1010, 0, 36, 190), bot(1085), bot(1300)], hut(1300, 46, 'wood', 120, 70), [B('boom', 1210, 0, 46, 46)]),
  L('eec', hut(980, 0, 'glass'), hut(1130, 0, 'glass'), hut(1280, 0, 'glass'), [bot(980), bot(1130), bot(1280), bot(1130, 112)]),
  L('pecc', hut(1150, 0, 'stone', 300, 70), hut(1080, 92, 'wood', 120, 80), hut(1220, 92, 'wood', 120, 80), [bot(1080), bot(1220), bot(1080, 92), bot(1220, 92), bot(1150, 194)]),
  L('cpetc', hut(980, 0, 'stone'), hut(1180, 0, 'stone'), hut(1380, 0, 'stone'), hut(1080, 112, 'wood', 170), hut(1280, 112, 'wood', 170), hut(1180, 224, 'glass'),
    [bot(980), bot(1180), bot(1380), bot(1080, 112), bot(1280, 112), bot(1180, 336), B('boom', 1280, 0, 46, 46)]),
  L('ccc', [iron(900, 0, 36, 150)], hut(1100, 0, 'wood'), [bot(1100), bot(1100, 112), bot(1300)]),
  L('ppc', [iron(1040, 0, 30, 90), iron(1260, 0, 30, 90), bot(1150), bot(1360), bot(960)], [iron(1150, 210, 150, 24)]),
  L('tec', [iron(1330, 0, 36, 260), bot(1400), bot(1480)], hut(1000, 0, 'stone'), [bot(1000)]),
  L('pec', [iron(1200, 150, 260, 26), bot(1140), bot(1260)], hut(1420, 0, 'stone'), [bot(1420)]),
  L('cpc', [iron(1000, 0, 36, 200), bot(1070), bot(1200), bot(1420), B('boom', 1135, 0, 46, 46)]),
  L('cet', hut(950, 0, 'stone'), [iron(1120, 0, 36, 230), bot(950), bot(1200), bot(1280)], hut(1450, 0, 'wood'), [bot(1450)]),
  L('cpec', [iron(930, 0, 30, 120), bot(1000), iron(1080, 0, 30, 200), bot(1160), iron(1260, 0, 30, 160), bot(1330), iron(1430, 0, 30, 110), bot(1500)]),
  L('cpt', [iron(940, 0, 36, 190), iron(1200, 0, 36, 140), bot(1010), bot(1130), bot(1270), bot(1500), B('boom', 1070, 0, 46, 46)]),
  L('cpe', [iron(1100, 0, 40, 170), iron(1185, 146, 130, 24), bot(1180), bot(1180, 170)], hut(1400, 0, 'stone'), [bot(1400), bot(1400, 112)]),
  L('tpe', [iron(1050, 0, 36, 300), bot(1120), iron(1240, 120, 190, 24), bot(1240), bot(1240, 144), bot(1500)]),
  L('ecp', [iron(1000, 210, 200, 24), bot(1000), iron(1160, 0, 36, 120), bot(1240), iron(1330, 180, 160, 24), bot(1330), bot(1500)]),
  L('tpe', [iron(980, 0, 36, 260), bot(1050), iron(1130, 100, 30, 220), bot(1200), iron(1300, 170, 170, 24), bot(1300), bot(1470)]),
  L('tcp', [iron(900, 0, 34, 230), bot(970), iron(1110, 190, 200, 24), bot(1110), bot(1280), iron(1360, 0, 34, 240), bot(1440)]),
  L('pec', [iron(870, 0, 34, 170), bot(940), iron(1060, 0, 34, 290), bot(1140), iron(1220, 200, 180, 24), bot(1260), iron(1380, 0, 34, 180), bot(1450), bot(1540)]),
  L('tpec', [iron(960, 0, 34, 280), bot(1030), iron(1150, 90, 30, 260), bot(1220), iron(1320, 0, 34, 250), bot(1390), iron(1470, 150, 110, 22), bot(1480), bot(1480, 172)]),
  L('cep', [iron(1020, 0, 34, 210), bot(1090), iron(1090, 130, 110, 22), iron(1250, 0, 34, 260), bot(1330), iron(1420, 120, 150, 22), bot(1430)])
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
/* The soundtrack: an evil jerk beat, 148 bpm in F phrygian. Bouncing distorted 808, claps, rim clicks, sour bells. */
var SIXTEENTH = 60 / 148 / 4;
var bus = null, noiseBuf = null, clip = null;
function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
function voice(src, at, dur, vol, attack, type, from, to, out) {      // source -> filter -> envelope -> music bus
  var f = ac.createBiquadFilter(), g = ac.createGain();
  f.type = type; f.frequency.setValueAtTime(from, at);
  if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(.0001, at + dur);
  src.connect(f); f.connect(g); g.connect(out || bus); src.start(at); src.stop(at + dur + .05);
}
function osc(type, freq, detune) { var o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune || 0; return o; }
function noise() { var n = ac.createBufferSource(); n.buffer = noiseBuf; return n; }
function kick(at) {
  var o = osc('sine', 165), g = ac.createGain();
  o.frequency.exponentialRampToValueAtTime(45, at + .09);
  g.gain.setValueAtTime(.34, at); g.gain.exponentialRampToValueAtTime(.001, at + .2);
  o.connect(g); g.connect(bus); o.start(at); o.stop(at + .22);
}
function sub(n, at, len, slide) {                     // 808: a sine driven into clipping, sometimes sliding
  var o = osc('sine', hz(n)), dirt = ac.createWaveShaper(), g = ac.createGain(), end = at + len * SIXTEENTH;
  dirt.curve = clip;
  o.frequency.setValueAtTime(hz(n + 12), at); o.frequency.exponentialRampToValueAtTime(hz(n), at + .035);
  if (slide) { o.frequency.setValueAtTime(hz(n), end - SIXTEENTH * 1.5); o.frequency.exponentialRampToValueAtTime(hz(n + slide), end - .02); }
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.2, at + .008);
  g.gain.exponentialRampToValueAtTime(.09, end - .04); g.gain.exponentialRampToValueAtTime(.0001, end);
  o.connect(dirt); dirt.connect(g); g.connect(bus);
  o.start(at); o.stop(end + .02);
}
function clap(at, vol) {
  [0, .011, .022].forEach(function (d) { voice(noise(), at + d, .03, vol, .001, 'bandpass', 1700); });
  voice(noise(), at + .03, .17, vol * .8, .002, 'bandpass', 1400, 900);
}
function rim(at, vol) { voice(osc('square', 1750), at, .035, vol, .001, 'bandpass', 1750); voice(noise(), at, .02, vol, .001, 'highpass', 3500); }
function hat(at, vol, len) { voice(noise(), at, len || .035, vol, .001, 'highpass', 8500); }
function bell(n, at, len, vol) {                      // two sour, inharmonic partials
  var dur = len * SIXTEENTH;
  voice(osc('square', hz(n), -9), at, dur, vol, .003, 'lowpass', 5200, 900);
  voice(osc('square', hz(n), 11), at, dur, vol * .7, .003, 'lowpass', 4200, 700);
  voice(osc('sine', hz(n) * 2.76), at, dur * .6, vol * .8, .002, 'highpass', 500);
}
// [step, midi note, length]; F G-flat and B natural are what make it sound wicked
var RIFF = [
  [[0, 77, 2], [3, 78, 2], [6, 77, 2], [10, 72, 3], [14, 73, 2]],
  [[0, 77, 2], [3, 78, 2], [6, 80, 2], [8, 78, 2], [11, 77, 4]],
  [[0, 77, 2], [3, 78, 2], [6, 77, 2], [10, 84, 2], [12, 83, 4]],
  [[0, 80, 1], [2, 78, 1], [4, 77, 2], [7, 72, 2], [10, 71, 6]]
];
// [step, midi note, length, slide in semitones]
var BASS = [
  [[0, 29, 3], [3, 29, 3], [6, 29, 4], [10, 30, 3], [13, 29, 3]],
  [[0, 29, 3], [3, 29, 3], [6, 32, 4], [10, 30, 6, -1]],
  [[0, 29, 3], [3, 29, 3], [6, 29, 4], [10, 36, 6, -1]],
  [[0, 25, 3], [3, 25, 3], [6, 24, 4], [10, 23, 6, 6]]
];
function playStep(n, at) {
  var step = n % 16, bar = Math.floor(n / 16), in4 = bar % 4, part = bar % 16;
  var drop = bar >= 4 && part !== 15;                              // four bars of intro; the drums cut out every 16th bar
  RIFF[in4].forEach(function (r) { if (r[0] === step) bell(r[1] - (bar < 4 ? 12 : 0), at, r[2] + 1, .03); });
  if (step === 0) {                                                // low choir drone, a semitone rub on the last bar
    [53, 56, in4 === 3 ? 59 : 60].forEach(function (m) {
      [-14, 14].forEach(function (d) { voice(osc('sawtooth', hz(m), d), at, SIXTEENTH * 16, .008, .25, 'bandpass', 700, 450); });
    });
  }
  if (bar % 8 === 3 && step === 0 && bar < 4 || part === 15 && step === 0)
    voice(noise(), at, SIXTEENTH * 16, .07, SIXTEENTH * 15, 'bandpass', 300, 6000);      // riser into the drop
  if (bar >= 2 && bar < 4 && (step === 4 || step === 12)) clap(at, .07);
  if (bar === 3 && step >= 12) rim(at, .06);
  if (!drop) return;
  BASS[in4].forEach(function (b) { if (b[0] === step) { sub(b[1], at, b[2], b[3]); kick(at); } });
  if (step === 4 || step === 12) clap(at, .13);
  if (step === 3 || step === 6 || step === 11 || step === 14) rim(at, .06);             // the jerk bounce
  if (step % 2 === 0) hat(at, step % 4 === 2 ? .05 : .028);
  if (step === 15 && in4 % 2 === 1 || step === 7 && in4 === 2) for (var i = 0; i < 3; i++) hat(at + i * SIXTEENTH / 3, .035, .025);
  if (step === 10 && in4 === 3) voice(osc('sawtooth', 620), at, SIXTEENTH * 5, .03, .01, 'bandpass', 2400, 500);   // stab
}
function schedule() {
  if (!ac || document.hidden) return;
  if (!bus) {
    var comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .12;
    bus = ac.createGain(); bus.connect(comp); comp.connect(ac.destination);
    clip = new Float32Array(1024);
    for (var k = 0; k < 1024; k++) clip[k] = Math.tanh((k / 511.5 - 1) * 4);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  bus.gain.value = musicOn ? 1 : 0;
  if (!musicOn) return;
  if (nextAt < ac.currentTime) nextAt = ac.currentTime + .05;
  while (nextAt < ac.currentTime + .3) { playStep(beat, nextAt); beat++; nextAt += SIXTEENTH; }
}

/* ---------- state ---------- */
var engine, level = 0, things = [], ammo = [], shot = null, extras = [], state = 'menu';
var score = 0, drag = null, parts = [], trail = [], zaps = [], settleT = 0, shake = 0, shotT = 0, endT = 0, ticks = 0, live = false;

function add(body) { Composite.add(engine.world, body); return body; }
function start(n) {
  level = n;
  engine = Engine.create(); engine.positionIterations = 10; engine.velocityIterations = 8;
  add(Bodies.rectangle(W, GROUND + 100, W * 6, 200, { isStatic: true, friction: .9, label: 'ground' }));
  things = LEVELS[n].items.map(function (it) {
    var cx = it.x, cy = GROUND - it.y - it.h / 2;
    var o = { friction: .8, frictionStatic: 1.2, restitution: .05, density: MATS[it.m].density, slop: .02, isStatic: it.m === 'iron' };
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
    if (speed > 7) shake = Math.max(shake, Math.min(12, speed * .6));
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
  if (t.m === 'bot') { shake = Math.max(shake, 10); burst(p.x, p.y, '#ff9a2e', 14); parts.push({ x: p.x, y: p.y - 20, vx: 0, vy: -1.2, life: 60, text: '+' + pts }); sfx(700, 140, .3, 'sawtooth', .1); }
  else sfx(t.m === 'glass' ? 1500 : 260, t.m === 'glass' ? 800 : 80, .12, 'triangle');
  if (t.m === 'boom') explode(p.x, p.y, 190, 130, 20);
}
function explode(x, y, radius, dmg, kick) {
  burst(x, y, '#ffb13b', 40); shake = 26; parts.push({ x: x, y: y, vx: 0, vy: 0, life: 14, ring: radius }); sfx(120, 30, .5, 'sawtooth', .25);
  things.forEach(function (t) {
    if (t.dead) return;
    var dx = t.body.position.x - x, dy = t.body.position.y - y, d = Math.hypot(dx, dy);
    if (d > radius || t.m === 'iron') return;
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
  else if (shot.kind === 'p') { explode(p.x, p.y, 200, 120, 17); shot.age = 999;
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
  $('endTitle').textContent = won ? (last ? 'Coastline secured' : 'Level ' + (level + 1) + ' cleared') : 'Mission failed';
  $('stars').textContent = won ? '★★★'.slice(0, stars) + '☆☆☆'.slice(stars) : '';
  $('endText').textContent = won ? 'Score ' + score.toLocaleString() + '  ·  Best ' + progress[level].best.toLocaleString() : botsLeft() + ' mechs still operational.';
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
function poly(n, r, fill, spin) {
  ctx.beginPath();
  for (var i = 0; i < n; i++) { var a = i / n * 6.283 + (spin || 0); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function critter(kind, x, y, r, angle) {
  var i, a, g;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
  if (kind === 'c') {
    g = ctx.createRadialGradient(-r * .35, -r * .4, r * .1, 0, 0, r);
    g.addColorStop(0, '#d5dae0'); g.addColorStop(.45, '#737b85'); g.addColorStop(1, '#20252b');
    circle(0, 0, r, g); line([-r * .92, r * .1, r * .92, r * .1], '#161a1f', r * .12);
    for (i = -2; i <= 2; i++) circle(i * r * .34, r * .1, r * .07, '#aeb5bd');
  } else if (kind === 'p') {
    for (i = 0; i < 8; i++) { a = i / 8 * 6.283; line([Math.cos(a) * r * .8, Math.sin(a) * r * .8, Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3], '#707983', r * .2); }
    circle(0, 0, r, '#2b3138'); circle(-r * .3, -r * .35, r * .22, '#59636e');
    circle(0, 0, r * .26, ticks % 30 < 15 ? '#ff3b30' : '#6e1712');
  } else if (kind === 'e') {
    circle(0, 0, r * 1.45, 'rgba(53,215,255,.16)'); circle(0, 0, r, '#0e2430'); circle(0, 0, r * .55, '#35d7ff'); circle(0, 0, r * .25, '#eafcff');
    for (i = 0; i < 3; i++) { a = ticks * .09 + i * 2.094; line([Math.cos(a) * r * .5, Math.sin(a) * r * .5, Math.cos(a + .5) * r * .9, Math.sin(a + .5) * r * .9, Math.cos(a + .2) * r * 1.3, Math.sin(a + .2) * r * 1.3], '#7ce8ff', 3); }
  } else {
    var spin = angle ? 0 : ticks * .3;
    for (i = 0; i < 10; i++) {
      a = i / 10 * 6.283 + spin; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * .85, Math.sin(a) * r * .85);
      ctx.lineTo(Math.cos(a + .2) * r * 1.3, Math.sin(a + .2) * r * 1.3); ctx.lineTo(Math.cos(a + .63) * r * .85, Math.sin(a + .63) * r * .85); ctx.fillStyle = '#dfe4e8'; ctx.fill();
    }
    circle(0, 0, r * .9, '#8a939d'); poly(6, r * .42, '#232930', spin); circle(0, 0, r * .14, '#ff8a2a');
  }
  ctx.restore();
}
function drawThing(t) {
  var p = t.body.position, mat = MATS[t.m], w = t.w, h = t.h, hurtness = 1 - t.hp / mat.hp;
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t.body.angle);
  if (t.m === 'bot') {
    var eye = hurtness > .3 ? '#ffb13b' : '#ff2f2f';
    function shape(pts, fill) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = mat.edge; ctx.lineWidth = 2.5; ctx.stroke(); }
    line([10, -h / 2 + 4, 17, -h / 2 - 16], '#0b0e12', 3);
    shape([-14, 6, -20, 23, -6, 23, -3, 8], '#242a31'); shape([14, 6, 20, 23, 6, 23, 3, 8], '#242a31');   // legs
    shape([-23, -8, -13, -14, 13, -14, 23, -8, 17, 10, -17, 10], mat.fill);                                 // torso
    shape([-13, -14, -10, -23, 10, -23, 13, -14, 8, -9, -8, -9], '#535d69');                                // head
    circle(0, -15, 8, 'rgba(255,47,47,.25)'); line([-7, -15, 7, -15], eye, 3.5);
    line([-12, 0, 12, 0], '#d8a020', 3);
  } else {
    ctx.fillStyle = mat.fill; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = mat.edge; ctx.lineWidth = 3; ctx.strokeRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3);
    var wide = w > h;
    if (t.m === 'wood') [-.18, .2].forEach(function (k) { line(wide ? [-w * .4, h * k, w * .35, h * k] : [w * k, -h * .4, w * k, h * .35], 'rgba(15,8,3,.6)', 2); });
    if (t.m === 'glass') line([-w * .3, h * .25, -w * .05, -h * .3], 'rgba(255,255,255,.9)', 3);
    if (t.m === 'stone') [[-.25, -.2], [.2, .25], [.3, -.3]].forEach(function (s) { circle(s[0] * w, s[1] * h, 2.5, '#20262d'); });
    if (t.m === 'iron') [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { circle(s[0] * (w / 2 - 8), s[1] * (h / 2 - 8), 3, '#8b939e'); });
    if (t.m === 'boom') { ctx.fillStyle = '#ffd45c'; ctx.font = '900 28px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 1); }
    if (hurtness > .3) line([-w * .2, -h * .45, 0, -h * .05, -w * .15, h * .1, w * .1, h * .45], 'rgba(0,0,0,.75)', 2);
  }
  ctx.restore();
}
function background() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  var vw = innerWidth, vh = innerHeight, horizon = oy + 660 * scale, t = performance.now() / 1000, i, x, y;
  var sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#05070d'); sky.addColorStop(.6, '#131b2b'); sky.addColorStop(1, '#4a2b2e');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, vw, horizon);
  circle(vw * .78, vh * .24, 62 * scale, 'rgba(210,222,240,.1)'); circle(vw * .78, vh * .24, 40 * scale, '#b9c4d6');
  // ruined city on the far shore
  ctx.fillStyle = '#0b0f18';
  for (i = 0; i < 34; i++) {
    var bw = vw / 30, bh = (25 + (i * 73 % 120)) * scale; x = i * bw * .92;
    ctx.fillStyle = '#0b0f18'; ctx.fillRect(x, horizon - bh, bw * .8, bh);
    ctx.fillRect(x + bw * .1, horizon - bh - 12 * scale, bw * .2, 12 * scale);
    if (i % 3 === 0) { ctx.fillStyle = 'rgba(255,150,60,.55)'; ctx.fillRect(x + bw * .3, horizon - bh * .6, 4 * scale, 6 * scale); }
  }
  var sea = ctx.createLinearGradient(0, horizon, 0, vh);
  sea.addColorStop(0, '#14202d'); sea.addColorStop(1, '#05090f');
  ctx.fillStyle = sea; ctx.fillRect(0, horizon, vw, vh - horizon);
  for (i = 0; i < 18; i++) {
    x = ((i * 197 + t * 22) % (vw + 80)) - 40; y = horizon + 8 + (i * 37 % 100) * scale;
    line([x, y, x + 34 * scale, y], 'rgba(150,180,210,.18)', 2);
  }
  ctx.fillStyle = '#1d1b1c'; ctx.fillRect(0, oy + GROUND * scale, vw, vh);
  ctx.fillStyle = '#3a3331'; ctx.fillRect(0, oy + GROUND * scale, vw, 6 * scale);
  for (i = 0; i < 70; i++) {                                   // rain
    x = (i * 131 + t * 260) % (vw + 60) - 30; y = (i * 89 + t * (620 + i % 5 * 70)) % vh;
    line([x, y, x - 5, y - 16], 'rgba(170,195,225,.2)', 1);
  }
}
function pulled() {
  if (!drag) return null;
  var dx = drag.x - SX, dy = drag.y - SY, d = Math.hypot(dx, dy);
  if (d > PULL) { dx *= PULL / d; dy *= PULL / d; }
  return { x: dx, y: dy };
}
function draw() {
  background();
  if (!engine) return;
  var jx = (Math.random() - .5) * shake, jy = (Math.random() - .5) * shake;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (ox + jx * scale), dpr * (oy + jy * scale));
  var pull = pulled(), kind = state === 'aim' ? ammo[0] : null;
  var hx = SX + (pull ? pull.x : 0), hy = SY + (pull ? pull.y : 0);
  // back post and band
  line([SX + 30, GROUND, SX + 24, 700, SX + 40, SY - 14], '#2a313a', 20);
  if (kind) line([SX + 40, SY - 10, hx, hy], '#a8481c', 9);
  trail.forEach(function (p) { circle(p.x, p.y, 4, 'rgba(255,255,255,.55)'); });
  circle(SX + 40, SY - 14, 7, '#e8662a'); circle(SX - 40, SY - 14, 7, '#e8662a');
  things.forEach(function (t) { if (!t.dead) drawThing(t); });
  if (kind) critter(kind, hx, hy, CRITTERS[kind].r, 0);
  if (kind) line([hx, hy, SX - 38, SY - 8], '#e8662a', 9);
  line([SX - 22, GROUND, SX - 16, 700, SX - 40, SY - 14], '#4a535e', 20);
  if (shot) critter(shot.kind, shot.body.position.x, shot.body.position.y, shot.r, shot.body.angle);
  // waiting crew
  var x = SX - 75;
  for (var i = kind ? 1 : 0; i < ammo.length; i++) { var r = CRITTERS[ammo[i]].r * .85; critter(ammo[i], x, GROUND - r, r); x -= 56; }
  // aim dots
  if (pull && kind) {
    var px = SX + pull.x, py = SY + pull.y, vx = -pull.x * POWER, vy = -pull.y * POWER, g = engine.gravity.y * engine.gravity.scale * STEP * STEP;
    for (var k = 1; k <= 36; k++) { vy += g; px += vx; py += vy; if (k % 4 === 0 && py < GROUND) circle(px, py, 6 - k / 12, '#fff'); }
  }
  zaps.forEach(function (z) {
    var mx = (z.a.x + z.b.x) / 2 + (Math.random() - .5) * 50, my = (z.a.y + z.b.y) / 2 + (Math.random() - .5) * 50;
    line([z.a.x, z.a.y, mx, my, z.b.x, z.b.y], '#7ce8ff', 4);
  });
  parts.forEach(function (p) {
    if (p.ring) { ctx.beginPath(); ctx.arc(p.x, p.y, p.ring * (1 - p.life / 16), 0, 7); ctx.strokeStyle = 'rgba(255,190,110,' + p.life / 14 + ')'; ctx.lineWidth = 8; ctx.stroke(); }
    else if (p.text) { ctx.fillStyle = '#fff'; ctx.font = '800 28px system-ui'; ctx.textAlign = 'center'; ctx.fillText(p.text, p.x, p.y); }
    else { ctx.fillStyle = p.color; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
  });
  // score and hint
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '900 40px system-ui'; ctx.fillText(score.toLocaleString(), W / 2, 60);
  ctx.font = '700 22px system-ui'; ctx.fillText('Level ' + (level + 1) + '  ·  Mechs left: ' + botsLeft(), W / 2, 92);
  var who = state === 'aim' ? ammo[0] : shot && !shot.used ? shot.kind : null;
  if (who) ctx.fillText(CRITTERS[who].name + '  //  ' + CRITTERS[who].power, W / 2, 124);
}

/* ---------- loop and input ---------- */
var last = 0, acc = 0;
function frame(now) {
  acc += Math.min(100, now - (last || now)); last = now;
  while (acc >= STEP) {
    step();
    parts = parts.filter(function (p) { p.x += p.vx; p.y += p.vy; if (!p.text) p.vy += .3; return --p.life > 0; });
    shake *= .88;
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
if (window.__yfTest) window.__yf = { sample: function (secs) {
    var c = new OfflineAudioContext(1, secs * 44100, 44100); ac = c; bus = null; musicOn = true;
    schedule(); for (var n = 0, at = 0; at < secs; n++, at += SIXTEENTH) playStep(n, at);
    return c.startRendering().then(function (b) { return Array.from(b.getChannelData(0)); });
  }, start: start, launch: launch, power: power, step: step, levels: LEVELS.length,
  info: function () { return { state: state, bots: botsLeft(), ammo: ammo.length, age: shot ? shot.age : -1, alive: things.filter(function (t) { return !t.dead; }).length, total: things.length }; } };
})();
