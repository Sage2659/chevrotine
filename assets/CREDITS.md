# Crédits des ressources (3d/)

Liste complète des ressources utilisées par la version 3D (`3d/`) : une ligne par ressource.
Le fichier `CREDITS.md` à la racine renvoie ici.
Colonnes : Nom (fichiers concernés) | Auteur | Version | URL | Licence | Date (récupération).

| Nom | Auteur | Version | URL | Licence | Date |
|---|---|---|---|---|---|
| Three.js — `3d/lib/three/` (`three.module.js`, `three.core.js`, GLTFLoader, SkeletonUtils, BufferGeometryUtils) | les auteurs de three.js (mrdoob et contributeurs) | 0.187.0 | https://threejs.org — https://github.com/mrdoob/three.js (paquet npm `three`, récupéré via cdn.jsdelivr.net) | MIT (`3d/lib/three/LICENSE`) | 2026-12-21 |
| Universal Base Characters [Standard] — `3d/assets/packs/realiste/` (Superhero_Male_FullBody.gltf/.bin et textures) | Quaternius | édition gratuite « Standard » (pas de numéro de version publié) | https://quaternius.itch.io/universal-base-characters | CC0 1.0 | 2026-12-21 |
| Universal Animation Library [Standard] — `3d/assets/packs/realiste/UAL1_Standard.glb` | Quaternius | édition gratuite « Standard » (pas de numéro de version publié) | https://quaternius.itch.io/universal-animation-library | CC0 1.0 | 2026-12-21 |
| Universal Animation Library 2 [Standard] — `3d/assets/packs/realiste/UAL2_Standard.glb` | Quaternius | édition gratuite « Standard » (pas de numéro de version publié) | https://quaternius.itch.io/universal-animation-library-2 | CC0 1.0 | 2026-12-21 |
| « More Explosions » — `3d/assets/fx/expl_big.png` (tiré de `test3.png`), `3d/assets/fx/expl_small.png` (tiré de `test5.png`), grilles de 8 colonnes | StumpyStrust | planche d'origine, sans numéro de version | https://opengameart.org/content/more-explosions | CC0 1.0 | 2026-12-21 (copié de `assets/atlas/`) |
| « Animations — Blood Splatter 1 » — `3d/assets/fx/blood_spurt.png` (tiré de `SHARE BLOOD 1.png` ; plus affiché en jeu) | Sinestesia | planche d'origine, sans numéro de version | https://opengameart.org/content/animations-blood-splatter-1 | CC0 1.0 | 2026-12-21 (copié de `assets/atlas/`) |
| Carte de Bressuire : rues, noms, places, eau, espaces verts — `3d/assets/maps/bressuire.js` | les contributeurs d'OpenStreetMap (© contributeurs OpenStreetMap) | extraction Overpass du centre-ville, simplifiée par `outils/export-map.ps1` ; copie des données de l'ancien `index.html` | https://www.openstreetmap.org/copyright | ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/) | 2026-12-21 (copie) |
| Carte de Bressuire : contours et hauteurs des bâtiments, bois et haies (même fichier) | IGN — BD TOPO® | BD TOPO V3 (couches `batiment` et `zone_de_vegetation`), simplifiée par `outils/export-map.ps1` | https://geoservices.ign.fr/bdtopo | Licence Ouverte / Etalab 2.0 (https://www.etalab.gouv.fr/licence-ouverte-open-licence) | 2026-12-21 (copie) |
| « Shotgun Reload Sound effects » — `3d/assets/sons/amorcage.mp3` (copie de `Rack.mp3`) : amorçage de l'écran d'entrée | zer0_sol | fichier d'origine, sans numéro de version | https://opengameart.org/content/shotgun-reload-sound-effects | CC0 1.0 | 2026-12-21 |
| « 20 gauge shotgun gunshot » — `3d/assets/sons/tir.mp3` (extrait public MP3 du son 427595) : tir de l'écran d'entrée et du fusil à double canon | michorvath | son 427595, sans numéro de version | https://freesound.org/people/michorvath/sounds/427595/ | CC0 1.0 | 2026-12-21 |
| « Zombie Groan 0 » — `3d/assets/sons/suburbs/intrigue.mp3` (extrait public MP3 du son 754438) : zombie intrigué | OwNathan | son 754438, sans numéro de version | https://freesound.org/people/OwNathan/sounds/754438/ | CC0 1.0 | 2026-12-22 |
| « Metal Spring Pluck (Horror/Suspense Sting) » — `3d/assets/sons/suburbs/nerveux.mp3` (extrait public MP3 du son 540213) : quartier nerveux | Za-Games | son 540213, sans numéro de version | https://freesound.org/people/Za-Games/sounds/540213/ | CC0 1.0 | 2026-12-22 |
| « Rummaging in a drawer.mp3 » — `3d/assets/sons/suburbs/tiroir.mp3` (extrait public MP3 du son 365532) : fouille, début du son seulement | Caitlin_100 | son 365532, sans numéro de version | https://freesound.org/people/Caitlin_100/sounds/365532/ | CC0 1.0 | 2026-12-22 |
| « Searching in a purse » — `3d/assets/sons/suburbs/sac.mp3` (extrait public MP3 du son 785688) : fouille d'un corps, début du son seulement | emainta | son 785688, sans numéro de version | https://freesound.org/people/emainta/sounds/785688/ | CC0 1.0 | 2026-12-22 |
| « Truck starting.wav » — `3d/assets/sons/suburbs/depart.mp3` (extrait public MP3 du son 328224) : départ en pick-up | danshousestudio | son 328224, sans numéro de version | https://freesound.org/people/danshousestudio/sounds/328224/ | CC0 1.0 | 2026-12-22 |

## Sons ElevenLabs

Sons générés avec ElevenLabs (modèle Sound Effects v3) à partir de descriptions écrites pour ce jeu, puis choisis à l’écoute par le propriétaire du projet (23 et 24 décembre 2026). Formule Starter, licence commerciale : https://elevenlabs.io/terms-of-use. Ils font partie du jeu et ne sont pas proposés comme sons isolés.

Fichiers : `3d/assets/sons/fx/*.mp3`, des paquets assemblés par `3d/outils/paquet-sons.pl` ; la liste des sons et leur usage sont dans `3d/src/sonsFx.js`.

## Banque de sons du joueur (origine non confirm�e)

Sons tir�s de la banque fournie par le joueur (dossier `Sons`, hors projet), venue de packs gratuits : � Action Essentials Sound Fx �, � Transition Sound Effects � et fichiers isol�s. Aucun texte de licence ni auteur n'a �t� trouv� ; � confirmer avant toute diffusion plus large. Chaque fichier est raccourci, pass� en mono 16 bits � demi-fr�quence et normalis� (2026-12-22).

| Fichier du jeu | Son d'origine | Usage |
|---|---|---|
| `3d/assets/sons/armes/banque-refermer.wav` | Action Essentials : Gun Load | double canon referm� |
| `3d/assets/sons/jeu/debris.wav` | Action Essentials : Small Debris Scattering | d�bris apr�s une explosion |
| `3d/assets/sons/jeu/feu.wav` | Sizzle scolding | zombie en feu |
| `3d/assets/sons/jeu/grenade-lancer.wav` | Fly by sweet | lancer de grenade |
| `3d/assets/sons/jeu/ralenti.wav` | Reverse 02 | ralenti du dernier zombie |

## Polices

- **Pixelta** (`polices/Pixelta.ttf`), par Blankids, téléchargée sur dafont.com : titres et chiffres du HUD et des bannières.
  Licence de l'auteur : usage personnel seulement, pas d'usage commercial (la licence est gérée par le propriétaire du projet).
  Lettres accentuées, œ, æ, apostrophe, point médian et dollar ajoutés pour le jeu (`3d/outils/accents-pixelta.ps1`, le 2026-12-22) : l'original n'en a pas.
- **Rubik** (`polices/Rubik.ttf`, copie de `Rubik[wght].ttf`, version 2.300, graisses 300 à 900) : textes du HUD et des bannières.
  © 2015 The Rubik Project Authors (Hubert & Fischer), https://github.com/googlefonts/rubik — SIL Open Font License 1.1
  (https://openfontlicense.org). Source : https://github.com/google/fonts/tree/main/ofl/rubik, copiée le 2026-12-21.
