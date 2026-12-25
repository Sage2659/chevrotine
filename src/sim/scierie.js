// La carte du mode duel : La Scierie, un atelier de sciage abandonné, à ciel ouvert. Dessin original.
//   buildScierie() → carte du jeu (arena.js), plus : mode 'duel', nom, stands [{ id, x, y, camp }] (où se tenir devant chaque arme d'un établi),
//   apparitions [[x, y]…] (deux par deux, un camp puis l'autre ; la troisième paire : le départ), rondes (points de passage du bot, duelBot.js).
// Les murs alternent : béton (épais, rien ne le perce) et contreplaqué (mince, il s'effrite et cède) ; leur place exacte : parois.js.
// Seule une moitié est décrite ; l'autre est la même, tournée d'un demi-tour : les deux camps ont le même chemin à faire.
import { TILE } from './config.js';
import { poserParois } from './parois.js';

export const BETON = 1, CONTREPLAQUE = 18;
const TYPES = { '#': 6, B: BETON, P: CONTREPLAQUE, G: 21, t: 15, s: 16, E: 15 };   // enceinte, béton, contreplaqué, grumes (hautes), planches, sacs de sciure (bas), établi des armes
const COLS = 32, ROWS = 22;
// [sorte, colonne, rangée, colonne, rangée] : d'un bout à l'autre, compris.
const MOITIE = [
  ['E', 1, 7, 1, 13],
  ['B', 5, 8, 5, 10], ['P', 5, 11, 5, 13],                       // l'écran devant l'établi : on sort par le nord ou par le sud, ou au travers
  ['B', 10, 4, 10, 6], ['P', 11, 4, 14, 4],                      // l'affûtage
  ['B', 21, 4, 21, 6], ['P', 22, 4, 25, 4],                      // le séchoir
  ['B', 9, 8, 9, 9], ['P', 9, 10, 9, 11],
  ['B', 14, 8, 14, 9], ['P', 14, 10, 14, 11],                    // autour de la grande scie
  ['P', 16, 7, 18, 7],
  ['t', 15, 10, 16, 10],                                         // la scie elle-même
  ['G', 15, 1, 16, 1], ['G', 3, 17, 4, 17],
  ['t', 3, 4, 4, 4], ['t', 19, 2, 19, 3], ['t', 7, 6, 7, 6],
  ['s', 11, 12, 11, 13], ['s', 24, 2, 24, 2], ['s', 12, 7, 12, 7],
];
// Sur l'établi, du haut en bas.
export const ARMES_ETABLI = ['m1911', 'double', 'spas', 'katana', 'verrou', 'sniper', 'deagle'];

export function buildScierie() {
  const grid = new Uint8Array(COLS * ROWS), tour = ([c, r]) => [COLS - 1 - c, ROWS - 1 - r], etablis = new Set();
  for (let c = 0; c < COLS; c++) grid[c] = grid[(ROWS - 1) * COLS + c] = 6; for (let r = 0; r < ROWS; r++) grid[r * COLS] = grid[r * COLS + COLS - 1] = 6;
  for (const [t, c0, r0, c1, r1] of MOITIE) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (const [x, y] of [[c, r], tour([c, r])]) { grid[y * COLS + x] = TYPES[t]; if (t === 'E') etablis.add(y * COLS + x); }
  const point = ([c, r]) => [(c + .5) * TILE, (r + .5) * TILE], deux = p => [p, tour(p)];
  const map = {
    id: 'duel', name: 'La Scierie', mode: 'duel', spawnMode: 'doors', fieldMax: Infinity, cols: COLS, rows: ROWS, tile: TILE, grid, spawns: [], barrels: [], etablis,
    apparitions: [[3, 2], [2, 15], [3, 10], [2, 19], [3, 6]].flatMap(deux).map(point),
    stands: [0, 1].flatMap(camp => ARMES_ETABLI.map((id, i) => { const [x, y] = point(camp ? tour([2, 7 + i]) : [2, 7 + i]); return { id, x, y, camp }; })),
    rondes: [[7, 3], [7, 9], [7, 14], [12, 6], [12, 10], [13, 2], [8, 19], [13, 18], [15, 9], [18, 5]].flatMap(deux).map(point),
  };
  map.start = map.apparitions[4]; poserParois(map);
  return map;
}
