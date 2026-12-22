// Oreille et Harmoniser.
import { mk } from '../theory.js';
import { voiceChord } from '../voicing.js';
import { judge } from '../judge.js';
import { S, G, LATCH, CARRY, ton, nmc, tname, modeLow, defChord, VO } from './state.js';
import { stat, randTonic } from './results.js';
import { voiceAll, fingerOne, voiceOne, rebuild, held, attempt } from './round.js';
import { drawStatus } from './panel.js';
import { fillSelects } from './library.js';
import { drawStats } from './statsview.js';
import { render } from './render.js';
import { preview, playItem } from './player.js';
import * as AU from '../audio.js';
import * as CO from '../coach.js';

// ---------- oreille & harmonisation ----------
export const roms = () => [1, 2, 3, 4, 5, 6, 7].map(d => defChord(d).rom);
export const earK = () => S.earAns === 'keys' ? 'ek' : 'e';
const earSet = () => S.ear.pair || CO.earPool(G.STATS, S.mode, roms(), earK());
export function buildEar() {
  let pool;
  if (S.earPool === 'prog') { const seen = new Set(); pool = G.R.filter(c => { const k = c.d + c.q + c.alt; if (seen.has(k)) return false; seen.add(k); return true; }).map(c => mk(S.mode, ton(), c.step)); }
  else pool = (S.earPool === 'adapt' ? [...earSet()].sort() : [1, 2, 3, 4, 5, 6, 7]).map(defChord);
  G.EAR = voiceAll(pool, false);
  pickEar();
}
const rnd = n => Math.floor(Math.random() * n);
function earVoice(list) {
  if (list.length > 1) return voiceAll(list);
  const c = list[0], inv = S.earInv && S.voicing !== 'shell' ? rnd(c.close.length) : 'auto';
  const v = voiceChord(c, null, { ...VO(), voicing: S.voicing === 'open' ? 'open' : S.earInv && S.voicing !== 'shell' ? 'close' : S.voicing, inv });
  if (S.earInv && rnd(2)) { v.rh = v.rh.map(m => m + 12); }
  return [fingerOne(v)];
}
function pickEar() {
  const n = +S.earLen; let list;
  if (S.earPool === 'prog') {
    if (n === 1) { let i; do i = rnd(G.EAR.length); while (G.EAR.length > 1 && G.EAR[i].rom === S.ear.last); list = [mk(S.mode, ton(), G.EAR[i].step)]; }
    else { const o = rnd(G.R.length); list = [...Array(Math.min(n, Math.max(2, G.R.length)))].map((_, i) => mk(S.mode, ton(), G.R[(o + i) % G.R.length].step)); }
  } else {
    // Le tirage revient vers les degrés ratés, anciens ou jamais entendus.
    const set = S.earPool === 'adapt' ? earSet() : [1, 2, 3, 4, 5, 6, 7], w = CO.earWeights(G.STATS, S.mode, roms(), set, Date.now(), earK());
    list = CO.earWalk(S.mode, S.ear.pair ? 1 : n, S.ear.pair ? 0 : S.ear.last, Math.random, w).map(defChord);
  }
  S.ear = { Q: earVoice(list), pair: S.ear.pair, left: S.ear.left, pos: 0, ans: false, res: [], last: S.earPool === 'prog' ? list[0].rom : list[0].d, cnt: S.ear.cnt };
  S.msg = ''; S.fbk = ''; attempt([]);
}
const BEAT = 1.25;
export function earPlay() {
  if (!AU.ensure() || !S.ear.Q.length) return;
  const b = preview(); let t = AU.now() + 0.05;
  if (S.earCad) {
    // Nouvelle tonalité : cadence complète pour l'installer, sinon simple rappel de la tonique.
    const ref = S.earMove && S.ear.cnt % 5 === 0 && !S.ear.res.length ? [1, 4, 5, 1] : [1];
    voiceAll(ref.map(defChord)).forEach(v => { playItem(v, t, 0.84, b); t += 0.8; }); t += 0.45;
  }
  S.ear.Q.forEach((q, i) => playItem(q, t + i * BEAT, S.ear.Q.length > 1 ? BEAT * 1.04 : 1.8, b));
}
export function earNext() {
  if (S.ear.ans) S.ear.cnt++;
  if (S.ear.pair && S.ear.ans && --S.ear.left <= 0) { S.ear.pair = null; buildEar(); S.msg = 'Paire terminée, retour à tous tes degrés.'; render(true); drawStats(); earPlay(); return; }
  if (S.earMove && S.ear.ans && S.ear.cnt % 5 === 0) {
    S.tonic = randTonic(); rebuild(false); fillSelects(); drawStats(); S.msg = `Nouvelle tonalité : ${tname(S.tonic)} ${modeLow()}.`;
  } else if (S.earPool === 'adapt' && !S.ear.pair && earSet().length > G.EAR.length) { buildEar(); S.msg = 'Nouveau degré à reconnaître : ' + G.EAR.map(c => c.rom).join(', ') + '.'; }
  else pickEar();
  render(true); earPlay();
}
export function earAnswer(d, inn) {
  const e = S.ear; if (e.ans) return;
  const q = e.Q[e.pos], ok = q.d === d && (q.f === 'X') === inn;
  earResult(ok, ok || inn ? null : d);
}
// Répondre au clavier : retrouver l'accord entendu, dans n'importe quel renversement.
export function earKeys() {
  const e = S.ear; if (S.earAns !== 'keys' || e.ans || !S.fresh) return;
  const q = e.Q[e.pos], it = { rh: q.tones.map(p => 60 + p), lh: [] }, H = held(), J = judge(it, H, { valid: 'notes', hands: 'rh', carry: CARRY });
  if (!H.size) { S.tried = false; return; }
  if (J.ok) { const good = !S.missed; LATCH.clear(); earResult(good, null); if (!S.ear.ans) attempt([]); return; }
  if (J.extra.length && !S.tried) { S.tried = S.missed = true; S.fbk = 'bad'; S.msg = "Pas tout à fait : une note n'est pas dans l'accord. Cherche encore, ou montre la réponse."; drawStatus(); }
}
export function earResult(ok, d) {
  const e = S.ear, q = e.Q[e.pos], many = e.Q.length > 1, wrong = d ? defChord(d) : null;
  stat(`${earK()}|${S.mode}|${q.rom}`, ok, 0, wrong ? { cf: wrong.rom } : {}); e.res.push(ok); e.pos++;
  if (ok) S.ok++; else S.err++;
  e.ans = e.pos >= e.Q.length;
  const all = e.res.every(Boolean), good = e.ans ? all : ok;
  S.streak = ok ? S.streak + 1 : 0; S.fbk = good ? 'ok' : 'bad';
  S.msg = (ok ? 'Juste' : "Non : c'était") + (ok ? ' : ' : ' ') + `${q.rom} (${nmc(q)}).` + (many && !e.ans ? ` Accord ${e.pos + 1} sur ${e.Q.length} ?` : many && e.ans ? ` Enchaînement : ${e.Q.map(c => c.rom).join(' – ')}.` : '');
  // Erreur : ta réponse, puis la bonne, pour entendre la différence.
  if (!ok) setTimeout(() => {
    if (S.play !== 'ear' || S.ear !== e || !AU.ensure()) return;
    const b = preview(), t = AU.now() + 0.05; if (wrong) playItem(voiceOne(wrong, null), t, 0.95, b); playItem(q, t + (wrong ? 1.15 : 0), 1.6, b);
  }, 250);
  if (wrong && !many) S.msg += ` Écoute la différence : ${wrong.rom}, puis ${q.rom}.`;
  render(true); drawStats();
  if (e.ans && all) setTimeout(() => { if (S.play === 'ear' && S.ear === e) earNext(); }, many ? 2400 : 1600);
}
