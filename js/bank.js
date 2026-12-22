// Choix de l'échantillon : quelle note enregistrée, quelle nuance, à quelle vitesse. Aucun accès au son ici, donc testable.
import { BANK } from './bank-data.js';

export const INSTR = Object.keys(BANK);
export const VMAX = 0.26;            // intensité « forte » dans l'application
export const CORE = [33, 90];        // étendue chargée d'avance ; le reste vient à la demande
export const NODAMP = 90;            // au-dessus, un piano n'a plus d'étouffoirs : la note continue après le relâchement
const LAYERS = ['loud', 'soft'];

export const force = vel => Math.min(1, Math.max(0, vel / VMAX));
export const layerOf = v => (v >= 0.5 ? 'loud' : 'soft');
export const roots = (inst, layer) => Object.keys(BANK[inst][layer]).map(Number).sort((a, b) => a - b);
export const fileOf = (inst, key) => `samples/${inst}/${key}.mp3`;

// has(clé) dit si un échantillon est déjà en mémoire. Sans has : le choix idéal.
export function pick(inst, m, v, has) {
  const want = layerOf(v); let b = null;
  for (const layer of LAYERS) for (const root of roots(inst, layer)) {
    const key = `${layer}-${root}`, d = Math.abs(m - root);
    if (has && (d > 7 || !has(key))) continue;
    const c = d + (layer === want ? 0 : 2.5);
    if (!b || c < b.c) b = { c, key, layer, root };
  }
  return b && { ...b, rate: 2 ** (((m - b.root) * 100 - BANK[inst][b.layer][b.root]) / 1200) };
}
// Ordre de chargement : une note sur deux depuis le milieu du clavier, pour être jouable très vite, puis le reste.
export function order(inst) {
  const mid = (a, b) => Math.abs(a - 58) - Math.abs(b - 58);
  return LAYERS.flatMap(layer => {
    const r = roots(inst, layer).filter(x => x >= CORE[0] && x <= CORE[1]);
    return [0, 1].flatMap(k => r.filter((_, i) => i % 2 === k).sort(mid)).map(x => `${layer}-${x}`);
  });
}
// Timbre et niveau : jouer plus fort éclaire le son, pas seulement le volume.
export function shape(m, v, layer) {
  const x = layer === 'loud' ? (v - 0.5) * 2 : v * 2, f = 440 * 2 ** ((m - 69) / 12), k = Math.min(1, Math.max(0, x));
  return { gain: 0.8 * 10 ** ((v - 1) * 22 / 20), cut: Math.min(20000, (layer === 'loud' ? 8000 + 11000 * k : 3000 + 8000 * k) + 2 * f) };
}
// Temps d'étouffement : les grosses cordes graves s'arrêtent moins vite.
export const damp = m => (m >= NODAMP ? 0.7 : 0.17 - 0.1 * Math.min(1, Math.max(0, (m - 30) / 50)));
