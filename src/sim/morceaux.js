// Une carte du mode roguelite se joue d'un seul tenant (lieux.js : un seul morceau, entier) : du départ au pick-up. Les anciennes cartes se jouaient en
// RANGS morceaux : de petits quartiers clos, choisis l'un après l'autre. La carte entière reste affichée ; seul ce qui se joue est ouvert à la
// marche (map.dehors). Pur, aléatoire par la graine de la carte.
//   decouper(map) → map.morceaux [{ id, rect [c0, r0, c1, r1], nom, danger (1 à 3), butin (1 à 3), tresors ['armes', 'soins'…] }], sans recouvrement
//   activer(map, id, { rang (1 à RANGS), quartier }) : prépare la partie sur ce morceau. Il pose sur la carte :
//     morceau   { id, nom, rang, rect, danger, butin, tresors }
//     dehors    Uint8Array : 1, case où l'on ne marche pas (arena.js : isSolid) ; les balles passent
//     start     par où l'on arrive ; issue { x, y (au bord), dir [dx, dy] (vers dehors), larg (cases), route, pickup { x, y, ang } | null } : l'unique sortie
//     zombies   en nombre limité : des isolés, des petits groupes, des meutes, des habitants chez eux ; conteneurs[i].hors : hors du morceau
//     acces     [[x, y, dx, dy]] : où la horde enjambe la clôture ; clotures [{ c, r, dir, sorte }] : ce qui ferme (render/morceaux.js)
//   aChoisir(map, pris, rng) → deux ou trois morceaux, jamais un déjà joué
//   combien(rang, quartier, danger) → zombies au départ
// Un bâtiment où l'on entre, à cheval sur le bord, est tout dedans ou tout dehors. Étages, caves et toits suivent leur escalier.
import { ROUTE, SOL, PAVE, HERBE, TROTTOIR, CARRELAGE, graine } from './chantier.js';
import { SOLIDE } from './arena.js';
import { createEspeces } from './especes.js';

export const RANGS = 3;
const LARGE = 40, HAUTE = 33;                        // cases : taille visée d'un morceau
const PETIT = 240, COURT = 20;                       // cases : en deçà, on ne joue pas là ; chemin le plus court admis de l'arrivée à la sortie
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], DEHORS = [ROUTE, SOL, PAVE, HERBE, TROTTOIR];
export const combien = (rang, quartier = 1, danger = 2) => Math.round((18 + 5 * (rang - 1) + 5 * (quartier - 1)) * [.8, 1, 1.3][danger - 1]);

const base = map => (map.neuf ? map.neuf.grid : map.grid);
const dansRect = (q, c, r) => c >= q[0] && r >= q[1] && c < q[2] && r < q[3];
const melange = (rng, l) => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const deRue = map => (map.zones ? map.zones[0].rect : [0, 0, map.cols, map.rows]);

// ---------- le découpage ----------
// Suburbs : deux blocs voisins et reliés. Ailleurs : des bandes, coupées là où le décor ferme déjà, jamais au milieu d'un bâtiment ouvert.
function dominos(map, rng) {
  const B = map.blocs, pris = new Set(), out = [], par = new Map(B.map(b => [`${b.bx},${b.by}`, b])), COTE = { E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };
  const voisins = b => Object.keys(COTE).filter(k => b.ouv[k]).map(k => par.get(`${b.bx + COTE[k][0]},${b.by + COTE[k][1]}`)).filter(v => v && !pris.has(v));
  for (;;) {
    // le bloc qui a le moins de voisins libres d'abord : il en reste moins de seuls
    let b = null, l = null, note = Infinity;
    for (const q of B) { if (pris.has(q)) continue; const v = voisins(q); if (v.length && v.length + rng() < note) { note = v.length + rng(); b = q; l = v; } }
    if (!b) return out;
    const v = l[Math.floor(rng() * l.length)]; pris.add(b); pris.add(v);
    out.push([Math.min(b.ox, v.ox), Math.min(b.oy, v.oy), Math.max(b.ox, v.ox) + 24, Math.max(b.oy, v.oy) + 24]);
  }
}
function bandes(map) {
  const { cols } = map, g = base(map), z = deRue(map), entiers = [...(map.interieurs || []).map(b => b.rect), map.magasin, map.camp, map.ferry].filter(Boolean), libre = (c, r) => !SOLIDE[g[r * cols + c]];
  // ligne entre pos − 1 et pos, de a à b en travers ; axe 0 : coupe verticale
  const cout = (axe, pos, a, b) => {
    let n = 0; for (let i = a; i < b; i++) if (axe ? libre(i, pos - 1) && libre(i, pos) : libre(pos - 1, i) && libre(pos, i)) n++;
    for (const q of entiers) if (q[axe] < pos && q[axe + 2] > pos && q[1 - axe] < b && q[3 - axe] > a) n += 400;
    return n;
  };
  const couper = (axe, a, b, vise) => {
    const lo = z[axe], hi = z[axe + 2], n = Math.max(1, Math.round((hi - lo) / vise)), l = [lo]; let total = 0;
    for (let i = 1; i < n; i++) {
      const dernier = l[l.length - 1], ideal = dernier + (hi - dernier) / (n - i + 1); let mieux = Infinity, ou = Math.round(ideal);
      for (let p = Math.max(dernier + 18, Math.round(ideal) - 13); p <= Math.min(hi - 18 * (n - i), ideal + 13); p++) { const q = cout(axe, p, a, b) + Math.abs(p - ideal) * .6; if (q < mieux) { mieux = q; ou = p; } }
      l.push(ou); if (mieux < Infinity) total += mieux;
    }
    l.push(hi); return { l, total };
  };
  const ordre = premier => {                        // d'abord les bandes dans un sens, puis chacune coupée à part
    const A = couper(premier, z[1 - premier], z[3 - premier], premier ? HAUTE : LARGE), rects = []; let { total } = A;
    for (let i = 0; i + 1 < A.l.length; i++) {
      const B = couper(1 - premier, A.l[i], A.l[i + 1], premier ? LARGE : HAUTE); total += B.total;
      for (let j = 0; j + 1 < B.l.length; j++) rects.push(premier ? [B.l[j], A.l[i], B.l[j + 1], A.l[i + 1]] : [A.l[i], B.l[j], A.l[i + 1], B.l[j + 1]]);
    }
    return { rects, total };
  };
  const a = ordre(1), b = ordre(0); return (a.total <= b.total ? a : b).rects;
}

// ---------- un morceau ----------
function masque(map, rect, rects = null) {
  const { cols, rows } = map, D = new Uint8Array(cols * rows).fill(1), T = map.tile;
  const remplir = (q, v) => { for (let r = q[1]; r < q[3]; r++) for (let c = q[0]; c < q[2]; c++) D[r * cols + c] = v; };
  const chez = p => D[Math.floor(p[1] / T) * cols + Math.floor(p[0] / T)] === 0;
  if (rects) for (const q of rects) remplir(q, 0); else remplir(rect, 0);
  for (const q of [...(map.interieurs || []).map(b => b.rect), map.magasin, map.camp].filter(Boolean)) {
    if (q[2] <= rect[0] || q[0] >= rect[2] || q[3] <= rect[1] || q[1] >= rect[3]) continue;
    remplir(q, dansRect(rect, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2) ? 0 : 1);
  }
  for (const t of map.toits || []) if (t.echelles.some(e => chez(e.pied))) remplir(t.rect, 0);
  if (map.zones) for (let encore = true; encore;) {   // étages et caves de ce qui est dedans, de proche en proche
    encore = false;
    for (const c of map.conteneurs) if (c.sorte === 'escalier' && c.versZone > 0 && chez(c.pied) && !chez(c.vers)) { remplir(map.zones[c.versZone].rect, 0); encore = true; }
  }
  return D;
}
// Distances [cases] depuis la case s, en passant par les escaliers de rien : la rue et l'intérieur du rez-de-chaussée suffisent ici.
function distances(map, D, s) {
  const { cols } = map, g = base(map), d = new Int32Array(D.length).fill(-1), file = [s]; d[s] = 0;
  for (let i = 0; i < file.length; i++) { const k = file[i], c = k % cols; for (const [a, b] of DIRS) { const n = k + a + b * cols; if ((a && (c + a < 0 || c + a >= cols)) || n < 0 || n >= d.length || d[n] >= 0 || D[n] || SOLIDE[g[n]]) continue; d[n] = d[k] + 1; file.push(n); } }
  d.file = file; return d;
}
function etudier(map, rect) {
  const { cols, rows } = map, g = base(map), D = masque(map, rect), libre = k => !SOLIDE[g[k]], [c0, r0, c1, r1] = rect;
  // le plus grand espace d'un seul tenant
  let D0 = null; const vus = new Uint8Array(D.length);
  for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) { const k = r * cols + c; if (vus[k] || D[k] || !libre(k)) continue; const d = distances(map, D, k); for (const q of d.file) vus[q] = 1; if (!D0 || d.file.length > D0.file.length) D0 = d; }
  if (!D0 || D0.file.length < PETIT) return null;
  // ouvertures : là où le bord du morceau est libre des deux côtés
  const ouv = [], fermes = [];
  for (const [dx, dy, fixe, a, b] of [[0, -1, r0, c0, c1], [0, 1, r1 - 1, c0, c1], [-1, 0, c0, r0, r1], [1, 0, c1 - 1, r0, r1]]) {
    const ici = i => (dx ? i * cols + fixe : fixe * cols + i), la = i => { const c = dx ? fixe + dx : i, r = dx ? i : fixe + dy; return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c; };
    const bon = i => D0[ici(i)] >= 0 && DEHORS.includes(g[ici(i)]) && la(i) >= 0 && D[la(i)] && DEHORS.includes(g[la(i)]), chemin = i => g[ici(i)] === ROUTE && g[la(i)] === ROUTE;
    for (let i = a; i < b; i++) {
      if (!bon(i)) { if (D0[ici(i)] >= 0 && DEHORS.includes(g[ici(i)])) fermes.push({ k: ici(i), dir: [dx, dy], larg: 1, route: false }); continue; }
      const t = chemin(i); let n = i; while (n < b && n - i < 6 && bon(n) && chemin(n) === t) n++;
      if (n - i > 1) ouv.push({ k: ici(i + ((n - i) >> 1)), dir: [dx, dy], larg: n - i, route: t }); i = n - 1;
    }
  }
  if (ouv.length < 2) ouv.push(...fermes.filter((_, i) => i % 5 === 0));
  if (ouv.length < 2) return null;
  // l'arrivée et la sortie les plus loin l'une de l'autre ; la sortie de préférence sur une route
  let mieux = null; const vaut = o => (o.route ? 2 : g[o.k] === PAVE || g[o.k] === TROTTOIR ? 1.4 : o.larg > 2 ? 1.2 : 1), l = ouv.sort((a, b) => vaut(b) - vaut(a)).slice(0, 14);
  for (const s of l) { const d = distances(map, D, s.k); for (const e of l) if (e !== s && d[e.k] >= COURT) { const n = d[e.k] * vaut(e) ** 1.3 * vaut(s); if (!mieux || n > mieux.n) mieux = { n, s, e, long: d[e.k] }; } }
  if (!mieux) return null;
  return { D, atteint: D0, arrivee: mieux.s, sortie: mieux.e, long: mieux.long };
}

// Une bande de lieux (lieux.js) : ses rectangles, son arrivée et sa sortie sont connus ; il n'y a que le chemin à mesurer.
export function etudierBande(map, rects, { arrivee, sortie, ...plus }) {
  const rect = [0, 1].map(i => Math.min(...rects.map(q => q[i]))).concat([2, 3].map(i => Math.max(...rects.map(q => q[i])))), D = masque(map, rect, rects), T = map.tile, atteint = distances(map, D, arrivee.k);
  const dedans = map.conteneurs.filter(c => D[Math.floor(c.y / T) * map.cols + Math.floor(c.x / T)] === 0), sortes = new Set(dedans.map(c => c.sorte));
  return { ...plus, rect, n: dedans.filter(c => (c.butin && c.butin.length) || c.arme).length, tresors: TRESORS.filter(([, s]) => s.some(x => sortes.has(x))).map(([n]) => n), etude: { D, atteint, arrivee, sortie, long: atteint[sortie.k] } };
}

const NOMS = {
  suburbs(map, dans) {
    const B = map.blocs.filter(b => dans((b.ox + 12) * map.tile, (b.oy + 12) * map.tile)), lieu = B.map(b => b.lieu).find(Boolean), d = B.length ? B[0].district : '';
    return { commerces: 'La rue commerçante', gunshop: 'Le gun shop', sherif: 'Le poste du shérif' }[lieu] || { pavillons: 'Les pavillons', bourgeois: 'Le beau quartier', mobilhomes: 'Les mobil-homes' }[d] || 'Le lotissement';
  },
  stripmall: (map, dans, a) => (a.magasin ? 'Le Mega Mart' : a.sortes.has('station') ? 'La station-service' : a.maisons ? 'Les boutiques' : a.herbe > .4 ? 'Le bois' : 'Le parking'),
  tripledeckers: (map, dans, a) => (a.camp ? 'Le camp des pillards' : a.sortes.has('police') ? 'Le barrage de police' : a.maisons > 2 ? 'Les triple-deckers' : a.maisons ? 'Les arrière-cours' : 'La rue des toits'),
  downtown: (map, dans, a) => (a.magasin ? 'L’hôpital' : a.herbe > .16 ? 'Le square' : a.metro ? 'La bouche de métro' : a.maisons ? 'Main Street' : 'Les immeubles'),
  port: (map, dans, a) => (a.ferry ? 'Le quai du ferry' : a.maisons ? 'Les entrepôts' : a.sortes.has('maritime') ? 'Les conteneurs' : 'La route du port'),
};
const TRESORS = [['armes', ['casierArmes', 'caisseArmes', 'gunshop', 'armurerie']], ['soins', ['pharmacie', 'drugstore', 'armoire', 'pharmacieMurale', 'centre']], ['munitions', ['munitions', 'police', 'maritime', 'alcool']], ['chien', ['chien']]];

export function decouper(map) {
  if (map.morceaux) return map.morceaux;
  const rng = graine(((map.seed || 0) ^ 0x4d6f7263) >>> 0), T = map.tile, l = [], g = base(map);
  if (map.pickup >= 0 && map.cars[map.pickup]) map.cars[map.pickup].color = '#6d6f6a';   // l'ancien pick-up de la sortie n'est plus qu'une voiture garée
  for (const rect of map.blocs && map.blocs.length ? dominos(map, rng) : bandes(map)) {
    const e = etudier(map, rect); if (!e) continue;
    const chez = (x, y) => e.D[Math.floor(y / T) * map.cols + Math.floor(x / T)] === 0, dedans = map.conteneurs.filter(c => chez(c.x, c.y)), sortes = new Set(dedans.map(c => c.sorte)), entier = q => !!q && chez((q[0] + q[2]) / 2 * T, (q[1] + q[3]) / 2 * T);
    let herbe = 0, sol = 0; for (const k of e.atteint.file) { sol++; if (g[k] === HERBE) herbe++; }
    const a = { sortes, magasin: entier(map.magasin), camp: entier(map.camp), ferry: entier(map.ferry), maisons: (map.interieurs || []).filter(b => entier(b.rect)).length, herbe: herbe / sol, metro: dedans.some(c => c.sorte === 'escalier' && map.zones[c.versZone] && !map.zones[c.versZone].maison) };
    const tresors = TRESORS.filter(([, s]) => s.some(x => sortes.has(x))).map(([n]) => n); if (a.camp) tresors.push('pillards');
    l.push({ rect, nom: (NOMS[map.id] || NOMS.suburbs)(map, chez, a), danger: a.camp || a.magasin ? 3 : 1 + Math.floor(rng() * 3), n: dedans.filter(c => (c.butin && c.butin.length) || c.arme).length, tresors, etude: e });
  }
  // butin : par rapport aux autres morceaux de la carte ; noms doubles : le côté de la carte
  const tri = l.map(m => m.n).sort((x, y) => x - y);
  l.forEach((m, i) => { m.id = i; m.butin = 1 + (m.n > tri[Math.floor(tri.length / 3)] ? 1 : 0) + (m.n > tri[Math.floor(tri.length * 2 / 3)] ? 1 : 0); });
  for (const nom of new Set(l.map(m => m.nom))) {
    const q = l.filter(m => m.nom === nom); if (q.length < 2) continue;
    // à l'écran, l'ouest de la carte est en haut à gauche ; les noms suivent les colonnes et les rangées
    const cx = m => (m.rect[0] + m.rect[2]) / 2, cy = m => (m.rect[1] + m.rect[3]) / 2, vus = new Set();
    for (const m of q) { const u = cx(m) / map.cols, v = cy(m) / deRue(map)[3], mots = [Math.abs(u - .5) > Math.abs(v - .5) ? (u < .5 ? 'ouest' : 'est') : v < .5 ? 'nord' : 'sud', v < .5 ? 'nord' : 'sud', u < .5 ? 'ouest' : 'est']; mots.push(`${mots[1]}-${mots[2]}`, 'centre', 'nord', 'sud', 'ouest', 'est', 'nord-ouest', 'nord-est', 'sud-ouest', 'sud-est'); const s = mots.find(x => !vus.has(x)) || `${vus.size + 1}`; vus.add(s); m.nom = `${nom} · ${s}`; }
  }
  return (map.morceaux = l);
}
// Le premier : jamais un morceau infesté, s'il y en a d'autres.
export function premier(map) { const l = decouper(map).filter((m, _, t) => !t[0].rang || m.rang === 1), doux = l.filter(m => m.danger < 3), q = doux.length ? doux : l; return q[Math.floor(graine((map.seed || 0) + 77)() * q.length)]; }
export function aChoisir(map, pris, rng, rang = 0) { return melange(rng, map.morceaux.filter(m => !pris.includes(m.id) && (!m.rang || !rang || m.rang === rang))).slice(0, 3); }

// ---------- la partie ----------
// special : un quartier spécial (speciaux.js), que la partie installe à l'arrivée.
export function activer(map, id, { rang = 1, quartier = 1, special = null } = {}) {
  if (map.morceaux && map.morceaux[0].entier) rang = RANGS;   // d'un seul tenant : le pick-up est au bout
  const m = decouper(map).find(q => q.id === id) || map.morceaux[0], { D: D0, atteint, arrivee, sortie } = m.etude, { cols, tile: T } = map, g = base(map), D = D0.slice();
  const rng = graine((((map.seed || 0) + 1) * 7919 ^ (m.id + 1) * 104729 ^ rang * 31) >>> 0), centre = k => [(k % cols + .5) * T, (Math.floor(k / cols) + .5) * T];
  if (!map.tout) {
    map.tout = { zombies: map.zombies, camp: map.camp || null, start: map.start };
    for (const c of map.conteneurs) if (c.butin) c.butin = c.butin.map(o => (o.k === 'cles' || o.k === 'essence' ? { k: 'cartouches', n: 4 } : o));   // plus rien à chercher pour partir
  }
  map.chemin = m.entier ? atteint : null; map.cheminLong = m.entier ? Math.max(1, atteint[sortie.k]) : 0;   // cases depuis le départ, à pied (directeur.js)
  map.dehors = D; map.morceau = { id: m.id, nom: m.nom, rang, entier: !!m.entier, rect: m.rect, danger: m.danger, butin: m.butin, tresors: m.tresors, special };
  // arrivée : quelques pas en deçà du bord
  let k = arrivee.k; for (let i = 0; i < 3; i++) { const n = k - arrivee.dir[0] - arrivee.dir[1] * cols; if (atteint[n] < 0) break; k = n; }
  map.start = centre(k);
  // sortie
  const [dx, dy] = sortie.dir, [ex, ey] = centre(sortie.k), issue = map.issue = { x: ex + dx * T / 2, y: ey + dy * T / 2, k: sortie.k, dir: [dx, dy], larg: sortie.larg, route: sortie.route, pickup: null };
  map.sortie = { x: issue.x, y: issue.y };
  if (rang >= RANGS) {                               // le pick-up blindé, en travers de rien, prêt à partir : deux cases pleines
    let p = null; for (let i = 1; i < 7 && !p; i++) for (const s of [0, 1, -1, 2, -2]) { const a = sortie.k - (dx + dy * cols) * i + (dy + dx * cols) * s, b = a - dx - dy * cols; if (atteint[a] >= 0 && atteint[b] >= 0 && DEHORS.includes(g[a]) && DEHORS.includes(g[b])) { p = [a, b]; break; } }
    if (!p) p = [sortie.k, sortie.k];
    const [ax, ay] = centre(p[0]), [bx, by] = centre(p[1]); for (const q of p) D[q] = 2;
    issue.pickup = { x: (ax + bx) / 2, y: (ay + by) / 2, ang: Math.atan2(dy, dx) }; map.sortie = { x: issue.pickup.x, y: issue.pickup.y };
  }
  for (const c of map.conteneurs) {
    const i = Math.floor(c.y / T) * cols + Math.floor(c.x / T), loin = q => D0[Math.floor(q[1] / T) * cols + Math.floor(q[0] / T)] !== 0;
    c.hors = D0[i] !== 0 || c.sorte === 'pickup' || c.sorte === 'ferry' || c.sorte === 'glaciere' || c.sorte === 'jerrican' || (c.sorte === 'escalier' && (loin(c.vers) || loin(c.pied))) || (c.sorte === 'echelle' && loin(c.vers));
  }
  map.camp = m.tresors.includes('pillards') ? map.tout.camp : null;
  fermer(map, D, sortie); map.zombies = peupler(map, m, D, rng, rang, quartier);
  return map;
}

// Ce qui ferme le morceau : chaque bord entre une case libre du dedans et une case libre du dehors, sauf la sortie.
function fermer(map, D, sortie) {
  const { cols, rows, tile: T } = map, g = base(map), z = deRue(map), l = map.clotures = [], acces = map.acces = [], entree = new Set();
  const [dx, dy] = sortie.dir; for (let i = -Math.floor(sortie.larg / 2); i < Math.ceil(sortie.larg / 2); i++) entree.add(sortie.k + (dy ? i : i * cols));
  for (let r = z[1]; r < z[3]; r++) for (let c = z[0]; c < z[2]; c++) {
    const k = r * cols + c; if (D[k] || SOLIDE[g[k]]) continue;
    for (const [a, b] of DIRS) {
      const C = c + a, R = r + b, n = R * cols + C; if (C < 0 || R < 0 || C >= cols || R >= rows || D[n] !== 1 || SOLIDE[g[n]]) continue;
      if (entree.has(k) && a === dx && b === dy) continue;
      const chezEux = g[n] === CARRELAGE || g[k] === CARRELAGE;
      l.push({ c, r, dir: [a, b], sorte: chezEux ? 'planches' : g[k] === ROUTE || g[n] === ROUTE ? 'route' : 'grillage' });
      if (!chezEux) acces.push([(c + .5) * T, (r + .5) * T, a, b]);
    }
  }
}

// D'un seul tenant : chaque lieu a son compte. DEHORS_N : dans un lieu dehors ; RUE_N : dans un virage ; DEDANS_N : dans un grand bâtiment, du monde dans chaque pièce et
// chaque couloir, tournés à peu près du même côté, personne dans l'entrée. AVANCE : du premier lieu au dernier, il y en a de plus en plus. Le reste arrive en chemin (directeur.js).
export const DEHORS_N = 9, RUE_N = 4, DEDANS_N = 40, AVANCE = [.75, 1.2];
export const combienDans = (q, k, quartier = 1) => Math.round((q.dedans ? DEDANS_N + 4 * (quartier - 1) : q.id === 'virage' ? RUE_N : DEHORS_N + 2 * (quartier - 1)) * (q.dedans ? 1 : [.85, 1, 1.2][(q.danger || 2) - 1]) * (AVANCE[0] + (AVANCE[1] - AVANCE[0]) * k));
function peuplerPieces(map, q, depuis, rng, espece, n, groupe) {
  const { cols, tile: T } = map, out = [], b = map.interieurs.find(b => b.dedale && !b.butin && dansRect(q.rect, b.rect[0], b.rect[1])), salles = [];
  for (const { rect: [c0, r0, c1, r1] } of b ? b.pieces : []) {
    const l = []; for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) { const k = r * cols + c, bout = Math.min(...b.portes.map(p => Math.abs(p[0] - c) + Math.abs(p[1] - r))); if (depuis[k] >= 0 && bout >= 7) l.push(k); }
    if (l.length > 8) salles.push({ l, poids: Math.sqrt(l.length) * (.7 + rng() * .7) });
  }
  const total = salles.reduce((s, q) => s + q.poids, 0); salles.forEach((q, i) => {
    const m = Math.max(1, Math.round(n * q.poids / total)), ang = rng() * Math.PI * 2; for (let j = 0; j < m; j++) { const k = q.l[Math.floor(rng() * q.l.length)], t = espece(); out.push({ x: (k % cols + .5) * T, y: (Math.floor(k / cols) + .5) * T, type: t, ang: ang + (rng() - .5) * 1.8, groupe: groupe + i }); }
  });
  return out;
}

// Des zombies en nombre compté : une ou plusieurs meutes, des petits groupes, le reste esseulé ; un sur cinq environ dans les maisons.
function peupler(map, m, D, rng, rang, quartier) {
  const { cols, tile: T } = map, g = base(map), z = deRue(map), depuis = distances(map, D, Math.floor(map.start[1] / T) * cols + Math.floor(map.start[0] / T)), espece = createEspeces(rng, map.id, quartier + (rang - 1) * .5);
  let fin = 0; for (const k of depuis.file) fin = Math.max(fin, depuis[k]);
  const dehors = depuis.file.filter(k => depuis[k] >= 11 && DEHORS.includes(g[k])), chezEux = depuis.file.filter(k => depuis[k] >= 7 && g[k] === CARRELAGE), out = [], centres = [];
  const n = combien(rang, quartier, m.danger), point = k => [(k % cols + .5) * T, (Math.floor(k / cols) + .5) * T], libre = (x, y) => { const k = Math.floor(y / T) * cols + Math.floor(x / T); return depuis[k] >= 0; };
  const placer = (taille, pres, loin, dehors) => {
    if (!dehors.length) return 0;
    let k = -1; for (let t = 0; t < 60; t++) { const q = dehors[Math.floor(rng() * dehors.length)], [x, y] = point(q), f = depuis[q] / fin; if ((f < pres || f > loin) && t < 40) continue; if (t < 50 && centres.some(p => Math.hypot(p[0] - x, p[1] - y) < 5.5 * T)) continue; k = q; break; }
    if (k < 0) k = dehors[Math.floor(rng() * dehors.length)];
    const [x, y] = point(k), ang = rng() * Math.PI * 2; centres.push([x, y]); let mis = 0;
    for (let i = 0; i < taille; i++) for (let t = 0; t < 12; t++) {
      const a = rng() * Math.PI * 2, d = i ? (.5 + rng() * (taille > 3 ? 1.5 : .8)) * T : 0, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; if (!libre(X, Y)) continue;
      out.push({ x: X, y: Y, type: taille > 3 && i > 1 && rng() < .5 ? 'zombie' : espece(), ang: taille > 1 ? ang + (rng() - .5) * 1.4 : rng() * Math.PI * 2, groupe: centres.length }); mis++; break;
    }
    return mis;
  };
  const semer = (n, dehors, chezEux, meutes) => {
    const chez = chezEux.length > 20 ? Math.round(n * .2) : 0; let reste = n - chez;
    for (let i = 0; i < meutes; i++) reste -= placer(Math.min(reste, 5 + Math.floor(rng() * 3)), m.entier ? 0 : .35, m.entier ? 1 : .92, dehors);
    for (let i = 0; reste > 0 && i < 60; i++) reste -= placer(Math.min(reste, !i || rng() < .5 ? 1 : 2 + Math.floor(rng() * 2)), 0, 1, dehors);
    for (let i = 0; i < chez; i++) { const [x, y] = point(chezEux[Math.floor(rng() * chezEux.length)]), t = espece(); out.push({ x, y, type: t === 'brute' ? 'zombie' : t, ang: rng() * Math.PI * 2, gisant: rng() < .4 }); }
  };
  if (m.entier) {
    const l = map.plan.places, fin = Math.max(...l.map(q => q.rang)); for (const q of l) {
      const n = combienDans(q, q.rang / fin, quartier), ici = k => dansRect(q.rect, k % cols, Math.floor(k / cols)); if (q.dedans) out.push(...peuplerPieces(map, q, depuis, rng, espece, n, 1000 + q.rang * 100)); else semer(n, dehors.filter(ici), chezEux.filter(ici), q.rang && n > 7 ? 1 : 0);
    }
  } else semer(n, dehors, chezEux, 1 + (n > 24 ? 1 : 0) + (n > 38 ? 1 : 0));
  // déjà là : les corps, les pillards de leur camp, les dormeurs du métro et des étages de l'hôpital
  let dormeurs = 0;
  for (const q of map.tout.zombies) {
    const c = Math.floor(q.x / T), r = Math.floor(q.y / T); if (D[r * cols + c]) continue;
    if (q.mort || q.fixe || (q.type === 'pillard' && map.camp)) out.push(q);
    else if (!dansRect(z, c, r) && q.dort && dormeurs++ < 10) out.push(q);
  }
  return out;
}
