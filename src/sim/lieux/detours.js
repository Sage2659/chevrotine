// Ce qui relie les rangées d'une carte et ce qui en écarte : le virage, au bout de chaque rangée, et les pièces de butin, au fond d'une cour à l'écart. Pur.
//   VIRAGE = { nom, w, batir(L, h) } : une rue en travers ; on y entre à gauche en haut (rangée BORD), on en sort à gauche en bas (h − 1 − BORD).
//   COURS[cote] = { w, h, e, batir(L, genre) → la pièce } : une petite cour close, ouverte sur trois cases d'un seul côté ('S' ou 'W'), une pièce au fond.
//   GENRES[id] = { nom, sol, meubles, lot(x) → [[sorte, plus], …] } : ce qu'il y a dedans, posé en vue ; rien n'est dans un placard.
import { HERBE, PAVE, ROUTE, SOL, TROTTOIR } from './atelier.js';

export const BORD = 5;
export const VIRAGE = { nom: 'La rue en travers', w: 14, batir(L, h) {
  const b = h - 1 - BORD, c = 6, m = h >> 1; L.sol(HERBE, 0, 0, L.w, h);
  L.sol(TROTTOIR, 0, BORD - 3, c + 6, 7); L.sol(TROTTOIR, 0, b - 3, c + 6, 7); L.sol(TROTTOIR, c - 1, BORD - 3, 7, b - BORD + 7); L.sol(ROUTE, 0, BORD - 2, c + 5, 5); L.sol(ROUTE, 0, b - 2, c + 5, 5); L.sol(ROUTE, c, BORD - 2, 5, b - BORD + 5);
  L.route(0, BORD + .5, c + 2.5, BORD + .5, 2.5); L.route(c + 2.5, BORD + .5, c + 2.5, b + .5, 2.5); L.route(c + 2.5, b + .5, 0, b + .5, 2.5);
  const f = L[L.carte === 'suburbs' ? 'haie' : L.carte === 'tripledeckers' ? 'palissade' : 'grille']; L.breches = [['E', m - 1, 3]];
  for (let i = 0; i < L.w; i++) { f(i, 0); f(i, h - 1); } for (let r = 1; r < h - 1; r++) { if (Math.abs(r - BORD) > 2 && Math.abs(r - b) > 2) f(0, r); if (Math.abs(r - m) > 1) f(L.w - 1, r); }
  // de quoi se couvrir et contourner : jamais deux obstacles côte à côte sur la chaussée
  for (let r = BORD + 5, k = 0; r < b - 5; r += L.alea(5, 7), k++) { const g = k % 2; if (L.si(.7)) L.voiture(g ? c : c + 3, r, true); else L.gros(L.unDe(['beton', 'palettes', 'brasero', 'meubles']), g ? c : c + 2, r); if (L.si(.6)) L.arbre(g ? 12 : 2, r + 1); else L.gros(L.unDe(['canape', 'tronc', 'caddies', 'palettes']), g ? 2 : 11, r); }
  L.baril(3, m + L.alea(3, 5)); if (L.si(.5)) L.baril(11, m - L.alea(4, 6)); L.lampe(12, m - 2); L.lampe(4, BORD + 5); L.lampe(4, b - 5);
} };

const billets = L => ['caisse', { nom: 'les billets', butin: [{ k: 'dollars', n: L.alea(18, 32) + 4 * L.quartier }] }];
const soin = (L, gros) => ['caisse', { nom: 'la trousse de secours', butin: gros ? [{ k: 'trousse', n: 1 }] : [{ k: 'bandage', n: 1 }, { k: 'pansement', n: L.alea(1, 2) }] }];
const arme = (L, mieux) => ['caisseArmes', { arme: L.tirer(mieux) }], munitions = () => ['munitions', {}];
export const GENRES = {
  armes: { nom: 'L’armurerie', sol: 'armurerie', meubles: ['rt', 'RT', '..', 'cq', '..', 'rt', 'RT'], lot: L => [arme(L, 2), munitions(), munitions()] },
  soins: { nom: 'L’infirmerie', sol: 'pharmacie', meubles: ['lf', '..', 'pl', '..', 'ft', '..', 'LF'], lot: L => [soin(L, true), soin(L), munitions()] },
  reserve: { nom: 'La réserve', sol: 'reserve', meubles: ['pu', 'fu', '..', 'el', '..', 'fu', 'pu'], lot: L => [munitions(), munitions(), soin(L), ['caisse', { nom: 'les grenades', butin: [{ k: 'grenade', n: 2 }] }]] },
  planque: { nom: 'La planque', sol: 'refuge', meubles: ['ma', 'MA', '..', 'rc', '..', 'bo', 'fa'], lot: L => [arme(L, 1), billets(L), soin(L)] },
};
// La pièce : sept cases sur quatre, une porte au milieu du devant, ses meubles contre le mur du fond ; des survivants l'ont quittée, d'autres y sont entrés.
function piece(L, genre, c, r, l, p, face) {
  const G = GENRES[genre], g = Array.from({ length: 4 }, (_, i) => (i ? Array(7).fill('..') : G.meubles.slice()));
  const b = L.batir({ c, r, l, p, face, type: 'boutique', haut: 1, vitres: '', couleur: null, plan: { id: 'butin', taille: [7, 4], pour: [], porte: 3, arriere: null, niveaux: { 0: { g, pieces: [[G.sol, 0, 0, 7, 4]] } } } }); b.butin = genre; b.nom = G.nom; L.garnir(b, G.lot(L));
  return b;
}
const fermer = (L, w, h, ouvert) => { const f = L[L.carte === 'suburbs' ? 'haie' : L.carte === 'port' || L.carte === 'stripmall' ? 'grille' : 'palissade']; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if ((!i || !j || i === w - 1 || j === h - 1) && !ouvert(i, j)) f(i, j); };
export const COURS = {
  S: { w: 13, h: 12, e: 6, batir(L, genre) {
    L.sol(L.carte === 'suburbs' ? HERBE : SOL, 0, 0, 13, 12); L.sol(PAVE, 5, 7, 3, 5); fermer(L, 13, 12, (i, j) => j === 11 && i > 4 && i < 8); const b = piece(L, genre, 2, 1, 9, 6, 'S');
    L.lampe(3, 8); L.lampe(9, 10); L.gros(L.unDe(['palettes', 'canape', 'barbecue']), 2, 9); if (L.si(.5)) L.baril(11, 8); L.arbre(1, 7); L.zombie(L.alea(9, 10), 8); if (L.si(.6)) L.zombie(4, 9); return b;
  } },
  W: { w: 13, h: 13, e: 6, batir(L, genre) {
    L.sol(L.carte === 'suburbs' ? HERBE : SOL, 0, 0, 13, 13); L.sol(PAVE, 0, 5, 6, 3); fermer(L, 13, 13, (i, j) => !i && j > 4 && j < 8); const b = piece(L, genre, 6, 2, 6, 9, 'W');
    L.lampe(2, 4); L.lampe(4, 9); L.gros(L.unDe(['palettes', 'canape', 'barbecue']), 2, 10); if (L.si(.5)) L.baril(4, 2); L.arbre(1, 11); L.zombie(4, 3); if (L.si(.6)) L.zombie(3, 9); return b;
  } },
};
