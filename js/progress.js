// Courbes de progression : regroupe les jours par compétence et par période. Sans DOM.
import { dayKey, sumDays } from './coach.js';

// Chaque compétence a la mesure qui dit vraiment si elle progresse, en plus de la réussite.
export const INFO = {
  p: { nm: 'Jouer', what: 'accords justes du premier coup', m: { nm: 'Temps pour trouver un accord', unit: 's', better: 'plus bas = plus rapide', f: c => c.k ? Math.exp(c.l / c.k) / 1000 : null, dec: 1 } },
  r: { nm: 'En rythme', what: 'attaques à temps', m: { nm: 'Irrégularité', unit: 'ms', better: 'plus bas = plus régulier', f: c => c.j >= 8 ? Math.sqrt(Math.max(0, c.q / c.j - ((c.o || 0) / c.j) ** 2)) : null, dec: 0 } },
  t: { nm: 'Technique', what: 'passages sans faute', m: { nm: 'Meilleur tempo propre', unit: 'BPM', better: 'plus haut = plus rapide', f: c => c.b || null, dec: 0 } },
  e: { nm: 'Oreille', what: 'degrés reconnus', m: null },
  s: { nm: 'Improviser', what: 'notes guides sur le premier temps', m: null }
};
export const PERIODS = { 30: '30 jours', 365: '1 an', all: 'Depuis le début' };
const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
// 30 jours : un point par jour. 1 an : par semaine. Depuis le début : par mois.
export function series(days, sk, period, today) {
  const keys = Object.keys(days).filter(k => days[k].c?.[sk]?.n).sort(), t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()), B = [];
  if (period === 'all') {
    const a = keys.length ? parse(keys[0]) : t0; let d = new Date(a.getFullYear(), a.getMonth(), 1);
    while (d <= t0) { const e = new Date(d.getFullYear(), d.getMonth() + 1, 1); B.push({ from: d, to: e }); d = e; }
  } else {
    const w = +period === 365 ? 7 : 1, n = +period === 365 ? 52 : 30;
    for (let i = n - 1; i >= 0; i--) B.push({ from: new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - i * w - (w - 1)), to: new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - i * w + 1) });
  }
  const f = INFO[sk].m?.f; let j = 0;
  return B.map(b => {
    const lo = dayKey(b.from), hi = dayKey(b.to); let s = null;
    while (j < keys.length && keys[j] < lo) j++;
    while (j < keys.length && keys[j] < hi) { const d = { n: 0, ok: 0, c: { [sk]: days[keys[j]].c[sk] } }; s = s ? sumDays(s, d) : d; j++; }
    const c = s?.c[sk]; return { ...b, n: c ? c.n : 0, rate: c ? c.ok / c.n : null, m: c && f ? f(c) : null };
  });
}
