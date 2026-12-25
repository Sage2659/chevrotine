// Vue isométrique : renderer, scène, caméra orthographique.
// REPÈRE : monde jeu (x, y) -> Three (x, hauteur, y). Y Three = haut. 1 unité = 1 px de jeu.
// CAMÉRA : azimut 45°, élévation 30°, orthographique, même orientation que l'ancien jeu :
//   droite écran = monde (1,-1)/√2, bas écran = monde (1,1)/√2  (donc +x monde va à droite-bas,
//   +y monde va à gauche-bas). La caméra est placée vers (+x, +y) et regarde vers (-x, -y).
// ÉCHELLE : 1 px écran (CSS) par unité le long de l'axe droite -> une tuile de 40 fait ≈ 56 px de large,
//   le sol est écrasé par sin(30°) = 0,5 (projection 2:1).
import * as THREE from 'three';
import { createAmorti } from './amorti.js';

const ELEV = Math.PI / 6;          // 30°
const DIST = 2000;                 // recul de la caméra (sans effet visuel en ortho)
const FOLLOW = 0.15;               // lissage du suivi
export const ZOOM = 1.99;            // grossissement de la vue (1 : 1 unité = 1 px CSS)

export function createView(canvas, { lisse = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: lisse });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1e22);
  const camera = new THREE.OrthographicCamera(-400, 400, 300, -300, 1, DIST * 3);
  const target = new THREE.Vector3(720, 0, 520);
  let cssW = 800, cssH = 600, echelle = 1, zoomBase = ZOOM, zoomEnPlus = 1;
  const _v = new THREE.Vector3(), _a = new THREE.Vector3();

  function placeCamera() {
    const h = Math.cos(ELEV) * DIST / Math.SQRT2;
    camera.position.set(target.x + h, Math.sin(ELEV) * DIST, target.z + h);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  }

  function resize(w = canvas.clientWidth || cssW, h = canvas.clientHeight || cssH) {
    cssW = Math.max(1, w); cssH = Math.max(1, h);
    // view.pixelRatio : forcé (mesures) ; sinon densité de l’écran plafonnée à 2 ; echelle : résolution adaptative (resolution.js)
    renderer.setPixelRatio((view.pixelRatio || Math.min(globalThis.devicePixelRatio || 1, view.densiteMax)) * echelle);
    renderer.setSize(cssW, cssH, false);
    camera.left = -cssW / 2; camera.right = cssW / 2; camera.top = cssH / 2; camera.bottom = -cssH / 2;
    // ZOOM : deux fois plus près que la vue d'origine ; téléphone : on y voit encore autour de soi aussi loin qu'il le faut
    zoomBase = ZOOM * (view.petitEcran ? Math.max(.62, Math.min(1, Math.min(cssW, cssH) / 600)) : 1);
    camera.zoom = zoomBase * zoomEnPlus;
    camera.updateProjectionMatrix();
    placeCamera();
  }

  // À deux : le milieu des héros bouge par à-coups ; la caméra le rejoint en `temps` s, sans jamais démarrer ni s'arrêter net (amorti.js).
  const ax = createAmorti(), ay = createAmorti(); let doux = false;
  function suivreDoux(x, y, dt, temps, snap = false) {
    if (!doux) { ax.poser(target.x); ay.poser(target.z); doux = true; } if (snap) { ax.poser(x); ay.poser(y); }
    target.x = ax.vers(x, dt, temps); target.z = ay.vers(y, dt, temps); placeCamera();
  }

  // Suit un point du sol (lissage 0,15 par image à 60 i/s, indépendant du dt). snap = saut direct.
  function follow(x, y, dt = 1 / 60, snap = false) {
    doux = false; const k = snap ? 1 : 1 - Math.pow(1 - FOLLOW, dt * 60);
    target.x += (x - target.x) * k; target.z += (y - target.z) * k;
    placeCamera();
  }

  // Tout le décor change d'un coup sous lui (escalier : marches.js) : la caméra saute d'autant, il reste au même endroit de l'écran.
  function decaler(dx, dy) { target.x += dx; target.z += dy; placeCamera(); }

  // monde (x, y, z hauteur) -> pixels CSS dans le canvas
  function groundToScreen(x, y, z = 0) {
    _v.set(x, z, y).project(camera);
    return [(_v.x + 1) / 2 * cssW, (1 - _v.y) / 2 * cssH];
  }

  // pixels CSS -> point [x, y] à la hauteur h (0 : le sol), sur le rayon qui passe sous ce pixel ; écrit dans `sortie`
  function screenToGround(px, py, h = 0, sortie = [0, 0]) {
    const nx = px / cssW * 2 - 1, ny = 1 - py / cssH * 2;
    _a.set(nx, ny, -1).unproject(camera); _v.set(nx, ny, 1).unproject(camera);
    const t = (_a.y - h) / (_a.y - _v.y);
    sortie[0] = _a.x + (_v.x - _a.x) * t; sortie[1] = _a.z + (_v.z - _a.z) * t;
    return sortie;
  }

  // Étendue visible en unités, zoom de la caméra compris : [largeur, hauteur à l'écran] (au sol, la hauteur couvre le double).
  const visibleSize = () => [(camera.right - camera.left) / camera.zoom, (camera.top - camera.bottom) / camera.zoom];

  // Grossissement en plus de la vue (caméra du dernier kill : killcam.js) ; 1 : la vue normale.
  function setZoomEnPlus(m) {
    if (m === zoomEnPlus) return;
    zoomEnPlus = m; camera.zoom = zoomBase * m; camera.updateProjectionMatrix();
  }

  function setResolution(e) { echelle = e; resize(); }

  function setQuality(q) {
    const size = q === 'basse' ? 1024 : 2048;
    const sun = scene.getObjectByName('soleil');
    if (sun && sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    view.quality = q;
  }

  const view = { renderer, scene, camera, resize, follow, suivreDoux, decaler, setZoomEnPlus, zoomEnPlus: () => zoomEnPlus, groundToScreen, screenToGround, visibleSize, setQuality, setResolution, quality: 'haute', pixelRatio: 0, densiteMax: 2, petitEcran: false };
  resize();
  return view;
}
