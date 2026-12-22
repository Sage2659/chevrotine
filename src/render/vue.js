// Champ de vision du héros (mode roguelite) : il voit à 120° devant lui, jusqu'aux murs ; le reste est dans l'ombre, et les zombies qui s'y
// trouvent ne se montrent pas (e.vu = false : actors.js, overlay.js). Tout près de lui, il sent ce qui l'entoure.
//   createVue() → { sync(state, dt), actif } ; une fois par image, avant les personnages.
//   regardee(state, x, y) → 0…1 : ce point est-il vu ? (même calcul que le shader)
// Les shaders de Three sont complétés ici, à l'import (donc avant la compilation du premier matériau) : tous assombrissent ce qui est hors du champ.
// Leurs uniforms sont clonés matériau par matériau, sauf un tableau typé, partagé : uVue est donc commun à toute la scène.
import * as THREE from 'three';
import { chezQui } from '../sim/interieurs.js';

export const DEMI_ANGLE = Math.PI / 3, FLOU = .11;   // demi-champ (60° de chaque côté) et bord adouci [rad]
const RAYONS = 128, OUVERTURE = 2 * (DEMI_ANGLE + FLOU) + .02;   // rayons lancés sur l'ouverture
const PRES0 = 66, PRES1 = 112, MARGE = 52, BORD = 26;   // cercle toujours perçu ; ce qu'on voit au-delà d'une face de mur, et son dégradé [u]
const JOUR = 1100, NUIT = 270, LAMPE = 560, PIECE = 420;   // portées [u] : plein jour, nuit noire, nuit avec la frontale, pièce sans lumière
const PAS = 9, OEIL = 58, CACHE_S = .22;             // pas d'un rayon, hauteur des yeux [u] ; un zombie s'efface CACHE_S s après être sorti du champ
// ce qui arrête le regard (types de case, arena.js) : bâtiments, murs, bois, rayons, rideaux, palissades, cloisons, conteneurs. Une fenêtre, un grillage, une haie basse, non.
const OPAQUE = new Uint8Array(32); for (const k of [1, 6, 9, 12, 14, 18, 19, 21]) OPAQUE[k] = 1;

// [x, y du héros, angle, actif 0…1] [portée, ombre, hauteur des pieds, 1 : les murs comptent] puis la distance du mur, rayon par rayon
const N4 = 2 + RAYONS / 4, uVue = new Float32Array(N4 * 4), dist = uVue.subarray(8);

const SOMMET = `
#if defined(USE_FOG) || 1
  { vec3 pVue = mvPosition.xyz - viewMatrix[3].xyz; vVue = pVue * mat3(viewMatrix); }
#endif`;
const PIXEL = doux => `
  if (uVue[0].w > .001) {
    vec2 dV = vVue.xz - uVue[0].xy; float lV = length(dV), v = 1. - smoothstep(${PRES0}., ${PRES1}., lV);
    float aV = atan(dV.y, dV.x) - uVue[0].z; aV -= 6.2831853 * floor(aV / 6.2831853 + .5);
    float cV = 1. - smoothstep(${(DEMI_ANGLE - FLOU * .4).toFixed(4)}, ${(DEMI_ANGLE + FLOU).toFixed(4)}, abs(aV));
    if (cV > 0. && v < 1.) {
      float k = clamp(aV / ${OUVERTURE.toFixed(4)} + .5, 0., 1.) * ${RAYONS - 1}.; int i = int(k), j = min(i + 1, ${RAYONS - 1});
      float m = mix(uVue[2 + i / 4][i % 4], uVue[2 + j / 4][j % 4], fract(k)), mur = 1. - smoothstep(m + ${MARGE}., m + ${MARGE + BORD}., lV);
      mur = max(mur, .55 * smoothstep(80., 150., vVue.y - uVue[1].z));   // un toit, une cime dépassent du mur qui les cache
      v = max(v, cV * mix(1., mur, uVue[1].w) * (1. - smoothstep(uVue[1].x * .72, uVue[1].x, lV)));
    }
    float o = mix(1., mix(uVue[1].y, 1., v), uVue[0].w); ${doux ? 'o = mix(o, 1., .45);' : ''}
    float gris = dot(gl_FragColor.rgb, vec3(.3, .55, .15)); gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, vec3(gris) * vec3(.82, .94, 1.12), .55 * (1. - v) * uVue[0].w), gl_FragColor.rgb, ${doux ? '.6' : '0.'}) * o;
  }`;
for (const nom of ['basic', 'lambert', 'phong', 'standard', 'physical']) {
  const s = THREE.ShaderLib[nom];
  s.uniforms.uVue = { value: uVue };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vVue;').replace('#include <fog_vertex>', `#include <fog_vertex>${SOMMET}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uVue[${N4}]; varying vec3 vVue;`).replace('#include <fog_fragment>', `#include <fog_fragment>${PIXEL(nom === 'basic')}`);
}

const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function regardee(x, y) {
  if (uVue[3] < .5) return 1;
  const dx = x - uVue[0], dy = y - uVue[1], l = Math.hypot(dx, dy), v = 1 - lisse(PRES0, PRES1, l); if (v >= 1) return 1;
  let a = Math.atan2(dy, dx) - uVue[2]; a -= Math.PI * 2 * Math.floor(a / (Math.PI * 2) + .5);
  const c = 1 - lisse(DEMI_ANGLE - FLOU * .4, DEMI_ANGLE + FLOU, Math.abs(a)); if (!c) return v;
  const m = dist[Math.round(Math.max(0, Math.min(1, a / OUVERTURE + .5)) * (RAYONS - 1))], mur = uVue[7] ? 1 - lisse(m + 6, m + 24, l) : 1;
  return Math.max(v, c * mur * (1 - lisse(uVue[4] * .72, uVue[4], l)));
}

export function createVue() {
  let actif = 0, portee = JOUR, ombre = .52;
  function lancer(map, x, y, angle, max) {
    const T = map.tile, { cols, rows, grid } = map;
    for (let i = 0; i < RAYONS; i++) {
      const a = angle + (i / (RAYONS - 1) - .5) * OUVERTURE, c = Math.cos(a) * PAS, s = Math.sin(a) * PAS; let px = x, py = y, d = 0;
      for (; d < max; d += PAS) { px += c; py += s; const q = Math.floor(px / T), r = Math.floor(py / T); if (q < 0 || r < 0 || q >= cols || r >= rows || OPAQUE[grid[r * cols + q]]) break; }
      dist[i] = d;
    }
  }
  return {
    get actif() { return actif > 0; },
    // etat : la partie se joue (sinon, titre, studio : tout est éclairé)
    sync(state, dt, joue = true) {
      const r = state.rogue, p = state.player, voulu = joue && r && !r.abri && !state.over && state.joueurs.length < 2 ? 1 : 0;
      actif = dt > 0 ? Math.max(0, Math.min(1, actif + (voulu ? dt : -dt) * 2.5)) : voulu; if (!voulu && !r) actif = 0;
      uVue[3] = actif; if (!actif) { for (const e of state.enemies || []) e.vu = true; return; }
      const nuit = r.noir ? 1 : lisse(18.5, 21, r.heure) + (1 - lisse(5, 7, r.heure)) * .4, piece = !!chezQui(state.map, p.x, p.y) || r.dedans;
      let but = JOUR + ((p.lampe ? LAMPE : NUIT) - JOUR) * Math.min(1, nuit); if (piece && !p.lampe) but = Math.min(but, PIECE + 500 * (1 - nuit));
      if (p.toit) but *= 1.4;
      const k = dt > 0 ? Math.min(1, dt * 4) : 1; portee += (but - portee) * k; ombre += ((piece ? .4 : .52 - .2 * Math.min(1, nuit)) - ombre) * k;
      uVue[0] = p.x; uVue[1] = p.y; uVue[2] = Math.atan2(Math.sin(p.angle), Math.cos(p.angle)); uVue[4] = portee; uVue[5] = ombre; uVue[6] = p.z0 || 0; uVue[7] = (p.z0 || 0) > OEIL ? 0 : 1;
      lancer(state.map, p.x, p.y, p.angle, Math.min(portee, 1000));
      for (const e of state.enemies) {
        const v = regardee(e.x, e.y) > .3 || !!e.enExec; e.horsVueT = v ? 0 : (e.horsVueT === undefined ? CACHE_S : e.horsVueT + dt); e.vu = e.horsVueT < CACHE_S;
      }
    },
  };
}
