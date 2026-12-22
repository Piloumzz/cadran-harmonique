// Présentation du premier lancement.
import { $, store } from './state.js';

// ---------- présentation ----------
export const INTRO = [
  ['Le cadran', "Les sept degrés de la tonalité sont placés comme sur une horloge. L'aiguille suit la progression, les couleurs donnent la fonction (repos, départ, tension), et les accords hors gamme sont sur l'anneau intérieur."],
  ['Le clavier', "Bleu : main gauche, vert : main droite, chiffres : doigts. Les contours pointillés annoncent l'accord suivant. La ligne « Mouvement » montre les notes qui restent et celles qui bougent : c'est le cœur de l'enchaînement."],
  ['Sept façons de travailler', "Écouter pour découvrir, Jouer pour valider au clavier (MIDI, ordinateur ou clic), En rythme sur le métronome, Technique pour les gammes et arpèges, Oreille pour reconnaître les degrés, Harmoniser pour mettre des accords sous une mélodie, Improviser pour jouer par-dessus. Dans Jouer, l'aide s'efface à mesure que tu réussis. Pas d'idée ? Lance la séance guidée : 5, 15 ou 30 minutes. Tout se règle dans le menu « Réglages » en haut à droite, qui se replie quand tu as fini."]
];
export let introI = 0;
export function showIntro(i) {
  introI = i; const [t, x] = INTRO[i];
  $('istep').textContent = `${i + 1} / ${INTRO.length}`; $('ititle').textContent = t; $('itext').textContent = x;
  $('inext').textContent = i === INTRO.length - 1 ? "C'est parti" : 'Suivant';
  $('intro').hidden = false; $('inext').focus();
}
export function closeIntro() { $('intro').hidden = true; store.set('cadran.intro', 1); }
