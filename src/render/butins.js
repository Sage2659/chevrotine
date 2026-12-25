// Ce qui sort de ce qu'on ouvre (conteneurs.js) : les objets sautent en l'air, puis filent dans les poches du héros.
//   createButins(scene) → { jaillir(noms, x, y, z), sync(player, dt), vider() } ; iconeDe(objet) → son icône (icones.js).
import * as THREE from 'three';
import { icone } from './icones.js';

const ICONE = { cartouches: 'munitions', balles: 'balles', dollars: 'dollars', nourriture: 'nourriture', pansement: 'soin', bandage: 'bandage', trousse: 'trousse', grenade: 'grenade', arme: 'arme', materiau: 'outil', cles: 'volant', essence: 'moteur' };
export const iconeDe = o => ICONE[o.k] || 'sac';
const N = 14, MONTE_S = .34, FILE_S = .26, TAILLE = 21;
export function createButins(scene) {
  const textures = new Map(), l = Array.from({ length: N }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })); s.visible = false; s.renderOrder = 6; scene.add(s); return { s, t: -1 }; }); let k = 0;
  const texture = nom => { if (!textures.has(nom)) { const t = new THREE.CanvasTexture(icone(nom)); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; textures.set(nom, t); } return textures.get(nom); };
  return {
    jaillir(noms, x, y, z) {
      noms.slice(0, 6).forEach((nom, i) => { const o = l[k = (k + 1) % N], a = i * 2.4 + x; Object.assign(o, { t: -i * .05, x, y, z, a, d: noms.length > 1 ? 20 + 6 * (i % 3) : 6 }); o.s.material.map = texture(nom); o.s.material.needsUpdate = true; o.s.visible = false; });
    },
    sync(heros, dt) {                                // un héros, ou les deux : l'objet va au plus proche
      const J = Array.isArray(heros) ? heros : [heros];
      for (const o of l) {
        if (o.x === undefined || o.t > MONTE_S + FILE_S) { o.s.visible = false; continue; }
        const p = J.length > 1 && Math.hypot(J[1].x - o.x, J[1].y - o.y) < Math.hypot(J[0].x - o.x, J[0].y - o.y) ? J[1] : J[0];
        o.t += dt; if (o.t < 0) continue; const u = Math.min(1, o.t / MONTE_S), v = Math.max(0, (o.t - MONTE_S) / FILE_S) ** 2, m = 1 - (1 - u) ** 2;
        const x = o.x + Math.cos(o.a) * o.d * m, y = o.y + Math.sin(o.a) * o.d * m, h = o.z + 52 * m; o.s.visible = v < 1;
        o.s.position.set(x + (p.x - x) * v, h + ((p.z0 || 0) + 40 - h) * v, y + (p.y - y) * v); o.s.scale.setScalar(TAILLE * (.4 + .6 * m) * (1 - .55 * v));
      }
    },
    vider() { for (const o of l) { o.x = undefined; o.s.visible = false; } },
  };
}
