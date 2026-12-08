# Tracker de poche

Tracker musical façon **M8**, dans une seule page web, pensé pour le téléphone.

- Mode **TRK** : Song → Chain → Phrase → Instrument → Table, mixeur, effets par pas, modulations, gammes, live, éditeur de sample, rendu WAV.
- Synthés **WAVSYNTH** (SIZE, MULT, WARP, MIRROR), **FMSYNTH** 2 et 4 opérateurs (8 algorithmes), **HYPERSYNTH** (accords, swarm), **SAMPLER** (slices).
- **MACROSYNTH** : les 47 formes de Braids (Mutable Instruments), compilé en WebAssembly avec Plaits et Rings.
- Instruments **PLAITS** (24 moteurs) et **RINGS** (7 modèles) : le code original de Mutable Instruments compilé en WebAssembly (voir `mi/`, licence MIT).
- Instrument **SUNVOX** : synthés de la bibliothèque SunVox (Analog generator, FM, Kicker, DrumSynth…) ou fichiers `.sunsynth` exportés depuis SunVox, avec leurs contrôleurs. Voir `sunvox/LICENSE.txt`.
- Mode **ORCA** : le langage de séquence d'[Orca](https://github.com/hundredrabbits/Orca) (Hundred Rabbits) sur une grille tactile, avec clavier à l'écran. L'opérateur `:` joue les instruments du tracker (canal → instrument) et/ou sort en MIDI USB (notes, CC, pitch bend, horloge). 
- **Atelier MICRO** : leçons à écouter sur la microtonalité, clavier avec bourdon et labo de gammes, qui s'envoient dans la vue SCALE.

Le bouton de mode passe de TRK à ORCA puis MICRO.

## Installer en plein écran (Android)

1. Ouvrir la page GitHub Pages du dépôt dans Chrome.
2. Menu ⋮ → **Ajouter à l'écran d'accueil** → **Installer**.
3. Lancer depuis l'icône : l'app s'ouvre en plein écran, sans barre du navigateur, et marche hors ligne.

Les projets sont gardés dans le navigateur du téléphone (et les WAV chargés dans sa base locale).

## Module RackDroid : Grid8

Le dossier `rack/` contient **Grid8**, un module VCV Rack 2 pour [RackDroid](https://github.com/nowheel/RackDroid) : les 8 séquenceurs de l'ancien mode SÉQ (retiré de l'app) (grille 16×8, encodeurs, Harmonizer, Accumulator…) avec, pour chacun, des sorties **V/Oct**, **Gate** et **Vélocité** (polyphoniques en Poly, Chord et Multi), plus entrées **CLK** (1 impulsion par double-croche), **RESET**, **RUN** et une sortie **CLK OUT**.

À chaque modification de `rack/`, GitHub Actions le compile contre le moteur de RackDroid et dépose `Grid8-arm64-v8a.rdmod` sur la branche **`rdmod`** du dépôt. Pour l'installer : télécharger ce fichier, puis dans RackDroid **Module Manager → Install from file**.

Le module est compilé pour RackDroid v0.1.3.9 ; pour une autre version, relancer le workflow à la main en indiquant la version (onglet Actions → Run workflow).

Sous licence GPL-3.0-or-later, comme Rack.

## Crédits

Mode ORCA : moteur porté depuis Orca, licence MIT, Copyright (c) 2017 Hundredrabbits.


Powered by SunVox (modular synth & tracker). Copyright (c) 2008 - 2018, Alexander Zolotov <nightradio@gmail.com>, WarmPlace.ru
