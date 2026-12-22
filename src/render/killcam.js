// Caméra du dernier kill d'une vague, pendant le ralenti (sim/ralenti.js) : elle zoome sur le mort ; après un tir, un petit
// travelling suit d'abord une balle lumineuse du héros jusqu'à lui. Temps réel (le ralenti ne la ralentit pas).
//   createKillcam(scene) → { handle(events, bouche), update(dt, px, py) → null | { x, y, zoom }, reset() }
// update rend le point du sol à viser et le grossissement en plus de la vue (1 : aucun) ; null : la caméra suit le héros.
import * as THREE from 'three';

export const TRAVELLING_S = .4, TENUE_S = .75, RETOUR_S = .45, ZOOM_KILL = 1.75;
const TOTAL = TRAVELLING_S + TENUE_S + RETOUR_S;
const HAUT_BALLE = 40, HAUT_MORT = 28;
const lisse = u => u * u * (3 - 2 * u);
const TIRS = ['bullet', 'heavy'];

export function createKillcam(scene) {
  // la balle : un trait chaud, allongé dans le sens du vol
  const balle = new THREE.Mesh(new THREE.BoxGeometry(18, 2.2, 2.2), new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: .95, depthTest: false }));
  balle.name = 'killcam:balle'; balle.visible = false; balle.renderOrder = 6; balle.frustumCulled = false; scene.add(balle);
  let cam = null;                                   // { t, mort, tir, de: Vector3 (bouche), vers: Vector3 }

  return {
    handle(events, bouche) {
      for (const e of events) {
        if (e.type !== 'ralenti' || !e.debut || !e.mort) continue;
        const m = e.mort, tir = TIRS.includes(m.cause);
        if (Array.isArray(bouche)) bouche = bouche[m.j || 0];
        const de = bouche ? bouche.clone() : new THREE.Vector3(m.sx, HAUT_BALLE, m.sy);
        cam = { t: 0, mort: m, tir, de, vers: new THREE.Vector3(m.x, HAUT_MORT + (m.z0 || 0), m.y) };
        balle.rotation.set(0, -Math.atan2(cam.vers.z - de.z, cam.vers.x - de.x), 0);
      }
    },
    update(dt, px, py) {
      balle.visible = false;
      if (!cam) return null;
      cam.t += dt;
      const t = cam.t, m = cam.mort;
      if (t >= TOTAL) { cam = null; return null; }
      if (t < TRAVELLING_S) {
        const u = lisse(t / TRAVELLING_S);
        if (cam.tir) {                                // le regard suit la balle, du héros au mort
          balle.visible = true; balle.position.lerpVectors(cam.de, cam.vers, Math.min(1, u * 1.08));
          return { x: m.sx + (m.x - m.sx) * u, y: m.sy + (m.y - m.sy) * u, zoom: 1 + (ZOOM_KILL - 1) * u };
        }
        return { x: px + (m.x - px) * u, y: py + (m.y - py) * u, zoom: 1 + (ZOOM_KILL - 1) * u };
      }
      if (t < TRAVELLING_S + TENUE_S) {               // sur le mort, la caméra pousse encore un peu
        const u = (t - TRAVELLING_S) / TENUE_S;
        return { x: m.x, y: m.y, zoom: ZOOM_KILL * (1 + .08 * u) };
      }
      const u = lisse((t - TRAVELLING_S - TENUE_S) / RETOUR_S);   // retour au héros
      return { x: m.x + (px - m.x) * u, y: m.y + (py - m.y) * u, zoom: ZOOM_KILL * 1.08 + (1 - ZOOM_KILL * 1.08) * u };
    },
    actif: () => !!cam,
    reset() { cam = null; balle.visible = false; },
  };
}
