// Décor du mode duel (sim/scierie.js), en cubes : murs de béton, panneaux de contreplaqué qui s'effritent, piles de grumes et de planches, sacs de sciure,
// la grande scie au milieu, un établi des armes par camp, un sol de sciure.
// createScierieMesh(scene, map, view) → { update(x, y, z0, ennemis, dt, voitures, autre), dispose() }, comme la ville (cityMesh.js) ; autre : l'adversaire.
// Un panneau est un maillage à lui, refait quand il a pris un coup (parois.js : version) : les cubes touchés manquent ; à 0, il tombe en éclats.
// Tout s'efface devant un héros caché (occlusion.js).
import * as THREE from 'three';
import { voxelGroup, materiauVoxelPerce } from './voxel.js';
import { buildWeaponModel } from './weaponModels.js';
import { eclairerArene } from './lights.js';
import { createDebris } from './debris.js';
import { fermerTrou, placerTrou } from './occlusion.js';
import { isWall } from '../sim/arena.js';

const T = 40, HAUT = 60, K = 4, BORD = 700, HB = 56, HP = 52;   // cube des murs, sol au-delà de l'enceinte, hauteurs du béton et des panneaux
const VERS_CAM = Math.sqrt(1.5);                    // au sol, en x et en y, par unité de hauteur vers la caméra
const PLI = ['#c9a063', '#bd9356', '#d2ab70', '#c49a5c'], TASSEAU = '#7d5a30', BETON = ['#8f9296', '#878a8e', '#999ca0'], BETON_B = '#6f7276', ECORCE = ['#5f4530', '#6c5038', '#553d2a'], COUPE = '#c8a06a', PLANCHE = ['#c08f50', '#b38346', '#cc9c5e'], TOILE = ['#b7a27a', '#a8936b'], ACIER = '#8d949c', ROUILLE = '#8a4f33', NOIR = '#25272b';
const CAMPS = ['#3f7fae', '#b3503c'];
const bruit = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };
const au = (l, x, y) => l[Math.floor(bruit(x, y) * l.length)];

// ---------- ce qui ne bouge pas : { x, y (hauteur), z, w, h, d, couleur }, coin minimum, unités du monde ----------
function beton(l, q) {
  for (const [x0, y0, x1, y1] of q.rects) {
    for (let x = x0; x < x1; x += 20) for (let y = y0; y < y1; y += 20) for (let h = 0; h < HB; h += 20) l.push({ x, y: h, z: y, w: Math.min(20, x1 - x), h: Math.min(20, HB - h), d: Math.min(20, y1 - y), couleur: au(BETON, x + h, y + h * 3) });
    l.push({ x: x0, y: 0, z: y0, w: x1 - x0, h: 4, d: y1 - y0, couleur: BETON_B }, { x: x0, y: HB, z: y0, w: x1 - x0, h: 4, d: y1 - y0, couleur: '#a7aaad' });
  }
}
function enceinte(l, map) {
  const L = map.cols * T, H = map.rows * T, h = 28, bord = (x, z, w, d) => { for (let i = 0; i < Math.max(w, d); i += T) for (let y = 0; y < h; y += 8) l.push({ x: x + (w > d ? i : 0), y, z: z + (w > d ? 0 : i), w: w > d ? T : w, h: 8, d: w > d ? d : T, couleur: au(PLANCHE, i + y * 7, x + z) }); };
  bord(0, 24, L, 16); bord(0, H - T, L, 16); bord(24, 0, 16, H); bord(L - T, 0, 16, H);
  for (let i = 0; i <= map.cols; i += 4) for (const z of [20, H - T]) l.push({ x: Math.min(L - 8, i * T), y: 0, z, w: 8, h: h + 8, d: 20, couleur: TASSEAU });
  for (let i = 0; i <= map.rows; i += 4) for (const x of [20, L - T]) l.push({ x, y: 0, z: Math.min(H - 8, i * T), w: 20, h: h + 8, d: 8, couleur: TASSEAU });
}
function grumes(l, x, y) {                           // une pile de troncs couchés, bouts vers l'est
  for (let k = 0; k < 4; k++) for (let i = 0; i < (k % 2 ? 2 : 3); i++) { const z = y + 2 + i * 12 + (k % 2 ? 6 : 0), h = k * 12; l.push({ x, y: h, z, w: T, h: 12, d: 12, couleur: au(ECORCE, x + k, z) }, { x, y: h + 4, z, w: T, h: 4, d: 12, couleur: au(ECORCE, z, x + k) }); for (const e of [x, x + T - 4]) l.push({ x: e, y: h + 4, z: z + 4, w: 4, h: 4, d: 4, couleur: COUPE }); }
}
function planches(l, x, y) { for (let h = 0; h < 24; h += 4) if (h % 12 === 8) for (const e of [4, 28]) l.push({ x: x + e, y: h, z: y + 4, w: 4, h: 4, d: 32, couleur: TASSEAU }); else for (let i = 0; i < 4; i++) l.push({ x: x + 2, y: h, z: y + 4 + i * 8, w: 36, h: 4, d: 8, couleur: au(PLANCHE, x + h, y + i * 3) }); }
function sacs(l, x, y) { for (let k = 0; k < 3; k++) for (let i = 0; i < 2; i++) l.push({ x: x + (k % 2 ? 4 : 0), y: k * 8, z: y + 2 + i * 18, w: 34, h: 8, d: 16, couleur: TOILE[(k + i) % 2] }); }
function scie(l, x, y) {                             // un banc d'acier rouillé, large de deux cases, et sa lame dressée
  l.push({ x: x + 4, y: 0, z: y + 6, w: 72, h: 18, d: 28, couleur: ROUILLE }, { x, y: 18, z: y + 2, w: 80, h: 4, d: 36, couleur: ACIER }, { x: x + 8, y: 4, z: y + 4, w: 16, h: 10, d: 4, couleur: NOIR });
  for (const [a, h, w] of [[24, 22, 32], [28, 26, 24], [32, 30, 16]]) l.push({ x: x + a, y: h, z: y + 18, w, h: 4, d: 4, couleur: '#c3c9cf' });
}
function etabli(l, x, y, camp) { l.push({ x: x + 4, y: 0, z: y, w: 4, h: 20, d: 4, couleur: TASSEAU }, { x: x + 32, y: 0, z: y, w: 4, h: 20, d: 4, couleur: TASSEAU }, { x: x + 2, y: 20, z: y, w: 36, h: 4, d: T, couleur: '#8f6d42' }, { x: x + 2, y: 20, z: y, w: 4, h: 4, d: T, couleur: CAMPS[camp] }, { x: x + 34, y: 20, z: y, w: 4, h: 4, d: T, couleur: CAMPS[camp] }); }

// ---------- un panneau ----------
// Ses cubes, un par un seulement là où il est abîmé. trous : { u, h, r } ; f : part de ses points qui lui reste.
function cubesPanneau(q) {
  const l = [], f = q.pv / q.max, trous = q.impacts.map((i, n) => ({ x: i.x, y: i.y, h: 26 + 24 * bruit(i.x + n, i.y), r: 4.5 * i.force }));
  for (const [x0, y0, x1, y1] of q.rects) {
    const long = x1 - x0 >= y1 - y0, n = Math.round((long ? x1 - x0 : y1 - y0) / K);
    for (let i = 0; i < n; i++) {
      const u = (long ? x0 : y0) + i * K, montant = i === 0 || i === n - 1; let debut = -1;
      const troue = h => !montant && h > 3 && (trous.some(t => Math.hypot((long ? t.x : t.y) - u - 2, t.h - h - 2) < t.r) || f < .75 && bruit(u * 1.7 + h, h * 3.1 + q.k) > .35 + f);
      for (let h = 0; h <= HP; h += K) {
        const plein = h < HP && !troue(h);
        if (plein && debut < 0) debut = h;
        if (!plein && debut >= 0) { const c = montant ? TASSEAU : PLI[(Math.floor(i / 5) + (q.k % 3)) % 4]; l.push(long ? { x: u, y: debut, z: y0, w: K, h: h - debut, d: y1 - y0, couleur: c } : { x: x0, y: debut, z: u, w: x1 - x0, h: h - debut, d: K, couleur: c }); debut = -1; }
      }
    }
    l.push({ x: x0, y: 0, z: y0, w: x1 - x0, h: K, d: y1 - y0, couleur: TASSEAU });
    if (f > .5) l.push({ x: x0, y: HP - K, z: y0, w: x1 - x0, h: K, d: y1 - y0, couleur: TASSEAU });
  }
  return l;
}

// ---------- sol : sciure, traces de roues, marques des deux camps ----------
function textureSol(map) {
  const u = 1.5, cv = document.createElement('canvas'); cv.width = map.cols * T * u; cv.height = map.rows * T * u; const c = cv.getContext('2d'), W = map.cols * T, H = map.rows * T;
  for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) {
    const t = bruit(Math.floor(x / 36), Math.floor(y / 28) + 5), f = .86 + .16 * bruit(x, y) + .1 * t, s = t > .6 ? [178, 146, 98] : [142, 118, 84];
    c.fillStyle = `rgb(${s.map(v => Math.round(v * f)).join()})`; c.fillRect(x * u, y * u, 4 * u + 1, 4 * u + 1);
  }
  const bande = (x, y, w, h, coul) => { c.fillStyle = coul; c.fillRect(x * u, y * u, w * u, h * u); };
  for (const y of [1.6, 2.2, 19.2, 19.8]) for (let x = T; x < W - T; x += 12) bande(x, y * T, 8, 6, 'rgba(70,52,34,.28)');
  bande(2 * T, 6.6 * T, 2 * T, 6.8 * T, CAMPS[0] + '40'); bande(W - 4 * T, 8.6 * T, 2 * T, 6.8 * T, CAMPS[1] + '40');
  const texte = (s, x, y, h, coul) => { c.font = `800 ${h * u}px Rubik, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = coul; c.fillText(s, x * u, y * u); };
  texte('LA SCIERIE', W / 2, 5.6 * T, 30, 'rgba(250,238,205,.55)'); texte('AFFÛTAGE', 12.6 * T, 6 * T, 13, 'rgba(250,238,205,.5)'); texte('SÉCHOIR', 24 * T, 6 * T, 13, 'rgba(250,238,205,.5)'); texte('COUPE', W / 2, 16.4 * T, 22, 'rgba(250,238,205,.4)');
  for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(48,34,20,${.06 + .1 * bruit(i, 3)})`; c.fillRect(bruit(i, 1) * W * u, bruit(i, 2) * H * u, (6 + 18 * bruit(i, 4)) * u, (4 + 8 * bruit(i, 5)) * u); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.magFilter = THREE.NearestFilter;
  return tex;
}

export function createScierieMesh(scene, map, view) {
  const g = new THREE.Group(), L = map.cols * T, H = map.rows * T, mat = materiauVoxelPerce(), geos = []; g.name = 'scierie';
  const objet = (l, nom) => {                         // chaque objet part de son coin : la grille de cubes reste petite
    const x0 = Math.min(...l.map(b => b.x)), z0 = Math.min(...l.map(b => b.z)), q = voxelGroup(l.map(b => ({ ...b, x: b.x - x0, z: b.z - z0 })), 2), m = new THREE.Mesh(q, mat);
    m.name = nom; m.position.set(x0, 0, z0); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const fixe = (l, nom) => geos.push(objet(l, nom).geometry);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(L, H), new THREE.MeshLambertMaterial({ map: textureSol(map) })); sol.name = 'sol'; sol.rotation.x = -Math.PI / 2; sol.position.set(L / 2, 0, H / 2); sol.receiveShadow = true;
  const autour = new THREE.Mesh(new THREE.PlaneGeometry(L + 2 * BORD, H + 2 * BORD), new THREE.MeshLambertMaterial({ color: '#4d5138' })); autour.name = 'autour'; autour.rotation.x = -Math.PI / 2; autour.position.set(L / 2, -1, H / 2); autour.receiveShadow = true;
  g.add(sol, autour);
  { const l = []; enceinte(l, map); for (const b of l) b.lot = `${Math.floor(b.x / 320)}:${Math.floor(b.z / 320)}`; for (const n of new Set(l.map(b => b.lot))) fixe(l.filter(b => b.lot === n), 'enceinte'); }
  for (let k = 0; k < map.grid.length; k++) {
    const t = map.grid[k], c = k % map.cols, r = (k - c) / map.cols, x = c * T, y = r * T, l = [];
    if (t === 1) beton(l, map.parois.get(k)); else if (t === 21) grumes(l, x, y); else if (t === 16) sacs(l, x, y);
    else if (map.etablis.has(k)) etabli(l, x, y, c < map.cols / 2 ? 0 : 1);
    else if (t === 15 && (r === 10 || r === 11) && (c === 15 || c === 16)) { if (c === 15) scie(l, x, y); }
    else if (t === 15) planches(l, x, y);
    if (l.length) fixe(l, 'mur');
  }
  for (const s of map.stands) {                       // les armes, couchées sur l'établi
    const o = buildWeaponModel(s.id), b = new THREE.Group(); o.rotation.set(0, 0, Math.PI / 2); b.add(o); b.scale.setScalar(1.25); b.name = 'stand:' + s.id;
    const x = s.x + (s.camp ? T : -T), q = new THREE.Box3().setFromObject(b), m = q.getCenter(new THREE.Vector3()); b.position.set(x - m.x, 24.5 - q.min.y, s.y - m.z); b.traverse(n => { if (n.isMesh) { n.material = mat; n.castShadow = true; } }); g.add(b);
  }
  scene.add(g);
  const lumieres = eclairerArene(scene, map, view.quality), debris = createDebris(scene, { nom: 'copeaux', max: 700 });

  // ---------- panneaux ----------
  const panneaux = new Map(); let partie = null;      // case → { m, version, q }
  const oter = p => { g.remove(p.m); p.m.geometry.dispose(); };
  function suivrePanneaux() {
    if (partie !== map.parois) { partie = map.parois; for (const p of panneaux.values()) oter(p); panneaux.clear(); debris.reset(); for (const q of partie.values()) if (q.pv !== Infinity) panneaux.set(q.k, { q, version: q.version, m: objet(cubesPanneau(q), 'panneau') }); }
    for (const [k, p] of panneaux) {
      const { q } = p;
      if (!partie.has(k)) {                           // il a cédé : ses planches volent
        const i = q.impacts[q.impacts.length - 1] || { x: (k % map.cols + .5) * T, y: (Math.floor(k / map.cols) + .5) * T };
        debris.jeter(q.rects.flatMap(([a, b, c, d]) => [0, 1, 2].map(h => [a, h * 16, b, c - a, 14, d - b, PLI[h]])), { x: i.x, y: i.y, force: 1.2, max: 26 }); oter(p); panneaux.delete(k);
      } else if (p.version !== q.version) {
        const i = q.impacts[q.impacts.length - 1]; if (i) debris.jeter([[i.x - 2, 34, i.y - 2, 4, 3, 5, PLI[0]], [i.x - 2, 40, i.y - 2, 5, 3, 3, PLI[2]]], { x: i.x, y: i.y, force: .8, max: 2 });
        oter(p); p.m = objet(cubesPanneau(q), 'panneau'); p.version = q.version;
      }
    }
  }
  suivrePanneaux();

  // Un mur est-il entre ce héros et la caméra ? Le trou ne s'ouvre qu'alors.
  const cache = (x, y) => { for (let h = 6; h < HAUT; h += 4) { const X = x + h * VERS_CAM, Y = y + h * VERS_CAM; if (X >= L - T || Y >= H - T) return false; if (isWall(map, X, Y)) return true; } return false; };
  const trou = [0, 0], percer = (n, p, dt) => {
    trou[n] += ((p && cache(p.x, p.y) ? 1 : 0) - trou[n]) * Math.min(1, dt * 9);
    if (p) placerTrou(p.x, p.y, 0, trou[n] < .03 ? Infinity : view.camera.zoom / trou[n], n); else if (n) placerTrou(0, 0, 0, Infinity, 1);
  };
  return {
    update(x, y, z0 = 0, ennemis = null, dt = 1 / 60, voitures = null, autre = null) { suivrePanneaux(); debris.sync(dt); percer(0, { x, y }, dt); percer(1, autre, dt); },
    dispose() {
      scene.remove(g); for (const p of panneaux.values()) p.m.geometry.dispose(); for (const q of geos) q.dispose(); debris.reset();
      for (const o of scene.children.filter(o => o.name === 'copeaux')) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); o.dispose(); }
      for (const m of [sol, autour]) { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
      lumieres.dispose(); fermerTrou();
    },
  };
}
