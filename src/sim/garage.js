// Le Garage, la plus petite carte du mode duel : un atelier de mécanicien, 14 cases sur 10. Dessin original.
//   buildGarage() → carte de carteDuel.js, où les signes sont expliqués.
// Une voiture désossée au milieu, qu'on contourne par le nord ou par le sud ; chaque camp a un coin de cloison devant son établi. Pas de fusil de loin : cinq armes de près.
import { carteDuel } from './carteDuel.js';

const MOITIE = [
  '################',
  '#......p...C...#',
  '#E...........t.#',
  '#E..BPFB.......#',
  '#E..P..VV......#',
  '#E..P..VV..s..E#',
];
export const ARMES_GARAGE = ['double', 'm1911', 'katana', 'deagle', 'spas'];

export const buildGarage = () => carteDuel({
  id: 'garage', name: 'Le Garage', moitie: MOITIE, armes: ARMES_GARAGE, etabli: [2, 2],
  apparitions: [[9, 2], [1, 9], [3, 4], [2, 1], [13, 1]],
  rondes: [[5, 2], [9, 2], [9, 4], [5, 5], [5, 7], [10, 3]],
});
