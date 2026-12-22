// Écoute au micro : vérifier qu'un accord attendu est bien dans le son. Sans DOM ni micro, donc testable sur des enregistrements.
// Vérifier un accord connu d'avance est bien plus sûr que deviner n'importe quel accord : on ne fait que cela.
import { mod12 } from './theory.js';

export const SIZE = 16384;                // 0,34 s à 48 kHz : de quoi séparer deux demi-tons au milieu du clavier
const LO = 33, HI = 88, TOP = 108, R = 3; // notes cherchées, note la plus haute du spectre, cases par demi-ton
const NB = (TOP - LO) * R, N = HI - LO + 1, HARM = 14, DEC = 0.6;

// Spectre de l'AnalyserNode (décibels) ramené à une échelle de tiers de demi-ton. bin : largeur d'une case, en Hz.
function logSpectrum(db, bin) {
  const s = new Float64Array(NB);
  for (let b = 0; b < NB; b++) {
    const c = 440 * 2 ** ((LO + b / R - 69) / 12) / bin, w = Math.max(1, c * 0.0233); let v = 0, ws = 0;
    for (let i = Math.max(1, Math.floor(c - w)); i <= Math.min(db.length - 1, Math.ceil(c + w)); i++) { const d = 1 - Math.abs(i - c) / w; if (d > 0) { v += d * 10 ** (db[i] / 20); ws += d; } }
    s[b] = ws ? v / ws : 0;
  }
  return s;
}
// Égalisation : on garde ce qui dépasse de son voisinage. Un micro de téléphone ou une basse puissante ne masque plus le reste.
function whiten(s) {
  const o = new Float64Array(NB), H = 18; let top = 0;
  for (let b = 0; b < NB; b++) {
    let m = 0, q = 0, n = 0; for (let i = Math.max(0, b - H); i <= Math.min(NB - 1, b + H); i++) { m += s[i]; q += s[i] * s[i]; n++; }
    m /= n; const x = s[b] - m, sd = Math.sqrt(Math.max(0, q / n - m * m)); o[b] = x > 0 && sd > 0 ? x / Math.sqrt(sd) : 0; top = Math.max(top, o[b]);
  }
  return top ? o.map(x => Math.sqrt(x / top)) : o;
}
// Une note de piano : ses harmoniques, légèrement trop hautes comme sur de vraies cordes.
const NOTES = [...Array(N)].map((_, j) => {
  const v = new Float64Array(NB);
  for (let h = 1; h <= HARM; h++) { const i = Math.round((j + 12 * Math.log2(h * Math.sqrt(1 + 0.0004 * h * h))) * R); for (const [k, w] of [[-1, 0.35], [0, 1], [1, 0.35]]) if (i + k >= 0 && i + k < NB) v[i + k] += DEC ** (h - 1) * w; }
  const n = Math.hypot(...v); return v.map(x => x / n);
});
const dot = (a, b) => { let s = 0; for (let i = 0; i < NB; i++) s += a[i] * b[i]; return s; };
const GRAM = NOTES.map(a => Float64Array.from(NOTES, b => dot(a, b)));
// Force de chacune des 12 classes de hauteur : mélange de notes, toutes positives, qui explique le mieux le spectre.
export function chroma(db, bin) {
  const x = whiten(logSpectrum(db, bin)), d = NOTES.map(n => dot(n, x)), a = new Float64Array(N).fill(0.1), c = new Float64Array(12);
  for (let t = 0; t < 60; t++) for (let j = 0; j < N; j++) { let g = 1e-9; const G = GRAM[j]; for (let k = 0; k < N; k++) g += G[k] * a[k]; a[j] *= d[j] / g; }
  a.forEach((v, j) => { c[mod12(LO + j)] += v; });
  const top = Math.max(...c); return top > 0 ? Array.from(c, v => v / top) : Array(12).fill(0);
}
// need : classes de hauteur attendues. L'accord est reconnu si sa note la plus faible dépasse nettement toute note étrangère.
// clear : une note étrangère domine si nettement qu'on peut parler d'erreur. weak : la note la plus faible, à vérifier d'abord.
// La quinte d'une basse jouée se confond avec ses harmoniques : l'analyse la sous-estime, on en tient compte.
const FIFTH = 1.4, MARGIN = 1.1;
// Moyenne de plusieurs analyses : bien plus fiable qu'une seule. Mesuré sur 270 accords rendus avec les deux pianos, bruit et graves coupés compris :
// environ 85 % des accords justes reconnus, 6 à 8 % des fausses notes acceptées, mais une note manquante sur trois passe inaperçue.
export const mean = L => L[0].map((_, p) => L.reduce((s, c) => s + c[p], 0) / L.length);
export function match(c, need) {
  const S = new Set(need), str = p => c[p] * (S.has(mod12(p - 7)) ? FIFTH : 1); let weak = need[0], extra = null;
  for (let p = 0; p < 12; p++) if (S.has(p)) { if (str(p) < str(weak)) weak = p; } else if (extra === null || c[p] > c[extra]) extra = p;
  const e = extra === null ? 0 : c[extra], w = str(weak);
  return { ok: w >= 0.12 && w > MARGIN * e, clear: e > 0.45 && e > 2 * w, weak, extra };
}
