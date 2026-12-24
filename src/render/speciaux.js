// Ce qu'on voit des quartiers spéciaux (sim/speciaux.js) et de la tombe de la partie précédente (sim/tombe.js) : l'étal du marchand ambulant, les
// billets du convoi de fonds, la croix et sa lanterne. createSpeciaux(scene) → { preparer(state, pack), sync(state, dt) } ; preparer : à chaque arrivée.
import * as THREE from 'three';
import { alea, detruire, ecrire, semer } from './decor.js';
import { createCharacter } from './characters.js';
import { applyLook } from './look.js';
import { poseCalme } from './studio.js';

const MARCHAND = { hair: 'casquette', hairColor: '#4a5a2a', beard: 'pleine', outfit: 'civil', skin: '#c68642' };
const BOIS = ['#8a6a45', '#7a5c39', '#9a7a52'], NOIR = '#1b1c1e', CORDE = '#c9b48a';

function etal(B, L) {                                // boîtes autour de (0, 0), le milieu de sa case ; la planche devant lui, au sud
  B.push([-22, 0, 8, 4, 22, 4, BOIS[1]], [18, 0, 8, 4, 22, 4, BOIS[1]], [-22, 0, 18, 4, 22, 4, BOIS[1]], [18, 0, 18, 4, 22, 4, BOIS[1]], [-24, 22, 6, 48, 3, 18, BOIS[2]], [-24, 12, 21, 48, 11, 2, '#8e2f2a']);
  B.push([-20, 25, 10, 10, 7, 8, '#e9e4da'], [-16.4, 27, 18, 3, 4, .8, '#d2352b'], [-6, 25, 9, 7, 10, 6, '#5b7a3a'], [3, 25, 10, 5, 8, 5, '#c9a227'], [10, 25, 9, 10, 5, 9, '#6d7178'], [12, 30, 11, 5, 4, 5, '#3f5230']);
  B.push([-24, 0, -22, 16, 24, 14, '#5f6b3f'], [-23, 24, -21, 14, 7, 12, '#4c5733'], [-25, 6, -9, 18, 9, 3, '#3f4a2a'], [10, 0, -22, 13, 15, 13, BOIS[0]], [11, 15, -21, 11, 9, 11, '#6d4526']);   // son sac, ses caisses
  B.push([21, 0, -24, 2.4, 78, 2.4, NOIR], [13, 74, -24, 10, 2, 2.4, NOIR], [12, 60, -25, 5, 3, 5, NOIR], [12, 68, -25, 5, 6, 5, NOIR]); L.push([12.4, 63, -24.6, 4.2, 5, 4.2, '#ffd27a']);
}
function convoi(B, n) {                              // sacs éventrés, billets envolés, cônes
  for (const [x, z, h] of [[2, -26, 13], [14, -24, 11], [40, -10, 12], [-40, 14, 10]]) B.push([x - 7, 0, z - 6, 14, h, 12, '#b9ab8c'], [x - 3, h, z - 3, 6, 4, 6, '#a39576'], [x - 2, 3, z + 6, 4, 6, .8, '#3f6a3a']);
  for (let i = 0; i < 46; i++) { const a = alea(i, n, 3) * 6.28, d = 12 + alea(i, n, 5) * 78, x = Math.cos(a) * d, z = Math.sin(a) * d, r = alea(i, 9, n) < .5; B.push([x, .4 + alea(i, 2) * .8, z, r ? 7 : 3.4, .5, r ? 3.4 : 7, i % 3 ? '#7fa86a' : '#5f8a52']); }
  for (const [x, z] of [[-58, -40], [62, -34], [-54, 44], [58, 46]]) B.push([x - 5, 0, z - 5, 10, 1.6, 10, NOIR], [x - 3.4, 1.6, z - 3.4, 6.8, 6, 6.8, '#e0632a'], [x - 2.4, 7.6, z - 2.4, 4.8, 4, 4.8, '#efe6d8'], [x - 1.6, 11.6, z - 1.6, 3.2, 5, 3.2, '#e0632a']);
}
function croix(B, L) {                               // deux planches clouées sur un tertre, une casquette, une lanterne
  B.push([-20, 0, -12, 40, 3, 26, '#5b4530'], [-16, 3, -9, 32, 3, 20, '#66503a'], [-2.5, 5, -13, 5, 40, 4, BOIS[1]], [-13, 28, -9.5, 26, 5, 2.4, BOIS[0]], [-3.4, 28, -8, 6.8, 5, 1, CORDE]);
  B.push([-4.5, 44, -15, 9, 5, 8, '#8e2f2a'], [-4.5, 44, -7, 9, 1.6, 5, '#7a2622'], [12, 5, 4, 6, 2, 6, NOIR], [12, 12, 4, 6, 2, 6, NOIR]); L.push([12.8, 7, 4.8, 4.4, 5, 4.4, '#ffd27a']);
}
function lueur(g, x, z, taille, couleur) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), q = c.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.7)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(taille, taille).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: couleur, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, 1.4, z); m.renderOrder = 1; g.add(m); return m;
}

export function createSpeciaux(scene) {
  let g = null, pour = null, lui = null, halos = [], t = 0;
  function retirer() { if (lui) { lui.perso.object3D.removeFromParent(); lui.perso.dispose(); } if (g) detruire(scene, g); g = lui = pour = null; halos = []; }
  function planter(x, y, faire, n = 0) {
    const q = new THREE.Group(), B = [], L = []; faire(B, L, n); q.position.set(x, 0, y); g.add(q); semer(q, B); if (L.length) semer(q, L, { ombre: false, lumineux: true }); return q;
  }
  return {
    preparer(state, pack = null) {
      retirer(); const r = state.rogue; if (!r || !(r.decor || r.tombe)) return;
      g = new THREE.Group(); g.name = 'speciaux'; scene.add(g); pour = r; const d = r.decor;
      if (d && d.sorte === 'marchand') {
        const q = planter(d.x, d.y, etal); ecrire(q, [['TRADE', 1]], '#8e2f2a', '#ffe9b0', 0, 17.5, 23.2, 34, 8.6); halos.push(lueur(g, d.x, d.y, 260, '#ffb24a'));
        if (pack) { const perso = createCharacter(pack, 'hero', 'marchand'), o = perso.object3D; applyLook(perso, pack, MARCHAND); lui = { perso, x: d.x, y: d.y - 6, respirer: poseCalme(perso) }; o.position.set(d.x, 0, d.y - 6); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); g.add(o); }
      } else if (d) { planter(d.x, d.y, (B, L, n) => convoi(B, n), Math.round(d.x)); halos.push(lueur(g, d.x, d.y, 220, '#9fe07a')); }
      if (r.tombe) { planter(r.tombe.x, r.tombe.y, croix); halos.push(lueur(g, r.tombe.x, r.tombe.y, 190, '#ffb24a')); }
    },
    sync(state, dt) {
      if (!g || state.rogue !== pour) return; t += dt;
      halos.forEach((h, i) => { h.material.opacity = .34 + .08 * Math.sin(t * 3 + i * 2); });
      if (lui) { const o = lui.perso.object3D, p = state.player; lui.respirer(t); const a = Math.atan2(p.x - lui.x, p.y - lui.y), v = Math.max(-1, Math.min(1, a)); o.rotation.y += (v - o.rotation.y) * Math.min(1, dt * 5); }
    },
  };
}
