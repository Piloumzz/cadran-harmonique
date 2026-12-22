// Sauvegarde, partie logique : opérations, fusion, copies tournantes, rappel. Sans DOM ni stockage, donc testable.
import { HIST, addStat, addDay, sumDays, skillOf, dayKey, cleanStats, cleanDays, isMode, isQual } from './coach.js';

// État sauvegardé : { stats: { clé: case }, days: { jour: { n, ok } }, custom: [{ id, mode, nm, st }] }
export const empty = () => ({ stats: {}, days: {}, custom: [] });
export const isEmpty = s => !Object.keys(s.stats).length && !Object.keys(s.days).length && !s.custom.length;
export const answers = s => Object.values(s.days).reduce((a, d) => a + d.n, 0);

// ---------- progressions perso ----------
export function validSteps(st) {
  return Array.isArray(st) && st.length > 0 && st.length <= 256 && st.every(s => Array.isArray(s) && Number.isInteger(s[0]) && s[0] >= 1 && s[0] <= 7 && isQual(s[1])
    && [-1, 0, 1].includes(s[2] ?? 0) && (s[4] === undefined || (typeof s[4] === 'number' && s[4] > 0 && s[4] <= 8))
    && (s[5] === undefined || (Array.isArray(s[5]) && Number.isInteger(s[5][0]) && s[5][0] >= 1 && s[5][0] <= 7 && [-1, 0, 1].includes(s[5][1] ?? 0))));
}
export const normSteps = st => st.map(s => [s[0], s[1], s[2] || 0, String(s[3] || '').slice(0, 40), s[4] || 1, ...(s[5] ? [[s[5][0], s[5][1] || 0]] : [])]);
// Un morceau garde en plus sa tonalité, sa mesure et ses parties : sec = [{ nm, i }], i = première étape de la partie.
export function packCustom(p) {
  const o = { id: p.id, mode: p.mode, nm: String(p.nm || 'Ma progression').slice(0, 60), st: normSteps(p.st) };
  if (p.song) o.song = 1;
  if (Number.isInteger(p.ton) && p.ton >= 0 && p.ton < 12) o.ton = p.ton;
  if ([2, 3, 4, 8].includes(p.beats)) o.beats = p.beats;
  if (Array.isArray(p.sec)) { const sec = p.sec.filter((x, j, a) => x && Number.isInteger(x.i) && x.i >= 0 && x.i < p.st.length && (j === 0 ? x.i === 0 : x.i > a[j - 1]?.i)).slice(0, 40).map(x => ({ nm: String(x.nm || '').slice(0, 24), i: x.i })); if (sec.length > 1) o.sec = sec; }
  return o;
}
export const cleanCustom = a => Array.isArray(a) ? a.filter(p => p && typeof p.id === 'string' && /^c[\d_]+$/.test(p.id) && isMode(p.mode) && validSteps(p.st)).map(packCustom) : [];
export const clean = d => ({ stats: cleanStats(d?.stats), days: cleanDays(d?.days), custom: cleanCustom(d?.custom) });

// ---------- fusion ----------
const union = (a, b, f) => { const o = { ...a }; for (const k of Object.keys(b)) o[k] = Object.hasOwn(a, k) ? f(a[k], b[k]) : b[k]; return o; };
// Deux séries de réponses différentes (ex. jouées pendant que la base était inaccessible) : elles s'additionnent.
export function addUp(a, b) {
  const stats = union(a.stats, b.stats, (x, y) => {
    const [p, q] = (x.d || 0) <= (y.d || 0) ? [x, y] : [y, x];
    const o = { ...q, n: x.n + y.n, ok: x.ok + y.ok, ms: (x.ms || 0) + (y.ms || 0), k: (x.k ?? x.ok) + (y.k ?? y.ok), t: [...(p.t || []), ...(q.t || [])].slice(-HIST), h: [...(p.h || []), ...(q.h || [])].slice(-HIST) };
    const bpm = Math.max(x.bpm || 0, y.bpm || 0); if (bpm) o.bpm = bpm;
    if (!o.t.length) delete o.t;
    // Calendrier de révision, niveau d'aide : le plus récent, ou celui qui existe.
    for (const f of ['S', 'D', 'r', 'lv']) if (o[f] === undefined && p[f] !== undefined) o[f] = p[f];
    return o;
  });
  return { stats, days: union(a.days, b.days, sumDays), custom: joinCustom(a.custom, b.custom) };
}
// Fichier de sauvegarde : il partage le plus souvent le même passé. Additionner compterait deux fois, on garde donc la version la plus complète.
export function mergeBackup(cur, file) {
  const stats = union(cur.stats, file.stats, (x, y) => {
    const o = { ...(y.n > x.n || (y.n === x.n && (y.d || 0) > (x.d || 0)) ? y : x) }, bpm = Math.max(x.bpm || 0, y.bpm || 0);
    if (bpm) o.bpm = bpm; return o;
  });
  return { stats, days: union(cur.days, file.days, (x, y) => y.n > x.n ? y : x), custom: joinCustom(cur.custom, file.custom) };
}
// Même identifiant mais contenu différent : les deux versions sont gardées.
function joinCustom(a, b) {
  const out = [...a], same = (x, y) => x.mode === y.mode && x.nm === y.nm && JSON.stringify(x.st) === JSON.stringify(y.st);
  for (const p of b) {
    if (out.some(x => x.id === p.id && same(x, p))) continue;
    if (!out.some(x => x.id === p.id)) { out.push(p); continue; }
    const q = { ...p, nm: p.nm.slice(0, 49) + ' (importée)' };
    if (out.some(x => same(x, q))) continue;
    let i = 1; while (out.some(x => x.id === p.id + '_' + i)) i++;
    out.push({ ...q, id: p.id + '_' + i });
  }
  return out;
}

// ---------- opérations ----------
// Une réponse est enregistrée comme un ajout à ce qui est stocké, jamais en réécrivant tout : deux onglets ne s'écrasent pas.
export const WHOLE = new Set(['restore', 'add', 'reset']);
export function applyOp(s, op) {
  switch (op.op) {
    // Sans op.day, la réponse compte pour sa case mais pas dans le total du jour (legato, passage : c'est le même accord).
    case 'stat': return { ...s, stats: { ...s.stats, [op.key]: addStat(s.stats[op.key], op.ok, op.ms, op.now, op.x) }, days: op.day ? addDay(s.days, op.day, op.ok, skillOf(op.key), { ms: op.ms, ...op.x }) : s.days };
    case 'level': return { ...s, stats: { ...s.stats, [op.key]: { n: 0, ok: 0, ms: 0, ...s.stats[op.key], lv: op.lv, d: op.now } } };
    case 'bpm': { const x = s.stats[op.key]; return x ? { ...s, stats: { ...s.stats, [op.key]: { ...x, bpm: Math.max(x.bpm || 0, op.bpm) } } } : s; }
    case 'put': { const i = s.custom.findIndex(p => p.id === op.rec.id), custom = [...s.custom]; if (i >= 0) custom[i] = op.rec; else custom.push(op.rec); return { ...s, custom }; }
    case 'del': return { ...s, custom: s.custom.filter(p => p.id !== op.id) };
    case 'restore': return op.how === 'replace' ? op.data : mergeBackup(s, op.data);
    case 'add': return addUp(s, op.data);
    case 'reset': return { ...empty(), custom: s.custom };
  }
  throw new Error('opération inconnue');
}

// ---------- fichier ----------
export const FORMAT = 'cadran-harmonique-progres', VERSION = 2;
export const toFile = (s, now) => ({ format: FORMAT, version: VERSION, date: new Date(now).toISOString(), stats: s.stats, days: s.days, progressions: s.custom.map(packCustom) });
// Renvoie { data, date, skipped } ou { error }. Rien n'est appliqué ici.
export function readFile(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { return { error: "Ce n'est pas du JSON lisible. Rien n'a été changé." }; }
  if (!d || d.format !== FORMAT) return { error: "Ce fichier n'est pas une sauvegarde de progrès. Rien n'a été changé." };
  if (d.version > VERSION) return { error: "Cette sauvegarde vient d'une version plus récente de l'application : recharge la page, puis réessaie. Rien n'a été changé." };
  const data = clean({ stats: d.stats, days: d.days, custom: d.progressions }), size = x => x && typeof x === 'object' ? Object.keys(x).length : 0;
  if (isEmpty(data)) return { error: "Ce fichier ne contient aucun résultat lisible. Rien n'a été changé." };
  const t = Date.parse(d.date);
  return { data, date: Number.isFinite(t) ? t : null, skipped: size(d.stats) + size(d.days) + size(d.progressions) - size(data.stats) - size(data.days) - data.custom.length };
}

// ---------- copies tournantes ----------
// Clé d'une copie : [date, motif, nombre de réponses]. Motif 'auto' : une par jour d'utilisation.
const month = t => dayKey(new Date(t)).slice(0, 7);
export function needSnap(keys, now) { return !keys.some(k => k[1] === 'auto' && dayKey(new Date(k[0])) === dayKey(new Date(now))); }
// À garder : les 7 dernières copies quotidiennes, la dernière de chacun des 12 derniers mois, et les 5 dernières faites avant une restauration ou un effacement.
export function staleSnaps(keys) {
  const desc = [...keys].sort((a, b) => b[0] - a[0]), auto = desc.filter(k => k[1] === 'auto'), keep = new Set([...auto.slice(0, 7), ...desc.filter(k => k[1] !== 'auto').slice(0, 5)]), seen = new Set();
  for (const k of auto) { const m = month(k[0]); if (!seen.has(m) && seen.size < 12) { seen.add(m); keep.add(k); } }
  return keys.filter(k => !keep.has(k));
}

// ---------- rappel ----------
const DAY = 864e5;
// Un fichier par mois, seulement si l'on a vraiment travaillé depuis le dernier (au moins trois jours).
export function backupDue({ days, last = 0, snooze = 0, now }) {
  const ks = Object.keys(days).sort(); if (!ks.length || now < snooze) return false;
  const [y, m, d] = ks[0].split('-').map(Number), from = last || new Date(y, m - 1, d).getTime(), k0 = dayKey(new Date(from));
  return now - from >= 30 * DAY && ks.filter(k => k >= k0).length >= 3;
}
