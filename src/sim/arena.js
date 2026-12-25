// Arène 36×26 identique à l'ancien buildArena(). Aucune variable globale. Règles communes à toutes les cartes.
// Types de case (map.grid) : 0 sol libre, 1 bâtiment, 2 chaussée, 3 pavé, 4 herbe, 5 eau, 6 mur, 7 trottoir,
// 8 voiture garée, 9 sous-bois, 10 arbre, 11 haie (ancien:124-127) ; magasin (stripmall.js) : 12 rayon, 13 carrelage, 14 rideau de fer,
// 15 mobilier d'extérieur (pompe, benne : les balles passent au-dessus) ; triple-deckers (tripledeckers.js) : 16 sacs de sable (bas : on tire
// par-dessus), 17 grillage (on voit et on tire au travers), 18 palissade ; downtown (downtown.js) : 19 cloison
// d'hôpital, 20 vide (entre les zones) ; port (port.js) : 21 conteneur maritime, 22 barricade posée par le joueur (on tire par-dessus ; les
// zombies la défoncent, siege.js) ; 23 porte fermée, 24 vitre (casse.js : posées au début d'une partie). Qui est protégé par quoi : couvert.js.
import { TILE } from './config.js';

export const COLS = 36, ROWS = 26;
export const idx = (c, r, cols = COLS) => r * cols + c;
export const ARENA_SPAWNS = [[17,0],[18,0],[17,25],[18,25],[0,12],[0,13],[35,12],[35,13]];
//              0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24
export const SOLIDE = [0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];   // arrête la marche, les corps et la vue
const ARRETE = [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0];   // arrête les projectiles
// i : index d'une case de la carte. map.dehors : hors du morceau de carte en cours (morceaux.js), on n'y marche pas ; les balles y passent.
export const isSolid = (map, i) => SOLIDE[map.grid[i]] === 1 || !!map.dehors && map.dehors[i] !== 0;
export const blocksShot = (map, i) => ARRETE[map.grid[i]] === 1;

const RECTS = [
  [6,5,4,1],[6,6,1,2], [26,5,4,1],[29,6,1,2], [6,18,1,2],[6,20,4,1], [29,18,1,2],[26,20,4,1],
  [11,9,2,2],[23,9,2,2],[11,15,2,2],[23,15,2,2], [16,4,1,1],[19,21,1,1],[3,8,1,1],[32,17,1,1],[17,9,2,1],[17,16,2,1],
];
const BARREL_TILES = [[8.5,12.5],[27.5,12.5],[17.5,7.5],[17.5,18.5]];

export function buildArena() {
  const grid = new Uint8Array(COLS * ROWS);
  for (let c = 0; c < COLS; c++) { grid[idx(c, 0)] = 6; grid[idx(c, ROWS - 1)] = 6; }
  for (let r = 0; r < ROWS; r++) { grid[idx(0, r)] = 6; grid[idx(COLS - 1, r)] = 6; }
  for (const [c, r] of ARENA_SPAWNS) grid[idx(c, r)] = 0;
  for (const [x, y, w, h] of RECTS)
    for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) grid[idx(c, r)] = 6;
  return {
    id: 'arena', name: 'Arène', spawnMode: 'doors', fieldMax: Infinity,
    cols: COLS, rows: ROWS, tile: TILE, grid,
    spawns: ARENA_SPAWNS.map(s => s.slice()),
    start: [17.5 * TILE, 12.5 * TILE],
    barrels: BARREL_TILES.map(([c, r]) => [c * TILE, r * TILE]),
  };
}

// Un projectile est-il arrêté en ce point du monde ? Hors carte = mur. (Marche : solidCell, game.js.)
// Mur plus mince que sa case (parois.js, carte du duel) : map.parois, case → { rects [[x0, y0, x1, y1]…], bas (fenêtre : les balles passent) }. Ailleurs, un mur remplit sa case.
export function dansParoi(q, x, y) { for (const b of q.rects) if (x >= b[0] && x < b[2] && y >= b[1] && y < b[3]) return true; return false; }
export function isWall(map, x, y) {
  const c = Math.floor(x / map.tile), r = Math.floor(y / map.tile);
  if (c < 0 || r < 0 || c >= map.cols || r >= map.rows) return true;
  const q = map.parois && map.parois.get(r * map.cols + c); if (q) return !q.bas && dansParoi(q, x, y);
  return blocksShot(map, r * map.cols + c);
}
