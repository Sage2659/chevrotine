// Les triple-deckers (sim/tripledeckers.js) vus par le joueur : porches empilés, escaliers de secours, enseignes, sacs de sable,
// palissades, grillage et paniers de basket, camp des pillards, gyrophares ; et le trait de visée des pillards (sim/pillards.js).
//   createTripledeckers(scene) → { preparer(map), sync(state, dt) } ; preparer : à chaque changement de carte : construit le décor si
//   c'est cette carte, le retire sinon.
// Les murs viennent de buildingMesh.js. Tout est posé dans le repère de map.plan, façades au sud, puis retourné avec la carte
// (decor.js). Un lot de boîtes par bloc de maisons : ce qui est hors de l'écran n'est pas dessiné.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { ENSEIGNES, Z_TOIT } from '../sim/tripledeckers.js';
import { MODELES, poseVoitures } from './cityProps.js';
import { VOXEL_U } from './voxel.js';
import { percer } from './occlusion.js';
import { detruire, ecrire, semer } from './decor.js';

const ETAGES = [12, 54, 88], HAUT_PORCHE = 122;      // planchers des porches et leur toit [u] ; les fenêtres sont entre
const BLANC = '#e9e5da', BLANC_2 = '#d3cec0', NOIR = '#25272b', NOIR_2 = '#34373d', MARCHE = '#a59a86';
const TOILE = ['#b3a274', '#a8976a', '#bcab7d'], PLANCHE = ['#7a5a38', '#6e5032', '#86653f'], ZINC = '#8b9297';
const VISEURS = 24, MORCEAU = 26 * T;                // traits de visée montrés à la fois ; côté d'un lot de décor [u]
const alea = (a, b, c = 0) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 974634497)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function maillage() {                                // grillage : losanges de fil, transparents entre eux
  const n = 48, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d');
  c.strokeStyle = 'rgba(190,198,204,.75)'; c.lineWidth = 1.6;
  for (let i = -n; i <= n * 2; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + n, n); c.moveTo(i, 0); c.lineTo(i - n, n); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createTripledeckers(scene) {
  let g = null, map = null, tr = false, feu = null, gyros = [], t = 0;
  const viseurs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(.5, 0, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), VISEURS);
  viseurs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(VISEURS * 3), 3); viseurs.frustumCulled = false; viseurs.count = 0; viseurs.visible = false; viseurs.name = 'viseurs'; scene.add(viseurs);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _x = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3();

  function retirer() { if (!g) return; detruire(scene, g); g = map = feu = null; gyros = []; }

  function porche(B, { c, r, l, mur, v }) {
    const X = c * T + 5, W = l * T - 10, Z = r * T, P = T - 4;
    for (const [i, y] of ETAGES.entries()) {
      B.push([X, y - 5, Z, W, 5, P, BLANC_2], [X, y - 5, Z + P, W, 4, 2, BLANC]);
      if (!i) B.push([X, 0, Z, W, 7, P, '#8c8272']);
      // garde-corps : ouvert devant l'escalier au rez-de-chaussée
      for (const [a, b] of i ? [[X, X + W]] : [[X, X + W / 2 - 22], [X + W / 2 + 22, X + W]]) {
        B.push([a, y + 15, Z + P - 3, b - a, 3, 4, BLANC]);
        for (let x = a + 6; x < b - 3; x += 11) B.push([x, y, Z + P - 2, 2.5, 15, 2.5, BLANC]);
      }
      B.push([X + W - 3, y + 15, Z, 3, 3, P, BLANC]); for (let z = Z + 6; z < Z + P - 6; z += 11) B.push([X + W - 3, y, z, 2.5, 15, 2.5, BLANC]);
      const haut = (ETAGES[i + 1] ?? HAUT_PORCHE) - 5;
      for (const x of [X, X + W / 3 - 2, X + W * 2 / 3 - 2, X + W - 5]) if (i || (x !== X + W / 2)) B.push([x, y, Z + P - 5, 5, haut - y, 5, BLANC]);
      if (alea(c, r, i) < .5) { const x = X + 20 + alea(c, r, i + 9) * (W - 70); B.push([x, y, Z + 12, 14, 10, 13, ['#7a3b34', '#4c5a4a', '#3f5566'][i]], [x, y + 10, Z + 10, 14, 11, 3, '#5b4a36']); }   // une chaise
    }
    B.push([X - 4, HAUT_PORCHE - 5, Z, W + 8, 6, P + 4, BLANC], [X - 2, HAUT_PORCHE + 1, Z, W + 4, 3, P + 2, ['#4a4c52', '#5b5550', '#41484f'][v]]);
    for (let i = 0; i < 3; i++) B.push([X + W / 2 - 20, 0, Z + T - 4 + i * 9, 40, 11 - i * 3.5, 9, MARCHE]);   // perron
    B.push([X, 0, (r + 2) * T - 5, W / 2 - 24, 7, 4, '#8d8878'], [X + W / 2 + 24, 0, (r + 2) * T - 5, W / 2 - 24, 7, 4, '#8d8878']);   // muret de la pelouse
    if (mur) B.push([X - 5, 0, Z - 1, 4, HAUT_PORCHE, 2, BLANC], [X + W + 1, 0, Z - 1, 4, HAUT_PORCHE, 2, BLANC]);
  }

  // Escalier de secours : paliers noirs à chaque étage, volées en biais, l'échelle qui descend jusqu'au trottoir et passe l'acrotère.
  function secours(B, { c, r, l, echelle }) {
    const Z = (r + 7) * T, x0 = (echelle - 1) * T - 10, W = 2.4 * T, P = 24;
    for (const y of [54, 90, 126]) {
      B.push([x0, y - 2, Z, W, 2.5, P, NOIR_2]);
      for (const h of [8, 16]) B.push([x0, y + h, Z + P - 2, W, 2, 2, NOIR], [x0 + W - 2, y + h, Z, 2, 2, P, NOIR]);
      for (let x = x0; x < x0 + W; x += 14) B.push([x, y, Z + P - 2, 2, 17, 2, NOIR]);
      if (y > 54) for (let i = 0; i < 9; i++) B.push([x0 + 12 + i * 7, y - 36 + i * 4, Z + 5, 8, 2, 12, NOIR]);
      B.push([x0 + 4, y - 14, Z, 2, 13, 2, NOIR], [x0 + W - 6, y - 14, Z, 2, 13, 2, NOIR]);
    }
    const ex = echelle * T + T / 2; for (const s of [-9, 7]) B.push([ex + s, 2, Z + P, 2.5, 56, 2.5, NOIR], [ex + s, 126, Z + 4, 2.5, 32, 2.5, NOIR]);
    for (let y = 8; y < 56; y += 7) B.push([ex - 8, y, Z + P, 16, 2, 2.5, '#d8a83a']);   // barreaux jaunes : c'est là qu'on monte
  }

  function immeuble(B, b) {
    const { c, r, l, sorte, echelle } = b, X = c * T, Z = (r + 7) * T, W = l * T;
    B.push([X - 2, 128, Z - 5, W + 4, 12, 9, '#c9bda4'], [X, 122, Z, W, 6, 5, '#b5a88e'], [X, 48, Z, W, 6, 5, '#c9bda4']);   // corniche, bandeau
    if (sorte) {
      const e = ENSEIGNES[sorte], w = Math.min(W - T * 2.6, e.nom.length * 19 + 24), x = X + (W - T * 2.4) / 2;
      B.push([x - w / 2 - 4, 47, Z + 2, w + 8, 27, 5, e.bandeau]); ecrire(g, [[e.nom, 1]], e.bandeau, e.encre, x, 60.5, Z + 7.6, w, 23, { tr });
      for (let i = 0, a = x - w / 2; a < x + w / 2 - 10; a += 18, i++) B.push([a, 43, Z + 5, 18, 4, 18, i % 2 ? '#e6decd' : e.bandeau]);
    } else { const x = X + (l / 2 - 1) * T; B.push([x - 26, 46, Z, 52, 5, 20, '#4c5a4a'], [x - 24, 0, Z, 48, 5, 16, MARCHE]); }
    if (echelle >= 0) secours(B, b);
  }

  function sacs(B, l) {
    const la = new Set(l.map(([c, r]) => c + ',' + r));
    for (const [c, r] of l) {
      const long = la.has(c + 1 + ',' + r) || la.has(c - 1 + ',' + r);
      for (let h = 0; h < 4; h++) for (let i = 0; i < 3; i++) for (let j = 0; j < (h < 2 ? 2 : 1); j++) {
        const a = i * 16 + (h % 2 ? 2 : -2), b = (h < 2 ? 5 + j * 17 : 14), f = TOILE[Math.floor(alea(c * 7 + i, r * 5 + j, h) * 3)];
        if (long) B.push([c * T + a, h * 8, r * T + b, 15.4, 7.4, 17, f]); else B.push([c * T + b, h * 8, r * T + a, 17, 7.4, 15.4, f]);
      }
    }
  }
  const palissades = (B, l) => { for (const [c, r] of l) {
    for (let i = 0; i < 5; i++) B.push([c * T + i * 9.6 + .4, 0, r * T + 21, 8.8, 50 + Math.floor(alea(c, r, i) * 3) * 3, 3, PLANCHE[Math.floor(alea(c, i, r) * 3)]]);
    for (const y of [14, 38]) B.push([c * T, y, r * T + 24, T, 4, 3, PLANCHE[1]]);
  } };

  function terrain(B, [c0, r0, c1, r1], grilles) {
    const tex = maillage(), mat = percer(new THREE.MeshLambertMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    const pans = new THREE.InstancedMesh(new THREE.PlaneGeometry(T, 84), mat, grilles.length), quart = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    grilles.forEach(([c, r], i) => {
      const long = r === r0 || r === r1 - 1, x = (c + .5) * T, z = (r + .5) * T;
      _m.identity(); if (long === tr) _m.copy(quart); _m.setPosition(tr ? z : x, 44, tr ? x : z); pans.setMatrixAt(i, _m);
      B.push([x - 2, 0, z - 2, 4, 90, 4, ZINC]); for (const y of [2, 86]) B.push(long ? [x - T / 2, y, z - 1.5, T, 3, 3, ZINC] : [x - 1.5, y, z - T / 2, 3, 3, T, ZINC]);
    });
    pans.computeBoundingSphere(); g.add(pans);
    const mz = (r0 + r1 + 1) / 2 * T;
    for (const [x, s] of [[(c0 + 1.3) * T, 1], [(c1 - 1.3) * T, -1]]) B.push([x - 3, 0, mz - 3, 6, 82, 6, NOIR_2], [x - 3 + s * 3, 74, mz - 3, Math.max(8, 26), 5, 6, NOIR_2],
      [x + s * 26 - 2, 66, mz - 24, 4, 34, 48, '#e8e6df'], [x + s * 26 + (s > 0 ? 2 : -3), 72, mz - 9, 1.4, 13, 18, '#c8402f'], [x + s * 26 + (s > 0 ? 2 : -20), 71, mz - 9, 18, 2.4, 2, '#e0662a'], [x + s * 26 + (s > 0 ? 2 : -20), 71, mz + 7, 18, 2.4, 2, '#e0662a'], [x + s * 26 + (s > 0 ? 18 : -20), 71, mz - 9, 2, 2.4, 18, '#e0662a']);
  }

  function camp(B, P) {
    for (const [c, r] of P.tentes) { const X = c * T, Z = r * T - T; for (let i = 0; i < 9; i++) B.push([X + i * 5.2, 0 + i * 7, Z + 4, 96 - i * 10.4, 7, 92, i % 4 === 3 ? '#4d5a3a' : '#59683f']); B.push([X + 34, 0, Z + 96, 28, 44, 1.5, '#22261b']); }
    const [bc, br] = P.brasero, x = bc * T, z = (br - .5) * T;
    B.push([x - 11, 0, z - 11, 22, 27, 22, '#5a3a28'], [x - 12, 9, z - 12, 24, 2, 24, '#3c281c'], [x - 12, 19, z - 12, 24, 2, 24, '#3c281c']);
    feu = semer(g, [[x - 9, 26, z - 9, 18, 5, 18, '#ff9a3a'], [x - 5, 30, z - 6, 10, 9, 10, '#ffc04a'], [x - 2, 38, z - 2, 5, 7, 5, '#ffe08a']], { ombre: false, lumineux: true, tr });
  }

  function construire(m) {
    const P = m.plan, lots = new Map(); map = m; tr = P.retourne;
    g = new THREE.Group(); g.name = 'tripledeckers'; scene.add(g);
    const lot = (c, r) => { const k = Math.floor(c * T / MORCEAU) + ',' + Math.floor(r * T / MORCEAU); if (!lots.has(k)) lots.set(k, []); return lots.get(k); };
    for (const p of P.porches) porche(lot(p.c, p.r), p);
    for (const b of P.immeubles) immeuble(lot(b.c, b.r), b);
    { const parLot = new Map(); for (const s of P.sacs) { const B = lot(...s); if (!parLot.has(B)) parLot.set(B, []); parLot.get(B).push(s); } for (const [B, l] of parLot) sacs(B, l); }
    for (const p of P.palissades) palissades(lot(...p), [p]);
    for (const [c, r] of P.clims) lot(c, r).push([c * T + 5, Z_TOIT, r * T + 8, 38, 24, 32, ZINC], [c * T + 9, Z_TOIT + 24, r * T + 12, 30, 3, 24, NOIR_2], [c * T + 2, Z_TOIT, r * T + 5, 44, 3, 38, '#6f6c66']);
    for (const [c, r] of P.poubelles) lot(c, r).push([c * T + 5, 4, r * T + 7, 86, 30, 34, '#3f5f4a'], [c * T + 3, 34, r * T + 5, 90, 5, 38, '#2f4938'], [c * T + 46, 39, r * T + 7, 3, 2, 34, NOIR]);
    const T0 = P.terrain; terrain(lot(T0[0], T0[1]), T0, P.grilles); camp(lot(m.plan.brasero[0], m.plan.brasero[1]), P);
    for (const B of lots.values()) if (B.length) semer(g, B, { tr, horsChamp: true });
    ecriteau(P);
    // gyrophares : une barre rouge et bleue sur le toit des voitures de police
    const poses = poseVoitures(m);
    for (const n of P.police) {
      const q = poses[n], h = MODELES[q.modele].toit * VOXEL_U, gr = new THREE.Group();
      const piece = (x, y, z, w, hh, d, couleur, lumineux) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), percer(lumineux ? new THREE.MeshBasicMaterial({ color: couleur }) : new THREE.MeshLambertMaterial({ color: couleur }))); e.position.set(x, y, z); e.castShadow = !lumineux; gr.add(e); return e; };
      const L = q.L, l = 24 * VOXEL_U; piece(0, h + 1, 0, 7, 3, 32, NOIR, false);
      const rouge = piece(0, h + 4, -9, 6, 5, 13, '#ff3a2e', true), bleu = piece(0, h + 4, 9, 6, 5, 13, '#3a6aff', true);
      for (const s of [-1, 1]) piece(0, 15, s * (l / 2 + .4), L * .34, 13, 1.4, '#23262b', false);   // portières noires
      gr.position.set(q.x, 0, q.y); gr.rotation.y = -q.ang; g.add(gr); gyros.push({ n, gr, rouge, bleu });
    }
  }
  function ecriteau(P) {                             // à l'entrée du camp
    const x = (P.bidons[0] - 1.7) * T, z = (P.brasero[1] + 4.6) * T;
    ecrire(g, [['KEEP OUT', 1.4], ['WE SHOOT', 1]], '#6e5032', '#e8e0cc', x, 62, z, 76, 34, { tr });
    semer(g, [[x - 36, 0, z - 5, 4, 80, 4, PLANCHE[0]], [x + 32, 0, z - 5, 4, 80, 4, PLANCHE[0]]], { tr });
  }

  // Un pillard vise : un trait rouge, du canon vers sa cible, de plus en plus vif jusqu'au tir.
  function viser(state) {
    let n = 0;
    for (const e of state.enemies) {
      if (!e.vise || n >= VISEURS || e.type !== 'pillard') continue;
      const a = Math.atan2(e.vise.y - e.y, e.vise.x - e.x), y0 = 44 + (e.z0 || 0), y1 = 38 + (e.vise.z0 || 0), k = e.geste === 'tire' ? 1 : e.viseT;
      _p.set(e.x + Math.cos(a) * 24, y0, e.y + Math.sin(a) * 24); _d.set(e.vise.x, y1, e.vise.y).sub(_p); const l = _d.length(); if (l < 8) continue;
      _q.setFromUnitVectors(_x, _d.divideScalar(l)); const ep = .7 + 1.3 * k; _s.set(l, ep, ep);
      viseurs.setMatrixAt(n, _m.compose(_p, _q, _s)); viseurs.setColorAt(n, _c.set('#ff2a1c').multiplyScalar(.15 + .75 * k * k)); n++;
    }
    viseurs.count = n; viseurs.visible = n > 0; if (n) { viseurs.instanceMatrix.needsUpdate = true; viseurs.instanceColor.needsUpdate = true; }
  }

  return {
    preparer(m) { retirer(); viseurs.count = 0; viseurs.visible = false; if (m.plan && m.id === 'tripledeckers') construire(m); },
    sync(state, dt) {
      if (!g || state.map !== map) return;
      t += dt; viser(state);
      const f = .75 + .25 * Math.sin(t * 13) * Math.sin(t * 7.3); feu.material.color.setScalar(f + .15);
      for (const q of gyros) {
        const mort = state.cars[q.n].wreck, a = t * 2.2 % 1 < .5; q.rouge.material.color.set(mort ? '#2a1512' : a ? '#ff3a2e' : '#5a1512'); q.bleu.material.color.set(mort ? '#12162a' : a ? '#141f4a' : '#4a7aff');
      }
    },
  };
}
