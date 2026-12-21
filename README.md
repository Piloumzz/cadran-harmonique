# Cadran harmonique

Application web pour apprendre les progressions d'accords au piano : un cadran façon horloge montre les degrés de la tonalité, un clavier affiche les notes, les renversements et les doigtés, et cinq modes font travailler l'œil, les doigts, le rythme et l'oreille.

## Fonctions

- **8 modes** : majeur, mineur (avec sensible), mineur mélodique, dorien, phrygien, lydien, mixolydien, blues, dans les 12 tonalités, avec l'orthographe correcte des notes (dièses, bémols, doubles altérations).
- **Plus de 40 progressions** en quatre niveaux : pop, cadences, ii – V – I, cycle des quintes, dominantes secondaires, emprunts, substitution tritonique, backdoor, modulations, extensions (9, 11, 13), dominantes altérées, blues 12 mesures et blues jazz.
- **Cinq modes de travail** :
  - *Écouter* : l'aiguille suit la progression, avec métronome, décompte et swing.
  - *Jouer* : l'accord suivant n'arrive que quand les bonnes notes sont jouées, avec trois niveaux d'aide.
  - *En rythme* : chaque accord est noté à temps, en retard, en avance ou manqué, avec compensation de latence.
  - *Oreille* : l'app joue un accord, il faut retrouver le degré sur le cadran.
  - *Harmoniser* : une mélodie est donnée, il faut choisir un accord qui contient chaque note.
- **Voicings** : serré (renversement de départ au choix), shell, sans fondamentale (formes A/B), drop 2. Conduite des voix automatique et doigtés optimisés sur tout l'enchaînement.
- **Rythmes** : main gauche en octave, quinte, basse/quinte, arpège ou stride, en noires ou en croches. Main droite tenue, en charleston ou en pompe.
- **Saisie** : clavier MIDI (Chrome ou Edge), clavier d'ordinateur AZERTY, ou clic sur les touches. La pédale de sustain est ignorée pour la validation, et la vélocité est utilisée si tu fais sonner tes notes MIDI.
- **Suivi** : réussite et temps de réaction par tonalité, précision rythmique, degrés reconnus à l'oreille. Le tirage au hasard peut favoriser les tonalités faibles.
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

Les tests vérifient l'orthographe de tous les accords de toutes les progressions dans les 12 tonalités, les voicings (bonnes notes, pas de doublon, basse = fondamentale), la conduite des voix du ii – V – I, le renversement de départ, les doigtés et les motifs rythmiques.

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
js/audio.js         piano de synthèse, piano électrique, métronome
js/data.js          progressions et préréglages
js/app.js           interface, modes de travail, transport, MIDI, statistiques
tests/              tests node:test
```

Pour ajouter une progression, ajoute une entrée dans `js/data.js` : `st` est une liste d'étapes `[degré, qualité, altération, rôle, durée]`, la qualité étant une clé de `Q` dans `js/theory.js`. Lance `npm test` ensuite.
