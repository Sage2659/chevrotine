// Le voile : dès que le héros est dans une maison (interieurs.js), la rue s'assombrit autour d'elle, en fondu ; on sait où regarder.
//   createVoile(scene) → { sync(view, interieurs, nuit, jours), force } ; après avoir placé la caméra. nuit (0…1) : lumière ajoutée dedans (lights.js), reprise ici à la rue.
// jours [{ x, y, k }] : les ouvertures de la maison (ouvertures.js) ; devant elles, on voit mieux la rue.
// Deux dessins, tout à la fin : un carré plein écran, percé à la silhouette de la maison ouverte (six côtés, car la vue est isométrique) ; et la boîte
// de la maison, là seulement où quelque chose passe devant elle (immeuble, arbre, haie) : ce n'est pas l'intérieur, donc sombre aussi.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { JOURS } from './ouvertures.js';

const LARGE = 4.6 * T, LEVE = .72;                   // éclaircie devant une ouverture : son rayon [u], part du voile qu'elle lève
const JOUR = .5, NUIT = .72, FLOU = 16, BORD = 12;   // part de noir dehors ; largeur du fondu, marge autour des murs [unités]

export function createVoile(scene) {
  const cotes = Array.from({ length: 6 }, () => new THREE.Vector3()), pts = Array.from({ length: 6 }, () => new THREE.Vector3());
  const uniforms = { uCotes: { value: cotes }, uDemi: { value: new THREE.Vector2() }, uForce: { value: 0 }, uFlou: { value: FLOU }, uJours: { value: Array.from({ length: JOURS }, () => new THREE.Vector3()) } }, _p = new THREE.Vector3();
  const voile = (geometrie, place, part, options) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms, ...options,
      vertexShader: `uniform vec2 uDemi; varying vec2 vP; void main() { gl_Position = ${place}; vP = gl_Position.xy * uDemi; }`,
      fragmentShader: `uniform vec3 uCotes[6], uJours[${JOURS}]; uniform float uForce, uFlou; varying vec2 vP;
        void main() { float d = -1e6; for (int i = 0; i < 6; i++) d = max(d, dot(uCotes[i].xy, vP) - uCotes[i].z); float k = smoothstep(0., uFlou, d), rue = k;
          for (int i = 0; i < ${JOURS}; i++) rue *= 1. - uJours[i].z * ${LEVE} * (1. - smoothstep(.25, 1., length((vP - uJours[i].xy) * vec2(1., 2.)) / ${LARGE.toFixed(1)})); gl_FragColor = vec4(.03, .04, .06, uForce * ${part}); }`,
    }), m = new THREE.Mesh(geometrie, mat);
    m.frustumCulled = false; m.renderOrder = 999; m.visible = false; scene.add(m); return m;
  };
  const rue = voile(new THREE.PlaneGeometry(2, 2), 'vec4(position.xy, 0., 1.)', 'rue', { depthTest: false }); rue.name = 'voile';
  const boite = voile(new THREE.BoxGeometry(1, 1, 1), 'projectionMatrix * modelViewMatrix * vec4(position, 1.)', '(1. - k)', { depthFunc: THREE.GreaterDepth }); boite.name = 'voile:devant';
  return {
    get force() { return rue.visible ? uniforms.uForce.value : 0; },
    sync(view, interieurs, nuit = 0, jours = []) {
      const b = interieurs.ouvert, k = interieurs.sombre; rue.visible = boite.visible = !!b && k > .01; if (!rue.visible) return;
      const { camera } = view, demi = uniforms.uDemi.value.set((camera.right - camera.left) / 2 / camera.zoom, (camera.top - camera.bottom) / 2 / camera.zoom), h = interieurs.hauteur + (b.parent ? 1 : 3);
      const M = b.parent ? 9.5 : BORD, F = uniforms.uFlou.value = b.parent ? 1.5 : FLOU, x0 = (b.rect[0] + 1) * T - M, z0 = (b.rect[1] + 1) * T - M, x1 = (b.rect[2] - 1) * T + M, z1 = (b.rect[3] - 1) * T + M;   // un étage : coupé net aux murs, sans le sol d’à côté
      boite.scale.set(x1 - x0 + 2 * F, h + F, z1 - z0 + 2 * F); boite.position.set((x0 + x1) / 2, (h + F) / 2, (z0 + z1) / 2);
      // dans l'ordre, à l'écran, depuis le coin le plus proche de la caméra
      pts[0].set(x1, 0, z1); pts[1].set(x1, 0, z0); pts[2].set(x1, h, z0); pts[3].set(x0, h, z0); pts[4].set(x0, h, z1); pts[5].set(x0, 0, z1);
      for (const p of pts) { p.project(camera); p.x *= demi.x; p.y *= demi.y; }
      for (let i = 0; i < 6; i++) { const p = pts[i], q = pts[(i + 1) % 6], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy); cotes[i].set(dy / l, -dx / l, (dy * p.x - dx * p.y) / l); }
      uniforms.uJours.value.forEach((v, i) => { const j = jours[i]; if (!j || !j.k || b.parent) { v.z = 0; return; } _p.set(j.x, 0, j.y).project(camera); v.set(_p.x * demi.x, _p.y * demi.y, j.k); });
      uniforms.uForce.value = b.parent ? 1 : k * (JOUR + (NUIT - JOUR) * nuit);   // à l’étage ou à la cave, il n’y a rien autour
    },
  };
}
