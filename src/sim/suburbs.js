// Les suburbs : première carte du mode roguelite, un quartier pavillonnaire de la côte Est, assemblé par blocs à partir
// d'une graine (docs/game-design/chevrotine-roguelite.md, section 4). Pur : ni DOM ni Math.random ; la même graine
// redonne la même carte.
//
// Une grille de NX × NY blocs de BLOC × BLOC cases (2 m la case), entourée d'une marge de MARGE cases (rivière, bois et
// grillage). Chaque bloc a des ouvertures au milieu de ses bords : rue (chaussée de 4 cases entre deux trottoirs, cases 7
// à 12 du bord) ou sentier (cases 9 et 10, un trou dans le grillage). Deux blocs voisins sont reliés si leurs ouvertures
// se répondent ; sinon une haie les sépare.
//
// La carte a le format de Bressuire (city.js) : le rendu de la ville l'affiche tel quel. En plus :
//   mode 'roguelite', seed, nom
//   blocs      [{ k, bx, by, ox, oy (case du coin haut gauche), ouv { N, E, S, W : 'rue' | 'sentier' | null }, role, lieu }]
//              role : 'depart' | 'objectif' | 'sortie' | 'rare' | '' ; lieu : clé de LIEUX (bloc rare)
//   zombies    [{ x, y [u], type, ang }] : placés au départ, calmes
//   conteneurs [{ id, x, y [u], sorte, nom, duree [s], bruit [m], alarme (chance 0…1), butin [{ k, n, id }], voiture (rang) }]
//   objectif   { x, y [u] } (le corps du voisin, qui a les clés) ; sortie { x, y [u] } (le pick-up, devant le barrage)
//   pickup     rang du pick-up dans cars ; barrage : rangs des voitures du barrage
import { TILE_VILLE } from './city.js';

export const BLOC = 20, NX = 5, NY = 4, MARGE = 3;
const T = TILE_VILLE;
const COTES = ['N', 'E', 'S', 'W'], DIR = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const R0 = 7, R1 = 12;                               // bande de la rue (trottoirs compris), cases du bloc
const C0 = 8, C1 = 11;                               // chaussée
const S0 = 9, S1 = 10;                               // sentier
const VOIT_L = 2.2, VOIT_l = .9, VOIT_PV = 260;      // cases (city.js : 4,4 m × 1,8 m)
// Types de case (arena.js)
const SOL = 0, BATI = 1, ROUTE = 2, PAVE = 3, HERBE = 4, EAU = 5, MUR = 6, TROTTOIR = 7, VOITURE = 8, BOIS = 9, ARBRE = 10, HAIE = 11;

export const RUES_H = ['Maple Street', 'Elm Street', 'Linden Street', 'Chestnut Street'];
export const RUES_V = ['Oak Avenue', 'Birch Avenue', 'Willow Avenue', 'Cedar Avenue', 'Hawthorn Avenue'];
const IMPASSES = ['Juniper Court', 'Laurel Court', 'Aspen Court', 'Holly Court', 'Spruce Court', 'Sumac Court'];
export const LIEUX = { gunshop: 'GUN SHOP', drugstore: 'DRUGSTORE', sherif: 'SHERIFF', epicerie: 'GROCERY' };
const COULEURS = ['#2f5f9e', '#d9d9d9', '#3c3f45', '#5f7d4a', '#8c8f94', '#1f2a3a', '#7a2f4f', '#c9c3b5', '#e0b13a'];
export const COULEUR_PICKUP = '#b83a32';

// Conteneurs : nom affiché, durée de la fouille [s], bruit [m], chance d'alarme.
export const SORTES = {
  voiture: { nom: 'la voiture', duree: 2.5, bruit: 8, alarme: .12 },
  maison: { nom: 'la maison', duree: 3, bruit: 2 },
  caisse: { nom: 'la caisse', duree: 1.2, bruit: 1 },
  garage: { nom: 'l’établi du garage', duree: 1.5, bruit: 2 },
  cadavre: { nom: 'le corps', duree: 2, bruit: 0 },
  voisin: { nom: 'le corps du voisin', duree: 2, bruit: 0 },
  gunshop: { nom: 'le gun shop', duree: 4, bruit: 4 },
  drugstore: { nom: 'le drugstore', duree: 4, bruit: 3 },
  sherif: { nom: 'le poste du shérif', duree: 4, bruit: 3 },
  epicerie: { nom: 'l’épicerie', duree: 4, bruit: 3 },
  pickup: { nom: 'le pick-up', duree: 1.5, bruit: 0 },
};

// mulberry32 : suite de tirages 0…1 fixée par la graine.
export function graine(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- squelette ----------
// Arbre couvrant tiré au hasard depuis le départ (de longs couloirs), deux boucles en plus. Départ et sortie sur deux
// bords opposés ; l'objectif au bloc le plus loin des deux ; les lieux rares d'abord dans les culs-de-sac.
export function squelette(rng) {
  const n = NX * NY, id = (x, y) => y * NX + x;
  const voisins = k => {
    const x = k % NX, y = Math.floor(k / NX), out = [];
    for (const c of COTES) { const X = x + DIR[c][0], Y = y + DIR[c][1]; if (X >= 0 && Y >= 0 && X < NX && Y < NY) out.push([c, id(X, Y)]); }
    return out;
  };
  const cle = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`), liens = new Map();
  const gauche = rng() < .5;
  const depart = id(gauche ? 0 : NX - 1, Math.floor(rng() * NY)), sortie = id(gauche ? NX - 1 : 0, Math.floor(rng() * NY));
  const vu = new Uint8Array(n), pile = [depart]; vu[depart] = 1;
  while (pile.length) {
    const k = pile[pile.length - 1], libres = voisins(k).filter(([, v]) => !vu[v]);
    if (!libres.length) { pile.pop(); continue; }
    const v = libres[Math.floor(rng() * libres.length)][1];
    vu[v] = 1; liens.set(cle(k, v), 'rue'); pile.push(v);
  }
  for (let t = 0, mis = 0; t < 80 && mis < 2; t++) {
    const k = Math.floor(rng() * n), vs = voisins(k), v = vs[Math.floor(rng() * vs.length)][1];
    if (!liens.has(cle(k, v))) { liens.set(cle(k, v), 'rue'); mis++; }
  }
  const distances = s => {
    const d = new Array(n).fill(Infinity), file = [s]; d[s] = 0;
    while (file.length) { const k = file.shift(); for (const [, v] of voisins(k)) if (liens.has(cle(k, v)) && d[v] === Infinity) { d[v] = d[k] + 1; file.push(v); } }
    return d;
  };
  const dD = distances(depart), dS = distances(sortie);
  let objectif = -1, mieux = -1;
  for (let k = 0; k < n; k++) {
    if (k === depart || k === sortie) continue;
    const s = Math.min(dD[k], dS[k]) * 10 + dD[k] + rng();
    if (s > mieux) { mieux = s; objectif = k; }
  }
  // un lien sur quatre environ devient un sentier, jamais autour du départ ni de la sortie
  for (const c of [...liens.keys()].sort()) {
    const [a, b] = c.split('|').map(Number);
    if (a === depart || b === depart || a === sortie || b === sortie) continue;
    if (rng() < .28) liens.set(c, 'sentier');
  }
  const degre = k => voisins(k).filter(([, v]) => liens.has(cle(k, v))).length;
  const autres = [];
  for (let k = 0; k < n; k++) if (k !== depart && k !== sortie && k !== objectif) autres.push([degre(k) + rng() * .9, k]);
  autres.sort((a, b) => a[0] - b[0]);
  const lieux = ['gunshop', 'drugstore', rng() < .5 ? 'sherif' : 'epicerie'];
  const rares = new Map(lieux.map((l, i) => [autres[i][1], l]));
  const ouvertures = k => {
    const o = { N: null, E: null, S: null, W: null };
    for (const [c, v] of voisins(k)) o[c] = liens.get(cle(k, v)) || null;
    return o;
  };
  return { depart, sortie, objectif, rares, ouvertures, coteSortie: gauche ? 'E' : 'W', liens, dD };
}

// ---------- carte ----------
// measureText(texte, taille) → largeur en px (le rendu la fournit ; sans elle, une estimation).
// quartier : rang dans la partie ; à partir du deuxième, plus de groupes de zombies et plus de coureurs.
export function buildSuburbs(seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 1) {
  const rng = graine(seed), sq = squelette(rng);
  const cols = NX * BLOC + 2 * MARGE, rows = NY * BLOC + 2 * MARGE;
  const grid = new Uint8Array(cols * rows).fill(HERBE), bid = new Uint16Array(cols * rows), carAt = new Uint16Array(cols * rows);
  const bHgt = [0], bNat = [0], buildings = [], trees = [], lamps = [], cars = [], labels = [], streetSegs = [], roads = [];
  const conteneurs = [], zombies = [], blocs = [];
  const idx = (c, r) => r * cols + c, dans = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows;
  const lire = (c, r) => (dans(c, r) ? grid[idx(c, r)] : MUR);
  const poser = (c, r, t) => { if (dans(c, r)) grid[idx(c, r)] = t; };
  const remplir = (c0, r0, w, h, t) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) poser(c, r, t); };
  const alea = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const unDe = l => l[Math.floor(rng() * l.length)];

  function arbre(c, r) {
    if (!dans(c, r)) return;
    poser(c, r, ARBRE);
    trees.push({ x: (c + .5 + (rng() - .5) * .3) * T, y: (r + .5 + (rng() - .5) * .3) * T, s: .8 + rng() * .5, v: Math.floor(rng() * 3) });
  }
  function batiment(c0, r0, w, h, hauteur, nat) {
    const id = buildings.length + 1;
    bHgt[id] = hauteur; bNat[id] = nat;
    buildings.push({ id, h: hauteur, nat, pts: [[c0, r0], [c0 + w, r0], [c0 + w, r0 + h], [c0, r0 + h]] });
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) { poser(c, r, BATI); bid[idx(c, r)] = id; }
    return id;
  }
  // Voiture garée : centre (cx, cy) [cases], horizontale ou verticale ; ses deux cases doivent être libres de passage.
  function voiture(cx, cy, horizontale, sens, couleur = unDe(COULEURS), fouillable = true) {
    const cells = horizontale ? [[Math.floor(cx - .5), Math.floor(cy)], [Math.floor(cx + .5), Math.floor(cy)]] : [[Math.floor(cx), Math.floor(cy - .5)], [Math.floor(cx), Math.floor(cy + .5)]];
    if (cells.some(([c, r]) => ![ROUTE, PAVE, TROTTOIR, HERBE, SOL].includes(lire(c, r)))) return -1;
    const n = cars.length;
    for (const [c, r] of cells) { poser(c, r, VOITURE); carAt[idx(c, r)] = n + 1; }
    cars.push({ x: cx * T, y: cy * T, ang: (horizontale ? 0 : Math.PI / 2) + (sens < 0 ? Math.PI : 0), L: VOIT_L * T, Wd: VOIT_l * T, color: couleur, hp: VOIT_PV, cells: cells.map(([c, r]) => idx(c, r)) });
    if (fouillable) conteneur('voiture', cx, cy, { voiture: n });
    return n;
  }
  function conteneur(sorte, c, r, plus = {}) {
    const s = SORTES[sorte];
    const o = { id: conteneurs.length, x: c * T, y: r * T, sorte, nom: s.nom, duree: s.duree, bruit: s.bruit, alarme: s.alarme || 0, butin: butin(sorte), ...plus };
    conteneurs.push(o);
    return o;
  }
  function butin(sorte) {
    const b = [], si = p => rng() < p;
    const dollars = (a, z) => b.push({ k: 'dollars', n: alea(a, z) });
    switch (sorte) {
      case 'voiture': if (si(.45)) b.push({ k: 'cartouches', n: alea(1, 2) }); if (si(.3)) dollars(5, 25); if (si(.25)) b.push({ k: 'pansement', n: 1 }); if (si(.05)) b.push({ k: 'grenade', n: 1 }); break;
      case 'maison': if (si(.6)) b.push({ k: 'nourriture', n: 1 }); if (si(.35)) b.push({ k: 'pansement', n: 1 }); if (si(.5)) dollars(5, 30); if (si(.12)) b.push({ k: 'bandage', n: 1 }); if (si(.15)) b.push({ k: 'cartouches', n: alea(1, 2) }); break;
      case 'caisse': if (si(.35)) b.push({ k: 'cartouches', n: alea(1, 3) }); if (si(.3)) b.push({ k: 'pansement', n: 1 }); if (si(.3)) b.push({ k: 'nourriture', n: 1 }); if (si(.3)) dollars(3, 15); break;
      case 'cadavre': dollars(10, 40); b.push({ k: 'cartouches', n: alea(2, 3) }); if (si(.5)) b.push({ k: 'bandage', n: 1 }); if (si(.3)) b.push({ k: 'arme', id: 'pistol', n: 6 }); break;
      case 'gunshop': b.push({ k: 'arme', id: 'pistol', n: 18 }, { k: 'cartouches', n: alea(4, 6) }, { k: 'grenade', n: 1 }); break;
      case 'drugstore': b.push({ k: 'trousse', n: 1 }, { k: 'bandage', n: 2 }, { k: 'pansement', n: 2 }); break;
      case 'sherif': b.push({ k: 'arme', id: 'pistol', n: 12 }, { k: 'bandage', n: 1 }); dollars(20, 50); break;
      case 'epicerie': b.push({ k: 'nourriture', n: 3 }); dollars(20, 60); break;
      case 'garage': b.push({ k: 'arme', id: unDe(['bat', 'pied', 'barre']), n: 1 }); if (si(.5)) b.push({ k: 'cartouches', n: 1 }); break;
      case 'voisin': b.push({ k: 'cles', n: 1 }); dollars(5, 20); break;
      default: break;
    }
    return b;
  }

  // ---------- bords de la carte ----------
  const coteRiviere = rng() < .5 ? 'N' : 'S';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = Math.min(c, r, cols - 1 - c, rows - 1 - r);
    if (d >= MARGE) continue;
    const cote = d === r ? 'N' : d === rows - 1 - r ? 'S' : d === c ? 'W' : 'E';
    if (d === 0) poser(c, r, MUR);
    else if (cote === coteRiviere) poser(c, r, EAU);
    else if (d === MARGE - 1) poser(c, r, HAIE);
    else poser(c, r, BOIS);
  }
  for (let r = 1; r < rows - 1; r += 3) for (let c = 1; c < cols - 1; c += 3) if (lire(c, r) === BOIS && rng() < .6) arbre(c, r);

  // ---------- blocs ----------
  for (let k = 0; k < NX * NY; k++) {
    const bx = k % NX, by = Math.floor(k / NX), ox = MARGE + bx * BLOC, oy = MARGE + by * BLOC, ouv = sq.ouvertures(k);
    if (k === sq.sortie) ouv[sq.coteSortie] = 'rue';   // la bretelle, vers le barrage
    const role = k === sq.depart ? 'depart' : k === sq.sortie ? 'sortie' : k === sq.objectif ? 'objectif' : sq.rares.has(k) ? 'rare' : '';
    blocs.push({ k, bx, by, ox, oy, ouv, role, lieu: sq.rares.get(k) || null });
  }
  const L = (b, c, r) => [b.ox + c, b.oy + r];        // case du bloc → case de la carte
  const enL = (b, c, r, t) => poser(b.ox + c, b.oy + r, t);
  const lireL = (b, c, r) => lire(b.ox + c, b.oy + r);

  // haies entre blocs voisins (côtés E et S de chaque bloc), sauf aux ouvertures
  for (const b of blocs) {
    for (const cote of ['E', 'S']) {
      const voisin = cote === 'E' ? b.bx < NX - 1 : b.by < NY - 1;
      if (!voisin) continue;
      const o = b.ouv[cote], [a, z] = o === 'rue' ? [R0, R1] : o === 'sentier' ? [S0, S1] : [99, -1];
      for (let i = 0; i < BLOC; i++) {
        if (i >= a && i <= z) continue;
        if (cote === 'E') enL(b, BLOC - 1, i, HAIE); else enL(b, i, BLOC - 1, HAIE);
      }
    }
  }

  // Bande allant du bord `cote` jusqu'au carré central (exclu), de lo à hi en travers.
  const bande = (b, cote, lo, hi, t) => {
    for (let i = lo; i <= hi; i++) for (let j = 0; j < R0; j++) {
      const [c, r] = cote === 'N' ? [i, j] : cote === 'S' ? [i, BLOC - 1 - j] : cote === 'W' ? [j, i] : [BLOC - 1 - j, i];
      enL(b, c, r, t);
    }
  };
  for (const b of blocs) {
    const rues = COTES.filter(c => b.ouv[c] === 'rue'), sentiers = COTES.filter(c => b.ouv[c] === 'sentier');
    b.rues = rues;
    if (rues.length) {
      remplir(b.ox + R0, b.oy + R0, R1 - R0 + 1, R1 - R0 + 1, TROTTOIR);
      for (const c of rues) bande(b, c, R0, R1, TROTTOIR);
      remplir(b.ox + C0, b.oy + C0, C1 - C0 + 1, C1 - C0 + 1, ROUTE);
      for (const c of rues) bande(b, c, C0, C1, ROUTE);
      if (rues.length === 1) {                       // cul-de-sac : la place pour faire demi-tour
        for (let r = 4; r < 16; r++) for (let c = 4; c < 16; c++) {
          const d = Math.hypot(c + .5 - 10, r + .5 - 10);
          if (d <= 4) enL(b, c, r, ROUTE); else if (d <= 5 && lireL(b, c, r) !== ROUTE) enL(b, c, r, TROTTOIR);
        }
      }
    }
    for (const c of sentiers) {
      for (let i = S0; i <= S1; i++) for (let j = 0; j <= 10; j++) {
        const [x, y] = c === 'N' ? [i, j] : c === 'S' ? [i, BLOC - 1 - j] : c === 'W' ? [j, i] : [BLOC - 1 - j, i];
        const t = lireL(b, x, y);
        if (t === TROTTOIR || t === ROUTE) break;
        enL(b, x, y, PAVE);
      }
    }
    // rues : tronçons, noms, lampadaires, voitures garées
    for (const c of rues) {
      const [dx, dy] = DIR[c], cx = b.ox + 10, cy = b.oy + 10, ex = cx + dx * 10, ey = cy + dy * 10;
      const nom = rues.length === 1 ? IMPASSES[b.k % IMPASSES.length] : c === 'N' || c === 'S' ? RUES_V[b.bx] : RUES_H[b.by];
      streetSegs.push([cx, cy, ex, ey, nom]);
      roads.push({ cls: 3, pts: [[cx, cy], [ex, ey]], demi: 2, demiT: 3, nom });
      const cote = (b.k + COTES.indexOf(c)) % 2 ? R0 : R1;   // trottoir du lampadaire
      const [lc, lr] = c === 'N' ? [cote, 3] : c === 'S' ? [cote, 16] : c === 'W' ? [3, cote] : [16, cote];
      lamps.push({ x: (b.ox + lc + .5) * T, y: (b.oy + lr + .5) * T });
      if (rng() < .45 && !(b.role === 'sortie' && c === sq.coteSortie)) {
        const voie = rng() < .5 ? C0 : C1, pos = 2 + rng() * 2.5, v = c === 'N' || c === 'S';
        const along = c === 'N' || c === 'W' ? pos + 1 : BLOC - 1 - pos;
        if (v) voiture(b.ox + voie + .5, b.oy + along, false, rng() < .5 ? 1 : -1);
        else voiture(b.ox + along, b.oy + voie + .5, true, rng() < .5 ? 1 : -1);
      }
    }
  }

  // la sortie : la bretelle traverse la marge jusqu'au barrage de la Garde nationale ; le pick-up attend devant
  const bs = blocs[sq.sortie], est = sq.coteSortie === 'E';
  const marge0 = est ? cols - MARGE : 1, ligne = bs.oy;
  for (let c = marge0; c < marge0 + MARGE - 1; c++) for (let i = R0; i <= R1; i++) poser(c, ligne + i, i >= C0 && i <= C1 ? ROUTE : TROTTOIR);
  const colBarrage = est ? cols - 2 : 1;
  poser(colBarrage, ligne + R0, MUR); poser(colBarrage, ligne + R1, MUR);
  const barrage = [voiture(colBarrage + .5, ligne + C0 + 1, false, 1, '#1f2a3a', false), voiture(colBarrage + .5, ligne + C1, false, -1, '#d9d9d9', false)];
  const xPick = est ? bs.ox + 15 : bs.ox + 5, yPick = ligne + 9.5;
  const pickup = voiture(xPick, yPick, true, est ? 1 : -1, COULEUR_PICKUP, false);
  const sortie = conteneur('pickup', xPick, yPick);
  sortie.butin = [];
  { const seg = [est ? bs.ox + 20 : bs.ox, ligne + 10, est ? cols - 1 : 1, ligne + 10, RUES_H[bs.by]];
    streetSegs.push(seg); roads.push({ cls: 3, pts: [[seg[0], seg[1]], [seg[2], seg[3]]], demi: 2, demiT: 3, nom: seg[4] }); }

  // ---------- parcelles ----------
  // Sous-zones du bloc : 3 × 3 (coins 7 × 7, bords 6 × 7, centre 6 × 6). Les bords ouverts d'une rue et le centre
  // (s'il y a une rue) sont la chaussée ; les autres reçoivent une maison, un jardin ou un lieu rare.
  const SPANS = [[0, 7], [7, 6], [13, 7]];
  const COTE_ZONE = { '1,0': 'N', '2,1': 'E', '1,2': 'S', '0,1': 'W' };
  const maisons = [];
  for (const b of blocs) {
    const routeZone = (i, j) => {
      if (i === 1 && j === 1) return b.rues.length > 0;
      const c = COTE_ZONE[`${i},${j}`];
      return !!c && b.ouv[c] === 'rue';
    };
    const zones = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      if (routeZone(i, j)) continue;
      const c = COTE_ZONE[`${i},${j}`], jardin = (c && b.ouv[c] === 'sentier') || (i === 1 && j === 1);
      const faces = [];
      for (const d of COTES) { const I = i + DIR[d][0], J = j + DIR[d][1]; if (I >= 0 && J >= 0 && I < 3 && J < 3 && routeZone(I, J)) faces.push(d); }
      zones.push({ i, j, x: SPANS[i][0], y: SPANS[j][0], w: SPANS[i][1], h: SPANS[j][1], jardin, face: faces.length ? unDe(faces) : null });
    }
    // lieu rare : la bande d'un bord fermé, face au centre, si elle existe ; sinon un coin
    if (b.lieu) {
      const bandeLibre = b.rues.length ? COTES.filter(c => !b.ouv[c]) : [];
      if (bandeLibre.length) {
        const c = unDe(bandeLibre);
        for (let z = zones.length - 1; z >= 0; z--) { const q = zones[z]; if ((c === 'N' && q.j === 0) || (c === 'S' && q.j === 2) || (c === 'W' && q.i === 0) || (c === 'E' && q.i === 2)) zones.splice(z, 1); }
        lieuRare(b, c);
      } else {
        const q = zones.find(z => z.face && z.i !== 1 && z.j !== 1) || zones.find(z => z.face);
        if (q) { zones.splice(zones.indexOf(q), 1); boutique(b, q); }
      }
    }
    for (const q of zones) {
      if (q.jardin || !q.face) jardin(b, q);
      else { const m = maison(b, q); if (m) maisons.push(m); else jardin(b, q); }
    }
  }

  function jardin(b, q) {
    for (let t = 0; t < 2; t++) {
      const c = q.x + 1 + Math.floor(rng() * (q.w - 2)), r = q.y + 1 + Math.floor(rng() * (q.h - 2));
      if (lireL(b, c, r) === HERBE && voisinsHerbe(b, c, r)) arbre(...L(b, c, r));
    }
    if (rng() < .5) {
      for (let t = 0; t < 6; t++) {
        const c = q.x + 1 + Math.floor(rng() * (q.w - 2)), r = q.y + 1 + Math.floor(rng() * (q.h - 2));
        if (lireL(b, c, r) === HERBE) { conteneur('caisse', b.ox + c + .5, b.oy + r + .5); break; }
      }
    }
  }
  function voisinsHerbe(b, c, r) {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const t = lireL(b, c + dc, r + dr); if (t !== HERBE && t !== HAIE && t !== BOIS) return false; }
    return true;
  }
  // Rectangle entièrement en herbe ?
  function libre(b, c0, r0, w, h) { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (lireL(b, c, r) !== HERBE) return false; return true; }

  // Maison : au fond de la parcelle, face à la rue ; allée sur un côté (parfois une voiture), arbre devant ou derrière.
  function maison(b, q) {
    const vertical = q.face === 'N' || q.face === 'S';   // la rue est au nord ou au sud
    const ix = q.x + 1, iy = q.y + 1, iw = q.w - 2, ih = q.h - 2;
    const type = unDe(['colonial', 'cape', 'ranch', 'colonial', 'cape']);
    const prof = type === 'ranch' ? 3 : 4, haut = type === 'colonial' ? 8.5 : type === 'cape' ? 6.5 : 4.5;
    const alleeAvant = rng() < .5;                   // allée à gauche (ou en haut) de la maison
    let hx, hy, hw, hh, ax, ay, aw, ah;
    if (vertical) {
      hw = iw - 1; hh = prof; hx = alleeAvant ? ix + 1 : ix; hy = q.face === 'N' ? iy + ih - prof : iy;
      ax = alleeAvant ? ix : ix + iw - 1; aw = 1; ay = q.face === 'N' ? q.y : hy; ah = q.face === 'N' ? hy + hh - q.y : q.y + q.h - hy;
    } else {
      hh = ih - 1; hw = prof; hy = alleeAvant ? iy + 1 : iy; hx = q.face === 'W' ? ix + iw - prof : ix;
      ay = alleeAvant ? iy : iy + ih - 1; ah = 1; ax = q.face === 'W' ? q.x : hx; aw = q.face === 'W' ? hx + hw - q.x : q.x + q.w - hx;
    }
    if (!libre(b, hx, hy, hw, hh)) return null;
    const id = batiment(b.ox + hx, b.oy + hy, hw, hh, haut, 0);
    for (let r = ay; r < ay + ah; r++) for (let c = ax; c < ax + aw; c++) if (lireL(b, c, r) === HERBE) enL(b, c, r, PAVE);
    // porte : au milieu de la façade
    const [dx, dy] = DIR[q.face];
    const px = b.ox + hx + hw / 2 + dx * (hw / 2 + .45), py = b.oy + hy + hh / 2 + dy * (hh / 2 + .45);
    const porte = conteneur('maison', px, py);
    // voiture dans l'allée, côté rue
    if (rng() < .45) {
      if (vertical) { const r = q.face === 'N' ? q.y + 1 : q.y + q.h - 2; voiture(b.ox + ax + .5, b.oy + r, false, q.face === 'N' ? 1 : -1); }
      else { const c = q.face === 'W' ? q.x + 1 : q.x + q.w - 2; voiture(b.ox + c, b.oy + ay + .5, true, q.face === 'W' ? 1 : -1); }
    }
    // arbre : un coin de la parcelle du côté opposé à l'allée
    if (rng() < .6) {
      const c = vertical ? (alleeAvant ? q.x + q.w - 1 : q.x) : (q.face === 'W' ? q.x + q.w - 1 : q.x);
      const r = vertical ? (q.face === 'N' ? q.y + q.h - 1 : q.y) : (alleeAvant ? q.y + q.h - 1 : q.y);
      if (lireL(b, c, r) === HERBE) arbre(...L(b, c, r));
    }
    return { b, q, id, porte, hx, hy, hw, hh, ax, ay, aw, ah };
  }

  // Lieu rare sur toute une bande de bord (20 × 7) : bâtiment plat, parking devant, une voiture, son nom au sol.
  function lieuRare(b, cote) {
    const lieu = b.lieu, horizontale = cote === 'N' || cote === 'S';
    let x, y, w, h, px, py, pw, ph;
    if (horizontale) { w = 14; h = 4; x = 3; y = cote === 'N' ? 1 : BLOC - 1 - 4; px = 2; pw = 16; ph = 2; py = cote === 'N' ? 5 : BLOC - 1 - 6; }
    else { w = 4; h = 14; y = 3; x = cote === 'W' ? 1 : BLOC - 1 - 4; py = 2; ph = 16; pw = 2; px = cote === 'W' ? 5 : BLOC - 1 - 6; }
    for (let r = py; r < py + ph; r++) for (let c = px; c < px + pw; c++) if (lireL(b, c, r) === HERBE) enL(b, c, r, PAVE);
    batiment(b.ox + x, b.oy + y, w, h, lieu === 'sherif' ? 6 : 4.5, 3);
    const face = { N: 'S', S: 'N', W: 'E', E: 'W' }[cote], [dx, dy] = DIR[face];
    const cx = b.ox + x + w / 2 + dx * (w / 2 + .45), cy = b.oy + y + h / 2 + dy * (h / 2 + .45);
    conteneur(lieu, cx, cy, { lieu });
    if (horizontale) voiture(b.ox + 5, b.oy + py + .5, true, 1, lieu === 'sherif' ? '#1f2a3a' : unDe(COULEURS));
    else voiture(b.ox + px + .5, b.oy + 5, false, 1, lieu === 'sherif' ? '#1f2a3a' : unDe(COULEURS));
    etiquette(LIEUX[lieu], horizontale ? b.ox + 12 : b.ox + px + 1, horizontale ? b.oy + py + 1 : b.oy + 12, horizontale ? 0 : Math.PI / 2);
  }
  // Lieu rare dans un seul coin : petite boutique.
  function boutique(b, q) {
    const vertical = q.face === 'N' || q.face === 'S', w = vertical ? 5 : 3, h = vertical ? 3 : 5;
    const x = vertical ? q.x + 1 : q.face === 'W' ? q.x + q.w - 1 - w : q.x + 1;
    const y = vertical ? (q.face === 'N' ? q.y + q.h - 1 - h : q.y + 1) : q.y + 1;
    if (!libre(b, x, y, w, h)) { jardin(b, q); return; }
    batiment(b.ox + x, b.oy + y, w, h, 4.5, 3);
    const [dx, dy] = DIR[q.face];
    conteneur(b.lieu, b.ox + x + w / 2 + dx * (w / 2 + .45), b.oy + y + h / 2 + dy * (h / 2 + .45), { lieu: b.lieu });
  }
  function etiquette(nom, tx, ty, ang) {
    const fs = Math.round(T * .6), w = measureText(nom, fs) + nom.length * 3;
    labels.push({ tx, ty, x: tx * T, y: ty * T, ang, name: nom, fs, w });
  }
  // noms des rues : au milieu des tronçons
  for (const s of streetSegs) {
    const [x0, y0, x1, y1, nom] = s, len = Math.hypot(x1 - x0, y1 - y0), name = nom.toUpperCase(), fs = Math.round(T * .6);
    const tw = (measureText(name, fs) + name.length * 3) / T;
    if (len < tw * .8) continue;
    let ang = Math.atan2(y1 - y0, x1 - x0); if (ang > Math.PI / 2) ang -= Math.PI; if (ang <= -Math.PI / 2) ang += Math.PI;
    const x = (x0 + x1) / 2 + .02, y = (y0 + y1) / 2 + .02;   // .02 : jamais pile sur une limite de case
    if (labels.some(l => Math.hypot(l.tx - x, l.ty - y) < 8)) continue;
    labels.push({ tx: x, ty: y, x: x * T, y: y * T, ang, name, fs, w: tw * T });
  }

  // ---------- peuplement ----------
  const bd = blocs[sq.depart], start = [(bd.ox + 10) * T, (bd.oy + 10) * T];
  // l'arme contondante : l'établi d'un garage, au départ ou à côté
  const proches = maisons.filter(m => m.b.k === sq.depart);
  const garage = (proches.length ? proches : maisons.slice().sort((a, b) => dist(a.porte) - dist(b.porte)))[0];
  function dist(o) { return Math.hypot(o.x - start[0], o.y - start[1]); }
  if (garage) {
    const m = garage, cx = m.b.ox + m.ax + m.aw / 2, cy = m.b.oy + m.ay + m.ah / 2;
    conteneur('garage', cx, cy);
  } else conteneur('garage', bd.ox + 10.5, bd.oy + 8.5);
  // les clés : le corps du voisin, devant une maison du bloc de l'objectif
  const bo = blocs[sq.objectif], chez = maisons.filter(m => m.b.k === sq.objectif);
  let voisin;
  if (chez.length) { const m = unDe(chez), [dx, dy] = DIR[m.q.face]; voisin = conteneur('voisin', m.porte.x / T + dx * .9 + (rng() - .5) * .6, m.porte.y / T + dy * .9); }
  else voisin = conteneur('voisin', bo.ox + 10.5, bo.oy + 10.5);
  // trois survivants morts, ailleurs
  const loin = blocs.filter(b => b.role !== 'depart');
  for (let i = 0; i < 3; i++) {
    const b = unDe(loin);
    for (let t = 0; t < 30; t++) {
      const c = 1 + Math.floor(rng() * 18), r = 1 + Math.floor(rng() * 18), ty = lireL(b, c, r);
      if (ty === HERBE || ty === PAVE || ty === TROTTOIR) { conteneur('cadavre', b.ox + c + .5, b.oy + r + .5); break; }
    }
  }
  // la montre : rare, dans une voiture ou une maison loin du départ
  if (rng() < .8) {
    const l = conteneurs.filter(o => (o.sorte === 'voiture' || o.sorte === 'maison') && dist(o) > 20 * T);
    if (l.length) unDe(l).butin.push({ k: 'montre', n: 1 });
  }
  // zombies : isolés ou en petits groupes, jamais près du départ ; plus nombreux autour de l'objectif et des lieux rares
  const marchable = t => t === HERBE || t === ROUTE || t === TROTTOIR || t === PAVE || t === SOL;
  for (const b of blocs) {
    if (b.role === 'depart') continue;
    const groupes = alea(1, 2) + (b.role === 'objectif' || b.role === 'rare' ? 1 : 0) + (quartier > 1 && rng() < (quartier - 1) * .3 ? 1 : 0);
    for (let g = 0; g < groupes; g++) {
      const taille = rng() < .7 ? 1 : rng() < .83 ? 2 : 3;
      for (let t = 0; t < 30; t++) {
        const c = 1 + Math.floor(rng() * 18), r = 1 + Math.floor(rng() * 18);
        if (!marchable(lireL(b, c, r))) continue;
        const x = (b.ox + c + .5) * T, y = (b.oy + r + .5) * T;
        if (Math.hypot(x - start[0], y - start[1]) < 16 * T) continue;
        for (let z = 0; z < taille; z++) {
          const zx = x + (z ? (rng() - .5) * 1.6 * T : 0), zy = y + (z ? (rng() - .5) * 1.6 * T : 0);
          if (!marchable(lire(Math.floor(zx / T), Math.floor(zy / T)))) continue;
          zombies.push({ x: zx, y: zy, type: rng() < .12 + .04 * (quartier - 1) ? 'runner' : 'zombie', ang: rng() * Math.PI * 2 });
        }
        break;
      }
    }
  }

  return {
    id: 'suburbs', name: 'Suburbs', nom: 'LES SUBURBS', mode: 'roguelite', seed, cols, rows, tile: T, spawnMode: 'roam', fieldMax: 75,
    start, spawns: [], barrels: [],
    grid, bid, bHgt, bNat, buildings, trees, lamps, cars, carAt, labels, streetSegs, centerLines: [], roads,
    blocs, zombies, conteneurs, objectif: { x: voisin.x, y: voisin.y }, sortie: { x: sortie.x, y: sortie.y }, pickup, barrage, coteRiviere,
  };
}
