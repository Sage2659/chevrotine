// Les éléments propres à chaque carte (sim/elements.js) vus par le joueur : leurs modèles, et ce qu'ils laissent (essence, glace, filets, fumée,
// lumière, courant). Un fichier de modèles par carte : elements/*.js.
//   createElements(scene) → { preparer (state) à chaque partie, sync (state, dt) }. Lit state.elements et state.flaques, n'y touche jamais.
import * as THREE from 'three';
import { chezQui } from '../sim/interieurs.js';
import { creerKit } from './elements/outils.js';
import { suburbs } from './elements/suburbs.js';
import { stripmall } from './elements/stripmall.js';
import { tripledeckers } from './elements/tripledeckers.js';
import { downtown } from './elements/downtown.js';
import { port } from './elements/port.js';
import { lieux } from './elements/lieux.js';
import { alea, maillage } from './decor.js';

const MODELES = { ...suburbs, ...stripmall, ...tripledeckers, ...downtown, ...port, ...lieux };
const PRES = 1500, FLAQUES = 96, BOUFFEES = 220, PAR_NUAGE = 54, ECLAIRS = 48;
const GLISSANT = { essence: ['#1a1420', .72], glace: ['#cfeaf5', .6] };

export function createElements(scene) {
  const racine = new THREE.Group(), sol = new THREE.Group(); racine.name = 'elements'; sol.name = 'elements:sol'; const hote = new THREE.Group(); hote.name = 'elements:hote'; hote.add(racine, sol); scene.add(hote);
  const kit = creerKit(racine, scene), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  let liste = null, objets = [], t = 0;

  // ---------- ce qui couvre le sol ----------
  const rond = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * 6.283, r = 27 + Math.sin(a * 3) * 2.4 + Math.sin(a * 5 + 1) * 2; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.fill(); return new THREE.CanvasTexture(cv); };
  const tex = rond(), plan = new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), nappes = {};
  for (const [sorte, [couleur, opacite]] of Object.entries(GLISSANT)) { const m = nappes[sorte] = new THREE.InstancedMesh(plan, new THREE.MeshLambertMaterial({ map: tex, color: couleur, transparent: true, opacity: opacite, depthWrite: false }), FLAQUES); m.count = 0; m.visible = false; m.frustumCulled = false; m.renderOrder = 1; sol.add(m); }
  const lumieres = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(plan, new THREE.MeshBasicMaterial({ map: douce(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.renderOrder = 2; sol.add(m); return m; });
  const filets = Array.from({ length: 6 }, () => { const x = maillage(); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(6, 6); const m = new THREE.Mesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: x, color: '#8fd0bc', transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 2; sol.add(m); return m; });
  const lot = (n, matiere) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matiere, n); m.count = 0; m.visible = false; m.frustumCulled = false; sol.add(m); return m; };
  const nuages = lot(BOUFFEES, new THREE.MeshLambertMaterial({ color: '#c9ccca', transparent: true, opacity: .5, depthWrite: false })), eclairs = lot(ECLAIRS, new THREE.MeshBasicMaterial({ color: '#bfe4ff' })), torches = lot(6, new THREE.MeshBasicMaterial({ color: '#ff8a6a' })); nuages.renderOrder = 4;
  const mettre = (m, x, y, z, sx, sy, sz, a = 0, b = 0) => { if (m.count >= m.instanceMatrix.count) return; _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(b, a, b * .6)), _s.set(sx, sy, sz)); m.setMatrixAt(m.count++, _m); };
  const finir = m => { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; };
  function zones(state) {
    const p = state.player, pres = q => Math.hypot(q.x - p.x, q.y - p.y) < PRES; for (const m of [nuages, eclairs, torches, ...Object.values(nappes)]) m.count = 0; let nl = 0, nf = 0;
    for (const q of state.flaques) if (nappes[q.sorte] && pres(q)) mettre(nappes[q.sorte], q.x, 1.2, q.y, q.r, 1, q.r, q.x * .7);
    for (const z of state.elements.zones) {
      if (!pres(z)) continue; const age = z.t0 - z.t, k = Math.min(1, age * 2.5, z.t);
      if (z.sorte === 'lumiere' && nl < lumieres.length) { const m = lumieres[nl++]; m.visible = true; m.position.set(z.x, 2, z.y); m.scale.setScalar(z.r * .98); m.material.color.set(z.fusee ? '#ff5a3a' : '#ffefc0'); m.material.opacity = (z.fusee ? .5 + .12 * Math.sin(t * 19) * Math.sin(t * 7) : .42) * k; if (z.fusee) mettre(torches, z.x, 5, z.y, 6 + Math.sin(t * 40) * 2, 6 + Math.sin(t * 33) * 3, 6); }
      else if (z.sorte === 'filet' && nf < filets.length) { const m = filets[nf++], s = .35 + .65 * Math.min(1, age * 4); m.visible = true; m.position.set(z.x, 3, z.y); m.scale.set(z.r * s, 1, z.r * s); m.material.opacity = Math.min(1, z.t / 3); }
      else if (z.sorte === 'courant') for (let i = 0; i < 14; i++) { const n = Math.floor(t * 22) + i * 31, a = alea(n, i) * 6.283, d = Math.sqrt(alea(i, n)) * z.r; mettre(eclairs, z.x + Math.cos(a) * d, 3 + alea(n, 7) * 13, z.y + Math.sin(a) * d, 2 + alea(n, 3) * 26, 1.6, 1.6, alea(n, 5) * 6.283, alea(n, 9) - .5); }
      else if (z.sorte === 'fumee') { const R = z.r * Math.min(1, age * 1.4), f = Math.min(1, z.t / 2); for (let i = 0; i < PAR_NUAGE; i++) { const a = alea(i, 1) * 6.283 + t * (alea(i, 2) - .5) * .5, d = Math.sqrt(alea(i, 3)) * R * .92, s = (26 + alea(i, 4) * 30) * f * Math.min(1, age * 2); mettre(nuages, z.x + Math.cos(a) * d, 12 + alea(i, 5) * 54 * Math.min(1, age) + Math.sin(t + i) * 4, z.y + Math.sin(a) * d, s, s * .8, s, a, alea(i, 6) * 3); } }
    }
    for (; nl < lumieres.length; nl++) lumieres[nl].visible = false; for (; nf < filets.length; nf++) filets[nf].visible = false; for (const m of [nuages, eclairs, torches, ...Object.values(nappes)]) finir(m);
  }

  return {
    preparer(state) {
      kit.retirer(); objets = []; liste = state.elements && state.elements.liste || null; if (!liste) return;
      for (const e of liste) { const f = MODELES[e.sorte]; if (!f) continue; const K = kit.pour(e, state.map); const maj = f(K, e, state.map); objets.push({ e, K, maj, dx: K.g.position.x - e.x, dz: K.g.position.z - e.y, fixe: e.sorte === 'grue', chez: chezQui(state.map, e.x, e.y) }); }
    },
    sync(state, dt) {
      if (!state.elements || state.elements.liste !== liste) { hote.visible = false; return; } hote.visible = true; t += dt; const p = state.player;
      for (const o of objets) {
        const { e, K } = o; if (!o.fixe) { K.g.position.x = e.x + o.dx; K.g.position.z = e.y + o.dz; }
        const b = K.b; K.g.visible = Math.hypot(e.x - p.x, e.y - p.y) < PRES && !(b && b.ferme < .5) && !(o.chez && o.chez.masse); if (o.maj) o.maj(state, dt, t);
      }
      kit.voiler(); zones(state);
    },
  };
}
let texDouce = null;
function douce() { if (texDouce) return texDouce; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), q = c.createRadialGradient(64, 64, 3, 64, 64, 56); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.75, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); return (texDouce = new THREE.CanvasTexture(cv)); }
