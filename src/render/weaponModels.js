// Les onze armes du héros, la grenade et ce qu'il porte à deux mains (glacière, propane, barricade), en petits cubes (CUBE_ARME). Dessins originaux, sans marque.
//
// buildWeaponModel(id) → THREE.Group neuf, à accrocher où l'on veut ; géométries et matériau PARTAGÉS (cache par pièce),
// jamais libérés. Unités de jeu (36 = 1 m) ; origine = creux de la main droite ; canon ou lame vers +Z, Y en haut, gauche du
// héros = +X. userData :
//  - arme : id ; longueur : étendue en Z ;
//  - muzzle : Object3D au bout du canon (batte et katana : au bout de l'arme) ;
//  - grip2 : Object3D dans le creux de la main gauche, ou null (pistolets akimbo : un modèle par main) ;
//  - bascule : Group des canons qui s'ouvrent autour de leur charnière (double canon : rotation.x > 0 = ouvert), ou null.
import * as THREE from 'three';
import { voxelGroup, materiauVoxel, VOXEL_U } from './voxel.js';

export const CUBE_ARME = VOXEL_U / 2;              // 2,5 cm : deux fois plus fin que les personnages

const NOIR = '#30353c', METAL = '#626b77', ACIER = '#a3adb9', CLAIR = '#c9d0d8', BLANC = '#e9edf1';
const BOIS = '#8f5a2c', BOIS_CLAIR = '#c08a4c', BOIS_FONCE = '#5f3a1c', ROUGE = '#d2352b', JAUNE = '#f2c230';

// Boîte en nombres de cubes : w centré sur x ; y et z = bord bas et bord arrière.
const b = (y, h, z, d, couleur, w = 2, x = 0) => ({ x: x - w / 2, y, z, w, h, d, couleur });
// Tranche ronde de rayon 2 ou 3 cubes, axe Z.
const rond = (r, z, d, couleur) => r < 3 ? [b(-2, 4, z, d, couleur, 4)] : [b(-3, 6, z, d, couleur, 4), b(-2, 4, z, d, couleur, 6)];

// Chaque modèle : { boites, muzzle: [x, y, z], grip2: [x, y, z] | null, bascule: { boites, charniere: [x, y, z] } | absent }, en cubes.
const MODELES = {
  bat: {                                           // bois clair, fil de fer barbelé autour du bout
    boites: [b(-2, 4, -9, 1, BOIS_FONCE, 4), b(-1, 2, -8, 13, NOIR), b(-1, 2, 5, 5, BOIS), ...rond(2, 10, 6, BOIS_CLAIR), ...rond(3, 16, 13, BOIS_CLAIR), ...rond(2, 29, 1, BOIS),
      ...[17, 20, 23, 26].flatMap((z, i) => [b(-3, 6, z, 1, METAL, 6), b(i % 2 ? 1 : -2, 1, z, 1, BLANC, 1, 3.5), b(i % 2 ? -2 : 1, 1, z, 1, BLANC, 1, -3.5),
        b(3, 1, z, 1, BLANC, 1, i % 2 ? 1.5 : -.5), b(-4, 1, z, 1, BLANC, 1, i % 2 ? -.5 : 1.5)])],
    muzzle: [0, 0, 30], grip2: [0, 0, -6],
  },
  pistol: {
    boites: [b(-3, 4, -1, 2, NOIR), b(1, 1, -2, 8, NOIR), b(2, 2, -2, 9, ACIER), b(2, 2, 0, 2, METAL),
      b(-1, 1, 1, 3, NOIR), b(0, 1, 3, 1, NOIR), b(4, 1, 5, 1, NOIR)],
    muzzle: [0, 3, 7], grip2: [1, -1, 0],
  },
  dual: {                                          // un exemplaire dans chaque main
    boites: [b(-3, 4, -1, 2, BOIS), b(-5, 2, -1, 2, JAUNE), b(1, 1, -2, 8, METAL), b(2, 2, -2, 9, CLAIR),
      b(2, 2, 5, 1, ROUGE), b(-1, 1, 1, 3, METAL), b(0, 1, 3, 1, METAL)],
    muzzle: [0, 3, 7], grip2: null,
  },
  double: {                                        // canons côte à côte, courts, qui basculent pour recharger
    boites: [b(-2, 4, -12, 3, BOIS, 4), b(-1, 4, -9, 4, BOIS, 4), b(-1, 4, -5, 3, BOIS, 2), b(-3, 4, -1, 2, BOIS), b(1, 4, -3, 7, METAL, 6),
      b(5, 1, -2, 3, NOIR), b(-1, 1, 1, 3, NOIR), b(0, 1, 3, 1, NOIR)],
    bascule: { charniere: [0, 1, 4], boites: [b(2, 3, 4, 16, ACIER, 2, -2), b(2, 3, 4, 16, ACIER, 2, 2), b(2, 2, 4, 16, NOIR), b(3, 1, 4, 1, ROUGE, 2, -2), b(3, 1, 4, 1, ROUGE, 2, 2),
      b(0, 2, 5, 8, BOIS_CLAIR, 6), b(4, 1, 19, 1, JAUNE)] },
    muzzle: [0, 3.5, 20], grip2: [0, 0, 9],
  },
  katana: {                                        // tranchant vers −Y, pointe relevée vers le dos de la lame
    boites: [b(-1, 2, -9, 1, JAUNE), b(-1, 2, -8, 13, NOIR), ...[-7, -4, -1, 2].map(z => b(-1, 2, z, 1, ROUGE)),
      b(-2, 4, 5, 1, JAUNE, 6), b(-3, 6, 5, 1, JAUNE, 4), b(-1, 2, 6, 2, JAUNE),
      ...[[8, 10, -1], [18, 9, 0], [27, 6, 1]].flatMap(([z, d, y]) => [b(y, 1, z, d, BLANC, 1, .5), b(y + 1, 2, z, d, ACIER, 1, .5)]),
      b(3, 1, 33, 1, BLANC, 1, .5), b(4, 1, 33, 2, ACIER, 1, .5)],
    muzzle: [0, 4, 35], grip2: [0, 0, -6],
  },
  pied: {                                          // pied de biche rouge : barre, crochet fendu au bout, talon plat
    boites: [b(-2, 1, -8, 2, ACIER), b(-1, 2, -7, 28, ROUGE), b(-1, 2, -7, 6, NOIR, 3), b(1, 2, 20, 2, ROUGE), b(3, 2, 21, 2, ROUGE), b(5, 2, 21, 1, ROUGE),
      b(6, 2, 18, 3, ROUGE), b(5, 1, 16, 2, ACIER), b(5, 1, 16, 1, NOIR, 1)],
    muzzle: [0, 5, 23], grip2: [0, 0, -4],
  },
  couteau: {                                       // petit couteau de chasse : manche noir, garde, lame courte, tranchant vers −Y
    boites: [b(-1, 2, -5, 6, NOIR), b(-1, 2, -5, 1, METAL), b(-2, 4, 1, 1, METAL, 3), b(-1, 2, 2, 8, ACIER, 1), b(-2, 1, 2, 7, BLANC, 1), b(0, 1, 10, 1, ACIER, 1)],
    muzzle: [0, 0, 11], grip2: null,
  },
  grenade: {                                       // grenade quadrillée, cuillère et goupille : celle que l'on voit voler (props.js)
    boites: [b(-3, 7, -3, 6, '#5f7040', 6), b(-3.2, 7, -1, 2, '#46542f', 6.4), b(-1, 1, -3.2, 6.4, '#46542f', 6.4), b(2, 1, -3.2, 6.4, '#46542f', 6.4), b(4, 2, -1.5, 3, ACIER, 3), b(1, 5, 3, 1, ACIER, 2), b(5, 1, -3, 2, JAUNE, 1, 2)],
    muzzle: [0, 0, 4], grip2: null,
  },
  glaciere: {                                      // pas une arme : la glacière de médicaments, une main à chaque poignée (sim/porter.js)
    boites: [b(-14, 14, -8, 16, ROUGE, 24, 13), b(-13, 2, -8.5, 17, '#a92a22', 24.5, 13), b(0, 3, -8.5, 17, BLANC, 25, 13), b(3, 1, -5, 10, CLAIR, 18, 13), b(-1, 2, -3, 6, METAL, 2, 0), b(-1, 2, -3, 6, METAL, 2, 26),
      b(-10, 8, 8, .6, BLANC, 9, 13), b(-7.4, 2.8, 8.4, .6, ROUGE, 7, 13), b(-9.2, 6.4, 8.4, .6, ROUGE, 2.8, 13), b(3.6, .8, -2, 4, ROUGE, 9, 13), b(3.8, .8, -4.5, 9, ROUGE, 3, 13)],
    muzzle: [13, 0, 9], grip2: [26, 0, 0],
  },
  propane: {                                       // port : bouteille de propane, tenue par les flancs
    boites: [b(-12, 2, -7, 14, '#8d9298', 14, 11), b(-10, 20, -8, 16, '#e6e2d6', 20, 11), b(-10, 20, -10, 20, '#e6e2d6', 16, 11), b(10, 3, -7, 14, '#cfcabb', 16, 11), b(13, 5, -2, 4, METAL, 4, 11), b(13, 7, -7, 1.6, '#cfcabb', 12, 11), b(13, 7, 5.4, 1.6, '#cfcabb', 12, 11), b(-3, 6, 10, .6, ROUGE, 14, 11)],
    muzzle: [11, 0, 11], grip2: [22, 0, 0],
  },
  barriere: {                                      // port : barricade de planches, portée devant lui
    boites: [b(-16, 34, 2, 3, BOIS_FONCE, 4, -8), b(-16, 34, 2, 3, BOIS_FONCE, 4, 32), b(-12, 7, 5, 2, BOIS_CLAIR, 56, 12), b(-3, 7, 5, 2, BOIS, 54, 12), b(6, 7, 5, 2, BOIS_CLAIR, 56, 11), b(-10, 3, 7, .6, JAUNE, 12, 12)],
    muzzle: [12, 0, 8], grip2: [25, 0, 0],
  },
  hache: {                                         // hache de pompier : manche clair, fer rouge, tranchant vers −Y, pic vers +Y
    boites: [b(-1, 2, -10, 1, NOIR), b(-1, 2, -9, 33, BOIS_CLAIR), b(-1, 2, -9, 7, NOIR, 3), b(-3, 6, 20, 5, ROUGE, 3), b(-6, 3, 19, 7, ROUGE, 2),
      b(-8, 2, 18, 9, ACIER, 2), b(-9, 1, 19, 7, CLAIR, 1), b(3, 3, 21, 3, ROUGE, 2), b(6, 2, 21, 2, METAL, 1), b(3, 1, 25, 1, ROUGE, 3)],
    muzzle: [0, -2, 27], grip2: [0, 0, -6],
  },
  barre: {                                         // barre de fer crénelée, poignée entourée de chatterton
    boites: [b(-1, 2, -9, 40, METAL), b(-1, 2, -9, 9, NOIR, 3), ...[3, 8, 13, 18, 23, 28].map(z => b(-1.5, 3, z, 1, ACIER, 3)), b(-1, 2, 31, 1, ACIER, 2)],
    muzzle: [0, 0, 32], grip2: [0, 0, -6],
  },
  shotgun: {                                       // canon long, chargeur tubulaire dessous, bois clair
    boites: [b(-1, 3, -11, 3, BOIS), b(0, 3, -8, 5, BOIS), b(-1, 3, -3, 4, BOIS), b(1, 4, -3, 10, METAL, 4),
      b(3, 2, 7, 18, ACIER), b(1, 2, 7, 15, NOIR), b(0, 3, 10, 8, BOIS_CLAIR, 4), b(2, 1, 0, 3, ROUGE, 4), b(5, 1, 23, 1, JAUNE)],
    muzzle: [0, 4, 25], grip2: [0, 0, 13],
  },
  autoshotgun: {                                   // chargeur tambour, canon court et large
    boites: [b(-3, 4, -1, 2, NOIR), b(-1, 5, -11, 2, NOIR), b(0, 4, -9, 6, METAL), b(1, 4, -4, 14, METAL, 4),
      b(5, 2, -2, 10, NOIR), b(7, 1, -2, 10, ROUGE), b(-6, 7, 3, 5, NOIR, 6), b(-5, 5, 2, 7, NOIR, 6), b(-4, 3, 2, 7, ROUGE, 8),
      b(1, 4, 10, 7, NOIR, 6), b(2, 3, 17, 4, ACIER, 4), b(1, 5, 20, 2, NOIR, 6)],
    muzzle: [0, 3, 22], grip2: [0, 0, 13],
  },
  // ---------- mode duel : le mur des armes (sim/duel.js) ----------
  m1911: {                                         // pistolet d'acier bruni, plaquettes de bois
    boites: [b(-4, 5, -1, 3, NOIR), b(-4, 4, -.5, 2, BOIS, 2.6), b(1, 1, -2, 9, METAL), b(2, 2, -3, 11, '#4a525d'), b(3, 1, -3, 11, METAL), b(1, 1, -4, 1, METAL),
      b(-1, 1, 2, 3, METAL), b(0, 1, 4, 1, METAL), b(4, 1, 7, 1, NOIR), b(4, 1, -3, 1, NOIR)],
    muzzle: [0, 3, 8], grip2: [1, -1, 0],
  },
  deagle: {                                        // gros pistolet chromé, canon carré
    boites: [b(-5, 6, -2, 3, NOIR), b(1, 1, -3, 13, ACIER), b(2, 3, -3, 15, CLAIR, 3), b(4, 1, 0, 12, BLANC, 1), b(2, 2, -3, 3, ACIER, 3.4), b(-1, 1, 1, 4, ACIER), b(0, 1, 4, 1, ACIER), b(5, 1, 11, 1, NOIR, 1), b(5, 1, -2, 1, NOIR)],
    muzzle: [0, 3.5, 12], grip2: [1, -1, 0],
  },
  spas: {                                          // fusil de police noir : crosse repliable en tôle, poignée, protège-canon ajouré
    boites: [b(5, 1, -11, 12, METAL), b(-2, 7, -12, 1, METAL, 4), b(-3, 4, -1, 2, NOIR), b(1, 4, -3, 13, NOIR, 4), b(2, 1, -1, 8, METAL, 4.4), b(3, 2, 10, 15, METAL), b(1, 2, 10, 14, NOIR), b(5, 1, 10, 13, '#3d444d', 4),
      ...[11, 14, 17, 20].map(z => b(5, 1, z, 1, ACIER, 2)), b(0, 4, 11, 7, '#3d444d', 5), ...[12, 14, 16].map(z => b(0, 4, z, .6, NOIR, 5.4)), b(-1, 1, 1, 3, NOIR), b(6, 1, 23, 1, ROUGE)],
    muzzle: [0, 4, 25], grip2: [0, 0, 14],
  },
  verrou: {                                        // carabine de chasse : fût de noyer, canon long, levier à droite
    boites: [b(-3, 5, -15, 5, BOIS, 3), b(-3, 5, -16, 1, NOIR, 3), b(-1, 4, -10, 5, BOIS, 3), b(-2, 3, -5, 4, BOIS), b(0, 3, -2, 19, BOIS, 3), b(0, 1, -2, 19, BOIS_FONCE, 3.4), b(3, 2, -4, 11, METAL), b(3, 1, 7, 21, ACIER), b(3, 2, 7, 4, METAL),
      b(3, 1, -2, 1, CLAIR, 3, -2), b(2, 1, -2, 1, CLAIR, 1, -4), b(-1, 1, 0, 3, NOIR), b(4, 1, 26, 1, NOIR, 1), b(5, 1, 3, 1, NOIR)],
    muzzle: [0, 3.5, 28], grip2: [0, 0, 11],
  },
  sniper: {                                        // fusil de précision vert armée, grosse lunette, frein de bouche, bipied replié
    boites: [b(-3, 6, -15, 6, '#5d6b45', 3), b(-3, 6, -16, 1, NOIR, 3), b(3, 1, -13, 5, '#46542f', 3), b(0, 3, -9, 5, '#5d6b45', 3), b(-3, 4, -2, 3, '#5d6b45'), b(0, 3, -4, 19, '#5d6b45', 4), b(3, 2, -4, 13, NOIR), b(3, 2, 9, 19, METAL), b(2, 3, 28, 4, NOIR, 3),
      b(-3, 3, 2, 4, NOIR), b(6, 3, -4, 12, NOIR, 3), b(5, 1, -2, 1, METAL), b(5, 1, 5, 1, METAL), b(5.6, 4, 6, 4, NOIR, 4), b(6, 3, -6, 2, NOIR, 4), b(6.4, 2, 10, .6, '#6fb7d6', 2), b(9, 1, 1, 2, METAL), b(3, 1, -2, 1, CLAIR, 3, -2), b(-1, 1, 11, 9, METAL, 1, 1.5), b(-1, 1, 11, 9, METAL, 1, -1.5)],
    muzzle: [0, 4, 32], grip2: [0, 0, 10],
  },
};

const cache = new Map();                           // nom de pièce → géométrie, jamais libérée
function geometrie(cle, boites) {
  if (!cache.has(cle)) {
    const U = CUBE_ARME;
    cache.set(cle, voxelGroup(boites.map(o => ({ x: o.x * U, y: o.y * U, z: o.z * U, w: o.w * U, h: o.h * U, d: o.d * U, couleur: o.couleur })), U));
  }
  return cache.get(cle);
}
function piece(cle, boites) {
  const m = new THREE.Mesh(geometrie(cle, boites), materiauVoxel());
  m.name = 'arme:' + cle; m.castShadow = m.receiveShadow = true;
  return m;
}
function repere(g, nom, p) {
  const o = new THREE.Object3D(); o.name = nom; o.position.fromArray(p).multiplyScalar(CUBE_ARME); g.add(o);
  return o;
}

export function buildWeaponModel(id) {
  const m = Object.hasOwn(MODELES, id) ? MODELES[id] : null;
  if (!m) throw new Error(`Arme sans modèle : ${id}`);
  const g = new THREE.Group(); g.name = 'arme:' + id;
  g.add(piece(id, m.boites));
  let bascule = null;
  if (m.bascule) {
    bascule = new THREE.Group(); bascule.name = 'bascule'; bascule.position.fromArray(m.bascule.charniere).multiplyScalar(CUBE_ARME);
    const canons = piece(id + ':bascule', m.bascule.boites); canons.position.copy(bascule.position).negate();
    bascule.add(canons); g.add(bascule);
  }
  const taille = new THREE.Box3().setFromObject(g);
  g.userData = { arme: id, longueur: taille.max.z - taille.min.z, muzzle: repere(g, 'muzzle', m.muzzle), grip2: m.grip2 ? repere(g, 'grip2', m.grip2) : null, bascule };
  return g;
}

// Construit d'avance les géométries (une fois par page) : aucun à-coup à la première sélection.
export function prechargerArmes() {
  for (const id in MODELES) { const m = MODELES[id]; geometrie(id, m.boites); if (m.bascule) geometrie(id + ':bascule', m.bascule.boites); }
}
// Nombre d'armes dont la géométrie est déjà construite.
export function armesPretes() { return Object.keys(MODELES).filter(id => cache.has(id)).length; }

// L'arme de profil, canon ou lame à droite, pour l'inventaire et la roulette des casiers (inventaireEcran.js, butinEcran.js) : un <canvas>, un cube = px pixels.
// ombre : silhouette unie de cette couleur.
export function profilArme(id, px = 6, ombre = null) {
  const m = MODELES[id], l = [...m.boites, ...(m.bascule ? m.bascule.boites : [])].sort((a, b) => (a.x + a.w) - (b.x + b.w));
  const z0 = Math.min(...l.map(b => b.z)), z1 = Math.max(...l.map(b => b.z + b.d)), y0 = Math.min(...l.map(b => b.y)), y1 = Math.max(...l.map(b => b.y + b.h));
  const cv = document.createElement('canvas'); cv.width = Math.ceil((z1 - z0) * px); cv.height = Math.ceil((y1 - y0) * px); cv.className = 'profil';
  const c = cv.getContext('2d'), k = new THREE.Color();
  for (const b of l) for (let y = b.y; y < b.y + b.h; y++) for (let z = b.z; z < b.z + b.d; z++) {
    const f = .9 + .1 * (((z * 7 + y * 13) % 5 + 5) % 5) / 4 + (y === b.y + b.h - 1 ? .14 : 0) - (y === b.y ? .12 : 0);   // dessus clair, dessous sombre
    c.fillStyle = ombre || `#${k.set(b.couleur).multiplyScalar(f).getHexString()}`; c.fillRect((z - z0) * px, (y1 - y - 1) * px, px + .5, px + .5);
  }
  return cv;
}
