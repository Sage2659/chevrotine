// Aperçu de la personnalisation : le héros se tient droit sur un socle, dans une scène à part dessinée par le moteur de rendu du jeu
// (pas de second contexte WebGL), sur toute la toile ; le menu couvre la droite de l'écran.
//   createStudio(renderer) → { montrer(pack, look), image(dt, largeur, hauteur, cadre), fermer(), scene, camera }
//   montrer : crée le héros, puis n'échange que la géométrie quand le look change ; il revient de face, y reste FACE_S puis tourne ;
//   cadre { part, partH, vu } : milieu du personnage en fraction de la largeur et de la hauteur, unités visibles en hauteur ; fermer : libère le héros, garde le décor.
//   tourneur(personnage) → { os, tourner(os, axe, rad) } : tourne un os et ce qu'il porte autour d'un axe du personnage (x : sa gauche, y : haut, z : devant).
//   poseCalme(personnage) → respirer(t) : debout, bras le long du corps, hors de toute animation ; t en secondes.
import * as THREE from 'three';
import { createCharacter } from './characters.js';
import { preparerLook } from './look.js';
import { EMPILE } from '../menu.js';
import { VOXEL_U, voxelGroup, materiauVoxel, afficherVoxels } from './voxel.js';

const HAUT_VU = 94, TOUR_S = 14, FACE_S = 3, DEPART = -.3;   // unités visibles en hauteur ; s par tour ; s de face ; angle de face (rad)

// Rotations [axe, degrés] dans le repère du personnage, depuis la pose en T ; côté gauche, le droit est son miroir.
const CALME = { thigh: [['z', 3]], upperarm: [['z', -74], ['x', 6]], lowerarm: [['z', -7], ['x', -16]], hand: [['z', 8]] };
const axes = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
export function tourneur(ch) {
  ch.object3D.updateWorldMatrix(true, true);
  const inv = ch.object3D.getWorldQuaternion(new THREE.Quaternion()).invert(), os = {};
  ch.object3D.traverse(o => { if (o.isBone) os[o.name] = o; });
  function tourner(o, axe, rad) {
    const parent = o.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv), q = new THREE.Quaternion().setFromAxisAngle(axes[axe], rad);
    o.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent)); o.updateWorldMatrix(false, true);
  }
  return { os, tourner };
}
export function poseCalme(ch) {
  ch.lacher(); const { os, tourner } = tourneur(ch);
  for (const nom in CALME) for (const [cote, s] of [['_l', 1], ['_r', -1]]) for (const [axe, deg] of CALME[nom]) tourner(os[nom + cote], axe, deg * (axe === 'z' ? s : 1) * Math.PI / 180);
  const bouge = [['spine_02', .012, 0], ['upperarm_l', .015, .4], ['upperarm_r', .015, .4], ['Head', .012, 1.2]].map(([n, a, d]) => ({ o: os[n], a, d, q: os[n].quaternion.clone() }));
  const _q = new THREE.Quaternion();
  return t => { for (const b of bouge) b.o.quaternion.copy(b.q).multiply(_q.setFromAxisAngle(axes.x, b.a * Math.sin(t * 1.7 - b.d))); };
}

function geometrieSocle() {
  const u = VOXEL_U, R = 18, b = [];
  for (let z = -R; z < R; z++) {
    const w = r => Math.round(Math.sqrt(Math.max(0, r * r - (z + .5) ** 2))), a = w(R), i = w(R - 2);
    if (a) b.push({ x: -a * u, y: -3 * u, z: z * u, w: 2 * a * u, h: 3 * u, d: u, couleur: '#3a3e47' });
    if (i) b.push({ x: -i * u, y: -u, z: z * u, w: 2 * i * u, h: u, d: u, couleur: '#4c515c' });
  }
  return voxelGroup(b, u);
}

// Cadre du personnage selon la place laissée par le menu (panneau : son rectangle à l'écran, px CSS). Fenêtre large : à gauche, à 32 %,
// décalé si le menu le toucherait. Fenêtre étroite (EMPILE, menu.js) : au-dessus du menu, réduit à la hauteur libre.
const PART = .32, DEMI_LARG = 21;                            // DEMI_LARG : demi-largeur du socle et des bras (unités)
export function cadreLook(largeur, hauteur, panneau) {
  if (largeur / hauteur <= EMPILE) return { part: .5, partH: panneau.top / 2 / hauteur, vu: HAUT_VU * hauteur / Math.max(1, panneau.top) };
  const demi = DEMI_LARG * hauteur / HAUT_VU;
  if (PART * largeur + demi <= panneau.left) return { part: PART, partH: .5, vu: HAUT_VU };
  return { part: panneau.left / 2 / largeur, partH: .5, vu: HAUT_VU * Math.max(1, demi * 2 / panneau.left) };
}

const VITESSE_MAIN = 4, TENU_MAIN_S = 2.5;        // rad/s au stick à fond ; s avant que le tour automatique reprenne
export function createStudio(renderer) {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  scene.background = new THREE.Color(0x24272e);
  const soleil = new THREE.DirectionalLight(0xfff2dd, 2.1), contre = new THREE.DirectionalLight(0x9fc4ff, .9), face = new THREE.DirectionalLight(0xffe9d2, .7), s = soleil.shadow;
  soleil.position.set(-110, 150, 210); face.position.set(60, 40, 300); contre.position.set(120, 90, -160); soleil.castShadow = true; s.mapSize.set(1024, 1024); s.bias = -.0005;
  Object.assign(s.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 600 });
  const socle = new THREE.Mesh(geometrieSocle(), materiauVoxel()); socle.receiveShadow = true;
  scene.add(new THREE.AmbientLight(0xffffff, 1), soleil, contre, face, socle);
  camera.position.set(0, 33 + 62, 340); camera.lookAt(0, 33, 0);
  let heros = null, maille = null, tenu = null, respirer = null, t = 0, tour = DEPART, attente = FACE_S, manuel = 0, tenuMain = 0;
  return {
    scene, camera,
    montrer(pack, look) {
      const neuf = preparerLook(pack, look);
      if (!heros) {
        heros = createCharacter(pack, 'hero', 'look'); maille = afficherVoxels(heros, neuf.geometry);
        respirer = poseCalme(heros); scene.add(heros.object3D); tour = DEPART;
      } else { maille.geometry = neuf.geometry; maille.boundingSphere = neuf.geometry.boundingSphere.clone(); maille.boundingSphere.radius *= 1.6; }
      if (tenu) tenu.liberer();
      tenu = neuf; attente = FACE_S;
    },
    // Stick droit de la manette (−1 à 1) : le joueur fait tourner le personnage ; lâché, il reste ainsi TENU_MAIN_S puis reprend son tour.
    tourner(v) { manuel = Math.abs(v) > .05 ? v : 0; },
    image(dt, largeur, hauteur, { part = .5, partH = .5, vu = HAUT_VU } = {}) {
      if (heros) {
        t += dt; respirer(t);
        if (manuel) { tour += manuel * VITESSE_MAIN * dt; tenuMain = TENU_MAIN_S; attente = 0; }
        else if (tenuMain > 0) tenuMain -= dt;
        else if (attente > 0) { attente -= dt; const e = Math.atan2(Math.sin(tour - DEPART), Math.cos(tour - DEPART)); tour = DEPART + e * Math.exp(-6 * dt); }
        else tour += dt * Math.PI * 2 / TOUR_S;
        heros.object3D.rotation.y = tour;
      }
      const l = vu * largeur / hauteur;
      camera.left = -l * part; camera.right = l * (1 - part); camera.top = vu * partH; camera.bottom = -vu * (1 - partH); camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    fermer() { if (heros) heros.dispose(); if (tenu) tenu.liberer(); heros = maille = tenu = null; },
  };
}
