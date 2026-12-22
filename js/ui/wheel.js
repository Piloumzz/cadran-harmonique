// Dessin du cadran.
import { COL } from '../theory.js';
import { $, esc, S, G, nmc, defChord } from './state.js';
import { view, showN, showR } from './round.js';

// ---------- rendu : cadran ----------
const RO = 152, RI = 84;
const P2 = (d, inn) => { const a = (-90 + (d - 1) * 360 / 7) * Math.PI / 180, r = inn ? RI : RO; return [200 + r * Math.cos(a), 200 + r * Math.sin(a)]; };
const posC = c => P2(c.d, c.f === 'X');
export function drawRing() {
  let s = `<circle cx="200" cy="200" r="${RO}" fill="none" stroke="#2a313c" stroke-width="2"/><circle cx="200" cy="200" r="${RI}" fill="none" stroke="#3a2f4d" stroke-width="1.5" stroke-dasharray="3 6"/>`;
  for (let i = 0; i < 60; i++) {
    const a = i * 6 * Math.PI / 180, big = i % 5 === 0, r2 = big ? 170 : 163;
    s += `<line x1="${200 + 156 * Math.sin(a)}" y1="${200 - 156 * Math.cos(a)}" x2="${200 + r2 * Math.sin(a)}" y2="${200 - r2 * Math.cos(a)}" stroke="#2a313c" stroke-width="${big ? 2 : 1}"/>`;
  }
  $('ring').innerHTML = s;
}
function nodeSVG(c, inn, on, u, names) {
  const [x, y] = P2(c.d, inn), k = COL[c.f], r = inn ? 26 : 34, big = names ? nmc(c) : c.rom, small = names ? c.rom : '', L = big.length;
  const fs = (inn ? 0.82 : 1) * (L <= 3 ? 17 : L <= 5 ? 15 : L <= 7 ? 12.5 : 11);
  return `<g class="node" data-d="${c.d}" data-in="${inn ? 1 : 0}" tabindex="0" role="button" aria-label="${esc(big)} ${esc(small)}">` +
    (on ? `<circle cx="${x}" cy="${y}" r="${r + 8}" fill="${k}" opacity=".6" filter="url(#gl)"/>` : '') +
    `<circle class="b" cx="${x}" cy="${y}" r="${r}" fill="${on ? k : u ? k + '26' : '#0d1117'}" stroke="${k}" stroke-width="${on ? 0 : u ? 2 : 1}" opacity="${u ? 1 : 0.45}"/>` +
    `<text x="${x}" y="${y + (small ? 1 : 5)}" text-anchor="middle" font-family="Sora, Inter, sans-serif" font-weight="700" font-size="${fs}" fill="${on ? '#07110d' : u ? '#f4f7fb' : k}" opacity="${u ? 1 : 0.6}">${esc(big)}</text>` +
    (small ? `<text x="${x}" y="${y + (inn ? 13 : 16)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${inn ? 9.5 : 11}" fill="${on ? '#07110d' : k}" opacity="${u ? 0.95 : 0.55}">${esc(small)}</text>` : '') + '</g>';
}
function wctx() {
  if (S.play === 'ear') return { L: G.EAR, cur: S.ear.pos ? S.ear.Q[S.ear.pos - 1] : null, lines: false, names: S.ear.ans, all: S.earPool !== 'adapt' };
  if (!showR()) return { L: [], cur: null, lines: false, names: false, all: true };
  if (S.play === 'tech') return { L: [], cur: defChord(1), lines: false, names: true, all: true };
  if (S.play === 'harmo') return { L: [], cur: S.hans[S.idx] ? G.HV[S.idx] : null, lines: false, names: true, all: true };
  return { L: G.R, cur: view(), lines: true, names: showN(), all: false };
}
export function drawWheel() {
  const x = wctx(), v = x.cur, L = x.L, n = L.length, key = c => c.d + (c.f === 'X' ? 'i' : 'o'), used = new Set(L.map(key));
  let Ls = '';
  if (x.lines) {
    const segs = []; for (let i = 0; i < n - 1; i++) segs.push([i, i + 1]); if (S.loop && n > 2) segs.push([n - 1, 0]);
    for (const [i, j] of segs) {
      if (key(L[i]) === key(L[j])) continue;
      const [a, b] = [posC(L[i]), posC(L[j])], k = COL[L[j].f];
      const cur = !S.pv && j === S.idx && i === (S.idx - 1 + n) % n, done = !S.pv && j < S.idx && j > i;
      Ls += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${cur || done ? k : '#3a4553'}" stroke-width="${cur ? 4 : done ? 3 : 2}" opacity="${cur ? 1 : done ? 0.55 : 0.8}" stroke-dasharray="${cur || done ? '' : '4 6'}" stroke-linecap="round"/>`;
    }
  }
  $('lines').innerHTML = Ls;
  let N = '';
  for (let d = 1; d <= 7; d++) {
    const on = !!v && v.d === d && v.f !== 'X', c = on ? v : L.find(q => q.d === d && q.f !== 'X') || defChord(d);
    N += nodeSVG(c, false, on, x.all || on || used.has(d + 'o'), x.names);
  }
  for (let d = 1; d <= 7; d++) {
    const on = !!v && v.d === d && v.f === 'X', c = on ? v : L.find(q => q.d === d && q.f === 'X');
    if (c) N += nodeSVG(c, true, on, true, x.names);
  }
  $('nodes').innerHTML = N;
  const h = $('hand');
  if (!v) { h.style.opacity = 0; return; }
  const target = (v.d - 1) * 360 / 7, cur = ((G.hang % 360) + 360) % 360;
  G.hang += ((target - cur) % 360 + 540) % 360 - 180;
  h.style.opacity = 1; h.style.transform = `rotate(${G.hang}deg)`;
  const y2 = v.f === 'X' ? 200 - (RI - 28) : 200 - (RO - 36);
  h.querySelectorAll('line').forEach(l => { l.setAttribute('stroke', COL[v.f]); l.setAttribute('y2', y2); });
}
