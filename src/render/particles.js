// Particules en cubes alignés sur la grille du jeu : quatre lots instanciés, réservés à la création.
//  - debris : cubes éclairés (éclats, terre, tôle) ; retombent, rebondissent, restent au sol ;
//  - sang : gouttes, cubes éclairés ; finissent à leur premier contact avec le sol, où `tombe` est appelée ;
//  - feu : cubes additifs, jaunes puis orange puis rouges, qui s'éteignent (flammes, étincelles) ;
//  - fumee : cubes translucides qui montent et gonflent.
// Un lot plein réutilise la case de la plus ancienne particule. Aucune allocation après la création.
//   createParticles(scene, { tombe, plein })   pour les gouttes de sang, facultatifs : tombe(x, y, vx, vy, taille, r, v, b), l'une
//   touche le sol ; plein(x, y) : vrai dans un mur, elle s'arrête contre lui et tombe à son pied.
//   emettre(lot, x, h, y, vx, vh, vy, vie, taille, couleur)   couleur : THREE.Color (ignorée par `feu` si null)
import * as THREE from 'three';
import { voxelGroup, materiauVoxel } from './voxel.js';

// par lot : gravité (unités/s²), frottement de l'air (1/s)
const REGLES = { debris: { g: 620, air: 1 }, sang: { g: 620, air: .8 }, feu: { g: 0, air: 2.5 }, fumee: { g: 0, air: 1.6 } };

// Couleur d'une flamme selon l'âge (k : 1 = neuve, 0 = éteinte), écrite en linéaire dans `a` à l'indice i.
export function couleurFeu(k, a, i) {
  const f = Math.min(1, k * 1.6);
  a[i] = f; a[i + 1] = f * (.08 + .5 * k * k); a[i + 2] = f * .08 * k * k * k;
}

export function createParticles(scene, { tombe = null, plein = null } = {}) {
  const cube = voxelGroup([{ x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, couleur: '#ffffff' }], 1).translate(-.5, -.5, -.5);
  const matFeu = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const matFumee = new THREE.MeshLambertMaterial({ transparent: true, opacity: .42, depthWrite: false });
  const lots = {};
  function lot(nom, max, mat, ordre) {
    const m = new THREE.InstancedMesh(cube, mat, max);
    m.name = 'particules:' + nom; m.frustumCulled = false; m.renderOrder = ordre; m.count = 0;
    m.instanceMatrix.array.fill(0);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
    // px, ph, py, vx, vh, vy, vie, durée, taille, r, v, b
    lots[nom] = { m, max, d: new Float32Array(max * 12), suivant: 0, haut: 0, regle: REGLES[nom], genre: nom };
  }
  lot('debris', 500, materiauVoxel(), 0);
  lot('sang', 420, materiauVoxel(), 0);
  lot('fumee', 260, matFumee, 2);
  lot('feu', 900, matFeu, 3);

  function avancer(L, dt) {
    if (!L.haut) { L.m.count = 0; return; }
    const { d, regle, genre } = L, M = L.m.instanceMatrix.array, C = L.m.instanceColor.array, air = Math.exp(-regle.air * dt);
    let n = 0, dernier = 0;
    for (let i = 0; i < L.haut; i++) {
      const o = i * 12;
      if (d[o + 6] <= 0) continue;
      d[o + 6] -= dt;
      if (d[o + 6] <= 0) continue;
      dernier = i + 1;
      d[o + 3] *= air; d[o + 5] *= air; d[o + 4] = regle.g ? d[o + 4] - regle.g * dt : d[o + 4] * air;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      const k = d[o + 6] / d[o + 7];
      let s = d[o + 8], h = s;
      if (genre === 'sang') {
        if (plein && plein(d[o], d[o + 2])) { d[o] -= d[o + 3] * dt; d[o + 2] -= d[o + 5] * dt; d[o + 3] = d[o + 5] = 0; }
        if (d[o + 1] < h / 2) {
          d[o + 6] = 0; if (tombe) tombe(d[o], d[o + 2], d[o + 3], d[o + 5], s, d[o + 9], d[o + 10], d[o + 11]);
          continue;
        }
      } else if (genre === 'debris') {
        if (k < .25) h = s *= k * 4;
        if (d[o + 1] < h / 2) {                      // au sol : petit rebond, puis arrêt
          d[o + 1] = h / 2; d[o + 4] = d[o + 4] < -90 ? -d[o + 4] * .3 : 0; d[o + 3] *= .5; d[o + 5] *= .5;
        }
      } else if (genre === 'feu') s = h = s * (.35 + .65 * Math.min(1, k * 1.5));
      else s = h = s * (1.5 - .8 * k) * Math.min(1, k * 3);
      const q = n * 16, c = n * 3;
      M[q] = s; M[q + 5] = h; M[q + 10] = s; M[q + 12] = d[o]; M[q + 13] = d[o + 1]; M[q + 14] = d[o + 2]; M[q + 15] = 1;
      if (genre === 'feu' && d[o + 9] < 0) couleurFeu(k, C, c);
      else { const e = genre === 'feu' ? k : 1; C[c] = d[o + 9] * e; C[c + 1] = d[o + 10] * e; C[c + 2] = d[o + 11] * e; }
      n++;
    }
    L.haut = dernier; if (!dernier) L.suivant = 0;
    L.m.count = n;
    if (n) { L.m.instanceMatrix.needsUpdate = true; L.m.instanceColor.needsUpdate = true; }
  }

  return {
    emettre(nom, x, h, y, vx, vh, vy, vie, taille, couleur) {
      const L = lots[nom], d = L.d, o = L.suivant * 12;
      L.suivant = (L.suivant + 1) % L.max; L.haut = Math.max(L.haut, o / 12 + 1);
      d[o] = x; d[o + 1] = h; d[o + 2] = y; d[o + 3] = vx; d[o + 4] = vh; d[o + 5] = vy; d[o + 6] = d[o + 7] = vie; d[o + 8] = taille;
      if (couleur) { d[o + 9] = couleur.r; d[o + 10] = couleur.g; d[o + 11] = couleur.b; } else d[o + 9] = -1;
    },
    update(dt) { avancer(lots.debris, dt); avancer(lots.sang, dt); avancer(lots.fumee, dt); avancer(lots.feu, dt); },
    reset() { for (const n in lots) { const L = lots[n]; L.d.fill(0); L.suivant = L.haut = 0; L.m.count = 0; } },
    count(nom) { return lots[nom].m.count; },
  };
}
