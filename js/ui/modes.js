// Changement de mode, navigation dans la progression, création, réglages groupés.
import { cfg, MODES } from '../theory.js';
import { PRESETS } from '../data.js';
import { $, PLAY, S, G, LATCH, zero, defChord, normCustom, allP, firstOf, getProg } from './state.js';
import { saveCustom } from './results.js';
import { voiceOne, progList, rebuild, view, attempt } from './round.js';
import { buildEar, earPlay, earAnswer } from './ear.js';
import { buildTech, techPlay, newMelody, playMel, harmoAnswer } from './tech.js';
import { drawAbout, fillSelects } from './library.js';
import { render, renderAll } from './render.js';
import { playItem, playing, tStart, tStop } from './player.js';
import { leaveDrill } from './practice.js';
import { syncControls } from './settings.js';
import { micOff } from './mic.js';
import * as SV from '../save.js';

// ---------- modes ----------
export function setPlayMode(m) {
  if (!PLAY.includes(m)) m = 'listen';
  if (G.DR && m !== 'practice') { const s0 = G.DR.saved; G.DR = null; if (s0) { Object.assign(S, s0); syncControls(); } else S.prog = firstOf(S.mode).id; S.play = 'listen'; rebuild(true); fillSelects(); }
  if (m !== 'practice') micOff();
  S.solo = { n: 0, ok: 0, last: -9 }; const was = S.play === m;
  tStop(true); if (S.tk?.bus) techPlay();
  Object.assign(S, { play: m, ladder: { good: 0, bad: 0 }, msg: '', fbk: '', tried: false, pv: null, reveal: false, lock: false, ok: 0, err: 0, streak: 0, horig: false });
  LATCH.clear(); attempt([]);
  if (!was || m === 'solo') G.R = progList(S.tonic);
  if (m === 'ear') { S.ear.cnt = 0; S.ear.pair = null; buildEar(); }
  if (m === 'tech') buildTech();
  if (m === 'harmo') newMelody();
  if (m === 'rhythm') { S.rg.tot = zero(); S.rg.last = ''; }
  S.tShown = performance.now();
  updateButtons(); render(true);
}
export function updateButtons() {
  const m = S.play, pl = playing();
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  $('play').textContent = { listen: pl ? 'Pause' : 'Lecture', practice: "Écouter l'accord", rhythm: pl ? 'Arrêter' : 'Démarrer', tech: S.tk?.bus ? 'Arrêter' : 'Écouter', ear: 'Réécouter', harmo: pl && !S.horig ? 'Arrêter' : 'Écouter ton harmonisation', solo: pl ? 'Arrêter' : 'Démarrer' }[m];
  $('play').disabled = m === 'harmo' && !pl && S.hans.some(x => !x);
  $('again').textContent = m === 'ear' ? 'Question suivante' : m === 'harmo' ? 'Rejouer la note' : 'Réécouter';
  $('again').hidden = ['rhythm', 'practice', 'tech', 'solo'].includes(m);
  $('clear').hidden = !['practice', 'harmo', 'tech'].includes(m);
  $('clear').textContent = m === 'harmo' ? 'Nouvelle mélodie' : m === 'tech' ? 'Recommencer' : 'Effacer mes notes';
  $('alt').hidden = m !== 'harmo'; $('alt').textContent = pl && S.horig ? 'Arrêter' : "Écouter l'original";
  $('prev').hidden = $('next').hidden = m === 'ear' || m === 'tech';
  document.querySelectorAll('[data-for]').forEach(e => { e.hidden = !e.dataset.for.split(' ').includes(m); });
}
export function goto(i) {
  if (G.DR) return;
  S.pv = null; const n = G.R.length;
  if (i >= n) i = S.loop ? 0 : n - 1;
  if (i < 0) i = S.loop ? n - 1 : 0;
  S.idx = i;
  if (S.play === 'practice') { LATCH.clear(); attempt([]); S.msg = ''; S.fbk = ''; }
  if (S.play === 'harmo') { S.msg = ''; S.fbk = ''; render(true); playMel(); return; }
  if (playing()) { tStart(false); return; }
  render(true);
  if (S.play === 'listen') playItem(view());
}
export function pickNode(d, inn) {
  if (S.build && G.DRAFT) {
    const c = inn ? G.R.find(q => q.d === d && q.f === 'X') : (G.R.find(q => q.d === d && q.f !== 'X') || defChord(d));
    G.DRAFT.st.push(c ? [...c.step] : [d, MODES[S.mode].def[d - 1], 0, '', 1]);
    rebuild(false); S.idx = G.R.length - 1; drawAbout(); render(true); playItem(view()); return;
  }
  if (S.play === 'ear') { earAnswer(d, inn); return; }
  if (S.play === 'harmo') { harmoAnswer(d, inn); return; }
  if (S.play === 'tech') { if (!inn) playItem(voiceOne(defChord(d), null)); return; }
  const n = G.R.length, want = c => c.d === d && (c.f === 'X') === inn;
  for (let k = 1; k <= n; k++) { const j = (S.idx + k) % n; if (want(G.R[j])) { goto(j); return; } }
  const base = inn ? null : defChord(d); if (!base) return;
  const v = voiceOne(base, G.R[S.idx]);
  if (S.play !== 'listen') { playItem(v); return; }
  S.pv = v; render(true); playItem(v);
}
export function startBuild(copy) {
  const p = getProg(); leaveDrill();
  G.DRAFT = { ex: { song: p.song, ton: p.ton, beats: p.beats, sec: p.sec, len: p.st.length }, id: copy ? null : p.custom ? p.id : null, mode: S.mode, lv: 'Mes progressions', nm: copy ? '' : p.custom ? p.nm : '', st: SV.normSteps(p.st), why: '', tip: '', custom: 1 };
  S.prevProg = S.prog; S.prog = '__draft'; S.build = true; tStop(); rebuild(false); renderAll();
}
export function endBuild(save) {
  if (save && G.DRAFT) {
    const nm = (G.DRAFT.nm || '').trim() || 'Ma progression ' + (G.CUSTOM.length + 1);
    const rec = normCustom({ id: G.DRAFT.id || 'c' + Date.now(), mode: S.mode, nm, st: G.DRAFT.st, ...G.DRAFT.ex, sec: G.DRAFT.ex?.len === G.DRAFT.st.length ? G.DRAFT.ex.sec : undefined });
    const i = G.CUSTOM.findIndex(p => p.id === rec.id); if (i >= 0) G.CUSTOM[i] = rec; else G.CUSTOM.push(rec);
    saveCustom(rec); S.prog = rec.id;
  } else S.prog = S.prevProg && allP().some(p => p.id === S.prevProg) ? S.prevProg : firstOf(S.mode).id;
  S.build = false; G.DRAFT = null; rebuild(!save); renderAll();
}
export function applyPreset(id) { const p = PRESETS.find(x => x.id === id); if (p) applySet(p.s); }
export function applySet({ play, ...rest }) {
  G.DR = null;
  if (S.build) { S.build = false; G.DRAFT = null; }
  Object.assign(S, rest);
  if (rest.mode && !rest.prog) S.prog = firstOf(S.mode).id;
  if (!allP().some(x => x.id === S.prog && x.mode === S.mode)) S.prog = firstOf(S.mode).id;
  S.secProg = S.prog; if (rest.sec === undefined) S.sec = 'all';
  cfg.sol = S.sol; syncControls(); rebuild(true);
  setPlayMode(play || S.play); renderAll();
  if (S.play === 'ear') earPlay();
}
