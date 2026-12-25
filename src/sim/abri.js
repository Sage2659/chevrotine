// L'abri entre deux quartiers (docs/game-design/chevrotine-roguelite.md, section 11) : une station-service barricadée, où
// rien n'attaque. L'armurier et le marchand (boutiques.js) y prennent les dollars, le feu soigne une fois, et on repart. Pur.
//   buildAbri() → carte au format des suburbs (city.js), en plus : abri true, feu { x, y }, armurier et marchand { x, y, ang }, enclos
//     [c0, r0, c1, r1] (cases, bornes exclues) ; ses conteneurs : etabli, feu, pickup, marchand
//   aReparer(state) → [{ id, usure, max, cassee, cout }], devis(state, r) → { coups, prix }, reparer(state, id)
//   invite(state, c) → { texte, ok } : ce que propose un poste de l'abri ; servir(state, c) : le geste fini
//   emporter(state) → sac ; reprendre(state, sac) : ce que le héros garde en changeant de carte (tout sauf la carte)
import { TILE_VILLE } from './city.js';
import { WEAPONS } from './config.js';
import { USURE } from './rogue.js';
import { usureMax } from './ameliorations.js';
import { garnir } from './boutiques.js';
import { suivre } from './base.js';
import { emporterProgres, reprendreProgres } from './progres.js';
import { rendreCouteau } from './inventaire.js';
import { REANIME_PV, duRogue } from './coop.js';

export const QUARTIERS = 5;                          // cartes d'une partie ; un abri entre deux
export const HEURE_ABRI = 20.2;                      // on y arrive au crépuscule, on en repart à l'aube
export const FEU_SOIN = 40, FEU_S = 3;
export const BOUTIQUES = { etabli: 'Voir l’armurier', marchand: 'Voir le marchand' };   // postes qui ouvrent un commerce : state.rogue.boutique
// Prix d'un coup rendu à l'arme ($) ; une arme cassée coûte CASSEE fois plus, et il faut en payer au moins MIN_CASSEE.
export const PRIX = { bat: 1, pied: 1, barre: 1, hache: 1.5, katana: 2 }, CASSEE = 1.5, MIN_CASSEE = 10;

const T = TILE_VILLE;
const ROUTE = 2, PAVE = 3, HERBE = 4, MUR = 6, TROTTOIR = 7, VOITURE = 8, BOIS = 9, OBSTACLE = 10, HAIE = 11;   // arena.js ; 10 : arbre, ou meuble dessiné par render/abri.js

export function buildAbri() {
  const cols = 38, rows = 38, X0 = 14, Y0 = 13, X1 = 24, Y1 = 23;   // enclos : 10 × 10 cases, 20 m de côté
  const grid = new Uint8Array(cols * rows).fill(HERBE), carAt = new Uint16Array(cols * rows), bid = new Uint16Array(cols * rows);
  const poser = (c, r, t) => { grid[r * cols + c] = t; }, remplir = (c0, r0, w, h, t) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) poser(c, r, t); };
  const trees = [], cars = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const d = Math.min(c, r, cols - 1 - c, rows - 1 - r); if (!d) poser(c, r, MUR); else if (d < 5) poser(c, r, BOIS); }
  // la route, au sud, et l'allée jusqu'au portail
  remplir(0, 26, cols, 6, TROTTOIR); remplir(0, 27, cols, 4, ROUTE); remplir(20, 24, 3, 2, PAVE);
  // l'enclos : terre battue, entouré de cases pleines (la palissade)
  remplir(X0 - 1, Y0 - 1, X1 - X0 + 2, Y1 - Y0 + 2, OBSTACLE); remplir(X0, Y0, X1 - X0, Y1 - Y0, 0);
  // la station : elle ferme le nord
  const buildings = [{ id: 1, h: 4.5, nat: 3, pts: [[X0 - 1, 9], [X1 + 1, 9], [X1 + 1, Y0], [X0 - 1, Y0]] }];
  for (let r = 9; r < Y0; r++) for (let c = X0 - 1; c < X1 + 1; c++) { poser(c, r, 1); bid[r * cols + c] = 1; }
  // arbres tout autour, jamais devant la palissade du bas (ils cacheraient l'enclos)
  let g = 5; const alea = () => { g = (Math.imul(g, 1103515245) + 12345) >>> 0; return (g >>> 8 & 65535) / 65536; };
  for (let r = 2; r < rows - 2; r += 3) for (let c = 2; c < cols - 2; c += 3) {
    if (r > 23 && r < 33 || c > 9 && c < 28 && r > 6 && r < 34 || alea() > .72) continue;
    poser(c, r, OBSTACLE); trees.push({ x: (c + .3 + alea() * .4) * T, y: (r + .3 + alea() * .4) * T, s: .85 + alea() * .45, v: Math.floor(alea() * 3) });
  }
  for (let c = 9; c < X0 - 1; c++) poser(c, 24, HAIE);
  // voitures : le pick-up dans l'enclos, devant le portail ; une épave au bord de la route
  const voiture = (cx, cy, ang, color, cells) => {
    for (const [c, r] of cells) { poser(c, r, VOITURE); carAt[r * cols + c] = cars.length + 1; }
    cars.push({ x: cx * T, y: cy * T, ang, L: 2.2 * T, Wd: .9 * T, color, hp: 260, cells: cells.map(([c, r]) => r * cols + c) });
  };
  voiture(21.5, 21, Math.PI / 2, '#b83a32', [[21, 20], [21, 21]]);
  voiture(11, 26.5, 0, '#8c8f94', [[10, 26], [11, 26]]);
  // l'établi, l'armurier derrière ; le feu ; le canapé et les caisses
  remplir(X0, 15, 2, 4, OBSTACLE); poser(19, 17, OBSTACLE); poser(17, Y0, OBSTACLE); poser(18, Y0, OBSTACLE); remplir(X1 - 1, 14, 1, 4, OBSTACLE);
  remplir(21, Y0, 2, 3, OBSTACLE);                   // le marchand et son comptoir
  const poste = (id, sorte, nom, duree, x, y, plus = {}) => ({ id, sorte, nom, duree, x: x * T, y: y * T, bruit: 0, alarme: 0, butin: [], ...plus });
  const conteneurs = [
    poste(0, 'etabli', 'l’établi', 0, 15.85, 17), poste(1, 'feu', 'le feu de camp', FEU_S, 19.5, 17.5), poste(2, 'pickup', 'le pick-up', 1.5, 21.5, 21, { voiture: 0 }),
    poste(3, 'marchand', 'le marchand', 0, 22, 15.8),
  ];
  return {
    id: 'abri', name: 'Abri', nom: 'L’ABRI', mode: 'roguelite', abri: true, seed: 0, cols, rows, tile: T, spawnMode: 'roam', fieldMax: 40,
    start: [20 * T, 19.6 * T], spawns: [], barrels: [],
    grid, bid, bHgt: [0, 4.5], bNat: [0, 3], buildings, trees, lamps: [{ x: 27.5 * T, y: 25.6 * T }], cars, carAt, labels: [], streetSegs: [], centerLines: [],
    roads: [{ cls: 3, pts: [[0, 29], [cols, 29]], demi: 2, demiT: 3, nom: 'Route 9' }],
    blocs: [], zombies: [], conteneurs, objectif: null, sortie: { x: 21.5 * T, y: 21 * T }, pickup: 0, barrage: [],
    feu: { x: 19.5 * T, y: 17.5 * T }, armurier: { x: 14.45 * T, y: 17 * T, ang: 0 }, marchand: { x: 21.9 * T, y: 14.3 * T, ang: Math.PI / 2 }, enclos: [X0, Y0, X1, Y1],
  };
}

// ---------- réparer ----------
export const prixCoup = r => PRIX[r.id] * (r.cassee ? CASSEE : 1);
export function aReparer(state) {
  const out = [];
  for (const id in USURE) {
    const a = state.arsenal[id], max = usureMax(id, a), usure = a.cassee ? 0 : a.usure;
    if (usure === undefined || !(a.cassee || a.unlocked) || usure >= max) continue;
    const r = { id, usure, max, cassee: !!a.cassee, cout: 0 }; r.cout = Math.ceil((max - usure) * prixCoup(r)); out.push(r);
  }
  return out;
}
// Ce que les dollars du héros permettent de rendre à l'arme : coups et prix ; coups 0 : pas assez.
export function devis(state, r) {
  const d = state.player.dollars || 0;
  if (d >= r.cout) return { coups: r.max - r.usure, prix: r.cout };
  const coups = Math.floor(d / prixCoup(r));
  return coups < (r.cassee ? MIN_CASSEE : 1) ? { coups: 0, prix: 0 } : { coups, prix: Math.ceil(coups * prixCoup(r)) };
}

export function invite(state, c) {
  const p = state.player;
  if (BOUTIQUES[c.sorte]) return { texte: BOUTIQUES[c.sorte], ok: true };
  if (c.sorte === 'pickup') return { texte: 'Repartir avec le pick-up', ok: true };
  return p.hp < 100 ? { texte: `Se reposer au feu · +${FEU_SOIN} santé`, ok: true } : { texte: 'Santé pleine', ok: false };
}

// Le feu, une fois le geste fini.
export function servir(state, c) {
  const p = state.player; c.fouille = true; for (const q of state.joueurs) q.hp = Math.min(100, q.hp + FEU_SOIN);   // à deux, chacun s'y réchauffe
  state.events.push({ type: 'pickup', x: p.x, y: p.y, textes: [`+${FEU_SOIN} santé`] });
}

// Rend à l'arme ce que les dollars permettent, et les encaisse. false : rien à faire ou pas assez.
export function reparer(state, id) {
  const r = aReparer(state).find(x => x.id === id); if (!r) return false;
  const { coups, prix } = devis(state, r), a = state.arsenal[id]; if (!coups) return false;
  state.player.dollars -= prix; a.usure = r.usure + coups;
  if (r.cassee) { a.cassee = a.horsJeu = false; a.unlocked = true; a.ammo = Infinity; a.mag = 0; }   // sa place est restée libre : une autre l'aurait effacée (inventaire.js)
  return true;
}

// ---------- d'une carte à l'autre ----------
const ARME = ['unlocked', 'horsJeu', 'ammo', 'mag', 'usure', 'cassee', 'plus'];
// Ce que chacun a sur lui ; tombé, l'autre l'a tiré jusque-là : il se relève à la carte suivante.
function portrait(state, p) {
  const r = state.rogue, arsenal = {}; for (const id in p.arsenal) { arsenal[id] = {}; for (const k of ARME) arsenal[id][k] = p.arsenal[id][k]; }
  return { arsenal, arme: p.weapon, hp: p.aTerre ? 100 * REANIME_PV : p.hp, soins: { ...p.soins }, grenades: p.grenades, lampe: p.lampe && !(duRogue(state, p, 'lampeAuto') && !r.nuit), laser: p.laser.niveau };
}
export function emporter(state) {
  const p = state.player, r = state.rogue, suite = !!r.passage && r.passage.morceau !== undefined;   // le morceau d'à côté : la même carte, la même horloge
  return {
    quartier: r.quartier + (r.abri ? 1 : 0), rang: suite ? r.rang + 1 : 1, t: suite ? r.t : 0, pris: suite ? r.pris : [], chien: r.chien, ...portrait(state, p), dollars: p.dollars, j2: state.joueurs.length > 1 ? portrait(state, state.joueurs[1]) : null,
    montre: r.montre, executions: r.executions || 0, tues: state.kills, duree: r.duree + (suite ? 0 : r.t), sac: { ...p.sac }, base: r.base, progres: emporterProgres(state), speciaux: r.speciaux, bilan: r.bilan,
  };
}
// Le héros en cours reprend ce qu'il avait (à deux, le héros 2 après son arrivée : restart.js).
export function rhabiller(state, s) {
  for (const id in s.arsenal) Object.assign(state.arsenal[id], s.arsenal[id]); if (!state.arsenal.couteau.unlocked) rendreCouteau(state);   // lancé et laissé derrière lui : il en a un autre
  Object.assign(state.player, { weapon: s.arme, hp: s.hp, soins: { ...s.soins }, grenades: s.grenades, lampe: s.lampe }); state.laser.niveau = s.laser || 0;
}
export function reprendre(state, s) {
  const p = state.player, r = state.rogue; rhabiller(state, s); p.dollars = s.dollars;
  Object.assign(r, { quartier: s.quartier, montre: s.montre, executions: s.executions, duree: s.duree });
  if (s.t) r.t = s.t; if (s.pris && s.pris.length) r.pris = [...s.pris, ...r.pris];
  if (s.sac) Object.assign(p.sac, s.sac); if (s.base) suivre(state, s.base); r.rapporte = s.rapporte || null;
  reprendreProgres(state, s.progres); if (s.speciaux) r.speciaux = [...s.speciaux]; if (r.abri) r.bilan = s.bilan || null;
  state.kills = s.tues;
  if (r.abri) garnir(state);
}
