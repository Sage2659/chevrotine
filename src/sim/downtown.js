// Downtown et l'hôpital : quatrième carte du mode roguelite (docs/game-design/chevrotine-roguelite.md, section 9). Pur : ni DOM ni
// Math.random ; la même graine redonne la même carte.
//
// Un vieux centre-ville fermé par le mur de la quarantaine : rues étroites, brique et brownstones, tours de verre, métro aérien. Au nord,
// un hôpital de dix étages où l'on entre. La glacière de médicaments est au 3e, dans la pharmacie ; il faut la ramener au pick-up, à
// l'autre bout, les deux mains prises (porter.js). Le métro relie le quartier du départ à l'hôpital, dans le noir, jusque par la morgue.
//
// La grille contient la ville puis, loin au sud et séparées par du vide, trois autres zones : le 3e étage, la morgue, le quai (zones.js).
// Même repère que stripmall.js : façades au sud, une carte sur deux retournée le long de sa diagonale. Champs en plus :
//   zones       [{ id, nom, rect, noir }] ; magasin : le rez-de-chaussée de l'hôpital, toujours noir (sansCourant)
//   conteneurs  'escalier' : zone, versZone, vers et pied [x, y] [u] (où l'on arrive ; où arrive celui qui vient d'en face), haut, verbe,
//               bref (bouton du téléphone) ; 'glaciere' : l'objectif
//   zombies     dort : dormeur, effondré contre un mur (dormeurs.js)
import { T, BATI, ROUTE, PAVE, HERBE, MUR, TROTTOIR, RAYON, CARRELAGE, MOBILIER, SAC, GRILLAGE, CLOISON, VIDE, COULEURS, COULEUR_PICKUP, graine, chantier, retourner } from './chantier.js';
import { COMMERCE_PIECES, createBatisseur, habiter } from './interieurs.js';
import { createEspeces } from './especes.js';

export const COLS = 96, ROWS_VILLE = 75, ROWS = 170, AVANT_NUIT_DOWNTOWN = 540;   // 9 min
const HOP_L = 40, HOP_P = 20, HOP_R = 3;             // l'hôpital : 80 × 40 m, murs compris
const PARVIS = 23, RUES = [32, 49, 66], BLOCS = [38, 55], COLONNES = [[3, 27], [35, 26], [66, 27]], RUELLES = [30, 61];
const COUR = 4, PROF = 6;                            // derrière les immeubles : 4 rangées de ruelle (ce que cachent leurs murs)
export const ETAGE = [3, 106], MORGUE = [73, 106, 22, 14], QUAI = [14, 156, 66, 11];   // zones, loin de la ville : jamais à l'écran avec elle
const BRIQUES = ['#8e4a3a', '#7d3f33', '#9a5744', '#6f3a30', '#86503f'], BROWNSTONES = ['#6e4a3a', '#7a5442', '#5f4236'], VERRES = ['#5f7f92', '#4d6a7e', '#6f8c98'];
export const ENSEIGNES_VILLE = {
  epicerie: { nom: 'HARBOR DELI', bandeau: '#2f5f4a', encre: '#fff1cf' },
  banque: { nom: 'FIRST BAY BANK', bandeau: '#23384f', encre: '#e9d9a6' },
  drugstore: { nom: 'DRUGSTORE', bandeau: '#2f7a4f', encre: '#ffffff' },
  cafe: { nom: 'COFFEE & DONUTS', bandeau: '#b5552f', encre: '#fff1cf' },
};
const NOMS = ['ATLANTIC STREET', 'MILK STREET', 'STATE STREET', 'UNION LANE', 'SALT LANE'];

export function buildDowntown(seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 4) {
  const rng = graine(seed), cols = COLS, rows = ROWS, L = chantier(rng, cols, rows, measureText);
  const { grid, lire, poser, remplir, alea, unDe, arbre, batiment, voiture, conteneur, conteneurs, buildings, lamps } = L;
  const miroir = rng() < .5, retourne = rng() < .5;  // miroir : hôpital à droite, départ à gauche
  const X = (c, w = 1) => (miroir ? cols - c - w : c);
  const zombies = [], barrels = [], marques = [];
  const plan = { retourne, miroir, meubles: [], immeubles: [], perrons: [], tours: [], tentes: [], ambulances: [], sacs: [], grilles: [], piliers: [], escaliers: [], portes: [] };
  const melanger = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const SOLS = [ROUTE, PAVE, HERBE, TROTTOIR, CARRELAGE];
  const meuble = (c, r, l, p, sorte, type = MOBILIER) => {
    for (let b = r; b < r + p; b++) for (let a = c; a < c + l; a++) if (!SOLS.includes(lire(a, b))) return false;
    remplir(c, r, l, p, type); plan.meubles.push({ c, r, l, p, sorte }); return true;
  };
  const cloison = (c, r, w, h) => remplir(c, r, w, h, CLOISON);

  // ---------- la ville : sols, rues, mur de la quarantaine ----------
  remplir(0, 0, cols, rows, VIDE); remplir(2, 2, cols - 4, ROWS_VILLE - 3, MUR); remplir(3, 3, cols - 6, ROWS_VILLE - 5, TROTTOIR);
  for (const y of RUES) remplir(3, y + 1, cols - 6, 4, ROUTE);
  for (const a of RUELLES) remplir(a + 1, RUES[0] + 1, 3, RUES[2] - RUES[0] + 4, ROUTE);
  const roads = [], centerLines = [], noms = melanger(NOMS.slice());
  RUES.forEach((y, i) => { const pts = [[3, y + 3], [cols - 3, y + 3]]; roads.push({ cls: 3, pts, demi: 2, demiT: 3, nom: noms[i] }); if (i) centerLines.push(pts.map(p => p.slice())); });
  RUELLES.forEach((a, i) => roads.push({ cls: 4, pts: [[a + 2.5, RUES[0] + 3], [a + 2.5, RUES[2] + 3]], demi: 1.5, demiT: 2.5, nom: noms[3 + i] }));
  for (const a of RUELLES) for (const y of RUES) for (const s of [-1, 1]) marques.push({ x: a + 2.5 + s * 2.4, y: y + 3, ux: 1, uy: 0, l: .55, w: 1.95, raies: true });   // passages piétons
  const barrage = [], bout = (x, y) => barrage.push(voiture(x, y, false, rng() < .5 ? 1 : -1, unDe(COULEURS), false));
  for (const y of RUES) for (const c of [3, cols - 4]) { bout(c + .5, y + 2); bout(c + .5, y + 4); }   // des voitures jusque contre le mur

  // ---------- l'hôpital ----------
  // Un étage : chambres au nord, couloir, chambres au sud. Même plan au rez-de-chaussée (murs pleins) et au 3e (cloisons).
  const inverse = rng() < .5, pieces = [];
  const MUR_H = { mur: '#9c8f7c', toit: '#6f6a62' };
  const mur = (c, r, w, h) => { if (w > 0 && h > 0) Object.assign(buildings[batiment(c, r, w, h, 4, 4) - 1], MUR_H); };
  const enceinte = (c, r, l, p) => { cloison(c, r, l, 1); cloison(c, r + p - 1, l, 1); cloison(c, r, 1, p); cloison(c + l - 1, r, 1, p); };
  function etage(ox, oy, zone, nord, sud) {
    remplir(ox, oy, HOP_L, HOP_P, CARRELAGE); if (zone) enceinte(ox, oy, HOP_L, HOP_P);
    const ici = [];
    for (const [liste, r0, p, mr, haut] of [[inverse ? nord.slice().reverse() : nord, oy + 1, 6, oy + 7, true], [sud, oy + 12, 7, oy + 11, false]]) {
      cloison(ox + 1, mr, HOP_L - 2, 1);
      let c = ox + 1;
      liste.forEach(([k, l, porteL = 2], i) => {
        const porte = c + (l <= 5 ? 1 : alea(1, l - porteL - 1));
        remplir(porte, mr, porteL, 1, CARRELAGE); plan.portes.push([porte, mr, porteL]);
        ici.push({ k, c, r: r0, l, p, nord: haut, porte });
        c += l; if (i < liste.length - 1) { cloison(c, r0, 1, p); c++; }
      });
    }
    pieces.push(...ici); return ici;
  }
  const milieu = () => { const [a, b] = unDe([[8, 8], [9, 7], [7, 9], [7, 8], [8, 9]]); return [a, b, 24 - a - b]; };
  const hx = X(4, HOP_L), hy = HOP_R, [ex, ey] = ETAGE, n0 = milieu(), n3 = milieu();
  const rdc = etage(hx, hy, 0, [['escA', 5], ['bureau', n0[0]], ['bloc', n0[1]], ['chambre', n0[2]], ['escB', 5]], melanger([['attente', 12, 6], ['urgences', 10, 3], ['pharmacie', 7], ['bureau', 6]]));
  const sud3 = [['chambre', 9], ['chambre', 9], ['chambre', 9]]; sud3.splice(alea(1, 2), 0, ['reserve', 8]);
  const haut = etage(ex, ey, 1, [['escA', 5], ['chambre', n3[0]], ['bloc', n3[1]], ['chambre', n3[2]], ['escB', 5]], sud3);
  const de = (l, k) => l.find(p => p.k === k);
  // les portes de l'hôpital : l'entrée sous sa marquise, les urgences, une porte de côté sur la ruelle
  const hall = de(rdc, 'attente'), urg = de(rdc, 'urgences'), entree = hall.c + 4, entreeU = urg.c + 3 + alea(0, 2), cote = miroir ? hx : hx + HOP_L - 1;
  const bas = hy + HOP_P - 1, trous = [[entree, 4], [entreeU, 3]].sort((a, b) => a[0] - b[0]);
  mur(hx, hy, HOP_L, 1); { let c = hx; for (const [a, l] of trous) { mur(c, bas, a - c, 1); c = a + l; } mur(c, bas, hx + HOP_L - c, 1); }
  for (const c of [hx, hx + HOP_L - 1]) if (c === cote) { mur(c, hy + 1, 1, 7); mur(c, hy + 10, 1, HOP_P - 11); } else mur(c, hy + 1, 1, HOP_P - 2);
  Object.assign(plan, { hopital: { c: hx, r: hy, l: HOP_L, p: HOP_P, entree, entreeU, cote }, etage: { c: ex, r: ey, l: HOP_L, p: HOP_P } });
  // le couloir du 3e est barré par des lits : on contourne par deux chambres dont la cloison est ouverte ; au rez-de-chaussée, un raccourci
  const interieures = l => l.filter(p => p.nord && !p.k.startsWith('esc')).sort((a, b) => a.c - b.c);
  { const a = unDe(interieures(haut).slice(0, 2)), pc = a.c + a.l; remplir(pc, ey + 3, 1, 2, CARRELAGE); for (let r = 8; r < 11; r++) meuble(pc, ey + r, 1, 1, 'barricade'); }
  { const a = unDe(interieures(rdc).slice(0, 2)); remplir(a.c + a.l, hy + 4, 1, 2, CARRELAGE); }

  // ---------- passages ----------
  // Un bout de passage : bloc de marches l × p, ou porte, et là où l'on se tient devant.
  const bouts = {};
  const marches = (id, zone, c, r, l, p, monte, sorte = 'marches') => {
    remplir(c, r, l, p, MOBILIER); plan.escaliers.push({ c, r, l, p, monte, sorte });
    bouts[id] = { zone, x: (c + l / 2) * T, y: (r + p + .3) * T, px: (c + l / 2) * T, py: (r + p + .85) * T };
  };
  function passage(a, b, [verbeA, nomA, brefA], [verbeB, nomB, brefB]) {
    const un = (d, v, verbe, nom, bref) => conteneur('escalier', d.x / T, d.y / T, { nom, verbe, bref, zone: d.zone, versZone: v.zone, vers: [v.px, v.py], pied: [d.px, d.py], haut: bref === 'MONTER' });
    un(bouts[a], bouts[b], verbeA, nomA, brefA); un(bouts[b], bouts[a], verbeB, nomB, brefB);
  }
  const eA = de(rdc, 'escA'), eB = de(rdc, 'escB'), fA = de(haut, 'escA'), fB = de(haut, 'escB');
  marches('rdcA', 0, eA.c, eA.r, 2, 3, true); marches('rdcM', 0, eA.c + 3, eA.r, 2, 3, false); marches('rdcB', 0, eB.c + 1, eB.r, 2, 3, true);
  marches('etA', 1, fA.c + 1, fA.r, 2, 3, false); marches('etB', 1, fB.c + 1, fB.r, 2, 3, false);

  // ---------- la morgue ----------
  const [mx, my, ml, mp] = MORGUE, sep = mx + 14;
  remplir(mx, my, ml, mp, CARRELAGE); enceinte(mx, my, ml, mp);
  cloison(sep, my + 1, 1, mp - 2); remplir(sep, my + alea(4, 9), 1, 2, CARRELAGE);
  marches('moR', 2, mx + 1, my + 1, 2, 3, true); marches('moQ', 2, sep + 3, my + 1, 2, 1, false, 'porte');
  for (let c = mx + 5; c < sep - 1; c += 2) meuble(c, my + 1, 2, 1, 'tiroirs', RAYON);
  for (const c of [mx + 4, mx + 8, mx + 11]) meuble(c, my + 6 + alea(0, 2), 1, 2, 'autopsie');
  meuble(sep + 5, my + 9, 2, 3, 'chaudiere'); meuble(sep + 2, my + 12, 2, 1, 'caisses');
  conteneur('casier', mx + 7, my + 2.45); conteneur('casier', mx + 11, my + 2.45); conteneur('armoire', mx + 2, my + mp - 1.6); conteneur('caisse', sep + 1.6, my + 10.5);

  // ---------- le quai ----------
  const [qx, qy, ql, qp] = QUAI;
  remplir(qx, qy, ql, qp, TROTTOIR); enceinte(qx, qy, ql, qp); remplir(qx + 1, qy + 4, ql - 2, 3, ROUTE);
  const Q = (c, w = 1) => qx + (miroir ? c : ql - c - w);   // c compté depuis le bout du départ : le quai va dans le même sens que la rue
  marches('quA', 3, Q(3, 3), qy + 1, 3, 1, true); marches('quB', 3, Q(ql - 7, 3), qy + 9, 3, 1, true); marches('quM', 3, Q(ql - 10, 2), qy + 1, 2, 1, false, 'porte');
  Object.assign(bouts.quB, { y: (qy + 8.7) * T, py: (qy + 8.15) * T });   // contre le mur du sud : on se tient au nord des marches
  { let c = 7 + alea(0, 1); for (let i = 0; i < 4 && c + 12 < ql - 3; i++) { meuble(Q(c, 12), qy + 4, 12, 3, 'rame'); c += 12 + (i === 1 ? 3 : 2); } }   // la rame arrêtée : on passe entre deux voitures
  for (const c of [12, 22, 32, 42, 52]) { meuble(Q(c), qy + 2, 1, 1, 'pilier'); meuble(Q(c + 4), qy + 8, 1, 1, 'pilier'); }
  for (const c of [16, 36]) meuble(Q(c, 3), qy + 1, 3, 1, 'banc');
  for (const c of [20, 46]) meuble(Q(c, 3), qy + 9, 3, 1, 'banc');
  meuble(Q(26), qy + 1, 1, 1, 'distributeur'); conteneur('distributeur', Q(26) + .5, qy + 2.35);
  conteneur('caisse', Q(39) + .5, qy + 9.4); conteneur('cadavre', Q(30) + .5, qy + 8.4); conteneur('cadavre', Q(48) + .5, qy + 2.6);

  // ---------- les pièces de l'hôpital ----------
  let glaciere = null;
  for (const p of pieces) {
    const { c, r, l, k } = p, fond = p.nord ? r : r + p.p - 2, dev = p.nord ? r + p.p - 1 : r;   // les deux rangées du fond ; la rangée de la porte
    const gauche = p.porte - c >= l / 2 - 1, coin = gauche ? c + .6 : c + l - .6;   // le coin le plus loin de la porte
    if (k === 'chambre') {
      for (let a = c + 1; a < c + l - 1; a += 3) if (rng() < .85) meuble(a, fond, 1, 2, 'lit');
      const q = rng(); if (q < .6) conteneur('chariot', coin, dev + .5); else if (q < .85) conteneur('armoire', coin, dev + .5);
    } else if (k === 'bloc') {
      meuble(c + Math.floor(l / 2) - 1, r + 2, 2, 1, 'operation'); conteneur('chariot', c + Math.floor(l / 2) + 1.6, r + 2.5); conteneur('armoire', coin, dev + .4);
    } else if (k === 'bureau') {
      const y = fond + (p.nord ? 1 : 0); meuble(c + 1, y, 2, 1, 'bureau'); if (l > 7) meuble(c + 5, y, 2, 1, 'bureau');
      conteneur('bureau', c + 2, y + (p.nord ? 1.4 : -.4)); if (rng() < .5) conteneur('casier', coin, dev + .5);
    } else if (k === 'pharmacie' || k === 'reserve') {
      for (let a = c + 1; a < c + l - 1; a += 3) meuble(a, r + 2, 1, 3, 'etagere', RAYON);
      if (k === 'pharmacie') conteneur('pharmacie', c + l / 2, r + 5.6);
      else { glaciere = conteneur('glaciere', gauche ? c + .8 : c + l - .8, r + 1.3); conteneur('armoire', gauche ? c + l - .6 : c + .6, r + 5.6); }
    } else if (k === 'attente') {
      for (const a of [r + 2, r + 4]) { meuble(c, a, 3, 1, 'chaises'); meuble(c + 9, a, 3, 1, 'chaises'); }
      meuble(c + 8, r, 3, 1, 'comptoir'); conteneur('distributeur', c + .7, r + .6);
    } else if (k === 'urgences') {
      meuble(c, r + 1, 2, 1, 'brancard'); meuble(c, r + 4, 2, 1, 'brancard'); meuble(c + l - 2, r + 2, 2, 1, 'brancard');
      conteneur('chariot', c + .6, r + 2.6); conteneur('armoire', c + l - .7, r + 3.7);
    }
  }
  // un brancard abandonné contre le mur du couloir, jamais devant une porte
  for (const [ox, oy] of [[hx, hy], [ex, ey]]) for (let t = 0; t < 20; t++) { const c = ox + 7 + alea(0, 24); if (lire(c, oy + 11) === CLOISON && lire(c + 1, oy + 11) === CLOISON && meuble(c, oy + 10, 2, 1, 'brancard')) break; }
  conteneur('cadavre', hx + alea(8, 30), hy + 9.6);

  // ---------- le parvis : l'armée s'y est installée, puis plus personne ----------
  const pv = X(3, 44); remplir(pv, PARVIS, 44, 9, PAVE); remplir(entree - 1, PARVIS, 6, 9, TROTTOIR);
  plan.marquise = [entree - 1, PARVIS, 6, 4]; for (const c of [entree - 1, entree + 4]) meuble(c, PARVIS + 3, 1, 1, 'poteau');
  const bB = X(40, 5), pris = [[entree - 1, 6], [entreeU - 2, 7], [bB, 5]];   // la bouche de métro de l'hôpital, au coin du parvis
  marches('rueB', 0, bB + 1, PARVIS + 3, 3, 2, false, 'bouche');
  for (let i = 0; i < 3; i++) {
    const place = Array.from({ length: 38 }, (_, k) => pv + 1 + k).filter(c => pris.every(([a, w]) => c + 5 <= a || c >= a + w)); if (!place.length) break;
    const c = unDe(place), r = PARVIS + 1 + alea(0, 2); pris.push([c - 2, 9]);
    remplir(c, r, 5, 3, MOBILIER); plan.tentes.push([c, r]); conteneur('munitions', c + 2.5, r + 3.45); if (i) conteneur('caisse', c + 4.4, r + 3.5);
  }
  for (const [c, r] of [[entreeU - .5, PARVIS + 3], [entreeU + 3.5, PARVIS + 4]]) { const n = voiture(c, r, false, 1, '#e8e8e4', false); if (n >= 0) { L.cars[n].ambulance = true; plan.ambulances.push(n); conteneur('chariot', c + (c < entreeU ? 1 : -1), r + 1.4); } }
  for (let c = pv + 1; c < pv + 43; c++) if (rng() < .85 && lire(c, PARVIS + 8) === PAVE && c % 9 > 2) { poser(c, PARVIS + 8, SAC); plan.sacs.push([c, PARVIS + 8]); }   // sacs de sable le long de la rue
  for (let i = 0; i < 2; i++) conteneur('cadavre', pv + 4 + rng() * 36, PARVIS + 6.6);
  barrels.push([(entree + 6.5) * T, (PARVIS + .6) * T]);

  // ---------- les tours de verre ----------
  remplir(X(44, 4), 3, 4, 29, PAVE);                 // la ruelle entre l'hôpital et les tours
  { let c = 48; melanger([15, 16, 14]).forEach((l, i) => {
    const a = X(c, l), h = i ? 18 + alea(0, 4) : 11, p = i % 2 ? 22 : 25, id = batiment(a, 3, l, p, h, 6);
    Object.assign(buildings[id - 1], { mur: unDe(VERRES), toit: '#4a4f55', face: 'S', verre: true }); plan.tours.push({ c: a, r: 3, l, p, h });
    conteneur('bureau', a + Math.floor(l / 2) + .5, 3 + p + .45); c += l;
  }); }
  if (meuble(X(45, 2), 14, 2, 1, 'benne')) conteneur('benne', X(45, 2) + 1, 15.35); conteneur('caisse', X(45, 2) + .6, 5);
  for (let c = 50; c < 92; c += 6) if (rng() < .6) arbre(X(c), 30);

  // ---------- les blocs : brique, brownstones, commerces ; ruelles derrière ----------
  const colDep = miroir ? 0 : 2, commerces = melanger(Object.keys(ENSEIGNES_VILLE)), square = unDe([[1, 0], [1, 1], [colDep, 0]]);
  const B = createBatisseur(L, rng, quartier);
  function bloc(ci, k) {
    const [bx, bl] = COLONNES[ci], y = BLOCS[k], r = y + COUR, fin = bx + bl;
    if (square[0] === ci && square[1] === k) {       // un square : des arbres, des bancs, un mémorial
      remplir(bx, y, bl, 11, HERBE); remplir(bx + 12, y, 2, 11, PAVE); remplir(bx, y + 5, bl, 2, PAVE); meuble(bx + 12, y + 5, 2, 2, 'statue');
      remplir(bx + 11, y + 4, 4, 1, PAVE); remplir(bx + 11, y + 7, 4, 1, PAVE); for (const c of [bx + 11, bx + 14]) remplir(c, y + 5, 1, 2, PAVE);
      for (let i = 0; i < 10; i++) { const c = bx + (i % 5) * 5 + 1 + alea(0, 2), q = y + (i < 5 ? 1 : 9) + alea(0, 1); if (lire(c, q) === HERBE) arbre(c, q); }
      for (const [c, q] of [[bx + 7, y + 4], [bx + 17, y + 4], [bx + 7, y + 7], [bx + 17, y + 7]]) if (meuble(c, q, 2, 1, 'banc') && rng() < .4) conteneur('cadavre', c + 1, q + (q < y + 5 ? 1.5 : -.5));
      conteneur('caisse', bx + 2.5, y + 4.4); return;
    }
    remplir(bx, y, bl, COUR, PAVE);
    let c = bx, bouche = ci === colDep && k === 1, n = 0; const place = alea(0, 1);
    while (fin - c >= 5) {
      if (bouche && (n >= 1 || fin - c < 12)) {      // la bouche de métro du départ, dans un renfoncement
        remplir(c, r, 6, PROF + 1, PAVE); marches('rueA', 0, c + 1, r + 2, 3, 2, false, 'bouche'); bouche = false; c += 6; n++; continue;
      }
      const reste = fin - c, commerce = n === place && commerces.length && reste >= 9 ? commerces.pop() : null;
      const l = commerce ? 9 : reste < 9 ? 5 : unDe([5, 5, 8, 9]), brown = l === 5, m = unDe(brown ? BROWNSTONES : BRIQUES);
      if (commerce || (brown && rng() < .35)) {      // on y entre, et l'on ressort par la ruelle
        const e = commerce && ENSEIGNES_VILLE[commerce];
        B.batir({ type: commerce ? 'boutique' : 'bourgeois', c0: c, r0: r, w: l, h: PROF, face: 'S', genres: commerce ? COMMERCE_PIECES[commerce] : [unDe(['salon', 'refuge', 'chambre', 'cuisine'])], enseigne: e ? [e.nom, e.bandeau] : null, couleur: m, vitres: 'NS' }).lieu = commerce || null;
        c += l; n++; if (fin - c >= 7 && rng() < .55) { remplir(c, r, 2, PROF, PAVE); c += 2; } continue;
      }
      const b = buildings[batiment(c, r, l, PROF, brown ? 9 : 10 + alea(0, 2), 6) - 1];
      Object.assign(b, { mur: m, toit: '#57534e', face: 'S', vitrine: !!commerce }); plan.immeubles.push({ c, r, l, p: PROF, h: b.h, sorte: commerce, mur: m });
      if (commerce) conteneur(commerce, c + l / 2, r + PROF + .45, { lieu: commerce, ...(commerce === 'banque' ? { alarme: .6 } : {}) });
      else if (brown) { poser(c + 1, r + PROF, MOBILIER); poser(c + 2, r + PROF, MOBILIER); plan.perrons.push({ c: c + 1, r: r + PROF, mur: m }); if (rng() < .45) conteneur('appart', c + 2, r + PROF + 1.35); }
      else if (rng() < .5) conteneur(unDe(['bureau', 'appart']), c + l / 2, r + PROF + .45);
      c += l; n++; if (fin - c >= 7 && rng() < .55) { remplir(c, r, 2, PROF, PAVE); c += 2; }
    }
    if (fin > c) remplir(c, r, fin - c, PROF, PAVE);
    const p1 = bx + alea(2, 8), p2 = bx + alea(14, 21);   // la ruelle est grillagée côté rue : deux trous
    for (let a = bx; a < fin; a++) if (![p1, p1 + 1, p2, p2 + 1].includes(a)) { poser(a, y, GRILLAGE); plan.grilles.push([a, y]); }
    for (const a of [bx + alea(3, 9), bx + alea(14, 20)]) { if (rng() < .75 && lire(a, r) === BATI && meuble(a, r - 1, 2, 1, 'benne')) conteneur('benne', a + 1, r - 1.35); else conteneur('caisse', a + .5, r - .6); }
  }
  for (let k = 0; k < 2; k++) for (let ci = 0; ci < 3; ci++) bloc(ci, k);

  // ---------- le métro aérien, au-dessus de la première rue ----------
  plan.aerien = [3, RUES[0], cols - 6, 6];
  for (let c = 7; c < cols - 6; c += 8) for (const r of [RUES[0], RUES[0] + 5]) if (!RUELLES.some(a => c >= a - 1 && c <= a + 5) && (c < entree - 1 || c > entree + 4) && lire(c, r) === TROTTOIR) { poser(c, r, MOBILIER); plan.piliers.push([c, r]); }

  // ---------- les passages, une fois leurs deux bouts posés ----------
  for (const [a, b] of [['rdcA', 'etA'], ['rdcB', 'etB']]) passage(a, b, ['Monter au', '3e étage', 'MONTER'], ['Descendre au', 'rez-de-chaussée', 'DESCENDRE']);
  passage('rdcM', 'moR', ['Descendre à la', 'morgue', 'DESCENDRE'], ['Monter au', 'rez-de-chaussée', 'MONTER']);
  passage('moQ', 'quM', ['Porte de service :', 'le métro', 'PASSER'], ['Porte de service :', 'l’hôpital', 'PASSER']);
  passage('rueA', 'quA', ['Descendre dans', 'le métro', 'DESCENDRE'], ['Remonter dans', 'la rue', 'MONTER']);
  passage('rueB', 'quB', ['Descendre dans', 'le métro', 'DESCENDRE'], ['Remonter vers', 'l’hôpital', 'MONTER']);

  // ---------- le départ ----------
  const yDep = RUES[2], px = miroir ? 9 : cols - 9, sens = miroir ? 1 : -1, pickup = voiture(px, yDep + 4.5, true, sens, COULEUR_PICKUP, false);
  const sortie = conteneur('pickup', px, yDep + 4.5); sortie.butin = [];
  const depart = [(px + 3 * sens) * T, (yDep + 3) * T];

  // ---------- voitures, lampadaires, corps ----------
  RUES.forEach((y, i) => { for (const [d, p] of i ? [[1.5, .36], [4.5, .36]] : [[1.5, .16], [4.5, .24]]) for (let c = 8; c < cols - 8; c += 3) {
    if (RUELLES.some(a => c >= a - 2 && c <= a + 5) || Math.hypot(c - depart[0] / T, y + d - depart[1] / T) < 5 || rng() > p) continue;
    if (!i && c >= entreeU - 2 && c <= entreeU + 4) continue;
    voiture(c + .5, y + d, true, d < 3 ? -1 : 1, rng() < .22 ? '#e0b13a' : undefined);   // des taxis
  } });
  for (const y of RUES.slice(1)) for (let c = 7; c < cols - 6; c += 12) if (lire(c, y + 5) === TROTTOIR) lamps.push({ x: (c + .5) * T, y: (y + 5.6) * T });
  for (let i = 0, t = 0; i < 3 && t < 90; t++) { const c = alea(8, cols - 9), r = alea(RUES[0], ROWS_VILLE - 5); if (![ROUTE, TROTTOIR, PAVE].includes(lire(c, r))) continue; conteneur('cadavre', c + .5, r + .5); i++; }
  if (rng() < .8) unDe(conteneurs.filter(o => o.sorte === 'voiture' || o.sorte === 'bureau')).butin.push({ k: 'montre', n: 1 });

  // ---------- peuplement ----------
  const coureurs = .1 + .04 * quartier, espece = createEspeces(rng, 'downtown', quartier), pieds = conteneurs.filter(c => c.sorte === 'escalier').map(c => [c.pied[0] / T, c.pied[1] / T]);
  const loinDesPassages = (c, r, d) => pieds.every(([a, b]) => Math.hypot(a - c, b - r) > d);
  // un groupe de n zombies debout dans la boîte (cases, bornes exclues), jamais à moins de 16 cases du départ
  function bande([c0, r0, c1, r1], n, plus = {}) {
    for (let t = 0; t < 40; t++) {
      const c = c0 + rng() * (c1 - c0), r = r0 + rng() * (r1 - r0); let mis = 0;
      if (Math.hypot(c * T - depart[0], r * T - depart[1]) < 16 * T || !loinDesPassages(c, r, 5)) continue;
      for (let i = 0; i < n; i++) {
        const a = c + (i ? (rng() - .5) * 2.4 : 0), b = r + (i ? (rng() - .5) * 2.4 : 0); if (!SOLS.includes(lire(Math.floor(a), Math.floor(b)))) continue;
        zombies.push({ x: a * T, y: b * T, type: espece(), ang: rng() * Math.PI * 2, ...plus }); mis++;
      }
      if (mis) return;
    }
  }
  // Dormeurs : effondrés au pied d'un mur, jamais devant un escalier ni l'un sur l'autre.
  function dormeurs([c0, r0, c1, r1], n) {
    const l = [], mis = [];
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) if (SOLS.includes(lire(c, r)) && loinDesPassages(c + .5, r + .5, 3.5)) {
      const m = [[0, -1], [-1, 0], [1, 0], [0, 1]].find(([a, b]) => [CLOISON, BATI, RAYON, MOBILIER].includes(lire(c + a, r + b)));
      if (m) l.push([c + .5, r + .5, Math.atan2(-m[1], -m[0])]);
    }
    for (const [c, r, ang] of melanger(l)) {
      if (mis.length >= n) break; if (mis.some(([a, b]) => Math.hypot(a - c, b - r) < 2.4)) continue;
      mis.push([c, r]); zombies.push({ x: c * T, y: r * T, type: rng() < coureurs * .6 ? 'runner' : 'zombie', ang: ang + (rng() - .5) * .8, dort: true });
    }
  }
  const taille = () => (rng() < .5 ? 1 : rng() < .65 ? 2 : 3), dansH = [hx + 1, hy + 1, hx + HOP_L - 1, hy + HOP_P - 1], dans3 = [ex + 1, ey + 1, ex + HOP_L - 1, ey + HOP_P - 1];
  for (let i = 0; i < 7 + quartier; i++) bande([5, RUES[0], cols - 5, ROWS_VILLE - 4], taille());
  for (let i = 0; i < 3; i++) bande([pv, PARVIS + 1, pv + 44, PARVIS + 9], 2 + alea(0, 1));
  for (let i = 0; i < 2; i++) bande([5, RUES[0], cols - 5, RUES[2] - 8], 1, { type: 'spitter' });
  habiter(rng, B.liste, zombies, espece, depart);
  bande(dansH, 2); bande(dansH, 1); dormeurs(dansH, 6);
  bande(dans3, 1); bande(dans3, 2); dormeurs([dans3[0], ey + 8, dans3[2], ey + 11], 4); dormeurs(dans3, 5);
  dormeurs([mx + 1, my + 1, mx + ml - 1, my + mp - 1], 5);
  bande([qx + 10, qy + 7, qx + ql - 10, qy + 10], 1); dormeurs([qx + 1, qy + 1, qx + ql - 1, qy + qp - 1], 9);

  // ---------- la carte ----------
  L.etiquette(noms[1], RUELLES[0] + 18, RUES[1] + 2.02, 0); L.etiquette(noms[2], RUELLES[0] + 18, RUES[2] + 2.02, 0);
  const zones = [
    { id: 'ville', nom: 'DOWNTOWN', rect: [0, 0, cols, ROWS_VILLE], noir: false }, { id: 'etage', nom: 'HÔPITAL · 3e ÉTAGE', rect: [ex, ey, ex + HOP_L, ey + HOP_P], noir: true },
    { id: 'morgue', nom: 'HÔPITAL · MORGUE', rect: [mx, my, mx + ml, my + mp], noir: true }, { id: 'quai', nom: 'LE MÉTRO', rect: [qx, qy, qx + ql, qy + qp], noir: true },
  ];
  const map = {
    id: 'downtown', name: 'Downtown', nom: 'DOWNTOWN', mode: 'roguelite', seed, cols, rows, tile: T, spawnMode: 'roam', fieldMax: 80, avantNuit: AVANT_NUIT_DOWNTOWN,
    start: depart, spawns: [], barrels, grid, bid: L.bid, bHgt: L.bHgt, bNat: L.bNat, buildings, trees: L.trees, lamps, cars: L.cars, carAt: L.carAt, labels: L.labels,
    streetSegs: [], centerLines, roads, marques, dalles: true, blocs: [], zombies, conteneurs, interieurs: B.liste, zones, pieces: pieces.map(q => ({ rect: [q.c, q.r, q.c + q.l, q.r + q.p] })), sansCourant: true,
    objectif: { x: glaciere.x, y: glaciere.y }, sortie: { x: sortie.x, y: sortie.y }, pickup, barrage, magasin: [hx, hy, hx + HOP_L, hy + HOP_P], hautMagasin: 380, plan,
  };
  return retourne ? retourner(map) : map;
}
