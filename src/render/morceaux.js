// Le morceau de carte en cours (sim/morceaux.js) vu par le joueur : ce qui le ferme, sa sortie, le pick-up blindé du dernier, et les panneaux
// des noms de rues (sur leur poteau, au bord du trottoir).
//   createMorceaux(scene) → { preparer(map), sync(state, dt) } ; preparer : à chaque morceau. Aucune vraie lumière.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { alea, detruire, ecrire, maillage, semer } from './decor.js';
import { percer } from './occlusion.js';
import { VOXEL_U, materiauVoxel, voxelGroup } from './voxel.js';

const VERT = '#5fe070', ACIER = '#8d959b', ACIER_2 = '#565d63', BETON = '#a39c8d', BETON_2 = '#857e71', BOIS = ['#8a6a45', '#7a5c39', '#9a7a52'], JAUNE = '#e0b02a', NOIR = '#1b1c1e', ROUILLE = '#7a4526';
const HAUT = 66;                                     // d'un grillage

// Pick-up blindé : tôles rivetées, pare-buffle à pointes, vitres grillagées, pneus énormes, tourelle de sacs de sable dans la benne. Avant : +Z.
let blinde = null;
function pickupBlinde() {
  if (blinde) return blinde;
  const u = VOXEL_U, B = [], b = (x, y, z, w, h, d, couleur) => B.push({ x: x * u, y: y * u, z: z * u, w: w * u, h: h * u, d: d * u, couleur });
  const TOLE = '#4f5a48', TOLE_2 = '#3d4638', PLAQUE = '#7b817f', PLAQUE_2 = '#5d6362', PNEU = '#17181a', VITRE = '#1d2a33', FEU = '#ffe9a8';
  // roues hautes
  for (const x of [-15, 10]) for (const z of [-24, 17]) { b(x, 0, z - 6, 5, 12, 12, PNEU); b(x, 1, z - 7, 5, 10, 14, PNEU); b(x < 0 ? x - .01 : x + 4, 4, z - 2, 1, 4, 4, ACIER); }
  // châssis, capot, cabine, benne
  b(-12, 6, -35, 24, 4, 72, NOIR); b(-13, 9, 14, 26, 11, 20, TOLE); b(-11, 20, 15, 22, 1, 18, TOLE_2); b(-6, 21, 19, 12, 3, 8, PLAQUE_2);
  b(-13, 9, -8, 26, 14, 22, TOLE); b(-12, 23, -8, 24, 9, 19, TOLE); b(-13, 32, -9, 26, 2, 21, TOLE_2);
  b(-10, 24, 11, 20, 6, 1, VITRE); for (const x of [-13, 12]) b(x === 12 ? 12 : -13, 24, -4, 1, 6, 11, VITRE);
  for (let i = -9; i < 10; i += 3) b(i, 24, 12, 1, 7, 1, ACIER); b(-10, 27, 12, 20, 1, 1, ACIER);       // grille du pare-brise
  for (const x of [-14, 13]) { for (let i = -3; i < 7; i += 3) b(x, 24, i, 1, 6, 1, ACIER); b(x, 10, -7, 1, 12, 19, PLAQUE); b(x, 10, 15, 1, 9, 17, PLAQUE_2); b(x, 11, -34, 1, 10, 25, PLAQUE); for (const z of [-32, -24, -16, -5, 3, 9, 17, 28]) { b(x < 0 ? x - 1 : x + 1, 12, z, 1, 1, 1, ACIER); b(x < 0 ? x - 1 : x + 1, 19, z, 1, 1, 1, ACIER); } }
  b(-13, 9, -36, 26, 3, 28, TOLE_2); b(-13, 12, -36, 2, 10, 28, TOLE); b(11, 12, -36, 2, 10, 28, TOLE); b(-13, 12, -37, 26, 10, 2, PLAQUE_2);
  // pare-buffle : lame jaune et noire, pointes
  for (let i = -15; i < 15; i += 5) b(i, 3, 37, 5, 11, 3, (i + 15) / 5 % 2 ? NOIR : JAUNE); for (const y of [15, 19]) b(-14, y, 36, 28, 2, 2, ACIER); for (const x of [-14, -5, 4, 12]) { b(x, 9, 35, 2, 12, 2, ACIER_2); b(x, 6, 40, 2, 2, 3, ACIER); b(x, 6, 43, 1, 1, 3, '#d8dde0'); }
  b(-12, 14, 34, 4, 3, 2, FEU); b(8, 14, 34, 4, 3, 2, FEU); for (let i = -10; i < 9; i += 5) b(i, 34, 6, 4, 3, 2, FEU); b(-11, 33, 5, 22, 1, 2, NOIR);
  // sacs de sable et mitrailleuse
  for (const [x, z, w, d] of [[-10, -34, 20, 5], [-10, -29, 5, 15], [5, -29, 5, 15]]) for (let h = 0; h < 2; h++) b(x + h, 14 + h * 5, z, w - 2 * h, 4.6, d, h ? '#b3a274' : '#9c8e64');
  b(-1, 12, -20, 2, 18, 2, NOIR); b(-2, 29, -24, 4, 4, 12, '#2a2c2f'); b(-.5, 30.5, -12, 1.5, 1.5, 16, '#2a2c2f'); b(-6, 24, -15, 12, 9, 1, PLAQUE_2);
  // coulures de rouille, trait blanc
  for (const [x, y, z, h] of [[-14, 12, 4, 6], [13, 13, -20, 5], [-14, 14, -28, 6], [13, 12, 24, 5]]) b(x, y, z, 1, h, 2, ROUILLE); b(-3, 21, 28, 6, .8, 6, '#d8d3c4');
  return (blinde = voxelGroup(B));
}

// Chevrons peints au sol, vers dehors.
function fleche() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const c = cv.getContext('2d'); c.strokeStyle = '#fff'; c.lineWidth = 13; c.lineJoin = 'miter';
  c.fillStyle = '#fff'; for (let i = 0; i < 2; i++) { const y = i * 64; c.beginPath(); [[32, 4], [60, 34], [42, 34], [42, 54], [22, 54], [22, 34], [4, 34]].forEach(([a, b], n) => c[n ? 'lineTo' : 'moveTo'](a, b + y)); c.fill(); }   // pleines : un simple chevron se lit mal en vue penchée
  const t = new THREE.CanvasTexture(cv); t.wrapT = THREE.RepeatWrapping; return t;
}

// Case de trottoir (à défaut d'herbe) la plus proche du nom peint, d'où le panneau se lit : jamais sur la chaussée.
function placePanneau(map, l) {
  let mieux = null, d0 = Infinity; const g = map.grid, { cols } = map, c0 = Math.floor(l.tx), r0 = Math.floor(l.ty);
  for (let r = r0 - 5; r <= r0 + 5; r++) for (let c = c0 - 5; c <= c0 + 5; c++) {
    const t = g[r * cols + c]; if (t !== 7 && t !== 4) continue;
    const d = Math.hypot(c + .5 - l.tx, r + .5 - l.ty) + (t === 4 ? 3 : 0) + (map.conteneurs || []).some(q => Math.hypot(q.x / T - c - .5, q.y / T - r - .5) < 1.2) * 4 + (map.lamps || []).some(q => Math.abs(q.x / T - c - .5) + Math.abs(q.y / T - r - .5) < 3.4) * 5; if (d < d0) { d0 = d; mieux = [c, r]; }
  }
  return mieux;
}

export function createMorceaux(scene) {
  let g = null, map = null, t = 0, phares = null, chevrons = null, halo = null; const grille = maillage(), tex = fleche(); grille.wrapS = grille.wrapT = THREE.RepeatWrapping;
  function retirer() { if (g) { g.traverse(o => { if (o.material && (o.material.map === grille || o.material.map === tex)) o.material.map = null; if (o.userData.partage) { o.material = new THREE.MeshBasicMaterial(); o.geometry = new THREE.BufferGeometry(); } }); detruire(scene, g); } g = map = phares = chevrons = halo = null; }

  function cloturer(m) {
    const B = [], pos = [], uv = [], index = [], vus = new Set();
    for (const { c, r, dir: [a, b], sorte } of m.clotures) {
      const X = (c + (a > 0 ? 1 : 0)) * T, Z = (r + (b > 0 ? 1 : 0)) * T, cle = `${X},${Z},${a ? 'v' : 'h'}`; if (vus.has(cle)) continue; vus.add(cle);
      const P = (l, y, e, L, h, E, k) => B.push(a ? [X + e, y, Z + l, E, h, L, k] : [X + l, y, Z + e, L, h, E, k]), q = alea(c, r, 71);
      if (sorte === 'route') {                       // blocs de béton rayés, un vieux barbelé par-dessus
        P(1, 0, -9, 46, 8, 18, BETON_2); P(2, 8, -5, 44, 18, 10, BETON); P(2, 17, -5.4, 44, 5, 10.8, q < .5 ? '#c8452f' : JAUNE); for (const l of [12, 32]) P(l, 17.2, -5.6, 7, 4.6, 11.2, '#e6e0d2');
        for (let i = 0; i < 3; i++) P(4 + i * 15, 29 + (i % 2) * 3, -1, 12, 1.6, 2, ACIER_2); P(6, 26, -1.5, 3, 12, 3, ACIER_2); P(39, 26, -1.5, 3, 12, 3, ACIER_2);
      } else if (sorte === 'planches') {             // une porte clouée
        for (let i = 0; i < 4; i++) P(-1, 10 + i * 17 + alea(i, c, r) * 4, -3, 50, 9, 6, BOIS[(i + c) % 3]);
      } else {                                       // grillage : deux poteaux, une lisse, le fil
        P(-2, 0, -2, 4, HAUT + 6, 4, ACIER); P(46, 0, -2, 4, HAUT + 6, 4, ACIER); P(0, HAUT, -1.2, T, 2.4, 2.4, ACIER); P(0, 2, -1, T, 1.6, 2, ACIER_2); P(3, HAUT + 6, -1, 42, 1.4, 2, ACIER_2); if (q < .16) P(14, 26, 1.6, 22, 14, 1, '#c8452f');
        const n = pos.length / 3, h = [[0, 2], [T, 2], [T, HAUT], [0, HAUT]]; for (const [l, y] of h) { pos.push(a ? X : X + l, y, a ? Z + l : Z); uv.push(l / 16, y / 16); } index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    }
    if (B.length) semer(g, B);
    if (pos.length) {
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(index); o.computeVertexNormals();
      const f = new THREE.Mesh(o, percer(new THREE.MeshLambertMaterial({ map: grille, transparent: true, side: THREE.DoubleSide, depthWrite: false }))); f.frustumCulled = false; g.add(f);
    }
  }
  function sortie(m) {
    const q = m.issue, [dx, dy] = q.dir, nx = -dy, ny = dx, l = q.larg * T / 2, B = [], L = [];
    // le milieu de l'ouverture (la case k est au milieu, à une demi-case près)
    const dec = q.larg % 2 ? 0 : -T / 2, X = q.x + Math.abs(nx) * dec, Z = q.y + Math.abs(ny) * dec;
    for (const s of [-1, 1]) {                       // deux balises rayées, un feu vert dessus
      const x = X + nx * s * (l - 5) - dx * 5, z = Z + ny * s * (l - 5) - dy * 5; for (let i = 0; i < 6; i++) B.push([x - 4, i * 13, z - 4, 8, 13, 8, i % 2 ? '#e6e0d2' : '#3f9a4c']); B.push([x - 7, 0, z - 7, 14, 4, 14, NOIR]); L.push([x - 5, 78, z - 5, 10, 9, 10, VERT]);
    }
    semer(g, B); const f = semer(g, L, { ombre: false, lumineux: true }); f.material.transparent = true; phares = f;
    // le panneau : face au sud ou à l'est, les deux côtés que voit la caméra
    const est = Math.abs(dy) > .5 ? false : true, px = X + nx * (l + 4), pz = Z + ny * (l + 4), tr = est; ecrire(g, [['SORTIE', 1]], '#2f7a3d', '#ffffff', tr ? pz : px, 104, tr ? px + 3 : pz + 3, 84, 26, { tr }); semer(g, tr ? [[px - 1, 88, pz - 44, 3, 32, 88, '#e6e0d2'], [px - 2, 0, pz - 2, 4, 90, 4, ACIER_2]] : [[px - 44, 88, pz - 1, 88, 32, 3, '#e6e0d2'], [px - 2, 0, pz - 2, 4, 90, 4, ACIER_2]]);
    chevrons = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: VERT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }));
    chevrons.scale.set(62, 1, 124); chevrons.rotation.y = Math.atan2(-dx, -dy); chevrons.position.set(X - dx * 66, 1.2, Z - dy * 66); chevrons.renderOrder = 1; g.add(chevrons);
    if (q.pickup) {
      const v = new THREE.Mesh(pickupBlinde(), materiauVoxel()); v.userData.partage = true; v.castShadow = v.receiveShadow = true; v.position.set(q.pickup.x, 0, q.pickup.y); v.rotation.y = Math.PI / 2 - q.pickup.ang; g.add(v);
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), k = c.createRadialGradient(32, 32, 8, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,.55)'); k.addColorStop(.7, 'rgba(255,255,255,.22)'); k.addColorStop(.8, 'rgba(255,255,255,.75)'); k.addColorStop(.88, 'rgba(255,255,255,0)'); c.fillStyle = k; c.fillRect(0, 0, 64, 64);
      halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: VERT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.set(q.pickup.x, 1.4, q.pickup.y); halo.renderOrder = 1; g.add(halo); chevrons.visible = false;
    }
  }
  function panneaux(m) {
    const B = [], poses = [], LOIN = 22 * T;          // une rue, un panneau : le même nom ne revient pas à moins de LOIN
    for (const l of m.labels || []) {
      const p = placePanneau(m, l); if (!p) continue; const x = (p[0] + .5) * T, z = (p[1] + .5) * T; if (m.dehors && m.dehors[p[1] * m.cols + p[0]] || poses.some(q => (q.n === l.name ? LOIN : 5 * T) > Math.hypot(q.x - x, q.z - z))) continue; poses.push({ n: l.name, x, z }); const tr = Math.abs(Math.sin(l.ang)) > .7, w = Math.max(64, Math.min(150, l.name.length * 9.5));
      B.push([x - 2, 0, z - 2, 4, 92, 4, ACIER], [x - 5, 0, z - 5, 10, 3, 10, ACIER_2], tr ? [x - 1.5, 92, z - w / 2 - 2, 3, 22, w + 4, '#e6e0d2'] : [x - w / 2 - 2, 92, z - 1.5, w + 4, 22, 3, '#e6e0d2']);
      ecrire(g, [[l.name, 1]], '#1f6a3a', '#f4f1e6', tr ? z : x, 103, (tr ? x : z) + 1.9, w, 18, { tr });
    }
    if (B.length) semer(g, B);
  }
  return {
    preparer(m) {
      retirer(); if (m.mode !== 'roguelite') return; g = new THREE.Group(); g.name = 'morceaux'; scene.add(g); map = m; t = 0;
      panneaux(m); if (m.clotures) cloturer(m); if (m.issue) sortie(m);
    },
    sync(state, dt) {
      if (!g || state.map !== map) return; t += dt; const k = .55 + .45 * Math.sin(t * 5);
      if (phares) phares.material.color.setScalar(.6 + .7 * k);
      if (chevrons) { tex.offset.y = -(t * .9) % 1; chevrons.material.opacity = .55 + .3 * k; }
      if (halo) { halo.scale.setScalar(170 + 16 * k); halo.material.opacity = .45 + .35 * k; }
    },
  };
}
