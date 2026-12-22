// Jouer : validation, aide qui s'efface, révision des passages.
import { mod12 } from '../theory.js';
import { judge, partOf, legato } from '../judge.js';
import { S, G, LATCH, HITS, CARRY, labm, pcn, tname, modeLow, noOct, firstOf } from './state.js';
import { save, stat, kA, levelAt, HELPNM, kP, kL, passage, nextTon } from './results.js';
import { rebuild, showT, held, jo, attempt } from './round.js';
import { drawStatus } from './panel.js';
import { fillSelects } from './library.js';
import { cardNm, drawStats } from './statsview.js';
import { plur } from './backup.js';
import { render, renderAll } from './render.js';
import { tStop } from './player.js';
import { setPlayMode, applySet } from './modes.js';
import { settings, syncControls } from './settings.js';
import { nextBlock } from './session.js';
import * as CO from '../coach.js';
import * as SRS from '../srs.js';

// ---------- validation : Jouer ----------
export function check() {
  if (S.play !== 'practice' || S.lock || !G.R.length) return;
  const it = G.R[S.idx], H = held(), J = judge(it, H, jo());
  const nameOf = x => S.valid === 'exact' ? labm(x, it) : pcn(it, x), names = a => a.map(nameOf).join(', ');
  if (!S.fresh) { S.fbk = ''; S.msg = J.ok ? 'Mêmes touches : rejoue au moins une note.' : ''; drawStatus(); return; }
  if (!H.size) { S.tried = false; S.msg = ''; S.fbk = ''; S.sub = ''; drawStatus(); return; }
  if (J.ok) {
    const now = performance.now(), g = legato(S.prevPlayed, it, CARRY, jo());
    if (g.common && !G.DR) stat(kL(), g.kept === g.common, 0, {}, false);
    S.leg = g.common ? `legato : ${g.kept} note${g.kept > 1 ? 's' : ''} commune${g.kept > 1 ? 's' : ''} tenue${g.kept > 1 ? 's' : ''} sur ${g.common}` : '';
    succeed(it, { now, ms: now - S.tShown, played: J.played }); return;
  }
  if (J.extra.length) {
    if (!S.tried) { S.err++; S.streak = 0; S.tried = true; S.missed = true; S.wrong++; }
    S.fbk = 'bad';
    // Deux essais ratés : on montre la réponse plutôt que de laisser chercher au hasard.
    if (S.wrong >= 2 && !S.reveal) { S.reveal = true; render(false); }
    S.msg = showT() ? 'En trop : ' + names(J.extra) + (J.miss.length ? ' · il manque : ' + names(J.miss) : '') : (S.valid === 'exact' ? 'Pas les bonnes touches.' : "Une note n'appartient pas à l'accord.");
  } else if (J.miss.length) { S.fbk = ''; S.msg = showT() ? 'Il manque : ' + names(J.miss) : 'Encore ' + J.miss.length + ' note' + (J.miss.length > 1 ? 's' : '') + '.'; }
  else if (!J.two) { S.fbk = ''; S.msg = it.hold ? 'Joue la mélodie à droite et l\'accord entier à gauche.' : 'Main droite juste. Ajoute la main gauche' + (showT() ? ' : ' + pcn(it, mod12(it.lh[0])) + ' dans les graves' : '') + '.'; }
  else if (!J.shape) {
    const p = partOf(it, S.hands); S.fbk = '';
    S.msg = 'Bonnes notes, autre position demandée' + (showT() ? ' : ' + [p.rh.length ? pcn(it, mod12(p.rh[0])) + ' en bas à droite' : '', p.lh.length ? pcn(it, mod12(p.lh[0])) + ' en bas à gauche' : ''].filter(Boolean).join(', ') : '') + '.';
  } else { S.fbk = ''; S.msg = 'Relâche : ' + J.stale.map(m => noOct(labm(m, it))).join(', ') + '.'; }
  drawStatus();
}
// Accord réussi, au clavier ou au micro.
export function succeed(it, { now, ms, played }) {
  const ok1 = !S.missed;
  if (G.DR) { if (S.idx === 1) { passage(G.DR.q[G.DR.i].a, G.DR.q[G.DR.i].b, ok1, ms, true); G.DR.last = ok1; } }
  else { stat(kP(), ok1, ms); S.tourP.n++; if (!ok1) S.tourP.err++; if (S.from) passage(S.from, it.step, ok1, ms, false); }
  S.ok++; S.streak = S.missed ? 0 : S.streak + 1; S.lock = true; S.reveal = true; S.msg = 'Juste.'; S.fbk = 'ok'; S.played = played; S.okAt = now; if (played.length) feel(it); else S.sub = '';
  render(false); G.ADV = setTimeout(advance, S.sub ? 1300 : 750);
}
// Legato et toucher de l'accord réussi.
export function feel(it) {
  const nr = partOf(it, S.hands).rh.length, pl = [...S.played].sort((a, b) => a - b);
  const hit = pl.map((m, i) => ({ m, ...HITS.get(m), hand: i >= pl.length - nr ? 'rh' : 'lh' })).filter(x => x.v);
  S.sub = [S.leg, ...(hit.length > 1 ? CO.touch(hit) : [])].filter(Boolean).join(' · ');
}
// Accord suivant : après une courte pause, ou tout de suite si le joueur enchaîne déjà.
export function advance() {
  if (!S.lock) return;
  LATCH.clear(); const H = held(), played = S.played.filter(m => H.has(m));
  S.msg = ''; S.fbk = ''; let msg = '';
  if (G.DR) { drillNext(played); return; }
  let from = G.R[S.idx].step;
  if (S.idx >= G.R.length - 1) {
    const lvl = fadeHelp();
    if (S.rndKey || !S.loop) from = null;
    if (S.rndKey) { S.tonic = nextTon(); rebuild(true); fillSelects(); msg = `Tour terminé. Nouvelle tonalité : ${tname(S.tonic)} ${modeLow()}.`; }
    else if (S.loop) { S.idx = 0; msg = 'Tour terminé, on recommence.'; }
    else msg = 'Progression terminée. Bravo.';
    msg += lvl;
  } else S.idx++;
  const tour = S.idx === 0 || !from ? { n: 0, err: 0 } : S.tourP;
  attempt(played, from); S.tourP = tour; S.msg = msg; render(true); drawStats();
}
// Fin de tour : un tour entier sans faute retire un cran d'aide, un tour trop raté en rend un.
function fadeHelp() {
  const { n, err } = S.tourP; if (S.help !== 'auto' || n < G.R.length) return '';
  const lv = levelAt(S.tonic), nl = SRS.nextLevel(lv, n, err); if (nl === lv) return '';
  save({ op: 'level', key: kA(), lv: nl, now: Date.now() });
  return nl > lv ? ` Sans faute : moins d'aide maintenant (${HELPNM[SRS.HELP[nl]]}).` : ` On remet un peu d'aide (${HELPNM[SRS.HELP[nl]]}).`;
}

// ---------- révision des passages ----------
// Un passage dû : tu le joues une fois de mémoire. Juste, on passe au suivant. Raté, on l'isole jusqu'à trois réussites de suite.
export function startDrill(list) {
  if (!list.length) return false;
  const saved = G.DR ? G.DR.saved : S.sess ? null : settings(); tStop(true); if (S.build) { S.build = false; G.DRAFT = null; }
  G.DR = { q: list, i: 0, first: 0, saved, help: 'name', prog: null }; loadCard(); return true;
}
function loadCard() {
  const c = G.DR.q[G.DR.i];
  Object.assign(G.DR, { help: c.solid ? 'roman' : 'name', tries: 0, run: 0, last: false, prog: { id: '__drill', mode: c.mode, lv: 'Révision', nm: cardNm(c), st: [c.a, c.b], why: 'Un seul enchaînement, isolé de sa progression.', tip: 'Prépare la main au-dessus du deuxième accord avant de lâcher le premier.' } });
  Object.assign(S, { mode: c.mode, tonic: c.tonic, voicing: c.voicing, hands: c.hands, help: 'auto', prog: '__drill', secProg: '__drill', sec: 'all', rndKey: false, loop: true });
  syncControls(); rebuild(true); if (S.play !== 'practice') setPlayMode('practice'); renderAll();
}
function drillNext(played) {
  const d = G.DR; let msg = '';
  if (S.idx === 0) S.idx = 1;
  else {
    d.tries++; d.run = d.last ? d.run + 1 : 0;
    if ((d.tries === 1 && d.last) || d.run >= 3 || d.tries >= 10) {
      if (d.tries === 1) d.first++;
      if (++d.i >= d.q.length) { const m = `Révision terminée : ${plur(d.q.length, 'passage')}, ${d.first} de mémoire du premier coup.`; if (S.sess) nextBlock(); else leaveDrill('practice'); S.msg = m; drawStatus(); return; }
      loadCard(); S.msg = 'Passage suivant.'; drawStatus(); return;
    }
    d.help = d.last ? 'name' : 'all'; S.idx = 0;
    msg = d.last ? `Encore ${3 - d.run} fois juste d'affilée.` : 'On l\'isole : joue ce passage juste trois fois de suite.';
  }
  attempt(played); S.msg = msg; render(true); drawStats();
}
// Quitte la révision et rend les réglages d'avant.
export function leaveDrill(play) {
  if (!G.DR) return;
  const s0 = G.DR.saved; G.DR = null;
  if (s0) applySet({ ...s0, play: play || s0.play }); else { S.prog = firstOf(S.mode).id; rebuild(true); }
}
