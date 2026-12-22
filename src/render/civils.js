// Les civils morts qu'on fouille : quatre poses en cubes (à plat ventre, recroquevillé, assis contre sa valise, sous un drap), habillées d'après
// un numéro, avec la flaque et ce qu'ils avaient sur eux.
//   corpsCivil(n, { voisin }) → THREE.Group, posé au sol, tête vers +Z ; géométries gardées en mémoire et partagées (ne pas les libérer).
import * as THREE from 'three';
import { materiauVoxelPerce, voxelGroup, VOXEL_U } from './voxel.js';
import { alea } from './decor.js';

const PEAUX = ['#c9a48a', '#b48a6c', '#8a5f45', '#d3b39c', '#6a4633'], CHEVEUX = ['#2a1d16', '#5a3a22', '#8a6a3c', '#1b1919', '#8d8780', '#7a3a22'];
const HAUTS = ['#4f6b7a', '#8a4038', '#5f6b45', '#b0a183', '#3b4256', '#7a5f86', '#a86e36', '#c7c2b4'], BAS = ['#2f3c55', '#3a3a3f', '#5b4b3a', '#4a5548', '#26303f'], CHAUSSURES = ['#22201f', '#6a4a30', '#d0cbc0', '#7a2f2a'];
const SANG = '#5c1512', SANG_2 = '#7a1e18', SANG_3 = '#430e0d', VALISES = ['#6a3f2a', '#2f4a5a', '#5a5f3a', '#7a2f35'];

const cache = new Map();
const cubes = l => voxelGroup(l.map(([x, y, z, w, h, d, couleur]) => ({ x: x * VOXEL_U, y: y * VOXEL_U, z: z * VOXEL_U, w: w * VOXEL_U, h: h * VOXEL_U, d: d * VOXEL_U, couleur })));

function flaque(n, cx, cz, r) {
  const l = [];
  for (let z = -r - 3; z <= r + 3; z++) for (let x = -r - 3; x <= r + 3; x++) {
    const a = Math.atan2(z, x), d = Math.hypot(x, z * 1.15) / (r * (.72 + .22 * Math.sin(a * 3 + n) + .16 * Math.sin(a * 5 + n * 2.3)));
    if (d < 1 || (d < 1.35 && alea(x, z, n) < .13)) l.push([cx + x, 0, cz + z, 1, 1, 1, d < .55 ? SANG_3 : alea(x, z, n + 5) < .3 ? SANG_2 : SANG]);
  }
  return l;
}
function valiseOuverte(l, x, z, c, n) {              // vidée par quelqu'un d'autre
  l.push([x, 0, z, 13, 4, 9, c], [x + 1, 2, z + 1, 11, 2, 7, null], [x + 1, 1, z + 1, 11, 1, 7, '#b9a98a'], [x, 3, z - 7, 13, 1, 8, c], [x + 1, 3, z - 6, 11, 1, 6, '#a8987a']);
  for (let i = 0; i < 5; i++) { const a = Math.floor(alea(n, i, 1) * 18) - 3, b = Math.floor(alea(n, i, 2) * 20) - 9; l.push([x + a, i % 2 && a > 0 && a < 9 && b > 0 && b < 5 ? 3 : 0, z + b, 4 + i % 3, 1 + i % 2, 3 + i % 2, HAUTS[(n + i * 3) % HAUTS.length]]); }
}

function dessiner(n, voisin) {
  const pris = (l, k) => l[Math.floor(alea(n, k, 7) * l.length)], peau = pris(PEAUX, 1), poil = pris(CHEVEUX, 2), haut = voisin ? '#6b4b8a' : pris(HAUTS, 3), bas = voisin ? '#cfc6b2' : pris(BAS, 4), pied = pris(CHAUSSURES, 5), manche = alea(n, 6) < .5 ? haut : peau, sombre = '#' + new THREE.Color(haut).multiplyScalar(.72).getHexString();
  const l = [], pose = voisin ? 0 : n % 4; let sang;
  if (pose === 0) {                                  // à plat ventre, un bras tendu, une chaussure perdue
    l.push([-5, 0, -17, 4, 4, 17, bas], [-5, 0, -20, 4, 5, 3, pied], [1, 0, -8, 5, 4, 9, bas], [5, 0, -9, 9, 4, 4, bas], [14, 0, -9, 3, 3, 4, peau], [11, 0, -17, 4, 3, 7, pied]);
    l.push([-6, 0, 0, 12, 6, 13, haut], [-7, 1, 8, 14, 4, 5, haut], [-6, 5, 0, 12, 1, 1, sombre], [-1, 6, 1, 2, 1, 10, sombre], [-6, 1, -2, 12, 4, 3, bas], [-6, 4, -1, 12, 1, 1, '#2a211a']);
    l.push([-2, 1, 13, 4, 4, 2, peau], [-4, 0, 14, 8, 7, 8, poil], [3, 0, 15, 2, 5, 5, peau], [4, 2, 16, 1, 1, 1, '#1b1512']);
    l.push([-10, 0, 8, 4, 3, 8, haut], [-10, 0, 16, 3, 3, 6, manche], [-10, 0, 22, 4, 2, 4, peau], [7, 0, -1, 3, 3, 12, manche], [7, 0, -5, 3, 2, 4, peau]);
    l.push([-3, 5, 4, 5, 2, 5, SANG_2], [-2, 6, 5, 2, 1, 2, SANG_3], [2, 5, 8, 2, 1, 2, SANG]);
    if (!voisin && alea(n, 8) < .55) l.push([-5, 6, 2, 10, 5, 9, pris(VALISES, 9)], [-4, 7, 1, 8, 3, 1, '#3a3026'], [-3, 11, 4, 6, 1, 1, '#3a3026']);   // son sac sur le dos
    if (voisin) l.push([-12, 0, 27, 5, 1, 1, '#e6b84a'], [-13, 0, 26, 3, 1, 3, '#c9962f'], [-13, 0, 27, 1, 1, 1, null]);   // les clés, hors de portée de sa main
    sang = flaque(n, 5, 6, 11);
  } else if (pose === 1) {                           // recroquevillé sur le côté
    l.push([-5, 0, 0, 9, 10, 13, haut], [-5, 9, 1, 9, 1, 11, sombre], [-5, 0, -5, 9, 9, 6, bas], [4, 0, -5, 10, 4, 4, bas], [3, 5, -4, 10, 4, 4, bas], [11, 0, -15, 4, 4, 11, bas], [10, 5, -14, 4, 4, 11, bas], [11, 0, -18, 6, 4, 3, pied], [10, 5, -17, 6, 4, 3, pied]);
    l.push([-3, 2, 13, 4, 5, 2, peau], [-3, 0, 14, 7, 7, 8, peau], [-5, 0, 14, 4, 8, 9, poil], [-3, 6, 14, 6, 2, 9, poil], [-3, 0, 21, 6, 7, 2, poil], [4, 3, 17, 1, 1, 1, '#1b1512'], [4, 5, 17, 1, 1, 1, '#1b1512']);
    l.push([3, 1, 7, 9, 3, 3, manche], [11, 1, 7, 4, 3, 3, peau], [2, 7, 5, 4, 3, 7, haut], [5, 7, 3, 4, 3, 4, manche], [6, 4, 2, 4, 3, 4, peau], [3, 3, 2, 2, 4, 4, SANG_2]);
    if (alea(n, 8) < .6) valiseOuverte(l, -24, 3, pris(VALISES, 9), n);
    sang = flaque(n, 7, 3, 12);
  } else if (pose === 2) {                           // assis, affaissé contre sa valise
    const v = pris(VALISES, 9); l.push([-8, 0, -11, 16, 15, 5, v], [-8, 4, -11, 16, 1, 5, '#2f2620'], [-8, 10, -11, 16, 1, 5, '#2f2620'], [-3, 15, -9, 6, 2, 1, '#2f2620']);
    l.push([-5, 1, -5, 11, 4, 7, bas], [-5, 4, -6, 11, 12, 6, haut], [-6, 12, -6, 13, 4, 5, haut], [0, 5, 0, 1, 10, 1, sombre], [-6, 0, 0, 4, 4, 17, bas], [2, 0, 0, 4, 4, 9, bas], [4, 0, 8, 4, 4, 9, bas], [-6, 0, 17, 4, 6, 3, pied], [4, 0, 17, 4, 6, 3, pied]);
    l.push([-2, 15, -4, 4, 2, 4, peau], [-5, 16, -4, 7, 7, 7, peau], [-5, 22, -5, 7, 2, 8, poil], [-5, 16, -5, 7, 7, 2, poil], [-6, 18, -4, 1, 5, 5, poil], [-4, 18, 3, 1, 1, 1, '#1b1512'], [-1, 18, 3, 1, 1, 1, '#1b1512'], [-3, 16, 3, 2, 1, 1, SANG]);
    l.push([-9, 6, -5, 3, 9, 4, haut], [-10, 1, -4, 3, 6, 3, manche], [-11, 0, -2, 4, 2, 4, peau], [7, 8, -4, 3, 7, 4, haut], [5, 6, -1, 4, 3, 5, manche], [1, 6, 1, 4, 3, 3, peau], [-3, 7, 0, 5, 4, 1, SANG_2], [-2, 4, 1, 3, 3, 1, SANG]);
    l.push([-14, 0, 2, 3, 2, 3, '#c9c3b0'], [-15, 0, 6, 2, 1, 4, '#24282c']);
    sang = flaque(n, -1, 4, 11);
  } else {                                           // quelqu'un l'a couvert d'un drap ; une bougie, des fleurs
    const drap = ['#c9c4b4', '#aeb7b4', '#c4b9a4'][n % 3];
    for (let z = -19; z < 22; z++) for (let x = -10; x < 10; x++) {
      const tete = z > 13, large = tete ? 6 : z > 0 ? 9 : 7.5, bosse = tete ? 7 : z > 0 ? 6 : z > -15 ? 4.4 : 6, k = Math.abs(x + .5) / large; if (k > 1.18 + .2 * Math.sin(z * .9 + n)) continue;
      const h = Math.max(1, Math.round(bosse * Math.sqrt(Math.max(0, 1 - k * k)) + .5 * Math.sin(z * .8 + x * .5))), pli = (x * 3 + z + n) % 7 === 0;
      const tache = Math.hypot(x - 1, z - 5) < 4.4 + 1.4 * Math.sin(Math.atan2(z - 5, x - 1) * 4 + n);
      l.push([x, 0, z, 1, h, 1, tache ? (alea(x, z) < .5 ? SANG_2 : SANG) : pli ? '#9a9588' : drap]);
    }
    l.push([-6, 0, -23, 4, 6, 4, pied], [2, 0, -22, 4, 5, 3, peau], [9, 0, 3, 7, 3, 3, manche], [15, 0, 3, 4, 2, 4, peau]);
    l.push([-13, 0, 17, 3, 4, 3, '#d8cda8'], [-12, 4, 18, 1, 1, 1, '#2a211a'], [-14, 0, 9, 1, 1, 6, '#4f6b3a'], [-13, 0, 10, 1, 1, 6, '#4f6b3a'], [-15, 0, 14, 3, 2, 3, '#a83a4a'], [-12, 0, 15, 2, 2, 2, '#c9b04a']);
    sang = flaque(n, 6, 5, 9);
  }
  return [cubes(l), cubes(sang)];
}

export function corpsCivil(n, { voisin = false } = {}) {
  const k = voisin ? 'voisin' : n % 24; if (!cache.has(k)) cache.set(k, dessiner(voisin ? 3 : k, voisin));
  const [corps, sang] = cache.get(k), g = new THREE.Group(), a = new THREE.Mesh(corps, materiauVoxelPerce()), b = new THREE.Mesh(sang, materiauVoxelPerce());
  a.castShadow = a.receiveShadow = b.receiveShadow = true; b.scale.y = .28; g.add(b, a); return g;
}
