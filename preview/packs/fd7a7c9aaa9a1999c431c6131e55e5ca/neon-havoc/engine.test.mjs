import test from 'node:test';
import assert from 'node:assert/strict';
import {
  create,
  join,
  fill,
  leave,
  tick,
  standings,
  move,
  maps,
  STEP,
  LIMIT,
  DURATION,
  aim,
  target,
} from './engine.mjs';
import { challenge, reward, level } from './progress.mjs';
import { validInput } from './room.mjs';
const idle = { x: 0, y: 0, a: 0, seq: 0, dash: 0, fire: 0, shoot: false };

test('five online bots at most, 20 seats, bots leave as people join', () => {
  const w = create();
  join(w, 'first');
  fill(w);
  assert.equal(w.players.length, 6);
  for (let n = 1; n < LIMIT; n++) {
    assert(join(w, 'p' + n));
    fill(w);
  }
  assert.equal(w.players.length, 20);
  assert(w.players.every((p) => !p.bot));
  assert(!join(w, 'overflow'));
  leave(w, 'first');
  assert(join(w, 'next'));
});
test('releasing movement glides about half a circle width and stops in a quarter second', () => {
  for (const y of [0, -1]) {
    const p = join(create(), 'pilot');
    move(p, { ...idle, x: 1, y }, maps[0], STEP);
    const start = { x: p.x, y: p.y };
    let speed = Math.hypot(p.vx, p.vy);
    assert(Math.abs(speed - 180) < 1e-5);
    for (let i = 0; i < 15; i++) {
      move(p, idle, maps[0], STEP);
      const next = Math.hypot(p.vx, p.vy);
      assert(next < speed && (i === 14 || next > 0));
      speed = next;
    }
    assert(Math.abs(Math.hypot(p.x - start.x, p.y - start.y) - 21) < 0.01);
    assert(Math.abs(p.y - start.y - y * (p.x - start.x)) < 0.01);
    const atRest = { ...p };
    move(p, idle, maps[0], STEP);
    assert.equal(p.x, atRest.x);
    assert.equal(p.y, atRest.y);
    assert.equal(Math.hypot(p.vx, p.vy), 0);
  }
});
test('dash glides farther, and steering or hitting cover interrupts the glide', () => {
  const p = join(create(), 'pilot');
  const m = maps[0];
  const released = { ...idle, dash: 1 };
  move(p, { ...released, x: 1 }, m, STEP);
  for (let i = 0; i < 10; i++) move(p, released, m, STEP);
  assert(p.vx > 180 && p.vx < 320);
  const braking = { ...p };
  move(braking, { ...released, x: -1 }, m, STEP);
  assert.equal(braking.vx, -180);
  const start = p.x;
  for (let i = 0; i < 30; i++) move(p, released, m, STEP);
  assert(p.x - start > 21 && p.x - start < 65);
  assert.equal(p.vx, 0);
  Object.assign(p, { x: 346, y: 330, vx: 180 });
  move(p, released, m, STEP);
  assert.equal(p.vx, 0);
  assert.equal(p.x, 346);
});
test('practice has seven bots, holding fire alone scores on every map', () => {
  for (let n = 0; n < maps.length; n++) {
    const w = create(n, true),
      p = join(w, 'player');
    fill(w);
    assert.equal(w.players.filter((p) => p.bot).length, 7);
    assert.equal(new Set(w.players.map((p) => p.name)).size, 8);
    const q = w.players[1],
      at = [q.x, q.y],
      i = { ...idle },
      inputs = new Map([[p.id, i]]);
    for (let t = 0; t < 15; t++) tick(w, inputs);
    assert.equal(p.hp, 100);
    assert.deepEqual([q.x, q.y], at);
    i.shoot = true;
    for (let t = 0; t < 240 && !p.k; t++) {
      i.a = aim(p, target(w, p));
      tick(w, inputs);
    }
    assert.equal(p.k, 1);
    assert.equal(q.d, 1);
    assert.equal(p.hits, 4);
    i.shoot = false;
    for (let t = 0; t < 130; t++) tick(w, inputs);
    assert.equal(q.hp, 100);
    assert.equal(q.dead, 0);
  }
});
test('practice bots engage one another even without a human shot', () => {
  const w = create(0, true);
  join(w, 'player');
  fill(w);
  w.players = w.players.slice(0, 3);
  const [a, b] = w.players.slice(1);
  Object.assign(a, { x: 90, y: 120 });
  Object.assign(b, { x: 200, y: 120 });
  const inputs = new Map([['player', idle]]);
  for (let i = 0; i < 180; i++) tick(w, inputs);
  assert(a.hits > 0 || b.hits > 0);
  assert(a.hp < 100 || b.hp < 100);
});
test('dash carries speed through a carve, sharp reversals brake and held inputs do not retrigger', () => {
  const p = join(create(), 'pilot');
  const steer = (x, y, dash = 1) => move(p, { ...idle, x, y, dash }, maps[0], STEP);
  steer(1, 0);
  assert(p.vx > 450);
  for (let i = 0; i < 15; i++) steer(1, 1);
  assert(Math.hypot(p.vx, p.vy) > 285);
  steer(0, 1);
  assert(p.vy > 285);
  steer(0, -1, 2);
  assert.equal(p.vy, -180);
  for (let i = 0; i < 110; i++) steer(1, 0, 2);
  assert.equal(p.vx, 180);
  assert.equal(p.dashCD, 0);
  steer(1, 0, 3);
  assert(p.vx > 450);
});
test('skim refunds one dash, enables a sharp exit and cannot be farmed by pressing into the same wall', () => {
  const p = join(create(), 'pilot');
  const steer = (x, y, dash) => move(p, { ...idle, x, y, dash }, maps[0], STEP);
  Object.assign(p, { x: 345, y: 320 });
  steer(1, 1, 1);
  assert.equal(p.vx, 0);
  assert(p.vy > 300 && p.skim > 0 && p.dashCD === 0);
  const exit = structuredClone(p);
  steer(1, 1, 2);
  assert(p.dashCD > 1);
  move(exit, { ...idle, x: -1, dash: 1 }, maps[0], STEP);
  assert(exit.vx < -300);
  move(exit, { ...idle, x: -1, dash: 2 }, maps[0], STEP);
  assert(exit.vx < -450 && exit.dashCD > 1);
  const straight = Object.assign(join(create(), 'direct'), { x: 345, y: 320 });
  move(straight, { ...idle, x: 1, dash: 1 }, maps[0], STEP);
  assert.equal(straight.vx, 0);
  assert(straight.dashCD > 1 && straight.skim === 0);
});
test('cover blocks bullets and auto-aim skips hidden targets', () => {
  const w = create(0),
    p = join(w, 'a'),
    q = join(w, 'b'),
    r = join(w, 'c');
  Object.assign(p, { x: 480, y: 260 });
  Object.assign(q, { x: 480, y: 410 });
  Object.assign(r, { x: 800, y: 260 });
  assert.equal(target(w, p), r);
  const inputs = new Map([['a', { ...idle, a: Math.PI / 2, shoot: true }]]);
  for (let n = 0; n < 150; n++) tick(w, inputs);
  assert.equal(q.hp, 100);
  assert.equal(p.hits, 0);
});
test('round expires at five minutes and ranks by kills then deaths', () => {
  const w = create(),
    a = join(w, 'a'),
    b = join(w, 'b'),
    c = join(w, 'c');
  a.k = b.k = 4;
  b.d = 2;
  c.k = 3;
  const inputs = new Map();
  for (let n = 0; n < 18000; n++) tick(w, inputs);
  assert.equal(w.time, 300);
  assert.equal(DURATION, w.time);
  const before = structuredClone(w);
  tick(w, inputs);
  assert.deepEqual(w, before);
  assert.deepEqual(standings(w), [a, b, c]);
});
test('daily bonus once per day and persistent experience', () => {
  const p = { xp: 0, wins: 0, kills: 0, best: 0 },
    me = { k: 14, hits: 56 };
  const first = reward(p, me, true),
    second = reward(p, me, false);
  assert.equal(first.bonus + second.bonus, 150);
  assert(level(p) > 1);
  assert.equal(p.best, 14);
  assert.equal(reward(p, me, false).bonus, 0);
  assert.equal(p.wins, 1);
  challenge(p, p.day + 1);
  assert.equal(p.done, 0);
});
test('only numeric movement and boolean firing can enter the simulation', () => {
  assert(validInput(idle));
  assert(!validInput({ ...idle, dash: -1 }));
  assert(!validInput({ ...idle, dash: 0.1 }));
  assert(!validInput({ ...idle, x: NaN }));
  assert(!validInput({ ...idle, shoot: 3 }));
});
