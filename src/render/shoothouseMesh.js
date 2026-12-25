// Décor du mode duel (sim/shoothouse.js), en cubes : panneaux de contreplaqué, conteneurs, caisses, sacs de sable, grillage, mur des armes, sol peint.
// createShoothouseMesh(scene, map, view) → { update(x, y, z0, ennemis, dt, voitures, autre), dispose() }, comme la ville (cityMesh.js) ; autre : l'adversaire.
// Les cases de même sorte sont réunies en rectangles : un maillage par rectangle, une géométrie par taille. Tout s'efface devant un héros caché (occlusion.js).
import * as THREE from 'three';
import { voxelGroup, materiauVoxelPerce } from './voxel.js';
import { buildWeaponModel } from './weaponModels.js';
import { eclairerArene } from './lights.js';
import { fermerTrou, placerTrou } from './occlusion.js';

const T = 40, HAUT = 60, K = 4, M = T / K, N = HAUT / K, BORD = 700;   // cube des murs, cubes par case et en hauteur, sol au-delà de l'enceinte
const VERS_CAM = Math.sqrt(1.5);                    // au sol, en x et en y, par unité de hauteur vers la caméra
const PLI = '#c79d63', PLI_B = '#b98d54', CADRE = '#80592f', CADRE_B = '#9a6f3e', BETON = '#8b8f94', BETON_B = '#777b80', NOIR = '#24262a', JAUNE = '#e8b62c', SABLE = '#b7a27a', SABLE_B = '#9f8b66';
const TEINTES = [['#a8472f', '#8f3a26'], ['#2f6580', '#27566d'], ['#4f7350', '#426144']];   // conteneurs
const bruit = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };

// Chaque dessin : (w, d) cases → { boites, k }, coin bas à l'origine, en cubes de k unités.
const boite = l => (x, y, z, w, h, d, couleur) => l.push({ x, y, z, w, h, d, couleur });
function panneau(w, d, armes = false) {
  const l = [], b = boite(l), W = w * M, D = d * M, corps = armes ? '#8b929b' : PLI;
  b(0, 0, 0, W, N, D, corps);
  if (!armes) for (let i = 1; i < w * 2; i += 2) b(i * M / 2 + (i % 4 ? 0 : 1), 1, 0, M / 2, N - 2, D, PLI_B);        // des feuilles un peu plus sombres
  for (let i = 0; i <= w; i += 2) { const x = Math.min(W - 1, i * M); b(x, 0, 0, 1, N, D, CADRE); }                  // montants
  for (let i = 0; i <= d; i += 2) { const z = Math.min(D - 1, i * M); b(0, 0, z, W, N, 1, null); b(0, 0, z, W, N, 1, corps); b(0, 0, z, 1, N, 1, CADRE); b(W - 1, 0, z, 1, N, 1, CADRE); }
  b(0, 0, 0, W, 1, D, CADRE); b(0, N - 1, 0, W, 1, D, CADRE_B);
  if (W > 4 && D > 4) b(2, N - 1, 2, W - 4, 1, D - 4, '#5c4227');                                                   // creux entre les deux feuilles
  if (armes) {
    b(0, N - 2, D - 1, W, 1, 1, JAUNE); b(0, 1, D - 1, W, 1, 1, CADRE);
    for (let x = 2; x < W; x += 2) for (let y = 3; y < N - 2; y += 2) b(x, y, D - 1, 1, 1, 1, '#727881');          // panneau perforé
    for (let i = 1; i < w; i++) b(i * M, 2, D - 1, 1, N - 4, 1, '#666c75');
  } else for (let i = 0; i < W * D / 40; i++) { const x = Math.floor(bruit(i, W) * W), y = 4 + Math.floor(bruit(i + 9, D) * (N - 7)); b(x, y, D - 1, 1, 1, 1, '#4a3520'); }   // impacts
  return { l, k: K };
}
function enceinte(w, d) {                            // glissières de béton, bande jaune et noire
  const l = [], b = boite(l), W = w * M, D = d * M, H = 7;
  b(0, 0, 0, W, H, D, BETON); b(0, 0, 0, W, 2, D, BETON_B);
  for (let i = 0; i <= Math.max(w, d); i += 3) { if (w > d) b(Math.min(W - 1, i * M), 0, 0, 1, H, D, BETON_B); else b(0, 0, Math.min(D - 1, i * M), W, H, 1, BETON_B); }
  if (w > d) for (let x = 0; x < W; x += 4) b(x, H - 1, 0, 2, 1, D, x % 8 ? NOIR : JAUNE); else for (let z = 0; z < D; z += 4) b(0, H - 1, z, W, 1, 2, z % 8 ? NOIR : JAUNE);
  return { l, k: K };
}
function conteneur(w, d, v) {
  const l = [], b = boite(l), W = w * M, D = d * M, [a, s] = TEINTES[v % 3], H = N;
  b(0, 0, 0, W, H, D, s);
  for (let x = 0; x < W; x += 2) { b(x, 1, 0, 1, H - 2, D, a); b(x + 1, 2, 0, 1, H - 4, 1, null); b(x + 1, 2, D - 1, 1, H - 4, 1, null); }   // tôle ondulée
  for (const x of [0, W - 1]) { b(x, 0, 0, 1, H, D, s); for (const z of [2, Math.floor(D / 2) - 1, Math.floor(D / 2) + 1, D - 3]) b(x, 1, z, 1, H - 2, 1, '#b9bec4'); }   // portes et leurs barres
  b(0, 0, 0, W, 1, D, s); b(0, H - 1, 0, W, 1, D, a); for (let x = 1; x < W; x += 3) b(x, H - 1, 1, 1, 1, D - 2, s);
  for (const x of [0, W - 1]) for (const z of [0, D - 1]) b(x, 0, z, 1, H, 1, '#3a3d42');
  return { l, k: K };
}
function caisses(w, d) {
  const l = [], b = boite(l), m = T / 2, H = 14;
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
    const x = i * m, z = j * m, h = H - ((i + j) % 2 ? 3 : 0);
    b(x + 1, 0, z + 1, m - 2, h, m - 2, '#a5793f'); for (let y = 3; y < h; y += 4) b(x + 1, y, z + 1, m - 2, 1, m - 2, '#7f5a2b');
    for (const e of [1, m - 3]) for (const f of [1, m - 3]) b(x + e, 0, z + f, 2, h, 2, CADRE);
    b(x + 1, h - 1, z + 1, m - 2, 1, m - 2, '#b98a4c'); for (const e of [1, m - 3]) { b(x + e, h - 1, z + 1, 2, 1, m - 2, CADRE); b(x + 1, h - 1, z + e, m - 2, 1, 2, CADRE); }
    b(x + 7, 5, z + m - 2, 6, 3, 1, '#3b2a16');
  }
  return { l, k: 2 };
}
function sacs(w, d) {
  const l = [], b = boite(l), W = w * T / 2, D = d * T / 2, long = W >= D ? W : D;
  for (let y = 0; y < 4; y++) for (let s = -(y % 2) * 5; s < long; s += 10) {
    const a = Math.max(0, s), n = Math.min(long, s + 9) - a; if (n < 2) continue;
    const c = (y + Math.round(s / 5)) % 2 ? SABLE : SABLE_B, r = y > 2 ? 4 : 3 - Math.floor(y / 2);
    if (W >= D) { b(a, y * 3, r, n, 3, D - 2 * r, c); b(a, y * 3 + 2, r, 1, 1, D - 2 * r, SABLE_B); } else { b(r, y * 3, a, W - 2 * r, 3, n, c); b(r, y * 3 + 2, a, W - 2 * r, 1, 1, SABLE_B); }
  }
  return { l, k: 2 };
}
function grillage(w, d) {
  const l = [], b = boite(l), W = w * T / 2, D = d * T / 2, H = 26, z = Math.floor(D / 2);
  for (let x = 0; x <= W; x += 20) b(Math.min(W - 2, x), 0, z - 1, 2, H + 1, 2, '#6d747c');
  for (let x = 3; x < W; x += 4) b(x, 2, z, 1, H - 2, 1, '#8d959d'); for (let y = 4; y < H; y += 5) b(0, y, z, W, 1, 1, '#8d959d');
  b(0, H - 1, z - 1, W, 1, 2, '#6d747c'); b(0, 0, z - 3, W, 2, 6, BETON_B);
  return { l, k: 2 };
}
const DESSINS = { 6: enceinte, 15: caisses, 16: sacs, 17: grillage, 18: panneau, 21: conteneur };

// Rectangles de cases de même sorte : d'abord vers l'est, puis vers le sud.
function rectangles(map) {
  const { grid, cols, rows, murArmes: A } = map, pris = new Uint8Array(cols * rows), l = [];
  const sorte = (c, r) => (r === A.r && c >= A.c0 && c <= A.c1 ? -1 : grid[r * cols + c]);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const t = sorte(c, r); if (!t || pris[r * cols + c]) continue;
    const meme = (x, y) => x < cols && y < rows && !pris[y * cols + x] && sorte(x, y) === t;
    let w = 1, d = 1; while (meme(c + w, r)) w++;
    for (; meme(c, r + d); d++) { let i = 0; while (i < w && meme(c + i, r + d)) i++; if (i < w) break; }
    for (let y = r; y < r + d; y++) for (let x = c; x < c + w; x++) pris[y * cols + x] = 1;
    l.push({ t, c, r, w, d });
  }
  return l;
}

// Le sol : terre battue et gravier, dalle de contreplaqué dans le bureau, marques peintes.
function textureSol(map) {
  const PX = 2, U = 4, cols = map.cols * M, rows = map.rows * M, cv = document.createElement('canvas'); cv.width = cols * PX * 2; cv.height = rows * PX * 2;
  const c = cv.getContext('2d'), e = PX * 2, u = e / U;   // e : pixels par cube ; u : pixels par unité
  const dedans = (x, y) => x >= 11 * M && x < (map.cols - 11) * M && y >= 8 * M && y < 18 * M;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const b = bruit(x, y), t = bruit(Math.floor(x / 7) + 31, Math.floor(y / 7) + 7), o = dedans(x, y);
    let f = .9 + .16 * b + .1 * t; if (o && (x % 20 === 0 || y % 10 === 0)) f *= .8;
    const [r, g, l] = o ? [139, 112, 76] : b > .93 ? [120, 116, 106] : [116, 104, 84];
    c.fillStyle = `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(l * f)})`; c.fillRect(x * e, y * e, e, e);
  }
  // peinture au pochoir, usée ; les textes suivent l'axe droite-gauche de l'écran le mieux possible : posés à plat, lus depuis le sud
  const texte = (s, x, y, h, couleur, a = 0) => { c.save(); c.translate(x * u, y * u); c.rotate(a); c.font = `800 ${h * u}px Rubik, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = couleur; c.fillText(s, 0, 0); c.restore(); };
  const W = map.cols * T, bande = (x, y, w, h, coul) => { c.fillStyle = coul; c.fillRect(x * u, y * u, w * u, h * u); };
  for (const [x, coul] of [[1 * T, 'rgba(60,130,190,.30)'], [W - 3 * T, 'rgba(200,70,50,.30)']]) bande(x, T, 2 * T, (map.rows - 2) * T, coul);
  for (const [x, coul] of [[3 * T, 'rgba(120,190,240,.55)'], [W - 3 * T - 4, 'rgba(240,120,95,.55)']]) bande(x, T, 4, (map.rows - 2) * T, coul);
  texte('LANE 1', W / 2, 2.6 * T, 34, 'rgba(238,232,215,.5)'); texte('LANE 3', W / 2, 21.6 * T, 34, 'rgba(238,232,215,.5)');
  for (const [i, s] of map.stands.entries()) { c.strokeStyle = 'rgba(240,190,50,.8)'; c.lineWidth = 2.5 * u; c.strokeRect((s.x - 15) * u, (s.y - 16) * u, 30 * u, 30 * u); texte(String(i + 1), s.x, s.y, 17, 'rgba(240,190,50,.8)'); }
  texte('ARMORY', W / 2, 10.95 * T, 26, 'rgba(240,190,50,.7)');
  c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#746854'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(40,32,24,${.05 + .08 * bruit(i, 3)})`; c.fillRect(Math.floor(bruit(i, 1) * cols) * e, Math.floor(bruit(i, 2) * rows) * e, e * (2 + Math.floor(bruit(i, 4) * 5)), e * (1 + Math.floor(bruit(i, 5) * 3))); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

export function createShoothouseMesh(scene, map, view) {
  const g = new THREE.Group(), geos = new Map(), L = map.cols * T, H = map.rows * T, mat = materiauVoxelPerce(); g.name = 'shoothouse';
  const geo = (cle, faire) => { let q = geos.get(cle); if (!q) { const { l, k } = faire(); q = voxelGroup(l.map(b => ({ x: b.x * k, y: b.y * k, z: b.z * k, w: b.w * k, h: b.h * k, d: b.d * k, couleur: b.couleur })), k); geos.set(cle, q); } return q; };
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(L, H), new THREE.MeshLambertMaterial({ map: textureSol(map) })); sol.name = 'sol'; sol.rotation.x = -Math.PI / 2; sol.position.set(L / 2, 0, H / 2); sol.receiveShadow = true;
  const autour = new THREE.Mesh(new THREE.PlaneGeometry(L + 2 * BORD, H + 2 * BORD), new THREE.MeshLambertMaterial({ color: '#4d5138' })); autour.name = 'autour'; autour.rotation.x = -Math.PI / 2; autour.position.set(L / 2, -1, H / 2); autour.receiveShadow = true;
  g.add(sol, autour);
  let nc = 0;
  for (const q of rectangles(map)) {
    const v = q.t === 21 ? nc++ : 0, dessin = q.t < 0 ? () => panneau(q.w, q.d, true) : () => DESSINS[q.t](q.w, q.d, v);
    const m = new THREE.Mesh(geo(`${q.t}:${q.w}:${q.d}:${v % 3}`, dessin), mat); m.name = 'mur'; m.position.set(q.c * T, 0, q.r * T); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  // les armes accrochées, une haute, une basse
  const A = map.murArmes, devant = (A.r + 1) * T + 2;
  map.stands.forEach((s, i) => {
    const o = buildWeaponModel(s.id), k = 1.5; o.rotation.y = Math.PI / 2; o.scale.setScalar(k); o.name = 'stand:' + s.id;
    const milieu = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); o.position.set(s.x - milieu.x, (i % 2 ? 24 : 42) - milieu.y, devant);
    o.traverse(m => { if (m.isMesh) m.material = mat; }); g.add(o);
  });
  scene.add(g);
  const lumieres = eclairerArene(scene, map, view.quality);

  // Un mur est-il entre ce héros et la caméra ? Le trou ne s'ouvre qu'alors.
  const cache = (x, y) => {
    for (let h = 8; h < HAUT; h += 6) { const c = Math.floor((x + h * VERS_CAM) / T), r = Math.floor((y + h * VERS_CAM) / T); if (c >= map.cols || r >= map.rows) return false; const t = map.grid[r * map.cols + c]; if (t === 18 || t === 21) return true; }
    return false;
  };
  const trou = [0, 0], percer = (n, p, dt) => {
    trou[n] += ((p && cache(p.x, p.y) ? 1 : 0) - trou[n]) * Math.min(1, dt * 9);
    if (p) placerTrou(p.x, p.y, 0, trou[n] < .03 ? Infinity : view.camera.zoom / trou[n], n); else if (n) placerTrou(0, 0, 0, Infinity, 1);
  };
  return {
    update(x, y, z0 = 0, ennemis = null, dt = 1 / 60, voitures = null, autre = null) { percer(0, { x, y }, dt); percer(1, autre, dt); },
    dispose() {
      scene.remove(g); for (const q of geos.values()) q.dispose();
      for (const m of [sol, autour]) { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
      lumieres.dispose(); fermerTrou();
    },
  };
}
