// Champ de vision du héros (mode roguelite) : il voit à 120° devant lui, jusqu'aux murs ; le reste est dans l'ombre, et les zombies qui s'y
// trouvent ne se montrent pas (e.vu = false : actors.js, overlay.js). Tout près de lui, il sent ce qui l'entoure.
//   createVue() → { sync(state, dt), actif } ; une fois par image, avant les personnages.
//   regardee(x, y) → 0…1 : ce point est-il vu ? (même calcul que le shader)
//   devoile(x, y) → 0…1 : dans un bâtiment, cette case a-t-elle déjà été vue ? (1 partout ailleurs)
// Dans un bâtiment, une pièce reste noire tant qu'on n'y a pas regardé : ce que ses yeux touchent par la porte se dévoile, le reste vient en
// fondu quand il y entre, puis reste visible en sombre. La mémoire tient dans une petite texture (une case, un point), lissée par la carte graphique.
// Les shaders de Three sont complétés ici, à l'import (donc avant la compilation du premier matériau) : tous assombrissent ce qui est hors du champ.
// Leurs uniforms sont clonés matériau par matériau, sauf un tableau typé, partagé : uVue est donc commun à toute la scène.
import * as THREE from 'three';
import { chezQui } from '../sim/interieurs.js';
import { TILE_VILLE as T } from '../sim/city.js';

export const DEMI_ANGLE = Math.PI / 3, FLOU = .11;   // demi-champ (60° de chaque côté) et bord adouci [rad]
const RAYONS = 192, OUVERTURE = 2 * (DEMI_ANGLE + FLOU) + .02;   // rayons lancés sur l'ouverture
const PRES0 = 66, PRES1 = 112, MARGE = 52, BORD = 26;   // cercle toujours perçu ; ce qu'on voit au-delà d'une face de mur, et son dégradé [u]
const JOUR = 1100, NUIT = 270, LAMPE = 560, PIECE = 420;   // portées [u] : plein jour, nuit noire, nuit avec la frontale, pièce sans lumière
const OEIL = 58, CACHE_S = .22, NOIR = .03;          // hauteur des yeux [u] ; lumière d'une pièce jamais vue ; un zombie s'efface CACHE_S s après être sorti du champ
// ce qui arrête le regard (types de case, arena.js) : bâtiments, murs, bois, rayons, rideaux, palissades, cloisons, conteneurs, portes fermées. Une fenêtre, un grillage, une haie basse, non.
const OPAQUE = new Uint8Array(32); for (const k of [1, 6, 9, 12, 14, 18, 19, 21, 23]) OPAQUE[k] = 1;

// [x, y du héros, angle, actif 0…1] [portée, ombre, hauteur des pieds, 1 : les murs comptent] puis la distance du mur, rayon par rayon
const COTE = 256, voile = new Uint8Array(COTE * COTE).fill(255), texVoile = new THREE.DataTexture(voile, COTE, COTE, THREE.RedFormat);   // 255 : visible ; une carte tient dans COTE × COTE cases
texVoile.magFilter = texVoile.minFilter = THREE.LinearFilter; texVoile.unpackAlignment = 1; texVoile.needsUpdate = true;
texVoile.clone = () => texVoile;                     // Three clone les uniforms de chaque matériau : tous partagent celle-ci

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
      float k = clamp(aV / ${OUVERTURE.toFixed(4)} + .5, 0., 1.) * ${RAYONS - 1}.; int i = int(k); float f = fract(k), mur = 0.;
      for (int n = -1; n < 3; n++) {                 // quatre rayons voisins : le bord de l’ombre est doux
        int j = clamp(i + n, 0, ${RAYONS - 1}); float m = uVue[2 + j / 4][j % 4];
        mur += (n < 0 ? 1. - f : n > 1 ? f : 1.) * (1. - smoothstep(m + ${MARGE}., m + ${MARGE + BORD}., lV));
      }
      mur /= 3.;
      mur = max(mur, .55 * smoothstep(80., 150., vVue.y - uVue[1].z));   // un toit, une cime dépassent du mur qui les cache
      v = max(v, cV * mix(1., mur, uVue[1].w) * (1. - smoothstep(uVue[1].x * .72, uVue[1].x, lV)));
    }
    float o = mix(1., mix(uVue[1].y, 1., v), uVue[0].w); ${doux ? 'o = mix(o, 1., .45);' : ''}
    float su = texture2D(uVoile, vVue.xz / ${(COTE * T).toFixed(1)}).r; o *= mix(1., mix(${NOIR}, 1., su * su * (3. - 2. * su)), uVue[0].w);
    float gris = dot(gl_FragColor.rgb, vec3(.3, .55, .15)); gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, vec3(gris) * vec3(.82, .94, 1.12), .55 * (1. - v) * uVue[0].w), gl_FragColor.rgb, ${doux ? '.6' : '0.'}) * o;
  }`;
for (const nom of ['basic', 'lambert', 'phong', 'standard', 'physical']) {
  const s = THREE.ShaderLib[nom];
  s.uniforms.uVue = { value: uVue }; s.uniforms.uVoile = { value: texVoile };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vVue;').replace('#include <fog_vertex>', `#include <fog_vertex>${SOMMET}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uVue[${N4}]; uniform sampler2D uVoile; varying vec3 vVue;`).replace('#include <fog_fragment>', `#include <fog_fragment>${PIXEL(nom === 'basic')}`);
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

export function devoile(x, y) { const c = Math.floor(x / T), r = Math.floor(y / T); return uVue[3] < .5 || c < 0 || r < 0 || c >= COTE || r >= COTE ? 1 : voile[r * COTE + c] / 255; }

export function createVue() {
  let actif = 0, portee = JOUR, ombre = .52, angle = null;
  // ---------- ce qu'il a vu des bâtiments ----------
  let partie = null, carte = null, volumes = [], vu = null, but = null;   // vu, but [case] : dévoilé, à dévoiler (0…1)
  function preparer(map) {
    carte = map; voile.fill(255); texVoile.needsUpdate = true; volumes = []; vu = but = null; angle = null;
    const pieces = map.pieces || [], dans = ([a, b, c, d]) => pieces.filter(q => q.rect[0] >= a - 1 && q.rect[2] <= c + 1 && q.rect[1] >= b - 1 && q.rect[3] <= d + 1);
    for (const b of map.interieurs || []) volumes.push({ rect: b.rect, pieces: b.pieces, b, k: 0 });
    if (map.magasin) volumes.push({ rect: map.magasin, pieces: dans(map.magasin), k: 0 });
    (map.zones || []).forEach((z, i) => { if (i) volumes.push({ rect: z.rect, pieces: dans(z.rect), k: 0 }); });
    if (volumes.length) { vu = new Float32Array(map.cols * map.rows); but = new Uint8Array(map.cols * map.rows); }
  }
  // une case vue, et les murs qui la bordent
  const marquer = (c, r) => { const { cols, rows, grid } = carte, k = r * cols + c; if (but[k]) return; but[k] = 1; if (OPAQUE[grid[k]]) return; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = c + i, b = r + j; if (a >= 0 && b >= 0 && a < cols && b < rows && (OPAQUE[grid[b * cols + a]] || grid[b * cols + a] === 17 || grid[b * cols + a] === 24)) but[b * cols + a] = 1; } };
  function devoiler(p, dt) {
    const c = p.x / T, r = p.y / T; let change = false;
    for (let i = 0; i < 16; i++) for (let d = 0; d < 2.4; d += .6) {   // autour de lui, à tâtons, jusqu'au mur
      const a = Math.floor(c + Math.cos(i * Math.PI / 8) * d), b = Math.floor(r + Math.sin(i * Math.PI / 8) * d); if (a < 0 || b < 0 || a >= carte.cols || b >= carte.rows) break;
      marquer(a, b); if (OPAQUE[carte.grid[b * carte.cols + a]]) break;
    }
    for (const v of volumes) {
      const [c0, r0, c1, r1] = v.rect, ici = c > c0 && c < c1 && r > r0 && r < r1, k = v.b ? 1 - (v.b.ferme === undefined ? 1 : v.b.ferme) : (v.k = Math.max(0, Math.min(1, v.k + (ici ? dt : -dt) * 3.5)));
      if (ici) for (const q of v.pieces) { const [a, b, d, e] = q.rect; if (c >= a && c < d && r >= b && r < e && q.vue !== partie) { q.vue = partie; for (let j = b; j < e; j++) for (let i = a; i < d; i++) marquer(i, j); } }   // il y est entré : toute la pièce
      if (!k && v.rien) continue; v.rien = !k;
      for (let j = r0; j < r1; j++) for (let i = c0; i < c1; i++) {
        const n = j * carte.cols + i; if (but[n] && vu[n] < 1) vu[n] = dt ? Math.min(1, vu[n] + dt * Math.max(1.6, 4.5 - .4 * Math.hypot(i + .5 - c, j + .5 - r))) : 1;   // de proche en proche
        const x = Math.round(255 * (1 - k * (1 - vu[n]))), m = j * COTE + i; if (voile[m] !== x) { voile[m] = x; change = true; }
      }
    }
    if (change) texVoile.needsUpdate = true;
  }
  // Distance du premier mur, rayon par rayon, exacte (de case en case) ; memoire : les cases traversées sont vues.
  function lancer(map, x, y, angle, max, memoire) {
    const { cols, rows, grid } = map;
    for (let i = 0; i < RAYONS; i++) {
      const a = angle + (i / (RAYONS - 1) - .5) * OUVERTURE, ux = Math.cos(a), uy = Math.sin(a), sx = ux < 0 ? -1 : 1, sy = uy < 0 ? -1 : 1, px = T / Math.abs(ux || 1e-9), py = T / Math.abs(uy || 1e-9);
      let c = Math.floor(x / T), r = Math.floor(y / T), tx = ((ux < 0 ? x - c * T : (c + 1) * T - x)) / Math.abs(ux || 1e-9), ty = ((uy < 0 ? y - r * T : (r + 1) * T - y)) / Math.abs(uy || 1e-9), d = 0;
      for (;;) {
        if (tx < ty) { d = tx; tx += px; c += sx; } else { d = ty; ty += py; r += sy; }
        if (d >= max || c < 0 || r < 0 || c >= cols || r >= rows) { d = Math.min(d, max); break; }
        if (memoire && d < max * .8) marquer(c, r);
        if (OPAQUE[grid[r * cols + c]]) break;
      }
      dist[i] = d;
    }
  }
  return {
    get actif() { return actif > 0; },
    // etat : la partie se joue (sinon, titre, studio : tout est éclairé)
    sync(state, dt, joue = true) {
      const r = state.rogue, p = state.player, voulu = joue && r && !r.abri && !state.over && state.joueurs.length < 2 ? 1 : 0;
      actif = dt > 0 ? Math.max(0, Math.min(1, actif + (voulu ? dt : -dt) * 2.5)) : voulu; if (!voulu && !r) actif = 0;
      if (r && partie !== r) { partie = r; preparer(state.map); }
      uVue[3] = actif; if (!actif) { for (const e of state.enemies || []) e.vu = true; return; }
      const nuit = r.noir ? 1 : lisse(18.5, 21, r.heure) + (1 - lisse(5, 7, r.heure)) * .4, piece = (!p.toit && !!chezQui(state.map, p.x, p.y)) || r.dedans;
      let but = JOUR + ((p.lampe ? LAMPE : NUIT) - JOUR) * Math.min(1, nuit); if (piece && !p.lampe) but = Math.min(but, PIECE + 500 * (1 - nuit));
      if (p.toit) but *= 1.4;
      const k = dt > 0 ? Math.min(1, dt * 4) : 1; portee += (but - portee) * k; ombre += ((piece ? .6 : .52 - .2 * Math.min(1, nuit)) - ombre) * k;
      const ecart = angle === null ? 0 : Math.atan2(Math.sin(p.angle - angle), Math.cos(p.angle - angle)); angle = angle === null || !dt ? p.angle : angle + ecart * Math.min(1, dt * 22);   // le regard tourne sans à-coup
      uVue[0] = p.x; uVue[1] = p.y; uVue[2] = Math.atan2(Math.sin(angle), Math.cos(angle)); uVue[4] = portee; uVue[5] = ombre; uVue[6] = p.z0 || 0; uVue[7] = (p.z0 || 0) > OEIL ? 0 : 1;
      const memoire = !!vu && !p.toit; lancer(state.map, p.x, p.y, angle, Math.min(portee, 1000), memoire && dt >= 0);
      if (vu) devoiler(p, dt);
      for (const e of state.enemies) {
        const v = regardee(e.x, e.y) > .3 || !!e.enExec; e.horsVueT = v ? 0 : (e.horsVueT === undefined ? CACHE_S : e.horsVueT + dt); e.vu = e.horsVueT < CACHE_S;
      }
    },
  };
}
