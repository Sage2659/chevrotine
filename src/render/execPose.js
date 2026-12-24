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
const k = (t, pose, sec = false) => ({ t, sec, ...pose });   // sec : on y arrive de plus en plus vite (le coup), sinon en douceur
const CLES = {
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
