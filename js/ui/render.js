// Rendu général de l'écran.
import { EXOS } from '../technique.js';
import { $, esc, S, tname, modeLow, getProg } from './state.js';
import { showT } from './round.js';
import { drawWheel } from './wheel.js';
import { drawStaff, drawNow, drawStatus } from './panel.js';
import { drawPiano } from './keyboard.js';
import { drawAbout, fillSelects } from './library.js';
import { drawStats } from './statsview.js';
import { updateButtons } from './modes.js';
import { saveSet } from './settings.js';
import { drawSess } from './session.js';

const PLAYNM = { listen: 'Écouter', practice: 'Jouer', rhythm: 'En rythme', tech: 'Technique', ear: 'Oreille', harmo: 'Harmoniser', solo: 'Improviser' };
export function drawSum() { $('sum').innerHTML = `<b>${esc(tname(S.tonic))} ${modeLow()}</b> · ${esc(S.play === 'tech' ? EXOS[S.exo] : getProg().nm)} · ${PLAYNM[S.play]}`; }
export function render(center = true) { $('show').hidden = !(S.play === 'practice' && !showT() || S.play === 'ear' && S.earAns === 'keys' && !S.ear.ans); drawWheel(); drawNow(); drawPiano(center); drawStatus(); drawSum(); drawStaff(); drawSess(); saveSet(); }
export function renderAll() { fillSelects(); drawAbout(); render(true); drawStats(); $('buildHint').hidden = !S.build; updateButtons(); }
