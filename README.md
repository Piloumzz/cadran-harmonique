# Cadran harmonique

Application web pour apprendre les progressions d'accords au piano : un cadran façon horloge montre les degrés de la tonalité, un clavier affiche les notes, les renversements et les doigtés, et sept modes font travailler l'œil, les doigts, le rythme et l'oreille.

## Fonctions

- **8 modes** : majeur, mineur (avec sensible), mineur mélodique, dorien, phrygien, lydien, mixolydien, blues, dans les 12 tonalités, avec l'orthographe correcte des notes (dièses, bémols, doubles altérations).
- **Plus de 40 progressions** en quatre niveaux : pop, cadences, ii – V – I, cycle des quintes, dominantes secondaires, emprunts, substitution tritonique, backdoor, modulations, extensions (9, 11, 13), dominantes altérées, blues 12 mesures et blues jazz.
- **Sept modes de travail** :
  - *Écouter* : l'aiguille suit la progression, avec métronome, décompte et swing.
  - *Jouer* : l'accord suivant n'arrive que quand les bonnes notes sont jouées. On peut garder les notes communes enfoncées (legato), travailler une seule main, et choisir l'exigence : notes, renversement ou position exacte. À deux mains, chaque main doit jouer sa part. L'aide s'efface toute seule : tout affiché, nom, chiffre romain, puis de mémoire ; un tour sans faute retire un cran, un tour raté en rend un. « Montrer » donne la réponse.
  - *En rythme* : chaque attaque du motif choisi (charleston, pompe, stride, basse alternée) est notée à temps, en retard, en avance ou manquée (précision souple, normale ou stricte). À chaque tour : décalage moyen et régularité, séparément. Calibrage automatique de la latence. Métronome sur tous les temps, sur 2 et 4, ou à trous (il se tait 1, 2 puis 4 mesures). Tempo automatique au choix : + 4 BPM après 3 tours propres, retour en arrière en cas d'erreurs. La durée des notes n'est pas jugée.
  - *Oreille* : l'app joue un accord ou un enchaînement de 2 à 4 accords, il faut retrouver les degrés sur le cadran, ou rejouer l'accord au clavier. Les questions s'adaptent : trois degrés piliers d'abord, un nouveau quand les autres sont solides, et retour sur ceux que tu confonds. Tonalité et renversements peuvent varier.
  - *Harmoniser* : une mélodie est donnée, il faut choisir un accord qui contient chaque note.
  - *Technique* : gammes et arpèges sur une ou deux octaves, avec doigtés, régularité, égalité du toucher et meilleur tempo propre.
  - *Improviser* : l'app accompagne, tu joues par-dessus en visant la tierce ou la septième de chaque accord sur le premier temps.
- **Révision des passages** : chaque enchaînement (Dm7 → G7 en la♭) est suivi à part et revient au bon moment, selon le modèle de répétition espacée FSRS-6. Seul le premier essai du jour compte, et seulement si les notes n'étaient pas affichées. Un passage raté est isolé jusqu'à trois réussites de suite. FSRS a été réglé sur des cartes de mémoire, pas sur des gestes : c'est un calendrier raisonnable, pas une mesure exacte.
- **Tes morceaux** : colle une grille (`Dm7 G7 | Cmaj7 | %`), l'app reconnaît la tonalité, les parties, les basses imposées (C/E), les répétitions et les mesures à 2, 3 ou 4 temps. Chaque partie se travaille séparément.
- **Séance guidée de 5, 15 ou 30 minutes** : révision, nouveauté, morceau en rythme, oreille, échauffement. Les réglages habituels reviennent à la fin.
- **Lecture** : accord suivant affiché à l'avance, et portée en option (seule, si on veut lire sans aide).
- **Voicings** : serré (renversement de départ au choix), shell, sans fondamentale (formes A/B), drop 2 (avec l'écart maximal de ta main gauche : octave, neuvième ou dixième ; en stride, la main droite reste en position serrée), mélodie à droite et accords à gauche. Conduite des voix automatique et doigtés optimisés sur tout l'enchaînement.
- **Rythmes** : main gauche en octave, quinte, basse/quinte, arpège ou stride, en noires ou en croches. Main droite tenue, en charleston ou en pompe.
- **Son** : deux vrais pianos enregistrés, à queue (Yamaha C5) et droit (Kawai), avec deux nuances par note, plus un piano électrique. Pédale automatique : chaque accord tient jusqu'à l'attaque du suivant, sans trou ni brouillard. Volume et acoustique (studio, salon, salle de concert) réglables.
- **Hors ligne** : l'application marche sans connexion dès la première visite, avec les sons déjà entendus. Un bouton télécharge tous les sons (7,5 Mo). Une nouvelle version s'installe en bloc, fichiers vérifiés, et ne remplace l'ancienne que si tu l'acceptes. Elle peut s'installer comme une application.
- **Saisie** : micro (voir plus bas), clavier MIDI (navigateur compatible Web MIDI, comme Chrome ou Edge), clavier d'ordinateur AZERTY (W et X changent d'octave), ou clic sur les touches. Une note sonne tant que la touche est tenue. La pédale de sustain prolonge le son mais ne compte pas pour la validation, et la vélocité est utilisée si tu fais sonner tes notes MIDI.
- **Suivi** : accords justes du premier coup et temps habituel (médiane des dernières réponses) par tonalité, avec l'aide, le voicing et l'exigence de chaque résultat ; notes communes tenues, précision rythmique, meilleur tempo propre, degrés reconnus et confondus. Une courbe par compétence sur 30 jours, 1 an ou depuis le début. Un tour en rythme sans aucune note jouée ne compte pas. Les résultats récents comptent, pas les anciens. Le tirage au hasard peut favoriser les tonalités faibles. Tout reste dans le navigateur.
- **Sauvegarde** : chaque réponse est ajoutée à la base du navigateur, même avec plusieurs onglets ouverts. Une copie automatique par jour d'utilisation (7 derniers jours, puis une par mois sur 12 mois). Un fichier permet de changer d'appareil : aperçu, puis fusion ou remplacement, avec retour en arrière. L'application prévient si l'enregistrement échoue et rappelle de faire un fichier chaque mois. Les copies automatiques sont dans le même navigateur : seul le fichier protège d'une perte de l'appareil.
- **Créateur de progressions** avec export et import en JSON, préréglages, notation C D E ou Do Ré Mi, présentation au premier lancement.

## Jouer au micro

Pour un piano acoustique, ou un appareil sans MIDI (iPhone, iPad, Safari) : Réglages → « Écouter mon piano au micro ». Mode Jouer et révision seulement.

L'app vérifie que l'accord attendu est dans le son. Mesures sur 270 accords rendus avec les deux pianos de l'application, dont une partie avec du bruit et des graves coupés comme sur un téléphone : environ 85 % des accords justes sont reconnus du premier coup, 6 à 8 % des accords avec une fausse note passent quand même, et une note oubliée passe inaperçue une fois sur trois. C'est pourquoi le micro valide mais ne compte jamais de faute, et ses résultats sont rangés à part. Pour un suivi précis, le MIDI reste nettement meilleur. Rien n'est enregistré ni envoyé.

## Partager

Progressions → « Partager » donne un lien. La progression est dans la partie `#` de l'adresse, que le navigateur n'envoie pas au serveur. Celui qui le reçoit voit le contenu et choisit de l'ajouter ou non.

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

Les tests vérifient l'orthographe de tous les accords de toutes les progressions dans les 12 tonalités, les voicings (bonnes notes, pas de doublon, basse = fondamentale), la conduite des voix du ii – V – I, le renversement de départ, les doigtés, les motifs rythmiques, la validation du jeu, le tempo automatique, la séance guidée, les gammes, la pédale, la banque de sons (fichiers présents, choix de la note, justesse) la sauvegarde (fusion, copies tournantes, fichiers refusés), la révision espacée (comparée à ts-fsrs) et la lecture des grilles.

Les scénarios dans un vrai navigateur, avec un faux clavier MIDI et un faux micro, demandent Playwright :

```bash
npm ci --ignore-scripts
```

```bash
npx playwright install chromium
```

```bash
npm run e2e
```

`BROWSER=firefox` ou `BROWSER=webkit` change de moteur (webkit est celui de Safari). GitHub les lance sur les trois à chaque pull request.

## Déploiement sur GitHub Pages

1. Pousse le dépôt sur GitHub (branche `main`).
2. Dans *Settings → Pages*, choisis la source **GitHub Actions**.
3. Le workflow `.github/workflows/pages.yml` lance tous les tests, prépare le site avec `tools/build.mjs`, puis le publie à chaque push sur `main`.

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
js/judge.js         validation des notes, legato, rythme, métronome, calibrage
js/srs.js           révision espacée des passages, aide qui s'efface
js/grid.js          lecture des grilles d'accords en texte
js/progress.js      courbes par compétence et par période
js/coach.js         statistiques, tempo automatique, séance guidée
js/save.js          sauvegarde : opérations, fusion, copies tournantes (logique)
js/store.js         sauvegarde : IndexedDB, secours, synchronisation entre onglets
js/technique.js     gammes, arpèges, armures
js/staff.js         dessin de la portée
js/share.js         liens de partage
js/listen.js        reconnaissance d'un accord attendu dans un son
js/mic.js           capture du micro et détection d'attaque
js/app.js           démarrage
js/ui/              interface : un module par mode de travail et par zone de l'écran, état partagé dans state.js
samples/            notes de piano enregistrées et leurs licences
fonts/              polices Inter et Sora (licence OFL)
sw.js               fonctionnement hors ligne et mises à jour
icons/              icônes d'installation
tools/              préparation du site publié, fabrication de samples/ à partir des enregistrements d'origine
tests/              tests node:test ; tests/e2e/ pour les scénarios dans un navigateur
```

Pour ajouter une progression, ajoute une entrée dans `js/data.js` : `st` est une liste d'étapes `[degré, qualité, altération, rôle, durée, basse]`, basse étant facultative (`[degré, altération]`), la qualité étant une clé de `Q` dans `js/theory.js`. Lance `npm test` ensuite.

## Sécurité

Aucun serveur, aucun compte, aucun traceur. Une Content-Security-Policy n'autorise que les fichiers du site (`frame-ancestors` ne peut pas se régler depuis une page GitHub Pages). Les données importées et les liens reçus sont relus et validés avant usage. Les actions GitHub sont épinglées par empreinte, et le site publié ne contient aucune dépendance.

## Licence

Code sous licence MIT (voir `LICENSE`). Les sons et les polices gardent leur propre licence.

## Crédits

- **Salamander Grand Piano V3**, Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), modifié (voir `samples/LICENCES.md`).
- **Upright Piano KW**, projet FreePats, CC0.
- Polices **Inter** et **Sora**, SIL Open Font License 1.1.
