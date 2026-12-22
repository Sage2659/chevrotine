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
| « Shotgun Reload Sound effects » — `3d/assets/sons/armes/cartouches-1.mp3` (copie de `Shell in Chamber.mp3`) : cartouches glissées dans le double canon | zer0_sol | fichier d'origine, sans numéro de version | https://opengameart.org/content/shotgun-reload-sound-effects | CC0 1.0 | 2026-12-22 |
| « Glock 17 Trigger Pull » — `3d/assets/sons/armes/vide-1.mp3` (extrait public MP3 du son 842748) : clic d'arme vide | qubodup | son 842748, sans numéro de version | https://freesound.org/people/qubodup/sounds/842748/ | CC0 1.0 | 2026-12-22 |

## Banque de sons du joueur (origine non confirm�e)

Sons tir�s de la banque fournie par le joueur (dossier `Sons`, hors projet), venue de packs gratuits : � Action Essentials Sound Fx �, � Transition Sound Effects � et fichiers isol�s. Aucun texte de licence ni auteur n'a �t� trouv� ; � confirmer avant toute diffusion plus large. Chaque fichier est raccourci, pass� en mono 16 bits � demi-fr�quence et normalis� (2026-12-22).

| Fichier du jeu | Son d'origine | Usage |
|---|---|---|
| `3d/assets/sons/armes/banque-pistolet.wav` | Action Essentials : Small Gun Shot | pistolet, pistolets akimbo |
| `3d/assets/sons/armes/banque-double.wav` | Action Essentials : Big Gun | fusil � double canon |
| `3d/assets/sons/armes/banque-pompe.wav` | Action Essentials : Rifle Shot | pompes semi-automatique et automatique |
| `3d/assets/sons/armes/banque-refermer.wav` | Action Essentials : Gun Load | double canon referm� |
| `3d/assets/sons/armes/banque-batte.wav` | Transition Sound Effects : 017 whoosh | coup de batte |
| `3d/assets/sons/armes/banque-batte-impact.wav` | Action Essentials : Punch 3 | impact de la batte |
| `3d/assets/sons/armes/banque-katana.wav` | Transition Sound Effects : 018 swosh | coup de katana |
| `3d/assets/sons/armes/banque-katana-impact.wav` | Action Essentials : Blood Hit | impact du katana |
| `3d/assets/sons/armes/banque-douille-1.wav`, `-2.wav` | Action Essentials : ShellCasing, ShellCasing 2 | douilles |
| `3d/assets/sons/jeu/explosion.wav` | Action Essentials : Explosion | explosions |
| `3d/assets/sons/jeu/debris.wav` | Action Essentials : Small Debris Scattering | d�bris apr�s une explosion |
| `3d/assets/sons/jeu/vitre.wav`, `tole.wav` | Window crack 01 ; Action Essentials : Metal Hit | balle sur une voiture |
| `3d/assets/sons/jeu/eclate.wav` | Action Essentials : Blood Hit 2 | zombie qui �clate |
| `3d/assets/sons/jeu/feu.wav` | Sizzle scolding | zombie en feu |
| `3d/assets/sons/jeu/coeur.wav` | Heartbeat | sant� basse |
| `3d/assets/sons/jeu/vague.wav` | Transition Sound Effects : 012 dramatic hit | d�but de vague |
| `3d/assets/sons/jeu/arme.wav` | Transition Sound Effects : 002 short sting | arme d�bloqu�e |
| `3d/assets/sons/jeu/grenade-lancer.wav` | Fly by sweet | lancer de grenade |
| `3d/assets/sons/jeu/grenade-sol.wav` | Action Essentials : Metal Drop | grenade au sol |
| `3d/assets/sons/jeu/ralenti.wav` | Reverse 02 | ralenti du dernier zombie |
| `3d/assets/sons/jeu/mort.wav` | Sound effects : Power down 03, slow | mort du joueur |
| `3d/assets/sons/jeu/pause.mp3`, `reprise.mp3` | Action Essentials : shutdown, startup | pause et reprise |

## Polices

- **Pixelta** (`polices/Pixelta.ttf`), par Blankids, téléchargée sur dafont.com : titres et chiffres du HUD et des bannières.
  Licence de l'auteur : usage personnel seulement, pas d'usage commercial (la licence est gérée par le propriétaire du projet).
- **Rubik** (`polices/Rubik.ttf`, copie de `Rubik[wght].ttf`, version 2.300, graisses 300 à 900) : textes du HUD et des bannières.
  © 2015 The Rubik Project Authors (Hubert & Fischer), https://github.com/googlefonts/rubik — SIL Open Font License 1.1
  (https://openfontlicense.org). Source : https://github.com/google/fonts/tree/main/ofl/rubik, copiée le 2026-12-21.
