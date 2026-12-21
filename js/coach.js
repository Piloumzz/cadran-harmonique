// Suivi et entraînement : statistiques récentes, tirage pondéré, paliers de tempo, analyse du toucher, séance guidée. Sans DOM.
import { MODES, Q } from './theory.js';

const DAY = 864e5;
export const HIST = 20;          // nombre de réponses récentes gardées par case
export const MAX_MS = 30000;     // au-delà, c'est une pause, pas un temps de réaction

// s : { n, ok, ms, k, d, h } ; h = dernières réponses (1 = réussi du premier coup), k = nombre de temps mesurés
export function addStat(s, ok, ms, now) {
  const o = s ? { ...s } : { n: 0, ok: 0, ms: 0, k: 0 };
  if (o.k === undefined) o.k = o.ok;
  o.n++; if (ok) o.ok++;
  if (ok && ms > 0 && ms <= MAX_MS) { o.ms += ms; o.k++; }
  o.h = [...(o.h || []), ok ? 1 : 0].slice(-HIST);
  o.d = now;
  return o;
}
export const rate = s => !s || !s.n ? null : s.h && s.h.length ? s.h.reduce((a, b) => a + b, 0) / s.h.length : s.ok / s.n;
export function avgMs(s) { const k = s ? s.k ?? s.ok : 0; return k && s.ms ? s.ms / k : null; }
// Plus le poids est grand, plus la case a besoin d'être revue : erreurs récentes, lenteur, ancienneté.
export function weight(s, now) {
  const r = rate(s);
  if (r === null) return 3;
  return 1 + (1 - r) * 6 + Math.min(3, (avgMs(s) ?? 2000) / 2000) + Math.min(2, Math.max(0, now - (s.d || now)) / DAY / 7);
}
export function pickWeighted(w, rnd = Math.random) {
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { if (w[i] <= 0) continue; r -= w[i]; if (r <= 0) return i; }
  return w.reduce((b, x, i) => x > w[b] ? i : b, 0);
}

// ---------- jours ----------
export function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function addDay(days, key, ok) { const o = days[key] || { n: 0, ok: 0 }; return { ...days, [key]: { ...o, n: o.n + 1, ok: o.ok + (ok ? 1 : 0) } }; }
export function lastDays(days, n, today) {
  return [...Array(n)].map((_, i) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1 - i)), k = dayKey(d); return { k, d, n: days[k]?.n || 0, ok: days[k]?.ok || 0 }; });
}

// ---------- paliers de tempo ----------
export const CLEAN = 3, STEP = 4;
export function isClean(t) { const n = t.on + t.late + t.early + t.miss; return n > 0 && t.miss === 0 && t.on / n >= 0.9 && (t.x || 0) <= n * 0.1; }
// l : { good, bad } ; +4 BPM après trois tours propres d'affilée, -4 après deux tours de suite sous 60 %.
export function ladder(l, bpm, t) {
  const n = t.on + t.late + t.early + t.miss;
  if (!n) return { good: l.good, bad: l.bad, bpm };
  if (isClean(t)) return l.good + 1 >= CLEAN ? { good: 0, bad: 0, bpm: Math.min(180, bpm + STEP) } : { good: l.good + 1, bad: 0, bpm };
  if (t.on / n < 0.6) return l.bad + 1 >= 2 ? { good: 0, bad: 0, bpm: Math.max(40, bpm - STEP) } : { good: 0, bad: l.bad + 1, bpm };
  return { good: 0, bad: 0, bpm };
}

// ---------- toucher ----------
// notes : [{ m, t (s), v (0-127), hand }]. Les seuils sont des repères de travail, pas une norme.
export function touch(notes) {
  const out = [], rh = notes.filter(x => x.hand === 'rh').sort((a, b) => a.m - b.m), lh = notes.filter(x => x.hand === 'lh');
  const avg = a => a.reduce((s, x) => s + x.v, 0) / a.length;
  if (notes.length > 1) {
    const ts = notes.map(x => x.t), sp = Math.round((Math.max(...ts) - Math.min(...ts)) * 1000);
    if (sp <= 400) out.push(sp <= 40 ? `attaque groupée (${sp} ms)` : sp <= 90 ? `attaque un peu décalée (${sp} ms)` : `attaque étalée (${sp} ms) : pose tous les doigts ensemble`);
  }
  if (rh.length && lh.length && avg(lh) > avg(rh) + 10) out.push('main gauche trop forte');
  if (rh.length >= 3) {
    const top = rh[rh.length - 1].v, rest = rh.slice(0, -1), m = avg(rest), vs = rest.map(x => x.v);
    if (top < m - 6) out.push('fais ressortir la note du haut');
    if (Math.max(...vs) - Math.min(...vs) > 30) out.push('notes intérieures inégales');
  }
  return out;
}
export function regularity(times) {
  if (times.length < 4) return null;
  const io = times.slice(1).map((t, i) => t - times[i]), m = io.reduce((a, b) => a + b, 0) / io.length;
  if (!(m > 0)) return null;
  const sd = Math.sqrt(io.reduce((s, x) => s + (x - m) ** 2, 0) / io.length);
  return { pct: Math.max(0, Math.round(100 * (1 - sd / m))), bpm: Math.round(30 / m) };
}

// ---------- oreille ----------
// Enchaînement de n degrés plausible : la fonction de chaque accord oriente le suivant.
const NEXT = { T: { T: 1, S: 3, D: 2 }, S: { T: 1, S: 1, D: 3 }, D: { T: 4, S: 0.5, D: 0.5 } };
export function earWalk(mode, n, last, rnd = Math.random) {
  const fn = MODES[mode].fn, out = [], pick = f => pickWeighted([...fn].map((x, i) => f(x, i + 1)), rnd) + 1;
  for (let i = 0; i < n; i++) { const p = out[i - 1]; out.push(p ? pick((x, d) => d === p ? 0 : NEXT[fn[p - 1]][x]) : pick((x, d) => n === 1 ? (d === last ? 0 : 1) : d === 1 ? 5 : 1)); }
  return out;
}

// ---------- séance guidée ----------
export function planSession({ stats, days, progs, levels, mode, tonic, now }) {
  let weak = null;
  for (const [k, s] of Object.entries(stats)) {
    const [t, md, prog, ton] = k.split('|'); if (t !== 'p' || !s.n) continue;
    const p = progs.find(x => x.id === prog && x.mode === md), w = weight(s, now);
    if (p && (!weak || w > weak.w)) weak = { w, mode: md, prog, tonic: +ton };
  }
  const seen = new Set(Object.keys(stats).filter(k => /^[pr]/.test(k)).map(k => k.split('|')[2]));
  const rank = p => (p.mode === mode ? 0 : 100) + levels.indexOf(p.lv);
  const fresh = progs.filter(p => !p.custom && !seen.has(p.id)).sort((a, b) => rank(a) - rank(b));
  const w = weak || { mode, prog: progs.find(p => p.mode === mode).id, tonic }, first = weak ? fresh[0] : fresh.find(p => p.id !== w.prog);
  const nw = first || progs.find(p => p.id === w.prog);
  const ear = Object.entries(stats).filter(([k]) => k.startsWith('e|')).flatMap(([, s]) => s.h || []);
  const solid = ear.length >= 20 && ear.reduce((a, b) => a + b, 0) / ear.length >= 0.8;
  const arp = Object.keys(days).length % 2 === 1;
  return [
    { nm: 'Échauffement', min: 3, s: { play: 'tech', mode: w.mode, prog: w.prog, tonic: w.tonic, exo: arp ? 'arp' : 'scale', hands: 'rh', rndKey: false } },
    { nm: weak ? 'Point faible' : 'Premiers repères', min: 5, s: { play: 'practice', mode: w.mode, prog: w.prog, tonic: w.tonic, hands: 'both', help: 'all', rndKey: false } },
    { nm: first ? 'Nouveauté' : 'Nouvelle tonalité', min: 4, s: { play: 'practice', mode: nw.mode, prog: nw.id, tonic: first ? 0 : (w.tonic + 5) % 12, hands: 'both', help: 'all', rndKey: false } },
    { nm: 'Oreille', min: 3, s: { play: 'ear', mode: w.mode, prog: w.prog, tonic: w.tonic, earPool: 'dia', earLen: solid ? '2' : '1' } }
  ];
}

// ---------- données importées ----------
// Object.hasOwn : « constructor » ou « __proto__ » ne doivent jamais passer pour une qualité ou un mode.
export const isMode = m => typeof m === 'string' && Object.hasOwn(MODES, m);
export const isQual = q => typeof q === 'string' && Object.hasOwn(Q, q);
const num = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;
export function cleanStats(d) {
  const out = {};
  if (d && typeof d === 'object') for (const [k, s] of Object.entries(d)) {
    const p = k.split('|');
    if (!/^[a-z]{1,2}$/.test(p[0]) || !isMode(p[1]) || k.length > 80 || !s || !num(s.n) || !num(s.ok) || s.ok > s.n) continue;
    const o = { n: s.n, ok: s.ok, ms: num(s.ms) ? s.ms : 0, d: num(s.d) ? s.d : 0 };
    if (num(s.k)) o.k = s.k; if (num(s.bpm)) o.bpm = Math.min(180, s.bpm);
    if (Array.isArray(s.h)) o.h = s.h.slice(-HIST).map(x => x ? 1 : 0);
    out[k] = o;
  }
  return out;
}
export function cleanDays(d) {
  const out = {};
  if (d && typeof d === 'object') for (const [k, s] of Object.entries(d)) if (/^\d{4}-\d\d-\d\d$/.test(k) && s && num(s.n) && num(s.ok) && s.ok <= s.n) out[k] = { n: s.n, ok: s.ok };
  return out;
}
