// Le strip mall : deuxième carte du mode roguelite, une route commerciale de la côte Est (docs/game-design/chevrotine-roguelite.md,
// section 9). Pur : ni DOM ni Math.random ; la même graine redonne la même carte.
//
// Un magasin géant où l'on entre, noir tant que le courant est coupé ; une rangée de boutiques ; un parking immense, plein de
// voitures dont un tiers a une alarme ; une station-service ; la route au sud. Le pick-up attend sur la route, réservoir vide :
// il faut remettre en marche le groupe électrogène, derrière le magasin, pour que le rideau de fer de la réserve s'ouvre sur les
// jerricans, puis revenir.
//
// Tout est posé dans un repère où les façades regardent le sud ; une carte sur deux est ensuite retournée le long de sa
// diagonale (façades à l'est) : ce sont les deux seuls côtés que la caméra voit. Format de city.js ; en plus des champs de suburbs.js :
//   plan        ce que dessine render/stripmall.js, en cases, dans le repère d'avant le retournement ; plan.retourne : vrai s'il a eu lieu
//   magasin     [c0, r0, c1, r1] : l'intérieur du magasin (cases, bornes exclues)
//   rideau      indices des cases du rideau de fer (RIDEAU tant qu'il est baissé, rogue.js l'ouvre)
//   objectif    le groupe électrogène ; essence : les jerricans ; { x, y [u] }
//   avantNuit   s avant la nuit ; marques : lignes de parking (groundPainter.js) ; cars[n].antivol : voiture à alarme
import { T, ROUTE, HERBE, MUR, TROTTOIR, BOIS, HAIE, RAYON, CARRELAGE, RIDEAU, MOBILIER, COULEURS, COULEUR_PICKUP, graine, chantier } from './chantier.js';

export const COLS = 112, ROWS = 86, AVANT_NUIT_MALL = 480;   // 8 min : la carte est plus grande
export const PART_ALARMES = .32;                     // part des voitures garées qui ont une alarme
const MARGE = 3, COUR_L = 42, COUR_H = 24, HAUT = 8; // le magasin : 84 × 48 m, murs compris ; première rangée des bâtiments
const RUE = 70;                                      // première rangée de la route (trottoir, 4 de chaussée, trottoir)
// Les boutiques : enseigne, couleurs, largeur (54 en tout, plus un passage de 3 cases)
export const COMMERCES = {
  diner: { nom: 'RED MAPLE DINER', mur: '#d8d2c4', bandeau: '#8e2430', encre: '#f6ead0', l: 13 },
  laverie: { nom: 'LAUNDROMAT', mur: '#86a5b8', bandeau: '#e4ecef', encre: '#2f5f7a', l: 9 },
  quincaillerie: { nom: 'HARDWARE STORE', mur: '#cbb893', bandeau: '#b5552f', encre: '#fbeed6', l: 13 },
  armurerie: { nom: 'GUNS & AMMO', mur: '#8f4f40', bandeau: '#2c362a', encre: '#e6c766', l: 10 },
  drugstore: { nom: 'DRUGSTORE', mur: '#d5d9d3', bandeau: '#2f7a4f', encre: '#ffffff', l: 9 },
};
export const STATION = { nom: 'GAS & SNACKS', mur: '#ddd6c6', bandeau: '#8e2430', encre: '#ffffff' };
const PUBLICITES = ['SAVE BIG!', 'NEW ENGLAND’S BEST', 'EVERYTHING MUST GO'];

export function buildStripmall(seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 2) {
  const rng = graine(seed), cols = COLS, rows = ROWS, L = chantier(rng, cols, rows, measureText);
  const { grid, lire, poser, remplir, alea, unDe, arbre, batiment, voiture, conteneur, cars, conteneurs, buildings } = L;
  const miroir = rng() < .5, depGauche = rng() < .5, retourne = rng() < .5;
  const X = (c, w = 1) => (miroir ? cols - c - w : c);   // bande de w cases, magasin à gauche → sa place
  const zombies = [], barrels = [], marques = [];
  const plan = { retourne, commerces: [], rayons: [], tapis: [], pompes: [], poteaux: [], mats: [], bennes: [], corrals: [] };
  const dedans = (c, r, [c0, r0, c1, r1]) => c >= c0 && r >= r0 && c < c1 && r < r1;
  const bati = (c, r, w, h, haut, plus = {}) => { const id = batiment(c, r, w, h, haut, 4); Object.assign(buildings[id - 1], plus); return id; };

  // ---------- bords, goudron, route ----------
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = Math.min(c, r, cols - 1 - c, rows - 1 - r);
    if (d < MARGE) poser(c, r, !d ? MUR : d === MARGE - 1 ? HAIE : BOIS);
  }
  for (let r = 1; r < rows - 1; r += 3) for (let c = 1; c < cols - 1; c += 3) if (lire(c, r) === BOIS && rng() < .6 && (r < RUE - 1 || r > RUE + 6)) arbre(c, r);
  remplir(MARGE, 4, cols - 2 * MARGE, RUE - 6, ROUTE);
  remplir(1, RUE, cols - 2, 6, TROTTOIR); remplir(1, RUE + 1, cols - 2, 4, ROUTE);
  const barrage = [];
  for (const c of [2, cols - 3]) {                   // la route est coupée aux deux bouts
    poser(c, RUE, MUR); poser(c, RUE + 5, MUR);
    barrage.push(voiture(c + .5, RUE + 2, false, 1, unDe(COULEURS), false), voiture(c + .5, RUE + 4, false, -1, unDe(COULEURS), false));
  }
  const entrees = [26 + alea(0, 6), 80 + alea(0, 6)];
  for (const c of entrees) remplir(c, RUE - 2, 5, 2, ROUTE);

  // ---------- le magasin géant ----------
  const x0 = X(6, COUR_L), x1 = x0 + COUR_L, y0 = HAUT, y1 = HAUT + COUR_H, MUR_M = { mur: '#dcd5c5', toit: '#8b8478' };
  const mur = (c, r, w, h) => { if (w > 0 && h > 0) bati(c, r, w, h, 4, MUR_M); };
  const reserveD = rng() < .5;                       // la réserve : au fond à droite, ou au fond à gauche
  const porte = x0 + 9 + alea(0, 20), PORTE_L = 4;
  const arriere = reserveD ? x0 + 4 + alea(0, 8) : x0 + 36 - alea(0, 8);   // porte de service, 2 cases, loin de la réserve
  const cote = miroir ? x0 : x1 - 1, coteR = 20;     // porte de côté, vers le passage
  remplir(x0, y0, COUR_L, COUR_H, CARRELAGE);
  mur(x0, y0, arriere - x0, 1); mur(arriere + 2, y0, x1 - arriere - 2, 1);
  mur(x0, y1 - 1, porte - x0, 1); mur(porte + PORTE_L, y1 - 1, x1 - porte - PORTE_L, 1);
  for (const c of [x0, x1 - 1]) if (c === cote) { mur(c, y0 + 1, 1, coteR - y0 - 1); mur(c, coteR + 2, 1, y1 - 1 - coteR - 2); } else mur(c, y0 + 1, 1, COUR_H - 2);
  // la réserve : 14 × 6, cloison et rideau de fer
  const res = [reserveD ? x1 - 15 : x0 + 1, y0 + 1, 0, y0 + 7]; res[2] = res[0] + 14;
  const cloison = reserveD ? res[0] - 1 : res[2], rid = res[0] + 4 + alea(0, 3), RID_L = 3;
  mur(cloison, y0 + 1, 1, 7);
  mur(res[0], res[3], rid - res[0], 1); mur(rid + RID_L, res[3], res[2] - rid - RID_L, 1);
  const rideau = []; for (let i = 0; i < RID_L; i++) { poser(rid + i, res[3], RIDEAU); rideau.push([rid + i, res[3]]); }
  Object.assign(plan, { magasin: { c: x0, r: y0, l: COUR_L, p: COUR_H, porte, porteL: PORTE_L, arriere, cote, coteR }, reserve: res, rideau });

  // rayons : trois zones, chacune en long ou en travers
  function etageres(c0, r0, w, h) {
    const long = rng() < .5, genres = 5;
    const ligne = cases => {
      const g = alea(0, genres - 1), a = alea(0, 1), z = cases.length - alea(0, 1), trou = rng() < .3 ? alea(a + 2, Math.max(a + 2, z - 3)) : -9;
      cases.forEach(([c, r], i) => { if (i < a || i >= z || (i >= trou && i < trou + 2)) return; poser(c, r, RAYON); plan.rayons.push({ c, r, long, genre: g }); });
    };
    if (long) for (let c = c0; c < c0 + w; c += 3) ligne(Array.from({ length: h }, (_, i) => [c, r0 + i]));
    else for (let r = r0; r < r0 + h; r += 3) for (const [a, l] of [[c0, Math.floor(w / 2) - 1], [c0 + Math.floor(w / 2) + 1, w - Math.floor(w / 2) - 1]]) ligne(Array.from({ length: l }, (_, i) => [a + i, r]));
  }
  etageres(x0 + 3, y0 + 10, 16, 7); etageres(x0 + 23, y0 + 10, 16, 7);
  if (reserveD) etageres(x0 + 3, y0 + 2, 21, 5); else etageres(x0 + 18, y0 + 2, 21, 5);
  // caisses : une rangée devant l'entrée
  for (let c = x0 + 5; c < x1 - 5; c += 6) {
    remplir(c, y1 - 6, 1, 2, RAYON); plan.tapis.push([c, y1 - 6]);
    if (rng() < .7) conteneur('tiroir', c + 1.15, y1 - 5);
  }
  // ce qui se fouille dans les rayons
  { const l = plan.rayons.slice(), pris = [];
    for (let n = 0, t = 0; n < 14 && t < 200; t++) {
      const q = l[Math.floor(rng() * l.length)], s = rng() < .5 ? 1 : -1, c = q.c + .5 + (q.long ? s * .68 : 0), r = q.r + .5 + (q.long ? 0 : s * .68);
      if (lire(Math.floor(c), Math.floor(r)) !== CARRELAGE || pris.some(([a, b]) => Math.hypot(a - c, b - r) < 3.5)) continue;
      pris.push([c, r]); conteneur('rayon', c, r); n++;
    } }
  // la réserve : les jerricans tout au fond, les palettes
  const jx = reserveD ? res[2] - 1.5 : res[0] + 1.5, essence = conteneur('jerrican', jx, res[1] + 1.2);
  for (let i = 0; i < 4; i++) conteneur('palette', reserveD ? res[0] + 1.4 + i * 3 : res[2] - 1.4 - i * 3, res[1] + (i % 2 ? 3.6 : 1));

  // ---------- derrière : le groupe électrogène ----------
  const gen = reserveD ? arriere + 6 : arriere - 6;  // contre la haie, au nord de l'allée : jamais caché par le magasin
  remplir(gen - 1, 3, 4, 1, TROTTOIR); poser(gen, 3, MOBILIER); poser(gen + 1, 3, MOBILIER);
  plan.generateur = [gen, 3];
  const groupe = conteneur('generateur', gen + 1, 4.25);

  // ---------- les boutiques ----------
  const recul = unDe([HAUT, HAUT + 6, HAUT + 12]), PROF = 9, front = recul + PROF;   // rangée du fond, première rangée devant
  remplir(X(51, 57), front, 57, 2, TROTTOIR); remplir(x0, y1, COUR_L, 3, TROTTOIR);
  const ordre = Object.keys(COMMERCES); for (let i = ordre.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; }
  const passage = alea(1, 3); let s = 51;
  ordre.forEach((sorte, i) => {
    if (i === passage) s += 3;
    const { l } = COMMERCES[sorte], c = X(s, l); s += l;
    bati(c, recul, l, PROF, 4.5, { mur: COMMERCES[sorte].mur, toit: '#77736b', face: 'S' });
    plan.commerces.push({ c, r: recul, l, p: PROF, sorte });
    conteneur(sorte, c + l / 2, front + .45, { lieu: sorte });
  });
  const de = q => plan.commerces.find(b => b.sorte === q), quinc = de('quincaillerie'), arm = de('armurerie');
  for (const d of [1.2, 1.9, 2.6]) barrels.push([(quinc.c + d) * T, (front + .5) * T]);   // bouteilles de propane
  plan.panneau = { boutique: unDe(['quincaillerie', 'drugstore', 'diner']), texte: unDe(PUBLICITES) };
  // l'arrière-cour : bennes et caisses
  for (let i = 0; i < 4; i++) {
    const b = plan.commerces[i], c = b.c + 1 + alea(0, b.l - 4), r = recul - 1;
    if (r < HAUT - 1 || lire(c, r) !== ROUTE || lire(c + 1, r) !== ROUTE) continue;
    if (r - 1 < 5 && i % 2) continue;                // allée étroite : laisser passer
    poser(c, r, MOBILIER); poser(c + 1, r, MOBILIER); plan.bennes.push([c, r]); conteneur('benne', c + 1, r - .3);
  }
  for (let i = 0, t = 0; i < 5 && t < 60; t++) { const c = X(51, 57) + alea(0, 56), r = alea(4, Math.max(5, recul - 2)); if (lire(c, r) === ROUTE && lire(c, r + 1) === ROUTE) { conteneur('caisse', c + .5, r + .5); i++; } }

  // ---------- la station-service ----------
  const gx = depGauche ? cols - MARGE - 25 : MARGE + 1, sta = [gx, 54, gx + 24, RUE - 2];
  bati(gx + 1, 54, 9, 4, 4.5, { mur: STATION.mur, toit: '#77736b', face: 'S' });
  plan.station = { c: gx + 1, r: 54, l: 9, p: 4 }; plan.auvent = [gx + 11, 57, gx + 24, 66];
  remplir(gx + 1, 58, 9, 1, TROTTOIR); conteneur('station', gx + 5.5, 58.45, { lieu: 'station' });
  for (const r of [59, 63]) {
    remplir(gx + 12, r, 11, 1, TROTTOIR);
    for (const c of [gx + 14, gx + 20]) { poser(c, r, MOBILIER); plan.pompes.push([c, r]); }
    poser(gx + 17, r, MOBILIER); plan.poteaux.push([gx + 17, r]);
  }
  barrels.push([(gx + 1.6) * T, 58.5 * T], [(gx + 2.3) * T, 58.5 * T]);

  // ---------- le parking ----------
  const garer = (cx, cy, h, sens) => { const n = voiture(cx, cy, h, sens); if (n < 0) return; const a = rng() < PART_ALARMES, k = conteneurs[conteneurs.length - 1]; k.alarme = 0; if (a) cars[n].antivol = k.antivol = true; };
  const ligne = (x, y, vertical, l) => marques.push({ x, y, ux: vertical ? 0 : 1, uy: vertical ? 1 : 0, l, w: .05, raies: false });
  const ilot = (c, r) => {
    remplir(c, r, 2, 4, HERBE);
    if (rng() < .45) L.lamps.push({ x: (c + 1) * T, y: (r + 2) * T }); else arbre(c + alea(0, 1), r + 1 + alea(0, 1));
  };
  // Une double rangée, nez à nez : places de 2 cases de large, un îlot d'herbe à chaque bout.
  function rangee(c0, c1, r) {
    const libre = c => { for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) if (lire(c + i, r + j) !== ROUTE || dedans(c + i, r + j, [sta[0] - 1, sta[1] - 1, sta[2] + 1, sta[3]])) return false; return true; };
    const places = []; for (let c = c0; c + 1 < c1; c += 2) if (libre(c)) places.push(c);
    if (places.length < 4) return;
    places.forEach((c, i) => {
      if (!i || i === places.length - 1 || (i % 9 === 5 && rng() < .5)) { ilot(c, r); return; }
      ligne(c, r + 1, true, .95); ligne(c, r + 3, true, .95); ligne(c + 2, r + 1, true, .95); ligne(c + 2, r + 3, true, .95); ligne(c + 1, r + 2, false, 1);
      if (plan.corrals.length < 3 && rng() < .05) { for (let j = 0; j < 2; j++) poser(c, r + j, MOBILIER); plan.corrals.push([c, r]); return; }   // chariots
      // la voiture tient dans la première des deux cases : on passe toujours entre deux voitures
      if (rng() < .34) garer(c + .5, r + 1, false, rng() < .7 ? 1 : -1);
      if (rng() < .34) garer(c + .5, r + 3, false, rng() < .7 ? -1 : 1);
    });
  }
  for (const r of [38, 46, 54, 62]) { rangee(7, 53, r); rangee(59, 105, r); }
  for (let r = front + 6; r + 7 <= 38; r += 8) rangee(X(60, 46), X(60, 46) + 46, r);
  for (let i = 0; i < 3; i++) garer(sta[0] + 13 + alea(0, 8), unDe([61.5, 65.5]), true, rng() < .5 ? 1 : -1);   // aux pompes
  // la bande d'herbe le long de la route, mâts, arbres ; au sud, un talus
  for (const [i, c] of [entrees[0] - 3, entrees[1] + 6].entries()) { poser(c, RUE - 2, MOBILIER); plan.mats.push({ c, r: RUE - 2, texte: i ? 'SAVE BIG!' : 'MEGA MART' }); }
  for (let c = 6; c < cols - 6; c += 5) if (lire(c, RUE - 2) === HERBE && lire(c + 1, RUE - 2) === HERBE && lire(c - 1, RUE - 2) === HERBE && rng() < .5) arbre(c, RUE - 2);
  for (let r = RUE + 7; r < rows - MARGE; r += 2) for (let c = 5; c < cols - 5; c += 4) if (rng() < .4) arbre(c + alea(0, 2), r);
  for (let c = 8; c < cols - 8; c += 14) L.lamps.push({ x: (c + .5) * T, y: (RUE + 5.5) * T });
  for (const c of [30, 52, 74]) if (rng() < .75) garer(c + alea(-6, 6), RUE + (rng() < .5 ? 1.5 : 4.5), true, rng() < .5 ? 1 : -1);
  L.etiquette('FIRE LANE', porte + 2, y1 + 4.5, 0);

  // ---------- le départ : le pick-up en panne sèche ----------
  const px = depGauche ? 14 : cols - 14, pickup = voiture(px, RUE + 3.5, true, depGauche ? 1 : -1, COULEUR_PICKUP, false);
  const sortie = conteneur('pickup', px, RUE + 3.5); sortie.butin = [];
  const depart = [(px + (depGauche ? 3 : -3)) * T, (RUE + 2) * T];
  for (let i = 0, t = 0; i < 3 && t < 90; t++) {     // trois survivants morts
    const c = alea(8, cols - 9), r = alea(front + 3, RUE - 3); if (![ROUTE, HERBE, TROTTOIR].includes(lire(c, r))) continue;
    conteneur('cadavre', c + .5, r + .5); i++;
  }
  if (rng() < .8) unDe(conteneurs.filter(o => o.sorte === 'voiture' || o.sorte === 'rayon')).butin.push({ k: 'montre', n: 1 });

  // ---------- peuplement ----------
  const coureurs = .1 + .04 * quartier;
  // un groupe de n zombies dans la boîte (cases, bornes exclues), jamais à moins de 16 cases du départ
  function bande([c0, r0, c1, r1], n, coureur = false) {
    for (let t = 0; t < 40; t++) {
      const c = c0 + rng() * (c1 - c0), r = r0 + rng() * (r1 - r0); let mis = 0;
      if (Math.hypot(c * T - depart[0], r * T - depart[1]) < 16 * T) continue;
      for (let i = 0; i < n; i++) {
        const a = c + (i ? (rng() - .5) * 2.4 : 0), b = r + (i ? (rng() - .5) * 2.4 : 0), k = lire(Math.floor(a), Math.floor(b));
        if (![ROUTE, HERBE, TROTTOIR, CARRELAGE].includes(k)) continue;
        zombies.push({ x: a * T, y: b * T, type: (coureur && !mis) || rng() < coureurs ? 'runner' : 'zombie', ang: rng() * Math.PI * 2 }); mis++;
      }
      if (mis) return;
    }
  }
  const taille = () => (rng() < .55 ? 1 : rng() < .7 ? 2 : 3);
  for (let i = 0; i < 8 + Math.min(3, quartier - 1); i++) bande([6, 36, cols - 6, RUE - 3], taille());
  for (let i = 0; i < 2; i++) bande([X(51, 57), front, X(51, 57) + 57, 37], taille());
  for (let i = 0; i < 5; i++) bande([x0 + 1, y0 + 8, x1 - 1, y1 - 1], taille());
  bande(res, 2); bande([gen - 7, 4, gen + 9, 7], 2);
  bande([arm.c, front, arm.c + arm.l, front + 4], 4, true);   // le gun shop, mieux gardé que celui des suburbs
  bande([sta[0], 58, sta[2], RUE - 3], 2);

  // ---------- retournement le long de la diagonale ----------
  const route = [[1, RUE + 3], [cols - 1, RUE + 3]], nomRue = 'TURNPIKE STREET';
  L.etiquette(nomRue, entrees[0] + 25, RUE + 2.02, 0);
  const map = {
    id: 'stripmall', name: 'Strip mall', nom: 'LE STRIP MALL', mode: 'roguelite', seed, cols, rows, tile: T, spawnMode: 'roam', fieldMax: 75, avantNuit: AVANT_NUIT_MALL,
    start: depart, spawns: [], barrels, grid, bid: L.bid, bHgt: L.bHgt, bNat: L.bNat, buildings, trees: L.trees, lamps: L.lamps, cars, carAt: L.carAt, labels: L.labels,
    streetSegs: [], centerLines: [route.map(p => p.slice())], roads: [{ cls: 3, pts: route, demi: 2, demiT: 3, nom: nomRue }], marques, dalles: true,
    blocs: [], zombies, conteneurs, objectif: { x: groupe.x, y: groupe.y }, essence: { x: essence.x, y: essence.y }, sortie: { x: sortie.x, y: sortie.y }, pickup, barrage,
    magasin: [x0, y0, x1, y1], rideau: rideau.map(([c, r]) => L.idx(c, r)), plan,
  };
  return retourne ? retourner(map) : map;
}

// Échange colonnes et rangées : la carte vue dans un miroir posé sur sa diagonale. Les façades sud deviennent des façades est.
function retourner(m) {
  const { cols, rows } = m, k = i => (i % cols) * rows + Math.floor(i / cols);
  const table = (src, Type) => { const o = new Type(src.length); for (let i = 0; i < src.length; i++) o[k(i)] = src[i]; return o; };
  const point = o => { [o.x, o.y] = [o.y, o.x]; if (o.ang !== undefined) o.ang = Math.PI / 2 - o.ang; };
  const paire = p => p.reverse();
  Object.assign(m, { cols: rows, rows: cols, grid: table(m.grid, Uint8Array), bid: table(m.bid, Uint16Array), carAt: table(m.carAt, Uint16Array) });
  for (const l of [m.trees, m.lamps, m.cars, m.zombies, m.conteneurs, m.labels, m.marques, [m.objectif, m.essence, m.sortie]]) l.forEach(point);
  for (const q of m.labels) [q.tx, q.ty] = [q.ty, q.tx];
  for (const q of m.marques) [q.ux, q.uy] = [q.uy, q.ux];
  for (const v of m.cars) v.cells = v.cells.map(k);
  for (const b of m.buildings) { const [[c0, r0], , [c1, r1]] = b.pts; b.pts = [[r0, c0], [r1, c0], [r1, c1], [r0, c1]]; if (b.face) b.face = 'E'; }
  m.barrels.forEach(paire); m.start = [m.start[1], m.start[0]]; m.rideau = m.rideau.map(k);
  for (const l of m.centerLines) l.forEach(paire); for (const r of m.roads) r.pts.forEach(paire);
  const [c0, r0, c1, r1] = m.magasin; m.magasin = [r0, c0, r1, c1];
  return m;
}
