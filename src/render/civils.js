// Les civils morts qu'on fouille : de vrais personnages du créateur (look.js), donc à la taille et dans les cubes du héros, chacun avec sa coupe, sa
// barbe, sa tenue et sa peau, figés dans l'une des cinq poses (POSES), avec la flaque et ce qu'ils avaient sur eux.
//   modelesCivils(pack) : à appeler une fois les modèles chargés ; sans eux, il n'y a que la flaque et les affaires.
//   corpsCivil(n) → THREE.Group, posé au sol, tête vers +Z ; n : numéro (VARIANTES cadavres), 'voisin' ou 'prisonnier'. Géométries gardées en
//     mémoire et partagées (ne pas les libérer).
//   lookCivil(n) → son look ; poseCivil(n) → le nom de sa pose.
import * as THREE from 'three';
import { afficherVoxels, materiauVoxel, materiauVoxelPerce, voxelGroup, VOXEL_U as U } from './voxel.js';
import { alea } from './decor.js';
import { createCharacter } from './characters.js';
import { LOOK_OPTS, preparerLook } from './look.js';
import { tourneur } from './studio.js';
import { bakePose } from './corpses.js';

export const VARIANTES = 30;
const SANG = '#5c1512', SANG_2 = '#7a1e18', SANG_3 = '#430e0d', VALISES = ['#6a3f2a', '#2f4a5a', '#5a5f3a', '#7a2f35'], LINGE = ['#4f6b7a', '#8a4038', '#5f6b45', '#b0a183', '#3b4256', '#7a5f86', '#a86e36', '#c7c2b4'];
const HABITS = ['civilBleu', 'civilRouge', 'civilBeige', 'civilGris', 'civilViolet', 'civilMoutarde', 'civilNoir', 'heroCivil'], UNIFORMES = ['survie', 'medecin', 'police', 'pompier', 'tactique', 'soldat'];
const ORDRE = ['ventre', 'cote', 'assis', 'dos', 'drap'];

// Rotations [os, axe, degrés] dans le repère du personnage (x : sa gauche, y : haut, z : devant), depuis la pose en T, puis celles du corps entier.
const DOS = [['x', -90], ['y', 180]], PLAT = [['x', 90]];
const paire = (os, axe, d) => [[os + '_l', axe, d], [os + '_r', axe, axe === 'x' ? d : -d]];
export const POSES = {
  // à plat ventre, un bras tendu devant lui, une jambe repliée
  ventre: { corps: PLAT, os: [['upperarm_l', 'z', 66], ['lowerarm_l', 'z', 12], ['upperarm_r', 'z', 48], ['lowerarm_r', 'z', -58], ['thigh_l', 'z', 7], ['thigh_r', 'z', -34], ['calf_r', 'z', 58], ...paire('foot', 'x', 55), ['neck_01', 'y', 25], ['Head', 'y', 40]] },
  // recroquevillé sur le côté, les bras contre lui
  cote: { corps: [['x', 90], ['z', 90]], os: [['spine_01', 'x', 14], ['spine_02', 'x', 14], ['spine_03', 'x', 12], ['neck_01', 'x', 14], ['Head', 'x', 12], ...paire('upperarm', 'z', -76), ['upperarm_l', 'x', -20], ['upperarm_r', 'x', -48], ['lowerarm_l', 'x', -104], ['lowerarm_r', 'x', -84], ['thigh_l', 'x', -104], ['thigh_r', 'x', -78], ['calf_l', 'x', 112], ['calf_r', 'x', 96], ...paire('foot', 'x', 30)] },
  // assis, affaissé contre sa valise, une main sur le ventre
  assis: { corps: [['x', -14]], os: [['spine_01', 'x', 10], ['spine_02', 'x', 14], ['spine_03', 'x', 12], ['neck_01', 'x', 18], ['Head', 'x', 18], ['Head', 'z', 14], ...paire('upperarm', 'z', -72), ['upperarm_l', 'x', 6], ['lowerarm_l', 'x', -14], ['upperarm_r', 'x', -22], ['lowerarm_r', 'x', -58], ['lowerarm_r', 'y', 48], ['thigh_l', 'x', -80], ['thigh_l', 'y', 14], ['calf_l', 'x', 4], ['thigh_r', 'x', -112], ['thigh_r', 'y', -10], ['calf_r', 'x', 78], ['foot_l', 'x', 12]] },
  // sur le dos, un bras en croix, l'autre sur la blessure
  dos: { corps: DOS, os: [['upperarm_l', 'z', -18], ['lowerarm_l', 'z', 26], ['upperarm_r', 'z', 58], ['upperarm_r', 'x', -14], ['lowerarm_r', 'z', 72], ['lowerarm_r', 'x', -16], ['thigh_l', 'z', 12], ['thigh_r', 'z', -26], ['calf_r', 'z', 44], ['foot_l', 'y', 30], ['foot_r', 'y', -30], ...paire('foot', 'x', 28), ['neck_01', 'y', -14], ['Head', 'y', -28]] },
  // allongé droit, sous le drap
  drap: { corps: DOS, os: [...paire('upperarm', 'z', -78), ['upperarm_r', 'z', -26], ...paire('thigh', 'z', 2), ['foot_l', 'y', 22], ['foot_r', 'y', -26], ...paire('foot', 'x', 22)] },
};

const FIXES = {
  voisin: { pose: 'ventre', n: 3, look: { hair: 'court', hairColor: '#9d9d9d', beard: 'trois', outfit: 'civil', habits: 'civilRobe', skin: '#f1c27d' } },   // en robe de chambre, ses clés devant lui
  prisonnier: { pose: 'dos', n: 8, look: { hair: 'court', hairColor: '#3b2412', beard: 'trois', outfit: 'civil', habits: 'civilMoutarde', skin: '#e0ac69' } },   // elements/tripledeckers.js
};
const numero = n => (FIXES[n] ? n : ((n % VARIANTES) + VARIANTES) % VARIANTES);
export const poseCivil = n => (FIXES[n] ? FIXES[n].pose : ORDRE[numero(n) % ORDRE.length]);
export function lookCivil(n) {
  if (FIXES[n]) return FIXES[n].look;
  const k = numero(n), look = {}; LOOK_OPTS.forEach(([cle, , v], i) => { look[cle] = v[Math.floor(alea(k, i, 7) * (cle === 'hairColor' ? v.length - 1 : v.length))][0]; });   // cheveux bleus : le joueur seul
  look.outfit = k % 4 === 1 ? UNIFORMES[Math.floor(k / 4) % UNIFORMES.length] : 'civil'; if (look.outfit === 'civil') look.habits = HABITS[(k * 3) % HABITS.length];
  return look;
}

let pack = null;
const cache = new Map(), _c = new THREE.Color(), _v = new THREE.Vector3();
export function modelesCivils(lp) { if (pack === lp) return; pack = lp; cache.clear(); }

// ---------- le corps ----------
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }, RAD = Math.PI / 180;
// → { geometry, points } : le corps posé au sol, centré ; points : où sont tombés les os utiles.
function corps(look, nom) {
  const ch = createCharacter(pack, 'hero', 'look'), l = preparerLook(pack, look), o = ch.object3D;
  try {
    afficherVoxels(ch, l.geometry); ch.lacher();
    const { os, tourner } = tourneur(ch); for (const [b, axe, d] of POSES[nom].os) tourner(os[b], axe, d * RAD);
    const q = new THREE.Quaternion(); for (const [axe, d] of POSES[nom].corps) o.quaternion.premultiply(q.setFromAxisAngle(AXES[axe], d * RAD));
    const m = bakePose(o), geometry = m.geometry; m.updateMatrix(); geometry.applyMatrix4(m.matrix); geometry.clearGroups(); geometry.computeBoundingBox();
    const b = geometry.boundingBox, dx = -(b.min.x + b.max.x) / 2, dz = nom === 'assis' ? 0 : -(b.min.z + b.max.z) / 2, dy = -b.min.y; geometry.translate(dx, dy, dz); geometry.computeBoundingSphere();
    const points = {}; for (const k of ['Head', 'spine_02', 'pelvis', 'hand_l', 'hand_r', 'foot_l']) points[k] = os[k].getWorldPosition(new THREE.Vector3()).add(_v.set(dx, dy, dz)).toArray();
    return { geometry, points };
  } finally { ch.dispose(); l.liberer(); }
}
// Le sang sur lui : les cubes à moins de r de la blessure.
function blesser({ attributes: { position: P, color: C } }, [x, y, z], r, n) {
  for (let i = 0; i < P.count; i += 4) {             // une face : quatre sommets
    let a = 0, b = 0, c = 0; for (let k = i; k < i + 4; k++) { a += P.getX(k) / 4; b += P.getY(k) / 4; c += P.getZ(k) / 4; }
    const u = Math.floor(a / U), v = Math.floor(b / U), w = Math.floor(c / U), d = Math.hypot(a - x, b - y, c - z) / (r * (.75 + .5 * alea(u + v, w, n))); if (d > 1) continue;
    _c.set(d < .45 ? SANG_3 : alea(u, w + v, n) < .5 ? SANG_2 : SANG); for (let k = i; k < i + 4; k++) C.setXYZ(k, _c.r, _c.g, _c.b);
  }
}

// ---------- autour de lui, en cubes de la même taille ----------
const cubes = l => voxelGroup(l.map(([x, y, z, w, h, d, couleur]) => ({ x: x * U, y: y * U, z: z * U, w: w * U, h: h * U, d: d * U, couleur })));
function flaque(n, cx, cz, r) {
  const l = [];
  for (let z = -r - 3; z <= r + 3; z++) for (let x = -r - 3; x <= r + 3; x++) {
    const a = Math.atan2(z, x), d = Math.hypot(x, z * 1.15) / (r * (.72 + .22 * Math.sin(a * 3 + n) + .16 * Math.sin(a * 5 + n * 2.3)));
    if (d < 1 || (d < 1.35 && alea(x, z, n) < .13)) l.push([cx + x, 0, cz + z, 1, 1, 1, d < .55 ? SANG_3 : alea(x, z, n + 5) < .3 ? SANG_2 : SANG]);
  }
  return l;
}
function valiseOuverte(x, z, c, n) {                 // vidée par quelqu'un d'autre
  const l = [[x, 0, z, 11, 3, 8, c], [x + 1, 1, z + 1, 9, 2, 6, null], [x + 1, 1, z + 1, 9, 1, 6, '#b9a98a'], [x, 2, z - 7, 11, 1, 7, c], [x + 1, 2, z - 6, 9, 1, 5, '#a8987a']];
  for (let i = 0; i < 5; i++) l.push([x + Math.floor(alea(n, i, 1) * 14) - 2, i % 2 ? 2 : 0, z + Math.floor(alea(n, i, 2) * 15) - 6, 3 + i % 3, 1, 3 + i % 2, LINGE[(n + i * 3) % LINGE.length]]);
  return l;
}
// Le drap épouse le corps qu'il couvre, des pieds (qui dépassent) à la tête, et retombe au sol sur les côtés.
function drap(geometry, n) {
  const P = geometry.attributes.position, h = new Map(), cle = (x, z) => x * 1000 + z, l = [], c = ['#c9c4b4', '#aeb7b4', '#c4b9a4'][n % 3], { min, max } = geometry.boundingBox;
  for (let i = 0; i < P.count; i++) { const k = cle(Math.floor(P.getX(i) / U), Math.floor(P.getZ(i) / U)); h.set(k, Math.max(h.get(k) || 0, P.getY(i) / U)); }
  const z0 = Math.floor(min.z / U) + 6, z1 = Math.ceil(max.z / U) + 1, large = 9;
  for (let z = z0; z <= z1; z++) for (let x = -large - 2; x < large + 2; x++) {
    if (Math.abs(x + .5) > large + .8 * Math.sin(z * .55 + n) || (z === z1 && alea(x, n) < .4)) continue;
    let haut = 0, somme = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const v = h.get(cle(x + i, z + j)) || 0; haut = Math.max(haut, v); somme += v / 9; }
    const y = Math.max(1, Math.ceil(Math.max(h.get(cle(x, z)) || 0, haut * .4 + somme * .6)) + (somme > .2 ? 1 : 0)), t = Math.hypot(x - 1, z - 5) < 3.8 + 1.3 * Math.sin(Math.atan2(z - 5, x - 1) * 4 + n);
    l.push([x, 0, z, 1, y, 1, t ? (alea(x, z) < .5 ? SANG_2 : SANG) : (x * 3 + z + n) % 7 === 0 ? '#9a9588' : c]);
  }
  return l;
}

function construire(cle) {
  const pose = poseCivil(cle), n = FIXES[cle] ? FIXES[cle].n : cle, c = pack ? corps(lookCivil(cle), pose) : null, p = c ? c.points : { Head: [0, 6, 24], spine_02: [0, 6, 8], hand_l: [-8, 2, 36] };
  const u = v => Math.round(v / U), pris = (l, k) => l[Math.floor(alea(n, k, 7) * l.length)], [sx, sy, sz] = p.spine_02, l = [];
  let sang = flaque(n, u(sx) + 2, u(sz) - 1, 9);
  if (pose === 'ventre' && c) blesser(c.geometry, [sx, sy + 6, sz], 5.5, n);
  else if (pose === 'dos' && c) blesser(c.geometry, [sx, sy + 6, sz - 3], 5.5, n);
  else if (pose === 'cote') { if (c) blesser(c.geometry, [sx + 3, sy + 7, sz - 4], 5.5, n); if (alea(n, 8) < .6) l.push(...valiseOuverte(-24, 2, pris(VALISES, 9), n)); }
  else if (pose === 'assis') {
    if (c) blesser(c.geometry, [sx, sy - 2, sz + 6], 5.5, n); sang = flaque(n, 0, 4, 9);
    const v = pris(VALISES, 9), z = c ? Math.floor(c.geometry.boundingBox.min.z / U) - 3 : -8; l.push([-8, 0, z, 16, 12, 4, v], [-8, 3, z, 16, 1, 4, '#2f2620'], [-8, 8, z, 16, 1, 4, '#2f2620'], [-3, 12, z + 1, 6, 2, 1, '#2f2620'], [-13, 0, 5, 2, 2, 2, '#c9c3b0'], [-14, 0, 9, 2, 1, 3, '#24282c']);
  } else if (pose === 'drap') {                      // une bougie, des fleurs
    if (c) l.push(...drap(c.geometry, n)); sang = flaque(n, 5, 5, 8);
    l.push([-14, 0, 14, 2, 3, 2, '#d8cda8'], [-14, 3, 14, 1, 1, 1, '#2a211a'], [-15, 0, 6, 1, 1, 5, '#4f6b3a'], [-14, 0, 7, 1, 1, 5, '#4f6b3a'], [-16, 0, 10, 2, 2, 2, '#a83a4a'], [-14, 0, 11, 2, 1, 2, '#c9b04a']);
  }
  if (cle === 'voisin') { const x = u(p.hand_l[0]) - 1, z = u(p.hand_l[2]) + 7; l.push([x, 0, z, 4, 1, 1, '#e6b84a'], [x - 2, 0, z - 1, 3, 1, 3, '#c9962f'], [x - 1, 0, z, 1, 1, 1, null]); }   // les clés, hors de portée de sa main
  return { corps: c && c.geometry, affaires: l.length ? cubes(l) : null, sang: cubes(sang) };
}

export function corpsCivil(n) {
  const cle = numero(n); if (!cache.has(cle)) cache.set(cle, construire(cle));
  const { corps, affaires, sang } = cache.get(cle), g = new THREE.Group(), s = new THREE.Mesh(sang, materiauVoxelPerce()); s.receiveShadow = true; s.scale.y = .28; g.add(s);
  for (const [geo, mat, nom] of [[corps, materiauVoxel(), 'corps'], [affaires, materiauVoxelPerce(), 'affaires']]) if (geo) { const m = new THREE.Mesh(geo, mat); m.name = nom; m.castShadow = m.receiveShadow = true; g.add(m); }
  return g;
}
