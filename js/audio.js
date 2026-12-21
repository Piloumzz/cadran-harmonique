// Son : piano de synthèse (couches qui s'éteignent à des vitesses différentes, attaque de marteau), piano électrique, métronome.
let AC = null, OUT = null, NZ = null, WB = null, WW = null;
export const A = { get ctx() { return AC; } };

export function ensure() {
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const comp = AC.createDynamicsCompressor(), rv = AC.createConvolver(), wet = AC.createGain();
      const len = Math.floor(AC.sampleRate * 2.4), b = AC.createBuffer(2, len, AC.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      rv.buffer = b; wet.gain.value = 0.2; OUT = AC.createGain(); OUT.gain.value = 0.75;
      OUT.connect(comp); OUT.connect(rv); rv.connect(wet); wet.connect(comp); comp.connect(AC.destination);
      const nl = Math.floor(AC.sampleRate * 0.04); NZ = AC.createBuffer(1, nl, AC.sampleRate);
      const nd = NZ.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nl);
      const wave = fn => { const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = fn(k); return AC.createPeriodicWave(re, im); };
      WB = wave(k => (k === 1 ? 1 : 0.55 / k ** 1.15) * (k % 8 === 0 ? 0.25 : 1));
      WW = wave(k => [0, 1, 0.42, 0.2, 0.09, 0.05, 0.025][k] || 0);
    }
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
  return AC;
}
export const now = () => (AC ? AC.currentTime : 0);
export const latency = () => (AC ? (AC.outputLatency || AC.baseLatency || 0) : 0);
export function bus() { const g = AC.createGain(); g.connect(OUT); return g; }

function piano(m, t, dur, vel, dest) {
  const f = 440 * 2 ** ((m - 69) / 12), ks = Math.min(1, Math.max(0, (m - 21) / 87)), v = Math.min(1, vel / 0.22), a = vel * 0.6;
  const out = AC.createGain(), lp = AC.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(16000, f * (6 + 10 * v) + 1500), t);
  lp.frequency.setTargetAtTime(Math.max(600, f * 3), t + 0.02, 0.5);
  lp.connect(out); out.connect(dest || OUT);
  const end = t + dur + 1.2, longT = 0.6 + 3.4 * (1 - ks) ** 1.5, shortT = 0.12 + 0.35 * (1 - ks);
  const layer = (w, det, amp, tau) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.setPeriodicWave(w); o.frequency.value = f; o.detune.value = det;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, tau);
    o.connect(g); g.connect(lp); o.start(t); o.stop(end);
  };
  layer(WB, -2, a * 0.55, shortT); layer(WB, 2.5, a * 0.35, shortT * 1.4); layer(WW, 0, a * 0.7, longT); layer(WW, 1.2, a * 0.25, longT * 0.8);
  const n = AC.createBufferSource(), bp = AC.createBiquadFilter(), ng = AC.createGain();
  n.buffer = NZ; bp.type = 'bandpass'; bp.frequency.value = Math.min(5000, f * 4 + 1200); bp.Q.value = 0.8; ng.gain.value = a * 0.35 * v;
  n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t);
  out.gain.setValueAtTime(1, t); out.gain.setTargetAtTime(0, t + dur, 0.1);
}
function ep(m, t, dur, vel, dest) {
  const f = 440 * 2 ** ((m - 69) / 12), g = AC.createGain(), lp = AC.createBiquadFilter(), o1 = AC.createOscillator(), o2 = AC.createOscillator(), g2 = AC.createGain(), dk = Math.min(0.9, dur * 0.6);
  o1.type = 'triangle'; o1.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.003; g2.gain.value = 0.22;
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 8), t); lp.frequency.exponentialRampToValueAtTime(Math.max(500, f * 2.5), t + 1.2);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.exponentialRampToValueAtTime(vel * 0.35, t + dk);
  g.gain.setTargetAtTime(vel * 0.08, t + dk, 1.2); g.gain.setTargetAtTime(0.0001, t + dur, 0.18);
  o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(dest || OUT);
  o1.start(t); o2.start(t); o1.stop(t + dur + 1.4); o2.stop(t + dur + 1.4);
}
export function tone(m, t, dur, vel, dest, voice = 'piano') { if (!AC) return; (voice === 'ep' ? ep : piano)(m, t, dur, vel, dest); }
export function click(t, acc, dest) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.value = acc ? 1760 : 1180;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(acc ? 0.32 : 0.2, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g); g.connect(dest || OUT); o.start(t); o.stop(t + 0.06);
}
