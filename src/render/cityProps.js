// Décor instancié de Bressuire : arbres (3 variantes) et leur massif, haies, lampadaires, voitures garées.
//   createCityProps(parent, map, pret) → { update(x, y, w, h, voitures, version), stats(), lots, dispose() }
//     pret(i) : le morceau i (32 × 32 cases, rang cy * nx + cx) a-t-il son sol chargé ? Le décor paraît et part avec lui ;
//     update : une fois par image ; w, h = étendue visible ; voitures = state.cars ; version : change quand un morceau
//     arrive ou part.
//   poseVoitures(map) → une pose par voiture : { x, y, ang, L, modele } (l'état n'en dépend pas, ni la carte).
// Tout est rangé par morceau à la création. Une image ordinaire ne fait que comparer : les lots sont recopiés quand le
// joueur a marché de PAS unités, quand un morceau change, ou quand une voiture à l'écran change d'aspect.
// CUBES : voitures VOXEL_U (1,8 unité) ; lampadaires 2 × ; arbres, massifs et haies 4 × (budget de triangles).
import * as THREE from 'three';
import { voxelGroup, materiauVoxel, materiauVoxelPerce, VOXEL_U } from './voxel.js';
import { percer } from './occlusion.js';
import { CASES } from './groundPainter.js';
import { hrand } from '../sim/city.js';

const PAS = 32, RETARD = 45;                         // RETARD : retard de la caméra sur un joueur qui court, et secousse
const GROS = VOXEL_U * 4, MOYEN = VOXEL_U * 2;
const c = (x, y, z, w, h, d, couleur) => ({ x, y, z, w, h, d, couleur });
const grouper = (boites, u) => voxelGroup(boites.map(b => ({ x: b.x * u, y: b.y * u, z: b.z * u, w: b.w * u, h: b.h * u, d: b.d * u, couleur: b.couleur })), u);

// ---------- ombres ----------
// La passe d'ombre ne dessine pas les cubes mais quelques boîtes, rangées dans le même tampon à la suite des faces visibles ;
// drawRange passe de l'un à l'autre (voir lot()). Boîtes fermées, sauf le dessus : la passe d'ombre dessine l'envers des faces
// (réglage de Three pour un matériau FrontSide), et le dessus tourné vers le soleil n'y sert jamais. Une boîte reste DANS
// l'objet, sinon il s'ombrerait lui-même. boites : [x, y, z, largeur, hauteur, profondeur] × u.
function avecOmbre(g, boites, u) {
  const vus = g.index.count, base = g.attributes.position.count, P = [], I = Array.from(g.index.array);
  for (const [x, y, z, w, h, d] of boites) {
    const X = x + w, Y = y + h, Z = z + d;
    for (const f of [[x, y, z, x, y, Z, x, Y, Z, x, Y, z], [X, y, Z, X, y, z, X, Y, z, X, Y, Z], [X, y, z, x, y, z, x, Y, z, X, Y, z], [x, y, Z, X, y, Z, X, Y, Z, x, Y, Z], [x, y, z, X, y, z, X, y, Z, x, y, Z]]) {
      const n = base + P.length / 3; for (const v of f) P.push(v * u); I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  for (const nom of ['position', 'normal', 'color']) {
    const de = g.attributes[nom].array, a = new Float32Array(de.length + P.length); a.set(de); if (nom === 'position') a.set(P, de.length);
    g.setAttribute(nom, new THREE.BufferAttribute(a, 3));
  }
  g.setIndex(I); g.setDrawRange(0, vus); g.userData.vus = vus; return g;
}
function avantOmbre(r, o, cam, camOmbre, g) { g.setDrawRange(g.userData.vus, g.index.count - g.userData.vus); }
function apresOmbre(r, o, cam, camOmbre, g) { g.setDrawRange(0, g.userData.vus); }

// ---------- voitures ----------
// ceint : bas des vitres ; pente, arriere : inclinaison du pare-brise et de la lunette ; van : caisse arrière pleine.
// Avant = +Z. Mesures en cubes. capot, coffre : longueur devant et derrière l'habitacle ; toit : hauteur. Largeur : 24 cubes.
export const MODELES = {
  mini: { L: 32, capot: 6, coffre: 1, toit: 23 },
  citadine: { L: 52, capot: 13, coffre: 2, toit: 22 },
  berline: { L: 64, capot: 16, coffre: 11, toit: 21 },
  fourgon: { L: 76, capot: 9, coffre: 0, toit: 30, van: true, ceint: 15, pente: .35 },
  sportive: { L: 58, capot: 19, coffre: 9, toit: 18, ceint: 11, pente: 1.5, arriere: 1.1 },
  suv: { L: 64, capot: 14, coffre: 1, toit: 27, ceint: 15, pente: .45, arriere: .15 },
  pickup: { L: 72, capot: 17, coffre: 29, toit: 26, ceint: 15, pente: .6, arriere: .1 },   // coffre : la benne
  camionnette: { L: 78, capot: 7, coffre: 0, toit: 36, van: true, ceint: 16, pente: .2 },
};
const LARGEUR = 24, PEINT = '#ff00ff', PEINT_OMBRE = '#c800c8';   // magenta : remplacé par la couleur de la voiture
const VITRE = '#24313d', VITRE_CLAIRE = '#3f5566', NOIR = '#1b1d20', GRIS = '#4a4e54', ACIER = '#a9afb7', PHARE = '#fff1c0', FEU = '#b3201a', PLAQUE = '#e4e4da';

// Rondelle d'axe X (roue), centre (y, z).
function roue(b, x, l, y, z, r, couleur) {
  for (let j = -Math.ceil(r); j < Math.ceil(r); j++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - (j + .5) ** 2))); if (w && y + j >= 0) b.push(c(x, y + j, z - w, l, 1, 2 * w, couleur)); }
}
const mesures = nom => { const M = MODELES[nom]; return { van: false, ceint: 13, pente: nom === 'mini' ? .5 : .85, arriere: M.coffre > 5 ? .8 : .25, ...M }; };
// ouvert : le coffre est béant ; son hayon, à part, est dans hayon().
function voiture(nom, epave, ouvert = false) {
  const { L, capot, coffre, toit, van, ceint: CEINT, pente: kA, arriere: kB } = mesures(nom), h = L / 2, zA = h - capot, zB = -h + coffre, b = [], benne = nom === 'pickup', boite = nom === 'camionnette';
  const haut = toit - 2, pente = j => Math.round(j * kA), penteAr = j => Math.round(j * kB);
  const suie = (x, z) => ['#1d1b1a', '#2a2725', '#22201e', '#3a2a20'][Math.floor(hrand(x, z, 7) * 4)];
  const P = epave ? '#262321' : PEINT, O = epave ? '#151413' : PEINT_OMBRE;
  // caisse
  b.push(c(-11, 2, -h + 2, 22, 3, L - 4, NOIR), c(-12, 4, -h, 24, CEINT - 4, L, P));
  b.push(c(-12, 4, h - 2, 24, 3, 2, epave ? NOIR : GRIS), c(-12, 4, -h, 24, 3, 2, epave ? NOIR : GRIS));
  for (const x of [-12, 11]) for (const z of [-h, h - 1]) b.push(c(x, 0, z, 1, CEINT, 1, null));
  b.push(c(-12, CEINT - 1, h - 3, 24, 1, 3, null));
  if (coffre > 5) b.push(c(-12, CEINT - 1, -h, 24, 1, 2, null));
  if (capot > 8) for (const x of [-9, 8]) b.push(c(x, CEINT - 1, zA, 1, 1, capot - 3, O));
  if (coffre > 5 && !benne) b.push(c(-9, CEINT - 1, zB - 1, 18, 1, 1, O));
  const TOLE = boite && !epave ? '#b9b5a6' : P, TOLE_2 = boite && !epave ? '#8f8b7e' : O;   // la caisse d'une camionnette de livraison reste blanche
  // habitacle : vitres en pente, montants, toit
  const milieu = Math.round((zA + zB) / 2), zFourgon = zA - 20;
  for (let y = CEINT; y < haut; y++) {
    const j = y - CEINT, z1 = zA - pente(j), z0 = zB + penteAr(j), x = j > 3 ? 10 : 11;
    if (epave) {                                     // vitres parties : montants tordus seulement
      if (j < haut - CEINT - 2) for (const s of [-x, x - 1]) b.push(c(s, y, z1 - 2, 1, 1, 2, P), c(s, y, z0, 1, 1, 2, P), c(s, y, milieu - 1, 1, 1, 2, O));
      continue;
    }
    b.push(c(-x, y, z0, 2 * x, 1, z1 - z0, j < 3 ? VITRE : VITRE_CLAIRE));
    for (const s of [-x, x - 1]) b.push(c(s, y, z1 - 2, 1, 1, 2, P), c(s, y, z0, 1, 1, 2, P), c(s, y, milieu - 1, 1, 1, 2, P));
    if (van) b.push(c(-12, y, -h, 24, 1, zFourgon + h, TOLE));
  }
  const t0 = zB + penteAr(haut - CEINT), t1 = zA - pente(haut - CEINT);
  if (!epave) {
    b.push(c(-10, haut, t0, 20, 2, t1 - t0, P));
    if (van) {
      b.push(c(-12, haut, -h, 24, 2, zFourgon + h, TOLE));
      for (let z = -h + 8; z < zFourgon - 4; z += 12) b.push(c(-9, toit - 1, z, 18, 1, 2, TOLE_2));
      for (const x of [-12, 11]) { b.push(c(x, 16, -h + 4, 1, 1, zFourgon + h - 8, TOLE_2)); if (boite) b.push(c(x, 21, -h + 5, 1, 5, zFourgon + h - 10, '#a5452f'), c(x, 27, -h + 9, 1, 2, 22, '#54504a')); else b.push(c(x, 6, zFourgon - 18, 1, 22, 1, O)); }
      b.push(c(-1, 6, -h, 1, toit - 8, 1, TOLE_2)); if (!boite) b.push(c(-8, 20, -h, 5, 5, 1, VITRE), c(3, 20, -h, 5, 5, 1, VITRE));
    } else if (nom === 'citadine') for (const x of [-9, 8]) b.push(c(x, toit - 1, t0 + 2, 1, 1, t1 - t0 - 4, NOIR));      // barres de toit
    else if (nom === 'berline') b.push(c(-6, toit - 1, t1 - 10, 12, 1, 7, VITRE));                                       // toit ouvrant
    else if (nom === 'mini') b.push(c(-7, toit - 1, t0 + 2, 14, 1, t1 - t0 - 4, VITRE_CLAIRE));                          // toit vitré
    else if (nom === 'suv') { for (const x of [-10, 9]) b.push(c(x, toit, t0 + 2, 1, 1, t1 - t0 - 4, NOIR)); for (let z = t0 + 5; z < t1 - 4; z += 8) b.push(c(-9, toit, z, 18, 1, 1, NOIR)); b.push(c(-6, toit + 1, t0 + 5, 11, 4, 9, '#5b5140'), c(-6, toit + 3, t0 + 5, 11, 1, 9, '#3d372c')); }   // galerie et bagage
    else if (nom === 'sportive') {                   // deux bandes blanches, aileron, prise d'air
      for (const x of [-4, 1]) b.push(c(x, CEINT - 1, zA, 3, 1, capot - 1, '#dcdcd6'), c(x, toit - 1, t0, 3, 1, t1 - t0, '#dcdcd6'));
      b.push(c(-9, CEINT, -h + 1, 2, 2, 2, NOIR), c(7, CEINT, -h + 1, 2, 2, 2, NOIR), c(-12, CEINT + 2, -h, 24, 1, 4, P), c(-3, CEINT, zA + 5, 6, 1, 6, NOIR));
    }
    if (benne) {                                     // benne : plancher, passages de roues, ce qu'on y a jeté
      b.push(c(-10, 7, -h + 2, 20, CEINT, coffre - 4, null), c(-10, 6, -h + 2, 20, 1, coffre - 4, NOIR)); for (const x of [-10, 7]) b.push(c(x, 7, -h + 7, 3, 4, 9, GRIS));
      b.push(c(-12, CEINT, zB - 1, 24, 1, 2, NOIR), c(-6, 7, -h + 14, 9, 6, 8, '#7a5a38'), c(-5, 13, -h + 15, 7, 1, 6, '#6a4a2c'), c(3, 7, -h + 17, 4, 3, 4, '#a33a2c'));
      for (const x of [-12, 11]) b.push(c(x, CEINT - 1, -h, 1, 1, coffre - 1, O));
    }
  } else {
    // toit effondré, habitacle vidé, capot soufflé, moteur à nu, tôles trouées
    const fond = van ? zFourgon + 1 : zB + 3;        // fourgon : la caisse arrière reste pleine
    b.push(c(-10, CEINT - 5, fond, 20, 5, zA - 2 - fond, null), c(-9, CEINT - 5, (van ? zA - 16 : milieu - 6), 7, 6, 3, '#171514'), c(2, CEINT - 5, (van ? zA - 16 : milieu - 6), 7, 6, 3, '#171514'));
    if (!van) b.push(c(-10, haut - 3, t0, 20, 1, Math.round((t1 - t0) * .62), '#2d2926'), c(-7, haut - 4, t0 + 3, 13, 1, Math.round((t1 - t0) * .5), '#211e1c'), c(-3, haut - 4, t0 + 5, 6, 2, 5, null));
    if (van) { b.push(c(-12, CEINT, -h, 24, 9, zFourgon + h, P), c(-10, CEINT + 7, -h + 2, 20, 2, zFourgon + h - 4, null)); for (const [x, y, z] of [[-12, 19, -20], [11, 18, -8], [-12, 21, -4], [11, 20, -30]]) b.push(c(x, y, z, 1, 4, 7, null)); }
    if (capot > 8) b.push(c(-9, CEINT - 4, zA + 1, 18, 4, capot - 4, null), c(-5, CEINT - 5, zA + 2, 10, 3, capot - 7, '#3b3a39'), c(-3, CEINT - 2, zA + 3, 3, 1, 3, '#5a3a26'));
    for (let i = 0; i < L; i += 3) for (const x of [-12, 11]) { const r = hrand(i, x, 3); b.push(c(x, 5 + Math.floor(r * 5), -h + i, 1, 3, 3, r > .85 && i > 4 && i < L - 6 ? null : suie(i, x))); }
    for (let i = 0; i < 9; i++) b.push(c(-9 + Math.floor(hrand(i, 1, 9) * 16), CEINT - 1, -h + 2 + Math.floor(hrand(i, 2, 9) * (L - 6)), 3, 1, 3, i % 3 ? suie(i, 5) : '#51331f'));
  }
  // coffre béant : la malle (berline, sportive), l'arrière sous le hayon (citadine, suv, mini), la ridelle du pick-up, les portes du fourgon
  if (ouvert) {
    if (benne) b.push(c(-10, 7, -h, 20, CEINT, 2, null));
    else if (coffre > 5) b.push(c(-10, 6, -h + 2, 20, CEINT, coffre - 3, null), c(-10, 5, -h + 2, 20, 1, coffre - 3, NOIR), c(-7, 6, -h + 3, 6, 3, 4, '#6a5a3a'), c(1, 6, -h + 3, 7, 2, 4, '#3f4f5a'));
    else { const H = van ? toit - 3 : haut - 1, p = van ? 24 : 13; b.push(c(-10, 6, -h - 1, 20, H - 6, p, null), c(-10, 5, -h, 20, 1, p, NOIR), c(-10, 6, -h + p - 1, 20, H - 6, 1, '#16181b'), c(-8, 6, -h + 5, 8, 6, 6, '#8a6a42'), c(2, 6, -h + 4, 6, 4, 7, '#4a5a44')); for (const x of [-11, 10]) b.push(c(x, 6, -h, 1, H - 6, p - 1, '#1c1f22')); }
  }
  // portières, roues, éclairage
  if (!epave) for (const x of [-12, 11]) {
    if (!van) b.push(c(x, 5, milieu, 1, CEINT - 5, 1, O));
    b.push(c(x, CEINT - 3, (van ? zA - 14 : milieu - 5), 1, 1, 3, NOIR), c(x, CEINT, zA - 4, 1, 3, 2, P));
  }
  for (const z of [h - (nom === 'mini' ? 7 : 11), -h + (nom === 'mini' ? 7 : 11)]) for (const x of [-12, 8]) {
    if (!epave) { roue(b, x, 4, 5, z, 5.4, NOIR); roue(b, x < 0 ? -12 : 11, 1, 5, z, 2.6, ACIER); }
    else { roue(b, x, 4, 5, z, 5.4, null); roue(b, x < 0 ? -11 : 8, 3, 3, z, 3.4, '#33261e'); }   // jante à plat, pneu brûlé
  }
  if (!epave) {
    for (const x of [-11, 6]) b.push(c(x, 8, h - 1, 5, 3, 1, PHARE), c(x + (x < 0 ? 0 : 1), CEINT - 2, h - 3, 4, 1, 2, PHARE));
    b.push(c(-5, 8, h - 1, 10, 2, 1, NOIR), c(-4, 5, h - 1, 8, 2, 1, PLAQUE), c(-4, 5, -h, 8, 2, 1, PLAQUE));
    for (const x of [-11, 8]) b.push(c(x, 8, -h, 3, van ? 6 : 4, 1, FEU));
  }
  return grouper(b, VOXEL_U);
}
const carcasses = new Map();                         // épaves du décor (chaos.js) : gardées et partagées
export function carcasse(nom) { if (!carcasses.has(nom)) carcasses.set(nom, voiture(nom, true)); return carcasses.get(nom); }
// Ce qui se soulève à la fouille, à part : { g, pivot [x, y, z] (repère de la voiture, unités), axe 'x' ou 'y', angle } par battant.
const hayons = new Map();
export function hayon(nom, couleur) {
  const cle = nom + couleur; if (hayons.has(cle)) return hayons.get(cle);
  const { L, coffre, toit, van, ceint: C } = mesures(nom), h = L / 2, haut = toit - 2, u = VOXEL_U, sombre = '#' + new THREE.Color(couleur).multiplyScalar(.6).getHexString(), l = [];
  const un = (b, pivot, axe, angle) => l.push({ g: grouper(b, u), pivot: pivot.map(v => v * u), axe, angle });
  if (nom === 'pickup') un([c(-10, 0, 0, 20, C - 7, 2, couleur), c(-8, 2, -0, 16, 3, 1, sombre), c(-2, C - 10, 0, 4, 1, 1, NOIR)], [0, 7, -h], 'x', -1.5);
  else if (van) { const T = nom === 'camionnette' ? '#b9b5a6' : couleur, H = toit - 9; for (const s of [-1, 1]) un([c(s < 0 ? 0 : -10, 0, 0, 10, H, 1, T), c(s < 0 ? 2 : -8, H - 9, 0, 5, 5, 1, nom === 'camionnette' ? T : VITRE), c(s < 0 ? 8 : -9, 6, 0, 1, 4, 1, NOIR)], [s * 10, 6, -h], 'y', s * 1.9); }
  else if (coffre > 5) un([c(-10, 0, -coffre + 2, 20, 1, coffre - 3, couleur), c(-10, -4, -coffre + 1, 20, 5, 1, couleur), c(-4, -3, -coffre + 1, 8, 2, 1, PLAQUE)], [0, C - 1, -h + coffre - 1], 'x', 1.15);
  else un([c(-10, -(haut - 1 - C), 0, 20, haut - 1 - C, 1, VITRE_CLAIRE), c(-10, -(haut - 7), 0, 20, C - 6, 1, couleur), c(-10, -1, 0, 20, 1, 1, couleur), c(-4, -(haut - 9), 0, 8, 2, 1, PLAQUE)], [0, haut - 1, -h + (haut - C) * mesures(nom).arriere * .5], 'x', 1.75);
  hayons.set(cle, l); return l;
}
function ombreVoiture(nom, epave) {
  const { L, capot, coffre, toit, van, ceint: CEINT, pente: av, arriere: ar } = mesures(nom), h = L / 2, zA = h - capot, zB = -h + coffre, b = nom === 'pickup' && !epave ? [[-11.7, 1, zB, 23.4, CEINT - 1.3, L - coffre - .3], [-11.7, 1, -h + .3, 23.4, 5, coffre]] : [[-11.7, 1, -h + .3, 23.4, CEINT - 1.3, L - .6]];
  if (van) b.push([-11.7, CEINT - 1, -h + .3, 23.4, (epave ? 24 : toit) - CEINT + .7, L - capot - 20.6]);
  const pas = (toit - CEINT) / 3;
  if (epave) { if (!van) b.push([-10, toit - 5, zB + 2, 20, 2, (zA - zB) * .5]); return b; }
  for (let i = 0; i < 3; i++) { const j = pas * (i + .5), z = zB + j * ar + .3; b.push([-10, CEINT - 1 + pas * i, z, 20, pas + .8, zA - j * av - .3 - z]); }
  return b;
}
// Sépare la tôle à peindre (magenta, rendue blanche : la couleur vient de l'exemplaire) du reste.
function separer(g) {
  const C = g.attributes.color.array, ix = g.index.array, faces = [[], []];
  for (let i = 0; i < ix.length; i += 6) faces[C[ix[i] * 3 + 1] === 0 && C[ix[i] * 3] > 0 ? 0 : 1].push(ix[i]);
  const out = faces.map((debuts, peinte) => {
    const n = debuts.length * 4, o = new THREE.BufferGeometry(), I = [];
    for (const nom of ['position', 'normal', 'color']) {
      const de = g.attributes[nom].array, a = new Float32Array(n * 3);
      debuts.forEach((s, k) => { for (let i = 0; i < 12; i++) a[k * 12 + i] = de[s * 3 + i]; });
      if (nom === 'color' && peinte === 0) for (let i = 0; i < a.length; i += 3) a[i + 1] = a[i];
      o.setAttribute(nom, new THREE.BufferAttribute(a, 3));
    }
    for (let k = 0; k < debuts.length; k++) I.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    o.setIndex(I); return o;
  });
  g.dispose(); return out;
}

// Une voiture bloque des cases entières, en escalier dès que la rue est en biais. Pour que l'on heurte ce que l'on voit, elle est
// dessinée au milieu de SES cases, avec le modèle de la longueur la plus juste, tournée de 6° au plus par rapport à la rue.
// ecartPose → [débordement hors des cases, vide des cases sans tôle], en unités, au pire endroit.
export function ecartPose(map, voit, { x, y, ang, L }) {
  const T = map.tile, W = LARGEUR * VOXEL_U, ca = Math.cos(ang), sa = Math.sin(ang), N = 12, coins = voit.cells.map(k => [(k % map.cols) * T, Math.floor(k / map.cols) * T]);
  let dehors = 0, vide = 0;
  for (let i = 0; i <= N; i++) for (let s = 0; s < 4; s++) {
    const t = i / N - .5, a = s < 2 ? t * L : (s - 2.5) * L, b = s < 2 ? (s - .5) * W : t * W, px = x + ca * a - sa * b, py = y + sa * a + ca * b;
    let d = Infinity; for (const [X, Y] of coins) d = Math.min(d, Math.hypot(Math.max(X - px, 0, px - X - T), Math.max(Y - py, 0, py - Y - T)));
    dehors = Math.max(dehors, d);
  }
  for (const [X, Y] of coins) for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    const dx = X + i * T / 4 - x, dy = Y + j * T / 4 - y;
    vide = Math.max(vide, Math.hypot(Math.max(Math.abs(dx * ca + dy * sa) - L / 2, 0), Math.max(Math.abs(dy * ca - dx * sa) - W / 2, 0)));
  }
  return [dehors, vide];
}
const ANCIENS = ['mini', 'citadine', 'berline', 'fourgon'], poses = new WeakMap();
export function poseVoitures(map) {
  if (!map.cars) return [];
  if (!poses.has(map)) poses.set(map, map.cars.map(v => {
    const T = map.tile, n = v.cells.length;
    let x = 0, y = 0, best = null; for (const k of v.cells) { x += (k % map.cols + .5) * T / n; y += (Math.floor(k / map.cols) + .5) * T / n; }
    for (const modele of v.modele ? [v.modele] : ANCIENS) for (const d of [0, -3, 3, -6, 6]) {   // Bressuire : la longueur la plus juste parmi les quatre premiers
      const p = { x, y, ang: v.ang + d * Math.PI / 180, L: MODELES[modele].L * VOXEL_U, modele }, [dehors, vide] = ecartPose(map, v, p);
      const note = Math.max(dehors * 1.3, vide) + .2 * (dehors + vide) + .15 * Math.abs(d);
      if (!best || note < best.note) best = { note, p };
    }
    return best.p;
  }));
  return poses.get(map);
}

// ---------- végétation et lampadaires ----------
// Retire des faces : garder(normale x, y, z, centre x, y, z). Toujours celles posées au sol, que personne ne voit.
function elaguer(g, garder = () => true) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, ix = g.index.array, I = [];
  for (let i = 0; i < ix.length; i += 6) {
    const a = ix[i] * 3, b = ix[i + 2] * 3, y = (p[a + 1] + p[b + 1]) / 2;   // deux coins opposés
    if (n[a + 1] < -.5 && y < .01) continue;
    if (garder(n[a], n[a + 1], n[a + 2], (p[a] + p[b]) / 2, y, (p[a + 2] + p[b + 2]) / 2)) for (let k = 0; k < 6; k++) I.push(ix[i + k]);
  }
  g.setIndex(I); return g;
}
// boules : [x, y, z, rayon, demi-hauteur] en cubes ; bord irrégulier, plus clair en haut
const ARBRES = [
  { tronc: 6, boules: [[0, 11.5, 0, 5.2, 5.6], [-3, 9, 2, 3.4, 3], [3, 10, -2, 3.4, 3.2]], verts: ['#2a4a22', '#3a6a2c', '#4b8238', '#5d9545'] },     // tilleul
  { tronc: 4, boules: [[0, 12, 0, 3.6, 9.4], [0, 7, 0, 3.9, 4]], verts: ['#234021', '#305a2b', '#3d7034', '#4a8340'] },                                  // peuplier
  { tronc: 5, boules: [[0, 10, 0, 5.4, 3.8], [-4, 9, -2, 3.2, 2.8], [4, 8.5, 2, 3.2, 2.8], [1, 12.5, -1, 3.6, 2.8]], verts: ['#33461d', '#4b6427', '#617c31', '#76913d'] },   // chêne
];
function arbre(v) {
  const { tronc, boules, verts } = ARBRES[v], b = [], bas = Math.min(...boules.map(q => q[1] - q[4])), haut = Math.max(...boules.map(q => q[1] + q[4]));
  b.push(c(-1, 0, -1, 2, tronc + 3, 2, '#4d3a29'), c(-2, 0, -1, 1, 1, 2, '#41301f'), c(1, 0, 0, 1, 1, 1, '#41301f'), c(-1, tronc - 1, 1, 1, 3, 1, '#5b4632'), c(1, tronc, -1, 1, 3, 1, '#5b4632'));
  for (let y = Math.floor(bas); y < haut; y++) for (let z = -9; z < 9; z++) for (let x = -9; x < 9; x++) {
    let d = 9; for (const [X, Y, Z, r, h] of boules) d = Math.min(d, Math.hypot((x + .5 - X) / r, (y + .5 - Y) / h, (z + .5 - Z) / r));
    const g = hrand(x + 40 * y, z, 60 + v);
    if (d + g * .28 < 1.12) b.push(c(x, y, z, 1, 1, 1, verts[Math.max(0, Math.min(3, Math.floor((y - bas) / (haut - bas) * 3 + g * 1.4 - .2)))]));
  }
  return grouper(b, GROS);
}
function ombreArbre(v) {
  const { tronc, boules } = ARBRES[v], b = [[-1, 0, -1, 2, tronc + 3, 2]];
  for (const [x, y, z, r, h] of boules) for (const [a, e, d] of [[.93, .45, .58], [.58, .45, .93], [.66, .93, .66]]) b.push([x - a * r, y - e * h, z - d * r, 2 * a * r, 2 * e * h, 2 * d * r]);
  return b;
}
// Pied d'un arbre : il remplit la case qui bloque (6 cubes sur 6,7), pour que l'on voie où l'on bute.
function massif(ville) {
  const b = [c(-3, 0, -3, 6, 1, 6, ville ? '#8d877b' : '#3a5a2a')];
  if (ville) b.push(c(-2, 0, -2, 4, 1, 4, '#4a3a2a'));
  for (let z = -3; z < 3; z++) for (let x = -3; x < 3; x++) {
    const g = hrand(x, z, ville ? 71 : 72), coin = (x === -3 || x === 2) && (z === -3 || z === 2);
    if (coin && !ville) b.push(c(x, 0, z, 1, 1, 1, null));
    else if (ville ? Math.abs(x + .5) < 2 && Math.abs(z + .5) < 2 && g > .45 : g > .5) b.push(c(x, ville ? 1 : 0, z, 1, ville ? 1 : g > .8 ? 2 : 1, 1, g > .75 ? '#5a8a3c' : '#44702f'));
  }
  return grouper(b, GROS);
}
function haie() {                                    // 7 cubes de côté, ramenés à la largeur exacte de la case
  const b = [];
  for (let z = 0; z < 7; z++) for (let x = 0; x < 7; x++) for (let y = 0; y < 6; y++) {
    const g = hrand(x + 9 * y, z, 80); if (y === 5 && g < .72) continue;
    b.push(c(x - 3.5 + .5, y, z - 3.5 + .5, 1, 1, 1, y < 1 ? '#26401d' : ['#2e5424', '#38642b', '#437434', '#4f843d'][Math.min(3, Math.floor(g * 2.4 + y * .32))]));
  }
  return grouper(b, GROS).translate(-GROS / 2, 0, -GROS / 2);
}
const FONTE = '#26302e', FONTE_CLAIRE = '#3a4845', HAUT_LAMPE = 28.5 * MOYEN;
function lampe() {
  const b = [c(-1, 0, -1, 3, 2, 3, FONTE), c(0, 2, 0, 1, 24, 1, FONTE), c(-1, 5, 0, 3, 1, 1, FONTE_CLAIRE), c(0, 5, -1, 1, 1, 3, FONTE_CLAIRE), c(-1, 25, -1, 3, 1, 3, FONTE_CLAIRE), c(-2, 26, -2, 5, 1, 5, FONTE)];
  for (const x of [-2, 2]) for (const z of [-2, 2]) b.push(c(x, 27, z, 1, 4, 1, FONTE));
  b.push(c(-2, 31, -2, 5, 1, 5, FONTE), c(-1, 32, -1, 3, 1, 3, FONTE_CLAIRE), c(0, 33, 0, 1, 1, 1, FONTE));
  return grouper(b, MOYEN).translate(-MOYEN / 2, 0, -MOYEN / 2);
}
const OMBRE_LAMPE = [[-1.5, 0, -1.5, 3, 2, 3], [-.5, 2, -.5, 1, 24, 1], [-2.5, 26, -2.5, 5, 1, 5], [-2.5, 31, -2.5, 5, 1.7, 5], [-2.5, 27, -2.5, 1, 4, 1], [1.5, 27, -2.5, 1, 4, 1], [-2.5, 27, 1.5, 1, 4, 1], [1.5, 27, 1.5, 1, 4, 1]];
// fond un peu au-dessus du sol : c'est lui qui met à l'ombre le sol sous l'objet, visible par le trou autour du joueur
const OMBRE_MASSIF = [[-3, .3, -3, 6, .7, 6], [-1.5, 0, -1.5, 3, 2, 3]], OMBRE_HAIE = [[-3.5, .4, -3.5, 7, 4.6, 7]];
const teteLampe = () => grouper([c(-1, 27, -1, 3, 4, 3, '#ffe3a4')], MOYEN).translate(-MOYEN / 2, 0, -MOYEN / 2);
// Halo autour de la lanterne (face à la caméra, qui ne tourne jamais) et lueur au sol : deux carrés additifs, sans lumière réelle.
function halo() {
  const g = new THREE.BufferGeometry(), P = [], U = [], C = [], k = Math.SQRT1_2, r = 34, R = 110;
  const carre = (o, a, b, f) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let e = 0; e < 3; e++) P.push(o[e] + a[e] * i + b[e] * j); U.push((i + 1) / 2, (j + 1) / 2); C.push(f, f, f); } };
  carre([12, HAUT_LAMPE + 8, 12], [k * r, 0, -k * r], [-k * r / 2, r * .866, -k * r / 2], .6);
  carre([0, 1, 0], [R, 0, 0], [0, 0, -R], .22);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); return g;
}
function texHalo() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#ffd28a'); gr.addColorStop(.3, '#7a5a30'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const SENS = { arbre: 2, haie: 2, 'haie-coeur': 2 };      // nombre de quarts de tour dessinés (1 pour les autres)
const deFace = (g, garder) => elaguer(g, (nx, ny, nz, x, y, z) => nx > -.5 && ny > -.5 && nz > -.5 && (!garder || garder(nx, ny, nz, x, y, z)));
const tourner = ([x, y, z, w, h, d], t) => t ? tourner([z, y, -x - w, d, h, w], t - 1) : [x, y, z, w, h, d];

let formes = null;                                   // géométries, construites une fois ; dispose() ne libère que la mémoire vidéo
function geometries() {
  if (formes) return formes;
  const f = { 'lampe-tete': deFace(teteLampe()), 'lampe-halo': halo() };
  // Décor fixe : la caméra et le soleil ne tournent jamais, donc seules restent les faces +X, +Z et du dessus. Les quarts de
  // tour, qui évitent la répétition, sont pris avant : une géométrie par sens, « nom:sens ».
  const fixe = (nom, faire, ombre, u, garder) => { for (let t = 0; t < (SENS[nom.replace(/\d/, '')] || 1); t++) f[nom + ':' + t] = avecOmbre(deFace(faire().rotateY(t * Math.PI / 2), garder), ombre.map(b => tourner(b, t)), u); };
  for (const v of [0, 1, 2]) fixe('arbre' + v, () => arbre(v), ombreArbre(v), GROS);
  fixe('massif', () => massif(false), OMBRE_MASSIF, GROS); fixe('bac', () => massif(true), OMBRE_MASSIF, GROS); fixe('haie', haie, OMBRE_HAIE, GROS); fixe('lampe', lampe, OMBRE_LAMPE, MOYEN);
  // haie entourée de haies : sans les côtés, collés à ceux des voisines
  fixe('haie-coeur', haie, OMBRE_HAIE, GROS, (nx, ny, nz, x, y, z) => ny !== 0 || y > 5 * GROS || Math.max(Math.abs(x), Math.abs(z)) < 3.4 * GROS);
  for (const m in MODELES) { const [p, t] = separer(voiture(m, false)); f['peinture:' + m] = avecOmbre(p, ombreVoiture(m, false), VOXEL_U); f['garniture:' + m] = t; f['epave:' + m] = avecOmbre(voiture(m, true), ombreVoiture(m, true), VOXEL_U); }
  for (const m in MODELES) { const [p, t] = separer(voiture(m, false, true)); f['peintureO:' + m] = avecOmbre(p, ombreVoiture(m, false), VOXEL_U); f['garnitureO:' + m] = t; }   // la tôle porte l'ombre de toute la voiture
  return formes = f;
}

// Aspect d'une voiture en un nombre : éclair, dégâts par vingtièmes, mèche, épave.
function aspect(v) {
  if (v.wreck) return 1000; if (v.ouvert) return 2000 + aspect({ ...v, ouvert: false });
  const deg = Math.max(0, Math.min(20, Math.ceil((1 - v.hp / (v.max || v.hp)) * 20)));
  return deg + (v.fuse >= 0 ? 100 : 0) + (v.hit > 0 ? 200 : 0);
}

export function createCityProps(parent, map, pret = () => true) {
  const T = map.tile, nx = Math.ceil(map.cols / CASES), ny = Math.ceil(map.rows / CASES), nm = nx * ny, F = geometries(), lots = {};
  const g = new THREE.Group(); g.name = 'decor'; parent.add(g);
  const matTete = percer(new THREE.MeshBasicMaterial({ vertexColors: true })), tex = texHalo();
  const matHalo = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const rang = o => Math.floor(o.y / T / CASES) * nx + Math.floor(o.x / T / CASES);
  const _m = new THREE.Matrix4();

  // objets : [{ x, y, ex, ey (échelles), teinte: [r, v, b] }] ; rangés par morceau, matrices et couleurs prêtes à copier
  function lot(nom, objets, materiau = materiauVoxelPerce(), ombre = true, capacite = objets.length) {
    const n = objets.length, m = new THREE.InstancedMesh(F[nom], materiau, Math.max(1, capacite));
    m.name = 'decor:' + nom; m.frustumCulled = false; m.receiveShadow = ombre; m.castShadow = F[nom].userData.vus > 0; if (m.castShadow) { m.onBeforeShadow = avantOmbre; m.onAfterShadow = apresOmbre; } if (!ombre) m.renderOrder = 1;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacite) * 3).fill(1), 3);
    m.count = 0; g.add(m);
    const tri = objets.map(o => [rang(o), o]).sort((a, b) => a[0] - b[0]), debut = new Uint32Array(nm + 1), mat = new Float32Array(n * 16), col = new Float32Array(n * 3).fill(1);
    tri.forEach(([k, o], i) => {
      debut[k + 1]++;
      _m.makeScale(o.ex || 1, o.ey || 1, o.ex || 1).setPosition(o.x, 0, o.y).toArray(mat, i * 16);
      if (o.teinte) col.set(o.teinte, i * 3);
    });
    for (let k = 0; k < nm; k++) debut[k + 1] += debut[k];
    // Marges autour de l'écran, au plus juste pour ce lot : ce que l'on a pu marcher depuis la dernière copie, l'objet lui-même
    // (rayon R, hauteur H) et son ombre, qui part vers la gauche et vers le haut de l'écran. bas : objet dont le pied est sous
    // l'écran mais dont le haut se voit.
    const p = F[nom].attributes.position.array, ech = objets.reduce((s, o) => Math.max(s, o.ex || 1), 0) || 1;
    let R = 0, H = 0; for (let i = 0; i < p.length; i += 3) { R = Math.max(R, Math.hypot(p[i], p[i + 2])); H = Math.max(H, p[i + 1]); }
    R *= ech; H *= ech;
    return lots[nom] = { m, debut, mat, col, n: 0, cote: PAS * Math.SQRT2 + RETARD + R + .25 * H, haut: PAS * Math.SQRT1_2 + RETARD + R / 2, bas: PAS * Math.SQRT1_2 + RETARD + R / 2 + .87 * H };
  }
  // objets fixes : un lot par sens dessiné, tiré de la place de l'objet
  const semer = (nom, objets, i) => { const n = SENS[nom.replace(/\d/, '')] || 1; for (let t = 0; t < n; t++) lot(nom + ':' + t, objets.filter(o => Math.floor(hrand(Math.round(o.x), Math.round(o.y), i) * n) === t)); };
  const nuance = (o, i) => { const f = .88 + hrand(Math.round(o.x), Math.round(o.y), i) * .24, j = .96 + hrand(Math.round(o.y), Math.round(o.x), i) * .1; return map.sale ? [f * j * (1.5 + 1.1 * hrand(i, Math.round(o.x), Math.round(o.y))), f * .58, f * .9] : [f * j, f, f * .95]; };   // sale (chaos.js) : feuillages roussis
  const cases = map.trees.map(t => ({ x: (Math.floor(t.x / T) + .5) * T, y: (Math.floor(t.y / T) + .5) * T })), pave = o => { const k = Math.floor(o.y / T) * map.cols + Math.floor(o.x / T); return map.grid[k - 1] === 3 && map.grid[k + 1] === 3; };
  for (let v = 0; v < 3; v++) semer('arbre' + v, map.trees.filter(t => t.v === v).map(t => ({ x: t.x, y: t.y, ex: t.s, ey: t.s, teinte: nuance(t, 2) })), 1);
  for (const [nom, ville] of [['massif', false], ['bac', true]]) semer(nom, cases.filter(o => pave(o) === ville).map(o => ({ ...o, teinte: ville ? null : nuance(o, 4) })), 3);
  const haies = []; for (let k = 0; k < map.grid.length; k++) if (map.grid[k] === 11) haies.push({ x: (k % map.cols + .5) * T, y: (Math.floor(k / map.cols) + .5) * T });
  const coeur = o => { const k = Math.floor(o.y / T) * map.cols + Math.floor(o.x / T); return [1, -1, map.cols, -map.cols].every(d => map.grid[k + d] === 11); };
  for (const [nom, dedans] of [['haie', false], ['haie-coeur', true]]) semer(nom, haies.filter(o => coeur(o) === dedans).map(o => ({ ...o, ex: T / (7 * GROS), teinte: nuance(o, 6) })), 5);
  semer('lampe', map.lamps, 0); lot('lampe-tete', map.lamps, matTete, false); lot('lampe-halo', map.lamps, matHalo, false);
  const fixes = Object.values(lots);

  // voitures : lots remplis selon l'état, une matrice par voiture
  const P = poseVoitures(map), nv = P.length, matV = new Float32Array(nv * 16), pose0 = P.map((p, i) => [p.x - map.cars[i].x, p.y - map.cars[i].y]), teinte = new Float32Array(nv * 3), vus = new Float32Array(nv).fill(-1), _c = new THREE.Color();
  P.forEach((p, i) => { _m.makeRotationY(Math.PI / 2 - p.ang).setPosition(p.x, 0, p.y).toArray(matV, i * 16); _c.set(map.cars[i].color).toArray(teinte, i * 3); });
  const parModele = {}, lotsV = [];
  for (const m in MODELES) {
    if (!P.some(p => p.modele === m)) continue;
    const n = P.filter(p => p.modele === m).length, creer = nom => { const L = lot(nom + ':' + m, [], materiauVoxel(), true, n); lotsV.push(L); return L; };
    parModele[m] = { peinture: creer('peinture'), garniture: creer('garniture'), epave: creer('epave') };
    if (map.mode === 'roguelite') { parModele[m].peintureO = creer('peintureO'); parModele[m].garnitureO = creer('garnitureO'); }
  }
  const lotDe = P.map(p => parModele[p.modele]), morceauDe = P.map(rang);

  const etat = { remplis: 0 };
  let px = NaN, py = NaN, pw = 0, ph = 0, pv = -1;
  function copier(L, src, i, r, v, b) {
    const M = L.m.instanceMatrix.array, C = L.m.instanceColor.array, q = L.n * 16, k = L.n * 3;
    for (let e = 0; e < 16; e++) M[q + e] = src[i * 16 + e];
    C[k] = r; C[k + 1] = v; C[k + 2] = b; L.n++;
  }
  function envoyer(L) {
    // première copie : un lot vide garde un exemplaire de taille nulle, pour que le modèle parte vers la carte graphique au chargement
    const vide = !L.n && etat.remplis <= 1; if (vide) L.m.instanceMatrix.array.fill(0, 0, 16);
    L.m.count = vide ? 1 : L.n; L.m.visible = L.m.count > 0;
    if (!L.m.visible) return;
    for (const [a, t] of [[L.m.instanceMatrix, 16], [L.m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, L.m.count * t); a.needsUpdate = true; }
  }
  const dedans = (L, x, y) => { const dx = x - px, dy = y - py, v = (dx + dy) * Math.SQRT1_2 / 2; return Math.abs(dx - dy) * Math.SQRT1_2 < pw / 2 + L.cote && v > -ph / 2 - L.haut && v < ph / 2 + L.bas; };
  let COTE = 0, BAS = 0; for (const n in lots) { COTE = Math.max(COTE, lots[n].cote); BAS = Math.max(BAS, lots[n].bas); }
  function remplirDecor() {
    for (const L of fixes) L.n = 0;
    const demi = CASES * T / 2, e = 2 * demi * Math.SQRT1_2;
    for (let k = 0; k < nm; k++) {
      const dx = (k % nx) * CASES * T + demi - px, dy = Math.floor(k / nx) * CASES * T + demi - py, v = (dx + dy) * Math.SQRT1_2 / 2;
      if (Math.abs(dx - dy) * Math.SQRT1_2 > pw / 2 + COTE + e || Math.abs(v) > ph / 2 + BAS + e / 2 || !pret(k)) continue;
      for (const L of fixes) for (let i = L.debut[k]; i < L.debut[k + 1]; i++)
        if (dedans(L, L.mat[i * 16 + 12], L.mat[i * 16 + 14])) copier(L, L.mat, i, L.col[i * 3], L.col[i * 3 + 1], L.col[i * 3 + 2]);
    }
    for (const L of fixes) envoyer(L);
  }
  // Port : une voiture se pousse (sim/siege.js) ; sa pose suit, pour tous ceux qui la lisent (poseVoitures). Vrai si l'une a bougé.
  function suivre(voitures) {
    let b = false; if (!map.ferry || voitures.length !== nv) return b;   // ailleurs, aucune ne bouge
    for (let i = 0; i < nv; i++) {
      const p = P[i], x = voitures[i].x + pose0[i][0], y = voitures[i].y + pose0[i][1]; if (x === p.x && y === p.y) continue;
      p.x = matV[i * 16 + 12] = x; p.y = matV[i * 16 + 14] = y; b = true;
    }
    return b;
  }
  // vus[i] : aspect dessiné, -1 si la voiture est hors de vue
  function remplirVoitures(voitures) {
    for (const L of lotsV) L.n = 0;
    for (let i = 0; i < nv; i++) {
      vus[i] = -1;
      if (!dedans(lotDe[i].epave, P[i].x, P[i].y) || !pret(morceauDe[i])) continue;
      const v = voitures[i], L = lotDe[i], ouvert = v.ouvert && !v.wreck, a = (vus[i] = aspect(v)) - (ouvert ? 2000 : 0);
      if (a === 1000) { copier(L.epave, matV, i, 1.4, 1.4, 1.4); continue; }
      const deg = (a % 100) / 20, brule = a % 200 >= 100, k = (deg > .5 ? 1 - .45 * deg : 1) * (brule ? .55 : 1), f = a >= 200 ? 1 : 0;   // f : éclair du coup
      copier(ouvert ? L.peintureO : L.peinture, matV, i, teinte[i * 3] * k + f * .5, teinte[i * 3 + 1] * k + f * .45, teinte[i * 3 + 2] * k + f * .4);
      const s = (brule ? .35 : deg > .4 ? .65 : 1) + f; copier(ouvert ? L.garnitureO : L.garniture, matV, i, s, s, s);
    }
    for (const L of lotsV) envoyer(L);
  }

  return {
    lots,
    // Un objet fixe (haie) n'est plus là (render/casse.js).
    oter(x, y, sorte = 'haie') { for (const nom in lots) if (nom.startsWith(sorte)) { const { mat } = lots[nom]; for (let i = 0; i < mat.length; i += 16) if (Math.abs(mat[i + 12] - x) < 2 && Math.abs(mat[i + 14] - y) < 2) { mat[i] = mat[i + 5] = mat[i + 10] = 0; } } px = NaN; },
    update(x, y, w, h, voitures = map.cars, version = 0) {
      const roule = suivre(voitures);
      const bouge = !(Math.abs(x - px) < PAS && Math.abs(y - py) < PAS) || w !== pw || h !== ph || version !== pv;
      if (bouge) { px = x; py = y; pw = w; ph = h; pv = version; etat.remplis++; remplirDecor(); remplirVoitures(voitures); return; }
      if (roule) { remplirVoitures(voitures); return; }
      for (let i = 0; i < nv; i++) if (vus[i] >= 0 && vus[i] !== aspect(voitures[i])) { remplirVoitures(voitures); return; }
    },
    // exemplaires dessinés, triangles (sans les ombres) et nombre de recopies du décor
    stats() {
      const s = { arbres: 0, haies: 0, lampes: lots['lampe:0'].n, voitures: 0, epaves: 0, triangles: 0, ...etat };
      for (const nom in lots) { const L = lots[nom]; s.triangles += L.n * (F[nom].userData.vus || F[nom].index.count) / 3; if (nom.startsWith('arbre')) s.arbres += L.n; if (nom.startsWith('haie')) s.haies += L.n; if (nom.startsWith('peinture')) s.voitures += L.n; if (nom.startsWith('epave')) s.epaves += L.n; }
      return s;
    },
    dispose() { for (const nom in lots) { lots[nom].m.dispose(); F[nom].dispose(); } matTete.dispose(); matHalo.dispose(); tex.dispose(); parent.remove(g); },
  };
}
