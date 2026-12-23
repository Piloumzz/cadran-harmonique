# Cadran harmonique

Application web pour apprendre les progressions d'accords au piano : un cadran façon horloge montre les degrés de la tonalité, un clavier affiche les notes, les renversements et les doigtés, et six modes font travailler l'œil, les doigts, le rythme et l'oreille.

## Fonctions

- **8 modes** : majeur, mineur (avec sensible), mineur mélodique, dorien, phrygien, lydien, mixolydien, blues, dans les 12 tonalités, avec l'orthographe correcte des notes (dièses, bémols, doubles altérations).
- **Plus de 40 progressions** en quatre niveaux : pop, cadences, ii – V – I, cycle des quintes, dominantes secondaires, emprunts, substitution tritonique, backdoor, modulations, extensions (9, 11, 13), dominantes altérées, blues 12 mesures et blues jazz.
- **Six modes de travail** :
  - *Écouter* : l'aiguille suit la progression, avec métronome, décompte et swing.
  - *Jouer* : l'accord suivant n'arrive que quand les bonnes notes sont jouées. On peut garder les notes communes enfoncées (legato), travailler une seule main, et choisir l'exigence : notes, renversement ou position exacte.
  - *En rythme* : chaque attaque du motif choisi (charleston, pompe, stride, basse alternée) est notée à temps, en retard, en avance ou manquée, avec compensation de latence. Tempo automatique au choix : + 4 BPM après 3 tours propres, retour en arrière en cas d'erreurs. La durée des notes n'est pas jugée.
  - *Oreille* : l'app joue un accord ou un enchaînement de 2 à 4 accords, il faut retrouver les degrés sur le cadran. Tonalité et renversements peuvent varier.
  - *Harmoniser* : une mélodie est donnée, il faut choisir un accord qui contient chaque note.
  - *Technique* : gammes et arpèges sur une ou deux octaves, avec doigtés, régularité et égalité du toucher.
- **Séance guidée de 15 minutes** : échauffement, points faibles, nouveauté, oreille. Les réglages habituels reviennent à la fin.
- **Lecture** : accord suivant affiché à l'avance, et portée en option (seule, si on veut lire sans aide).
- **Voicings** : serré (renversement de départ au choix), shell, sans fondamentale (formes A/B), drop 2. Conduite des voix automatique et doigtés optimisés sur tout l'enchaînement.
- **Rythmes** : main gauche en octave, quinte, basse/quinte, arpège ou stride, en noires ou en croches. Main droite tenue, en charleston ou en pompe.
- **Son** : deux vrais pianos enregistrés, à queue (Yamaha C5) et droit (Kawai), avec deux nuances par note, plus un piano électrique. Pédale automatique : chaque accord tient jusqu'à l'attaque du suivant, sans trou ni brouillard. Volume et acoustique (studio, salon, salle de concert) réglables.
- **Hors ligne** : après la deuxième ouverture, l'application et le piano utilisé fonctionnent sans connexion. Elle peut s'installer comme une application.
- **Réglages toujours visibles** : la barre en haut à droite affiche le mode de travail, la tonalité, la progression et le tempo ; un clic ouvre le panneau concerné. Les tonalités suivent le cycle des quintes, et le tempo peut être tapé.
- **Interface en verre** : une bille glisse d'un accord à l'autre sur le cadran, chaque doigt se déplace sur le clavier et une note tenue ne bouge pas. Opacité du verre réglable. Les animations s'arrêtent si le système demande de les réduire ; la déformation du bord n'existe que dans Chrome et Edge, ailleurs le verre est simplement flouté.
- **Saisie** : clavier MIDI (navigateur compatible Web MIDI, comme Chrome ou Edge), clavier d'ordinateur AZERTY (W et X changent d'octave), ou clic sur les touches. Une note sonne tant que la touche est tenue. La pédale de sustain prolonge le son mais ne compte pas pour la validation, et la vélocité est utilisée si tu fais sonner tes notes MIDI.
- **Suivi** : accords justes du premier coup et temps de réaction par tonalité, notes communes tenues, précision rythmique et meilleur tempo propre, degrés reconnus à l'oreille, courbe sur 30 jours. Les résultats récents comptent, pas les anciens. Le tirage au hasard peut favoriser les tonalités faibles. Tout reste dans le navigateur ; un fichier permet de sauvegarder et de restaurer.
- **Créateur de progressions** avec export et import en JSON, préréglages, notation C D E ou Do Ré Mi, présentation au premier lancement.

## Lancer en local

Les modules JavaScript ne se chargent pas en `file://` : il faut un petit serveur.

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Tests

Node 20 ou plus, sans dépendance :

```bash
npm test
```

Les tests vérifient l'orthographe de tous les accords de toutes les progressions dans les 12 tonalités, les voicings (bonnes notes, pas de doublon, basse = fondamentale), la conduite des voix du ii – V – I, le renversement de départ, les doigtés, les motifs rythmiques, la validation du jeu, le tempo automatique, la séance guidée, les gammes, la pédale et la banque de sons (fichiers présents, choix de la note, justesse), les ressorts et la liste hors ligne.

## Déploiement sur GitHub Pages

1. Pousse le dépôt sur GitHub (branche `main`).
2. Dans *Settings → Pages*, choisis la source **GitHub Actions**.
3. Le workflow `.github/workflows/pages.yml` lance les tests puis publie le site à chaque push.

Le MIDI demande une page servie en HTTPS : c'est le cas sur GitHub Pages.

## Structure

```
index.html          page et contrôles
css/app.css         styles
js/theory.js        qualités d'accords, modes, orthographe, construction des accords
js/voicing.js       voicings, conduite des voix, doigtés, motifs rythmiques
js/audio.js         chargement et lecture des pianos, piano électrique, réverbération, métronome
js/bank.js          choix de l'échantillon : note, nuance, justesse
js/bank-data.js     inventaire des échantillons (généré)
js/data.js          progressions et préréglages
js/judge.js         validation des notes, legato, rythme
js/coach.js         statistiques, tempo automatique, séance guidée
js/technique.js     gammes, arpèges, armures
js/staff.js         dessin de la portée
js/menu.js          barre des réglages, panneau volant, cycle des quintes, tempo tapé
js/motion.js        ressorts, transitions, pastilles glissantes
js/glass.js         déformation du bord des panneaux en verre (Chromium)
js/app.js           interface, modes de travail, transport, MIDI, statistiques
samples/            notes de piano enregistrées et leurs licences
fonts/              polices Inter et Sora (licence OFL)
sw.js               fonctionnement hors ligne
tools/              fabrication de samples/ à partir des enregistrements d'origine
tests/              tests node:test
```

Pour ajouter une progression, ajoute une entrée dans `js/data.js` : `st` est une liste d'étapes `[degré, qualité, altération, rôle, durée]`, la qualité étant une clé de `Q` dans `js/theory.js`. Lance `npm test` ensuite.

## Crédits

- **Salamander Grand Piano V3**, Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), modifié (voir `samples/LICENCES.md`).
- **Upright Piano KW**, projet FreePats, CC0.
- Polices **Inter** et **Sora**, SIL Open Font License 1.1.
