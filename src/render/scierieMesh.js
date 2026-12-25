// Décor de La Scierie (sim/scierie.js), en cubes : un hangar, sa dalle de béton gris-bleu, et dessus une maison factice en contreplaqué et en parpaings, des conteneurs,
// des caisses, des pneus, des sacs de sable, des cibles, un établi des armes par camp. Le sol est froid et sombre, ce qui se dresse dessus est clair ou chaud : on lit tout de suite les murs.
// createScierieMesh(scene, map, view, decor) → { update(x, y, z0, ennemis, dt), dispose() }, comme la ville (cityMesh.js).
//   decor : l'habillage d'une carte de sim/carteDuel.js ; celui de La Scierie par défaut, les autres dans duelDecors.js.
//     autour (couleur du sol au-delà de l'enceinte), blocs { tons, joint, chapeau } (les murs porteurs), soleil (couleur, facultatif), sol(map) → texture,
//     monter({ map, L, H, lots, fixe, plat }) : l'enceinte, les enseignes, ce qu'on voit dehors ; meubles { signe : dessin(l, x, y, w, d, { gauche, droite, nord }) }.
//     Les signes de GRANDS occupent plusieurs cases, avec un seul dessin par rectangle ; les autres en ont un par case.
// Un panneau est un maillage à lui, refait quand il a pris un coup (parois.js : version) : les cubes touchés manquent ; à 0, il tombe en éclats.

import * as THREE from 'three';
import { voxelGroup, materiauVoxelPerce } from './voxel.js';
import { buildWeaponModel } from './weaponModels.js';
import { eclairerArene } from './lights.js';
import { createDebris } from './debris.js';
import { fermerTrou } from './occlusion.js';

export const T = 40, HAUT = 60; const K = 4, BORD = 700, HB = 56, HP = 52, HF = 24, HANGAR = 132;   // cube des murs, sol au-delà de l'enceinte, hauteurs : parpaings, panneaux, appui de fenêtre, murs du fond

const PLI = ['#d9b47c', '#cfa86e', '#e0be8a', '#d3ad75'], TASSEAU = '#a67a43', HUISSERIE = '#d9622b', PARPAING = ['#c9ccc8', '#bfc3c0', '#d2d4cf'], JOINT = '#969c9a', PLANCHE = ['#c08f50', '#b38346', '#cc9c5e'], TOILE = ['#c2ad82', '#b39d72'];
const NOIR = '#25272b', JAUNE = '#e8b62c', KAKI = ['#6f7a45', '#657040', '#77824c'], CONTENEURS = [['#3f7c74', '#356a63'], ['#b4552f', '#9a4727']], TOLE = ['#8f9aa0', '#87929a'], SOUBASSEMENT = ['#46645a', '#3f5b52'], ECORCE = ['#5f4530', '#6c5038', '#553d2a'], COUPE = '#c8a06a';
export const CAMPS = ['#3f7fae', '#b3503c']; const MAISON = [9, 5, 23, 17];   // la maison factice : cases [c0, r0, c1, r1[
export const bruit = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };
export const au = (l, x, y) => l[Math.floor(bruit(x, y) * l.length)];

// ---------- ce qui ne bouge pas : { x, y (hauteur), z, w, h, d, couleur }, coin minimum, unités du monde ----------
export const poseur = (l, x0, z0) => (x, y, z, w, h, d, couleur) => l.push({ x: x0 + x, y, z: z0 + z, w, h, d, couleur });
function parpaings(l, q, { tons, joint, chapeau }) {                           // des rangs de blocs clairs, décalés d'un demi-bloc, joints creux
  for (const [x0, y0, x1, y1] of q.rects) {
    const long = x1 - x0 >= y1 - y0, a = long ? x0 : y0, b = long ? x1 : y1;
    l.push({ x: x0, y: 0, z: y0, w: x1 - x0, h: HB, d: y1 - y0, couleur: joint });
    for (let h = 0, n = 0; h < HB; h += 14, n++) for (let u = Math.floor(a / 40) * 40 - (n % 2) * 20; u < b; u += 40) {
      const s = Math.max(a, u + 2), e = Math.min(b, u + 40); if (e - s < 2) continue;
      l.push(long ? { x: s, y: h, z: y0, w: e - s, h: 12, d: y1 - y0, couleur: au(tons, u, h + y0) } : { x: x0, y: h, z: s, w: x1 - x0, h: 12, d: e - s, couleur: au(tons, u, h + x0) });
    }
    l.push({ x: x0, y: HB, z: y0, w: x1 - x0, h: 4, d: y1 - y0, couleur: chapeau });
  }
}
// Au nord et à l'ouest, les murs du hangar : soubassement peint, tôle, poteaux. Au sud et à l'est, côté caméra, une bordure basse à bandes jaunes.
function enceinte(l, map) {
  murs(l, map, { haut: HANGAR, bas: SOUBASSEMENT, tons: TOLE, lisere: '#d8dad4', poteau: '#5a646b', creux: 4 }); bordure(l, map);
}
// Les deux murs du fond, au nord et à l'ouest. haut : leur hauteur ; bas : les deux tons du soubassement (44) ; creux : une planche sur deux en retrait ; poteau : null, aucun.
export function murs(l, map, { haut, bas, tons, lisere, poteau, creux }) {
  const L = map.cols * T, H = map.rows * T;
  const mur = (x, z, n, versX) => { for (let i = 0; i < n; i += 8) { const b = (y, h, c, creux = 0) => l.push(versX ? { x: x + i, y, z: z + creux, w: 8, h, d: 16 - creux * 2, couleur: c } : { x: x + creux, y, z: z + i, w: 16 - creux * 2, h, d: 8, couleur: c }); b(0, 44, bas[(i / 8) % 2]); b(44, 4, lisere); b(48, haut - 48, tons[(i / 8) % 2], (i / 8) % 2 ? creux : 0); } };
  mur(8, 8, L - 16, true); mur(8, 24, H - 32, false);
  if (!poteau) return;
  for (let i = 0; i <= map.cols; i += 4) l.push({ x: Math.min(L - 16, Math.max(8, i * T - 6)), y: 0, z: 8, w: 12, h: haut + 8, d: 20, couleur: poteau });
  for (let i = 1; i <= map.rows; i += 4) l.push({ x: 8, y: 0, z: i * T - 6, w: 20, h: haut + 8, d: 12, couleur: poteau });
}
export function bordure(l, map, fond = '#a9aeac', tons = [JAUNE, NOIR]) {
  const L = map.cols * T, H = map.rows * T;
  const bord = (x, z, n, versX) => { for (let i = 0; i < n; i += 20) { const c = tons[(i / 20) % 2]; l.push(versX ? { x: x + i, y: 0, z, w: 20, h: 20, d: 12, couleur: fond } : { x, y: 0, z: z + i, w: 12, h: 20, d: 20, couleur: fond }, versX ? { x: x + i, y: 16, z, w: 20, h: 4, d: 12, couleur: c } : { x, y: 16, z: z + i, w: 12, h: 4, d: 20, couleur: c }); } };
  bord(20, H - T + 4, L - T, true); bord(L - T + 4, 20, H - T, false);
}
function cible(l, x, z, versX) {                     // une silhouette de carton sur son pied, criblée ; versX : elle regarde vers le sud, sinon vers l'est
  const b = (u, y, w, h, c, p = 0) => l.push(versX ? { x: x + u, y, z: z + p, w, h, d: 2, couleur: c } : { x: x + p, y, z: z - u - w, w: 2, h, d: w, couleur: c });
  b(2, 0, 2, 30, TASSEAU); b(20, 0, 2, 30, TASSEAU); b(0, 14, 24, 30, '#ece6d6', 2); b(6, 44, 12, 12, '#ece6d6', 2);
  b(4, 16, 16, 24, '#33373b', 4); b(8, 44, 8, 10, '#33373b', 4); b(8, 24, 8, 8, '#ece6d6', 6); b(10, 26, 4, 4, '#c8362b', 8);
  for (let i = 0; i < 5; i++) b(4 + 2 * Math.floor(bruit(x + i, z) * 7), 18 + 2 * Math.floor(bruit(z + i, x) * 15), 2, 2, '#ece6d6', 6);
}
export function conteneur(l, x, y, w, d, [clair, fonce]) {
  const b = poseur(l, x, y); b(4, 0, 4, w - 8, HAUT, d - 8, fonce);
  for (let i = 4; i < w - 4; i += 8) b(i, 4, 0, 4, HAUT - 8, d, clair);
  for (let i = 4; i < d - 4; i += 8) if (Math.abs(i + 2 - d / 2) > 6) b(0, 4, i, w, HAUT - 8, 4, clair);
  for (const e of [d / 2 - 16, d / 2 + 12]) b(w - 4, 4, e, 4, HAUT - 8, 4, '#c5cace');   // les barres des portes
  b(0, 0, 0, w, 4, d, fonce); b(0, HAUT - 4, 0, w, 4, d, clair); for (let i = 8; i < w - 8; i += 8) b(i, HAUT - 4, 6, 4, 4, d - 12, fonce);
  for (const i of [0, w - 4]) for (const j of [0, d - 4]) b(i, 0, j, 4, HAUT, 4, '#3a3d42');
}
function caisseHaute(l, x, y) {                      // deux caisses kaki l'une sur l'autre, cornières et poignées
  const b = poseur(l, x, y);
  for (const [h, m, haut] of [[0, 1, 30], [30, 3, 26]]) {
    b(m, h, m, T - 2 * m, haut, T - 2 * m, au(KAKI, x + h, y)); b(m, h + haut - 4, m, T - 2 * m, 4, T - 2 * m, '#8b965c');
    for (const i of [m, T - m - 4]) for (const j of [m, T - m - 4]) b(i, h, j, 4, haut, 4, '#4a5230');
    b(14, h + 12, T - m - 2, 12, 4, 2, '#e9e4d0'); b(T - m - 2, h + 12, 14, 2, 4, 12, '#e9e4d0');
  }
}
function palettes(l, x, y) { for (let h = 0; h < 24; h += 4) if (h % 12 === 8) for (const e of [4, 28]) l.push({ x: x + e, y: h, z: y + 4, w: 4, h: 4, d: 32, couleur: TASSEAU }); else for (let i = 0; i < 4; i++) l.push({ x: x + 2, y: h, z: y + 4 + i * 8, w: 36, h: 4, d: h % 12 ? 4 : 8, couleur: au(PLANCHE, x + h, y + i * 3) }); }
function canape(l, x, y, gauche, droite, dos) {      // deux cases : assise, dossier (dos : au nord, sinon au sud), un accoudoir à chaque bout ; cloué dans des chutes de bois
  const b = poseur(l, x, y); b(2, 0, 4, 36, 12, 32, TASSEAU); b(0, 12, 4, T, 4, 32, PLI[1]); b(0, 0, dos ? 2 : 30, T, 26, 8, PLI[2]);
  if (gauche) b(0, 0, 4, 6, 20, 32, PLI[0]); if (droite) b(T - 6, 0, 4, 6, 20, 32, PLI[0]);
}
function pneus(l, x, y) {                            // trois pneus empilés, celui du milieu peint en blanc
  const b = poseur(l, x, y);
  for (let n = 0; n < 3; n++) { const c = n === 1 ? '#e2e3de' : n ? '#4a4e54' : '#3c4046', h = n * 8; b(8, h, 2, 24, 8, 36, c); b(4, h, 4, 32, 8, 32, c); b(2, h, 8, 36, 8, 24, c); b(4, h + 6, 4, 32, 2, 32, n === 1 ? '#c6c8c2' : '#2c2f33'); }
  b(12, 8, 12, 16, 16, 16, null); b(12, 8, 12, 16, 2, 16, '#17191c');
}
export function sacs(l, x, y) { for (let k = 0; k < 3; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) l.push({ x: x + j * 20 + (k % 2 ? 2 : 0), y: k * 8, z: y + 2 + i * 18, w: 18, h: 8, d: 16, couleur: TOILE[(k + i + j) % 2] }, { x: x + j * 20 + 18 - (k % 2 ? 18 : 0), y: k * 8, z: y + 4 + i * 18, w: 2, h: 6, d: 12, couleur: '#8d7a55' }); }
function etabli(l, x, y, camp) { l.push({ x: x + 4, y: 0, z: y, w: 4, h: 20, d: 4, couleur: '#4a5056' }, { x: x + 32, y: 0, z: y, w: 4, h: 20, d: 4, couleur: '#4a5056' }, { x: x + 2, y: 20, z: y, w: 36, h: 4, d: T, couleur: PLI[1] }, { x: x + 2, y: 20, z: y, w: 4, h: 4, d: T, couleur: CAMPS[camp] }, { x: x + 34, y: 20, z: y, w: 4, h: 4, d: T, couleur: CAMPS[camp] }); }
function grumes(l, x, y) {                           // dehors, ce qui reste de la scierie : des troncs empilés
  for (let k = 0; k < 4; k++) for (let i = 0; i < 6 - k; i++) { const z = y + i * 20 + k * 10, h = k * 16; l.push({ x, y: h, z, w: 200, h: 16, d: 20, couleur: au(ECORCE, x + k, z) }); for (const e of [x, x + 196]) l.push({ x: e, y: h + 4, z: z + 4, w: 4, h: 8, d: 12, couleur: COUPE }); }
}

// ---------- un panneau, une fenêtre ----------
// Une feuille de contreplaqué clouée sur son ossature. dedans(q) : de quel côté sont les tasseaux, vers le milieu de la carte.
// Ses cubes, un par un seulement là où il est abîmé. trous : { x, y, h, r } ; f : part de ses points qui lui reste.
function cubesPanneau(q, map) {
  const l = [], f = q.bas ? 1 : q.pv / q.max, trous = q.impacts.map((i, n) => ({ x: i.x, y: i.y, h: 26 + 24 * bruit(i.x + n, i.y), r: 4.5 * i.force })), haut = q.bas ? HF : HP;
  const c = q.k % map.cols, r = (q.k - c) / map.cols, vide = (i, j) => { const t = map.sortes[(r + j) * map.cols + c + i]; return !'#BPFG'.includes(t); };
  for (const [x0, y0, x1, y1] of q.rects) {
    const long = x1 - x0 >= y1 - y0, n = Math.round((long ? x1 - x0 : y1 - y0) / K), centre = (long ? map.rows : map.cols) * T / 2, arriere = (long ? y0 : x0) < centre ? 1 : 0;   // arriere : l'ossature est du côté des x ou des y croissants
    const poser = (u, h, w, haut, p, couleur) => l.push(long ? { x: u, y: h, z: y0 + p * K, w, h: haut, d: K, couleur } : { x: x0 + p * K, y: h, z: u, w: K, h: haut, d: w, couleur });
    const deb = long ? x0 : y0, fin = deb + n * K, bout = i => (i === 0 && vide(long ? -1 : 0, long ? 0 : -1)) || (i === n - 1 && vide(long ? 1 : 0, long ? 0 : 1));
    for (let i = 0; i < n; i++) {
      const u = deb + i * K, cote = bout(i); let debut = -1;
      const troue = h => !cote && h > 3 && (trous.some(t => Math.hypot((long ? t.x : t.y) - u - 2, t.h - h - 2) < t.r) || f < .75 && bruit(u * 1.7 + h, h * 3.1 + q.k) > .35 + f);
      for (let h = 0; h <= haut; h += K) {
        const plein = h < haut && !troue(h);
        if (plein && debut < 0) debut = h;
        if (!plein && debut >= 0) { poser(u, debut, K, h - debut, 1 - arriere, cote ? HUISSERIE : u % 80 === 0 ? TASSEAU : PLI[Math.floor(u / 80 + q.k * .37) % 4]); debut = -1; }
      }
      if (cote || (u / K) % 5 === 0) poser(u, 0, K, haut, arriere, cote ? HUISSERIE : TASSEAU);
    }
    poser(deb, 0, fin - deb, K, arriere, TASSEAU); poser(deb, 24, fin - deb, K, arriere, TASSEAU);
    if (f > .5) poser(deb, haut - K, fin - deb, K, arriere, TASSEAU);
    if (q.bas) for (const p of [0, 1]) { poser(deb, HF, fin - deb, K, p, '#f0ece0'); for (const u of [deb, fin - K]) poser(u, HF + K, K, HP - HF - K, p, HUISSERIE); poser(deb, HP - K, fin - deb, K, p, HUISSERIE); }   // appui, montants, linteau
  }
  return l;
}

// ---------- sol ----------
// teinte(x, y) → [[r, v, b], force], par carrés de 4 unités ; marques(o) : la peinture par-dessus, o = { W, H, c (le contexte), u (pixels par unité), bande, cadre, texte, camps }.
export function peindreSol(map, teinte, marques) {
  const u = 1.5, cv = document.createElement('canvas'), W = map.cols * T, H = map.rows * T; cv.width = W * u; cv.height = H * u; const c = cv.getContext('2d');
  for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) {
    const [ton, force] = teinte(x, y), f = force * (.93 + .07 * bruit(x, y) + .08 * bruit(Math.floor(x / 44), Math.floor(y / 36) + 5));
    c.fillStyle = `rgb(${ton.map(v => Math.round(v * f)).join()})`; c.fillRect(x * u, y * u, 4 * u + 1, 4 * u + 1);
  }
  const bande = (x, y, w, h, coul) => { c.fillStyle = coul; c.fillRect(x * u, y * u, w * u, h * u); };
  const cadre = (x, y, w, h, e, coul) => { bande(x, y, w, e, coul); bande(x, y + h - e, w, e, coul); bande(x, y + e, e, h - 2 * e, coul); bande(x + w - e, y + e, e, h - 2 * e, coul); };
  const texte = (s, x, y, h, coul) => { c.font = `800 ${h * u}px Rubik, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = coul; c.fillText(s, x * u, y * u); };
  const camps = n0 => { for (const [x, n] of [[T, 0], [W - (n0 + 1) * T, 1]]) { bande(x, T, n0 * T, H - 2 * T, CAMPS[n] + '30'); for (let y = T; y < H - T; y += 24) bande(n ? x : x + n0 * T - 4, y, 4, 14, CAMPS[n] + 'd0'); } };   // les deux camps, sur n0 cases
  marques({ W, H, c, u, bande, cadre, texte, camps });
  for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(20,26,34,${.05 + .1 * bruit(i, 3)})`; c.fillRect(bruit(i, 1) * W * u, bruit(i, 2) * H * u, (6 + 22 * bruit(i, 4)) * u, (3 + 6 * bruit(i, 5)) * u); }   // éraflures
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.magFilter = THREE.NearestFilter;
  return tex;
}
export const BLANC = 'rgba(232,238,242,.62)', PEINT = 'rgba(232,182,44,.75)';
// La Scierie : dalle de béton peinte gris-bleu, plus sombre dans la maison ; lignes et pochoirs.
const M = MAISON.map(v => v * T);
const solScierie = map => peindreSol(map, (x, y) => {
  const d = x >= M[0] && x < M[2] && y >= M[1] && y < M[3];
  return [d ? [58, 66, 78] : [88, 102, 116], (d ? x % T === 0 || y % T === 0 : x % 160 === 0 || y % 160 === 0) ? .82 : 1];   // tapis de caoutchouc ; joints de la dalle
}, ({ W, H, bande, cadre, texte, camps }) => {
  cadre(M[0] - 22, M[1] - 22, M[2] - M[0] + 44, M[3] - M[1] + 44, 4, PEINT);         // la ligne à ne pas franchir, autour de la maison
  camps(4);
  for (const [x, y] of [[15, 1], [13, 19]]) { cadre(x * T - 8, y * T - 8, 4 * T + 16, 2 * T + 16, 4, PEINT); }   // sous les conteneurs
  for (const [i, [x, y]] of [[11.4, 7], [20.6, 7.4], [20.6, 15], [11.4, 14.6]].entries()) texte(String(i + 1), x * T, y * T, 40, BLANC);   // les pièces
  for (const [x, y, w, h] of [[13, 5, 1, 0], [19, 5, 1, 0], [18, 16, 1, 0], [12, 16, 1, 0], [9, 10, 0, 2], [22, 10, 0, 2]]) for (let i = 0; i < 40 * Math.max(w, h); i += 10) if (w) bande(x * T + i, (y + .5) * T - 3, 6, 6, BLANC); else bande((x + .5) * T - 3, y * T + i, 6, 6, BLANC);   // les seuils
  texte('LA SCIERIE', 11 * T, 1.9 * T, 34, BLANC); texte('LA SCIERIE', 21 * T, 20.1 * T, 34, BLANC); texte('SÉJOUR', W / 2, 9.4 * T, 15, BLANC); texte('ALLÉE NORD', 19.6 * T, 3.6 * T, 16, BLANC); texte('ALLÉE SUD', 12.4 * T, 18.4 * T, 16, BLANC);
});
// Un panneau peint, accroché à un mur du fond.
export function enseigne(lignes, w, h, fond, encre) {
  const cv = document.createElement('canvas'); cv.width = w * 3; cv.height = h * 3; const c = cv.getContext('2d'); c.fillStyle = fond; c.fillRect(0, 0, cv.width, cv.height); c.strokeStyle = encre; c.lineWidth = 6; c.strokeRect(9, 9, cv.width - 18, cv.height - 18);
  c.fillStyle = encre; c.textAlign = 'center'; c.textBaseline = 'middle'; let y = cv.height * (lignes.length > 1 ? .4 : .53); for (const [t, k] of lignes) { c.font = `800 ${k * 3}px Rubik, "Arial Black", sans-serif`; c.fillText(t, cv.width / 2, y); y += cv.height * .37; }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex })); m.name = 'enseigne'; return m;
}

export const MEUBLES = {
  G: (l, x, y, w, d, v) => conteneur(l, x, y, w, d, CONTENEURS[v.nord ? 0 : 1]), C: caisseHaute, t: palettes, p: pneus, s: sacs,
  c: (l, x, y, w, d, v) => canape(l, x, y, v.gauche, v.droite, v.nord),
};
const SCIERIE = {
  autour: '#333b43', blocs: { tons: PARPAING, joint: JOINT, chapeau: '#e6e7e2' }, sol: solScierie, meubles: MEUBLES,
  monter({ map, H, lots, fixe, plat }) {
    plat(enseigne([['LA SCIERIE', 26], ['CENTRE D’ENTRAÎNEMENT', 13]], 200, 62, '#20303a', '#f0ece0'), 10 * T, 90); plat(enseigne([['TIR RÉEL', 24]], 130, 40, '#c8362b', '#f7f1e4'), 22 * T, 84); plat(enseigne([['ARMURERIE', 20]], 140, 34, CAMPS[0], '#f0ece0'), 10.5 * T, 84, true);
    const l = []; enceinte(l, map); lots(l, 'enceinte', 4); const c = []; for (const x of [5, 7, 12.5, 19.5, 25, 27]) cible(c, x * T, 29, true); for (const y of [4, 16, 18]) cible(c, 29, y * T, false); lots(c, 'cibles', 2);
    for (const [x, y] of [[6, 90], [21, 110]]) { const g = []; grumes(g, x * T, H + y); fixe(g, 'grumes', 4); }
  },
};
const GRANDS = 'GVWOL';

export function createScierieMesh(scene, map, view, decor = SCIERIE) {
  const g = new THREE.Group(), L = map.cols * T, H = map.rows * T, mat = materiauVoxelPerce(), geos = []; g.name = map.id;
  const objet = (l, nom, taille = 2) => {             // chaque objet part de son coin : la grille de cubes reste petite
    const x0 = Math.min(...l.map(b => b.x)), z0 = Math.min(...l.map(b => b.z)), q = voxelGroup(l.map(b => ({ ...b, x: b.x - x0, z: b.z - z0 })), taille), m = new THREE.Mesh(q, mat);
    m.name = nom; m.position.set(x0, 0, z0); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const fixe = (l, nom, taille) => geos.push(objet(l, nom, taille).geometry);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(L, H), new THREE.MeshLambertMaterial({ map: decor.sol(map) })); sol.name = 'sol'; sol.rotation.x = -Math.PI / 2; sol.position.set(L / 2, 0, H / 2); sol.receiveShadow = true;
  const autour = new THREE.Mesh(new THREE.PlaneGeometry(L + 2 * BORD, H + 2 * BORD), new THREE.MeshLambertMaterial({ color: decor.autour })); autour.name = 'autour'; autour.rotation.x = -Math.PI / 2; autour.position.set(L / 2, -1, H / 2); autour.receiveShadow = true;
  const plats = [sol, autour]; g.add(sol, autour);
  const plat = (m, u, h, ouest = false, creux = 29.5) => { if (ouest) m.rotation.y = Math.PI / 2; m.position.set(ouest ? creux : u, h, ouest ? u : creux); plats.push(m); g.add(m); };   // une enseigne sur le mur du nord ou de l'ouest, devant les poteaux
  const lots = (l, nom, taille) => { for (const b of l) b.lot = `${Math.floor(b.x / 320)}:${Math.floor(b.z / 320)}`; for (const n of new Set(l.map(b => b.lot))) fixe(l.filter(b => b.lot === n), nom, taille); };
  decor.monter({ map, L, H, lots, fixe, plat });
  const S = (c, r) => map.sortes[r * map.cols + c];
  for (let k = 0; k < map.grid.length; k++) {
    const c = k % map.cols, r = (k - c) / map.cols, s = map.sortes[k], x = c * T, y = r * T, l = [];
    if (s === 'B') parpaings(l, map.parois.get(k), decor.blocs); else if (s === 'F') l.push(...cubesPanneau(map.parois.get(k), map)); else if (s === 'E') etabli(l, x, y, c < map.cols / 2 ? 0 : 1);
    else if (decor.meubles[s] && !(GRANDS.includes(s) && (S(c - 1, r) === s || S(c, r - 1) === s))) {
      let w = 1, d = 1; if (GRANDS.includes(s)) { while (S(c + w, r) === s) w++; while (S(c, r + d) === s) d++; }
      decor.meubles[s](l, x, y, w * T, d * T, { gauche: S(c - 1, r) !== s, droite: S(c + 1, r) !== s, nord: r < map.rows / 2 });
    }
    if (l.length) fixe(l, 'mur', 'FGW'.includes(s) ? K : 2);
  }
  for (const s of map.stands) {                       // les armes, couchées sur l'établi
    const o = buildWeaponModel(s.id), b = new THREE.Group(); o.rotation.set(0, 0, Math.PI / 2); b.add(o); b.scale.setScalar(1.25); b.name = 'stand:' + s.id;
    const x = s.x + (s.camp ? T : -T), q = new THREE.Box3().setFromObject(b), m = q.getCenter(new THREE.Vector3()); b.position.set(x - m.x, 24.5 - q.min.y, s.y - m.z); b.traverse(n => { if (n.isMesh) { n.material = mat; n.castShadow = true; } }); g.add(b);
  }
  scene.add(g); fermerTrou();                         // en duel, un mur cache ce qui est derrière : aucun trou de visibilité
  const lumieres = eclairerArene(scene, map, view.quality); if (decor.soleil) lumieres.soleil.color.set(decor.soleil);
  const debris = createDebris(scene, { nom: 'copeaux', max: 700 });

  // ---------- panneaux ----------
  const panneaux = new Map(); let partie = null;      // case → { m, version, q }
  const oter = p => { g.remove(p.m); p.m.geometry.dispose(); }, dresser = q => objet(cubesPanneau(q, map), 'panneau', K);
  function suivrePanneaux() {
    if (partie !== map.parois) { partie = map.parois; for (const p of panneaux.values()) oter(p); panneaux.clear(); debris.reset(); for (const q of partie.values()) if (q.pv !== Infinity) panneaux.set(q.k, { q, version: q.version, m: dresser(q) }); }
    for (const [k, p] of panneaux) {
      const { q } = p;
      if (!partie.has(k)) {                           // il a cédé : ses planches volent
        const i = q.impacts[q.impacts.length - 1] || { x: (k % map.cols + .5) * T, y: (Math.floor(k / map.cols) + .5) * T };
        debris.jeter(q.rects.flatMap(([a, b, c, d]) => [0, 1, 2].map(h => [a, h * 16, b, c - a, 14, d - b, PLI[h]])), { x: i.x, y: i.y, force: 1.2, max: 26 }); oter(p); panneaux.delete(k);
      } else if (p.version !== q.version) {
        const i = q.impacts[q.impacts.length - 1]; if (i) debris.jeter([[i.x - 2, 34, i.y - 2, 4, 3, 5, PLI[0]], [i.x - 2, 40, i.y - 2, 5, 3, 3, PLI[2]]], { x: i.x, y: i.y, force: .8, max: 2 });
        oter(p); p.m = dresser(q); p.version = q.version;
      }
    }
  }
  suivrePanneaux();

  return {
    update(x, y, z0 = 0, ennemis = null, dt = 1 / 60) { suivrePanneaux(); debris.sync(dt); },
    dispose() {
      scene.remove(g); for (const p of panneaux.values()) p.m.geometry.dispose(); for (const q of geos) q.dispose(); debris.reset();
      for (const o of scene.children.filter(o => o.name === 'copeaux')) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); o.dispose(); }
      for (const m of plats) { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
      lumieres.dispose(); fermerTrou();
    },
  };
}
