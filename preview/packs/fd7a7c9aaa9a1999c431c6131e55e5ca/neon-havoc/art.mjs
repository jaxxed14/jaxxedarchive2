export const blue = '#54daff',
  red = '#ff708a';
const ink = '#0b0b2a';
export function circle(c, x, y, r, fill, outline, size = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (outline) {
    c.strokeStyle = outline;
    c.lineWidth = size;
    c.stroke();
  }
}
export function rect(c, x, y, w, h, fill, outline, r = 6, size = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.lineWidth = size;
    c.strokeStyle = outline;
    c.stroke();
  }
}
// The same round hull and cannon on the cover and in the arena.
export function player(c, x, y, r, angle, color, flash = false, recoil = 0) {
  c.save();
  c.translate(x, y);
  c.scale(r / 50, r / 50);
  const rival = color === red;
  const shade = rival ? '#c33563' : '#3668de';
  const edge = rival ? '#ffadc7' : '#bcf7ff';
  circle(c, 0, 6, 51, '#05061b77');
  c.save();
  c.rotate(angle);
  c.translate(-recoil * 6, 0);
  rect(c, 29, -16, 54, 32, '#716da4', ink, 5, 6);
  rect(c, 43, -12, 32, 15, '#cacaf5', null, 1);
  rect(c, 45, -12, 28, 5, '#fff', null, 1);
  rect(c, 72, -19, 13, 38, shade, ink, 4, 5);
  rect(c, 75, -15, 7, 21, color, null, 2);
  c.restore();
  circle(c, 0, 0, 50, shade, ink, 6);
  circle(c, 0, -4, 46, flash ? '#fff' : color);
  c.beginPath();
  c.arc(0, -2, 42, 3.65, 5.45);
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.strokeStyle = edge;
  c.stroke();
  circle(c, -30, -19, 4, '#ffffffcc');
  c.translate(Math.cos(angle) * 10, Math.sin(angle) * 10);
  for (const dx of [-12, 12]) {
    rect(c, dx - 5, -12, 10, 23, ink, null, 5);
    circle(c, dx + 1, -7, 2, '#ffffffed');
  }
  c.restore();
}
function star(c, x, y, r, col) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    c.lineTo(0, -r);
    c.lineTo(r * 0.23, -r * 0.23);
    c.rotate(Math.PI / 2);
  }
  c.fillStyle = col;
  c.fill();
  c.restore();
}
export function poster(canvas) {
  canvas.width = 1800;
  canvas.height = 1530;
  const c = canvas.getContext('2d');
  c.scale(1.8, 1.8);
  const glow = c.createRadialGradient(520, 410, 20, 520, 410, 490);
  glow.addColorStop(0, '#a97aff');
  glow.addColorStop(0.6, '#5120c5');
  glow.addColorStop(1, '#35199000');
  c.fillStyle = glow;
  c.fillRect(0, 0, 1000, 850);
  for (const r of [270, 300, 325]) circle(c, 520, 410, r, null, '#c1a9ff77', r === 300 ? 4 : 1.6);
  c.save();
  c.translate(510, 414);
  c.rotate(-0.41);
  for (const y of [-178, -109, 30, 115, 145]) {
    const x = y === 30 ? 130 : 40;
    const color = y === 145 ? '#8dceff' : '#ac80ff99';
    const length = 290 + (((y + 180) * 17) % 180);
    rect(c, x, y, length, 10, color, null, 5);
    circle(c, x + length + 20, y + 5, 5, color);
  }
  c.restore();
  for (const [x, y, r] of [
    [221, 260, 24],
    [754, 535, 29],
    [888, 391, 12],
    [575, 154, 15],
    [349, 660, 14],
    [137, 489, 12],
    [392, 152, 8],
    [620, 706, 10],
    [299, 585, 8],
    [814, 288, 7],
  ])
    star(c, x, y, r, '#ebdfff');
  for (const [x, y, r] of [
    [812, 201, 58],
    [491, 675, 44],
  ])
    player(c, x, y, r, x > 600 ? 2.45 : -1.1, red);
  player(c, 543, 392, 183, 2.72, blue);
  const x = 205,
    y = 544;
  for (const [dx, dy, r] of [
    [0, -50, 6],
    [-36, -30, 5],
    [43, 26, 8],
    [7, 57, 5],
  ])
    circle(c, x + dx, y + dy, r, '#b2f8ff');
  circle(c, x, y, 36, blue, ink, 6);
  circle(c, x - 5, y - 6, 23, '#d6fbff');
}
