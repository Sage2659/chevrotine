// Le Triage, la plus longue carte du mode duel : une gare de marchandises, des wagons à l'arrêt sur deux voies, un poste d'aiguillage au milieu. Dessin original.
//   buildTriage() → carte de carteDuel.js, où les signes sont expliqués.
// De longues lignes de tir le long des voies, que l'on coupe en passant entre deux wagons ; le poste, en contreplaqué, tient le milieu mais ne protège pas longtemps.
import { carteDuel } from './carteDuel.js';
import { ARMES_ETABLI } from './scierie.js';

const MOITIE = [
  '####################################',
  '#..................................#',
  '#....t........ss........t.....C....#',
  '#.....WWWWWWW....WWWWWWWW.....t....#',
  '#.....WWWWWWW....WWWWWWWW..........#',
  '#..............t...........s.......#',
  '#E.......s.........................#',
  '#E............BPF.PFPB...GGG......E#',
  '#E...B........P.....cP...GGG......E#',
  '#E...P....p..........F........P...E#',
];

export const buildTriage = () => carteDuel({
  id: 'triage', name: 'Le Triage', moitie: MOITIE, armes: ARMES_ETABLI, etabli: [2, 6],
  apparitions: [[2, 1], [2, 16], [3, 9], [15, 3], [27, 2]],
  rondes: [[10, 2], [14, 4], [20, 2], [10, 6], [18, 6], [17, 8], [12, 9], [24, 9], [29, 6], [6, 8], [28, 3]],
});
