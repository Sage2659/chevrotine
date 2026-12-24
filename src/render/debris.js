// Débris des choses qui cassent (sim/casse.js) : les boîtes mêmes de l'objet, coupées en morceaux, volent, retombent à plat et restent par terre.
//   createDebris(scene, { nom, max, forme (géométrie d'un morceau, un cube par défaut), ombre }) → { jeter(boites, { x, y, ux, uy, force, max }), poser(boite, tour), sync(dt), reset(), nombre }
//   boites : [x, y, z, w, h, d, couleur], coin minimum, unités. Au plus MAX morceaux : les plus anciens cèdent leur place.
import * as THREE from 'three';
import { percer } from './occlusion.js';

export const MAX_DEBRIS = 1600; const MORCEAU = 20, G = 900, N = 18;   // px h py, vx vh vy, rx ry rz, wx wy wz, tailles, visées rx rz, au sol
// Un éclat de plâtre ou de pierre : un bloc aux huit coins rentrés chacun à sa façon, à facettes.
export function eclat() {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position, R = [[.5, .8, .55], [.95, .45, .8], [.6, .95, 1], [1, .7, .5], [.85, .5, .95], [.45, .9, .7], [1, .6, .6], [.7, 1, .85]];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = R[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0)]; p.setXYZ(i, x * q[0], y * q[1], z * q[2]); }
  g.computeVertexNormals(); return g;
}
export function createDebris(scene, { nom = 'debris', max: MAX = MAX_DEBRIS, forme = new THREE.BoxGeometry(1, 1, 1), ombre = true } = {}) {
  const mat = new THREE.MeshLambertMaterial(); mat.userData.grain = true; percer(mat);
  const lot = new THREE.InstancedMesh(forme, mat, MAX); lot.name = nom; lot.castShadow = ombre; lot.receiveShadow = true; lot.frustumCulled = false; lot.count = 0; lot.visible = false;
  lot.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3); scene.add(lot);
  const d = new Float32Array(MAX * N), bouge = new Uint8Array(MAX), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  let suivant = 0, total = 0, mobiles = 0; const entre = (a, b) => a + Math.random() * (b - a);
  function placer(i) { const o = i * N; _p.set(d[o], d[o + 1], d[o + 2]); _e.set(d[o + 6], d[o + 7], d[o + 8]); lot.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e), _s.set(d[o + 12], d[o + 13], d[o + 14]))); lot.instanceMatrix.needsUpdate = true; }
  function ajouter(x, h, y, w, k, p, couleur) {
    const i = suivant, o = i * N; suivant = (suivant + 1) % MAX; total = Math.max(total, i + 1); if (bouge[i]) { bouge[i] = 0; mobiles--; }
    d.fill(0, o, o + N); d[o] = x; d[o + 1] = h; d[o + 2] = y; d[o + 12] = w; d[o + 13] = k; d[o + 14] = p;
    if (w < k && w <= p) d[o + 16] = Math.PI / 2; else if (p < k) d[o + 15] = Math.PI / 2;   // il finira sur sa plus grande face
    d[o + 17] = Math.min(w, k, p) / 2 + .3 + (i % 7) * .12; lot.setColorAt(i, _c.set(couleur)); lot.instanceColor.needsUpdate = true; lot.count = total; lot.visible = true; return o;
  }
  return {
    get nombre() { return total; },
    jeter(boites, { x, y, ux = 0, uy = 0, force = 1, max = 24 }) {
      const l = [];
      for (const [a, b, c, w, h, p, k] of boites) {
        const i = Math.max(1, Math.round(w / MORCEAU)), j = Math.max(1, Math.round(h / MORCEAU)), n = Math.max(1, Math.round(p / MORCEAU));
        for (let u = 0; u < i; u++) for (let v = 0; v < j; v++) for (let q = 0; q < n; q++) l.push([a + (u + .5) * w / i, b + (v + .5) * h / j, c + (q + .5) * p / n, w / i, h / j, p / n, k]);
      }
      const part = Math.min(1, max / l.length);
      for (const [a, h, c, w, k, p, couleur] of l) {
        if (Math.random() > part) continue;
        const o = ajouter(a, h, c, w * entre(.8, 1), k * entre(.8, 1), p * entre(.8, 1), couleur), dx = a - x, dy = c - y, m = Math.hypot(dx, dy) || 1, v = entre(20, 90) * force;
        d[o + 3] = ux * v + dx / m * entre(10, 45) * force; d[o + 5] = uy * v + dy / m * entre(10, 45) * force; d[o + 4] = entre(30, 120) * Math.sqrt(force);
        d[o + 9] = entre(-7, 7) * force; d[o + 10] = entre(-6, 6); d[o + 11] = entre(-7, 7) * force; bouge[o / N] = 1; mobiles++;
      }
    },
    poser([x, y, z, w, h, p, couleur], tour = 0) { const o = ajouter(x + w / 2, y + h / 2, z + p / 2, w, h, p, couleur); d[o + 7] = tour; placer(o / N); },
    sync(dt) {
      if (!mobiles || !(dt > 0)) return;
      for (let i = 0; i < total; i++) {
        if (!bouge[i]) continue; const o = i * N, sol = d[o + 17];
        d[o + 4] -= G * dt; for (let e = 0; e < 3; e++) { d[o + e] += d[o + 3 + e] * dt; d[o + 6 + e] += d[o + 9 + e] * dt; }
        if (d[o + 1] <= sol) {
          d[o + 1] = sol; const v = -d[o + 4]; d[o + 4] = v > 90 ? v * .28 : 0; d[o + 3] *= .55; d[o + 5] *= .55; d[o + 9] = d[o + 11] = 0; d[o + 10] *= .4;
          for (const [e, but] of [[6, d[o + 15]], [8, d[o + 16]]]) d[o + e] = but;
          if (!d[o + 4] && Math.hypot(d[o + 3], d[o + 5]) < 9) { bouge[i] = 0; mobiles--; }
        }
        placer(i);
      }
    },
    reset() { suivant = total = mobiles = 0; bouge.fill(0); lot.count = 0; lot.visible = false; },
  };
}
