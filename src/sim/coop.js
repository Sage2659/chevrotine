// Coopération locale à deux. Pur : ni DOM ni Three.js.
//   state.joueurs : [héros 1] en solo, [héros 1, héros 2] à deux. Chaque héros porte son arsenal (p.arsenal), sa visée
//   laser (p.laser) et son numéro (p.n : 0 ou 1). state.player, state.arsenal et state.laser désignent le héros « en cours » :
//   la simulation les fait pointer tour à tour sur chacun (incarner), si bien que les modules écrits pour un seul héros
//   (armes, grenades, lancers du géant, chien) servent tels quels. Hors du pas de simulation, ce sont ceux du héros 1.
// À terre (p.aTerre) : un héros tombé à 0 PV pendant que l'autre tient debout. Il ne bouge plus ni ne tire, les ennemis
// l'ignorent ; l'autre le relève en restant REANIME_S s à moins de REANIME_R de lui (p.releve : s déjà passées). Les deux
// à terre : fin de partie. Événements : joueurATerre { x, y, n }, joueurReleve { x, y, n }.
import { createArsenal } from './weapons.js';
import { GRENADES_DEPART } from './grenades.js';

export const REANIME_S = 3, REANIME_R = 46, REANIME_PV = .5;   // s ; unités ; part des PV rendue
export const ECART_DEPART = 34;                                // le héros 2 apparaît à côté du héros 1
export const ECART_MAX = 520;                                  // unités : ils ne s'éloignent pas plus (la caméra les montre tous les deux)

// Deux héros trop loin l'un de l'autre : chacun est ramené vers le milieu (un héros à terre ne bouge pas : l'autre reste près de lui).
export function retenir(state) {
  const [a, b] = state.joueurs;
  if (!b) return;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d <= ECART_MAX) return;
  const trop = d - ECART_MAX, ux = dx / d, uy = dy / d;
  const ka = a.aTerre ? 0 : b.aTerre ? 1 : .5, kb = 1 - ka;
  a.x += ux * trop * ka; a.y += uy * trop * ka; b.x -= ux * trop * kb; b.y -= uy * trop * kb;
}

export function incarner(state, p) {
  state.player = p; state.arsenal = p.arsenal; state.laser = p.laser;
}

// Ajoute le héros 2 à côté du héros 1 (même équipement de départ, son propre arsenal).
export function ajouterJoueur2(state) {
  const p1 = state.joueurs[0];
  if (state.joueurs.length > 1) return state.joueurs[1];
  const p2 = {
    ...structuredClone({ ...p1, arsenal: null, laser: null }),
    x: p1.x + ECART_DEPART, y: p1.y, n: 1, grenades: GRENADES_DEPART, arsenal: createArsenal(), laser: { ...p1.laser },
  };
  state.joueurs.push(p2);
  return p2;
}

export const debout = state => state.joueurs.filter(p => !p.aTerre);

// Le héros debout le plus proche de (x, y) ; le héros 1 si aucun ne l'est (fin de partie).
export function plusProche(state, x, y) {
  const J = state.joueurs;
  if (J.length === 1) return J[0];
  let mieux = null, dm = Infinity;
  for (const p of J) {
    if (p.aTerre) continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < dm) { dm = d; mieux = p; }
  }
  return mieux || J[0];
}

// Un héros à 0 PV : à terre s'il en reste un debout, sinon fin de partie. Renvoie true si la partie est finie.
export function tomber(state, p) {
  if (state.joueurs.length > 1 && state.joueurs.some(q => q !== p && !q.aTerre)) {
    p.aTerre = true; p.releve = 0; p.moving = false;
    state.events.push({ type: 'joueurATerre', x: p.x, y: p.y, n: p.n });
    return false;
  }
  return true;
}

export function reanimer(state, dt, pvMax) {
  for (const p of state.joueurs) {
    if (!p.aTerre) continue;
    const aide = state.joueurs.some(q => !q.aTerre && Math.hypot(q.x - p.x, q.y - p.y) < REANIME_R + p.r + q.r);
    p.releve = aide ? p.releve + dt : Math.max(0, p.releve - dt * .5);
    if (p.releve >= REANIME_S) {
      p.aTerre = false; p.releve = 0; p.hp = pvMax * REANIME_PV; p.lastHit = state.time;
      state.events.push({ type: 'joueurReleve', x: p.x, y: p.y, n: p.n });
    }
  }
}
