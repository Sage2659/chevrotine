// Les six passages entre deux lieux : quelques cases étroites qu'on franchit dans un seul sens. Une fois le héros sorti, ils se ferment (jeu.js).
// Pur. PASSAGES[id] = { nom, batir (L) → { cases [[c, r, l, p]] qui se ferment, par : l'image, type : de quoi elles sont faites } } ; 9 × 9 cases, on
// entre et sort au milieu (rangées 2 à 6).
import { CARRELAGE, EAU, HERBE, MOBILIER, PALISSADE, PAVE, RAYON, RIDEAU, ROUTE, SOL, TROTTOIR } from '../chantier.js';

export const LONG = 9, HAUT = 9, MILIEU = 4;
export const PASSAGES = {
  haie: { nom: 'Le trou dans la haie', batir(L) {
    L.sol(HERBE, 0, 0, 9, 9); L.haie(0, 0, 9, 1); L.haie(0, 8, 9, 1); L.haie(4, 1, 1, 2); L.haie(4, 5, 1, 3); L.haie(5, 1, 1, 2); L.haie(5, 6, 1, 2); L.arbres([[2, 1], [7, 7], [2, 7]]);
    return { cases: [[4, 3, 1, 2]], par: 'tronc', type: MOBILIER };
  } },
  maison: { nom: 'La maison traversée', batir(L) {
    L.sol(HERBE, 0, 0, 9, 9); L.haie(0, 0, 9, 1); L.haie(0, 8, 9, 1); const b = L.maison(1, 1, 7, 7, 'W', { type: 'boutique', genres: ['traversee'], haut: 1, vitres: 'NS' }), a = L.cote('W'), z = L.cote('E');
    if (!b.portes.some(d => d[2] === a)) L.porte(b, 'W', 4); if (!b.portes.some(d => d[2] === z)) L.porte(b, 'E', 4); b.fermee = .01;
    const d = b.portes.find(q => q[2] === z); return { plan: d ? [[d[0], d[1]]] : [], par: 'armoire', type: RIDEAU, b };
  } },
  palissade: { nom: 'La palissade', batir(L) {
    L.sol(PAVE, 0, 0, 9, 9); L.palissade(0, 0, 9, 1); L.palissade(0, 8, 9, 1); L.palissade(4, 1, 1, 3); L.palissade(4, 6, 1, 2); L.baril(6, 7); L.gros('palettes', 2, 1); L.arbre(7, 1);
    return { cases: [[4, 4, 1, 2]], par: 'planches', type: PALISSADE };
  } },
  passerelle: { nom: 'La passerelle', batir(L) {
    L.sol(PAVE, 0, 0, 9, 9); L.sol(EAU, 1, 0, 7, 9); L.sol(SOL, 0, 3, 9, 3); L.grille(0, 0, 1, 2); L.grille(0, 7, 1, 2); L.grille(8, 0, 1, 2); L.grille(8, 7, 1, 2); L.objet('pont', 1, 3, 7, 3, { plein: 0, passage: true });
    return { cases: [[3, 3, 3, 3]], par: 'effondre', type: EAU };
  } },
  bus: { nom: 'Le bus couché', batir(L) {
    L.sol(ROUTE, 0, 0, 9, 9); L.muret(0, 0, 9, 1); L.muret(0, 8, 9, 1); L.objet('busTraverse', 3, 1, 3, 3, { plein: RAYON, bout: 'haut' }); L.objet('busTraverse', 3, 6, 3, 2, { plein: RAYON, bout: 'bas' }); L.gros('beton', 1, 1); L.caisse(7, 7);
    return { cases: [[4, 4, 1, 2]], par: 'toles', type: MOBILIER };
  } },
  rideau: { nom: 'Le rideau de fer', batir(L) {
    L.sol(PAVE, 0, 0, 9, 9); L.muret(0, 0, 9, 1); L.muret(0, 8, 9, 1); L.objet('portail', 4, 1, 1, 2, { plein: RAYON }); L.objet('portail', 4, 6, 1, 2, { plein: RAYON }); L.objet('linteau', 4, 1, 1, 7, { plein: 0 }); L.sol(TROTTOIR, 4, 3, 1, 3); L.gros('palettes', 7, 1);
    return { cases: [[4, 3, 1, 3]], par: 'rideau', type: RIDEAU };
  } },
};
export { CARRELAGE };
