// Improviser.
import { mod12 } from '../theory.js';
import { S, G, TR, nmc, pcn } from './state.js';
import { stat, kS } from './results.js';
import { drawStatus } from './panel.js';
import { at } from './player.js';
import { lag } from './rhythm.js';
import * as AU from '../audio.js';

// ---------- improvisation ----------
// Tierce et septième (ou quinte) disent à elles seules quel accord on entend : les poser sur le premier temps, c'est jouer les changements.
export function soloAim(it, t, spb, tn) {
  const e = { t: t + lag(), it, spb, hit: false }; G.SO = G.SO.filter(x => x.t > AU.now() - 4); G.SO.push(e);
  at(e.t + spb * 0.6, () => {
    // Personne ne joue : rien à noter.
    if (S.solo.last < e.t - 4 * spb) return;
    S.solo.n++; if (e.hit) S.solo.ok++; stat(kS(tn), e.hit);
    S.fbk = e.hit ? 'ok' : ''; S.msg = e.hit ? `${nmc(it)} : note guide sur le temps.` : `${nmc(it)} : vise ${it.gt.map(p => pcn(it, p)).join(' ou ')} sur le premier temps.`; drawStatus();
  });
}
export function soloHit(m, t) {
  if (S.play !== 'solo' || !TR.on) return; S.solo.last = t;
  const e = G.SO.find(x => t >= x.t - 0.18 && t <= x.t + x.spb * 0.5); if (e && e.it.gt.includes(mod12(m))) e.hit = true;
}
