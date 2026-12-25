// Le Stand, une des deux cartes du mode duel (l'autre : scierie.js) : une maison d'entraînement au tir à ciel ouvert, en contreplaqué, conteneurs et sacs de sable. Dessin original.
//   buildShoothouse() → carte du jeu (arena.js), plus : mode 'duel', stands [{ id, x, y }] (où se tenir devant chaque arme du mur),
//   murArmes { c0, c1, r } (les cases du mur), apparitions [[x, y]…], rondes [[x, y]…] (points de passage du bot, duelBot.js), pleins (murs épais, que rien ne perce : parois.js).
// Trois couloirs d'ouest en est : la grande allée au nord (fusils), le bureau au milieu, où est le mur des armes, la cour au sud (couverts).
// La moitié ouest est dessinée ci-dessous ; l'est en est le reflet : les deux départs sont à égale distance du mur.
import { TILE } from './config.js';

// # mur d'enceinte, P contreplaqué, A mur des armes, C conteneur, b caisses basses, s sacs de sable (bas : on tire par-dessus), g grillage
const MOITIE = [
  '###################',
  '#..................',
  '#..................',
  '#.....CCC.....b....',
  '#.....CCC.....b...s',
  '#..b..............s',
  '#..b...............',
  '#.......gg.........',
  '#..........P..PAAAA',
  '#..........P.......',
  '#..s.......P.......',
  '#..s...CC..P.......',
  '#..s...CC.....b....',
  '#..s..........b...s',
  '#......bb..P.......',
  '#..........P..PP...',
  '#....P.....P...P...',
  '#....P.....PPPPPP..',
  '#....P.............',
  '#..................',
  '#...bb....CCCC....s',
  '#.........CCCC....s',
  '#..................',
  '#......ss......b...',
  '#..................',
  '###################',
];
const TYPES = { '#': 6, P: 18, A: 18, C: 21, b: 15, s: 16, g: 17, '.': 0 };
// De gauche à droite sur le mur ; les armes courtes et longues alternent, chaque camp a les siennes à portée, et son katana à son bout.
export const ARMES_DU_MUR = ['katana', 'm1911', 'spas', 'verrou', 'sniper', 'double', 'deagle', 'katana'];

export function buildShoothouse() {
  const lignes = MOITIE.map(l => l + [...l].reverse().join('')), rows = lignes.length, cols = lignes[0].length, grid = new Uint8Array(cols * rows);
  lignes.forEach((l, r) => [...l].forEach((t, c) => { grid[r * cols + c] = TYPES[t]; }));
  const r = lignes.findIndex(l => l.includes('A')), c0 = lignes[r].indexOf('A'), c1 = lignes[r].lastIndexOf('A');
  const point = ([c, l]) => [(c + .5) * TILE, (l + .5) * TILE], reflet = p => [p, [cols - 1 - p[0], p[1]]];
  const apparitions = [[1.5, 2], [1.5, 7.5], [1.5, 12], [1.5, 17], [1.5, 22.5]].flatMap(reflet).map(point);
  return {
    id: 'stand', name: 'Le Stand', mode: 'duel', pleins: true, ouArmes: 'les armes sont sur le mur, au milieu', spawnMode: 'doors', fieldMax: Infinity,
    cols, rows, tile: TILE, grid, spawns: [], start: apparitions[4], barrels: [],
    murArmes: { c0, c1, r }, apparitions,
    stands: ARMES_DU_MUR.map((id, i) => ({ id, x: (c0 + i + .5) * TILE, y: (r + 1.55) * TILE })),
    rondes: [[4, 6], [10, 5], [12, 10], [16, 11], [9, 9], [9, 15], [17, 15], [13, 19], [6, 22], [17, 23], [18, 6], [18, 2]].flatMap(reflet).map(point),
  };
}
