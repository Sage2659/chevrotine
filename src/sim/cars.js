// Voitures garées explosives (ancien:718-755, 1553-1564). Pur, aléatoire par state.rng.
// La carte (map.cars, map.carAt, map.grid) ne change jamais : ce qui vit est dans state.cars, une copie par partie, au même
// rang que map.cars : { x, y, ang, L, Wd, color, hp, max, fuse, wreck, hit, burnT }.
//   fuse : secondes avant l'explosion, < 0 = pas de mèche ; hit : éclair du dernier coup [s] ; burnT : feu de l'épave [s] ;
//   enFeu : en feu (sous EN_FEU de sa santé), elle explose seule au bout de 5 à 10 s ; à 0 PV, la mèche courte part aussitôt.
// Une épave reste sur ses cases : comme dans l'ancien jeu, elle arrête toujours la marche, la vue et les balles.
// Événements : carHit { x, y, n, melee } (balle ou plomb sur la tôle ; melee : coup de mêlée, sans dégâts), carFuse { x, y, n }, carExplode { x, y, n, color } puis 'explosion'.
import { explode } from './game.js';

export const CAR_EXPL_R = 150, CAR_EXPL_DMG = 230, CAR_BURN_S = 9, EN_FEU = .25, FEU_S = [5, 10];
// Les cases sont passées de 32 à 48 unités : les voitures d'une file sont à 163 unités l'une de l'autre au lieu de 109. D'une
// voiture à l'autre, on compte la distance de l'ancien jeu, pour que les réactions en chaîne gardent leur force.
const ENTRE_VOITURES = 32 / 48;

export function createCars(map) {
  return (map.cars || []).map(c => ({ x: c.x, y: c.y, ang: c.ang, L: c.L, Wd: c.Wd, color: c.color, hp: c.hp, max: c.hp, fuse: -1, wreck: false, hit: 0, burnT: 0 }));
}

// Rang (dans map.cars et state.cars) de la voiture garée au point (x, y) ; -1 s'il n'y en a pas.
export function carAtXY(map, x, y) {
  const c = Math.floor(x / map.tile), r = Math.floor(y / map.tile);
  if (!map.carAt || c < 0 || r < 0 || c >= map.cols || r >= map.rows) return -1;
  return map.carAt[r * map.cols + c] - 1;
}

export function damageCar(state, car, dmg) {
  if (car.wreck || !(dmg > 0)) return;
  car.hp -= dmg; car.hit = .05;
  if (car.hp > 0 && car.hp < car.max * EN_FEU && car.fuse < 0) { car.enFeu = true; car.fuse = FEU_S[0] + state.rng() * (FEU_S[1] - FEU_S[0]); }
  if (car.hp <= 0 && (car.fuse < 0 || car.enFeu)) {
    car.enFeu = false; car.fuse = .7 + state.rng() * .7;
    state.events.push({ type: 'carFuse', x: car.x, y: car.y, n: state.cars.indexOf(car) });
  }
}

// Une explosion touche les voitures jusqu'à radius + une demi-longueur. N'allume que des mèches : sûre dans toute boucle.
// echelle : multiplie la distance dans l'atténuation, et là seulement (ENTRE_VOITURES quand c'est une voiture qui explose).
export function blastCars(state, x, y, radius, dmg, echelle = 1) {
  for (const car of state.cars) {
    const d = Math.hypot(car.x - x, car.y - y);
    if (d < radius + car.L / 2) damageCar(state, car, dmg * 1.1 * (1 - .5 * Math.min(1, d * echelle / radius)));
  }
}

export function updateCars(state, dt) {
  const { cars } = state;
  for (let n = 0; n < cars.length; n++) {
    const car = cars[n];
    if (car.hit > 0) car.hit -= dt;
    if (car.wreck) { if (car.burnT > 0) car.burnT -= dt; continue; }
    if (car.fuse < 0) continue;
    car.fuse -= dt;
    if (car.fuse > 0) continue;
    car.wreck = true; car.burnT = CAR_BURN_S;
    state.events.push({ type: 'carExplode', x: car.x, y: car.y, n, color: car.color });
    explode(state, car.x, car.y, CAR_EXPL_R, CAR_EXPL_DMG, ENTRE_VOITURES);
  }
}

// Partie finie : l'éclair du dernier coup s'éteint et les épaves finissent de brûler, mais les mèches ne courent plus.
export function calmerVoitures(state, dt) {
  for (const car of state.cars) { if (car.hit > 0) car.hit -= dt; if (car.burnT > 0) car.burnT -= dt; }
}
