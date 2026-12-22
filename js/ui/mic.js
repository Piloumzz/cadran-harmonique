// Jouer au micro : pour un piano acoustique, ou un appareil sans MIDI (iPhone, iPad, Safari).
import { mod12 } from '../theory.js';
import { partOf } from '../judge.js';
import { match, mean } from '../listen.js';
import { $, S, G, pcn } from './state.js';
import { showT } from './round.js';
import { drawStatus } from './panel.js';
import { drawStats } from './statsview.js';
import { render } from './render.js';
import { advance, succeed } from './practice.js';
import { setPlayMode } from './modes.js';
import { closeDrawer } from './controls.js';
import * as AU from '../audio.js';
import * as MIC from '../mic.js';

let run = [], last = 0, told = 0;
// Le micro reconnaît un accord juste, mais il se trompe trop sur les notes manquantes ou étrangères pour compter des fautes :
// il valide, il ne sanctionne pas. Une réponse trouvée après une longue recherche n'est simplement pas « du premier coup ».
const SLOW = 8000;
function frame({ t, age, chroma }) {
  if (S.play !== 'practice' || !G.R.length || AU.sounding()) return;
  if (S.lock) { if (t > S.okAt + 300) advance(); else return; }
  if (t < S.tShown - 400) return;
  if (t !== last) { last = t; run = []; }
  const it = G.R[S.idx], p = partOf(it, S.hands), need = [...new Set([...p.lh, ...p.rh].map(mod12))], ok3 = (run = [...run, chroma()].slice(-3)).length === 3, m = match(mean(run), need);
  if (ok3 && m.ok) { run = []; if (t - S.tShown > SLOW && S.from) S.missed = true; succeed(it, { now: performance.now(), ms: Math.max(1, t - S.tShown), played: [] }); return; }
  if (age > 1300 && told !== t) {
    told = t; S.fbk = '';
    S.msg = 'Pas reconnu' + (showT() ? ` : vérifie ${pcn(it, m.weak)}${m.extra !== null && m.clear ? `, et ${pcn(it, m.extra)} s'entend en trop` : ''}. Relâche, puis rejoue l'accord entier.` : ". Relâche, puis rejoue l'accord entier.");
    drawStatus();
  }
}
const say = m => { $('micSt').textContent = m; };
export async function micOn() {
  if (MIC.listening()) { micOff(); return; }
  say('Demande d\'accès au micro…');
  try {
    await MIC.start({ frame, level: x => { $('micLv').style.transform = `scaleX(${x.toFixed(2)})`; }, ended: micOff });
    G.MIC = true; say(''); if (S.play !== 'practice') setPlayMode('practice'); closeDrawer(); show();
    S.msg = 'Micro actif : pose l\'appareil près du piano et joue l\'accord entier, d\'un coup.'; drawStatus();
  } catch (e) {
    say(e.name === 'NotAllowedError' ? 'Accès au micro refusé. Autorise-le dans les réglages du navigateur pour ce site.' : e.name === 'NotFoundError' ? 'Aucun micro utilisable ici (il faut une page en HTTPS et un micro).' : 'Le micro ne démarre pas : une autre application l\'utilise peut-être.');
  }
}
function show() { $('micBar').hidden = !G.MIC; $('micBtn').textContent = G.MIC ? 'Arrêter le micro' : 'Écouter mon piano au micro'; render(false); drawStats(); }
export function micOff() { MIC.stop(); if (!G.MIC) return; G.MIC = false; show(); }
