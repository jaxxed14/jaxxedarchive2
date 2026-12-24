// From checkers/index.html — parity checked by duel.test.mjs.
const isW = p => p < 'a';
const isK = p => p === 'K' || p === 'k';
const dark = i => ((i >> 3) + (i & 7)) % 2 === 1;
function initS() {
  const b = [];
  for (let i = 0; i < 64; i++) b.push(!dark(i) ? null : i < 24 ? 'm' : i >= 40 ? 'M' : null);
  return { b: b, t: 'w', q: 0 };
}
const DIRS = p => isK(p) ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : isW(p) ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
const on = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;
const crownRow = p => isW(p) ? 0 : 7;
function jumpsFrom(b, from, p) {
  const out = [];
  (function go(at, path, caps) {
    let more = false;
    if (!(path.length && !isK(p) && (at >> 3) === crownRow(p))) {       // just crowned: the turn is over
      for (const [dr, df] of DIRS(p)) {
        const r = (at >> 3) + dr * 2, f = (at & 7) + df * 2;
        if (!on(r, f)) continue;
        const mid = ((at >> 3) + dr) * 8 + (at & 7) + df, to = r * 8 + f, v = b[mid];
        if (!v || isW(v) === isW(p) || caps.includes(mid) || (b[to] && to !== from)) continue;
        more = true;
        go(to, path.concat(to), caps.concat(mid));
      }
    }
    if (!more && path.length) out.push({ f: from, t: at, path: path, caps: caps });
  })(from, [], []);
  return out;
}
function legal(s) {
  const w = s.t === 'w', jumps = [], steps = [];
  for (let i = 0; i < 64; i++) {
    const p = s.b[i];
    if (!p || isW(p) !== w) continue;
    jumps.push(...jumpsFrom(s.b, i, p));
    if (jumps.length) continue;
    for (const [dr, df] of DIRS(p)) {
      const r = (i >> 3) + dr, f = (i & 7) + df;
      if (on(r, f) && !s.b[r * 8 + f]) steps.push({ f: i, t: r * 8 + f, path: [r * 8 + f], caps: [] });
    }
  }
  return jumps.length ? jumps : steps;
}
function ap(s, m) {
  const b = s.b.slice(), p = b[m.f], crown = !isK(p) && (m.t >> 3) === crownRow(p);
  b[m.f] = null;
  for (const c of m.caps) b[c] = null;
  b[m.t] = crown ? (isW(p) ? 'K' : 'k') : p;
  return { b: b, t: s.t === 'w' ? 'b' : 'w', q: m.caps.length || !isK(p) ? 0 : s.q + 1 };
}
const enc = m => [m.f].concat(m.path).join('-');
export {initS,legal,ap,enc};
