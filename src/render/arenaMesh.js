// Décor de l'arène en cubes : sol, murs (InstancedMesh) ; lumières : lights.js ; les barils sont dessinés par props.js. Repère : voir view.js.
// Sol et murs : cubes de CUBE_ARENE = 4 unités (≈ 2 cubes de personnage, nombre entier par case) ;
// en cubes de 1,8 il en faudrait des millions. Barils : cubes de VOXEL_U.
import * as THREE from 'three';
import { VOXEL_U, voxelGroup, materiauVoxel } from './voxel.js';

export const WALL_H = 60;
export const CUBE_ARENE = 4;

// Bruit entier → 0..1, stable d'un lancement à l'autre.
const bruit = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };

// Sol : une texture où chaque cube est un carré de PX pixels, avec sa teinte ; dalles d'une case
// séparées par un joint d'un cube, plus sombre.
function textureSol(map) {
  const PX = 4, par = map.tile / CUBE_ARENE, cv = document.createElement('canvas');
  cv.width = map.cols * par * PX; cv.height = map.rows * par * PX;
  const c = cv.getContext('2d');
  for (let y = 0; y < map.rows * par; y++) for (let x = 0; x < map.cols * par; x++) {
    const dx = Math.floor(x / par), dy = Math.floor(y / par), joint = x % par === 0 || y % par === 0;
    let f = .93 + .14 * bruit(x, y) + .08 * (bruit(dx + 500, dy + 90) - .5);
    if (joint) f *= .84;
    c.fillStyle = `rgb(${Math.round(74 * f)},${Math.round(79 * f)},${Math.round(85 * f)})`;
    c.fillRect(x * PX, y * PX, PX, PX);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Un bloc de mur (une case) : trois assises de parpaings, joints creusés d'un cube sur les quatre
// côtés et décalés d'une assise à l'autre, couronnement plus clair. Centré en X/Z, base à y = 0.
function geometrieMur(T) {
  const k = CUBE_ARENE, m = T / k, H = WALL_H / k, boites = [];
  const b = (x, y, z, w, h, d, couleur) => boites.push({ x: x * k - T / 2, y: y * k, z: z * k - T / 2, w: w * k, h: h * k, d: d * k, couleur });
  const anneau = (y, h, couleur) => { b(0, y, 0, m, h, 1, couleur); b(0, y, m - 1, m, h, 1, couleur); b(0, y, 0, 1, h, m, couleur); b(m - 1, y, 0, 1, h, m, couleur); };
  b(0, 0, 0, m, H, m, '#62666b');
  const assises = [[0, 4, 0, '#7d8186'], [5, 4, m / 2, '#8b8f94'], [10, 4, 0, '#83878c']];
  for (const [y, h, joint, couleur] of assises) {
    anneau(y, h, couleur);
    for (const e of [0, m - 1]) { b(joint, y, e, 1, h, 1, null); b(e, y, joint, 1, h, 1, null); }
    anneau(y + h, 1, null);
  }
  b(0, H - 1, 0, m, 1, m, '#9a9ea3');
  return voxelGroup(boites, k);
}

let baril = null;
// Baril explosif en cubes de VOXEL_U (≈ 25 de diamètre, 30 de haut), base à y = 0. Partagé, jamais libéré.
export function geometrieBaril() {
  if (baril) return baril;
  const u = VOXEL_U, boites = [], H = 17;
  const disque = (y, h, r, couleur) => {
    for (let z = -7; z < 7; z++) {
      const w = Math.round(Math.sqrt(Math.max(0, r * r - (z + .5) ** 2)));
      if (w) boites.push({ x: -w * u, y: y * u, z: z * u, w: 2 * w * u, h: h * u, d: u, couleur });
    }
  };
  disque(0, H, 6, '#c0392b');
  disque(6, 5, 6, '#d9a520');                                    // bandeau d'avertissement
  for (const y of [0, 5, 11, H - 1]) disque(y, 1, 7, '#8f2a20'); // cerclages
  disque(H - 1, 1, 6, null); disque(H - 2, 1, 5.5, '#a33226');   // couvercle en creux
  boites.push({ x: 2 * u, y: (H - 1) * u, z: 0, w: 2 * u, h: u, d: 2 * u, couleur: '#3a3a3a' }); // bonde
  return (baril = voxelGroup(boites));
}

export function buildArenaMesh(map) {
  const g = new THREE.Group();
  g.name = 'arene';
  const T = map.tile, W = map.cols * T, H = map.rows * T;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: textureSol(map), roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, H / 2); floor.receiveShadow = true; floor.name = 'sol';
  g.add(floor);

  // murs et blocs : un InstancedMesh, teinte un peu différente d'une case à l'autre
  const cells = [];
  for (let r = 0; r < map.rows; r++) for (let col = 0; col < map.cols; col++) if (map.grid[r * map.cols + col] === 6) cells.push([col, r]);
  const walls = new THREE.InstancedMesh(geometrieMur(T), materiauVoxel(), cells.length);
  const m = new THREE.Matrix4(), teinte = new THREE.Color();
  cells.forEach(([col, r], i) => {
    m.makeTranslation((col + .5) * T, 0, (r + .5) * T); walls.setMatrixAt(i, m);
    walls.setColorAt(i, teinte.setScalar(.9 + .16 * bruit(col, r)));
  });
  walls.castShadow = walls.receiveShadow = true; walls.name = 'murs';
  g.add(walls);

  return g;
}

// Retire l'arène de la scène et libère sa mémoire vidéo (materiauVoxel est partagé : gardé).
export function libererArene(g) {
  g.removeFromParent();
  for (const m of g.children) {
    m.geometry.dispose();
    if (m.isInstancedMesh) m.dispose(); else { m.material.map.dispose(); m.material.dispose(); }
  }
}
