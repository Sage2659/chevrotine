// Tenues (planche A) : recoloration des personnages + accessoires (« extras »).
//
// Deux modes, choisis par le descripteur de rôle (`desc.recolor`, voir packs.js) :
//  1. Zones (pack réaliste, un seul matériau texturé pour tout le corps) :
//     `recolor.corps` = nom du matériau du corps, `recolor.zones` = zone → clé de couleur.
//     Chaque sommet est classé par l'os qui pèse le plus dans son skinning (tete, torse, bras…),
//     puis reçoit une couleur de sommet. `recolor.motifs` ajoute des motifs (devant ouvert,
//     rayures, bandes) calculés sur la position du sommet en pose de liaison (pose en T, mètres,
//     Y en haut, face vers +Z).
//     → une GÉOMÉTRIE clonée (attributs partagés sauf `color`) et un MATÉRIAU cloné
//       (vertexColors, texture d'albédo retirée) par (géométrie source, tenue) : mis en cache,
//       partagés par tous les personnages de la même tenue, jamais modifiés après création.
//  2. Matériaux nommés (packs à matériaux séparés, ex. futur pack Quaternius) : toute autre clé
//     de `recolor` est un nom de matériau → clé de couleur ; le matériau est cloné (cache par
//     matériau source + tenue) et sa couleur remplacée ; sa texture d'albédo et ses couleurs de
//     sommets sont retirées (teinte affichée = hex), sauf { couleur, garderTexture: true }.
// Une seule tenue par personnage : un second applyOutfit lève une erreur.
// Une valeur de couleur est soit une clé de la table OUTFITS[tenue], soit un hex littéral '#rrggbb'.
//
// Extras (`desc.extras`) : 'capuche' et 'gilet' sont de petits maillages rigides accrochés à un
// os du squelette cloné ; 'mariniere' et 'bandes' sont des motifs ajoutés à la recoloration par
// zones (ignorés, avec un avertissement, sur un pack sans zones). Sur un pack à matériaux nommés,
// 'capuche' et 'gilet' s'accrochent au plus grand maillage skinné (boîtes de zones déduites du
// squelette ; `desc.extraBones` renomme les os d'accroche spine_01 / spine_03 au besoin).
// Coiffes et accessoires (ACCESSOIRES), mêmes accroches, leur couleur sous leur propre nom dans la tenue : casquette, casque (casqueDur, casqueVelo),
// casquePompier, casqueFoot, chapeau, cheveuxLongs, queue, chignon, barbe, sac, sacIso, sacoche, jupe, epaulieres.
// Motifs : 'tranche' (bande horizontale, de … à : fractions de la zone), 'taches' (part : proportion tachée ; grain : leur taille en m).
// 'pustules' (cracheur) : bulles acides, même mécanisme. `desc.ventre` gonfle le bas du torse (gonflerVentre).
//
// Libération : applyOutfit renvoie { dispose, verifier } et enchaîne aussi son dispose dans
// character.dispose() — retirer les extras suffit (géométries/matériaux d'extras partagés au
// niveau du module, géométries/matériaux de tenue en cache : jamais libérés, 4 tenues au plus).
import * as THREE from 'three';
import { OUTFITS } from './packs.js';

export const ZONES = ['tete', 'torse', 'bras', 'avantbras', 'mains', 'bassin', 'cuisses', 'mollets', 'pieds'];
const RESERVES = new Set(['corps', 'zones', 'motifs']);
const FINGERS = /^(thumb|index|middle|ring|pinky)_/;

// Zone d'un os (noms du squelette UE/Quaternius à 65 os). Inconnu → 'torse'.
export function zoneOfBone(name) {
  const n = String(name || '').toLowerCase();
  if (n === 'head' || n.startsWith('neck')) return 'tete';
  if (n.startsWith('hand') || FINGERS.test(n)) return 'mains';
  if (n.startsWith('upperarm')) return 'bras';
  if (n.startsWith('lowerarm')) return 'avantbras';
  if (n.startsWith('thigh')) return 'cuisses';
  if (n.startsWith('calf')) return 'mollets';
  if (n.startsWith('foot') || n.startsWith('ball')) return 'pieds';
  if (n === 'pelvis' || n === 'root') return 'bassin';
  return 'torse'; // spine_0x, clavicle_x
}

// Clé de couleur ou hex littéral → '#rrggbb' (minuscules). Erreur si inconnue.
export function resolveColour(value, table) {
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  const hex = table && table[value];
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Couleur inconnue : ${value}`);
  return hex.toLowerCase();
}

// Motifs des extras « peints » (clés de couleur de la tenue).
export const EXTRA_MOTIFS = {
  mariniere: { type: 'rayures', zones: ['torse'], devant: 0.8, couleurs: ['mariniere', 'rayure'], pas: 0.09 },
  bandes: { type: 'bande', zones: ['bras', 'avantbras'], couleur: 'bande', seuil: 0.2 },
};

function inFront(p, box, largeur) {
  const cx = (box.min[0] + box.max[0]) / 2, cz = (box.min[2] + box.max[2]) / 2;
  const hw = (box.max[0] - box.min[0]) / 2;
  return p[2] > cz && Math.abs(p[0] - cx) < largeur * hw;
}

// Couleur (hex) d'un sommet : zone de base puis motifs dans l'ordre. p = [x, y, z] en pose de
// liaison ; boxes = { zone: { min:[x,y,z], max:[x,y,z] } } ; motifs = liste (voir EXTRA_MOTIFS).
export function colourForVertex(zone, p, zones, motifs, table, boxes) {
  let hex = resolveColour(zones[zone], table);
  for (const m of motifs) {
    if (!m.zones.includes(zone)) continue;
    const box = boxes[zone];
    if (m.type === 'devant') {
      // plancher / plafond : bornes en hauteur, en fraction de la zone (tablier)
      const h = (p[1] - box.min[1]) / (box.max[1] - box.min[1]);
      if (h < (m.plancher ?? -1) || h > (m.plafond ?? 2)) continue;
      if (inFront(p, box, m.largeur)) hex = resolveColour(m.couleur, table);
    } else if (m.type === 'rayures') {
      if (m.devant && !inFront(p, box, m.devant)) continue;
      const i = Math.floor(p[1] / (m.pas / 2));
      hex = resolveColour(m.couleurs[((i % 2) + 2) % 2], table);
    } else if (m.type === 'calotte') {
      // cheveux courts : haut du crâne (sauf le front) + arrière de la tête
      const h = box.max[1] - box.min[1], cz = (box.min[2] + box.max[2]) / 2, hz = (box.max[2] - box.min[2]) / 2;
      const top = p[1] > box.max[1] - m.haut * h && !(p[2] > cz + 0.55 * hz && p[1] < box.max[1] - m.front * h);
      const back = p[2] < cz - 0.2 * hz && p[1] > box.max[1] - m.nuque * h;
      if (top || back) hex = resolveColour(m.couleur, table);
    } else if (m.type === 'tranche') {
      const h = (p[1] - box.min[1]) / (box.max[1] - box.min[1]);
      if (h >= m.de && h <= m.a) hex = resolveColour(m.couleur, table);
    } else if (m.type === 'taches') {
      const g = m.grain || .11, a = Math.floor(p[0] / g + 40), b = Math.floor(p[1] / g), c = Math.floor(p[2] / g + 40);
      let x = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); x = Math.imul(x ^ (x >>> 13), 0x5bd1e995); x ^= x >>> 15;
      if ((x >>> 0) % 1000 < m.part * 1000) hex = resolveColour(m.couleur, table);
    } else if (m.type === 'bande') {
      // dessus du membre en pose en T (bras à l'horizontale) = côté extérieur bras baissés
      const cy = (box.min[1] + box.max[1]) / 2, hh = (box.max[1] - box.min[1]) / 2;
      if (p[1] > cy + m.seuil * hh) hex = resolveColour(m.couleur, table);
    }
  }
  return hex;
}

// Liste des motifs effectifs : recolor.motifs + motifs des extras peints.
export function motifsFor(desc) {
  const out = [...((desc.recolor && desc.recolor.motifs) || [])];
  for (const e of desc.extras || []) if (EXTRA_MOTIFS[e]) out.push(EXTRA_MOTIFS[e]);
  return out;
}

// Dominant bone index of vertex i.
function dominantJoint(j, w, i) {
  let bi = 0, bw = -1;
  for (let k = 0; k < j.itemSize; k++) {
    const wk = w.getComponent(i, k);
    if (wk > bw) { bw = wk; bi = j.getComponent(i, k); }
  }
  return bi;
}

// Boîtes par zone (pose de liaison) d'un maillage skinné, sans couleurs : sert aux extras des
// packs à matériaux nommés. Mêmes règles de classement que bakeZoneColours.
export function zoneBoxes(mesh) {
  const g = mesh.geometry, pos = g.attributes.position, j = g.attributes.skinIndex, w = g.attributes.skinWeight;
  const zoneOfJoint = mesh.skeleton.bones.map(b => zoneOfBone(b.name));
  const boxes = {}, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const z = zoneOfJoint[dominantJoint(j, w, i)] || 'torse';
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
    const b = boxes[z] || (boxes[z] = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
    const c = [v.x, v.y, v.z];
    for (let a = 0; a < 3; a++) { if (c[a] < b.min[a]) b.min[a] = c[a]; if (c[a] > b.max[a]) b.max[a] = c[a]; }
  }
  return boxes;
}

// Ventre rond (`desc.ventre` = { largeur, avant, dos }) : copie des positions où le bas du torse et le bassin forment
// une boule. largeur, dos : facteurs ; avant : saillie en mètres, pleine au milieu, réduite de moitié sur les flancs. Le plus
// gros est sous le nombril (le ventre tombe). Dans le modèle et non sur un os : bras, tête et jambes gardent leur taille.
function gonflerVentre(mesh, { largeur, avant, dos = 1.15 }) {
  const g = mesh.geometry, j = g.attributes.skinIndex, w = g.attributes.skinWeight, out = g.attributes.position.clone();
  const zones = mesh.skeleton.bones.map(b => zoneOfBone(b.name)), t = zoneBoxes(mesh).torse;
  const cx = (t.min[0] + t.max[0]) / 2, cz = (t.min[2] + t.max[2]) / 2, h = t.max[1] - t.min[1], yc = t.min[1] + .04 * h, rx = .2;   // rx : demi-tour de taille d'origine (m)
  const inverse = mesh.bindMatrix.clone().invert(), v = new THREE.Vector3();
  for (let i = 0; i < out.count; i++) {
    const z = zones[dominantJoint(j, w, i)];
    if (z !== 'torse' && z !== 'bassin') continue;
    v.fromBufferAttribute(out, i).applyMatrix4(mesh.bindMatrix);
    const d = (v.y - yc) / (h * (v.y > yc ? .6 : .36));
    if (Math.abs(d) >= 1) continue;
    const f = Math.sqrt(1 - d * d), flanc = Math.min(1, Math.abs(v.x - cx) / rx), devant = v.z > cz;
    v.x = cx + (v.x - cx) * (1 + (largeur - 1) * f);
    v.z = devant ? v.z + avant * f * Math.sqrt(1 - flanc * flanc * .8) : cz + (v.z - cz) * (1 + (dos - 1) * f);
    v.applyMatrix4(inverse); out.setXYZ(i, v.x, v.y, v.z);
  }
  return out;
}

// Calcule zone par sommet, boîtes par zone (pose de liaison) et couleurs (linéaires, Float32).
// boneNames[indiceJoint] = nom de l'os ; bindMatrix = matrice de liaison du maillage.
export function bakeZoneColours(geometry, boneNames, bindMatrix, zones, motifs, table) {
  const pos = geometry.attributes.position, j = geometry.attributes.skinIndex, w = geometry.attributes.skinWeight;
  const n = pos.count;
  const zoneIdx = new Uint8Array(n);
  const P = new Float32Array(n * 3);
  const boxes = {};
  const v = new THREE.Vector3();
  const zoneOfJoint = boneNames.map(zoneOfBone);
  for (let i = 0; i < n; i++) {
    const z = zoneOfJoint[dominantJoint(j, w, i)] || 'torse';
    zoneIdx[i] = ZONES.indexOf(z);
    v.fromBufferAttribute(pos, i).applyMatrix4(bindMatrix);
    P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
    const b = boxes[z] || (boxes[z] = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
    for (let a = 0; a < 3; a++) {
      const c = P[i * 3 + a];
      if (c < b.min[a]) b.min[a] = c;
      if (c > b.max[a]) b.max[a] = c;
    }
  }
  const colors = new Float32Array(n * 3);
  const col = new THREE.Color();
  const memo = new Map();
  for (let i = 0; i < n; i++) {
    const z = ZONES[zoneIdx[i]];
    const hex = colourForVertex(z, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], zones, motifs, table, boxes);
    if (!memo.has(hex)) memo.set(hex, col.set(hex).toArray()); // sRGB → linéaire
    const c = memo.get(hex);
    colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
  }
  return { colors, zoneIdx, boxes };
}

// ---------- caches (par géométrie / matériau source + tenue) ----------
const geoCache = new Map();  // clé → { geometry, zoneIdx, boxes }
const matCache = new Map();  // clé → Material

export function outfitCacheSize() { return { geometries: geoCache.size, materiaux: matCache.size }; }

function outfitGeometry(mesh, outfitKey, desc) {
  const src = mesh.geometry;
  const motifs = motifsFor(desc);
  const key = `${src.uuid}|${outfitKey}|${JSON.stringify(desc.recolor.zones)}|${JSON.stringify(motifs)}|${JSON.stringify(desc.ventre || 0)}`;
  if (!geoCache.has(key)) {
    const table = OUTFITS[outfitKey];
    const names = mesh.skeleton.bones.map(b => b.name);
    const position = desc.ventre ? gonflerVentre(mesh, desc.ventre) : src.attributes.position;
    const forme = desc.ventre ? new THREE.BufferGeometry() : src;
    if (desc.ventre) for (const [k, a] of Object.entries(src.attributes)) forme.setAttribute(k, k === 'position' ? position : a);
    const baked = bakeZoneColours(forme, names, mesh.bindMatrix, desc.recolor.zones, motifs, table);
    // clone léger : attributs partagés avec la source, sauf la couleur (ne JAMAIS dispose()
    // cette géométrie : cela libérerait aussi les tampons GPU partagés avec le modèle).
    const g = new THREE.BufferGeometry();
    const col = new THREE.Color();
    g.name = `${src.name || 'corps'}#${outfitKey}`;
    g.setIndex(src.index);
    for (const [k, a] of Object.entries(src.attributes)) if (k !== 'color' && k !== 'color_1') g.setAttribute(k, a);
    g.setAttribute('position', position);
    g.setAttribute('color', new THREE.BufferAttribute(baked.colors, 3));
    for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.boundingBox = src.boundingBox && src.boundingBox.clone();
    g.boundingSphere = src.boundingSphere && src.boundingSphere.clone();
    // couleur de la tenue en un point (pose de liaison) pour un os donné : sert au rendu voxel, dont
    // les cubes sont plus gros que les triangles. Rayures : 2 cubes au moins, sinon elles se mélangent.
    g.userData.couleurEn = (os, p, taille, out) => {
      const ms = motifs.map(m => (m.type === 'rayures' ? { ...m, pas: Math.max(m.pas, 4 * taille) } : m));
      return col.set(colourForVertex(zoneOfBone(os), p, desc.recolor.zones, ms, table, baked.boxes)).toArray(out);
    };
    geoCache.set(key, { geometry: g, zoneIdx: baked.zoneIdx, boxes: baked.boxes });
  }
  return geoCache.get(key);
}

// Entrée de matériau nommé : 'cle' ou { couleur: 'cle', garderTexture: true }.
// Par défaut la texture d'albédo et les couleurs de sommets d'origine sont retirées, pour que la
// teinte affichée soit exactement le hex ; garderTexture = teinte × texture (choix assumé).
export function parseMaterialEntry(entry) {
  return typeof entry === 'string' ? { couleur: entry, garderTexture: false }
    : { couleur: entry.couleur, garderTexture: !!entry.garderTexture };
}

function outfitMaterial(src, outfitKey, mode, hex, garderTexture = false) {
  const key = `${src.uuid}|${outfitKey}|${mode}|${hex || ''}|${garderTexture}`;
  if (!matCache.has(key)) {
    const m = src.clone();
    m.name = `${src.name}#${outfitKey}`;
    if (mode === 'zones') {
      m.vertexColors = true;   // couleurs de sommet de la tenue
      m.map = null;            // albédo peint (peau sombre + slip) retiré : il assombrit tout
      m.color.set('#ffffff');
    } else {
      m.color.set(hex);
      if (!garderTexture) { m.map = null; m.vertexColors = false; } // teinte affichée = hex
    }
    m.needsUpdate = true;
    matCache.set(key, m);
  }
  return matCache.get(key);
}

// ---------- extras maillés ----------
const extraParts = new Map();  // nom → [{ geometry, material, bone }]

// Coque elliptique ouverte devant (θ = 0 → +Z), rayon relatif rBas en bas, 1 en haut.
function shellGeometry(rx, rz, y0, y1, gap, rBas = 1, rHaut = 1) {
  const g = new THREE.CylinderGeometry(rHaut, rBas, y1 - y0, 20, 1, true, gap, Math.PI * 2 - 2 * gap);
  g.scale(rx, 1, rz);
  g.translate(0, (y0 + y1) / 2, 0);
  return g;
}

function stdMat(hex) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
}

// Coiffes et accessoires : nom → pièces [clé de couleur, os, géométrie]. b : la tête (cx, cz, hx, hz : milieu et demi-tailles ; haut ; bas : le menton)
// et le corps (T : torse ; B : bassin ; J : cuisses). Des boîtes et des dômes : tout finit en cubes de 5 cm.
const boite = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d, 2, 2, 2).translate(x, y, z);
const dome = (rx, ry, rz, x, y, z) => new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(rx, ry, rz).translate(x, y, z);
const disque = (rx, rz, h, x, y, z) => new THREE.CylinderGeometry(1, 1, h, 18).scale(rx, 1, rz).translate(x, y, z);
const tete = 'Head', dos = 'spine_03', hanches = 'pelvis';
const ACCESSOIRES = {
  casquette: b => [['casquette', tete, dome(b.hx + .035, .12, b.hz + .03, b.cx, b.haut - .075, b.cz)], ['casquette', tete, boite(b.hx * 1.7, .04, .12, b.cx, b.haut - .06, b.cz + b.hz + .05)]],
  casqueDur: b => [['casque', tete, dome(b.hx + .05, .16, b.hz + .05, b.cx, b.haut - .085, b.cz)], ['casque', tete, disque(b.hx + .08, b.hz + .1, .04, b.cx, b.haut - .075, b.cz + .02)]],
  casqueVelo: b => [['casque', tete, dome(b.hx + .04, .14, b.hz + .09, b.cx, b.haut - .06, b.cz - .02)]],
  casquePompier: b => [['casque', tete, dome(b.hx + .05, .18, b.hz + .05, b.cx, b.haut - .085, b.cz)], ['casque', tete, disque(b.hx + .09, b.hz + .15, .04, b.cx, b.haut - .075, b.cz - .05)], ['ecusson', tete, boite(.09, .12, .04, b.cx, b.haut + .02, b.cz + b.hz + .04)]],
  casqueFoot: b => [['casque', tete, dome(b.hx + .06, .17, b.hz + .06, b.cx, b.haut - .09, b.cz)], ['casque', tete, boite((b.hx + .05) * 2, .16, b.hz * 1.3, b.cx, b.haut - .15, b.cz - b.hz * .4)], ['grille', tete, boite(b.hx * 2, .03, .03, b.cx, b.bas + .05, b.cz + b.hz + .06)], ['grille', tete, boite(b.hx * 2, .03, .03, b.cx, b.haut - .09, b.cz + b.hz + .06)]],
  chapeau: b => [['chapeau', tete, dome(b.hx + .03, .16, b.hz + .03, b.cx, b.haut - .06, b.cz)], ['chapeau', tete, disque(b.hx + .14, b.hz + .14, .04, b.cx, b.haut - .055, b.cz)]],
  cheveuxLongs: b => [['cheveux', tete, dome(b.hx + .03, .1, b.hz + .02, b.cx, b.haut - .07, b.cz - .02)], ['cheveux', tete, boite((b.hx + .03) * 2, .3, .07, b.cx, b.haut - .2, b.cz - b.hz - .01)], ['cheveux', tete, boite(.05, .22, b.hz, b.cx - b.hx - .02, b.haut - .16, b.cz - b.hz * .4)], ['cheveux', tete, boite(.05, .22, b.hz, b.cx + b.hx + .02, b.haut - .16, b.cz - b.hz * .4)]],
  queue: b => [['cheveux', tete, dome(b.hx + .02, .09, b.hz + .02, b.cx, b.haut - .06, b.cz - .01)], ['cheveux', tete, boite(.09, .09, .1, b.cx, b.haut - .05, b.cz - b.hz - .05)], ['cheveux', tete, boite(.08, .24, .07, b.cx, b.haut - .18, b.cz - b.hz - .09)]],
  chignon: b => [['cheveux', tete, dome(b.hx + .03, .1, b.hz + .03, b.cx, b.haut - .07, b.cz - .01)], ['cheveux', tete, boite(.13, .12, .12, b.cx, b.haut + .02, b.cz - b.hz * .6)]],
  barbe: b => [['barbe', tete, boite(b.hx * 1.7, .11, .06, b.cx, b.bas + .03, b.cz + b.hz - .005)], ['barbe', tete, boite(b.hx * 1.1, .1, .05, b.cx, b.bas - .05, b.cz + b.hz)]],
  sac: b => [['sac', dos, boite(.3, .36, .15, b.T.cx, b.T.y(.6), b.T.zmin - .055)], ['sac', dos, boite(.24, .12, .08, b.T.cx, b.T.y(.45), b.T.zmin - .16)]],
  sacIso: b => [['sac', dos, boite(.42, .42, .3, b.T.cx, b.T.y(.68), b.T.zmin - .14)], ['bande', dos, boite(.43, .07, .31, b.T.cx, b.T.y(.68), b.T.zmin - .145)]],
  sacoche: b => [['sac', hanches, boite(.12, .24, .28, b.B.cx - b.B.hx - .06, b.B.y(.4), b.B.cz)]],
  // le haut tient aux hanches, chaque pan suit sa cuisse : rigide d'un bloc, elle se dresserait sur un corps tombé cambré
  jupe: b => {
    const rx = b.B.hx + .15, rz = b.B.hz + .17, y0 = b.J.y(.3), y1 = b.B.y(.8), ym = b.J.y(1), k = 1 - .38 * (ym - y0) / (y1 - y0);
    const pan = de => new THREE.CylinderGeometry(k, 1, ym - y0, 12, 1, true, de, Math.PI).scale(rx, 1, rz).translate(0, (y0 + ym) / 2, 0);
    return [['jupe', hanches, shellGeometry(rx, rz, ym, y1, .001, k, .62)], ['jupe', 'thigh_l', pan(0)], ['jupe', 'thigh_r', pan(Math.PI)]];
  },
  epaulieres: b => [-1, 1].map(s => ['epaule', dos, boite(.2, .13, .3, b.T.cx + s * (b.T.hx * .82), b.T.y(.97), b.T.cz)]),
};
function accessoire(nom, boxes, table) {
  const d = ({ min, max }) => ({ cx: (min[0] + max[0]) / 2, cz: (min[2] + max[2]) / 2, hx: (max[0] - min[0]) / 2, hz: (max[2] - min[2]) / 2, zmin: min[2], y: f => min[1] + f * (max[1] - min[1]) });
  const t = boxes.tete, D = d(t), hauteur = Math.min(.26, t.max[1] - t.min[1]);
  return ACCESSOIRES[nom]({ cx: D.cx, cz: t.max[2] - .1, hx: Math.min(.11, D.hx), hz: .1, haut: t.max[1], bas: t.max[1] - hauteur + .02, T: d(boxes.torse), B: d(boxes.bassin), J: d(boxes.cuisses) })
    .map(([cle, bone, geometry]) => ({ geometry, material: stdMat(resolveColour(cle, table)), bone }));
}

// Pièces en coordonnées de la pose de liaison (mètres, Y haut, face +Z) déduites des boîtes de zones.
function buildExtra(name, boxes, table) {
  if (ACCESSOIRES[name]) return accessoire(name, boxes, table);
  const t = boxes.torse, tete = boxes.tete;
  const cx = (t.min[0] + t.max[0]) / 2, cz = (t.min[2] + t.max[2]) / 2;
  const rx = (t.max[0] - t.min[0]) / 2, rz = (t.max[2] - t.min[2]) / 2;
  if (name === 'gilet') {
    // deux tronçons (bas sur spine_01, haut sur spine_03) pour suivre la courbure du dos
    const y0 = t.min[1] + 0.01, y1 = t.min[1] + (t.max[1] - t.min[1]) * 0.76, ym = (y0 + y1) / 2;
    const BAS = 0.78, k = y => BAS + (1 - BAS) * (y - y0) / (y1 - y0); // évasé vers les épaules
    const seg = (a, b, s = 1) => shellGeometry(rx * s, rz * 1.12 * s, a, b, 0.42, k(a), k(b));
    const orange = stdMat(resolveColour('gilet', table)), clair = stdMat(resolveColour('bande', table));
    const parts = [
      { geometry: seg(y0, ym + 0.01), material: orange, bone: 'spine_01' },
      { geometry: seg(ym - 0.01, y1), material: orange, bone: 'spine_03' },
      { geometry: seg(y0 + 0.07, y0 + 0.115, 1.035), material: clair, bone: 'spine_01' },
      { geometry: seg(ym + 0.05, ym + 0.095, 1.035), material: clair, bone: 'spine_03' },
    ];
    for (const p of parts) p.geometry.translate(cx, 0, cz);
    return parts;
  }
  if (name === 'capuche') {
    // capuche baissée : bourrelet en arc derrière le cou + poche plate sur le haut du dos
    const yN = tete.min[1] + 0.015, mat = stdMat(resolveColour('sweat', table));
    const arc = new THREE.TorusGeometry(rx * 0.55, 0.04, 8, 16, Math.PI * 1.25);
    arc.rotateX(Math.PI / 2);                  // anneau horizontal
    arc.rotateY(Math.PI * 1.125);              // trou (1,25π→2π) centré sur l'avant (+Z)
    arc.scale(1, 1, 0.8);
    arc.translate(cx, yN, cz - 0.02);
    const poche = new THREE.SphereGeometry(1, 12, 8);
    poche.scale(rx * 0.6, 0.12, 0.05);
    poche.translate(cx, yN - 0.11, t.min[2] - 0.005);
    return [{ geometry: arc, material: mat, bone: 'spine_03' }, { geometry: poche, material: mat, bone: 'spine_03' }];
  }
  if (name === 'pustules') {
    // grappes de bulles acides : épaules, dos, ventre, bras, crâne ; [os, x, y, z, rayon] (x > 0 : gauche du personnage)
    const mat = stdMat(resolveColour('acide', table)), h = t.max[1] - t.min[1], bras = boxes.bras, av = boxes.avantbras;
    const T = f => t.min[1] + f * h, hx = (tete.max[0] - tete.min[0]) / 2, tx = (tete.min[0] + tete.max[0]) / 2;
    return [
      ['spine_03', cx + rx * .72, T(.95), cz - .06, .05], ['spine_03', cx + rx * .3, T(.86), t.min[2] + .01, .05], ['spine_03', cx - rx * .5, T(.8), t.min[2] + .02, .065],
      ['spine_01', cx + rx * .1, T(.45), t.min[2] + .02, .055], ['spine_01', cx + rx * .42, T(.3), t.max[2] - .05, .05], ['spine_01', cx - rx * .68, T(.42), t.max[2] - .13, .05],
      ['upperarm_l', bras.max[0] - .1, bras.max[1] - .01, (bras.min[2] + bras.max[2]) / 2, .055], ['upperarm_r', bras.min[0] + .14, bras.max[1] - .01, (bras.min[2] + bras.max[2]) / 2, .05],
      ['lowerarm_r', av.min[0] + .14, av.max[1] - .01, (av.min[2] + av.max[2]) / 2, .045],
      ['Head', tx - hx * .9, tete.max[1] - .11, (tete.min[2] + tete.max[2]) / 2 - .02, .04],
    ].map(([bone, x, y, z, r]) => ({ geometry: new THREE.SphereGeometry(r, 10, 8).translate(x, y, z), material: mat, bone }));
  }
  return null;
}

// Accroche un objet défini en coordonnées du maillage (pose de liaison) à un os :
// local = boneInverse · bindMatrix · placement → suit l'os comme un sommet pesé à 100 %.
export function attachToBone(mesh, boneName, object) {
  const sk = mesh.skeleton;
  const i = sk.bones.findIndex(b => b.name === boneName);
  if (i < 0) throw new Error(`Os introuvable pour l'extra : ${boneName}`);
  const m = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[i], mesh.bindMatrix);
  m.decompose(object.position, object.quaternion, object.scale);
  sk.bones[i].add(object);
}

function hexOf(r, g, b) { return '#' + new THREE.Color().setRGB(r, g, b).getHexString(); }

// Applique la tenue `outfitKey` (clé de OUTFITS) au personnage selon le descripteur de rôle.
export function applyOutfit(character, outfitKey, desc) {
  const table = OUTFITS[outfitKey];
  if (!table) throw new Error(`Tenue inconnue : ${outfitKey}`);
  // Une seule tenue par personnage (matériaux déjà remplacés) : en créer un nouveau pour changer.
  if (character.outfitApplied) throw new Error(`Tenue déjà appliquée (${character.outfitApplied}) : créer un nouveau personnage`);
  character.outfitApplied = outfitKey;
  const recolor = desc.recolor || {};
  const meshes = [];
  character.object3D.traverse(o => { if (o.isMesh) meshes.push(o); });
  const checks = [];
  let body = null, entry = null;

  for (const o of meshes) {
    const mat = o.material;
    if (Array.isArray(mat)) continue; // pas de multi-matériaux dans les packs actuels
    if (recolor.zones && mat.name === recolor.corps && o.isSkinnedMesh && !body) {
      body = o;
      entry = outfitGeometry(o, outfitKey, desc);
      o.geometry = entry.geometry;
      o.material = outfitMaterial(mat, outfitKey, 'zones');
    } else if (!RESERVES.has(mat.name) && recolor[mat.name]) {
      const { couleur, garderTexture } = parseMaterialEntry(recolor[mat.name]);
      const hex = resolveColour(couleur, table);
      o.material = outfitMaterial(mat, outfitKey, 'couleur', hex, garderTexture);
      checks.push({ perso: character.role, element: `matériau ${mat.name}`, attendu: hex, mat: o.material, garderTexture });
    }
  }
  if (recolor.zones && !body) console.warn(`Tenue ${outfitKey} : matériau de corps « ${recolor.corps} » introuvable`);

  const added = [];
  for (const e of desc.extras || []) {
    if (EXTRA_MOTIFS[e]) {
      if (!body) console.warn(`Extra « ${e} » ignoré : pack sans recoloration par zones`);
      continue;
    }
    // Pack par zones : hôte = maillage du corps. Pack à matériaux nommés : hôte = plus grand maillage
    // skinné, boîtes de zones calculées depuis le squelette ; `desc.extraBones` ({ spine_01: 'os' })
    // renomme les os d'accroche si le squelette du pack diffère.
    // (le plus grand maillage skinné : yeux, cheveux, etc. sont de petits maillages)
    const host = body || meshes.filter(o => o.isSkinnedMesh && !Array.isArray(o.material))
      .reduce((m, o) => (!m || o.geometry.attributes.position.count > m.geometry.attributes.position.count ? o : m), null);
    if (!host) { console.warn(`Extra « ${e} » ignoré : pas de squelette de corps`); continue; }
    // clé : géométrie de tenue (donc géométrie source + tenue + zones) ou géométrie de l'hôte + extra
    const cle = body ? `${e}|${entry.geometry.uuid}` : `${e}|${outfitKey}|${host.geometry.uuid}`;
    if (!extraParts.has(cle)) {
      const boxes = body ? entry.boxes : zoneBoxes(host);
      if (!boxes.torse || !boxes.tete) { console.warn(`Extra « ${e} » ignoré : zones torse/tête introuvables sur le squelette`); continue; }
      const parts = buildExtra(e, boxes, table);
      if (!parts) throw new Error(`Extra inconnu : ${e}`);
      extraParts.set(cle, parts);
    }
    for (const p of extraParts.get(cle)) {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.name = `extra:${e}`;
      m.castShadow = true;
      attachToBone(host, (desc.extraBones && desc.extraBones[p.bone]) || p.bone, m);
      added.push(m);
      checks.push({ perso: character.role, element: `extra ${e}`, attendu: null, mat: p.material });
    }
  }

  function verifier() {
    const rows = [];
    if (body) {
      const col = body.geometry.attributes.color;
      const motifs = motifsFor(desc);
      for (const [zone, key] of Object.entries(recolor.zones)) {
        const zi = ZONES.indexOf(zone), counts = new Map();
        for (let i = 0; i < entry.zoneIdx.length; i++) {
          if (entry.zoneIdx[i] !== zi) continue;
          const h = hexOf(col.getX(i), col.getY(i), col.getZ(i));
          counts.set(h, (counts.get(h) || 0) + 1);
        }
        const found = [...counts.keys()];
        const attendu = resolveColour(key, table);
        rows.push({ perso: character.role, element: `zone ${zone} (${key})`, attendu, obtenu: found.join(' '), ok: counts.has(attendu) });
        for (const m of motifs.filter(m => m.zones.includes(zone))) {
          for (const k of m.couleurs || [m.couleur]) {
            const h = resolveColour(k, table);
            rows.push({ perso: character.role, element: `  motif ${m.type} ${zone} (${k})`, attendu: h, obtenu: counts.has(h) ? h : '—', ok: counts.has(h) });
          }
        }
      }
    }
    for (const c of checks) {
      const hex = '#' + c.mat.color.getHexString();
      const attendu = c.attendu || hex;
      // une texture ou des couleurs de sommets restantes modifient la teinte affichée
      const modulee = !!c.mat.map || !!c.mat.vertexColors;
      const obtenu = hex + (modulee ? (c.garderTexture ? ' × texture (voulu)' : ' × texture') : '');
      const ok = hex === attendu && Object.values(table).includes(hex) && (!modulee || c.garderTexture);
      rows.push({ perso: character.role, element: c.element, attendu, obtenu, ok });
    }
    return rows;
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const m of added) m.removeFromParent();
  }
  const prev = character.dispose;
  character.dispose = () => { dispose(); prev.call(character); };
  return { dispose, verifier, extras: added };
}
