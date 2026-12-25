// Les lieux ouverts (sim/lieux.js) vus par le joueur : ce que chacun a de particulier (kiosque, écran, phare, grue, étals…), leurs clôtures, leurs piles de
// conteneurs, leurs repères allumés que l'on voit de loin, et ce qui ferme un passage.
//   createLieux(scene) → { preparer(map), sync(state, dt), sombre } ; preparer : à chaque changement de carte : construit le décor si elle est faite de lieux
// Repère du plan (map.plan.objets), façades au sud, puis retourné avec la carte (decor.js). Un lot de boîtes par morceau de carte : hors de l'écran, rien n'est dessiné.
//   DESSINS[sorte] (D, q) : D { B (boîtes [x, y, z, w, h, d, couleur], coin minimum), L (ce qui brille), X, Z, W, P (le rectangle, unités), S (son bord sud), h (hasard fixe) }
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { alea, detruire, ecrire, maillage, sacs, semer } from './decor.js';
import { percer } from './occlusion.js';
import { grue, poserPiles, viderPort } from './port.js';
import { clignoter, gyrophares, secours } from './tripledeckers.js';

const NOIR = '#25282c', NOIR_2 = '#3a3e44', ACIER = '#8f979e', ACIER_2 = '#6d757c', BOIS = '#a5814f', BOIS_2 = '#7a5834', BOIS_3 = '#8a6a45', CREME = '#e2dac8', ROUGE = '#a33a2c', JAUNE = '#d2a62b', VERT = '#3f6b4a', BETON = '#9a958b', KAKI = '#59683f', KAKI_2 = '#4d5a3a', MARINE = '#22384f', FEUILLE = ['#4f6b3a', '#5d7a42', '#43602f'];
const MORCEAU = 26 * T;

// ---------- morceaux de modèles ----------
const poteaux = (B, l, h, e, c) => { for (const [x, z] of l) B.push([x - e / 2, 0, z - e / 2, e, h, e, c]); };
// Tour en treillis : quatre pieds, des croisillons, jusqu'à h.
function treillis(B, x, z, l, h, c, pas = 34, e = 4) { poteaux(B, [[x, z], [x + l, z], [x, z + l], [x + l, z + l]], h, e, c); for (let y = pas; y <= h; y += pas) B.push([x, y, z - 1, l, 3, 3, c], [x, y, z + l - 1, l, 3, 3, c], [x - 1, y, z, 3, 3, l, c], [x + l - 1, y, z, 3, 3, l, c]); }
function tente(B, X, Z, W, P, c, c2) { const n = 9; for (let i = 0; i < n; i++) B.push([X + 4 + i * (W - 40) / n / 2, i * 7, Z + 4, W - 8 - i * (W - 40) / n, 7, P - 8, i % 4 === 3 ? c2 : c]); B.push([X + W / 2 - 15, 0, Z + P - 4, 30, 44, 1.6, '#1d2118'], [X + W / 2 - 18, 44, Z + P - 4, 36, 4, 2, c2]); }
function mirador(B, L, X, Z, W, P, h, c) { treillis(B, X + 10, Z + 10, W - 22, h, c, 30, 6); B.push([X, h, Z, W, 5, P, BOIS_2]); for (const [x, z, w, d] of [[X, Z, W, 4], [X, Z + P - 4, W, 4], [X, Z, 4, P], [X + W - 4, Z, 4, P]]) B.push([x, h + 5, z, w, 20, d, BOIS_3]); poteaux(B, [[X + 3, Z + 3], [X + W - 3, Z + 3], [X + 3, Z + P - 3], [X + W - 3, Z + P - 3]], h + 58, 4, c); B.push([X - 6, h + 56, Z - 6, W + 12, 5, P + 12, NOIR_2]); for (let y = 6; y < h; y += 10) B.push([X + W / 2 - 9, y, Z + P + 2, 18, 2, 2, ACIER]); B.push([X + W / 2 - 13, h + 24, Z + P - 8, 26, 16, 14, NOIR]); L.push([X + W / 2 - 10, h + 26, Z + P + 6, 20, 12, 1.4, '#fff2c8']); }
const lattes = (B, X, Z, W, P, y, h, c) => { const n = Math.floor(W / 9.6); for (let i = 0; i < n; i++) B.push([X + i * W / n + .4, y, Z, W / n - .9, h, P, c[(i * 7 + (i >> 1)) % c.length]]); };

const DESSINS = {
  // ---------- suburbs ----------
  reverbere({ B, L, X, Z }) { const x = X + 24, z = Z + 24; B.push([x - 9, 0, z - 9, 18, 10, 18, NOIR_2], [x - 4, 10, z - 4, 8, 128, 8, NOIR_2], [x - 34, 134, z - 3, 68, 6, 6, NOIR_2]); for (const s of [-34, 24]) { B.push([x + s - 3, 128, z - 8, 16, 6, 16, NOIR]); L.push([x + s, 112, z - 5, 10, 16, 10, '#ffd48a']); } },
  pont({ B, X, Z, W, P }) { for (let x = X; x < X + W - 1; x += 12) B.push([x, 1, Z + 2, 11, 3, P - 4, alea(x | 0, Z | 0) < .5 ? BOIS : BOIS_3]); for (const z of [Z, Z + P - 5]) { B.push([X, 0, z, W, 7, 5, BOIS_2], [X, 26, z + 1, W, 4, 3, BOIS_2]); for (let x = X; x <= X + W - 5; x += 42) B.push([x, 0, z, 5, 30, 5, BOIS_2]); } },
  kiosque({ B, L, X, Z, W, P }) {
    B.push([X, 0, Z, W, 10, P, CREME], [X + 3, 10, Z + 3, W - 6, 2, P - 6, BOIS]); const l = [[X + 8, Z + 8], [X + W - 8, Z + 8], [X + 8, Z + P - 8], [X + W - 8, Z + P - 8], [X + W / 2, Z + 8]]; poteaux(B, l, 84, 7, '#f0ebdf');
    for (let i = 0; i < 6; i++) B.push([X - 8 + i * 11, 84 + i * 7, Z - 8 + i * 7, W + 16 - i * 22, 7, P + 16 - i * 14, i % 2 ? '#5a7a6a' : '#4d6b5d']); B.push([X + W / 2 - 3, 126, Z + P / 2 - 3, 6, 20, 6, JAUNE]); for (const [x, w] of [[X + 10, 44], [X + W - 54, 44]]) B.push([x, 30, Z + P - 9, w, 3, 3, '#f0ebdf']);
    for (let i = 0; i < 9; i++) L.push([X + 2 + i * (W - 8) / 8, 78 - (i % 2) * 3, Z + P + 3, 4, 5, 4, ['#ffd48a', '#ffb0a0', '#c8e6ff'][i % 3]]);
  },
  barqueParc({ B, X, Z }) { B.push([X + 6, 2, Z + 12, 80, 4, 26, BOIS_2], [X + 4, 5, Z + 9, 82, 9, 4, ROUGE], [X + 4, 5, Z + 37, 82, 9, 4, ROUGE], [X + 1, 4, Z + 12, 5, 10, 26, ROUGE], [X + 85, 4, Z + 15, 7, 12, 20, ROUGE], [X + 26, 9, Z + 12, 9, 3, 26, BOIS], [X + 58, 9, Z + 12, 9, 3, 26, BOIS]); },
  banc({ B, X, Z, W, P }) { const long = W >= P, l = long ? W : P, m = (x, y, z, w, h, d, c) => B.push(long ? [X + x, y, Z + z, w, h, d, c] : [X + z, y, Z + x, d, h, w, c]); for (const x of [10, l - 16]) { m(x, 0, 12, 6, 16, 22, NOIR_2); m(x, 16, 10, 6, 20, 4, NOIR_2); } for (let i = 0; i < 3; i++) m(4, 16, 13 + i * 8, l - 8, 3, 6.6, BOIS); for (const y of [23, 31]) m(4, y, 9, l - 8, 6, 3, BOIS_3); },
  losange({ B, X, Z, W, P }) { for (const [x, z] of [[X + W / 2, Z + 60], [X + W - 90, Z + P / 2], [X + W / 2, Z + P - 70], [X + 80, Z + P / 2]]) B.push([x - 9, .6, z - 9, 18, 2.4, 18, '#efeadf']); },
  monticule({ B, X, Z, W, P }) { for (let i = 0; i < 3; i++) B.push([X + 6 + i * 11, .5 + i * 1.6, Z + 6 + i * 11, W - 12 - i * 22, 1.6, P - 12 - i * 22, ['#a5875c', '#b0926a', '#ba9d75'][i]]); B.push([X + W / 2 - 11, 5, Z + P / 2 - 3, 22, 1.4, 6, '#efeadf']); },
  gradins({ B, X, Z, W, P, h }) { for (let i = 0; i < 4; i++) { const z = Z + P - 22 - i * 22, y = 10 + i * 13; B.push([X + 2, y, z, W - 4, 3, 16, i % 2 ? BOIS_3 : BOIS]); for (let x = X + 4; x < X + W - 4; x += 76) B.push([x, 0, z + 4, 4, y, 4, ACIER_2]); } B.push([X + 2, 66, Z + 2, W - 4, 3, 3, ACIER]); for (let x = X + 4; x < X + W; x += 58) B.push([x, 44, Z + 2, 3, 24, 3, ACIER]); for (let i = 0; i < 6; i++) B.push([X + 14 + h(i) * (W - 44), 13 + (i % 4) * 13, Z + P - 18 - (i % 4) * 22, 8, 7, 8, [ROUGE, CREME, MARINE][i % 3]]); },
  matStade({ B, L, X, Z }) { const x = X + 14; treillis(B, x, Z + 14, 20, 190, ACIER, 38, 4); B.push([X - 26, 188, Z + 18, 100, 44, 8, NOIR_2]); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) L.push([X - 21 + i * 24, 192 + j * 20, Z + 26, 18, 15, 2, '#fff6da']); },
  tableauScore({ B, X, Z, W }, q, K) { poteaux(B, [[X + 30, Z + 20], [X + W - 30, Z + 20]], 60, 8, ACIER_2); B.push([X + 4, 44, Z + 14, W - 8, 66, 9, '#1f4a35']); K.texte([['HOME 3   GUEST 5', 2], ['BOTTOM OF THE 9TH', 1]], '#1f4a35', '#f2ead2', X + W / 2, 77, Z + 23.8, W - 26, 54); },
  clocher({ B, L, X, Z, W, P }) { B.push([X + 6, 0, Z + 6, W - 12, 120, P - 12, '#8e4a3a'], [X + 2, 0, Z + 2, W - 4, 12, P - 4, BETON], [X + 2, 118, Z + 2, W - 4, 6, P - 4, CREME]); poteaux(B, [[X + 10, Z + 10], [X + W - 10, Z + 10], [X + 10, Z + P - 10], [X + W - 10, Z + P - 10]], 166, 8, CREME); B.push([X + W / 2 - 13, 134, Z + P / 2 - 13, 26, 20, 26, JAUNE], [X + W / 2 - 16, 130, Z + P / 2 - 16, 32, 5, 32, '#b98a1f']); for (let i = 0; i < 6; i++) B.push([X + i * 7, 164 + i * 9, Z + i * 7, W - i * 14, 9, P - i * 14, i % 2 ? '#4a4f55' : '#565c62']); B.push([X + W / 2 - 14, 74, Z + P - 6, 28, 28, 2, CREME]); L.push([X + 14, 126, Z + P - 14, W - 28, 5, 3, '#ffd48a']); },
  drapeau({ B, X, Z }) { B.push([X + 14, 0, Z + 14, 20, 8, 20, BETON], [X + 21, 8, Z + 21, 5, 150, 5, ACIER], [X + 26, 118, Z + 22, 62, 32, 2, '#7d2f2a']); for (let i = 0; i < 3; i++) B.push([X + 26, 122 + i * 10, Z + 21.6, 62, 4, 3, CREME]); },
  portiqueJeux({ B, X, Z, W, P }) { for (const x of [X + 8, X + W - 12]) for (const s of [18, P - 22]) B.push([x, 0, Z + s, 5, 74, 5, ROUGE]); B.push([X + 6, 72, Z + P / 2 - 3, W - 12, 5, 5, ROUGE]); for (const x of [X + 40, X + 90]) { B.push([x, 22, Z + P / 2 - 1, 2, 50, 2, NOIR], [x + 20, 22, Z + P / 2 - 1, 2, 50, 2, NOIR], [x - 2, 20, Z + P / 2 - 7, 26, 3, 13, NOIR_2]); } },
  panierBasket({ B, X, Z }) { B.push([X + 20, 0, Z + 14, 8, 88, 8, NOIR_2], [X, 66, Z + 24, 48, 34, 3, '#e8e6df'], [X + 15, 72, Z + 27, 18, 13, 1, ROUGE], [X + 14, 70, Z + 27, 20, 2.4, 2, '#e0662a'], [X + 14, 70, Z + 45, 20, 2.4, 2, '#e0662a'], [X + 14, 70, Z + 27, 2, 2.4, 20, '#e0662a'], [X + 32, 70, Z + 27, 2, 2.4, 20, '#e0662a']); },
  massif({ B, X, Z, W, P, h }) { B.push([X + 4, 0, Z + 4, W - 8, 8, P - 8, BETON], [X + W / 2 - 10, 8, Z + P / 2 - 10, 20, 46, 20, BETON], [X + W / 2 - 16, 54, Z + P / 2 - 16, 32, 6, 32, '#b0aba0']); for (let i = 0; i < 26; i++) { const x = X + 10 + h(i) * (W - 34), z = Z + 10 + h(i + 40) * (P - 34); B.push([x, 8, z, 14, 6 + h(i + 80) * 10, 14, FEUILLE[i % 3]]); if (i % 3 === 0) B.push([x + 4, 18, z + 4, 6, 5, 6, ['#b0473a', '#d2a62b', '#b9b2c9'][i % 9 / 3 | 0]]); } },
  // ---------- strip mall ----------
  benne({ B, X, Z, W }) { B.push([X + 4, 4, Z + 4, W - 8, 32, 40, '#35563f'], [X + 3, 36, Z + 3, W / 2 - 5, 4, 42, '#223a2a'], [X + W / 2 + 1, 36, Z + 3, W / 2 - 5, 4, 42, '#223a2a'], [X + 10, 0, Z + 8, 8, 4, 32, NOIR], [X + W - 20, 0, Z + 8, 8, 4, 32, NOIR], [X + W / 2 - 4, 14, Z + 44, 8, 12, 2, JAUNE]); },
  corral({ B, X, Z, P }) { for (const d of [2, 43]) B.push([X + d, 22, Z + 2, 3, 3, P - 4, JAUNE], [X + d, 0, Z + 2, 3, 24, 3, JAUNE], [X + d, 0, Z + P - 5, 3, 24, 3, JAUNE]); for (let i = 0; i < 5; i++) { const z = Z + 8 + i * 13; B.push([X + 11, 12, z, 25, 13, 2, ACIER], [X + 11, 12, z, 2, 13, 22, ACIER], [X + 34, 12, z, 2, 13, 22, ACIER], [X + 11, 11, z, 25, 2, 22, '#a9b0b5'], [X + 10, 25, z - 2, 27, 2.4, 3, ROUGE]); } },
  enseigneGeante({ B, L, X, Z, W }, q, K) { const x = X + W / 2; B.push([x - 30, 0, Z + 16, 14, 176, 14, NOIR_2], [x + 16, 0, Z + 16, 14, 176, 14, NOIR_2], [x - 40, 0, Z + 10, 80, 12, 28, BETON], [x - 104, 150, Z + 16, 208, 86, 14, '#7a2230'], [x - 60, 236, Z + 18, 120, 16, 10, JAUNE]); K.texte([['DISCOUNT', 1.3], [q.texte, 2]], CREME, '#7a2230', x, 193, Z + 30.8, 194, 72); for (let i = 0; i < 14; i++) for (const y of [145, 238]) L.push([x - 100 + i * 15, y, Z + 26, 6, 5, 5, '#ffd48a']); },
  auventMotel({ B, L, X, Z, W }) { for (let x = X + 4; x < X + W; x += 6 * T) B.push([x, 0, Z + 32, 6, 76, 6, CREME]); B.push([X, 76, Z + 30, W, 5, 12, '#7a5a42']); for (let x = X + 3.5 * T; x < X + W; x += 6 * T) L.push([x - 4, 68, Z + 32, 8, 7, 6, '#ffcf8a']); },
  neonMotel({ B, L, X, Z, W }, q, K) { const x = X + W / 2; B.push([x - 6, 0, Z + 18, 12, 236, 12, NOIR_2], [x - 80, 112, Z + 18, 160, 58, 12, MARINE], [x - 26, 170, Z + 18, 52, 74, 12, '#7a2230']); K.texte([[q.texte, 1]], MARINE, '#ffb4c8', x, 146, Z + 30.8, 150, 34).material.emissiveIntensity = .9; K.texte([['VACANCY', 1]], MARINE, '#9fe8c0', x, 120, Z + 30.8, 90, 12).material.emissiveIntensity = .8; for (const y of [112, 167]) L.push([x - 78, y, Z + 30, 156, 3, 2, '#ff6a9a']); for (let i = 0; i < 5; i++) L.push([x - 4, 178 + i * 12, Z + 30, 8, 8, 2, '#ffcf6a']); },
  auventStation({ B, L, X, Z, W, P }, q, K) { B.haut.push([X, 104, Z, W, 14, P, CREME], [X - 2, 106, Z - 2, W + 4, 9, P + 4, ROUGE]); for (const z of [Z + P * .28, Z + P * .7]) for (const x of [X + W * .25, X + W * .7]) L.push([x, 102, z, 40, 2, 16, '#fff3cf']); K.texte([['GAS & GO', 1]], ROUGE, CREME, X + W / 2, 110.5, Z + P + 2.6, 120, 8.6); },
  poteauAuvent({ B, X, Z }) { B.push([X + 18, 0, Z + 18, 12, 104, 12, ACIER], [X + 14, 0, Z + 14, 20, 14, 20, JAUNE]); },
  piscineMotel() {},
  ecran({ B, L, X, Z, W }, q, K) { for (let x = X + 20; x < X + W; x += 168) B.push([x, 0, Z + 8, 14, 60, 14, NOIR_2], [x + 3, 0, Z - 40, 8, 130, 8, NOIR_2]); B.push([X, 56, Z + 14, W, 196, 16, '#5a5f63'], [X - 5, 51, Z + 12, W + 10, 6, 20, NOIR], [X - 5, 250, Z + 12, W + 10, 6, 20, NOIR]); L.film.push([X + 12, 64, Z + 30.4, W - 24, 180, 1, '#c9d6e6']); },
  borneSon({ B, X, Z }) { B.push([X + 21, 0, Z + 40, 6, 44, 6, ACIER_2], [X + 15, 40, Z + 38, 18, 13, 10, CREME], [X + 18, 43, Z + 48, 12, 7, 1, NOIR]); },
  // ---------- triple-deckers ----------
  immeuble({ B, X, Z, W, P }, q) { const S = Z + P, e = q.echelle; B.push([X - 2, 128, S - 5, W + 4, 12, 9, '#c9bda4'], [X, 122, S, W, 6, 5, '#b5a88e'], [X, 48, S, W, 6, 5, '#c9bda4'], [X + W * .32 - 26, 46, S, 52, 5, 20, '#4c5a4a'], [X + W * .32 - 24, 0, S, 48, 5, 16, '#a59a86']); secours(B, { c: q.c, r: q.r + q.p - 7, l: q.l, echelle: e }); for (const [c, r] of q.blocs) B.push([c * T + 5, 132, r * T + 8, 38, 24, 32, ACIER], [c * T + 9, 156, r * T + 12, 30, 3, 24, NOIR_2]); },
  chateauEau({ B, L, X, Z, W, P }, q, K) { const m = 26; treillis(B, X + m, Z + m, W - m * 2, 150, '#6e4a34', 38, 9); B.push([X + 8, 150, Z + 8, W - 16, 6, P - 16, BOIS_2]); for (let i = 0; i < 7; i++) B.push([X + 16, 156 + i * 14, Z + 16, W - 32, 13, P - 32, i % 2 ? '#8a6a4a' : '#97764f'], [X + 14, 156 + i * 14, Z + 14, W - 28, 2, P - 28, NOIR_2]); for (let i = 0; i < 5; i++) B.push([X + 10 + i * 12, 254 + i * 8, Z + 10 + i * 12, W - 20 - i * 24, 8, P - 20 - i * 24, '#4a4f55']); L.push([X + W / 2 - 5, 294, Z + P / 2 - 5, 10, 10, 10, '#ff5a3a']); K.texte([['EASTFIELD', 1]], '#8a6a4a', CREME, X + W / 2, 206, Z + P - 13.4, W - 44, 26); },
  trou({ B, X, Z, W, P }) {                          // son fond noir, et ses deux parois que l'on voit, au nord et à l'ouest, de plus en plus sombres
    B.push([X, .2, Z, W, .5, P, '#0d0a08']); ['#5f4a30', '#4c3b27', '#3a2d1e', '#2a2016', '#1b150f'].forEach((c, i) => B.push([X, .8 - i * .05, Z + i * 10, W, .3, 10.2, c], [X + i * 10, .85 - i * .05, Z + i * 10, 10.2, .3, P - i * 10, c]));
    for (const [x, z, w, d] of [[X - 4, Z - 4, W + 8, 5], [X - 4, Z + P, W + 8, 5], [X - 4, Z, 5, P], [X + W, Z, 5, P]]) B.push([x, 0, z, w, 5, d, '#7a6a4a']);
  },
  planches({ B, X, Z, W, P }, q) { const n = Math.round((q.debout ? P : W) / 12); for (let i = 0; i < n; i++) B.push(q.debout ? [X + 1, 1, Z + i * 12, W - 2, 3, 11, i % 3 ? BOIS : BOIS_3] : [X + i * 12, 1, Z + 1, 11, 3, P - 2, i % 3 ? BOIS : BOIS_3]); },
  grueTour({ B, L, X, Z, W, P }) { B.push([X + 8, 0, Z + 8, W - 16, 16, P - 16, BETON]); const x = X + W / 2 - 20, z = Z + P / 2 - 20; treillis(B, x, z, 40, 290, JAUNE, 30, 6); B.push([x + 2, 262, z + 34, 36, 30, 26, CREME], [x + 5, 270, z + 60, 30, 16, 1, '#3f5566'], [x - 300, 296, z + 14, 470, 10, 14, JAUNE], [x - 300, 318, z + 18, 330, 4, 5, '#b98a1f'], [x + 120, 276, z + 6, 44, 22, 30, NOIR_2]); for (let i = 0; i < 14; i++) B.push([x - 296 + i * 24, 304, z + 18, 4, 16, 4, '#b98a1f']); B.push([x - 200, 150, z + 20, 2, 146, 2, NOIR], [x - 207, 138, z + 14, 16, 14, 14, NOIR_2]); L.push([x + 15, 330, z + 15, 10, 10, 10, '#ff5a3a'], [x - 300, 306, z + 16, 8, 8, 8, '#ff5a3a']); for (let i = 0; i < 6; i++) L.push([x - 260 + i * 52, 291, z + 18, 8, 5, 6, '#fff0c0']); },
  tuyaux({ B, X, Z, W }) { for (const [y, z] of [[0, 4], [0, 25], [18, 14]]) { B.push([X + 4, y + 1, Z + z, W - 8, 17, 19, BETON]); for (const x of [X + 3, X + W - 4]) B.push([x, y + 4, Z + z + 3, 1.6, 11, 13, '#1b1b1c']); } },
  betonniere({ B, X, Z }) { B.push([X + 10, 8, Z + 14, 74, 5, 22, NOIR_2], [X + 18, 0, Z + 6, 14, 14, 6, NOIR], [X + 18, 0, Z + 36, 14, 14, 6, NOIR], [X + 26, 16, Z + 8, 34, 34, 32, '#c9862b'], [X + 34, 22, Z + 5, 30, 26, 38, '#b5752a'], [X + 62, 30, Z + 12, 14, 24, 24, '#8a5a24']); },
  tentePolice({ B, X, Z, W, P }, q, K) { tente(B, X, Z, W, P, MARINE, '#1a2c3f'); K.texte([['POLICE', 1]], MARINE, CREME, X + W / 2, 54, Z + P - 3.2, 46, 11); },
  fourgonPolice({ B, X, Z, W, P }, q, K) { B.push([X + 6, 12, Z + 12, W - 60, 66, P - 28, '#e8e8e6'], [X + W - 54, 12, Z + 14, 44, 46, P - 32, '#e8e8e6'], [X + W - 40, 40, Z + 13, 26, 18, P - 30, '#26323a'], [X + 6, 28, Z + 11.4, W - 20, 12, P - 26.6, MARINE], [X + 4, 8, Z + 12, W - 10, 6, P - 28, NOIR], [X + W - 12, 10, Z + 12, 6, 10, P - 28, NOIR_2]); for (const x of [X + 26, X + W - 58]) for (const z of [Z + 8, Z + P - 22]) B.push([x, 0, z, 24, 22, 8, NOIR]); K.texte([['POLICE', 1]], '#e8e8e6', MARINE, X + 70, 58, Z + P - 14.6, 84, 22); },
  miradorPolice({ B, L, X, Z, W, P }) { mirador(B, L, X, Z, W, P, 104, ACIER_2); },
  // ---------- downtown ----------
  horloge({ B, L, X, Z, W, P }) { B.push([X + 4, 0, Z + 4, W - 8, 14, P - 8, BETON], [X + 22, 14, Z + 22, W - 44, 116, P - 44, '#2f4a40'], [X + 16, 30, Z + 16, W - 32, 6, P - 32, '#3f6052'], [X + 10, 130, Z + 10, W - 20, 56, P - 20, '#2f4a40'], [X + 6, 186, Z + 6, W - 12, 6, P - 12, JAUNE], [X + 20, 192, Z + 20, W - 40, 14, P - 40, '#2f4a40'], [X + 42, 206, Z + 42, W - 84, 22, P - 84, JAUNE]); L.push([X + 18, 136, Z + P - 10, W - 36, 44, 1.6, '#fff0c8'], [X + W - 10, 136, Z + 18, 1.6, 44, P - 36, '#fff0c8']); const x = X + W / 2, z = Z + P / 2; B.push([x - 1.6, 156, Z + P - 8, 3.2, 18, 1.4, NOIR], [x - 1, 156, Z + P - 8, 15, 3, 1.4, NOIR], [X + W - 8, 156, z - 1.6, 1.4, 18, 3.2, NOIR], [X + W - 8, 156, z - 1, 1.4, 3, 15, NOIR]); },
  kiosqueJournaux({ B, L, X, Z, W }) { B.push([X + 4, 0, Z + 6, W - 8, 70, 32, '#2f4a40'], [X, 70, Z, W, 6, 46, '#24382f'], [X + 10, 28, Z + 38, W - 20, 34, 1.4, '#14181a'], [X + 8, 22, Z + 38, W - 16, 4, 8, BOIS]); for (let i = 0; i < 7; i++) B.push([X + 12 + i * 11, 26, Z + 39.6, 9, 12, 1, [CREME, ROUGE, '#7f9aa8', JAUNE][i % 4]]); L.push([X + 14, 64, Z + 39, W - 28, 3, 2, '#ffe2a0']); },
  fontaine({ B, X, Z, W, P }) { const e = 14; for (const [x, z, w, d] of [[X + T, Z, W - 2 * T, e], [X + T, Z + P - e, W - 2 * T, e], [X, Z + T, e, P - 2 * T], [X + W - e, Z + T, e, P - 2 * T], [X + T - e, Z, e, T + e], [X, Z + T, T, e], [X + W - T, Z, e, T + e], [X + W - T, Z + T, T, e], [X + T - e, Z + P - T - e, e, T + e], [X, Z + P - T - e, T, e], [X + W - T, Z + P - T - e, e, T + e], [X + W - T, Z + P - T - e, T, e]]) B.push([x, 0, z, w, 16, d, '#b0aba0']); },
  statue({ B, L, X, Z, W, P }) { const x = X + W / 2, z = Z + P / 2; B.push([X + 14, 0, Z + 24, W - 28, 26, P - 48, '#b0aba0'], [X + 22, 26, Z + 40, W - 44, 40, P - 80, '#a39e92'], [X + 18, 66, Z + 36, W - 36, 6, P - 72, '#b0aba0']); const V = '#5a7a68', V2 = '#4a6857'; B.push([x - 12, 72, z - 9, 10, 32, 14, V2], [x + 2, 72, z - 7, 10, 32, 14, V2], [x - 14, 104, z - 10, 28, 34, 18, V], [x - 17, 100, z - 13, 34, 26, 8, V2], [x - 8, 138, z - 8, 16, 17, 16, V], [x - 13, 152, z - 12, 26, 4, 24, V2], [x + 14, 124, z - 6, 9, 9, 30, V], [x + 15, 118, z + 20, 6, 60, 6, V2], [x - 22, 104, z - 5, 9, 30, 11, V]); L.push([x + 12, 176, z + 17, 12, 14, 12, '#ffcf7a']); },
  etal({ B, X, Z, W, P, h }, q) { const c = [ROUGE, VERT, '#c9862b', MARINE][q.n % 4], n = Math.round(W / 16), long = W >= P; poteaux(B, [[X + 6, Z + 8], [X + W - 6, Z + 8], [X + 6, Z + P - 8], [X + W - 6, Z + P - 8]], 74, 4, BOIS_2); B.push([X + 4, 24, Z + 18, W - 8, 4, P - 36, BOIS], [X + 4, 0, Z + P - 22, W - 8, 24, 3, BOIS_3], [X + W - 22, 0, Z + 18, 3, 24, P - 36, BOIS_3]); for (let i = 0; i < n; i++) B.push([X + i * W / n, 74 + (i % 2) * .6, Z, W / n, 4, P, i % 2 ? CREME : c], [X + i * W / n, 66, Z + P - 2, W / n, 9, 2, i % 2 ? CREME : c]); for (let i = 0; i < 9; i++) if (h(i) < .72) B.push([X + 8 + (long ? i * (W - 26) / 9 : h(i + 20) * (W - 26)), 28, Z + 22 + (long ? h(i + 9) * (P - 58) : i * (P - 56) / 9), 14, 5 + h(i + 5) * 7, 13, ['#b5653a', '#8a9a4a', '#a33a2c', '#c9a24a', BOIS_2][(q.n + i) % 5]]); },
  clocheEglise({ B, L, X, Z, W, P }) { B.push([X + 2, 0, Z + 2, W - 4, 190, P - 4, '#a9a196'], [X - 2, 0, Z - 2, W + 4, 14, P + 4, '#8f887c'], [X - 2, 120, Z - 2, W + 4, 6, P + 4, '#8f887c'], [X - 2, 190, Z - 2, W + 4, 7, P + 4, '#8f887c'], [X + W / 2 - 16, 138, Z + P - 3, 32, 44, 2, '#2a2622'], [X + W - 3, 138, Z + P / 2 - 16, 2, 44, 32, '#2a2622'], [X + W / 2 - 9, 146, Z + P - 1.6, 18, 18, 2, JAUNE]); for (let i = 0; i < 9; i++) B.push([X + 2 + i * 5, 197 + i * 11, Z + 2 + i * 5, W - 4 - i * 10, 11, P - 4 - i * 10, i % 2 ? '#4a4f55' : '#565c62']); B.push([X + W / 2 - 2, 296, Z + P / 2 - 2, 4, 32, 4, JAUNE], [X + W / 2 - 10, 314, Z + P / 2 - 2, 20, 4, 4, JAUNE]); L.push([X + W / 2 - 12, 60, Z + P - 1.4, 24, 34, 1.4, '#ffb86a'], [X + W - 1.4, 60, Z + P / 2 - 12, 1.4, 34, 24, '#ffb86a']); },
  tenteArmee({ B, X, Z, W, P }) { const n = Math.round(W / 60); tente(B, X, Z, W, P, KAKI, KAKI_2); for (let i = 0; i <= n; i++) B.push([X + 2 + i * (W - 8) / n, 0, Z + P - 2, 4, 5, 10, BOIS_2]); B.push([X + W / 2 - 11, 26, Z + P - 2.4, 22, 7, 1.2, ROUGE], [X + W / 2 - 3.5, 18.5, Z + P - 2.4, 7, 22, 1.2, ROUGE]); },
  flaque({ X, Z, W, P }, q, K) { K.eau(X, Z, W, P); },
  miradorArmee({ B, L, X, Z, W, P }) { mirador(B, L, X, Z, W, P, 124, KAKI_2); },
  marches({ B, L, X, Z, W, P }, q, K) {
    const n = 12, d = P / n; for (let i = 0; i < n; i++) { const z = Z + P - (i + 1) * d; if (q.monte) B.push([X + 4, 0, z, W - 8, (i + 1) * (46 / n), d + .2, i % 2 ? '#a7a294' : '#98937f'], [X, 0, z, 4, (i + 1) * (46 / n) + 14, d + .2, NOIR_2], [X + W - 4, 0, z, 4, (i + 1) * (46 / n) + 14, d + .2, NOIR_2]); else { const k = Math.max(0, 1 - i / (n - 1)), v = Math.round(14 + 120 * k * k).toString(16).padStart(2, '0'); B.push([X + 4, 0, z, W - 8, .8, d + .2, `#${v}${v}${v}`]); } }
    if (q.monte) return; const V = '#2f5f4a'; for (const [x, z, w, p] of [[X, Z, 5, P], [X + W - 5, Z, 5, P], [X, Z, W, 5]]) { B.push([x, 0, z, w, 9, p, '#8f8a80'], [x, 30, z, w, 4, p, V]); for (let a = 0; a < Math.max(w, p); a += 12) B.push([w > p ? x + a : x + 1, 9, w > p ? z + 1 : z + a, 3, 21, 3, V]); }
    for (const x of [X - 1, X + W - 6]) { B.push([x, 0, Z + P - 6, 7, 52, 7, V]); L.push([x - 2, 52, Z + P - 8, 11, 11, 11, '#bfe8c8']); } B.push([X - 6, 38, Z + 1, W + 12, 26, 4, NOIR]); K.texte([['SUBWAY', 1]], NOIR, '#ffffff', X + W / 2, 51, Z + 5.6, W, 22);
  },
  pilier({ B, X, Z }) { B.push([X + 10, 0, Z + 10, 28, 70, 28, '#c65a2a'], [X + 8, 0, Z + 8, 32, 8, 32, NOIR_2], [X + 10, 40, Z + 9.4, 28, 12, 29.2, CREME]); },
  rame({ B, L, X, Z, W, P }, q, K) { B.push([X, 6, Z + 14, W, 62, P - 18, ACIER], [X - 2, 0, Z + 18, W + 4, 6, P - 26, NOIR], [X, 68, Z + 18, W, 6, P - 26, ACIER_2], [X, 20, Z + 13, W, 6, P - 16.6, ROUGE]); for (let x = X + 20; x < X + W - 60; x += 96) { L.push([x, 36, Z + 13, 40, 22, 1, '#ffe2a0']); B.push([x + 50, 8, Z + 12.6, 30, 54, 1.4, '#7c858b'], [x + 64.5, 8, Z + 12, 1.4, 54, 1.4, NOIR]); } },
  quaiMetro({ B, L, X, Z, W, P }, q, K) { const h = 74; B.push([X, 0, Z, W, h, 42, '#cfcbbb'], [X, 0, Z, 42, h, P, '#dcd8c8'], [X, h - 14, Z + 42, W, 7, 1.4, '#c8652a'], [X, 0, Z + P - 6, W, 14, 6, NOIR_2], [X + W - 6, 0, Z, 6, 14, P, NOIR_2], [X + T, .5, Z + P - 3 * T - 9, W - 2 * T, 1.2, 8, JAUNE]); for (let x = X + 90; x < X + W - 60; x += 190) { L.push([x, 66, Z + 43, 80, 4, 3, '#fff3cf']); K.texte([['EASTFIELD', 1]], '#1f3f5a', '#ffffff', x + 40, 44, Z + 43, 78, 15); } },
  // ---------- port ----------
  portiquePort({ B }, q) { grue(B, { c: q.c, r: q.r, l: q.l, p: q.p, charge: false }); },
  patte() {},
  charpente(D, q, K) {                               // l'entrepôt : ses murs du fond, ses fenêtres éclairées, ses lampes
    const { B, L, X, Z, W, P } = D, H = 128; const mur = (c, r) => K.en(c, r) === 6;
    for (let i = 0; i < q.l; i++) { const x = X + i * T; if (mur(q.c + i, q.r)) { B.push([x, 15, Z + 2, T, H - 15, 22, i % 6 === 3 ? '#8a5a48' : '#7d4f3f']); if (i % 3 === 1) L.push([x + 8, 66, Z + 24, 32, 36, 1, '#ffdf9a']); } B.push([x, H, Z, T, 8, 26, BETON]); }
    for (let j = 1; j < q.p; j++) { const z = Z + j * T; if (mur(q.c, q.r + j)) { B.push([X + 2, 15, z, 22, H - 15, T, j % 6 === 3 ? '#8a5a48' : '#7d4f3f']); if (j % 3 === 1) L.push([X + 24, 66, z + 8, 1, 36, 32, '#ffdf9a']); } B.push([X, H, z, 26, 8, T, BETON]); }
    for (let i = 1; i < 5; i++) B.push([X + i * W / 5 - 4, 0, Z + 22, 8, H, 8, ACIER_2]);
  },
  ferryPont({ B, X, Z, W, P }, q, K) {
    for (let x = X + 40; x < X + W - 40; x += 16) B.push([x, .4, Z + 44, 15.4, 1.2, P - 88, alea(x, 7) < .5 ? '#6f5a42' : '#7a644a']);   // le pont, en bois
    const pavois = (x, z, w, d) => B.push([x, 0, z, w, 30, d, MARINE], [x - 1, 30, z - 1, w + 2, 4, d + 2, CREME], [x - .5, 9, z - .5, w + 1, 4, d + 1, ROUGE]), nord = [], sud = [];
    for (let i = 0; i < q.l; i++) for (const [r, l] of [[q.r, nord], [q.r + q.p - 1, sud]]) if (K.en(q.c + i, r) === 5) l.push(i); const suites = l => { const s = []; for (const i of l) { const d = s[s.length - 1]; if (d && d[1] === i) d[1]++; else s.push([i, i + 1]); } return s; };
    for (const [a, b] of suites(nord)) pavois(X + a * T, Z + 32, (b - a) * T, 14); for (const [a, b] of suites(sud)) pavois(X + a * T, Z + P - 46, (b - a) * T, 14); pavois(X + 32, Z + 32, 14, P - 64); pavois(X + W - 46, Z + 32, 14, P - 64);
    for (let i = 0; i < 6; i++) { const d = P - 70 - i * i * 6; B.push([X + W - 32 + i * 17, 0, Z + P / 2 - d / 2, 18, 27 + i * 2.5, d, MARINE], [X + W - 32 + i * 17, 27 + i * 2.5, Z + P / 2 - d / 2 - 1, 18, 4, d + 2, CREME]); }
  },
  rampe({ B, X, Z, W, P }) { B.push([X + 3, .5, Z, W - 6, 3, P, '#7a6a50']); for (let z = Z + 6; z < Z + P - 4; z += 12) B.push([X + 5, 3.5, z, W - 10, 1.4, 3, BOIS_2]); for (const x of [X - 3, X + W - 3]) for (const z of [Z, Z + P - 6]) B.push([x, 0, z, 6, 38, 6, JAUNE]); },
  cabineFerry({ B, L, X, Z, W, P }, q, K) { B.push([X + 4, 0, Z + 4, W - 8, 66, P - 8, CREME], [X, 66, Z, W, 5, P, '#c9c0ac'], [X + 24, 71, Z + 14, W - 76, 40, P - 30, CREME], [X + 18, 111, Z + 8, W - 64, 5, P - 18, MARINE], [X + W - 46, 71, Z + 20, 34, 66, 34, ROUGE], [X + W - 48, 118, Z + 18, 38, 9, 38, NOIR]); for (let x = X + 16; x < X + W - 24; x += 34) L.push([x, 34, Z + P - 4, 20, 16, 1.2, '#ffe2a0']); for (let x = X + 32; x < X + W - 66; x += 26) L.push([x, 84, Z + P - 16, 18, 14, 1.2, '#ffe2a0']); K.texte([['BAY QUEEN', 1]], CREME, MARINE, X + W / 2, 57, Z + P - 3.2, 110, 14); },
  phare({ B, L, X, Z, W, P }) { B.push([X + 6, 0, Z + 6, W - 12, 18, P - 12, BETON]); for (let i = 0; i < 8; i++) B.push([X + 24 + i * 3, 18 + i * 26, Z + 24 + i * 3, W - 48 - i * 6, 26, P - 48 - i * 6, i % 2 ? ROUGE : '#e8e2d4']); B.push([X + 34, 226, Z + 34, W - 68, 6, P - 68, NOIR_2], [X + 46, 232, Z + 46, W - 92, 5, P - 92, NOIR], [X + 42, 262, Z + 42, W - 84, 8, P - 84, ROUGE], [X + 54, 270, Z + 54, W - 108, 10, P - 108, ROUGE], [X + W / 2 - 11, 18, Z + P - 25, 22, 40, 2, '#3a2a22']); L.push([X + 50, 237, Z + 50, W - 100, 25, P - 100, '#fff0b8']); },
  // ---------- passages ----------
  busTraverse({ B, L, X, Z, W, P }, q) { const c = '#c99a2b', bas = q.bout === 'bas'; B.push([X + 14, 6, Z, W - 28, 70, P, c], [X + 10, 24, Z, W - 20, 5, P, NOIR], [X + 16, 76, Z + 2, W - 32, 4, P - 4, '#b98a1f']); for (let z = Z + 8; z < Z + P - 24; z += 32) B.push([X + W - 14.6, 40, z, 1.2, 22, 24, '#26323a']); B.push([X + 20, 0, Z + (bas ? P - 40 : 12), W - 30, 22, 26, NOIR]); const z = bas ? Z : Z + P; for (let i = 0; i < 6; i++) B.push([X + 14 + i * 19, 4 + (i * 13) % 30, z - (bas ? 5 : 1), 16, 18 + (i * 7) % 22, 6, i % 2 ? '#8a6a24' : NOIR_2]); },
  portail({ B, X, Z, W, P }) { B.push([X + 4, 0, Z, W - 8, 96, P, '#7d4f3f'], [X + 2, 0, Z, W - 4, 12, P, BETON]); },
  linteau({ B, X, Z, W, P }, q, K) { B.haut.push([X + 2, 82, Z, W - 4, 18, P, ACIER_2], [X + 8, 78, Z + 2 * T, W - 16, 6, P - 4 * T, NOIR_2]); },
};
// Ce qui éclaire le sol au pied d'un repère : [rayon, couleur, force]
const HALOS = { reverbere: [230, '#ffc46a', .55], kiosque: [230, '#ffcf8a', .4], matStade: [260, '#fff2cf', .4], clocher: [170, '#ffcf8a', .35], enseigneGeante: [270, '#ffb27a', .45], neonMotel: [250, '#ff6a9a', .5], auventStation: [330, '#fff0c8', .5], grueTour: [240, '#ffe6b0', .4], horloge: [240, '#ffe6b0', .45], statue: [220, '#ffcf8a', .4], clocheEglise: [180, '#ffb86a', .4], miradorArmee: [260, '#fff2cf', .5], miradorPolice: [230, '#fff2cf', .45], phare: [280, '#fff0b8', .5], cabineFerry: [240, '#ffe2a0', .35], chateauEau: [190, '#ff8a6a', .3], portiquePort: [280, '#ffe6b0', .4], kiosqueJournaux: [140, '#ffe2a0', .35] };

export function createLieux(scene) {
  let g = null, map = null, tr = false, t = 0, gyros = [], film = [], faisceau = null, seuils = [], haut = [], texHalo = null, eau = [], sombre = 0;
  const _m = new THREE.Matrix4();
  let corps = [];                                    // ceux qui tombent dans une fouille : ils rapetissent en s'enfonçant
  function tomber(state) {
    const l = state.engloutis || []; if (!l.length && !corps.length) return; while (corps.length < Math.min(6, l.length)) { const o = new THREE.Group(); semer(o, [[-9, -6, -7, 18, 14, 14, '#6a6458'], [8, -5, -6, 24, 9, 5, '#3f4650'], [8, -5, 2, 24, 9, 5, '#3f4650'], [-20, -5, -5, 11, 11, 10, '#8a9a78'], [-6, -2, -20, 7, 6, 14, '#8a9a78'], [-6, -2, 7, 7, 6, 14, '#8a9a78']], { ombre: false }); g.add(o); corps.push(o); }
    corps.forEach((o, i) => { const q = l[i]; o.visible = !!q; if (!q) return; const k = Math.min(1, q.t / .6), s = 1 - .8 * k; o.position.set(q.x + q.ux * (12 + 40 * k), 22 * (1 - k) + 4, q.y + q.uy * (12 + 40 * k)); o.scale.setScalar(s); o.rotation.set(k * 5, Math.atan2(-q.uy, q.ux), k * 2); });
  }
  function retirer() { corps = []; if (g) viderPort(scene, g); g = map = faisceau = null; gyros = []; film = []; seuils = []; haut = []; eau = []; sombre = 0; }
  function halo() {
    if (texHalo) return texHalo; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), q = c.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(.45, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  }
  function rond(x, z, rx, rz, couleur, force) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: halo(), color: couleur, transparent: true, opacity: force, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(tr ? z : x, 1.6, tr ? x : z); m.scale.set(tr ? rz : rx, 1, tr ? rx : rz); m.renderOrder = 1; g.add(m); return m; }

  function pans(liste) {                             // grillage : un pan par case, dans le sens de ses voisines
    if (!liste.length) return; const la = new Set(liste.map(q => q.join())), parLot = new Map(), quart = new THREE.Matrix4().makeRotationY(Math.PI / 2), tex = maillage(), mat = percer(new THREE.MeshLambertMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    for (const q of liste) { const k = Math.floor(q[0] * T / MORCEAU) + ',' + Math.floor(q[1] * T / MORCEAU); if (!parLot.has(k)) parLot.set(k, []); parLot.get(k).push(q); }
    for (const l of parLot.values()) {
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(T, 84), mat, l.length), B = [];
      l.forEach(([c, r], i) => { const long = la.has([c + 1, r].join()) || la.has([c - 1, r].join()), x = (c + .5) * T, z = (r + .5) * T; _m.identity(); if (long === tr) _m.copy(quart); _m.setPosition(tr ? z : x, 44, tr ? x : z); m.setMatrixAt(i, _m); if ((c + r) % 2 === 0) B.push([x - 2, 0, z - 2, 4, 90, 4, ACIER]); for (const y of [2, 86]) B.push(long ? [x - T / 2, y, z - 1.5, T, 3, 3, ACIER] : [x - 1.5, y, z - T / 2, 3, 3, T, ACIER]); });
      m.computeBoundingSphere(); g.add(m); semer(g, B, { tr, horsChamp: true });
    }
  }

  function planter(liste, lot) {                     // palissade : ses planches suivent la rangée ; un poteau par case
    const la = new Set(liste.map(q => q.join())); for (const [c, r] of liste) {
      const B = lot(c, r), enX = la.has([c + 1, r].join()) || la.has([c - 1, r].join()), enZ = la.has([c, r + 1].join()) || la.has([c, r - 1].join()), pan = long => { const m = (a, y, b, w, h, d, k) => B.push(long ? [c * T + a, y, r * T + b, w, h, d, k] : [c * T + b, y, r * T + a, d, h, w, k]); for (let i = 0; i < 5; i++) { const h = 62 + alea(c * 5 + i, r, long ? 1 : 2) * 12; m(i * 9.6 + .4, 2, 22, 8.8, h, 3, [BOIS, BOIS_3, BOIS_2][Math.floor(alea(c, r, i) * 3)]); } for (const y of [16, 50]) m(0, y, 25, T, 5, 3, BOIS_2); };
      if (enX || !enZ) pan(true); if (enZ) pan(false); B.push([c * T + 21, 0, r * T + 21, 6, 78, 6, BOIS_2]);
    }
  }

  // Un vieux film en noir et blanc, une image tous les douzièmes de seconde : une maison sur la colline, la lune, une silhouette qui approche.
  function projeter(q) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 44; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
    const [X, y, z, w, h] = q, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), percer(new THREE.MeshBasicMaterial({ map: tex }))); m.position.set(tr ? z + 1.6 : X + w / 2, y + h / 2, tr ? X + w / 2 : z + 1.6); if (tr) { m.rotation.y = Math.PI / 2; m.scale.x = 1; } g.add(m); let der = -1;
    return s => {
      const n = Math.floor(s * 12); if (n === der) return; der = n; const p = (s % 46) / 46, v = Math.floor(150 + 26 * alea(n, 1)), gris = k => { const a = Math.floor(v * k); return `rgb(${a},${a},${Math.min(255, a + 8)})`; };
      c.fillStyle = gris(.62); c.fillRect(0, 0, 128, 44); c.fillStyle = gris(.78); c.fillRect(0, 18, 128, 26); c.fillStyle = gris(1.3); c.fillRect(22, 6, 9, 9); c.fillRect(21, 8, 11, 5); c.fillRect(24, 5, 5, 11); c.fillStyle = gris(.3); for (let x = 0; x < 128; x++) { const a = 33 - Math.round(7 * Math.sin((x - 40) / 128 * Math.PI)); c.fillRect(x, a, 1, 44 - a); }
      c.fillStyle = gris(.16); c.fillRect(88, 15, 20, 14); for (let i = 0; i < 7; i++) c.fillRect(85 + i * 2, 14 - i, 26 - i * 4, 1); c.fillRect(103, 5, 3, 8); c.fillStyle = gris(1.2); c.fillRect(92, 19, 4, 4); if (n % 90 > 50) c.fillRect(100, 19, 4, 4); const H = 8 + p * 26, x = 40 + p * 20 + Math.sin(s * 3) * .8; c.fillStyle = gris(.08); c.fillRect(x, 42 - H, H * .3, H); c.fillRect(x - H * .1, 42 - H * .72, H * .5, H * .4); c.fillRect(x + H * .04, 42 - H * 1.22, H * .22, H * .26);
      c.fillStyle = gris(1.35); if (alea(n, 4) < .4) c.fillRect(Math.floor(alea(n, 5) * 128), 0, 1, 44); if (alea(n, 6) < .3) c.fillRect(Math.floor(alea(n, 7) * 124), Math.floor(alea(n, 8) * 40), 2, 2); tex.needsUpdate = true;
    };
  }

  // Ce qui tombe en travers d'un passage : l'image d'un groupe, au-dessus de ses cases, qui descend d'un coup.
  function fermeture(e, i) {
    const s = map.plan.seuils[e.rang]; if (!s || !s.cases.length) return null; const cs = s.cases.map(k => [k % map.cols, Math.floor(k / map.cols)]), c0 = Math.min(...cs.map(q => q[0])), c1 = Math.max(...cs.map(q => q[0])) + 1, r0 = Math.min(...cs.map(q => q[1])), r1 = Math.max(...cs.map(q => q[1])) + 1, enX = c1 - c0 > r1 - r0, l = (enX ? c1 - c0 : r1 - r0) * T, o = new THREE.Group(), B = [];
    const m = (a, y, b, w, h, d, c) => B.push(enX ? [a, y, b, w, h, d, c] : [b, y, a, d, h, w, c]);   // a : le long de l'ouverture ; b : en travers
    if (s.par === 'tronc') { m(-14, 6, 10, l + 28, 26, 26, '#4a3624'); m(-20, 10, 14, 8, 18, 18, '#c9a878'); for (let j = 0; j < 9; j++) m(4 + j * l / 9, 16 + (j * 11) % 26, 2 + (j * 17) % 30, 20, 16, 18, FEUILLE[j % 3]); }
    else if (s.par === 'planches') { for (let j = 0; j < 4; j++) m(-4, 8 + j * 16, 18 + j % 2 * 5, l + 8, 10, 4, j % 2 ? BOIS_3 : BOIS); for (const a of [4, l - 10]) m(a, 0, 16, 6, 68, 5, BOIS_2); m(l * .3, 0, 26, l * .5, 26, 16, BOIS_2); }
    else if (s.par === 'armoire') { m(2, 0, 6, l - 4, 76, 26, '#5b422b'); m(5, 6, 32, l / 2 - 6, 64, 1.4, '#6e5236'); m(l / 2 + 1, 6, 32, l / 2 - 6, 64, 1.4, '#6e5236'); }
    else if (s.par === 'toles') { m(0, 0, 6, l, 46, 34, '#c99a2b'); m(-3, 20, 4, l + 6, 6, 38, NOIR); m(8, 46, 10, l - 22, 20, 26, NOIR_2); m(l - 30, 40, 0, 26, 30, 12, '#8a6a24'); }
    else if (s.par === 'rideau') { for (let y = 0; y < 80; y += 8) m(0, y, 18, l, 7, 5, y % 16 ? ACIER : '#7c8489'); m(l / 2 - 9, 6, 23, 18, 5, 3, JAUNE); }
    else for (let j = 0; j < 12; j++) { const a = alea(j, i) * (c1 - c0) * T, b = alea(j, i, 5) * (r1 - r0) * T; B.push([a, 1.5, b, 34, 3, 9, j % 2 ? BOIS_3 : BOIS_2]); }   // la passerelle : ses planches flottent
    semer(o, B); o.position.set(c0 * T, 0, r0 * T); o.visible = false; g.add(o);
    let pont = null; if (s.par === 'effondre') { pont = new THREE.Mesh(new THREE.PlaneGeometry((c1 - c0) * T, (r1 - r0) * T).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#24424e' })); pont.position.set((c0 + c1) / 2 * T, 1.1, (r0 + r1) / 2 * T); pont.visible = false; g.add(pont); }
    return { e: i, o, pont, h: s.par === 'effondre' ? 0 : s.par === 'rideau' ? 76 : 150 };
  }

  function construire(m) {
    const P = m.plan, lots = new Map(), murs = new Map(), lum = new Map(), hauts = [], ecrans = []; map = m; tr = P.retourne; g = new THREE.Group(); g.name = 'lieux'; scene.add(g); texHalo = null; texHalo = halo();
    const lot = (c, r, dans = lots) => { const k = Math.floor(c * T / MORCEAU) + ',' + Math.floor(r * T / MORCEAU); if (!dans.has(k)) dans.set(k, []); return dans.get(k); };
    const K = {
      en: (c, r) => m.grid[tr ? c * m.cols + r : r * m.cols + c], texte: (lignes, fond, encre, x, y, z, l, h, o) => ecrire(g, lignes, fond, encre, x, y, z, l, h, { tr, ...o }),
      eau(X, Z, W, D) { const q = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#20343c', transparent: true, opacity: .5, depthWrite: false })); q.position.set(tr ? Z + D / 2 : X + W / 2, 1.3, tr ? X + W / 2 : Z + D / 2); q.scale.set((tr ? D : W) * .5, 1, (tr ? W : D) * .5); q.renderOrder = 1; g.add(q); eau.push(q); },
    };
    for (const q of P.objets) {
      const f = DESSINS[q.sorte]; if (!f) continue; const X = q.c * T, Z = q.r * T, B = q.sorte === 'immeuble' ? lot(q.c, q.r, murs) : lot(q.c, q.r), L = lot(q.c, q.r, lum); B.haut = hauts; L.film = ecrans;
      f({ B, L, X, Z, W: q.l * T, P: q.p * T, h: i => alea(q.n, i, 3) }, q, K); const H = HALOS[q.sorte]; if (H) rond(X + q.l * T / 2, Z + q.p * T + H[0] * .18, H[0], H[0] * .85, H[1], H[2]);
    }
    { const parLot = new Map(); for (const s of P.sacs) { const B = lot(...s); if (!parLot.has(B)) parLot.set(B, []); parLot.get(B).push(s); } for (const [B, l] of parLot) sacs(B, l); }
    planter(P.palissades, lot); pans(P.grilles);
    for (const n of P.notes) if (n.nom === 'etageres') for (const f of n.files) for (const [a, b] of f) { const [c, r] = tr ? [b, a] : [a, b], B = lot(c, r), X = c * T, Z = r * T; for (const x of [X + 5, X + 39]) B.push([x, 0, Z, 4, 86, 4, '#c4562c'], [x, 0, Z + 44, 4, 86, 4, '#c4562c']); for (const y of [2, 30, 58]) { B.push([X + 4, y, Z, 40, 3, T, ACIER_2]); if (alea(c, r, y) < .8) B.push([X + 8, y + 3, Z + 4 + alea(r, y) * 10, 30, 12 + alea(c, y, r) * 10, 26, ['#b08a55', '#9a7848', '#8a8f94', '#5b6f7c'][Math.floor(alea(c + y, r) * 4)]]); } }
    for (const [a, b] of P.pompes || []) { const x = (tr ? b : a) * T + 12, z = (tr ? a : b) * T + 14, B = lot(x / T, z / T); B.push([x, 0, z, 24, 12, 20, NOIR_2], [x, 12, z, 24, 34, 20, '#c43a30'], [x + 3, 26, z + 20, 18, 14, 1.4, '#e9e4d6'], [x + 6, 31, z + 21, 12, 6, 1, '#26323a'], [x - 1, 46, z - 1, 26, 7, 22, CREME], [x + 24, 16, z + 6, 3, 20, 5, NOIR]); }
    for (const B of lots.values()) if (B.length) semer(g, B, { tr, horsChamp: true }); for (const B of murs.values()) semer(g, B, { tr, horsChamp: true, attache: true });
    for (const L of lum.values()) if (L.length) semer(g, L, { tr, horsChamp: true, lumineux: true, ombre: false }); for (const q of ecrans) { film.push(projeter(q)); rond(q[0] + q[3] / 2, q[2] + 260, q[3] * .62, 330, '#a9c4e6', .5); }
    if (hauts.length) haut.push(semer(g, hauts, { tr, horsChamp: false }));
    if (P.piles.length) poserPiles(g, tr, P.piles); if (P.police.length) gyros = gyrophares(g, m, P.police);
    { const q = P.objets.find(o => o.sorte === 'phare'); if (q) { faisceau = new THREE.Group(); const x = (q.c + 1.5) * T, z = (q.r + 1.5) * T, geo = new THREE.CylinderGeometry(80, 7, 760, 14, 6, true).rotateZ(-Math.PI / 2).translate(390, 0, 0), pos = geo.attributes.position, teinte = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) teinte.fill((1 - Math.max(0, Math.min(1, (pos.getX(i) - 10) / 760))) ** 1.4, i * 3, i * 3 + 3); geo.setAttribute('color', new THREE.BufferAttribute(teinte, 3));   // il s'éteint avec la distance
        const c = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#fff0b8', vertexColors: true, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); faisceau.add(c); faisceau.position.set(tr ? z : x, 249, tr ? x : z); g.add(faisceau); } }
    (m.elements || []).forEach((e, i) => { if (e.sorte === 'seuil') { const q = fermeture(e, i); if (q) seuils.push(q); } });
  }

  return {
    get sombre() { return sombre; },
    preparer(m) { retirer(); if (m.plan && m.plan.lieux) construire(m); },
    sync(state, dt) {
      if (!g || state.map !== map) { sombre = 0; return; } t += dt; if (gyros.length) clignoter(gyros, state, t); const r = state.rogue;
      if (r && map.zones[r.zone] && map.zones[r.zone].id.startsWith('metro')) sombre += (1 - sombre) * Math.min(1, dt * 3); else sombre = Math.max(0, sombre - dt * 3);
      for (const f of film) f(t); tomber(state);
      if (faisceau) faisceau.rotation.y = t * .5; for (const q of eau) q.material.opacity = .5 + .05 * Math.sin(t * 1.6);
      const liste = state.elements && state.elements.liste; if (liste) for (const q of seuils) { const e = liste[q.e]; q.o.visible = !!(e && e.ferme); if (q.pont) q.pont.visible = q.o.visible; if (q.o.visible) { const k = Math.min(1, e.t || 0); q.o.position.y = q.h * (1 - k * k); } }
    },
  };
}
