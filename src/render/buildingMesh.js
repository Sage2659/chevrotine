// Bâtiments de Bressuire en cubes.
//   relief(map)                 hauteurs de la ville sur une grille de PAS = 12 unités (4 par case), calculées à la demande ;
//   buildingGeometry(map, ids)  un maillage pour plusieurs bâtiments (faces fusionnées ; BORD_CARTE = mur du bord de la carte) ;
//   materiauBati()              le matériau de tous les bâtiments (façades, toits), partagé ; percé par occlusion.js.
// EMPRISE. Les murs suivent les collisions : rien n'est dessiné hors des cases pleines (grid = 1), même là où une
// rue recouvre le contour IGN. Dans une case pleine, un carré de 12 hors de tout contour devient un socle de pierre bas (un muret de 28 si toute la case est ainsi) :
// il n'y a donc jamais d'obstacle invisible. Un mur en biais recule un peu (reculer) pour rester droit malgré les cases
// de 48 ; le socle comble l'écart. Chaque carré appartient à un seul bâtiment (pas de doublon entre voisins).
// FACES. La caméra et le soleil ont une direction fixe : seules les faces +X, +Z et du dessus sont créées.
// FAÇADES. Chaque face est rattachée au côté du contour dont elle est l'escalier : les travées (une fenêtre
// chacune) se répartissent sur la longueur du vrai mur, même en biais. Le motif est choisi dans le shader.
import * as THREE from 'three';
import { hrand } from '../sim/city.js';
import { percer } from './occlusion.js';
import { chezQui } from '../sim/interieurs.js';

export const PAS = 12, SOUS = 4, BORD_CARTE = 65535, HAUT_MAX = 400;
const TOIT_MAGASIN = 122;                            // unités (stripmall.js, acrotère) ; ou map.hautMagasin (downtown.js)
const MINUSCULE = 20;                                // carrés (moins de 6 m²)
const Z = 4;                                         // cube vertical : toutes les hauteurs en sont multiples
const HAUT_MURET = 7;                                // × Z : 28 unités
const TOIT = 0, SOCLE = 1, CHEMINEE = 2, MURET = 3, CLOCHER = 4;                    // matière d'un carré
const F = { toit: 0, mur: 1, aveugle: 2, socle: 3, cheminee: 4, eglise: 5, usine: 6, chateau: 7, clocher: 8, muret: 9, commerce: 10, hangar: 11, bois: 12, brique: 13, boutique: 14, verre: 15 };   // aFac.w
export const FACADES = ['#d6cbb5', '#c9bda4', '#e0d6c2', '#b8ad98', '#cfc0a5', '#d9cfbf', '#bfb3a0', '#cbbfae', '#c4b49a'];
export const ROOFS = ['#8e4d3b', '#7f4535', '#9a5a42', '#87533f', '#a56a4e', '#8b5b46', '#7a5040', '#94503a', '#6c6a69', '#5f6268', '#73777c', '#66605c'];
export const SLATE = ['#5d636b', '#565c66', '#646a72'];

// Hauteur des murs [unités] : clamp(40 + 10 × mètres, 80, 260), en cubes entiers.
export const hauteurMur = m => Math.round(Math.max(80, Math.min(260, 40 + 10 * m)) / Z) * Z;

// Côtés du contour [carrés de 12], sans les décrochements de moins d'un demi-carré.
function simplifier(pts) {
  const p = pts.map(([x, y]) => [x * SOUS, y * SOUS]), n = p.length - 1;
  if (Math.hypot(p[0][0] - p[n][0], p[0][1] - p[n][1]) < 1e-6) p.pop();
  for (let i = 0; p.length > 4 && i < p.length;) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1e-9;
    if (Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l < .5) p.splice(i, 1); else i++;
  }
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1];
    return { x: a[0], y: a[1], dx, dy, l2: dx * dx + dy * dy || 1e-9, l: Math.hypot(dx, dy) || 1e-9, recul: 0 };
  });
}
function distance(e, x, y) {
  let t = ((x - e.x) * e.dx + (y - e.y) * e.dy) / e.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const a = e.x + e.dx * t - x, b = e.y + e.dy * t - y; return Math.sqrt(a * a + b * b);
}

// Pour chaque carré de la boîte : d = plus petite distance (moins le recul du côté) à un côté, plafonnée à max ;
// i = ce côté, ou -1. On ne regarde que les carrés proches de chaque côté : rapide même pour un grand contour.
function champ(cotes, [x0, y0, x1, y1], max) {
  const w = x1 - x0, d = new Float32Array(w * (y1 - y0)).fill(max), quel = new Int16Array(d.length).fill(-1);
  cotes.forEach((e, i) => {
    const m = max + e.recul, bas = Math.min(e.y, e.y + e.dy), haut = Math.max(e.y, e.y + e.dy);
    for (let r = Math.max(y0, Math.floor(bas - m)), fin = Math.min(y1, Math.ceil(haut + m)); r < fin; r++) {
      let ta = 0, tb = 1;                              // partie du côté à moins de m rangées
      if (Math.abs(e.dy) > 1e-6) { const a = (r + .5 - m - e.y) / e.dy, b = (r + .5 + m - e.y) / e.dy; ta = Math.max(0, Math.min(a, b)); tb = Math.min(1, Math.max(a, b)); if (ta > tb) continue; }
      const xa = e.x + e.dx * ta, xb = e.x + e.dx * tb;
      for (let c = Math.max(x0, Math.floor(Math.min(xa, xb) - m)), der = Math.min(x1, Math.ceil(Math.max(xa, xb) + m)); c < der; c++) {
        const v = distance(e, c + .5, r + .5) - e.recul, k = (r - y0) * w + c - x0;
        if (v < d[k]) { d[k] = v; quel[k] = i; }
      }
    }
  });
  return { d, quel };
}

// Les bâtiments effacés (rase.js) ne cachent plus rien : numéros, et 'grand' pour l'hôpital ou le grand magasin.
export const caches = new Set();
// Le point (x, y), à la hauteur z, est-il caché à la caméra par un bâtiment ? (rayon vers elle : 30° de pente, azimut 45°)
const MONTEE = Math.SQRT2 * Math.tan(Math.PI / 6), PAS_RAYON = 6;
export function masque(map, x, y, z) {
  const { larg, haut, h, own } = relief(map);
  // strip mall : le magasin géant est couvert d'un toit que relief ignore ; ce qui est dessous ne se montre pas au travers
  const M = !caches.has('grand') && map.magasin, toit = map.hautMagasin || TOIT_MAGASIN, sous = (a, b) => M && a > M[0] * map.tile && a < M[2] * map.tile && b > M[1] * map.tile && b < M[3] * map.tile;
  if (sous(x, y)) return false;
  for (let d = PAS_RAYON; z + d * MONTEE < HAUT_MAX; d += PAS_RAYON) {
    const c = Math.floor((x + d) / PAS), r = Math.floor((y + d) / PAS);
    if (c < 0 || r < 0 || c >= larg || r >= haut) return false;
    if ((h[r * larg + c] * Z > z + d * MONTEE && !caches.has(own[r * larg + c])) || (z + d * MONTEE < toit && sous(x + d, y + d))) return true;
  }
  return false;
}

// Quelque chose passe-t-il devant le héros ? Bâtiments (masque) et ce qui dépasse des cases (arbres, cloisons, rayons, conteneurs…) ; sondé
// au milieu du corps et sur ses deux flancs. Un mur qu'il longe, à côté de lui à l'écran, ne le cache pas : il reste entier.
const HAUTS = { 6: 50, 10: 190, 11: 48, 12: 70, 14: 90, 15: 44, 16: 32, 17: 86, 18: 60, 19: 110, 21: 260 };
const hautMaison = v => (v.type === 'mobilhome' ? 88 : 100) * (v.haut || 1) + (v.type === 'boutique' ? 16 : 50);
export function devantHeros(map, x, y, z0 = 0) {
  const T = map.tile, lire = (a, b) => { const c = Math.floor(a / T), r = Math.floor(b / T); return c < 0 || r < 0 || c >= map.cols || r >= map.rows ? 0 : map.grid[r * map.cols + c]; };
  const chez = chezQui(map, x, y), lui = (a, b) => chez && a > chez.rect[0] * T && a < chez.rect[2] * T && b > chez.rect[1] * T && b < chez.rect[3] * T;   // chez lui, les murs de devant sont déjà coupés (interieurs.js)
  for (const f of [0, -12, 12]) {
    const X = x + f, Y = y - f; if (f && HAUTS[lire(X, Y)] || hauteurBati(map, X, Y) > z0 + 1) continue;   // ce flanc est dans le mur
    for (const z of [10, 40]) {
      if (masque(map, X, Y, z0 + z)) return true;
      for (let d = 8; d < 250; d += 12) {
        const h = z0 + z + d * MONTEE, t = lire(X + d, Y + d); if ((t === 15 ? 74 : HAUTS[t]) > h && (t === 15 || t === 19 || !lui(X + d, Y + d))) return true;
        const v = map.interieurs && chezQui(map, X + d, Y + d); if (v && v !== chez && !v.masse && hautMaison(v) > h) return true;   // la maison d'à côté, avec son toit
        if (h > 60 && h < 190 && (lire(X + d + 40, Y + d) === 10 || lire(X + d, Y + d + 40) === 10 || lire(X + d - 40, Y + d) === 10 || lire(X + d, Y + d - 40) === 10)) return true;   // la ramure déborde de sa case
      }
    }
  }
  return false;
}

// Hauteur du bâtiment au point (x, y), en unités ; 0 s'il n'y en a pas.
export function hauteurBati(map, x, y) {
  const { larg, haut, h } = relief(map), c = Math.floor(x / PAS), r = Math.floor(y / PAS);
  return c < 0 || r < 0 || c >= larg || r >= haut ? 0 : h[r * larg + c] * Z;
}

const cache = new WeakMap();
// { larg, haut, own (bâtiment de chaque carré, 0 = rien), h (hauteur / 4), mat, preparer(id), boite(id), cotes(id) }
// h n'est définitif qu'après preparer(id) ; own l'est tout de suite.
export function relief(map) {
  let R = cache.get(map); if (R) return R;
  const { grid, bid, cols, rows } = map, larg = cols * SOUS, haut = rows * SOUS;
  const own = new Uint16Array(larg * haut), h = new Uint8Array(larg * haut), mat = new Uint8Array(larg * haut);
  const cotes = [], boites = [], fait = new Uint8Array(map.buildings.length + 1), plats = new Set(), xs = [];
  for (const b of map.buildings) {
    const pts = b.pts; let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    // boîte du bâtiment, socles compris : une case de marge
    boites[b.id] = [Math.max(0, Math.floor(x0) - 1) * SOUS, Math.max(0, Math.floor(y0) - 1) * SOUS, Math.min(cols, Math.ceil(x1) + 1) * SOUS, Math.min(rows, Math.ceil(y1) + 1) * SOUS];
    for (let r = Math.max(0, Math.floor(y0 * SOUS)), fin = Math.min(haut, Math.ceil(y1 * SOUS)); r < fin; r++) {
      const yc = (r + .5) / SOUS, ligne = (r >> 2) * cols; xs.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > yc) !== (yj > yc)) xs.push(xi + (yc - yi) / (yj - yi) * (xj - xi));
      }
      xs.sort((a, c) => a - c);
      for (let q = 0; q + 1 < xs.length; q += 2)
        for (let c = Math.max(0, Math.ceil(xs[q] * SOUS - .5)), der = Math.min(larg - 1, Math.floor(xs[q + 1] * SOUS - .5)); c <= der; c++) {
          const k = ligne + (c >> 2), s = r * larg + c;
          if (grid[k] === 1 && (own[s] === 0 || bid[k] === b.id)) own[s] = b.id;
        }
    }
  }
  for (let k = 0; k < grid.length; k++) {
    if (grid[k] !== 1 && grid[k] !== 6) continue;
    for (let s = Math.floor(k / cols) * SOUS * larg + k % cols * SOUS, j = 0; j < SOUS; j++, s += larg) for (let i = s; i < s + SOUS; i++) {
      if (grid[k] === 6) { own[i] = BORD_CARTE; mat[i] = MURET; h[i] = 15; }
      else if (own[i] === 0) { own[i] = bid[k]; mat[i] = SOCLE; h[i] = 2; }
    }
  }
  // port : piles de conteneurs, dessinées par render/port.js ; ici, seulement leur hauteur, pour ce qu'elles cachent
  for (const { rect: [c0, r0, c1, r1], h: H } of map.piles || []) for (let r = r0 * SOUS; r < r1 * SOUS; r++) h.fill(Math.round(H / Z), r * larg + c0 * SOUS, r * larg + c1 * SOUS);

  // Matières avant toute préparation : la seule chose qu'un bâtiment lit de ses voisins, dont l'ordre de préparation
  // dépend du chemin du joueur.
  const mat0 = mat.slice();

  // Donne à chaque côté son recul [carrés] : assez pour qu'aucun carré de rue ne morde dans le mur.
  function reculer(id, S, boite) {
    const [x0, y0, x1, y1] = boite, out = S.map(() => 0); let aire = 0, tour = 0;
    for (const e of S) { aire += e.x * e.dy - e.y * e.dx; tour += e.l; }
    const sens = Math.sign(aire), max = Math.min(3, Math.abs(aire) / 2 / tour * .8);
    // vers l'intérieur : (-dy, dx) × sens. Côté mitoyen : pas de recul, il ouvrirait un vide entre les maisons
    const libre = S.map(e => {
      let n = 0, prises = 0;
      for (let t = .5; t < e.l; t++, n++) {
        const c = Math.floor(e.x + e.dx * t / e.l + e.dy / e.l * sens * 2.5), r = Math.floor(e.y + e.dy * t / e.l - e.dx / e.l * sens * 2.5);
        if (c >= 0 && r >= 0 && c < larg && r < haut) { const v = own[r * larg + c]; if (v && v !== id && mat0[r * larg + c] !== SOCLE) prises++; }
      }
      return prises < n * .3;
    });
    const pres = champ(S, boite, max);
    for (let r = y0, k = 0; r < y1; r++) for (let c = x0; c < x1; c++, k++) {
      const i = pres.quel[k], d = pres.d[k];
      if (own[r * larg + c] || i < 0 || !libre[i] || d <= out[i]) continue;
      const e = S[i]; if (((r + .5 - e.y) * e.dx - (c + .5 - e.x) * e.dy) * sens > 0) out[i] = d;
    }
    S.forEach((e, i) => { e.recul = out[i]; });
    let reste = 0, tout = 0; const apres = champ(S, boite, 1);
    for (let r = y0, k = 0; r < y1; r++) for (let c = x0; c < x1; c++, k++) if (own[r * larg + c] === id && mat[r * larg + c] !== SOCLE) { tout++; if (apres.d[k] > 0) reste++; }
    if (reste < tout * .45) for (const e of S) e.recul = 0;      // un petit bâtiment garde ses murs, même dentelés
  }

  function preparer(id) {
    if (id === BORD_CARTE || fait[id]) return;
    fait[id] = 1;
    const b = map.buildings[id - 1], S = cotes[id] = simplifier(b.pts), [x0, y0, x1, y1] = boites[id], H = hauteurMur(b.h) / Z;
    const plat = (b.nat >= 3 && b.nat !== 5) || (b.nat === 0 && hrand(id, 8, 8) < .08), eglise = b.nat === 1;
    // quatre côtés : toit à deux pans, le faîte dans la longueur ; sinon chaque côté a son pan
    let pans = S;
    if (S.length === 4 && !eglise) { const i = S[0].l + S[2].l > S[1].l + S[3].l ? 0 : 1; pans = [S[i], S[i + 2]]; }
    reculer(id, S, boites[id]);
    const pente = eglise ? 4 : b.nat === 5 ? 1 : 2, rangs = eglise ? 12 : b.nat === 2 ? 9 : 7, faite = [], bords = champ(S, boites[id], plat ? 1.5 : rangs).d, pentes = pans === S ? bords : champ(pans, boites[id], rangs).d; let kMax = 0;
    const mur = s => own[s] === id && mat[s] !== SOCLE;
    for (let r = y0, i = 0; r < y1; r++) for (let c = x0; c < x1; c++, i++) if (bords[i] <= 0 && mur(r * larg + c)) { mat[r * larg + c] = SOCLE; h[r * larg + c] = 2; }
    // un reste isolé trop petit ferait un poteau : pierre à la place
    const vus = new Set();
    for (let r = y0; r < y1; r++) for (let c = x0; c < x1; c++) {
      const s0 = r * larg + c; if (!mur(s0) || vus.has(s0)) continue;
      const tas = [s0]; let seul = true; vus.add(s0);
      for (let i = 0; i < tas.length; i++) for (const n of [tas[i] - 1, tas[i] + 1, tas[i] - larg, tas[i] + larg]) {
        if (mur(n)) { if (!vus.has(n)) { vus.add(n); tas.push(n); } } else if (own[n] && own[n] !== id && mat0[n] !== SOCLE) seul = false;
      }
      if (seul && tas.length < MINUSCULE) for (const s of tas) { mat[s] = SOCLE; h[s] = 2; }
    }
    // une case sans aucun mur arrête pourtant le joueur et les balles : muret, au lieu d'un socle bas
    for (let r = y0; r < y1; r += SOUS) for (let c = x0; c < x1; c += SOUS) {
      let socles = 0, murs = 0;
      for (let k = 0; k < 16; k++) { const s = (r + (k >> 2)) * larg + c + (k & 3); if (own[s] === id && mat[s] === SOCLE) socles++; else if (own[s] === id || (own[s] && mat0[s] !== SOCLE)) murs++; }
      if (socles && !murs) for (let k = 0; k < 16; k++) { const s = (r + (k >> 2)) * larg + c + (k & 3); if (own[s] === id) h[s] = HAUT_MURET; }
    }
    for (let r = y0, i = 0; r < y1; r++) for (let c = x0; c < x1; c++, i++) {
      const s = r * larg + c; if (own[s] !== id || mat[s] === SOCLE) continue;
      if (plat) { h[s] = bords[i] < 1.05 ? H : H - 2; continue; }      // toit plat, acrotère
      const k = Math.max(0, Math.floor(pentes[i])); h[s] = H + k * pente;
      if (k > kMax) { kMax = k; faite.length = 0; } if (k === kMax) faite.push(c, r);
    }
    if (plat) plats.add(id);
    if (plat || !faite.length) return;
    if (eglise && b.h > 15) {                         // clocher, à l'ouest de la nef
      let ox = Infinity, oy = 0; for (let i = 0; i < faite.length; i += 2) if (faite[i] < ox) { ox = faite[i]; oy = faite[i + 1]; }
      for (let r = oy - 6; r < oy + 6; r++) for (let c = ox - 6; c < ox + 6; c++) {
        const s = r * larg + c, d = Math.min(c - ox + 6, ox + 5 - c, r - oy + 6, oy + 5 - r);
        if (own[s] === id && mat[s] !== SOCLE) { mat[s] = CLOCHER; h[s] = H + 24 + d * 4; }
      }
    } else if ((b.nat === 0 || b.nat === 5) && kMax >= 1 && faite.length > 10) {            // cheminées, au faîte
      const n = faite.length / 2, nb = n > 14 ? 2 : 1;
      for (let j = 0; j < nb; j++) {
        // jamais au ras d'un mur : elle descendrait jusqu'au sol
        const dansToit = s => [s, s - 1, s + 1, s - larg, s + larg].every(q => own[q] === id && mat[q] === TOIT);
        for (let e = 0, i = Math.floor((j + hrand(id, 9, j)) / nb * n); e < n; e++, i = (i + 1) % n) {
          const s = faite[i * 2 + 1] * larg + faite[i * 2]; if (!dansToit(s) || !dansToit(s + larg)) continue;
          mat[s] = mat[s + larg] = CHEMINEE; h[s] += 5; h[s + larg] = h[s]; break;
        }
      }
    }
  }
  R = { larg, haut, own, h, mat, plats, preparer, boite: id => boites[id], cotes: id => cotes[id] };
  cache.set(map, R); return R;
}

const _c = new THREE.Color(), lin = hex => _c.set(hex).toArray();
const PIERRE = lin('#a39a88'), BRIQUE = lin('#8d5a45'), MUR_BORD = lin('#8b8f94');
function couleurs(b, plat) {
  if (b.nat === 1) return { toit: lin(SLATE[0]), mur: lin('#cbbf9f'), type: F.eglise };
  if (b.nat === 2) return { toit: lin(SLATE[1]), mur: lin('#b3a78c'), type: F.chateau };
  if (b.nat === 4) return { toit: lin(b.toit), mur: lin(b.mur), type: b.face ? F.commerce : F.hangar };   // strip mall : b.face ('S' ou 'E') : le côté des vitrines
  if (b.nat === 5) return { toit: lin(b.toit), mur: lin(b.mur), type: F.bois };                                     // triple-decker : bardage de bois, pignon
  if (b.nat === 6) return { toit: lin(b.toit), mur: lin(b.mur), type: b.verre ? F.verre : b.vitrine ? F.boutique : F.brique };   // immeuble de brique ; b.verre : tour de verre ; b.vitrine : commerce au pied, du côté b.face
  if (b.nat === 3) return { toit: lin('#6f7378'), mur: lin('#9ea5ad'), type: F.usine };
  return { toit: lin(plat ? '#7d7a73' : ROOFS[Math.floor(hrand(b.id, 7, 3) * ROOFS.length)]), mur: lin(FACADES[Math.floor(hrand(b.id, 5, 1) * FACADES.length)]), type: F.mur };
}

// Tampons de sommets réutilisés d'un appel à l'autre : des listes ordinaires feraient travailler le ramasse-miettes
// (à-coups de 15 ms en marchant).
const TAILLES = { position: 3, normal: 3, color: 3, aFac: 4, aGraine: 1, aMur: 2 };
function reserver(V, n) {
  if (n <= V.places) return;
  V.places = Math.max(n, V.places * 2, 4096);
  for (const nom in TAILLES) { const a = new Float32Array(V.places * TAILLES[nom]); if (V[nom]) a.set(V[nom]); V[nom] = a; }
}
// Un maillage bâti en plusieurs fois : { vider(), ajouter(map, ids, zone), geometrie() }.
export function createEcriture() {
  const V = { places: 0, ns: 0 };                      // ns : sommets écrits
  return {
    vider() { V.ns = 0; },
    ajouter(map, ids, zone = null) { ecrire(V, map, ids, zone); },
    geometrie() {
      const { ns } = V, g = new THREE.BufferGeometry(), index = new Uint32Array(ns / 4 * 6);
      for (const nom in TAILLES) g.setAttribute(nom, new THREE.BufferAttribute(V[nom] ? V[nom].slice(0, ns * TAILLES[nom]) : new Float32Array(0), TAILLES[nom]));
      for (let f = 0, b = 0; b < ns; f += 6, b += 4) { index[f] = index[f + 3] = b; index[f + 1] = b + 1; index[f + 2] = index[f + 4] = b + 2; index[f + 5] = b + 3; }
      g.setIndex(new THREE.BufferAttribute(index, 1));
      if (ns) g.computeBoundingSphere(); else g.boundingSphere = new THREE.Sphere();
      return g;
    },
  };
}
const ecriture = createEcriture();
export function buildingGeometry(map, ids, zone = null) { ecriture.vider(); ecriture.ajouter(map, ids, zone); return ecriture.geometrie(); }

// zone : [c0, r0, c1, r1] en cases, obligatoire pour BORD_CARTE (le mur du bord est découpé par morceau).
// Attributs : position, normal, color (linéaire), aFac (travée, travée de la porte, hauteur du mur, type F), aGraine (numéro).
// aMur : normale horizontale du vrai mur, pour l'éclairage (0, 0 ailleurs) : une façade en biais garde ainsi une teinte
// presque unie malgré ses marches. Numéro de travée = côté du contour × 64 + rang de la fenêtre sur ce côté.
function ecrire(V, map, ids, zone) {
  const R = relief(map), { larg, haut, own, h, mat } = R;
  // q : 4 coins, sens direct vu de l'extérieur ; u0 : travée aux coins 0 et 3, u1 : aux coins 1 et 2
  const face = (q, n, col, u0, u1, porte, H, type, id, m0 = 0, m1 = 0) => {
    reserver(V, V.ns + 4);
    for (let i = 0; i < 4; i++, V.ns++) {
      const { ns } = V;
      for (let e = 0; e < 3; e++) { V.position[ns * 3 + e] = q[i * 3 + e]; V.normal[ns * 3 + e] = n[e]; V.color[ns * 3 + e] = col[e]; }
      const a = ns * 4; V.aFac[a] = i === 0 || i === 3 ? u0 : u1; V.aFac[a + 1] = porte; V.aFac[a + 2] = H; V.aFac[a + 3] = type;
      V.aGraine[ns] = id; V.aMur[ns * 2] = m0; V.aMur[ns * 2 + 1] = m1;
    }
  };
  for (const id of ids) {
    const bord = id === BORD_CARTE, b = bord ? null : map.buildings[id - 1], [x0, y0, x1, y1] = bord ? zone.map(v => v * SOUS) : R.boite(id);
    R.preparer(id);
    const S = bord ? [] : R.cotes(id), H = bord ? 60 : hauteurMur(b.h), col = bord ? null : couleurs(b, R.plats.has(id));
    const travees = S.map(e => { const L = e.l * PAS; return L < 30 ? 0 : Math.min(60, Math.max(1, Math.round(L / 46))); });
    const portes = travees.map((n, i) => (n && (b.nat === 1 ? n > 3 : n > 1 || hrand(id, i, 4) < .6) ? i * 64 + (b.nat === 4 ? n >> 1 : Math.floor(hrand(id, i, 3) * n)) : -1));

    // dessus : rectangles de même hauteur et de même matière
    const w = x1 - x0, vu = new Uint8Array(w * (y1 - y0));
    for (let r = y0; r < y1; r++) for (let c = x0; c < x1; c++) {
      const s = r * larg + c; if (own[s] !== id || vu[(r - y0) * w + c - x0]) continue;
      const hs = h[s], m = mat[s], libre = (cc, rr) => { const q = rr * larg + cc; return own[q] === id && h[q] === hs && mat[q] === m && !vu[(rr - y0) * w + cc - x0]; };
      let c2 = c + 1; while (c2 < x1 && libre(c2, r)) c2++;
      let r2 = r + 1; for (; r2 < y1; r2++) { let ok = true; for (let q = c; q < c2 && ok; q++) ok = libre(q, r2); if (!ok) break; }
      for (let j = r; j < r2; j++) vu.fill(1, (j - y0) * w + c - x0, (j - y0) * w + c2 - x0);
      const y = hs * Z, [k, type] = m === SOCLE ? [PIERRE, F.socle] : m === CHEMINEE ? [BRIQUE, F.cheminee] : m === MURET ? [MUR_BORD, F.muret] : [col.toit, F.toit];
      face([c * PAS, y, r2 * PAS, c2 * PAS, y, r2 * PAS, c2 * PAS, y, r * PAS, c * PAS, y, r * PAS], [0, 1, 0], k, 0, 0, -1, H, type, id);
    }

    // côtés : axe 0 = faces +X (on avance en Z), axe 1 = faces +Z (on avance en X)
    for (let axe = 0; axe < 2; axe++) {
      const pas = axe ? larg : 1, n = axe ? [0, 0, 1] : [1, 0, 0], [a0, a1, t0, t1] = axe ? [y0, y1, x0, x1] : [x0, x1, y0, y1];
      for (let a = a0; a < a1; a++) {
        let run = null;                                // { t, bas, haut, type, cote, col } en cours
        const travee = q => {
          const x = axe ? q : a + 1, y = axe ? a + 1 : q;
          if (run.cote < 0) return (x - y) / 4 + 4096;  // hors contour (rue percée dans le bâtiment) : travées régulières
          const e = S[run.cote]; return run.cote * 64 + ((x - e.x) * e.dx + (y - e.y) * e.dy) / e.l2 * travees[run.cote];
        };
        const finir = t => {
          if (!run) return;
          const plan = (a + 1) * PAS, ua = travee(run.t), ub = travee(t), p = run.t * PAS, q = t * PAS, y = run.bas * Z, Y = run.haut * Z;
          const porte = run.cote >= 0 ? portes[run.cote] : -1, e = S[run.cote];
          let m0 = 0, m1 = 0;
          if (e) { m0 = e.dy / e.l; m1 = -e.dx / e.l; if ((axe ? m1 : m0) < 0) { m0 = -m0; m1 = -m1; } }
          if (axe) face([p, y, plan, q, y, plan, q, Y, plan, p, Y, plan], n, run.col, ua, ub, porte, H, run.type, id, m0, m1);
          else face([plan, y, q, plan, y, p, plan, Y, p, plan, Y, q], n, run.col, ub, ua, porte, H, run.type, id, m0, m1);
          run = null;
        };
        for (let t = t0; t < t1; t++) {
          const c = axe ? t : a, r = axe ? a : t, s = r * larg + c;
          if (own[s] !== id) { finir(t); continue; }
          const dedans = axe ? r + 1 < haut : c + 1 < larg, v = dedans ? own[s + pas] : 0;
          if (v && v !== id) R.preparer(v);
          const bas = v ? h[s + pas] : 0, top = h[s], m = mat[s], mv = v ? mat[s + pas] : 0;
          if (bas >= top) { finir(t); continue; }
          let type, k, cote = -1;
          if (m === SOCLE) { type = F.socle; k = PIERRE; } else if (m === CHEMINEE) { type = F.cheminee; k = BRIQUE; } else if (m === MURET) { type = F.muret; k = MUR_BORD; }
          else if (m === CLOCHER) { type = v === id && mv === CLOCHER ? F.toit : F.clocher; k = type === F.toit ? col.toit : col.mur; }
          else if (v === id && mv !== SOCLE) { type = F.toit; k = col.toit; }
          else {
            k = col.mur; type = (axe ? 'S' : 'E') === b.face ? col.type : col.type === F.commerce ? F.hangar : col.type === F.boutique ? F.brique : col.type;
            const x = axe ? c + .5 : c + 1, y = axe ? r + 1 : r + .5; let best = 3;
            for (let i = 0; i < S.length; i++) {       // côté le plus proche, de préférence tourné comme la face
              const e = S[i], d = Math.abs(distance(e, x, y) - e.recul) + (1 - Math.abs(axe ? e.dx : e.dy) / e.l) * .75;
              if (d < best) { best = d; cote = i; }
            }
            if ((v && mv !== SOCLE) || (cote >= 0 && !travees[cote])) type = F.aveugle;   // au-dessus du voisin : pignon nu
          }
          if (run && (run.bas !== bas || run.haut !== top || run.type !== type || run.cote !== cote)) finir(t);
          if (!run) run = { t, bas, haut: top, type, cote, col: k };
        }
        finir(t1);
      }
    }
  }
}

// ---------- façades : masques de 48 × 56 unités, un pixel par unité, dessinés en carrés de 2 ----------
// Rouge : clarté (128 = inchangée) ; vert : volets et portes ; bleu : vitre ; alpha : encadrement clair.
const MOTIF_L = 48, MOTIF_H = 56;
const MOTIFS = { nu: 0, volets: 1, clos: 2, pierre: 3, porte: 4, vitrine: 5, garage: 6, planches: 7, ogive: 8, usine: 9, abat: 10, meurtriere: 11 };
function planche() {
  const n = Object.keys(MOTIFS).length, D = new Uint8Array(MOTIF_L * MOTIF_H * 4 * n);
  for (let i = 0; i < D.length; i += 4) D[i] = 128;
  let m = 0;
  // rectangle en unités, y depuis le bas de l'étage ; canal : m mur, v volet, g vitre, c encadrement ; f : clarté
  const b = (x, y, w, h, canal, f = 1) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const k = ((m * MOTIF_H + j) * MOTIF_L + i) * 4;
      D[k] = Math.min(255, 128 * f); D[k + 1] = canal === 'v' ? 255 : 0; D[k + 2] = canal === 'g' ? 255 : 0; D[k + 3] = canal === 'c' ? 255 : 0;
    }
  };
  const lames = (x, y, w, h) => { b(x, y, w, h, 'v'); for (let j = y + 2; j < y + h - 2; j += 4) b(x + 2, j, w - 4, 2, 'v', .74); };
  const fenetre = (x, y, w, h) => {
    b(x - 2, y - 2, w + 4, h + 4, 'c'); b(x, y, w, h, 'g'); b(x, y + h - 4, w, 4, 'g', .6); b(x + w / 2 - 1, y, 2, h, 'c', .92); b(x, y + 14, w, 2, 'c', .92);
    b(x - 4, y - 4, w + 8, 2, 'c', 1.05); b(x - 4, y - 6, w + 8, 2, 'm', .72);
  };
  m = MOTIFS.volets; fenetre(16, 10, 16, 24); lames(4, 8, 10, 28); lames(34, 8, 10, 28);
  m = MOTIFS.clos; b(14, 8, 20, 28, 'c'); lames(16, 10, 8, 24); lames(24, 10, 8, 24); b(12, 6, 24, 2, 'c'); b(12, 4, 24, 2, 'm', .72);
  m = MOTIFS.pierre; b(12, 8, 24, 30, 'c', .9); fenetre(16, 10, 16, 24);
  m = MOTIFS.porte; b(10, 0, 28, 54, 'c', .94); b(14, 0, 20, 50, 'v'); b(14, 42, 20, 6, 'g'); b(14, 40, 20, 2, 'c');
  for (const x of [16, 25]) for (const y of [6, 24]) b(x, y, 7, 14, 'v', .72);
  b(30, 20, 2, 3, 'c', 1.2); b(8, 0, 32, 3, 'c', .8);
  m = MOTIFS.vitrine; b(2, 0, 44, 50, 'v'); b(4, 8, 40, 30, 'g'); b(4, 36, 40, 2, 'v', .7); b(22, 8, 3, 30, 'v', .85); b(4, 2, 40, 4, 'v', .72); b(4, 40, 40, 8, 'v', 1.15); b(6, 26, 8, 8, 'g', 1.7); b(2, 50, 44, 3, 'c');
  m = MOTIFS.garage; b(4, 0, 40, 48, 'c', .9); b(7, 0, 34, 45, 'v'); for (let y = 6; y < 43; y += 8) b(7, y, 34, 2, 'v', .7);
  m = MOTIFS.planches; b(12, 8, 24, 30, 'c', .85); b(14, 10, 20, 26, 'g', .4); for (const [y, x] of [[12, 12], [20, 10], [28, 13]]) { b(x, y, 25, 6, 'v'); b(x, y, 25, 1, 'v', .6); }
  m = MOTIFS.ogive;
  for (let j = 0; j < 54; j += 2) {
    const l = (j < 34 ? 12 : Math.round(12 * Math.sqrt(1 - ((j - 34) / 20) ** 2))) & ~1;
    if (l) b(24 - l, j, 2 * l, 2, 'c', .9); if (l > 4 && j > 3) b(28 - l, j, 2 * l - 8, 2, 'g');
  }
  b(23, 4, 2, 44, 'c', .9);
  m = MOTIFS.usine; for (let x = 0; x < 48; x += 8) b(x, 0, 2, 56, 'm', .84); b(2, 34, 44, 14, 'c', .8); b(4, 36, 18, 10, 'g'); b(26, 36, 18, 10, 'g');
  m = MOTIFS.abat; b(10, 4, 28, 44, 'c', .92); b(14, 6, 20, 38, 'g', .5); for (let y = 8; y < 44; y += 6) b(14, y, 20, 3, 'm', .62);
  m = MOTIFS.meurtriere; b(18, 10, 12, 26, 'c', .9); b(21, 12, 6, 22, 'g', .6);
  const t = new THREE.DataArrayTexture(D, MOTIF_L, MOTIF_H, n);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const VOLETS = ['#5f7f96', '#8fa3a8', '#6b7f5a', '#7a3b34', '#e2ddd0', '#4c5a4a', '#8a6a48', '#3f5566'];

let materiau = null;
// Partagé par toute la ville, jamais libéré.
export function materiauBati() {
  if (materiau) return materiau;
  materiau = new THREE.MeshLambertMaterial({ name: 'bati', vertexColors: true });
  materiau.userData.bati = true;                     // s'efface avec son immeuble (rase.js)
  materiau.shadowSide = THREE.FrontSide;             // les faces arrière n'existent pas
  const uniformes = { uMotifs: { value: planche() }, uVolets: { value: VOLETS.map(v => new THREE.Color(v)) } }, M = MOTIFS;
  materiau.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniformes);
    const varyings = 'varying vec3 vPosB; varying float vU; flat varying vec3 vFac; flat varying float vGraine; flat varying vec3 vNB;';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aFac; attribute float aGraine; attribute vec2 aMur; ${varyings}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (dot(aMur, aMur) > 0.) objectNormal = normalize(mix(normal, vec3(aMur.x, 0., aMur.y), .75));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosB = position; vU = aFac.x; vFac = aFac.yzw; vGraine = aGraine; vNB = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${varyings} uniform sampler2DArray uMotifs; uniform vec3 uVolets[${VOLETS.length}];
      float alea(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float bande(float y, float a, float b) { return smoothstep(a - .7, a + .7, y) * (1. - smoothstep(b - .7, b + .7, y)); }
      vec3 batir(vec3 mur) {
        int type = int(vFac.z + .5); float H = vFac.y, y = vPosB.y;
        vec2 dx = vec2(dFdx(vU), dFdx(y) / ${MOTIF_H}.), dy = vec2(dFdy(vU), dFdy(y) / ${MOTIF_H}.);   // avant toute sortie : indéfinies après
        float grain = alea(floor((vPosB - vNB * 2.) / 4.));                    // un cube de 4 unités = une nuance
        if (type == ${F.toit}) return mix(vec3(dot(mur, vec3(.3, .59, .11))), mur, .84) * (.9 + .2 * grain) * (vNB.y > .5 ? 1.05 : .78);
        if (type == ${F.cheminee}) return vNB.y > .5 ? mur * .35 : mur * (.8 + .4 * grain);
        if (type == ${F.socle}) return mur * (.9 + .16 * grain);
        if (type == ${F.muret}) return mur * (.93 + .14 * grain) * (vNB.y > .5 ? 1.1 : 1. - .25 * step(mod(y, 20.), 4.));
        mur *= .97 + .06 * grain;
        if (type == ${F.chateau} || type == ${F.eglise} || type == ${F.clocher}) mur *= .9 + .16 * alea(floor((vPosB - vNB * 2.) / vec3(12., 8., 12.)));   // pierres
        mur *= .84 + .16 * smoothstep(0., 46., y);                             // bas des murs sali
        if (type != ${F.usine}) mur *= 1. - .2 * bande(y, -5., 9.);            // soubassement
        if (type == ${F.verre}) {                                              // mur-rideau : reflets du ciel en biais, meneaux, planchers
          float l = vNB.x > .5 ? vPosB.z : vPosB.x, carreau = alea(vec3(floor(l / 24.), floor(y / 30.), vGraine)), ciel = .5 + .5 * sin(l * .011 + y * .02 + vGraine * 9.);
          vec3 v = mur * (.42 + .22 * carreau + .5 * ciel * ciel); v = mix(v, vec3(1.05, .75, .36), step(.975, carreau) * .7);
          v *= 1. - .45 * step(mod(l, 24.), 2.2); v = mix(v, mur * .5, step(mod(y, 30.), 5.)); return y < 50. ? mix(v, mur * .3, .5) : y > H - 8. ? mur * .8 : v;
        }
        if (type == ${F.hangar}) return mur * (1. - .12 * step(mod(y, 12.), 1.6)) * (.95 + .1 * alea(floor((vPosB - vNB * 2.) / vec3(24., 12., 24.))));   // parpaings peints
        if (type == ${F.bois}) mur *= (1. - .16 * step(mod(y, 6.), 1.5)) * (.97 + .06 * alea(vec3(floor(y / 6.), vGraine, 2.)));   // bardage
        if (type >= ${F.brique}) { float l = vNB.x > .5 ? vPosB.z : vPosB.x, rang = floor(y / 4.); mur *= .84 + .3 * alea(vec3(floor(l / 9. + mod(rang, 2.) * .5), rang, vGraine)); }
        if (type == ${F.aveugle} || (y > H && type != ${F.clocher})) return mur;
        float travee = floor(vU), fu = vU - travee, v = y, motif = 0., h1, etage = 0., style = alea(vec3(vGraine, 3., 7.)), corniche = H - 8.;
        bool porte = travee == vFac.x;
        if (type == ${F.eglise}) {
          if (porte) { motif = ${M.porte}.; v = y * .8; }
          else if (mod(travee, 2.) < .5) { motif = ${M.ogive}.; v = (y - 26.) * .48; dx.y *= .48; dy.y *= .48; }
        } else if (type == ${F.clocher}) { corniche = 1e4; if (y > H + 30.) motif = ${M.abat}.; v = y - H - 34.; }
        else if (type == ${F.usine}) { motif = porte ? ${M.garage}. : ${M.usine}.; if (y > 56. && !porte) v = 20.; }
        else if (y < 56.) {
          h1 = alea(vec3(vGraine, travee, 1.));
          if (porte) motif = ${M.porte}.;
          else if (type == ${F.commerce} || type == ${F.boutique}) motif = ${M.vitrine}.;
          else if (type >= ${F.bois}) motif = h1 < .12 ? ${M.planches}. : ${M.pierre}.;
          else if (type == ${F.chateau}) motif = h1 < .5 ? ${M.meurtriere}. : 0.;
          else if (style < .13) motif = ${M.vitrine}.;
          else motif = h1 < .08 ? ${M.garage}. : h1 < .2 ? 0. : h1 < .3 ? ${M.planches}. : h1 < .5 ? ${M.clos}. : style > .7 ? ${M.pierre}. : ${M.volets}.;
        } else {
          float reste = type == ${F.commerce} ? 0. : corniche - 56., n = floor(reste / 34. + .25);
          if (n >= 1.) {
            float e = reste / n; etage = 1. + floor((y - 56.) / e); v = mod(y - 56., e) + (40. - e) * .5;
            h1 = alea(vec3(vGraine, travee, 1. + etage));
            motif = type >= ${F.bois} ? (h1 < .1 ? ${M.planches}. : ${M.pierre}.) : type == ${F.chateau} ? (h1 < .6 ? ${M.pierre}. : 0.) : h1 < .07 ? 0. : h1 < .12 ? ${M.planches}. : h1 < .3 ? ${M.clos}. : style > .7 ? ${M.pierre}. : ${M.volets}.;
          }
        }
        if (motif > .5 && v > 0. && v < ${MOTIF_H}.) {
          vec4 t = textureGrad(uMotifs, vec3(fu, v / ${MOTIF_H}., motif), dx, dy);
          vec3 volet = motif == ${M.planches}. ? vec3(.27, .17, .09) : uVolets[int(alea(vec3(vGraine, 11., 5.)) * ${VOLETS.length - .01})];
          vec3 vitre = alea(vec3(vGraine, travee, 20. + etage)) < .07 ? vec3(1.1, .72, .3) : vec3(.05, .075, .1);   // quelques lampes allumées
          mur = mix(mur, min(mur * 1.25 + .05, vec3(.95)), t.a); mur = mix(mur, volet, t.g); mur = mix(mur, vitre, t.b);
          mur *= t.r * 2.;
        }
        if (type == ${F.mur}) mur *= 1. - .14 * bande(y, 54., 56.);
        mur = mix(mur, mur * 1.22, bande(y, corniche, H + 9.));
        return mur * (1. - .35 * bande(y, corniche - 4., corniche));
      }`).replace('#include <color_fragment>', 'diffuseColor.rgb = batir(vColor.rgb);');
  };
  materiau.customProgramCacheKey = () => 'bati';
  return percer(materiau);
}
