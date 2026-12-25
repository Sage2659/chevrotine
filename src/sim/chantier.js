// Outils communs aux générateurs de cartes du mode roguelite (suburbs.js, stripmall.js) : tirages, grille, arbres, voitures,
// bâtiments, conteneurs et leur butin. Pur : ni DOM ni Math.random.
//   graine(seed) → rng ; chantier(rng, cols, rows, measureText) → la carte en construction (tableaux au format de city.js) et de
//   quoi la remplir. Les tirages se font dans l'ordre des appels : en changer l'ordre change toutes les cartes.
import { TILE_VILLE } from './city.js';

export const T = TILE_VILLE;
export const COTES = ['N', 'E', 'S', 'W'], DIR = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
export const PART_COFFRES = .38;
// [modèle, poids] : l'Amérique roule en pick-up et en gros break.
const MODELES = [['berline', 26], ['pickup', 20], ['suv', 16], ['citadine', 13], ['fourgon', 9], ['camionnette', 7], ['sportive', 7], ['mini', 2]];
function tirerModele(rng) { let x = rng() * 100; for (const [m, p] of MODELES) if ((x -= p) < 0) return m; return 'berline'; }
const VOIT_L = 2.2, VOIT_l = .9, VOIT_PV = 260;      // cases (city.js : 4,4 m × 1,8 m)
// Types de case (arena.js)
export const SOL = 0, BATI = 1, ROUTE = 2, PAVE = 3, HERBE = 4, EAU = 5, MUR = 6, TROTTOIR = 7, VOITURE = 8, BOIS = 9, ARBRE = 10, HAIE = 11, RAYON = 12, CARRELAGE = 13, RIDEAU = 14, MOBILIER = 15, SAC = 16, GRILLAGE = 17, PALISSADE = 18, CLOISON = 19, VIDE = 20, MARITIME = 21, BARRICADE = 22, PORTE = 23, VITRE = 24;

export const COULEURS = ['#2f5f9e', '#d9d9d9', '#3c3f45', '#5f7d4a', '#8c8f94', '#1f2a3a', '#7a2f4f', '#c9c3b5', '#e0b13a'];
export const COULEUR_PICKUP = '#b83a32';

// Conteneurs : nom affiché, bruit [m], chance d'alarme ; duree [s] : seulement les gestes qui prennent du temps (le butin, lui, est immédiat).
export const MUNITIONS_X = 1.7, CARTOUCHES_X = 4;                      // cartouches et balles : le butin des tables ci-dessous, multiplié
export const SORTES = {
  voiture: { nom: 'le coffre', bruit: 8, alarme: .12 },
  placard: { nom: 'le placard', bruit: 2 },
  frigo: { nom: 'le réfrigérateur', bruit: 2 },
  armoireLinge: { nom: 'l’armoire', bruit: 2 },
  pharmacieMurale: { nom: 'l’armoire à pharmacie', bruit: 1 },
  casierArmes: { nom: 'le casier d’armes', bruit: 6 },
  caisseArmes: { nom: 'la caisse cadenassée', bruit: 6 },
  caisse: { nom: 'la caisse', bruit: 1 },
  garage: { nom: 'l’établi du garage', bruit: 2 },
  cadavre: { nom: 'le corps', bruit: 0 },
  voisin: { nom: 'le corps du voisin', bruit: 0 },
  gunshop: { nom: 'le gun shop', bruit: 4 },
  drugstore: { nom: 'le drugstore', bruit: 3 },
  sherif: { nom: 'le poste du shérif', bruit: 3 },
  epicerie: { nom: 'l’épicerie', bruit: 3 },
  pickup: { nom: 'le pick-up', duree: 1.5, bruit: 0 },
  porte: { nom: 'la porte', duree: .35, bruit: 2 },   // porte fermée (casse.js)
  leurre: { nom: 'le klaxon', bruit: 6 },            // appât sonore (chaos.js) : attire tout le quartier, une fois
  // strip mall
  rayon: { nom: 'le rayon', bruit: 2 },
  tiroir: { nom: 'la caisse enregistreuse', bruit: 4 },
  palette: { nom: 'la palette', bruit: 2 },
  benne: { nom: 'la benne', bruit: 5 },
  diner: { nom: 'le diner', bruit: 3 },
  laverie: { nom: 'le monnayeur de la laverie', bruit: 8 },
  quincaillerie: { nom: 'la quincaillerie', bruit: 4 },
  armurerie: { nom: 'le gun shop', bruit: 6 },
  station: { nom: 'la station-service', bruit: 3 },
  generateur: { nom: 'le groupe électrogène', duree: 3, bruit: 6 },
  jerrican: { nom: 'le jerrican', bruit: 1 },
  // triple-deckers (echelle : on monte sur un toit ou on en descend, rogue.js ; pillard : son corps, pillards.js)
  appart: { nom: 'l’appartement', bruit: 2 },
  superette: { nom: 'la supérette', bruit: 3 },
  alcool: { nom: 'le marchand d’alcool', bruit: 3 },
  centre: { nom: 'le centre social', bruit: 2 },
  police: { nom: 'la voiture de police', bruit: 4 },
  munitions: { nom: 'la caisse de munitions', bruit: 1 },
  pillard: { nom: 'le corps du pillard', bruit: 0 },
  echelle: { nom: 'l’escalier de secours', duree: .9, bruit: 3 },
  // downtown (escalier : on change de zone, zones.js ; glaciere : on la porte, porter.js)
  banque: { nom: 'la banque', bruit: 5 },
  cafe: { nom: 'le café', bruit: 3 },
  bureau: { nom: 'le bureau', bruit: 1 },
  pharmacie: { nom: 'la pharmacie', bruit: 3 },
  armoire: { nom: 'l’armoire à pharmacie', bruit: 2 },
  chariot: { nom: 'le chariot de soins', bruit: 1 },
  casier: { nom: 'le casier', bruit: 3 },
  distributeur: { nom: 'le distributeur', bruit: 7 },
  glaciere: { nom: 'la glacière', bruit: 0 },
  escalier: { nom: 'l’escalier', duree: .7, bruit: 1 },
  // port (propane, barriere : on les porte, porter.js ; ferry, chien : siege.js)
  maritime: { nom: 'le conteneur', bruit: 9 },
  entrepot: { nom: 'l’entrepôt', bruit: 5 },
  propane: { nom: 'la bouteille de propane', bruit: 1 },
  barriere: { nom: 'la barricade', bruit: 2 },
  ferry: { nom: 'le ferry', duree: 4, bruit: 0 },
  chien: { nom: 'le chien blessé', duree: 3, bruit: 0 },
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

export function chantier(rng, cols, rows, measureText) {
  const grid = new Uint8Array(cols * rows).fill(HERBE), bid = new Uint16Array(cols * rows), carAt = new Uint16Array(cols * rows);
  const bHgt = [0], bNat = [0], buildings = [], trees = [], lamps = [], cars = [], labels = [], conteneurs = [];
  const idx = (c, r) => r * cols + c, dans = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows;
  const lire = (c, r) => (dans(c, r) ? grid[idx(c, r)] : MUR);
  const poser = (c, r, t) => { if (dans(c, r)) grid[idx(c, r)] = t; };
  const remplir = (c0, r0, w, h, t) => { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < Math.min(cols, c0 + w); c++) poser(c, r, t); };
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
  // Un tiers des voitures ont un coffre à ouvrir (cars[n].coffre : rang du conteneur) ; modele : leur carrosserie (render/cityProps.js).
  // Voiture garée : centre (cx, cy) [cases], horizontale ou verticale ; ses deux cases doivent être libres de passage.
  function voiture(cx, cy, horizontale, sens, couleur = unDe(COULEURS), fouillable = rng() < PART_COFFRES, modele = null) {
    const cells = horizontale ? [[Math.floor(cx - .5), Math.floor(cy)], [Math.floor(cx + .5), Math.floor(cy)]] : [[Math.floor(cx), Math.floor(cy - .5)], [Math.floor(cx), Math.floor(cy + .5)]];
    if (cells.some(([c, r]) => ![ROUTE, PAVE, TROTTOIR, HERBE, SOL].includes(lire(c, r)))) return -1;
    const n = cars.length;
    for (const [c, r] of cells) { poser(c, r, VOITURE); carAt[idx(c, r)] = n + 1; }
    cars.push({ x: cx * T, y: cy * T, ang: (horizontale ? 0 : Math.PI / 2) + (sens < 0 ? Math.PI : 0), L: VOIT_L * T, Wd: VOIT_l * T, color: couleur, hp: VOIT_PV, cells: cells.map(([c, r]) => idx(c, r)), modele: modele || (couleur === COULEUR_PICKUP ? 'pickup' : tirerModele(rng)) });
    if (fouillable) cars[n].coffre = conteneur('voiture', cx - (horizontale ? sens < 0 ? -.8 : .8 : 0), cy - (horizontale ? 0 : sens < 0 ? -.8 : .8), { voiture: n }).id;
    return n;
  }
  function conteneur(sorte, c, r, plus = {}) {
    const s = SORTES[sorte];
    const o = { id: conteneurs.length, x: c * T, y: r * T, sorte, nom: s.nom, duree: s.duree || 0, bruit: s.bruit, alarme: s.alarme || 0, butin: butin(sorte), ...plus };
    conteneurs.push(o);
    return o;
  }
  function butin(sorte) {
    const b = [], si = p => rng() < p;
    const dollars = (a, z) => b.push({ k: 'dollars', n: alea(a, z) });
    switch (sorte) {
      case 'voiture': if (si(.6)) b.push({ k: 'cartouches', n: alea(1, 2) }); if (si(.45)) dollars(5, 30); if (si(.35)) b.push({ k: 'pansement', n: 1 }); if (si(.25)) b.push({ k: 'nourriture', n: 1 }); if (si(.1)) b.push({ k: 'grenade', n: 1 }); if (si(.12)) b.push({ k: 'arme', id: unDe(['bat', 'pied', 'barre']), n: 1 }); break;
      case 'placard': if (si(.35)) b.push({ k: 'nourriture', n: 1 }); if (si(.22)) b.push({ k: 'pansement', n: 1 }); if (si(.3)) dollars(3, 18); if (si(.18)) b.push({ k: 'cartouches', n: alea(1, 2) }); break;
      case 'frigo': if (si(.75)) b.push({ k: 'nourriture', n: alea(1, 2) }); break;
      case 'armoireLinge': if (si(.35)) dollars(5, 30); if (si(.2)) b.push({ k: 'bandage', n: 1 }); if (si(.12)) b.push({ k: 'balles', n: 6 }); break;
      case 'pharmacieMurale': b.push({ k: 'pansement', n: 1 }); if (si(.35)) b.push({ k: 'bandage', n: 1 }); if (si(.08)) b.push({ k: 'trousse', n: 1 }); break;
      case 'caisse': if (si(.35)) b.push({ k: 'cartouches', n: alea(1, 3) }); if (si(.3)) b.push({ k: 'pansement', n: 1 }); if (si(.3)) b.push({ k: 'nourriture', n: 1 }); if (si(.3)) dollars(3, 15); break;
      case 'cadavre': if (si(.7)) dollars(4, 26); if (si(.35)) b.push({ k: 'cartouches', n: alea(1, 3) }); if (si(.25)) b.push({ k: 'balles', n: 6 }); if (si(.25)) b.push({ k: 'bandage', n: 1 }); if (si(.1)) b.push({ k: 'arme', id: 'pistol', n: 6 }); break;
      case 'drugstore': b.push({ k: 'trousse', n: 1 }, { k: 'bandage', n: 2 }, { k: 'pansement', n: 2 }); break;
      case 'epicerie': b.push({ k: 'nourriture', n: 3 }); dollars(20, 60); break;
      case 'garage': b.push({ k: 'arme', id: unDe(['bat', 'pied', 'barre']), n: 1 }); if (si(.5)) b.push({ k: 'cartouches', n: 1 }); break;
      case 'voisin': b.push({ k: 'cles', n: 1 }); dollars(5, 20); break;
      // strip mall
      case 'rayon': if (si(.4)) b.push({ k: 'nourriture', n: alea(1, 2) }); if (si(.25)) b.push({ k: 'pansement', n: 1 }); if (si(.12)) b.push({ k: 'bandage', n: 1 }); if (si(.2)) b.push({ k: 'cartouches', n: alea(1, 2) }); if (si(.15)) dollars(3, 12); break;
      case 'tiroir': dollars(15, 45); break;
      case 'palette': b.push({ k: unDe(['nourriture', 'bandage', 'cartouches']), n: 2 }); if (si(.5)) b.push({ k: 'cartouches', n: alea(2, 3) }); if (si(.35)) b.push({ k: 'grenade', n: 1 }); if (si(.3)) b.push({ k: 'trousse', n: 1 }); if (si(.5)) dollars(15, 40); break;
      case 'benne': if (si(.4)) b.push({ k: 'nourriture', n: 1 }); if (si(.3)) dollars(2, 10); if (si(.15)) b.push({ k: 'arme', id: unDe(['bat', 'barre']), n: 1 }); break;
      case 'diner': b.push({ k: 'nourriture', n: 4 }); dollars(20, 50); break;
      case 'laverie': dollars(35, 70); if (si(.5)) b.push({ k: 'pansement', n: 2 }); break;
      case 'quincaillerie': b.push({ k: 'arme', id: unDe(['hache', 'hache', 'barre']), n: 1 }); if (si(.6)) b.push({ k: 'bandage', n: 1 }); break;
      case 'armurerie': b.push({ k: 'arme', id: 'shotgun', n: 10 }, { k: 'cartouches', n: alea(4, 6) }, { k: 'grenade', n: 2 }); break;
      case 'station': b.push({ k: 'nourriture', n: 2 }, { k: 'pansement', n: 1 }); dollars(20, 45); break;
      case 'jerrican': b.push({ k: 'essence', n: 1 }); break;
      // triple-deckers
      case 'appart': if (si(.55)) b.push({ k: 'nourriture', n: 1 }); if (si(.35)) b.push({ k: 'pansement', n: 1 }); if (si(.2)) b.push({ k: 'bandage', n: 1 }); if (si(.45)) dollars(8, 35); if (si(.3)) b.push({ k: 'cartouches', n: alea(1, 3) }); break;
      case 'superette': b.push({ k: 'nourriture', n: 3 }); if (si(.5)) b.push({ k: 'pansement', n: 1 }); dollars(20, 55); break;
      case 'alcool': b.push({ k: 'cartouches', n: alea(3, 5) }); dollars(25, 60); break;
      case 'centre': b.push({ k: 'trousse', n: 1 }, { k: 'bandage', n: 2 }, { k: 'nourriture', n: 2 }); break;
      case 'police': b.push({ k: 'arme', id: 'pistol', n: 18 }, { k: 'cartouches', n: alea(3, 5) }); break;
      case 'munitions': b.push({ k: 'cartouches', n: alea(4, 7) }, { k: 'balles', n: alea(12, 24) }); if (si(.6)) b.push({ k: 'grenade', n: 1 }); if (si(.4)) b.push({ k: 'bandage', n: 1 }); break;
      // downtown
      case 'banque': dollars(70, 130); break;
      case 'cafe': b.push({ k: 'nourriture', n: 3 }); dollars(10, 30); break;
      case 'bureau': dollars(8, 30); if (si(.3)) b.push({ k: 'nourriture', n: 1 }); if (si(.2)) b.push({ k: 'cartouches', n: alea(1, 3) }); break;
      case 'pharmacie': b.push({ k: 'trousse', n: 2 }, { k: 'bandage', n: 2 }, { k: 'pansement', n: 2 }); break;
      case 'armoire': b.push({ k: unDe(['pansement', 'bandage', 'bandage']), n: 1 }); if (si(.25)) b.push({ k: 'trousse', n: 1 }); break;
      case 'chariot': if (si(.7)) b.push({ k: 'pansement', n: alea(1, 2) }); if (si(.3)) b.push({ k: 'bandage', n: 1 }); break;
      case 'casier': if (si(.7)) dollars(5, 30); if (si(.35)) b.push({ k: 'cartouches', n: alea(1, 3) }); if (si(.1)) b.push({ k: 'arme', id: 'hache', n: 1 }); break;
      case 'distributeur': b.push({ k: 'nourriture', n: alea(1, 2) }); dollars(3, 12); break;
      // port
      case 'maritime': b.push({ k: 'cartouches', n: alea(3, 6) }); if (si(.6)) b.push({ k: 'balles', n: alea(10, 20) }); if (si(.4)) b.push({ k: 'grenade', n: 1 }); if (si(.35)) b.push({ k: 'bandage', n: 1 }); if (si(.4)) dollars(15, 45); break;
      case 'entrepot': b.push({ k: unDe(['trousse', 'bandage']), n: 1 }, { k: 'nourriture', n: 2 }, { k: 'cartouches', n: alea(2, 4) }); dollars(20, 50); break;
      default: break;
    }
    // des munitions en abondance : il y en a toujours dans une caisse ou un coffre de voiture
    for (const o of b) if (o.k === 'cartouches') o.n = Math.round(o.n * CARTOUCHES_X) + 2; else if (o.k === 'balles') o.n = Math.round(o.n * MUNITIONS_X);
    if ((sorte === 'caisse' || sorte === 'voiture') && !b.some(o => o.k === 'cartouches')) b.unshift(conteneurs.length % 2 ? { k: 'balles', n: 10 } : { k: 'cartouches', n: 10 });
    return b;
  }

  function etiquette(nom, tx, ty, ang) {
    const fs = Math.round(T * .6), w = measureText(nom, fs) + nom.length * 3;
    labels.push({ tx, ty, x: tx * T, y: ty * T, ang, name: nom, fs, w });
  }

  return { grid, bid, carAt, bHgt, bNat, buildings, trees, lamps, cars, labels, conteneurs, idx, dans, lire, poser, remplir, alea, unDe, arbre, batiment, voiture, conteneur, etiquette , largeur: () => cols };
}

// Échange colonnes et rangées : la carte vue dans un miroir posé sur sa diagonale. Les façades sud deviennent des façades est.
export function retourner(m) {
  const { cols, rows } = m, k = i => (i % cols) * rows + Math.floor(i / cols);
  const table = (src, Type) => { const o = new Type(src.length); for (let i = 0; i < src.length; i++) o[k(i)] = src[i]; return o; };
  const point = o => { [o.x, o.y] = [o.y, o.x]; if (o.ang !== undefined) o.ang = Math.PI / 2 - o.ang; };
  const paire = p => p.reverse(), boite = ([c0, r0, c1, r1]) => [r0, c0, r1, c1];
  Object.assign(m, { cols: rows, rows: cols, grid: table(m.grid, Uint8Array), bid: table(m.bid, Uint16Array), carAt: table(m.carAt, Uint16Array) });
  for (const l of [m.trees, m.lamps, m.cars, m.zombies, m.conteneurs, m.labels, m.marques, [m.objectif, m.essence, m.sortie, m.ralliement, m.chien].filter(Boolean)]) l.forEach(point);
  for (const z of m.zombies) if (z.ronde) z.ronde.forEach(paire);
  for (const c of m.conteneurs) { if (c.vers) paire(c.vers); if (c.pied) paire(c.pied); }
  for (const q of m.labels) [q.tx, q.ty] = [q.ty, q.tx];
  for (const q of m.marques) [q.ux, q.uy] = [q.uy, q.ux];
  for (const v of m.cars) v.cells = v.cells.map(k);
  for (const b of m.buildings) { const [[c0, r0], , [c1, r1]] = b.pts; b.pts = [[r0, c0], [r1, c0], [r1, c1], [r0, c1]]; if (b.face) b.face = 'E'; }
  m.barrels.forEach(paire); m.start = [m.start[1], m.start[0]]; if (m.rideau) m.rideau = m.rideau.map(k);
  for (const l of m.centerLines) l.forEach(paire); for (const r of m.roads) r.pts.forEach(paire);
  const TOUR = { N: 'W', W: 'N', S: 'E', E: 'S' };
  for (const o of m.conteneurs) if (o.dos) o.dos = TOUR[o.dos];
  for (const b of [...(m.interieurs || []), ...(m.niveaux || [])]) {
    b.rect = boite(b.rect); b.face = TOUR[b.face]; for (const q of [...b.portes, ...b.fenetres]) { [q[0], q[1]] = [q[1], q[0]]; q[2] = TOUR[q[2]]; } b.cloisons.forEach(paire); b.libres.forEach(paire);
    for (const q of b.pieces) q.rect = boite(q.rect); for (const q of [...b.meubles, ...b.escaliers, ...b.tapis]) { [q.c, q.r, q.l, q.p] = [q.r, q.c, q.p, q.l]; if (q.dos) q.dos = TOUR[q.dos]; if (q.vers) q.vers = TOUR[q.vers]; }
    for (const q of b.passages) { [q[0], q[1]] = [q[1], q[0]]; q[2] = q[2] === 'NS' ? 'EW' : 'NS'; }
  }
  for (const q of m.pieces || []) q.rect = boite(q.rect);
  if (m.magasin) m.magasin = boite(m.magasin); for (const k of ['camp', 'ferry', 'assaut']) if (m[k]) m[k] = boite(m[k]); (m.passages || []).forEach(point); for (const p of m.piles || []) p.rect = boite(p.rect); for (const z of m.zones || []) { z.rect = boite(z.rect); if (z.de) z.de = boite(z.de); }
  for (const t of m.toits || []) { t.rect = boite(t.rect); t.blocs.forEach(paire); for (const e of t.echelles) { paire(e.pied); paire(e.haut); } }
  return m;
}
