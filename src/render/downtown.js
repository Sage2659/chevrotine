// Downtown et l'hôpital (sim/downtown.js) vus par le joueur : étages de l'hôpital, métro aérien, enseignes, perrons, tentes, ambulances,
// bouches de métro, et les trois zones à part : le 3e étage, la morgue, le quai.
//   createDowntown(scene) → { preparer(map), sync(state, dt), sombre } ; preparer : à chaque changement de carte : construit le décor si
//   c'est cette carte, le retire sinon ; sombre (0…1) : le héros est dans le noir (lights.js).
// Les murs viennent de buildingMesh.js, les meubles de mobilier.js. Tout est posé dans le repère de map.plan, façades au sud, puis
// retourné avec la carte (decor.js). Les étages de l'hôpital s'effacent quand le héros y entre, le métro aérien quand il passe dessous ;
// leur ombre reste. Une zone n'est dessinée que si le héros s'y trouve.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { ENSEIGNES_VILLE } from '../sim/downtown.js';
import { hauteurMur } from './buildingMesh.js';
import { MODELES, poseVoitures } from './cityProps.js';
import { VOXEL_U } from './voxel.js';
import { percer } from './occlusion.js';
import { alea, detruire, ecrire as poserTexte, maillage, sacs, semer as poserBoites } from './decor.js';
import { meubler } from './mobilier.js';

const MUR_H = 80, TOIT = 380, FONDU = 5;             // rez-de-chaussée et toit de l'hôpital [u] ; vitesse d'effacement (/s)
const CLOISON_H = 46, BORD_H = 14, PONT = 132;       // cloisons, en coupe ; celles du bord, côté caméra ; tablier du métro aérien
const NOIR = '#25282c', NOIR_2 = '#3a3e44', PIERRE = '#b5a88e', CREME = '#e6decd', FER = '#3f4a47', FER_2 = '#33403d', ZINC = ['#7c8489', '#6f777c'], MARCHE = '#8f8778';
const MORCEAU = 24 * T;                              // côté d'un lot de décor [u]
// Cloisons de chaque zone : bas, haut, frise.
const MURS = { ville: ['#7f9a92', '#cfcdbd', '#5f7a72'], etage: ['#7f9a92', '#cfcdbd', '#5f7a72'], morgue: ['#8fa3a9', '#bcc7c9', '#6d8087'], quai: ['#cfcbbb', '#dcd8c8', '#c8652a'] };

// Une travée d'un étage de l'hôpital : 96 × 37,5 unités, brique, fenêtre à guillotine, appui de pierre ; bleu nuit derrière la vitre.
function facadeHopital() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 100; const c = cv.getContext('2d'), k = 256 / 96;
  c.fillStyle = '#7c4234'; c.fillRect(0, 0, 256, 100);
  for (let y = 0, i = 0; y < 100; y += 10, i++) for (let x = i % 2 ? -12 : 0; x < 256; x += 24) { c.fillStyle = `rgba(${alea(i, x) < .5 ? '40,12,8' : '190,110,86'},${(.05 + alea(x, i, 3) * .16).toFixed(3)})`; c.fillRect(x, y, 23, 9); }
  c.fillStyle = PIERRE; c.fillRect(0, 0, 14 * k, 100); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(13 * k, 0, 1.6 * k, 100);   // un pilastre
  for (const a of [26, 62]) {
    c.fillStyle = '#b9ad94'; c.fillRect((a - 2) * k, 8, 24 * k, 9); c.fillRect((a - 3) * k, 82, 26 * k, 7); c.fillStyle = '#22262c'; c.fillRect(a * k, 17, 20 * k, 65);
    c.fillStyle = '#33485a'; c.fillRect((a + 1.4) * k, 21, 17.2 * k, 27); c.fillStyle = '#283a49'; c.fillRect((a + 1.4) * k, 52, 17.2 * k, 27); c.fillStyle = 'rgba(200,220,230,.16)'; c.fillRect((a + 3) * k, 21, 5 * k, 27);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

export function createDowntown(scene) {
  let g = null, map = null, tr = false, haut = null, pont = null, dedans = null, ville = null, annexes = [], gyros = [], zoneVue = -1;
  let vuHaut = 1, vuPont = 1, sombre = 0, t = 0;

  function retirer() { if (!g) return; detruire(scene, g); g = map = haut = pont = dedans = ville = null; annexes = []; gyros = []; sombre = 0; vuHaut = vuPont = 1; zoneVue = -1; }
  const semer = (parent, boites, o) => poserBoites(parent, boites, { ...o, tr });
  const ecrire = (parent, lignes, fond, encre, x, y, z, l, h, o) => poserTexte(parent, lignes, fond, encre, x, y, z, l, h, { ...o, tr });
  // Un pan vertical ; est : tourné vers l'est du plan, sinon vers le sud. (x, y, z) : son milieu.
  function pan(parent, mat, x, y, z, l, h, est) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), mat); if (tr) m.position.set(z, y, x); else m.position.set(x, y, z);
    if (est !== tr) m.rotation.y = Math.PI / 2; m.receiveShadow = true; parent.add(m); return m;
  }

  // ---------- la rue ----------
  function immeuble(B, b, i) {
    const { c, r, l, p, sorte, mur } = b, X = c * T, Z = (r + p) * T, W = l * T, H = hauteurMur(b.h);
    B.push([X - 2, H - 6, Z - 5, W + 4, 12, 9, PIERRE], [X, H - 14, Z, W, 6, 5, '#a3977e'], [X, 46, Z, W, 5, 4, PIERRE]);
    for (const x of [X, X + W - 6]) B.push([x, 0, Z, 6, H - 14, 3, l === 5 ? mur : PIERRE]);
    if (sorte) {
      const e = ENSEIGNES_VILLE[sorte], w = Math.min(W - 40, e.nom.length * 19 + 24), x = X + W / 2;
      B.push([x - w / 2 - 4, 47, Z + 2, w + 8, 27, 5, e.bandeau]); ecrire(ville, [[e.nom, 1]], e.bandeau, e.encre, x, 60.5, Z + 7.6, w, 23, { attache: true });
      if (sorte !== 'banque') for (let k = 0, a = X + 8; a < X + W - 12; a += 18, k++) B.push([a, 43, Z + 5, Math.min(18, X + W - 8 - a), 4, 19, k % 2 ? CREME : e.bandeau]);
      else for (const a of [X + 10, X + W / 2 - 46, X + W / 2 + 32, X + W - 24]) B.push([a, 0, Z, 14, 47, 9, CREME], [a - 2, 0, Z, 18, 7, 11, '#cfc6b2']);
    }
    const a = alea(c, r, 5);                          // sur le toit : une citerne, ou de la ventilation
    if (l >= 8 && a < .55) {
      const x = X + W * .3 + a * 90, z = r * T + 90; for (const [dx, dz] of [[0, 0], [38, 0], [0, 38], [38, 38]]) B.push([x + dx, H, z + dz, 5, 26, 5, NOIR_2]);
      B.push([x - 3, H + 26, z - 3, 49, 4, 49, NOIR_2], [x, H + 30, z, 43, 40, 43, '#7a5a40'], [x - 1, H + 40, z - 1, 45, 2.5, 45, '#4f3a2a'], [x - 1, H + 56, z - 1, 45, 2.5, 45, '#4f3a2a'], [x + 4, H + 70, z + 4, 35, 6, 35, '#5f6468'], [x + 12, H + 76, z + 12, 19, 6, 19, '#5f6468']);
    } else B.push([X + W * .4, H, r * T + 110, 50, 24, 36, ZINC[i % 2]], [X + W * .4 + 8, H + 24, r * T + 116, 24, 4, 24, NOIR_2]);
    if (l === 5) B.push([X + W - 60, H, r * T + 60, 26, 34, 20, '#6b3d31'], [X + W - 56, H + 34, r * T + 64, 7, 8, 7, '#8d5a45'], [X + W - 44, H + 34, r * T + 64, 7, 8, 7, '#8d5a45']);
  }
  function perron(B, { c, r, mur }) {                 // brownstone : quatre marches, rampes de fer, porte sous son linteau
    const X = c * T + 14, Z = r * T, W = 68; for (let i = 0; i < 4; i++) B.push([X, 0, Z + i * 11, W, 20 - i * 5, 11, i % 2 ? MARCHE : '#9b9382']);
    for (const x of [X - 5, X + W]) { B.push([x, 0, Z, 5, 20, 40, mur], [x + 1, 34, Z, 3, 3, 26, NOIR], [x, 16, Z + 38, 5, 9, 7, mur], [x + 1, 24, Z + 40, 3, 13, 3, NOIR]); for (let z = Z + 4; z < Z + 26; z += 8) B.push([x + 1.5, 20, z, 2, 15, 2, NOIR]); }
    B.push([X + 10, 20, Z, 48, 46, 3, PIERRE], [X + 16, 20, Z + 2, 36, 40, 2.4, alea(c, r, 7) < .5 ? '#3f5566' : '#4c5a4a'], [X + 6, 64, Z, 56, 6, 8, PIERRE], [X + 45, 38, Z + 4, 3, 3, 2, '#c9a227']);
  }
  function tente([c, r]) {
    const X = c * T, Z = r * T + 6, B = [], n = 11, W = 5 * T;   // deux pans de toile sur des murs droits, l'ouverture au sud
    B.push([X, 0, Z, W, 24, 3 * T - 14, '#59683f'], [X - 2, 20, Z - 1, W + 4, 5, 3 * T - 12, '#4d5a3a']); for (let i = 0; i < n; i++) B.push([X + i * 10.6, 24 + i * 3.6, Z, W - i * 21.2, 3.6, 3 * T - 14, i % 4 === 3 ? '#4d5a3a' : '#5e6e43']);
    B.push([X + 88, 0, Z + 3 * T - 14, 64, 44, 1.6, '#20241c'], [X + 84, 44, Z + 3 * T - 15, 72, 4, 4, '#4d5a3a'], [X + 152, 0, Z + 3 * T - 14, 9, 44, 3, '#67774a']);
    B.push([X + 176, 13, Z + 3 * T - 14, 24, 24, 1.4, '#dcd9cf'], [X + 185.5, 16, Z + 3 * T - 13, 5, 18, 1.2, '#b8302a'], [X + 179, 22.5, Z + 3 * T - 13, 18, 5, 1.2, '#b8302a']);
    return B;
  }
  // Un passage : marches qui montent, trou sombre qui descend, porte de service ; auNord : on l'aborde par le nord.
  function escalier(B, parent, e, auNord) {
    const { c, r, l, p, monte, sorte } = e, X = c * T, Z = r * T, W = l * T, D = p * T;
    if (sorte === 'porte') {
      B.push([X, 0, Z, W, 62, D - 8, '#8c958f'], [X + 18, 0, Z + D - 8, W - 36, 52, 3, '#5f6d72'], [X + 14, 0, Z + D - 8, 4, 56, 4, NOIR_2], [X + W - 18, 0, Z + D - 8, 4, 56, 4, NOIR_2], [X + 14, 52, Z + D - 8, W - 28, 4, 4, NOIR_2], [X + W - 34, 24, Z + D - 5, 9, 3, 3, '#c9ced2']);
      ecrire(parent, [['EXIT', 1]], '#14503a', '#c9ffe0', X + W / 2, 59.5, Z + D + .6, 34, 9).material.emissiveIntensity = .8; return;
    }
    const n = p === 1 ? 5 : p * 4, d = D / n;
    for (let i = 0; i < n; i++) {
      const z = auNord ? Z + i * d : Z + D - (i + 1) * d;
      if (monte) B.push([X + 4, 0, z, W - 8, (i + 1) * (46 / n), d + .2, i % 2 ? '#a7a294' : '#98937f']);
      else { const k = Math.max(0, 1 - i / (n - 1)), v = Math.round(14 + 120 * k * k), h = v.toString(16).padStart(2, '0'); B.push([X + 4, 0, z, W - 8, .8, d + .2, `#${h}${h}${h}`]); }
    }
    if (monte) for (const x of [X, X + W - 4]) for (let i = 0; i < n; i++) B.push([x, 0, auNord ? Z + i * d : Z + D - (i + 1) * d, 4, (i + 1) * (46 / n) + 14, d + .2, FER]);
    else if (sorte === 'marches') B.push([X, 0, Z, 4, 22, D, FER], [X + W - 4, 0, Z, 4, 22, D, FER], [X, 0, Z, W, 22, 4, FER]);
    else {                                            // la bouche de métro : garde-corps vert, deux globes, le panneau
      const V = '#2f5f4a'; for (const [x, z, w, q] of [[X, Z, 5, D], [X + W - 5, Z, 5, D], [X, Z, W, 5]]) { B.push([x, 0, z, w, 9, q, '#8f8a80'], [x, 30, z, w, 4, q, V]); for (let a = 0; a < Math.max(w, q); a += 12) B.push([w > q ? x + a : x + 1, 9, w > q ? z + 1 : z + a, 3, 21, 3, V]); }
      for (const x of [X - 1, X + W - 6]) B.push([x, 0, Z + D - 6, 7, 52, 7, V], [x - 1, 0, Z + D - 7, 9, 8, 9, V]);
      semer(parent, [X - 3, X + W - 8].map(x => [x, 52, Z + D - 8, 11, 11, 11, '#bfe8c8']), { ombre: false, lumineux: true });
      B.push([X + W / 2 - 56, 38, Z + 1, 112, 26, 4, NOIR]); ecrire(parent, [['SUBWAY', 1]], NOIR, '#ffffff', X + W / 2 + 12, 51, Z + 5.6, 84, 22); ecrire(parent, [['T', 1]], '#ffffff', NOIR, X + W / 2 - 43, 51, Z + 5.6, 20, 20);
    }
  }

  // Cloisons d'un rectangle de cases : un seul bloc par alignement ; basses au bord sud et au bord est (la caméra vient de là).
  function cloisons(B, m, [c0, r0, c1, r1], [bas, dessus, frise]) {
    // la grille est celle de la carte, peut-être retournée ; ici, tout est dans le repère du plan
    const en = (c, r) => (tr ? m.grid[c * m.cols + r] : m.grid[r * m.cols + c]) === 19, fait = new Set();
    const poser = (c, r, l, p) => {
      const bord = (l > 1 || p === 1) && r === r1 - 1 || (p > 1 && c === c1 - 1), h = bord ? BORD_H : CLOISON_H, X = c * T, Z = r * T, W = l * T, D = p * T;
      // la cloison est plus mince que sa case : 28 unités ; elle rejoint ses voisines
      const e = 10, x0 = en(c - 1, r) || l > 1 ? X : X + e, x1 = en(c + l, r) || l > 1 ? X + W : X + W - e, z0 = en(c, r - 1) || p > 1 ? Z : Z + e, z1 = en(c, r + p) || p > 1 ? Z + D : Z + D - e;
      const [a, b, w, d] = l > 1 ? [X, Z + e, W, D - 2 * e] : p > 1 ? [X + e, Z, W - 2 * e, D] : [x0, z0, x1 - x0, z1 - z0];
      B.push([a, 0, b, w, Math.min(h, 20), d, bas]); if (!bord) B.push([a, 20, b, w, 3, d, frise], [a, 23, b, w, h - 23, d, dessus]);
      B.push([a, h, b, w, 2.5, d, NOIR]);
    };
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
      if (!en(c, r) || fait.has(c + ',' + r)) continue;
      let l = 1; while (c + l < c1 && en(c + l, r) && !fait.has(c + l + ',' + r)) l++;
      let p = 1; if (l === 1) while (r + p < r1 && en(c, r + p) && !(en(c - 1, r + p) || en(c + 1, r + p))) p++;
      for (let i = 0; i < l; i++) for (let j = 0; j < p; j++) fait.add(c + i + ',' + (r + j)); poser(c, r, l, p);
    }
    // les raccords : une cloison verticale touche celle d'en dessous ou d'au-dessus à travers le jour de 10 unités
    for (let r = r0; r < r1 - 1; r++) for (let c = c0; c < c1; c++) if (en(c, r) && en(c, r + 1) && (en(c - 1, r) || en(c + 1, r) || en(c - 1, r + 1) || en(c + 1, r + 1))) {
      const h = c === c1 - 1 ? BORD_H : CLOISON_H, x = c * T + 10, z = r * T + T - 10; B.push([x, 0, z, 28, Math.min(h, 20), 20, bas]); if (h > 20) B.push([x, 20, z, 28, 3, 20, frise], [x, 23, z, 28, h - 23, 20, dessus]); B.push([x, h, z, 28, 2.5, 20, NOIR]);
    }
  }

  function hopital(P) {
    const { c, r, l, p, entree, entreeU } = P.hopital, X = c * T, Z = r * T, W = l * T, D = p * T, S = Z + D, E = X + W, H = TOIT - MUR_H, F = H / 8, B = [];
    haut = new THREE.Group(); ville.add(haut);
    B.push([X, MUR_H - 1, Z, W, H + 1, D, '#6a665f']);
    const tex = facadeHopital(), bande = (y, h, o, col) => B.push([X - o, y, S - 4, W + 2 * o, h, 4 + o, col], [E - 4, y, Z - o, 4 + o, h, D + 2 * o, col]);
    for (const [L, est, x, z] of [[W, false, X + W / 2, S + .6], [D, true, E + .6, Z + D / 2]]) {
      const q = tex.clone(); q.needsUpdate = true; q.repeat.set(Math.round(L / 96), 8); const mat = percer(new THREE.MeshLambertMaterial({ map: q })); mat.transparent = true; pan(haut, mat, x, MUR_H + H / 2, z, L, H, est);
    }
    tex.dispose();
    bande(MUR_H - 5, 11, 5, PIERRE); bande(MUR_H + F * 6 - 3, 6, 4, PIERRE); bande(TOIT - 6, 16, 8, PIERRE); bande(TOIT + 10, 4, 10, '#c9bda4');
    B.push([X, TOIT, Z, W, 12, 10, PIERRE], [X, TOIT, Z, 10, 12, D, PIERRE]);
    B.push([X + 260, TOIT, Z + 200, 300, 70, 240, '#7c4234'], [X + 250, TOIT + 70, Z + 190, 320, 6, 260, PIERRE], [X + 760, TOIT, Z + 300, 130, 34, 90, ZINC[0]], [X + 920, TOIT, Z + 300, 130, 34, 90, ZINC[1]]);
    B.push([X + 1240, TOIT, Z + 240, 440, 10, 440, '#4a4e52']); for (const [a, b, w, d] of [[1330, 330, 40, 260], [1550, 330, 40, 260], [1370, 440, 180, 40]]) B.push([X + a, TOIT + 10, Z + b, w, .8, d, '#e8e4d8']);   // l'aire de l'hélicoptère
    for (const [a, w] of [[entree, 4], [entreeU, 3]]) B.push([a * T, 62, S - T, w * T, 18, T, PIERRE]);   // au-dessus des portes
    B.push([P.hopital.cote * T, 62, (r + 8) * T, T, 18, 2 * T, PIERRE]);
    semer(haut, B, { efface: true });
    // quelques fenêtres encore éclairées, là-haut
    const F2 = []; for (let i = 0; i < 40; i++) { const n = Math.floor(alea(i, c, 1) * 20), y = Math.floor(alea(i, c, 2) * 8), a = alea(i, c, 3) < .5 ? 26 : 62; if (i < 7) F2.push([X + n * 96 + a + 1.4, MUR_H + y * F + 8, S + .8, 17.2, 21, .8, '#ffbe6a']); }
    semer(haut, F2, { ombre: false, efface: true, lumineux: true });
    // au rez-de-chaussée : des fenêtres murées de planches ou de noir, hors des portes
    const R = [], libre = x => [[entree, 4], [entreeU, 3]].every(([a, w]) => x + 40 < a * T - 8 || x > (a + w) * T + 8);
    for (let x = X + 30; x < E - 50; x += 96) if (libre(x)) fenetre(R, x, S);
    for (const [a, w] of [[entree, 4], [entreeU, 3]]) R.push([a * T - 9, 0, S - 2, 9, 66, 7, PIERRE], [(a + w) * T, 0, S - 2, 9, 66, 7, PIERRE]);
    semer(ville, R, { ombre: false });
    ecrire(haut, [['HARBOR GENERAL HOSPITAL', 1]], '#23384f', '#f3efe2', (entree + 2) * T, 104, S + 6.5, 430, 34, { efface: true });
    ecrire(haut, [['EMERGENCY', 1]], '#a8231d', '#ffffff', (entreeU + 1.5) * T, 92, S + 6.5, 190, 26, { efface: true }).material.emissiveIntensity = .5;
    const [mc, mr, ml, mp] = P.marquise, M = []; M.push([mc * T, 60, mr * T, ml * T, 8, mp * T, '#6f7a80'], [mc * T - 2, 58, (mr + mp) * T, ml * T + 4, 13, 3, '#a8231d'], [(mc + ml) * T, 58, mr * T, 3, 13, mp * T + 3, '#a8231d']);
    semer(ville, M);
  }
  const fenetre = (B, x, Z) => {
    B.push([x - 3, 20, Z, 44, 42, 1.6, PIERRE], [x, 24, Z + .6, 38, 35, 1.6, '#1f2a33'], [x + 18, 24, Z + 1.2, 2.4, 35, 1.6, '#cfc6b2'], [x, 41, Z + 1.2, 38, 2.4, 1.6, '#cfc6b2'], [x - 5, 16, Z, 48, 4, 5, '#cfc6b2']);
    if (alea(x, 3) < .4) for (const y of [28, 38, 49]) B.push([x - 5, y, Z + 2.4, 48, 7, 2, y === 38 ? '#6e5032' : '#7a5a38']);
  };

  function aerien(P) {
    const [c, r, l, p] = P.aerien, X = c * T, Z = r * T, W = l * T, D = p * T, B = [], z0 = Z + 44, z1 = Z + D - 44; pont = new THREE.Group(); ville.add(pont);
    for (const z of [z0 - 5, z1 - 5]) { B.push([X, PONT - 26, z, W, 26, 10, FER], [X, PONT - 28, z - 3, W, 3, 16, FER_2], [X, PONT - 2, z - 3, W, 3, 16, FER_2]); for (let x = X + 24; x < X + W; x += 48) B.push([x, PONT - 25, z + 10, 3, 23, 2.5, FER_2]); }
    for (let x = X + 6; x < X + W - 8; x += 24) B.push([x, PONT, z0 + 8, 11, 4, z1 - z0 - 16, alea(x, 1) < .3 ? '#54432f' : '#5f4c36']);   // traverses, le jour passe entre elles
    for (const z of [z0 + 34, z0 + 74, z1 - 78, z1 - 38]) B.push([X, PONT + 4, z, W, 4, 4, '#8b8f94']);
    for (const z of [z0 + 6, z1 - 20]) B.push([X, PONT + 1, z, W, 3, 15, '#6b655b']);   // passerelles
    for (const z of [z0 - 6, z1 + 5]) { B.push([X, PONT + 22, z, W, 2.5, 2.5, FER_2], [X, PONT + 12, z, W, 2, 2, FER_2]); for (let x = X; x < X + W; x += 48) B.push([x, PONT, z, 3, 24, 3, FER_2]); }
    const colonnes = [...new Set(P.piliers.map(q => q[0]))]; for (const a of colonnes) B.push([a * T + 12, PONT - 24, Z + 10, 24, 20, D - 20, FER_2]);
    semer(pont, B, { efface: true });
    const Q = []; for (const [a, b] of P.piliers) { const x = a * T, z = b * T; Q.push([x + 8, 0, z + 8, 32, 14, 32, '#8f8a80'], [x + 14, 14, z + 14, 20, PONT - 40, 20, FER], [x + 11, 14, z + 11, 26, 5, 26, FER_2], [x + 10, PONT - 44, z + 10, 28, 20, 28, FER_2]); for (let y = 28; y < PONT - 48; y += 13) Q.push([x + 13, y, z + 34, 22, 2, 1.4, FER_2], [x + 34, y, z + 13, 1.4, 2, 22, FER_2]); }
    semer(ville, Q);
  }

  function ambulances(m, P) {
    const poses = poseVoitures(m);
    for (const n of P.ambulances) {
      const q = poses[n], L = q.L, h = MODELES[q.modele].toit * VOXEL_U, l = 24 * VOXEL_U, gr = new THREE.Group();
      const piece = (x, y, z, w, hh, d, couleur, lum) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), percer(lum ? new THREE.MeshBasicMaterial({ color: couleur }) : new THREE.MeshLambertMaterial({ color: couleur }))); e.position.set(x, y, z); e.castShadow = !lum; gr.add(e); return e; };
      piece(-L * .12, h * .56, 0, L * .66, h * 1.02, l + 1.5, '#ece9e0'); piece(-L * .12, h * .5, 0, L * .665, 6, l + 2.4, '#c8322b');   // la cellule, sa bande
      for (const s of [-1, 1]) { piece(-L * .12, h * .82, s * (l / 2 + 1), 5, 15, 1, '#c8322b'); piece(-L * .12, h * .82, s * (l / 2 + 1), 15, 5, 1, '#c8322b'); }
      const rouge = piece(L * .16, h * 1.11, -10, 7, 5, 14, '#ff3a2e', true), blanc = piece(L * .16, h * 1.11, 10, 7, 5, 14, '#ffffff', true);
      gr.position.set(q.x, 0, q.y); gr.rotation.y = -q.ang; ville.add(gr); gyros.push({ n, rouge, blanc });
    }
  }

  function grillage(B, l) {
    const mat = percer(new THREE.MeshLambertMaterial({ map: maillage(), transparent: true, side: THREE.DoubleSide, depthWrite: false })), H = 74, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(T, H), mat, l.length), _m = new THREE.Matrix4();
    l.forEach(([c, r], i) => {
      const x = (c + .5) * T, z = (r + .5) * T; if (tr) _m.makeRotationY(Math.PI / 2); else _m.identity(); _m.setPosition(tr ? z : x, H / 2 + 2, tr ? x : z); m.setMatrixAt(i, _m);
      B(c, r).push([x - 25.5, 0, z - 1.5, 3, H + 4, 3, ZINC[0]], [x - T / 2, H, z - 1, T, 2.5, 2.5, ZINC[0]]);
    });
    m.computeBoundingSphere(); ville.add(m);
  }

  function construire(m) {
    const P = m.plan, lots = new Map(), murs = new Map(); map = m; tr = P.retourne;
    g = new THREE.Group(); g.name = 'downtown'; ville = new THREE.Group(); dedans = new THREE.Group(); g.add(ville); ville.add(dedans); scene.add(g);
    const lot = (c, r, dans = lots) => { const k = Math.floor(c * T / MORCEAU) + ',' + Math.floor(r * T / MORCEAU); if (!dans.has(k)) dans.set(k, []); return dans.get(k); };   // murs : ce qui tient à un immeuble
    const droit = ([a, b, c, d]) => (tr ? [b, a, d, c] : [a, b, c, d]), H = P.hopital;   // les zones sont dans le repère de la carte
    const Z = m.zones.map(z => droit(z.rect)), chez = (c, r) => (c >= H.c && c < H.c + H.l && r >= H.r && r < H.r + H.p ? 'rdc' : Math.max(0, Z.findIndex(([a, b, e, f]) => c >= a && c < e && r >= b && r < f)));

    P.immeubles.forEach((b, i) => immeuble(lot(b.c, b.r, murs), b, i));
    for (const p of P.perrons) perron(lot(p.c, p.r, murs), p);
    for (const q of P.tentes) lot(...q).push(...tente(q));
    for (const { c, r, l, p, h } of P.tours) { const B = lot(c, r, murs), X = c * T, S = (r + p) * T, W = l * T, y = hauteurMur(h); B.push([X + 60, y, r * T + 200, 150, 34, 110, ZINC[0]], [X + W - 220, y, r * T + 300, 110, 26, 90, ZINC[1]], [X + W / 2 - 70, 48, S, 140, 7, 40, NOIR], [X + W / 2 - 66, 0, S, 7, 48, 5, NOIR], [X + W / 2 + 59, 0, S, 7, 48, 5, NOIR]); }
    { const parLot = new Map(); for (const s of P.sacs) { const B = lot(...s); if (!parLot.has(B)) parLot.set(B, []); parLot.get(B).push(s); } for (const [B, l] of parLot) sacs(B, l); }
    if (P.grilles.length) grillage(lot, P.grilles);

    // meubles, passages et cloisons, chacun dans sa zone
    const I = { rdc: [], 1: [], 2: [], 3: [] }; annexes = [null, 1, 2, 3].map(i => { if (!i) return null; const q = new THREE.Group(); g.add(q); return q; });
    const ou = (c, r) => { const z = chez(c, r); return z === 'rdc' ? [I.rdc, dedans] : z ? [I[z], annexes[z]] : [lot(c, r), ville]; };
    for (const q of P.meubles) { if (q.mobile) continue; const [B] = ou(q.c, q.r), z = chez(q.c, q.r), milieu = z === 'rdc' ? H.r + H.p / 2 : z ? (Z[z][1] + Z[z][3]) / 2 : 0; meubler(B, q, z === 0 || q.r < milieu); }
    for (const e of P.escaliers) { const [B, parent] = ou(e.c, e.r); escalier(B, parent, e, e.sorte === 'marches' && e.p === 1 && e.r > Z[3][1] + 5); }
    cloisons(I.rdc, m, [H.c, H.r, H.c + H.l, H.r + H.p], MURS.ville); for (const i of [1, 2, 3]) cloisons(I[i], m, Z[i], MURS[m.zones[i].id]);
    { const [c0, r0, c1] = Z[3], B = I[3]; for (const z of [r0 + 4.55, r0 + 6.35]) B.push([(c0 + 1) * T, 1, z * T, (c1 - c0 - 2) * T, 3, 5, '#8b8f94']); for (let c = c0 + 1; c < c1 - 1; c += .5) B.push([c * T + 6, .4, (r0 + 4.2) * T, 9, 1.2, 2.6 * T, '#4a3b2b']);   // les voies
      for (const z of [r0 + 3.86, r0 + 7]) B.push([(c0 + 1) * T, 0, z * T, (c1 - c0 - 2) * T, 1.6, 6, '#d8b62f']); }
    semer(dedans, I.rdc, { ombre: false }); for (const i of [1, 2, 3]) {
      semer(annexes[i], I[i], { ombre: false }); annexes[i].visible = false;
      // un toit que l'on ne voit pas : son ombre fait le noir
      const [c0, r0, c1, r1] = Z[i], e = 4 * T, toit = semer(annexes[i], [[c0 * T - e, 96, r0 * T - e, (c1 - c0) * T + 2 * e, 4, (r1 - r0) * T + 2 * e, NOIR]]); toit.material.colorWrite = toit.material.depthWrite = false;
    }
    { const nom = (texte, x, y, z, parent, l = 150) => ecrire(parent, [[texte, 1]], '#1f3f5a', '#ffffff', x, y, z, l, 13), [ec, er] = Z[1], [mc, mr] = Z[2], [qc, qr, qc1] = Z[3];   // écriteaux
      nom('LEVEL 3 · PHARMACY', (ec + 20) * T, 36, (er + 8) * T - 9, annexes[1]); nom('MORGUE', (mc + 9) * T, 36, (mr + 1) * T - 9, annexes[2], 70);
      for (const c of [qc + 14, (qc + qc1) / 2, qc1 - 14]) nom('HARBOR GENERAL', c * T, 34, (qr + 1) * T - 9, annexes[3], 130); }

    hopital(P); aerien(P); ambulances(m, P);
    for (const B of lots.values()) if (B.length) semer(ville, B, { horsChamp: true }); for (const B of murs.values()) semer(ville, B, { horsChamp: true, attache: true });
  }

  // Opacité d'un groupe ; invisible, il ne dessine plus rien mais projette toujours son ombre.
  const effacer = (groupe, o) => groupe.traverse(m => { if (m.isMesh) { m.material.opacity = o; m.material.colorWrite = m.material.depthWrite = o > .02; } });
  const vers = (v, but, dt, k = FONDU) => (Math.abs(but - v) < .004 ? but : v + (but - v) * Math.min(1, dt * k));

  return {
    get sombre() { return sombre; },
    preparer(m) { retirer(); if (m.plan && m.id === 'downtown') construire(m); },
    sync(state, dt) {
      const r = state.rogue; if (!g || !r || state.map !== map) { sombre = 0; return; }
      const p = state.player, x = (tr ? p.y : p.x) / T, z = (tr ? p.x : p.y) / T, H = map.plan.hopital, zone = r.zone || 0, saut = zone !== zoneVue; zoneVue = zone; t += dt;
      const dans = zone === 0 && x > H.c - .3 && x < H.c + H.l + .3 && z > H.r - .3 && z < H.r + H.p + .3, k = saut ? 1e9 : dt;
      ville.visible = zone === 0; for (const i of [1, 2, 3]) annexes[i].visible = zone === i;
      sombre = vers(sombre, dans || zone ? 1 : 0, k, 3); if (zone) return;
      vuHaut = vers(vuHaut, dans || map.rase ? 0 : 1, k); effacer(haut, vuHaut);
      const [, ar, , ap] = map.plan.aerien; vuPont = vers(vuPont, z > ar - 8 && z < ar + ap + 1 ? .1 : 1, k); effacer(pont, vuPont);
      dedans.visible = vuHaut < .98 || Math.hypot(Math.max(H.c - x, 0, x - H.c - H.l), Math.max(H.r - z, 0, z - H.r - H.p)) < 6;   // par les portes ouvertes
      for (const q of gyros) { const f = Math.floor(t * 3 + q.n) % 2; q.rouge.material.color.set(f ? '#ff3a2e' : '#4a1512'); q.blanc.material.color.set(f ? '#6a6a6a' : '#ffffff'); }
    },
  };
}
