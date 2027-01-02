// Positions are in arena units. Only the host advances projectiles and awards kills.
export const WIDTH = 1800,
  HEIGHT = 1200,
  LIMIT = 20,
  DURATION = 300,
  STEP = 1 / 60,
  RADIUS = 24;
export const DASH_CD = 1.65;
const RUN = 180,
  GLIDE_TIME = 0.25,
  CARRY = 320,
  BURST = 510,
  DASH_TIME = 0.15;
const botNames = ['Pip', 'Nova', 'Dot', 'Pixel', 'Orbit', 'Echo', 'Zip'];
const SHOT = 8,
  SPEED = 490;
export const paints = ['#54daff', '#779aff', '#b79bff', '#d4b1ff', '#79f0ff', '#f7fbff'];
export const mods = [
  { name: 'Standard', level: 1, info: 'A balanced cannon with 100 health.' },
  { name: 'Quick repair', level: 2, info: 'Start healing one second sooner.' },
  { name: 'Extra armor', level: 4, info: 'Start with 110 health.' },
  { name: 'Fast reload', level: 6, info: 'Fire 10% faster.' },
];
export const maps = [
  {
    name: 'Courtyard',
    tint: '#8473dc',
    blocks: [
      [370, 300, 260, 70],
      [1170, 300, 260, 70],
      [370, 830, 260, 70],
      [1170, 830, 260, 70],
      [180, 510, 70, 180],
      [1550, 510, 70, 180],
    ],
  },
  {
    name: 'Crossing',
    tint: '#598bdb',
    blocks: [
      [485, 180, 80, 245],
      [1235, 180, 80, 245],
      [485, 775, 80, 245],
      [1235, 775, 80, 245],
      [800, 350, 200, 70],
      [800, 780, 200, 70],
    ],
  },
  {
    name: 'Islands',
    tint: '#9a75da',
    blocks: [
      [355, 280, 140, 140],
      [1305, 280, 140, 140],
      [355, 780, 140, 140],
      [1305, 780, 140, 140],
      [825, 170, 150, 150],
      [825, 880, 150, 150],
    ],
  },
];
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const maxHP = (p) => (p.mod === 2 ? 110 : 100);
export const standings = (w) =>
  [...w.players].sort((a, b) => b.k - a.k || a.d - b.d || a.id.localeCompare(b.id));
export function create(map = 0, practice = false) {
  return { map, practice, time: 0, players: [], shots: [], events: [] };
}
function blocked(x, y, r, m) {
  if (x < r || x > WIDTH - r || y < r || y > HEIGHT - r) return true;
  return m.blocks.some(([a, b, w, h]) => x > a - r && x < a + w + r && y > b - r && y < b + h + r);
}
// Test the whole line from muzzle to target, including the width of the bullet.
function clear(p, q, m) {
  return !m.blocks.some(([x, y, w, h]) => {
    let near = 0,
      far = 1;
    for (const [origin, delta, min, max] of [
      [p.x, q.x - p.x, x - SHOT, x + w + SHOT],
      [p.y, q.y - p.y, y - SHOT, y + h + SHOT],
    ]) {
      if (!delta) {
        if (origin < min || origin > max) return false;
        continue;
      }
      const a = (min - origin) / delta,
        b = (max - origin) / delta;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
      if (near > far) return false;
    }
    return true;
  });
}
const distance = (p, q) => Math.hypot(q.x - p.x, q.y - p.y);
export function target(w, p) {
  let best = null,
    d = Infinity;
  for (const q of w.players) {
    if (p === q || q.dead || q.shield) continue;
    const next = distance(p, q);
    if (next < d && clear(p, q, maps[w.map])) {
      best = q;
      d = next;
    }
  }
  return best;
}
export function aim(p, q) {
  if (!q) return p.aim;
  const t = distance(p, q) / SPEED;
  return Math.atan2(q.y - p.y + q.vy * t * 0.78, q.x - p.x + q.vx * t * 0.78);
}
function spawn(w, p) {
  const others = w.players.filter((q) => q !== p && !q.dead);
  const first = !p.d && w.time === 0;
  if (first && w.players.length < 4) {
    [p.x, p.y] = [
      [790, 600],
      [1030, 600],
      [668, 335],
      [1080, 840],
    ][w.players.length];
  } else {
    let best = -Infinity;
    for (let x = 100; x < WIDTH; x += 200)
      for (let y = 100; y < HEIGHT; y += 200) {
        if (blocked(x, y, 55, maps[w.map])) continue;
        const gap = Math.min(650, ...others.map((q) => distance({ x, y }, q)));
        const rank = gap + Math.random() * 55;
        if (rank > best) {
          best = rank;
          p.x = x;
          p.y = y;
        }
      }
  }
  Object.assign(p, {
    vx: 0,
    vy: 0,
    hp: maxHP(p),
    dead: 0,
    shield: first ? 0 : 1.8,
    dashCD: 0,
    skim: 0,
    wall: false,
    cd: p.bot ? 1.5 : 0,
    hit: 0,
    last: w.time,
    aim: p.x < WIDTH / 2 ? 0 : Math.PI,
  });
}
export function join(w, id, profile = {}, bot = false) {
  if (w.players.length >= LIMIT || w.players.some((p) => p.id === id)) return;
  const p = {
    id,
    bot,
    name: bot
      ? botNames[+id.slice(1)]
      : String(profile.name || 'Player')
          .replace(/[^a-z0-9_-]/gi, '')
          .slice(0, 14) || 'Player',
    color: paints[profile.color] ? +profile.color : 0,
    mod: mods[profile.mod] ? +profile.mod : 0,
    k: 0,
    d: 0,
    hits: 0,
    seq: 0,
    fire: 0,
    dash: 0,
  };
  spawn(w, p);
  w.players.push(p);
  return p;
}
export function leave(w, id) {
  w.players = w.players.filter((p) => p.id !== id);
  w.shots = w.shots.filter((s) => s.owner !== id);
}
export function fill(w) {
  const target = Math.max(w.practice ? 8 : 6, w.players.filter((p) => !p.bot).length);
  while (w.players.length > target) leave(w, w.players.find((p) => p.bot).id);
  for (let n = 0; n < botNames.length && w.players.length < target; n++) join(w, 'b' + n, {}, true);
}
// The host and predicting guest use the same velocity and button counters.
// A dash is one press, even if several network frames carry the same input.
export function move(p, input, m, dt) {
  for (const k of ['cd', 'shield', 'hit', 'dashCD', 'skim']) p[k] = Math.max(0, p[k] - dt);
  const length = Math.hypot(input.x, input.y);
  let dx = input.x / Math.max(1, length),
    dy = input.y / Math.max(1, length);
  const previous = Math.hypot(p.vx, p.vy);
  // Keep analog steering proportional at walking speed. Small variations in
  // thumb pressure near the edge of the stick shouldn't erase a dash.
  if (!p.bot && length > 0.7 && length < 1) {
    dx /= length;
    dy /= length;
  }
  let speed = p.bot ? 105 : RUN;
  if (!p.bot) {
    const pressed = input.dash !== p.dash;
    const bursting = previous > RUN && p.dashCD > DASH_CD - DASH_TIME;
    p.dash = input.dash;
    if (pressed && !p.dashCD) {
      p.dashCD = DASH_CD;
      if (!length) {
        dx = Math.cos(input.a);
        dy = Math.sin(input.a);
      }
      speed = BURST;
    } else if (!length && previous > 0) {
      // Coast along the last heading. Bleed off excess dash speed faster
      // so the player can still stop just behind cover.
      dx = p.vx / previous;
      dy = p.vy / previous;
      const coast = Math.min(previous, CARRY);
      const drag = RUN / GLIDE_TIME + 5 * Math.max(0, coast - RUN);
      speed = bursting ? BURST : Math.max(0, coast - drag * dt);
    } else if (previous > RUN) {
      // A 45-degree carve preserves momentum. A hard cut brakes, unless
      // you just skimmed cover and are turning away from it.
      const alignment = (dx * p.vx + dy * p.vy) / previous;
      if (alignment >= (p.skim > 0.4 ? -0.01 : 0.68))
        speed = bursting ? BURST : Math.max(RUN, Math.min(previous, CARRY) - 98 * dt);
    }
  }
  p.vx = dx * speed;
  p.vy = dy * speed;
  p.seq = input.seq;
  p.aim = input.a;
  const hitX = blocked(p.x + p.vx * dt, p.y, RADIUS, m);
  if (hitX) p.vx = 0;
  else p.x += p.vx * dt;
  const hitY = blocked(p.x, p.y + p.vy * dt, RADIUS, m);
  if (hitY) p.vy = 0;
  else p.y += p.vy * dt;

  if (p.bot) return;
  if (hitX || hitY) {
    // Transfer speed into the tangent. Only a fresh, glancing impact
    // refunds a dash. Pushing into the same surface cannot keep recharging.
    const tangent = Math.hypot(p.vx, p.vy);
    if (speed > RUN && tangent > speed * 0.3) {
      if (!p.wall && p.dashCD > 0) {
        speed = CARRY;
        p.dashCD = 0;
        p.skim = 0.65;
      }
      p.vx *= speed / tangent;
      p.vy *= speed / tangent;
    }
    p.wall = true;
  } else if (p.wall && !blocked(p.x, p.y, RADIUS + 12, m)) p.wall = false;
}
function ai(w, p) {
  const visible = target(w, p);
  const q =
    visible || w.players.filter((q) => q !== p && !q.dead).sort((a, b) => distance(p, a) - distance(p, b))[0];
  const idle = { x: 0, y: 0, a: p.aim, seq: 0, fire: 0, shoot: false };
  if (!q) return idle;
  if (w.practice && w.time < 1.5) return idle;
  const d = distance(p, q),
    angle = Math.atan2(q.y - p.y, q.x - p.x);
  const approach = d > 320 ? 1 : d < 180 ? -0.7 : 0;
  const strafe = Math.sin(w.time * 1.2 + Number(p.id[1]) * 3) * 0.58;
  let x = Math.cos(angle) * approach - Math.sin(angle) * strafe,
    y = Math.sin(angle) * approach + Math.cos(angle) * strafe;
  if (!visible && blocked(p.x + x * 40, p.y + y * 40, RADIUS, maps[w.map])) {
    // Slide along cover toward the open middle lane.
    if (Math.abs(x) > Math.abs(y)) {
      x = 0;
      y = p.y < HEIGHT / 2 ? 1 : -1;
    } else {
      x = p.x < WIDTH / 2 ? 1 : -1;
      y = 0;
    }
  }
  return { ...idle, x, y, a: angle + 0.15 * Math.sin(w.time * 3), shoot: !!visible && d < 440 };
}
function shoot(w, p) {
  p.shield = 0;
  p.cd = p.bot ? (w.practice ? 1.1 : 0.95) : p.mod === 3 ? 0.27 : 0.3;
  const dx = Math.cos(p.aim),
    dy = Math.sin(p.aim),
    speed = p.bot ? 255 : SPEED;
  // Start inside the hull, so even a muzzle pressed against cover cannot shoot through it.
  w.shots.push({
    owner: p.id,
    x: p.x + dx * 15,
    y: p.y + dy * 15,
    vx: dx * speed,
    vy: dy * speed,
    life: p.bot ? 1.9 : 1.32,
  });
}
export function tick(w, inputs, dt = STEP) {
  if (w.time >= DURATION) return;
  w.time = Math.min(DURATION, w.time + dt);
  if (DURATION - w.time < 1e-8) w.time = DURATION;
  w.events = w.events.filter((e) => w.time - e.t < 1.5);
  const m = maps[w.map];
  for (const p of w.players) {
    if (p.dead) {
      const input = inputs.get(p.id);
      if (input) {
        p.dash = input.dash;
        p.fire = input.fire;
        p.seq = input.seq;
      }
      p.dead = Math.max(0, p.dead - dt);
      if (!p.dead) spawn(w, p);
      continue;
    }
    const i = p.bot ? ai(w, p) : inputs.get(p.id);
    if (!i) continue;
    move(p, i, m, dt);
    if (w.time - p.last > (p.mod === 1 ? 3 : 4)) p.hp = Math.min(maxHP(p), p.hp + dt * 12);
    if ((i.shoot || i.fire !== p.fire) && !p.cd) shoot(w, p);
    p.fire = i.fire;
  }
  w.shots = w.shots.filter((s) => {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0 || blocked(s.x, s.y, SHOT, m)) return false;
    const q = w.players.find(
      (q) => q.id !== s.owner && !q.dead && !q.shield && distance(s, q) < RADIUS + SHOT,
    );
    if (!q) return true;
    const p = w.players.find((p) => p.id === s.owner);
    if (!p) return false;
    p.hits++;
    q.hp = Math.max(0, q.hp - (p.bot && !q.bot ? 12 : 25));
    q.hit = 0.115;
    q.last = w.time;
    if (!q.hp) {
      p.k++;
      q.d++;
      q.dead = 2;
      q.vx = q.vy = 0;
      w.events.push({ t: w.time, x: q.x, y: q.y, id: q.id, by: p.id, victim: q.name, killer: p.name });
    }
    return false;
  });
}
