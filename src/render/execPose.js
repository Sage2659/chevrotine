// Gestes du héros pendant une exécution (sim/executions.js) : poses clés par genre, sur les mêmes durées que GENRES.
// Repère du personnage, pieds du héros en (0, 0, 0) : x + à sa gauche, y vers le haut, z devant lui ; unités de jeu (il mesure 65).
//   main : creux de la main droite ; arme : [lacet (+ à gauche), montée, roulis] en degrés, tranchant en bas au roulis 0 ;
//   gauche : main libre (couteau, crosse d'un pistolet), ou où elle tient l'arme si ce n'est pas à sa place habituelle ; buste : le buste tourne (+ à gauche) ; penche : il se penche ; plie : ses genoux plient (unités).
import { GENRES } from '../sim/executions.js';

const ENTREE = .09, SORTIE = .16;                    // s : de la garde au geste, puis retour
const HAUT = { main: [-2, 66, 1], arme: [0, 125, 0], buste: 0, penche: -.12, plie: 0 };           // à deux mains, au-dessus de la tête
const BAS = { main: [-1, 24, 7], arme: [0, -36, 0], buste: 0, penche: .75, plie: 9 };             // abattu sur une tête au sol
const POINTE = { main: [-3, 42, 13], arme: [0, -88, 0], buste: -12, penche: .35, plie: 18, gauche: [6, 16, 20] };   // un genou plié, la lame en l'air
const PLANTE = { ...POINTE, main: [-2, 13, 19], buste: 6, penche: .6, plie: 21 };
const CROCHET = { main: [-1, 58, 14], arme: [0, 8, 0], buste: 0, penche: .16, plie: 3 };                      // le crochet dans le crâne
const TIENT = { gauche: [7, 50, 20] };                                                                        // la main sur l'épaule de la victime
const GORGE = { main: [-11, 53, 19], arme: [90, 0, 0], gauche: [11, 53, 19], buste: 0, penche: -.1, plie: 0 };   // la barre en travers de la gorge
const PILON = { main: [-3, 52, 12], arme: [0, 98, 0], buste: -8, penche: .05, plie: 0 }, PILONNE = { main: [-2, 23, 15], arme: [0, 94, 0], buste: 4, penche: .55, plie: 11 };   // la crosse en bas
const MARTEAU = { main: [-6, 44, 13], arme: [10, 60, 0], gauche: [7, 15, 18], buste: -16, penche: .4, plie: 19 }, MARTELE = { ...MARTEAU, main: [-2, 15, 19], arme: [0, 12, 0], buste: 8, penche: .62, plie: 21 };
const EPIEU = { main: [-3, 60, 12], arme: [0, -88, 0], gauche: [3, 50, 14], buste: -4, penche: .05, plie: 0 }, EMPALE = { main: [-2, 34, 16], arme: [0, -88, 0], gauche: [3, 25, 17], buste: 4, penche: .45, plie: 9 };
const DEMI = { main: [-2, 48, 7], arme: [0, 78, 0], buste: -6, penche: .3, plie: 4 };                         // à mi-hauteur, prêt à retomber
const CEINTURE = { gauche: [2, 54, 22] }, FRONT = { gauche: [4, 60, 20] };                                    // le bras autour du cou ; la main sur le front
const GRACE = { main: [-5, 45, 13], arme: [6, -68, 0], buste: -10, penche: .16, plie: 3 };                      // debout, le canon vers la tête au sol
const GENOU = { main: [-4, 27, 10], arme: [4, -52, 0], gauche: [6, 14, 21], buste: -6, penche: .42, plie: 20 };    // un genou au sol, une main sur lui
const APPUI = { main: [-6, 43, 5], arme: [4, -55, 0], buste: -14, penche: .24, plie: 6 }, EPAULEE = { main: [-6, 52, 8], arme: [4, -50, 0], buste: -18, penche: .16, plie: 2 };   // arme longue : le canon contre lui ; épaulée vers le sol
const ENCLOUE = { main: [-2, 36, 17], arme: [0, -87, 0], buste: 4, penche: .38, plie: 11 };                      // le katana au travers du corps
const k = (t, pose, sec = false) => ({ t, sec, ...pose });   // sec : on y arrive de plus en plus vite (le coup), sinon en douceur
const CLES = {
  rein: [
    k(0, { main: [-10, 42, 6], arme: [10, 0, 0], gauche: [6, 52, 14], buste: -8, penche: 0, plie: 2 }), k(.15, { ...CEINTURE, main: [-14, 34, -3], arme: [4, -4, 0], buste: -22, penche: -.04, plie: 4 }),
    k(.26, { ...CEINTURE, main: [-6, 37, 13], arme: [12, 4, 0], buste: 10, penche: .04, plie: 3 }, true), k(.36, { ...CEINTURE, main: [-13, 35, -1], arme: [4, -2, 0], buste: -18, penche: -.02, plie: 4 }),
    k(.46, { ...CEINTURE, main: [-5, 40, 13], arme: [14, 8, 0], buste: 12, penche: .04, plie: 3 }, true), k(.6, { ...CEINTURE, main: [-16, 36, -5], arme: [0, -6, 0], buste: -30, penche: -.08, plie: 4 }),
    k(.72, { ...CEINTURE, main: [-4, 43, 14], arme: [14, 22, 0], buste: 18, penche: -.06, plie: 1 }, true), k(.86, { gauche: [5, 48, 24], main: [-12, 38, 2], arme: [0, 0, 0], buste: -12, penche: .14, plie: 2 }),
  ],
  tempe: [
    k(0, { main: [-12, 48, 8], arme: [20, 20, 0], gauche: [6, 52, 14], buste: -8, penche: 0, plie: 0 }), k(.2, { ...FRONT, main: [-23, 62, 6], arme: [55, 8, 0], buste: -30, penche: -.05, plie: 0 }),
    k(.34, { ...FRONT, main: [-13, 59, 18], arme: [82, 0, 0], buste: 10, penche: .06, plie: 1 }, true), k(.52, { ...FRONT, main: [-12, 58, 18], arme: [86, -4, 0], buste: 14, penche: .1, plie: 2 }),
    k(.62, { ...FRONT, main: [-12, 58, 18], arme: [78, 6, 40], buste: 10, penche: .08, plie: 2 }), k(.74, { ...FRONT, main: [-25, 54, 8], arme: [40, 0, 0], buste: -28, penche: -.02, plie: 1 }, true), k(.86, { gauche: [6, 46, 22], main: [-22, 46, 5], arme: [20, -10, 0], buste: -22, penche: .06, plie: 1 }),
  ],
  cloue: [k(0, { ...POINTE, main: [-4, 44, 10], arme: [0, -50, 0], gauche: [3, 45, 11], plie: 6 }), k(.24, { main: [-1, 64, 6], arme: [0, -86, 0], gauche: [3, 65, 7], buste: 0, penche: -.12, plie: 10 }), k(.42, { main: [-1, 12, 17], arme: [0, -88, 0], gauche: [3, 15, 17], buste: 0, penche: .66, plie: 22 }, true), k(.6, { main: [-1, 12, 17], arme: [0, -88, 0], gauche: [3, 15, 17], buste: 5, penche: .68, plie: 22 }), k(.76, { main: [-5, 32, 11], arme: [0, -70, 0], gauche: [6, 18, 18], buste: -12, penche: .4, plie: 18 }, true)],
  transperce: [
    k(0, { main: [-9, 45, 5], arme: [0, 10, 90], buste: -14, penche: 0, plie: 2 }), k(.18, { main: [-12, 43, -7], arme: [2, 2, 90], buste: -34, penche: -.04, plie: 6 }),
    k(.3, { main: [-3, 42, 16], arme: [0, 3, 90], buste: 14, penche: .2, plie: 7 }, true), k(.48, { main: [-3, 44, 15], arme: [0, 8, 90], buste: 12, penche: .12, plie: 4 }), k(.68, { main: [-3, 46, 14], arme: [2, 11, 60], buste: 8, penche: .02, plie: 3 }),
    k(.84, { main: [-14, 45, -6], arme: [-14, 6, 90], buste: -38, penche: -.08, plie: 5 }, true), k(.98, { main: [-16, 36, -2], arme: [-50, -28, 90], buste: -40, penche: 0, plie: 3 }),
  ],
  fauche: [
    k(0, { main: [-9, 42, 7], arme: [-40, 0, 90], buste: -20, penche: .1, plie: 4 }), k(.14, { main: [-15, 32, 1], arme: [-120, -14, 90], buste: -50, penche: .3, plie: 13 }), k(.3, { main: [12, 27, 10], arme: [95, -20, 90], buste: 44, penche: .36, plie: 15 }, true),
    k(.44, { main: [12, 32, 8], arme: [105, -6, 90], buste: 42, penche: .2, plie: 9 }), k(.72, { main: [-2, 66, 10], arme: [0, -78, 0], buste: 0, penche: -.06, plie: 0 }), k(.92, { main: [-2, 35, 18], arme: [0, -87, 0], buste: 4, penche: .34, plie: 9 }, true), k(1.06, { main: [-2, 35, 18], arme: [16, -84, 0], buste: 8, penche: .34, plie: 9 }),
  ],
  billot: [k(0, { ...HAUT, main: [-4, 50, 8], arme: [-10, 50, 0] }), k(.14, { ...DEMI, main: [-1, 32, 9], arme: [0, -30, 0], penche: .55, plie: 6 }), k(.34, { ...HAUT, main: [-3, 69, -3], arme: [0, 145, 0], penche: -.2 }), k(.46, { ...BAS, plie: 12 }, true), k(.66, { ...BAS, plie: 12 }), k(.84, { main: [-9, 40, 3], arme: [-30, 10, 0], buste: -22, penche: .1, plie: 4 })],
  hachoir: [
    k(0, { main: [-9, 50, 6], arme: [-50, 25, 90], buste: -24, penche: 0, plie: 0 }), k(.15, { main: [-15, 57, 1], arme: [-110, 16, 90], buste: -46, penche: 0, plie: 3 }), k(.28, { main: [-1, 53, 13], arme: [2, -2, 90], buste: 4, penche: .12, plie: 3 }, true),
    k(.42, { main: [-1, 53, 13], arme: [4, -2, 90], buste: 6, penche: .14, plie: 4 }), k(.5, { main: [-8, 53, 5], arme: [-30, 6, 90], buste: -24, penche: 0, plie: 3 }), k(.65, { main: [-16, 60, -1], arme: [-128, 22, 90], buste: -54, penche: -.04, plie: 4 }),
    k(.82, { main: [12, 48, 9], arme: [88, -8, 90], buste: 44, penche: .18, plie: 7 }, true), k(1, { main: [13, 44, 7], arme: [105, -16, 90], buste: 48, penche: .14, plie: 6 }),
  ],
  jarret: [
    k(0, { main: [-9, 44, 6], arme: [-40, 20, 90], buste: -22, penche: .05, plie: 2 }), k(.13, { main: [-15, 36, 1], arme: [-110, 0, 90], buste: -48, penche: .22, plie: 9 }), k(.28, { main: [9, 26, 11], arme: [70, -26, 90], buste: 34, penche: .38, plie: 13 }, true),
    k(.42, { main: [10, 30, 9], arme: [84, -10, 90], buste: 34, penche: .24, plie: 9 }), k(.76, { ...HAUT, main: [-3, 68, -2], arme: [0, 140, 0], penche: -.18 }), k(.94, { ...BAS, plie: 12 }, true), k(1.08, { ...BAS, plie: 11 }),
  ],
  homerun: [
    k(0, { main: [-8, 48, 7], arme: [-40, 50, 60], buste: -22, penche: 0, plie: 2 }), k(.18, { main: [-15, 56, 0], arme: [-125, 62, 90], buste: -52, penche: -.02, plie: 6 }), k(.36, { main: [-16, 55, -2], arme: [-140, 54, 90], buste: -60, penche: 0, plie: 8 }),
    k(.5, { main: [3, 55, 13], arme: [18, 2, 90], buste: 18, penche: .1, plie: 5 }, true), k(.6, { main: [14, 58, 5], arme: [118, 26, 90], buste: 58, penche: 0, plie: 1 }), k(.9, { main: [12, 64, -2], arme: [160, 60, 90], buste: 62, penche: -.08, plie: 0 }),   // il suit la tête des yeux
  ],
  uppercut: [
    k(0, { main: [-9, 46, 6], arme: [-50, 25, 90], buste: -24, penche: 0, plie: 2 }), k(.13, { main: [-15, 42, 1], arme: [-112, 6, 90], buste: -48, penche: .08, plie: 5 }), k(.28, { main: [6, 38, 12], arme: [48, -2, 90], buste: 28, penche: .2, plie: 6 }, true),
    k(.4, { main: [5, 37, 11], arme: [40, -10, 90], buste: 22, penche: .2, plie: 6 }), k(.62, { main: [-11, 24, 3], arme: [-55, -58, 90], buste: -40, penche: .4, plie: 15 }), k(.8, { main: [2, 53, 13], arme: [8, 34, 90], buste: 18, penche: -.02, plie: 0 }, true), k(.92, { main: [9, 66, 3], arme: [60, 100, 90], buste: 42, penche: -.2, plie: 0 }),
  ],
  bouillie: [k(0, { ...HAUT, main: [-3, 54, 7], arme: [0, 78, 0] }), k(.12, HAUT), k(.24, BAS, true), k(.35, DEMI), k(.48, BAS, true), k(.59, { ...DEMI, buste: 8 }), k(.72, BAS, true), k(.86, { ...HAUT, penche: -.2 }), k(.98, { ...BAS, plie: 13 }, true), k(1.08, { ...BAS, plie: 12 })],
  croc: [
    k(0, { main: [-7, 50, 7], arme: [-20, 55, 30], buste: -18, penche: 0, plie: 0 }), k(.12, { main: [-10, 63, 5], arme: [-20, 70, 40], buste: -28, penche: -.06, plie: 0 }), k(.24, { main: [-1, 54, 17], arme: [6, 6, 20], buste: 10, penche: .16, plie: 2 }, true),
    k(.42, { main: [-10, 25, -5], arme: [-16, -16, 10], buste: -38, penche: .26, plie: 14 }, true), k(.55, { main: [-9, 30, 0], arme: [-12, 6, 0], buste: -26, penche: .24, plie: 10 }), k(.76, HAUT), k(.92, BAS, true), k(1.06, { ...BAS, main: [-1, 25, 7] }),
  ],
  machoire: [
    k(0, { main: [-8, 44, 8], arme: [0, 40, 60], gauche: [6, 50, 14], buste: -14, penche: 0, plie: 2 }), k(.14, { ...FRONT, main: [-13, 40, 8], arme: [20, 38, 90], buste: -20, penche: 0, plie: 4 }), k(.28, { ...FRONT, main: [-7, 52, 17], arme: [58, 26, 90], buste: 8, penche: .02, plie: 1 }, true),
    k(.44, { ...FRONT, main: [-8, 53, 14], arme: [54, 30, 90], buste: 2, penche: -.06, plie: 3 }), k(.58, { ...FRONT, main: [-8, 52, 16], arme: [58, 24, 90], buste: 8, penche: .02, plie: 3 }), k(.74, { gauche: [5, 56, 22], main: [-19, 60, -5], arme: [-20, 62, 60], buste: -46, penche: -.14, plie: 3 }, true), k(.88, { gauche: [6, 48, 20], main: [-19, 52, -4], arme: [-30, 44, 60], buste: -42, penche: -.06, plie: 3 }),
  ],
  embroche: [
    k(0, { main: [-8, 42, 4], arme: [0, 10, 0], buste: -14, penche: .04, plie: 3 }), k(.18, { main: [-11, 34, -7], arme: [2, 10, 0], buste: -32, penche: .12, plie: 10 }), k(.32, { main: [-3, 38, 16], arme: [0, 14, 0], buste: 12, penche: .16, plie: 6 }, true),
    k(.56, { main: [-2, 47, 13], arme: [0, 30, 0], buste: 4, penche: -.12, plie: 0 }), k(.72, { main: [-3, 48, 12], arme: [4, 33, 0], buste: 8, penche: -.16, plie: 0 }), k(.82, { main: [-2, 41, 15], arme: [0, 12, 0], buste: 4, penche: .1, plie: 5 }), k(.94, { main: [-13, 40, -7], arme: [-8, 6, 0], buste: -36, penche: -.06, plie: 6 }, true), k(1.08, { main: [-13, 38, -4], arme: [-16, 0, 0], buste: -32, penche: 0, plie: 4 }),
  ],
  visage: [
    k(0, { main: [-8, 50, 12], arme: [0, 30, 40], gauche: [6, 48, 15], buste: -10, penche: 0, plie: 0 }), k(.1, { ...TIENT, main: [-18, 58, 5], arme: [-20, 40, 70], buste: -28, penche: 0, plie: 1 }), k(.2, { ...TIENT, main: [-3, 57, 19], arme: [40, 10, 80], buste: 16, penche: .1, plie: 1 }, true),
    k(.31, { ...TIENT, main: [9, 60, 9], arme: [90, 30, 80], buste: 30, penche: .02, plie: 1 }), k(.42, { ...TIENT, main: [-3, 57, 20], arme: [-10, 10, 80], buste: -8, penche: .12, plie: 1 }, true), k(.6, { ...TIENT, main: [-14, 70, 0], arme: [-6, 88, 40], buste: -34, penche: -.14, plie: 0 }),
    k(.74, { gauche: [8, 44, 19], main: [-1, 50, 20], arme: [16, 10, 40], buste: 20, penche: .3, plie: 6 }, true), k(.88, { gauche: [8, 42, 16], main: [0, 46, 18], arme: [16, 0, 40], buste: 16, penche: .24, plie: 5 }),
  ],
  culbute: [
    k(0, { main: [-10, 48, 6], arme: [0, 20, 40], gauche: [6, 50, 14], buste: -8, penche: 0, plie: 2 }), k(.12, { main: [-14, 44, 2], arme: [0, 20, 40], gauche: [4, 60, 13], buste: -26, penche: -.06, plie: 6 }), k(.24, { main: [-10, 40, 4], arme: [0, 10, 40], gauche: [1, 48, 25], buste: -22, penche: .3, plie: 5 }, true),
    k(.4, { main: [-10, 40, 5], arme: [0, 10, 20], gauche: [2, 28, 24], buste: -18, penche: .5, plie: 12 }), k(.74, { ...MARTEAU, main: [-8, 54, 9], arme: [0, 80, 0], buste: -24 }), k(.94, { ...MARTELE, plie: 22 }, true), k(1.1, MARTELE),
  ],
  cognee: [k(0, { ...MARTEAU, main: [-6, 48, 10], plie: 8 }), k(.26, { ...MARTEAU, main: [-7, 62, 4], arme: [0, 96, 0], gauche: [8, 20, 18], buste: -28, penche: .12, plie: 14 }), k(.44, { ...MARTELE, plie: 23 }, true), k(.64, { ...MARTELE, buste: 14, plie: 22 }), k(.78, MARTEAU)],
  garrot: [
    k(0, { main: [-10, 50, 14], arme: [60, 10, 0], gauche: [8, 54, 16], buste: -10, penche: 0, plie: 2 }), k(.18, { ...GORGE, main: [-11, 61, 24], gauche: [11, 61, 24], penche: .1 }), k(.34, { ...GORGE, penche: -.16 }, true),
    k(.5, { ...GORGE, main: [-11, 50, 14], gauche: [11, 54, 13], penche: -.2, buste: 10, plie: 5 }), k(.66, { ...GORGE, main: [-11, 54, 13], gauche: [11, 48, 14], penche: -.24, buste: -10, plie: 8 }), k(.82, { ...GORGE, main: [-11, 48, 14], gauche: [11, 50, 13], penche: -.26, buste: 8, plie: 11 }),
    k(1, { ...GORGE, main: [-11, 46, 8], gauche: [11, 50, 8], penche: -.34, buste: -14, plie: 14 }, true), k(1.14, { ...GORGE, main: [-11, 42, 17], gauche: [11, 42, 17], penche: .06, plie: 6 }),
  ],
  estoc: [
    k(0, { main: [-7, 44, 4], arme: [0, 10, 0], buste: -16, penche: .02, plie: 2 }), k(.13, { main: [-10, 44, -6], arme: [2, 0, 0], buste: -32, penche: 0, plie: 6 }), k(.24, { main: [-4, 43, 11], arme: [0, 4, 0], buste: 10, penche: .2, plie: 6 }, true), k(.36, { main: [-5, 43, 7], arme: [0, 6, 0], buste: 2, penche: .1, plie: 5 }),
    k(.56, { main: [-6, 34, 4], arme: [0, 60, 0], buste: -26, penche: .24, plie: 11 }), k(.74, { main: [-1, 57, 14], arme: [0, 155, 0], buste: 16, penche: 0, plie: 0 }, true), k(.86, { main: [-1, 62, 10], arme: [0, 168, 0], buste: 18, penche: -.12, plie: 0 }),
  ],
  enfonce: [k(0, { ...PILON, main: [-5, 46, 10], arme: [0, 60, 0] }), k(.16, PILON), k(.28, PILONNE, true), k(.4, { ...PILON, main: [-3, 46, 13] }), k(.54, PILONNE, true), k(.73, { ...PILON, main: [-3, 60, 10], penche: -.08 }), k(.88, { ...PILONNE, main: [-2, 20, 15], plie: 15 }, true), k(1, { ...PILONNE, main: [-2, 21, 15], plie: 14 })],
  coupDeGrace: [
    k(0, { main: [-6, 48, 13], arme: [0, -10, 0], buste: -10, penche: 0, plie: 0 }), k(.16, { ...GRACE, main: [-6, 52, 12], arme: [6, -30, 0], penche: .02 }), k(.3, GRACE), k(.46, { ...GRACE, main: [-5, 44, 14] }),
    k(.5, { ...GRACE, main: [-6, 53, 8], arme: [8, -22, 0], buste: -18, penche: .02 }, true), k(.66, { ...GRACE, main: [-5, 47, 12], arme: [6, -56, 0] }), k(.82, { ...GRACE, main: [-9, 38, 9], arme: [-6, -48, 0], buste: -14, penche: .06, plie: 1 }),
  ],
  genouTir: [
    k(0, { ...GENOU, main: [-7, 44, 10], arme: [0, -10, 0], gauche: [6, 34, 16], penche: .1, plie: 6 }), k(.2, { ...GENOU, main: [-8, 38, 6], arme: [0, 20, 0], buste: -20, penche: .3 }), k(.38, GENOU, true), k(.5, { ...GENOU, main: [-4, 26, 11] }), k(.56, { ...GENOU, main: [-4, 26, 11] }),
    k(.61, { ...GENOU, main: [-8, 38, 4], arme: [4, 8, 0], gauche: [7, 24, 18], buste: -24, penche: .22, plie: 18 }, true), k(.8, { ...GENOU, main: [-6, 32, 8], arme: [4, -30, 0], gauche: [8, 24, 16], penche: .3, plie: 15 }), k(.98, { main: [-7, 40, 9], arme: [0, -30, 0], gauche: [6, 32, 14], buste: -10, penche: .1, plie: 6 }),
  ],
  boutPortant: [
    k(0, { main: [-6, 44, 8], arme: [0, 0, 0], buste: -14, penche: 0, plie: 0 }), k(.18, { ...APPUI, main: [-8, 50, 2], arme: [2, -20, 0], buste: -22, penche: .02 }), k(.36, APPUI, true), k(.5, { ...APPUI, main: [-6, 41, 7], plie: 8 }),
    k(.55, { ...APPUI, main: [-9, 54, -4], arme: [6, -8, 0], buste: -32, penche: -.12, plie: 3 }, true), k(.75, { ...APPUI, main: [-7, 49, 2], arme: [4, -26, 0], buste: -20, penche: .04, plie: 2 }), k(.95, { ...APPUI, main: [-7, 44, 6], arme: [0, -20, 0], penche: .04, plie: 1 }),
  ],
  deuxCartouches: [
    k(0, { main: [-6, 42, 6], arme: [0, -10, 0], buste: -14, penche: 0, plie: 1 }), k(.16, { ...APPUI, main: [-7, 40, 3], arme: [4, -46, 0] }), k(.28, { ...APPUI, main: [-7, 39, 4], arme: [4, -48, 0] }), k(.33, { ...APPUI, main: [-9, 49, -5], arme: [6, -10, 0], buste: -30, penche: -.06, plie: 3 }, true),
    k(.48, { ...APPUI, main: [-8, 50, 4], arme: [10, 26, 20], buste: -20, penche: 0, plie: 1 }), k(.56, { ...APPUI, main: [-8, 47, 0], arme: [10, 30, 20], buste: -24, penche: 0, plie: 2 }, true), k(.64, { ...APPUI, main: [-8, 50, 5], arme: [8, 22, 14], buste: -18, penche: 0, plie: 1 }, true),   // il réarme
    k(.8, { ...APPUI, arme: [4, -58, 0] }, true), k(.9, { ...APPUI, main: [-6, 42, 6], arme: [4, -58, 0], plie: 8 }), k(.95, { ...APPUI, main: [-9, 55, -4], arme: [6, -6, 0], buste: -32, penche: -.12, plie: 3 }, true), k(1.18, { ...APPUI, main: [-7, 45, 5], arme: [0, -20, 0], penche: .04, plie: 1 }),
  ],
  fusille: [
    k(0, { main: [-6, 48, 8], arme: [0, 0, 0], buste: -16, penche: 0, plie: 0 }), k(.22, { ...EPAULEE, main: [-6, 55, 7], arme: [3, -34, 0], penche: .08 }), k(.36, EPAULEE), k(.5, { ...EPAULEE, main: [-6, 52, 8.5] }),
    k(.55, { ...EPAULEE, main: [-8, 58, 1], arme: [5, -20, 0], buste: -28, penche: -.02 }, true), k(.7, { ...EPAULEE, main: [-6, 50, 6], arme: [6, -30, 0], penche: .08 }), k(.82, { ...EPAULEE, main: [-8, 48, 4], arme: [12, -14, 34], buste: -24, penche: .04 }), k(.92, { ...EPAULEE, main: [-9, 47, 0], arme: [12, -12, 36], buste: -28, penche: .04 }, true),   // la culasse
    k(1.02, { ...EPAULEE, main: [-7, 48, 6], arme: [6, -12, 12], buste: -18, penche: .02 }, true), k(1.12, { main: [-6, 47, 7], arme: [0, -10, 0], buste: -16, penche: 0, plie: 0 }),
  ],
  crosseTir: [
    k(0, { ...PILON, main: [-5, 46, 10], arme: [0, 60, 0] }), k(.16, { ...PILON, main: [-3, 58, 9] }), k(.3, PILONNE, true), k(.38, PILONNE), k(.52, { main: [-6, 50, 6], arme: [10, 40, 0], buste: -18, penche: .02, plie: 1 }), k(.72, { ...APPUI, main: [-6, 49, 3], arme: [4, -62, 0], penche: .16 }), k(.9, { ...APPUI, main: [-6, 48, 4], arme: [4, -64, 0], penche: .2 }),
    k(.95, { ...APPUI, main: [-9, 58, -4], arme: [6, -18, 0], buste: -32, penche: -.08, plie: 2 }, true), k(1.15, { ...APPUI, main: [-7, 48, 5], arme: [0, -24, 0], penche: .04, plie: 1 }),
  ],
  cloueSol: [
    k(0, { main: [-6, 50, 8], arme: [0, 20, 0], buste: -14, penche: 0, plie: 1 }), k(.22, { main: [-2, 70, 8], arme: [0, -84, 0], buste: 0, penche: -.14, plie: 0 }), k(.3, { main: [-2, 71, 7], arme: [0, -86, 0], buste: 0, penche: -.16, plie: 0 }), k(.42, ENCLOUE, true), k(.54, { ...ENCLOUE, main: [-2, 34, 17], plie: 13 }),
    k(.7, { ...ENCLOUE, main: [-2, 35, 17], arme: [70, -86, 0], buste: 14 }), k(.8, { ...ENCLOUE, main: [-3, 37, 15], arme: [70, -80, 0], buste: 16, penche: .3 }), k(.92, { main: [-14, 56, 0], arme: [-60, 34, 90], buste: -46, penche: -.1, plie: 2 }, true), k(1.08, { main: [-16, 44, 0], arme: [-80, -24, 90], buste: -44, penche: 0, plie: 1 }),   // il l'arrache, le sang suit la lame
  ],
  egorgeSol: [
    k(0, { main: [-8, 42, 8], arme: [20, 0, 0], gauche: [5, 32, 17], buste: -8, penche: .1, plie: 8 }), k(.2, { main: [-12, 30, 8], arme: [30, 0, 40], gauche: [2, 12, 20], buste: -14, penche: .56, plie: 20 }), k(.38, { main: [-3, 24, 21], arme: [80, 0, 90], gauche: [2, 25, 17], buste: 4, penche: .34, plie: 20 }),   // la tête relevée par les cheveux
    k(.52, { main: [6, 18, 22], arme: [108, 0, 90], gauche: [2, 27, 16], buste: 14, penche: .34, plie: 20 }), k(.66, { main: [-15, 20, 15], arme: [18, 6, 90], gauche: [2, 27, 15], buste: -28, penche: .3, plie: 20 }, true),
    k(.86, { main: [-18, 24, 9], arme: [-10, -10, 90], gauche: [2, 26, 15], buste: -28, penche: .28, plie: 19 }), k(.98, { main: [-16, 28, 8], arme: [-6, -10, 90], gauche: [4, 14, 22], buste: -14, penche: .42, plie: 17 }, true),   // il le lâche
  ],
  egorge: [
    k(0, { main: [-9, 46, 12], arme: [50, 0, 90], gauche: [6, 52, 14], buste: 0, penche: 0, plie: 2 }),
    k(.16, { main: [7, 52, 21], arme: [105, 0, 90], gauche: [2, 57, 22], buste: 14, penche: -.08, plie: 0 }),        // la main sur le front, la lame à gauche du cou
    k(.32, { main: [8, 52, 20], arme: [110, 4, 90], gauche: [2, 58, 18], buste: 16, penche: -.16, plie: 0 }),
    k(.44, { main: [-14, 50, 16], arme: [20, 4, 90], gauche: [2, 58, 17], buste: -26, penche: -.12, plie: 0 }, true),   // tirée d'un trait vers la droite
    k(.74, { main: [-19, 42, 7], arme: [-20, -20, 90], gauche: [2, 57, 17], buste: -28, penche: -.1, plie: 0 }),        // il le tient pendant qu'il se vide
    k(.86, { main: [-17, 40, 6], arme: [-15, -20, 90], gauche: [4, 50, 23], buste: -14, penche: .14, plie: 2 }, true),   // il le pousse
  ],
  decapite: [
    k(0, { main: [-8, 48, 9], arme: [-40, 15, 90], buste: -20, penche: 0, plie: 2 }),
    k(.2, { main: [-15, 53, 2], arme: [-125, 6, 90], buste: -52, penche: .05, plie: 5 }),
    k(.36, { main: [13, 50, 9], arme: [105, -4, 90], buste: 46, penche: .14, plie: 7 }, true),
    k(.68, { main: [14, 46, 7], arme: [120, -14, 90], buste: 50, penche: .12, plie: 7 }),        // la lame au bout, immobile, le temps que la tête retombe
  ],
  fend: [
    k(0, { main: [-4, 48, 8], arme: [0, 50, 0], buste: -10, penche: 0, plie: 0 }),
    k(.27, HAUT),
    k(.42, { main: [-1, 46, 11], arme: [0, 8, 0], buste: 0, penche: .2, plie: 4 }, true),
    k(.56, { main: [-1, 44, 11], arme: [0, 6, 0], buste: 0, penche: .24, plie: 5 }),
    k(.68, { main: [-1, 45, 9], arme: [8, 11, 0], buste: 6, penche: .1, plie: 5 }),              // il tire dessus
    k(.76, { main: [-1, 44, 11], arme: [-6, 6, 0], buste: -4, penche: .2, plie: 5 }),
    k(.86, { main: [-6, 46, -1], arme: [-20, 45, 0], buste: -24, penche: -.14, plie: 3 }, true),   // il l'arrache
  ],
  matraque: [
    k(0, { main: [-9, 50, 6], arme: [-50, 45, 90], buste: -24, penche: 0, plie: 0 }),
    k(.1, { main: [-15, 55, 1], arme: [-105, 32, 90], buste: -46, penche: 0, plie: 3 }),
    k(.27, { main: [12, 47, 8], arme: [85, 2, 90], buste: 40, penche: .15, plie: 4 }, true),
    k(.4, { main: [11, 46, 7], arme: [90, 0, 60], buste: 36, penche: .12, plie: 3 }),
    k(.63, HAUT), k(.8, BAS, true), k(.85, BAS), k(.99, HAUT), k(1.14, BAS, true),
    k(1.26, { ...BAS, main: [-1, 25, 7] }),
  ],
  crochete: [
    k(0, { main: [-6, 48, 8], arme: [-20, 60, 0], buste: -16, penche: 0, plie: 0 }), k(.18, { ...HAUT, main: [-3, 67, 0], arme: [0, 135, 0] }), k(.32, CROCHET, true), k(.48, { ...CROCHET, penche: .2 }),
    k(.6, { main: [-1, 57, 11], arme: [6, 16, 0], buste: 8, penche: .02, plie: 5 }),                                  // il tire, le crochet résiste
    k(.8, { main: [-8, 40, -2], arme: [-14, 40, 0], buste: -30, penche: -.2, plie: 6 }, true), k(.94, { main: [-9, 39, -1], arme: [-20, 34, 0], buste: -28, penche: -.12, plie: 5 }),
  ],
  etrangle: [
    k(0, { main: [-10, 50, 14], arme: [60, 10, 0], gauche: [8, 54, 16], buste: -10, penche: 0, plie: 2 }), k(.16, { ...GORGE, main: [-11, 60, 24], gauche: [11, 60, 24], penche: .1 }), k(.32, GORGE, true),
    k(.5, { ...GORGE, main: [-11, 54, 13], gauche: [11, 54, 13], penche: -.22, plie: 4 }), k(.62, { ...GORGE, main: [-11, 53, 15], gauche: [11, 54, 13], penche: -.16, buste: 7, plie: 4 }),
    k(.76, { ...GORGE, main: [-11, 54, 12], gauche: [11, 53, 15], penche: -.24, buste: -7, plie: 5 }), k(.9, { ...GORGE, main: [-11, 53, 15], gauche: [11, 53, 15], penche: -.12, plie: 5 }),
    k(1.02, { ...GORGE, main: [-10, 55, 8], gauche: [10, 57, 9], penche: -.3, buste: 16, plie: 6 }, true), k(1.14, { ...GORGE, main: [-11, 50, 18], gauche: [11, 50, 18], penche: .1, plie: 2 }),   // la nuque craque, il lâche
  ],
  pommeau: [
    k(0, { main: [-8, 50, 12], arme: [0, 30, 40], gauche: [6, 48, 15], buste: -10, penche: 0, plie: 0 }), k(.18, { ...TIENT, main: [-17, 63, 4], arme: [-10, 50, 60], buste: -30, penche: -.06, plie: 0 }),
    k(.3, { ...TIENT, main: [-1, 58, 19], arme: [40, 20, 80], buste: 20, penche: .12, plie: 2 }, true), k(.36, { ...TIENT, main: [-1, 57, 19], arme: [40, 18, 80], buste: 20, penche: .12, plie: 2 }),
    k(.53, { ...TIENT, main: [-18, 66, 3], arme: [-10, 60, 60], buste: -36, penche: -.1, plie: 0 }), k(.66, { gauche: [7, 45, 19], main: [1, 52, 20], arme: [45, 0, 80], buste: 28, penche: .24, plie: 5 }, true),
    k(.8, { gauche: [8, 42, 16], main: [2, 48, 18], arme: [40, 0, 70], buste: 24, penche: .2, plie: 4 }),
  ],
  nuque: [
    k(0, { main: [-6, 46, 9], arme: [0, 60, 0], buste: -26, penche: 0, plie: 0 }), k(.13, { main: [-8, 55, 0], arme: [0, 125, 0], buste: -38, penche: -.08, plie: 2 }),
    k(.26, { main: [-1, 59, 15], arme: [0, 152, 0], buste: 14, penche: .18, plie: 3 }, true), k(.4, { main: [-1, 57, 14], arme: [0, 148, 0], buste: 14, penche: .18, plie: 3 }),
    k(.74, { ...PILON, main: [-3, 58, 9] }), k(.96, PILONNE, true), k(1.08, { ...PILONNE, main: [-2, 24, 15] }),
  ],
  golf: [
    k(0, { main: [-5, 42, 9], arme: [-20, 20, 60], buste: -20, penche: .1, plie: 2 }), k(.12, { main: [0, 30, 13], arme: [10, -48, 90], buste: 4, penche: .35, plie: 5 }),   // il la pose à côté de la tête
    k(.36, { main: [-15, 47, 1], arme: [-120, 40, 90], buste: -54, penche: .15, plie: 4 }), k(.52, { main: [2, 29, 13], arme: [18, -46, 90], buste: 12, penche: .34, plie: 6 }, true),
    k(.64, { main: [13, 56, 5], arme: [110, 40, 90], buste: 56, penche: .02, plie: 1 }), k(.86, { main: [12, 58, 3], arme: [130, 55, 90], buste: 58, penche: -.04, plie: 0 }),   // il regarde la tête s'envoler
  ],
  arrache: [
    k(0, { ...HAUT, main: [-3, 52, 7], arme: [0, 70, 0] }), k(.18, HAUT), k(.32, BAS, true), k(.44, BAS), k(.62, { ...BAS, main: [-2, 33, 6], arme: [0, -58, 0], penche: .62, plie: 13 }),
    k(.8, { main: [-6, 47, 0], arme: [-10, 20, 0], buste: -22, penche: .02, plie: 6 }, true), k(.94, { main: [-7, 45, 1], arme: [-14, 26, 0], buste: -22, penche: 0, plie: 4 }),
  ],
  empale: [k(0, { ...EPIEU, main: [-5, 48, 9], arme: [0, -40, 0] }), k(.2, EPIEU), k(.36, EMPALE, true), k(.44, EMPALE), k(.58, { ...EPIEU, main: [-3, 56, 13], gauche: [3, 46, 15] }), k(.72, { ...EMPALE, main: [-2, 31, 16], gauche: [3, 22, 17], plie: 12 }, true), k(.84, { ...EMPALE, buste: 12 })],
  crosseSol: [k(0, { ...MARTEAU, main: [-6, 46, 11], plie: 8 }), k(.18, MARTEAU), k(.3, MARTELE, true), k(.43, MARTEAU), k(.56, MARTELE, true), k(.71, { ...MARTEAU, main: [-8, 52, 9], arme: [0, 80, 0], buste: -24 }), k(.84, { ...MARTELE, plie: 22 }, true), k(.94, MARTELE)],
  pilon: [k(0, { ...PILON, main: [-5, 46, 10], arme: [0, 60, 0] }), k(.2, PILON), k(.36, PILONNE, true), k(.42, PILONNE), k(.6, { ...PILON, main: [-3, 56, 11] }), k(.74, { ...PILONNE, main: [-2, 21, 15], plie: 13 }, true), k(.84, PILONNE)],
  acheve: [k(0, { ...HAUT, main: [-3, 52, 7], arme: [0, 70, 0] }), k(.18, HAUT), k(.34, BAS, true), k(.4, BAS), k(.55, HAUT), k(.7, BAS, true), k(.8, { ...BAS, main: [-1, 25, 7] })],
  plante: [
    k(0, { ...POINTE, main: [-6, 40, 11], arme: [0, -40, 0], plie: 8 }), k(.2, POINTE), k(.34, PLANTE, true), k(.42, PLANTE), k(.53, POINTE), k(.66, PLANTE, true),
    k(.8, { ...PLANTE, main: [-1, 14, 19], arme: [30, -80, 40] }),   // il tourne la lame
  ],
};
const mele = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);

// Pose du héros t s après le départ, ou null s'il a fini ; w : son poids (0 : la garde habituelle).
export function poseExecution(genre, t, arme) {
  const C = CLES[genre], G = GENRES[genre];
  if (!C || t < 0 || t >= G.duree) return null;
  let i = 0; while (i < C.length - 1 && C[i + 1].t <= t) i++;
  const a = C[i], b = C[Math.min(C.length - 1, i + 1)], u = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 0, f = b.sec ? u * u : u * u * (3 - 2 * u);
  const p = { main: mele(a.main, b.main, f), arme: mele(a.arme, b.arme, f), gauche: a.gauche && b.gauche ? mele(a.gauche, b.gauche, f) : null,
    buste: a.buste + (b.buste - a.buste) * f, penche: a.penche + (b.penche - a.penche) * f, plie: a.plie + (b.plie - a.plie) * f };
  if (genre === 'plante' && arme === 'katana') { p.main[1] += 22; p.plie *= .4; p.penche *= .5; p.gauche = null; }   // la longue lame se plante debout
  p.w = Math.min(1, t / ENTREE, (G.duree - t) / SORTIE);
  return p;
}
