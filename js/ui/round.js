// Progression en cours : voicings de tout le tour, accord suivant, essai en cours.
import { tonicOf, mk } from '../theory.js';
import { voiceChord, fingerSeq, strideFingers, passing } from '../voicing.js';
import { S, G, MID, KBH, LATCH, HITS, CARRY, nmc, VO, getProg } from './state.js';
import { helpNow, nextTon } from './results.js';
import { buildEar } from './ear.js';
import { buildTech, newMelody, hvBuild } from './tech.js';

// ---------- voicings ----------
export function voiceAll(chords, lead = true) {
  if (!chords.length) return [];
  let prev = null, res = [];
  for (let p = 0; p < (lead ? 2 : 1); p++) res = chords.map((c, i) => { const v = voiceChord(c, lead ? prev : null, { ...VO(), inv: i === 0 ? S.inv : 'auto' }); prev = v; return v; });
  if (lead) {
    const mel = res[0].hold, rf = mel ? res.map(() => [0]) : fingerSeq(res.map(x => x.rh), false), lf = S.lh === 'stride' && !mel ? res.map(strideFingers) : fingerSeq(res.map(x => x.lh), true);
    res.forEach((x, i) => { x.rhf = rf[i]; x.lhf = lf[i]; }); passing(res);
  } else res.forEach(fingerOne);
  return res;
}
export function fingerOne(x) { x.rhf = x.hold ? [0] : fingerSeq([x.rh], false)[0]; x.lhf = S.lh === 'stride' && !x.hold ? strideFingers(x) : fingerSeq([x.lh], true)[0]; return x; }
export const voiceOne = (c, prev) => fingerOne(voiceChord(c, prev, VO()));

// Partie choisie d'un morceau, ou tout.
function curSt() {
  const p = getProg(); if (S.secProg !== S.prog) { S.sec = 'all'; S.secProg = S.prog; }
  const i = +S.sec; if (S.sec === 'all' || !p.sec || !p.sec[i]) { S.sec = 'all'; return p.st; }
  return p.st.slice(p.sec[i].i, p.sec[i + 1]?.i);
}
export const progList = t => voiceAll(curSt().map(s => mk(S.mode, tonicOf(t, S.mode), s)));
export function rebuild(reset) {
  S.pv = null; S.nt = null;
  G.R = progList(S.tonic);
  if (reset) S.idx = 0;
  S.idx = Math.min(S.idx, G.R.length - 1);
  LATCH.clear(); S.msg = ''; S.fbk = ''; attempt([]);
  if (S.play === 'ear') buildEar();
  if (S.play === 'tech') buildTech();
  if (S.play === 'harmo') { const k = `${S.mode}|${S.prog}|${S.tonic}|${G.R.length}`; if (reset || k !== S.melKey) newMelody(); else hvBuild(); }
  S.tShown = performance.now();
}
export const view = () => S.pv || G.R[S.idx];
export const prevOf = () => S.pv ? G.R[S.idx] : S.idx > 0 ? G.R[S.idx - 1] : (S.loop && G.R.length > 1 ? G.R[G.R.length - 1] : null);
let NX = { k: '', L: [] };
export function nextRound() { const t = nextTon(), k = [t, S.mode, S.prog, VO().voicing, S.inv, S.span, S.lh, S.sec, G.R.length].join(); if (NX.k !== k) NX = { k, L: progList(t) }; return NX.L; }
export function nextOf() {
  if (S.pv || S.build || !['listen', 'practice', 'rhythm', 'solo'].includes(S.play) || !G.R.length) return null;
  if (S.idx < G.R.length - 1) return G.R[S.idx + 1];
  return S.rndKey ? nextRound()[0] : S.loop && G.R.length > 1 ? G.R[0] : null;
}
export const showT = () => helpNow() === 'all' || S.reveal || !['practice', 'rhythm', 'tech'].includes(S.play);
export const showN = () => ['all', 'name'].includes(helpNow()) || S.reveal || !['practice', 'rhythm'].includes(S.play);
export const showR = () => helpNow() !== 'none' || S.reveal || !['practice', 'rhythm'].includes(S.play);
export const tag = (c, i) => showN() ? nmc(c) : showR() ? c.rom : `accord ${i + 1}`;
export const held = () => new Set([...MID, ...KBH, ...LATCH]);
export const jo = () => ({ valid: S.valid, hands: S.hands, hits: new Set(HITS.keys()), carry: CARRY });
// Nouvel accord à trouver : les touches encore tenues viennent de l'accord d'avant, elles ne comptent pas comme des fautes.
export function attempt(played, from = null) {
  clearTimeout(G.ADV); G.ADV = null;
  Object.assign(S, { lock: false, reveal: false, tried: false, missed: false, fresh: false, sub: '', prevPlayed: played, from, wrong: 0 });
  if (!from) S.tourP = { n: 0, err: 0 };
  CARRY.clear(); held().forEach(m => CARRY.add(m)); HITS.clear();
  S.tShown = performance.now();
}
