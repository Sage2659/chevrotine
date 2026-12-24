// Sol de Bressuire. La ville est découpée en morceaux de CASES × CASES cases ; chacun a une texture de TEXELS² pixels.
//   peindreCases(pixels, sols, map, cx, cy, r0, r1, c0, c1)  peint les cases des rangées r0…r1 - 1 et colonnes c0…c1 - 1 du morceau ;
//   marquer(pixels, sols, map, cx, cy)               puis le marquage (axes, passages piétons), une fois les rangées finies ;
//       pixels : Uint32Array(TEXELS²) (RGBA), sols : Uint8Array (revêtement de chaque cube, voir SOL) : tampons() ;
//   paintChunk(ctx, map, cx, cy)   le morceau entier dans un canvas 2D ;
//   createStreetNames(map)         un seul maillage pour tous les noms de rues, net à toutes les échelles.
// Un « cube » de sol fait 3 unités (2 pixels). La grille n'a que des cases de 48 : les limites entre revêtements sont
// arrondies (parts lissées des 9 cases voisines), et chaussées et trottoirs suivent le vrai tracé (map.roads). Cela ne change
// pas les collisions (on marche sur les deux) ; l'eau et le sol des bâtiments, eux, ne sortent jamais de leurs cases.
import * as THREE from 'three';

export const CASES = 32, TEXELS = 1024;
const N = 16, CUBES = CASES * N;                     // cubes par case, par morceau
export const SOL = { route: 0, trottoir: 1, pave: 2, herbe: 3, sousbois: 4, cour: 5, eau: 6, bati: 7, bord: 8, carrelage: 9, neant: 10 };
const { route: ROUTE, trottoir: TROTTOIR, pave: PAVE, herbe: HERBE, sousbois: SOUSBOIS, cour: COUR, eau: EAU, bati: BATI, bord: BORD, carrelage: CARRELAGE, neant: NEANT } = SOL;
// par valeur de map.grid ; -1 : arbre, le sol de ses voisines
const DE_GRILLE = [COUR, BATI, ROUTE, PAVE, HERBE, EAU, BORD, TROTTOIR, ROUTE, SOUSBOIS, -1, HERBE, CARRELAGE, CARRELAGE, CARRELAGE, -3, -2, -2, -2, -3, NEANT, ROUTE, ROUTE];   // -1, -2 : le sol qui l'entoure ; -3 : carrelage s'il y en a à côté, sinon trottoir
// par revêtement
const TEINTES = [[84, 86, 91], [152, 148, 139], [139, 122, 101], [92, 106, 64], [80, 79, 48], [134, 122, 100], [54, 96, 112], [40, 36, 34], [90, 88, 84], [176, 172, 160], [9, 10, 12]];
const BORDURE = [186, 182, 172], CANIVEAU = [66, 68, 72], BERGE = [122, 116, 104], PEINTURE = [214, 211, 198], DEHORS = [27, 30, 34];
const FEUILLE = [128, 92, 48], MOUSSE = [58, 78, 40];

const hacher = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const alea = (x, y) => (hacher(x, y) & 255) / 255;
const rgba = (r, g, b) => (0xff000000 | (b > 255 ? 255 : b) << 16 | (g > 255 ? 255 : g) << 8 | (r > 255 ? 255 : r)) >>> 0;
const bilin = (q, x, y) => (q[0] * (1 - x) + q[1] * x) * (1 - y) + (q[2] * (1 - x) + q[3] * x) * y;
// poids des 3 cases voisines selon la position dans la case (B-spline quadratique)
const POIDS = Array.from({ length: N }, (_, i) => { const f = (i + .5) / N; return [.5 * (1 - f) ** 2, .5 + f - f * f, .5 * f * f]; });

// distance d'un point à un tronçon de rue
function ecart(s, x, y) {
  let t = ((x - s[0]) * s[2] + (y - s[1]) * s[3]) / s[4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const a = s[0] + s[2] * t - x, b = s[1] + s[3] * t - y; return Math.sqrt(a * a + b * b);
}

// ---------- ce qui se calcule une fois par carte ----------
const cache = new WeakMap();
function preparer(map) {
  let p = cache.get(map); if (p) return p;
  const { cols, rows } = map, classes = new Uint8Array(map.grid.length), grid = map.dessous ? map.grid.slice() : map.grid;
  if (map.dessous) for (const [k, t] of map.dessous) grid[k] = t;   // sous les gros débris (sim/chaos.js), le sol d'avant
  for (let k = 0; k < grid.length; k++) {
    let c = DE_GRILLE[grid[k]];
    if (c === -3) c = [k - 1, k + 1, k - cols, k + cols].some(n => grid[n] === 13) ? CARRELAGE : TROTTOIR;
    if (c === -2) { c = Math.min(...[k - 1, k + 1, k - cols, k + cols].map(n => DE_GRILLE[grid[n]]).filter(v => v >= ROUTE && v !== EAU && v < CARRELAGE), 99); if (c === 99) c = HERBE; }
    if (c < 0) {
      c = HERBE;
      for (const n of [k - 1, k + 1, k - cols, k + cols]) { const v = DE_GRILLE[grid[n]]; if (v === PAVE || v === HERBE || v === SOUSBOIS) { c = v; break; } }
    }
    classes[k] = c;
  }
  const classe = (x, y) => { const c = Math.floor(x), r = Math.floor(y); return c < 0 || r < 0 || c >= cols || r >= rows ? BORD : classes[r * cols + c]; };
  // tronçons de rue à portée de chaque case : [x0, y0, dx, dy, longueur², demi, demiT]
  const troncons = new Map();
  for (const R of map.roads || []) for (let i = 0; i + 1 < R.pts.length; i++) {
    const [x0, y0] = R.pts[i], [x1, y1] = R.pts[i + 1], dx = x1 - x0, dy = y1 - y0, e = R.demiT + 1.2, s = [x0, y0, dx, dy, dx * dx + dy * dy || 1e-9, R.demi, R.demiT];
    for (let r = Math.max(0, Math.floor(Math.min(y0, y1) - e)); r <= Math.min(rows - 1, Math.max(y0, y1) + e); r++)
      for (let c = Math.max(0, Math.floor(Math.min(x0, x1) - e)); c <= Math.min(cols - 1, Math.max(x0, x1) + e); c++) {
        if (ecart(s, c + .5, r + .5) > e) continue;
        const k = r * cols + c, l = troncons.get(k); if (l) l.push(s); else troncons.set(k, [s]);
      }
  }
  // ne garder que ceux qui peuvent être les plus proches quelque part dans la case (ronds-points : jusqu'à des dizaines)
  for (const [k, l] of troncons) {
    const e = l.map(s => ecart(s, k % cols + .5, Math.floor(k / cols) + .5)), min = n => Math.min(...l.map((s, i) => e[i] - s[n])) + 1.42, a = min(5), b = min(6);
    troncons.set(k, l.filter((s, i) => e[i] - s[5] <= a || e[i] - s[6] <= b));
  }
  p = { classes, troncons, marques: tracerMarques(map, classe).concat(map.marques || []) };   // map.marques : places de parking
  cache.set(map, p); return p;
}

// Marquage : rectangles orientés [cases] { x, y, ux, uy, l (demi-longueur), w (demi-largeur), raies }.
function tracerMarques(map, classe) {
  const degres = new Map(), cle = (x, y) => `${Math.round(x * 5)},${Math.round(y * 5)}`, out = [];
  for (const [x0, y0, x1, y1] of map.streetSegs || []) for (const k of [cle(x0, y0), cle(x1, y1)]) degres.set(k, (degres.get(k) || 0) + 1);
  const carrefours = [], passages = [], loin = (l, x, y, d) => l.every(q => Math.hypot(q[0] - x, q[1] - y) >= d);
  // largeur de chaussée d'un côté, si un trottoir la borde ; 0 sinon
  const largeur = (x, y, nx, ny) => { for (let d = .25; d < 4; d += .25) { const c = classe(x + nx * d, y + ny * d); if (c === TROTTOIR) return d; if (c !== ROUTE) return 0; } return 0; };
  // sur un nom de rue ? (il resterait illisible)
  const surNom = (x, y) => (map.labels || []).some(l => {
    const dx = x - l.tx, dy = y - l.ty, c = Math.cos(l.ang), s = Math.sin(l.ang);
    return Math.abs(dx * c + dy * s) < l.w / 2 / map.tile + .9 && Math.abs(dy * c - dx * s) < 1.4;
  });
  for (const [x0, y0, x1, y1] of map.streetSegs || []) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (const [ax, ay, bx, by] of [[x0, y0, x1, y1], [x1, y1, x0, y0]]) {
      if (degres.get(cle(ax, ay)) < 3) continue;
      if (loin(carrefours, ax, ay, 1)) carrefours.push([ax, ay]);
      if (len < 9) continue;
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      for (let s = 2; s < Math.min(8, len / 2); s += .5) {   // premier endroit bordé de deux trottoirs
        const x = ax + ux * (s + .9), y = ay + uy * (s + .9);
        const bords = [-.75, .75].map(d => [largeur(x + ux * d, y + uy * d, -uy, ux), largeur(x + ux * d, y + uy * d, uy, -ux)]);
        if (bords.some(b => !b[0] || !b[1]) || surNom(x, y)) continue;
        const g = Math.max(bords[0][0], bords[1][0]), d = Math.max(bords[0][1], bords[1][1]);
        if (g + d >= 2.4 && loin(passages, x, y, 7)) {
          passages.push([x, y]);
          out.push({ x: x - uy * (g - d) / 2, y: y + ux * (g - d) / 2, ux, uy, l: .72, w: (g + d) / 2, raies: true });
        }
        break;
      }
    }
  }
  for (const pts of map.centerLines || []) {
    let reste = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0) || 1e-9, ux = (x1 - x0) / len, uy = (y1 - y0) / len;
      let s = reste;
      for (; s < len; s += 1.6) {
        const x = x0 + ux * s, y = y0 + uy * s;
        if (loin(carrefours, x, y, 3.2) && loin(passages, x, y, 1.8)) out.push({ x, y, ux, uy, l: .4, w: .047, raies: false });
      }
      reste = s - len;
    }
  }
  return out;
}

// ---------- peinture ----------
export const tampons = () => ({ pixels: new Uint32Array(TEXELS * TEXELS), sols: new Uint8Array(CUBES * CUBES) });
const parts = new Float32Array(10);

export function peindreCases(pixels, sols, map, cx, cy, r0, r1, c0 = 0, c1 = CASES) {
  const { classes, troncons } = preparer(map), { cols, rows } = map, dehors = rgba(...DEHORS), sale = map.sale || 0;
  for (let dr = r0; dr < r1; dr++) for (let dc = c0; dc < c1; dc++) {
    const c = cx * CASES + dc, r = cy * CASES + dr;
    if (c >= cols || r >= rows) {
      for (let j = 0; j < 2 * N; j++) { const l = (dr * 2 * N + j) * TEXELS + dc * 2 * N; pixels.fill(dehors, l, l + 2 * N); }
      for (let j = 0; j < N; j++) { const l = (dr * N + j) * CUBES + dc * N; sols.fill(BORD, l, l + N); }
      continue;
    }
    const cl = classes[r * cols + c];
    const en = (a, b) => (c + a < 0 || r + b < 0 || c + a >= cols || r + b >= rows ? BORD : classes[(r + b) * cols + c + a]);
    const v = [en(-1, -1), en(0, -1), en(1, -1), en(-1, 0), cl, en(1, 0), en(-1, 1), en(0, 1), en(1, 1)];
    const rues = troncons.get(r * cols + c), uni = cl >= BATI || (!rues && v.every(x => x === cl));
    // nuances larges : valeurs aux coins de la case, interpolées (vegetal : même chose, à l'échelle de 5 cases)
    const coins = [alea(c, r + 9e3), alea(c + 1, r + 9e3), alea(c, r + 9001), alea(c + 1, r + 9001)];
    const gi = Math.floor(c / 5), gj = Math.floor(r / 5), vegetal = [alea(gi + 5e4, gj), alea(gi + 50001, gj), alea(gi + 5e4, gj + 1), alea(gi + 50001, gj + 1)];
    const plaque = cl === ROUTE && v.every(x => x === cl) && hacher(c, r + 777) % 170 === 0;      // regard d'égout
    for (let j = 0; j < N; j++) {
      const wy = POIDS[j], Y = r * N + j, fy = (j + .5) / N;
      for (let i = 0; i < N; i++) {
        const X = c * N + i, fx = (i + .5) / N, h = hacher(X, Y), grain = (h & 255) / 255, rare = h >>> 8 & 255;
        let type = cl, bord = 0, ombre = 1;            // bord : 1 bordure, 2 caniveau, 3 berge
        if (!uni) {
          const wx = POIDS[i];
          parts.fill(0);
          for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) parts[v[b * 3 + a]] += wx[a] * wy[b];
          ombre = 1 - .55 * parts[BATI];               // pied des murs plus sombre
          if (cl === EAU) { if (parts[EAU] < .5) bord = 3; else if (parts[EAU] < .6) ombre *= .72; }
          else {
            let eR = 9, eT = 9;                        // distances au bord de la chaussée et au bord du trottoir (négatives dedans)
            if (rues) for (const s of rues) { const d = ecart(s, c + fx, r + fy); if (d - s[5] < eR) eR = d - s[5]; if (s[6] > s[5] && d - s[6] < eT) eT = d - s[6]; }
            if (eR < 0) { type = ROUTE; if (eR > -.1) bord = 2; }
            else if (eT < 0) type = TROTTOIR;
            else {
              let m = 0; type = eT < 9 ? TROTTOIR : COUR; for (let q = map.dalles ? ROUTE : PAVE; q < EAU; q++) if (parts[q] > m) { m = parts[q]; type = q; }
              // map.dalles : goudron et trottoirs hors des rues (parking), avec leur bordure
              if (map.dalles) { if (type !== ROUTE) { if (parts[ROUTE] > .4) bord = 1; } else if (parts[ROUTE] < .6 && parts[TROTTOIR] + parts[HERBE] > .4) bord = 2; }
            }
            if (eR >= 0 && eR < .11) bord = 1;
          }
        }
        // cours et jardins : l'herbe gagne par plaques
        if (type === COUR && !bord && bilin(vegetal, (c + fx) / 5 - gi, (r + fy) / 5 - gj) + ((h >>> 16 & 63) / 63 - .5) * .1 > .56) type = HERBE;
        sols[(dr * N + j) * CUBES + dc * N + i] = type;
        let t = TEINTES[type], f = ombre * (.955 + .09 * bilin(coins, fx, fy)), haut = 1, gauche = 1;   // haut, gauche : joints
        if (bord === 1) { t = BORDURE; f *= (type === TROTTOIR ? 1 : .82) * (.95 + .08 * grain); }
        else if (bord === 2) { t = CANIVEAU; f *= .94 + .1 * grain; }
        else if (bord === 3) { t = BERGE; f *= .85 + .2 * grain; }
        else if (type === ROUTE) {
          f *= .95 + .09 * grain; if (rare < 5) f *= 1.13;
          if (plaque) { const d = Math.hypot(i - 7.5, j - 7.5); if (d < 5) f *= d > 4 ? .62 : (i + j) & 1 ? .82 : .7; }
        } else if (type === TROTTOIR) {
          f *= .965 + .05 * grain + (alea(X >> 3, (Y >> 3) + 3e5) - .5) * .1;
          if (!(Y & 7)) haut = .84; if (!(X & 7)) gauche = .84;
        } else if (type === PAVE) {
          const rang = Y >> 1, dec = X + (rang & 1) * 2;
          f *= .97 + .05 * grain + (alea(dec >> 2, rang + 6e5) - .5) * .24;
          if (!(Y & 1)) haut = .78; if (!(dec & 3)) gauche = .78;
        } else if (type === HERBE) { f *= .88 + .2 * grain; if (rare < 14) f *= 1.22; }
        else if (type === SOUSBOIS) { f *= .82 + .28 * grain; if (rare < 22) t = h >>> 16 & 1 ? FEUILLE : MOUSSE; }
        else if (type === COUR) { f *= .92 + .13 * grain; if (rare < 12) f *= .84; }
        else if (type === CARRELAGE) { f *= .97 + .04 * grain - .1 * ((X >> 3) + (Y >> 3) & 1); if (rare < 4) f *= .8; if (!(Y & 7)) haut = .88; if (!(X & 7)) gauche = .88; }
        else if (type === EAU) { f *= .96 + .06 * grain; if ((hacher(X >> 2, Y + 4e5) & 255) < 12) f *= 1.28; }
        else f *= .85 + .2 * grain;
        if (sale && type < EAU) {                      // le monde d'après : herbe morte par plaques, goudron fendu, crasse, mousse dans les joints
          const v = bilin(vegetal, (c + fx) / 5 - gi, (r + fy) / 5 - gj), fin = bilin(coins, fx, fy), brun = (h >>> 16 & 63) / 63;
          if (type === HERBE) { const k = Math.min(1, sale * (.2 + 1.1 * Math.max(0, v - .15 + (brun - .5) * .3))); t = [t[0] + (112 - t[0]) * k, t[1] + (99 - t[1]) * k, t[2] + (62 - t[2]) * k]; f *= .92 - .1 * v; if (v > .72 && rare < 60) { t = [92, 76, 54]; } }
          else {
            f *= 1 - sale * (.1 + .24 * Math.max(0, v - .3));
            const fente = Math.abs(fin - .5); if (type === ROUTE && !bord && v > .42 && fente < .016 + .012 * brun) f *= .56; else if (type === ROUTE && !bord && v > .5 && fente < .05 && rare < 40) { t = MOUSSE; f *= .9; }
            if ((type === TROTTOIR || type === PAVE) && (haut < 1 || gauche < 1) && v > .4 && brun < (v - .3) * 1.5) { t = brun < .2 ? [98, 96, 52] : MOUSSE; haut = gauche = 1; }
            if (type === TROTTOIR && v > .55 && fente < .014) f *= .6;
          }
        }
        const p = (dr * N + j) * 2 * TEXELS + (dc * N + i) * 2, plein = rgba(t[0] * f, t[1] * f, t[2] * f);
        pixels[p] = pixels[p + 1] = pixels[p + TEXELS] = pixels[p + TEXELS + 1] = plein;
        if (haut < 1) pixels[p] = pixels[p + 1] = rgba(t[0] * f * haut, t[1] * f * haut, t[2] * f * haut);
        if (gauche < 1) pixels[p] = pixels[p + TEXELS] = rgba(t[0] * f * gauche, t[1] * f * gauche, t[2] * f * gauche);
      }
    }
  }
}

// Taches de sim/chaos.js, par cubes de sol, bords rongés : [couleur, force].
const TACHES = { sang: [[74, 15, 13], .8], huile: [[24, 24, 28], .5], brule: [[17, 15, 14], .82], boue: [[70, 57, 39], .55], trou: [[38, 36, 36], .8] };
function tacher(pixels, sols, map, cx, cy) {
  const ox = cx * CASES, oy = cy * CASES;
  for (const q of map.taches) {
    const R = q.r * 1.35, x0 = Math.max(0, Math.floor((q.x - R - ox) * N)), x1 = Math.min(CUBES - 1, Math.ceil((q.x + R - ox) * N)), y0 = Math.max(0, Math.floor((q.y - R - oy) * N)), y1 = Math.min(CUBES - 1, Math.ceil((q.y + R - oy) * N)); if (x0 > x1 || y0 > y1) continue;
    const [t, force] = TACHES[q.sorte], n = q.n % 97;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = sols[y * CUBES + x]; if (s === EAU || s >= BATI && s !== CARRELAGE) continue;
      const dx = (x + .5) / N + ox - q.x, dy = (y + .5) / N + oy - q.y, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / (q.r * (.72 + .18 * Math.sin(a * 3 + n) + .13 * Math.sin(a * 5 + n * 2.1) + .07 * Math.sin(a * 11 + n))), g = alea(cx * CUBES + x + 3e5, cy * CUBES + y);
      let k = d < .7 ? force : d < 1 ? (g < 1 - (d - .7) * 2.2 ? force * .8 : 0) : d < 1.45 && g < .07 ? force * .7 : 0; if (!k) continue; let c = t;
      if (q.sorte === 'trou') { if (d > .82 && d < 1) { c = [112, 110, 106]; k = .5; } else if (d >= 1) k *= .5; } else if (q.sorte === 'huile') k *= .75 + .25 * g; else if (q.sorte === 'brule') k *= d < .5 ? 1 : .8;
      const p = y * 2 * TEXELS + x * 2; for (const i of [p, p + 1, p + TEXELS, p + TEXELS + 1]) { const v = pixels[i]; pixels[i] = rgba((v & 255) * (1 - k) + c[0] * k, (v >> 8 & 255) * (1 - k) + c[1] * k, (v >> 16 & 255) * (1 - k) + c[2] * k); }
    }
  }
}

export function marquer(pixels, sols, map, cx, cy) {
  if (map.taches) tacher(pixels, sols, map, cx, cy);
  const T = TEXELS / CASES, ox = cx * CASES, oy = cy * CASES;
  for (const m of preparer(map).marques) {
    const ex = Math.abs(m.ux) * m.l + Math.abs(m.uy) * m.w, ey = Math.abs(m.uy) * m.l + Math.abs(m.ux) * m.w;
    const x0 = Math.max(0, Math.floor((m.x - ex - ox) * T)), x1 = Math.min(TEXELS - 1, Math.ceil((m.x + ex - ox) * T));
    const y0 = Math.max(0, Math.floor((m.y - ey - oy) * T)), y1 = Math.min(TEXELS - 1, Math.ceil((m.y + ey - oy) * T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = (x + .5) / T + ox - m.x, dy = (y + .5) / T + oy - m.y, a = dx * m.ux + dy * m.uy, b = dy * m.ux - dx * m.uy;
      if (Math.abs(a) > m.l || Math.abs(b) > m.w || sols[(y >> 1) * CUBES + (x >> 1)] !== ROUTE) continue;
      if (m.raies && (b + m.w) % .56 > .3) continue;
      const usee = alea(cx * CUBES + (x >> 1), cy * CUBES + (y >> 1) + 8e5) < .16, k = usee ? .35 : m.raies ? .78 : .62;
      const p = pixels[y * TEXELS + x];
      pixels[y * TEXELS + x] = rgba((p & 255) * (1 - k) + PEINTURE[0] * k, (p >> 8 & 255) * (1 - k) + PEINTURE[1] * k, (p >> 16 & 255) * (1 - k) + PEINTURE[2] * k);
    }
  }
}

export function paintChunk(ctx, map, cx, cy) {
  const { pixels, sols } = tampons();
  peindreCases(pixels, sols, map, cx, cy, 0, CASES); marquer(pixels, sols, map, cx, cy);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), TEXELS, TEXELS), 0, 0);
}

// ---------- noms de rues ----------
// Angle d'écriture pour la caméra isométrique : à l'écran, le texte va toujours vers la droite.
export function angleLisible(a) { return Math.cos(a) - Math.sin(a) < -1e-9 ? (a > 0 ? a - Math.PI : a + Math.PI) : a; }

export function createStreetNames(map) {
  const L = 4096, RANG = 40, pos = [], uv = [], index = [], places = [], labels = map.mode === 'roguelite' ? [] : map.labels;   // roguelite : des panneaux dans la rue (morceaux.js)
  let x = 0, rang = 0;
  for (const l of labels) {
    const w = Math.min(L, Math.ceil(l.w) + 8); if (x + w > L) { x = 0; rang++; }
    places.push([x, rang, w]); x += w;
  }
  const H = (rang + 1) * RANG, cv = document.createElement('canvas'); cv.width = L; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
  if ('letterSpacing' in c) c.letterSpacing = '3px';
  labels.forEach((l, i) => {
    const [px, rg, w] = places[i], a = angleLisible(l.ang), ca = Math.cos(a), sa = Math.sin(a), b = pos.length / 3;
    c.font = `700 ${l.fs}px "Segoe UI",system-ui,sans-serif`; c.fillText(l.name, px + w / 2, rg * RANG + RANG / 2 + 1);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const dx = (u - .5) * w, dy = (v - .5) * RANG;
      pos.push(l.x + dx * ca - dy * sa, .15, l.y + dx * sa + dy * ca); uv.push((px + u * w) / L, (rg + v) * RANG / H);
    }
    index.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  const px4 = c.getImageData(0, 0, L, H).data, alpha = new Uint8Array(L * H);   // un octet par pixel suffit
  for (let i = 0; i < alpha.length; i++) alpha[i] = px4[i * 4 + 3];
  const tex = new THREE.DataTexture(alpha, L, H, THREE.RedFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(index);
  const mat = new THREE.MeshLambertMaterial({ color: 0xf4efdf, alphaMap: tex, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv).r;'); };
  mat.customProgramCacheKey = () => 'noms';
  const m = new THREE.Mesh(g, mat);
  m.name = 'noms'; m.receiveShadow = true; m.renderOrder = -1; m.frustumCulled = false;   // avant les taches de sang
  return m;
}
