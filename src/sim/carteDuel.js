// Ce que les cartes du duel ont en commun (scierie.js, garage.js, motel.js, triage.js) : la moitié nord est dessinée, l'autre est la même, tournée d'un demi-tour ;
// les deux camps ont donc le même chemin à faire. Pur.
//   carteDuel({ id, name, moitie, armes, etabli, apparitions, rondes }) → carte du jeu (arena.js), plus : mode 'duel', nom, ouArmes (texte du décompte),
//     stands [{ id, x, y, camp }] (où se tenir devant chaque arme d'un établi), sortes (le signe de chaque case, ci-dessous : scierieMesh.js), etablis, fenetres (cases),
//     apparitions [[x, y]…] (deux par deux, un camp puis l'autre ; la troisième paire : le départ), rondes (points de passage du bot, duelBot.js).
//   etabli : la case devant la première arme, au nord ; les suivantes sont dessous. Seuls les points du premier camp sont donnés.
// Les murs porteurs sont épais (rien ne les perce), les cloisons en contreplaqué (elles s'effritent et cèdent, parois.js) ; par les fenêtres on tire, on ne passe pas.
import { TILE } from './config.js';
import { poserParois } from './parois.js';

export const BETON = 1, CONTREPLAQUE = 18;
// # enceinte, B mur porteur, P contreplaqué, F fenêtre, E établi des armes, G conteneur, W wagon, C meuble haut ; bas, on tire par-dessus : t, c, p, s, V voiture, L lit ;
// O eau (on tire au-dessus, on ne passe pas). Ce que montre chaque signe dépend du décor (render/scierieMesh.js, render/duelDecors.js).
const TYPES = { '.': 0, '#': 6, B: BETON, P: CONTREPLAQUE, F: 15, E: 15, G: 21, W: 21, C: 21, t: 15, c: 15, p: 15, V: 15, L: 15, s: 16, O: 5 };

export function carteDuel({ id, name, moitie, armes, etabli, apparitions, rondes }) {
  const cols = moitie[0].length, rows = moitie.length * 2, sortes = [...moitie.join('')]; sortes.push(...sortes.slice().reverse());
  const cases = t => new Set(sortes.flatMap((s, k) => (s === t ? [k] : []))), tour = ([c, r]) => [cols - 1 - c, rows - 1 - r];
  const point = ([c, r]) => [(c + .5) * TILE, (r + .5) * TILE], deux = p => [p, tour(p)];
  const map = {
    id, name, mode: 'duel', ouArmes: 'vos armes sont sur l’établi, à côté de vous', spawnMode: 'doors', fieldMax: Infinity, cols, rows, tile: TILE,
    grid: Uint8Array.from(sortes, s => TYPES[s]), spawns: [], barrels: [], sortes, etablis: cases('E'), fenetres: cases('F'),
    apparitions: apparitions.flatMap(deux).map(point), rondes: rondes.flatMap(deux).map(point),
    stands: [0, 1].flatMap(camp => armes.map((arme, i) => { const p = [etabli[0], etabli[1] + i], [x, y] = point(camp ? tour(p) : p); return { id: arme, x, y, camp }; })),
  };
  map.start = map.apparitions[4]; poserParois(map);
  return map;
}
