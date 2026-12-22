// Lumières communes aux deux cartes : ambiance + soleil qui suit le joueur.
//   eclairerArene(scene, map, quality)  les mêmes, fixes au centre d'une petite carte que le carré d'ombres couvre en entier
//   createLights(scene, quality, portee) → { follow(x, y), setPortee(p), soleil, dispose() }
// portee : demi-côté [unités] du carré d'ombres. Le soleil garde toujours la même direction. La cible avance par
// texels entiers de la carte d'ombres, sinon le bord des ombres tremblerait quand le joueur marche.
import * as THREE from 'three';

const DIR = new THREE.Vector3(500, 900, 200), RECUL = DIR.length(), PORTEE_BASE = 1200;
DIR.normalize();
// axes de la carte d'ombres (ceux que lookAt donne à la caméra du soleil)
const DROITE = new THREE.Vector3(0, 1, 0).cross(DIR).normalize(), HAUT = DIR.clone().cross(DROITE);

export function eclairerArene(scene, map, quality) {
  const l = createLights(scene, quality);
  l.follow(map.cols * map.tile / 2, map.rows * map.tile / 2);
  return l;
}

export function createLights(scene, quality = 'haute', portee = 1000) {
  const g = new THREE.Group(), soleil = new THREE.DirectionalLight(0xfff2dd, 2.2), s = soleil.shadow, px = quality === 'basse' ? 1024 : 2048, ambiance = new THREE.AmbientLight(0xffffff, .9);
  g.name = 'lumieres'; soleil.name = 'soleil'; soleil.castShadow = true;
  s.mapSize.set(px, px); s.bias = -0.0005; s.camera.near = 100;
  g.add(ambiance, soleil, soleil.target);
  scene.add(g);
  const cible = new THREE.Vector3();
  let dernier = [0, 0], recul = RECUL;
  const api = {
    soleil,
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
    regler(h, sombre = 0, eclaire = 0) {
      ambianceDe(h, _a); ambiance.color.copy(_a.ac).lerp(NEON, eclaire); ambiance.intensity = _a.ai * (1 - .86 * sombre) * (1 - eclaire) + 1.5 * eclaire;
      soleil.color.copy(_a.sc); soleil.intensity = _a.si; },
    dispose() { scene.remove(g); soleil.dispose(); },
  };
  api.setPortee(portee);
  return api;
}

// Ambiances du mode roguelite, par heure : [heure, couleur ambiante, intensité, couleur du soleil, intensité]. Aube rosée, plein
// jour (celui des autres modes), ombres qui s'allongent, crépuscule orange, nuit bleue.
export const AMBIANCES = [
  [6, '#c7a3b6', .5, '#ffb08f', .9], [8, '#ffffff', .9, '#fff2dd', 2.2], [16.5, '#ffffff', .9, '#fff2dd', 2.2],
  [19.5, '#e3a77c', .7, '#ff9248', 1.5], [21, '#33447a', .24, '#6f86c4', .32],
];
const NEON = new THREE.Color('#f4fbff');
const _a = { ac: new THREE.Color(), sc: new THREE.Color(), ai: 1, si: 1 }, _c0 = new THREE.Color(), _c1 = new THREE.Color();
export function ambianceDe(h, out = { ac: new THREE.Color(), sc: new THREE.Color(), ai: 1, si: 1 }) {
  const A = AMBIANCES; let i = 0;
  while (i < A.length - 1 && h >= A[i + 1][0]) i++;
  const a = A[i], b = A[Math.min(A.length - 1, i + 1)], t = b === a ? 0 : Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  out.ac.copy(_c0.set(a[1])).lerp(_c1.set(b[1]), t); out.ai = a[2] + (b[2] - a[2]) * t;
  out.sc.copy(_c0.set(a[3])).lerp(_c1.set(b[3]), t); out.si = a[4] + (b[4] - a[4]) * t;
  return out;
}
