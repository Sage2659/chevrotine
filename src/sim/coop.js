// Coopération locale à deux. Pur : ni DOM ni Three.js.
//   state.joueurs : [héros 1] en solo, [héros 1, héros 2] à deux. Chaque héros porte son arsenal (p.arsenal), sa visée
//   laser (p.laser) et son numéro (p.n : 0 ou 1). state.player, state.arsenal et state.laser désignent le héros « en cours » :
//   la simulation les fait pointer tour à tour sur chacun (incarner), si bien que les modules écrits pour un seul héros
//   (armes, grenades, lancers du géant, chien) servent tels quels. Hors du pas de simulation, ce sont ceux du héros 1.
// À terre (p.aTerre) : un héros tombé à 0 PV pendant que l'autre tient debout. Il ne bouge plus ni ne tire, les ennemis
// l'ignorent ; l'autre le relève en restant REANIME_S s à moins de REANIME_R de lui (p.releve : s déjà passées). Les deux
// à terre : fin de partie. Événements : joueurATerre { x, y, n }, joueurReleve { x, y, n }.
// Aventure (mode roguelite) : l'horloge, la horde, l'expérience, la carte découverte, les dollars et le sac de matériaux sont à tous les
// deux ; les armes, les soins et les grenades à chacun. Ce que state.rogue dit du héros en cours (PERSO : ce qu'il a devant lui, ce qu'il
// fouille, où il est) suit incarner ; celui de l'autre attend dans p.ici. Qui passe un escalier entraîne l'autre (p.rejoint : où, dès qu'il a les mains libres).
//   chacun(state, f(p)) : f pour chaque héros, incarné ; centre(state) : le milieu des deux ; duRogue(state, p, k) : state.rogue[k] vu par p
import { redresser } from './mortHeros.js';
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
  if (d <= ECART_MAX || a.rejoint || b.rejoint) return;
  const trop = d - ECART_MAX, ux = dx / d, uy = dy / d;
  const ka = a.aTerre ? 0 : b.aTerre ? 1 : .5, kb = 1 - ka;
  a.x += ux * trop * ka; a.y += uy * trop * ka; b.x -= ux * trop * kb; b.y -= uy * trop * kb;
}

const PERSO = { proche: null, fouille: null, lampeAuto: false, etaitNoir: false, noir: false, dedans: false, zone: 0, bruitT: 0, pousse: null, appuiT: 0 };
export function incarner(state, p) {
  const q = state.player, r = state.rogue;
  if (r && q !== p && state.joueurs.length > 1) {
    const a = q.ici || (q.ici = {}), b = p.ici || (p.ici = { ...PERSO });
    for (const k in PERSO) { a[k] = r[k]; r[k] = b[k]; }
  }
  state.player = p; state.arsenal = p.arsenal; state.laser = p.laser;
}
export const duRogue = (state, p, k) => (p === state.player || !p.ici ? state.rogue[k] : p.ici[k]);
export function chacun(state, f) {
  const lui = state.player; for (const p of state.joueurs) { incarner(state, p); f(p); } incarner(state, lui);
}
export function centre(state) {
  const [a, b] = state.joueurs || [state.player]; return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;
}

// Ajoute le héros 2 à côté du héros 1 (même équipement de départ, son propre arsenal ; aventure : une bourse et un sac pour deux).
export function ajouterJoueur2(state) {
  const p1 = state.joueurs[0], r = state.rogue;
  if (state.joueurs.length > 1) return state.joueurs[1];
  const p2 = {
    ...structuredClone({ ...p1, arsenal: null, laser: null, embrasures: null, sac: null }),
    x: p1.x + ECART_DEPART, y: p1.y, n: 1, grenades: r ? p1.grenades : GRENADES_DEPART, arsenal: r ? structuredClone(p1.arsenal) : createArsenal(), laser: { ...p1.laser },
  };
  if (r) {
    Object.assign(p2, { sac: p1.sac, embrasures: p1.embrasures, ici: { ...PERSO } });
    Object.defineProperty(p2, 'dollars', { get: () => p1.dollars, set: v => { p1.dollars = v; }, enumerable: true, configurable: true });
  }
  state.joueurs.push(p2);
  return p2;
}

// Le héros p vient de changer d'étage : l'autre le rejoint, au même endroit, sinon l'écran ne pourrait plus montrer les deux.
export function entrainer(state, p, vers) { for (const q of state.joueurs) if (q !== p) q.rejoint = vers.slice(); else q.rejoint = null; }
export function rejoindre(state) {
  for (const q of state.joueurs) {
    if (!q.rejoint || q.exec || q.saut || q.belier) continue;
    redresser(state, q); [q.x, q.y] = q.rejoint; q.rejoint = null;
    Object.assign(q, { toit: 0, z0: 0, marches: null, grimpe: null, glisse: null, palier: true });   // palier : la direction tenue ne lui fait pas reprendre les marches (marches.js)
    if (q !== state.player && q.ici) Object.assign(q.ici, { fouille: null, pousse: null, proche: null });
  }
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
    if (state.rogue) { p.soin = p.glisse = null; if (p === state.player) state.rogue.fouille = null; else if (p.ici) p.ici.fouille = null; }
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
      redresser(state, p); p.aTerre = false; p.releve = 0; p.hp = pvMax * REANIME_PV; p.lastHit = state.time;
      state.events.push({ type: 'joueurReleve', x: p.x, y: p.y, n: p.n });
    }
  }
}
