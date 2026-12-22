// Réglages : lien avec les menus, conservation d'une visite à l'autre.
import { $, S0, S, G, store } from './state.js';
import * as AU from '../audio.js';
import * as CO from '../coach.js';

// ---------- réglages gardés d'une visite à l'autre ----------
let SET = null;
export const settings = () => Object.fromEntries(Object.keys(S0).map(k => [k, S[k]]));
export function saveSet() { if (S.sess || S.build || G.DR) return; clearTimeout(SET); SET = setTimeout(flushSet, 300); }
// Aussi en quittant la page : un réglage changé juste avant ne doit pas se perdre.
export function flushSet() { if (SET === null) return; clearTimeout(SET); SET = null; if (!S.sess && !S.build && !G.DR) store.set('cadran.settings', settings()); }
// Ne garde que des valeurs du bon type et réellement proposées par l'interface.
export function sane(src) {
  const o = {};
  for (const k of Object.keys(S0)) {
    const v = src[k]; if (typeof v !== typeof S0[k] || (typeof v === 'number' && !Number.isFinite(v))) continue;
    const e = CT[k] === 's' || k === 'beats' ? $(k) : null; if (e && ![...e.options].some(x => x.value === String(v))) continue;
    o[k] = k === 'bpm' ? Math.min(180, Math.max(40, Math.round(v))) : k === 'lat' ? Math.min(300, Math.max(-300, v)) : k === 'vol' ? Math.min(100, Math.max(0, Math.round(v))) : v;
  }
  if (!CO.isMode(o.mode)) delete o.mode;
  if (!(Number.isInteger(o.tonic) && o.tonic >= 0 && o.tonic < 12)) delete o.tonic;
  return o;
}

// ---------- contrôles ----------
export const CT = { bpm: 'n', beats: 'n', lat: 'n', vol: 'n', sus: 'c', metro: 'c', countin: 'c', arp: 'c', loop: 'c', eighths: 'c', swing: 'c', names: 'c', rndKey: 'c', weak: 'c', acc: 'c', earCad: 'c', echo: 'c', ahead: 'c', staff: 'c', ramp: 'c', earMove: 'c', earInv: 'c',
  rhr: 's', sound: 's', room: 's', voicing: 's', inv: 's', span: 's', lh: 's', help: 's', earPool: 's', earLen: 's', valid: 's', hands: 's', scope: 's', exo: 's', oct: 's', sol: 'b', gap: 'c', mpat: 's', tight: 's', earAns: 's', sessMin: 's' };
export const readCtl = k => { const e = $(k), t = CT[k]; return t === 'c' ? e.checked : t === 'n' ? +e.value : t === 'b' ? e.value === '1' : e.value; };
export function writeCtl(k) {
  const e = $(k), t = CT[k], v = S[k];
  if (t === 'c') e.checked = !!v; else if (t === 'b') e.value = v ? '1' : '0'; else e.value = String(v);
  if (k === 'bpm') $('bpmv').textContent = v;
  if (k === 'lat') $('latv').textContent = v;
  if (k === 'vol') { $('volv').textContent = v; AU.setVolume(v); }
  if (k === 'room') AU.setRoom(v);
  if (k === 'sound') { AU.load(v); drawSound(); }
}
export function drawSound() {
  const p = AU.progress(), el = $('sndSt');
  el.textContent = !AU.isSampled(S.sound) || p.done === p.total ? '' : p.failed ? 'Piano non chargé (connexion ?) : son de synthèse en attendant.' : `Chargement du piano : ${Math.round(p.done / p.total * 100)} %`;
}
export const syncControls = () => Object.keys(CT).forEach(writeCtl);
