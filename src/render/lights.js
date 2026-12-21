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
  const g = new THREE.Group(), soleil = new THREE.DirectionalLight(0xfff2dd, 2.2), s = soleil.shadow, px = quality === 'basse' ? 1024 : 2048;
  g.name = 'lumieres'; soleil.name = 'soleil'; soleil.castShadow = true;
  s.mapSize.set(px, px); s.bias = -0.0005; s.camera.near = 100;
  g.add(new THREE.AmbientLight(0xffffff, .9), soleil, soleil.target);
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
    dispose() { scene.remove(g); soleil.dispose(); },
  };
  api.setPortee(portee);
  return api;
}
