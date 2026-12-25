// Nouvelle partie sans recharger la page : remplace le contenu de l'état de simulation (même
// objet, donc les modules qui le tiennent le voient) et remet à zéro tout ce qui l'affiche.
//   nouvellePartie(state, map, modules), sur n'importe quelle carte.
import { collideWalls, createGame } from './sim/game.js';
import { armeDepart, ARMES_DEPART } from './sim/weapons.js';
import { TEMPO, WEAPON_LIST } from './sim/config.js';
import { ajouterJoueur2, incarner } from './sim/coop.js';
import { reprendre, rhabiller } from './sim/abri.js';
import { suivreDesLeDepart } from './sim/siege.js';
import { equiper } from './sim/base.js';
import { donner } from './sim/rogue.js';

// dev (menu développeur) : { actif, zombies, armes, types } : types : seulement ces ennemis ; chaque manche compte `zombies` ennemis ; armes : toutes débloquées, pleines.
// coop : deux héros (coop.js), chacun avec sa manette.
// compagnon (roguelite) : le berger allemand est déjà à nous.
// depart (roguelite, première carte) : ce que la base donne au héros (base.js : preparer).
// suite (roguelite) : le sac du héros qui change de carte (abri.js : emporter) ; sans lui, tout repart de zéro.
export function nouvellePartie(state, map, { coop = false, dev = null, suite = null, depart = null, compagnon = false, actors, capsules, fx, hud, view, props, overlay, projectiles, douilles, laser, audio, choixLaser, killcam }) {
  Object.assign(state, createGame(map), { tempo: TEMPO });   // monde, vagues, score, munitions, ralenti, niveau du laser, nextId = 1…
  if (suite) reprendre(state, suite); else if (depart && state.rogue) equiper(state, depart, donner);
  if ((compagnon || suite && suite.chien) && state.rogue) suivreDesLeDepart(state);
  if (choixLaser) state.laser.actif = choixLaser.lire();   // allumé ou éteint : d'une partie à l'autre
  actors.reset();                          // vivants, héros, cadavres libérés (ids réutilisés)
  capsules.clear();                        // capsules de secours (recréées à l'image suivante)
  fx.reset();                              // sprites, décalques, lumières, particules, secousse
  props.reset(); projectiles.reset(); douilles.reset(); laser.reset();   // objets posés, suivi des balles, douilles au sol, faisceau
  hud.reset(); overlay.reset();            // bannières et textes flottants
  audio.reset();                           // délais entre sons (muet ou non : gardé)
  if (state.duel) state.duel.bot = !coop;   // un contre un (duel.js) : les deux héros sont déjà là ; seul, l'autre est joué par l'ordinateur
  else if (!state.rogue) armeDepart(state, ARMES_DEPART[Math.floor(Math.random() * ARMES_DEPART.length)]);   // arme de mêlée tirée au sort, en main (roguelite : le couteau, rogue.js)
  if (coop && !state.duel) {                              // le héros 2 tire la sienne au sort lui aussi ; aventure : il part équipé comme le premier, ou reprend ce qu'il avait
    incarner(state, ajouterJoueur2(state));
    if (!state.rogue) armeDepart(state, ARMES_DEPART[Math.floor(Math.random() * ARMES_DEPART.length)]); else if (suite && suite.j2) rhabiller(state, suite.j2);
    collideWalls(map, state.player);
    incarner(state, state.joueurs[0]);
  }
  if (dev && dev.actif && !state.duel) state.dev = { zombies: dev.zombies, types: dev.types && dev.types.length ? [...dev.types] : null };
  if (dev && dev.armes && !state.duel) for (const j of state.joueurs) for (const w of WEAPON_LIST) { const a = j.arsenal[w.id]; a.unlocked = true; a.horsJeu = false; a.ammo = w.max || w.start; a.mag = w.mag ? Math.min(w.mag, a.ammo) : 0; }
  if (killcam) { killcam.reset(); view.setZoomEnPlus(1); }   // caméra du dernier kill
  view.follow(state.player.x, state.player.y, 1, true);
}
