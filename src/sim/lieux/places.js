// Les dix-sept lieux ouverts des cartes du mode roguelite. Chacun se traverse de gauche à droite, de (0, e) à (w − 1, s), par trois chemins au moins :
// tout droit dans la mêlée, par le butin, ou par le côté ; aucun ne finit en impasse, sauf ceux qui mènent à un coffre. Pur.
//   LIEUX[id] = { nom, w, h, e, s (rangées où l'on entre et sort), danger (1 à 3), repere, batir (L) } ; L : atelier.js
//   Les énigmes sont notées dans le plan (L.note) et deviennent des éléments (elements/lieux.js).
import { EAU, HERBE, MARITIME, MOBILIER, PAVE, RAYON, ROUTE, SOL, TROTTOIR, VIDE } from './atelier.js';

const large = 5;                                      // cases ouvertes à l'entrée et à la sortie
// Une rue d'un bord à l'autre, ses trottoirs, son nom
function rue(L, r, c = 0, l = L.w, n = 5) { L.sol(TROTTOIR, c, r - 1, l, n + 2); L.sol(ROUTE, c, r, l, n); L.route(c, r + n / 2, c + l, r + n / 2, n / 2); }
const vitrine = L => L.unDe(['epicerie', 'laverie', 'bar', 'superette', 'cafe']);
const rangee = (L, l, r, debout, plus) => { for (const c of l) if (L.si(.8)) L.voiture(c, r, debout, plus); };

export const LIEUX = {
  // ---------- suburbs ----------
  lotissement: { nom: 'Le lotissement', w: 37, h: 29, e: 14, s: 14, danger: 1, repere: 'Le réverbère encore allumé', batir(L) {
    L.sol(HERBE, 0, 0, L.w, L.h); rue(L, 12); L.bord('haie', { ...this, breches: [['N', 22, 2], ['S', 12, 2], ['N', 1, 2]] });
    L.maison(2, 3, 11, 7); L.maison(24, 3, 11, 7); L.maison(14, 19, 11, 7, 'N');       // trois maisons, et des jardins ouverts entre elles
    L.gros('piscineGonflable', 16, 5); L.gros('tente', 5, 21); L.gros('brasero', 8, 23); L.gros('tronc', 29, 22); L.gros('meubles', 32, 20); L.arbres([[20, 8], [9, 19], [3, 24], [33, 24]]); L.baril(30, 25);
    L.palissade(13, 6, 2, 1); L.palissade(11, 21, 3, 1); L.palissade(12, 26); L.palissade(26, 27); L.sol(PAVE, 22, 3, 2, 8); L.sol(PAVE, 25, 18, 3, 6);
    L.voiture(8, 13); L.voiture(18, 15); L.voiture(27, 12); L.voiture(22, 4, true); L.voiture(26, 20, true); L.baril(13, 13);
    L.gros('balancoire', 15, 1); L.gros('barbecue', 9, 1); L.gros('piscineGonflable', 29, 1); L.gros('canape', 16, 27); L.gros('poteau', 11, 10);
    L.caisse(13, 3); L.caisse(35, 2); L.soin(5, 27); L.arme(35, 26); L.caisse(22, 27); L.arbres([[1, 5], [36, 10], [13, 9], [2, 22], [1, 26], [35, 17], [12, 24], [27, 25]]);
    L.lampe(6, 11); L.lampe(20, 17); L.objet('reverbere', 34, 17, 1, 1); L.dormeur(13, 4); L.dormeur(23, 2); L.note('tondeuse', 20, 27); L.note('arroseur', 23, 10);
  } },
  parc: { nom: 'Le parc et l’étang', w: 37, h: 27, e: 13, s: 13, danger: 1, repere: 'Le kiosque, au milieu de l’eau', batir(L) {
    L.sol(HERBE, 0, 0, L.w, L.h); L.bord('haie', { ...this, breches: [['N', 9, 2], ['N', 27, 2], ['S', 10, 2], ['S', 26, 2]] });
    L.sol(PAVE, 0, 12, 10, 3); L.sol(PAVE, 27, 12, 10, 3); L.sol(PAVE, 9, 4, 19, 2); L.sol(PAVE, 9, 21, 19, 2); L.sol(PAVE, 8, 4, 2, 19); L.sol(PAVE, 27, 4, 2, 19);
    L.sol(EAU, 12, 7, 13, 13); L.sol(EAU, 11, 9, 15, 9); for (const [c, r] of [[12, 7], [24, 7], [12, 19], [24, 19]]) L.sol(HERBE, c, r);
    L.sol(HERBE, 15, 10, 7, 7); for (const [c, r] of [[15, 10], [21, 10], [15, 16], [21, 16]]) L.sol(EAU, c, r); L.sol(PAVE, 16, 13, 5, 1);
    L.sol(SOL, 10, 12, 6, 2); L.sol(SOL, 21, 12, 6, 2); L.objet('pont', 11, 12, 4, 2, { plein: 0 }); L.objet('pont', 22, 12, 4, 2, { plein: 0 });
    L.objet('kiosque', 17, 10, 3, 2); L.coffre(18, 15); L.objet('barqueParc', 13, 17, 2, 1, { plein: EAU }); L.objet('banc', 12, 3, 2, 1); L.objet('banc', 23, 3, 2, 1); L.objet('banc', 17, 23, 2, 1, { vers: 'N' }); L.objet('banc', 30, 15, 2, 1, { vers: 'N' });
    L.arbres([[3, 3], [5, 6], [2, 8], [6, 2], [4, 18], [6, 20], [3, 23], [14, 1], [21, 1], [31, 3], [33, 6], [34, 9], [30, 18], [33, 20], [31, 23], [15, 24], [22, 24], [6, 24]]);
    L.gros('tente', 32, 2); L.gros('brasero', 31, 5); L.gros('tronc', 3, 16); L.soin(11, 24); L.caisse(34, 24); L.caisse(2, 2); L.munitions(25, 24); L.zombie(33, 7, 'spitter'); L.dormeur(19, 23); L.dormeur(6, 9); L.lampe(8, 10); L.lampe(29, 11);
    L.note('ballon', 13, 23);
  } },
  baseball: { nom: 'Le terrain de baseball', w: 37, h: 27, e: 15, s: 8, danger: 2, repere: 'Les projecteurs du stade', batir(L) {
    L.sol(HERBE, 0, 0, L.w, L.h); L.sol(PAVE, 0, 13, 5, 5); L.bord('grille', { ...this, breches: [['N', 17, 2], ['S', 12, 2], ['S', 30, 2]] });
    for (let i = 0; i < 7; i++) L.sol(SOL, 14 + i, 9 + i, 13 - i, 1);                         // le terre-battu : le quart de cercle autour du marbre
    L.sol(SOL, 12, 8, 16, 2); L.sol(HERBE, 17, 11, 6, 3); L.objet('losange', 14, 8, 13, 13, { plein: 0 }); L.sol(SOL, 14, 16, 13, 4); L.objet('monticule', 19, 13, 2, 2, { plein: 0 });
    L.objet('gradins', 5, 4, 11, 2, { plein: RAYON }); L.objet('gradins', 20, 4, 10, 2, { plein: RAYON }); L.sol(PAVE, 1, 1, 35, 2); L.objet('matStade', 2, 3, 1, 1); L.objet('matStade', 33, 3, 1, 1); L.objet('tableauScore', 17, 24, 6, 1, { vers: 'N' });
    L.boutique('cafe', 4, 18, 7, 7, 'N', { enseigne: ['HOT DOGS', '#a33a2c'] }); L.gros('busScolaire', 28, 21); L.gros('tente', 13, 21); L.coffre(19, 14);
    L.caisse(3, 25); L.soin(12, 25); L.caisse(34, 24); L.munitions(26, 1); L.baril(25, 9); L.baril(6, 11); L.sacs(29, 11, 1, 3); L.objet('banc', 30, 12, 1, 3, { vers: 'W' });
    for (const [c, r] of [[16, 11], [24, 11], [16, 17], [23, 17]]) L.dormeur(c, r); L.zombie(28, 14, 'runner'); L.arbres([[2, 8], [2, 21], [35, 15], [34, 18], [14, 25]]); L.note('stadium', 32, 4, { vise: [20, 14] }); L.note('ballon', 9, 8);
  } },
  ecole: { nom: 'L’école et ses bus', w: 38, h: 28, e: 16, s: 16, danger: 2, repere: 'La cloche de l’école', batir(L) {
    L.sol(ROUTE, 0, 0, L.w, L.h); L.sol(HERBE, 0, 0, L.w, 11); L.sol(TROTTOIR, 0, 10, L.w, 2); L.sol(HERBE, 0, 24, L.w, 4); L.sol(TROTTOIR, 0, 23, L.w, 1); L.bord('grille', { ...this, breches: [['N', 2, 2], ['S', 8, 2], ['S', 24, 2]] });
    const b = L.batir({ c: 5, r: 2, l: 25, p: 8, face: 'S', type: 'boutique', genres: ['ecole'], enseigne: ['ELEMENTARY SCHOOL', '#7a2f28'], couleur: '#8e4a3a' }); b.lieu = 'ecole'; L.porte(b, 'S', 18); L.porte(b, 'S', 27); L.porte(b, 'N', 27);
    L.objet('clocher', 32, 6, 2, 2); L.objet('drapeau', 3, 9, 1, 1);
    L.gros('busScolaire', 5, 12); L.gros('busScolaire', 14, 12); L.gros('busScolaire', 23, 12); L.gros('busScolaire', 9, 20, 2); L.gros('busScolaire', 19, 20); for (let c = 4; c < 32; c += 4) L.ligne(c, 19, 3, true);
    L.voiture(29, 21); L.baril(27, 18); L.baril(17, 18); L.objet('portiqueJeux', 33, 2, 3, 2); L.objet('panierBasket', 35, 9); L.arbres([[2, 25], [7, 25], [13, 26], [21, 25], [29, 26], [35, 25], [3, 4], [31, 1]]);
    L.caisse(34, 26); L.soin(2, 19); L.caisse(16, 25); L.munitions(35, 12); L.zombie(31, 19, 'runner'); L.zombie(16, 15); L.lampe(12, 11); L.lampe(30, 23);
    L.note('cocktails', 25, 6, { dedans: true }); L.note('appelEcole', 4, 11, { vise: [33, 9.5] });
  } },
  // ---------- strip mall ----------
  parking: { nom: 'Le grand parking', w: 40, h: 28, e: 18, s: 14, danger: 2, repere: 'L’enseigne géante du centre commercial', batir(L) {
    L.sol(ROUTE, 0, 0, L.w, L.h); L.sol(SOL, 0, 0, L.w, 2); L.sol(TROTTOIR, 0, 9, L.w, 2); L.sol(HERBE, 0, 25, L.w, 3); L.bord('grille', { ...this, breches: [['N', 1, 2], ['S', 9, 2], ['S', 30, 2], ['N', 36, 2]] });
    const l = ['epicerie', 'bar', 'superette']; if (L.si(.5)) l.reverse(); const a = L.boutique(l[0], 2, 2, 10, 7), b = L.boutique(l[1], 12, 2, 10, 7), d = L.boutique('armurerie', 22, 2, 10, 7); if (L.si(.5)) L.porte(a, 'N', 4); L.porte(d, 'S', 29);
    L.fissure(b, d, 5); L.coffre(34, 3); L.objet('benne', 33, 5, 2, 1); L.objet('benne', 36, 7, 2, 1); L.sol(TROTTOIR, 32, 2, 1, 8);
    for (let c = 5; c < 35; c += 3) { L.ligne(c, 12, 2, true); L.ligne(c, 21, 2, true); } rangee(L, [5, 8, 14, 20, 26, 29], 12, true); rangee(L, [8, 11, 17, 23, 29, 32], 21, true); L.voiture(17, 12, true, { alarme: true, couleur: '#e0b13a', modele: 'sportive', fouille: true }); L.voiture(20, 21, true, { alarme: true });
    L.objet('corral', 11, 12, 1, 2); L.objet('corral', 26, 21, 1, 2); L.objet('enseigneGeante', 35, 23, 2, 1, { texte: 'MEGA PLAZA' }); L.gros('caddies', 13, 17); L.gros('beton', 24, 17); L.baril(22, 13); L.baril(12, 23);
    L.caisse(37, 25); L.soin(3, 25); L.caisse(20, 26); L.arbres([[6, 26], [14, 26], [27, 26], [34, 26]]); L.lampe(10, 16); L.lampe(24, 19); L.lampe(33, 12); L.dormeur(19, 17); L.note('chariots', 30, 10); L.note('marchand', 38, 11);
  } },
  motel: { nom: 'Le motel et la station', w: 41, h: 28, e: 18, s: 10, danger: 2, repere: 'Le grand néon du motel', batir(L) {
    L.sol(ROUTE, 0, 0, L.w, L.h); L.sol(HERBE, 0, 0, L.w, 3); L.sol(TROTTOIR, 1, 9, 32, 2); L.sol(HERBE, 0, 25, L.w, 3); L.bord('palissade', { ...this, breches: [['N', 32, 2], ['S', 6, 2], ['S', 22, 2]] });
    const ch = [0, 1, 2, 3, 4].map(i => L.batir({ c: 3 + i * 6, r: 3, l: 5, p: 6, face: 'S', type: 'mobilhome', genres: ['chambreMotel'], couleur: i % 2 ? '#c2a878' : '#b5966a', arriere: false }));
    const ferme = 1 + L.alea(0, 2), cache = ferme === 3 ? 0 : 4; L.serrure({ nom: `la chambre ${ferme + 1}`, b: ch[ferme], cle: `la clé de la chambre ${ferme + 1}`, dans: ch[cache], indice: `La clé est dans la chambre ${cache + 1}`, coffre: true }); L.porte(ch[cache === 0 ? 1 : 3], 'N', 1);
    L.objet('auventMotel', 2, 9, 31, 1, { plein: 0 }); L.objet('neonMotel', 34, 3, 2, 1, { texte: 'SUNSET MOTEL' });
    const s = L.boutique('epicerie', 26, 18, 10, 7, 'N', { enseigne: ['GAS & GO', '#a33a2c'] }); s.lieu = 'station'; L.porte(s, 'S', 30); L.objet('auventStation', 13, 14, 10, 6, { plein: 0 }); for (const [c, r] of [[15, 15], [20, 15], [15, 18], [20, 18]]) L.note('pompe', c, r);
    L.sol(PAVE, 12, 13, 12, 8); for (const [c, r] of [[13, 14], [22, 14], [13, 19], [22, 19]]) L.objet('poteauAuvent', c, r);
    L.voiture(8, 13); L.voiture(5, 23); L.voiture(10, 22); L.voiture(17, 17); L.voiture(30, 13); for (let c = 4; c < 32; c += 4) L.ligne(c, 11, 2, true); L.objet('piscineMotel', 4, 13, 1, 1, { plein: 0 });
    L.caisse(24, 24); L.soin(38, 24); L.caisse(38, 4); L.munitions(9, 1); L.note('marchand', 38, 16); L.note('machines', 32, 9); L.arbres([[37, 1], [39, 6], [2, 26], [13, 26], [36, 26]]); L.zombie(31, 15, 'runner'); L.dormeur(25, 16); L.lampe(11, 11); L.lampe(25, 12); L.baril(24, 21);
  } },
  drivein: { nom: 'Le drive-in', w: 40, h: 28, e: 17, s: 17, danger: 2, repere: 'L’écran, visible de partout', batir(L) {
    L.sol(ROUTE, 0, 0, L.w, L.h); L.sol(HERBE, 0, 0, L.w, 3); L.sol(PAVE, 5, 5, 30, 1); L.sol(HERBE, 0, 26, L.w, 2); L.bord('palissade', { ...this, breches: [['N', 2, 2], ['N', 36, 2], ['S', 5, 2], ['S', 31, 2]] });
    L.objet('ecran', 9, 3, 22, 1, { plein: RAYON }); L.sol(PAVE, 9, 4, 22, 1);
    for (let c = 6; c < 34; c += 4) { L.ligne(c, 7, 2, true); L.ligne(c + 2, 12, 2, true); } rangee(L, [6, 10, 14, 18, 22, 26, 30], 7, true); rangee(L, [8, 12, 24, 28, 32], 12, true);
    for (const c of [9, 17, 25]) L.objet('borneSon', c, 7); for (const c of [11, 27]) L.objet('borneSon', c, 12);
    const b = L.boutique('cabine', 16, 16, 8, 6, 'S', { enseigne: ['SNACKS', '#a33a2c'] }); L.porte(b, 'W', 18); L.porte(b, 'E', 18); L.note('film', 19, 18, { b, vise: [20, 6] });
    L.coffre(36, 4); L.caisse(3, 4); L.soin(36, 14); L.caisse(20, 24); L.munitions(4, 22); L.baril(13, 14); L.baril(30, 15); L.gros('semi', 27, 23); L.voiture(7, 23); L.voiture(12, 24); L.dormeur(8, 15); L.dormeur(29, 11); L.zombie(35, 9, 'spitter'); L.arbres([[2, 6], [37, 7], [2, 25], [24, 26], [37, 25]]); L.lampe(4, 14); L.lampe(35, 20);
  } },
  // ---------- triple-deckers ----------
  cours: { nom: 'Les arrière-cours', w: 39, h: 30, e: 13, s: 16, danger: 2, repere: 'Le château d’eau, tout au bout', batir(L) {
    L.sol(HERBE, 0, 0, L.w, L.h); rue(L, 11); L.sol(ROUTE, 34, 11, 5, 9); L.sol(PAVE, 1, 25, 37, 4); L.bord('palissade', { ...this, breches: [['N', 12, 2], ['S', 13, 2], ['N', 30, 2], ['S', 26, 2]] });
    L.immeuble(3, 3, 8, 7); L.maison(22, 3, 7, 7); L.maison(15, 18, 7, 7, 'N');         // trois bâtiments ; le reste : des cours qu'on traverse
    L.gros('canape', 15, 4); L.gros('meubles', 17, 8); L.gros('tente', 5, 20); L.gros('brasero', 8, 22); L.gros('tronc', 27, 21); L.gros('palettes', 29, 19); L.arbres([[14, 8], [19, 3], [4, 24], [31, 22]]); L.baril(26, 24);
    L.palissade(11, 6, 2, 1); L.palissade(20, 5, 2, 1); L.palissade(13, 25, 1, 2); L.palissade(23, 27, 1, 2); L.palissade(22, 21, 3, 1); L.objet('chateauEau', 33, 4, 3, 3); L.objet('benne', 1, 9, 2, 1); L.objet('benne', 29, 8, 2, 1);
    L.voiture(17, 12); L.voiture(27, 15); L.voiture(6, 14); L.gros('brasero', 24, 12); L.gros('canape', 11, 16); L.gros('meubles', 21, 27); L.gros('palettes', 33, 23); L.note('linge', 7, 26, { c1: 11, r1: 26 }); L.note('linge', 26, 27, { c1: 30, r1: 27 }); L.note('basket', 35, 25);
    L.caisse(21, 2); L.soin(12, 4); L.arme(31, 2); L.caisse(2, 26); L.munitions(24, 25); L.zombie(31, 13, 'runner'); L.dormeur(21, 7); L.dormeur(24, 23); L.arbres([[1, 5], [31, 4], [2, 21], [12, 22], [33, 28], [37, 9]]); L.lampe(13, 10); L.lampe(29, 16); L.baril(20, 14);
  } },
  chantier: { nom: 'Le chantier', w: 38, h: 28, e: 8, s: 18, danger: 2, repere: 'La grue', batir(L) {
    L.sol(SOL, 0, 0, L.w, L.h); L.sol(ROUTE, 0, 6, 6, 5); L.sol(ROUTE, 31, 16, 7, 5); L.bord('grille', { ...this, breches: [['N', 9, 2], ['S', 13, 2], ['S', 30, 2]] });
    L.objet('trou', 13, 9, 9, 9, { plein: VIDE }); L.sol(SOL, 13, 12, 9, 2); L.objet('planches', 13, 12, 9, 2, { plein: 0 }); L.sol(SOL, 17, 9, 1, 9); L.objet('planches', 17, 9, 1, 9, { plein: 0, debout: true });
    const b = L.batir({ c: 3, r: 19, l: 7, p: 5, face: 'N', type: 'mobilhome', genres: ['baraque'], couleur: '#c9862b' }); b.lieu = 'baraque'; L.objet('grueTour', 24, 9, 3, 3);
    // le coffre derrière le conteneur que la grue déplace
    L.muret(28, 1, 1, 3); L.muret(35, 1, 1, 3); L.coffre(32, 1); L.caisse(30, 1); L.levier({ nom: 'le conteneur', c: 29, r: 3, l: 6, p: 1, ou: [18, 4], vers: [29, 6] });
    L.pile(21, 2, 3, 2, 1); L.pile(27, 21, 6, 2, 1); L.pile(29, 24, 3, 2, 2); L.objet('tuyaux', 6, 14, 4, 1); L.objet('tuyaux', 23, 16, 4, 1); L.objet('betonniere', 11, 21, 2, 1); L.gros('palettes', 11, 5); L.gros('palettes', 25, 20); L.gros('beton', 14, 20); L.gros('beton', 19, 20); L.gros('bobine', 9, 3);
    L.voiture(3, 3, false, { modele: 'pickup', couleur: '#e0b13a' }); L.caisse(4, 25); L.soin(35, 25); L.munitions(16, 24); L.caisse(11, 2); L.baril(23, 14); L.baril(11, 15); L.zombie(28, 12, 'spitter'); L.dormeur(9, 11); L.arbres([[36, 2], [1, 17], [1, 25], [21, 26]]); L.lampe(7, 6); L.lampe(30, 14); L.note('elevateur', 24, 23);
  } },
  barrage: { nom: 'Le barrage de police', w: 39, h: 28, e: 9, s: 18, danger: 3, repere: 'Les gyrophares', batir(L) {
    L.sol(ROUTE, 0, 0, L.w, L.h); L.sol(TROTTOIR, 0, 0, L.w, 4); L.sol(TROTTOIR, 0, 24, L.w, 4); L.bord('grille', { ...this, breches: [['N', 6, 2], ['S', 9, 2], ['N', 28, 2], ['S', 28, 2]] });
    for (const [c, r] of [[10, 5], [10, 8], [10, 11]]) L.gros('beton', c, r, 1); for (const [c, r] of [[20, 13], [20, 16], [20, 19]]) L.gros('beton', c, r, 1); for (const [c, r] of [[31, 5], [31, 8]]) L.gros('beton', c, r, 1);
    L.sacs(11, 14, 3, 1); L.sacs(21, 11, 3, 1); L.sacs(29, 13, 1, 3); L.voiture(13, 7, false, { police: true, couleur: '#e8e8e6', modele: 'berline', fouille: false }); L.voiture(23, 15, true, { police: true, couleur: '#e8e8e6', modele: 'suv', fouille: false }); L.voiture(5, 17, false, { police: true, couleur: '#e8e8e6', modele: 'berline', fouille: false }); L.voiture(5, 13); L.voiture(27, 21); L.voiture(33, 11);
    L.objet('fourgonPolice', 14, 17, 4, 2, { plein: RAYON }); L.serrure({ nom: 'le fourgon de la police', point: [16, 19], cle: 'les clés du sergent', garde: [26, 17], indice: 'Le sergent a les clés, plus loin dans le barrage', armes: true });
    L.objet('tentePolice', 23, 5, 3, 3); L.arme(26, 5); L.objet('miradorPolice', 35, 3, 2, 2); L.soin(35, 6); L.munitions(27, 7); L.caisse(3, 26); L.caisse(18, 25); L.soin(33, 25); L.baril(22, 9); L.baril(12, 21); L.gros('projecteur', 17, 4); L.gros('triage', 28, 2);
    if (L.camp) { L.pillard(12, 12); L.pillard(12, 16, 'shotgun', [12, 21]); L.pillard(24, 9, 'pistol', [24, 4]); L.pillard(30, 17, 'shotgun'); } else { L.zombie(33, 13, 'runner'); L.zombie(8, 20); }
    L.dormeur(17, 13); L.mort(15, 9); L.mort(24, 10); L.arbres([[14, 2], [21, 26], [8, 26], [37, 26]]); L.lampe(8, 3); L.lampe(26, 24); L.note('fumigenes', 24, 9); L.note('radio', 30, 6);
  } },
  // ---------- downtown ----------
  carrefour: { nom: 'Le carrefour du métro', w: 38, h: 33, e: 16, s: 16, danger: 2, repere: 'L’horloge du carrefour', batir(L) {
    L.sol(TROTTOIR, 0, 0, L.w, L.h); L.sol(ROUTE, 0, 13, L.w, 7); L.sol(ROUTE, 15, 0, 8, L.h); L.route(0, 16.5, L.w, 16.5, 3.5); L.route(19, 0, 19, L.h, 4); L.bord('grille', { ...this, breches: [['N', 15, 8], ['S', 15, 8]] });
    const noms = ['cafe', 'laverie', 'superette', 'bar', 'epicerie']; const p = () => noms.splice(L.alea(0, noms.length - 1), 1)[0]; const f = s => (s === 'cafe' || s === 'laverie' ? [7, 7] : [10, 7]);
    { const s = p(), [l, q] = f(s), b = L.boutique(s, 14 - l, 3, l, q); L.porte(b, 'E', 6); L.porte(b, 'N', 9); } { const s = p(), [l, q] = f(s), b = L.boutique(s, 24, 3, l, q); L.porte(b, 'W', 6); L.porte(b, 'N', 28); }
    { const s = p(), [l, q] = f(s), b = L.boutique(s, 14 - l, 23, l, q, 'N'); L.porte(b, 'E', 26); L.porte(b, 'S', 9); } { const s = p(), [l, q] = f(s), b = L.boutique(s, 24, 23, l, q, 'N'); L.porte(b, 'W', 26); L.porte(b, 'S', 28); }
    L.objet('horloge', 18, 15, 2, 2); L.metro([1, 6], [35, 20]); L.gros('busVille', 26, 14); L.voiture(17, 5, true); L.voiture(20, 25, true); L.voiture(9, 18); L.voiture(29, 18); L.voiture(5, 14); L.gros('brulee', 21, 8, 1);
    L.objet('kiosqueJournaux', 11, 11, 2, 1); L.objet('banc', 27, 11, 2, 1); L.caisse(2, 30); L.soin(35, 30); L.arme(35, 2); L.munitions(6, 11); L.baril(24, 20); L.baril(16, 21); L.lampe(12, 21); L.lampe(25, 12); L.lampe(12, 12); L.lampe(25, 21); L.zombie(16, 3, 'runner'); L.zombie(21, 30); L.zombie(18, 28); L.dormeur(10, 21); L.note('hautParleur', 34, 11);
  } },
  marche: { nom: 'La place du marché', w: 38, h: 28, e: 14, s: 14, danger: 2, repere: 'La statue de la fontaine', batir(L) {
    L.sol(PAVE, 0, 0, L.w, L.h); L.sol(TROTTOIR, 0, 12, L.w, 5); L.bord('muret', { ...this, breches: [['N', 3, 3], ['N', 18, 3], ['S', 5, 3], ['S', 24, 3]] });
    L.sol(EAU, 15, 12, 6, 5); for (const [c, r] of [[15, 12], [20, 12], [15, 16], [20, 16]]) L.sol(PAVE, c, r); L.objet('fontaine', 15, 12, 6, 5, { plein: 0 }); L.objet('statue', 17, 13, 2, 3, { plein: MOBILIER });
    const etal = (c, r, vers) => L.objet('etal', c, r, 3, 2, { vers }); for (const c of [5, 10, 15, 20]) etal(c, 5, 'S'); for (const c of [6, 11, 16, 21, 28]) etal(c, 21, 'N'); etal(9, 9, 'E'); etal(24, 19, 'S');
    const b = L.batir({ c: 26, r: 2, l: 10, p: 8, face: 'S', type: 'boutique', genres: ['eglise'], couleur: '#a9a196', enseigne: ["ST. BRENDAN'S", '#3a3e44'], arriere: true }); b.lieu = 'eglise'; L.porte(b, 'W', 5); L.objet('clocheEglise', 24, 2, 2, 2);
    L.arbres([[11, 8], [22, 10], [11, 19], [24, 17], [33, 12], [33, 18], [3, 9]]); L.gros('tente', 33, 23); L.gros('caddies', 2, 19); L.coffre(35, 25); L.caisse(8, 2); L.caisse(13, 3); L.soin(24, 24); L.munitions(3, 24); L.caisse(18, 24); L.baril(26, 12); L.baril(9, 16);
    L.zombie(29, 15, 'runner'); L.zombie(27, 17); L.zombie(12, 13); L.dormeur(9, 24); L.dormeur(19, 8); L.lampe(13, 10); L.lampe(23, 14); L.lampe(31, 20); L.note('jukebox', 23, 7); L.note('marchand', 4, 6);
  } },
  quarantaine: { nom: 'La quarantaine', w: 40, h: 28, e: 9, s: 19, danger: 3, repere: 'Le projecteur de l’armée', batir(L) {
    L.sol(ROUTE, 0, 0, L.w, L.h); L.sol(PAVE, 22, 0, 18, 12); L.sol(HERBE, 0, 23, L.w, 5); L.bord('grille', { ...this, breches: [['N', 8, 2], ['S', 7, 2], ['S', 28, 2], ['N', 36, 2]] });
    const b = L.batir({ c: 23, r: 2, l: 13, p: 7, face: 'S', type: 'boutique', genres: ['couloirHopital'], enseigne: ['FIELD HOSPITAL', '#1f3f5a'], couleur: '#8d918c' }); b.lieu = 'hopital'; L.porte(b, 'S', 33); L.porte(b, 'W', 5); L.porte(b, 'E', 5);
    L.objet('tenteArmee', 5, 4, 5, 3); L.objet('tenteArmee', 13, 4, 5, 3); L.objet('tenteArmee', 5, 14, 5, 3); L.gros('triage', 5, 8); L.gros('triage', 14, 9); L.sacs(19, 1, 1, 5); L.sacs(11, 12, 1, 4); L.sacs(33, 15, 1, 3);
    L.objet('flaque', 21, 13, 8, 5, { plein: 0 }); L.note('cable', 19, 13, { vise: [25, 15.5] }); L.grille(12, 20, 1, 4); L.grille(12, 20, 10, 1); L.grille(26, 20, 6, 1); L.objet('miradorArmee', 34, 11, 2, 2); L.gros('helico', 15, 22);
    L.voiture(3, 20, false, { modele: 'camionnette', couleur: '#59683f' }); L.gros('ambulance', 24, 22); L.caisse(6, 18); L.soin(12, 8); L.soin(8, 25); L.arme(37, 3); L.munitions(17, 14); L.caisse(35, 25); L.note('douche', 11, 9); L.note('fumigenes', 20, 7); 
    L.zombie(24, 15); L.zombie(26, 14); L.zombie(25, 17); L.zombie(23, 14); L.zombie(33, 13, 'runner'); L.dormeur(27, 7); L.baril(30, 13); L.lampe(20, 11); L.lampe(31, 21); L.arbres([[3, 25], [11, 26], [22, 26], [31, 25], [37, 24]]);
  } },
  // ---------- port ----------
  conteneurs: { nom: 'Les conteneurs', w: 40, h: 28, e: 19, s: 8, danger: 2, repere: 'Le portique du port', batir(L) {
    L.sol(PAVE, 0, 0, L.w, L.h); L.sol(ROUTE, 0, 17, 12, 5); L.sol(ROUTE, 29, 6, 11, 5); L.bord('grille', { ...this, breches: [['N', 12, 2], ['S', 5, 2], ['S', 27, 2], ['N', 34, 2]] });
    const h = () => L.unDe([1, 1, 2, 2, 3]); L.pile(4, 3, 6, 2, 2); L.pile(4, 8, 1, 6, 1); L.pile(5, 8, 1, 3, 2); L.pile(9, 9, 6, 2, h()); L.pile(15, 3, 2, 6, h()); L.pile(20, 2, 6, 2, 2); L.pile(21, 7, 2, 6, 1); L.pile(26, 8, 3, 2, h()); L.pile(29, 12, 6, 2, 1); L.pile(9, 23, 6, 2, 1); L.pile(18, 22, 6, 2, h()); L.pile(28, 22, 6, 1, 1); L.pile(32, 16, 2, 3, 2); L.pile(9, 13, 3, 2, 1);
    L.objet('portiquePort', 17, 14, 8, 5, { plein: 0 }); for (const [c, r] of [[17, 14], [24, 14], [17, 18], [24, 18]]) L.objet('patte', c, r); L.note('grue', 27, 18, { vise: [21, 16.5] });
    L.coffre(12, 6); L.arme(13, 7); L.caisse(7, 6); L.caisse(37, 25); L.soin(7, 13); L.munitions(25, 5); L.caisse(37, 14); L.baril(19, 11); L.baril(27, 19); L.gros('palettes', 13, 20); L.gros('palettes', 26, 25); L.gros('bobine', 30, 3); L.voiture(5, 19); L.voiture(33, 7);
    L.zombie(36, 13, 'spitter'); L.zombie(19, 16); L.zombie(22, 17); L.dormeur(12, 7); L.dormeur(8, 20); L.lampe(12, 16); L.lampe(28, 11); L.lampe(27, 21); L.note('elevateur', 15, 17); L.note('fusees', 3, 25); L.note('corne', 35, 4);
  } },
  entrepot: { nom: 'L’entrepôt', w: 40, h: 28, e: 14, s: 14, danger: 2, repere: 'La verrière éclairée', batir(L) {
    L.sol(PAVE, 0, 0, L.w, L.h); L.bord('muret', { ...this, breches: [['N', 14, 3], ['S', 10, 3], ['S', 31, 3]] }); L.objet('charpente', 0, 0, L.w, L.h, { plein: 0 });
    const files = []; for (const c of [7, 10, 13, 16]) { files.push([c, 3, 1, 7]); files.push([c, 18, 1, 7]); } L.etageres(files);
    const b = L.boutique('cabine', 24, 2, 8, 6, 'S', { enseigne: ['OFFICE', '#33291f'] }); L.porte(b, 'W', 4); L.porte(b, 'E', 4); L.munitions(34, 3); L.pile(23, 11, 3, 2, 1); L.pile(24, 16, 6, 2, 2); L.pile(30, 10, 2, 2, 1);
    L.grille(31, 20, 1, 6); L.grille(32, 20, 7, 1); L.coffre(36, 24); L.arme(34, 24); L.serrure({ nom: 'la cage', cases: [31, 22, 1, 2], cle: 'la clé de la cage', dans: b, indice: 'La clé est dans le bureau', point: [30, 22.5] });
    L.gros('palettes', 27, 13); L.gros('palettes', 21, 21); L.caisse(3, 3); L.caisse(12, 6); L.soin(3, 25); L.caisse(16, 22); L.caisse(37, 9); L.baril(20, 6); L.baril(26, 21); L.gros('brasero', 35, 12); L.note('elevateur', 21, 13); L.note('bobine', 8, 14); L.note('filets', 35, 6);
    L.zombie(8, 6); L.zombie(8, 21); L.zombie(15, 6); L.dormeur(12, 21); L.dormeur(27, 24); L.lampe(21, 10); L.lampe(34, 16); L.lampe(4, 12);
  } },
  quai: { nom: 'Le quai du ferry', w: 42, h: 31, e: 14, s: 14, danger: 2, repere: 'Le phare', batir(L) {
    L.sol(PAVE, 0, 0, L.w, L.h); L.sol(ROUTE, 0, 12, L.w, 5); L.sol(EAU, 0, 20, L.w, 11); L.bord('grille', { ...this, h: 20, breches: [['N', 24, 2], ['N', 36, 2]] });
    const b = L.boutique('entrepot', 4, 1, 17, 9, 'S', { enseigne: ['CUSTOMS', '#22384f'] }); L.porte(b, 'S', 18); L.porte(b, 'E', 5); L.sol(PAVE, 21, 1, 1, 10);
    // le ferry à quai : un pont, deux rampes, et de l'eau tout autour
    L.objet('ferryPont', 11, 22, 18, 6, { plein: 0 }); L.sol(SOL, 12, 23, 16, 4); L.sol(SOL, 14, 20, 2, 3); L.sol(SOL, 24, 20, 2, 3); L.objet('rampe', 14, 20, 2, 3, { plein: 0 }); L.objet('rampe', 24, 20, 2, 3, { plein: 0 }); L.objet('cabineFerry', 18, 23, 4, 2); L.sol(SOL, 18, 25, 4, 2);
    L.coffre(27, 25); L.arme(13, 25); L.zombie(16, 25); L.zombie(22, 25); L.pile(26, 2, 3, 2, 2); L.pile(2, 17, 3, 2, 1); L.pile(29, 17, 6, 1, 1); L.objet('phare', 36, 3, 3, 3); L.voiture(10, 13); L.voiture(30, 15); L.chien(32, 3);
    L.pile(31, 2, 3, 1, 1); L.gros('barque', 7, 18); L.gros('palettes', 24, 18); L.gros('bobine', 34, 10); L.caisse(23, 3); L.soin(4, 11); L.munitions(39, 8); L.caisse(38, 18); L.baril(23, 13); L.baril(33, 13); L.zombie(35, 15); L.zombie(36, 13, 'runner'); L.lampe(8, 18); L.lampe(21, 18); L.lampe(33, 18); L.note('filets', 39, 11); L.note('fusees', 20, 26); L.note('propane', 28, 10); L.note('propane', 6, 11); L.note('barriere', 24, 10);
  } },
  // ---------- la fin de chaque carte ----------
  pickup: { nom: 'Le rond-point du pick-up', w: 38, h: 29, e: 14, s: 14, danger: 3, repere: 'Les phares du pick-up', batir(L) {
    L.sol(HERBE, 0, 0, L.w, L.h); L.sol(TROTTOIR, 0, 11, L.w, 7); L.sol(TROTTOIR, 10, 6, 17, 17); L.sol(ROUTE, 0, 12, L.w, 5); L.sol(ROUTE, 12, 7, 13, 15); L.sol(ROUTE, 11, 9, 15, 11); L.bord('haie', { ...this, breches: [['N', 17, 3], ['S', 18, 3], ['S', 5, 2], ['N', 31, 2]] }); L.sol(TROTTOIR, 17, 1, 3, 6); L.sol(TROTTOIR, 18, 23, 3, 5);
    L.route(0, 14.5, 12, 14.5, 2.5); L.route(25, 14.5, L.w, 14.5, 2.5); L.sol(HERBE, 16, 12, 5, 5); L.haie(16, 12, 5, 1); L.haie(16, 16, 5, 1); L.haie(16, 13, 1, 3); L.haie(20, 13, 1, 3); L.objet('massif', 17, 13, 3, 3);
    L.maison(28, 20, 7, 7, 'N'); L.gros('tente', 4, 4); L.gros('meubles', 2, 7); L.arbres([[7, 3], [3, 2]]); for (const [c, r] of [[11, 8], [25, 8], [11, 20], [25, 20]]) L.baril(c, r); L.gros('busScolaire', 11, 3); L.voiture(14, 22); L.voiture(33, 8); L.gros('beton', 13, 1); L.gros('beton', 21, 26); L.gros('demenageur', 3, 21); L.gros('brasero', 28, 9);
    L.arme(10, 3); L.caisse(9, 5); L.soin(26, 24); L.munitions(27, 26); L.munitions(6, 25); L.caisse(35, 4); L.zombie(23, 14, 'brute', { fixe: true }); L.zombie(13, 18); L.zombie(22, 9); L.zombie(24, 19); L.zombie(30, 7, 'runner'); L.arbres([[30, 3], [34, 2], [2, 18], [10, 25], [36, 19], [2, 26]]); L.lampe(14, 6); L.lampe(23, 23); L.lampe(30, 11);
  } },
};
export { large };
