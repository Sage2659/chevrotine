// Alarmes de voitures (mode roguelite, sim/rogue.js) : un voyant rouge clignote sur le toit de celles qui en ont une ; celles qui
// sonnent lancent des éclairs orange et des ondes au sol, pour que l'on voie d'où vient le bruit qui attire tout le monde.
//   createAlarmes(scene) → { preparer(map), sync(state, dt) } ; preparer : à chaque changement de carte. Aucune vraie lumière.
import * as THREE from 'three';
import { MODELES, poseVoitures } from './cityProps.js';
import { VOXEL_U } from './voxel.js';
import { talent } from '../sim/base.js';

const SONNENT = 8, ONDES = 2, ONDE_MAX = 330;        // alarmes montrées à la fois, ondes par alarme, rayon d'une onde [unités]
const VERS_CAMERA = new THREE.Matrix4().lookAt(new THREE.Vector3(1, Math.SQRT2 * Math.tan(Math.PI / 6), 1), new THREE.Vector3(), new THREE.Vector3(0, 1, 0));   // elle ne tourne jamais

function texHalo() {
  const n = 32, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 15.5, Math.floor(i / n) - 15.5) / 15.5, v = Math.max(0, 1 - r) ** 2 * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function createAlarmes(scene) {
  const g = new THREE.Group(); g.name = 'alarmes'; scene.add(g);
  const lueur = plus => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...plus });
  const lot = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.frustumCulled = false; m.count = 0; m.renderOrder = 2; g.add(m); return m; };
  const halo = new THREE.PlaneGeometry(2, 2).applyMatrix4(VERS_CAMERA), tex = texHalo();
  const halos = lot(halo, lueur({ map: tex }), 200), ondes = lot(new THREE.RingGeometry(.965, 1, 56).rotateX(-Math.PI / 2), lueur({ side: THREE.DoubleSide }), SONNENT * ONDES);
  const _m = new THREE.Matrix4(), _c = new THREE.Color();
  let voyants = [], poses = [], t = 0;
  const poser = (l, x, y, z, k, couleur, f) => { if (l.count >= l.instanceMatrix.count) return; l.setMatrixAt(l.count, _m.makeScale(k, k, k).setPosition(x, y, z)); l.setColorAt(l.count++, _c.set(couleur).multiplyScalar(f)); };
  return {
    preparer(map) {
      poses = map.mode === 'roguelite' ? poseVoitures(map) : [];
      voyants = poses.map((p, n) => ({ n, x: p.x, z: p.y, y: MODELES[p.modele].toit * VOXEL_U + 3 })).filter(v => map.cars[v.n].antivol);
    },
    sync(state, dt) {
      t += dt; halos.count = ondes.count = 0;
      const r = state.rogue; if (r && poses.length) {
        const p = state.player;
        if (talent(state, 'flair')) for (const v of voyants) {
          v.x = poses[v.n].x; v.z = poses[v.n].y;      // port : elle a pu être poussée
          if (r.sonnees.has(v.n) || state.cars[v.n].wreck || Math.abs(v.x - p.x) + Math.abs(v.z - p.y) > 1900 || (t + v.n * .37) % 1.3 > .55) continue;
          poser(halos, v.x, v.y, v.z, 13, '#ff2a1a', 1); poser(halos, v.x, v.y, v.z, 4, '#ffb0a0', 1);
        }
        for (const a of r.alarmes.slice(0, SONNENT)) {
          const q = a.n >= 0 && poses[a.n];
          if (q && t % .7 < .35) for (const s of [-1, 1]) for (const c of [-1, 1]) {
            const ca = Math.cos(q.ang), sa = Math.sin(q.ang), d = s * q.L * .5, e = c * 16; poser(halos, q.x + ca * d - sa * e, 22, q.y + sa * d + ca * e, 34, '#ff9a2a', 1);
          }
          if (a.moteur) continue;
          for (let i = 0; i < ONDES; i++) { const f = (t * .8 + i / ONDES) % 1; poser(ondes, a.x, 2.5, a.y, 30 + f * ONDE_MAX, '#ff6a2a', .6 * (1 - f)); }
        }
      }
      for (const l of [halos, ondes]) { l.visible = l.count > 0; l.instanceMatrix.needsUpdate = l.instanceColor.needsUpdate = true; }
    },
  };
}
