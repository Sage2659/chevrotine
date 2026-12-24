// Le chaos des cartes du mode roguelite (sim/chaos.js) vu par le joueur : gros débris, petits objets, lueurs des feux, cendres et braises.
//   createChaos(scene) → { preparer(map), sync(state, dt) } ; flammes et fumée elles-mêmes : fx.js (map.feux).
// Chaque objet est une liste de boîtes [x, y, z, w, h, d, couleur, [rx, ry, rz]] : coin minimum, unités de jeu (36 = 1 m), centré sur (0, 0), long
// selon X ; dessinées par morceaux de carte, un lot par morceau, avec le même grain de cubes que les maisons (decor.js).
import * as THREE from 'three';
import { percer } from './occlusion.js';
import { alea, effacerBoites } from './decor.js';
import { carcasse } from './cityProps.js';

const NOIR = '#1a1a1b', SUIE = '#262220', ROUILLE = '#5a3320', ACIER = '#7d8287', ACIER_2 = '#565b60', BOIS = '#6d5135', BOIS_2 = '#8a6a45', BOIS_3 = '#4f3b28', BLANC = '#b9b5a8', TOILE = '#6f6a4a', SANG = '#5c1512', VERRE = '#23303a', PNEU = '#202022', BETON = '#8f8b82', BETON_2 = '#757168';
const TISSUS = ['#6a3f3a', '#3f5568', '#6b6a48', '#7a6a58', '#4a4a55', '#7d5a70'], SACS = ['#191a1c', '#1f2422', '#26231f', '#2c2f33'], CARTON = ['#8a6b45', '#7a5c39', '#9a7a52'];

// ---------- gros objets ----------
const roueX = (B, x, y, z, r, e = 9) => { B.push([x - r, y - r * .5, z, 2 * r, r, e, PNEU], [x - r * .5, y - r, z, r, 2 * r, e, PNEU], [x - r * .8, y - r * .8, z, 1.6 * r, 1.6 * r, e, PNEU], [x - r * .4, y - r * .4, z - .5, r * .8, r * .8, e + 1, ACIER_2]); };
function bus(B, q, L, jaune) {                       // couché sur le flanc : le toit d'un côté, les roues de l'autre, les vitres en l'air
  const c = jaune ? '#b98a1c' : '#8f9a9c', c2 = jaune ? '#8f6a14' : '#3f6f8a', l = L / 2, H = 84;
  B.push([-l, 0, -40, L, H, 76, c], [-l, H, -30, L, 1.6, 26, NOIR], [-l + 4, 0, 36, L - 8, H - 6, 6, c2], [-l, 20, 42, L, 5, 1.2, NOIR], [-l, 58, 42, L, 5, 1.2, NOIR]);
  for (let i = 0, n = Math.floor((L - 30) / 26); i < n; i++) { const x = -l + 14 + i * 26, k = q(i); B.push([x, H + 1, -28, 20, 1.4, 22, k < .35 ? '#0c0e10' : VERRE]); if (k > .7) B.push([x + 3, H + 2, -20, 9, .8, 12, '#5c1512']); if (k < .2) B.push([x + 4, H - 2, -24, 5, 12, 5, '#5a4a30', [.4, 0, .5]]); }
  B.push([-l + 8, H, 8, L - 16, 1.6, 3, NOIR], [-l + 8, H, 18, L - 16, 1.6, 3, NOIR]);   // les filets du flanc
  B.push([-l + 6, 6, -46, L - 12, 66, 7, '#2b2826'], [-l + 20, 28, -52, L - 60, 9, 7, ROUILLE], [-l + 30, 48, -51, L - 90, 6, 6, ACIER_2]);
  for (const x of [-l + 40, l - 42]) { B.push([x - 4, 6, -54, 8, 72, 8, NOIR]); for (const y of [15, 69]) roueX(B, x, y, -62, 16, 12); }
  B.push([l, 8, -34, 5, 68, 66, c2], [l + 4, 14, -22, 1.6, 54, 26, '#0c0e10'], [l + 4, 10, 12, 2, 10, 14, '#c9b98a'], [l + 4, 62, 12, 2, 10, 14, '#3a3a3a']);
  if (jaune) B.push([l + 4, 16, -14, 26, 52, 42, c], [l + 30, 20, -10, 2, 44, 34, NOIR], [-l + 60, 30, 43, 60, 18, 1, NOIR]);   // le museau
  for (let i = 0; i < 9; i++) B.push([-l + q(i + 30) * L, 0, 50 + q(i + 40) * 26, 5 + q(i + 50) * 9, 1.6, 4 + q(i + 60) * 7, i % 3 ? '#8fa6ae' : CARTON[i % 3]]);
}
function cabine(B, x, c) { B.push([x, 14, -40, 62, 34, 80, c], [x + 8, 48, -38, 46, 44, 76, c], [x + 52, 52, -33, 3, 30, 66, VERRE], [x + 14, 54, -39.4, 30, 26, 79, VERRE], [x + 60, 16, -34, 5, 16, 68, ACIER_2], [x + 62, 20, -32, 4, 8, 12, '#c9b98a'], [x + 62, 20, 20, 4, 8, 12, '#4a4640'], [x + 10, 92, -30, 40, 5, 60, c]); for (const z of [-44, 33]) roueX(B, x + 40, 16, z, 16, 11); }
const GROS = {
  busScolaire: (B, q) => bus(B, q, 218, true), busVille: (B, q) => bus(B, q, 276, false),
  demenageur(B, q) {                                 // hayon béant, le mobilier répandu derrière
    B.push([-90, 16, -42, 122, 96, 84, '#a39c88'], [-91, 88, -43, 124, 5, 86, '#8a3a2c'], [-91, 26, -43, 124, 5, 86, '#8a3a2c'], [-92, 20, -36, 3, 84, 72, '#0d0d0d'], [-84, 48, -43, 90, 26, 86, '#b5ae99'], [-70, 55, -43.6, 62, 12, 87.2, '#8a3a2c']);
    B.push([-104, 16, -46, 14, 88, 4, '#8f8874', [0, .5, 0]], [-104, 16, 42, 14, 88, 4, '#8f8874', [0, -.5, 0]]); cabine(B, 32, '#a39c88'); for (const z of [-44, 33]) roueX(B, -60, 16, z, 16, 11);
    B.push([-88, 20, -28, 20, 38, 30, CARTON[0]], [-86, 20, 6, 16, 26, 26, TISSUS[1]]); for (let i = 0; i < 4; i++) B.push([-128 + q(i) * 26, 0, -34 + i * 18, 18, 14 + q(i + 4) * 10, 15, CARTON[i % 3], [0, q(i + 8) * 2, 0]]);
  },
  semi(B, q) {
    const c = ['#7c8a8f', '#9a4a34', '#4c6a58'][Math.floor(q(1) * 3)]; B.push([-164, 34, -43, 236, 100, 86, c], [-165, 128, -44, 238, 7, 88, '#c9c3b0'], [-150, 22, -34, 210, 12, 68, NOIR], [-166, 38, -38, 3, 92, 76, '#0d0d0d'], [-178, 36, -48, 16, 94, 4, c, [0, .7, 0]], [-120, 66, -43.8, 150, 30, 87.6, '#c9c3b0'], [-108, 73, -44.4, 126, 14, 88.8, c]);
    for (const x of [-134, -98]) for (const z of [-44, 33]) roueX(B, x, 16, z, 16, 11); cabine(B, 98, '#8a2f28'); B.push([70, 20, -26, 34, 12, 52, NOIR]); for (let i = 0; i < 26; i++) B.push([-160 + q(i + 9) * 230, 40 + q(i + 40) * 80, 43, 5 + q(i) * 14, 3 + q(i + 3) * 12, .8, ROUILLE]);
  },
  citerne(B, q) {                                    // éventrée, noircie d'un côté
    for (const [y, h, d] of [[30, 60, 50], [36, 48, 70], [44, 32, 82]]) B.push([-136, y, -d / 2, 90, h, d, SUIE], [-46, y, -d / 2, 98, h, d, '#8f9498']); B.push([-60, 40, -44, 26, 44, 88, NOIR], [-54, 74, -20, 22, 18, 34, ROUILLE, [.3, 0, .4]], [-40, 52, -41.6, 74, 14, 83.2, '#a33a2a'], [-130, 20, -30, 180, 10, 60, NOIR], [-20, 88, -8, 26, 8, 16, ACIER_2]);
    for (const x of [-116, -84]) for (const z of [-44, 33]) roueX(B, x, 14, z, 14, 11); cabine(B, 64, '#6a6e70');
  },
  helico(B, q) {
    B.push([-30, 16, -34, 84, 52, 68, '#4a5442'], [54, 18, -28, 30, 36, 56, '#3f4838'], [66, 26, -24, 20, 22, 48, VERRE], [-22, 26, -35.4, 34, 34, 70.8, '#10120f'], [18, 34, -35, 22, 14, 70, BLANC], [26, 28, -35.6, 6, 26, 71.2, '#a33a2a'], [16, 38, -35.6, 26, 6, 71.2, '#a33a2a'], [-24, 68, -20, 60, 14, 40, '#3f4838'], [0, 82, -5, 10, 12, 10, ACIER_2]);
    B.push([-116, 40, -10, 90, 18, 20, '#4a5442', [0, .14, -.12]], [-128, 44, -3, 14, 46, 6, '#3f4838', [0, 0, .25]], [-122, 70, 4, 44, 3, 6, ACIER_2, [0, 0, 1]]); B.push([-96, 92, -6, 190, 2.4, 12, '#2a2c2a', [0, .5, .05]], [6, 60, 26, 100, 2.4, 12, '#2a2c2a', [0, -.6, -.6]], [-100, 2, 40, 96, 2.4, 11, '#2a2c2a', [0, .3, 0]]);
    for (const z of [-40, 34]) B.push([-36, 4, z, 96, 5, 6, ACIER_2], [-20, 8, z + 1, 4, 14, 4, ACIER_2], [36, 8, z + 1, 4, 14, 4, ACIER_2]);
    for (let i = 0; i < 14; i++) B.push([-110 + q(i) * 220, 0, -66 + q(i + 20) * 132, 6 + q(i + 40) * 16, 2 + q(i + 60) * 4, 5 + q(i + 80) * 12, [SUIE, ACIER_2, '#4a5442'][i % 3], [0, q(i + 5) * 3, 0]]);
  },
  ambulance(B, q) {
    B.push([-66, 14, -39, 92, 74, 78, '#bdbab0'], [-67, 42, -39.6, 94, 8, 79.2, '#b0532c'], [-30, 56, -39.8, 7, 22, 79.6, '#a33a2a'], [-38, 63, -39.8, 23, 7, 79.6, '#a33a2a'], [26, 14, -38, 40, 30, 76, '#bdbab0'], [26, 44, -36, 20, 28, 72, '#bdbab0'], [44, 46, -31, 4, 22, 62, VERRE], [28, 48, -36.6, 14, 20, 73.2, VERRE], [64, 16, -34, 4, 12, 68, NOIR], [0, 88, -28, 10, 7, 20, '#a3271c'], [0, 88, 8, 10, 7, 20, '#24508f'], [-68, 18, -33, 3, 64, 66, '#0d0d0d']);
    B.push([-90, 16, -44, 24, 68, 4, '#b5b2a8', [0, .5, 0]], [-90, 16, 40, 24, 68, 4, '#b5b2a8', [0, -.5, 0]], [-110, 14, -12, 58, 5, 24, BLANC], [-108, 19, -10, 24, 4, 20, SANG], [-104, 0, -10, 3, 14, 3, ACIER], [-104, 0, 8, 3, 14, 3, ACIER]); for (const x of [-42, 44]) for (const z of [-42, 31]) roueX(B, x, 14, z, 14, 11);
  },
  poteau(B, q) {                                     // poteau de bois brisé, ses fils encore accrochés
    B.push([-118, 4, -5, 226, 10, 10, BOIS_3, [0, 0, .035]], [-126, 0, -7, 10, 26, 14, BOIS_3, [0, 0, -.2]], [-122, 24, -4, 5, 9, 5, BOIS_2], [70, 6, -42, 7, 7, 84, BOIS_3, [.12, 0, 0]], [92, 8, -30, 6, 6, 60, BOIS_3]); B.push([48, 6, 4, 22, 24, 20, ACIER_2]);
    for (const z of [-38, -20, 20, 38]) { B.push([71, 13, z, 5, 6, 4, '#8fa6ae']); for (let i = 0; i < 7; i++) B.push([70 - i * 26 - q(i + z) * 6, .4, z + Math.sin(i * 1.3 + z) * 13, 29, 1.4, 1.4, NOIR, [0, Math.cos(i * 1.3 + z) * .55, 0]]); }
  },
  tronc(B, q) {
    B.push([-92, 2, -10, 150, 19, 19, '#4a3a2a'], [-88, 5, -12, 120, 13, 23, '#55432f'], [-108, 0, -20, 20, 34, 40, '#3d2f22'], [-116, 8, -28, 12, 7, 56, '#3d2f22'], [-114, 26, -8, 10, 22, 7, '#3d2f22', [.3, 0, .4]], [-94, 4, -9, 3, 15, 15, '#9a7a52']);
    for (let i = 0; i < 12; i++) B.push([20 + q(i) * 60, 2 + q(i + 20) * 20, -34 + q(i + 40) * 60, 22 + q(i + 3) * 18, 10 + q(i + 5) * 12, 18 + q(i + 7) * 12, ['#4c5a2c', '#5a6430', '#6b5a2c', '#3f4a26'][i % 4], [q(i) * .5, q(i + 9) * 3, 0]]); for (let i = 0; i < 5; i++) B.push([30 + i * 12, 10, -30 + i * 12, 44, 4, 4, '#3d2f22', [0, i - 2, .3]]);
  },
  meubles(B, q) {                                    // barricade de meubles et de planches
    B.push([-44, 0, -16, 34, 52, 26, BOIS, [0, .1, 0]], [-41, 6, 9.6, 27, 13, 1.6, BOIS_2, [0, .1, 0]], [-41, 22, 9.6, 27, 13, 1.6, BOIS_2, [0, .1, 0]], [-8, 0, -14, 44, 18, 26, TISSUS[Math.floor(q(1) * 6)]], [-8, 18, -14, 44, 18, 8, TISSUS[Math.floor(q(1) * 6)]], [6, 34, -10, 30, 4, 30, BOIS_2, [.9, .3, 0]], [28, 0, -18, 20, 38, 34, '#a9a698', [0, -.15, 0]], [-20, 38, -12, 46, 5, 9, BOIS_3, [0, .2, .3]]);
    for (let i = 0; i < 4; i++) B.push([-46 + q(i) * 8, 10 + i * 11, 13 + i, 90, 7, 2.4, [BOIS_2, BOIS, BOIS_3][i % 3], [0, 0, (q(i + 3) - .5) * .3]]); B.push([-10, 40, -8, 3, 22, 3, BOIS_3, [.3, 0, .4]], [2, 38, 2, 3, 20, 3, BOIS_3, [-.3, 0, -.2]]);
  },
  tente(B, q) {
    const c = ['#5f6b3e', '#7a4a2f', '#3f5a6a', '#8a7a4a'][Math.floor(q(2) * 4)]; for (let i = 0; i < 9; i++) { const y = i * 5.4, d = 78 - i * 8.6; B.push([-42, y, -d / 2, 84, 5.6, d, c]); } B.push([-43, 0, -12, 3, 34, 24, '#12120f'], [41, 0, -14, 2.4, 40, 28, '#12120f'], [-44, 48, -1, 88, 2.4, 2.4, BOIS_3]);
    B.push([44, 0, -8, 32, 3.4, 17, TISSUS[Math.floor(q(3) * 6)], [0, .4, 0]], [-20, 14, 26, 16, 14, 1.4, '#a39c88', [.75, 0, 0]], [50, 0, 18, 10, 12, 10, '#8a3a2c'], [48, 0, -30, 13, 8, 13, NOIR], [60, 0, 6, 6, 9, 6, ACIER]);
  },
  brasero(B, q) { B.push([-11, 0, -11, 22, 30, 22, ROUILLE], [-12.4, 8, -12.4, 24.8, 2.6, 24.8, '#3f2417'], [-12.4, 20, -12.4, 24.8, 2.6, 24.8, '#3f2417'], [-8, 28, -8, 16, 3, 16, '#ff8a2a'], [-9, 27, -4, 24, 4, 5, BOIS_3, [0, .6, .3]], [-6, 27, -10, 5, 4, 24, '#1c1512', [.3, .3, 0]], [12, 10, -4, 1, 8, 8, NOIR]); for (let i = 0; i < 4; i++) B.push([-22 + q(i) * 34, 0, 13 + q(i + 4) * 7, 14, 3, 4, BOIS_3, [0, q(i + 6) * 3, 0]]); },
  canape(B, q) { const c = TISSUS[Math.floor(q(1) * 6)]; B.push([-42, 4, -18, 84, 12, 36, c], [-42, 4, -20, 84, 34, 11, c], [-46, 4, -18, 9, 24, 36, c], [37, 4, -18, 9, 24, 36, c], [-34, 16, -8, 33, 6, 24, c], [2, 16, -8, 33, 6, 24, c, [.12, .1, 0]], [-18, 22, -2, 14, 1.6, 12, SANG], [10, 21, 2, 9, 3, 7, '#c2b48c'], [-38, 0, -14, 5, 5, 5, NOIR], [33, 0, -14, 5, 5, 5, NOIR], [46, 0, 12, 17, 15, 14, NOIR, [0, .4, 0]], [47, 3, 25, 12, 9, 1, '#4a4a4a', [0, .4, 0]]); },
  toilettes(B, q) { const c = q(1) < .5 ? '#2f5f7a' : '#3f6f58'; B.push([-20, 0, -20, 40, 82, 40, c], [-21, 82, -21, 42, 6, 42, BLANC], [20, 6, -15, 1.4, 70, 30, '#24485c'], [21, 36, 8, 1.6, 6, 4, '#a33a2a'], [21, 64, -8, 1, 7, 16, BLANC], [-15, 6, 20, 30, 70, 1, c], [-14, 60, 21, 28, 3, .6, NOIR], [-14, 66, 21, 28, 3, .6, NOIR]); },
  caddies(B, q) { for (let i = 0; i < 4; i++) { const x = -44 + i * 17; caddie(B, x, 0, (q(i) - .5) * 5, 1); } B.push([26, 0, 6, 14, 8, 10, CARTON[1]]); },
  panneau(B, q) { B.push([-66, 3, -30, 128, 6, 58, '#8a8574', [.06, 0, .03]], [-60, 9.6, -24, 116, 1, 46, '#a33a2a', [.06, 0, .03]], [-46, 11, -8, 88, 1, 14, BLANC, [.06, 0, .03]], [-20, 1, 26, 10, 9, 44, ACIER_2], [14, 1, 26, 10, 9, 38, ACIER_2, [0, .15, 0]]); for (let i = 0; i < 6; i++) B.push([-60 + q(i) * 120, 0, -40 + q(i + 8) * 80, 12, 3, 9, '#8a8574', [0, q(i) * 3, 0]]); },
  beton(B, q) { B.push([-44, 0, -13, 88, 9, 26, BETON], [-44, 9, -9, 88, 10, 18, BETON], [-44, 19, -5, 88, 16, 10, BETON], [-20, 20, 5, 34, 10, .8, q(2) < .5 ? '#a33a2a' : '#c08a2a'], [30, 12, 9, 10, 14, .8, BETON_2]); if (q(3) < .6) for (let i = 0; i < 8; i++) B.push([-44 + i * 11, 35 + (i % 2) * 5, -5 + (i % 3) * 3, 12, 1.4, 1.4, ACIER_2, [0, i, i % 2 ? .5 : -.5]]); },
  projecteur(B, q) { B.push([-14, 0, -12, 28, 18, 24, '#b08a2a'], [-10, 18, -8, 20, 5, 16, NOIR], [-2, 18, -2, 4, 72, 4, ACIER_2], [-18, 88, -3, 36, 4, 6, ACIER_2], [-17, 92, -2, 15, 13, 8, NOIR, [.4, 0, 0]], [3, 92, -2, 15, 13, 8, NOIR, [.4, 0, 0]], [-15, 91, 5, 11, 9, 1.4, '#d8d2b0', [.4, 0, 0]], [5, 91, 5, 11, 9, 1.4, '#6a675c', [.4, 0, 0]]); },
  palettes(B, q) { const n = 2 + Math.floor(q(1) * 4); for (let i = 0; i < n; i++) palette(B, i * 7.4, (q(i + 2) - .5) * .3); if (q(9) < .6) B.push([-15, n * 7.4, -13, 26, 20, 24, CARTON[1], [0, q(8), 0]]); },
  bobine(B, q) { B.push([-20, 0, -20, 40, 4, 40, BOIS_2], [-23, 0, -12, 46, 4, 24, BOIS_2], [-12, 0, -23, 24, 4, 46, BOIS_2], [-12, 4, -12, 24, 26, 24, '#2c2f33'], [-20, 30, -20, 40, 4, 40, BOIS], [-23, 30, -12, 46, 4, 24, BOIS], [-12, 30, -23, 24, 4, 46, BOIS], [-3, 34, -3, 6, 1, 6, NOIR], [18, 1, 14, 30, 2.4, 2.4, NOIR, [0, .6, 0]]); },
  barque(B, q) { const c = ['#3f5f6f', '#8a3a2c', '#a39c88'][Math.floor(q(1) * 3)]; B.push([-56, 4, -20, 96, 20, 40, c], [40, 8, -13, 16, 17, 26, c], [56, 12, -6, 9, 13, 12, c], [-52, 10, -16, 90, 15, 32, BOIS_3], [-30, 18, -18, 8, 3, 36, BOIS_2], [6, 18, -18, 8, 3, 36, BOIS_2], [-58, 22, -21, 100, 3, 42, BLANC], [-52, 21, -16, 90, 5, 32, BOIS_3], [-40, 24, -22, 86, 2.4, 4, BOIS_2, [0, .5, .06]], [-16, 12, -14, 20, 9, 14, '#b0532c']); },
  fleche(B, q) {                                     // une flèche de grue abattue : treillis jaune
    for (const [y, z] of [[4, -20], [4, 16], [30, -20], [30, 16]]) B.push([-162, y, z, 324, 4, 4, '#a8821f']); for (let i = 0; i < 12; i++) { const x = -160 + i * 27; B.push([x, 4, -20, 3, 29, 3, '#8f6d18'], [x, 4, 17, 3, 29, 3, '#8f6d18'], [x, 31, -20, 3, 3, 38, '#8f6d18'], [x + 1, 16, 17, 36, 3, 3, '#a8821f', [0, 0, i % 2 ? .78 : -.78]], [x + 1, 31, -2, 40, 3, 3, '#a8821f', [0, i % 2 ? .8 : -.8, 0]]); }
    B.push([150, 0, -14, 26, 30, 30, NOIR], [60, 1, 26, 90, 2.4, 2.4, NOIR, [0, -.3, 0]], [-60, 1, 28, 110, 2.4, 2.4, NOIR, [0, .2, 0]], [10, 0, 34, 14, 12, 12, '#a8821f']);
  },
  piscineGonflable(B, q) { const c = '#3f7f96'; for (const [y, k] of [[0, 0], [8, 1.4]]) B.push([-40 + k, y, -32, 80 - 2 * k, 9, 9, y ? '#b9a15a' : c], [-40 + k, y, 23, 80 - 2 * k, 9, 9, y ? '#b9a15a' : c], [-40, y, -32 + k, 9, 9, 64 - 2 * k, y ? '#b9a15a' : c], [31, y, -32 + k, 9, 9, 64 - 2 * k, y ? '#b9a15a' : c]); B.push([-32, 1, -24, 64, 7, 48, '#3f4a22'], [-10, 8, -6, 12, 6, 9, '#d8a22b'], [2, 12, -4, 5, 5, 5, '#d8a22b'], [10, 8, 6, 9, 1.4, 12, '#6b7a30']); },
  balancoire(B, q) { for (const x of [-42, 38]) B.push([x, 0, -20, 4, 68, 4, '#8a3a2c', [.28, 0, 0]], [x, 0, 16, 4, 68, 4, '#8a3a2c', [-.28, 0, 0]]); B.push([-44, 63, -2, 88, 4, 4, '#8a3a2c'], [-22, 26, -1, 1.4, 38, 1.4, ACIER], [-8, 26, -1, 1.4, 38, 1.4, ACIER], [-24, 24, -5, 18, 3, 9, NOIR], [12, 14, -1, 1.4, 50, 1.4, ACIER, [0, 0, .1]], [10, 0, 2, 18, 3, 9, NOIR, [0, .5, 0]]); },
  barbecue(B, q) { B.push([-15, 22, -11, 30, 13, 22, NOIR], [-15, 35, -11, 30, 9, 9, '#8a2f28', [-.5, 0, 0]], [-12, 0, -9, 3, 23, 3, ACIER_2], [9, 0, -9, 3, 23, 3, ACIER_2], [-12, 0, 6, 3, 23, 3, ACIER_2], [9, 0, 6, 3, 23, 3, ACIER_2], [15, 25, -9, 12, 3, 18, BOIS_2], [-6, 4, -6, 12, 14, 12, '#b9b5a8'], [-4, 18, -4, 8, 3, 8, ACIER_2], [-12, 35, -2, 22, 1.4, 11, '#4a4a4a'], [-6, 36, 1, 8, 2, 5, '#3a1d14']); },
  triage(B, q) { B.push([-42, 18, -14, 84, 4, 30, BLANC], [-40, 22, -10, 52, 7, 22, '#a9b0ae'], [-34, 27, -7, 30, 4, 16, SANG], [-40, 0, -12, 3, 18, 3, ACIER], [36, 0, -12, 3, 18, 3, ACIER], [-40, 0, 11, 3, 18, 3, ACIER], [36, 0, 11, 3, 18, 3, ACIER], [30, 18, -13, 3, 50, 3, ACIER], [24, 62, -13, 14, 3, 3, ACIER], [24, 48, -14, 7, 13, 4, '#8a3a34'], [20, 22, 2, 14, 9, 11, '#c9c3b0'], [24, 31, 5, 6, 1, 2, '#a33a2a'], [26, 31, 3, 2, 1, 6, '#a33a2a'], [48, 0, -8, 12, 12, 12, '#a3271c']); },
};
function caddie(B, x, y, z, s = 1, couche = false) {
  const l = [[-11, 13, -11, 24, 2, 22], [-11, 15, -11, 24, 13, 1.4], [-11, 15, 9.6, 24, 13, 1.4], [-11, 15, -11, 1.4, 11, 22], [12, 15, -11, 1.4, 15, 22], [13, 28, -11, 5, 2.4, 22], [-9, 4, -9, 20, 2, 18], [-9, 0, -9, 4, 4, 3], [8, 0, -9, 4, 4, 3], [-9, 0, 7, 4, 4, 3], [8, 0, 7, 4, 4, 3]];
  l.forEach(([a, b, c, w, h, d], i) => (couche ? B.push([x + a, y + c + 11, z - b, w, d, h, i === 5 ? '#a33a2a' : i > 6 ? NOIR : ACIER]) : B.push([x + a, y + b, z + c, w, h, d, i === 5 ? '#a33a2a' : i > 6 ? NOIR : ACIER])));
}
function palette(B, y, a = 0) { for (const z of [-18, -2, 14]) B.push([-20, y, z, 40, 4, 5, BOIS_3, [0, a, 0]]); for (let i = 0; i < 5; i++) B.push([-20 + i * 8.4, y + 4, -19, 6.6, 2.4, 38, i % 2 ? BOIS_2 : BOIS, [0, a, 0]]); }

// ---------- petits objets ----------
const PETITS = {
  papiers(B, q) { const n = 5 + Math.floor(q(0) * 7); for (let i = 0; i < n; i++) B.push([-20 + q(i + 1) * 40, .3 + i * .1, -18 + q(i + 20) * 36, 5 + q(i + 40) * 5, .5 + q(i + 50) * 1.4, 4 + q(i + 60) * 5, ['#b8b2a0', '#a39c88', '#8d8a7e', '#b5a274', '#6f7a80'][Math.floor(q(i + 9) * 5)], [0, q(i + 5) * 3, q(i + 70) < .2 ? .5 : 0]]); },
  sac(B, q) { const n = 1 + Math.floor(q(0) * 4); for (let i = 0; i < n; i++) { const x = (i % 2) * 15 - 8 + q(i) * 5, z = Math.floor(i / 2) * 14 - 6 + q(i + 4) * 5, c = SACS[Math.floor(q(i + 8) * 4)]; B.push([x - 7, 0, z - 7, 15, 10, 14, c, [0, q(i + 2) * 2, 0]], [x - 5, 8, z - 5, 10, 5, 10, c, [0, q(i + 2) * 2, 0]], [x - 1.6, 13, z - 1.6, 3.4, 3.4, 3.4, c]); } if (q(20) < .4) B.push([10, 0, 9, 7, 2, 9, '#8d6a3a', [0, 1, 0]], [15, 0, 2, 4, 3, 4, '#a39c88'], [7, 0, 15, 5, 1.4, 5, SANG]); },
  cartons(B, q) { for (let i = 0; i < 3; i++) { const h = 9 + q(i) * 10, c = CARTON[i]; B.push([-14 + i * 11 - 7, i === 1 && q(9) < .5 ? 13 : 0, -8 + q(i + 4) * 12 - 6, 15, h, 13, c, [0, q(i + 6) * 1.4, 0]]); } B.push([8, 0, 9, 20, 1.2, 16, CARTON[2], [0, .6, 0]], [-15, 10, -5, 3, 1, 12, '#c2b48c']); },
  valise(B, q) { const c = ['#6a3f2a', '#2f4a5a', '#5a5f3a', '#7a2f35'][Math.floor(q(1) * 4)]; if (q(2) < .5) B.push([-13, 0, -9, 26, 7, 18, c, [0, .2, 0]], [-4, 3, 9, 8, 2, 2, NOIR, [0, .2, 0]], [-9, 7, -9, 2, .8, 18, NOIR, [0, .2, 0]], [6, 7, -9, 2, .8, 18, NOIR, [0, .2, 0]]); else { B.push([-13, 0, -9, 26, 5, 18, c], [-11, 4, -7, 22, 1.6, 14, '#b9a98a'], [-13, 3, -20, 26, 11, 3, c, [-.4, 0, 0]]); for (let i = 0; i < 6; i++) B.push([-18 + q(i + 3) * 34, 1 + i * .4, -4 + q(i + 9) * 24, 10, 1.6, 8, TISSUS[i], [0, q(i + 15) * 3, 0]]); } },
  chariot(B, q) { caddie(B, 0, 0, 0, 1, q(1) < .55); if (q(2) < .5) B.push([-6, 14, -6, 12, 8, 10, CARTON[0]]); B.push([16, 0, 14, 6, 5, 5, '#a33a2a'], [20, 0, 6, 5, 6, 5, '#8fa6ae']); },
  cone(B, q) { if (q(1) < .5) B.push([-7, 0, -7, 14, 2, 14, NOIR], [-4.4, 2, -4.4, 8.8, 6, 8.8, '#c0531c'], [-3.2, 8, -3.2, 6.4, 5, 6.4, BLANC], [-2, 13, -2, 4, 6, 4, '#c0531c']); else B.push([-10, 0, -7, 2, 14, 14, NOIR], [-8, 2.6, -4.4, 6, 8.8, 8.8, '#c0531c'], [-2, 3.8, -3.2, 5, 6.4, 6.4, BLANC], [3, 5, -2, 7, 4, 4, '#c0531c']); },
  pneu(B, q) { const n = 1 + Math.floor(q(1) * 3); for (let i = 0; i < n; i++) { const x = q(i + 3) * 4, y = i * 8; B.push([x - 13, y, -7, 5, 7.4, 14, PNEU], [x + 8, y, -7, 5, 7.4, 14, PNEU], [x - 7, y, -13, 14, 7.4, 5, PNEU], [x - 7, y, 8, 14, 7.4, 5, PNEU], [x - 11, y, -11, 6, 7.4, 6, PNEU], [x + 5, y, -11, 6, 7.4, 6, PNEU], [x - 11, y, 5, 6, 7.4, 6, PNEU], [x + 5, y, 5, 6, 7.4, 6, PNEU]); } },
  velo(B, q) { const c = ['#8a3a2c', '#3f6a7a', '#a8821f', '#6a3f6a'][Math.floor(q(1) * 4)]; for (const x of [-17, 17]) B.push([x - 10, 1, -2.4, 3, 1.8, 5, PNEU], [x + 7, 1, -2.4, 3, 1.8, 5, PNEU], [x - 3, 1, -10, 6, 1.8, 3, PNEU], [x - 3, 1, 7, 6, 1.8, 3, PNEU], [x - 8, 1, -8, 4, 1.8, 4, PNEU], [x + 4, 1, -8, 4, 1.8, 4, PNEU], [x - 8, 1, 4, 4, 1.8, 4, PNEU], [x + 4, 1, 4, 4, 1.8, 4, PNEU]); B.push([-17, 2.6, -1, 20, 2, 2.4, c, [0, .5, 0]], [-4, 2.6, -8, 21, 2, 2.4, c], [0, 2.6, -2, 20, 2, 2.4, c, [0, -.4, 0]], [-7, 3, -13, 9, 3, 5, NOIR], [12, 3, -14, 3, 2.4, 13, ACIER]); },
  jouet(B, q) { const k = Math.floor(q(1) * 4); if (k === 0) B.push([-4, 0, -4, 8, 8, 8, '#a33a2a', [.4, .5, 0]], [-4.2, 3, -4.2, 8.4, 2, 8.4, BLANC, [.4, .5, 0]]); else if (k === 1) B.push([-5, 0, -4, 9, 7, 8, '#8a6a45'], [4, 1, -4, 7, 7, 8, '#8a6a45'], [6, 8, -5, 3, 3, 3, '#6d5135'], [6, 8, 2, 3, 3, 3, '#6d5135'], [-9, 0, -7, 5, 3, 4, '#6d5135'], [-9, 0, 3, 5, 3, 4, '#6d5135'], [-1, 6, -2, 4, 2, 4, SANG]);
    else if (k === 2) { for (const [x, z] of [[-10, -6], [-10, 5], [11, 0]]) B.push([x - 4, 0, z - 1.5, 8, 8, 3, NOIR]); B.push([-10, 5, -2, 22, 3, 4, '#a33a2a'], [-6, 8, -4, 8, 2, 8, NOIR], [9, 8, -1, 3, 9, 3, '#a33a2a'], [8, 16, -7, 3, 2, 14, ACIER]); } else for (let i = 0; i < 7; i++) B.push([-13 + q(i + 2) * 24, 0, -11 + q(i + 12) * 20, 4.6, 4, 4.6, ['#a33a2a', '#3f6a9a', '#b99a2a', '#4a7a4a'][i % 4], [0, q(i + 22) * 2, 0]]); },
  chaise(B, q) { if (q(1) < .5) B.push([-9, 0, -10, 18, 2.4, 20, BOIS_2], [-9, 2, -10, 2.6, 18, 2.6, BOIS], [6.4, 2, -10, 2.6, 18, 2.6, BOIS], [-9, 0, 8, 2.6, 20, 2.6, BOIS], [6.4, 0, 8, 2.6, 20, 2.6, BOIS], [-9, 14, 8, 18, 5, 2.4, BOIS_2]); else B.push([-9, 14, -9, 18, 2.4, 18, '#5f7f6a'], [-9, 16, -9, 18, 18, 2.4, '#5f7f6a', [-.2, 0, 0]], [-9, 0, -9, 2, 14, 2, ACIER], [7, 0, -9, 2, 14, 2, ACIER], [-9, 0, 7, 2, 14, 2, ACIER], [7, 0, 7, 2, 14, 2, ACIER]); },
  televiseur(B, q) { B.push([-14, 0, -9, 28, 22, 17, '#26262a', [0, 0, .1]], [-11, 4, 8, 17, 15, 1, '#0b0d10', [0, 0, .1]], [-7, 8, 8.4, 7, 7, 1, '#46545c', [0, 0, .6]], [9, 13, 8, 2.4, 2.4, 1.4, ACIER, [0, 0, .1]]); for (let i = 0; i < 5; i++) B.push([-13 + q(i) * 26, 0, 10 + q(i + 5) * 9, 3, 1, 3, '#7f949c', [0, i, 0]]); },
  matelas(B, q) { const c = ['#a39c88', '#8f949a', '#a08a80'][Math.floor(q(1) * 3)]; B.push([-34, 0, -17, 68, 8, 34, c], [-34, 3, -17.4, 68, 1.6, 34.8, '#6f6a5c'], [-12, 8, -9, 26, .8, 18, q(2) < .6 ? SANG : '#7a6a48'], [18, 8, -13, 13, 4, 24, '#b8b2a0', [0, .1, 0]]); },
  planches(B, q) { for (let i = 0; i < 6; i++) B.push([-24 + q(i) * 8, i * 1.4, -14 + i * 4, 34 + q(i + 6) * 16, 2, 5, [BOIS, BOIS_2, BOIS_3][i % 3], [0, (q(i + 12) - .5) * 1.8, 0]]); B.push([4, 6, -2, 2, 5, 2, ACIER_2]); },
  gravats(B, q) { for (let i = 0; i < 34; i++) { const l = i % 8 === 0, r = l ? 8 + q(i) * 7 : 1.6 + q(i) * 4.4, d = q(i + 20) ** .8 * 24, a = q(i + 40) * 6.3; B.push([Math.cos(a) * d - r / 2, 0, Math.sin(a) * d - r / 2, r, l ? 1.6 : r * (.35 + q(i + 80) * .4) + (24 - d) * .14, l ? 1.8 : r * (.5 + q(i + 100) * .5), [BETON, BETON_2, '#7a4a38', '#a29d92'][i % 4], [0, a, q(i + 60) * .5]]); } },
  bouteilles(B, q) { for (let i = 0; i < 6; i++) { const x = -13 + q(i) * 26, z = -12 + q(i + 7) * 24, c = ['#3f5a30', '#5a3a1c', '#8fa6ae'][i % 3]; if (q(i + 14) < .4) B.push([x, 0, z, 3.4, 8, 3.4, c], [x + 1, 8, z + 1, 1.4, 4, 1.4, c]); else B.push([x, 0, z, 8, 3.2, 3.2, c, [0, q(i + 20) * 3, 0]]); } B.push([-4, 0, 4, 14, 9, 11, '#7a4a2a', [0, .4, 0]]); },
  douilles(B, q) { for (let i = 0; i < 12; i++) B.push([-15 + q(i) * 30, 0, -14 + q(i + 14) * 28, 3.6, 1.4, 1.4, i % 4 ? '#b08a34' : '#a3271c', [0, q(i + 30) * 3, 0]]); },
  vetements(B, q) { for (let i = 0; i < 5; i++) B.push([-17 + q(i) * 26, i * .5, -14 + q(i + 6) * 22, 12 + q(i + 12) * 6, 1.8, 9 + q(i + 18) * 6, TISSUS[(i + Math.floor(q(30) * 6)) % 6], [0, q(i + 24) * 3, 0]]); B.push([12, 0, 9, 9, 4, 4, NOIR, [0, .7, 0]]); },
  croix(B, q) { B.push([-26, 0, -11, 46, 5, 22, '#4a3a28'], [-22, 4, -8, 38, 4, 16, '#57442e'], [-31, 0, -1.6, 3.4, 32, 3.4, BOIS_2], [-31, 20, -9, 3.4, 3.4, 18, BOIS_2], [14, 7, -3, 4, 3, 4, '#a83a4a'], [17, 7, 2, 4, 3, 4, '#c9b04a']); if (q(1) < .5) B.push([-32, 30, -4, 7, 4, 8, '#3f5568']); },
  housse(B, q) { const c = q(1) < .6 ? '#1c1e20' : '#a5a294'; B.push([-32, 0, -10, 64, 7, 20, c], [-26, 6, -8, 22, 4, 16, c], [20, 6, -6, 11, 3, 12, c], [-30, 7.4, -1, 58, 3.4, 1.6, c === '#1c1e20' ? '#4a4d50' : '#6f6c60'], [30, 4, -5, 4, 1, 6, '#c2b48c']); if (c !== '#1c1e20') B.push([-20, 9.4, -5, 14, 1.2, 10, SANG]); },
  herbes(B, q) { for (let i = 0; i < 9; i++) B.push([-14 + q(i) * 28, 0, -14 + q(i + 10) * 28, 2, 5 + q(i + 20) * 13, 2, ['#6b6a34', '#7f7238', '#55602c', '#8a7a44'][i % 4], [(q(i + 30) - .5) * .5, 0, (q(i + 40) - .5) * .5]]); },
  touffe(B, q) { for (let i = 0; i < 14; i++) B.push([-20 + q(i) * 40, 0, -20 + q(i + 15) * 40, 2.4, 8 + q(i + 30) * 19, 2.4, ['#5f6230', '#7a6e36', '#4c5828', '#8f7d46', '#6a5a2c'][i % 5], [(q(i + 45) - .5) * .6, 0, (q(i + 60) - .5) * .6]]); },
  branche(B, q) { B.push([-26, 1, -2, 52, 4, 4, '#4a3a2a', [0, .1, 0]], [-4, 1, -14, 30, 3, 3, '#4a3a2a', [0, .7, 0]], [-20, 1, 6, 26, 3, 3, '#4a3a2a', [0, -.6, 0]]); for (let i = 0; i < 5; i++) B.push([4 + q(i) * 20, 1, -14 + q(i + 6) * 28, 10, 4, 8, ['#5a5a2c', '#6b5a2c'][i % 2], [0, q(i + 9) * 3, .2]]); },
  barriere(B, q) { if (q(1) < .5) { B.push([-30, 1, -17, 60, 2.4, 2.4, ACIER], [-30, 1, 15, 60, 2.4, 2.4, ACIER]); for (let i = 0; i < 9; i++) B.push([-29 + i * 7, 1, -16, 1.6, 1.6, 32, ACIER]); } else { B.push([-28, 28, -1.4, 56, 9, 2.4, '#b5662a'], [-14, 28.4, -1.8, 9, 8.4, 3.2, BLANC], [6, 28.4, -1.8, 9, 8.4, 3.2, BLANC]); for (const x of [-22, 18]) B.push([x, 0, -8, 3, 36, 3, ACIER_2, [.2, 0, 0]], [x, 0, 6, 3, 36, 3, ACIER_2, [-.2, 0, 0]]); } },
  nain(B, q) { B.push([-4, 0, -4, 8, 9, 8, '#3f5f8a'], [-3.4, 9, -3.4, 6.8, 5, 6.8, '#c49a7a'], [-3, 7, 2, 6, 6, 3, BLANC], [-4, 13, -4, 8, 4, 8, '#a3271c'], [-2, 17, -2, 4, 6, 4, '#a3271c']); },
  palette(B, q) { palette(B, 0, 0); },
  filet(B, q) { for (let i = 0; i < 10; i++) B.push([-22 + q(i) * 10, i * .5, -20 + i * 4, 34 + q(i + 9) * 8, 1.8, 2, '#4a6a5a', [0, (q(i + 20) - .5) * 1.2, 0]]); for (let i = 0; i < 4; i++) B.push([-16 + i * 11, 2, -14 + q(i + 30) * 28, 6, 6, 6, '#b5662a']); },
  poisson(B, q) { B.push([-15, 0, -10, 30, 3, 20, '#8f949a'], [-15, 3, -10, 30, 7, 2, '#8f949a'], [-15, 3, 8, 30, 7, 2, '#8f949a'], [-15, 3, -10, 2, 7, 20, '#8f949a'], [13, 3, -10, 2, 7, 20, '#8f949a']); for (let i = 0; i < 6; i++) B.push([-12 + q(i) * 12, 4 + i * .8, -6 + q(i + 7) * 9, 13, 2.4, 4, i % 2 ? '#7f949c' : '#9aa8a8', [0, q(i + 14) * 2, 0]]); B.push([20, 0, 6, 12, 2, 4, '#7f949c', [0, .7, 0]]); },
  perfusion(B, q) { if (q(1) < .5) B.push([-1.4, 3, -1.4, 2.8, 62, 2.8, ACIER], [-10, 0, -1.6, 20, 3.4, 3.4, ACIER], [-1.6, 0, -10, 3.4, 3.4, 20, ACIER], [-8, 63, -1.4, 16, 2.4, 2.4, ACIER], [-9, 48, -2, 7, 14, 3, '#8a3a34']); else B.push([-30, 3, -1.4, 58, 2.8, 2.8, ACIER, [0, .3, 0]], [-34, 0, -10, 3.4, 3.4, 20, ACIER, [0, .3, 0]], [22, 0, -14, 9, 3, 14, '#a9a698']); },
  brancard(B, q) { B.push([-34, 10, -11, 68, 4, 22, '#b0532c', [0, 0, q(1) < .5 ? .14 : 0]], [-36, 9, -12, 74, 2.6, 2.6, ACIER], [-36, 9, 10, 74, 2.6, 2.6, ACIER], [-26, 0, -11, 2.4, 10, 2.4, ACIER], [22, 0, -11, 2.4, 10, 2.4, ACIER], [-26, 0, 9, 2.4, 10, 2.4, ACIER], [-14, 14, -7, 24, 1.6, 14, SANG], [16, 14, -9, 14, 4, 17, BLANC]); },
  masque(B, q) { for (let i = 0; i < 6; i++) B.push([-16 + q(i) * 32, 0, -15 + q(i + 7) * 30, 5, 1.4, 3.6, i % 3 ? '#8fb0b8' : BLANC, [0, q(i + 14) * 3, 0]]); B.push([-5, 0, -3, 12, 7, 8, '#a9b0ae', [0, .5, 0]], [-2, 7, 0, 5, .8, 1.6, '#a33a2a', [0, .5, 0]]); },
  poubelle(B, q) { const c = q(1) < .5 ? '#4a4f52' : '#3a5a44'; if (q(2) < .4) B.push([-10, 0, -10, 20, 28, 20, c], [-11, 28, -11, 22, 3, 22, c], [-4, 31, -4, 8, 6, 8, SACS[0]]); else { B.push([-18, 0, -10, 30, 20, 20, c], [12, 2, -8, 1.4, 16, 16, NOIR], [16, 0, 6, 20, 2.4, 20, c]); for (let i = 0; i < 7; i++) B.push([13 + q(i + 3) * 24, 0, -14 + q(i + 12) * 26, 4 + q(i) * 6, 2 + q(i + 5) * 4, 4 + q(i + 6) * 5, ['#8d6a3a', '#a39c88', SACS[1], '#7a4a2a'][i % 4], [0, i, 0]]); } },
  tole(B, q) { B.push([-26, 1, -16, 52, 1.6, 32, q(1) < .5 ? ROUILLE : ACIER_2, [0, 0, .06]]); for (let i = 0; i < 6; i++) B.push([-24 + i * 8.6, 2, -16, 2.6, 2, 32, q(1) < .5 ? '#6f4028' : ACIER, [0, 0, .06]]); },
};
const EXISTANTS = {                                  // decors des jardins (suburbs.js) : { c, r, l, p } en cases
  piscine(B, q, l, p) { const x = -l * 24, z = -p * 24, L = l * 48, P = p * 48; B.push([x + 2, 0, z + 2, L - 4, 3, 14, BETON], [x + 2, 0, z + P - 16, L - 4, 3, 14, BETON], [x + 2, 0, z + 14, 14, 3, P - 28, BETON], [x + L - 16, 0, z + 14, 14, 3, P - 28, BETON], [x + 16, 0, z + 16, L - 32, 1, P - 32, '#3f5a24'], [x + 22, 1, z + 40, 40, .8, 26, '#56702c'], [x + L * .5, 1, z + 24, 52, .8, 34, '#4c6628'], [x + L - 90, 1, z + P - 66, 44, 4, 16, '#8a5a80', [0, .4, 0]], [x + L * .4, 1, z + P * .5, 34, 5, 12, '#5a6a5a', [0, .7, 0]], [x + L * .4 + 24, 1, z + P * .5 - 12, 8, 6, 8, '#6f7a62'], [x + 6, 3, z + P * .4, 3, 26, 3, ACIER], [x + 6, 3, z + P * .4 + 16, 3, 26, 3, ACIER], [x + 6, 27, z + P * .4, 14, 3, 3, ACIER], [x + 6, 27, z + P * .4 + 16, 14, 3, 3, ACIER]); },
  trampoline(B, q, l, p) { B.push([-52, 20, -38, 104, 2, 76, '#1c1e22'], [-40, 20, -50, 80, 2, 100, '#1c1e22'], [-56, 19, -40, 6, 5, 80, '#3f6a9a'], [50, 19, -40, 6, 5, 80, '#3f6a9a'], [-40, 19, -54, 80, 5, 6, '#3f6a9a'], [-40, 19, 48, 80, 5, 6, '#3f6a9a'], [-6, 22, -10, 30, 6, 12, '#5a6a5a', [0, .5, 0]], [18, 22, -4, 9, 8, 9, '#7a8a6a'], [-4, 22, 2, 22, .8, 20, SANG]); for (const [x, z] of [[-48, -36], [44, -36], [-48, 32], [44, 32]]) B.push([x, 0, z, 4, 20, 4, ACIER], [x, 24, z, 3, 56, 3, ACIER, [0, 0, (q(x + z) - .5) * .3]]); },
};
export const DESSINS = { ...GROS, ...PETITS, ...EXISTANTS };

const MORCEAU = 14;                                  // cases : côté d'un morceau
const texHalo = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(.35, 'rgba(255,255,255,.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); };
const AIR = { suburbs: ['#c9a27a', 70, .5], stripmall: ['#a8ab7a', 60, .4], tripledeckers: ['#d08a5a', 80, .7], downtown: ['#9fb8bc', 80, .25], port: ['#8fa3b0', 90, .3] };   // ce qui vole : teinte, nombre, part de braises

export function createChaos(scene) {
  const mat = new THREE.MeshLambertMaterial(); mat.userData.grain = true; percer(mat);
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(.5, .5, .5), plan = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), halo = new THREE.MeshBasicMaterial({ map: texHalo(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const _m = new THREE.Matrix4(), _o = new THREE.Matrix4(), _r = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(), _p = new THREE.Vector3();
  let g = null, map = null, rangs = [], lueurs = null, cendres = null, grains = null, t = 0;
  function retirer() { if (!g) return; scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); g = map = lueurs = cendres = null; }
  function construire(m) {
    map = m; g = new THREE.Group(); g.name = 'chaos'; scene.add(g); const T = m.tile, lots = new Map();
    rangs = []; m.decors.forEach((d, rang) => {
      const f = DESSINS[d.sorte], x = d.c !== undefined ? (d.c + d.l / 2) * T : d.x, y = d.c !== undefined ? (d.r + d.p / 2) * T : d.y, a = d.ang !== undefined ? d.ang : (d.q || 0) * Math.PI / 2, n = d.n || 1;
      if (d.sorte === 'brulee' || d.sorte === 'retournee') {   // une vraie carcasse, sur ses jantes ou sur le toit
        const o = new THREE.Mesh(carcasse(['berline', 'suv', 'pickup', 'citadine', 'fourgon'][n % 5]), CARCASSE()); o.position.set(x, 0, y); o.rotation.order = 'YXZ'; o.rotation.y = -a + Math.PI / 2 + (n % 7 - 3) * .03; if (d.sorte === 'retournee') { o.rotation.z = Math.PI; o.position.y = 38; } o.castShadow = o.receiveShadow = true; g.add(o); rangs[rang] = o; return;
      }
      if (!f) return;
      const B = [], q = k => alea(n, Math.floor(k * 13) + 1, 5); f(B, q, d.l, d.p); _o.makeRotationY(-a).setPosition(x, 0, y);
      const cle = Math.floor(x / T / MORCEAU) + ',' + Math.floor(y / T / MORCEAU); let l = lots.get(cle); if (!l) lots.set(cle, l = []); const debut = l.length / 2;
      for (const [bx, by, bz, w, h, p, couleur, rot] of B) {
        _m.makeScale(w, h, p); if (rot) { _r.makeRotationFromEuler(_e.set(...rot)); _m.setPosition(-w / 2, -h / 2, -p / 2); _m.premultiply(_r); _r.makeTranslation(bx + w / 2, by + h / 2, bz + p / 2); _m.premultiply(_r); } else _m.setPosition(bx, by, bz);
        l.push(_m.clone().premultiply(_o), couleur);
      }
      rangs[rang] = [l, debut, l.length / 2];
    });
    for (const l of lots.values()) {
      const o = new THREE.InstancedMesh(cube, mat, l.length / 2); for (let i = 0; i < l.length; i += 2) { o.setMatrixAt(i / 2, l[i]); o.setColorAt(i / 2, _c.set(l[i + 1])); }
      o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); g.add(o); l.lot = o;
    }
    const F = (m.feux || []).filter(f => f.f); if (F.length) { lueurs = new THREE.InstancedMesh(plan, halo, F.length); F.forEach((f, i) => { lueurs.setMatrixAt(i, _m.makeScale(330 * Math.sqrt(f.f), 1, 330 * Math.sqrt(f.f)).setPosition(f.x, 2.2, f.y)); lueurs.setColorAt(i, _c.set('#ff7a2a')); }); lueurs.userData.feux = F; lueurs.frustumCulled = false; lueurs.renderOrder = 1; g.add(lueurs); }
    const A = AIR[m.id]; if (A) {
      cendres = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ transparent: true, opacity: .75, depthWrite: false }), A[1]); cendres.frustumCulled = false; cendres.renderOrder = 4; g.add(cendres);
      grains = Array.from({ length: A[1] }, (_, i) => ({ x: alea(i, 1) * 1600, y: alea(i, 2) * 1600, h: alea(i, 3) * 260, v: .5 + alea(i, 4), braise: alea(i, 5) < A[2] * .5, s: 1.2 + alea(i, 6) * 1.8 })); grains.forEach((q, i) => cendres.setColorAt(i, _c.set(q.braise ? '#ff8a3a' : A[0])));
    }
  }
  return {
    // Un objet du décor a cassé ou est parti (render/casse.js) : ses boîtes, retirées du lot.
    oter(i) { const q = rangs[i]; if (!q) return []; if (q.isObject3D) { q.visible = false; return []; } return effacerBoites(q[0].lot, q[1], q[2]); },
    preparer(m) { retirer(); if (m.decors && m.decors.length) construire(m); },
    sync(state, dt) {
      if (!g || state.map !== map) return; t += dt; const p = state.player, nuit = state.rogue ? Math.min(1, Math.max(0, state.rogue.heure - 17) / 3) : 0;
      if (lueurs) { lueurs.userData.feux.forEach((f, i) => lueurs.setColorAt(i, _c.set('#ff7428').multiplyScalar((.34 + .4 * nuit) * (.8 + .13 * Math.sin(t * 9 + i * 2) + .1 * Math.sin(t * 23 + i))))); lueurs.instanceColor.needsUpdate = true; }
      if (cendres) {                                 // portées par le vent, toujours autour du héros
        cendres.visible = !(state.rogue && (state.rogue.dedans || state.rogue.noir)); if (!cendres.visible) return;
        const R = 1600, enroule = v => ((v % R) + R) % R - R / 2;
        grains.forEach((q, i) => { q.x += (26 + 14 * q.v) * dt; q.y += (10 + 9 * Math.sin(t * .7 + i)) * dt; q.h += (q.braise ? 26 : -13) * q.v * dt; if (q.h < 2) q.h = 260; if (q.h > 262) q.h = 6; const s = q.s * (q.braise ? .8 + .4 * Math.sin(t * 12 + i) : 1); cendres.setMatrixAt(i, _m.makeScale(s, s, s).setPosition(p.x + enroule(q.x - p.x), q.h, p.y + enroule(q.y - p.y))); });
        cendres.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
let _carcasse = null;
const CARCASSE = () => _carcasse || (_carcasse = percer(new THREE.MeshLambertMaterial({ vertexColors: true })));
