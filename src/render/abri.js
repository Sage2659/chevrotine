// L'abri (sim/abri.js) vu par le joueur : palissade, établi, comptoir, feu de camp, guirlandes, l'armurier et le marchand.
//   createAbri(scene) → { preparer(map, pack), sync(state, dt) } ; preparer : à chaque changement de carte (derrière l'écran de
//   chargement) : construit le décor si c'est l'abri, le retire sinon ; pack : modèles des personnages (null : personne).
// La caméra regarde du sud-est : palissade haute au nord et à l'ouest, basse au sud et à l'est, pour voir l'intérieur.
// Les flammes et la fumée viennent de fx.js. Deux lumières ponctuelles sans ombre, seulement dans l'abri.
import * as THREE from 'three';
import { voxelGroup, materiauVoxel, VOXEL_U } from './voxel.js';
import { createCharacter } from './characters.js';
import { applyLook } from './look.js';
import { poseCalme } from './studio.js';

const U = VOXEL_U, G = VOXEL_U * 2;                  // cubes des meubles ; de la palissade
// Les deux commerçants, à leur place sur la carte (map.armurier, map.marchand).
const GENS = {
  armurier: { hair: 'rase', hairColor: '#9d9d9d', beard: 'pleine', outfit: 'tactique', skin: '#e0ac69' },
  marchand: { hair: 'casquette', hairColor: '#a5461d', beard: 'moustache', outfit: 'civil', skin: '#f1c27d' },
};
const BOIS = ['#7a5836', '#6b4c2e', '#86633e', '#5d4229', '#735233'], TOLE = ['#7d7f80', '#6a6c6e', '#8a5a44', '#75787a'], SOMBRE = '#3a2b1d';

// Suite de tirages fixe : l'abri est toujours le même.
function tirages(g) { return () => { g = (Math.imul(g, 1664525) + 1013904223) >>> 0; return g / 4294967296; }; }

// Boîtes dans le repère de l'enclos : (0, 0) à son coin nord-ouest, x vers l'est, z vers le sud, en unités.
function palissade(L, H) {
  const b = [], r = tirages(11), un = l => l[Math.floor(r() * l.length)], P = G * 2;
  // côté ouest, haut : planches et tôles debout, traverses
  for (let z = -G * 2; z < H;) { const l = G * (3 + Math.floor(r() * 4)), tole = r() < .35; b.push({ x: -P, y: 0, z, w: G, h: 50 + r() * 16, d: l - (tole ? 0 : .1), couleur: un(tole ? TOLE : BOIS) }); z += l; }
  for (const y of [14, 40]) b.push({ x: -P + G, y, z: 0, w: G, h: G, d: H, couleur: SOMBRE });
  // côtés sud et est, bas : palettes ; le portail devant l'allée, plus clair
  const palettes = (long, poser) => {
    for (let t = 0; t < long; t += 48) {
      const c = un(BOIS), h = 26 + Math.floor(r() * 3) * G;
      for (let y = G; y < h; y += G * 3) poser(t, 48, y, G * 1.6, un([c, c, un(BOIS)]), 0);
      poser(t, G * 2, 0, h, SOMBRE, 1); poser(t + 48 - G, G, 0, h - G, SOMBRE, 1);
    }
  };
  palettes(L, (t, l, y, h, couleur, n) => { const portail = t >= 288 && t < 432; b.push({ x: t, y, z: H + (n ? G : 0), w: l, h, d: G, couleur: portail && !n ? '#a5814f' : couleur }); });
  palettes(H, (t, l, y, h, couleur, n) => b.push({ x: L + (n ? G : 0), y, z: t, w: G, h, d: l, couleur }));
  return b;
}

function station(L) {                                // bandeau rouge, porte et vitrine sur la façade de la station
  const b = [{ x: -24, y: 66, z: 0, w: L + 48, h: 12, d: 6, couleur: '#8e2a24' }, { x: -24, y: 70, z: 6, w: L + 48, h: 3, d: 2, couleur: '#d8cfc0' }];
  b.push({ x: 290, y: 0, z: 0, w: 40, h: 50, d: 3, couleur: '#4b3a2a' }, { x: 294, y: 4, z: 2, w: 32, h: 42, d: 3, couleur: '#6a5138' }, { x: 319, y: 22, z: 4, w: 4, h: 4, d: 3, couleur: '#c9b26a' });
  for (let i = 0; i < 3; i++) b.push({ x: 30 + i * 32, y: 14 + i * 3, z: 0, w: 30, h: 34, d: 4, couleur: BOIS[i] });   // vitrine condamnée
  return b;
}

function meubles() {
  const b = [], boite = (x, y, z, w, h, d, couleur) => b.push({ x, y, z, w, h, d, couleur });
  // établi : plateau, pieds, étau, outils, une batte et un fusil en réparation
  boite(58, 25, 108, 28, 4, 168, '#8a6238'); boite(58, 21, 108, 28, 4, 168, '#5e4327');
  for (const z of [110, 188, 268]) { boite(60, 0, z, 5, 22, 6, SOMBRE); boite(79, 0, z, 5, 22, 6, SOMBRE); }
  boite(62, 6, 116, 20, 3, 152, '#6b4c2e'); boite(63, 9, 122, 16, 10, 22, '#7a2f2a'); boite(63, 9, 236, 16, 9, 26, '#4f5a3c');
  boite(76, 29, 114, 9, 7, 10, '#d2352b'); boite(78, 36, 116, 5, 3, 6, '#9aa0a6');
  boite(68, 29, 140, 4, 4, 44, '#b08a55'); boite(68, 29, 132, 4, 4, 10, '#3a3a3a');
  boite(70, 29, 204, 4, 3, 34, '#4a4d52'); boite(70, 29, 236, 5, 4, 16, '#6d4526');
  boite(62, 29, 256, 10, 6, 14, '#b8402f'); boite(76, 29, 190, 5, 7, 5, '#d8cfc0');
  // panneau d'outils contre la palissade, dans son dos
  boite(-2, 26, 150, 4, 32, 88, '#5a4a36');
  for (const [y, z, h, d, c] of [[32, 158, 18, 4, '#9aa0a6'], [44, 170, 5, 16, '#9aa0a6'], [32, 194, 22, 4, '#b5552f'], [36, 206, 14, 8, '#6d7178'], [32, 222, 20, 4, '#c9a227']]) boite(2, y, z, 2, h, d, c);
  // canapé rouge, tapis, radio sur une caisse, matelas
  boite(150, 0, 8, 84, 13, 34, '#8e2f2a'); boite(150, 13, 8, 84, 17, 10, '#7a2622'); boite(144, 0, 8, 9, 21, 34, '#6e211e'); boite(231, 0, 8, 9, 21, 34, '#6e211e');
  boite(156, 13, 20, 34, 3, 20, '#a43a33'); boite(194, 13, 20, 34, 3, 20, '#a43a33');
  boite(150, 0, 58, 90, 1.8, 56, '#6b2f33'); boite(156, 0, 64, 78, 1.8, 44, '#8a5a3a'); boite(166, 0, 74, 58, 1.8, 24, '#6b2f33');
  // réserve, à l'est : caisses, jerrycans, sacs
  boite(438, 0, 54, 36, 24, 40, '#8a6238'); boite(438, 20, 54, 37, 3, 41, SOMBRE); boite(442, 24, 60, 26, 18, 26, '#a8733c');
  boite(440, 0, 104, 34, 16, 34, '#6b4c2e'); boite(446, 16, 110, 20, 18, 9, '#a33a2c'); boite(446, 16, 123, 20, 18, 9, '#4f6b3a');
  boite(440, 0, 148, 32, 26, 32, '#7a5836'); boite(440, 26, 152, 28, 8, 24, '#b9ab8c'); boite(442, 0, 190, 30, 10, 42, '#9b8d6c'); boite(444, 10, 196, 26, 8, 30, '#a89a78');
  // comptoir du marchand : plateau rouge, « $ » sur la façade, marchandises ; étagère dans son dos, caisses sur le côté
  boite(338, 0, 106, 92, 25, 20, '#7a5836'); boite(334, 25, 102, 100, 4, 28, '#a33a2c'); for (const x of [338, 383, 426]) boite(x, 0, 125, 5, 25, 3, SOMBRE);
  ['.111.', '1.1.1', '1.1..', '.111.', '..1.1', '1.1.1', '.111.'].forEach((l, j) => [...l].forEach((v, i) => { if (v === '1') boite(400 + i * U, 18 - j * U, 126, U, U, U, '#ffd24a'); }));
  boite(342, 29, 108, 16, 9, 11, '#e9e4da'); boite(348.5, 32, 119, 3, 5, 1.8, '#d2352b'); boite(346.5, 33.5, 119, 7, 1.8, 1.8, '#d2352b');
  for (const [x, c] of [[364, '#5b7a3a'], [372, '#b8402f'], [380, '#c9a227']]) boite(x, 29, 112, 6, 8, 6, c); boite(392, 29, 108, 14, 6, 10, '#8e2a24'); boite(410, 29, 114, 5, 6, 5, '#3f5230'); boite(418, 29, 110, 5, 6, 5, '#3f5230');
  boite(354, 0, 2, 76, 58, 4, '#4b3827'); for (const y of [18, 36, 54]) boite(354, y, 2, 76, 3, 14, '#7a5836');
  for (const [x, y, w, h, c] of [[358, 21, 14, 10, '#8a6238'], [376, 21, 8, 9, '#5b7a3a'], [388, 21, 16, 11, '#6d7178'], [410, 21, 14, 8, '#b9ab8c'], [358, 39, 8, 10, '#c9a227'], [370, 39, 14, 9, '#e9e4da'], [390, 39, 10, 11, '#a33a2c'], [406, 39, 18, 9, '#4f6b3a'], [362, 57, 20, 8, '#8a6238'], [392, 57, 26, 7, '#4f5a3c']]) boite(x, y, 4, w, h, 9, c);
  boite(338, 0, 44, 17, 22, 46, '#8a6238'); boite(338, 22, 50, 15, 16, 26, '#6b4c2e');
  // feu : cercle de pierres, bûches
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; boite(264 + Math.cos(a) * 19 - 4, 0, 216 + Math.sin(a) * 19 - 4, 8, 5 + i % 3 * 2, 8, i % 2 ? '#77736c' : '#8d887f'); }
  boite(252, 0, 204, 24, 3, 24, '#2a211b'); boite(249, 3, 212, 30, 5, 6, '#4a3222'); boite(261, 6, 201, 6, 5, 30, '#5a3b26');
  // sièges autour : bûche, caisse renversée, seau
  boite(222, 0, 246, 12, 11, 26, '#6d4d30'); boite(300, 0, 190, 20, 13, 20, '#8a6238'); boite(228, 0, 168, 12, 12, 12, '#5f6b70');
  return b;
}

// Guirlandes : [x0, z0, x1, z1] ; elles pendent entre deux points à 82 unités du sol.
const GUIRLANDES = [[-4, 60, 240, 2], [240, 2, 476, 120], [-4, 300, -4, 60]];
function guirlandes() {
  const fils = [], ampoules = [];
  for (const [x0, z0, x1, z1] of GUIRLANDES) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 6);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = 82 - 60 * t * (1 - t); fils.push([x, y, z]); if (i % 6 === 3) ampoules.push([x, y - 4, z]); }
  }
  return { fils, ampoules };
}

export function createAbri(scene) {
  let g = null, gens = [], feu = null, ampoules = null, t = 0;
  function retirer() {
    if (!g) return;
    scene.remove(g); g.traverse(o => { if (o.userData.aMoi) { o.geometry.dispose(); if (o.material !== materiauVoxel()) o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); });
    for (const q of gens) q.perso.dispose();
    g = feu = ampoules = null; gens = [];
  }
  function construire(map, pack) {
    const T = map.tile, [c0, r0, c1, r1] = map.enclos, X = c0 * T, Z = r0 * T, L = (c1 - c0) * T, H = (r1 - r0) * T;
    g = new THREE.Group(); g.name = 'abri'; scene.add(g);
    const objet = (boites, taille) => { const m = new THREE.Mesh(voxelGroup(boites, taille), materiauVoxel()); m.position.set(X, 0, Z); m.castShadow = m.receiveShadow = true; m.userData.aMoi = true; g.add(m); };
    objet(palissade(L, H), G); objet(station(L), U); objet(meubles(), U);
    // guirlandes
    const { fils, ampoules: pts } = guirlandes(), semer = (l, cote, mat) => {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(cote, cote, cote), mat, l.length), _m = new THREE.Matrix4();
      l.forEach(([x, y, z], i) => m.setMatrixAt(i, _m.makeTranslation(X + x, y, Z + z))); m.userData.aMoi = true; m.frustumCulled = false; g.add(m); return m;
    };
    semer(fils, 1.6, new THREE.MeshBasicMaterial({ color: '#171412' })); ampoules = semer(pts, 4.4, new THREE.MeshBasicMaterial({ color: '#ffc566' }));
    // lumières : le feu, qui tremble ; l'établi
    feu = new THREE.PointLight(0xff8a3c, 3, 520, 0); feu.position.set(map.feu.x, 46, map.feu.y); g.add(feu);
    const lampe = new THREE.PointLight(0xffc27a, 1.5, 300, 0); lampe.position.set(X + 78, 74, Z + 190); g.add(lampe);
    if (pack) for (const role in GENS) {
      const place = map[role], perso = createCharacter(pack, 'hero', role), o = perso.object3D; applyLook(perso, pack, GENS[role]);
      gens.push({ perso, place, respirer: poseCalme(perso) });
      o.position.set(place.x, 0, place.y); o.rotation.y = Math.PI / 2 - place.ang; o.traverse(m => { if (m.isMesh) m.castShadow = true; }); g.add(o);
    }
  }
  return {
    preparer(map, pack = null) { retirer(); if (map.abri) construire(map, pack); },
    sync(state, dt) {
      if (!g || !state.rogue || !state.rogue.abri) return;
      t += dt;
      feu.intensity = 3 + Math.sin(t * 11) * .22 + Math.sin(t * 17.3 + 1) * .18 + Math.sin(t * 5.1) * .2;
      // ils se tournent un peu vers le héros quand il s'approche
      const p = state.player;
      gens.forEach(({ perso: { object3D: o }, place: m, respirer }, i) => {
        respirer(t + i * 1.7);
        const dx = p.x - m.x, dy = p.y - m.y, e = Math.atan2(dy, dx) - m.ang, ecart = Math.atan2(Math.sin(e), Math.cos(e));
        const vise = Math.hypot(dx, dy) < 260 ? Math.max(-.8, Math.min(.8, ecart)) : 0;
        o.rotation.y += (Math.PI / 2 - m.ang - vise - o.rotation.y) * Math.min(1, dt * 5);
      });
    },
  };
}
