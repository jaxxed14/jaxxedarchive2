import {
  DASH_CD,
  maps,
  paints,
  standings,
  clamp,
  WIDTH,
  HEIGHT,
  DURATION,
  RADIUS,
  maxHP,
  target,
} from './engine.mjs';
import { blue, red, circle, rect, player } from './art.mjs';
const white = '#f7f7ff',
  dark = '#100e28',
  touch = matchMedia('(any-pointer:coarse)').matches;
function label(c, text, x, y, size, color = white, align = 'center', bold = false) {
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.font = (bold ? 'italic 900 ' : '900 ') + size + 'px "Trebuchet MS", sans-serif';
  c.fillText(text, x, y);
}
function floor(map) {
  const img = document.createElement('canvas');
  img.width = WIDTH + 20;
  img.height = HEIGHT + 20;
  const c = img.getContext('2d');
  c.translate(10, 10);
  rect(c, 0, 0, WIDTH, HEIGHT, '#1b1937', map.tint, 30, 6);
  c.beginPath();
  for (let x = 60; x < WIDTH; x += 60) {
    c.moveTo(x, 0);
    c.lineTo(x, HEIGHT);
  }
  for (let y = 60; y < HEIGHT; y += 60) {
    c.moveTo(0, y);
    c.lineTo(WIDTH, y);
  }
  c.strokeStyle = '#ffffff0c';
  c.lineWidth = 1.5;
  c.stroke();
  for (let x = 60; x < WIDTH; x += 180)
    for (let y = 60; y < HEIGHT; y += 180) circle(c, x, y, 2, '#ffffff20');
  for (const [x, y, a, b] of map.blocks) {
    rect(c, x, y + 6, a, b, '#0d0b24', null, 19);
    rect(c, x, y, a, b, '#37305f', map.tint, 19, 3);
    rect(c, x + 4, y + 4, a - 8, b - 12, '#4b437e', null, 15);
    rect(c, x + 18, y + 6, a - 36, 3, '#aea2f154');
    for (const dx of [14, a - 14]) for (const dy of [17, b - 20]) circle(c, x + dx, y + dy, 3, '#322c55');
  }
  return img;
}
function health(c, p, color) {
  rect(c, -29, 35, 58, 8, '#090a20', null, 4);
  rect(c, -27, 37, (54 * p.hp) / maxHP(p), 4, color, null, 2);
}
function direction(c, w, p, width, height, scale) {
  const closest = w.players
    .filter((q) => q !== p && !q.dead)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (!closest) return;
  const x = (closest.x - p.x) * scale,
    y = (closest.y - p.y) * scale;
  if (Math.abs(x) < width / 2 - 8 && Math.abs(y) < height / 2 - 8) return;
  const t = Math.min((width / 2 - 32) / Math.abs(x), (height / 2 - 100) / Math.abs(y));
  c.save();
  c.translate(width / 2 + x * t, height / 2 + y * t);
  c.rotate(Math.atan2(y, x));
  c.fillStyle = red;
  c.beginPath();
  c.moveTo(10, 0);
  c.lineTo(-8, -9);
  c.lineTo(-5, 0);
  c.lineTo(-8, 9);
  c.fill();
  c.restore();
}
export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.fit();
  }
  fit() {
    this.w = innerWidth;
    this.h = innerHeight;
    const d = Math.min(2, devicePixelRatio);
    this.canvas.width = this.w * d;
    this.canvas.height = this.h * d;
    this.c.setTransform(d, 0, 0, d, 0, 0);
    this.scale = clamp(Math.min(this.w / 1120, this.h / 710), 0.59, 1.8);
  }
  draw(room, board) {
    const { world: w, me } = room;
    if (!me) return;
    const m = maps[w.map],
      c = this.c,
      W = this.w,
      H = this.h,
      s = this.scale,
      mid = W / 2;
    if (m !== this.map) {
      this.map = m;
      this.base = floor(m);
    }
    const lead = room.mode === 'client' ? Math.min(0.08, (performance.now() - room.received) / 1000) : 0;
    const time = Math.min(DURATION, w.time + lead);
    c.fillStyle = '#0e0c22';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(mid, H / 2);
    c.scale(s, s);
    c.translate(-me.x, -me.y);
    c.drawImage(this.base, -10, -10);
    const lock = target(w, me);
    for (const shot of w.shots) {
      const x = shot.x + shot.vx * lead,
        y = shot.y + shot.vy * lead,
        col = shot.owner === me.id ? blue : red;
      circle(c, x, y, 9, col, '#09091b', 2);
      circle(c, x - 2, y - 2, 3, '#ffffffab');
    }
    for (const p of [...w.players.filter((q) => q !== me), me]) {
      if (p.dead) continue;
      const local = p === me,
        col = local ? paints[p.color] : red;
      const x = p.x + (local ? 0 : p.vx * lead),
        y = p.y + (local ? 0 : p.vy * lead);
      c.save();
      c.translate(x, y);
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 185) {
        // Short, fading circles make the direction of a dodge easy to read.
        c.save();
        c.rotate(Math.atan2(p.vy, p.vx));
        for (let i = 3; i > 0; i--) {
          c.globalAlpha = (4 - i) * 0.11;
          circle(c, -i * Math.min(27, (speed - 180) / 6), 0, RADIUS - i * 3, col);
        }
        c.restore();
      }
      if (p.skim > 0.35) {
        c.globalAlpha = (p.skim - 0.35) / 0.3;
        circle(c, 0, 0, 32 + (0.65 - p.skim) * 95, null, '#dac4ff', 3);
        c.globalAlpha = 1;
      }
      if (local || p.shield) circle(c, 0, 0, 30, '#5fd4ff15', p.shield ? white : blue, 2.4);
      if (p === lock && !me.dead) {
        for (let n = 0; n < 4; n++) {
          c.beginPath();
          c.arc(0, 0, 33, (n * Math.PI) / 2 + 0.56, (n * Math.PI) / 2 + 1);
          c.lineWidth = 3;
          c.strokeStyle = red;
          c.stroke();
        }
      }
      player(c, 0, 0, RADIUS, p.aim, col, p.hit > 0.065, Math.max(0, (p.cd - 0.2) * 10) * (p.bot ? 0 : 1));
      health(c, p, local ? blue : red);
      const name = local ? 'YOU' : p.name;
      label(c, name, 0, -46, local ? 16 : 14, local ? blue : '#ffb4c1');
      c.restore();
    }
    for (const e of w.events) {
      const age = time - e.t;
      if (age < 0.4 && age >= 0) {
        c.globalAlpha = 1 - age / 0.4;
        circle(c, e.x, e.y, 21 + age * 110, null, e.id === me.id ? blue : red, 4);
        c.globalAlpha = 1;
      }
    }
    c.restore();
    if (!me.dead) direction(c, w, me, W, H, s);
    const left = Math.ceil(DURATION - time),
      seconds = String(left % 60).padStart(2, '0');
    const small = W < 620 || H < 510;
    const killX = W < 570 ? 10 : 108,
      killY = W < 570 ? 56 : 15;
    rect(c, killX, killY, small ? 88 : 116, small ? 32 : 42, dark, '#ffffff29', 21);
    label(
      c,
      me.k + (me.k === 1 ? ' KILL' : ' KILLS'),
      killX + (small ? 44 : 58),
      killY + (small ? 16 : 21),
      small ? 15 : 19,
      blue,
      'center',
      true,
    );
    rect(c, mid - 47, 15, 94, 42, dark, '#ffffff29', 21);
    label(c, Math.floor(left / 60) + ':' + seconds, mid, 36, 23, left <= 20 ? red : white, 'center', true);
    rect(c, mid - 66, 61, 132, 22, '#100e28dd', null, 11);
    label(
      c,
      room.practice
        ? 'PRACTICE · ' + (w.players.length - 1) + ' BOTS'
        : w.players.filter((p) => !p.bot).length + '/20 ONLINE',
      mid,
      72,
      12,
      '#d5cfee',
    );
    const death = w.events.find((e) => e.id === me.id);
    if (me.dead) {
      rect(c, mid - 133, H / 2 - 41, 266, 82, dark, '#ffffff29', 26);
      label(c, death ? 'Hit by ' + death.killer : 'Knocked out', mid, H / 2 - 15, 17);
      label(c, 'Back in ' + Math.ceil(me.dead), mid, H / 2 + 15, 20, blue);
    } else if (w.events.some((e) => e.by === me.id))
      label(c, '+1 KILL', mid, H / 2 - 86, 25, blue, 'center', true);
    if (!me.dead) {
      const ready = me.dashCD <= 0;
      const skim = me.skim > 0 && ready;
      const labelText = skim
        ? 'SKIM  ·  DASH READY'
        : ready
          ? 'DASH READY'
          : 'DASH  ' + me.dashCD.toFixed(1) + 's';
      const color = skim ? '#d5baff' : ready ? blue : '#c4bbdf';
      const y = H - (touch ? (W < 430 ? 169 : 30) : 82);
      const width = skim ? 158 : 112;
      rect(c, mid - width / 2, y - 15, width, 30, dark, color, 15);
      label(c, labelText, mid, y, 12, color, 'center', true);
      if (!ready) rect(c, mid - 35, y + 9, 70 * (1 - me.dashCD / DASH_CD), 2, blue);
    }
    if (!touch) {
      const size = small ? 12 : 15;
      const hint = small
        ? 'Arrows move   ·   Space fires   ·   Shift dashes'
        : 'WASD or arrows to move     •     Hold Space to shoot     •     Shift to dash';
      const width = Math.min(W - 22, small ? 315 : 578);
      rect(c, mid - width / 2, H - 60, width, 40, dark, '#ffffff29', 20);
      label(c, hint, mid, H - 40, size);
    }
    if (board) {
      const order = standings(w),
        row = Math.min(23, (H - 65) / order.length),
        top = (H - row * order.length - 44) / 2;
      rect(c, mid - 155, top, 310, row * order.length + 44, '#0b091df7', '#ffffff44', 26);
      label(c, 'STANDINGS                      K    /    D', mid, top + 21, 18, blue, 'center', true);
      order.forEach((p, i) => {
        const y = top + 44 + i * row,
          col = p === me ? blue : white;
        label(c, i + 1 + '. ' + p.name, mid - 130, y, 14, col, 'left');
        label(c, p.k + ' / ' + p.d, mid + 130, y, 14, col, 'right');
      });
    }
  }
}
