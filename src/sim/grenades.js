// Grenades à main. Pur : ni DOM ni Three.js.
//   state.player.grenades : en poche (GRENADES_DEPART au départ, GRENADES_MAX au plus ; les caisses en redonnent, game.js) ;
//   state.grenades : grenades lancées { x, y, z (hauteur), x0, y0, tx, ty, t (s depuis le lancer), posee }.
// Lancée vers le point visé (PORTEE_GRENADE au plus, arrêtée avant un mur), elle vole VOL_S puis reste au sol ; elle explose
// MECHE_S après le lancer (explode de game.js : ennemis, barils, voitures, et le joueur s'il est trop près).
// Elle se prend aussi en main, comme une arme (player.grenadeMain ; player.weapon garde l'arme rangée) : la gâchette ou le lancer la jette, une par appui ;
// la dernière partie, il reprend son arme. enMain(p) → 'grenade' ou l'arme ; grenadePrete(p) : il a de quoi lancer ; tenirGrenade(state, input) → les commandes qui restent.
// Événements : grenadeThrow { x, y, tx, ty, main }, grenadeVide { x, y } (plus rien en poche).
import { hauteurToit, murPour } from './couvert.js';
import { atterrir } from './elements.js';

export const RAMPANTS_GRENADE = .7;                // part des zombies touchés qui survivent en rampant
export const GRENADES_DEPART = 3, GRENADES_MAX = 5;
export const MECHE_S = 1.5, VOL_S = .6, HAUT_VOL = 70;          // s, s, unités au sommet de la courbe
export const PORTEE_GRENADE = 360, PORTEE_MIN = 60;               // unités
export const RAYON_GRENADE = 140, DEGATS_GRENADE = 230;           // baril : 125 et 150
export const CADENCE_GRENADE = .45;                               // s entre deux lancers
const PAS = 6;

export const grenadePrete = p => !!(p.specials && p.specials[0]) || p.grenades > 0;
export const enMain = p => (p.grenadeMain ? 'grenade' : p.weapon);
export function tenirGrenade(state, input) {
  const p = state.player;
  if ((input.fire || input.lancer) && !p.feuTenu && !(p.execT > 0) && !(p.piedT >= 0) && lancerGrenade(state, input.aimX ?? p.x, input.aimY ?? p.y)) {
    p.feuTenu = true;                                // gâchette encore tenue : ni une deuxième grenade, ni un tir de l'arme reprise
    if (!grenadePrete(p)) { p.grenadeMain = false; state.events.push({ type: 'changeArme', weapon: p.weapon }); }
  }
  return { ...input, fire: false, lancer: false };
}

// Lance une grenade vers (ax, ay). false : rien en poche, ou trop tôt après la précédente.
export function lancerGrenade(state, ax, ay) {
  const p = state.player;
  if ((p.grenadeCd || 0) > 0) return false;
  const S = p.specials && p.specials[0];             // roguelite : cocktail, fumigène, fusée, filet, ballon partent avant les grenades
  if (!S && !(p.grenades > 0)) { state.events.push({ type: 'grenadeVide', x: p.x, y: p.y }); p.grenadeCd = CADENCE_GRENADE; return false; }
  let dx = ax - p.x, dy = ay - p.y, d = Math.hypot(dx, dy);
  if (d < 1) { dx = Math.cos(p.angle); dy = Math.sin(p.angle); d = 1; }
  const ux = dx / d, uy = dy / d, loin = Math.min(PORTEE_GRENADE, Math.max(PORTEE_MIN, d));
  let l = 0;
  while (l + PAS <= loin && !murPour(state.map, p, p.x + ux * (l + PAS), p.y + uy * (l + PAS))) l += PAS;
  const tx = p.x + ux * Math.max(0, l - 4), ty = p.y + uy * Math.max(0, l - 4);
  if (S) { if (--S.n <= 0) p.specials.shift(); } else p.grenades--;
  p.grenadeCd = CADENCE_GRENADE;
  state.grenades.push({ x: p.x, y: p.y, z: 20, x0: p.x, y0: p.y, z0: p.toit ? p.z0 : 0, z1: hauteurToit(state.map, tx, ty), tx, ty, t: 0, posee: false, special: S ? S.id : null });
  state.events.push({ type: 'grenadeThrow', x: p.x, y: p.y, tx, ty, main: !!p.grenadeMain });
  return true;
}

// Vol, puis explosion au bout de la mèche. explode(state, x, y, rayon, dégâts) : celle de game.js.
export function updateGrenades(state, dt, explode) {
  for (const p of state.joueurs || [state.player]) if (p.grenadeCd > 0) p.grenadeCd = Math.max(0, p.grenadeCd - dt);
  if (!state.grenades.length) return;
  const restent = [];
  for (const g of state.grenades) {
    g.t += dt;
    const k = Math.min(1, g.t / VOL_S);
    g.x = g.x0 + (g.tx - g.x0) * k; g.y = g.y0 + (g.ty - g.y0) * k;
    g.z = g.z1 + (k < 1 ? (g.z0 - g.z1 + 20) * (1 - k) + HAUT_VOL * 4 * k * (1 - k) : 0);
    if (k >= 1 && !g.posee) state.events.push({ type: 'grenadeSol', x: g.x, y: g.y });
    g.posee = k >= 1;
    if (g.special && g.posee) atterrir(state, g);
    else if (g.t >= MECHE_S) explode(state, g.x, g.y, RAYON_GRENADE, DEGATS_GRENADE, 1, RAMPANTS_GRENADE);
    else restent.push(g);
  }
  state.grenades = restent;
}

// Une grenade de plus en poche, si la place le permet. Renvoie true si elle a été prise.
export function ramasserGrenade(state) {
  const p = state.player;
  if (p.grenades >= GRENADES_MAX) return false;
  p.grenades++;
  return true;
}
