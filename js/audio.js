// Son : pianos enregistrés (à queue et droit), piano électrique, métronome, acoustique de la pièce.
// Une synthèse simple prend le relais tant que les enregistrements ne sont pas arrivés.
import { INSTR, force, pick, order, shape, damp, fileOf } from './bank.js';

let AC = null, OUT = null, COMP = null, CONV = null, WET = null, NZ = null, WB = null, WW = null;
let VOL = 0.8, ROOM = 'salon';
export const isSampled = inst => INSTR.includes(inst);

// ---------- chargement ----------
let BUF = new Map(), PEND = new Map(), QUEUE = [], INST = null, BUSY = 0, FAILS = 0, WAITERS = [], onProg = () => {};
let DEC = null;
// Un contexte hors ligne décode sans attendre un geste de l'utilisateur : le piano est prêt avant le premier clic.
const decoder = () => DEC || (DEC = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, 44100));
const decode = ab => new Promise((ok, ko) => { const p = decoder().decodeAudioData(ab, ok, ko); if (p && p.catch) p.catch(ko); });
// Certains navigateurs laissent le silence ajouté par le MP3 en tête de fichier : on le saute, sinon l'attaque arrive en retard.
function onset(b) {
  const d = b.getChannelData(0), e = b.numberOfChannels > 1 ? b.getChannelData(1) : d, n = Math.min(d.length, Math.floor(b.sampleRate * 0.12));
  for (let i = 0; i < n; i++) if (Math.abs(d[i]) + Math.abs(e[i]) > 0.012) return Math.max(0, i / b.sampleRate - 0.002);
  return 0;
}
export function progress() {
  const L = INST ? order(INST) : []; return { inst: INST, done: L.filter(k => BUF.has(k)).length, total: L.length, failed: FAILS > 0 && !BUSY && !QUEUE.length };
}
export const watch = fn => { onProg = fn; };
// Prêt : toutes les notes fortes de l'étendue courante. La nuance douce peut finir d'arriver pendant le jeu.
export const isReady = inst => !isSampled(inst) || (inst === INST && order(inst).filter(k => k.startsWith('loud')).every(k => BUF.has(k)));
function settle() {
  const end = !BUSY && !QUEUE.length;
  WAITERS = WAITERS.filter(w => { if (end || isReady(w.inst)) { w.ok(); return false; } return true; });
  onProg(progress());
}
function next() {
  while (BUSY < 6 && QUEUE.length) {
    const key = QUEUE.shift(), inst = INST; if (BUF.has(key) || PEND.has(key)) continue;
    BUSY++; PEND.set(key, 1);
    fetch(new URL('../' + fileOf(inst, key), import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(decode)
      .then(b => { if (inst === INST) BUF.set(key, { b, on: onset(b) }); }, () => { if (inst === INST) FAILS++; })
      .finally(() => { BUSY--; if (inst === INST) PEND.delete(key); next(); settle(); });
  }
}
export function load(inst) {
  if (!isSampled(inst)) return;
  // Un seul piano en mémoire à la fois : une fois décodé, il pèse plus de 100 Mo.
  if (inst !== INST) { INST = inst; BUF = new Map(); PEND = new Map(); }
  FAILS = 0; QUEUE = order(inst).filter(k => !BUF.has(k) && !PEND.has(k)); next(); settle();
}
export function ready(inst, ms = 6000) {
  if (isReady(inst)) return Promise.resolve();
  if (inst !== INST || (!BUSY && !QUEUE.length)) load(inst);
  return new Promise(ok => { WAITERS.push({ inst, ok }); setTimeout(ok, ms); });
}

// ---------- sortie ----------
const ROOMS = { sec: [0.35, 0.05], salon: [0.9, 0.15], salle: [2.4, 0.24] };
// Réponse de pièce : quelques premières réflexions, puis une queue dont les aigus s'éteignent plus vite que les graves.
function impulse(ctx, sec) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr), pre = Math.floor(sr * (0.006 + 0.006 * sec));
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let y = 0;
    for (let i = pre; i < n; i++) {
      const x = (i - pre) / (n - pre), a = 0.55 * (1 - x) ** 2 + 0.04;
      y += a * ((Math.random() * 2 - 1) - y); d[i] = y * Math.exp(-6.9 * x) * Math.min(1, (i - pre) / (sr * 0.012));
    }
    for (let k = 0; k < 6; k++) { const i = pre + Math.floor(sr * (0.004 + 0.007 * k + 0.004 * Math.random())); if (i < n) d[i] += (Math.random() < 0.5 ? -1 : 1) * 0.35 * 0.75 ** k; }
  }
  return b;
}
export function setRoom(r) {
  ROOM = ROOMS[r] ? r : 'salon'; if (!AC) return;
  CONV.buffer = impulse(AC, ROOMS[ROOM][0]); WET.gain.value = ROOMS[ROOM][1];
}
export function setVolume(pct) { VOL = Math.min(100, Math.max(0, pct)) / 100; if (AC) OUT.gain.setTargetAtTime(3.2 * VOL ** 2, AC.currentTime, 0.02); }

// Construit la chaîne de sortie sur un contexte donné (temps réel, ou hors ligne pour les tests).
export function mount(ctx) {
  AC = ctx; COMP = AC.createDynamicsCompressor(); WET = AC.createGain(); OUT = AC.createGain();
  // Simple garde-fou contre la saturation : un compresseur marqué ferait pomper le son à chaque changement d'accord.
  COMP.threshold.value = -8; COMP.knee.value = 8; COMP.ratio.value = 8; COMP.attack.value = 0.002; COMP.release.value = 0.18;
  CONV = AC.createConvolver(); setRoom(ROOM); OUT.gain.value = 3.2 * VOL ** 2;
  OUT.connect(COMP); OUT.connect(CONV); CONV.connect(WET); WET.connect(COMP); COMP.connect(AC.destination);
  const nl = Math.floor(AC.sampleRate * 0.04); NZ = AC.createBuffer(1, nl, AC.sampleRate);
  const nd = NZ.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nl);
  const wave = fn => { const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = fn(k); return AC.createPeriodicWave(re, im); };
  WB = wave(k => (k === 1 ? 1 : 0.55 / k ** 1.15) * (k % 8 === 0 ? 0.25 : 1));
  WW = wave(k => [0, 1, 0.42, 0.2, 0.09, 0.05, 0.025][k] || 0);
}
export function ensure() {
  try {
    if (!AC) {
      // iOS : sans cela, l'interrupteur « silencieux » coupe aussi le piano.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      mount(new (window.AudioContext || window.webkitAudioContext)());
    }
    if (AC.state !== 'running' && !AC.startRendering) AC.resume();
  } catch (e) { AC = null; }
  return AC;
}
export const now = () => (AC ? AC.currentTime : 0);
export const latency = () => (AC ? (AC.outputLatency || AC.baseLatency || 0) : 0);
// Un bus par lecture, pour pouvoir l'éteindre d'un coup. La voie « dry » (métronome) évite la réverbération.
export function bus() { const g = AC.createGain(); g.connect(OUT); g.dry = AC.createGain(); g.dry.connect(COMP); return g; }
export function fade(b, t, tau = 0.09) {
  if (!b || !AC) return;
  b.gain.setTargetAtTime(0, t ?? AC.currentTime, tau); b.dry.gain.setTargetAtTime(0, t ?? AC.currentTime, 0.01);
  setTimeout(() => { b.disconnect(); b.dry.disconnect(); }, Math.max(0, ((t ?? AC.currentTime) - AC.currentTime + tau * 12) * 1000));
}

// ---------- voix ----------
function sampled(m, t, vel, out) {
  const v = force(vel), has = k => BUF.has(k), best = pick(INST, m, v), p = pick(INST, m, v, has);
  if (!BUF.has(best.key) && !PEND.has(best.key)) { QUEUE.unshift(best.key); next(); }
  if (!p) return null;
  const s = AC.createBufferSource(), lp = AC.createBiquadFilter(), { b, on } = BUF.get(p.key), sh = shape(m, v, p.layer);
  s.buffer = b; s.playbackRate.value = p.rate; lp.type = 'lowpass'; lp.Q.value = 0; lp.frequency.value = Math.min(sh.cut, AC.sampleRate * 0.49);
  const g = sh.gain * (0.95 + Math.random() * 0.1);
  // Micros à 12 cm des cordes : l'attaque domine. On remonte un peu la tenue, comme au mixage d'un disque.
  out.gain.setValueAtTime(g, t); out.gain.setTargetAtTime(g * 1.8, t + 0.15, 0.9);
  s.connect(lp); lp.connect(out); s.start(t, on);
  return [s];
}
function synth(m, t, vel, out) {
  const f = 440 * 2 ** ((m - 69) / 12), ks = Math.min(1, Math.max(0, (m - 21) / 87)), v = Math.min(1, vel / 0.22), a = vel * 0.6, src = [];
  const lp = AC.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(16000, f * (6 + 10 * v) + 1500), t);
  lp.frequency.setTargetAtTime(Math.max(600, f * 3), t + 0.02, 0.5);
  lp.connect(out);
  const longT = 0.6 + 3.4 * (1 - ks) ** 1.5, shortT = 0.12 + 0.35 * (1 - ks);
  const layer = (w, det, amp, tau) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.setPeriodicWave(w); o.frequency.value = f; o.detune.value = det;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, tau);
    o.connect(g); g.connect(lp); o.start(t); o.stop(t + longT * 7); src.push(o);
  };
  layer(WB, -2, a * 0.55, shortT); layer(WB, 2.5, a * 0.35, shortT * 1.4); layer(WW, 0, a * 0.7, longT); layer(WW, 1.2, a * 0.25, longT * 0.8);
  const n = AC.createBufferSource(), bp = AC.createBiquadFilter(), ng = AC.createGain();
  n.buffer = NZ; bp.type = 'bandpass'; bp.frequency.value = Math.min(5000, f * 4 + 1200); bp.Q.value = 0.8; ng.gain.value = a * 0.35 * v;
  n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t);
  return src;
}
function ep(m, t, vel, out) {
  const f = 440 * 2 ** ((m - 69) / 12), g = AC.createGain(), lp = AC.createBiquadFilter(), o1 = AC.createOscillator(), o2 = AC.createOscillator(), g2 = AC.createGain();
  o1.type = 'triangle'; o1.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.003; g2.gain.value = 0.22;
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 8), t); lp.frequency.exponentialRampToValueAtTime(Math.max(500, f * 2.5), t + 1.2);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.42, t + 0.006); g.gain.exponentialRampToValueAtTime(vel * 0.16, t + 0.9);
  g.gain.setTargetAtTime(0, t + 0.9, 1.6);
  o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
  o1.start(t); o2.start(t); o1.stop(t + 12); o2.stop(t + 12);
  return [o1, o2];
}

const RING = new WeakMap();   // sortie → note → voix en cours
// Joue une note. dur = Infinity : elle tient jusqu'à release(). Une corde n'existe qu'une fois : rejouer la même note étouffe la précédente.
// Le micro ne doit pas prendre l'application pour le joueur.
let QUIET = 0;
export const sounding = () => !!AC && AC.currentTime < QUIET;
export function tone(m, t, dur, vel, dest, voice = 'grand') {
  if (!AC) return null;
  QUIET = Math.max(QUIET, t + (Number.isFinite(dur) ? dur : 1) + 0.4);
  const to = dest || OUT, out = AC.createGain(), S = RING.get(to) || new Map(); RING.set(to, S);
  S.get(m)?.release(t, 0.035);
  out.connect(to);
  const src = voice === 'ep' ? ep(m, t, vel, out) : (voice === INST && sampled(m, t, vel, out)) || synth(m, t, vel, out);
  const V = { t, end: Infinity, release(at, tau = voice === 'ep' ? 0.12 : damp(m)) {
    at = Math.max(at, t + 0.02); if (at >= V.end) return;
    V.end = at; out.gain.cancelScheduledValues(at); out.gain.setTargetAtTime(0, at, tau);
    src.forEach(s => { try { s.stop(at + tau * 9); } catch (e) {} });
  } };
  src[0].onended = () => { out.disconnect(); if (S.get(m) === V) S.delete(m); };
  S.set(m, V);
  if (Number.isFinite(dur)) V.release(t + dur);
  return V;
}
export function click(t, acc, dest) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.value = acc ? 1760 : 1180;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(acc ? 0.2 : 0.12, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g); g.connect(dest?.dry || COMP); o.start(t); o.stop(t + 0.06);
}
