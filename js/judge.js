// Validation de ce qui est joué : accord (mode Jouer) et événements rythmiques (mode En rythme). Sans DOM.
import { mod12 } from './theory.js';
import { lhHits, rhHits } from './voicing.js';

export const partOf = (it, hands) => ({ rh: hands === 'lh' ? [] : it.rh, lh: hands === 'rh' ? [] : it.lh });
const keyOf = valid => valid === 'exact' ? m => m : mod12;
// Une main gauche plus large qu'une octave (stride) ne se tient pas : ses notes comptent dès qu'elles ont été touchées.
export const isBroken = lh => lh.length > 1 && lh[lh.length - 1] - lh[0] > 12;

// H : touches tenues ; hits : touches frappées depuis le début de l'accord ; carry : touches gardées de l'accord précédent.
// valid : 'notes' (n'importe quel renversement), 'inv' (bon renversement, octave libre), 'exact' (touches affichées).
export function judge(it, H, { valid = 'notes', hands = 'both', hits = new Set(), carry = new Set() } = {}) {
  const { rh, lh } = partOf(it, hands), key = keyOf(valid), exp = [...lh, ...rh], need = new Set(exp.map(key));
  const stale = [...H].filter(m => carry.has(m) && !need.has(key(m))), live = [...H].filter(m => !stale.includes(m));
  const lk = new Set(lh.map(key)), add = isBroken(lh) ? [...hits].filter(m => !H.has(m) && lk.has(key(m))) : [];
  const G = [...live, ...add].sort((a, b) => a - b), got = new Set(G.map(key));
  const miss = [...need].filter(x => !got.has(x)), extra = [...got].filter(x => !need.has(x));
  const full = !miss.length && !extra.length, two = !full || !rh.length || !lh.length || bothHands(G, rh, lh, it.hold), shape = !full || !two || valid !== 'inv' || shapeOK(G, rh, lh);
  return { ok: full && two && shape && !stale.length, full, two, shape, miss, extra, stale, played: G };
}
// Deux mains : la basse (ou l'accord de gauche) et la main droite doivent être jouées, chacune avec ses propres touches.
function bothHands(G, rh, lh, mel) {
  if (G.length < 2) return false;
  const has = (list, need) => { const s = new Set(list.map(mod12)); return need.every(m => s.has(mod12(m))); };
  return mel ? mod12(G[G.length - 1]) === mod12(rh[0]) && has(G.slice(0, -1), lh) : mod12(G[0]) === mod12(lh[0]) && has(G.slice(1), rh);
}
function shapeOK(G, rh, lh) {
  if (G.length < rh.length + (lh.length ? 1 : 0)) return false;
  const top = rh.length ? G.slice(-rh.length) : [], low = rh.length ? G.slice(0, -rh.length) : G;
  if (rh.length) { const k = top[0] - rh[0]; if (k % 12 || top.some((m, i) => m - rh[i] !== k)) return false; }
  if (!lh.length) return !low.length;
  const a = new Set(low.map(mod12)), b = new Set(lh.map(mod12));
  return low.length > 0 && mod12(low[0]) === mod12(lh[0]) && a.size === b.size && [...a].every(x => b.has(x));
}

// Notes communes entre deux accords : combien le joueur en a-t-il gardé enfoncées ?
export function legato(prevPlayed, it, carry, o) {
  const { rh, lh } = partOf(it, o.hands), key = keyOf(o.valid), need = new Set([...lh, ...rh].map(key));
  const common = prevPlayed.filter(m => need.has(key(m)));
  return { common: common.length, kept: common.filter(m => carry.has(m)).length };
}

// ---------- rythme ----------
// Marge « à temps », en secondes. Normale : ± 69 ms à 70 BPM, ± 40 ms à 120 BPM.
export const TIGHT = { easy: [0.12, 0.06, 0.12], norm: [0.08, 0.035, 0.07], hard: [0.05, 0.025, 0.045] };
export const tolOf = (bpm, how = 'norm') => { const [f, lo, hi] = TIGHT[how] || TIGHT.norm; return Math.max(lo, Math.min(hi, 60 / bpm * f)); };
// Décalage moyen (presser ou traîner) et dispersion (régularité), en millisecondes. Ce sont deux défauts différents.
export function spread(offs) {
  if (offs.length < 4) return null;
  const m = offs.reduce((a, b) => a + b, 0) / offs.length;
  return { mean: Math.round(m), sd: Math.round(Math.sqrt(offs.reduce((s, x) => s + (x - m) ** 2, 0) / offs.length)) };
}
// Calibrage : écart médian entre les clics et les touches. Les premières frappes servent à s'installer.
export function calibrate(clicks, taps, skip = 4) {
  const off = []; clicks.forEach((c, i) => { if (i < skip) return; const near = taps.map(t => (t - c) * 1000).filter(x => Math.abs(x) <= 300).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (near !== undefined) off.push(near); });
  if (off.length < 8) return { ok: false, n: off.length };
  const med = a => { const s = [...a].sort((x, y) => x - y), k = s.length; return (s[(k - 1) >> 1] + s[k >> 1]) / 2; }, lat = med(off), mad = med(off.map(x => Math.abs(x - lat)));
  return { ok: mad <= 35, n: off.length, lat: Math.round(lat), mad: Math.round(mad) };
}
// Métronome. bt : temps joués depuis le départ ; bar : temps par mesure ; pat : 'all', 'back' (2 et 4), 'one' ; gap : silences de plus en plus longs.
const GAPS = [2, -1, 2, -2, 2, -4];
export const isSilent = (bt, bar, gap) => { if (!gap) return false; let b = Math.floor(bt / bar) % 13; for (const g of GAPS) { if (b < Math.abs(g)) return g < 0; b -= Math.abs(g); } return false; };
export function clickAt(bt, bar, pat, gap) {
  if (isSilent(bt, bar, gap)) return null;
  const b = bt % bar;
  if (pat === 'back') return bar === 3 ? (b ? { acc: false } : null) : b % 2 ? { acc: false } : null;
  return pat === 'one' && b ? null : { acc: b === 0 };
}
// dur(k, n) : durée en secondes de n croches à partir de la croche k. scope : 'full' ou 'first' (premier temps seulement).
export function expected(it, steps, o, { hands, valid, scope, dur, t0 }) {
  const key = keyOf(valid), out = [], add = (hand, list) => {
    const hs = list.filter(([k, ns]) => ns.length && (scope !== 'first' || k === list[0][0]));
    hs.forEach(([k, ns], i) => {
      const t = t0 + dur(0, k), near = [hs[i - 1], hs[i + 1]].filter(Boolean).map(h => Math.abs(t0 + dur(0, h[0]) - t));
      const win = Math.max(0.06, Math.min(0.22, ...near.filter(x => x > 0).map(x => x / 2)));
      out.push({ t, k, hand, win, need: new Set(ns.map(key)), got: new Set(), ts: [], done: false });
    });
  };
  if (hands !== 'lh') add('rh', rhHits(it, steps, o));
  if (hands !== 'rh') add('lh', lhHits(it, steps, o));
  return out;
}
// Rattache une note jouée à l'événement attendu le plus proche. Renvoie { ev, off } si l'événement est complet, { extra: true } si la note n'a rien à faire là.
export function matchHit(EV, m, t, valid) {
  const x = keyOf(valid)(m), near = EV.filter(e => Math.abs(t - e.t) <= e.win && e.need.has(x));
  const c = near.filter(e => !e.done && !e.got.has(x)).sort((a, b) => {
    const d = Math.abs(t - a.t) - Math.abs(t - b.t);
    return Math.abs(d) > 0.002 ? d : (a.hand === (m < 57 ? 'lh' : 'rh') ? -1 : 1);
  })[0];
  if (!c) return { extra: !near.length };
  c.got.add(x); c.ts.push(t);
  if (c.got.size < c.need.size) return {};
  // Moment de l'accord : la moyenne de ses notes, pas la dernière arrivée.
  c.done = true; return { ev: c, off: c.ts.reduce((a, b) => a + b, 0) / c.ts.length - c.t };
}
export const grade = (off, tol) => Math.abs(off) <= tol ? 'on' : off < 0 ? 'early' : 'late';
export const beatName = k => (Math.floor(k / 2) + 1) + (k % 2 ? 'et' : '');
