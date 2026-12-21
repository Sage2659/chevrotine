// Bressuire : carte construite depuis assets/maps/bressuire.js (portage d'ancien:161-308). Pur : ni DOM ni aléatoire,
// la même donnée donne toujours la même carte. Appelée une seule fois ; la partie ne modifie jamais la carte.
//
// ÉCHELLE. 1 case = 2 m = 48 unités (32 dans l'ancien jeu). Règle : tout ce qui décrit la VILLE garde sa taille en cases,
// donc ses unités sont multipliées par 48 / 32 = 1,5 (rues, voitures, noms, décalage des arbres, limite des 80 cases).
// Tout ce qui décrit le COMBAT garde ses unités (config.js : portées, vitesses, rayons, balles, explosions).
//
// CARTE RENVOYÉE. Longueurs : [c] en cases (fractionnaires, 0 = bord gauche ou haut), [u] en unités de jeu, [m] en mètres.
//   id 'city', name, cols, rows, tile [u], spawnMode 'roam', fieldMax [c], start [x, y] [u], barrels [], spawns []
//   grid     Uint8Array, type de chaque case (voir arena.js) ; index = r * cols + c
//   bid      Uint16Array, numéro du bâtiment (1…) ou 0. Une rue peut recouvrir un bâtiment : seules les cases grid = 1 en sont
//   bHgt, bNat   par numéro (0 inutilisé) : hauteur réelle [m], nature IGN (nombre des données)
//   buildings    [{ id (numéro), h [m], nat, pts: contour fermé [[c, r], …] [c] }] ; buildings[id - 1]
//   trees    [{ x, y [u], s (échelle .8–1.3), v (variante 0–2) }] ; leur case vaut 10
//   lamps    [{ x, y [u] }] sur les trottoirs, sans collision
//   cars     [{ x, y (centre) [u], ang [rad], L, Wd (longueur, largeur) [u], color, hp, cells: index des cases }]
//   carAt    Uint16Array, numéro de voiture (1…) ou 0 ; cars[carAt[i] - 1] ; leurs cases valent 8
//   labels   [{ name (majuscules), x, y (centre) [u], tx, ty [c], ang [rad, lisible], fs (police) [u], w (largeur) [u] }]
//   streetSegs   [[x0, y0, x1, y1, nom]] [c]
//   centerLines  [[[c, r], …]] [c], axes des grandes rues (marquage au sol)
//   roads    [{ cls, pts: [[c, r], …], demi (demi-largeur de chaussée), demiT (trottoirs compris ; = demi s'il n'y en a pas) }] [c]
export const TILE_VILLE = 48;
const ECH = TILE_VILLE / 32;
const M_CASE = 2;                                   // mètres par case
// Largeurs en mètres. Voies : [chaussée, chaussée + trottoirs].
const ROADW = { 0: [7.5, 13], 1: [7, 12], 2: [6.5, 11], 3: [5.5, 9.5], 4: [4, 4], 7: [3.5, 3.5] };
const PATHW = { 5: 6, 6: 3 }, WATERW = { 8: 6, 9: 3 };
const VOIT_L = 4.4 / M_CASE, VOIT_l = 1.8 / M_CASE, VOIT_PV = 260;
export const CAR_COLORS = ['#b83a32', '#2f5f9e', '#d9d9d9', '#3c3f45', '#e0b13a', '#5f7d4a', '#8c8f94', '#1f2a3a', '#7a2f4f', '#c9c3b5'];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// Tirage 0…1 fixe pour une case.
export function hrand(c, r, i) {
  let h = (Math.imul(c, 374761393) + Math.imul(r, 668265263) + Math.imul(i, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Points codés en écarts de dixièmes de case source, à partir de l'indice `from`.
function decodePts(a, from, s) {
  const pts = []; let x = 0, y = 0;
  for (let i = from; i + 1 < a.length; i += 2) { x += a[i]; y += a[i + 1]; pts.push([x / 10 * s, y / 10 * s]); }
  return pts;
}

// measureText(texte, taille) → largeur du texte en police grasse de `taille` px (fournie : la simulation n'a pas de DOM).
export function buildCity(D, measureText) {
  const T = TILE_VILLE, S = D.tileM / M_CASE, cols = Math.ceil(D.cols * S), rows = Math.ceil(D.rows * S);
  const grid = new Uint8Array(cols * rows), bid = new Uint16Array(cols * rows), carAt = new Uint16Array(cols * rows);
  const bHgt = [0], bNat = [0], buildings = [], trees = [], lamps = [], cars = [], labels = [], streetSegs = [], centerLines = [];
  const idx = (c, r) => r * cols + c, P = (a, from) => decodePts(a, from, S), hwm = m => Math.max(.75, m / M_CASE / 2);

  function fillPoly(pts, fn) {
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
    const r0 = Math.max(0, Math.floor(minY)), r1 = Math.min(rows - 1, Math.ceil(maxY)), xs = [];
    for (let r = r0; r <= r1; r++) {
      const yc = r + .5; xs.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > yc) !== (yj > yc)) xs.push(xi + (yc - yi) / (yj - yi) * (xj - xi));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] - .5)), c1 = Math.min(cols - 1, Math.floor(xs[k + 1] - .5));
        for (let c = c0; c <= c1; c++) fn(idx(c, r));
      }
    }
  }
  function strokeLine(pts, hw, fn) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const c0 = Math.max(0, Math.floor(Math.min(x0, x1) - hw)), c1 = Math.min(cols - 1, Math.floor(Math.max(x0, x1) + hw));
      const r0 = Math.max(0, Math.floor(Math.min(y0, y1) - hw)), r1 = Math.min(rows - 1, Math.floor(Math.max(y0, y1) + hw));
      const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const px = c + .5, py = r + .5, t = clamp(((px - x0) * dx + (py - y0) * dy) / L2, 0, 1);
        const qx = x0 + dx * t - px, qy = y0 + dy * t - py;
        if (qx * qx + qy * qy <= hw * hw) fn(idx(c, r));
      }
    }
  }

  // surfaces (0 bâti OSM, inutilisé : D.blds vient de l'IGN ; 1 herbe, 2 eau, 3 place, 4 bois, 5 haie), puis voies
  for (const a of D.areas) if (a[0] === 1) fillPoly(P(a, 1), k => { grid[k] = 4; });
  for (const a of D.areas) if (a[0] === 2) fillPoly(P(a, 1), k => { grid[k] = 5; });
  for (const a of D.areas) if (a[0] === 4) fillPoly(P(a, 1), k => { grid[k] = 9; });
  for (const b of D.blds) {
    const id = buildings.length + 1, pts = P(b, 2);
    bHgt[id] = b[0] / 10; bNat[id] = b[1]; buildings.push({ id, h: bHgt[id], nat: b[1], pts });
    fillPoly(pts, k => { grid[k] = 1; bid[k] = id; });
  }
  for (const L of D.lines) if (WATERW[L[0]]) strokeLine(P(L, 2), hwm(WATERW[L[0]]), k => { if (grid[k] !== 1) grid[k] = 5; });
  for (const a of D.areas) if (a[0] === 3) fillPoly(P(a, 1), k => { if (grid[k] !== 1) grid[k] = 3; });
  const roads = D.lines.filter(L => ROADW[L[0]]).map(L => ({ cls: L[0], pts: P(L, 2), demi: hwm(ROADW[L[0]][0]), demiT: hwm(ROADW[L[0]][1]) }));
  for (const R of roads) { const [cw, tw] = ROADW[R.cls]; if (tw > cw) strokeLine(R.pts, hwm(tw), k => { if (grid[k] !== 2) grid[k] = 7; }); }
  for (const R of roads) strokeLine(R.pts, hwm(ROADW[R.cls][0]), k => { grid[k] = 2; });
  for (const L of D.lines) if (PATHW[L[0]]) strokeLine(P(L, 2), hwm(PATHW[L[0]]), k => { if (grid[k] !== 2 && grid[k] !== 7) grid[k] = 3; });
  for (let c = 0; c < cols; c++) { grid[idx(c, 0)] = 6; grid[idx(c, rows - 1)] = 6; }
  for (let r = 0; r < rows; r++) { grid[idx(0, r)] = 6; grid[idx(cols - 1, r)] = 6; }

  // haies sur les espaces ouverts
  const haie = k => { const t = grid[k]; if (t === 0 || t === 4 || t === 9) grid[k] = 11; };
  for (const a of D.areas) if (a[0] === 5) { const pts = P(a, 1); fillPoly(pts, haie); strokeLine(pts.concat([pts[0]]), .45, haie); }

  // arbres : bois, pelouses, grandes places
  const entoure = (c, r, t) => { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (grid[idx(c + dc, r + dr)] !== t) return false; return true; };
  for (let r = 2; r < rows - 2; r++) for (let c = 2; c < cols - 2; c++) {
    const k = idx(c, r), t = grid[k];
    let ok = false;
    if (t === 9) ok = c % 3 === 0 && r % 3 === (c >> 2) % 3 && hrand(c, r, 41) < .8;
    else if (t === 4) ok = c % 4 === 0 && r % 4 === 2 && hrand(c, r, 42) < .5 && entoure(c, r, 4);
    else if (t === 3) ok = c % 6 === 0 && r % 6 === 3 && hrand(c, r, 43) < .45 && entoure(c, r, 3);
    if (!ok) continue;
    grid[k] = 10;
    trees.push({ x: (c + .5) * T + (hrand(c, r, 44) - .5) * 8 * ECH, y: (r + .5) * T + (hrand(c, r, 45) - .5) * 8 * ECH, s: .8 + hrand(c, r, 46) * .5, v: Math.floor(hrand(c, r, 47) * 3) });
  }

  // lampadaires sur les trottoirs, un côté puis l'autre
  for (const R of roads) {
    const [cw, tw] = ROADW[R.cls]; if (tw <= cw) continue;
    const off = tw / M_CASE / 2 - .5;
    for (let i = 0; i + 1 < R.pts.length; i++) {
      const [x0, y0] = R.pts[i], [x1, y1] = R.pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 6) continue;
      const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
      for (let s = 3, j = 0; s < len - 2; s += 9, j++) {
        const cote = (i + j) & 1 ? 1 : -1, lx = x0 + ux * s - uy * off * cote, ly = y0 + uy * s + ux * off * cote;
        const c = Math.floor(lx), r = Math.floor(ly);
        if (c < 1 || r < 1 || c >= cols - 1 || r >= rows - 1 || grid[idx(c, r)] !== 7) continue;
        lamps.push({ x: lx * T, y: ly * T });
      }
    }
  }

  for (const R of roads) if (R.cls <= 2) centerLines.push(R.pts);

  // voitures garées le long des rues
  roads.forEach((R, ri) => {
    if (R.cls > 3) return;
    const off = ROADW[R.cls][0] / M_CASE / 2 - VOIT_l / 2 - .1, prob = R.cls <= 2 ? .4 : .25;
    for (let i = 0; i + 1 < R.pts.length; i++) {
      const [x0, y0] = R.pts[i], [x1, y1] = R.pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 10) continue;
      const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
      for (let s = 4; s + VOIT_L < len - 4; s += VOIT_L + 1.2) {
        const g = Math.round(s * 10);
        if (hrand(ri, i, g) > prob) continue;
        const cote = hrand(ri, i, g + 7) < .5 ? -1 : 1, demi = VOIT_L / 2 - .45;
        const cx = x0 + ux * (s + VOIT_L / 2) - uy * off * cote, cy = y0 + uy * (s + VOIT_L / 2) + ux * off * cote;
        const cells = [];
        strokeLine([[cx - ux * demi, cy - uy * demi], [cx + ux * demi, cy + uy * demi]], .5, k => cells.push(k));
        if (!cells.length || cells.some(k => grid[k] !== 2)) continue;
        for (const k of cells) { grid[k] = 8; carAt[k] = cars.length + 1; }
        cars.push({
          x: cx * T, y: cy * T, ang: Math.atan2(uy, ux) + (hrand(ri, i, Math.round(s)) < .5 ? Math.PI : 0), L: VOIT_L * T, Wd: VOIT_l * T,
          color: CAR_COLORS[Math.floor(hrand(ri, i, Math.round(s * 3)) * CAR_COLORS.length)], hp: VOIT_PV, cells,
        });
      }
    }
  });

  // noms de rues : au milieu des tronçons assez longs, jamais deux trop proches
  const fs = Math.round(T * .6);
  for (const L of D.lines) {
    if (L[1] < 0 || L[0] > 7) continue;
    const nom = D.names[L[1]], pts = P(L, 2), name = nom.toUpperCase();
    const tw = (measureText(name, fs) + name.length * 2 * ECH) / T, shift = L[0] <= 2 ? 1.1 : 0;
    for (let i = 0; i + 1 < pts.length; i++) streetSegs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], nom]);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
      if (len < tw * .8) continue;
      let ang = Math.atan2(y1 - y0, x1 - x0); if (ang > Math.PI / 2) ang -= Math.PI; if (ang <= -Math.PI / 2) ang += Math.PI;
      const count = Math.max(1, Math.floor(len / (tw + 30)));
      for (let k = 0; k < count; k++) {
        const t = (k + .5) / count, x = x0 + (x1 - x0) * t - Math.sin(ang) * shift, y = y0 + (y1 - y0) * t + Math.cos(ang) * shift;
        if (labels.some(l => { const d = Math.hypot(l.tx - x, l.ty - y); return d < 8 || (l.name === name && d < 34); })) continue;
        labels.push({ tx: x, ty: y, x: x * T, y: y * T, ang, name, fs, w: tw * T });
      }
    }
  }

  // départ : trottoir (ou chaussée) le plus proche du 28 rue Duguesclin
  const sx = D.spawn[0] * S, sy = D.spawn[1] * S;
  let best = [Math.floor(sx), Math.floor(sy)], bd = Infinity;
  for (let r = Math.max(1, Math.floor(sy) - 16); r < Math.min(rows - 1, sy + 16); r++)
    for (let c = Math.max(1, Math.floor(sx) - 16); c < Math.min(cols - 1, sx + 16); c++) {
      const t = grid[idx(c, r)]; if (t !== 7 && t !== 2) continue;
      const d = Math.hypot(c + .5 - sx, r + .5 - sy) + (t === 2 ? 1.5 : 0); if (d < bd) { bd = d; best = [c, r]; }
    }

  return {
    id: 'city', name: 'Bressuire', cols, rows, tile: T, spawnMode: 'roam', fieldMax: 75,
    start: [(best[0] + .5) * T, (best[1] + .5) * T], spawns: [], barrels: [],
    grid, bid, bHgt, bNat, buildings, trees, lamps, cars, carAt, labels, streetSegs, centerLines, roads,
  };
}

// Nom de la rue la plus proche du point (x, y) [u], à moins de 6 cases ; '' sinon, ou si la carte n'a pas de rues.
export function findStreet(map, x, y) {
  if (!map.streetSegs) return '';
  const px = x / map.tile, py = y / map.tile;
  let best = '', bd = 6;
  for (const [x0, y0, x1, y1, nom] of map.streetSegs) {
    if (px < Math.min(x0, x1) - bd || px > Math.max(x0, x1) + bd || py < Math.min(y0, y1) - bd || py > Math.max(y0, y1) + bd) continue;
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9, t = clamp(((px - x0) * dx + (py - y0) * dy) / L2, 0, 1);
    const d = Math.hypot(x0 + dx * t - px, y0 + dy * t - py);
    if (d < bd) { bd = d; best = nom; }
  }
  return best;
}
