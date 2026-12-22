// Contrôles : tous les boutons, menus, raccourcis et le panneau déroulant.
import { cfg, MODES } from '../theory.js';
import { $, KB, S, G, GR, MID, KBH, LATCH, CARRY, KDOWN, store, firstOf } from './state.js';
import { save, pickTonic } from './results.js';
import { rebuild, view, attempt } from './round.js';
import { buildEar, earPlay, earNext, earResult } from './ear.js';
import { buildTech, techPlay, newMelody, playMel } from './tech.js';
import { drawStatus } from './panel.js';
import { drawPiano } from './keyboard.js';
import { drawAbout, importJSON, gridGo, gridSave, openProg } from './library.js';
import { drawStats } from './statsview.js';
import { sumUp, SA, drawSave, refreshSnaps, exportAll, whole, showFile, showSnap } from './backup.js';
import { drawSum, render, renderAll } from './render.js';
import { playItem, keyOn, keyOff, keysOff, playing, tStart, tStop } from './player.js';
import { startDrill, leaveDrill } from './practice.js';
import { startCal } from './rhythm.js';
import { onInput, noteOn, noteOff, initMidi } from './input.js';
import { setPlayMode, updateButtons, goto, pickNode, startBuild, endBuild, applyPreset } from './modes.js';
import { saveSet, CT, readCtl, writeCtl, drawSound } from './settings.js';
import { startSession, nextBlock, endSession } from './session.js';
import { pickLevel, INTRO, introI, showIntro, closeIntro } from './intro.js';
import { micOn, micOff } from './mic.js';
import { downloadAll, drawOffline, update } from './offline.js';
import { answer, receive, shareGo } from './share.js';
import * as AU from '../audio.js';
import * as ST from '../store.js';
import * as SRS from '../srs.js';

AU.watch(drawSound);
function onCtl(k) {
  if (k === 'bpm') { $('bpmv').textContent = S.bpm; S.ladder = { good: 0, bad: 0 }; drawSum(); drawStatus(); }
  if (k === 'lat') $('latv').textContent = S.lat;
  if (['vol', 'room', 'sound'].includes(k)) writeCtl(k);
  if (k === 'sound' || k === 'room') AU.ready(S.sound).then(() => { if (!playing() && S.play === 'listen') playItem(view()); });
  if (['voicing', 'inv', 'span', 'lh'].includes(k)) { rebuild(false); render(true); if (playing()) tStart(false); else if (S.play === 'listen') playItem(view()); }
  if (k === 'sol') { cfg.sol = S.sol; renderAll(); }
  if (k === 'help' && S.play === 'practice') { attempt([]); S.msg = ''; }
  if (k === 'beats' && playing()) tStart(false);
  if (['help', 'loop', 'ahead', 'staff', 'ramp', 'rndKey'].includes(k)) { render(true); if (k === 'help') drawStats(); }
  if (k === 'names') drawPiano(false);
  if (k === 'hands' || k === 'valid') { const pl = playing(); S.ladder = { good: 0, bad: 0 }; if (S.play === 'tech') buildTech(); else attempt([]); S.msg = ''; S.fbk = ''; render(true); drawStats(); if (pl) tStart(false); }
  if (k === 'scope' && playing()) tStart(false);
  if (k === 'exo' || k === 'oct') { if (S.tk?.bus) techPlay(); buildTech(); S.msg = ''; S.sub = ''; S.fbk = ''; render(true); drawStats(); }
  if (['earPool', 'earLen', 'earInv', 'earAns'].includes(k) && S.play === 'ear') { S.ear.pair = null; buildEar(); drawStats(); render(true); earPlay(); }
  if (k === 'earMove') render(true);
  saveSet();
}
for (const k of Object.keys(CT)) $(k).addEventListener(CT[k] === 'n' && k !== 'beats' ? 'input' : 'change', () => { S[k] = readCtl(k); onCtl(k); });

$('sessBtn').addEventListener('click', startSession);
$('sessN').addEventListener('click', nextBlock);
$('sessX').addEventListener('click', endSession);
$('sec').addEventListener('change', e => { S.sec = e.target.value; const pl = playing(); rebuild(true); renderAll(); if (pl) tStart(false); });
$('calBtn').addEventListener('click', startCal);
$('show').addEventListener('click', () => {
  if (S.play === 'ear') { earResult(false, null); return; }
  if (S.play !== 'practice' || S.lock) return;
  if (!S.missed) { S.err++; S.streak = 0; } S.missed = S.reveal = true; S.msg = 'Regarde, relâche, puis joue-le.'; render(true);
});
$('mode').addEventListener('change', e => { const nm = e.target.value; leaveDrill(); e = { target: { value: nm } }; S.mode = e.target.value; if (S.build) { S.build = false; G.DRAFT = null; } S.prog = firstOf(S.mode).id; S.del = null; tStop(); rebuild(true); renderAll(); if (S.play === 'ear') earPlay(); });
$('ton').addEventListener('change', e => { const pc = +e.target.value; leaveDrill(); S.tonic = pc; rebuild(false); renderAll(); if (playing()) tStart(false); else if (S.play === 'ear') earPlay(); });
$('rnd').addEventListener('click', () => { leaveDrill(); S.tonic = pickTonic(); rebuild(false); renderAll(); if (playing()) tStart(false); else if (S.play === 'listen') playItem(view()); else if (S.play === 'ear') earPlay(); else if (S.play === 'harmo') playMel(); });
$('prog').addEventListener('change', e => { if (!['__draft', '__drill'].includes(e.target.value)) openProg(e.target.value); });
$('preset').addEventListener('change', e => { applyPreset(e.target.value); e.target.value = ''; });
$('modes').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { setPlayMode(b.dataset.m); drawStats(); if (S.play === 'ear') earPlay(); else if (S.play === 'harmo') playMel(); } });
$('about').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p) { if (S.build) return; S.xio = null; openProg(b.dataset.p); return; }
  const id = b.id;
  if (id === 'bNew') { S.del = null; S.xio = null; startBuild(true); return; }
  if (id === 'bEdit') { S.del = null; S.xio = null; startBuild(false); return; }
  if (id === 'bDel') { const pid = S.prog; if (S.del !== pid) { S.del = pid; drawAbout(); return; } G.CUSTOM = G.CUSTOM.filter(p => p.id !== pid); save({ op: 'del', id: pid }); S.del = null; S.prog = firstOf(S.mode).id; rebuild(true); renderAll(); return; }
  if (id === 'bExp') { S.xio = S.xio === 'exp' ? null : 'exp'; drawAbout(); return; }
  if (id === 'bImp') { S.xio = S.xio === 'imp' ? null : 'imp'; drawAbout(); return; }
  if (id === 'bGrid') { S.xio = S.xio === 'grid' ? null : 'grid'; drawAbout(); $('gTxt')?.focus(); return; }
  if (id === 'gGo') { gridGo(); return; }
  if (id === 'gSave') { gridSave(); return; }
  if (id === 'bShare') { S.xio = S.xio === 'share' ? null : 'share'; drawAbout(); return; }
  if (id === 'shGo') { shareGo(); return; }
  if (id === 'xclose') { S.xio = null; drawAbout(); return; }
  if (id === 'xcopy') { const t = $('xout'); try { await navigator.clipboard.writeText(t.value); $('xmsg').textContent = 'Copié dans le presse-papiers.'; } catch (err) { t.select(); $('xmsg').textContent = 'Copie refusée ici : le texte est sélectionné, copie-le à la main.'; } return; }
  if (id === 'ximp') { const msg = importJSON($('xin').value); S.xio = 'imp'; renderAll(); $('xmsg').textContent = msg; return; }
  if (id === 'bAdd' && G.DRAFT) { G.DRAFT.st.push([1, MODES[S.mode].def[0], 0, '', 1]); rebuild(false); S.idx = G.R.length - 1; drawAbout(); render(true); return; }
  if (id === 'bSave') { endBuild(true); return; }
  if (id === 'bCancel') { endBuild(false); return; }
  if (b.dataset.x !== undefined && G.DRAFT && G.DRAFT.st.length > 1) { G.DRAFT.st.splice(+b.dataset.x, 1); rebuild(false); drawAbout(); render(true); }
});
$('about').addEventListener('change', e => {
  if (e.target.id === 'xfile' && e.target.files[0]) { e.target.files[0].text().then(t => { const msg = importJSON(t); S.xio = 'imp'; renderAll(); $('xmsg').textContent = msg; }); return; }
  if (e.target.id === 'gTon') { GR.tonic = +e.target.value; drawAbout(); return; }
  if (e.target.id === 'gMode') { GR.mode = e.target.value; drawAbout(); return; }
  if (e.target.id === 'gBeats') { GR.beats = +e.target.value; GR.res = null; drawAbout(); return; }
  const s = e.target.closest('select[data-k]'); if (!s || !G.DRAFT) return;
  const i = +s.closest('.brow').dataset.i, k = +s.dataset.k;
  G.DRAFT.st[i][k] = k === 1 ? s.value : +s.value;
  rebuild(false); S.idx = Math.min(i, G.R.length - 1); render(true); playItem(view());
});
$('about').addEventListener('input', e => {
  if (e.target.id === 'gTxt') { GR.txt = e.target.value; if (GR.res) { GR.res = null; $('gSave')?.remove(); $('gGo').classList.add('main'); } }
  if (e.target.id === 'gNm') GR.nm = e.target.value;
  if (e.target.id === 'bname' && G.DRAFT) G.DRAFT.nm = e.target.value; });
$('stats').addEventListener('click', e => {
  const id = e.target.id, p = SA.imp, card = e.target.closest('[data-card]'), pair = e.target.closest('[data-pair]');
  if (card || id === 'sDrill') {
    const L = SRS.cards(G.STATS, Date.now()), q = card ? L.filter(c => c.key === card.dataset.card) : SRS.queue(L);
    if (S.sess) return; if (startDrill(q)) closeDrawer(); return;
  }
  if (pair) { leaveDrill(); S.earPool = 'adapt'; writeCtl('earPool'); setPlayMode('ear'); S.ear.pair = pair.dataset.pair.split(',').map(Number); S.ear.left = 10; buildEar(); render(true); closeDrawer(); earPlay(); return; }
  if (id === 'sSess') startSession();
  else if (id === 'sExp') exportAll();
  else if (id === 'iNo') { SA.imp = null; SA.msg = "Rien n'a été changé."; drawStats(); }
  else if (id === 'iMerge' && p) whole({ op: 'restore', how: 'merge', data: p.data }, 'avant restauration', s => 'Fusion faite : ' + sumUp(s) + '.');
  else if (id === 'iRepl' && p) whole({ op: 'restore', how: 'replace', data: p.data }, 'avant restauration', s => 'Remplacement fait : ' + sumUp(s) + '.');
  else if (id === 'sUndo' && SA.undo) showSnap(SA.undo);
  else if (id === 'sSnapGo') { const k = SA.snaps[+$('sSnap').value]; if (k) showSnap(k); }
  else if (id === 'sReset') {
    if (!S.sdel) { S.sdel = true; drawStats(); return; }
    whole({ op: 'reset' }, 'avant effacement', () => 'Résultats effacés. Tes progressions perso sont gardées.');
  }
});
$('stats').addEventListener('change', e => {
  if (e.target.id === 'cvS') { S.cv.sk = e.target.value; drawStats(); $('cvS').focus(); return; }
  if (e.target.id === 'cvP') { S.cv.per = e.target.value; drawStats(); $('cvP').focus(); return; }
  if (e.target.id === 'sImp' && e.target.files[0]) e.target.files[0].text().then(showFile, () => showFile('')); });
$('saveBar').addEventListener('click', e => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  if (b.dataset.s === 'exp') { exportAll(); return; }
  if (b.dataset.s === 'upd') { update(); return; }
  if (b.dataset.s === 'later') { SA.upd = false; drawSave(); return; }
  if (!SA.first) store.set('cadran.rappel', Date.now() + 7 * 864e5);
  SA.first = null; SA.due = false; drawSave();
});
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) goto(+b.dataset.i); });
$('nodes').addEventListener('click', e => { const g = e.target.closest('[data-d]'); if (g) pickNode(+g.dataset.d, g.dataset.in === '1'); });
$('nodes').addEventListener('keydown', e => { const g = e.target.closest('[data-d]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); pickNode(+g.dataset.d, g.dataset.in === '1'); } });
$('piano').addEventListener('pointerdown', e => {
  const r = e.target.closest('[data-m]'); if (!r) return;
  const m = +r.dataset.m; keyOn('p' + e.pointerId, m);
  const now = performance.now();
  if (S.play === 'practice' || S.play === 'ear' && S.earAns === 'keys') { if (LATCH.has(m) && !S.lock) noteOff(m, LATCH); else noteOn(m, LATCH, now); }
  else if (G.CAL || ['rhythm', 'tech', 'solo'].includes(S.play)) noteOn(m, new Set(), now);
});
$('play').addEventListener('click', () => {
  const m = S.play;
  if (m === 'practice') { playItem(G.R[S.idx]); return; }
  if (m === 'ear') { earPlay(); return; }
  if (m === 'tech') { techPlay(); return; }
  if (m === 'harmo') { if (playing() && !S.horig) tStop(); else { S.horig = false; tStart(false); } return; }
  if (playing()) tStop(); else tStart(true);
});
$('alt').addEventListener('click', () => { if (playing() && S.horig) tStop(); else { S.horig = true; tStart(false); } });
$('prev').addEventListener('click', () => goto(S.idx - 1));
$('next').addEventListener('click', () => goto(S.idx + 1));
$('again').addEventListener('click', () => { if (S.play === 'ear') earNext(); else if (S.play === 'harmo') playMel(); else playItem(view()); });
$('clear').addEventListener('click', () => {
  if (S.play === 'harmo') { tStop(); newMelody(); S.msg = ''; S.fbk = ''; render(true); updateButtons(); playMel(); return; }
  if (S.play === 'tech') { buildTech(); S.msg = ''; S.sub = ''; S.fbk = ''; render(true); return; }
  LATCH.clear(); MID.clear(); KBH.clear(); KDOWN.clear(); attempt([]); S.msg = ''; S.fbk = ''; drawPiano(false); drawStatus();
});
$('midiBtn').addEventListener('click', initMidi);
$('micBtn').addEventListener('click', micOn);
$('micX').addEventListener('click', micOff);
$('offBtn').addEventListener('click', downloadAll);
$('offer').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (b) answer(b.dataset.o); });
window.addEventListener('hashchange', receive);
$('ilev').addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (b) pickLevel(b.dataset.lv); });
$('introBtn').addEventListener('click', () => showIntro(0));
$('inext').addEventListener('click', () => { if (introI < INTRO.length - 1) showIntro(introI + 1); else closeIntro(); });
$('iskip').addEventListener('click', closeIntro);
$('intro').addEventListener('keydown', e => { if (e.key === 'Escape') closeIntro(); });

const typing = t => t && t.closest && t.closest('select,input,textarea');
document.addEventListener('keydown', e => {
  if (!$('intro').hidden || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code in KB) { if (e.repeat) return; e.preventDefault(); const m = 60 + 12 * G.KOCT + KB[e.code]; KDOWN.set(e.code, m); keyOn(e.code, m); noteOn(m, KBH, performance.now()); return; }
  if ((e.code === 'KeyZ' || e.code === 'KeyX') && !e.repeat) { G.KOCT = Math.max(-2, Math.min(1, G.KOCT + (e.code === 'KeyX' ? 1 : -1))); $('koct').textContent = 'Octave du clavier : C' + (4 + G.KOCT) + '.'; return; }
  if (e.target.closest && e.target.closest('button,.node')) return;
  if (e.key === ' ') { e.preventDefault(); $('play').click(); }
  else if (e.key === 'ArrowRight' && !['ear', 'tech'].includes(S.play)) goto(S.idx + 1);
  else if (e.key === 'ArrowLeft' && !['ear', 'tech'].includes(S.play)) goto(S.idx - 1);
});
document.addEventListener('keyup', e => { if (KDOWN.has(e.code)) { const m = KDOWN.get(e.code); KDOWN.delete(e.code); keyOff(e.code); noteOff(m, KBH); } });
// Un clic est bref : la note garde une durée minimale pour qu'on l'entende vraiment.
for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => keyOff('p' + e.pointerId, 0.7));
window.addEventListener('blur', () => { keysOff(); if (KBH.size) { KBH.forEach(m => CARRY.delete(m)); KBH.clear(); KDOWN.clear(); onInput(); } });
const pianoRO = new ResizeObserver(() => { const b = $('pscroll'); if (b.clientWidth + 'x' + Math.max(90, b.clientHeight) !== G.lastW) drawPiano(true); });
pianoRO.observe($('pscroll'));

// ---------- panneau déroulant ----------
function openDrawer(tab) {
  const d = $('drawer'); d.hidden = false; drawOffline(); $('menuBtn').setAttribute('aria-expanded', 'true');
  if (tab) selectTab(tab); else if ($('tab-stats').getAttribute('aria-selected') === 'true') selectTab('stats');
}
export function closeDrawer() { $('drawer').hidden = true; $('menuBtn').setAttribute('aria-expanded', 'false'); }
function selectTab(t) {
  document.querySelectorAll('.dtabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.dpane').forEach(p => { p.hidden = p.dataset.pane !== t; });
  if (t === 'stats') { drawStats(); Promise.all([refreshSnaps(), ST.persisted().then(x => { SA.safe = x; })]).then(drawStats); }
}
$('menuBtn').addEventListener('click', () => $('drawer').hidden ? openDrawer() : closeDrawer());
$('sum').addEventListener('click', () => openDrawer('set'));
$('dclose').addEventListener('click', closeDrawer);
document.querySelector('.dtabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) selectTab(b.dataset.tab); });
document.addEventListener('pointerdown', e => {
  if ($('drawer').hidden || S.build || !$('intro').hidden) return;
  if (e.target.closest('#drawer,#menuBtn,#sum')) return;
  closeDrawer();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('drawer').hidden && $('intro').hidden) { closeDrawer(); $('menuBtn').focus(); } });
