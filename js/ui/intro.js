// Présentation du premier lancement.
import { $, store } from './state.js';
import { applySet } from './modes.js';

// ---------- présentation ----------
// Point de départ proposé selon le niveau. Tout reste modifiable ensuite.
const LEVELS = [
  ['debut', 'Je débute', 'Accords de trois sons, notes affichées au départ.', { mode: 'major', tonic: 0, prog: 'pop', voicing: 'close', lh: 'oct', play: 'practice', help: 'auto', bpm: 60, sessMin: '5' }],
  ['accords', 'Je connais mes accords', 'Accords de septième et ii – V – I.', { mode: 'major', tonic: 0, prog: '251', voicing: 'close', lh: 'oct', play: 'practice', help: 'auto', bpm: 80, sessMin: '15' }],
  ['jazz', 'Je joue déjà du jazz', 'Turnaround sans fondamentale, en swing.', { mode: 'major', tonic: 0, prog: 'turn', voicing: 'rootless', lh: 'oct', play: 'practice', help: 'auto', bpm: 110, swing: true, sessMin: '15' }]
];
export function pickLevel(id) { const l = LEVELS.find(x => x[0] === id); if (!l) return; applySet(l[3]); showIntro(1); }
export const INTRO = [
  ['Où en es-tu ?', 'Choisis ton point de départ. Tu pourras tout changer ensuite, et l\'aide s\'adaptera à tes réussites.'],
  ['Le cadran', "Les sept degrés de la tonalité sont placés comme sur une horloge. L'aiguille suit la progression, les couleurs donnent la fonction (repos, départ, tension), et les accords hors gamme sont sur l'anneau intérieur."],
  ['Le clavier', "Bleu : main gauche, vert : main droite, chiffres : doigts. Les contours pointillés annoncent l'accord suivant. La ligne « Mouvement » montre les notes qui restent et celles qui bougent : c'est le cœur de l'enchaînement."],
  ['Sept façons de travailler', "Écouter pour découvrir, Jouer pour valider au clavier (MIDI, micro, ordinateur ou clic), En rythme sur le métronome, Technique pour les gammes et arpèges, Oreille pour reconnaître les degrés, Harmoniser pour mettre des accords sous une mélodie, Improviser pour jouer par-dessus. Dans Jouer, l'aide s'efface à mesure que tu réussis. Pas d'idée ? Lance la séance guidée : 5, 15 ou 30 minutes. Tout se règle dans le menu « Réglages » en haut à droite, qui se replie quand tu as fini."]
];
export let introI = 0;
export function showIntro(i) {
  introI = i; const [t, x] = INTRO[i];
  $('istep').textContent = `${i + 1} / ${INTRO.length}`; $('ititle').textContent = t; $('itext').textContent = x;
  $('ilev').innerHTML = i ? '' : LEVELS.map(([id, t, d]) => `<button class="pi" data-lv="${id}"><span>${t}</span><span>${d}</span></button>`).join('');
  $('inext').textContent = i === INTRO.length - 1 ? "C'est parti" : 'Suivant';
  $('intro').hidden = false; (i ? $('inext') : $('ilev').firstElementChild).focus();
}
export function closeIntro() { $('intro').hidden = true; store.set('cadran.intro', 1); }
