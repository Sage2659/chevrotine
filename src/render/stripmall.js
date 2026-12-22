// Le strip mall (sim/stripmall.js) vu par le joueur : enseignes, rayons, toit et rideau du magasin géant, station-service, mâts.
//   createStripmall(scene) → { preparer(map), sync(state, dt), sombre, eclaire } ; preparer : à chaque changement de carte : construit
//   le décor si c'est cette carte, le retire sinon ; sombre, eclaire (0…1) : le héros est dans le magasin, sans ou avec courant (lights.js).
// Les murs et les vitrines viennent de buildingMesh.js, les voitures de cityProps.js. Tout est posé dans le repère de map.plan, façades au
// sud, puis retourné avec la carte (X et Z échangés). Le toit s'efface quand le héros entre, mais garde son ombre : c'est elle qui
// fait le noir. Tout est percé autour du héros (occlusion.js), sauf ce que l'on ne voit que de l'intérieur.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { COMMERCES, STATION } from '../sim/stripmall.js';
import { percer } from './occlusion.js';
import { POLICE_TEXTE } from './hud.js';

const MUR_H = 80, HAUT_BOUTIQUE = 84, FONDU = 5;     // unités (hauteurMur, buildingMesh.js) ; vitesse d'effacement des toits (/s)
const BORDEAUX = '#7d2430', CREME = '#e6decd', SOMBRE = '#3a3a3d', ACIER = '#8f979e';
const ZINC = ['#7c8489', '#6f777c'], BOIS = '#8a6238';
// Produits des rayons, par genre : conserves, boissons, hygiène, jouets, outils.
const PRODUITS = [['#b8402f', '#d8b04a', '#8a9a4a', '#d9d2c2'], ['#2f6fa8', '#c9453a', '#3f8f5a', '#e8e4d8'], ['#e9e6de', '#8fb8cf', '#d59ab0', '#c8d6a4'], ['#e07b2f', '#4a78c0', '#d8c33a', '#9a4fa0'], ['#7c8489', '#b5552f', '#3f4a52', '#c9a227']];
const alea = (a, b, c = 0) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 974634497)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- textes d'enseigne ----------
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

export function createStripmall(scene) {
  let g = null, map = null, toit = null, auvent = null, interieur = null, neons = null, rideau = null, enseigne = null, moteur = null, voyant = null, tr = false;
  let vuToit = 1, vuAuvent = 1, leve = 0, sombre = 0, eclaire = 0, t = 0;

  function retirer() {
    if (!g) return;
    scene.remove(g); g.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
    g = map = toit = auvent = interieur = neons = rideau = enseigne = moteur = voyant = null; sombre = eclaire = leve = 0; vuToit = vuAuvent = 1;
  }

  // boites : [x, y, z, w, h, d, couleur], coin minimum, unités, repère du plan → un seul maillage
  function semer(parent, boites, { ombre = true, efface = false, lumineux = false } = {}) {
    const mat = lumineux ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial(); percer(mat); if (efface) mat.transparent = true;
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, boites.length), _m = new THREE.Matrix4(), _c = new THREE.Color();
    boites.forEach(([x, y, z, w, h, d, couleur], i) => {
      if (tr) [x, z, w, d] = [z, x, d, w];
      m.setMatrixAt(i, _m.makeScale(w, h, d).setPosition(x + w / 2, y + h / 2, z + d / 2)); m.setColorAt(i, _c.set(couleur));
    });
    m.castShadow = ombre; m.receiveShadow = !lumineux; m.frustumCulled = false; parent.add(m); return m;
  }
  // Panneau écrit, face au sud, centré en (x, y, z)
  function ecrire(parent, lignes, fond, encre, x, y, z, l, h, { efface = false } = {}) {
    const tex = panneauTexte(lignes, fond, encre, l, h), mat = percer(new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .12 })); if (efface) mat.transparent = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), mat);
    if (tr) { m.position.set(z, y, x); m.rotation.y = Math.PI / 2; } else m.position.set(x, y, z);
    parent.add(m); return m;
  }

  // Bandeau, enseigne, piliers et toiture d'une boutique ; b : { c, r, l, p } en cases
  function facade(B, b, { nom, bandeau, encre }, store) {
    const X = b.c * T, Z = (b.r + b.p) * T, W = b.l * T, l = Math.min(W - 40, nom.length * 21 + 24);
    B.push([X, 54, Z, W, 32, 6, bandeau], [X - 1, 86, Z - 8, W + 2, 6, 16, CREME]);
    for (const x of [X, X + W - 6]) B.push([x, 0, Z, 6, 54, 5, SOMBRE]);
    if (store) for (let x = X + 8, i = 0; x < X + W - 20; x += 24, i++) B.push([x, 49, Z + 5, Math.min(24, X + W - 8 - x), 4, 17, i % 2 ? CREME : bandeau]);
    const n = 1 + Math.floor(alea(b.c, b.r) * 2); for (let i = 0; i < n; i++) { const x = X + W * (.25 + .4 * i), z = b.r * T + 90 + 110 * alea(b.c, i, 3); B.push([x, HAUT_BOUTIQUE - 8, z, 46, 24, 36, ZINC[0]], [x + 6, HAUT_BOUTIQUE + 16, z + 5, 26, 4, 26, SOMBRE]); }
    ecrire(g, [[nom, 1]], bandeau, encre, X + W / 2, 70, Z + 6.6, l, 27);
  }

  function construire(m) {
    const P = m.plan, M = P.magasin; map = m; tr = P.retourne;
    g = new THREE.Group(); g.name = 'stripmall'; scene.add(g);
    toit = new THREE.Group(); auvent = new THREE.Group(); interieur = new THREE.Group(); g.add(toit, auvent, interieur);
    const B = [];

    // ---------- boutiques, station, panneau publicitaire ----------
    for (const b of P.commerces) facade(B, b, COMMERCES[b.sorte], b.sorte === 'diner' || b.sorte === 'laverie' || b.sorte === 'drugstore');
    facade(B, P.station, STATION, false);
    { const b = P.commerces.find(q => q.sorte === P.panneau.boutique), X = (b.c + b.l / 2) * T, Z = (b.r + b.p) * T - 34;
      for (const x of [-70, 62]) B.push([X + x, HAUT_BOUTIQUE - 8, Z, 8, 40, 8, SOMBRE], [X + x, HAUT_BOUTIQUE - 8, Z - 40, 8, 8, 40, SOMBRE]);
      B.push([X - 124, 112, Z + 2, 248, 86, 8, BORDEAUX]);
      ecrire(g, [[P.panneau.texte, 1]], CREME, BORDEAUX, X, 155, Z + 10.6, 236, 74); }
    { const q = P.commerces.find(b => b.sorte === 'quincaillerie'), X = q.c * T, Z = (q.r + q.p) * T;   // planches devant la quincaillerie
      for (let i = 0; i < 5; i++) B.push([X + (q.l - 4) * T + i * 3, i * 5, Z + 8, 120, 4.4, 26, i % 2 ? BOIS : '#a5814f']); }

    // ---------- pompes, mâts, bennes, chariots, groupe électrogène ----------
    for (const [c, r] of P.pompes) { const x = c * T + 12, z = r * T + 14; B.push([x, 0, z, 24, 12, 20, SOMBRE], [x, 12, z, 24, 34, 20, '#c43a30'], [x + 3, 26, z + 20, 18, 14, 1.4, '#e9e4d6'], [x + 6, 31, z + 21, 12, 6, 1, '#26323a'], [x - 1, 46, z - 1, 26, 7, 22, CREME], [x + 24, 16, z + 6, 3, 20, 5, '#1b1d20']); }
    for (const [c, r] of P.poteaux) B.push([c * T + 18, 0, r * T + 18, 12, 98, 12, ACIER], [c * T + 14, 0, r * T + 14, 20, 14, 20, '#d2a62b']);
    for (const q of P.mats) {
      const x = (q.c + .5) * T, z = (q.r + .5) * T; B.push([x - 6, 0, z - 6, 12, 132, 12, SOMBRE], [x - 78, 126, z - 5, 156, 74, 10, BORDEAUX]);
      ecrire(g, q.texte === 'MEGA MART' ? [['DISCOUNT', 2], ['MEGA MART', 3]] : [[q.texte, 1]], CREME, BORDEAUX, x, 163, z + 5.8, 146, 64);
    }
    for (const [c, r] of P.bennes) { const x = c * T + 4, z = r * T + 4; B.push([x, 4, z, 88, 32, 40, '#35563f'], [x - 1, 36, z - 1, 42, 4, 42, '#223a2a'], [x + 47, 36, z - 1, 42, 4, 42, '#223a2a'], [x + 6, 0, z + 4, 8, 4, 32, '#1b1d20'], [x + 74, 0, z + 4, 8, 4, 32, '#1b1d20'], [x + 40, 14, z + 40, 8, 12, 2, '#c9a227']); }
    for (const [c, r] of P.corrals) {                // chariots emboîtés entre deux barres
      const x = c * T, z = r * T; for (const d of [2, 43]) B.push([x + d, 22, z + 2, 3, 3, 92, '#c9a227'], [x + d, 0, z + 2, 3, 24, 3, '#c9a227'], [x + d, 0, z + 91, 3, 24, 3, '#c9a227']);
      for (let i = 0; i < 5; i++) { const Z = z + 8 + i * 13; B.push([x + 11, 12, Z, 25, 13, 2, ACIER], [x + 11, 12, Z, 2, 13, 22, ACIER], [x + 34, 12, Z, 2, 13, 22, ACIER], [x + 11, 11, Z, 25, 2, 22, '#a9b0b5'], [x + 10, 25, Z - 2, 27, 2.4, 3, '#c43a30']); }
    }
    const dehors = semer(g, B); dehors.name = 'mall:dehors';
    { const x = P.generateur[0] * T, z = P.generateur[1] * T, G = [[4, 0, 5, 88, 8, 38, SOMBRE], [6, 8, 7, 84, 32, 34, '#d9a62b'], [6, 40, 7, 84, 4, 34, '#b98a1f'], [12, 14, 41, 34, 20, 1.6, SOMBRE], [56, 16, 41, 26, 16, 1.6, '#2b2f33'], [74, 44, 14, 6, 16, 6, SOMBRE]];
      for (let i = 0; i < 4; i++) G.push([13, 16 + i * 4.6, 42.4, 32, 1.6, 1, ACIER]);
      moteur = semer(g, G.map(([a, b, c, ...q]) => [x + a, b, z + c, ...q]));
      voyant = semer(g, [[x + 60, 24, z + 42.4, 5, 5, 2, '#ffffff']], { ombre: false, lumineux: true }); }

    // ---------- toit et façade du magasin ----------
    { const X = M.c * T, Z = M.r * T, W = M.l * T, D = M.p * T, S = Z + D, E = X + W, cx = (M.porte + M.porteL / 2) * T, R = [];
      R.push([X, MUR_H, Z, W, 6, D, '#6b655b'], [X, MUR_H - 4, S - 14, W + .6, 46, 14.6, CREME], [E - 14, MUR_H - 4, Z, 14.6, 46, D, CREME], [X, MUR_H - 4, Z, W, 46, 14, CREME], [X, MUR_H - 4, Z, 14, 46, D, CREME]);   // un peu enfoncés dans les murs : ni jour ni ombre sale au joint
      R.push([X, 98, S, W + 2, 15, 2, BORDEAUX], [E, 98, Z, 2, 15, D, BORDEAUX], [X - 1, 122, S - 16, W + 3, 3, 19, '#f1ebdd'], [E - 16, 122, Z, 19, 3, D, '#f1ebdd']);
      R.push([M.porte * T, 62, S - T, M.porteL * T, 18, T, CREME], [M.arriere * T, 62, Z, 2 * T, 18, T, CREME], [M.cote * T, 62, M.coteR * T, T, 18, 2 * T, CREME]);
      R.push([cx - 196, 78, S + 2, 392, 92, 12, BORDEAUX], [cx - 150, 62, S, 300, 7, 46, BORDEAUX], [cx - 150, 58, S + 42, 300, 8, 5, CREME]);
      for (let i = 0; i < 14; i++) for (let j = 0; j < 8; j++) { const a = alea(i, j, 9); R.push([X + 14 + i * (W - 28) / 14 + 1.5, 86, Z + 14 + j * (D - 28) / 8 + 1.5, (W - 28) / 14 - 3, 1.5, (D - 28) / 8 - 3, a < .12 ? '#a29a8a' : a < .3 ? '#7f786d' : a < .7 ? '#8b8478' : '#857e72']); }   // lés de bitume
      for (let i = 0; i < 5; i++) { const x = X + W * (.12 + .18 * i), z = Z + D * (.2 + .5 * alea(M.c, i, 5)); R.push([x, 86, z, 76, 30, 52, ZINC[i % 2]], [x + 8, 116, z + 8, 36, 5, 36, SOMBRE], [x + 76, 90, z + 14, 60, 10, 14, ZINC[1]]); }
      toit.add(semer(toit, R, { efface: true }));
      enseigne = ecrire(toit, [['DISCOUNT', 2], ['MEGA MART', 4]], '#efe8d9', BORDEAUX, cx, 124, S + 14.6, 376, 78, { efface: true }); }
    { const [c0, r0, c1, r1] = P.auvent, X = c0 * T, Z = r0 * T, W = (c1 - c0) * T, D = (r1 - r0) * T;
      auvent.add(semer(auvent, [[X, 98, Z, W, 14, D, '#77736b'], [X - 2, 96, Z + D, W + 4, 20, 3, BORDEAUX], [X + W, 96, Z - 2, 3, 20, D + 4, BORDEAUX], [X - 2, 102, Z + D + 3, W + 4, 4, 1.5, CREME], [X + W + 3, 102, Z, 1.5, 4, D, CREME], [X, 112, Z, W, 4, 10, CREME], [X, 112, Z, 10, 4, D, CREME]], { efface: true })); }

    // ---------- intérieur ----------
    { const I = [];
      for (const { c, r, long, genre } of P.rayons) {
        // repère du rayon : u le long de l'allée, v en travers
        const pose = (u, y, v, lu, h, lv, col) => (long ? I.push([c * T + v, y, r * T + u, lv, h, lu, col]) : I.push([c * T + u, y, r * T + v, lu, h, lv, col]));
        pose(0, 0, 21, T, 50, 6, '#6d6a64');
        for (const y of [3, 19, 35]) {
          pose(0, y, 5, T, 2.4, 38, '#c9c4b8');
          for (const [v, cote] of [[27, 0], [6, 1]]) for (let u = 1, i = 0; u < T - 8; i++) {   // des trous : le magasin a été pillé
            const n = Math.floor(c * 7 + r * 131), a = alea(n, i + 9 * y, cote), l = 8 + Math.floor(a * 9); if (alea(n, i + 5 * y, cote + 7) < .58) pose(u, y + 2.4, v, l - 1.5, 6 + Math.floor(a * 97 % 7), 14, PRODUITS[genre][Math.floor(a * 31) % 4]); u += l;
          }
        }
      }
      for (const [c, r] of P.tapis) { const x = c * T, z = r * T; I.push([x + 8, 0, z + 2, 30, 24, 92, '#a49c8c'], [x + 10, 24, z + 4, 20, 2, 62, '#26282b'], [x + 8, 24, z + 68, 30, 12, 20, SOMBRE], [x + 12, 36, z + 72, 16, 9, 3, '#4a5a64'], [x + 30, 24, z + 2, 8, 4, 92, BORDEAUX]); }
      const [c0, r0, c1] = P.reserve; for (let c = c0 + 1; c < c1 - 2; c += 4) I.push([c * T, 0, r0 * T, 3 * T, 3, 22, '#b5552f'], [c * T, 30, r0 * T, 3 * T, 3, 22, '#b5552f'], [c * T, 0, r0 * T, 4, 56, 22, '#3f5f7a'], [(c + 3) * T - 4, 0, r0 * T, 4, 56, 22, '#3f5f7a'], [c * T + 12, 33, r0 * T + 3, 40, 18, 16, '#a8733c'], [c * T + 70, 33, r0 * T + 3, 50, 14, 16, '#8a6238']);
      semer(interieur, I, { ombre: false });
      const N = []; for (let c = M.c + 5; c < M.c + M.l - 4; c += 8) for (const r of [M.r + 9, M.r + 19]) N.push([c * T, 77, r * T, 110, 2.5, 5, '#f4fbff']);
      neons = semer(interieur, N, { ombre: false, lumineux: true }); neons.visible = false; }
    { const R = []; for (const [c, r] of P.rideau) for (let y = 0; y < 72; y += 6) R.push([c * T, y, r * T + 30, T, 6, y % 12 ? 7 : 9, y % 12 ? '#b86a35' : '#d0803f']);
      rideau = semer(g, R, { ombre: false }); }
  }

  // Un toit : opacité vers `voulue` ; invisible, il ne dessine plus rien mais projette toujours son ombre.
  function effacer(groupe, o) {
    groupe.traverse(m => { if (!m.isMesh) return; m.material.opacity = o; m.material.colorWrite = m.material.depthWrite = o > .02; });
  }
  const vers = (v, but, dt, k = FONDU) => (Math.abs(but - v) < .004 ? but : v + (but - v) * Math.min(1, dt * k));

  return {
    get sombre() { return sombre; }, get eclaire() { return eclaire; },
    preparer(m) { retirer(); if (m.plan && m.id === 'stripmall') construire(m); },
    sync(state, dt) {
      const r = state.rogue; if (!g || !r || state.map !== map) { sombre = eclaire = 0; return; }
      t += dt;
      const p = state.player, x = (tr ? p.y : p.x) / T, z = (tr ? p.x : p.y) / T, M = map.plan.magasin;
      // dans le magasin, ou sur le pas d'une porte
      const dedans = x > M.c - .3 && x < M.c + M.l + .3 && z > M.r - .3 && z < M.r + M.p + .3;
      vuToit = vers(vuToit, dedans ? 0 : 1, dt); effacer(toit, vuToit);
      const [c0, r0, c1, r1] = map.plan.auvent; vuAuvent = vers(vuAuvent, x > c0 - 4 && x < c1 + 1 && z > r0 - 4 && z < r1 + 1 ? .12 : 1, dt); effacer(auvent, vuAuvent);
      interieur.visible = vuToit < .98 || Math.hypot(Math.max(M.c - x, 0, x - M.c - M.l), Math.max(M.r - z, 0, z - M.r - M.p)) < 5;   // par les portes ouvertes
      sombre = vers(sombre, dedans && !r.courant ? 1 : 0, dt, 3); eclaire = vers(eclaire, dedans && r.courant ? 1 : 0, dt, 3);
      neons.visible = r.courant && (r.t % 7 > .1 || Math.sin(t * 60) > 0);
      enseigne.material.emissiveIntensity = r.courant ? .75 : .06;
      leve = vers(leve, r.courant ? 1 : 0, dt, 1.6); rideau.position.y = leve * 70; rideau.visible = leve < .97;
      const tremble = r.courant ? Math.sin(t * 70) * .5 : 0; moteur.position.set(tremble, 0, tremble);
      voyant.material.color.set(r.courant ? '#4dff7a' : t % 1.2 < .6 ? '#ff4030' : '#401210');
    },
  };
}
