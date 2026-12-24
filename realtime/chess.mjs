// From chess/index.html — parity checked by duel.test.mjs.
const isW = p => p < 'a';
function initS() {
  const b = [];
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'.split('').forEach(ch => {
    if (ch === '/') return;
    if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(null); else b.push(ch);
  });
  return { b: b, t: 'w', c: 'KQkq', ep: -1 };
}
const N8 = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const K8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], OR = [[-1, 0], [1, 0], [0, -1], [0, 1]];
function att(b, sq, by) {
  const r = sq >> 3, f = sq & 7, w = by === 'w', U = c => w ? c.toUpperCase() : c;
  const at = (rr, ff) => (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) ? b[rr * 8 + ff] : null;
  const pr = w ? r + 1 : r - 1;
  if (at(pr, f - 1) === U('p') || at(pr, f + 1) === U('p')) return true;
  for (const [a, c] of N8) if (at(r + a, f + c) === U('n')) return true;
  for (const [a, c] of K8) if (at(r + a, f + c) === U('k')) return true;
  for (const [ds, t1] of [[DG, 'b'], [OR, 'r']]) for (const [a, c] of ds) {
    let rr = r + a, ff = f + c;
    while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
      const p = b[rr * 8 + ff];
      if (p) { if (p === U(t1) || p === U('q')) return true; break; }
      rr += a; ff += c;
    }
  }
  return false;
}
function pseudo(s) {
  const b = s.b, w = s.t === 'w', ms = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || isW(p) !== w) continue;
    const l = p.toLowerCase(), r = i >> 3, f = i & 7;
    const add = (to, pr) => ms.push({ f: i, t: to, pr: pr });
    if (l === 'p') {
      const d = w ? -1 : 1, st = w ? 6 : 1, pm = w ? 0 : 7, r1 = r + d;
      const push = to => { if ((to >> 3) === pm) 'qrbn'.split('').forEach(c => add(to, c)); else add(to); };
      if (!b[r1 * 8 + f]) { push(r1 * 8 + f); if (r === st && !b[(r + 2 * d) * 8 + f]) add((r + 2 * d) * 8 + f); }
      for (const df of [-1, 1]) {
        const ff = f + df; if (ff < 0 || ff > 7) continue;
        const to = r1 * 8 + ff;
        if ((b[to] && isW(b[to]) !== w) || to === s.ep) push(to);
      }
    } else if (l === 'n' || l === 'k') {
      for (const [a, c] of (l === 'n' ? N8 : K8)) {
        const rr = r + a, ff = f + c; if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
        const to = rr * 8 + ff; if (!b[to] || isW(b[to]) !== w) add(to);
      }
      if (l === 'k') {
        const o = w ? 'b' : 'w', base = w ? 60 : 4, Kc = w ? 'K' : 'k', Qc = w ? 'Q' : 'q', Rc = w ? 'R' : 'r';
        if (i === base && !att(b, base, o)) {
          if (s.c.includes(Kc) && !b[base + 1] && !b[base + 2] && b[base + 3] === Rc && !att(b, base + 1, o) && !att(b, base + 2, o)) add(base + 2);
          if (s.c.includes(Qc) && !b[base - 1] && !b[base - 2] && !b[base - 3] && b[base - 4] === Rc && !att(b, base - 1, o) && !att(b, base - 2, o)) add(base - 2);
        }
      }
    } else {
      for (const [a, c] of (l === 'b' ? DG : l === 'r' ? OR : DG.concat(OR))) {
        let rr = r + a, ff = f + c;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
          const to = rr * 8 + ff;
          if (!b[to]) add(to); else { if (isW(b[to]) !== w) add(to); break; }
          rr += a; ff += c;
        }
      }
    }
  }
  return ms;
}
const RM = { 60: 'KQ', 4: 'kq', 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };
function ap(s, m) {
  const b = s.b.slice(), p = b[m.f], w = isW(p), l = p.toLowerCase();
  let c = s.c, ep = -1;
  if (l === 'p' && m.t === s.ep && (m.f & 7) !== (m.t & 7)) b[m.t + (w ? 8 : -8)] = null;
  b[m.t] = m.pr ? (w ? m.pr.toUpperCase() : m.pr) : p; b[m.f] = null;
  if (l === 'p' && Math.abs(m.t - m.f) === 16) ep = (m.f + m.t) / 2;
  if (l === 'k' && Math.abs(m.t - m.f) === 2) {
    if (m.t > m.f) { b[m.f + 1] = b[m.f + 3]; b[m.f + 3] = null; } else { b[m.f - 1] = b[m.f - 4]; b[m.f - 4] = null; }
  }
  for (const q of [m.f, m.t]) if (RM[q]) c = c.split('').filter(x => !RM[q].includes(x)).join('');
  return { b: b, t: s.t === 'w' ? 'b' : 'w', c: c, ep: ep };
}
function okm(s, m) { const n = ap(s, m); return !att(n.b, n.b.indexOf(s.t === 'w' ? 'K' : 'k'), n.t); }
const legal = s => pseudo(s).filter(m => okm(s, m));
const inChk = s => att(s.b, s.b.indexOf(s.t === 'w' ? 'K' : 'k'), s.t === 'w' ? 'b' : 'w');
const enc = m => m.f + '-' + m.t + (m.pr || '');
export {initS,legal,ap,enc};
