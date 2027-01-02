import { create, join, leave, fill, tick, move, maps, STEP, LIMIT, DURATION } from './engine.mjs';

// PeerServer arbitrates a unique host ID per lobby. The host owns the simulation.
// Guests send controls only, replaying unacknowledged inputs over each snapshot.
export function validInput(i) {
  return (
    i &&
    ['x', 'y', 'a', 'fire', 'seq'].every((k) => Number.isFinite(i[k]) && Math.abs(i[k]) < 1e9) &&
    Number.isSafeInteger(i.dash) &&
    i.dash >= 0 &&
    i.dash < 1e9 &&
    typeof i.shoot === 'boolean'
  );
}
const validID = (id) => typeof id === 'string' && /^[a-f0-9]{16}$/.test(id);
// Only transmit each field's value. Repeating keys for 20 players and their
// projectiles for every viewer otherwise dominates the host's upload.
const columns = {
  players:
    'id bot name color mod k d hits seq fire x y vx vy hp dead shield cd hit aim last dash dashCD skim wall',
  shots: 'owner x y vx vy life',
  events: 'x y id t by killer victim',
};
for (const k in columns) columns[k] = columns[k].split(' ');
function snapshot(w) {
  const packet = { ...w };
  for (const [k, fields] of Object.entries(columns))
    packet[k] = w[k].map((item) => fields.map((f) => item[f]));
  return JSON.stringify(packet, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
}
function read(data) {
  if (typeof data !== 'string' || data.length > 64000) return;
  try {
    const w = JSON.parse(data);
    if (!(w.time >= 0 && w.time <= DURATION && Number.isInteger(w.map) && maps[w.map])) return;
    if (
      !Array.isArray(w.players) ||
      w.players.length > LIMIT ||
      !Array.isArray(w.events) ||
      w.events.length > 64 ||
      !Array.isArray(w.shots) ||
      w.shots.length > 180
    )
      return;
    for (const [k, fields] of Object.entries(columns))
      w[k] = w[k].map((values) => {
        if (!Array.isArray(values) || values.length !== fields.length) throw Error('Invalid packet');
        const item = {};
        fields.forEach((field, i) => (item[field] = values[i]));
        return item;
      });
    if (
      !w.players.every(
        (p) =>
          p &&
          typeof p.name === 'string' &&
          p.name.length <= 14 &&
          (validID(p.id) || /^b[0-7]$/.test(p.id)) &&
          [0, 1, 2, 3].includes(p.mod) &&
          [0, 1, 2, 3, 4, 5].includes(p.color) &&
          typeof p.wall === 'boolean' &&
          [
            'dash',
            'dashCD',
            'skim',
            'x',
            'y',
            'vx',
            'vy',
            'hp',
            'k',
            'd',
            'dead',
            'shield',
            'aim',
            'seq',
            'hits',
            'cd',
            'hit',
          ].every((k) => Number.isFinite(p[k])),
      )
    )
      return;
    if (![...w.events, ...w.shots].every((e) => e && Number.isFinite(e.x) && Number.isFinite(e.y))) return;
    return w;
  } catch {
    return;
  }
}
export class Room {
  constructor(profile, controls, status, finish, fail) {
    Object.assign(this, { profile, controls, status, finish, fail });
    this.id = crypto.randomUUID().replaceAll('-', '').slice(0, 16);
    this.inputs = new Map();
    this.clients = new Map();
    this.history = [];
    this.seq = 0;
    this.number = 1;
    this.mode = 'waiting';
    this.started = performance.now();
    this.timer = setInterval(() => this.advance(), 16);
  }
  start(map, practice) {
    this.map = map;
    this.practice = practice;
    if (practice) this.host();
    else this.seek();
  }
  get me() {
    return this.world?.players.find((p) => p.id === this.id);
  }
  get playing() {
    return this.mode === 'host' || this.mode === 'client';
  }
  get key() {
    return (
      'jx-neon-havoc-v2-' + (location.pathname.includes('/preview/run/') ? 'preview-' : 'live-') + this.number
    );
  }
  disconnect() {
    const peer = this.peer;
    this.peer = null;
    this.link = null;
    this.clients.clear();
    peer?.destroy();
    clearTimeout(this.timeout);
  }
  close() {
    this.mode = 'closed';
    clearInterval(this.timer);
    this.disconnect();
  }
  error(msg) {
    if (this.mode === 'closed') return;
    this.close();
    this.fail(msg);
  }
  seek(asGuest = false) {
    if (this.mode === 'closed') return;
    this.disconnect();
    this.mode = 'waiting';
    this.status(this.world ? 'Reconnecting to your round…' : 'Finding lobby ' + this.number + '…');
    if (!window.Peer) return this.error('Online play is unavailable in this browser.');
    let peer;
    try {
      peer = this.peer = new Peer(asGuest ? undefined : this.key, { secure: location.protocol === 'https:' });
    } catch {
      return this.error('This browser could not start a peer connection.');
    }
    this.timeout = setTimeout(() => {
      if (this.peer !== peer) return;
      if (asGuest && !this.world && this.number < 4) {
        this.number++;
        this.seek();
      } else this.error('No connection to the lobby. Try again or start practice.');
    }, 8500);
    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      if (err.type === 'unavailable-id' && !asGuest) return this.seek(true);
      if (this.mode === 'host' && err.type === 'peer-unavailable') return;
      if (err.type === 'peer-unavailable' && asGuest && performance.now() - this.started < 20000) {
        this.disconnect();
        this.timeout = setTimeout(() => this.seek(), 350);
        return;
      }
      if (this.playing && err.type === 'network') return;
      if (this.playing && err.type === 'webrtc') return;
      this.error('Could not reach matchmaking. Check your connection or play practice.');
    });
    peer.on('disconnected', () => {
      if (this.peer !== peer || !this.playing) return;
      this.timeout = setTimeout(() => {
        if (this.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect();
      }, 1200);
    });
    peer.on('connection', (c) => {
      if (this.peer !== peer || this.mode !== 'host') return c.close();
      this.accept(c);
    });
    peer.on('open', () => {
      if (this.peer !== peer) return;
      if (!asGuest) {
        if (!this.playing) this.host();
        return;
      }
      if (this.link) return;
      const c = (this.link = peer.connect(this.key, {
        serialization: 'binary',
        reliable: true,
        metadata: { ...this.profile, id: this.id },
      }));
      c.on('data', (data) => {
        if (this.link !== c) return;
        if (data === 'full') {
          this.world = null;
          this.number++;
          this.seek();
          return;
        }
        const w = read(data);
        if (!w || !w.players.some((p) => p.id === this.id))
          return this.error('Invalid lobby state. Please requeue.');
        clearTimeout(this.timeout);
        if (this.mode === 'waiting') this.begin('client');
        this.received = performance.now();
        this.world = w;
        const p = this.me;
        this.history = this.history.filter((i) => i.seq > p.seq);
        for (const i of this.history) if (!p.dead) move(p, i, maps[w.map], STEP);
        if (w.time >= DURATION) this.end();
      });
      c.on('close', () => {
        if (this.link === c && this.mode === 'client') this.migrate();
      });
    });
  }
  migrate() {
    this.disconnect();
    this.mode = 'waiting';
    this.status('Switching hosts…');
    this.started = performance.now();
    this.timeout = setTimeout(() => this.seek(), 350 + Math.random() * 350);
  }
  begin(mode) {
    this.mode = mode;
    this.last = performance.now();
    this.accum = 0;
    this.frame = 0;
    this.history = [];
  }
  host() {
    clearTimeout(this.timeout);
    this.begin('host');
    this.world ??= create(this.map, this.practice);
    if (!this.me) join(this.world, this.id, this.profile);
    // Keep seats and scores briefly while the other clients reconnect.
    this.grace = this.world.time + 5;
    fill(this.world);
  }
  accept(c) {
    const info = c.metadata || {},
      id = info.id;
    if (
      typeof info.name !== 'string' ||
      !validID(id) ||
      id === this.id ||
      this.clients.has(id) ||
      !Number.isInteger(info.color) ||
      info.color < 0 ||
      info.color > 5 ||
      !Number.isInteger(info.mod) ||
      info.mod < 0 ||
      info.mod > 3
    )
      return c.close();
    c.on('open', () => {
      if (this.mode !== 'host' || this.clients.has(id)) return c.close();
      const w = this.world;
      if (!w.players.some((p) => p.id === id) && (w.time > DURATION - 15 || !join(w, id, info))) {
        c.send('full');
        setTimeout(() => c.close(), 500);
        return;
      }
      fill(w);
      this.clients.set(id, c);
      c.lastSeen = performance.now();
      c.send(snapshot(w));
    });
    c.on('data', (i) => {
      if (this.clients.get(id) !== c || !validInput(i)) return;
      c.lastSeen = performance.now();
      this.inputs.set(id, i);
    });
    c.on('close', () => {
      if (this.clients.get(id) !== c) return;
      this.clients.delete(id);
      this.inputs.delete(id);
      if (this.mode === 'host') {
        leave(this.world, id);
        fill(this.world);
      }
    });
  }
  advance() {
    if (!this.playing) return;
    const now = performance.now(),
      w = this.world;
    const elapsed = (now - this.last) / 1000;
    // Background tabs may throttle timers. Bound physics catch-up while keeping the match clock.
    if (this.mode === 'host' && elapsed > 1) w.time = Math.min(DURATION, w.time + elapsed - 1);
    this.accum += Math.min(1, elapsed);
    this.last = now;
    if (this.mode === 'client' && now - this.received > 5500) return this.migrate();
    while (this.playing && this.accum >= STEP) {
      this.accum -= STEP;
      const i = { ...this.controls(), seq: ++this.seq };
      if (this.mode === 'host') {
        this.inputs.set(this.id, i);
        tick(w, this.inputs);
        if (w.time >= DURATION) return this.end();
        if (this.frame++ % 4 === 0 && this.accum < STEP * 4 && this.clients.size) {
          const data = snapshot(w);
          for (const c of this.clients.values()) {
            if (now - c.lastSeen > 10000) c.close();
            else if (c.open && c.dataChannel?.readyState === 'open' && c.dataChannel.bufferedAmount < 50000)
              c.send(data);
          }
        }
        if (this.grace && w.time > this.grace) {
          for (const p of w.players)
            if (!p.bot && p.id !== this.id && !this.clients.has(p.id)) leave(w, p.id);
          fill(w);
          this.grace = 0;
        }
      } else {
        const p = this.me;
        if (!p.dead) move(p, i, maps[w.map], STEP);
        this.history.push(i);
        if (this.history.length > 30) this.history.shift();
        if (
          this.frame++ % 2 === 0 &&
          this.link?.open &&
          this.link.dataChannel?.readyState === 'open' &&
          this.link.dataChannel.bufferedAmount < 5000
        )
          this.link.send(i);
      }
    }
  }
  end() {
    clearInterval(this.timer);
    this.mode = 'ended';
    const data = snapshot(this.world);
    for (const c of this.clients.values()) if (c.open) c.send(data);
    // Allow final reliable messages to drain before releasing the lobby ID.
    this.peer?.disconnect();
    this.timeout = setTimeout(() => this.close(), 1200);
    this.finish(this.world, this.me);
  }
}
