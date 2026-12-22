// Meubles de la carte Downtown (sim/downtown.js : plan.meubles) : hôpital, morgue, quai du métro, rue. Que des boîtes, pour decor.js.
//   meubler(B, m, versSud) : ajoute les boîtes du meuble m { c, r, l, p, sorte } à B ; versSud : son dos est au nord (le lit a la
//   tête contre le mur). Repère du plan, unités.
import { TILE_VILLE as T } from '../sim/city.js';
import { alea } from './decor.js';

const METAL = '#9aa3a9', METAL_2 = '#737c83', NOIR = '#25282c', BLANC = '#e4e2da', DRAP = ['#dfe3e0', '#b9cfd2', '#cdd6c4'], BOIS = '#8a6238', SANG = '#6e1f1c', CARTONS = ['#a8733c', '#b08a55', '#8f6a42'];
const FLACONS = ['#d9d2c2', '#c9453a', '#3f7f9a', '#e8e4d8', '#d8b04a', '#5f9a7a'];

const MEUBLES = {
  lit(B, x, z, w, d, n, sud) {
    const tete = sud ? z + 3 : z + d - 7, drap = DRAP[n % 3];
    for (const a of [x + 7, x + w - 11]) for (const b of [z + 8, z + d - 12]) B.push([a, 0, b, 4, 14, 4, METAL_2]);
    B.push([x + 6, 13, z + 4, w - 12, 4, d - 8, METAL], [x + 7, 17, z + 5, w - 14, 7, d - 10, BLANC], [x + 5, 8, tete, w - 10, 30, 4, METAL]);
    B.push([x + 10, 24, sud ? z + 9 : z + d - 22, w - 20, 4, 13, '#f2f0e8'], [x + 6.5, 23, sud ? z + 30 : z + 7, w - 13, 2.5, d - 38, drap]);
    if (n % 5 === 0) B.push([x + 14, 25.6, z + d / 2 - 6, 16, .6, 18, SANG]);
    if (n % 2) B.push([x + 2, 0, tete, 2, 54, 2, METAL], [x - 2, 52, tete, 9, 2, 2, METAL], [x - 2, 40, tete, 5, 11, 3, '#cfe2e6']);   // potence de perfusion
  },
  operation(B, x, z, w, d) {
    B.push([x + w / 2 - 8, 0, z + 14, 16, 22, 20, METAL_2], [x + 6, 22, z + 8, w - 12, 6, d - 16, METAL], [x + 8, 28, z + 9, w - 16, 3, d - 18, '#4f8a7a'], [x + 26, 31, z + 14, 22, .6, 14, SANG]);
    B.push([x + w - 8, 0, z - 6, 5, 60, 5, METAL], [x + w - 40, 58, z - 5, 36, 3, 3, METAL], [x + w - 50, 52, z - 10, 22, 6, 22, BLANC]);   // le scialytique, éteint
  },
  bureau(B, x, z, w, d, n) {
    B.push([x + 4, 26, z + 8, w - 8, 3, d - 14, '#a3835c'], [x + 6, 0, z + 10, 18, 26, d - 18, '#7d6547'], [x + w - 10, 0, z + 10, 4, 26, d - 18, '#7d6547']);
    B.push([x + 34, 29, z + 14, 4, 6, 6, NOIR], [x + 24, 34, z + 13, 25, 16, 3, NOIR], [x + 58, 29, z + 16 + n % 5, 14, 2, 17, BLANC], [x + 54, 31, z + 20, 13, 1, 15, '#d6d2c4'], [x + 30, 29, z + 26, 18, 1.4, 7, '#3b3f44']);
  },
  etagere(B, x, z, w, d, n) {
    B.push([x + 7, 0, z, 34, 3, d, METAL_2]); for (const b of [z, z + d - 4]) for (const a of [x + 7, x + 38]) B.push([a, 0, b, 3, 52, 4, METAL_2]);
    for (const y of [3, 19, 35, 50]) { B.push([x + 7, y, z, 34, 2, d, METAL]); if (y < 50) for (let b = 4, i = 0; b < d - 12; i++) { const a = alea(n, i, y), l = 7 + Math.floor(a * 9); if (a < .62) B.push([x + 9 + (a * 50) % 6, y + 2, z + b, 24, 6 + Math.floor(a * 71 % 7), l - 1.5, FLACONS[Math.floor(a * 97) % 6]]); b += l; } }
  },
  chaises(B, x, z, w, d) {
    B.push([x + 4, 10, z + 20, w - 8, 3, 4, METAL_2]); for (let a = x + 6; a < x + w - 30; a += 34) B.push([a, 14, z + 10, 28, 3, 25, '#3f6f8f'], [a, 17, z + 9, 28, 20, 3, '#37637f'], [a + 12, 0, z + 20, 4, 14, 4, METAL_2]);
  },
  comptoir(B, x, z, w, d) {
    B.push([x + 2, 0, z + 20, w - 4, 34, 18, '#b9b19c'], [x, 34, z + 16, w, 4, 26, '#7a5a38'], [x + 30, 38, z + 22, 24, 15, 3, NOIR], [x + 38, 36, z + 21, 8, 4, 8, NOIR], [x + 92, 38, z + 24, 15, 5, 12, BLANC], [x + 2, 14, z + 38, w - 4, 6, 1, '#a63a30']);
  },
  brancard(B, x, z, w, d, n) {
    for (const a of [x + 8, x + w - 14]) for (const b of [z + 9, z + d - 13]) B.push([a, 0, b, 5, 5, 4, NOIR], [a + 1, 5, b, 3, 14, 3, METAL]);
    B.push([x + 4, 19, z + 8, w - 8, 3, d - 16, METAL], [x + 6, 22, z + 10, w - 12, 5, d - 20, n % 2 ? '#c96a2e' : '#dfe3e0'], [x + 8, 27, z + 13, 15, 4, d - 26, BLANC], [x + 6, 28, z + 6, w - 40, 2, 2, METAL]);
    if (n % 3 === 0) B.push([x + 36, 27.2, z + 15, 26, .6, 12, SANG]);
  },
  barricade(B, x, z, w, d) {                          // sommiers dressés, matelas
    B.push([x + 6, 0, z + 2, 6, 46, d - 4, METAL_2], [x + 12, 2, z + 4, 9, 40, d - 8, BLANC], [x + 22, 0, z, 5, 38, d, METAL], [x + 28, 0, z + 8, 16, 18, 30, BOIS], [x + 30, 18, z + 12, 12, 13, 22, CARTONS[1]]);
    B.push([x + 2, 26, z + 6, 44, 4, 5, BOIS], [x + 1, 12, z + 34, 45, 4, 5, BOIS]);
  },
  tiroirs(B, x, z, w, d, n) {                         // les tiroirs de la morgue ; un sur cinq est resté ouvert
    B.push([x, 0, z, w, 56, d - 8, '#7f8a90']);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const X = x + 3 + i * 47, y = 3 + j * 17.5; B.push([X, y, z + d - 8, 42, 15, 2, '#b3bcc0'], [X + 16, y + 6, z + d - 6, 10, 2.5, 2, NOIR]); }
    if (n % 3 === 0) B.push([x + 5, 20, z + d - 6, 38, 2.5, 40, METAL], [x + 8, 22, z + d - 6, 32, 6, 36, BLANC]);
  },
  autopsie(B, x, z, w, d) {
    B.push([x + 17, 0, z + d / 2 - 10, 14, 24, 20, METAL_2], [x + 5, 24, z + 5, w - 10, 5, d - 10, METAL], [x + 8, 29, z + 8, w - 16, 1, d - 16, '#c3cacd'], [x + 14, 30, z + 34, 14, .6, 26, SANG], [x + w - 9, 29, z + 8, 3, 14, 3, METAL]);
  },
  chaudiere(B, x, z, w, d) {
    B.push([x + 8, 0, z + 14, w - 16, 6, d - 30, NOIR], [x + 10, 6, z + 18, w - 20, 44, d - 38, '#7a4a32'], [x + 16, 50, z + 24, w - 32, 6, d - 50, '#66402c'], [x + 22, 12, z + d - 21, 34, 26, 3, NOIR], [x + 34, 20, z + d - 18, 10, 8, 2, METAL]);
    B.push([x + 60, 44, z + 2, 10, 10, 30, METAL_2], [x + 26, 56, z + 40, 14, 10, 14, METAL_2], [x + 26, 62, z, 12, 10, 48, METAL_2]);
  },
  caisses(B, x, z, w, d) { B.push([x + 4, 0, z + 6, 38, 26, 36, CARTONS[0]], [x + 46, 0, z + 8, 42, 22, 32, CARTONS[1]], [x + 12, 26, z + 10, 30, 18, 28, CARTONS[2]]); },
  rame(B, x, z, w, d) {                               // une voiture de métro, l'ampoule morte
    const Z = z + 8, P = d - 16;
    B.push([x + 6, 6, Z, w - 12, 46, P, '#b9bdbd'], [x + 8, 52, Z + 8, w - 16, 6, P - 16, '#8f9594'], [x + 5, 10, Z - .8, w - 10, 7, P + 1.6, '#d8722b'], [x + 30, 0, Z + 14, w - 60, 6, P - 28, NOIR]);
    for (let a = 0; a < 4; a++) { const X = x + 34 + a * 134; B.push([X + 34, 25, Z - 1, 64, 18, P + 2, '#1d2a33'], [X - 8, 8, Z - 1.2, 32, 38, P + 2.4, '#9ba1a1'], [X - 5, 24, Z - 1.6, 11, 17, P + 3.2, '#1d2a33'], [X + 10, 24, Z - 1.6, 11, 17, P + 3.2, '#1d2a33']); }
    B.push([x + w - 7, 25, Z + 14, 2, 18, P - 28, '#1d2a33'], [x + w - 7, 12, Z + 6, 2.4, 5, 10, '#d9c27a'], [x + w - 7, 12, Z + P - 16, 2.4, 5, 10, '#d9c27a']);
    for (let a = x + 70; a < x + w - 60; a += 150) B.push([a, 58, Z + P / 2 - 14, 46, 5, 28, METAL_2]);
  },
  pilier(B, x, z) { B.push([x + 14, 0, z + 14, 20, 72, 20, '#3f6a56'], [x + 10, 0, z + 10, 28, 8, 28, '#355a49'], [x + 11, 66, z + 11, 26, 6, 26, '#355a49'], [x + 34, 40, z + 17, 1, 12, 14, BLANC]); },
  banc(B, x, z, w, d) {
    for (const a of [x + 8, x + w - 14]) B.push([a, 0, z + 14, 6, 14, 22, '#3a3d41']); for (let i = 0; i < 3; i++) B.push([x + 3, 14, z + 13 + i * 8, w - 6, 3, 6.5, BOIS]);
    for (const y of [21, 28]) B.push([x + 3, y, z + 11, w - 6, 5, 2.5, BOIS]);
  },
  distributeur(B, x, z, w) { B.push([x + 5, 0, z + 8, w - 10, 58, 30, '#a8322b'], [x + 9, 18, z + 38, 22, 34, 1.4, '#22313a'], [x + 34, 26, z + 38, 6, 16, 1.6, METAL], [x + 9, 6, z + 38, 24, 7, 1.4, NOIR]); for (let i = 0; i < 9; i++) B.push([x + 11 + (i % 3) * 7, 21 + Math.floor(i / 3) * 10, z + 39.2, 4, 7, 1, FLACONS[(i * 5) % 6]]); },
  poteau(B, x, z) { B.push([x + 18, 0, z + 18, 12, 62, 12, '#5a5f64'], [x + 14, 0, z + 14, 20, 10, 20, '#c9a227']); },
  benne(B, x, z) { B.push([x + 4, 4, z + 4, 88, 32, 40, '#35563f'], [x + 3, 36, z + 3, 42, 4, 42, '#223a2a'], [x + 51, 36, z + 3, 42, 4, 42, '#223a2a'], [x + 10, 0, z + 8, 8, 4, 32, NOIR], [x + 78, 0, z + 8, 8, 4, 32, NOIR], [x + 44, 14, z + 44, 8, 12, 2, '#c9a227']); },
  statue(B, x, z) {                                   // un soldat de bronze sur son socle
    const V = '#4f7a6a', X = x + 48, Z = z + 48;
    B.push([x + 10, 0, z + 10, 76, 9, 76, '#8f8a80'], [x + 22, 9, z + 22, 52, 34, 52, '#a39e92'], [x + 18, 43, z + 18, 60, 5, 60, '#8f8a80'], [X - 13, 20, z + 74, 26, 12, 1.4, '#6e5a34']);
    B.push([X - 9, 48, Z - 5, 7, 22, 9, V], [X + 2, 48, Z - 5, 7, 22, 9, V], [X - 11, 70, Z - 6, 22, 24, 12, V], [X - 6, 95, Z - 5, 12, 12, 11, V], [X - 8, 105, Z - 7, 16, 4, 15, '#456c5e'], [X + 11, 72, Z - 4, 6, 20, 8, V], [X - 17, 72, Z - 4, 6, 20, 8, V], [X + 15, 50, Z + 2, 3, 52, 3, '#456c5e']);
  },
};

export function meubler(B, m, versSud = true) { const f = MEUBLES[m.sorte]; if (f) f(B, m.c * T, m.r * T, m.l * T, m.p * T, Math.floor(alea(m.c, m.r) * 997), versSud); }
