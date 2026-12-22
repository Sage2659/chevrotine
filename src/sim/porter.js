// Ce qui occupe les deux mains : la glacière de médicaments (downtown.js), une bouteille de propane ou une barricade (port, siege.js). Tant qu'il la porte, le héros va moins vite, ne tire pas, ne
// se soigne pas, ne fouille rien ; il lui reste le coup de pied, qui renverse. Il la pose quand il veut, et la reprend. Pur.
// La barricade se pose sur la case devant lui, si elle est libre ; le reste, à ses pieds.
// Le coup de pied sert aussi arme en main (touche B, coupDePied) : il éloigne et jette à terre.
//   player.porte : le conteneur porté (state.conteneurs), ou null ; player.piedT : s depuis le début du coup de pied (-1 : aucun).
// Événements : objectif (prise pour la première fois), prise { sorte }, pose { x, y, sorte }, coupPied { x, y, ang, hits }.
import { hurtEnemy, lineClear, solidCell } from './game.js';
import { ENDURANCE } from './weapons.js';
import { oterBarricade, poserBaril, poserBarricade, prendreBaril } from './siege.js';

export const LENTEUR = .84;                          // part de sa vitesse
export const PIED = { portee: 50, arc: 100, degats: 9, recul: 430, cd: .7, impact: .14, duree: .42, cout: 14 };   // unités, °, s ; impact : quand il porte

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
    if (avant < PIED.impact && p.piedT >= PIED.impact) frapper(state);
    if (p.piedT >= PIED.duree) p.piedT = -1;
  }
  return p.piedT >= 0;
}
export function coupDePied(state) {
  const p = state.player;
  if (!(p.piedCd > 0)) {
    p.endurance ??= ENDURANCE.max;
    if (p.endurance < PIED.cout) { if (!p.essouffle) state.events.push({ type: 'essouffle' }); p.essouffle = true; return; }
    p.essouffle = false; p.endurance -= PIED.cout; p.reposEndurance = 0; p.piedCd = PIED.cd; p.piedT = 0;
  }
}
function frapper(state) {
  const p = state.player; let hits = 0;
  for (const e of state.enemies.slice()) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy); if (e.dead || d > PIED.portee + e.r) continue;
    const a = Math.atan2(dy, dx), k = Math.abs(Math.atan2(Math.sin(a - p.angle), Math.cos(a - p.angle)));
    if ((d > e.r + p.r && k > PIED.arc * Math.PI / 360) || !lineClear(state, p.x, p.y, e.x, e.y)) continue;
    hits++; hurtEnemy(state, e, e.crawl || e.auSol > 0 ? PIED.degats * 2 : PIED.degats, Math.cos(a) * PIED.recul, Math.sin(a) * PIED.recul, 'melee');
  }
  state.events.push({ type: 'coupPied', x: p.x, y: p.y, ang: p.angle, hits });
  if (hits) state.arret = Math.max(state.arret || 0, .06);
}
