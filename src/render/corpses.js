// Cadavres : le personnage d'un mort quitte son animation et suit son corps physique (ragdollPose.js, sim/ragdoll.js).
// Quand le corps se fige (`settled`), la pose l'est aussi en UN maillage statique (positions et normales calculées une fois
// sur le processeur), au plus BAKES_PAR_IMAGE par image. Le personnage est gardé hors de la scène, sans texture d'os : si
// une explosion réveille le corps (`version` change), il reprend sa place aussitôt, avec sa tenue et ses membres perdus,
// sans rien recréer. Ombres conservées. Un corps retiré par la simulation (40 au plus) libère tout.
//
// Maillage figé : toutes les pièces visibles du personnage (corps, yeux, cheveux ET extras rigides
// accrochés aux os — capuche, gilet) sont fusionnées dans une seule géométrie, avec un groupe par
// pièce et un tableau de matériaux. Les matériaux restent PARTAGÉS (tenue, extras) : jamais libérés
// ici. La géométrie figée appartient au cadavre seul : libérée quand il disparaît ou se réveille.
// Changer de pack ne touche pas les cadavres.
import * as THREE from 'three';
import { poseFromPoints, reprendrePose } from './ragdollPose.js';
import { RD_PAS } from '../sim/ragdoll.js';
import { chezQui } from '../sim/interieurs.js';

export const MAX_CORPS_VUS = 100;
const BAKES_PAR_IMAGE = 1;       // lisse le coût quand une explosion tue beaucoup d'ennemis
const LIBERES_PAR_IMAGE = 2;     // personnages de corps retirés, libérés peu à peu (0,6 ms chacun)
const FONDU_S = .15;             // s : de la dernière image d'animation au corps physique

const TEXTURES = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];
const _inv = new THREE.Matrix4(), _L = new THREE.Matrix4();

// Matrices de peau des os en repère « racine » : K_j = L · bindMatrixInverse · os_j · boneInverse_j · bindMatrix
function skinMatrices(mesh, L) {
  const sk = mesh.skeleton, out = [];
  const pre = new THREE.Matrix4().multiplyMatrices(L, mesh.bindMatrixInverse);
  for (let j = 0; j < sk.bones.length; j++) {
    const k = new THREE.Matrix4().multiplyMatrices(sk.bones[j].matrixWorld, sk.boneInverses[j]);
    k.premultiply(pre).multiply(mesh.bindMatrix);
    out.push(k.elements);
  }
  return out;
}

// Tableau brut d'un attribut de `n` flottants par sommet, ou null s'il faut passer par ses accesseurs (entrelacé, normalisé).
const brut = (a, n) => a && !a.isInterleavedBufferAttribute && !a.normalized && a.itemSize === n ? a.array : null;

// Pièce en cubes (voxel.js) : tableaux bruts, un os par sommet, os rigides de même échelle. Même résultat que la boucle
// générale, sans ses accesseurs. Renvoie false si la pièce n'est pas de cette forme (rien d'écrit qui ne soit réécrit).
function figerVoxel(p, K, vo, P, N, C) {
  const A = p.geometry.attributes, pos = brut(A.position, 3), nor = brut(A.normal, 3), col = brut(A.color, 3), si = brut(A.skinIndex, 4), sw = brut(A.skinWeight, 4);
  if (!p.userData.voxel || !K || !pos || !nor || !col || !si || !sw) return false;
  for (let i = 0, a = 0, b = 0, k = vo * 3; i < A.position.count; i++, a += 3, b += 4, k += 3) {
    if (sw[b] !== 1) return false;
    const e = K[si[b]], x = pos[a], y = pos[a + 1], z = pos[a + 2], nx = nor[a], ny = nor[a + 1], nz = nor[a + 2];
    P[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const qx = e[0] * nx + e[4] * ny + e[8] * nz, qy = e[1] * nx + e[5] * ny + e[9] * nz, qz = e[2] * nx + e[6] * ny + e[10] * nz, l = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
    N[k] = qx / l; N[k + 1] = qy / l; N[k + 2] = qz / l;
  }
  C.set(col, vo * 3);
  return true;
}

// Fige la pose actuelle de `root` (Object3D d'un personnage) en un Mesh statique.
// Le Mesh reprend la position/rotation/échelle de `root` ; ses sommets sont dans le repère de `root`.
export function bakePose(root) {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const parts = [];
  root.traverseVisible(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position && !Array.isArray(o.material)) parts.push(o); });
  // pièces regroupées par matériau → un groupe (un appel de dessin) par matériau
  const ordre = [...new Set(parts.map(p => p.material))];
  parts.sort((a, b) => ordre.indexOf(a.material) - ordre.indexOf(b.material));
  let nv = 0, ni = 0, avecUv = false;
  for (const p of parts) {
    const g = p.geometry;
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
    if (g.attributes.uv && TEXTURES.some(t => p.material[t])) avecUv = true;
  }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3);
  const U = avecUv ? new Float32Array(nv * 2) : null;
  const I = new Uint32Array(ni);
  const geometry = new THREE.BufferGeometry();
  const materials = [];
  let vo = 0, io = 0;
  const nm = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();

  for (const p of parts) {
    const g = p.geometry, pos = g.attributes.position, nor = g.attributes.normal;
    const col = g.attributes.color, uv = g.attributes.uv;
    _L.multiplyMatrices(_inv, p.matrixWorld);
    const K = p.isSkinnedMesh ? skinMatrices(p, _L) : null;
    const si = K && g.attributes.skinIndex, sw = K && g.attributes.skinWeight;
    nm.getNormalMatrix(_L);
    if (!figerVoxel(p, K, vo, P, N, C)) for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = nor ? nor.getX(i) : 0, ny = nor ? nor.getY(i) : 1, nz = nor ? nor.getZ(i) : 0;
      let px, py, pz, qx, qy, qz;
      if (K) {
        // skinning linéaire : Σ w_j K_j · p (poids renormalisés)
        px = py = pz = qx = qy = qz = 0;
        let wt = 0;
        for (let c = 0; c < 4; c++) {
          const w = sw.getComponent(i, c);
          if (!w) continue;
          const e = K[si.getComponent(i, c)];
          px += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
          py += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
          pz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
          qx += w * (e[0] * nx + e[4] * ny + e[8] * nz);
          qy += w * (e[1] * nx + e[5] * ny + e[9] * nz);
          qz += w * (e[2] * nx + e[6] * ny + e[10] * nz);
          wt += w;
        }
        if (wt > 0 && wt !== 1) { px /= wt; py /= wt; pz /= wt; }
        n.set(qx, qy, qz).normalize();
      } else {
        v.set(x, y, z).applyMatrix4(_L); px = v.x; py = v.y; pz = v.z;
        n.set(nx, ny, nz).applyMatrix3(nm).normalize();
      }
      const k = (vo + i) * 3;
      P[k] = px; P[k + 1] = py; P[k + 2] = pz;
      N[k] = n.x; N[k + 1] = n.y; N[k + 2] = n.z;
      if (col) { C[k] = col.getX(i); C[k + 1] = col.getY(i); C[k + 2] = col.getZ(i); }
      else { C[k] = C[k + 1] = C[k + 2] = 1; }
      if (U && uv) { U[(vo + i) * 2] = uv.getX(i); U[(vo + i) * 2 + 1] = uv.getY(i); }
    }
    const count = g.index ? g.index.count : pos.count;
    if (g.index && vo === 0) I.set(g.index.array, io);
    else for (let t = 0; t < count; t++) I[io + t] = (g.index ? g.index.getX(t) : t) + vo;
    let mi = materials.indexOf(p.material);
    if (mi < 0) { mi = materials.length; materials.push(p.material); }
    const last = geometry.groups[geometry.groups.length - 1];
    if (last && last.materialIndex === mi && last.start + last.count === io) last.count += count;
    else geometry.addGroup(io, count, mi);
    vo += pos.count; io += count;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(C, 3));
  if (U) geometry.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  geometry.setIndex(new THREE.BufferAttribute(I, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.name = 'cadavre';
  mesh.userData.cadavre = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.copy(root.position);
  mesh.quaternion.copy(root.quaternion);
  mesh.scale.copy(root.scale);
  return mesh;
}

export function createCorpses(scene) {
  const entries = [];                 // du plus ancien au plus récent
  const byState = new Map();          // état de cadavre (simulation) → entrée
  const aLiberer = [];                // personnages sortis de la scène, à libérer
  let stamp = 0;

  function remove(i) {
    const en = entries[i];
    entries.splice(i, 1);
    byState.delete(en.state);
    en.character.object3D.removeFromParent(); aLiberer.push(en.character);
    if (en.mesh) { en.mesh.removeFromParent(); en.mesh.geometry.dispose(); }
  }

  function bake(en) {
    const o = en.character.object3D;
    en.mesh = bakePose(o);
    scene.add(en.mesh);
    o.removeFromParent();             // gardé pour un réveil ; la texture des os sera recréée au besoin
    o.traverse(m => { if (m.isSkinnedMesh && m.skeleton) m.skeleton.dispose(); });
  }
  function degeler(en) {
    en.mesh.removeFromParent(); en.mesh.geometry.dispose(); en.mesh = null;
    scene.add(en.character.object3D);
  }

  function poser(en, state, dt) {
    const c = en.state, ch = en.character;
    en.t += dt;
    const poids = en.fondu > 0 ? Math.min(1, en.t / en.fondu) : 1;
    if (en.pret) return;                                            // immobile, déjà dans sa pose finale
    if (!poseFromPoints(ch, c.pts, { alpha: c.settled ? 1 : state.corpsT / RD_PAS, poids })) ch.object3D.position.set(c.x, c.pts[2].g, c.y);
    en.pret = c.settled && poids === 1;
  }

  return {
    // corpseState : entrée de state.corpses ; character : personnage dans sa dernière image d'animation ;
    // fondu (s) : passage de cette image au corps physique, 0 = tout de suite.
    add(corpseState, character, fondu = FONDU_S) {
      const old = byState.get(corpseState);
      if (old) remove(entries.indexOf(old));
      if (character.object3D.parent !== scene) scene.add(character.object3D);
      if (fondu > 0) reprendrePose(character);
      const en = { state: corpseState, character, mesh: null, t: 0, fondu, pret: false, version: corpseState.version, stamp };
      entries.push(en);
      byState.set(corpseState, en);
      while (entries.length > MAX_CORPS_VUS) remove(0);
    },
    // Retire les cadavres que la simulation n'a plus. À appeler avant tout add() : au plafond, la place libérée est celle du
    // corps retiré par la simulation, jamais celle d'un corps encore là.
    purger(state) {
      stamp++;
      for (const c of state.corpses) { const en = byState.get(c); if (en) en.stamp = stamp; }
      for (let i = entries.length - 1; i >= 0; i--) if (entries[i].stamp !== stamp) remove(i);
    },
    has(corpseState) { return byState.has(corpseState); },
    sync(state, dt = 0) {
      this.purger(state);
      for (let i = 0; i < LIBERES_PAR_IMAGE && aLiberer.length; i++) aLiberer.shift().dispose();
      let bakes = 0;
      for (let i = 0; i < entries.length; i++) {
        const en = entries[i];
        const chez = state.map && chezQui(state.map, en.state.x, en.state.y), vu = !(chez && chez.masse); (en.mesh || en.character.object3D).visible = vu;   // dans une maison réduite à une dalle
        if (en.version !== en.state.version) { en.version = en.state.version; en.pret = false; if (en.mesh) degeler(en); }
        if (en.mesh) continue;
        poser(en, state, dt);
        if (en.pret && vu && bakes < BAKES_PAR_IMAGE) { bake(en); bakes++; }
      }
    },
    count() { return entries.length; },
    baked() { let n = 0; for (const en of entries) if (en.mesh) n++; return n; },
    objectOf(corpseState) { const en = byState.get(corpseState); return en ? (en.mesh || en.character.object3D) : null; },
    clear() { while (entries.length) remove(entries.length - 1); while (aLiberer.length) aLiberer.pop().dispose(); },
  };
}
