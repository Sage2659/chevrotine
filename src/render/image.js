// L'image finale (qualité haute) : la scène est dessinée à part, avec sa profondeur, puis passe par des effets de lumière avant l'écran.
//   createImage(view) → { rendre(o), reglages, dispose() } ; o : { dt, heure, dedans (0…1), lampes [{ x, y }], x, y, nuages (0…1) }
//   reglages : chaque effet, de 0 (éteint) à 1 ; tout à 0, l'image est exactement celle du jeu sans ce module.
//     relief    ombres de contact : dans les coins, sous les objets, au pied des murs (occlusion ambiante en espace écran)
//     rayons    la lumière du soleil visible dans l'air, coupée par les murs et les arbres (lue dans la carte d'ombres)
//     nuages    ombres de nuages qui glissent sur la carte
//     lampes    les lampadaires éclairent vraiment à la nuit tombée, et les tirs aussi : tout ce qui est debout projette son ombre
//     mouille   flaques au sol, qui reflètent le décor et les lampes
//     eclat     les lumières vives débordent (halo)
//     etalonnage contraste, ombres froides, lumières chaudes
//     Gardés d'office : relief, lampes, eclat, etalonnage ; les autres attendent (la pluie pour mouille).
//   actif = false : l'image d'avant ; leger = true : sans relief ni eclat, quand l'ordinateur peine (main.js).
//   Le soleil rasant (lights.js : diriger) et l'ambiance ciel / sol sont dans lights.js : createImage n'y touche pas.
// L'éclairage reste encodé en sRGB dans la cible (isXRRenderTarget) : les fondus transparents gardent leur aspect d'avant.
import * as THREE from 'three';

const MAX_L = 14, FINESSE = 5;                       // lampes à la fois ; étages du halo
export const EFFETS = { relief: 'Ombres de contact', rayons: 'Rayons de soleil', nuages: 'Ombres de nuages', lampes: 'Lampes et tirs qui projettent des ombres', mouille: 'Sol mouillé, reflets', eclat: 'Halo des lumières', etalonnage: 'Couleurs de cinéma' };

const COMMUN = `precision highp float; precision highp sampler2DShadow; in vec2 vUv; out vec4 sortie;
  uniform sampler2D tProf; uniform mat4 uVersMonde, uVersEcran; uniform vec2 uPx; uniform vec3 uCam; uniform float uT;
  float prof(vec2 u) { return textureLod(tProf, u, 0.).r; }
  vec3 monde(vec2 u, float d) { return (uVersMonde * vec4(vec3(u, d) * 2. - 1., 1.)).xyz; }
  vec3 ecran(vec3 p) { return (uVersEcran * vec4(p, 1.)).xyz * .5 + .5; }
  vec3 normale(vec2 u, vec3 p) {                     // des deux voisins, celui qui est sur la même surface
    vec2 e = uPx; float d = prof(u), g = prof(u - vec2(e.x, 0.)), r = prof(u + vec2(e.x, 0.)), b = prof(u - vec2(0., e.y)), h = prof(u + vec2(0., e.y));
    vec3 dx = abs(g - d) < abs(r - d) ? p - monde(u - vec2(e.x, 0.), g) : monde(u + vec2(e.x, 0.), r) - p, dy = abs(b - d) < abs(h - d) ? p - monde(u - vec2(0., e.y), b) : monde(u + vec2(0., e.y), h) - p;
    return normalize(cross(dx, dy)); }
  float bruitPx(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(.06711056, .00583715)))); }
  float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vague(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
  float brume(vec2 p) { return vague(p) * .55 + vague(p * 2.1 + 7.) * .3 + vague(p * 4.3 + 19.) * .15; }`;

const RELIEF = `${COMMUN}
  uniform sampler2DShadow tOmbre; uniform mat4 uSoleil; uniform float uRelief, uRayons;
  void main() {
    float d = prof(vUv); vec3 p = monde(vUv, d), n = normale(vUv, p); float b = bruitPx(gl_FragCoord.xy), ao = 1., r = 0.;
    if (RELIEF > 0 && d < 1.) {
      vec3 t = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.))), q = cross(n, t); float s = 0.;
      for (int i = 0; i < 10; i++) {
        float f = (float(i) + .5) / 10., a = 6.2831853 * (float(i) * .618034 + b), z = 1. - f * .92, c = sqrt(1. - z * z), l = mix(2.5, 34., f * f);
        vec3 k = p + n * .7 + (t * cos(a) * c + q * sin(a) * c + n * z) * l, e = ecran(k); float dd = (e.z - prof(e.xy)) * 5999.;   // unités devant ce point
        s += smoothstep(.4, 2., dd) * (1. - smoothstep(34., 80., dd));
      }
      ao = 1. - s / 10.;
    }
    if (RAYONS > 0) {                              // du sol vers la caméra : la part de l'air qui est au soleil
      float haut = 190., l = min(420., max(0., haut - p.y) / uCam.y), pas = l / 11.; float tot = 0.;
      for (int i = 0; i < 11; i++) { vec3 k = p + uCam * pas * (float(i) + b); vec3 o = (uSoleil * vec4(k, 1.)).xyz; float de = exp(-max(0., k.y) / 90.) * (.55 + .9 * vague(k.xz / 130. + vec2(uT * .05, uT * .03)));
        r += de * (all(greaterThan(o, vec3(0.))) && all(lessThan(o, vec3(1.))) ? textureLod(tOmbre, vec3(o.xy, o.z - .001), 0.) : 1.); tot += 1.; }
      r = r / tot * l / 420.;
    }
    sortie = vec4(ao, r, 0., 1.); }`;

const LAMPES = `${COMMUN}
  uniform vec4 uLampe[${MAX_L}]; uniform vec3 uTeinte[${MAX_L}]; uniform int uNb;
  void main() {
    float d = prof(vUv); vec3 p = monde(vUv, d), n = normale(vUv, p), s = vec3(0.); float b = bruitPx(gl_FragCoord.xy);
    for (int i = 0; i < ${MAX_L}; i++) {
      if (i >= uNb) break;
      vec3 v = uLampe[i].xyz - p; float l = length(v), R = uLampe[i].w; if (l > R) continue; v /= l;
      float k = pow(1. - l / R, 1.6), c = max(0., dot(n, v)) * .85 + .15; float o = 1., m = min(max(l - 30., l * .4), 230.);
      for (int j = 0; j < 10; j++) { float f = (float(j) + .3 + b * .7) / 10.; vec3 q = p + n * 1.2 + v * m * f * f, e = ecran(q); float dd = (e.z - prof(e.xy)) * 5999.; if (dd > 2.5 && dd < 26.) { o = .12; break; } }
      s += uTeinte[i] * k * c * o;
    }
    sortie = vec4(s, 1.); }`;

const FLOU = `${COMMUN} uniform sampler2D tA; uniform vec2 uSens;
  void main() { float d = prof(vUv); vec4 s = textureLod(tA, vUv, 0.); float w = 1.;
    for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = vUv + uSens * float(i); float k = exp(-float(i * i) / 7.) * max(0., 1. - abs(prof(u) - d) * 5999. / 14.); s += textureLod(tA, u, 0.) * k; w += k; }
    sortie = s / w; }`;

const DESCENTE = `precision highp float; in vec2 vUv; out vec4 sortie; uniform sampler2D tA; uniform vec2 uPas; uniform float uSeuil;
  void main() { vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 q = min(textureLod(tA, vUv + vec2(x, y) * uPas, 0.).rgb, vec3(4.)); if (uSeuil > 0.) { q = pow(max(q, 0.), vec3(2.2)); float l = max(q.r, max(q.g, q.b)); q *= smoothstep(uSeuil, uSeuil + .5, l); } c += q * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); } sortie = vec4(c / 16., 1.); }`;
const MONTEE = `precision highp float; in vec2 vUv; out vec4 sortie; uniform sampler2D tA, tB; uniform vec2 uPas;
  void main() { vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += textureLod(tA, vUv + vec2(x, y) * uPas, 0.).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); sortie = vec4(c / 16. * .75 + textureLod(tB, vUv, 0.).rgb, 1.); }`;

const FINAL = `${COMMUN}
  uniform sampler2D tScene, tRelief, tLampes, tHalo; uniform vec2 uDemi; uniform vec3 uSoleilC, uAmbC, uReflet; uniform float uRelief, uRayons, uNuages, uLampes, uMouille, uEclat, uEtal, uDedans;
  vec3 lin(vec3 c) { c = max(c, 0.); return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  vec3 enc(vec3 c) { c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  vec4 pres(sampler2D t, float d) {                  // demi-résolution : les voisins de la même surface seulement
    vec2 q = vUv / uDemi - .5, f = fract(q), o = (floor(q) + .5) * uDemi; vec4 s = vec4(0.); float w = 0.;
    for (int i = 0; i < 4; i++) { vec2 e = vec2(i & 1, i >> 1), u = o + e * uDemi, g = mix(1. - f, f, e); float k = (g.x * g.y + .02) / (1. + abs(prof(u) - d) * 5999.); s += textureLod(t, u, 0.) * k; w += k; }
    return s / w; }
  // Contours lissés après coup : seulement là où la profondeur casse (arêtes, silhouettes), les textures restent nettes. Trois fois moins cher que le lissage de la carte graphique.
  vec3 lisser(vec3 c, float d) {
    vec2 e = uPx; float casse = max(abs(prof(vUv - vec2(e.x, 0.)) + prof(vUv + vec2(e.x, 0.)) - 2. * d), abs(prof(vUv - vec2(0., e.y)) + prof(vUv + vec2(0., e.y)) - 2. * d)) * 5999.; if (casse < .22) return c;
    const vec3 L = vec3(.299, .587, .114); float hg = dot(textureLod(tScene, vUv + vec2(-e.x, e.y), 0.).rgb, L), hd = dot(textureLod(tScene, vUv + e, 0.).rgb, L), bg = dot(textureLod(tScene, vUv - e, 0.).rgb, L), bd = dot(textureLod(tScene, vUv + vec2(e.x, -e.y), 0.).rgb, L), m = dot(c, L);
    float mi = min(m, min(min(hg, hd), min(bg, bd))), ma = max(m, max(max(hg, hd), max(bg, bd))); if (ma - mi < .02) return c;
    vec2 v = vec2(hg + hd - bg - bd, bg + hg - bd - hd);         // perpendiculaire au dégradé : le long du contour
    float q = 1. / (min(abs(v.x), abs(v.y)) + max((hg + hd + bg + bd) * .03, .008)); v = clamp(v * q, -6., 6.) * e;
    vec3 a = .5 * (textureLod(tScene, vUv - v / 6., 0.).rgb + textureLod(tScene, vUv + v / 6., 0.).rgb), b = a * .5 + .25 * (textureLod(tScene, vUv - v * .5, 0.).rgb + textureLod(tScene, vUv + v * .5, 0.).rgb); float l = dot(b, L);
    return l < mi || l > ma ? a : b; }
  void main() {
    float d = prof(vUv); vec3 c = lisser(textureLod(tScene, vUv, 0.).rgb, d), brut = c;
    if (uRelief + uRayons + uNuages + uLampes + uMouille + uEclat + uEtal <= 0.) { sortie = vec4(c, 1.); return; }
    c = lin(c); vec3 p = monde(vUv, d); vec4 r = RELIEF + RAYONS > 0 ? pres(tRelief, d) : vec4(1., 0., 0., 0.);
    c *= mix(vec3(1.), mix(vec3(.16, .13, .24), vec3(1.), pow(r.r, 1.2)), uRelief);
    if (NUAGES > 0) { float n = smoothstep(.46, .66, brume(p.xz / 620. + vec2(uT * .018, uT * .011))); c *= mix(vec3(1.), vec3(.56, .6, .72), n * uNuages * (1. - uDedans)); }
    vec3 la = LAMPES > 0 ? pres(tLampes, d).rgb : vec3(0.); vec3 plus = c / uAmbC * la * uLampes; float fort = max(plus.r, max(plus.g, plus.b)), marge = max(.04, .6 - max(c.r, max(c.g, c.b)));
    c += plus * marge / sqrt(marge * marge + fort * fort);   // deux lumières au même endroit s'ajoutent sans brûler l'image
    if (MOUILLE > 0 && p.y < 2.2 && p.y > -3.) {
      vec3 n = normale(vUv, p); float m = brume(p.xz / 95. + 40.), herbe = smoothstep(1.3, 1.7, c.g / uAmbC.g / max(c.b / uAmbC.b, .001)), f = smoothstep(.5, .56, m) * step(.9, n.y) * max(0., 1. - herbe) * uMouille * (1. - uDedans);
      if (f > 0.) {
        vec3 v = vec3(-uCam.x, uCam.y, -uCam.z), o = p + vec3(0., .6, 0.), refl = uReflet; float ride = (vague(p.xz / 3.5 + uT * .7) - .5) * .012; v.x += ride; v.z -= ride;
        float avant = 0.;
        for (int i = 1; i <= 40; i++) { float t = float(i * i) * .13 + float(i) * 1.7; vec3 e = ecran(o + v * t); if (e.y > 1.) break; float dd = (e.z - prof(e.xy)) * 5999., pas = 1.7 + float(i) * .26;
          if (dd > .4 && dd < 3. + pas * 1.6) { float a = avant, b = t; for (int k = 0; k < 5; k++) { float m2 = (a + b) * .5; vec3 q = ecran(o + v * m2); if ((q.z - prof(q.xy)) * 5999. > .4) b = m2; else a = m2; } e = ecran(o + v * b); refl = lin(textureLod(tScene, e.xy, 0.).rgb) * (LAMPES > 0 ? 1. + textureLod(tLampes, e.xy, 0.).rgb / uAmbC : vec3(1.)); break; } avant = t; }
        float bord = smoothstep(.5, .53, m) * (1. - smoothstep(.53, .56, m)); c = mix(c * mix(1., .62, f), refl, f * .5) + c * bord * .15;
      }
    }
    float vif = max(c.r, max(c.g, c.b)), terne = 1. - .85 * (vif - min(c.r, min(c.g, c.b))) / max(vif, .001);   // la brume ne délave pas les couleurs vives : le sang reste rouge
    c += uSoleilC * terne * max(0., r.g - .12) * uRayons * (1. - .85 * uDedans);
    if (ECLAT > 0) c += textureLod(tHalo, vUv, 0.).rgb * .34 * uEclat;
    if (ETAL > 0) {
      vec3 g = c * 1.18; g = mix(g, 1. - exp(-(g - .55) * 1.9) * .45 , step(.55, g)); float l = dot(g, vec3(.2126, .7152, .0722));
      g = mix(vec3(l), g, 1.14); g *= mix(vec3(.86, .97, 1.16), vec3(1.05, 1., .93), smoothstep(.02, .42, l));
      vec3 e = enc(g); e = mix(e, e * e * (3. - 2. * e), .32); c = mix(c, lin(e), uEtal);
    }
    sortie = vec4(enc(c) + (h2(gl_FragCoord.xy + fract(uT) * 91.) - .5) / 255., 1.); }`;

const AUCUN = { relief: 0, rayons: 0, nuages: 0, lampes: 0, mouille: 0, eclat: 0, etalonnage: 0 };   // « avant » : la même scène, contours lissés, sans effet
export function createImage(view) {
  const { renderer, camera } = view, cam = new THREE.Camera(), plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sceneP = new THREE.Scene(); plan.frustumCulled = false; sceneP.add(plan);
  const reglages = { relief: 1, rayons: 0, nuages: 0, lampes: 1, mouille: 0, eclat: 1, etalonnage: 1 }, taille = new THREE.Vector2();
  const V = v => ({ value: v }), U = {                // valeurs partagées par toutes les passes
    tProf: V(null), uVersMonde: V(new THREE.Matrix4()), uVersEcran: V(new THREE.Matrix4()), uPx: V(new THREE.Vector2()), uCam: V(new THREE.Vector3()), uT: V(0), uDemi: V(new THREE.Vector2()),
    tOmbre: V(null), uSoleil: V(null), uRelief: V(0), uRayons: V(0), uNuages: V(0), uLampes: V(0), uMouille: V(0), uEclat: V(0), uEtal: V(0), uDedans: V(0),
    uLampe: V(Array.from({ length: MAX_L }, () => new THREE.Vector4())), uTeinte: V(Array.from({ length: MAX_L }, () => new THREE.Vector3())), uNb: V(0),
    tScene: V(null), tRelief: V(null), tLampes: V(null), tHalo: V(null), uSoleilC: V(new THREE.Vector3()), uAmbC: V(new THREE.Vector3(1, 1, 1)), uReflet: V(new THREE.Vector3()),
  };
  const passe = (fragmentShader, propres = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { ...U, ...propres }, fragmentShader, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' });
  const mRelief = passe(RELIEF), mLampes = passe(LAMPES), mFlou = passe(FLOU, { tA: V(null), uSens: V(new THREE.Vector2()) }), mDesc = passe(DESCENTE, { tA: V(null), uPas: V(new THREE.Vector2()), uSeuil: V(0) }), mMont = passe(MONTEE, { tA: V(null), tB: V(null), uPas: V(new THREE.Vector2()) }), mFinal = passe(FINAL);
  const cles = {}, regler = (m, d) => { const k = JSON.stringify(d); if (cles[m.uuid] === k) return; cles[m.uuid] = k; m.defines = d; m.needsUpdate = true; };   // un effet éteint n'est pas compilé
  let c = null, W = 0, H = 0, t = 0;
  const cible = (w, h, type, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false, ...o });
  function liberer() { if (!c) return; if (c.scene.depthTexture) c.scene.depthTexture.dispose(); for (const r of [c.scene, c.a, c.a2, c.l, c.l2, ...c.h, ...c.m]) r.dispose(); c = null; }
  function tailler() {
    renderer.getDrawingBufferSize(taille); if (c && taille.x === W && taille.y === H) return; liberer(); W = taille.x; H = taille.y;
    const w = W >> 1, h = H >> 1, F = THREE.HalfFloatType;
    c = { scene: cible(W, H, THREE.UnsignedByteType, { depthBuffer: true, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }), a: cible(w, h, THREE.UnsignedByteType), a2: cible(w, h, THREE.UnsignedByteType), l: cible(w, h, F), l2: cible(w, h, F),
      h: Array.from({ length: FINESSE }, (_, i) => cible(W >> i + 1, H >> i + 1, F)), m: Array.from({ length: FINESSE - 1 }, (_, i) => cible(W >> i + 1, H >> i + 1, F)) };
    c.scene.isXRRenderTarget = true; c.scene.texture.colorSpace = THREE.SRGBColorSpace; c.scene.texture.internalFormat = 'RGBA8';
    U.uPx.value.set(1 / W, 1 / H); U.uDemi.value.set(1 / w, 1 / h);
  }
  const passer = (mat, vers) => { plan.material = mat; renderer.setRenderTarget(vers); renderer.render(sceneP, cam); };
  function flouter(a, b) { mFlou.uniforms.tA.value = a.texture; mFlou.uniforms.uSens.value.set(1 / a.width, 0); passer(mFlou, b); mFlou.uniforms.tA.value = b.texture; mFlou.uniforms.uSens.value.set(0, 1 / a.height); passer(mFlou, a); }
  const allume = [], _c = new THREE.Color();
  function lampesDe(o) {                              // les plus proches d'abord : tirs et explosions (lumières de fx.js), puis lampadaires
    allume.length = 0; const nuit = THREE.MathUtils.smoothstep(o.heure ?? 12, 18.2, 20.2);
    for (const l of view.scene.children) if (l.isPointLight && l.intensity > 0 && l.distance) allume.push({ x: l.position.x, h: l.position.y, y: l.position.z, r: l.distance * 1.15, c: l.color, f: Math.min(1.8, l.intensity * .55), d: -1 });
    if (nuit > 0) for (const q of o.lampes || []) { const d = Math.hypot(q.x - o.x, q.y - o.y); if (d < 1100) allume.push({ x: q.x, h: 104, y: q.y, r: 430, c: LAMPE, f: 3.1 * nuit, d }); }
    allume.sort((a, b) => a.d - b.d); const n = U.uNb.value = Math.min(MAX_L, allume.length);
    for (let i = 0; i < n; i++) { const a = allume[i]; U.uLampe.value[i].set(a.x, a.h, a.y, a.r); U.uTeinte.value[i].set(a.c.r, a.c.g, a.c.b).multiplyScalar(a.f); }
  }
  return {
    reglages,
    rendre(o = {}) {
      const R = this.actif === false ? AUCUN : this.leger ? { ...reglages, relief: 0, eclat: 0 } : reglages, s = view.scene, soleil = s.getObjectByName('soleil'); t += o.dt || 0; tailler();
      renderer.setRenderTarget(c.scene); renderer.render(s, camera);
      U.uVersEcran.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); U.uVersMonde.value.copy(U.uVersEcran.value).invert(); camera.getWorldDirection(U.uCam.value).negate(); U.uT.value = t;
      U.tProf.value = c.scene.depthTexture; U.tScene.value = c.scene.texture; U.uDedans.value = o.dedans || 0;
      const carte = soleil && soleil.shadow.map; U.tOmbre.value = carte ? carte.depthTexture : null; if (soleil) U.uSoleil.value = soleil.shadow.matrix;
      U.uRelief.value = R.relief; U.uRayons.value = carte ? R.rayons : 0; U.uNuages.value = R.nuages * (o.nuages ?? 1); U.uMouille.value = R.mouille; U.uEclat.value = R.eclat; U.uEtal.value = R.etalonnage;
      const on = v => (v > 0 ? 1 : 0); regler(mRelief, { RELIEF: on(R.relief), RAYONS: on(U.uRayons.value) });
      const amb = s.getObjectByName('ambiance'), ai = amb ? amb.intensity : .9, si = soleil ? soleil.intensity : 1; _c.copy(amb ? amb.color : BLANC);
      U.uAmbC.value.set(_c.r, _c.g, _c.b).multiplyScalar(Math.max(.25, ai * .55 + si * .22)); U.uReflet.value.set(_c.r, _c.g, _c.b).multiplyScalar(.16 * ai);
      if (soleil) U.uSoleilC.value.set(soleil.color.r, soleil.color.g, soleil.color.b).multiplyScalar(.05 * si);
      if (R.lampes > 0) lampesDe(o); else U.uNb.value = 0; U.uLampes.value = U.uNb.value ? R.lampes : 0;
      if (R.relief > 0 || U.uRayons.value > 0) { passer(mRelief, c.a); flouter(c.a, c.a2); } U.tRelief.value = c.a.texture;
      if (U.uLampes.value > 0) { passer(mLampes, c.l); flouter(c.l, c.l2); } U.tLampes.value = c.l.texture;
      if (R.eclat > 0) {
        for (let i = 0; i < FINESSE; i++) { const de = i ? c.h[i - 1] : c.scene; mDesc.uniforms.tA.value = de.texture; mDesc.uniforms.uPas.value.set(1 / de.width, 1 / de.height); mDesc.uniforms.uSeuil.value = i ? 0 : .72; passer(mDesc, c.h[i]); }
        for (let i = FINESSE - 2; i >= 0; i--) { const de = i === FINESSE - 2 ? c.h[FINESSE - 1] : c.m[i + 1]; mMont.uniforms.tA.value = de.texture; mMont.uniforms.tB.value = c.h[i].texture; mMont.uniforms.uPas.value.set(1 / de.width, 1 / de.height); passer(mMont, c.m[i]); }
        U.tHalo.value = c.m[0].texture;
      }
      regler(mFinal, { RELIEF: on(R.relief), RAYONS: on(U.uRayons.value), NUAGES: on(U.uNuages.value), LAMPES: on(U.uLampes.value), MOUILLE: on(R.mouille), ECLAT: on(R.eclat), ETAL: on(R.etalonnage) }); passer(mFinal, null);
    },
    dispose() { liberer(); for (const m of [mRelief, mLampes, mFlou, mDesc, mMont, mFinal]) m.dispose(); plan.geometry.dispose(); },
  };
}
const LAMPE = new THREE.Color('#ffb765'), BLANC = new THREE.Color(1, 1, 1);
