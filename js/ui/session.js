// Séance guidée.
import { LV } from '../data.js';
import { $, S, G, allP } from './state.js';
import { drawSave } from './backup.js';
import { render } from './render.js';
import { startDrill, leaveDrill } from './practice.js';
import { applySet } from './modes.js';
import { settings } from './settings.js';
import { closeDrawer } from './controls.js';
import * as CO from '../coach.js';
import * as SRS from '../srs.js';

// ---------- séance guidée ----------
let SI = null;
const mmss = x => Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0');
export function startSession() {
  if (S.build) return; leaveDrill();
  const due = SRS.queue(SRS.cards(G.STATS, Date.now())).length;
  const plan = CO.planSession({ min: +S.sessMin, due, stats: G.STATS, days: G.DAYS, progs: allP(), levels: LV, mode: S.mode, tonic: S.tonic, now: Date.now() });
  S.sess = { plan, i: -1, left: 0, n: 0, ok: 0, saved: S.sess ? S.sess.saved : settings() };
  clearInterval(SI); SI = setInterval(() => { if (!S.sess || document.hidden || S.sess.left <= 0) return; S.sess.left--; drawSess(); }, 1000);
  closeDrawer(); drawSave(); nextBlock();
}
export function nextBlock() {
  const x = S.sess; x.i++;
  if (x.i >= x.plan.length) { endSession(); return; }
  const b = x.plan[x.i]; x.left = b.min * 60;
  if (b.drill && startDrill(SRS.queue(SRS.cards(G.STATS, Date.now())))) { drawSess(); return; }
  applySet(b.drill ? { play: 'practice', help: 'auto' } : b.s);
}
export function endSession() {
  const { n, ok, saved } = S.sess; clearInterval(SI); S.sess = null;
  applySet({ ...saved, play: 'listen' }); drawSave(); S.idx = Math.min(saved.idx, G.R.length - 1);
  S.msg = n ? `Séance terminée : ${n} réponse${n > 1 ? 's' : ''}, ${Math.round(ok / n * 100)} % réussies.` : 'Séance arrêtée.';
  render(true);
}
export function drawSess() {
  const x = S.sess, b = x && x.plan[x.i]; $('sess').hidden = !b; if (!b) return;
  $('sessT').textContent = `Séance ${x.i + 1}/${x.plan.length} · ${b.nm} · ${x.left > 0 ? mmss(x.left) : 'temps écoulé'}`;
  $('sessN').textContent = x.i === x.plan.length - 1 ? 'Terminer' : 'Étape suivante';
}
