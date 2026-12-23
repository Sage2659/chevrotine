// Les triple-deckers : troisième carte du mode roguelite, un quartier résidentiel dense (docs/game-design/chevrotine-roguelite.md,
// section 9). Pur : ni DOM ni Math.random ; la même graine redonne la même carte.
//
// Trois colonnes de quatre blocs. Des maisons de bois à trois étages, porches empilés sur la rue ; des immeubles de brique dont
// l'escalier de secours mène au toit ; des ruelles derrière, un terrain de basket grillagé. Le jour, pas un zombie : une bande de
// pillards armés (pillards.js) tient le quartier. Leur camp, à l'autre bout de la carte, garde l'essence : il faut la voler et
// revenir au pick-up. On entre par les barricades de la rue ou, plus discrètement, par la ruelle et sa palissade percée. La nuit, la
// horde attaque le camp.
//
// Même repère que stripmall.js : façades au sud, une carte sur deux retournée le long de sa diagonale. Champs en plus :
//   camp        [c0, r0, c1, r1] : le camp (cases, bornes exclues)
//   ralliement  { x, y } [u] : la rue du camp, où va la horde de la nuit
//   toits       [{ id (1…), z [u], rect [c0, r0, c1, r1], blocs [[c, r]] (climatiseurs : on n'y marche pas), echelles [{ pied, haut }] [u] }]
//   toitDe      par case : id du toit praticable, + 128 sur un climatiseur ; 0 ailleurs (couvert.js)
//   zombies     les pillards : { type 'pillard', arme, ronde [[x, y], [x, y]] ou null, toit (id, 0 au sol) }
import { T, SOL, ROUTE, PAVE, HERBE, MUR, TROTTOIR, BOIS, HAIE, MOBILIER, SAC, GRILLAGE, PALISSADE, COULEURS, COULEUR_PICKUP, graine, chantier, retourner } from './chantier.js';
import { COMMERCE_PIECES, createBatisseur, habiter } from './interieurs.js';
import { createEspeces } from './especes.js';

const MARGE = 3, BLOC_L = 26, BANDE = 19, COLONNES = [3, 35, 67], AVENUES = [29, 61], RANGS = 4;
export const COLS = 96, ROWS = 82, AVANT_NUIT_TRIPLE = 480;   // 8 min
const NIVEAUX = 120;                                 // lignes gardées sous la carte pour les étages (interieurs.js)
export const H_BOIS = 8.4, H_BRIQUE = 10, Z_TOIT = 132;         // mètres (hauteurMur, buildingMesh.js) ; dessus du toit de brique [u]
export const LOIN_DEPART = 24;                       // cases : aucun pillard plus près du départ
// Rangées d'un bloc, depuis son bord nord : ruelle 0-1, arrière-cour 2-3, bâtiments 4-10, porches 11, pelouse 12, trottoir 13, chaussée 14-17, trottoir 18.
const COUR = 2, BATI = 4, PROF = 7, PORCHE = 11, PELOUSE = 12, QUAI = 13, RUE = 14, QUAI2 = 18;
export const BARDAGES = ['#d9cda8', '#b9c4bd', '#c7b299', '#9fb0b8', '#d8d5cb', '#b7bf9a', '#c9a58c', '#a8a2ad'];
const TOITS_BOIS = ['#4a4c52', '#54504c', '#3f444b', '#5a5450'], BRIQUES = ['#8e4a3a', '#7d3f33', '#9a5744', '#86503f'];
// Commerces au pied des immeubles : enseigne, couleurs
export const ENSEIGNES = {
  centre: { nom: 'COMMUNITY CENTER', bandeau: '#2c4a63', encre: '#f3ead2' },
  superette: { nom: 'CORNER MARKET', bandeau: '#2f6b47', encre: '#fff4d8' },
  alcool: { nom: 'LIQUORS', bandeau: '#7a2230', encre: '#ffe2a8' },
};
const NOMS = ['ASHMONT STREET', 'SAVIN HILL AVENUE', 'ADAMS STREET', 'BOWDOIN STREET', 'DORCHESTER AVENUE', 'GENEVA AVENUE'];

// Remplit map.toitDe d'après map.toits (après le retournement).
export function poserToits(map) {
  map.toitDe = new Uint8Array(map.cols * map.rows);
  for (const t of map.toits) {
    const [c0, r0, c1, r1] = t.rect;
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) map.toitDe[r * map.cols + c] = t.id;
    for (const [c, r] of t.blocs) map.toitDe[r * map.cols + c] |= 128;
  }
  return map;
}

export function buildTripledeckers(seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 3) {
  const rng = graine(seed), cols = COLS, rows = ROWS, L = chantier(rng, cols, rows + NIVEAUX, measureText);
  const { grid, lire, poser, remplir, alea, unDe, arbre, batiment, voiture, conteneur, cars, conteneurs, buildings, lamps } = L;
  const retourne = rng() < .5, depGauche = rng() < .5;
  const zombies = [], barrels = [], marques = [], toits = [];
  const plan = { retourne, porches: [], immeubles: [], sacs: [], grilles: [], palissades: [], clims: [], poubelles: [], tentes: [], brasero: null, terrain: null, police: [], pelouses: [], tireurs: [] };
  const Y = k => MARGE + k * BANDE;
  const melanger = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const sac = (c, r) => { poser(c, r, SAC); plan.sacs.push([c, r]); };
  const grille = (c, r) => { poser(c, r, GRILLAGE); plan.grilles.push([c, r]); };
  const palissade = (c, r) => { if (![HERBE, ROUTE, PAVE].includes(lire(c, r))) return; poser(c, r, PALISSADE); plan.palissades.push([c, r]); };

  // ---------- sols, rues ----------
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = Math.min(c, r, cols - 1 - c, rows - 1 - r);
    if (d < MARGE) poser(c, r, !d ? MUR : d === MARGE - 1 ? HAIE : BOIS);
  }
  for (let r = 1; r < rows - 1; r += 3) for (let c = 1; c < cols - 1; c += 3) if (lire(c, r) === BOIS && rng() < .6) arbre(c, r);
  const barrage = [];
  for (const a of AVENUES) { remplir(a, 1, 6, rows - 2, TROTTOIR); }
  for (let k = 0; k < RANGS; k++) remplir(1, Y(k) + QUAI, cols - 2, 6, TROTTOIR);
  for (const a of AVENUES) remplir(a + 1, 1, 4, rows - 2, ROUTE);
  for (let k = 0; k < RANGS; k++) remplir(1, Y(k) + RUE, cols - 2, 4, ROUTE);
  for (const bx of COLONNES) for (let k = 0; k < RANGS; k++) remplir(bx, Y(k), BLOC_L, 2, PAVE);   // ruelles
  const bout = (cx, cy, h) => barrage.push(voiture(cx, cy, h, rng() < .5 ? 1 : -1, unDe(COULEURS), false));
  for (let k = 0; k < RANGS; k++) for (const c of [2, cols - 3]) {   // les rues sont coupées au bord de la carte
    poser(c, Y(k) + QUAI, MUR); poser(c, Y(k) + QUAI2, MUR); bout(c + .5, Y(k) + RUE + 1, false); bout(c + .5, Y(k) + RUE + 3, false);
  }
  for (const a of AVENUES) for (const r of [2, rows - 3]) { poser(a, r, MUR); poser(a + 5, r, MUR); bout(a + 2, r + .5, true); bout(a + 4, r + .5, true); }
  // passages piétons aux carrefours
  for (const a of AVENUES) for (let k = 0; k < RANGS; k++) {
    const y = Y(k) + RUE + 2;
    for (const s of [-1, 1]) {
      marques.push({ x: a + 3, y: y + s * 2.9, ux: 0, uy: 1, l: .55, w: 1.95, raies: true });
      marques.push({ x: a + 3 + s * 2.9, y, ux: 1, uy: 0, l: .55, w: 1.95, raies: true });
    }
  }

  // ---------- qui est où ----------
  const kDep = alea(0, RANGS - 1), cDep = depGauche ? 0 : 2, cCamp = 2 - cDep, kCamp = unDe([0, 1, 2, 3].filter(k => Math.abs(k - kDep) >= 2));
  const libres = melanger([0, 1, 2].flatMap(c => [0, 1, 2, 3].map(k => [c, k])).filter(([c, k]) => !(c === cDep && k === kDep) && !(c === cCamp && k === kCamp)));
  const estCamp = (c, k) => c === cCamp && k === kCamp;
  const [cBasket, kBasket] = libres.find(([c]) => c === 1) || libres[0];
  const commerces = melanger(Object.keys(ENSEIGNES)), lieux = libres.filter(([c, k]) => !(c === cBasket && k === kBasket)).slice(0, commerces.length);

  // On entre dans les commerces et dans une partie des maisons, celles dont les porches sont tombés.
  const B = createBatisseur(L, rng, quartier, { etages: [rows, rows + NIVEAUX] });
  function boutique(c, r, w, sorte) {
    const e = ENSEIGNES[sorte]; remplir(c, r + PROF, w, 2, TROTTOIR);
    B.batir({ type: 'boutique', c0: c, r0: r, w, h: PROF, face: 'S', genres: COMMERCE_PIECES[sorte], enseigne: [e.nom, e.bandeau], couleur: unDe(BRIQUES) }).lieu = sorte;
  }
  function logis(c, r, w) {
    remplir(c, r + PROF, w, 1, HERBE); const m = B.batir({ type: 'pavillon', c0: c, r0: r, w, h: PROF, face: 'S', haut: rng() < .7 ? 3 : 1, genres: rng() < .5 ? ['salon', 'cuisine'] : rng() < .5 ? ['refuge', 'cuisine'] : ['chambre', 'bains'], couleur: unDe(BARDAGES) });
    remplir(m.portes[0][0], r + PROF, 1, 2, TROTTOIR); plan.pelouses.push([c, r + PROF + 1, w]);
  }
  // Immeuble de brique : toit plat praticable si l'escalier de secours est posé.
  function immeuble(c, r, w, sorte, monte) {
    const id = batiment(c, r, w, PROF, H_BRIQUE, 6), mur = unDe(BRIQUES);
    Object.assign(buildings[id - 1], { mur, toit: '#5c5a57', face: 'S', vitrine: !!sorte });
    const im = { c, r, l: w, sorte: sorte || null, echelle: -1, mur }; plan.immeubles.push(im);
    remplir(c, r + PROF, w, 2, TROTTOIR);
    if (sorte) conteneur(sorte, c + w / 2 - 1, r + PROF + .45, { lieu: sorte });
    else if (rng() < .6) conteneur('appart', c + w / 2 - 1, r + PROF + .45);
    if (!monte) return null;
    const t = { id: toits.length + 1, z: Z_TOIT, rect: [c, r, c + w, r + PROF], blocs: [], echelles: [] };
    toits.push(t);
    const e = c + w - 2, bas = [(e + .5) * T, (r + PROF + .45) * T], haut = [(e + .5) * T, (r + PROF - .55) * T];
    im.echelle = e; t.echelles.push({ pied: bas, haut });
    const q = { toit: 0, vers: haut.slice(), versToit: t.id }, p = { toit: t.id, z: Z_TOIT, vers: bas.slice(), versToit: 0 };
    conteneur('echelle', bas[0] / T, bas[1] / T, q); conteneur('echelle', haut[0] / T, haut[1] / T, p);
    for (const [a, b] of [[c + 1 + alea(0, 2), r + 1], [c + w - 3, r + 2]]) { t.blocs.push([a, b]); plan.clims.push([a, b]); }
    if (rng() < .75) { const x = conteneur('caisse', c + 1.6, r + PROF - 2.4); x.toit = t.id; x.z = Z_TOIT; x.butin.push({ k: 'cartouches', n: alea(2, 4) }); }
    return t;
  }
  // Maison de bois : pignon et porches empilés au sud, arrière-cour fermée par une palissade percée.
  function maison(c, r, w, portes) {
    const id = batiment(c, r, w, PROF, H_BOIS, 5), mur = unDe(BARDAGES);
    Object.assign(buildings[id - 1], { mur, toit: unDe(TOITS_BOIS), face: 'S' });
    remplir(c, r + PROF, w, 1, MOBILIER); plan.porches.push({ c, r: r + PROF, l: w, mur, v: alea(0, 2) });
    if (portes) conteneur('appart', c + w / 2, r + PROF + 1.3);
    const trou = alea(0, w - 2);
    if (rng() < .75) for (let i = 0; i < w; i++) if (i !== trou && i !== trou + 1) palissade(c + i, r - 2);
    if (rng() < .35) arbre(c + alea(0, w - 1), r - 1);
    else if (rng() < .5) conteneur(unDe(['caisse', 'garage', 'caisse']), c + 1 + rng() * (w - 2), r - .5);
    plan.pelouses.push([c, r + PROF + 1, w]);
  }
  function blocHabite(ci, k, sorte) {
    const bx = COLONNES[ci], r = Y(k) + BATI, fin = bx + BLOC_L; let c = bx, portes = 2, place = sorte ? alea(0, 1) : -1, n = 0;
    const brique = sorte ? 1 : rng() < .45 ? alea(1, 2) : -1;
    while (fin - c >= 5) {
      if (n === place || n === brique && fin - c >= 8) { const w = sorte ? 10 : 8; if (fin - c < w) break; if (n === place && sorte) boutique(c, r, w, sorte); else immeuble(c, r, w, n === place ? sorte : null, n === place ? rng() < .5 : true); c += w + 1; if (n === place) place = -1; n++; continue; }
      if (sorte && place >= 0 && fin - c < 5 + 11) { place = n; continue; }
      if (rng() < .32) logis(c, r, 5); else maison(c, r, 5, portes-- > 0 || rng() < .3); c += 5 + (rng() < .7 || fin - c < 11 ? 1 : 2); n++;
    }
    if (fin - c >= 3 && rng() < .8) arbre(fin - 1 - alea(0, 1), r + alea(1, 6));
    for (let i = 0; i < 2; i++) { const a = bx + 1 + i * 12 + alea(0, 9), b = Y(k) + (i ? 1 : 0); if (rng() < .5 && lire(a, b) === PAVE && lire(a + 1, b) === PAVE) { poser(a, b, MOBILIER); poser(a + 1, b, MOBILIER); plan.poubelles.push([a, b, true]); conteneur('benne', a + 1, b + (i ? -.3 : 1.3)); } }
  }

  // ---------- terrain de basket ----------
  { const bx = COLONNES[cBasket], y = Y(kBasket), c0 = bx + 3, c1 = bx + 22, r0 = y + 2, r1 = y + 12;
    remplir(bx, y + 2, BLOC_L, 11, HERBE); remplir(c0, r0, c1 - c0 + 1, r1 - r0 + 1, ROUTE);
    const p1 = c0 + alea(2, 6), p2 = c0 + alea(10, 15), po = r0 + alea(3, 6);
    for (let c = c0; c <= c1; c++) { if (c !== p1 && c !== p1 + 1) grille(c, r1); if (c !== p2 && c !== p2 + 1) grille(c, r0); }
    for (let r = r0 + 1; r < r1; r++) { grille(c0, r); if (r !== po && r !== po + 1) grille(c1, r); }
    plan.terrain = [c0, r0, c1 + 1, r1 + 1];
    { const x0 = c0 + 1.6, x1 = c1 - .6, y0 = r0 + 1.4, y1 = r1 - .4, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, trait = (x, y, h, l) => marques.push({ x, y, ux: h ? 1 : 0, uy: h ? 0 : 1, l, w: .06, raies: false });
      trait(mx, y0, true, (x1 - x0) / 2); trait(mx, y1, true, (x1 - x0) / 2); for (const x of [x0, mx, x1]) trait(x, my, false, (y1 - y0) / 2);
      for (const s of [-1, 1]) { const x = s < 0 ? x0 : x1; for (const y of [my - 1.2, my + 1.2]) trait(x - s * 1.7, y, true, 1.7); trait(x - s * 3.4, my, false, 1.2); } }
    for (const [c, r] of [[bx + 1, y + 4], [bx + 24, y + 9], [bx + 1, y + 10]]) arbre(c, r);
    conteneur('cadavre', c0 + 3 + rng() * 12, r0 + 3 + rng() * 5); conteneur('caisse', c1 - 1, r0 + 1.6);
  }

  // ---------- le camp ----------
  const cx = COLONNES[cCamp], cy = Y(kCamp), camp = [cx, cy, cx + BLOC_L, cy + BANDE];
  const tA = immeuble(cx, cy + BATI, 9, null, true), tB = immeuble(cx + 17, cy + BATI, 9, null, true);
  remplir(cx + 9, cy + COUR, 8, 11, PAVE);
  const breche = cx + 9 + alea(1, 5);                // la palissade de la ruelle est percée : l'entrée discrète
  for (let c = cx; c < cx + BLOC_L; c++) if (c !== breche && c !== breche + 1) palissade(c, cy + COUR);
  for (const c of [cx, cx + BLOC_L - 1]) for (let r = cy + PORCHE; r <= cy + QUAI2; r++) if (r !== cy + RUE + 1 && r !== cy + RUE + 2) sac(c, r);   // deux barricades, un passage au milieu
  if (kCamp < RANGS - 1) { const p = cx + alea(3, 20); for (let c = cx; c < cx + BLOC_L; c++) if (c !== p && c !== p + 1) palissade(c, cy + BANDE); }
  for (const [c, r, n, v] of [[cx + 10, cy + 11, 2, false], [cx + 14, cy + 9, 2, false], [cx + 7, cy + RUE, 3, false], [cx + 17, cy + RUE + 3, 3, false]]) for (let i = 0; i < n; i++) sac(v ? c : c + i, v ? r + i : r);
  const bidon = conteneur('jerrican', cx + 15.2, cy + 5.2);
  plan.bidons = [cx + 15.2, cy + 5.2]; plan.brasero = [cx + 12.5, cy + 8]; poser(cx + 12, cy + 7, SAC); plan.tentes.push([cx + 10, cy + 5]);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) poser(cx + 10 + i, cy + 4 + j, MOBILIER);
  conteneur('munitions', cx + 11, cy + 6.5); conteneur('munitions', cx + 5.5, cy + 12.2); conteneur('caisse', cx + 20, cy + 12.3);
  for (const [c, r] of [[cx + 16.4, cy + 6.4], [cx + 16.4, cy + 7.1], [cx + 1.6, cy + 12.5], [cx + 23.4, cy + 12.4]]) barrels.push([c * T, r * T]);

  // ---------- les autres blocs ----------
  for (let ci = 0; ci < 3; ci++) for (let k = 0; k < RANGS; k++) {
    if (estCamp(ci, k) || (ci === cBasket && k === kBasket)) continue;
    const i = lieux.findIndex(([c, q]) => c === ci && q === k);
    blocHabite(ci, k, i >= 0 ? commerces[i] : null);
  }

  // ---------- le départ ----------
  const yDep = Y(kDep), px = depGauche ? 8 : cols - 8, pickup = voiture(px, yDep + RUE + 3.5, true, depGauche ? 1 : -1, COULEUR_PICKUP, false);
  const sortie = conteneur('pickup', px, yDep + RUE + 3.5); sortie.butin = [];
  const depart = [(px + (depGauche ? 3 : -3)) * T, (yDep + RUE + 2) * T];

  // ---------- barricade du milieu, voitures, police ----------
  const kPoste = unDe([0, 1, 2, 3].filter(k => k !== kBasket)), xPoste = COLONNES[1] + alea(8, 16), yPoste = Y(kPoste);
  for (let r = yPoste + QUAI; r <= yPoste + QUAI2; r++) if (r !== yPoste + RUE + 1 && r !== yPoste + RUE + 2) sac(xPoste, r);
  const patrouille = (x, y, h) => { const n = voiture(x, y, h, rng() < .5 ? 1 : -1, '#e8e8e4', false); if (n < 0) return; cars[n].police = true; plan.police.push(n); conteneur('police', x, y, { voiture: n }); };
  patrouille(AVENUES[cCamp ? 1 : 0] + 3 + (cCamp ? -1 : 1), cy + RUE + 1.5, false);
  patrouille(xPoste + (depGauche ? -3 : 3), yPoste + RUE + 1.5, true);
  const garees = [];
  for (let k = 0; k < RANGS; k++) for (const bx of COLONNES) for (const [y, p] of [[RUE + .5, .42], [RUE + 3.5, .42]]) for (let c = bx + 2; c < bx + BLOC_L - 1; c += 3) {
    if (Math.hypot(c - depart[0] / T, Y(k) + y - depart[1] / T) < 4 || rng() > (estCamp(COLONNES.indexOf(bx), k) ? .12 : p)) continue;
    const n = voiture(c + .5, Y(k) + y, true, y < 16 ? -1 : 1); if (n >= 0) garees.push(n);
  }
  for (const a of AVENUES) for (let r = 6; r < rows - 6; r += 4) {
    const dans = (r - MARGE) % BANDE; if (dans >= QUAI - 2 || rng() > .3) continue;
    voiture(a + (rng() < .5 ? 1.5 : 4.5), r + .5, false, rng() < .5 ? 1 : -1);
  }
  // pelouses : quelques arbres, jamais devant une porte ; lampadaires sur les trottoirs
  for (const [c, r, w] of plan.pelouses) if (rng() < .22 && lire(c, r) === HERBE) arbre(c, r);
  for (let k = 0; k < RANGS; k++) for (let c = 6; c < cols - 6; c += 13) if (lire(c, Y(k) + QUAI2) === TROTTOIR) lamps.push({ x: (c + .5) * T, y: (Y(k) + QUAI2 + .6) * T });
  for (let i = 0, t = 0; i < 3 && t < 90; t++) {     // ceux qui n'ont pas payé le passage
    const c = alea(8, cols - 9), r = alea(8, rows - 9); if (![ROUTE, HERBE, TROTTOIR].includes(lire(c, r))) continue;
    conteneur('cadavre', c + .5, r + .5); i++;
  }
  if (rng() < .8) unDe(conteneurs.filter(o => o.sorte === 'voiture' || o.sorte === 'appart')).butin.push({ k: 'montre', n: 1 });

  // ---------- la bande ----------
  const marche = (c, r) => [ROUTE, HERBE, TROTTOIR, PAVE, SOL].includes(lire(Math.floor(c), Math.floor(r)));
  for (const o of conteneurs) if (o.sorte === 'benne' && !marche(o.x / T, o.y / T)) o.y += (marche(o.x / T, o.y / T + 1.6) ? 1.6 : -1.6) * T;   // palissade contre la benne : on la fouille de l'autre côté
  // les cases libres les plus proches de (c, r)
  function pillard(c, r, ang, arme, plus = {}) {
    let a = c, b = r;
    if (!plus.toit) for (let t = 0; t < 30 && !marche(a, b); t++) { a = c + (rng() - .5) * (2 + t * .2); b = r + (rng() - .5) * (2 + t * .2); }
    if (!plus.toit && !marche(a, b)) return;
    if (Math.hypot(a * T - depart[0], b * T - depart[1]) < LOIN_DEPART * T) return;
    zombies.push({ x: a * T, y: b * T, type: 'pillard', ang, arme, ronde: null, toit: 0, ...plus });
  }
  const S = Math.PI / 2, ouest = Math.PI, dehors = cCamp ? ouest : 0, xIn = cCamp ? cx + 1.6 : cx + BLOC_L - 1.6;   // la barricade qui regarde le quartier
  const ronde = (c0, r0, c1, r1) => ({ ronde: [[c0 * T, r0 * T], [c1 * T, r1 * T]] });
  pillard(xIn, cy + RUE + .5, dehors, 'pistol'); pillard(xIn, cy + QUAI2 + .4, dehors, 'shotgun');
  pillard(cx + 3.5, cy + BATI + PROF - .7, S, 'pistol', { toit: tA.id }); pillard(cx + 22.5, cy + BATI + PROF - .7, S, 'pistol', { toit: tB.id });
  pillard(cx + 13.5, cy + 9.6, -S, 'pistol'); pillard(cx + 14.5, cy + 6.8, S, 'shotgun');
  pillard(cx + 3, cy + QUAI + .5, 0, 'pistol', ronde(cx + 3, cy + QUAI + .5, cx + 22, cy + QUAI + .5));
  pillard(cx + 4, cy + 1, 0, 'pistol', ronde(cx + 2, cy + 1, cx + 24, cy + 1));
  habiter(rng, B.liste, zombies, createEspeces(rng, 'tripledeckers', quartier), depart);   // les pillards tiennent les rues, pas les maisons
  const versDep = depGauche ? ouest : 0, xp = xPoste + (depGauche ? 1.6 : -.6);
  pillard(xp, yPoste + RUE + .4, versDep, 'pistol'); pillard(xp, yPoste + QUAI2 + .4, versDep, 'shotgun'); pillard(xp + (depGauche ? 3 : -3), yPoste + RUE + 2, versDep, 'pistol');
  { const [a, b, c, d] = plan.terrain, m = (a + c) / 2, n = (b + d) / 2; pillard(m - 1, n, 0, 'pistol'); pillard(m + 1, n + .5, ouest, 'pistol'); }
  const rondes = melanger(libres.filter(([c, k]) => !(c === cBasket && k === kBasket) && !(k === kPoste && c === 1)));
  for (let i = 0; i < 2 + Math.min(3, Math.max(0, quartier - 2)); i++) {
    const [c, k] = rondes[i % rondes.length], x = COLONNES[c], y = Y(k) + (rng() < .5 ? QUAI + .5 : QUAI2 + .4), g = rng() < .5;
    const de = x + (g ? 1 : 24), a = x + (g ? 24 : 1);
    pillard(de, y, 0, 'pistol', ronde(de, y, a, y)); if (rng() < .5) pillard(de + (g ? -1 : 1), y + .1, 0, rng() < .3 ? 'shotgun' : 'pistol', ronde(de + (g ? -1 : 1), y, a + (g ? -1 : 1), y));
  }
  const guet = toits.filter(t => t !== tA && t !== tB); if (guet.length) { const t = unDe(guet), [c0, , c1, r1] = t.rect; pillard((c0 + c1) / 2 - 1, r1 - .7, S, 'pistol', { toit: t.id }); }

  // ---------- noms des rues, retournement ----------
  const noms = melanger(NOMS.slice()), roads = [], centerLines = [];
  for (let k = 0; k < RANGS; k++) {
    const pts = [[1, Y(k) + RUE + 2], [cols - 1, Y(k) + RUE + 2]]; roads.push({ cls: 3, pts, demi: 2, demiT: 3, nom: noms[k] }); centerLines.push(pts.map(p => p.slice()));
    L.etiquette(noms[k], COLONNES[1] + 13, Y(k) + RUE + 1.02, 0);
  }
  AVENUES.forEach((a, i) => { const pts = [[a + 3, 1], [a + 3, rows - 1]]; roads.push({ cls: 3, pts, demi: 2, demiT: 3, nom: noms[4 + i] }); centerLines.push(pts.map(p => p.slice())); });
  habiter(rng, B.niveaux, zombies, createEspeces(rng, 'tripledeckers', quartier), depart);
  const lignes = B.lignes(), garder = l => l.slice(0, cols * lignes);
  const map = {
    id: 'tripledeckers', name: 'Triple-deckers', nom: 'LES TRIPLE-DECKERS', mode: 'roguelite', seed, cols, rows: lignes, tile: T, spawnMode: 'roam', fieldMax: 90, avantNuit: AVANT_NUIT_TRIPLE,
    start: depart, spawns: [], barrels, grid: garder(grid), bid: garder(L.bid), bHgt: L.bHgt, bNat: L.bNat, buildings, trees: L.trees, lamps, cars, carAt: garder(L.carAt), labels: L.labels,
    streetSegs: [], centerLines, roads, marques, dalles: true, blocs: [], zombies, conteneurs, interieurs: B.liste, niveaux: B.niveaux, zones: B.zones([0, 0, cols, rows], 'rue', 'LES TRIPLE-DECKERS'),
    objectif: { x: bidon.x, y: bidon.y }, essence: { x: bidon.x, y: bidon.y }, sortie: { x: sortie.x, y: sortie.y }, ralliement: { x: (cx + 13.5) * T, y: (cy + RUE + 1.5) * T }, pickup, barrage, camp, toits, plan,
  };
  return poserToits(retourne ? retourner(map) : map);
}
