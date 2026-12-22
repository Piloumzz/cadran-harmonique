// Son et transport.
import { lhHits, rhHits, pedalled, sustain } from '../voicing.js';
import { clickAt, isSilent } from '../judge.js';
import { S, G, TO, CARRY, TR, zero, VO, chordBeats } from './state.js';
import { nextTon } from './results.js';
import { nextRound, held } from './round.js';
import { drawStatus } from './panel.js';
import { fillSelects } from './library.js';
import { drawStats } from './statsview.js';
import { render } from './render.js';
import { soloAim } from './solo.js';
import { lag, expect, closeTour } from './rhythm.js';
import { updateButtons } from './modes.js';
import * as AU from '../audio.js';

// ---------- son ----------
// Toucher de pianiste : la note du haut chante, les notes communes avec l'accord d'avant sont plus discrètes, les doigts ne tombent pas à la milliseconde près.
function playRHnotes(notes, t, dur, dest, prev) {
  const top = notes[notes.length - 1];
  notes.forEach((m, i) => {
    const o = S.arp ? 0.09 * (i + 1) : Math.random() * 0.008, v = (m === top ? 0.17 : 0.142) * (prev && prev.includes(m) ? 0.88 : 1);
    AU.tone(m, t + o, Math.max(0.3, dur - o), v, dest, S.sound);
  });
}
const LHV = 0.16;
// Écoutes ponctuelles : un seul accord à la fois. L'ancien est étouffé quand le nouveau est frappé, comme en changeant la pédale.
let PV = null;
export function preview(stop) { if (PV) AU.fade(PV, AU.now() + (stop ? 0 : 0.06)); PV = stop || !AU.ensure() ? null : AU.bus(); return PV; }
export function playItem(it, t, dur = 1.8, dest) {
  if (!it || !AU.ensure()) return;
  const b = dest || preview(); t = t ?? AU.now() + 0.03;
  playRHnotes(it.rh, t, dur, b); it.lh.forEach(m => AU.tone(m, t, dur, LHV, b, S.sound));
}
// Notes du joueur : elles sonnent tant que la touche est tenue, ou tant que la pédale MIDI est enfoncée.
export const KEYV = new Map(), PEDALED = new Set();
export function keyOn(id, m, vel = 0.16) {
  if (!AU.ensure()) return;
  keyOff(id, 0, true); KEYV.set(id, AU.tone(m, AU.now() + 0.005, Infinity, vel, null, S.sound));
}
export function keyOff(id, min = 0.15, force) {
  const v = KEYV.get(id); if (!v) return;
  if (S.pedal && !force && id[0] === 'm') { PEDALED.add(id); return; }
  KEYV.delete(id); PEDALED.delete(id); v.release(Math.max(AU.now(), v.t + min));
}
export const keysOff = () => [...KEYV.keys()].forEach(id => keyOff(id, 0, true));

// ---------- transport (pas de la croche, horloge audio) ----------
export function at(t, fn) { const id = setTimeout(() => { TO.delete(id); fn(); }, Math.max(0, (t - AU.now()) * 1000)); TO.add(id); }
const tList = () => S.play === 'harmo' ? (S.horig ? G.R : G.HV) : G.R;
export const playing = () => TR.on && !TR.done;
export const stepDur = (k, spb) => S.swing ? (k % 2 ? spb / 3 : spb * 2 / 3) : spb / 2;
let WAIT = 0;
const barLen = () => S.beats === 3 ? 3 : 4;
export function tStart(countIn) {
  if (!AU.ensure() || !G.R.length) return;
  tStop(true); preview(true);
  // Premier lancement : mieux vaut attendre un instant que commencer avec un autre son.
  if (!AU.isReady(S.sound) && !S.nowait) {
    const w = WAIT; S.msg = 'Chargement du piano…'; drawStatus();
    AU.ready(S.sound).then(() => { if (w !== WAIT) return; S.nowait = true; if (S.msg.startsWith('Chargement')) S.msg = ''; tStart(countIn); S.nowait = false; drawStatus(); });
    return;
  }
  if (S.play === 'harmo') S.idx = 0;
  if (!S.loop && S.idx >= G.R.length - 1) S.idx = 0;
  S.pv = null; TR.bus = AU.bus(); G.CAL = null;
  G.EV = []; G.SO = []; S.solo = { n: 0, ok: 0, last: -9 };
  Object.assign(TR, { on: true, done: false, first: true, bpm: S.bpm, ton: S.tonic, tour: { ...zero(), ton: S.tonic, bpm: S.bpm }, next: AU.now() + 0.08, step: 0, ci: S.idx, count: countIn && S.countin ? barLen() : 0, bt: 0, backT: null, L: tList() });
  TR.total = TR.count;
  // Horloge audio figée (aucune sortie son, périphérique débranché) : le dire plutôt que de rester muet.
  const w0 = WAIT, t0 = AU.now(); setTimeout(() => { if (w0 === WAIT && TR.on && AU.now() === t0) { tStop(); S.msg = 'Le son ne démarre pas : vérifie la sortie audio de l\'appareil, puis réessaie.'; drawStatus(); } }, 3000);
  TR.iv = setInterval(pump, 25); pump(); updateButtons();
}
export function tStop(silent, ring) {
  WAIT++;
  if (TR.iv) clearInterval(TR.iv); TR.iv = null;
  TO.forEach(clearTimeout); TO.clear();
  // Fin naturelle : on laisse le dernier accord s'éteindre tout seul.
  if (TR.on && TR.bus) AU.fade(TR.bus, AU.now() + (ring ? 3 : 0));
  TR.on = false;
  G.EV = []; G.SO = [];
  if (!silent) { if (/^(Décompte|Chargement)/.test(S.msg)) S.msg = ''; drawStatus(); updateButtons(); }
}
// En rythme, on programme plus tôt : les notes jouées un peu en avance doivent trouver leur événement.
export function pump() {
  // Onglet en arrière-plan : le navigateur ne réveille la page qu'une fois par seconde, on programme donc plus loin.
  const la = document.hidden ? 1.6 : ['rhythm', 'solo'].includes(S.play) ? 0.32 : 0.12;
  if (TR.on && TR.next < AU.now() - 0.3) TR.next = AU.now() + 0.05;
  while (TR.on && !TR.done && TR.next < AU.now() + la) {
    if (TR.step === 0) TR.bpm = S.bpm;
    const spb = 60 / TR.bpm, d = TR.count > 0 ? spb : stepDur(TR.step, spb); tick(TR.next, spb); TR.next += d;
  }
}
function tick(t, spb) {
  if (TR.count > 0) { const n = TR.count; AU.click(t, n === TR.total, TR.bus); at(t, () => { S.msg = 'Décompte : ' + n; drawStatus(); }); TR.count--; return; }
  const L = TR.L, i = TR.ci, it = L[i], steps = chordBeats(it) * 2, k = TR.step, rhythm = S.play === 'rhythm', bar = barLen(), quiet = isSilent(TR.bt, bar, S.gap);
  const sdur = j => { let s = 0; for (let x = k; x < Math.min(steps, k + j); x++) s += stepDur(x, spb); return s; };
  if (k === 0) { const tn = TR.ton; at(t, () => onChordStart(i, L, tn)); if (rhythm) expect(it, steps, t, spb); if (S.play === 'solo') soloAim(it, t, spb, tn); }
  // Mains séparées : l'app joue la main que tu ne travailles pas.
  // Métronome à trous : pendant le silence, l'accompagnement se tait aussi, sinon il donnerait le tempo.
  const other = h => !rhythm || !quiet && (S.acc || (S.hands !== 'both' && S.hands !== h));
  const ped = pedalled(S), last = i >= L.length - 1 && (!S.loop || S.play === 'harmo'), prev = i ? L[i - 1] : L[L.length - 1];
  // Avec la pédale, l'accord déborde un peu sur le suivant : les étouffoirs ne retombent qu'une fois la nouvelle harmonie frappée.
  const link = last ? 1.2 : Math.min(0.09, spb * 0.15), hits = h => ped ? sustain(h, steps) : h, len2 = (len, q) => ped ? sdur(len) + link : sdur(len) * q;
  if (other('rh')) for (const [s, notes, len] of hits(rhHits(it, steps, VO()))) if (s === k) playRHnotes(notes, t, len2(len, 0.97), TR.bus, S.rhr === 'hold' && !TR.first ? prev.rh : null);
  if (other('lh')) for (const [s, notes, len] of hits(lhHits(it, steps, VO()))) if (s === k) notes.forEach(m => AU.tone(m, t, len2(len, 0.95), LHV, TR.bus, S.sound));
  if (S.play === 'harmo' && k === 0 && G.MEL[i] != null) AU.tone(G.MEL[i], t, len2(steps, 0.95), 0.2, TR.bus, S.sound);
  if (k % 2 === 0) {
    const c = clickAt(TR.bt, bar, S.mpat, S.gap); if (S.metro && c) AU.click(t, c.acc, TR.bus);
    if (TR.bt && !quiet && isSilent(TR.bt - 1, bar, S.gap)) TR.backT = t + lag();
    if (S.gap && S.metro && TR.bt % bar === 0 && quiet && !(TR.bt && isSilent(TR.bt - 1, bar, S.gap))) at(t, () => { S.msg = 'Silence : garde le tempo dans ta tête.'; S.fbk = ''; drawStatus(); });
    TR.bt++;
  }
  TR.step++;
  if (TR.step >= steps) {
    TR.step = 0; TR.first = false;
    const tEnd = t + stepDur(k, spb);
    if (i >= L.length - 1) {
      const stop = !S.loop || S.play === 'harmo';
      if (stop) TR.done = true;
      else {
        TR.ci = 0;
        if (S.rndKey && S.play !== 'harmo') { TR.L = nextRound(); TR.ton = nextTon(); }
      }
      if (rhythm) { const tour = TR.tour; TR.tour = { ...zero(), ton: TR.ton, bpm: S.bpm }; at(tEnd + 0.3 + lag(), () => closeTour(tour)); }
      if (stop) at(tEnd + (rhythm ? 0.32 + lag() : 0), () => tStop(false, true));
    } else TR.ci = i + 1;
  }
}
function onChordStart(i, L, tonic) {
  // Nouveau tour dans une nouvelle tonalité : l'affichage bascule ici, quand l'accord commence vraiment.
  if (S.play !== 'harmo' && L !== G.R) { G.R = L; S.tonic = tonic; S.nt = null; fillSelects(); drawStats(); }
  S.idx = i; S.pv = null;
  if (S.play === 'listen' || S.play === 'harmo' || S.play === 'solo') S.msg = '';
  if (S.play === 'rhythm') { CARRY.clear(); held().forEach(m => CARRY.add(m)); if (S.msg.startsWith('Décompte')) S.msg = ''; }
  render(true);
}
