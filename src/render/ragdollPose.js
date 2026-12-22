// Pose d'un personnage d'après les 7 points de son corps physique (sim/ragdoll.js).
// poseFromPoints(character, pts, { alpha = 1, poids = 1 }) → true, ou false si le squelette n'a pas les os voulus
//  (rien n'est alors changé). Le premier appel détache le personnage de ses animations (character.lacher()).
//  - pts : tête, poitrine, bassin, main G, main D, pied G, pied D ; { x, y, z } plus px, py, pz (pas précédent) et g (sol) ;
//  - alpha : part du dernier pas de simulation déjà affichée (0 : pas précédent, 1 : dernier pas) ;
//  - poids : 0 = dernière image d'animation, 1 = corps physique ; entre les deux, fondu ;
//  - character.object3D est placé sous le bassin, sa rotation et son échelle ne changent pas.
// Les points ne donnent que des directions : le bassin est posé sur le point 2, le tronc reste d'un bloc (avant et côtés
// d'après les mains), la tête suit son point à 45° au plus, bras et jambes sont pliés par solveTwoBone. Aucun os n'est
// étiré. Le tronc est ensuite monté ou descendu pour toucher juste l'appui (pts[].g), quelle que soit l'épaisseur du rôle.
// Les membres perdus sont remis à zéro en dernier (character.apresPose, limbs.js).
import * as THREE from 'three';
import { solveTwoBone } from './aimPose.js';
import { DEBOUT, RAYONS } from '../sim/ragdoll.js';

const NOMS = ['pelvis', 'neck_01', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const TRONC = /^(pelvis|spine|clavicle|neck)/i, TETE = /^head$/i;
const PIED = Math.PI / 4;                          // pointe des pieds relâchée (sinon elle s'enfonce, à plat ventre)
const TETE_MAX = Math.PI / 4;
const POIGNET = .11, CHEVILLE = .09, COUDE = .06;             // hauteur minimale au-dessus de l'appui, en part de la taille : la main et le pied ont une épaisseur
const [COTE_MAIN, AVANT_MAIN] = DEBOUT[4];         // mains au départ, en part de la taille : 1 et 1 ici
// Un gros ventre s'écrase sous un corps à plat ventre (il passe dans le sol, sans se voir) : sinon il le tient en l'air, comme
// à quatre pattes. PLAT : avancée d'un ventre normal devant le bassin (part de la taille) ; MOU : part écrasée du reste.
const PLAT = .1, MOU = .8;
const COUCHER = 10;                                // un corps sur la tranche bascule vers le dos ou le ventre

const _p = Array.from({ length: 7 }, () => new THREE.Vector3());
const _haut = new THREE.Vector3(), _gauche = new THREE.Vector3(), _avant = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _Q = new THREE.Quaternion(), _T = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

// Sommets extrêmes d'un groupe d'os dans une centaine de directions : la silhouette suffit pour trouver le point le plus
// bas dans n'importe quelle position. Repère de la pose de liaison. Une fois par géométrie.
const enveloppes = new WeakMap();
function enveloppe(mesh) {
  const g = mesh.geometry;
  if (enveloppes.has(g)) return enveloppes.get(g);
  const P = g.attributes.position, J = g.attributes.skinIndex, noms = mesh.skeleton.bones.map(b => b.name), v = new THREE.Vector3();
  const sorties = [TRONC, TETE].map(re => {
    const pts = [];
    for (let i = 0; i < P.count; i++) if (re.test(noms[J.getX(i)])) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix).clone());
    const pris = new Set(), N = 120;
    for (let k = 0; k < N && pts.length; k++) {
      const y = 1 - 2 * (k + .5) / N, r = Math.sqrt(1 - y * y), a = k * 2.39996;
      v.set(Math.cos(a) * r, y, Math.sin(a) * r);
      let m = -Infinity, best = null; for (const q of pts) { const d = q.dot(v); if (d > m) { m = d; best = q; } }
      pris.add(best);
    }
    return [...pris];
  });
  enveloppes.set(g, sorties);
  return sorties;
}

// Calcule d'avance la silhouette d'un personnage (une dizaine de ms par rôle, une fois) : à faire au chargement.
export function prechargerSilhouette(ch) { ch.object3D.traverse(o => { if (o.isSkinnedMesh && o.userData.voxel) enveloppe(o); }); }

// Prépare un personnage : os, pose de repos, dernière image d'animation. null si un os manque.
const etats = new WeakMap();
function preparer(ch) {
  const os = {};
  for (const n of NOMS) if (!(os[n] = ch.object3D.getObjectByName(n))) { etats.set(ch, null); return null; }
  const tous = [];
  os.pelvis.traverse(o => { if (o.isBone) tous.push({ o, q: o.quaternion.clone(), repos: null }); });   // avant de lâcher l'animation
  ch.object3D.updateMatrixWorld(true);
  const lieu = new THREE.Vector3().setFromMatrixPosition(os.pelvis.matrixWorld), sens = os.pelvis.getWorldQuaternion(new THREE.Quaternion());
  ch.lacher();
  for (const t of tous) t.repos = t.o.quaternion.clone();
  ch.object3D.updateMatrixWorld(true);
  const inv = ch.object3D.getWorldQuaternion(new THREE.Quaternion()).invert(), monde = n => os[n].getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
  const repos = { pelvis: monde('pelvis'), neck_01: monde('neck_01') };
  // pieds relâchés : rotation autour de l'axe gauche-droite du corps, ajoutée à la pose de repos
  for (const n of ['foot_l', 'foot_r']) {
    const parent = os[n].parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
    tous.find(t => t.o === os[n]).repos.copy(parent.invert().multiply(new THREE.Quaternion().setFromAxisAngle(X, PIED)).multiply(monde(n)));
  }
  const echelle = ch.object3D.scale.x, bassin = new THREE.Vector3().setFromMatrixPosition(os.pelvis.matrixWorld);
  ch.object3D.worldToLocal(bassin);                // mètres, repère du personnage
  let voxel = null; ch.object3D.traverse(o => { if (o.isSkinnedMesh && o.userData.voxel) voxel = o; });
  const silhouette = voxel ? enveloppe(voxel).map(l => l.map(v => v.clone().sub(bassin).multiplyScalar(echelle))) : [[], []];
  const ventre = silhouette[0].reduce((m, v) => Math.max(m, v.z), 0);
  const e = { ventre, os, tous, lieu, sens, repos, bassin, echelle, silhouette, gauche: new THREE.Vector3().copy(X).applyQuaternion(ch.object3D.quaternion) };
  etats.set(ch, e);
  return e;
}

// Un coude reste près du sol, même si le corps est sur le flanc.
const aplati = v => { if (v.y > 0) v.y *= 1 - .8 * (1 - Math.abs(_haut.y)); return v; };

// Donne à un os une orientation monde (sans toucher aux matrices de ses descendants).
function orienter(o, qMonde) { o.parent.getWorldQuaternion(_q2).invert(); o.quaternion.copy(_q2.multiply(qMonde)).normalize(); }

// Repère du tronc : _haut (bassin → poitrine), _gauche, _avant, et sa rotation _Q.
function repere(e, H) {
  _haut.subVectors(_p[1], _p[2]).normalize();
  const plan = v => v.addScaledVector(_haut, -v.dot(_haut));
  // écart entre les mains, et mains en avant du tronc : l'un disparaît quand l'autre grandit
  plan(_a.subVectors(_p[3], _p[4])).divideScalar(2 * COTE_MAIN * H);
  plan(_b.addVectors(_p[3], _p[4]).sub(_p[1]).sub(_p[2])).divideScalar(2 * AVANT_MAIN * H);
  _gauche.crossVectors(_haut, _b).add(_a);
  if (_gauche.lengthSq() < .02) plan(_gauche.copy(e.gauche));
  if (_gauche.lengthSq() < 1e-4) plan(_gauche.set(_haut.z, _haut.x, _haut.y));
  _gauche.normalize();
  _avant.crossVectors(_gauche, _haut);
  const couche = 1 - Math.abs(_haut.y);
  _avant.y *= 1 + COUCHER * couche;
  plan(_avant).normalize();
  _gauche.crossVectors(_haut, _avant); e.gauche.copy(_gauche);
  _Q.setFromRotationMatrix(_m.makeBasis(_gauche, _haut, _avant));
}

// Décalage vertical qui pose le tronc sur son appui : > 0 s'il s'enfonce, < 0 s'il flotte alors que la simulation le dit posé.
function ajuster(e, pts, H, sansTete) {
  const long = _a.subVectors(_p[1], _p[2]).length() || 1, cou = _p[0].distanceTo(_p[1]) || 1;
  let bas = Infinity;
  for (let k = 0; k < (sansTete ? 1 : 2); k++) for (const v of e.silhouette[k]) {
    _b.copy(v).applyQuaternion(_Q);
    const t = _b.dot(_haut) / long;                // 0 au bassin, 1 à la poitrine, puis vers la tête
    const g = t <= 0 ? pts[2].g : t <= 1 ? pts[2].g + (pts[1].g - pts[2].g) * t : pts[1].g + (pts[0].g - pts[1].g) * Math.min(1, (t - 1) * long / cou);
    bas = Math.min(bas, _p[2].y + _b.y - g);
  }
  if (bas === Infinity) return 0;
  bas += Math.max(0, -_avant.y) * MOU * Math.max(0, e.ventre - PLAT * H);
  if (bas < 0) return Math.min(-bas, .3 * H);
  const pose = Math.min(_p[2].y - pts[2].g, _p[1].y - pts[1].g) - RAYONS[1] * H;   // écart des points à leur appui
  return -Math.min(bas, .12 * H) * Math.max(0, Math.min(1, 1 - pose / (.08 * H)));
}

export function poseFromPoints(ch, pts, { alpha = 1, poids = 1 } = {}) {
  let e = etats.get(ch);
  if (e === undefined) e = preparer(ch);
  if (!e) return false;
  const { os, echelle } = e, o3 = ch.object3D;
  for (let i = 0; i < 7; i++) {
    const p = pts[i], k = p.px === undefined ? 1 : alpha;
    if (k >= 1) _p[i].set(p.x, p.z, p.y); else _p[i].set(p.px + (p.x - p.px) * k, p.pz + (p.z - p.pz) * k, p.py + (p.y - p.py) * k);
  }
  const H = e.bassin.y * echelle / .526;           // taille du personnage : bassin à .526 H
  repere(e, H);
  _p[2].y += ajuster(e, pts, H, os.Head.scale.x === 0);

  for (const t of e.tous) { t.o.quaternion.copy(t.repos); if (t.o.scale.x === 0) t.o.scale.setScalar(1); }
  for (let i = 3; i < 7; i++) _p[i].y = Math.max(_p[i].y, pts[i].g + (i < 5 ? POIGNET : CHEVILLE) * H);
  // bassin (et donc tout le tronc)
  _T.copy(_Q).multiply(e.repos.pelvis); _c.copy(_p[2]);
  if (poids < 1) { _T.slerp(e.sens, 1 - poids); _c.lerp(e.lieu, 1 - poids); }
  o3.position.set(_c.x, _c.y - e.bassin.y * echelle, _c.z); o3.updateMatrixWorld(true);
  os.pelvis.parent.worldToLocal(os.pelvis.position.copy(_c)); orienter(os.pelvis, _T);
  os.pelvis.updateMatrixWorld(true);
  if (poids < 1) _Q.copy(_T).multiply(_q.copy(e.repos.pelvis).invert());   // membres calculés sur le tronc affiché
  // tête
  _a.subVectors(_p[0], _p[1]).normalize(); _b.copy(Y).applyQuaternion(_Q);
  const ang = _b.angleTo(_a); _q.setFromUnitVectors(_b, _a);
  if (ang > TETE_MAX) _q.slerp(_q2.identity(), 1 - TETE_MAX / ang);
  orienter(os.neck_01, _T.copy(_q).multiply(_Q).multiply(e.repos.neck_01)); os.neck_01.updateMatrixWorld(true);
  // bras et jambes : coudes vers l'extérieur et les pieds, genoux vers l'extérieur et l'avant s'il est vers le haut
  _gauche.copy(X).applyQuaternion(_Q); _haut.copy(Y).applyQuaternion(_Q); _avant.crossVectors(_gauche, _haut);
  for (const s of [1, -1]) {
    const c = s > 0 ? '_l' : '_r';
    const main = s > 0 ? 3 : 4, sol = Math.min(pts[1].g, pts[main].g) + COUDE * H, bras = [os['upperarm' + c], os['lowerarm' + c], os['hand' + c], _p[main], _c];
    aplati(_c.copy(_gauche).multiplyScalar(s).addScaledVector(_haut, -.6));
    solveTwoBone(...bras);
    for (let i = 0; i < 4 && bras[1].matrixWorld.elements[13] < sol; i++) { _c.y += .4; solveTwoBone(...bras); }   // coude dans le sol : relevé
    solveTwoBone(os['thigh' + c], os['calf' + c], os['foot' + c], _p[s > 0 ? 5 : 6], _c.copy(_gauche).multiplyScalar(s * .5).addScaledVector(_avant, .1 + Math.max(0, _avant.y)));
  }
  if (poids < 1) for (const t of e.tous) if (t.o !== os.pelvis) t.o.quaternion.slerp(t.q, 1 - poids);
  if (ch.apresPose) ch.apresPose();
  return true;
}

// Fin d'un ragdoll de vivant (relevé, chute d'un rampant) : figerPose garde la pose de chaque os ; fondrePose(f, w), après
// l'animation de l'image, en remet la part w (1 : la pose gardée, 0 : l'animation seule).
// Le personnage repart de sa pose actuelle : poseFromPoints (poids < 1) fond depuis elle, plus depuis celle de sa première chute.
// Un zombie renversé, relevé puis tué : sans cela, son cadavre surgissait debout là où il était tombé la première fois.
export function reprendrePose(ch) {
  const e = etats.get(ch);
  if (!e) return;
  ch.object3D.updateMatrixWorld(true);
  e.lieu.setFromMatrixPosition(e.os.pelvis.matrixWorld); e.os.pelvis.getWorldQuaternion(e.sens);
  for (const t of e.tous) t.q.copy(t.o.quaternion);
}
export function figerPose(ch) {
  const f = [];
  ch.object3D.traverse(o => { if (o.isBone) f.push({ o, q: o.quaternion.clone(), p: o.position.clone() }); });
  return f;
}
export function fondrePose(f, w) { for (const b of f) { b.o.quaternion.slerp(b.q, w); b.o.position.lerp(b.p, w); } }
