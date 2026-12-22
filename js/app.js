// Démarrage : lit la sauvegarde, puis affiche.
import { cfg } from './theory.js';
import { S0, S, G, store, normCustom, allP, firstOf, getProg } from './ui/state.js';
import { rebuild } from './ui/round.js';
import { drawRing } from './ui/wheel.js';
import { SA, drawSave, adopt } from './ui/backup.js';
import { renderAll } from './ui/render.js';
import { playing, pump } from './ui/player.js';
import { initMidi } from './ui/input.js';
import { setPlayMode } from './ui/modes.js';
import { flushSet, sane, syncControls } from './ui/settings.js';
import { showIntro } from './ui/intro.js';
import * as SV from './save.js';
import * as ST from './store.js';

// ---------- démarrage ----------
document.body.inert = true;
const BOOT = await ST.open({ onWarn: w => { if (w === SA.warn) return; SA.warn = w; drawSave(); }, onSync: adopt });
G.STATS = BOOT.state.stats; G.DAYS = BOOT.state.days; G.CUSTOM = BOOT.state.custom.map(normCustom);
SA.first = BOOT.warn; SA.due = SV.backupDue({ days: G.DAYS, last: store.get('cadran.export', 0), snooze: store.get('cadran.rappel', 0), now: Date.now() });
document.body.inert = false;
function start(d) {
  const src = d && typeof d === 'object' && Object.keys(d).length ? d : store.get('cadran.settings', null) || {};
  Object.assign(S, sane(src)); S.secProg = S.prog; S.cald = !!store.get('cadran.cal', 0);
  if (src.build && src.draft && SV.validSteps(src.draft.st)) {
    G.DRAFT = { id: src.draft.id || null, nm: String(src.draft.nm || ''), st: SV.normSteps(src.draft.st), mode: S.mode, lv: 'Mes progressions', why: '', tip: '', custom: 1 };
    S.build = true; S.prog = '__draft'; S.prevProg = src.prevProg || null;
  } else if (!allP().some(p => p.id === S.prog)) S.prog = firstOf(S.mode).id;
  if (!S.build) S.mode = getProg().mode;
  cfg.sol = S.sol; syncControls(); drawRing();
  const pm = S.play; S.play = 'listen'; rebuild(false);
  S.idx = Math.min(Math.max(0, S.idx | 0), G.R.length - 1);
  setPlayMode(pm); renderAll();
  drawSave();
  if (store.get('cadran.midi', 0)) initMidi();
  if (!store.get('cadran.intro', 0)) showIntro(0);
}
document.addEventListener('visibilitychange', () => { if (playing()) pump(); if (document.hidden) flushSet(); });
window.addEventListener('pagehide', flushSet);
window.claude?.hot?.snapshot?.(() => { const o = {}; for (const k of Object.keys(S0)) o[k] = S[k]; o.build = S.build; o.draft = G.DRAFT && { id: G.DRAFT.id, nm: G.DRAFT.nm, st: G.DRAFT.st }; o.prevProg = S.prevProg; return o; });
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
// Hors ligne : l'application et les pianos déjà entendus restent disponibles sans connexion.
try { navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch (e) {}
