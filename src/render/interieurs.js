// Les bâtiments où l'on entre (sim/interieurs.js) : murs, fenêtres, portes, sols, meubles, toit, enseignes. De dehors, une maison fermée comme les
// autres ; dès que le héros y entre, le toit, les étages et les murs du sud et de l'est s'effacent, il ne reste que leur pied. Les murs
// coupés sont fins, à tranche claire, et les cloisons basses ; une maison qui cacherait celle-ci devient une dalle sombre (b.masse), comme celle qui cache la rue près de lui (b.rase : rase.js).
//   createInterieurs(scene) → { preparer(map), sync(state, dt), sombre (0…1 : le héros est à l'intérieur), ouvert (la dernière maison ouverte ou null), hauteur }
// Trois lots de boîtes par bâtiment : F, la coque (murs du fond, pieds de mur) ; I, l'intérieur (dessiné seulement de près) ; D, le dessus (ce qui s'efface).
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { chezQui, sansLumiere } from '../sim/interieurs.js';
import { alea, detruire, ecrire, effacerBoites, semer } from './decor.js';
import { JETONS } from '../sim/plans.js';
import { BOIS, BOIS_2, BOUGIES, LUEUR, METAL, METAL_2, NOIR, RECUL, SANG, gout, poserMeuble, repere, teinte } from './meubles.js';
import { APPUI, LINTEAU, escalier, habit, pan, sol, tapis } from './pieces.js';

const H = 100, PIED = 7, EP = 9, PORTE = 80;   // hauteurs [u] : pièce, mur coupé, ouvertures ; EP : épaisseur montrée d'un mur, côté pièce (sa case en fait 48)
const DU_DEHORS = .3;                                // un grand bâtiment sans courant, vu de la cour : presque noir
const CLOISON = 24, EP_C = 8, ENTIER = 48, CLAIR = .45, PERCEE = .55, APERCU = .5;   // cloisons : hauteur, épaisseur ; ENTIER : meubles et murs ne se percent qu'au-dessus ; CLAIR, PERCEE : lumière en plus chez lui, et chez les autres quand une brèche y laisse voir ; APERCU : quand il regarde dedans par une ouverture (ouvertures.js, b.vue), même la nuit
const PRES = 9 * T, FONDU = .22;                     // l'intérieur se dessine à moins de PRES ; s d'effacement
const VIDE = '#0a0c10', BLANC = '#b9b5a8', VERRE = '#2b3a40', COUPE = '#d8d0bb', PLATRE = '#9a927f', TRANCHE = '#8f8878', SEUIL = '#8a5a34';
const HAUTS = new Set(Object.values(JETONS).filter(q => q[2]).map(q => q[0])), OPPOSE = { N: 'S', S: 'N', E: 'W', W: 'E' }, VERS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };   // meubles hauts : rien au mur derrière
const MESSAGES = [['HELP US', '#8a1f18'], ['NOT TODAY', '#1d1e21'], ['ALIVE INSIDE', '#8a1f18'], ['GO AWAY', '#1d1e21'], ['GOD LEFT', '#8a1f18']];

export function createInterieurs(scene) {
  let g = null, map = null, liste = [], t = 0, sombre = 0, chezLui = 0, ouvert = null;   // à deux : sombre, quand les deux sont dans la même maison ; chezLui, dès que l'un y est
  function retirer() { if (g) detruire(scene, g); g = map = ouvert = null; liste = []; sombre = chezLui = 0; }

  function sols(b, I, S) {
    const [c0, r0, c1, r1] = b.rect;
    for (let r = r0 + 1; r < r1 - 1; r++) for (let c = c0 + 1; c < c1 - 1; c++) sol(I, c, r, habit((pieceEn(b, c, r) || b.pieces[0]).genre, b.style));
    b.tapis.forEach((q, i) => tapis(I, q, S, i));
  }
  const pieceEn = (b, c, r) => b.pieces.find(({ rect: q }) => c >= q[0] && c < q[2] && r >= q[1] && r < q[3]);

  function construire(b, n) {
    const [c0, r0, c1, r1] = b.rect, F = [], I = [], D = [], J = [], bougies = [], S = gout(b.style), etage = !!b.parent, devantures = new Map(), x0 = c0 * T, z0 = r0 * T, x1 = c1 * T, z1 = r1 * T, large = x1 - x0, prof = z1 - z0, q = i => alea(n * 7 + c0, r0, i);
    const HH = b.type === 'mobilhome' ? 88 : H, etages = b.haut || 1, HT = HH * etages, boutique = b.type === 'boutique', joint = teinte(b.couleur, .72), clair = boutique ? '#4a4238' : BLANC;
    const cle = (c, r) => c + ',' + r, portes = new Map(b.portes.map(p => [cle(p[0], p[1]), p[2]])), fen = new Map(b.fenetres.map(p => [cle(p[0], p[1]), p[2]]));
    for (const m of [...b.meubles, ...b.escaliers]) for (let j = 0; j < m.p; j++) for (let i = 0; i < m.l; i++) devantures.set(cle(m.c + i, m.r + j), m);
    sols(b, I, S); const plages = new Map(), noter = (cle, f) => { const a = [F.length, I.length, D.length, J.length]; f(); plages.set(cle, [a, [F.length, I.length, D.length, J.length]]); };

    // Fenêtre vue de dehors : châssis, vitre, volets, planches clouées ; sud : face sud, sinon face est.
    const fenetre = (X, Z, sud, y, i) => {
      const k = alea(Math.round(X), Math.round(Z), i + 80), e = boutique ? -2 : -6, P = (a, h0, s, l, h, p, c) => D.push(sud ? [X + a, y + h0, Z + s, l, h, p, c] : [X + s, y + h0, Z + a, p, h, l, c]);
      P(e + 6, 0, 0, 36 - e * 2, 44, 2.6, clair); P(e + 9, 3, .6, 30 - e * 2, 38, 2.6, k > .9 ? '#8a5a26' : VERRE); P(23, 3, 1.2, 2, 38, 2.6, clair); P(e + 9, 21, 1.2, 30 - e * 2, 2, 2.6, clair); P(e + 3, -3, 0, 42 - e * 2, 3, 6, clair);
      if (!boutique) { P(-3, 0, 0, 8, 44, 2.8, teinte(b.toit, 1.1)); if (k > .25) P(43, 0, 0, 8, 44, 2.8, teinte(b.toit, 1.1)); }
      if (k < .5) for (let j = 0; j < 3; j++) P(1 + alea(j, i, Math.round(X)) * 5, 6 + j * 12, 3.4, 42, 6, 1.8, j % 2 ? BOIS : BOIS_2);
      else if (k < .62) P(12, 8, 3.4, 17, 23, .6, SANG);
    };
    // Face intérieure d'un mur du fond (pieces.js) ; sud : la face regarde au sud.
    const dedans = (c, r, sud, fe, po) => {
      if (sud ? c === c0 || c === c1 - 1 || r !== r0 : r === r0 || r === r1 - 1 || c !== c0) return;   // derrière ce mur, un autre mur
      const cc = sud ? c : c + 1, rr = sud ? r + 1 : r, ici = pieceEn(b, cc, rr), moities = ici ? [[ici, 0, T]] : [[sud ? pieceEn(b, cc - 1, rr) : pieceEn(b, cc, rr - 1), 0, T / 2], [sud ? pieceEn(b, cc + 1, rr) : pieceEn(b, cc, rr + 1), T / 2, T]];   // au bout d’une cloison, chaque côté garde le papier de sa pièce
      const X = c * T, Z = r * T, m = devantures.get(cle(cc, rr)), k = map.grid[rr * map.cols + cc];
      const dans = (L, u0, u1) => (u, y, s, l, h, d, col) => { if (u1 - u0 < T) { const v = Math.min(u + l, u1); u = Math.max(u, u0); l = v - u; if (l <= 0) return; } L.push(sud ? [X + u, y, Z + T + s, l, h, d, col] : [X + T + s, y, Z + u, d, h, l, col]); };
      for (const [p, u0, u1] of moities) if (p) pan(dans(I, u0, u1), dans(J, u0, u1), { c, r, k: sud ? 0 : 1, hab: habit(p.genre, b.style), genre: p.genre, S, fe, po, HH, cave: b.etage < 0, vide: ici && !m && k !== 19, libre: ici && k !== 19 && !(m && (HAUTS.has(m.sorte) || !m.dos || ((m.sorte === 'evier' || m.sorte === 'planTravail' || m.sorte === 'commode') && !m.fen))) });
    };
    // Face extérieure visible (sud ou est) : bardage, soubassement, fenêtres, corniche.
    const dehors = (c, r, sud, po, fe) => {
      const X = c * T, Z = r * T, P = (u, y, l, h, d, k, B = D) => B.push(sud ? [X + u, y, z1, l, h, d, k] : [x1, y, Z + u, d, h, l, k]), ouvert = y => (fe && y > APPUI && y < LINTEAU) || (po && y < PORTE);
      for (let y = boutique ? 18 : 24; y < HT - 6; y += boutique ? 9 : 12) if (!ouvert(y)) P(0, y, T, 1.5, .9, joint);
      if (!po) P(0, 0, T, 10, 1.6, '#57524a');
      if (fe === (sud ? 'S' : 'E')) fenetre(sud ? X : x1, sud ? z1 : Z, sud, APPUI, 0);
      for (let e = 1; e < etages; e++) { P(0, e * HH - 3, T, 5, 2, clair); if ((sud ? c - c0 : r - r0) % 2 && c !== c0 && r !== r0) fenetre(sud ? X : x1, sud ? z1 : Z, sud, e * HH + 26, e); }
      P(0, HT - 6, T, 6, 2.4, clair);
    };
    const mur = (c, r) => {
      const X = c * T, Z = r * T, devant = r === r1 - 1 || c === c1 - 1, po = portes.get(cle(c, r)), fe = fen.get(cle(c, r)), k = etage ? PLATRE : b.couleur;
      // les murs se tiennent côté pièce, le reste de leur case est dehors : [x, z, l, p] de ce qui s'en voit
      const sud = r === r1 - 1, est = c === c1 - 1, morceaux = devant ? [sud && est ? [X, Z, EP, EP] : sud ? (c === c0 ? [X + T - EP, Z, EP, EP] : [X, Z, T, EP]) : r === r0 ? [X, Z + T - EP, EP, EP] : [X, Z, EP, T]] : c === c0 && r === r0 ? [[X + T - EP, Z + T - EP, EP, EP]] : c === c0 ? [[X + T - EP, Z, EP, T]] : [[X, Z + T - EP, T, EP]];
      // la façade : une peau au ras de la rue ; par une brèche ou une fenêtre cassée, on voit la pièce derrière
      const peau = (a, y, d, h, l = T) => { if (sud) D.push([a, y, z1 - EP, l, h, EP, k]); if (est) D.push([x1 - EP, y, d, EP, h, sud ? T - EP : l, k]); };
      const bloc = (y, y1) => { if (devant) { if (etage && y < PIED && PIED > y) y = 0; if (y < PIED) for (const [a, d, l, p] of morceaux) F.push([a, y, d, l, PIED - y, p, PLATRE], [a, PIED, d, l, .8, p, COUPE]); if (!etage) peau(X, y, Z, y1 - y); return; } for (const [a, d, l, p] of morceaux) if (y < HH) F.push([a, y, d, l, Math.min(HH, y1) - y, p, k]); if (y1 > HH && !etage) D.push([X, Math.max(y, HH), Z, T, y1 - Math.max(y, HH), T, k]); };   // les étages s'effacent aussi
      if (devant && !po && !etage) I.push([X, .3, Z, T, 1.1, T, boutique ? '#55514a' : '#4a4a34']);

      if (po) { bloc(PORTE, HT); F.push([X, .3, Z, T, 1.4, T, '#6a6458']); }
      else if (fe && !devant) { bloc(0, APPUI); bloc(LINTEAU, HT); for (const [a, d, l, p] of morceaux) F.push([a, APPUI, d, l, LINTEAU - APPUI, p, '#38474c']); }
      else if (fe) { bloc(0, APPUI); bloc(LINTEAU, HT); if (boutique && !etage) for (const j of [0, T - 5]) peau(X + (sud ? j : 0), APPUI, Z + (sud ? 0 : j), LINTEAU - APPUI, 5); }
      else bloc(0, HT);
      if (!devant) { for (const [a, d, l, p] of morceaux) F.push([a, HH, d, l, .6, p, COUPE]); dedans(c, r, true, fe, po); dedans(c, r, false, fe, po); }
      else if (!etage) { if (r === r1 - 1) dehors(c, r, true, po, fe); if (c === c1 - 1) dehors(c, r, false, po, fe); }
    };
    for (let c = c0; c < c1; c++) for (const r of [r0, r1 - 1]) noter(cle(c, r), () => mur(c, r)); for (let r = r0 + 1; r < r1 - 1; r++) for (const c of [c0, c1 - 1]) noter(cle(c, r), () => mur(c, r));
    if (etage) { const a = x0 + T - EP, d = z0 + T - EP, e = x1 - T + EP, f = z1 - T + EP, N = 60; I.push([a - N, .4, d - N, N, 1, f - d + 2 * N, VIDE], [e, .4, d - N, N, 1, f - d + 2 * N, VIDE], [a, .4, d - N, e - a, 1, N, VIDE], [a, .4, f, e - a, 1, N, VIDE]); }   // autour d’un étage, rien
    if (!etage) D.push([x0, PIED, z1, 6, HT - PIED, 2.6, clair], [x1 - 6, PIED, z1, 8.6, HT - PIED, 2.6, clair], [x1, PIED, z1 - 6, 2.6, HT - PIED, 6, clair], [x1, PIED, z0, 2.6, HT - PIED, 6, clair]);
    // cloisons, fines et coupées bas pour voir derrière ; le sol de la pièce passe dessous
    const BOISE = b.enseigne ? '#a89f8a' : S.bois3, plein = (c, r) => { const k = map.grid[r * map.cols + c]; return k === 19 || k === 17 || k === 24; };
    for (const [c, r] of b.cloisons) noter(cle(c, r), () => {
      const X = c * T, Z = r * T, u = (T - EP_C) / 2, v = u + EP_C, o = plein(c - 1, r) ? 0 : u, e = plein(c + 1, r) ? T : v, no = plein(c, r - 1) ? 0 : u, s = plein(c, r + 1) ? T : v;
      const pan = (a, d, l, p) => { if (l > 0 && p > 0) I.push([X + a, 0, Z + d, l, CLOISON, p, PLATRE], [X + a - .6, CLOISON, Z + d - .6, l + 1.2, 1.6, p + 1.2, BOISE]); };
      pan(o, u, e - o, EP_C); pan(u, no, EP_C, u - no); pan(u, v, EP_C, s - v);
    });   // entre deux pièces, une ouverture nue
    for (const e of b.escaliers) escalier(I, e, S, k => { const [dx, dy] = VERS[k], l = []; for (let j = 0; j < e.p; j++) for (let i = 0; i < e.l; i++) l.push([e.c + i + dx, e.r + j + dy]); return l.some(([c, r]) => map.grid[r * map.cols + c] === 13); }, HH, b.etage < 0);
    if (!etage) { entrees(b, F, I, D, clair, boutique); toit(b, D, HT, q, joint); if (etages > 2) balcons(b, D, HH, HT, clair); }
    for (const m of b.meubles) { noter(m, () => poserMeuble(I, m, S)); if (m.sorte === 'bougies') { const P = repere(bougies, m, m.mince ? RECUL : 0); for (const [a, z, h] of BOUGIES) P(a + .5, 16.6 + h, z + .5, 2, 4.4, 2, LUEUR); } }

    const G = etage ? new THREE.Group() : g, dessusG = new THREE.Group(); if (etage) { G.visible = false; g.add(G); } G.add(dessusG);
    if (b.enseigne) {
      const [texte, couleur] = b.enseigne, l = Math.min(large - 20, texte.length * 21 + 30), xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, lz = Math.min(prof - 20, l);
      D.push([xm - l / 2 - 4, 82, z1, l + 8, 30, 6, NOIR]); ecrire(dessusG, [[texte, 1]], couleur, '#e9dcc0', xm, 97, z1 + 6.6, l, 25, { efface: true });
      if (b.face === 'E' || b.face === 'W') { D.push([x1, 82, zm - lz / 2 - 4, 6, 30, lz + 8, NOIR]); ecrire(dessusG, [[texte, 1]], couleur, '#e9dcc0', zm, 97, x1 + 6.6, lz, 25, { efface: true, tr: true }); }
      for (let x = x0 + 6, i = 0; x < x1 - 14; x += 16, i++) D.push([x, 76, z1, 16, 4, 24, i % 2 ? '#8f8675' : couleur], [x, 71, z1 + 21, 16, 7, 3, i % 2 ? '#8f8675' : couleur]);   // store rayé
    } else if (!etage && ((etages > 1 && q(95) < .5) || q(96) < .12)) {   // un drap pendu à la façade, un dernier message
      const [texte, encre] = MESSAGES[Math.floor(q(97) * 5)]; ecrire(dessusG, [[texte, 1]], '#b5ad98', encre, x0 + large * .5, HT - 24, z1 + 5.6, Math.min(120, large * .5), 34, { efface: true });
    }
    const coque = semer(G, F, { horsChamp: true, pied: ENTIER }), interieur = semer(G, I, { horsChamp: true, pied: ENTIER }), dessus = semer(dessusG, D, { efface: true, horsChamp: true });
    const flammes = bougies.length ? semer(G, bougies, { ombre: false, lumineux: true }) : null, jour = J.length ? semer(G, J, { ombre: false, lumineux: true }) : null, dalle = etage ? null : semer(g, socle(b, x0, z0, large, prof), { horsChamp: true });
    if (!etage) { interieur.visible = dalle.visible = false; if (jour) jour.visible = false; if (flammes) flammes.visible = false; } b.masse = false;
    liste.push({ b, G, jour, dalle, flammes, interieur, dessus: dessusG, mats: dessusG.children.map(o => o.material), k: 1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(large, prof) / 2, lot: dessus, coque, plages, HH });
  }

  // Battants enfoncés, encadrements, perrons, auvents.
  function entrees(b, F, I, D, clair, boutique) {
    const [, , c1, r1] = b.rect, x1 = c1 * T, z1 = r1 * T, PERRON = '#7f796b', MARCHE = '#6f695c';
    for (const [c, r, k] of b.portes) {
      const X = c * T, Z = r * T, porte = map.portes && map.portes.get(r * map.cols + c), bois = ['#7a2f2a', '#3f5566', '#5b422b', '#4c5a4a'][Math.floor(alea(c, r, 9) * 4)], S = k === 'S' || k === 'N';
      if (porte && porte.battue) I.push(S ? [X + 4, 1.6, Z + (k === 'S' ? -60 : 40), 40, 4, 64, bois] : [X + (k === 'E' ? -60 : 40), 1.6, Z + 4, 64, 4, 40, bois]);   // enfoncée, à plat ; les autres, ouvertes ou fermées : casse.js
      if (k === 'S') {
        D.push([X - 4, 0, z1, 5, PORTE + 5, 3, clair], [X + T - 1, 0, z1, 5, PORTE + 5, 3, clair], [X - 4, PORTE, z1, T + 8, 5, 3, clair]); F.push([X - 6, 0, z1, T + 12, 5, 26, PERRON], [X, 0, z1 + 26, T, 2.5, 9, MARCHE], [X + 6, 5, z1 + 5, 34, .8, 15, '#5a4a38']);
        if (!boutique) D.push([X - 12, PORTE + 10, z1, T + 24, 5, 34, b.toit], [X - 10, 5, z1 + 24, 4, PORTE + 5, 4, clair], [X + T + 6, 5, z1 + 24, 4, PORTE + 5, 4, clair]);
      } else if (k === 'E') {
        D.push([x1, 0, Z - 4, 3, PORTE + 5, 5, clair], [x1, 0, Z + T - 1, 3, PORTE + 5, 5, clair], [x1, PORTE, Z - 4, 3, 5, T + 8, clair]); F.push([x1, 0, Z - 6, 26, 5, T + 12, PERRON], [x1 + 26, 0, Z, 9, 2.5, T, MARCHE]);
        if (!boutique) D.push([x1, PORTE + 10, Z - 12, 34, 5, T + 24, b.toit], [x1 + 24, 5, Z - 10, 4, PORTE + 5, 4, clair], [x1 + 24, 5, Z + T + 6, 4, PORTE + 5, 4, clair]);
      } else F.push(k === 'W' ? [X - 22, 0, Z, 22, 4, T, PERRON] : [X, 0, Z - 22, T, 4, 22, PERRON]);
    }
  }

  // Les triple-deckers : un porche à chaque étage, empilés sur la rue ; on passe dessous.
  function balcons(b, D, HH, HT, clair) {
    const sud = b.face !== 'E', [c0, r0, c1, r1] = b.rect, long = (sud ? c1 - c0 : r1 - r0) * T, P = 40, B = (u, y, s, l, h, p, k) => D.push(sud ? [c0 * T + u, y, r1 * T + s, l, h, p, k] : [c1 * T + s, y, r0 * T + u, p, h, l, k]);
    for (const u of [2, long - 8]) B(u, 0, P - 6, 6, HT, 6, clair);
    for (let y = HH; y < HT; y += HH) { B(0, y - 6, 0, long, 6, P, teinte(clair, .82)); B(0, y - 7, P, long, 7, 2, clair); B(0, y + 22, P - 4, long, 3, 4, clair); for (let u = 14; u < long - 10; u += 13) B(u, y, P - 3, 2.6, 22, 2.6, clair); }
    B(-4, HT - 6, 0, long + 8, 7, P + 6, clair); B(-2, HT + 1, 0, long + 4, 3, P + 3, teinte(b.toit, .9));
  }

  function toit(b, D, HT, q, joint) {
    const x0 = b.rect[0] * T, z0 = b.rect[1] * T, x1 = b.rect[2] * T, z1 = b.rect[3] * T, large = x1 - x0, prof = z1 - z0;
    if (b.type === 'boutique') {                     // terrasse, acrotère, climatisation, gravats
      D.push([x0, HT, z0, large, 3, prof, '#3d3a37'], [x0 - 2, HT, z1 - 8, large + 4, 16, 10, joint], [x1 - 8, HT, z0, 10, 16, prof, joint], [x0, HT, z0, large, 16, 8, joint], [x0 - 2, HT, z0, 10, 16, prof, joint]);
      D.push([x0 + 40, HT + 3, z0 + 40, 44, 26, 38, METAL], [x0 + 46, HT + 29, z0 + 46, 32, 3, 26, NOIR], [x0 + 110, HT + 3, z0 + 30, 14, 20, 14, METAL_2]);
      for (let i = 0; i < 9; i++) D.push([x0 + 16 + q(i + 200) * (large - 60), HT + 3, z0 + 16 + q(i + 210) * (prof - 50), 8 + q(i) * 24, 1 + q(i + 3) * 4, 6 + q(i + 5) * 18, ['#56504a', '#2f2c2a', '#6a5a44'][i % 3]]);
      return;
    }
    // deux pans en gradins le long du plus grand côté ; mobil-home : presque plat
    const enX = large >= prof, court = enX ? prof : large, long = enX ? large : prof, plat = b.type === 'mobilhome', pas = plat ? 40 : 20, dh = plat ? 5 : 10, nb = Math.floor(court / 2 / pas), O = 9;
    const P = (a, y, s, l, h, p, c) => D.push(enX ? [x0 + a, y, z0 + s, l, h, p, c] : [x0 + s, y, z0 + a, p, h, l, c]);
    for (let i = 0; i <= nb; i++) {
      const s = i * pas, l = court - 2 * s, y = HT + i * dh, c = teinte(b.toit, .86 + (i % 2) * .14), deb = i ? 0 : O; if (l <= 0) break;
      P(0, y, s + 1.5, long, dh - 1.2, Math.max(1, l - 3), b.couleur);
      P(-O, y, s - deb, long + 2 * O, dh, Math.min(l + deb, pas + 4 + deb), c); if (l > pas) P(-O, y, court - s - pas - 4, long + 2 * O, dh, pas + 4 + deb, c);
      for (let j = 0; j < 5; j++) if (q(i * 11 + j) < .35) P(q(i * 13 + j) * (long - 40), y + dh, court - s - pas + 1, 9 + q(j + i) * 26, .8, pas - 4, teinte(b.toit, .5 + q(j * 3 + i) * .3));   // bardeaux arrachés
    }
    P(-O, HT + (nb + 1) * dh - 1, court / 2 - 8, long + 2 * O, 3, 16, teinte(b.toit, .7));
    if (plat) { D.push([x0, 20, z1, large, 7, 1.6, teinte(b.toit, 1.2)], [x1, 20, z0, 1.6, 7, prof, teinte(b.toit, 1.2)]); return; }
    P(long * .22, HT, court * .3, 22, nb * dh + 26, 22, '#6d3f33'); P(long * .22 - 2, HT + nb * dh + 26, court * .3 - 2, 26, 4, 26, '#57524a');
    if (q(90) < .5) {                                // toit crevé, chevrons à nu
      const a = long * (.4 + q(91) * .3), s = court - pas * 3; for (let i = 0; i < 3; i++) P(a + i * 12, HT + (2 - i % 2) * dh, s + (i % 2) * 16, 26, dh + 1, 24, '#14110f');
      P(a - 4, HT + 2 * dh + 8, s + 6, 4, 3, 44, BOIS); P(a + 22, HT + 2 * dh + 10, s - 2, 4, 3, 50, BOIS);
    }
    if (q(92) < .3) { const a = long * .62, s = court - pas * 3.4; P(a, HT + dh * 4, s, 46, 1, 26, '#2f5a7a'); for (const o of [0, 40]) P(a + o, HT + dh * 4 + 1, s, 6, 4, 8, '#8a4a3a'); }   // bâche bleue tenue par des briques
  }

  // Ce qui reste d'une maison effacée : une dalle sombre, le pied des murs à tranche claire (rase.js en fait autant des immeubles fermés), un seuil de bois à chaque porte.
  function socle(b, x, z, l, p) {
    const e = 12, B = [[x + e, 0, z + e, l - 2 * e, 9, p - 2 * e, '#26241f'], [x, 0, z, l, 10.4, e, TRANCHE], [x, 0, z + p - e, l, 10.4, e, TRANCHE], [x, 0, z + e, e, 10.4, p - 2 * e, TRANCHE], [x + l - e, 0, z + e, e, 10.4, p - 2 * e, TRANCHE]];
    for (const [c, r, k] of b.portes) B.push(k === 'N' || k === 'S' ? [c * T, 0, k === 'N' ? z - .4 : z + p - e, T, 11, e + .4, SEUIL] : [k === 'W' ? x - .4 : x + l - e, 0, r * T, e + .4, 11, T, SEUIL]);
    return B;
  }

  // Vitre brisée : l'appui et le linteau restent, tout ce qui est entre les deux part (vitre, montants, planches clouées, rideaux).
  function vitrer(o, c, r, p) {
    [o.coque, o.interieur, o.lot, o.jour].forEach((m, j) => { if (!m) return; const M = m.instanceMatrix.array; for (let i = p[0][j]; i < p[1][j]; i++) { const y = M[i * 16 + 13], h = M[i * 16 + 5]; if (y > APPUI + 1 && y < LINTEAU && h < 60) effacerBoites(m, i, i + 1); } });
  }
  const eclaircir = (o, k) => { if (o.clair === k) return; o.clair = k; o.coque.material.color.setScalar(k); o.interieur.material.color.setScalar(k); };
  // La maison a cache-t-elle celle où il est ? (la caméra regarde depuis +x, +z : ce qui est haut de h couvre le sol jusqu'à h / ,82 derrière lui)
  function devant(a, ici) {
    const [c0, r0, c1, r1] = a.rect, [e0, f0, e1, f1] = ici.rect, n = Math.ceil(((a.haut || 1) * 100 + 60) / .82 / T);
    for (let d = 1; d <= n; d++) if (c0 - d < e1 && c1 - d > e0 && r0 - d < f1 && r1 - d > f0) return true;
    return false;
  }

  return {
    get sombre() { return sombre; }, get noir() { return ouvert && sansLumiere(ouvert.b) ? sombre : 0; }, get cave() { return ouvert && (ouvert.b.etage < 0 || sansLumiere(ouvert.b)) ? sombre : 0; }, get ouvert() { return ouvert && ouvert.b; }, get hauteur() { return ouvert ? ouvert.HH : H; },
    preparer(m) {
      retirer(); for (const b of m.interieurs || []) { b.ferme = 1; b.rase = b.percee = false; } if (!m.interieurs || !m.interieurs.length) return;
      map = m; g = new THREE.Group(); g.name = 'interieurs'; scene.add(g); m.interieurs.forEach(construire); (m.niveaux || []).forEach((b, i) => construire(b, i + 100));
    },
    // La couleur du parement d'un mur (render/casse.js : ses éclats).
    couleur({ sorte, b }) { return sorte === 'mur' && !b.parent ? b.couleur : null; },
    // Un mur, une cloison, une vitre ou un meuble a cédé (render/casse.js) : ses boîtes, retirées. Le toit et les étages tiennent toujours.
    oter({ quoi, k, ref, b }) {
      const o = liste.find(q => q.b === b); if (!o) return []; const c = k % map.cols, r = Math.floor(k / map.cols), p = o.plages.get(ref || c + ',' + r); if (!p) return [];
      if (quoi === 'vitre') { vitrer(o, c, r, p); return []; }
      return [o.coque, o.interieur, o.lot, o.jour].flatMap((m, i) => (m ? effacerBoites(m, p[0][i], p[1][i], o.HH) : []));
    },
    sync(state, dt) {
      if (!g || state.map !== map) { sombre = chezLui = 0; return; }
      const J = state.joueurs || [state.player], chez = J.map(p => (p.toit ? null : chezQui(map, p.x, p.y))), ici = chez.find(b => b) || null, la = b => chez.includes(b); t += dt;   // sur le toit d'une boutique, il n'est pas dedans
      sombre += ((ici && chez.every(b => b === ici) ? 1 : 0) - sombre) * (dt ? Math.min(1, dt * 6) : 1); chezLui += ((ici ? 1 : 0) - chezLui) * (dt ? Math.min(1, dt * 6) : 1);
      const feu = .8 + .2 * Math.sin(t * 11) * Math.sin(t * 6.7);
      const h = state.rogue ? state.rogue.heure : 13, clarte = .06 + .94 * Math.max(0, Math.min(1, (h - 5.5) / 2, (20.5 - h) / 2.5));   // le jour aux carreaux
      for (const o of liste) {
        const noir = sansLumiere(o.b); if (o.jour) o.jour.material.color.setScalar(noir ? Math.min(clarte, .1) : clarte);   // sans courant : ses fenêtres sont bouchées
        if (o.b.parent) { o.G.visible = la(o.b); if (o.b === ici) { if (ouvert !== o) { if (ouvert) eclaircir(ouvert, 1); ouvert = o; } if (o.flammes) o.flammes.material.color.setScalar(feu); } continue; }   // un étage : rien que celui où il est
        const but = la(o.b) || o.b.rase || o.b.dedale || chez.some(b => b && devant(o.b, b)) ? 0 : 1; o.b.masse = !but && !la(o.b) && !o.b.dedale; o.coque.visible = !(o.dalle.visible = o.b.masse);
        o.interieur.visible = !o.b.masse && J.some(p => Math.hypot(o.x - p.x, o.z - p.y) < o.r + PRES); if (o.jour) o.jour.visible = o.interieur.visible; if (o.flammes) { o.flammes.visible = o.interieur.visible; o.flammes.material.color.setScalar(feu); }
        if (o.b === ici && ouvert !== o) { if (ouvert) eclaircir(ouvert, 1); ouvert = o; }
        if (o !== ouvert) eclaircir(o, noir && o.b.dedale && !la(o.b) ? DU_DEHORS : 1 + Math.max(la(o.b) ? CLAIR : 0, o.b.percee ? PERCEE * clarte : 0, APERCU * (o.b.vue || 0)));
        if (o.k === but) continue;
        o.k = dt ? Math.max(0, Math.min(1, o.k + (but ? dt : -dt) / FONDU)) : but; o.b.ferme = o.k; o.dessus.visible = o.k > .01; for (const m of o.mats) m.opacity = o.k;
      }
      if (ouvert) eclaircir(ouvert, sansLumiere(ouvert.b) ? (ouvert.b.dedale ? DU_DEHORS + (1 - DU_DEHORS) * chezLui : 1) : 1 + (ouvert.b.etage < 0 ? 0 : Math.max(CLAIR * chezLui, APERCU * (ouvert.b.vue || 0))));
    },
  };
}
