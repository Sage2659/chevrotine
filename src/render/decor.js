// Outils communs aux décors du mode roguelite (stripmall.js, tripledeckers.js, downtown.js) : boîtes et panneaux écrits, posés dans le repère du
// plan, façades au sud. tr : la carte est retournée le long de sa diagonale, X et Z sont échangés. Tout est percé autour du héros.
//   semer(parent, boites, options) → InstancedMesh ; boites : [x, y, z, w, h, d, couleur], coin minimum, unités ; pied : hauteur qui ne se perce jamais, attache : tient à un immeuble fermé et s'efface avec lui (occlusion.js)
//   ecrire(parent, lignes, fond, encre, x, y, z, l, h, options) → Mesh ; lignes : [[texte, poids]] ; (x, y, z) : le milieu
//   detruire(scene, groupe) : le retire et libère tout
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { percer } from './occlusion.js';
import { POLICE_TEXTE } from './hud.js';

function panneauTexte(lignes, fond, encre, l, h) {
  const k = 3, cv = document.createElement('canvas'); cv.width = Math.round(l * k); cv.height = Math.round(h * k);
  const c = cv.getContext('2d'); c.fillStyle = fond; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = encre; c.textAlign = 'center'; c.textBaseline = 'middle';
  const poids = lignes.map(q => q[1]), total = poids.reduce((a, b) => a + b, 0); let y = 0;
  for (const [texte, p] of lignes) {
    const bande = cv.height * p / total; let px = bande * .82; const police = () => { c.font = `900 ${px}px ${POLICE_TEXTE}`; };
    police(); const w = c.measureText(texte).width, place = cv.width * .92; if (w > place) { px *= place / w; police(); }
    c.fillText(texte, cv.width / 2, y + bande / 2 + px * .04); y += bande;
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const cube = () => new THREE.BoxGeometry(1, 1, 1);
export function semer(parent, boites, { ombre = true, efface = false, lumineux = false, tr = false, horsChamp = false, pied = 0, attache = false } = {}) {
  const mat = lumineux ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial(); mat.userData.grain = !lumineux; mat.userData.pied = pied; mat.userData.attache = attache; percer(mat); if (efface) mat.transparent = true;
  const m = new THREE.InstancedMesh(cube(), mat, boites.length), _m = new THREE.Matrix4(), _c = new THREE.Color();
  boites.forEach(([x, y, z, w, h, d, couleur], i) => {
    if (tr) [x, z, w, d] = [z, x, d, w];
    m.setMatrixAt(i, _m.makeScale(w, h, d).setPosition(x + w / 2, y + h / 2, z + d / 2)); m.setColorAt(i, _c.set(couleur));
  });
  m.castShadow = ombre; m.receiveShadow = !lumineux; m.frustumCulled = horsChamp; if (horsChamp) m.computeBoundingSphere();   // horsChamp : non dessiné quand il sort de l'écran
  parent.add(m); return m;
}
export function ecrire(parent, lignes, fond, encre, x, y, z, l, h, { efface = false, tr = false, attache = false } = {}) {
  const tex = panneauTexte(lignes, fond, encre, l, h), mat = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .12 }); mat.userData.attache = attache; percer(mat); if (efface) mat.transparent = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), mat);
  if (tr) { m.position.set(z, y, x); m.rotation.y = Math.PI / 2; } else m.position.set(x, y, z);
  parent.add(m); return m;
}
export function detruire(scene, g) {
  scene.remove(g); g.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
}

// Fait disparaître d'un lot (semer) les boîtes `de` à `fin` ; celles qui montent au-delà de `garde` ne perdent que leur bas. Renvoie ce qui est parti.
const _mb = new THREE.Matrix4(), _cb = new THREE.Color();
export function effacerBoites(m, de, fin, garde = Infinity) {
  const M = m.instanceMatrix.array, out = [];
  for (let i = de; i < fin; i++) {
    const o = i * 16; if (!M[o + 5] && !M[o] && !M[o + 10]) continue;
    m.getMatrixAt(i, _mb); m.getColorAt(i, _cb); const e = _mb.elements, w = Math.hypot(e[0], e[1], e[2]), h = Math.hypot(e[4], e[5], e[6]), d = Math.hypot(e[8], e[9], e[10]), c = m.geometry.boundingBox ? 0 : m.geometry.computeBoundingBox(), z = m.geometry.boundingBox.min.x === 0 ? .5 : 0, X = e[12] + z * (e[0] + e[4] + e[8]), Y = e[13] + z * (e[1] + e[5] + e[9]), Z = e[14] + z * (e[2] + e[6] + e[10]);
    const bas = Y - h / 2, haut = Y + h / 2;
    if (haut > garde + 2) { if (bas < garde) { const n = haut - garde; M[o + 5] = n; M[o + 13] = garde + n / 2; out.push([X - w / 2, bas, Z - d / 2, w, garde - bas, d, '#' + _cb.getHexString()]); } continue; }
    M.fill(0, o, o + 16); out.push([X - w / 2, bas, Z - d / 2, w, h, d, '#' + _cb.getHexString()]);
  }
  m.instanceMatrix.needsUpdate = true; return out;
}
// Tout ce qu'un décor de carte a dans la case (c, r).
export function effacerCase(g, c, r) {
  const out = [];
  g.traverse(m => { if (!m.isInstancedMesh) return; const M = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) { const x = M[i * 16 + 12], z = M[i * 16 + 14]; if (x >= c * T - .1 && x < (c + 1) * T - .1 && z >= r * T - .1 && z < (r + 1) * T - .1) out.push(...effacerBoites(m, i, i + 1)); } });
  return out;
}

// Hasard fixe d'une case : 0…1, toujours le même pour les mêmes nombres.
export const alea = (a, b, c = 0) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 974634497)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Texture d'un pan de grillage.
export function maillage() {                         // losanges de fil, transparents entre eux
  const n = 48, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d');
  c.strokeStyle = 'rgba(190,198,204,.75)'; c.lineWidth = 1.6;
  for (let i = -n; i <= n * 2; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + n, n); c.moveTo(i, 0); c.lineTo(i - n, n); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Murets de sacs de sable. B : boîtes à compléter ; l : cases [c, r] ; un mur suit ses voisines.
const TOILE = ['#b3a274', '#a8976a', '#bcab7d'];
export function sacs(B, l) {
  const la = new Set(l.map(([c, r]) => c + ',' + r));
  for (const [c, r] of l) {
    const long = la.has(c + 1 + ',' + r) || la.has(c - 1 + ',' + r);
    for (let h = 0; h < 4; h++) for (let i = 0; i < 3; i++) for (let j = 0; j < (h < 2 ? 2 : 1); j++) {
      const a = i * 16 + (h % 2 ? 2 : -2), b = (h < 2 ? 5 + j * 17 : 14), f = TOILE[Math.floor(alea(c * 7 + i, r * 5 + j, h) * 3)];
      if (long) B.push([c * T + a, h * 8, r * T + b, 15.4, 7.4, 17, f]); else B.push([c * T + b, h * 8, r * T + a, 17, 7.4, 15.4, f]);
    }
  }
}
