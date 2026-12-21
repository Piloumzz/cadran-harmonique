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
  const full = !miss.length && !extra.length, shape = !full || valid !== 'inv' || shapeOK(G, rh, lh);
  return { ok: full && shape && !stale.length, full, shape, miss, extra, stale, played: G };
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
export const tolOf = bpm => Math.max(0.06, Math.min(0.12, 60 / bpm * 0.12));
// dur(k, n) : durée en secondes de n croches à partir de la croche k. scope : 'full' ou 'first' (premier temps seulement).
export function expected(it, steps, o, { hands, valid, scope, dur, t0 }) {
  const key = keyOf(valid), out = [], add = (hand, list) => {
    const hs = list.filter(([k, ns]) => ns.length && (scope !== 'first' || k === list[0][0]));
    hs.forEach(([k, ns], i) => {
      const t = t0 + dur(0, k), near = [hs[i - 1], hs[i + 1]].filter(Boolean).map(h => Math.abs(t0 + dur(0, h[0]) - t));
      const win = Math.max(0.06, Math.min(0.22, ...near.filter(x => x > 0).map(x => x / 2)));
      out.push({ t, k, hand, win, need: new Set(ns.map(key)), got: new Set(), last: 0, done: false });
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
  c.got.add(x); c.last = Math.max(c.last, t);
  if (c.got.size < c.need.size) return {};
  c.done = true; return { ev: c, off: c.last - c.t };
}
export const grade = (off, tol) => Math.abs(off) <= tol ? 'on' : off < 0 ? 'early' : 'late';
export const beatName = k => (Math.floor(k / 2) + 1) + (k % 2 ? 'et' : '');
