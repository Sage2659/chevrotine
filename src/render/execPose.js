// Gestes du héros pendant une exécution (sim/executions.js) : poses clés par genre, sur les mêmes durées que GENRES.
// Repère du personnage, pieds du héros en (0, 0, 0) : x + à sa gauche, y vers le haut, z devant lui ; unités de jeu (il mesure 65).
//   main : creux de la main droite ; arme : [lacet (+ à gauche), montée, roulis] en degrés, tranchant en bas au roulis 0 ;
//   gauche : main libre (couteau) ; buste : le buste tourne (+ à gauche) ; penche : il se penche ; plie : ses genoux plient (unités).
import { GENRES } from '../sim/executions.js';

const ENTREE = .09, SORTIE = .16;                    // s : de la garde au geste, puis retour
const HAUT = { main: [-2, 66, 1], arme: [0, 125, 0], buste: 0, penche: -.12, plie: 0 };           // à deux mains, au-dessus de la tête
const BAS = { main: [-1, 24, 7], arme: [0, -36, 0], buste: 0, penche: .75, plie: 9 };             // abattu sur une tête au sol
const POINTE = { main: [-3, 42, 13], arme: [0, -88, 0], buste: -12, penche: .35, plie: 18, gauche: [6, 16, 20] };   // un genou plié, la lame en l'air
const PLANTE = { ...POINTE, main: [-2, 13, 19], buste: 6, penche: .6, plie: 21 };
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
