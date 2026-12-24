// Champ de navigation : Dijkstra 8 directions depuis une case (copie adaptée de l'ancien jeu).
import { isSolid } from './arena.js';

// Ce qu'on défonce (siege.js, casse.js) : barricade, porte fermée, vitre ; cases de détour que ça vaut.
export const COUT_BARRICADE = 14; const COUT = new Uint8Array(32); COUT[22] = COUT_BARRICADE; COUT[23] = 7; COUT[24] = 9;

const DIRS = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];

// Une diagonale ne frôle jamais une case pleine.
function canStep(map, c, r, dc, dr) {
  const nc = c + dc, nr = r + dr, { cols, rows } = map;
  if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) return false;
  if (map.dehors && map.dehors[nr * cols + nc]) return false;   // hors du morceau (morceaux.js), même par une porte
  if (isSolid(map, nr * cols + nc) && (!COUT[map.grid[nr * cols + nc]] || (dc && dr))) return false;
  return !(dc && dr && (isSolid(map, r * cols + nc) || isSolid(map, nr * cols + c)));
}

// Tampons d'un champ, réutilisés d'un calcul à l'autre : seules les cases atteintes la fois d'avant sont effacées.
//   dist : distance par case (Infinity : non atteinte) ; cases[0..n[ : index des cases atteintes ; calculs : compteur.
export function createField(map) {
  const N = map.cols * map.rows;
  return { dist: new Float32Array(N).fill(Infinity), cases: new Int32Array(N), n: 0, calculs: 0, hk: new Float32Array(1024), hv: new Int32Array(1024), hn: 0 };
}

// tas binaire (clé hk, valeur hv)
function push(F, d, i) {
  if (F.hn >= F.hk.length) {
    const k = new Float32Array(F.hk.length * 2), v = new Int32Array(F.hk.length * 2);
    k.set(F.hk); v.set(F.hv); F.hk = k; F.hv = v;
  }
  const { hk, hv } = F;
  let k = F.hn++;
  while (k > 0) { const p = (k - 1) >> 1; if (hk[p] <= d) break; hk[k] = hk[p]; hv[k] = hv[p]; k = p; }
  hk[k] = d; hv[k] = i;
}
function pop(F) {
  const { hk, hv } = F, v = hv[0], hn = --F.hn, ld = hk[hn], lv = hv[hn];
  let k = 0;
  for (;;) {
    const l = 2 * k + 1; if (l >= hn) break;
    const m = l + 1 < hn && hk[l + 1] < hk[l] ? l + 1 : l;
    if (hk[m] >= ld) break;
    hk[k] = hk[m]; hv[k] = hv[m]; k = m;
  }
  hk[k] = ld; hv[k] = lv; return v;
}

// options : { max: distance maximale en cases (Infinity par défaut), champ: tampons de createField (neufs par défaut) }.
// Renvoie champ.dist.
// autres : d'autres cases de départ (indices), à distance 0 elles aussi (à deux : chacun des héros).
export function computeField(map, sc, sr, { max = Infinity, champ: F = createField(map), autres = [] } = {}) {
  const { cols } = map, { dist, cases } = F;
  for (let k = 0; k < F.n; k++) dist[cases[k]] = Infinity;
  F.n = 0; F.hn = 0; F.calculs++;
  const s = sr * cols + sc; dist[s] = 0; cases[F.n++] = s; push(F, 0, s);
  for (const a of autres) if (dist[a] !== 0) { dist[a] = 0; cases[F.n++] = a; push(F, 0, a); }
  while (F.hn) {
    const d = F.hk[0], i = pop(F); if (d > dist[i]) continue;
    const c = i % cols, r = (i / cols) | 0;
    for (let q = 0; q < 8; q++) {
      const D = DIRS[q], dc = D[0], dr = D[1], ni = i + dr * cols + dc;
      if (!canStep(map, c, r, dc, dr)) continue;
      const nd = d + D[2] + COUT[map.grid[ni]];
      if (nd < dist[ni] && nd <= max) { if (dist[ni] === Infinity) cases[F.n++] = ni; dist[ni] = nd; push(F, nd, ni); }
    }
  }
  return dist;
}

// Case voisine permise de plus petite distance : { c, r, dc, dr } ; null si aucune plus proche.
export function fieldStep(map, dist, x, y) {
  const c = Math.floor(x / map.tile), r = Math.floor(y / map.tile), { cols, rows } = map;
  if (c < 0 || r < 0 || c >= cols || r >= rows) return null;
  let best = dist[r * cols + c], step = null;
  for (const [dc, dr] of DIRS) {
    if (!canStep(map, c, r, dc, dr)) continue;
    const d = dist[(r + dr) * cols + c + dc];
    if (d < best) { best = d; step = { c: c + dc, r: r + dr, dc, dr }; }
  }
  return step;
}

// Vecteur unitaire vers cette case ; [0,0] si aucun voisin n'est plus proche.
export function fieldDir(map, dist, x, y) {
  const s = fieldStep(map, dist, x, y);
  if (!s) return [0, 0];
  const m = Math.hypot(s.dc, s.dr);
  return [s.dc / m, s.dr / m];
}
