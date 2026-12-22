// Nouvelle partie sans recharger la page : remplace le contenu de l'état de simulation (même
// objet, donc les modules qui le tiennent le voient) et remet à zéro tout ce qui l'affiche.
//   nouvellePartie(state, map, modules), sur n'importe quelle carte.
import { createGame } from './sim/game.js';
import { armeDepart, ARMES_DEPART } from './sim/weapons.js';

export function nouvellePartie(state, map, { actors, capsules, fx, hud, view, props, overlay, projectiles, douilles, laser, audio, choixLaser, killcam }) {
  Object.assign(state, createGame(map));   // monde, vagues, score, munitions, ralenti, niveau du laser, nextId = 1…
  if (choixLaser) state.laser.actif = choixLaser.lire();   // allumé ou éteint : d'une partie à l'autre
  actors.reset();                          // vivants, héros, cadavres libérés (ids réutilisés)
  capsules.clear();                        // capsules de secours (recréées à l'image suivante)
  fx.reset();                              // sprites, décalques, lumières, particules, secousse
  props.reset(); projectiles.reset(); douilles.reset(); laser.reset();   // objets posés, suivi des balles, douilles au sol, faisceau
  hud.reset(); overlay.reset();            // bannières et textes flottants
  audio.reset();                           // délais entre sons (muet ou non : gardé)
  armeDepart(state, ARMES_DEPART[Math.floor(Math.random() * ARMES_DEPART.length)]);   // arme de mêlée tirée au sort, en main
  if (killcam) { killcam.reset(); view.setZoomEnPlus(1); }   // caméra du dernier kill
  view.follow(state.player.x, state.player.y, 1, true);
}
