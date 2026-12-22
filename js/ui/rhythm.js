// En rythme : notation des attaques, bilan de tour, calibrage.
import { expected, matchHit, grade as gradeOf, tolOf, beatName, spread, calibrate } from '../judge.js';
import { $, S, G, TR, store, VO } from './state.js';
import { save, stat, kR } from './results.js';
import { drawStatus } from './panel.js';
import { drawStats } from './statsview.js';
import { preview, at, stepDur, tStop } from './player.js';
import { leaveDrill } from './practice.js';
import { saveSet, writeCtl } from './settings.js';
import * as AU from '../audio.js';
import * as CO from '../coach.js';

// ---------- validation : En rythme ----------
export const lag = () => AU.latency() + S.lat / 1000;
const rValid = () => S.valid === 'exact' ? 'exact' : 'notes';
export function expect(it, steps, t, spb) {
  const dur = (a, n) => { let s = 0; for (let x = a; x < a + n; x++) s += stepDur(x, spb); return s; }, tour = TR.tour;
  G.EV = G.EV.filter(e => e.t > AU.now() - 1);
  for (const e of expected(it, steps, VO(), { hands: S.hands, valid: rValid(), scope: S.scope, dur, t0: t + lag() })) {
    e.tour = tour; G.EV.push(e);
    at(e.t + e.win + 0.03, () => { if (!e.done) { e.done = true; gradeEv(e, 'miss'); } });
  }
}
export function rhythmHit(m, t) {
  if (S.play !== 'rhythm' || !TR.on || !G.EV.length || t < G.EV[0].t - G.EV[0].win) return;
  // Un tour ne compte qu'à partir de sa première note : laisser tourner le métronome n'est pas rater.
  const tour = G.EV.reduce((b, e) => Math.abs(e.t - t) < Math.abs(b.t - t) ? e : b).tour;
  if (!tour.hit) { tour.hit = true; tour.buf.forEach(e => gradeEv(e, 'miss')); tour.buf = []; }
  const h = matchHit(G.EV, m, t, rValid());
  if (h.ev) gradeEv(h.ev, gradeOf(h.off, Math.min(tolOf(TR.bpm, S.tight), h.ev.win)), h.off * 1000);
  else if (h.extra && S.scope === 'full') { tour.x++; S.rg.tot.x++; S.fbk = 'bad'; S.msg = 'Note en trop.'; drawStatus(); }
}
function gradeEv(e, k, off) {
  const t = e.tour; if (!t.hit) { t.buf.push(e); return; }
  t[k]++; S.rg.tot[k]++; if (off !== undefined) t.offs.push(off); stat(kR(t.ton), k === 'on', 0, off !== undefined ? { off } : {});
  S.fbk = k === 'on' ? 'ok' : 'bad';
  S.msg = `${e.hand === 'rh' ? 'Main droite' : 'Main gauche'}, temps ${beatName(e.k)} : ` + { on: 'à temps', late: 'en retard', early: 'en avance', miss: 'manqué' }[k] + (off !== undefined ? ` (${off > 0 ? '+' : ''}${Math.round(off)} ms)` : '') + '.';
  if (off !== undefined && TR.backT !== null && Math.abs(e.t - TR.backT) < 0.02) { S.sub = `Retour après le silence : ${Math.abs(Math.round(off))} ms ${off < 0 ? "d'avance, tu presses" : 'de retard, tu ralentis'} sans le métronome.`; TR.backT = null; }
  drawStatus();
}
// Décalage moyen et régularité : deux défauts, deux remèdes.
function feelTour(t) {
  const x = spread(t.offs); if (!x) return '';
  const a = Math.abs(x.mean), side = x.mean < 0 ? "d'avance" : 'de retard';
  return `En moyenne ${a} ms ${side}, régularité ± ${x.sd} ms. ` + (a >= 20 && a > x.sd ? `Le décalage est constant : ${S.lat || S.cald ? (x.mean < 0 ? 'tu presses, écoute le clic avant de jouer.' : 'tu traînes, prépare la main plus tôt.') : 'lance le calibrage avant de conclure.'}` : x.sd > 35 ? 'Le décalage varie : ralentis avant de chercher la précision.' : 'Bien en place.');
}
export function closeTour(t) {
  if (!t.hit) { if (t.buf.length) { S.msg = 'Tour sans note jouée : il ne compte pas.'; S.fbk = ''; drawStatus(); } return; }
  const n = t.on + t.late + t.early + t.miss; if (!n) return;
  let up = '';
  if (CO.isClean(t)) save({ op: 'bpm', key: kR(t.ton), bpm: t.bpm });
  if (S.ramp) {
    const l = CO.ladder(S.ladder, S.bpm, t); S.ladder = { good: l.good, bad: l.bad };
    if (l.bpm !== S.bpm) { up = l.bpm > S.bpm ? ` Trois tours propres : on passe à ${l.bpm} BPM.` : ` On redescend à ${l.bpm} BPM pour nettoyer.`; S.bpm = l.bpm; writeCtl('bpm'); }
  }
  S.rg.last = `Dernier tour : ${t.on} à temps sur ${n}.${up}`; S.sub = feelTour(t);
  drawStatus(); drawStats(); saveSet();
}

// ---------- calibrage ----------
// Vingt clics, on joue une touche sur chacun : l'écart médian corrige le retard du son, du clavier et de l'ordinateur.
export function startCal() {
  if (!AU.ensure()) return; leaveDrill(); tStop(true); preview(true);
  const b = AU.bus(), t0 = AU.now() + 0.6, clicks = [...Array(20).keys()].map(i => t0 + i * 0.6); G.CAL = { clicks, taps: [], bus: b }; const c = G.CAL;
  clicks.forEach((t, i) => AU.click(t, i % 4 === 0, b)); S.sub = ''; calMsg('Calibrage : joue une touche, toujours la même, exactement sur chaque clic.');
  setTimeout(() => { if (G.CAL === c) endCal(); }, (0.6 * 21 + 0.7) * 1000);
}
function calMsg(m) { S.msg = m; $('calSt').textContent = m; drawStatus(); }
function endCal() {
  const x = calibrate(G.CAL.clicks.map(t => t + AU.latency()), G.CAL.taps); G.CAL = null;
  if (!x.ok) { calMsg(x.n < 8 ? 'Calibrage impossible : trop peu de touches sur les clics. Recommence en jouant sur chacun.' : `Calibrage impossible : frappes trop irrégulières (± ${x.mad} ms). Recommence tranquillement.`); return; }
  S.lat = x.lat; S.cald = true; store.set('cadran.cal', 1); writeCtl('lat'); saveSet(); calMsg(`Calibré : compensation de ${x.lat} ms, mesurée sur ${x.n} frappes. À refaire si tu changes de casque, d'enceinte ou de clavier.`);
}
