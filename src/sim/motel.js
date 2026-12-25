// Le Motel, une des cartes du mode duel : une piscine au milieu de la cour, une rangée de trois chambres au nord, une autre au sud. Dessin original.
//   buildMotel() → carte de carteDuel.js, où les signes sont expliqués.
// Par la cour, tout le monde vous voit : on tire au-dessus de l'eau, on ne la traverse pas. Par les chambres, on passe de l'une à l'autre à l'abri des regards ;
// derrière, une ruelle fait le tour. Un écran devant chaque établi coupe la longue ligne de tir d'un camp à l'autre.
import { carteDuel } from './carteDuel.js';
import { ARMES_ETABLI } from './scierie.js';

const MOITIE = [
  '############################',
  '#..........................#',
  '#...........t.......C......#',
  '#..VV.BPFPPBP.PPBPFPPB.....#',
  '#..VV.BLL..P...cP..LLB..t..#',
  '#..VV.F..............F.....#',
  '#.....BP.PFBFP.PBFP.PB.....#',
  '#E.......C.................#',
  '#E......t.................E#',
  '#E...B....OOOOOOOO..s.....E#',
  '#E...P....OOOOOOOO....P...E#',
];

export const buildMotel = () => carteDuel({
  id: 'motel', name: 'Le Motel', moitie: MOITIE, armes: ARMES_ETABLI, etabli: [2, 7],
  apparitions: [[2, 1], [9, 5], [3, 10], [24, 2], [18, 5]],
  rondes: [[13, 1], [9, 5], [13, 5], [19, 5], [5, 5], [14, 7], [6, 8], [12, 8], [19, 8], [23, 5], [22, 1]],
});
