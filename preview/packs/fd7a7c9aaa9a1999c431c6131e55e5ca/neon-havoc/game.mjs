import { Room } from './room.mjs';
import { View } from './render.mjs';
import { poster } from './art.mjs';
import { maps, paints, mods, aim, target, standings } from './engine.mjs';
import { startMusic, sound, playerSounds } from './music.mjs';
import { level, challenge, reward } from './progress.mjs';
const $ = (id) => document.getElementById(id);
poster($('poster'));

// Match the site controls and keep them above shared loading and notice layers.
const home = $('jx-home'),
  fullscreen = $('jx-fs');
function raiseControls() {
  for (const el of [home, fullscreen]) {
    if (el.hidden || !el.showPopover) continue;
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  }
}
fullscreen.hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
raiseControls();
addEventListener('load', raiseControls);
new MutationObserver(raiseControls).observe(document.body, { childList: true });
function fullscreenActive() {
  return document.fullscreenElement || document.webkitFullscreenElement;
}
function fullscreenLabel() {
  fullscreen.title = fullscreenActive() ? 'Exit fullscreen' : 'Fullscreen';
}
document.addEventListener('fullscreenchange', fullscreenLabel);
document.addEventListener('webkitfullscreenchange', fullscreenLabel);
button('jx-fs', async () => {
  fullscreen.blur();
  const root = document.documentElement;
  try {
    if (fullscreenActive()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
  } catch {
    fullscreen.title = 'Fullscreen unavailable';
  }
});

if (matchMedia('(pointer:coarse)').matches)
  document.querySelector('.rules').textContent = 'Drag to move · Hold Fire · Tap Dash';
const store = 'neon-havoc.v1';
const profile = {
  guest: 'Guest_' + Math.floor(1000 + Math.random() * 9000),
  mod: 0,
  color: 0,
  xp: 0,
  kills: 0,
  wins: 0,
  best: 0,
  muted: false,
};
try {
  const saved = localStorage.getItem(store);
  Object.assign(profile, JSON.parse(saved ?? localStorage.getItem('slipfang.v1')));
  if (!saved) {
    // The old drive upgrades have been replaced. Preserve levels and cosmetic unlocks.
    profile.mod = 0;
    delete profile.peak;
  }
} catch {}
// The same-origin archive shell owns sign-in. Never persist a signed-in name
// in browser progress or reuse it when the next visitor is a guest.
delete profile.name;
const account = window.top.JXAccount;
function playerName() {
  return account?.user()?.name || account?.guestName() || profile.guest;
}
function syncName() {
  $('name').textContent = playerName();
}
account?.ready.then(syncName);
function accountChanged() {
  // The shell emits jx-account immediately before updating its user.
  queueMicrotask(syncName);
}
window.top.addEventListener('jx-account', accountChanged);
addEventListener('pagehide', () => window.top.removeEventListener('jx-account', accountChanged));
function save() {
  try {
    localStorage.setItem(store, JSON.stringify(profile));
  } catch {}
}
const modal = $('modal'),
  content = $('content'),
  canvas = $('arena'),
  view = new View(canvas);
let room,
  nextMap = Math.floor(Math.random() * maps.length),
  playing = false;
const key = new Set(),
  input = { fire: 0, dash: 0 },
  touch = { x: 0, y: 0 };
let pointer = false,
  mouseX = 0,
  mouseY = 0;
function controls() {
  const down = (a, b) => key.has(a) || key.has(b);
  const x = touch.x || Number(down('KeyD', 'ArrowRight')) - Number(down('KeyA', 'ArrowLeft'));
  const y = touch.y || Number(down('KeyS', 'ArrowDown')) - Number(down('KeyW', 'ArrowUp'));
  const p = room.me;
  const manual = pointer && !key.has('Space');
  const a = manual
    ? Math.atan2(mouseY - innerHeight / 2, mouseX - innerWidth / 2)
    : aim(p, target(room.world, p));
  return { x, y, a, dash: input.dash, fire: input.fire, shoot: pointer || key.has('Space') };
}
function reset() {
  key.clear();
  pointer = false;
  touch.x = touch.y = 0;
  $('stick').firstElementChild.style.transform = '';
}
function show(html) {
  reset();
  content.innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function button(id, fn) {
  $(id).onclick = fn;
}
function close() {
  modal.close();
}
function update() {
  const task = challenge(profile);
  $('task').textContent = task.text + '  ·  ' + profile.done + '/' + task.goal;
  $('reward').textContent = profile.done >= task.goal ? 'Complete' : '+150 XP';
  syncName();
  $('level').textContent = 'LV ' + level(profile);
  $('xp').style.width = (profile.xp % 400) / 4 + '%';
  $('points').textContent = (profile.xp % 400) + ' / 400 XP';
  $('record').innerHTML = ['Wins', 'Kills', 'Best round']
    .map(
      (label, i) =>
        '<span><em>' + [profile.wins, profile.kills, profile.best][i] + '</em> ' + label + '</span>',
    )
    .join('');
  $('audio')
    .querySelector('use')
    .setAttribute('href', profile.muted ? '#mute' : '#sound');
  save();
}
button('audio', () => {
  profile.muted = !profile.muted;
  sound(!profile.muted && !!room?.playing);
  update();
});
function garage() {
  const lv = level(profile);
  show(
    '<div class="sub">Level ' +
      lv +
      ' · ' +
      profile.xp +
      ' total XP</div><h2>Garage</h2><p>Finish rounds to unlock upgrades. Choose one passive upgrade. Progress saves in this browser.</p><h3>Upgrade</h3>' +
      mods
        .map(
          (m, i) =>
            '<button class="option ' +
            (profile.mod === i ? 'selected' : '') +
            '" data-mod="' +
            i +
            '" ' +
            (lv < m.level ? 'disabled' : '') +
            '><span>' +
            m.name +
            '<small>' +
            m.info +
            '</small></span><em>' +
            (lv < m.level ? 'LV ' + m.level : profile.mod === i ? '✓' : '+') +
            '</em></button>',
        )
        .join('') +
      '<h3>Your color</h3><div class="row">' +
      paints
        .map(
          (color, i) =>
            '<button aria-label="Finish ' +
            (i + 1) +
            '" class="paint ' +
            (profile.color === i ? 'selected' : '') +
            '" style="--paint:' +
            color +
            '" data-color="' +
            i +
            '" ' +
            (lv < i + 1 ? 'disabled' : '') +
            '>' +
            (lv < i + 1 ? 'L' + (i + 1) : '') +
            '</button>',
        )
        .join('') +
      '</div><br><button id="done" class="primary">Done</button>',
  );
  content.querySelectorAll('[data-mod],[data-color]').forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.mod) profile.mod = +b.dataset.mod;
        else profile.color = +b.dataset.color;
        save();
        garage();
      }),
  );
  button('done', close);
}
button('garage', garage);
button('help', () => {
  show(
    '<h2>How to play</h2><p>You’re the blue circle. Shoot the red circles. Get the most kills in five minutes to win.</p>' +
      '<p><b>Move</b> with WASD or the arrow keys. Let go to glide a short distance.</p>' +
      '<p><b>Hold Space</b> to shoot. Your cannon aims at the nearest opponent with a clear path. You can also aim and click with a mouse.</p>' +
      '<p><b>Tap Shift</b> while moving to dash. Keep moving and turn in small steps to carry speed. Reverse to brake.</p>' +
      '<p><b>Skim a wall</b> diagonally at speed to instantly recharge your dash. Turn away and dash again. A direct hit stops you.</p>' +
      '<p>Health recovers after four seconds without a hit.</p>' +
      '<p>On touch, drag the stick, hold Fire and tap Dash. Practice is a free-for-all against seven bots.</p>' +
      '<small>Online rounds use direct peer connections, which may reveal your IP address to the host. Bots fill quiet arenas and leave as players join. Practice works offline.</small><div class="buttons"><button id="ok">Back</button></div>',
  );
  button('ok', close);
});
function menu() {
  room?.close();
  room = null;
  playing = false;
  sound(false);
  reset();
  close();
  canvas.hidden = $('hud').hidden = true;
  $('menu').hidden = false;
  update();
}
function status(msg) {
  playing = false;
  show(
    '<div class="sub">Neon Havoc · Online</div><h2>' +
      msg +
      '</h2><p>Browser-hosted lobby · Up to 20 players</p><button id="cancel">Cancel</button>',
  );
  button('cancel', menu);
}
function start(practice) {
  room?.close();
  reset();
  close();

  input.fire = input.dash = 0;
  playing = false;

  const { color, mod } = profile;
  const name = playerName();
  room = new Room({ name, color, mod }, controls, status, finish, (msg) => {
    sound(false);
    show(
      '<h2>Connection lost</h2><p>' +
        msg +
        '</p><div class="buttons"><button id="retry">Try again</button><button id="return">Main menu</button></div>',
    );
    button('return', menu);
    button('retry', () => start(false));
  });
  startMusic(profile.muted);
  room.start(nextMap, practice);
}
button('online', () => start(false));
button('practice', () => start(true));
function scoreTable(w) {
  const rows = standings(w);
  const table = $('table');
  for (const [n, p] of rows.entries()) {
    const row = table.insertRow();
    if (p === room.me) row.className = 'mine';
    for (const v of [n + 1, p.name + (p === room.me ? ' · You' : p.bot ? ' · CPU' : ''), p.k, p.d])
      row.insertCell().textContent = v;
  }
}
const scores =
  '<div id="scores"><table><thead><tr><th>#</th><th>Player</th><th>Kills</th><th>Deaths</th></tr></thead><tbody id="table"></tbody></table></div>';
function finish(w, p) {
  sound(false);
  playing = false;
  const results = standings(w),
    leaders = results.filter((q) => q.k === results[0].k && q.d === results[0].d),
    won = leaders.includes(p),
    before = level(profile);
  const { xp, bonus } = reward(profile, p, won && !room.practice);
  update();
  nextMap = (w.map + 1) % maps.length;
  show(
    '<div class="sub">' +
      maps[w.map].name +
      ' · Round complete</div><h2 id="winner"></h2><p>Place #' +
      (won ? 1 : results.indexOf(p) + 1) +
      ' · ' +
      p.k +
      (p.k === 1 ? ' kill · ' : ' kills · ') +
      p.hits +
      (p.hits === 1 ? ' hit</p>' : ' hits</p>') +
      scores +
      '<p><em>+' +
      xp +
      ' XP</em> ' +
      (bonus ? ' · Daily complete' : '') +
      (level(profile) > before ? ' · Level up! Check your garage.' : ' · Level ' + level(profile)) +
      '</p>' +
      '<button id="queue" class="primary">Queue again</button><div class="buttons"><button id="return">Main menu</button></div>',
  );
  $('winner').textContent =
    leaders.length > 1
      ? won
        ? 'You tied for first!'
        : 'Tie for first'
      : won
        ? 'You win!'
        : results[0].name + ' wins';
  scoreTable(w);
  button('queue', () => start(room.practice));
  button('return', menu);
}
function pause() {
  if (!playing) return;
  show(
    '<div class="sub">Round in progress</div><h2>Standings</h2>' +
      scores +
      '<p>The match continues while this menu is open. Leaving early forfeits your round XP.</p><div class="buttons"><button id="resume">Resume</button><button id="leave">Leave match</button></div>',
  );
  scoreTable(room.world);
  button('resume', close);
  button('leave', menu);
}
button('exit', pause);
modal.oncancel = (e) => {
  if (room && !room.playing) {
    e.preventDefault();
    menu();
  }
};
addEventListener('keydown', (e) => {
  if (!playing || modal.open || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.code === 'Escape') {
    e.preventDefault();
    pause();
    return;
  }
  if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space|Tab|ShiftLeft|ShiftRight)$/.test(e.code)) return;
  e.preventDefault();
  if (e.repeat) return;
  key.add(e.code);
  if (e.code === 'Space') input.fire++;
  if (e.code.startsWith('Shift')) input.dash++;
});
addEventListener('keyup', (e) => key.delete(e.code));
addEventListener('blur', reset);
addEventListener('resize', () => view.fit());
addEventListener('pagehide', () => room?.close());
canvas.onpointermove = (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
};
canvas.onpointerdown = (e) => {
  if (e.pointerType === 'touch' || e.button !== 0) return;
  canvas.onpointermove(e);
  pointer = true;
  input.fire++;
};
addEventListener('pointerup', () => (pointer = false));
addEventListener('pointercancel', reset);
function hold(id, press, release, drag) {
  const b = $(id);
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    press(e);
  };
  b.onlostpointercapture = release;
  b.onpointermove = (e) => {
    if (b.hasPointerCapture(e.pointerId)) drag?.(e);
  };
}
function steer(e) {
  const box = $('stick').getBoundingClientRect(),
    x = e.clientX - box.left - 58,
    y = e.clientY - box.top - 58;
  const d = Math.max(38, Math.hypot(x, y));
  touch.x = x / d;
  touch.y = y / d;
  $('stick').firstElementChild.style.transform = 'translate(' + touch.x * 35 + 'px,' + touch.y * 35 + 'px)';
}
hold(
  'stick',
  steer,
  () => {
    touch.x = touch.y = 0;
    $('stick').firstElementChild.style.transform = '';
  },
  steer,
);
hold(
  'dash',
  () => input.dash++,
  () => {},
);
hold(
  'attack',
  () => {
    key.add('Space');
    input.fire++;
  },
  () => key.delete('Space'),
);
function frame() {
  if (room?.playing) {
    if (!playing) {
      close();
      playing = true;
      canvas.hidden = $('hud').hidden = false;
      $('menu').hidden = true;
      view.fit();
    }
    const cooling = room.me.dead > 0 || room.me.dashCD > 0;
    if ($('dash').disabled !== cooling) $('dash').disabled = cooling;
    playerSounds(room.me);
    view.draw(room, key.has('Tab'));
  }
  requestAnimationFrame(frame);
}
update();
frame();
