// La lunette du sniper (duel) : tant que le joueur vise, un rond s'ouvre à côté de lui et montre ce qu'il verrait l'œil dans la lunette, à la première personne.
//   createLunette(view) → { rendre(state, dt, vise [joueur 1, joueur 2], personnages [Object3D ou null]), dispose() } ; à appeler une fois l'image dessinée : la même scène est
//     dessinée une seconde fois, en perspective, dans une petite image à part, puis posée dans le rond. Fermée, elle ne coûte rien.
//   placer(px, py, dx, dy, R, l, h, cote) → [x, y, cote]   où poser le rond, à l'écran : à côté du joueur, jamais sur sa ligne de tir, du côté qui a le plus de place
// Le centre du réticule est la vraie direction du tir (p.angle), à la hauteur des balles. Ce qui n'est pas montré au joueur dans la vue d'en haut ne l'est pas non plus ici.
import * as THREE from 'three';
import { WEAPONS } from '../sim/config.js';

const OEIL = 45, CHAMP = 11, TAILLE = 512, OUVRE = 9;   // hauteur (unités) ; degrés ; px ; 1/s
const FOND = new THREE.Color('#8b9aa5');
const FRAG = `precision highp float; uniform sampler2D tVue; uniform float uK; in vec2 vUv; out vec4 sortie;
float trait(float d, float l) { float a = fwidth(d); return 1. - smoothstep(l, l + a * 1.4, abs(d)); }
void main() {
  vec2 p = vUv * 2. - 1.; float r = length(p), bord = fwidth(r); if (r > 1.) discard;
  vec2 q = p / .9; float rr = length(q); vec3 c = texture(tVue, .5 + q * .5 * (.94 + .06 * rr * rr)).rgb;
  c = mix(c, c * vec3(.93, 1.04, 1.02), .8) * (1. - smoothstep(.55, 1.02, rr) * .82);
  float x = abs(q.x), y = abs(q.y), g = 0.;
  g = max(g, trait(q.y, .003) * step(.05, x)); g = max(g, trait(q.x, .003) * step(.05, y));
  g = max(g, trait(q.y, .012) * step(.56, x)); g = max(g, trait(q.x, .012) * step(.56, y) * step(q.y, 0.)); 
  for (int i = 1; i < 5; i++) { float m = float(i) * .11; g = max(g, trait(x - m, .0025) * step(y, .022)); g = max(g, trait(y - m, .0025) * step(x, .022)); }
  c = mix(c, vec3(.02), g * .9); c = mix(c, vec3(1., .16, .1), 1. - smoothstep(.011, .011 + bord * 1.6, rr));
  float anneau = smoothstep(.895, .895 + bord * 1.5, r); vec3 metal = mix(vec3(.05, .055, .06), vec3(.24, .25, .27), smoothstep(-.7, 1., p.y - p.x * .5) * (1. - smoothstep(.0, .05, abs(r - .945))));
  c = mix(c, metal, anneau); sortie = vec4(c, (1. - smoothstep(1. - bord * 1.5, 1., r)) * uK);
}`;

export function placer(px, py, dx, dy, R, l, h, cote = 0) {
  const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, marge = R + 10, ecart = R + 58;
  const poser = (s, t) => { const x = px - uy * s * ecart + ux * t, y = py + ux * s * ecart + uy * t, X = Math.max(marge, Math.min(l - marge, x)), Y = Math.max(marge, Math.min(h - marge, y)); return { x: X, y: Y, s, note: Math.abs((X - px) * -uy + (Y - py) * ux) }; };   // note : écart à la ligne de tir une fois ramené dans l'écran
  const essai = s => { let m = poser(s, -20); for (let t = R / 2; m.note < R * .95 && t <= R * 4; t += R / 2) for (const k of [t, -t]) { const q = poser(s, k); if (q.note > m.note) m = q; } return m; };   // dans un coin de l'écran : plus loin devant ou derrière lui
  const a = essai(1), b = essai(-1), tenu = cote === 1 ? a : cote === -1 ? b : null, m = a.note > b.note + 1 || a.note >= b.note - 1 && a.y < b.y ? a : b;
  const q = tenu && tenu.note > R * .92 ? tenu : m; return [q.x, q.y, q.s];   // il ne change de côté que s'il finirait sur la ligne de tir
}

export function createLunette(view) {
  const { renderer, scene } = view, camera = new THREE.PerspectiveCamera(CHAMP, 1, 3, 2600), ecrans = [0, 1].map(() => ({ k: 0, cote: 0, x: null, y: 0, cd: 0, recul: 0 }));
  const cible = new THREE.WebGLRenderTarget(TAILLE, TAILLE, { type: THREE.UnsignedByteType }); cible.isXRRenderTarget = true; cible.texture.colorSpace = THREE.SRGBColorSpace; cible.texture.internalFormat = 'RGBA8';   // comme image.js : déjà en couleurs d'écran
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, uniforms: { tVue: { value: cible.texture }, uK: { value: 0 } }, fragmentShader: FRAG, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' });
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); plan.frustumCulled = false; const sceneP = new THREE.Scene().add(plan), camP = new THREE.Camera(), taille = new THREE.Vector2();
  return {
    ecrans, camera,
    rendre(state, dt, vise, personnages = []) {
      if (!state.duel) return;
      for (const p of state.joueurs) {
        const n = p.n, e = ecrans[n], w = WEAPONS[p.weapon], oui = !!vise[n] && !!w.lunette && !p.aTerre && !p.agonie && !p.exec && !state.over;
        e.k += ((oui ? 1 : 0) - e.k) * Math.min(1, dt * OUVRE); if (e.k < .02) { e.k = 0; e.x = null; e.cote = 0; continue; } if (!w.lunette) { e.k = 0; continue; }
        const cd = p.arsenal[p.weapon].cd; if (cd > e.cd + 1e-6) e.recul = 1; e.cd = cd; e.recul *= Math.exp(-7 * dt);
        renderer.getSize(taille); const l = taille.x, h = taille.y, R = Math.max(84, Math.min(190, Math.min(l, h) * .185));
        const [px, py] = view.groundToScreen(p.x, p.y, 34), [vx, vy] = view.groundToScreen(p.x + Math.cos(p.angle) * 60, p.y + Math.sin(p.angle) * 60, 34);
        const [x, y, cote] = placer(px, py, vx - px, vy - py, R, l, h, e.cote), f = e.x === null ? 1 : Math.min(1, dt * 12); e.cote = cote; e.x = e.x === null ? x : e.x + (x - e.x) * f; e.y = f === 1 ? y : e.y + (y - e.y) * f;
        // la vue dans la lunette
        const cx = Math.cos(p.angle), cy = Math.sin(p.angle), moi = personnages[n], vu = moi && moi.visible, fond = scene.background, ombres = renderer.shadowMap.autoUpdate, efface = renderer.autoClear;
        camera.position.set(p.x + cx * 12, OEIL, p.y + cy * 12); camera.lookAt(p.x + cx * 1000, OEIL + e.recul * 60, p.y + cy * 1000); camera.updateMatrixWorld(true);
        if (moi) moi.visible = false; scene.background = FOND; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
        renderer.setRenderTarget(cible); renderer.render(scene, camera); renderer.setRenderTarget(null);
        if (moi) moi.visible = vu; scene.background = fond;
        // puis le rond
        const q = R * (.6 + .4 * e.k); mat.uniforms.uK.value = Math.min(1, e.k * 1.4); renderer.autoClear = false;
        renderer.setViewport(e.x - q, h - e.y - q, q * 2, q * 2); renderer.render(sceneP, camP); renderer.setViewport(0, 0, l, h);
        renderer.autoClear = efface; renderer.shadowMap.autoUpdate = ombres;
      }
    },
    dispose() { cible.dispose(); mat.dispose(); plan.geometry.dispose(); },
  };
}
