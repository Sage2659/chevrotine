// Le port : cinquième et dernière carte du mode roguelite (docs/game-design/chevrotine-roguelite.md, section 9). Pur : ni DOM ni
// Math.random ; la même graine redonne la même carte.
//
// Du sud au nord : la route et le pick-up en panne ; quatre entrepôts de brique ; le parc à conteneurs, un labyrinthe de piles ; le
// REMPART, dernière rangée de piles, percée de cinq passages seulement ; le quai et ses grues ; le vieux ferry ; la baie, et la ville en
// face. On démarre le ferry quand on veut, puis on tient pendant que ses moteurs chauffent (siege.js) : tout ce qui précède sert à s'y
// préparer. Barricades et bouteilles de propane se portent (porter.js), les voitures se poussent.
//
// Même repère que stripmall.js : façades au sud, une carte sur deux retournée le long de sa diagonale. Champs en plus :
//   ferry       [c0, r0, c1, r1] (cases, bornes exclues) ; passages [{ x, y, l }] : milieu de chaque trouée du rempart [u], largeur [cases]
//   assaut      [c0, r0, c1, r1] : d'où viennent les zombies du siège ; chien { x, y } : où attend le berger allemand
//   piles       [{ rect, h [u] }] : ce que buildingMesh.js doit savoir de la hauteur des conteneurs pour les ennemis cachés
//   conteneurs  'propane', 'barriere' : se portent ; 'ferry' : l'objectif et la sortie ; 'maritime' : conteneur qui s'ouvre ; 'chien'
import { T, ROUTE, HERBE, EAU, MUR, TROTTOIR, HAIE, MOBILIER, SAC, MARITIME, VOITURE, COULEURS, COULEUR_PICKUP, graine, chantier, retourner } from './chantier.js';
import { COMMERCE_PIECES, createBatisseur, habiter } from './interieurs.js';
import { createEspeces } from './especes.js';

export const COLS = 96, ROWS = 88, AVANT_NUIT_PORT = 420;   // 7 min : la nuit tombe plus tôt que sur les trois cartes d'avant
export const NIVEAU = 62;                            // hauteur d'un conteneur [u] : 2,6 m
const G = 3, D = 93;                                 // première colonne du terminal, et celle d'après la dernière
const RIVE = 7, QUAI = 24, REMPART = 32, ALLEE = 59, FACADE = 64, RUE = 76;   // première rangée : après la ville d'en face, du quai, du rempart, de l'allée, des entrepôts, de la chaussée
const FERRY_L = 26, FERRY_P = 7, CABINE = 9;         // le ferry : 52 × 14 m ; ses cabines, toujours à l'ouest : jamais devant le pont
const NB_PASSAGES = 5;
export const TEINTES = ['#b5432f', '#2f6a8c', '#c98a2b', '#3f7a55', '#8c8f94', '#7a2f3a', '#d9d4c6', '#31485e'];
export const COMPAGNIES = ['BAYLINE', 'NORTHSTAR', 'ATLAS FREIGHT', 'GULL & SONS', 'TIDEWATER'];
export const ENTREPOTS = ['PIER 7 STORAGE', 'HARBOR COLD CO.', 'BAY FISH MARKET', 'DOCKWORKERS HALL'];
const BRIQUES = ['#8e4a3a', '#7d3f33', '#9a5744', '#6f3a30'], VERRES = ['#5f7f92', '#4d6a7e', '#6f8c98'];

export function buildPort(seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 5) {
  const rng = graine(seed), cols = COLS, rows = ROWS, L = chantier(rng, cols, rows, measureText);
  const { grid, lire, poser, remplir, alea, unDe, arbre, batiment, voiture, conteneur, conteneurs, buildings } = L;
  const ferryOuest = rng() < .5, retourne = rng() < .5;
  const zombies = [], barrels = [], marques = [], piles = [];
  const plan = { retourne, piles: [], entrepots: [], grues: [], tours: [], sacs: [], ferry: null, chenil: null, ouverts: [], bittes: [] };
  const melanger = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const libre = (c, r, w = 1, h = 1) => { for (let b = r; b < r + h; b++) for (let a = c; a < c + w; a++) if (lire(a, b) !== ROUTE) return false; return true; };

  // ---------- la baie, la ville d'en face, le sol du terminal ----------
  remplir(0, 0, cols, QUAI, EAU); remplir(0, RIVE, cols, 1, TROTTOIR); remplir(0, 0, cols, RIVE, HERBE);
  for (let c = 1; c + 6 < cols;) {                   // la skyline : tours de verre et immeubles de brique
    const l = alea(6, 11), verre = rng() < .55, h = verre ? alea(16, 22) : alea(8, 15), w = Math.min(l, cols - 1 - c);
    Object.assign(buildings[batiment(c, 0, w, RIVE - 1, h, 6) - 1], { mur: verre ? unDe(VERRES) : unDe(BRIQUES), toit: '#5f6468', verre, face: 'S' });
    plan.tours.push({ c, l: w, h, verre }); c += w + alea(0, 2);
  }
  remplir(0, QUAI, cols, RUE + 5 - QUAI, HERBE); remplir(G, QUAI, D - G, RUE - 2 - QUAI, ROUTE); remplir(0, RUE + 5, cols, rows - RUE - 5, HERBE);
  for (const c of [G - 1, D]) remplir(c, QUAI, 1, RUE - 1 - QUAI, MUR);
  remplir(1, RUE - 1, cols - 2, 6, TROTTOIR); remplir(1, RUE, cols - 2, 4, ROUTE);
  remplir(0, RUE + 6, cols, 1, HAIE);
  for (let r = RUE + 7; r < rows; r += 2) for (let c = 2; c < cols - 2; c += 4) if (rng() < .5) arbre(c + alea(0, 2), r);
  const barrage = [];
  for (const c of [2, cols - 3]) {                   // la route est coupée aux deux bouts
    poser(c, RUE - 1, MUR); poser(c, RUE + 4, MUR); barrage.push(voiture(c + .5, RUE + 1, false, 1, unDe(COULEURS), false), voiture(c + .5, RUE + 3, false, -1, unDe(COULEURS), false));
  }

  // ---------- les piles de conteneurs ----------
  // Une pile : c, r, l × p cases, n conteneurs de haut ; est : son bout est donne sur un passage, on peut l'ouvrir.
  const pile = (c, r, l, p, n) => { remplir(c, r, l, p, MARITIME); const o = { c, r, l, p, n, teintes: Array.from({ length: n }, () => unDe(TEINTES)) }; plan.piles.push(o); piles.push({ rect: [c, r, c + l, r + p], h: n * NIVEAU }); return o; };
  const haut = () => { const q = rng(); return q < .5 ? 1 : q < .87 ? 2 : 3; };
  // Un bloc de trois rangées, de c à c + w : les plus hautes au nord, pour ne pas cacher l'allée du sud.
  function bloc(c, r, w) {
    while (w > 0) {
      const q = rng(), l = w >= 6 && q < .72 ? 6 : w >= 3 && (q < .9 || w < 6) ? 3 : 1;
      if (l === 1 || (l === 3 && rng() < .25)) { for (let i = 0; i < l; i++) pile(c + i, r, 1, 3, haut()); } else { const h = [haut(), haut(), haut()].sort((a, b) => b - a); for (let i = 0; i < 3; i++) pile(c, r + i, l, 1, h[i]); }
      c += l; w -= l;
    }
  }
  // le rempart : d'un mur à l'autre, cinq passages
  const passages = [], pas = (D - G) / NB_PASSAGES;
  { let c = G; const large = alea(0, NB_PASSAGES - 1);
    for (let i = 0; i < NB_PASSAGES; i++) { const l = i === large ? 3 : 2, a = Math.round(G + pas * (i + .5) - l / 2) + alea(-3, 3); bloc(c, REMPART, a - c); passages.push({ c: a, l }); c = a + l; }
    bloc(c, REMPART, D - c); }
  // le parc : quatre rangées de blocs, des allées de trois cases
  const places = [];                                 // emplacements vides : voitures, palettes
  for (let r = REMPART + 6; r + 3 < ALLEE; r += 6) {
    let c = G + alea(0, 2);
    while (c < D - 3) {
      const w = Math.min(unDe([6, 6, 7, 9, 12]), D - c); if (w < 3) break;
      if (rng() < .16) places.push([c, r, w]); else bloc(c, r, w);
      c += w + unDe([2, 2, 3]);
    }
  }

  // ---------- les entrepôts ----------
  const B = createBatisseur(L, rng, quartier);
  { const noms = melanger(ENTREPOTS.slice()), larg = melanger([22, 20, 19, 17]), P = FACADE, ouverts = melanger([0, 1, 2, 3]).slice(0, 2); let c = G;   // 78 cases, et trois passages de 4
    larg.forEach((l, i) => {
      if (ouverts.includes(i)) {                     // deux entrepôts sur quatre se visitent
        remplir(c, P + 9, l, 1, TROTTOIR); B.batir({ type: 'boutique', c0: c, r0: P, w: l, h: 9, face: 'S', genres: COMMERCE_PIECES.entrepot, enseigne: [noms[i], '#33291f'], couleur: BRIQUES[i] }).lieu = noms[i]; plan.entrepots.push({ c, r: P, l, p: 9, nom: noms[i], portes: [], ouvert: true }); c += l + 4; return;
      }
      Object.assign(buildings[batiment(c, P, l, 9, 7, 6) - 1], { mur: BRIQUES[i], toit: '#6b655b', face: 'S' });
      const portes = [c + 3 + alea(0, 2), c + l - 7 - alea(0, 2)]; plan.entrepots.push({ c, r: P, l, p: 9, nom: noms[i], portes });
      remplir(c, P + 9, l, 1, TROTTOIR); conteneur('entrepot', portes[0] + 2, P + 9.4, { lieu: noms[i] });
      c += l + 4;
    }); }

  // ---------- le ferry et le quai ----------
  const fx = ferryOuest ? G + 3 + alea(0, 8) : D - 3 - FERRY_L - alea(0, 8), fy = QUAI - FERRY_P, rampe = fx + 16;
  remplir(fx, fy, FERRY_L, FERRY_P, MOBILIER); remplir(fx, fy, CABINE, FERRY_P, MARITIME); remplir(fx + CABINE, fy + 1, FERRY_L - CABINE - 1, FERRY_P - 2, TROTTOIR); remplir(rampe, QUAI - 1, 3, 1, TROTTOIR);
  plan.ferry = { c: fx, r: fy, l: FERRY_L, p: FERRY_P, cabine: CABINE, rampe, rampeL: 3 };
  const barre = conteneur('ferry', fx + CABINE + .15, fy + FERRY_P / 2);
  for (const [c, r] of [[fx + 12, fy + 1], [fx + 13, fy + 1], [fx + 22, fy + 5]]) poser(c, r, MOBILIER); plan.ferry.caisses = [[fx + 12, fy + 1], [fx + 13, fy + 1], [fx + 22, fy + 5]];
  conteneur('caisse', fx + 23.5, fy + 1.6);
  // deux murets de sacs de sable de part et d'autre de la rampe : le début d'une défense
  for (const c0 of [rampe - 4, rampe + 4]) for (let i = 0; i < 3; i++) { poser(c0 + i, QUAI + 3, SAC); plan.sacs.push([c0 + i, QUAI + 3]); }
  conteneur('munitions', rampe + 1.5 + (rng() < .5 ? -3 : 3), QUAI + 2.3);
  // le chenil : un conteneur entrouvert sur le quai, loin du ferry
  const kx = ferryOuest ? D - 6 - alea(0, 10) : G + 5 + alea(0, 10); pile(kx, QUAI, 1, 3, 1); plan.chenil = { c: kx, r: QUAI };
  const chien = conteneur('chien', kx + .5, QUAI + 3.4);
  // grues portiques : quatre pieds, l'avancée au-dessus de l'eau
  for (let c = G + 2, n = 0; c + 6 < D && n < 3; c += 4) {
    const gene = [c, c + 5].some(a => (a > rampe - 6 && a < rampe + 14) || Math.abs(a - kx) < 3); if (gene || (n && c < plan.grues[n - 1].c + 20)) continue;
    if (![c, c + 5].every(a => libre(a, QUAI + 1) && libre(a, QUAI + 6))) continue;
    for (const a of [c, c + 5]) for (const r of [QUAI + 1, QUAI + 6]) poser(a, r, MARITIME);
    plan.grues.push({ c, r: QUAI + 1, l: 6, p: 6, charge: rng() < .7, teinte: unDe(TEINTES) }); n++;
  }
  for (let c = G + 1; c < D; c += 5) if ((c < fx || c >= fx + FERRY_L) && Math.abs(c - kx) > 1) plan.bittes.push([c, QUAI]);

  // ---------- de quoi se défendre ----------
  const dep = ferryOuest ? D - 11 : G + 11, xDe = p => (p.c + p.l / 2);
  const poserPres = (sorte, c, r, plus) => { for (let t = 0; t < 40; t++) { const a = Math.floor(c) + alea(-t >> 3, t >> 3), b = Math.floor(r) + alea(-t >> 4, t >> 4); if (libre(a, b) && !conteneurs.some(o => Math.hypot(o.x / T - a - .5, o.y / T - b - .5) < .9)) return conteneur(sorte, a + .5, b + .5, plus); } return null; };
  // barricades : au pied du rempart, dans l'allée des camions, une sur le quai
  { const l = melanger(passages.slice()); for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) poserPres('barriere', xDe(l[i]) + (k ? 3 : -4), REMPART + 4);
    for (let i = 0; i < 3; i++) poserPres('barriere', G + 12 + i * 30 + alea(0, 6), ALLEE + 1); for (let i = 0; i < 2; i++) poserPres('barriere', rampe + (i ? 9 : -9), QUAI + 5); }
  // bouteilles de propane : contre les entrepôts, dans le parc
  { const e = unDe(plan.entrepots); for (let i = 0; i < 3; i++) poserPres('propane', e.c + 8 + i, ALLEE + 2); for (let i = 0; i < 4; i++) { const c = G + 6 + i * 22 + alea(0, 8), r = REMPART + 9 + 6 * alea(0, 2); poserPres('propane', c, r); poserPres('propane', c + 1, r); } }
  // conteneurs qui s'ouvrent : par leur bout est, sur un passage
  { const l = melanger(plan.piles.filter(p => p.p === 1 && p.l >= 3 && libre(p.c + p.l, p.r) && p.r > REMPART)), pris = [];
    for (const p of l) { if (pris.length >= 13) break; if (pris.some(q => Math.hypot(q.c - p.c, q.r - p.r) < 6)) continue; pris.push(p); plan.ouverts.push([p.c + p.l, p.r]); conteneur('maritime', p.c + p.l + .3, p.r + .5); } }
  const garer = (c, r) => libre(c, r, 2) && !conteneurs.some(o => o.x / T > c - .6 && o.x / T < c + 2.6 && o.y / T > r - .4 && o.y / T < r + 1.4);   // jamais sur une bouteille ou une barricade
  // voitures : le long du rempart (poussées, elles bouchent un passage), dans les emplacements vides et sur l'allée
  { const l = melanger(passages.map((_, i) => i)).slice(0, NB_PASSAGES - 1);   // une de moins que de passages : il en reste toujours un ouvert
    for (const i of l) { const p = passages[i], s = rng() < .5 ? -1 : 1, d = alea(2, 4), c = s < 0 ? p.c - d - 1 : p.c + p.l + d - 1; if (garer(c, REMPART + 3)) voiture(c + 1, REMPART + 3.5, true, s); } }
  for (const [c, r, w] of places) { if (rng() < .7) voiture(c + 1.5, r + 1.5, true, 1); if (w > 6) { conteneur('palette', c + 5.5, r + 1.5); if (rng() < .6) conteneur('caisse', c + 6.6, r + .6); } }
  for (const c of [20, 38, 56, 74]) { const a = c + alea(-5, 5), r = ALLEE + unDe([0, 2]); if (garer(a, r)) voiture(a + 1, r + .5, true, rng() < .5 ? 1 : -1); }
  for (const c of [30, 48, 66]) if (rng() < .7) voiture(c + alea(-5, 5), RUE + (rng() < .5 ? .5 : 3.5), true, rng() < .5 ? 1 : -1);
  for (let i = 0; i < 6; i++) poserPres('caisse', alea(G + 2, D - 3), unDe([ALLEE + 1, ALLEE + 2, REMPART + 4, REMPART + 10, REMPART + 16]));
  for (let i = 0; i < 3; i++) poserPres('palette', alea(G + 4, D - 5), unDe([QUAI + 4, ALLEE + 2]));
  for (let i = 0; i < 4; i++) poserPres('cadavre', alea(G + 2, D - 3), unDe([QUAI + 5, ALLEE + 2, REMPART + 5, REMPART + 11, REMPART + 17]));
  for (let c = 8; c < cols - 8; c += 13) L.lamps.push({ x: (c + .5) * T, y: (RUE + 4.5) * T }); for (let c = 12; c < D - 4; c += 16) if (lire(c, FACADE + 9) !== MARITIME) L.lamps.push({ x: (c + .5) * T, y: (FACADE + 10.5) * T });
  // sur le quai : de quoi voir venir la horde, la nuit
  for (const c of [rampe - 1.5, rampe + 3.5, ...[12, 28, 44, 60, 76, 88].filter(c => Math.abs(c - rampe) > 9 && Math.abs(c - kx) > 2)]) L.lamps.push({ x: (c + .5) * T, y: (QUAI + 1.5) * T });
  for (const p of passages) marques.push({ x: p.c + p.l / 2, y: REMPART + 1.5, ux: 0, uy: 1, l: 1.5, w: .06, raies: false });   // la ligne jaune d'un passage

  // ---------- le départ ----------
  const pickup = voiture(dep, RUE + 2.5, true, ferryOuest ? -1 : 1, COULEUR_PICKUP, false), depart = [(dep + (ferryOuest ? -3 : 3)) * T, (RUE + 1.5) * T];
  if (rng() < .8) unDe(conteneurs.filter(o => o.sorte === 'maritime' || o.sorte === 'voiture')).butin.push({ k: 'montre', n: 1 });

  // ---------- peuplement ----------
  const espece = createEspeces(rng, 'port', quartier); habiter(rng, B.liste, zombies, espece, depart);
  function bande([c0, r0, c1, r1], n) {
    for (let t = 0; t < 40; t++) {
      const c = c0 + rng() * (c1 - c0), r = r0 + rng() * (r1 - r0); let mis = 0;
      if (Math.hypot(c * T - depart[0], r * T - depart[1]) < 16 * T) continue;
      for (let i = 0; i < n; i++) {
        const a = c + (i ? (rng() - .5) * 2.4 : 0), b = r + (i ? (rng() - .5) * 2.4 : 0); if (![ROUTE, TROTTOIR].includes(lire(Math.floor(a), Math.floor(b)))) continue;
        zombies.push({ x: a * T, y: b * T, type: espece(), ang: rng() * Math.PI * 2 }); mis++;
      }
      if (mis) return;
    }
  }
  const taille = () => (rng() < .5 ? 1 : rng() < .65 ? 2 : 3);
  for (let i = 0; i < 13; i++) bande([G + 1, REMPART + 3, D - 1, ALLEE], taille());
  for (let i = 0; i < 4; i++) bande([G + 1, ALLEE, D - 1, FACADE], taille());
  for (let i = 0; i < 3; i++) bande([G + 1, RUE - 1, D - 1, RUE + 4], 1);
  for (let i = 0; i < 4; i++) bande([G + 1, QUAI + 1, D - 1, REMPART], taille());
  bande([kx - 4, QUAI + 5, kx + 5, REMPART], 2); bande([fx + CABINE + 1, fy + 1, fx + FERRY_L - 1, QUAI - 1], 2);

  // ---------- retournement le long de la diagonale ----------
  const route = [[1, RUE + 2], [cols - 1, RUE + 2]], nomRue = 'SEAWALL ROAD';
  L.etiquette(nomRue, 48, RUE + 1.02, 0);
  const map = {
    id: 'port', name: 'Port', nom: 'LE PORT', mode: 'roguelite', seed, cols, rows, tile: T, spawnMode: 'roam', fieldMax: 110, avantNuit: AVANT_NUIT_PORT,
    start: depart, spawns: [], barrels, grid, bid: L.bid, bHgt: L.bHgt, bNat: L.bNat, buildings, trees: L.trees, lamps: L.lamps, cars: L.cars, carAt: L.carAt, labels: L.labels,
    streetSegs: [], centerLines: [route.map(p => p.slice())], roads: [{ cls: 3, pts: route, demi: 2, demiT: 3, nom: nomRue }], marques, dalles: true, blocs: [],
    zombies, conteneurs, interieurs: B.liste, objectif: { x: barre.x, y: barre.y }, sortie: { x: barre.x, y: barre.y }, pickup, barrage,
    ferry: [fx, fy, fx + FERRY_L, fy + FERRY_P], assaut: [G, REMPART + 9, D, FACADE], passages: passages.map(p => ({ x: xDe(p) * T, y: (REMPART + 1.5) * T, l: p.l })), chien: { x: chien.x, y: chien.y }, piles, plan,
  };
  return retourne ? retourner(map) : map;
}
