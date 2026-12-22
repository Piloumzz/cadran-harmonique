// Suivi et entraînement : statistiques récentes, tirage pondéré, paliers de tempo, analyse du toucher, séance guidée. Sans DOM.
import { MODES, Q } from './theory.js';
import { review } from './srs.js';

const DAY = 864e5;
export const HIST = 20;          // nombre de réponses récentes gardées par case
export const MAX_BPM = 300;
export const MAX_MS = 30000;     // au-delà, c'est une pause, pas un temps de réaction

// s : { n, ok, ms, k, d, h } ; h = dernières réponses (1 = réussi du premier coup), k = nombre de temps mesurés
// x : { g } note de révision (voir srs.js), { cf } réponse donnée à la place de la bonne, { bpm } tempo d'un passage réussi.
export function addStat(s, ok, ms, now, x = {}) {
  const o = s ? { ...s } : { n: 0, ok: 0, ms: 0, k: 0 };
  if (o.k === undefined) o.k = o.ok;
  o.n++; if (ok) o.ok++;
  if (ok && ms > 0 && ms <= MAX_MS) { o.ms += ms; o.k++; o.t = [...(o.t || []), Math.round(ms)].slice(-HIST); }
  o.h = [...(o.h || []), ok ? 1 : 0].slice(-HIST);
  if (ok && x.bpm > 0) o.bpm = Math.max(o.bpm || 0, Math.min(MAX_BPM, x.bpm));
  if (!ok && x.cf) o.cf = { ...o.cf, [x.cf]: (o.cf && Object.hasOwn(o.cf, x.cf) ? o.cf[x.cf] : 0) + 1 };
  if (x.g) Object.assign(o, review(o, x.g, now));
  o.d = now;
  return o;
}
export const rate = s => !s || !s.n ? null : s.h && s.h.length ? s.h.reduce((a, b) => a + b, 0) / s.h.length : s.ok / s.n;
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return (s[(n - 1) >> 1] + s[n >> 1]) / 2; };
// Temps habituel : médiane des dernières réponses. Les anciennes données n'ont qu'une moyenne, utilisée tant qu'il manque de mesures récentes.
export function typMs(s) { if (!s) return null; const k = s.k ?? s.ok, t = s.t || []; return t.length >= 3 || (t.length && t.length === k) ? median(t) : k && s.ms ? s.ms / k : null; }
// Plus le poids est grand, plus la case a besoin d'être revue : erreurs récentes, lenteur, ancienneté.
export function weight(s, now) {
  const r = rate(s);
  if (r === null) return 3;
  // Une case solide vieillit moins vite : la demi-vie va d'une semaine à plus de deux mois.
  const good = (s.h || []).filter(Boolean).length, age = Math.max(0, now - (s.d || now)) / DAY;
  return 1 + (1 - r) * 6 + Math.min(3, (typMs(s) ?? 2000) / 2000) + 2 * (1 - 0.5 ** (age / (7 + 3 * good)));
}
export function pickWeighted(w, rnd = Math.random) {
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { if (w[i] <= 0) continue; r -= w[i]; if (r <= 0) return i; }
  return w.reduce((b, x, i) => x > w[b] ? i : b, 0);
}

// ---------- jours ----------
export function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
// Compétences suivies séparément : Jouer, En rythme, Technique, Oreille, Improviser.
export const SKILLS = ['p', 'r', 't', 'e', 's'];
export const skillOf = key => { const c = key[0]; return c === 'x' ? 'p' : SKILLS.includes(c) ? c : null; };
// x : { ms } temps de réponse, { off } décalage au métronome (ms), { bpm } tempo d'un passage réussi. On garde des sommes, donc deux journées s'additionnent.
export function addDay(days, key, ok, sk, x = {}) {
  const o = days[key] || { n: 0, ok: 0 }, r = { ...o, n: o.n + 1, ok: o.ok + (ok ? 1 : 0) };
  if (sk) {
    const c = { n: 0, ok: 0, ...(o.c && o.c[sk]) }; c.n++; if (ok) c.ok++;
    if (ok && x.ms > 0 && x.ms <= MAX_MS) { c.l = (c.l || 0) + Math.log(x.ms); c.k = (c.k || 0) + 1; }
    if (Number.isFinite(x.off)) { c.o = (c.o || 0) + x.off; c.q = (c.q || 0) + x.off * x.off; c.j = (c.j || 0) + 1; }
    if (ok && x.bpm > 0) c.b = Math.max(c.b || 0, x.bpm);
    r.c = { ...o.c, [sk]: c };
  }
  return { ...days, [key]: r };
}
export function sumDays(a, b) {
  const r = { n: a.n + b.n, ok: a.ok + b.ok };
  for (const sk of SKILLS) {
    const x = a.c?.[sk], y = b.c?.[sk]; if (!x && !y) continue;
    const c = {}; for (const f of ['n', 'ok', 'l', 'k', 'o', 'q', 'j']) { const v = (x?.[f] || 0) + (y?.[f] || 0); if (v || f === 'n' || f === 'ok') c[f] = v; }
    const m = Math.max(x?.b || 0, y?.b || 0); if (m) c.b = m;
    (r.c = r.c || {})[sk] = c;
  }
  return r;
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
// Enchaînement de n degrés plausible : la fonction de chaque accord oriente le suivant. w : poids par degré (0 = jamais).
const NEXT = { T: { T: 1, S: 3, D: 2 }, S: { T: 1, S: 1, D: 3 }, D: { T: 4, S: 0.5, D: 0.5 } };
export function earWalk(mode, n, last, rnd = Math.random, w = null) {
  const fn = MODES[mode].fn, out = [], W = d => w ? w[d - 1] : 1, pick = f => pickWeighted([...fn].map((x, i) => f(x, i + 1) * W(i + 1)), rnd) + 1;
  for (let i = 0; i < n; i++) { const p = out[i - 1]; out.push(p ? pick((x, d) => d === p ? 0 : NEXT[fn[p - 1]][x]) : pick((x, d) => n === 1 ? (d === last ? 0 : 1) : d === 1 ? 5 : 1)); }
  return out;
}
// Ordre d'arrivée des degrés : les piliers du mode d'abord, puis les couleurs les plus proches.
const EAR = { major: [1, 5, 4, 6, 2, 3, 7], minor: [1, 5, 4, 6, 7, 3, 2], melmin: [1, 5, 4, 2, 6, 3, 7], dorian: [1, 4, 7, 3, 5, 2, 6], phryg: [1, 2, 7, 3, 4, 6, 5], lydian: [1, 2, 5, 6, 3, 7, 4], mixo: [1, 7, 4, 5, 2, 6, 3], blues: [1, 4, 5, 2, 6, 7, 3] };
// roms : chiffrage de chaque degré ; k : 'e' (cadran) ou 'ek' (clavier). Un degré s'ajoute quand tous les précédents sont solides ; il ne repart plus.
export function earPool(stats, mode, roms, k = 'e') {
  const L = EAR[mode], st = d => stats[`${k}|${mode}|${roms[d - 1]}`], ok = d => { const s = st(d); return !!s && (s.h || []).length >= 6 && rate(s) >= 0.8; };
  let n = 3; for (let i = 3; i < 7; i++) if (st(L[i])?.n) n = i + 1;
  while (n < 7 && L.slice(0, n).every(ok)) n++;
  return L.slice(0, n);
}
export const earWeights = (stats, mode, roms, pool, now, k = 'e') => roms.map((r, i) => pool.includes(i + 1) ? weight(stats[`${k}|${mode}|${r}`], now) : 0);
// Paires confondues, dans un sens ou dans l'autre, de la plus fréquente à la plus rare.
export function confusions(stats, mode, roms) {
  const m = new Map();
  for (const k of ['e', 'ek']) roms.forEach((r, i) => { for (const [x, n] of Object.entries(stats[`${k}|${mode}|${r}`]?.cf || {})) { const j = roms.indexOf(x); if (j < 0 || j === i) continue; const p = [Math.min(i, j) + 1, Math.max(i, j) + 1].join(); m.set(p, (m.get(p) || 0) + n); } });
  return [...m].map(([p, n]) => ({ pair: p.split(',').map(Number), n })).filter(x => x.n >= 2).sort((a, b) => b.n - a.n);
}

// ---------- séance guidée ----------
const PIECES = ['pop', 'canon', 'andal', 'blues12', 'circle', 'feuilles', 'jblues'];
export const LENGTHS = [5, 15, 30];
// due : nombre de passages à revoir. drill : l'étape est une révision de passages, pas une progression entière.
export function planSession({ stats, days, progs, levels, mode, tonic, now, min = 15, due = 0 }) {
  let weak = null;
  for (const [k, s] of Object.entries(stats)) {
    const [t, md, prog, ton] = k.split('|'); if (t !== 'p' || !s.n) continue;
    const p = progs.find(x => x.id === prog && x.mode === md), w = weight(s, now);
    if (p && (!weak || w > weak.w)) weak = { w, mode: md, prog, tonic: +ton };
  }
  const seen = new Set(Object.keys(stats).filter(k => /^[pr]/.test(k)).map(k => k.split('|')[2])), day = Object.keys(days).length;
  const rank = p => (p.mode === mode ? 0 : 100) + levels.indexOf(p.lv);
  const fresh = progs.filter(p => !p.custom && !seen.has(p.id)).sort((a, b) => rank(a) - rank(b));
  const w = weak || { mode, prog: progs.find(p => p.mode === mode).id, tonic }, first = weak ? fresh[0] : fresh.find(p => p.id !== w.prog);
  const nw = first || progs.find(p => p.id === w.prog);
  const ear = Object.entries(stats).filter(([k]) => /^ek?\|/.test(k)).flatMap(([, s]) => s.h || []);
  const solid = ear.length >= 20 && ear.reduce((a, b) => a + b, 0) / ear.length >= 0.8;
  // Morceau du jour : tes grilles d'abord, sinon une forme classique pas plus difficile que ce que tu as déjà joué.
  const songs = progs.filter(p => p.song), top = Math.max(0, ...progs.filter(p => !p.custom && seen.has(p.id)).map(p => levels.indexOf(p.lv)));
  const forms = PIECES.map(id => progs.find(p => p.id === id)).filter(p => p && levels.indexOf(p.lv) <= top), pool = songs.length ? songs : forms, piece = pool[day % pool.length];
  const rec = Object.entries(stats).filter(([k]) => k[0] === 'r'), attacks = rec.reduce((a, [, s]) => a + s.n, 0);
  const beat = (p, ton) => ({ play: 'rhythm', mode: p.mode, prog: p.id, tonic: ton, sec: 'all', hands: 'both', help: 'auto', scope: attacks < 200 ? 'first' : 'full', bpm: Math.max(50, ...rec.filter(([k]) => k.split('|')[2] === p.id && +k.split('|')[3] === ton).map(([, s]) => Math.min(180, s.bpm || 0))), metro: true, loop: true, ramp: true, rndKey: false, ...(p.beats ? { beats: p.beats } : {}) });
  const B = {
    warm: { nm: 'Échauffement', s: { play: 'tech', mode: w.mode, prog: w.prog, sec: 'all', tonic: w.tonic, exo: day % 2 ? 'arp' : 'scale', hands: 'rh', help: 'auto', rndKey: false } },
    rev: due ? { nm: 'Révision', drill: true, s: {} } : { nm: weak ? 'Point faible' : 'Premiers repères', s: { play: 'practice', mode: w.mode, prog: w.prog, sec: 'all', tonic: w.tonic, hands: 'both', help: 'auto', loop: true, rndKey: false } },
    neu: { nm: first ? 'Nouveauté' : 'Nouvelle tonalité', s: { play: 'practice', mode: nw.mode, prog: nw.id, sec: 'all', tonic: first ? 0 : (w.tonic + 5) % 12, hands: 'both', help: 'auto', loop: true, rndKey: false } },
    beat: { nm: 'Rythme', s: beat(progs.find(p => p.id === w.prog), w.tonic) },
    piece: { nm: 'Morceau', s: beat(piece, piece.ton ?? 0) },
    ear: { nm: 'Oreille', s: { play: 'ear', mode: w.mode, prog: w.prog, sec: 'all', tonic: w.tonic, earPool: 'adapt', earLen: solid ? '2' : '1' } }
  };
  const plan = { 5: [['rev', 3], [day % 2 ? 'ear' : 'piece', 2]], 15: [['warm', 2], ['rev', 4], ['neu', 3], ['piece', 4], ['ear', 2]], 30: [['warm', 4], ['rev', 7], ['neu', 6], ['beat', 4], ['piece', 5], ['ear', 4]] };
  return (plan[min] || plan[15]).map(([k, m]) => ({ ...B[k], min: m }));
}

// ---------- données importées ----------
// Object.hasOwn : « constructor » ou « __proto__ » ne doivent jamais passer pour une qualité ou un mode.
export const isMode = m => typeof m === 'string' && Object.hasOwn(MODES, m);
export const isQual = q => typeof q === 'string' && Object.hasOwn(Q, q);
const cnt = s => !!s && num(s.n) && num(s.ok) && s.ok <= s.n;
const num = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;
export function cleanStats(d) {
  const out = {};
  if (d && typeof d === 'object') for (const [k, s] of Object.entries(d)) {
    const p = k.split('|');
    if (!/^[a-z]{1,2}$/.test(p[0]) || !isMode(p[1]) || k.length > 120 || !s || !num(s.n) || !num(s.ok) || s.ok > s.n) continue;
    const o = { n: s.n, ok: s.ok, ms: num(s.ms) ? s.ms : 0, d: num(s.d) ? s.d : 0 };
    if (num(s.k)) o.k = s.k; if (num(s.bpm) && s.bpm) o.bpm = Math.min(MAX_BPM, s.bpm);
    if (Array.isArray(s.t)) o.t = s.t.filter(x => num(x) && x <= MAX_MS).slice(-HIST);
    if (num(s.S) && s.S > 0 && num(s.D) && num(s.r)) { o.S = Math.min(36500, s.S); o.D = Math.min(10, Math.max(1, s.D)); o.r = s.r; }
    if ([0, 1, 2, 3].includes(s.lv)) o.lv = s.lv;
    if (s.cf && typeof s.cf === 'object') { const c = Object.entries(s.cf).filter(([x, v]) => /^[♭♯]?[ivIV]/.test(x) && x.length <= 14 && num(v)).slice(0, 14); if (c.length) o.cf = Object.fromEntries(c); }
    if (Array.isArray(s.h)) o.h = s.h.slice(-HIST).map(x => x ? 1 : 0);
    out[k] = o;
  }
  return out;
}
export function cleanDays(d) {
  const out = {};
  if (d && typeof d === 'object') for (const [k, s] of Object.entries(d)) if (/^\d{4}-\d\d-\d\d$/.test(k) && cnt(s)) {
    out[k] = { n: s.n, ok: s.ok };
    if (s.c && typeof s.c === 'object') for (const sk of SKILLS) {
      const c = Object.hasOwn(s.c, sk) ? s.c[sk] : null; if (!cnt(c)) continue;
      const o = { n: c.n, ok: c.ok }; for (const f of ['l', 'k', 'q', 'j', 'b']) if (num(c[f]) && c[f]) o[f] = c[f];
      if (o.j) o.o = Number.isFinite(c.o) ? c.o : 0;
      (out[k].c = out[k].c || {})[sk] = o;
    }
  }
  return out;
}
