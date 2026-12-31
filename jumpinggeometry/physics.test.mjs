// Run with node --test jumpinggeometry/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

// Exercise the game's own simulation without animation frames, audio or account I/O.
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function game() {
  const noop = () => {};
  const element = {
    style: {}, focus: noop, addEventListener: noop,
    getContext: () => ({ setTransform: noop })
  };
  const ctx = createContext({
    document: { hidden: true, getElementById: () => element, querySelectorAll: () => [],
      createElement: () => element, addEventListener: noop },
    window: {}, performance, innerWidth: 960, innerHeight: 540, devicePixelRatio: 1,
    addEventListener: noop, setInterval: noop, requestAnimationFrame: noop
  });
  runInContext(script, ctx);
  return code => runInContext(code, ctx);
}

test('flat jumps keep the course rhythm, with a smaller mini arc and a boost on repeat', () => {
  const run = game();
  run(`
    function jump() {
      let peak=0, ticks=0;
      do { cubeStep(); peak=Math.max(peak,P.y); ticks++ } while(!P.g && ticks<200);
      return {peak,ticks};
    }
    start(1); L.bk={}; hold=1;
  `);
  const first = run('jump()');
  assert.equal(first.ticks, 116);
  assert.ok(Math.abs(first.peak - 2.14) < .001);
  assert.ok(Math.abs(run('jump().peak') - 2.24) < .01);
  assert.ok(Math.abs(run('reset(); P.mini=true; hold=1; jump().peak') - 1.36) < .001);
});

test('spikes have a fixed inset strip, including inverted spikes and mini players', () => {
  const run = game();
  run(`
    function spike(mini,down,y,x=4.5) {
      start(1); P.mini=mini; P.x=x-S*DT; P.y=y;
      L.bk={4:[{t:'s',x:4,y:0,down}]};
      cubeStep(); return dead;
    }
  `);
  for (const mini of [true, false]) {
    assert.equal(run(`spike(${mini},false,.59)`), 0);
    assert.equal(run(`spike(${mini},false,.57)`), 1);
  }
  assert.equal(run('spike(true,true,.23)'), 1);
  assert.equal(run('spike(true,true,.83)'), 0);
  assert.equal(run('spike(true,false,0,4.09)'), 0);
  assert.equal(run('spike(true,false,0,4.11)'), 1);
});

test('outside corners can land while a block through the inner square kills', () => {
  const run = game();
  run(`
    function edge(y) {
      start(1); P.x=4.9; P.y=y; P.vy=-1;
      L.bk={5:[{t:'b',x:5,y:0,w:1,h:1}]};
      cubeStep();
    }
  `);
  assert.ok(run('edge(.8); !dead && P.g && P.y===1'));
  assert.ok(run('edge(.5); dead'));
});

test('ship coasts through reversals, dives promptly and can sustain a level tap pattern', () => {
  const run = game();
  run(`
    start(1); enterMode('s'); P.y=5;
    function fly(pressed,ticks) { hold=pressed; while(ticks--)flyStep() }
  `);
  assert.ok(run('fly(1,24); fly(0,12); P.vy>0'));
  assert.ok(run('fly(0,36); P.vy < -3'));
  run('P.vy=0; P.y=5; for(let i=0;i<12;i++){fly(1,6); fly(0,12); fly(1,6)}');
  assert.ok(run('Math.abs(P.y-5)<1e-7 && Math.abs(P.vy)<1e-7'));
  assert.ok(run('fly(0,156); P.y===flightHalf() && P.vy===0'));
  assert.ok(run('fly(1,360); P.y===CE-flightHalf() && P.vy===0'));
});

test('ship motion at terminal speed is independent of a split input tick', () => {
  const run = game();
  run(`
    start(1); enterMode('s'); P.y=4; P.vy=9.45; hold=1;
    const initial={...P}; flyStep(); const whole={...P};
    P={...initial}; flyStep(DT*.4); flyStep(DT*.6);
  `);
  assert.ok(run('Math.abs(P.y-whole.y)<1e-9 && P.vy===whole.vy'));
});

test('a sharp wall tip between samples hits the ship box regardless of pitch or skin', () => {
  const run = game();
  run(`
    start(1); enterMode('s'); P.y=5;
    L.ws=[{x0:3,x1:6,F:[[3,0],[4.3,4.7],[6,0]],C:[[3,10],[6,10]]}];
  `);
  assert.ok(run('hitsChannel(flightHalf())'));
  assert.ok(run('icon.ship=2; P.rot=.75; hitsChannel(flightHalf())'));
  assert.ok(run('P.mini=true; !hitsChannel(flightHalf())'));
  assert.ok(run("enterMode('w'); !hitsChannel(flightHalf())"));
  assert.ok(run('L.islands=[{x:4.2,y:5,w:.1,h:.2}]; hitsChannel(flightHalf())'));
});

test('level 20 keeps the original four-tick takeoff window over the opening teeth', () => {
  const run = game();
  const window = run(`
    function clears(takeoff) {
      start(20);
      for(let tick=0; P.x<17 && !dead; tick++) {
        hold=Number(tick===takeoff); cubeStep();
      }
      return !dead;
    }
    Array.from({length:45},(_,i)=>150+i).filter(clears)
  `);
  assert.deepEqual([...window], [172, 173, 174, 175]);
});
