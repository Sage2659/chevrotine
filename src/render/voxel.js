// Rendu voxel : tout ce qui est dessiné en 3D est fait de cubes de 5 cm (1,8 unité de jeu).
//
// ── PERSONNAGES : voxeliserPersonnage(character, { taille, yeux }) ────────────────────────────
// Transforme un personnage DÉJÀ habillé (outfits.js) en cubes, SANS toucher à son squelette. Chaque
// cube suit un seul os (poids 1) : animations, pose figée des cadavres et coupe d'un membre (os
// réduit à zéro) marchent comme sur le modèle d'origine. Étapes, en pose de liaison (mètres, Y haut,
// face +Z) :
//  1. chaque triangle visible (corps, extras) est échantillonné dans une grille ; un
//     cube prend l'os majoritaire de ses échantillons ; sa couleur est celle de la tenue calculée en
//     son centre quand le corps est coloré par zones (bords nets), sinon la couleur majoritaire ;
//  2. l'intérieur est rempli (sinon on verrait des trous aux articulations pliées) ;
//  3. les yeux sont posés à la main : trop petits et trop proches pour survivre à l'échantillonnage ;
//  4. une face n'est créée que si le voisin est vide ou suit un autre os.
// Les maillages d'origine sont masqués, pas retirés. La géométrie est mise en cache par tenue et par
// taille, partagée, JAMAIS libérée ; matériau unique materiauVoxel() (couleurs de sommets).
//
// ── OBJETS RIGIDES : voxelGroup(boites, taille = VOXEL_U) → BufferGeometry ────────────────────
// (armes, caisses, voitures, bâtiments, arbres…) À afficher avec materiauVoxel().
//  - boites : [{ x, y, z, w, h, d, couleur }], en UNITÉS DE JEU, comme `taille` ;
//  - x, y, z = coin MINIMUM de la boîte (pas son centre) ; w, h, d = étendue vers +X, +Y, +Z ;
//    Y vers le haut ; dans l'arène, X et Z Three = x et y du jeu ;
//  - l'origine (0, 0, 0) des boîtes reste l'origine de la géométrie : mettre y = 0 au sol, et
//    x = -w/2, z = -d/2 pour un objet centré. L'avant d'un personnage est +Z : même usage conseillé ;
//  - chaque bord est arrondi au plan de grille le plus proche (multiples de `taille`), donc des
//    boîtes accolées le restent ; une boîte fait toujours au moins 1 cube d'épaisseur. Pour un objet
//    symétrique, choisir des largeurs d'un nombre PAIR de cubes ;
//  - couleur : tout ce qu'accepte THREE.Color ('#rrggbb', 0xrrggbb, THREE.Color) ;
//    couleur: null RETIRE les cubes de la boîte (rainure, fenêtre, passage de roue) ;
//  - les boîtes sont peintes dans l'ordre : la dernière gagne là où elles se chevauchent ;
//  - les faces entre deux cubes du groupe sont supprimées ; celles du dessous, au sol, sont gardées ;
//  - la géométrie appartient à l'appelant : à mettre en cache et partager entre copies ;
//  - grand objet : passer un multiple de VOXEL_U comme `taille` (4 millions de cellules au plus).
import * as THREE from 'three';
import { percer } from './occlusion.js';

export const TAILLE_VOXEL = 0.05;                  // mètres — « fin », choix utilisateur
export const VOXEL_U = TAILLE_VOXEL * 36;          // 1,8 unité de jeu (36 = échelle des personnages, packs.js)
const MAX_CELLULES = 4e6;
const VARIATION = .07;                             // écart de teinte maximal d'un cube (± 7 %)
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// 4 coins de chaque face (repère du cube 0..1), sens direct vu de l'extérieur
const COINS = [
  [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]],
];
const DOIGTS = /^(thumb|index|middle|ring|pinky)_/;

// Os porteur d'un cube : doigts → main, orteils → pied (un doigt est plus petit qu'un cube).
function osPorteur(bones) {
  const parNom = new Map(bones.map((b, i) => [b.name, i]));
  return bones.map((b, i) => {
    const cote = b.name.endsWith('_r') ? '_r' : '_l';
    if (DOIGTS.test(b.name)) return parNom.get('hand' + cote) ?? i;
    if (b.name.startsWith('ball')) return parNom.get('foot' + cote) ?? i;
    return i;
  });
}

// Remplit une grille de cubes à partir de maillages.
// sources : [{ geometry, matrix, prio, joint(iSommet) → os, couleur(iSommet, out),
//              couleurCube?(os, x, y, z, out) }] ; là où deux sources se touchent, la plus grande
// `prio` gagne ; couleurCube (couleur au centre du cube) remplace le vote des couleurs de sommets.
// Renvoie { n:[nx,ny,nz], min:[x,y,z], taille, os:Int16Array (-1 = vide), rgb:Float32Array }.
export function voxeliser(sources, taille) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const pts = sources.map(s => {
    const p = s.geometry.attributes.position, out = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(s.matrix); v.toArray(out, i * 3); box.expandByPoint(v); }
    return out;
  });
  // une cellule vide tout autour ; grille centrée en X pour un personnage symétrique
  const cx = (box.min.x + box.max.x) / 2, demi = Math.ceil((box.max.x - box.min.x) / 2 / taille - 1e-6) + 1;
  const min = [cx - demi * taille, box.min.y - taille, box.min.z - taille];
  const haut = [box.max.x, box.max.y, box.max.z];
  const n = [demi * 2, 0, 0];
  for (const e of [1, 2]) n[e] = Math.ceil((haut[e] - min[e]) / taille - 1e-6) + 1;
  const N = n[0] * n[1] * n[2], id = (x, y, z) => x + n[0] * (y + n[1] * z);
  // points très légèrement rentrés : une surface posée pile sur un plan de grille reste à l'intérieur
  const centre = box.getCenter(new THREE.Vector3()).toArray(), dedans = 1 - 1e-4;
  for (const P of pts) for (let i = 0; i < P.length; i++) P[i] = centre[i % 3] + (P[i] - centre[i % 3]) * dedans;
  const votes = new Map(), c = [0, 0, 0], cell = [0, 0, 0];

  sources.forEach((s, si) => {
    const P = pts[si], ix = s.geometry.index, nt = (ix ? ix.count : P.length / 3) / 3;
    const dist = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    for (let t = 0; t < nt; t++) {
      const a = ix ? ix.getX(t * 3) : t * 3, b = ix ? ix.getX(t * 3 + 1) : t * 3 + 1, d = ix ? ix.getX(t * 3 + 2) : t * 3 + 2;
      const k = Math.max(1, Math.ceil(Math.max(dist(a, b), dist(a, d), dist(b, d)) / (taille * .45)));
      for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) {
        const u = i / k, w = j / k, q = 1 - u - w;
        for (let e = 0; e < 3; e++) cell[e] = Math.floor((P[a * 3 + e] * q + P[b * 3 + e] * u + P[d * 3 + e] * w - min[e]) / taille);
        const key = id(cell[0], cell[1], cell[2]);
        let vt = votes.get(key);
        if (!vt || s.prio > vt.source.prio) { vt = { source: s, os: new Map(), col: new Map() }; votes.set(key, vt); }
        if (s.prio < vt.source.prio) continue;
        const proche = q >= u && q >= w ? a : u >= w ? b : d, o = s.joint(proche);
        vt.os.set(o, (vt.os.get(o) || 0) + 1);
        if (vt.source.couleurCube) continue;
        s.couleur(proche, c);
        const hex = (Math.round(c[0] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[2] * 255);
        const cc = vt.col.get(hex); if (cc) cc.n++; else vt.col.set(hex, { n: 1, c: c.slice() });
      }
    }
  });

  const os = new Int16Array(N).fill(-1), rgb = new Float32Array(N * 3), surface = [];
  for (const [key, vt] of votes) {
    let m = -1, best = 0;
    for (const [o, x] of vt.os) if (x > m) { m = x; best = o; }
    if (vt.source.couleurCube) {
      const x = key % n[0], y = Math.floor(key / n[0]) % n[1], z = Math.floor(key / (n[0] * n[1]));
      vt.source.couleurCube(best, min[0] + (x + .5) * taille, min[1] + (y + .5) * taille, min[2] + (z + .5) * taille, c);
    } else {
      let bc = -1;
      for (const x of vt.col.values()) if (x.n > bc) { bc = x.n; for (let e = 0; e < 3; e++) c[e] = x.c[e]; }
    }
    os[key] = best; rgb.set(c, key * 3); surface.push(key);
  }
  // intérieur = ni surface, ni atteint depuis l'extérieur ; os et couleur du cube de surface voisin
  const dehors = new Uint8Array(N), pile = [0]; dehors[0] = 1;
  const voisins = (key, fn) => {
    const x = key % n[0], y = Math.floor(key / n[0]) % n[1], z = Math.floor(key / (n[0] * n[1]));
    for (const [dx, dy, dz] of DIRS) {
      const X = x + dx, Y = y + dy, Z = z + dz;
      if (X >= 0 && Y >= 0 && Z >= 0 && X < n[0] && Y < n[1] && Z < n[2]) fn(id(X, Y, Z));
    }
  };
  while (pile.length) voisins(pile.pop(), k => { if (!dehors[k] && os[k] < 0) { dehors[k] = 1; pile.push(k); } });
  for (let q = 0; q < surface.length; q++) voisins(surface[q], k => {
    if (os[k] >= 0 || dehors[k]) return;
    os[k] = os[surface[q]]; rgb.copyWithin(k * 3, surface[q] * 3, surface[q] * 3 + 3); surface.push(k);
  });
  return { n, min, taille, os, rgb };
}

// Maillage des faces visibles : une face n'existe que si le voisin est vide ou suit un autre os.
// inverse : matrice repère de la grille → repère local du maillage. skin = false : objet rigide. variation : écart de teinte par cube.
export function maillerVoxels(grille, inverse, { skin = true, variation = VARIATION } = {}) {
  const { n, min, taille, os, rgb } = grille, P = [], N = [], C = [], J = [], I = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(inverse);
  const normales = DIRS.map(d => v.fromArray(d).applyMatrix3(nm).normalize().toArray());
  const vide = (x, y, z) => x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2];
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) {
    const key = x + n[0] * (y + n[1] * z), o = os[key];
    if (o < 0) continue;
    // légère variation de teinte par cube : les cubes restent lisibles sur un aplat
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453, f = 1 + variation * (2 * (h - Math.floor(h)) - 1);
    for (let d = 0; d < 6; d++) {
      const X = x + DIRS[d][0], Y = y + DIRS[d][1], Z = z + DIRS[d][2];
      if (!vide(X, Y, Z) && os[X + n[0] * (Y + n[1] * Z)] === o) continue;
      const base = P.length / 3, nd = normales[d];
      for (const [a, b, c] of COINS[d]) {
        v.set(min[0] + (x + a) * taille, min[1] + (y + b) * taille, min[2] + (z + c) * taille).applyMatrix4(inverse);
        P.push(v.x, v.y, v.z); N.push(nd[0], nd[1], nd[2]);
        C.push(rgb[key * 3] * f, rgb[key * 3 + 1] * f, rgb[key * 3 + 2] * f);
        if (skin) J.push(o, 0, 0, 0);
      }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  if (skin) {
    const W = new Float32Array(J.length);
    for (let i = 0; i < W.length; i += 4) W[i] = 1;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  }
  g.setIndex(I);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

let materiau = null;
// Matériau unique de tous les cubes (couleurs de sommets) : partagé, ne jamais le libérer ni le modifier.
export function materiauVoxel() {
  if (!materiau) materiau = new THREE.MeshStandardMaterial({ name: 'voxel', vertexColors: true, roughness: .9, metalness: 0 });
  return materiau;
}

let perce = null;
// Lambert, comme les bâtiments : même aspect que le précédent, moins cher par pixel. Il s'efface devant le joueur et
// les ennemis cachés (occlusion.js) : décor seulement (arbres, haies, lampadaires…), jamais les voitures, les personnages ni
// les objets à ramasser. Partagé lui aussi.
export function materiauVoxelPerce() {
  if (!perce) perce = percer(new THREE.MeshLambertMaterial({ name: 'voxel percé', vertexColors: true }));
  return perce;
}

// Pose deux yeux sur la face avant de la tête (os `tete`), séparés d'au moins un cube.
// centres : [[x, y, z], [x, y, z]] en repère de grille. Œil sombre : un cube, dans
// le visage. Œil clair (ennemis) : 2 cubes de haut, en saillie d'un cube ; les têtes des ennemis sont
// penchées, c'est le dessus de l'œil que la caméra du jeu voit.
function poserYeux(grille, centres, tete, couleur, clairs) {
  const { n, min, taille, os, rgb } = grille;
  const plus = clairs ? 1 : 0;
  const col = centres.map(c => Math.floor((c[0] - min[0]) / taille)), y = Math.floor((centres[0][1] - min[1]) / taille);
  const avant = x => { for (let z = n[2] - 2; z > 0; z--) if (os[x + n[0] * (y + n[1] * z)] === tete) return z; return -1; };
  const [g, d] = col[0] < col[1] ? col : [col[1], col[0]];
  const xs = d - g < 2 && avant(g - 1) >= 0 && avant(d + 1) >= 0 ? [g - 1, d + 1] : [g, d];
  const z = Math.max(avant(xs[0]), avant(xs[1])), poses = [];
  if (z < 0) return poses;
  for (const x of xs) {
    for (let h = 0; h <= plus; h++) for (let s = 0; s <= plus && z + s < n[2]; s++) {
      const k = x + n[0] * (y + h + n[1] * (z + s));
      os[k] = tete; rgb.set(couleur, k * 3);
    }
    poses.push({ x, y, z: z + plus, os: tete });
  }
  return poses;
}

const cache = new Map();                           // tenue + taille + yeux → géométrie, jamais libérée

// Hauteur (pose de liaison) d'un maillage skinné.
function epaisseur(o) {
  const b = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.bindMatrix);
  return b.max.y - b.min.y;
}

// Grille d'un personnage, yeux posés : { grille, yeux: [{ x, y, z, os }] }.
function remplir(hote, skinnes, rigides, taille, yeux, clairs) {
  const bones = hote.skeleton.bones, porteur = osPorteur(bones), v = new THREE.Vector3();
  const indices = new Map(bones.map((b, i) => [b.name, i])), estOeil = o => /eye/i.test(o.material.name);
  const sources = [];
  for (const o of skinnes) {
    if (estOeil(o)) continue;
    const g = o.geometry, j = g.attributes.skinIndex, w = g.attributes.skinWeight, vc = o.material.vertexColors && g.attributes.color;
    // détail plus fin qu'un cube (sourcils) : il ne ferait que barrer les yeux
    if (o !== hote && epaisseur(o) < taille) continue;
    const uni = o.material.color.toArray(), zones = vc && g.userData.couleurEn;
    // les os d'un maillage secondaire peuvent être dans un autre ordre que ceux du corps
    const versHote = o.skeleton.bones.map(b => porteur[indices.get(b.name) ?? 0]);
    sources.push({
      geometry: g, matrix: o.bindMatrix, prio: o === hote ? 0 : 1,
      joint(i) { let b = 0, bw = -1; for (let k = 0; k < 4; k++) { const x = w.getComponent(i, k); if (x > bw) { bw = x; b = j.getComponent(i, k); } } return versHote[b]; },
      couleur(i, out) { if (vc) { out[0] = vc.getX(i); out[1] = vc.getY(i); out[2] = vc.getZ(i); } else { out[0] = uni[0]; out[1] = uni[1]; out[2] = uni[2]; } },
      couleurCube: zones ? (os, x, y, z, out) => zones(bones[os].name, [x, y, z], taille, out) : null,
    });
  }
  // extras : géométrie déjà en repère de liaison (attachToBone, outfits.js) ; le dernier ajouté gagne
  // (les bandes claires du gilet restent entières par-dessus l'orange)
  rigides.forEach((r, i) => {
    const uni = r.material.color.toArray(), o = porteur[bones.indexOf(r.parent)];
    sources.push({ geometry: r.geometry, matrix: new THREE.Matrix4(), prio: 2 + i, joint: () => o, couleur(_, out) { out[0] = uni[0]; out[1] = uni[1]; out[2] = uni[2]; } });
  });
  const grille = voxeliser(sources, taille);

  let poses = [];
  const oeil = skinnes.find(estOeil), tete = bones.findIndex(b => /^head$/i.test(b.name));
  if (oeil && tete >= 0) {
    const p = oeil.geometry.attributes.position, c = [[0, 0, 0, 0], [0, 0, 0, 0]], milieu = grille.min[0] + grille.n[0] / 2 * taille;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(oeil.bindMatrix);
      const m = c[v.x < milieu ? 0 : 1]; m[0] += v.x; m[1] += v.y; m[2] += v.z; m[3]++;
    }
    if (c[0][3] && c[1][3]) poses = poserYeux(grille, c.map(m => [m[0] / m[3], m[1] / m[3], m[2] / m[3]]), tete, new THREE.Color(yeux).toArray(), clairs);
  }
  return { grille, yeux: poses };
}
function construire(hote, ...reste) {
  const f = remplir(hote, ...reste), geometry = maillerVoxels(f.grille, hote.bindMatrix.clone().invert());
  geometry.name = 'voxel'; geometry.userData = f;
  return geometry;
}

// Maillages visibles d'un personnage ; hote : le corps, le plus grand maillage skinné.
function pieces(character) {
  const skinnes = [], rigides = [], nb = o => o.geometry.attributes.position.count;
  character.object3D.traverse(o => {
    if (!o.isMesh || o.userData.voxel) return;
    if (o.isSkinnedMesh) skinnes.push(o); else if (o.name.startsWith('extra:')) rigides.push(o);
  });
  if (!skinnes.length) throw new Error('Rendu voxel : aucun maillage skinné');
  return { skinnes, rigides, hote: skinnes.reduce((m, o) => (nb(o) > nb(m) ? o : m)) };
}
// Cubes du corps nu, sans tenue ni cheveux, à habiller cube par cube (look.js) : { grille, yeux, bones, inverse }.
// inverse : matrice à donner à maillerVoxels.
export function grilleCorps(character, taille = TAILLE_VOXEL) {
  const { skinnes, hote } = pieces(character);
  const f = remplir(hote, skinnes.filter(o => o === hote || /eye/i.test(o.material.name) && !/brow/i.test(o.name)), [], taille, '#1b1512', false);
  return { ...f, bones: hote.skeleton.bones.map(b => b.name), inverse: hote.bindMatrix.clone().invert() };
}

// Remplace l'affichage d'un personnage DÉJÀ habillé par un seul maillage de cubes (renvoyé).
// yeux : couleur des yeux ; une couleur claire (ennemis) donne des yeux plus grands, en saillie.
export function voxeliserPersonnage(character, { taille = TAILLE_VOXEL, yeux = '#1b1512' } = {}) {
  const { skinnes, rigides, hote } = pieces(character);
  // couleurs d'une tenue : dans la géométrie (zones) ou dans les matériaux (packs à matériaux nommés)
  const cle = [taille, yeux, ...[...skinnes, ...rigides].map(o => `${o.geometry.uuid}:${o.material.color.getHexString()}`)].join('|');
  if (!cache.has(cle)) cache.set(cle, construire(hote, skinnes, rigides, taille, yeux, new THREE.Color(yeux).getHSL({}).l > .3));
  return afficherVoxels(character, cache.get(cle));
}

// Affiche `geometry` (cubes suivant le squelette du personnage) à la place de ses maillages, qui sont masqués.
export function afficherVoxels(character, geometry) {
  const { skinnes, rigides, hote } = pieces(character), m = new THREE.SkinnedMesh(geometry, materiauVoxel());
  m.name = 'voxel'; m.userData.voxel = true;
  m.castShadow = m.receiveShadow = true;
  m.position.copy(hote.position); m.quaternion.copy(hote.quaternion); m.scale.copy(hote.scale);
  hote.parent.add(m);
  m.bind(hote.skeleton, hote.bindMatrix);
  // sphère large, valable pour toutes les poses : évite le calcul sommet par sommet à la 1re image
  m.boundingSphere = m.geometry.boundingSphere.clone(); m.boundingSphere.radius *= 1.6;
  for (const o of [...skinnes, ...rigides]) o.visible = false;
  return m;
}

// Objet rigide fait de cubes. Contrat complet : en-tête du fichier.
export function voxelGroup(boites, taille = VOXEL_U) {
  if (!(taille > 0)) throw new Error(`voxelGroup : taille invalide (${taille})`);
  const col = new THREE.Color();
  const cubes = boites.map(b => {
    const a = [b.x, b.y, b.z], e = [b.w, b.h, b.d];
    if (![...a, ...e].every(Number.isFinite) || e.some(t => t <= 0) || b.couleur === undefined) throw new Error(`voxelGroup : boîte invalide ${JSON.stringify(b)}`);
    const de = a.map(t => Math.round(t / taille));
    return { de, a: a.map((t, i) => Math.max(de[i] + 1, Math.round((t + e[i]) / taille))), couleur: b.couleur === null ? null : col.set(b.couleur).toArray() };
  });
  const pleines = cubes.filter(c => c.couleur);
  if (!pleines.length) throw new Error('voxelGroup : aucune boîte');
  const de = [0, 1, 2].map(i => Math.min(...pleines.map(c => c.de[i]))), fin = [0, 1, 2].map(i => Math.max(...pleines.map(c => c.a[i])));
  const n = fin.map((f, i) => f - de[i]), N = n[0] * n[1] * n[2];
  if (N > MAX_CELLULES) throw new Error(`voxelGroup : objet trop grand (${n.join(' × ')} cubes), augmenter la taille`);
  const os = new Int16Array(N).fill(-1), rgb = new Float32Array(N * 3);
  for (const c of cubes) {
    const [x0, y0, z0] = c.de.map((t, i) => Math.max(0, t - de[i])), [x1, y1, z1] = c.a.map((t, i) => Math.min(n[i], t - de[i]));
    for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const k = x + n[0] * (y + n[1] * z);
      if (c.couleur) { os[k] = 0; rgb.set(c.couleur, k * 3); } else os[k] = -1;
    }
  }
  return maillerVoxels({ n, min: de.map(t => t * taille), taille, os, rgb }, new THREE.Matrix4(), { skin: false });
}
