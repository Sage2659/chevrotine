// Ce qui occupe les deux mains : la glacière de médicaments (downtown.js), une bouteille de propane ou une barricade (port, siege.js). Tant qu'il la porte, le héros va moins vite, ne tire pas, ne
// se soigne pas, ne fouille rien ; il lui reste le coup de pied, qui renverse. Il la pose quand il veut, et la reprend. Pur.
// La barricade se pose sur la case devant lui, si elle est libre ; le reste, à ses pieds.
// Le coup de pied sert aussi arme en main (touche B, bouton A, coupDePied) : il projette au loin et jette à terre.
// Le coup de crosse (touche V, RB : corpsACorps), arme à feu en main : il frappe sans la ranger. Avec une arme de mêlée, la même touche porte un coup ordinaire.
//   player.crosseT : s depuis le début du coup de crosse (-1 : aucun).
//   player.porte : le conteneur porté (state.conteneurs), ou null ; player.piedT : s depuis le début du coup de pied (-1 : aucun).
// Événements : objectif (prise pour la première fois), prise { sorte }, pose { x, y, sorte }, coupPied { x, y, ang, hits, crosse }.
import { hurtEnemy, lineClear, solidCell } from './game.js';
import { ENDURANCE, fire } from './weapons.js';
import { WEAPONS } from './config.js';
import { projeter } from './chocs.js';
import { force } from './progres.js';
import { repousser } from './parade.js';
import { oterBarricade, poserBaril, poserBarricade, prendreBaril } from './siege.js';

export const LENTEUR = .84;                          // part de sa vitesse
export const PIED = { portee: 50, arc: 100, degats: 9, recul: 900, cd: .7, impact: .14, duree: .42, cout: 14 };   // unités, °, s ; impact : quand il porte

export const CROSSE = { portee: 46, arc: 110, degats: 26, recul: 330, cd: .42, impact: .09, duree: .3, cout: 9, surprise: 3 };   // surprise : × dégâts sur un zombie qui ne l'a pas vu

export const PORTES = { glaciere: 'la glacière', propane: 'la bouteille', barriere: 'la barricade' };   // ce qui se porte

export function prendre(state, c) {
  const p = state.player, r = state.rogue;
  p.porte = c; c.fouille = true; p.soin = null;
  if (c.sorte !== 'glaciere') { if (c.sorte === 'propane') prendreBaril(state, c); else oterBarricade(state, c); state.events.push({ type: 'prise', sorte: c.sorte }); return; }
  state.events.push({ type: r.trouvee ? 'prise' : 'objectif', sorte: c.sorte }); r.trouvee = true;
}
export function poser(state) {
  const p = state.player, c = p.porte, T = state.map.tile; if (!c) return;
  if (c.sorte === 'barriere') {
    if (!poserBarricade(state, c)) { state.events.push({ type: 'message', texte: 'Pas la place ici' }); return; }
    p.porte = null; p.piedT = -1; state.events.push({ type: 'pose', x: c.x, y: c.y, sorte: c.sorte }); return;
  }
  let x = p.x + Math.cos(p.angle) * 26, y = p.y + Math.sin(p.angle) * 26;
  if ([[-9, -9], [9, -9], [-9, 9], [9, 9]].some(([a, b]) => solidCell(state.map, Math.floor((x + a) / T), Math.floor((y + b) / T)))) { x = p.x; y = p.y; }
  Object.assign(c, { x, y, fouille: false }); p.porte = null; p.piedT = -1; if (c.sorte === 'propane') poserBaril(state, c);
  state.events.push({ type: 'pose', x, y, sorte: c.sorte });
}

// À chaque pas, à la place des armes. input : fire frappe du pied ; changer d'arme pose la glacière.
export function porter(state, input, dt) {
  const p = state.player; avancerPied(state, dt);
  if (input.weaponStep || (input.weaponIndex !== null && input.weaponIndex !== undefined)) { poser(state); return; }
  if (input.fire || input.pied) coupDePied(state);
}
// Le geste en cours ; vrai tant que la jambe est en l'air (rien d'autre ne part).
export function avancerPied(state, dt) {
  const p = state.player;
  if (p.piedCd > 0) p.piedCd -= dt;
  if (p.piedT >= 0) {
    const avant = p.piedT; p.piedT += dt;
    if (avant < PIED.impact && p.piedT >= PIED.impact) frapper(state, PIED);
    if (p.piedT >= PIED.duree) p.piedT = -1;
  }
  if (p.crosseCd > 0) p.crosseCd -= dt;
  if (p.crosseT >= 0) {
    const avant = p.crosseT; p.crosseT += dt;
    if (avant < CROSSE.impact && p.crosseT >= CROSSE.impact) frapper(state, CROSSE);
    if (p.crosseT >= CROSSE.duree) p.crosseT = -1;
  }
  return p.piedT >= 0 || p.crosseT >= 0;
}
// Arme à feu en main : coup de crosse ; sinon, le coup de l'arme tenue.
export function corpsACorps(state) {
  const p = state.player; if (WEAPONS[p.weapon].type === 'melee') { fire(state); return; }
  if (p.crosseCd > 0 || p.piedT >= 0) return;
  p.endurance ??= ENDURANCE.max;
  if (p.endurance < CROSSE.cout) { if (!p.essouffle) state.events.push({ type: 'essouffle' }); p.essouffle = true; return; }
  p.essouffle = false; p.endurance -= CROSSE.cout; p.reposEndurance = 0; p.crosseCd = CROSSE.cd; p.crosseT = 0;
  const st = state.arsenal[p.weapon]; if (st.reloadT > 0) st.reloadT = 0;   // la recharge est interrompue
}
export function coupDePied(state) {
  const p = state.player;
  if (!(p.piedCd > 0) && !(p.crosseT >= 0)) {
    p.endurance ??= ENDURANCE.max;
    if (p.endurance < PIED.cout) { if (!p.essouffle) state.events.push({ type: 'essouffle' }); p.essouffle = true; return; }
    p.essouffle = false; p.endurance -= PIED.cout; p.reposEndurance = 0; p.piedCd = PIED.cd; p.piedT = 0;
  }
}
function frapper(state, F) {
  const p = state.player; let hits = state.duel && F === PIED && repousser(state, p, F) ? 1 : 0;
  for (const e of state.enemies.slice()) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy); if (e.dead || d > F.portee + e.r) continue;
    const a = Math.atan2(dy, dx), k = Math.abs(Math.atan2(Math.sin(a - p.angle), Math.cos(a - p.angle)));
    if ((d > e.r + p.r && k > F.arc * Math.PI / 360) || !lineClear(state, p.x, p.y, e.x, e.y)) continue;
    const n = F.degats * (F === PIED ? e.crawl || e.auSol > 0 ? 2 : 1 : state.rogue && e.etat && e.etat !== 'alerte' ? F.surprise : 1);
    const elan = F.recul * (F === PIED ? 1 + force(state, 'botte') * .5 : 1); hits++; hurtEnemy(state, e, n, Math.cos(a) * elan, Math.sin(a) * elan, 'melee');
    if (F === PIED) { if (e.type === 'brute') { e.lent = .25; e.stagger = Math.max(e.stagger, .5); } else projeter(state, e, a); }   // il part à la renverse, et ce qu'il heurte lui fait mal (chocs.js) ; un géant chancelle
  }
  state.events.push({ type: 'coupPied', x: p.x, y: p.y, ang: p.angle, hits, crosse: F === CROSSE });
  if (hits) state.arret = Math.max(state.arret || 0, .06);
}
