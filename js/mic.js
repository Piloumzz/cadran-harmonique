// Micro : capture, détection d'attaque, analyse. Rien n'est enregistré ni envoyé : le son est analysé sur place, puis oublié.
import { SIZE, chroma } from './listen.js';

let ON = null;
export const listening = () => !!ON;
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) {} };

// frame({ t, age, chroma }) : t = heure de l'attaque (performance.now), age = millisecondes depuis ; chroma() = analyse à la demande. level(0 à 1) : pour le témoin.
export async function start({ frame, level, ended }) {
  stop();
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('micro absent', 'NotFoundError');
  // iOS : le mode « lecture » choisi pour le piano interdit la capture.
  session('play-and-record');
  let stream, ctx;
  try {
    // Les traitements prévus pour la voix déforment le piano.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    ctx = new (window.AudioContext || window.webkitAudioContext)(); await ctx.resume();
  } catch (e) { stream?.getTracks().forEach(t => t.stop()); session('playback'); throw e; }
  const src = ctx.createMediaStreamSource(stream), big = ctx.createAnalyser(), small = ctx.createAnalyser();
  big.fftSize = SIZE; big.smoothingTimeConstant = 0; big.minDecibels = -120; small.fftSize = 1024; src.connect(big); src.connect(small);
  const db = new Float32Array(big.frequencyBinCount), wav = new Float32Array(small.fftSize), hist = [];
  let quiet = 0.01, at = 0;
  const tick = () => {
    small.getFloatTimeDomainData(wav); let s = 0; for (const x of wav) s += x * x;
    const r = Math.sqrt(s / wav.length), now = performance.now(), low = hist.length ? Math.min(...hist) : r;
    // Bruit de fond : descend vite, remonte lentement.
    quiet = r < quiet ? quiet * 0.8 + r * 0.2 : Math.min(0.05, quiet * 1.002);
    if (hist.length > 3 && r > Math.max(0.004, quiet * 3) && r > low * 1.6 && now - at > 150) at = now;
    hist.push(r); if (hist.length > 5) hist.shift();
    level?.(Math.min(1, r * 8));
    const age = now - at; if (at && age >= 240 && age < 1800) frame({ t: at, age, chroma: () => { big.getFloatFrequencyData(db); return chroma(db, ctx.sampleRate / SIZE); } });
  };
  ON = { stream, ctx, iv: setInterval(tick, 45) };
  stream.getAudioTracks()[0].onended = () => { stop(); ended?.(); };
}
export function stop() {
  if (!ON) return; const { stream, ctx, iv } = ON; ON = null;
  clearInterval(iv); stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); ctx.close().catch(() => {}); session('playback');
}
