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
    querySelector: () => element,
    getBoundingClientRect: () => ({ left: 20, top: 10, width: 480, height: 270 }),
    getContext: () => ({ setTransform: noop })
  };
  const ctx = createContext({
    document: { hidden: true, getElementById: () => element, querySelectorAll: () => [],
      createElement: () => element, addEventListener: noop },
    window: {}, performance, innerWidth: 960, innerHeight: 540, devicePixelRatio: 1,
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) },
    addEventListener: (name, fn) => (listeners[name] ??= []).push(fn),
    wheel(deltaY, options = {}) {
      let handled = false;
      for (const fn of listeners.wheel) fn({ deltaY, deltaMode: 0, clientX: 140, clientY: 100,
        preventDefault() { handled = true; }, ...options });
      return handled;
    },
    press(code, options = {}) {
      for (const fn of listeners.keydown) fn({ code, key: code, preventDefault: noop, timeStamp: performance.now(), ...options });
    },
    setInterval: noop, requestAnimationFrame: noop
  });
  runInContext(script, ctx);
  return code => runInContext(code, ctx);
}

test('standard jumps travel 4.51 tiles, with a smaller mini arc and a boost on repeat', () => {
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
  assert.equal(first.ticks, 104);
  assert.ok(Math.abs(first.peak - 2.18) < .001);
  assert.ok(Math.abs(run('P.x-4')-4.51)<.005);
  assert.ok(Math.abs(run('jump().peak') - 2.29) < .01);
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
  assert.ok(run('fly(0,48); P.vy < -3'));
  // A centered 5:7 duty cycle balances near-level thrust and pull.
  run('P.vy=0; P.y=5; for(let i=0;i<12;i++){fly(1,10); fly(0,28); fly(1,10)}');
  assert.ok(run('Math.abs(P.y-5)<1e-7 && Math.abs(P.vy)<1e-7'));
  assert.ok(run('fly(0,156); P.y===flightHalf() && P.vy===0'));
  assert.ok(run('fly(1,360); P.y===CE-flightHalf() && P.vy===0'));
});

test('ship motion at terminal speed is independent of a split input tick', () => {
  const run = game();
  run(`
    start(1); enterMode('s'); P.y=4; P.vy=12.95; hold=1;
    const initial={...P}; flyStep(); const whole={...P};
    P={...initial}; flyStep(DT*.4); flyStep(DT*.6);
  `);
  assert.ok(run('Math.abs(P.y-whole.y)<1e-9 && P.vy===whole.vy'));
});

test('a sharp wave wall catches a full wave and leaves a mini wave room', () => {
  const run = game();
  run(`
    start(1); enterMode('w'); P.y=5;
    L.ws=[{x0:3,x1:6,F:[[3,0],[4.1,4.9],[6,0]],C:[[3,10],[6,10]]}];
  `);
  assert.ok(run('hitsChannel(flightHalf())'));
  assert.ok(run('P.mini=true; !hitsChannel(flightHalf())'));
  assert.ok(run('L.islands=[{x:4.15,y:5,w:.1,h:.2}]; hitsChannel(flightHalf())'));
});

test('all ship sections have flat blocks and spikes on both sides with no wave walls', () => {
  const run = game();
  const sections = run(`
    const sections=[];
    for(let level=1;level<=BONUS;level++){
      const course=build(level);
      for(const [i,portal] of course.pt.entries()){
        if(portal.m!=='s')continue;
        const start=portal.x,end=course.pt[i+1].x;
        const objects=[...new Set(Object.values(course.bk).flat())].filter(o=>o.x>=start&&o.x<end);
        const blocks=objects.filter(o=>o.t==='b'),spikes=objects.filter(o=>o.t==='s');
        sections.push({level, start,
          clear:course.ws.every(w=>w.x1<=start||w.x0>=end),
          floor:spikes.some(o=>!o.down),ceiling:spikes.some(o=>o.down),
          supported:spikes.every(o=>blocks.some(b=>b.x<=o.x && o.x+1<=b.x+b.w &&
            (o.down ? b.y===o.y+1 : b.y+b.h===o.y)))
        });
      }
    }
    sections
  `);
  assert.equal(sections.length,13);
  for(const s of sections){
    assert.ok(s.clear && s.floor && s.ceiling && s.supported, `Level ${s.level} at ${s.start}`);
  }
});

test('Acheron has a playable climb, dive and return through the spike gates into wave', () => {
  const run = game();
  // At 240 Hz this route allows at least 125 ms between ship inputs.
  run(`
    start(20);
    const changesAt=new Set([174,288,354,528,564,1050,1170,1296,1398,1458,1608,1692,1764,1812,1980]);
    let climbed=false,dived=false,returned=false;
    for(let t=0;t<2070&&!dead;t++){
      if(changesAt.has(t)){hold=1-hold;if(hold)buf=.05}
      step();
      if(P.m!=='s')continue;
      if(P.y>6)climbed=true;
      if(climbed&&P.y<3)dived=true;
      if(dived&&P.y>6)returned=true;
    }
  `);
  assert.ok(run("returned && !dead && P.m==='w' && P.x>=89"));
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
  run("press('KeyF'); prefs.liveBoxes=true; prefs.deathBoxes=false; prefs.showClicks=false; savePrefs()");
  const reload = game(storage);
  assert.ok(reload("prefs.liveBoxes && !prefs.deathBoxes && !prefs.showClicks && prefs.keys[0]==='KeyF'"));
  assert.ok(reload("start(1); press('Space'); !controls.size"));
  assert.ok(reload("press('KeyF'); controls.has('KeyF') && changes.length===1"));
});

test('R restores the latest practice checkpoint and keeps earlier checkpoints available', () => {
  const run = game();
  run(`
    start(4); practice=true;
    for(let i=0;i<60;i++) step();
    checkpoint(false);
    enterMode('s'); hold=1;
    for(let i=0;i<40;i++) step();
    checkpoint(false);
    const saved=JSON.stringify(checkpoints);
    for(let i=0;i<8;i++) step();
    press('Space'); press('KeyR');
  `);
  assert.ok(run("practice && st==='play' && checkpoints.length===2 && att===2"));
  assert.ok(run("P!==checkpoints[1] && JSON.stringify(P)===JSON.stringify(checkpoints[1])"));
  assert.ok(run('!controls.size && !changes.length && !boxHistory.length'));
  assert.ok(run("press('KeyR',{repeat:true}); att===2"));
  assert.ok(run("step(); die(); press('KeyR'); !dead && P.x===checkpoints[1].x && att===3"));
  assert.ok(run("JSON.stringify(checkpoints)===saved"));
  assert.ok(run("press('KeyX'); press('KeyR'); checkpoints.length===1 && P.x===checkpoints[0].x && P.m==='c'"));
  assert.ok(run("press('KeyX'); press('KeyR'); !checkpoints.length && P.x===4"));
});

test('R in normal mode still restarts the level and counts each attempt once', () => {
  const run = game();
  assert.ok(run("start(1); step(); press('KeyR'); P.x===4 && att===2"));
  assert.ok(run("step(); die(); press('KeyR'); !dead && P.x===4 && att===3"));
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
  assert.ok(run('boxHistory.at(-1).r===.3 && boxHistory.at(-1).core===.09'));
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

test('pause wheel zoom keeps the cursor anchored and returns to the paused menu at 1x', () => {
  const run = game();
  assert.ok(run("start(1); !wheel(-100) && !pauseZoom"));
  run("step(); press('Escape')");
  assert.ok(run("st==='paused' && !pausePanel.hidden && !wheel(100) && !wheel(-100,{ctrlKey:true})"));
  // The mock canvas is half-size with an offset. The pointer maps to (240,180).
  assert.ok(run("wheel(-300) && pauseZoom.scale===2 && pauseZoom.x===-240 && pauseZoom.y===-180"));
  assert.ok(run("pausePanel.hidden && practiceTools.inert && st==='paused'"));
  assert.ok(run("wheel(-3000) && pauseZoom.scale===8"));
  assert.ok(run("wheel(600) && pausePanel.hidden && pauseZoom.scale===2"));
  assert.ok(run("wheel(300) && !pauseZoom && !pausePanel.hidden && st==='paused'"));
  assert.ok(run("press('Escape'); st==='play' && !practiceTools.inert"));
});

test('inspection freezes the death timer and leaves settings, Esc and practice retries usable', () => {
  const run = game();
  run(`
    start(1); practice=true; step(); checkpoint(false); step(); die();
    press('Escape'); wheel(-3,{deltaMode:1});
    const frozen=JSON.stringify([P,boxHistory,tr,dt0,att,checkpoints]);
    draw=()=>{}; fade=0;
    press('Space'); loop(performance.now()+1000);
  `);
  assert.ok(run("pauseZoom && !changes.length && frozen===JSON.stringify([P,boxHistory,tr,dt0,att,checkpoints])"));
  assert.ok(run("press('Tab'); settings.open && !wheel(600)"));
  assert.ok(run("press('Tab'); pauseZoom && st==='paused'"));
  assert.ok(run("press('Escape'); !pauseZoom && !pausePanel.hidden && st==='paused'"));
  assert.ok(run("wheel(-150); press('KeyR'); !pauseZoom && st==='play' && checkpoints.length===1 && P.x===checkpoints[0].x"));
});

test('cube death preserves its pose and cosmetic trail without spawning particles', () => {
  const run = game();
  run('start(1); P.x=13.8; hold=1; for(let i=0;i<8&&!dead;i++)step()');
  assert.ok(run('dead && tr.length && P.rot>0 && playerBox().angle===P.rot+P.tilt'));
  assert.ok(run('reset(); tr.length===0 && !dead'));
});

test('the ship center stays inside the blue core when jumping into Acheron flight', () => {
  const run = game();
  run(`
    start(20); P.x=L.pt[0].x-1.9; hold=1;
    for(let i=0;i<50&&P.m==='c'&&!dead;i++)step();
  `);
  assert.ok(run("P.m==='s' && P.y>2 && P.vy>0"));
  run(`
    hold=0;
    for(let i=0;i<78&&!dead;i++)step();
  `);
  assert.ok(run("P.rot>.35 && P.m==='s'"));
  // The default hull's center sits .56 tiles ahead of and .16 above the nozzle.
  assert.ok(run(`
    const [rx,ry]=shipRear(),c=Math.cos(P.rot),s=Math.sin(P.rot);
    const box=playerBox();
    Math.hypot(rx+.56*c+.16*s-box.x,ry-.56*s+.16*c-box.y)<box.core
  `));
});

test('the nose turns gradually around a point above the default exhaust', () => {
  const run = game();
  run(`
    start(1); enterMode('s'); P.y=2; P.vy=13; hold=1;
    const hinge=shipPivot(),nozzle=shipRear();
  `);
  assert.ok(run('hinge.x===nozzle[0] && Math.abs(hinge.y-nozzle[1]-.26)<1e-9'));
  // At a fixed position, rotating the nose alone should leave the hinge in place.
  assert.ok(run('P.rot=-.5; shipPivot().x===hinge.x && shipPivot().y===hinge.y'));
  run('P.rot=0; for(let i=0;i<12;i++)flyStep()');
  assert.ok(run('P.rot<-.3 && P.rot>-.4 && P.rot<P.rearAngle && P.rearAngle<0'));
});

test('the ship eases flat on either side of blocks and at both flight limits', () => {
  const run = game();
  run(`
    function levelsOut(up,platform){
      start(1); enterMode('s');
      const block={t:'b',x:4,y:3,w:16,h:1};
      L.bk={}; if(platform)for(let x=4;x<20;x++)L.bk[x]=[block];
      const contact=platform?(up?2.5:4.5):(up?9.5:.5);
      const dir=up?1:-1;
      P.y=contact-dir*.01; P.vy=dir*6; hold=Number(up);
      P.rot=P.rearAngle=-dir*.5;
      for(let i=0;i<120;i++){
        const before=-dir*P.rot;
        flyStep();
        const after=-dir*P.rot;
        if(dead || P.y!==contact || P.vy!==0)return false;
        if(after>=before || after<before*.9)return false;
      }
      return Math.abs(P.rot)<.005;
    }
  `);
  for (const up of [false,true]) {
    for (const platform of [false,true]) {
      assert.ok(run(`levelsOut(${up},${platform})`));
    }
  }
});

test('every ship keeps the trail at the nozzle and its center inside the blue core', () => {
  const run = game();
  run(`
    function aligned(skin,mini){
      start(4); icon.ship=skin; enterMode('s',mini); P.y=3;
      const size=sizeOf(P),lift=skin===0 ? .16 : 0;
      let min=0,max=0;
      for(let i=0;i<300;i++){
        hold=Number(i<90);
        flyStep();
        min=Math.min(min,P.rot);max=Math.max(max,P.rot);
        const [x,y]=tr.at(-1),box=playerBox();
        if(!shipRear().every((v,j)=>v===tr.at(-1)[j]))return false;
        // Transform the rendered hull center from ship space to the world.
        const c=Math.cos(box.angle),s=Math.sin(box.angle);
        const cx=x+size*(.56*c+lift*s),cy=y+size*(lift*c-.56*s);
        if(Math.hypot(cx-box.x,cy-box.y)>box.core)return false;
        const pivot=shipPivot(),rise=pivot.rise*size;
        if(Math.hypot(x+rise*s-pivot.x,y+rise*c-pivot.y)>1e-9)return false;
      }
      return min<-.6 && max>.6;
    }
  `);
  for (const mini of [true, false]) {
    for (let skin = 0; skin < 4; skin++) {
      assert.ok(run(`aligned(${skin},${mini})`));
    }
  }
});

test('the recorded takeoff rises about 2.7 tiles on thrust and coasts another two', () => {
  const run = game();
  // The first purple stretch spans about 3.75 tiles at normal speed.
  run("start(1); enterMode('s'); hold=1; for(let i=0;i<86;i++)flyStep()");
  assert.ok(run('Math.abs(P.y-.5-2.7)<.1 && P.vy===13'));
  run('const release=P.y; hold=0; for(let i=0;i<83;i++)flyStep()');
  assert.ok(run('Math.abs(P.y-release-2)<.1 && Math.abs(P.vy)<.2'));
  run('for(let i=0;i<95;i++)flyStep()');
  assert.ok(run('P.vy===-11.5 && P.y>flightHalf()'));
});

test('sub-tick taps mark exactly one purple frame without shifting the trail', () => {
  const run = game();
  run(`
    start(1); enterMode('s'); P.y=5;
    const tick=DT*1000,t0=simulatedUntil;
    control({timeStamp:t0+tick*1.2},'key',true);
    control({timeStamp:t0+tick*1.7},'key',false);
    simulateUntil(t0+3*tick);
  `);
  assert.deepEqual([...run('boxHistory.map(f=>f.pressed)')], [false,true,false]);
  assert.ok(run('boxHistory.every((f,i)=>Math.abs(f.x-4-i*S*DT)<1e-9)'));
  assert.ok(run('boxHistory[2].angle!==0 && !hold'));
});

test('ship and wave freeze their pose and input on impact until reset', () => {
  for (const mode of ['s','w']) {
    const run = game();
    run(`
      start(1); enterMode('${mode}'); P.y=5; hold=1;
      if(P.m==='s')L.bk={5:[{t:'s',x:5,y:5}]};
      else L.islands=[{x:4.8,y:5.3,w:.15,h:1}];
      for(let i=0;!dead&&i<25;i++)step();
      const contact=JSON.stringify([P,tr,boxHistory,playerBox()]);
      clearControls(); simulateUntil(performance.now()+100);
    `);
    assert.ok(run('dead && playerBox().pressed && tr.length && playerBox().angle!==0'));
    assert.ok(run('contact===JSON.stringify([P,tr,boxHistory,playerBox()])'));
    assert.ok(run('reset(); !dead && !playerBox().pressed && !boxHistory.length'));
  }
});

test('player outlines use the one-tile ship box, pitch and blue core even without history', () => {
  const run = game();
  run(`
    start(1); enterMode('s'); P.y=5; hold=1; flyStep();
    const strokes=[];
    Object.assign(cx,{save(){},restore(){},translate(){},rotate(){},
      strokeRect(x,y,w,h){strokes.push([this.strokeStyle,w,h])}
    });
    function outlines(){
      strokes.length=0;
      drawPlayerBox(playerBox(),x=>x,y=>y);
      return strokes.map(s=>s[0]).join(',');
    }
    prefs.boxTrail=false;
  `);
  assert.equal(run('outlines()'), '#9c0000,#ff0000,#0000ff');
  assert.ok(run('strokes[1][1]===B && strokes[1][2]===B && strokes[2][1]===B*.3'));
  assert.equal(run('prefs.boxTrail=true; outlines()'), '#5900b3,#8000ff,#0000ff');
  assert.equal(run('prefs.showClicks=false; outlines()'), '#9c0000,#ff0000,#0000ff');
});

test('the ship can skim solid faces but its core catches a wall and its outer box catches a spike', () => {
  const run = game();
  run(`
    start(1); enterMode('s');
    L.bk={4:[{t:'b',x:4,y:3,w:1,h:1}]};
  `);
  assert.ok(run('P.y=4.46; P.vy=-1; flyStep(); !dead && P.y===4.5 && P.vy===0'));
  assert.ok(run('P.y=2.54; hold=1; flyStep(); !dead && P.y===2.5 && P.vy===0'));
  assert.ok(run('P.y=3.5; flyStep(); dead'));
  assert.ok(run("reset(); enterMode('s'); L.bk={4:[{t:'s',x:4,y:1}]}; P.y=2.05; flyStep(); dead"));
});

test('an orb jumps again only on a fresh press while touching it', () => {
  const run = game();
  run(`
    function touch(presses) {
      start(1); P.x=5; P.y=1; P.vy=-1; P.g=0; L.bk={5:[{t:'o',x:5,y:1,w:1,h:1}]};
      hold=buf=presses?1:0; if(buf)buf=.05;
      cubeStep(); return P.vy;
    }
  `);
  assert.ok(run('touch(true)===cubeArc.velocity && !P.armed'));
  assert.ok(run('touch(false)<0'));
  assert.ok(run('hold=1; buf=0; P.y=1; P.vy=-1; P.g=0; cubeStep(); P.vy<0'));
});

test('Acheron finishes as its 18.02 second song does', () => {
  const seconds = game()('start(20); runTime(L.end)');
  assert.ok(seconds > 17.5 && seconds <= 18.02);
});

test('Impossible stays on the tile grid and opens with four isolated spikes', () => {
  const run=game();
  run(`
    lv=BONUS; L=build(lv);
    const parts=[...new Set(Object.values(L.bk).flat())];
    const intro=parts.filter(o=>o.x<69);
  `);
  assert.ok(run('parts.every(o=>[o.x,o.y,o.w,o.h].every(Number.isInteger)&&o.w>0&&o.h>0)'));
  assert.ok(run("intro.length===4&&intro.every(o=>o.t==='s'&&o.y===0)"));
  assert.equal(run("intro.map(o=>o.x).join(',')"),'21,33,46,60');
  run('const reveal=4+(L.end-4)*.0125');
  assert.equal(run('echoOpacity(4)'),0);
  assert.equal(run('echoOpacity(reveal)'),0);
  assert.ok(Math.abs(run('echoOpacity(reveal+S*.4)')-.13)<1e-8);
  assert.equal(run('echoOpacity(reveal+S)'),.26);
});

test('Live hitboxes invalidate a normal attempt, even if disabled before the finish', () => {
  const run=game();
  run(`
    function finish(){
      L.end=P.x+.01; L.bk={}; step();
    }
    start(1);openSettings();prefs.liveBoxes=true;savePrefs();
    prefs.liveBoxes=false;savePrefs();closeSettings();finish();
  `);
  assert.ok(run("st==='win'&&usedHitboxes&&!best[1]&&prog===1"));
  run('advance()');
  assert.ok(run("st==='menu'&&lv===1"));
  run("prefs.liveBoxes=true; start(1);finish()");
  assert.ok(run('!best[1]&&prog===1'));
  run("prefs.liveBoxes=false;prefs.deathBoxes=true;start(1);finish()");
  assert.ok(run("st==='win'&&!usedHitboxes&&best[1]===100&&prog===2"));
  run("prefs.liveBoxes=true;start(BONUS);finish()");
  assert.ok(run("usedHitboxes&&!best[BONUS]"));
});

test('Death outlines do not block bests and restarting clears the hitbox flag', () => {
  const run=game();
  run("prefs.liveBoxes=true;start(2);P.x=L.end/2;die()");
  assert.ok(run('!newBest&&!best[2]'));
  run('prefs.liveBoxes=false;reset();P.x=L.end/2;die()');
  assert.ok(run('!usedHitboxes&&prefs.deathBoxes&&newBest>0&&best[2]===newBest'));
});

test('Both climbs at 35% allow held jumps and separate taps', () => {
  const run=game();
  const checks=run(`
    start(BONUS); practice=true;
    function climb(first,rises,sustained){
      const step=L.routes[1].steps[first];
      const firstTick=Math.floor((step.at-1.5-4)/(S*DT));
      let valid=0;
      for(let tick=firstTick;tick<firstTick+35;tick++){
        P={x:4+tick*S*DT,y:step.y,g:1,vy:0,tilt:0,rot:0,m:'c',mini:false};
        dead=0;buf=0;
        for(let i=0;i<rises&&!dead;i++){
          hold=true;
          do{cubeStep();hold=sustained&&i<rises-1}while(!dead&&!P.g);
        }
        const high=P.y;
        while(!dead&&P.x<L.routes[1].steps[first+rises].end-1)cubeStep();
        if(!dead&&high===6&&P.g&&P.y===4)valid++;
      }
      return valid;
    }
    [true,false].flatMap(held=>[climb(0,3,held),climb(5,2,held)])
  `);
  assert.ok(checks.every(ticks=>ticks>=8),JSON.stringify(checks));
});

test('Impossible triple climbs allow a precise first tap and two immediate re-jumps', () => {
  const run=game();
  const windows=run(`
    lv=BONUS; L=build(lv); practice=true; st='play';
    function countStarts(target){
      // Step through the actual 240 Hz positions on the approach.
      const first=Math.floor((target-1.5-4)/(S*DT));
      let valid=0;
      for(let tick=first;tick<first+35;tick++){
        P={x:4+tick*S*DT,y:0,g:1,vy:0,tilt:0,rot:0,m:'c',mini:false};
        dead=0;buf=0;
        for(let i=0;i<3&&!dead;i++){
          hold=true;
          do{cubeStep();hold=false}while(!dead&&!P.g);
        }
        if(!dead&&P.y===6)valid++;
      }
      return valid;
    }
    const triples=L.routes.filter(r=>r.steps[1].end===r.x+6);
    [...triples.map(r=>r.x),4634].map(countStarts)
  `);
  assert.deepEqual(Array.from(windows),[6,5]);
});

test('Impossible uses one winning sequence of jump and drop choices per chain', () => {
  const run = game();
  run('lv=BONUS; L=build(BONUS); practice=true; st="play";');
  assert.ok(run('Object.values(L.bk).flat().every(o=>!o.hid&&!o.fake)'));
  assert.equal(run('L.routes.length'),7);
  assert.equal(run('L.routes.flatMap(r=>r.steps).length'),86);
  const checks=run(`
    // Branch at each decision, sharing common prefixes. A wrong choice can
    // survive several more inputs, so only evaluate success at the exit.
    function paths(route){
      const wins=[];
      function walk(i,player,choices){
        if(i===route.steps.length){wins.push(choices);return}
        const step=route.steps[i];
        for(const jump of [true,false]){
          P={...player};dead=0;hold=false;buf=0;
          while(!dead&&P.x<step.end&&(!P.g||P.x<step.at-.60))cubeStep();
          hold=jump;
          if(!dead)cubeStep();
          hold=false;
          while(!dead&&P.x<step.end-.61)cubeStep();
          if(!dead)walk(i+1,P,choices+(jump?'J':'F'));
        }
      }
      walk(0,{x:route.x-1,y:0,g:1,vy:0,m:'c',mini:false,rot:0,tilt:0},'');
      return {wins,x:route.x,expected:route.steps.map(s=>s.up?'J':'F').join('')};
    }
    L.routes.map(paths)
  `);
  for(const {wins,x,expected} of checks){
    assert.deepEqual([...wins],[expected],String(x));
  }
  assert.equal(checks.find(c=>c.x===2457).expected.length,16);
});

test('The lower detour at 62% reaches a real ledge but cannot reach the exit', () => {
  const run=game();
  run(`
    start(BONUS);practice=true;
    const crossing=L.routes.find(r=>r.x===2862);
    // Drop off the lower shelf onto the short post under the main route.
    P={x:crossing.x+39,y:4,g:1,vy:0,m:'c',mini:false,rot:0,tilt:0};
    hold=false;buf=0;
    while(!dead&&P.x<crossing.x+42)cubeStep();
    const ledge={...P};
  `);
  assert.ok(run('!dead&&ledge.g&&ledge.y===3'));
  assert.ok(run(`
    function escapeLow(){
      for(let delay=0;delay<85;delay++)for(const boosted of [false,true]){
        P={...ledge};dead=0;buf=0;
        for(let i=0;!dead&&P.x<crossing.x+48;i++){
          hold=i===delay;
          if(hold)P.chain=boosted;
          cubeStep();
          if(!dead&&P.g&&P.y>=6)return true;
        }
      }
      return false;
    }
    !escapeLow()
  `));
});

test('Impossible afterimages begin on the first drop and follow the music clock', () => {
  const run=game();
  run('start(BONUS)');
  assert.ok(run('!trailActive(38.39)&&trailActive(38.4)&&trailActive(61.7)'));
  assert.ok(run('!trailActive(76.8)&&trailActive(102.4)'));
  assert.ok(run('trailActive(358.39)&&!trailActive(358.4)&&trailActive(384)'));
  assert.ok(run('trailCues.flat().every(t=>Math.abs(t/.4-Math.round(t/.4))<1e-8)'));
  assert.ok(run('hold=true;step();hold=false;step();tr[1][2]>0&&!tr[1][3]'));
});

test('Impossible uses solid supports, including the walls behind side spikes', () => {
  const run=game();
  run(`
    lv=BONUS; L=build(BONUS); practice=true; st='play';
    const objects=[...new Set(Object.values(L.bk).flat())];
    const supports=objects.filter(o=>o.support);
    const spikes=objects.filter(o=>o.t==='s');
    function supported(o){
      if(o.side){
        return L.bk[o.x-o.side]?.some(b=>b.t==='b'&&b.y<=o.y&&b.y+b.h>=o.y+1);
      }
      return !o.down&&!o.y || L.bk[o.x].some(b=>b.t==='b'&&
        (o.down?b.y===o.y+1:b.y+b.h===o.y));
    }
  `);
  assert.ok(run("supports.length>0&&supports.every(o=>o.t==='b'&&!o.fake)"));
  assert.ok(run("spikes.every(supported)"));
  assert.ok(run(`
    [-1,1].every(dir=>{
      const o=spikes.find(s=>s.side===dir);
      P={x:o.x+.5,y:o.y};
      if(!hitsSpike(o,HALF))return false;
      P.x+=dir;
      return !hitsSpike(o,HALF);
    })
  `));
  assert.ok(run(`
    const wall=supports.find(o=>o.h>=3);
    P={x:wall.x-.16,y:wall.y+1,vy:0,g:0,m:'c',rot:0,tilt:0};
    dead=0;buf=0;hold=false;cubeStep();dead===1
  `));
});

test('Impossible has two eased drops with a steep trail and a visible landing', () => {
  const run=game();
  const results=run(`
    lv=BONUS;L=build(BONUS);practice=true;st='play';hold=false;buf=0;
    L.plunges.map(({height,lip,exit})=>{
      const view=height+HEIGHT-4.6;
      P={x:lip+.2,y:height+HEIGHT,view,panY:view,focusY:view,vy:0,m:'c',rot:0,tilt:0};
      dead=0;
      let speed=0,clipped=0,delta=0,acceleration=0,settled=false,maxY=0;
      for(let i=0;i<400&&!dead&&!P.g;i++){
        const last=P.view;
        cubeStep();followHeight();
        const shift=last-P.view;
        acceleration=Math.max(acceleration,Math.abs(shift-delta));
        delta=shift;
        const screen=BONUS_FLOOR+(P.view-P.y-.5)*B;
        maxY=Math.max(maxY,screen);
        if(screen>H)clipped++;
        if(P.y>1&&P.view===0)settled=true;
        speed=Math.max(speed,-P.vy);
      }
      return {time:runTime(lip),clipped,maxY,acceleration,settled,
        alive:!dead&&P.g&&P.x<exit,angle:Math.atan(speed/S)*180/Math.PI};
    })
  `);
  assert.equal(results.length,2);
  assert.ok(Math.abs(results[0].time-38.5)<.2 && Math.abs(results[1].time-61.7)<.2);
  for(const r of results){
    assert.ok(r.alive && r.settled);
    assert.ok(r.angle>68.8 && r.angle<69.3);
    assert.ok(r.clipped>25 && r.clipped<90);
    assert.ok(r.maxY>555 && r.maxY<568);
    assert.ok(r.acceleration<.015);
  }
});
