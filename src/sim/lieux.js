// Les cartes du mode roguelite : des bandes de trois lieux ouverts, reliés par des passages qui se ferment derrière le héros. Pur, aléatoire par la graine.
//   buildLieux(id, seed, measureText, quartier) → la carte (format de suburbs.js), et map.morceaux déjà prêts (morceaux.js) : un par bande, avec rang.
//     La première bande est l'agencement d'origine de la carte (rang 1) ; puis deux au choix pour le rang 2, et deux pour le rang 3, qui finissent au rond-point.
//   map.plan { lieux: true, retourne, objets, grilles, palissades, sacs, piles, notes, places [{ id, nom, rect, morceau }], seuils [{ cases, par, type, … }] }
//     objets, grilles… : repère du plan, avant retournement ; notes, places et seuils : repère de la carte.
import { T, EAU, HERBE, PAVE, ROUTE, SOL, TROTTOIR, CARRELAGE, CLOISON, MOBILIER, VIDE, chantier, graine, retourner } from './chantier.js';
import { COMMERCE_PIECES, LOIN, createBatisseur, habiter } from './interieurs.js';
import { createEspeces } from './especes.js';
import { creerAtelier, NIVEAU } from './lieux/atelier.js';
import { LIEUX as DEHORS_ } from './lieux/places.js';
import { DEDANS } from './lieux/dedans.js';
import { HAUT, LONG, MILIEU, PASSAGES } from './lieux/passages.js';
import { poserToits } from './tripledeckers.js';
import { etudierBande } from './morceaux.js';

const LIEUX = { ...DEHORS_, ...DEDANS };
// dedans : les grands bâtiments qui tiennent lieu de morceau entier (lieux/dedans.js), le sien d'abord. Les lieux de chaque carte : les siens d'abord, puis ceux qui vont avec ; ses passages ; le titre de son agencement d'origine.
export const CARTES = {
  suburbs: { nom: 'LES SUBURBS', name: 'Suburbs', titre: 'Premiers pas', pas: ['lotissement', 'parc', 'baseball'], fin: ['ecole', 'lotissement'], titreFin: 'La dernière rue', cousins: ['motel', 'cours', 'drivein', 'marche'], passages: ['haie', 'maison', 'palissade'], dedans: ['lycee', 'hopital', 'hotel'], champ: 95 },
  stripmall: { nom: 'LE STRIP MALL', name: 'Strip mall', titre: 'La route des enseignes', pas: ['parking', 'motel', 'drivein'], cousins: ['lotissement', 'parc', 'entrepot', 'chantier'], passages: ['rideau', 'bus', 'palissade'], dedans: ['galerie', 'usine', 'hotel'], champ: 95 },
  tripledeckers: { debutDehors: true, nom: 'LES TRIPLE-DECKERS', name: 'Triple-deckers', titre: 'Par les cours', pas: ['cours', 'chantier', 'barrage'], cousins: ['parc', 'ecole', 'carrefour', 'baseball'], passages: ['palissade', 'maison', 'passerelle', 'bus'], dedans: ['hotel', 'lycee', 'usine'], champ: 95 },
  downtown: { nom: 'DOWNTOWN', name: 'Downtown', titre: 'Le centre', pas: ['carrefour', 'marche', 'quarantaine'], cousins: ['parking', 'chantier', 'barrage', 'parc'], passages: ['bus', 'rideau', 'passerelle'], dedans: ['hopital', 'galerie', 'hotel'], champ: 95 },
  port: { debutDehors: true, nom: 'LE PORT', name: 'Port', titre: 'Les docks', pas: ['conteneurs', 'entrepot', 'quai'], cousins: ['chantier', 'parking', 'barrage', 'motel'], passages: ['passerelle', 'rideau', 'bus'], dedans: ['usine', 'hopital', 'galerie'], champ: 110 },
};
const RUES = ['MAPLE STREET', 'ELM STREET', 'OAKWOOD DRIVE', 'CEDAR LANE', 'WILLOW ROAD', 'BIRCH AVENUE', 'HARBOR ROAD', 'MILL STREET', 'CHESTNUT STREET', 'PARK AVENUE', 'RIVER STREET', 'FOUNDRY ROAD', 'STATION STREET', 'SUMMIT AVENUE'];
const TITRES = { ...Object.fromEntries(Object.keys(DEDANS).map(k => [k, DEDANS[k].nom])), lotissement: 'Par le lotissement', parc: 'Par le parc', baseball: 'Par le stade', ecole: 'Par l’école', parking: 'Par le centre commercial', motel: 'Par le motel', drivein: 'Par le drive-in', cours: 'Par les arrière-cours', chantier: 'Par le chantier', barrage: 'Par le barrage', carrefour: 'Par le métro', marche: 'Par le marché', quarantaine: 'Par la quarantaine', conteneurs: 'Par les conteneurs', entrepot: 'Par l’entrepôt', quai: 'Par le quai' };
const MARGE = 6, CEINTURE = 5, METRO = [34, 9], ETAGES = 190, DEHORS = [ROUTE, SOL, PAVE, HERBE, TROTTOIR];

export const NOIRES = .3;                            // part des maisons et des boutiques sans courant
export const PART_DEDANS = .5;                       // part des cartes qui commencent en intérieur ; debutDehors : jamais, on y trouve les pillards du barrage ou le chien
// Cinq bandes : dehors, trois lieux, jamais deux fois le même dans une bande, et le moins possible d'un rang à l'autre ; dedans, un grand bâtiment. Au rang 2 comme
// au rang 3, l'une est dehors et l'autre dedans : on choisit.
function choisirBandes(C, rng) {
  const melange = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, vu = new Map(), prendre = l => { for (const k of l) vu.set(k, (vu.get(k) || 0) + 1); return l; };
  const tous = [...new Set([...C.pas, ...(C.fin || []), ...C.cousins])], tirer = (n, sans = []) => melange(tous.filter(k => !sans.includes(k))).sort((a, b) => (vu.get(a) || 0) - (vu.get(b) || 0)).slice(0, n);
  const D = [C.dedans[0], ...melange(C.dedans.slice(1))], un = rng() < PART_DEDANS && !C.debutDehors, bat = (rang, k) => ({ rang, lieux: [k], titre: DEDANS[k].nom, dedans: true });
  return [un ? bat(1, D[0]) : { rang: 1, titre: C.titre, lieux: prendre(C.pas) }, { rang: 2, lieux: prendre(tirer(3, C.fin || [])) }, bat(2, D[un ? 1 : 0]), { rang: 3, titre: C.titreFin, lieux: [...prendre(C.fin ? C.fin : tirer(2)), 'pickup'] }, bat(3, D[un ? 2 : 1])];
}

export function buildLieux(id, seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 1) {
  const C = CARTES[id], rng = graine((seed ^ 0x3c6ef372) >>> 0), retourne = rng() < .5, bandes = choisirBandes(C, rng), un = l => l[Math.floor(rng() * l.length)];
  // ---------- où tombe chaque lieu : d'un passage au suivant, les ouvertures se font face ----------
  let bas = MARGE, large = 0;
  for (const b of bandes) {
    b.mx = rng() < .5; let x = MARGE, y = 0; b.posees = []; b.passages = [];
    b.lieux.forEach((k, i) => {
      const L = LIEUX[k], my0 = rng() < .5, poser = my => { const e = my ? L.h - 1 - L.e : L.e, s = my ? L.h - 1 - L.s : L.s; return { k, my, x, y: y - e, w: L.w, h: L.h, e: y, s: y - e + s }; };
      const a = poser(my0), z = poser(!my0), q = Math.abs(a.s) <= Math.abs(z.s) || (i === 0 && Math.abs(a.s - a.e) < 1) ? a : z; b.posees.push(q); x += L.w; y = q.s;
      if (i < b.lieux.length - 1) { const l = b.passages.map(p => p.k), sorte = un(C.passages.filter(p => !l.includes(p))); b.passages.push({ k: sorte, my: rng() < .5, x, y: y - MILIEU, w: LONG, h: HAUT, e: y }); x += LONG; }
    });
    const haut = Math.min(...b.posees.map(q => q.y)), fin = Math.max(...b.posees.map(q => q.y + q.h)); b.larg = x + MARGE; large = Math.max(large, b.larg); b.dy = bas - haut; b.haut = bas; b.fin = bas + fin - haut; bas = b.fin + CEINTURE;
  }
  const cols = large, rows = bas - CEINTURE + MARGE; for (const b of bandes) for (const q of [...b.posees, ...b.passages]) { q.y += b.dy; q.e += b.dy; if (q.s !== undefined) q.s += b.dy; q.x0 = b.mx ? cols - q.x - q.w : q.x; }
  // ---------- le chantier ----------
  const ch = chantier(rng, cols, rows + ETAGES, measureText), { remplir, lire, alea, arbre, conteneur, lamps, cars, conteneurs, buildings, trees, labels } = ch, B = createBatisseur(ch, rng, quartier, { etages: [rows, rows + ETAGES - METRO[1] * 2 - 4], zone0: 1 });
  const plan = { lieux: true, retourne, objets: [], grilles: [], palissades: [], sacs: [], piles: [], notes: [], police: [], places: [], seuils: [], chien: null, quais: [] }, barrels = [], zombies = [], toits = [], dessous = [], gros = [], marques = [], roads = [], annexes = [];
  // le sol entre les bandes : de l'herbe et des arbres dans les quartiers, du pavé et des lampadaires en ville et au port
  const ville = id === 'downtown' || id === 'port'; remplir(0, 0, cols, rows, HERBE); remplir(0, rows, cols, ETAGES, VIDE);
  for (const b of bandes) { const [g, r] = [b.fin, CEINTURE]; if (ville || id === 'stripmall') { remplir(0, g, cols, r, TROTTOIR); remplir(0, g + 1, cols, r - 2, ROUTE); } }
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
  // ---------- les bandes ----------
  const libres = RUES.slice(), rue = () => (libres.length ? libres.splice(Math.floor(rng() * libres.length), 1)[0] : un(RUES));
  bandes.forEach((b, n) => {
    for (const q of b.posees) {
      const L = ouvrir({ ox: q.x0, oy: q.y, w: q.w, h: q.h, mx: b.mx, my: q.my, id: `${n}:${q.k}` }), av = roads.length; LIEUX[q.k].batir(L); plan.places.push({ id: q.k, nom: LIEUX[q.k].nom, rect: [q.x0, q.y, q.x0 + q.w, q.y + q.h], bande: n, dedans: !!LIEUX[q.k].dedans });
      const nom = rue(); for (const R of roads.slice(av)) { R.nom = nom; const [[x0, y0], [x1, y1]] = R.pts; if (Math.abs(x1 - x0) > 20) ch.etiquette(nom, (x0 + x1) / 2, (y0 + y1) / 2, 0); }
    }
    for (const q of b.passages) {
      const L = ouvrir({ ox: q.x0, oy: q.y, w: q.w, h: q.h, mx: b.mx, my: q.my, id: `${n}:passage` }), o = PASSAGES[q.k].batir(L), cases = o.plan || []; for (const [c, r, l, p] of o.cases || []) for (let j = 0; j < p; j++) for (let i = 0; i < l; i++) cases.push([L.X(c + i), L.Y(r + j)]);
      const s = b.mx ? -1 : 1; plan.seuils.push({ cases, par: o.par, type: o.type, sorte: q.k, nom: PASSAGES[q.k].nom, sens: [s, 0], bande: n, rect: [q.x0, q.y, q.x0 + q.w, q.y + q.h] });
    }
    // la route continue au-delà de l'entrée et de la sortie
    const a = b.posees[0], z = b.posees[b.posees.length - 1], bout = (q, r, debut) => { const g = debut !== b.mx, x = g ? 0 : q.x0 + q.w, l = g ? q.x0 : cols - x; remplir(x, r - 3, l, 7, TROTTOIR); remplir(x, r - 2, l, 5, ROUTE); roads.push({ cls: 3, pts: [[x, r + .5], [x + l, r + .5]], demi: 2.5, demiT: 3.5, nom: '' }); };
    bout(a, a.e, true); bout(z, z.s, false);
    b.arrivee = [b.mx ? a.x0 + a.w - 1 : a.x0, a.e, b.mx ? 1 : -1]; b.sortie = [b.mx ? z.x0 : z.x0 + z.w - 1, z.s, b.mx ? -1 : 1];
  });
  // ---------- le courant ---------- des grands bâtiments, un au moins est dans le noir et un autre éclairé ; le tout premier des suburbs l'est toujours. Des maisons aussi.
  const grands = B.liste.filter(b => b.dedale), premier = id === 'suburbs' && quartier === 1 && bandes[0].dedans ? grands[0] : null, tires = grands.filter(b => b !== premier).map(b => [rng(), b]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  tires.forEach((b, i) => { b.noir = i === 0 || (i > 1 && rng() < .5) || (i === 1 && !!premier && rng() < .4); }); for (const b of B.liste) if (!b.dedale && rng() < NOIRES) b.noir = true;
  // ---------- autour : ce qu'on voit sans y aller ----------
  const pris = new Uint8Array(cols * rows); for (const b of bandes) for (const q of [...b.posees, ...b.passages]) for (let r = Math.max(0, q.y - 1); r < Math.min(rows, q.y + q.h + 1); r++) for (let c = Math.max(0, q.x0 - 1); c < Math.min(cols, q.x0 + q.w + 1); c++) pris[r * cols + c] = 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (pris[r * cols + c]) continue; const t = lire(c, r);
    if (t === HERBE && rng() < (ville ? .05 : .11)) arbre(c, r); else if (t === TROTTOIR && c % 14 === 7 && lire(c, r - 1) !== TROTTOIR && r % 2) lamps.push({ x: (c + .5) * T, y: (r + .5) * T });
  }
  for (const b of bandes) for (let c = 8; c < cols - 8; c += alea(5, 13)) if (lire(c, b.fin + 1) === ROUTE) ch.voiture(c + 1, b.fin + 1 + alea(0, CEINTURE - 3) + .5, true, un([1, -1]));
  // ---------- la carte ----------
  const depart = bandes[0], start = [(depart.arrivee[0] - depart.arrivee[2] * 3 + .5) * T, (depart.arrivee[1] + .5) * T], espece = createEspeces(rng, id, quartier); habiter(rng, B.niveaux, zombies, espece, start);
  const zones = B.zones([0, 0, cols, rows], 'rue', C.nom), base = zones.length; for (const z of annexes) zones.push({ id: z.id, nom: z.nom, rect: z.rect, noir: true });
  for (const c of conteneurs) if (c.sorte === 'escalier') { if (c.zone < 0) c.zone = base - 1 - c.zone; if (c.versZone < 0) c.versZone = base - 1 - c.versZone; }
  const lignes = annexes.length ? rows + ETAGES : B.lignes(), garder = l => l.slice(0, cols * lignes), sortie = bandes[0].sortie;
  const map = {
    id, name: C.name, nom: C.nom, mode: 'roguelite', seed, cols, rows: lignes, tile: T, spawnMode: 'roam', fieldMax: C.champ, start, spawns: [], barrels, grid: garder(ch.grid), bid: garder(ch.bid), bHgt: ch.bHgt, bNat: ch.bNat, buildings, trees, lamps, cars, carAt: garder(ch.carAt), labels,
    streetSegs: [], centerLines: roads.filter(r => r.demi < 3).map(r => r.pts.map(p => p.slice())), roads, marques, dalles: ville || id === 'stripmall', zombies, conteneurs, interieurs: B.liste, niveaux: B.niveaux, zones, decors: [], plan,
    sortie: { x: (sortie[0] + .5) * T, y: (sortie[1] + .5) * T }, objectif: { x: (sortie[0] + .5) * T, y: (sortie[1] + .5) * T }, piles: plan.piles.map(q => ({ rect: [q.c, q.r, q.c + q.l, q.r + q.p], h: q.n * NIVEAU })), pickup: -1,
  };
  if (toits.length) map.toits = toits; if (plan.chien) { map.chien = { x: plan.chien[0] * T, y: plan.chien[1] * T }; }
  if (plan.chien && id === 'port') map.ferry = plan.places.find(q => q.id === 'quai').rect.slice();   // siege.js : le chien, les barricades
  { const q = id === 'tripledeckers' && plan.places.find(q => q.id === 'barrage' && q.bande === 0); if (q) { map.camp = q.rect.slice(); map.ralliement = { x: (q.rect[0] + q.rect[2]) / 2 * T, y: (q.rect[1] + q.rect[3]) / 2 * T }; } }   // les pillards ont pris le barrage
  if (retourne) retourner(map);
  // ce que le retournement ne connaît pas
  const tour = p => (retourne ? [p[1], p[0]] : p), boite = ([a, b, c, d]) => (retourne ? [b, a, d, c] : [a, b, c, d]), cle = ([c, r]) => (retourne ? c * map.cols + r : r * map.cols + c);
  for (const n of plan.notes) { for (const k in n.p) n.p[k] = tour(n.p[k]); n.cases = n.cases.map(cle); if (n.files) n.files = n.files.map(f => f.map(tour)); }
  for (const q of plan.places) q.rect = boite(q.rect); for (const q of plan.seuils) { q.cases = q.cases.map(cle); q.rect = boite(q.rect); q.sens = tour(q.sens); }
  map.dessous = new Map(dessous.map(([c, r, t]) => [cle([c, r]), t]));
  for (const d of gros) { const [x, y] = tour([d.c + d.lc / 2, d.r + d.pr / 2]); map.decors.push({ sorte: d.sorte, x: x * T, y: y * T, q: retourne ? [1, 0, 3, 2][d.q] : d.q, n: d.n, l: d.l, p: d.p }); }
  if (map.toits) poserToits(map);
  map.morceaux = bandes.map((b, n) => {
    const rects = [...b.posees, ...b.passages].map(q => boite([q.x0, q.y, q.x0 + q.w, q.y + q.h])), bord = ([c, r, d]) => ({ k: cle([c, r]), dir: tour([d, 0]), larg: 5, route: true }), dangers = b.lieux.map(k => LIEUX[k].danger);
    const m = etudierBande(map, rects, { id: n, rang: b.rang, nom: b.titre || TITRES[b.lieux[b.rang === 3 ? 0 : 1] || b.lieux[0]], danger: n ? Math.max(1, Math.min(3, Math.round(dangers.reduce((a, v) => a + v, 0) / dangers.length + rng() * .8 - .3))) : 1, arrivee: bord(b.arrivee), sortie: bord(b.sortie) }); m.lieux = b.lieux.slice(); m.dedans = !!b.dedans; m.noir = m.dedans && map.interieurs.some(q => q.dedale && q.noir && q.rect[0] >= rects[0][0] && q.rect[1] >= rects[0][1] && q.rect[2] <= rects[0][2] && q.rect[3] <= rects[0][3]); if (map.camp && !n) m.tresors.push('pillards'); return m;
  });
  { const vus = new Map(); for (const m of map.morceaux) { const k = m.nom, n = vus.get(k) || 0; vus.set(k, n + 1); if (n) m.nom = m.lieux.map(l => LIEUX[l].nom).filter(q => q !== LIEUX.pickup.nom).join(' · '); } }
  // chaque entrée, chaque sortie, chaque passage : aucun débris n'y tombe (chaos.js)
  map.passages = map.morceaux.flatMap(m => [m.etude.arrivee.k, m.etude.sortie.k]).map(k => ({ x: (k % map.cols + .5) * T, y: (Math.floor(k / map.cols) + .5) * T })).concat(plan.seuils.map(({ rect: [a, b, c, d] }) => ({ x: (a + c) / 2 * T, y: (b + d) / 2 * T })));
  const tri = map.morceaux.map(m => m.n).sort((a, b) => a - b); for (const m of map.morceaux) m.butin = 1 + (m.n > tri[1] ? 1 : 0) + (m.n > tri[3] ? 1 : 0);
  return map;
}
export const CONSTRUIRE = Object.fromEntries(Object.keys(CARTES).map(id => [id, (seed, mesurer, quartier) => buildLieux(id, seed, mesurer, quartier)]));
