// La Scierie, une des cartes du mode duel (les autres : shoothouse.js, garage.js, motel.js, triage.js) : le hangar d'une ancienne scierie devenu salle d'entraînement. Dessin original.
//   buildScierie() → carte de carteDuel.js, où les signes sont expliqués.
// Au milieu, une maison factice : deux grandes pièces, deux chambres, une entrée de chaque côté, un séjour où tout se croise. Autour, quatre allées : au nord et au sud,
// un conteneur coupe la longue ligne de tir ; à l'ouest et à l'est, l'écran de chaque armurerie.
import { carteDuel } from './carteDuel.js';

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
// Sur l'établi, du haut en bas.
export const ARMES_ETABLI = ['m1911', 'double', 'spas', 'katana', 'verrou', 'sniper', 'deagle'];

export const buildScierie = () => carteDuel({
  id: 'duel', name: 'La Scierie', moitie: MOITIE, armes: ARMES_ETABLI, etabli: [2, 7],
  apparitions: [[3, 2], [2, 15], [3, 10], [2, 19], [3, 6]],
  rondes: [[7, 3], [7, 8], [7, 16], [11, 7], [13, 7], [16, 9], [11, 10], [20, 7], [13, 3], [20, 3], [18, 3], [23, 2]],
});
