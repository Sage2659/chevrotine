// La glacière de médicaments (downtown.js) : elle occupe les deux mains. Tant qu'il la porte, le héros va moins vite, ne tire pas, ne
// se soigne pas, ne fouille rien ; il lui reste le coup de pied, qui renverse. Il la pose quand il veut, et la reprend. Pur.
//   player.porte : le conteneur porté (state.conteneurs), ou null ; player.piedT : s depuis le début du coup de pied (-1 : aucun).
// Événements : objectif (prise pour la première fois), prise, pose { x, y }, coupPied { x, y, ang, hits }.
import { hurtEnemy, lineClear, solidCell } from './game.js';
import { ENDURANCE } from './weapons.js';

export const LENTEUR = .84;                          // part de sa vitesse
export const PIED = { portee: 50, arc: 100, degats: 9, recul: 330, cd: .7, impact: .14, duree: .42, cout: 14 };   // unités, °, s ; impact : quand il porte

export function prendre(state, c) {
  const p = state.player, r = state.rogue;
  p.porte = c; c.fouille = true; p.soin = null;
  state.events.push({ type: r.trouvee ? 'prise' : 'objectif' }); r.trouvee = true;
}
export function poser(state) {
  const p = state.player, c = p.porte, T = state.map.tile; if (!c) return;
  let x = p.x + Math.cos(p.angle) * 26, y = p.y + Math.sin(p.angle) * 26;
  if ([[-9, -9], [9, -9], [-9, 9], [9, 9]].some(([a, b]) => solidCell(state.map, Math.floor((x + a) / T), Math.floor((y + b) / T)))) { x = p.x; y = p.y; }
  Object.assign(c, { x, y, fouille: false }); p.porte = null; p.piedT = -1;
  state.events.push({ type: 'pose', x, y });
}

// À chaque pas, à la place des armes. input : fire frappe du pied ; changer d'arme pose la glacière.
export function porter(state, input, dt) {
  const p = state.player;
  if (p.piedCd > 0) p.piedCd -= dt;
  if (p.piedT >= 0) {
    const avant = p.piedT; p.piedT += dt;
    if (avant < PIED.impact && p.piedT >= PIED.impact) frapper(state);
    if (p.piedT >= PIED.duree) p.piedT = -1;
  }
  if (input.weaponStep || (input.weaponIndex !== null && input.weaponIndex !== undefined)) { poser(state); return; }
  if (input.fire && !(p.piedCd > 0)) {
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
