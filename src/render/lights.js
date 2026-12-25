// Lumières communes aux deux cartes : ambiance + soleil qui suit le joueur.
//   eclairerArene(scene, map, quality)  les mêmes, fixes au centre d'une petite carte que le carré d'ombres couvre en entier
//   createLights(scene, quality, portee) → { follow(x, y), setPortee(p), soleil, dispose() }
// portee : demi-côté [unités] du carré d'ombres. Le soleil garde toujours la même direction. La cible avance par
// texels entiers de la carte d'ombres, sinon le bord des ombres tremblerait quand le joueur marche.
import * as THREE from 'three';

const DIR = new THREE.Vector3(500, 900, 200), RECUL = DIR.length(), PORTEE_BASE = 1200, BASE = DIR.clone();
DIR.normalize();
// axes de la carte d'ombres (ceux que lookAt donne à la caméra du soleil)
const DROITE = new THREE.Vector3(0, 1, 0).cross(DIR).normalize(), HAUT = DIR.clone().cross(DROITE);

// Avec l'image finale (image.js) : ciel et sol n'éclairent pas pareil ; le soleil descend avec l'heure et vient de côté, les ombres s'allongent
export const CIEL = { actif: false, rasant: false, force: .85, ombre: new THREE.Color("#86a0dc"), sol: new THREE.Color(.74, .62, .56) };
function diriger(v) { DIR.copy(v).normalize(); DROITE.set(0, 1, 0).cross(DIR).normalize(); HAUT.copy(DIR).cross(DROITE); }
const _d = new THREE.Vector3(), BLANC = new THREE.Color(1, 1, 1);
export const rasantA = h => { const k = THREE.MathUtils.smoothstep(h, 12, 19.5), l = THREE.MathUtils.smoothstep(h, 19.8, 21); const m = 1 - THREE.MathUtils.smoothstep(h, 6, 11); return _d.set(640, 760 - 400 * k + 420 * l - 300 * m, -160 - 120 * k); };
export const midiA = h => THREE.MathUtils.smoothstep(h, 7, 11) * (1 - THREE.MathUtils.smoothstep(h, 14.5, 18));   // 1 en plein jour : lumière plus blanche et plus forte

export function eclairerArene(scene, map, quality) {
  const l = createLights(scene, quality); if (CIEL.rasant) l.diriger(rasantA(16.5));
  l.follow(map.cols * map.tile / 2, map.rows * map.tile / 2);
  return l;
}

export function createLights(scene, quality = 'haute', portee = 1000) {
  diriger(BASE); const g = new THREE.Group(), soleil = new THREE.DirectionalLight(0xfff2dd, 2.2), s = soleil.shadow, px = quality === 'basse' ? 1024 : 2048, ambiance = CIEL.actif ? new THREE.HemisphereLight(0xffffff, 0xffffff, .9) : new THREE.AmbientLight(0xffffff, .9);
  ambiance.name = 'ambiance'; const sol = () => { if (ambiance.groundColor) ambiance.groundColor.copy(ambiance.color).multiply(CIEL.actif ? CIEL.sol : BLANC); }; sol();
  g.name = 'lumieres'; soleil.name = 'soleil'; soleil.castShadow = true;
  s.mapSize.set(px, px); s.bias = -0.0005; s.camera.near = 100;
  g.add(ambiance, soleil, soleil.target);
  scene.add(g);
  const cible = new THREE.Vector3();
  let dernier = [0, 0], recul = RECUL;
  const api = {
    soleil,
    diriger(v) { diriger(v); s.radius = CIEL.actif ? 2.4 : 1; api.follow(...dernier); },   // soleil rasant
    follow(x, y) {
      dernier = [x, y]; cible.set(x, 0, y);
      const texel = 2 * portee / s.mapSize.x, a = cible.dot(DROITE), b = cible.dot(HAUT);
      cible.addScaledVector(DROITE, Math.round(a / texel) * texel - a).addScaledVector(HAUT, Math.round(b / texel) * texel - b);
      soleil.target.position.copy(cible); soleil.position.copy(cible).addScaledVector(DIR, recul);
    },
    setPortee(p) {
      portee = p; const c = s.camera, k = Math.max(1, p / PORTEE_BASE); recul = RECUL * k;
      c.left = c.bottom = -p; c.right = c.top = p; c.far = 2500 * k; c.updateProjectionMatrix();
      api.follow(...dernier);
    },
    // Mode roguelite : lumière de l'heure h (6 = aube, 21 = nuit ; voir AMBIANCES).
    // sombre (0…1) : dans un intérieur sans courant ; le soleil reste, c'est le toit qui met l'intérieur à l'ombre. eclaire (0…1) : dans un intérieur éclairé.
    // carte : son air à elle (AIRS), surtout le jour. dedans (0…1) : dans une maison, il ne fait jamais plus noir que LUEUR ; renvoie ce qu'il a
    // fallu ajouter (0…1), à retirer de dehors (voile.js).
    // cave (0…1) : sous terre ou sans courant, plus de soleil, à peine de quoi se cogner ; la lampe y sert. noir (0…1) : un bâtiment sans courant, plus noir encore
    regler(h, sombre = 0, eclaire = 0, carte = '', dedans = 0, cave = 0, noir = 0) {
      dedans *= 1 - .62 * cave - .14 * noir; sombre = Math.max(sombre, cave * .9);
      ambianceDe(h, _a); teinter(_a, carte); ambiance.color.copy(_a.ac).lerp(NEON, eclaire); ambiance.intensity = _a.ai * (1 - .86 * sombre) * (1 - eclaire) + 1.5 * eclaire;
      soleil.color.copy(_a.sc); soleil.intensity = _a.si * (1 - .94 * cave);
      api.diriger(CIEL.rasant ? rasantA(h) : BASE);
      const manque = Math.max(0, 1 - ambiance.intensity / LUEUR) * dedans; ambiance.intensity += (LUEUR - ambiance.intensity) * (manque > 0 ? dedans : 0); ambiance.color.lerp(LUNE, manque * .7);
      if (CIEL.actif) { const plein = (1 - sombre) * (1 - eclaire) * (1 - dedans); const midi = midiA(h) * plein; ambiance.color.lerp(CIEL.ombre, .5 * plein).lerp(BLANC, .3 * midi); ambiance.intensity *= 1 + .12 * plein + .4 * midi; soleil.color.lerp(BLANC, .4 * midi); soleil.intensity *= 1 + CIEL.force * plein + .45 * midi; }   // dehors : l’ombre froide, le soleil franc
      sol();
      return manque; },
    dispose() { scene.remove(g); soleil.dispose(); },
  };
  api.setPortee(portee);
  return api;
}

// Ambiances du mode roguelite, par heure : [heure, couleur ambiante, intensité, couleur du soleil, intensité]. Aube rosée, plein
// jour (celui des autres modes), ombres qui s'allongent, crépuscule orange, nuit bleue.
export const AMBIANCES = [
  [6, '#cfaab8', .68, '#ffb08f', 1.35], [8, '#ffffff', .9, '#fff2dd', 2.2], [16.5, '#ffffff', .9, '#fff2dd', 2.2],
  [19.5, '#e3a77c', .7, '#ff9248', 1.5], [21, '#5468a8', .58, '#8fa6e6', .85],   // nuit claire : la horde arrive, on doit la voir
];
// L'air de chaque carte : [couleur ambiante, part, couleur du soleil, part, force du soleil]. Couchant orange, brume soufrée, soir rouge, brouillard froid, pluie bleue.
const AIRS = {
  suburbs: ['#d08a72', .5, '#ffa45c', .6, 1.12], stripmall: ['#b9b56a', .55, '#ffe88a', .6, 1.08], tripledeckers: ['#a8606a', .5, '#ff8a58', .6, 1.1],
  downtown: ['#7fb0b4', .6, '#d6efe8', .65, .95], port: ['#6f8fc0', .6, '#b4cbec', .65, .95],
};
function teinter(a, carte) {
  const A = AIRS[carte]; if (!A) return; const j = Math.min(1, a.ai / .7);
  a.ac.lerp(_c0.set(A[0]), A[1] * j); a.sc.lerp(_c0.set(A[2]), A[3] * j); a.si *= 1 - (1 - A[4]) * j; a.ai *= 1 + .5 * j;
}
const NEON = new THREE.Color('#f4fbff'), LUNE = new THREE.Color('#8b97c4'), LUEUR = .6;
const _a = { ac: new THREE.Color(), sc: new THREE.Color(), ai: 1, si: 1 }, _c0 = new THREE.Color(), _c1 = new THREE.Color();
export function ambianceDe(h, out = { ac: new THREE.Color(), sc: new THREE.Color(), ai: 1, si: 1 }) {
  const A = AMBIANCES; let i = 0;
  while (i < A.length - 1 && h >= A[i + 1][0]) i++;
  const a = A[i], b = A[Math.min(A.length - 1, i + 1)], t = b === a ? 0 : Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  out.ac.copy(_c0.set(a[1])).lerp(_c1.set(b[1]), t); out.ai = a[2] + (b[2] - a[2]) * t;
  out.sc.copy(_c0.set(a[3])).lerp(_c1.set(b[3]), t); out.si = a[4] + (b[4] - a[4]) * t;
  return out;
}
