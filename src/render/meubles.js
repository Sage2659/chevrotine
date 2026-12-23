// Meubles des bâtiments (sim/interieurs.js, sim/plans.js), en boîtes. Les dessins sont dans mobilier/ : maison.js, boutiques.js ; outils.js : le repère, le goût d'une maison.
//   poserMeuble(B, m, S) : ajoute à B (boîtes de decor.js) le meuble m { sorte, c, r, l, p, dos (côté du mur), v, mince, fen } ; S : gout(b.style), les couleurs de la maison
//   battant(m, S) → ce qui s'ouvre quand on le fouille { W, Z, recul, p, c, axe, a } ou null (conteneurs.js)
import { TILE_VILLE as T } from '../sim/city.js';
import { alea } from './decor.js';
import { MAISON, OUVRE_MAISON, BOUGIES } from './mobilier/maison.js';
import { BOUTIQUES, OUVRE_BOUTIQUES } from './mobilier/boutiques.js';
import { gout, pieces } from './mobilier/outils.js';

export { BOIS, BOIS_2, DRAPS, ECRU, LAITON, LUEUR, METAL, METAL_2, NOIR, PAPIER, SANG, gout, teinte } from './mobilier/outils.js';
export { BOUGIES };
const M = { ...MAISON, ...BOUTIQUES }, OUVRE = { ...OUVRE_MAISON, ...OUVRE_BOUTIQUES };
export const SORTES_MEUBLES = Object.keys(M);
export const RECUL = 19;                             // adossé à une cloison, mince et au milieu de sa case, un meuble recule jusqu'à elle [u]
const NEUTRE = gout(5), long = m => m.dos === 'N' || m.dos === 'S';
export const largeur = m => (long(m) ? m.l : m.p) * T, profondeur = m => (long(m) ? m.p : m.l) * T;

// De ce repère à celui de la carte : renvoie la fonction qui pose une boîte.
export function repere(B, { c, r, l, p, dos }, recul = 0) {
  const x0 = c * T, z0 = r * T, x1 = x0 + l * T, z1 = z0 + p * T;
  return (a, y, b, w, h, d, k) => { b -= recul; B.push(dos === 'N' ? [x0 + a, y, z0 + b, w, h, d, k] : dos === 'S' ? [x1 - a - w, y, z1 - b - d, w, h, d, k] : dos === 'W' ? [x0 + b, y, z1 - a - w, d, h, w, k] : [x1 - b - d, y, z0 + a, d, h, w, k]); };
}
// La caméra regarde du sud-est. Ce qui est pendu à un mur du sud ou de l’est flotterait devant la pièce : coupé à la hauteur donnée, comme ces murs.
const COUPES = { cheminee: 40, cuisiniere: 46, kitchenette: 46, evier: 46, planTravail: 46, gardeManger: 56, lavaboWc: 46, etabli: 46, commode: 50, sechoirs: 56, arriereBar: 50, planInox: 46, grill: 46, rayon: 48, vitrineFroide: 44, apothicaire: 42, armoireSoins: 52, classeurs: 56, etagere: 60, etagereJouets: 44 };
export function poserMeuble(B, m, S = NEUTRE) {
  const f = M[m.sorte], q = i => alea(m.v || 0, Math.floor(i * 7), 3), h = m.dos === 'S' || m.dos === 'E' ? COUPES[m.sorte] : 0; if (!f) return;
  const L = h ? [] : B; f(pieces(repere(L, m, m.mince ? RECUL : 0), largeur(m), profondeur(m), q, S, m));
  if (h) for (const b of L) if (b[1] < h) { if (b[1] + b[4] > h) { b[4] = h - b[1]; if (b[3] > 14 || b[5] > 14) B.push([b[0], h, b[2], b[3], .8, b[5], '#d8d0bb']); } B.push(b); }
}
export function battant(m, S = NEUTRE) { const f = OUVRE[m.sorte], W = largeur(m); return f ? { W, Z: profondeur(m), recul: m.mince ? RECUL : 0, ...f({ W, S, m }) } : null; }
