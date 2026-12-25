// Les cartes du mode roguelite, d'un seul tenant : un chemin en serpentin, trois rangées de deux lieux reliées par des virages, du départ au rond-point du
// pick-up. Trois lieux dehors et deux grands bâtiments. On avance toujours vers la sortie ; des cours à l'écart (lieux/detours.js) valent le détour. Pur, aléatoire par la graine.
//   buildLieux(id, seed, measureText, quartier) → la carte (format de suburbs.js), et map.morceaux déjà prêt (morceaux.js) : un seul, entier.
//   map.plan { lieux: true, retourne, objets, grilles, palissades, sacs, piles, notes, places [{ id, nom, rect, bande (la rangée), rang (sur le chemin), danger, dedans }], seuils [{ sorte, nom, rect, … }], butins [{ nom, rect, n }] }
//     objets, grilles… : repère du plan, avant retournement ; notes, places, seuils et butins : repère de la carte.
import { T, PORTE, EAU, HERBE, PAVE, ROUTE, SOL, TROTTOIR, CARRELAGE, CLOISON, MOBILIER, VIDE, chantier, graine, retourner } from './chantier.js';
import { SOLIDE } from './arena.js';
import { COMMERCE_PIECES, LOIN, createBatisseur, habiter } from './interieurs.js';
import { createEspeces } from './especes.js';
import { creerAtelier, NIVEAU } from './lieux/atelier.js';
import { LIEUX as DEHORS_ } from './lieux/places.js';
import { DEDANS } from './lieux/dedans.js';
import { HAUT, LONG, MILIEU, PASSAGES } from './lieux/passages.js';
import { BORD, COURS, GENRES, VIRAGE } from './lieux/detours.js';
import { poserToits } from './tripledeckers.js';
import { etudierBande } from './morceaux.js';

const LIEUX = { ...DEHORS_, ...DEDANS };
// pas : ses trois lieux dehors ; cousins : ceux qui remplacent parfois le deuxième ; dedans : ses grands bâtiments (lieux/dedans.js), le sien d'abord, deux par carte ; ses passages.
export const CARTES = {
  suburbs: { nom: 'LES SUBURBS', name: 'Suburbs', pas: ['lotissement', 'parc', 'baseball'], cousins: ['ecole', 'motel', 'cours', 'drivein', 'marche'], passages: ['haie', 'maison', 'palissade'], dedans: ['lycee', 'hopital', 'hotel'], champ: 95 },
  stripmall: { nom: 'LE STRIP MALL', name: 'Strip mall', pas: ['parking', 'motel', 'drivein'], cousins: ['lotissement', 'parc', 'entrepot', 'chantier'], passages: ['rideau', 'bus', 'palissade'], dedans: ['galerie', 'usine', 'hotel'], champ: 95 },
  tripledeckers: { nom: 'LES TRIPLE-DECKERS', name: 'Triple-deckers', pas: ['cours', 'chantier', 'barrage'], cousins: ['parc', 'ecole', 'carrefour', 'baseball'], passages: ['palissade', 'maison', 'passerelle', 'bus'], dedans: ['hotel', 'lycee', 'usine'], champ: 95 },
  downtown: { nom: 'DOWNTOWN', name: 'Downtown', pas: ['carrefour', 'marche', 'quarantaine'], cousins: ['parking', 'chantier', 'barrage', 'parc'], passages: ['bus', 'rideau', 'passerelle'], dedans: ['hopital', 'galerie', 'hotel'], champ: 95 },
  port: { nom: 'LE PORT', name: 'Port', pas: ['conteneurs', 'entrepot', 'quai'], cousins: ['chantier', 'parking', 'barrage', 'motel'], passages: ['passerelle', 'rideau', 'bus'], dedans: ['usine', 'hopital', 'galerie'], champ: 110 },
};
const RUES = ['MAPLE STREET', 'ELM STREET', 'OAKWOOD DRIVE', 'CEDAR LANE', 'WILLOW ROAD', 'BIRCH AVENUE', 'HARBOR ROAD', 'MILL STREET', 'CHESTNUT STREET', 'PARK AVENUE', 'RIVER STREET', 'FOUNDRY ROAD', 'STATION STREET', 'SUMMIT AVENUE'];
const MARGE = 6, CEINTURE = 5, METRO = [34, 9], ETAGES = 190, DEHORS = [ROUTE, SOL, PAVE, HERBE, TROTTOIR];

export const NOIRES = .3;                            // part des maisons et des boutiques sans courant
const HAUT_COUR = 12, ECART = HAUT_COUR + 2, AUTOUR = HAUT_COUR + MARGE;   // entre deux rangées, et tout autour : la place d'une cour
const FORMES = [['dd', 'bd', 'b'], ['db', 'dd', 'b'], ['db', 'db', 'd'], ['dd', 'db', 'b']];   // les trois rangées : d, un lieu dehors ; b, un grand bâtiment ; le pick-up finit la dernière
export const COURS_MINI = 3;                         // cours à l'écart par carte ; parfois une de plus
function choisirRangees(C, rng) {
  const melange = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, un = l => l[Math.floor(rng() * l.length)];
  const D = C.pas.slice(), autres = C.cousins.filter(k => !D.includes(k)); if (rng() < .5) D[1] = un(autres); const B = melange([C.dedans[0], un(C.dedans.slice(1))]);   // le premier et le troisième restent : le départ, puis le barrage ou le quai
  return un(FORMES).map((f, n) => [...f].map(k => (k === 'd' ? D : B).shift()).concat(n === 2 ? ['pickup'] : []));
}

export function buildLieux(id, seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 1) {
  const C = CARTES[id], rng = graine((seed ^ 0x3c6ef372) >>> 0), retourne = rng() < .5, bandes = choisirRangees(C, rng).map(lieux => ({ lieux })), un = l => l[Math.floor(rng() * l.length)];
  // ---------- où tombe chaque lieu : d'un passage au suivant, les ouvertures se font face ; une rangée va dans un sens, la suivante dans l'autre ----------
  const miroir = rng() < .5, virages = []; let bas = AUTOUR, bord = 0, mini = 0, maxi = 0, rang = 0;
  bandes.forEach((b, n) => {
    b.sens = n % 2 ? -1 : 1; b.mx = b.sens < 0 !== miroir; let x = 0, y = 0; b.posees = []; b.passages = [];
    b.lieux.forEach((k, i) => {
      const L = LIEUX[k], my0 = rng() < .5, poser = my => { const e = my ? L.h - 1 - L.e : L.e, s = my ? L.h - 1 - L.s : L.s; return { k, my, x, y: y - e, w: L.w, h: L.h, e: y, s: y - e + s, rang: rang + i }; };
      const a = poser(my0), z = poser(!my0), q = Math.abs(a.s) <= Math.abs(z.s) || (i === 0 && Math.abs(a.s - a.e) < 1) ? a : z; b.posees.push(q); x += L.w; y = q.s;
      if (i < b.lieux.length - 1) { const l = b.passages.map(p => p.k), sorte = un(C.passages.filter(p => !l.includes(p))); b.passages.push({ k: sorte, my: rng() < .5, x, y: y - MILIEU, w: LONG, h: HAUT, e: y }); x += LONG; }
    });
    rang += b.lieux.length; const haut = Math.min(...b.posees.map(q => q.y)), fin = Math.max(...b.posees.map(q => q.y + q.h)), dy = bas - haut; b.haut = bas; b.fin = fin + dy; bas = b.fin + ECART;
    for (const q of [...b.posees, ...b.passages]) { q.y += dy; q.e += dy; if (q.s !== undefined) q.s += dy; q.x0 = b.sens > 0 ? bord + q.x : bord - q.x - q.w; }
    const p = bandes[n - 1], v = virages[n - 1]; if (v) { v.y = p.sortieR - BORD; v.h = b.posees[0].e - p.sortieR + 1 + 2 * BORD; }
    bord += b.sens * x; b.sortieR = b.posees[b.posees.length - 1].s; if (n < 2) virages.push({ x0: b.sens > 0 ? bord : bord - VIRAGE.w, w: VIRAGE.w, mx: b.mx, rang: rang++ });
    for (const q of [...b.posees, ...virages]) { mini = Math.min(mini, q.x0); maxi = Math.max(maxi, q.x0 + q.w); }
  });
  const cols = maxi - mini + 2 * AUTOUR, rows = bas - ECART + AUTOUR; for (const q of [...bandes.flatMap(b => [...b.posees, ...b.passages]), ...virages]) { q.x0 += AUTOUR - mini; if (miroir) q.x0 = cols - q.x0 - q.w; }
  // ---------- le chantier ----------
  const ch = chantier(rng, cols, rows + ETAGES, measureText), { remplir, lire, alea, arbre, conteneur, lamps, cars, conteneurs, buildings, trees, labels } = ch, B = createBatisseur(ch, rng, quartier, { etages: [rows, rows + ETAGES - METRO[1] * 2 - 4], zone0: 1, commerces: 0 });
  const plan = { lieux: true, retourne, objets: [], grilles: [], palissades: [], sacs: [], piles: [], notes: [], police: [], places: [], seuils: [], butins: [], chien: null, quais: [] }, barrels = [], zombies = [], toits = [], dessous = [], gros = [], marques = [], roads = [], annexes = [];
  // le sol entre les bandes : de l'herbe et des arbres dans les quartiers, du pavé et des lampadaires en ville et au port
  const ville = id === 'downtown' || id === 'port'; remplir(0, 0, cols, rows, HERBE); remplir(0, rows, cols, ETAGES, VIDE);
  const allees = bandes.slice(0, 2).map(b => b.fin + (ECART - CEINTURE >> 1)); for (const g of allees) if (ville || id === 'stripmall') { remplir(0, g, cols, CEINTURE, TROTTOIR); remplir(0, g + 1, cols, CEINTURE - 2, ROUTE); }
  // ---------- le métro : deux bouches, un quai entre elles ----------
  function souterrain(L, a, b) {
    const n = plan.quais.length, x0 = 2 + n * (METRO[0] + 6), y0 = rows + ETAGES - METRO[1] - 2; if (x0 + METRO[0] >= cols || n >= 3) return; remplir(x0, y0, ...METRO, CLOISON); remplir(x0 + 1, y0 + 1, METRO[0] - 2, METRO[1] - 2, CARRELAGE);
    const rect = [x0, y0, x0 + METRO[0], y0 + METRO[1]], annexe = { id: 'metro' + n, nom: 'LE MÉTRO', rect, noir: true, no: annexes.length }; annexes.push(annexe); plan.quais.push(rect);
    // La volée monte vers le nord, on y arrive par le sud : 2 × 3 cases pleines, dehors comme au fond.
    const bouche = (c, r, zone, monte) => { const l = 2, p = 3; for (let j = r; j < r + p; j++) for (let i = c; i < c + l; i++) { if (!zone) dessous.push([i, j, TROTTOIR]); ch.poser(i, j, MOBILIER); } plan.objets.push({ sorte: 'marches', c, r, l, p, vers: 'S', monte, dehors: !zone, n: 0 });
      const W = p * T, f = monte ? Math.min(.75 * W, 80) : Math.min(.8 * W, 70); return { zone, x: c + l / 2, y: r + p + .3, px: c + l / 2, py: r + p + .85, pente: { debut: .85 * T, fond: .85 * T + f, haut: monte ? 46 * f / W : -60, demi: l * T / 2 - 10 } }; };
    const lier = (h, q) => { const uns = (d, v, verbe, nom, bref) => conteneur('escalier', d.x, d.y, { nom, verbe, bref, zone: d.zone, versZone: v.zone, vers: [v.px * T, v.py * T], pied: [d.px * T, d.py * T], pente: d.pente, haut: bref === 'MONTER' }); uns(h, q, 'Descendre', 'dans le métro', 'DESCENDRE'); uns(q, h, 'Monter', 'dans la rue', 'MONTER'); };
    // dehors, la bouche garde son bas au sud même si le lieu est retourné : trois cases libres devant
    const dehors = ([c, r]) => { const x = L.X(c, 2), y = L.Y(r, 5); remplir(x, y, 2, 5, TROTTOIR); return bouche(x, y, -1 - annexe.no, false); }, h1 = dehors(a), h2 = dehors(b), [g, d] = h1.x < h2.x ? [h1, h2] : [h2, h1]; g.zone = d.zone = 0;
    const z = -1 - annexe.no, q1 = bouche(x0 + 2, y0 + 1, z, true), q2 = bouche(x0 + METRO[0] - 4, y0 + 1, z, true); lier(g, q1); lier(d, q2);
    for (let c = x0 + 6; c < x0 + METRO[0] - 6; c += 5) { ch.poser(c, y0 + 4, MOBILIER); plan.objets.push({ sorte: 'pilier', c, r: y0 + 4, l: 1, p: 1, vers: 'S', n: c }); }
    remplir(x0 + 1, y0 + METRO[1] - 3, METRO[0] - 2, 2, MOBILIER); plan.objets.push({ sorte: 'rame', c: x0 + 3, r: y0 + METRO[1] - 3, l: METRO[0] - 6, p: 2, vers: 'N', n: 0 }, { sorte: 'quaiMetro', c: x0, r: y0, l: METRO[0], p: METRO[1], vers: 'S', n: 0 });
    conteneur('distributeur', x0 + 7.5, y0 + 1.55); conteneur('caisse', x0 + 20.5, y0 + 1.6); conteneur('munitions', x0 + 26.5, y0 + 4.5); for (const c of [9, 15, 22, 27]) zombies.push({ x: (x0 + c + .5) * T, y: (y0 + 3.2) * T, type: 'zombie', ang: rng() * 6.28, dort: true });
  }
  const ouvrir = creerAtelier({ ch, B, rng, plan, quartier, carte: id, barils: barrels, zombies, toits, dessous, gros, marques, roads, souterrain });
  // ---------- les rangées ----------
  const libres = RUES.slice(), rue = () => (libres.length ? libres.splice(Math.floor(rng() * libres.length), 1)[0] : un(RUES)), occupes = [], ecarts = [], boiteDe = q => [q.x0, q.y, q.x0 + q.w, q.y + q.h];
  const nommer = av => { const nom = rue(); for (const R of roads.slice(av)) { R.nom = nom; const [[x0, y0], [x1, y1]] = R.pts; if (Math.abs(x1 - x0) > 20) ch.etiquette(nom, (x0 + x1) / 2, (y0 + y1) / 2, 0); } };
  bandes.forEach((b, n) => {
    for (const q of b.posees) {
      const L = ouvrir({ ox: q.x0, oy: q.y, w: q.w, h: q.h, mx: b.mx, my: q.my, id: `${n}:${q.k}` }), av = roads.length, D = LIEUX[q.k]; D.batir(L); occupes.push(boiteDe(q)); if (!D.dedans && q.k !== 'pickup') ecarts.push([L, q]);
      plan.places.push({ id: q.k, nom: D.nom, rect: boiteDe(q), bande: n, rang: q.rang, danger: D.danger, dedans: !!D.dedans }); nommer(av);
    }
    for (const q of b.passages) {
      const L = ouvrir({ ox: q.x0, oy: q.y, w: q.w, h: q.h, mx: b.mx, my: q.my, id: `${n}:passage` }); PASSAGES[q.k].batir(L); occupes.push(boiteDe(q));
      plan.seuils.push({ sorte: q.k, nom: PASSAGES[q.k].nom, bande: n, rect: boiteDe(q) });
    }
  });
  virages.forEach((q, n) => {
    const L = ouvrir({ ox: q.x0, oy: q.y, w: q.w, h: q.h, mx: q.mx, id: `${n}:virage` }), av = roads.length; VIRAGE.batir(L, q.h); occupes.push(boiteDe(q)); ecarts.push([L, q]);
    plan.places.push({ id: 'virage', nom: VIRAGE.nom, rect: boiteDe(q), bande: n, rang: q.rang, danger: 1, dedans: false }); nommer(av);
  });
  // la route continue au-delà du départ et de la sortie
  const premiere = bandes[0], derniere = bandes[2], a0 = premiere.posees[0], z0 = derniere.posees[derniere.posees.length - 1], bout = (q, r, gauche) => { const x = gauche ? 0 : q.x0 + q.w, l = gauche ? q.x0 : cols - x; for (let c = x; c < x + l; c++) for (let j = r - 3; j < r + 4; j++) ch.poser(c, j, Math.abs(j - r) < 3 ? ROUTE : TROTTOIR); roads.push({ cls: 3, pts: [[x, r + .5], [x + l, r + .5]], demi: 2.5, demiT: 3.5, nom: '' }); };
  bout(a0, a0.e, !premiere.mx); bout(z0, z0.s, derniere.mx); occupes.push(premiere.mx ? [a0.x0 + a0.w, a0.e - 3, cols, a0.e + 4] : [0, a0.e - 3, a0.x0, a0.e + 4], derniere.mx ? [0, z0.s - 3, z0.x0, z0.s + 4] : [z0.x0 + z0.w, z0.s - 3, cols, z0.s + 4]);
  const arrivee = [premiere.mx ? a0.x0 + a0.w - 1 : a0.x0, a0.e, premiere.mx ? 1 : -1], sortieEn = [derniere.mx ? z0.x0 : z0.x0 + z0.w - 1, z0.s, derniere.mx ? -1 : 1];
  // ---------- les cours à l'écart ---------- au bout d'une brèche dans la clôture d'un lieu : on y va pour le butin, et l'on revient
  const melange = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, cours = [], bouches = [];
  const genres = melange(['reserve', 'planque', 'soins']); genres.splice(Math.floor(rng() * 3), 0, 'armes'); const voulues = COURS_MINI + (rng() < .5 ? 1 : 0);
  for (const [L, q] of melange(ecarts)) {
    if (cours.length >= voulues) break;
    for (const [k, i, n] of melange(L.breches || [])) {
      const cote = L.cote(k), enX = cote === 'N' || cote === 'S', m = (enX ? L.X(i, n) : L.Y(i, n)) + (n >> 1), M = COURS[enX ? 'S' : 'W'], x = enX ? m - M.e : cote === 'E' ? q.x0 + q.w : q.x0 - M.w, y = enX ? (cote === 'N' ? q.y - M.h : q.y + q.h) : m - M.e, r = [x, y, x + M.w, y + M.h];
      if (x < 1 || y < 1 || r[2] >= cols || r[3] >= rows || occupes.some(o => o[0] < r[2] && o[2] > r[0] && o[1] < r[3] && o[3] > r[1])) continue;
      const devant = d => [m - 1, m].map(u => (cote === 'N' ? [u, q.y + d] : cote === 'S' ? [u, q.y + q.h - 1 - d] : cote === 'W' ? [q.x0 + d, u] : [q.x0 + q.w - 1 - d, u])); if (![0, 1, 2].every(d => devant(d).every(([c, l]) => DEHORS.includes(lire(c, l))))) continue;
      M.batir(ouvrir({ ox: x, oy: y, w: M.w, h: M.h, mx: cote === 'W', my: cote === 'S', id: `cour:${cours.length}` }), genres[cours.length % genres.length]); cours.push(r); occupes.push(r); bouches.push(devant(0)[0]); break;
    }
  }
  // une maison ou une boutique d'un lieu, de temps en temps, n'a pas été vidée : tout est dans une seule pièce
  for (const [L, q] of ecarts) {
    const l = B.liste.filter(b => !b.butin && b.rect[0] >= q.x0 && b.rect[1] >= q.y && b.rect[2] <= q.x0 + q.w && b.rect[3] <= q.y + q.h && b.portes.length && b.libres.length > 7); if (!l.length || rng() > .55) continue;
    const b = un(l), genre = un(['soins', 'reserve', 'planque']), dans = b.pieces.map(p => [b.libres.filter(([c, r]) => c >= p.rect[0] && r >= p.rect[1] && c < p.rect[2] && r < p.rect[3]).length, p.rect]).sort((u, v) => v[0] - u[0])[0][1]; L.garnir(b, melange(GENRES[genre].lot(L)).slice(0, 2), dans, GENRES[genre].nom);
  }
  // ---------- le courant ---------- des deux grands bâtiments, l'un est dans le noir et l'autre éclairé ; pour commencer la partie, le premier est éclairé. Des maisons aussi sont dans le noir, jamais une pièce de butin.
  const grands = plan.places.filter(q => q.dedans).sort((a, b) => a.rang - b.rang).map(q => B.liste.find(b => b.dedale && !b.butin && b.rect[0] >= q.rect[0] && b.rect[1] >= q.rect[1] && b.rect[2] <= q.rect[2] && b.rect[3] <= q.rect[3])), sombre = id === 'suburbs' && quartier === 1 ? 1 : rng() < .5 ? 1 : 0;
  grands.forEach((b, i) => { b.noir = i === sombre; }); for (const b of B.liste) if (!b.dedale && rng() < NOIRES) b.noir = true;
  // ---------- autour : ce qu'on voit sans y aller ----------
  const pris = new Uint8Array(cols * rows); for (const [x0, y0, x1, y1] of occupes) for (let r = Math.max(0, y0 - 1); r < Math.min(rows, y1 + 1); r++) for (let c = Math.max(0, x0 - 1); c < Math.min(cols, x1 + 1); c++) pris[r * cols + c] = 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (pris[r * cols + c]) continue; const t = lire(c, r);
    if (t === HERBE && rng() < (ville ? .05 : .11)) arbre(c, r); else if (t === TROTTOIR && c % 14 === 7 && lire(c, r - 1) !== TROTTOIR && r % 2) lamps.push({ x: (c + .5) * T, y: (r + .5) * T });
  }
  for (const g of allees) for (let c = 8; c < cols - 8; c += alea(5, 13)) if ([0, 1, 2].every(i => lire(c + i, g + 1) === ROUTE && !pris[(g + 1) * cols + c + i])) ch.voiture(c + 1, g + 1 + alea(0, CEINTURE - 3) + .5, true, un([1, -1]));
  // un baril ne bouche jamais une porte ni un couloir : autour de lui, les cases libres se tiennent
  { const TOUR = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]], bouche = ([c, r]) => { const v = TOUR.map(([i, j]) => !SOLIDE[lire(c + i, r + j)] || lire(c + i, r + j) === PORTE); let n = 0; for (let i = 0; i < 8; i += 2) if (v[i] && !(v[(i + 1) % 8] && v[(i + 2) % 8])) n++; return n > 1; }; for (let i = barrels.length - 1; i >= 0; i--) if (bouche(barrels[i])) barrels.splice(i, 1); }
  // ---------- la carte ----------
  const start = [(arrivee[0] - arrivee[2] * 3 + .5) * T, (arrivee[1] + .5) * T], espece = createEspeces(rng, id, quartier); habiter(rng, B.niveaux, zombies, espece, start);
  const zones = B.zones([0, 0, cols, rows], 'rue', C.nom), base = zones.length; for (const z of annexes) zones.push({ id: z.id, nom: z.nom, rect: z.rect, noir: true });
  for (const c of conteneurs) if (c.sorte === 'escalier') { if (c.zone < 0) c.zone = base - 1 - c.zone; if (c.versZone < 0) c.versZone = base - 1 - c.versZone; }
  const lignes = annexes.length ? rows + ETAGES : B.lignes(), garder = l => l.slice(0, cols * lignes);
  const map = {
    id, name: C.name, nom: C.nom, mode: 'roguelite', seed, cols, rows: lignes, tile: T, spawnMode: 'roam', fieldMax: C.champ, start, spawns: [], barrels, grid: garder(ch.grid), bid: garder(ch.bid), bHgt: ch.bHgt, bNat: ch.bNat, buildings, trees, lamps, cars, carAt: garder(ch.carAt), labels,
    streetSegs: [], centerLines: roads.filter(r => r.demi < 3).map(r => r.pts.map(p => p.slice())), roads, marques, dalles: ville || id === 'stripmall', zombies, conteneurs, interieurs: B.liste, niveaux: B.niveaux, zones, decors: [], plan,
    sortie: { x: (sortieEn[0] + .5) * T, y: (sortieEn[1] + .5) * T }, objectif: { x: (sortieEn[0] + .5) * T, y: (sortieEn[1] + .5) * T }, piles: plan.piles.map(q => ({ rect: [q.c, q.r, q.c + q.l, q.r + q.p], h: q.n * NIVEAU })), pickup: -1,
  };
  if (toits.length) map.toits = toits; if (plan.chien) { map.chien = { x: plan.chien[0] * T, y: plan.chien[1] * T }; }
  if (plan.chien && id === 'port') map.ferry = plan.places.find(q => q.id === 'quai').rect.slice();   // siege.js : le chien, les barricades
  { const q = id === 'tripledeckers' && plan.places.find(q => q.id === 'barrage'); if (q) { map.camp = q.rect.slice(); map.ralliement = { x: (q.rect[0] + q.rect[2]) / 2 * T, y: (q.rect[1] + q.rect[3]) / 2 * T }; } }   // les pillards ont pris le barrage
  if (retourne) retourner(map);
  // ce que le retournement ne connaît pas
  const tour = p => (retourne ? [p[1], p[0]] : p), boite = ([a, b, c, d]) => (retourne ? [b, a, d, c] : [a, b, c, d]), cle = ([c, r]) => (retourne ? c * map.cols + r : r * map.cols + c);
  for (const n of plan.notes) { for (const k in n.p) n.p[k] = tour(n.p[k]); n.cases = n.cases.map(cle); if (n.files) n.files = n.files.map(f => f.map(tour)); }
  for (const q of plan.places) q.rect = boite(q.rect); for (const q of [...plan.seuils, ...plan.butins]) q.rect = boite(q.rect);
  map.dessous = new Map(dessous.map(([c, r, t]) => [cle([c, r]), t]));
  for (const d of gros) { const [x, y] = tour([d.c + d.lc / 2, d.r + d.pr / 2]); map.decors.push({ sorte: d.sorte, x: x * T, y: y * T, q: retourne ? [1, 0, 3, 2][d.q] : d.q, n: d.n, l: d.l, p: d.p }); }
  if (map.toits) poserToits(map);
  // un seul morceau : la carte entière (morceaux.js)
  const porteDe = ([c, r, d]) => ({ k: cle([c, r]), dir: tour([d, 0]), larg: 5, route: true }), rects = [...bandes.flatMap(b => [...b.posees, ...b.passages]), ...virages].map(boiteDe).concat(cours).map(boite), dehors = plan.places.filter(q => q.id !== 'virage');
  const m = etudierBande(map, rects, { id: 0, entier: true, nom: C.nom, danger: Math.round(dehors.reduce((a, q) => a + q.danger, 0) / dehors.length), butin: 2, arrivee: porteDe(arrivee), sortie: porteDe(sortieEn) }); m.lieux = dehors.sort((a, b) => a.rang - b.rang).map(q => q.id); if (map.camp) m.tresors.push('pillards'); map.morceaux = [m];
  // chaque entrée, chaque sortie, chaque passage, l'entrée de chaque cour : aucun débris n'y tombe (chaos.js)
  const point = k => ({ x: (k % map.cols + .5) * T, y: (Math.floor(k / map.cols) + .5) * T }), milieu = ({ rect: [a, b, c, d] }) => ({ x: (a + c) / 2 * T, y: (b + d) / 2 * T });
  map.passages = [m.etude.arrivee.k, m.etude.sortie.k, ...bouches.map(cle)].map(point).concat(plan.seuils.map(milieu));
  return map;
}
export const CONSTRUIRE = Object.fromEntries(Object.keys(CARTES).map(id => [id, (seed, mesurer, quartier) => buildLieux(id, seed, mesurer, quartier)]));
