// Répétition espacée des passages d'un accord à l'autre : modèle FSRS-6, paramètres par défaut (open-spaced-repetition). Sans DOM.
// FSRS a été réglé sur des cartes de mémoire, pas sur des gestes : c'est un calendrier raisonnable, pas une mesure de ta mémoire musculaire.
import { MODES, Q } from './theory.js';

const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DAY = 864e5, FACTOR = 0.9 ** (-1 / W[20]) - 1, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const GOAL = 0.9, SOLID = 21;   // on revoit sous 90 % de chances de réussir ; « acquis » à partir de trois semaines
const day0 = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export const daysBetween = (a, b) => Math.round((day0(b) - day0(a)) / DAY);
// Probabilité de réussir aujourd'hui, après t jours sans jouer, pour une stabilité S.
export const recall = (t, S) => (1 + FACTOR * t / S) ** -W[20];
export const chance = (c, now) => c && c.S ? recall(Math.max(0, daysBetween(c.r, now)), c.S) : null;
const d0 = g => W[4] - Math.exp((g - 1) * W[5]) + 1;

// c : { S stabilité en jours, D difficulté 1-10, r dernière révision } ; g : 1 raté, 2 laborieux, 3 juste, 4 rapide.
// Seul le premier essai du jour compte : les répétitions qui suivent profitent de la mémoire immédiate.
export function review(c, g, now) {
  if (!c || !c.S) return { S: W[g - 1], D: clamp(d0(g), 1, 10), r: now };
  const t = daysBetween(c.r, now); if (t <= 0) return { S: c.S, D: c.D, r: c.r };
  const R = recall(t, c.S), raw = c.D - W[6] * (g - 3) * (10 - c.D) / 9, D = clamp(W[7] * d0(4) + (1 - W[7]) * raw, 1, 10);
  const S = g === 1 ? Math.min(c.S, W[11] * c.D ** -W[12] * ((c.S + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - R)))
    : c.S * (1 + Math.exp(W[8]) * (11 - c.D) * c.S ** -W[9] * (Math.exp(W[10] * (1 - R)) - 1) * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1));
  return { S: clamp(S, 0.01, 36500), D, r: now };
}
export const gradeOf = (ok, ms) => !ok ? 1 : ms <= 1500 ? 4 : ms <= 4000 ? 3 : 2;

// ---------- passages ----------
// Clé : x{main}|mode|de>vers|tonalité|voicing ; un accord s'écrit degré.qualité.altération, plus /degré.altération pour une basse imposée.
export const stepKey = ([d, q, a = 0, , , b]) => `${d}.${q}.${a || 0}` + (b ? `/${b[0]}.${b[1] || 0}` : '');
export function parseStep(s) {
  const m = /^([1-7])\.([a-zA-Z0-9]+)\.(-1|0|1)(?:\/([1-7])\.(-1|0|1))?$/.exec(s || '');
  if (!m || !Object.hasOwn(Q, m[2])) return null;
  const st = [+m[1], m[2], +m[3], '', 1]; if (m[4]) st.push([+m[4], +m[5]]); return st;
}
const HANDS = { x: 'both', xd: 'rh', xg: 'lh' };
export function parseCard(key) {
  const [h, mode, pair, ton, voicing] = key.split('|'), [a, b] = (pair || '').split('>').map(parseStep);
  if (!Object.hasOwn(HANDS, h) || !Object.hasOwn(MODES, mode) || !a || !b || !/^([0-9]|1[01])$/.test(ton) || !['close', 'shell', 'rootless', 'open', 'mel'].includes(voicing)) return null;
  return { key, mode, a, b, tonic: +ton, voicing, hands: HANDS[h] };
}
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };
const rateOf = s => s.h && s.h.length ? s.h.reduce((a, b) => a + b, 0) / s.h.length : 1;
// Tous les passages connus, du plus urgent au moins urgent. due : à revoir ; weak : souvent raté, ou nettement plus lent que les autres.
export function cards(stats, now) {
  const L = [];
  for (const [k, s] of Object.entries(stats)) {
    if (k[0] !== 'x' || !s.n) continue;
    const c = parseCard(k); if (!c) continue;
    L.push({ ...c, s, R: chance(s, now), ms: s.t && s.t.length >= 3 ? med(s.t) : null, rate: rateOf(s) });
  }
  const typ = med(L.map(c => c.ms).filter(Boolean));
  for (const c of L) {
    c.due = c.R !== null && c.R < GOAL; c.solid = c.R !== null && c.s.S >= SOLID;
    c.weak = c.rate < 0.8 || (c.ms !== null && typ !== null && c.ms > 1.5 * typ && c.ms > 2000);
    c.need = (c.R === null ? 0.05 : 1 - c.R) + (1 - c.rate) + (c.weak ? 0.2 : 0);
  }
  return L.sort((a, b) => b.need - a.need);
}
export const queue = (L, max = 40) => L.filter(c => c.due || c.weak).slice(0, max);

// ---------- aide qui s'efface ----------
export const HELP = ['all', 'name', 'roman', 'none'];
// Un tour sans faute retire un cran d'aide ; plus d'un accord raté sur quatre en rend un.
export const nextLevel = (lv, n, err) => !n ? lv : err === 0 ? Math.min(3, lv + 1) : err / n > 0.25 ? Math.max(0, lv - 1) : lv;
