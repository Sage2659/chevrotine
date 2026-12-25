// Trous de visibilité : ce qui passe devant le joueur, ou devant un ennemi proche et caché, s'efface en trame.
//   materiau.userData.grain (avant percer) : nuance par cube, pour les boîtes unies de decor.js ; userData.pied : hauteur qui reste entière (PIED)
//   percer(materiau) → le même matériau, qui s'efface (à appeler avant le premier rendu ; accepte InstancedMesh ; se combine
//                      avec un onBeforeCompile déjà posé ; sans effet la deuxième fois). Les ombres portées restent entières.
//   placerTrou(x, y, z0, zoom, n)  position du joueur n [unités], hauteur sous ses pieds, zoom de la caméra. Une fois par image.
//   suivreCaches(ennemis, x, y, cache, zoom, dt)  petits trous des ennemis, une fois par image ; cache(x, y, z) → vrai si
//                      ce point est caché à la caméra. Chaque trou s'ouvre et se ferme en DUREE secondes. N'alloue rien.
//   regards, regarder(n)  aperçus d'une pièce par une ouverture (ouvertures.js) : les n premiers sont ouverts ; x, hauteur, y, rayon [u].
//   fermerTrou()     plus aucun effacement.
//   materiau.userData.bati, userData.attache (avant percer) : un immeuble fermé, ou ce qui y tient (enseignes, porches, toits) : il s'efface en
//                      entier avec lui (rase.js), au-dessus de RASE unités ; uRase : le plan des immeubles autour du héros et l'effacement de chacun.
//   troue(x, h, y, nx, ny)   vrai si ce point d'un mur est effacé (visée, visee.js) ; nx, ny : la face, vers l'est ou le sud (0, 0 : un dessus).
// Un fragment s'efface s'il est plus près de la caméra que le personnage (mesuré AU SOL : le mur derrière lui reste entier) et si le
// personnage est derrière sa face : le mur qu'il longe par dehors ne le cache pas, même plus bas à l'écran, il ne s'ouvre donc jamais ;
// à moins de RAYON_TROU (RAYON_ENNEMI) pixels de lui à l'écran, et à plus de PIED unités du sol : le pied des murs reste
// toujours visible, on voit donc où l'on peut marcher.
import * as THREE from 'three';

export const RAYON_TROU = 110, RAYON_ENNEMI = 50, MAX_CACHES = 8, REGARDS = 3, PORTEE_CACHES = 500;
const TORSE = 32, RAMPANT = 12, PIED = 13, MARGE = 4, DUREE = .25, COTE = 70, DESSUS = 10;   // COTE : un pan de mur s'arrête de s'ouvrir à cette distance derrière lui ; DESSUS : un toit, dès celle-ci
const PERCHE = 130;                                  // sur un toit (triple-deckers) : ce qui est sous ses pieds reste entier
// x, hauteur, y du milieu du corps ; rayon en unités (0 : fermé). Les premiers sont ceux des deux joueurs (coop), puis les aperçus, puis les ennemis.
const HEROS = 2, MAX_TROUS = HEROS + REGARDS + MAX_CACHES, trous = Array.from({ length: MAX_TROUS }, () => new THREE.Vector4());
const uTrous = { value: trous }, uNbTrous = { value: 1 };   // uNbTrous : rang du dernier trou ouvert + 1
export const regards = trous.slice(HEROS, HEROS + REGARDS), trousEnnemis = trous.slice(HEROS + REGARDS);
let nbRegards = 0, nbEnnemis = 0;
const compter = () => { uNbTrous.value = nbEnnemis ? HEROS + REGARDS + nbEnnemis : nbRegards ? HEROS + nbRegards : trous[1].w > 0 ? 2 : 1; };
export function regarder(n) { nbRegards = n; for (let i = n; i < REGARDS; i++) regards[i].w = 0; compter(); }

export function placerTrou(x, y, z0 = 0, zoom = 1, n = 0) { trous[n].set(x, TORSE + z0, y, RAYON_TROU / zoom); if (n) compter(); }   // n : 0 ou 1, le numéro du héros

// qui occupe chaque trou, son ouverture (0…1), et les ennemis retenus à cette image (distances croissantes)
const qui = new Array(MAX_CACHES).fill(null), ouvert = new Float32Array(MAX_CACHES), choix = new Array(MAX_CACHES).fill(null), dist = new Float32Array(MAX_CACHES);
const milieu = e => (e.z0 || 0) + (e.crawl ? RAMPANT : TORSE);

export function suivreCaches(ennemis, x, y, cache, zoom = 1, dt = 1 / 60) {
  let n = 0;
  for (const e of ennemis) {
    if (e.dead) continue;
    // celui qui a déjà son trou le garde un peu plus loin : pas de va-et-vient à la limite
    const deja = qui.indexOf(e) >= 0, reel = Math.hypot(e.x - x, e.y - y), d = deja ? reel - 60 : reel;
    if (d > PORTEE_CACHES || (n === MAX_CACHES && d >= dist[n - 1]) || !cache(e.x, e.y, milieu(e))) continue;
    let i = n < MAX_CACHES ? n++ : n - 1;
    for (; i > 0 && dist[i - 1] > d; i--) { dist[i] = dist[i - 1]; choix[i] = choix[i - 1]; }
    dist[i] = d; choix[i] = e;
  }
  for (let i = n; i < MAX_CACHES; i++) choix[i] = null;
  for (const e of choix) if (e && qui.indexOf(e) < 0) { const libre = qui.indexOf(null); if (libre >= 0) { qui[libre] = e; ouvert[libre] = 0; } }
  nbEnnemis = 0;
  for (let i = 0; i < MAX_CACHES; i++) {
    const e = qui[i], t = trousEnnemis[i]; if (!e) continue;
    ouvert[i] = Math.max(0, Math.min(1, ouvert[i] + (choix.indexOf(e) >= 0 ? dt : -dt) / DUREE));
    if (!ouvert[i]) { qui[i] = null; t.w = 0; continue; }
    t.set(e.x, milieu(e), e.y, RAYON_ENNEMI / zoom * ouvert[i] * ouvert[i] * (3 - 2 * ouvert[i])); nbEnnemis = i + 1;
  }
  compter();
}
export function fermerTrou() { for (const t of trous) t.w = 0; qui.fill(null); choix.fill(null); ouvert.fill(0); nbRegards = nbEnnemis = 0; compter(); }

// Le point (x, hauteur, y) d'un mur est-il effacé par un trou ? Même calcul que le shader ci-dessous, à la moitié de la trame.
export function troue(x, h, y, nx = 0, ny = 0) {
  if (h <= PIED) return false;
  for (let i = 0; i < uNbTrous.value; i++) {
    const t = trous[i], dx = x - t.x, dy = y - t.z, s = (dx + dy) * Math.SQRT1_2;
    if (nx || ny ? dx * nx + dy * ny <= 2 || Math.min(dx, dy) < -.8 * COTE : Math.min(dx, dy) < -DESSUS) continue;
    if (s > MARGE && (t.y < PERCHE || h - t.y > PIED - TORSE) && Math.hypot((dx - dy) * Math.SQRT1_2, (h - t.y) * .8660254 - s * .5) < .8 * t.w) return true;
  }
  return false;
}

export const MAX_RASES = 24, PLAN_N = 256, AUTRE = 255;
const RASE = 10.5, PLAN_PAS = 12;                    // PLAN_PAS : PAS de buildingMesh.js
export const uRase = {
  uPlan: { value: new THREE.DataTexture(new Uint8Array(PLAN_N * PLAN_N), PLAN_N, PLAN_N, THREE.RedFormat) }, uCoin: { value: new THREE.Vector2() },
  uRases: { value: new Float32Array(MAX_RASES) }, uNbRases: { value: 0 },
};
// Où chercher l'immeuble d'un point [u] : un mur, juste derrière sa face ; ce qui dépasse d'une façade, jusqu’à 52 derrière lui.
const AUTOUR = [[0, 0], [0, -14], [-14, 0], [6, -14], [-14, -14], [-14, 6], [0, -52], [-52, 0], [6, -52], [-52, 6]];
const cherche = { bati: 'vec2 q = vTrou.xz - nTrou.xz * 3., t = nTrou.y > .5 ? vec2(2.) : nTrou.zx * 2.; int n = plan(q - t); if (n == 0) n = plan(q + t);', attache: `int n = 0; ${AUTOUR.map(([a, b]) => `if (n == 0) n = plan(vTrou.xz + vec2(${a}., ${b}.));`).join(' ')}` };

const perces = new WeakSet();
export function percer(materiau) {
  if (perces.has(materiau)) return materiau;
  perces.add(materiau);
  const pied = materiau.userData.pied || PIED, grain = !!materiau.userData.grain, tient = materiau.userData.bati ? 'bati' : materiau.userData.attache ? 'attache' : '', avant = materiau.onBeforeCompile, cle = materiau.customProgramCacheKey.call(materiau);
  materiau.onBeforeCompile = (shader, renderer) => {
    avant.call(materiau, shader, renderer);
    shader.uniforms.uTrous = uTrous; shader.uniforms.uNbTrous = uNbTrous; if (tient) Object.assign(shader.uniforms, uRase);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrou;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 pTrou = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          pTrou = instanceMatrix * pTrou;
        #endif
        vTrou = (modelMatrix * pTrou).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 uTrous[${MAX_TROUS}]; uniform int uNbTrous; varying vec3 vTrou;
      ${tient ? `uniform sampler2D uPlan; uniform vec2 uCoin; uniform float uRases[${MAX_RASES}]; uniform int uNbRases;
      int plan(vec2 p) { ivec2 q = ivec2(floor((p - uCoin) / ${PLAN_PAS}.)); return q.x < 0 || q.y < 0 || q.x >= ${PLAN_N} || q.y >= ${PLAN_N} ? 0 : int(texelFetch(uPlan, q, 0).r * 255. + .5); }` : ''}
      float trame2(vec2 a) { a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
      float trame(vec2 a) { return trame2(.5 * a) * .25 + trame2(a); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 nTrou = normalize(cross(dFdx(vTrou), dFdy(vTrou))); if (nTrou.x + nTrou.y * .8 + nTrou.z < 0.) nTrou = -nTrou;
      ${tient ? `if (uNbRases > 0 && vTrou.y > ${RASE}) { ${cherche[tient]} if (n > 0 && n <= uNbRases && uRases[n - 1] > trame(gl_FragCoord.xy) * .98 + .01) discard; }` : ''}
      if (vTrou.y > ${pied}.) {
        float r = 1.; bool dessus = nTrou.y > .5;
        for (int i = 0; i < ${MAX_TROUS}; i++) {
          if (i >= uNbTrous) break;
          vec3 d = vTrou - uTrous[i].xyz; float s = (d.x + d.z) * .70710678, cote = min(d.x, d.z);
          if (dessus ? cote < -${DESSUS}. : dot(d.xz, nTrou.xz) <= 2.) continue;
          if (s > ${MARGE}. && (uTrous[i].y < ${PERCHE}. || d.y > ${PIED - TORSE}.)) r = min(r, max(-cote / ${COTE}., length(vec2((d.x - d.z) * .70710678, d.y * .8660254 - s * .5)) / max(uTrous[i].w, 1e-3)));
        }
        if (r < 1. && smoothstep(.6, 1., r) <= trame(gl_FragCoord.xy) + .01) discard;
      }`);
    // grain : une nuance par cube de 2 voxels, dans la matière, comme les objets en cubes ; de grandes taches sales par-dessus
    if (grain) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q = vTrou - vec3(.7, .6, .7), e = floor(q / 3.6), f = floor(q / vec3(14.4, 28.8, 14.4)); e = fract(e * vec3(.1031, .1030, .0973)); e += dot(e, e.yzx + 33.33); f = fract(f * vec3(.1031, .1030, .0973)); f += dot(f, f.yzx + 33.33);
        diffuseColor.rgb *= (.89 + .2 * fract((e.x + e.y) * e.z)) * (.9 + .14 * fract((f.x + f.y) * f.z)); }`);
  };
  materiau.customProgramCacheKey = () => cle + '|trou' + pied + (grain ? '|grain' : '') + tient;
  return materiau;
}
