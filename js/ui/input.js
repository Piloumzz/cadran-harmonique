// Notes jouées (MIDI, clavier d'ordinateur, clic) et connexion MIDI.
import { mod12 } from '../theory.js';
import { partOf } from '../judge.js';
import { $, S, G, MID, HITS, CARRY, store } from './state.js';
import { held } from './round.js';
import { earKeys } from './ear.js';
import { techOn } from './tech.js';
import { drawStatus } from './panel.js';
import { drawPiano } from './keyboard.js';
import { PEDALED, keyOn, keyOff, keysOff } from './player.js';
import { check, feel, advance } from './practice.js';
import { soloHit } from './solo.js';
import { rhythmHit } from './rhythm.js';
import * as AU from '../audio.js';

export function onInput() { drawPiano(false); if (S.play === 'practice') check(); else if (S.play === 'ear') earKeys(); }
// Point d'entrée unique des notes jouées. ms : horodatage performance.now ; vel : 0 si l'appareil n'en donne pas.
export function noteOn(m, set, ms, vel = 0) {
  const at0 = AU.now() - Math.max(0, performance.now() - ms) / 1000;
  if (G.CAL) { G.CAL.taps.push(at0); return; }
  if (S.lock) {
    // Dernier doigt du même accord (note doublée aux deux mains, par exemple) : il ne lance pas le suivant.
    if (ms - S.okAt < 250) {
      set.add(m); HITS.set(m, { t: ms / 1000, v: vel });
      const it = G.R[S.idx], k = S.valid === 'exact' ? x => x : mod12, p = partOf(it, S.hands);
      if ([...p.lh, ...p.rh].some(x => k(x) === k(m))) { S.played = [...S.played, m]; feel(it); }
      drawPiano(false); drawStatus(); return;
    }
    advance();
  }
  set.add(m); CARRY.delete(m); HITS.set(m, { t: ms / 1000, v: vel }); S.fresh = true;
  rhythmHit(m, at0); soloHit(m, at0);
  techOn(m, ms / 1000, vel);
  onInput();
}
export function noteOff(m, set) { set.delete(m); if (!held().has(m)) CARRY.delete(m); onInput(); }

// ---------- MIDI ----------
function midiMsg(e) {
  const [st, n, vel] = e.data, c = st & 0xf0;
  if (c === 0xb0 && n === 64) { S.pedal = vel >= 64; if (!S.pedal) [...PEDALED].forEach(id => keyOff(id, 0)); midiStatus(); return; }
  if (c === 0xb0 && (n === 120 || n === 123)) { MID.clear(); keysOff(); onInput(); return; }
  if (c === 0x90 && vel > 0) {
    if (S.echo) keyOn('m' + n, n, 0.03 + vel / 127 * 0.23);
    noteOn(n, MID, e.timeStamp || performance.now(), vel);
  } else if (c === 0x80 || c === 0x90) { keyOff('m' + n, 0.03); noteOff(n, MID); }
}
function midiStatus() {
  if (!G.MIDIA) return;
  let n = 0; G.MIDIA.inputs.forEach(() => n++);
  $('midiSt').textContent = (n ? `${n} entrée${n > 1 ? 's' : ''} MIDI connectée${n > 1 ? 's' : ''}.` : 'Accès accordé, mais aucun clavier détecté : branche-le, il sera pris en compte.') + (S.pedal ? ' Pédale enfoncée (elle prolonge le son, sans compter pour la validation).' : '');
}
function bindMidi() { G.MIDIA.inputs.forEach(inp => { inp.onmidimessage = midiMsg; }); midiStatus(); }
export async function initMidi() {
  if (!navigator.requestMIDIAccess) { $('midiSt').textContent = "Ce navigateur ne gère pas le MIDI (Safari et iPhone notamment). Utilise Chrome ou Edge sur ordinateur, ou le clavier d'ordinateur."; return; }
  try { G.MIDIA = await navigator.requestMIDIAccess(); bindMidi(); G.MIDIA.onstatechange = () => { MID.clear(); keysOff(); bindMidi(); onInput(); }; store.set('cadran.midi', 1); }
  catch (e) { $('midiSt').textContent = "Accès MIDI refusé ici (l'aperçu bloque probablement le MIDI). Ouvre la version GitHub Pages, ou utilise le clavier d'ordinateur."; }
}
