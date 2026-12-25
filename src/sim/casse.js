// Ce qui se casse sur les cartes du mode roguelite, en trois paliers. Pur, aléatoire par la graine de la carte.
//   1. petit décor (chaos.js) : un coup suffit ; meubles des bâtiments : ils encaissent, puis cèdent
//   2. vitres, portes, haies, palissades, grillages, sacs de sable
//   3. murs et cloisons des bâtiments où l'on entre, friables : une ou deux décharges de fusil à pompe de près ouvrent un mur, une seule une cloison ; une
//      explosion proche en ouvre jusqu'à BRECHE cases ; hache, masse, pied et corps projetés les entament aussi. Les coins tiennent toujours.
//   state.casse = { par (Map case → { sorte, pv, k, cases, b, ref, c (conteneur) }), decor (Uint8Array : 1, brisé), grille (Map case → rangs du petit décor),
//     journal [{ quoi, k, i, x, y, ux, uy, force, ref, b }] (tout ce qui a cassé, dans l'ordre : render/casse.js), seuils (cases qu'on enjambe : on y va moins vite),
//     embrasures (fenêtres brisées : le mur tient, on voit et on tire au travers, on l'enjambe d'un bouton) }
// Portes : on les ouvre et on les referme (conteneur 'porte' : ouverte, pv). Fermée, seul son battant arrête la marche, pas toute sa case (battantEn) ; celles qu'on a
// défoncées avant nous (battue) sont par terre.
// Au début d'une partie, une partie des portes sont fermées (PORTE) et les fenêtres deviennent des VITRES. map.neuf garde la carte telle qu'elle
// était : initCasse la rétablit à chaque partie. Casser ne fait qu'ouvrir des passages : aucun chemin ne se ferme, aucun butin ne se perd (un meuble
// brisé laisse le sien dans ses débris), les casiers et caisses d'armes ne cèdent pas.
// Zombies : une porte ou une vitre se traverse au prix d'un détour (field.js) ; alertés, ils la défoncent (forcer).
// Événements : bris { x, y, quoi, matiere, metres (bruit) }, porteCoup { x, y }.
import { DIR, graine, HERBE, PAVE, ROUTE, SOL, TROTTOIR, CARRELAGE, CLOISON, GRILLAGE, HAIE, PALISSADE, SAC, PORTE, VITRE, BARRICADE, BATI, MUR } from './chantier.js';
import { isSolid } from './arena.js';
import { ETYPES, WEAPONS } from './config.js';
import { defoncer } from './siege.js';
import { allumer } from './flammes.js';
import { tousNiveaux } from './interieurs.js';

export const PART_FERMEE = .5, SEUIL = .55;          // part des portes fermées ; vitesse en enjambant une fenêtre ou des gravats
export const BRECHE = 4;                             // cases de mur, au plus, qu'une explosion ouvre
const BORD = 4;                                      // cases du bord de la carte, où rien ne cède
// Points de vie, et ce que retire chaque cause : par coup, par balle, par plomb, souffle au plus près.
export const PV = { porte: 60, vitre: 10, haie: 60, palissade: 70, grillage: 60, sac: 100, mur: 75, cloison: 45, leger: 22, moyen: 50, lourd: 95 };
const DEGATS = {
  porte: { lame: 8, coup: 22, hache: 40, pied: 60, balle: 8, plomb: 9, souffle: 220 }, vitre: { lame: 12, coup: 23, hache: 45, pied: 23, balle: 10, plomb: 10, souffle: 200 },
  haie: { lame: 4, coup: 0, hache: 22, pied: 0, balle: 0, plomb: 1, souffle: 130 }, palissade: { lame: 0, coup: 18, hache: 40, pied: 20, balle: 0, plomb: 10, souffle: 190 },
  grillage: { hache: 9, souffle: 150 }, sac: { souffle: 170 }, // corps : un zombie projeté dedans (chocs.js) ; ailleurs, il compte comme un coup de pied
  mur: { coup: 6, hache: 16, pied: 6, corps: 26, balle: 1.5, plomb: 8, souffle: 210 }, cloison: { coup: 12, hache: 21, pied: 16, corps: 46, balle: 4, plomb: 7, souffle: 210 },
};
for (const m of ['leger', 'moyen', 'lourd']) DEGATS[m] = { lame: 5, coup: 20, hache: 34, pied: 16, balle: 7, plomb: 6, souffle: 200 };
const MATIERE = { porte: 'bois', vitre: 'verre', haie: 'feuille', palissade: 'bois', grillage: 'metal', sac: 'sable', mur: 'pierre', cloison: 'pierre' };
const BRUIT = { bois: 12, verre: 14, feuille: 4, metal: 12, sable: 8, pierre: 25, carton: 3 };   // m
// Meubles : poids, matière ; les autres sont en bois et moyens. Ceux de FERMES ne cassent pas.
const MEUBLES = {
  tele: ['leger', 'verre'], fauteuil: ['moyen', 'carton'], canape: ['lourd', 'carton'], tableBasse: ['leger', 'bois'], table: ['leger', 'bois'], chevet: ['leger', 'bois'], lit: ['lourd', 'carton'], litEnfant: ['moyen', 'bois'], matelas: ['moyen', 'carton'],
  frigo: ['lourd', 'metal'], cuisiniere: ['lourd', 'metal'], evier: ['lourd', 'metal'], armoire: ['lourd', 'bois'], bibliotheque: ['lourd', 'bois'], baignoire: ['lourd', 'pierre'], lavabo: ['moyen', 'pierre'], wc: ['moyen', 'pierre'], chaudiere: ['lourd', 'metal'],
  cartons: ['leger', 'carton'], bougies: ['leger', 'bois'], chaises: ['leger', 'metal'], machines: ['lourd', 'metal'], vitrineFroide: ['lourd', 'verre'], armoireSoins: ['moyen', 'verre'], comptoirArmes: ['lourd', 'verre'], comptoir: ['lourd', 'bois'], cible: ['leger', 'bois'], classeurs: ['lourd', 'metal'], tableauListe: ['leger', 'bois'],
};
const TIENNENT = new Set(['barreaux', 'cheminee', 'coffreFort']);   // scellés
const FERMES = new Set(['casierArmes', 'caisseArmes']);
// Petit décor : matière ; haut : une balle le touche au passage. Le reste (papiers, douilles, herbes, corps) ne se casse pas.
export const FRAGILES = {
  cartons: ['carton'], chaise: ['bois', 1], televiseur: ['verre', 1], bouteilles: ['verre'], planches: ['bois'], poubelle: ['metal', 1], valise: ['carton'], jouet: ['bois'], velo: ['metal', 1], cone: ['carton'], chariot: ['metal', 1], croix: ['bois', 1], nain: ['pierre', 1],
  barriere: ['metal', 1], palette: ['bois'], perfusion: ['metal', 1], brancard: ['metal'], poisson: ['bois'], sac: ['carton'], tole: ['metal'], masque: ['verre'],
};
const COUPS = { couteau: 'lame', katana: 'lame', hache: 'hache' };
const VOLETS = [[1, 0], [-1, 0], [0, 1], [0, -1]], LIBRES = [HERBE, PAVE, ROUTE, SOL, TROTTOIR];

export function initCasse(state) {
  const { map } = state, { cols, rows, grid, tile: T } = map;
  if (map.neuf) { grid.set(map.neuf.grid); if (map.carAt) map.carAt.set(map.neuf.carAt); } else map.neuf = { grid: grid.slice(), carAt: map.carAt ? map.carAt.slice() : null };
  const C = state.casse = { par: new Map(), decor: new Uint8Array((map.decors || []).length), grille: new Map(), journal: [], seuils: new Set(), embrasures: new Set() }; state.player.embrasures = C.embrasures;
  map.portes = new Map(); map.chezHeros = null; if (map.abri) return;
  const rng = graine(((map.seed || 0) ^ 0x2f6e2b1) >>> 0), mettre = (sorte, c, r, plus) => { const k = r * cols + c; C.par.set(k, { sorte, pv: PV[sorte], k, cases: [k], ...plus }); return k; };
  for (const b of tousNiveaux(map)) {
    const [c0, r0, c1, r1] = b.rect, bord = (c, r) => c === c0 || r === r0 || c === c1 - 1 || r === r1 - 1;
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) if (grid[r * cols + c] === CLOISON) { const coin = (c === c0 || c === c1 - 1) && (r === r0 || r === r1 - 1); if (!coin && !(b.parent && bord(c, r))) mettre(bord(c, r) ? 'mur' : 'cloison', c, r, { b }); }
    if (!b.parent) for (const [c, r] of b.fenetres) grid[mettre('vitre', c, r, b.clouee ? { b, pv: 45 } : { b })] = VITRE;
    for (const [c, r, cote] of b.portes) {
      const k = r * cols + c, ouverte = !(rng() < (b.fermee || PART_FERMEE)); map.portes.set(k, { b, cote, k });
      if (ouverte && Math.imul(k + 11, 2654435761) >>> 0 < 0x40000000) { map.portes.get(k).battue = true; continue; }
      if (!ouverte) { mettre('porte', c, r, { b, cote }); grid[k] = PORTE; }
      state.conteneurs.push({ id: state.conteneurs.length, x: (c + .5) * T, y: (r + .5) * T, sorte: 'porte', nom: 'la porte', verbe: ouverte ? 'Fermer' : 'Ouvrir', bref: ouverte ? 'FERMER' : 'OUVRIR', duree: 0, bruit: 2, alarme: 0, butin: [], k, ouverte, pv: PV.porte, discret: true, fouille: false, hors: !!map.dehors && map.dehors[k] !== 0 });
    }
    for (const m of b.meubles) {
      const c = m.fouille === undefined ? null : state.conteneurs[m.fouille]; if ((c && FERMES.has(c.sorte)) || TIENNENT.has(m.sorte)) continue;
      const [poids, matiere] = MEUBLES[m.sorte] || ['moyen', 'bois'], o = { sorte: 'meuble', poids, matiere, pv: PV[poids], k: m.r * cols + m.c, cases: [], b, ref: m, c };
      for (let j = 0; j < m.p; j++) for (let i = 0; i < m.l; i++) { const k = (m.r + j) * cols + m.c + i; o.cases.push(k); C.par.set(k, o); }
    }
  }
  const SORTE = { [HAIE]: 'haie', [PALISSADE]: 'palissade', [GRILLAGE]: 'grillage', [SAC]: 'sac' };
  const [z0, y0, z1, y1] = map.zones ? map.zones[0].rect : [0, 0, cols, rows];
  for (let r = y0 + BORD; r < y1 - BORD; r++) for (let c = z0 + BORD; c < z1 - BORD; c++) { const s = SORTE[grid[r * cols + c]]; if (map.dehors && auBord(map, r * cols + c)) continue; if (s && !C.par.has(r * cols + c)) mettre(s, c, r); }
  (map.decors || []).forEach((d, i) => { if (!FRAGILES[d.sorte] || d.c !== undefined) return; const k = Math.floor(d.y / T) * cols + Math.floor(d.x / T); let l = C.grille.get(k); if (!l) C.grille.set(k, l = []); l.push(i); });
}

// Haies et palissades qui ferment le morceau de carte (morceaux.js) : elles tiennent.
function auBord(map, k) { const D = map.dehors, n = map.cols; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (D[k + a + b * n] === 1) return true; return false; }

const refaireChamp = state => { state.fieldCase = -1; state.fieldT = 0; };
function noter(state, o, matiere, metres = BRUIT[matiere]) { state.casse.journal.push(o); state.events.push({ type: 'bris', x: o.x, y: o.y, quoi: o.quoi, matiere, metres }); }

// Cède : la case s'ouvre. (ux, uy) : le sens du coup ; force : 1 pour un coup, plus pour un souffle.
export function ceder(state, o, ux = 0, uy = 0, force = 1) {
  const { map, casse: C } = state, { cols, grid, tile: T } = map; if (C.par.get(o.k) !== o) return;
  let sx = 0, sy = 0; for (const k of o.cases) { C.par.delete(k); sx += k % cols + .5; sy += Math.floor(k / cols) + .5; }
  const interieur = ['porte', 'vitre', 'mur', 'cloison', 'meuble'].includes(o.sorte), autour = VOLETS.map(([a, b]) => grid[o.k + a + b * cols]).find(t => LIBRES.includes(t));
  for (const k of o.cases) { grid[k] = interieur ? CARRELAGE : autour ?? HERBE; if (o.sorte === 'mur' || o.sorte === 'sac') C.seuils.add(k); }
  if (o.sorte === 'vitre') percerFenetre(state, o); else if (o.embrasure) { C.embrasures.delete(o.k); for (const c of state.conteneurs) if (c.sorte === 'fenetre' && c.k === o.k) c.fouille = true; }
  if (o.sorte === 'porte') for (const c of state.conteneurs) if (c.sorte === 'porte' && c.k === o.k) c.fouille = true;
  if (o.c && !o.c.fouille) { o.c.debris = true; o.c.nom = 'les débris'; o.c.arme = o.c.arme || null; } else if (o.c) o.c.debris = true;
  refaireChamp(state); noter(state, { quoi: o.sorte, k: o.k, x: sx / o.cases.length * T, y: sy / o.cases.length * T, ux, uy, force, ref: o.ref, b: o.b, cote: o.cote }, o.matiere || MATIERE[o.sorte]);
}
// Vitre brisée : l'appui reste. Les zombies passent par là, le héros l'enjambe d'un geste (conteneur 'fenetre', enjamber) ; le mur autour peut encore tomber.
function percerFenetre(state, o) {
  const { map, casse: C } = state, T = map.tile, c = o.k % map.cols, r = Math.floor(o.k / map.cols), f = o.b.fenetres.find(q => q[0] === c && q[1] === r);
  C.par.set(o.k, { sorte: 'mur', pv: PV.mur, k: o.k, cases: [o.k], b: o.b, embrasure: true }); C.embrasures.add(o.k);
  state.conteneurs.push({ id: state.conteneurs.length, x: (c + .5) * T, y: (r + .5) * T, sorte: 'fenetre', nom: 'la fenêtre', verbe: 'Enjamber', bref: 'ENJAMBER', duree: 0, bruit: 1, alarme: 0, butin: [], k: o.k, cote: f ? f[2] : 'S', portee: T * 1.7, discret: true, fouille: false, hors: !!map.dehors && map.dehors[o.k] !== 0 });
}
// Il passe par la fenêtre cassée, de l'autre côté ; par-dessus le meuble qui serait derrière. Faux s'il n'y a pas où poser les pieds.
export const ENJAMBE_S = .42;
export function enjamber(state, c) {
  const { map, player: p } = state, T = map.tile, [dx, dy] = DIR[c.cote], s = (p.x - c.x) * dx + (p.y - c.y) * dy > 0 ? -1 : 1;
  for (const [d, a] of [[1, 0], [1.6, 0], [1, 1], [1, -1], [2, 0], [2, 1], [2, -1], [3, 0]]) {
    const x = c.x + dx * s * d * T + dy * a * T, y = c.y + dy * s * d * T + dx * a * T, k = Math.floor(y / T) * map.cols + Math.floor(x / T); if (isSolid(map, k) || state.casse.embrasures.has(k)) continue;
    p.accroupi = false; p.saut = { x0: p.x, y0: p.y, x1: x, y1: y, t: 0, duree: ENJAMBE_S + (d - 1) * .12, haut: 34 }; state.events.push({ type: 'enjambe', x: c.x, y: c.y }); return true;
  }
  return false;
}
// On l'ouvre à la main (rogue.js) : la porte reste sur ses gonds.
const verbePorte = c => { c.verbe = c.ouverte ? 'Fermer' : 'Ouvrir'; c.bref = c.verbe.toUpperCase(); };
export function ouvrirPorte(state, c) {
  const o = state.casse.par.get(c.k); if (!o || o.sorte !== 'porte') return;
  c.ouverte = true; c.pv = o.pv; verbePorte(c);
  state.casse.par.delete(c.k); state.map.grid[c.k] = CARRELAGE; refaireChamp(state);
  state.casse.journal.push({ quoi: 'ouverte', k: c.k, x: c.x, y: c.y, ux: Math.sign(c.x - state.player.x), uy: Math.sign(c.y - state.player.y), b: o.b, cote: o.cote });
}
// On la referme : elle les retient le temps qu'ils la défoncent. Faux si quelqu'un est dans l'embrasure.
export function fermerPorte(state, c) {
  const { map } = state, T = map.tile, x = c.k % map.cols * T, y = Math.floor(c.k / map.cols) * T, q = map.portes.get(c.k); if (!q) return false;
  const dedans = o => !o.toit && Math.hypot(Math.max(x - o.x, 0, o.x - x - T), Math.max(y - o.y, 0, o.y - y - T)) < o.r * .5;
  if (state.enemies.some(e => !e.dead && dedans(e)) || state.joueurs.some(dedans)) return false;
  c.ouverte = false; verbePorte(c); map.grid[c.k] = PORTE; refaireChamp(state);
  state.casse.par.set(c.k, { sorte: 'porte', pv: c.pv, k: c.k, cases: [c.k], b: q.b, cote: q.cote });
  state.casse.journal.push({ quoi: 'fermee', k: c.k, x: c.x, y: c.y }); state.events.push({ type: 'porteFerme', x: c.x, y: c.y }); return true;
}
// Le battant fermé de la case k : [x0, y0, x1, y1] ou null. Vu du dehors il est dans la façade ; du dedans, au ras de la pièce (render/casse.js).
const EPAIS = 6;
export function battantEn(map, k) {
  const q = map.portes && map.portes.get(k); if (!q) return null;
  const T = map.tile, x = k % map.cols * T, y = Math.floor(k / map.cols) * T, dedans = map.chezHeros === q.b, loin = q.cote === 'S' || q.cote === 'E', p = loin ? (dedans ? 2 : T - 16) : dedans ? T - 8 : 2;
  return q.cote === 'S' || q.cote === 'N' ? [x, y + p, x + T, y + p + EPAIS] : [x + p, y, x + p + EPAIS, y + T];
}
export function frapper(state, o, cause, k = 1, ux = 0, uy = 0, force = 1) {
  const D = DEGATS[o.sorte === 'meuble' ? o.poids : o.sorte], d = (D[cause] ?? (cause === 'corps' ? D.pied : 0) ?? 0) * k; if (!d) return false;
  o.pv -= d; if (o.pv <= 0) { ceder(state, o, ux, uy, force); return true; }
  if ((o.sorte === 'mur' || o.sorte === 'cloison') && !entamer(state, o, ux, uy)) return false;
  if (o.sorte === 'mur' || o.sorte === 'porte' || o.sorte === 'cloison' || o.sorte === 'meuble' || o.sorte === 'palissade') state.events.push({ type: 'porteCoup', x: (o.k % state.map.cols + .5) * state.map.tile, y: (Math.floor(o.k / state.map.cols) + .5) * state.map.tile, matiere: o.matiere || MATIERE[o.sorte] });
  return false;
}
// Un mur entamé s'effrite : une note au journal par coup, où s'ajoutent les plombs du même pas (n). (x, y) : au milieu de la face touchée, ou là où la balle arrive (o.ou).
// Vrai la première fois du pas.
function entamer(state, o, ux, uy) {
  if (o.eclat && o.eclat.t === state.time) { o.eclat.n++; if (o.ou) o.eclat.points.push(o.ou); o.ou = null; return false; }
  const T = state.map.tile, x = (o.k % state.map.cols + .5) * T, y = (Math.floor(o.k / state.map.cols) + .5) * T, enX = Math.abs(ux) > Math.abs(uy), p = o.ou || [x - (enX ? Math.sign(ux) * T / 2 : 0), y - (enX ? 0 : Math.sign(uy) * T / 2)];
  o.eclat = { quoi: 'eclat', k: o.k, x, y, ux, uy, b: o.b, sorte: o.sorte, bas: !!o.embrasure, t: state.time, n: 1, points: [p] }; o.ou = null; state.casse.journal.push(o.eclat); return true;
}
function briser(state, i, ux, uy, force) {
  const C = state.casse, d = state.map.decors[i]; if (C.decor[i]) return; C.decor[i] = 1;
  noter(state, { quoi: 'decor', i, x: d.x, y: d.y, ux, uy, force }, FRAGILES[d.sorte][0]);
}
const petits = (state, x, y, rayon, f) => {
  const { map, casse: C } = state, T = map.tile, n = Math.ceil(rayon / T), c = Math.floor(x / T), r = Math.floor(y / T);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) for (const q of C.grille.get((r + j) * map.cols + c + i) || []) if (!C.decor[q]) { const d = map.decors[q], l = Math.hypot(d.x - x, d.y - y); if (l < rayon) f(q, d, l); }
};
// Rien de plein entre les deux points, la case visée exceptée ?
function degage(map, x, y, k) {
  const T = map.tile, dx = (k % map.cols + .5) * T - x, dy = (Math.floor(k / map.cols) + .5) * T - y, n = Math.ceil(Math.hypot(dx, dy) / 12);
  for (let i = 0; i < n; i++) { const q = Math.floor((y + dy * i / n) / T) * map.cols + Math.floor((x + dx * i / n) / T), t = map.grid[q]; if (q === k) return true; if (t === CLOISON || t === BATI || t === MUR || t === PORTE) return false; }
  return true;
}
const ecartAngle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Un coup porté devant soi : arme de mêlée (cause : lame, coup, hache) ou pied.
function coup(state, x, y, ang, portee, demi, cause, k = 1) {
  const { map, casse: C } = state, T = map.tile, ux = Math.cos(ang), uy = Math.sin(ang), touches = new Set();
  petits(state, x, y, portee, (i, d, l) => { if (l < 22 || ecartAngle(Math.atan2(d.y - y, d.x - x), ang) < demi) briser(state, i, ux, uy, 1); });
  for (const a of [0, -demi * .6, demi * .6]) for (let d = 10; d < portee; d += 6) {
    const q = Math.floor((y + Math.sin(ang + a) * d) / T) * map.cols + Math.floor((x + Math.cos(ang + a) * d) / T), o = C.par.get(q);
    if (o) { if (!touches.has(o)) { touches.add(o); frapper(state, o, cause, a ? .5 : 1, ux, uy); } break; }
    if (isSolid(map, q)) break;
  }
}
function souffle(state, x, y, rayon) {
  const { map, casse: C } = state, T = map.tile, n = Math.ceil(rayon * 1.4 / T), c0 = Math.floor(x / T), r0 = Math.floor(y / T), l = [], murs = [];
  petits(state, x, y, rayon * .95, (i, d, e) => briser(state, i, (d.x - x) / (e || 1), (d.y - y) / (e || 1), 1 + 2.4 * (1 - e / rayon)));
  for (let r = r0 - n; r <= r0 + n; r++) for (let c = c0 - n; c <= c0 + n; c++) {
    const k = r * map.cols + c, o = C.par.get(k); if (!o || o.cases[0] !== k && l.some(q => q[0] === o)) continue;
    const dx = Math.max(c * T - x, 0, x - (c + 1) * T), dy = Math.max(r * T - y, 0, y - (r + 1) * T), d = Math.hypot(dx, dy); if (d > rayon * (o.sorte === 'vitre' ? 1.4 : .85) || !degage(map, x, y, k)) continue;
    const q = [o, d, (c + .5) * T - x, (r + .5) * T - y]; (o.sorte === 'mur' || o.sorte === 'cloison' ? murs : l).push(q); if (o.sorte === 'vitre' && d < rayon * .85) murs.push(q);   // la vitre, puis le mur autour
  }
  murs.sort((a, b) => a[1] - b[1]).splice(BRECHE);
  for (let [o, d, dx, dy] of [...l, ...murs]) { if (C.par.get(o.k) !== o) o = C.par.get(o.k); if (!o) continue; const m = Math.hypot(dx, dy) || 1, f = o.sorte === 'vitre' ? 1 : 1 - d / rayon; if (!frapper(state, o, 'souffle', f, dx / m, dy / m, 1 + 2 * f) && o.sorte === 'haie') allumer(state, (o.k % map.cols + .5) * T, (Math.floor(o.k / map.cols) + .5) * T, 26, 4); }
}

// Ce que cassent les événements du pas (appelé par entendre, rogue.js, qui compte leur bruit).
export function casserAvec(state, e) {
  if (!state.casse) return;
  if (e.type === 'swing') { if (!(state.joueurs[e.j || 0] || state.player).toit) { const w = WEAPONS[e.weapon]; coup(state, e.x, e.y, e.ang, w.reach, w.arc * Math.PI / 360, COUPS[e.weapon] || 'coup', 1); } }
  else if (e.type === 'coupPied') coup(state, e.x, e.y, e.ang, 50, .8, 'pied');
  else if (e.type === 'percute' && e.quoi === 'mur') coup(state, e.x - Math.cos(e.ang) * 12, e.y - Math.sin(e.ang) * 12, e.ang, 46, .5, 'corps', e.force);   // un corps projeté (chocs.js)
  else if (e.type === 'jetMur') coup(state, e.x - Math.cos(e.ang) * 10, e.y - Math.sin(e.ang) * 10, e.ang, 40, .6, 'coup');
  else if (e.type === 'explosion') souffle(state, e.x, e.y, e.radius);
}
// Une balle avance (game.js) : elle brise les vitres et abîme ce qu'elle traverse, une fois par case.
export function balleTraverse(state, b) {
  const { map, casse: C } = state, T = map.tile, k = Math.floor(b.y / T) * map.cols + Math.floor(b.x / T); if (b.casseK === k || b.toit) return;
  b.casseK = k; const o = C.par.get(k), v = Math.hypot(b.vx, b.vy) || 1;
  if (o && (o.sorte === 'vitre' || o.sorte === 'meuble')) frapper(state, o, b.heavy ? 'plomb' : 'balle', 1, b.vx / v, b.vy / v);
  if (o && o.embrasure && b.heavy) { o.ou = [b.x, b.y]; frapper(state, o, 'plomb', .8, b.vx / v, b.vy / v); }   // autour de la fenêtre cassée, le mur s'effrite
  for (const i of C.grille.get(k) || []) if (!C.decor[i] && FRAGILES[map.decors[i].sorte][1] && Math.abs((map.decors[i].x - b.x) * b.vy - (map.decors[i].y - b.y) * b.vx) / v < 14) { briser(state, i, b.vx / v, b.vy / v, .8); break; }
}
// Elle s'arrête dans une case pleine : porte, palissade, haie.
export function balleArretee(state, b) {
  if (state.impacts) state.impacts.push([b.x, b.y, b.dmg || 10]);
  const { map } = state, T = map.tile, o = state.casse.par.get(Math.floor(b.y / T) * map.cols + Math.floor(b.x / T)), v = Math.hypot(b.vx, b.vy) || 1;
  if (o) { if (o.sorte === 'mur' || o.sorte === 'cloison') o.ou = [b.x - b.vx / v * 6, b.y - b.vy / v * 6]; frapper(state, o, b.heavy ? 'plomb' : 'balle', 1, b.vx / v, b.vy / v); }
}
// Un zombie alerté dont le chemin passe par une barricade, une porte ou une fenêtre : contre elle, il frappe. Vrai s'il est occupé à ça.
export function forcer(state, e, c, r, cadence) {
  { const T = state.map.tile, c1 = Math.floor(e.x / T), r1 = Math.floor(e.y / T); if (state.map.grid[r1 * state.map.cols + c1] === PORTE) { c = c1; r = r1; } }   // déjà dans l'embrasure, le battant devant lui
  const { map, casse: C } = state, T = map.tile, k = r * map.cols + c, t = map.grid[k];
  if (t === BARRICADE) return defoncer(state, e, c, r, cadence);
  if ((t !== PORTE && t !== VITRE) || !C) return false;
  const o = C.par.get(k), x = (c + .5) * T, y = (r + .5) * T, q = battantEn(map, k) || [c * T, r * T, (c + 1) * T, (r + 1) * T]; if (!o || Math.hypot(Math.max(q[0] - e.x, 0, e.x - q[2]), Math.max(q[1] - e.y, 0, e.y - q[3])) > e.r + 5) return false;
  e.ang = Math.atan2(y - e.y, x - e.x);
  if (e.atkCd <= 0 && !(e.stagger > 0)) {
    e.atkCd = cadence; e.atkAnim = .35; o.pv -= (ETYPES[e.type].dmg || 8) * (o.sorte === 'vitre' ? .5 : 1);
    if (o.pv <= 0) ceder(state, o, x - e.x > 0 ? 1 : -1, y - e.y > 0 ? 1 : -1); else state.events.push({ type: 'porteCoup', x, y, matiere: MATIERE[o.sorte] });
  }
  return true;
}
// Le feu ronge la haie de cette case (flammes.js) ; vrai quand elle est consumée.
export function bruler(state, k, dt) {
  const o = state.casse && state.casse.par.get(k); if (!o || !(o.sorte === 'haie' || o.sorte === 'palissade')) return null;
  o.pv -= 22 * dt; if (o.pv > 0) return false; ceder(state, o, 0, 0, .3); return true;
}
export const auSeuil = (state, p) => !!state.casse && !p.toit && state.casse.seuils.has(Math.floor(p.y / state.map.tile) * state.map.cols + Math.floor(p.x / state.map.tile));
