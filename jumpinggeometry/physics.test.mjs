// Run with node --test jumpinggeometry/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

// Exercise the game's own simulation without animation frames, audio or account I/O.
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function game(storage = new Map()) {
  const noop = () => {};
  const listeners = {};
  const element = {
    showModal() { this.open = true; }, close() { this.open = false; },
    hidden: true, classList: { contains: () => false }, style: {}, focus: noop, setAttribute: noop, addEventListener: noop,
    getContext: () => ({ setTransform: noop })
  };
  const ctx = createContext({
    document: { hidden: true, getElementById: () => element, querySelectorAll: () => [],
      createElement: () => element, addEventListener: noop },
    window: {}, performance, innerWidth: 960, innerHeight: 540, devicePixelRatio: 1,
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) },
    addEventListener: (name, fn) => (listeners[name] ??= []).push(fn),
    press(code, options = {}) {
      for (const fn of listeners.keydown) fn({ code, key: code, preventDefault: noop, timeStamp: performance.now(), ...options });
    },
    setInterval: noop, requestAnimationFrame: noop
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
  // Slightly less time on thrust balances the lighter pull on release.
  run('P.vy=0; P.y=5; for(let i=0;i<12;i++){fly(1,16); flyStep(DT/2); fly(0,34); fly(1,16); flyStep(DT/2)}');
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

test('click keys and overlay settings survive reload and reserved keys stay free', () => {
  const storage = new Map();
  const run = game(storage);
  run(`
    settings.open=true;
    binding=0;
    press('KeyR');
  `);
  assert.ok(run("binding===0 && prefs.keys[0]==='Space'"));
  run("press('KeyF'); prefs.liveBoxes=true; prefs.deathBoxes=false; savePrefs()");
  const reload = game(storage);
  assert.ok(reload("prefs.liveBoxes && !prefs.deathBoxes && prefs.keys[0]==='KeyF'"));
  assert.ok(reload("start(1); press('Space'); !controls.size"));
  assert.ok(reload("press('KeyF'); controls.has('KeyF') && changes.length===1"));
});

test('R restarts from the beginning in practice and counts a death only once', () => {
  const run = game();
  run(`
    start(1); practice=true;
    for(let i=0;i<60;i++) step();
    checkpoint(false); press('Space'); press('KeyR');
  `);
  assert.ok(run("practice && st==='play' && !checkpoints.length && att===2 && P.x===4"));
  assert.ok(run('!controls.size && !changes.length && !boxHistory.length'));
  assert.ok(run("press('KeyR',{repeat:true}); att===2"));
  assert.ok(run("die(); press('KeyR'); !dead && P.x===4 && att===3"));
});

test('death-only trails retain every visible frame through portals and clear on respawn', () => {
  const run = game();
  run(`
    start(1);
    for(let i=0;i<120;i++) step();
    enterMode('s',true);
    step();
  `);
  assert.ok(run("!prefs.liveBoxes && boxHistory.length===121 && boxHistory[0].r===.5"));
  assert.ok(run('boxHistory.at(-1).r===.24'));
  run('for(let i=0;i<200;i++) step(); die()');
  assert.ok(run('boxHistory.length>120 && boxHistory.length<150'));
  assert.ok(run('boxHistory.every((p,i)=>!i || Math.abs(p.x-boxHistory[i-1].x-S*DT)<1e-8)'));
  assert.ok(run('reset(); !boxHistory.length'));
});

test('ordinary spikes test the upright square and tilted teeth also require rotated overlap', () => {
  const run = game();
  run(`
    start(1);
    const ordinary={x:4,y:0}, tilted={...ordinary,angle:Math.PI/15};
    P.rot=Math.PI/4; P.x=5.02; P.y=.46;
  `);
  assert.ok(run('hitsSpike(ordinary,.5)'));
  run('P.x=spikeCenterX(tilted)+.52; P.y=spikeCenterY(tilted)+.08');
  assert.ok(run('!hitsSpike(tilted,.5)'));
  assert.ok(run('P.rot=0; hitsSpike(tilted,.5)'));
  assert.ok(run('P.rot=Math.PI/4; P.x=spikeCenterX(tilted)+.61; P.y=0; !hitsSpike(tilted,.5)'));
});

test('Tab suspends active play, restores it and leaves an existing pause alone', () => {
  const run = game();
  assert.ok(run("start(1); press('Tab'); settings.open && st==='paused'"));
  assert.ok(run("press('Tab',{repeat:true}); settings.open"));
  assert.ok(run("press('Tab'); !settings.open && st==='play'"));
  assert.ok(run("st='paused'; press('Tab'); press('Tab'); st==='paused'"));
});

test('cube death preserves its pose and cosmetic trail without spawning particles', () => {
  const run = game();
  run('start(1); P.x=13.8; hold=1; for(let i=0;i<8&&!dead;i++)step()');
  assert.ok(run('dead && !pts.length && tr.length && P.rot>0'));
  assert.ok(run('reset(); tr.length===0 && !dead'));
});

test('every ship skin pitches around a stationary exhaust that matches the flight trail', () => {
  const run = game();
  run("start(4); enterMode('s'); P.y=5; hold=1");
  for (const mini of [true, false]) {
    for (let skin = 0; skin < 4; skin++) {
      run(`P.mini=${mini}; icon.ship=${skin}; P.rot=0; flyStep()`);
      assert.ok(run('P.rot=-.7; shipRear().every((v,i)=>v===tr.at(-1)[i])'));
      assert.ok(run('P.rot=.7; shipRear().every((v,i)=>v===tr.at(-1)[i])'));
    }
  }
});
