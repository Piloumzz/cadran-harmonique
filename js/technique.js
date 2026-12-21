// Gammes et arpèges : notes et doigtés usuels, calculés pour les 12 tonalités et tous les modes à 7 notes. Sans DOM.
import { MODES, SPT, accOf, mod12 } from './theory.js';

const isB = m => [1, 3, 6, 8, 10].includes(mod12(m));
export const HARM = [0, 2, 3, 5, 7, 8, 11];
export const EXOS = { scale: 'Gamme du mode', harm: 'Gamme mineure harmonique', arp: 'Arpège de tonique' };

// Chaque octave alterne un groupe de 3 et un groupe de 4 doigts. On cherche où passe le pouce :
// jamais sur une noire ; tonique blanche : pouce sur la tonique ; tonique noire : pouce à côté d'une noire.
export function thumbs(pcs, lh) {
  let best = null;
  for (let i = 0; i < 7; i++) {
    const th = [i, (i + 3) % 7]; let c = 0;
    for (const x of th) { if (isB(pcs[x])) c += 10; if (isB(pcs[0]) && !isB(pcs[(x + (lh ? 1 : 6)) % 7])) c += 1; }
    if (!isB(pcs[0])) { if (!th.includes(0)) c += 5; else if (i !== (lh ? 4 : 0)) c += 1; }
    if (!best || c < best.c) best = { c, th };
  }
  return best.th;
}
export function scaleFingers(pcs, lh, n) {
  const th = thumbs(pcs, lh), dist = (i, s) => { let d = 0; while (!th.includes(((i + s * d) % 7 + 7) % 7)) d++; return d; };
  const f = [...Array(n)].map((_, i) => dist(i, lh ? 1 : -1) + 1);
  if (lh) { if (f[0] === 1) f[0] = dist(1, 1) + 2; }
  else { if (f[n - 1] === 1) f[n - 1] = f[n - 2] + 1; if (f[0] === 4 && f[1] === 1) f[0] = 2; }
  return f;
}
export function arpFingers(pcs, lh, n) {
  const [r, t, q] = pcs.map(isB), cyc = a => [...Array(n)].map((_, i) => a[i % 3]);
  if (!r || (t && q)) { const f = cyc(lh ? [1, t && !r ? 3 : 4, 2] : [1, 2, 3]); if (lh) f[0] = 5; else f[n - 1] = 5; return f; }
  if (!t) { const f = cyc(lh ? [2, 1, 4] : [4, 1, 2]); if (!lh) f[0] = 2; return f; }
  return cyc(lh ? [3, 2, 1] : [2, 3, 1]);
}

// Montée puis descente. Renvoie { steps: [{ rh, lh, rf, lf }], sp } ; main gauche une octave plus bas.
export function buildRun({ exo, mode, ton, oct, hands }) {
  const iv = exo === 'harm' ? HARM : MODES[mode].iv, pcs = iv.map(x => mod12(ton.pc + x)), sp = new Map();
  pcs.forEach((pc, i) => { const l = (ton.l + i) % 7; sp.set(pc, { l, a: accOf(l, pc) }); });
  const deg = exo === 'arp' ? [0, 2, 4] : [0, 1, 2, 3, 4, 5, 6], base = 60 + ton.pc, up = [];
  for (let o = 0; o < oct; o++) for (const d of deg) up.push(base + 12 * o + iv[d]);
  up.push(base + 12 * oct);
  const fg = lh => (exo === 'arp' ? arpFingers(deg.map(d => pcs[d]), lh, up.length) : scaleFingers(pcs, lh, up.length)), rf = fg(false), lf = fg(true);
  const one = i => ({ rh: hands === 'lh' ? null : up[i], lh: hands === 'rh' ? null : up[i] - 12, rf: rf[i], lf: lf[i] });
  const idx = [...up.keys()];
  return { steps: [...idx, ...idx.slice(0, -1).reverse()].map(one), sp, top: up.length - 1 };
}

// Armure du mode : lettres altérées dans l'ordre d'écriture, ou null si elle ne s'écrit pas simplement.
export function signature(mode, ton) {
  const iv = MODES[mode === 'melmin' ? 'minor' : mode].iv, al = iv.map((x, i) => { const l = (ton.l + i) % 7; return { l, a: accOf(l, mod12(ton.pc + x)) }; }).filter(x => x.a);
  if (!al.length) return { a: 0, ls: [] };
  const a = al[0].a, order = a > 0 ? [3, 0, 4, 1, 5, 2, 6] : [6, 2, 5, 1, 4, 0, 3];
  if (Math.abs(a) > 1 || al.some(x => x.a !== a)) return null;
  const ls = order.slice(0, al.length);
  return ls.every(l => al.some(x => x.l === l)) ? { a, ls } : null;
}
// Position sur la portée : 7 × octave + lettre (do4 = 28), avec l'altération.
export function staffPos(m, sp, mode) {
  const t = sp && sp.get(mod12(m)), [l, a] = t ? [t.l, t.a] : SPT[MODES[mode].sp][mod12(m)];
  return { d: (Math.floor((m - a) / 12) - 1) * 7 + l, a };
}
