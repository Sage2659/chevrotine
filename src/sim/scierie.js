// La Scierie, une des deux cartes du mode duel (l'autre : shoothouse.js) : le hangar d'une ancienne scierie devenu salle d'entraînement. Dessin original.
//   buildScierie() → carte du jeu (arena.js), plus : mode 'duel', nom, ouArmes (texte du décompte), stands [{ id, x, y, camp }] (où se tenir devant chaque arme d'un établi),
//   sortes (le signe de chaque case, ci-dessous : scierieMesh.js), fenetres (cases), apparitions [[x, y]…] (deux par deux, un camp puis l'autre ; la troisième paire : le départ),
//   rondes (points de passage du bot, duelBot.js).
// Au milieu, une maison factice : deux grandes pièces, deux chambres, une entrée de chaque côté, un séjour où tout se croise. Autour, quatre allées : au nord et au sud,
// un conteneur coupe la longue ligne de tir ; à l'ouest et à l'est, l'écran de chaque armurerie. Les murs porteurs sont en parpaings (rien ne les perce), les cloisons
// en contreplaqué (elles s'effritent et cèdent, parois.js) ; par les fenêtres on tire, on ne passe pas.
// Seule la moitié nord est dessinée ; l'autre est la même, tournée d'un demi-tour : les deux camps ont le même chemin à faire.
import { TILE } from './config.js';
import { poserParois } from './parois.js';

export const BETON = 1, CONTREPLAQUE = 18;
// # enceinte, B parpaings, P contreplaqué, F fenêtre, E établi des armes, G conteneur, C caisses hautes ; bas, on tire par-dessus : t palettes, c canapé, p pneus, s sacs de sable
const TYPES = { '.': 0, '#': 6, B: BETON, P: CONTREPLAQUE, F: 15, E: 15, G: 21, C: 21, t: 15, c: 15, p: 15, s: 16 };
const MOITIE = [
  '################################',
  '#..............GGGG............#',
  '#..............GGGG...p........#',
  '#.........ss..........p........#',
  '#..tt......................CC..#',
  '#........BPFP.BPPFB.PPB........#',
  '#........P........P..tP........#',
  '#E...B...F.....cc.P...F.C......#',
  '#E...P...P........B...P...B...E#',
  '#E...P...BP.PB........B...P...E#',
  '#E...B.s.....P.t........s.P...E#',
];
export const COLS = MOITIE[0].length, ROWS = MOITIE.length * 2;
// Sur l'établi, du haut en bas.
export const ARMES_ETABLI = ['m1911', 'double', 'spas', 'katana', 'verrou', 'sniper', 'deagle'];

export function buildScierie() {
  const sortes = [...MOITIE.join('')]; sortes.push(...sortes.slice().reverse());
  const cases = t => new Set(sortes.flatMap((s, k) => (s === t ? [k] : []))), tour = ([c, r]) => [COLS - 1 - c, ROWS - 1 - r];
  const point = ([c, r]) => [(c + .5) * TILE, (r + .5) * TILE], deux = p => [p, tour(p)];
  const map = {
    id: 'duel', name: 'La Scierie', mode: 'duel', ouArmes: 'vos armes sont sur l’établi, à côté de vous', spawnMode: 'doors', fieldMax: Infinity, cols: COLS, rows: ROWS, tile: TILE,
    grid: Uint8Array.from(sortes, s => TYPES[s]), spawns: [], barrels: [], sortes, etablis: cases('E'), fenetres: cases('F'),
    apparitions: [[3, 2], [2, 15], [3, 10], [2, 19], [3, 6]].flatMap(deux).map(point),
    stands: [0, 1].flatMap(camp => ARMES_ETABLI.map((id, i) => { const [x, y] = point(camp ? tour([2, 7 + i]) : [2, 7 + i]); return { id, x, y, camp }; })),
    rondes: [[7, 3], [7, 8], [7, 16], [11, 7], [13, 7], [16, 9], [11, 10], [20, 7], [13, 3], [20, 3], [18, 3], [23, 2]].flatMap(deux).map(point),
  };
  map.start = map.apparitions[4]; poserParois(map);
  return map;
}
