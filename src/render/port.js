// Le port (sim/port.js) vu par le joueur : piles de conteneurs, ferry, grues portiques, entrepôts, barricades, conteneur du chien.
//   createPort(scene) → { preparer(map), sync(state, dt) } ; preparer : à chaque changement de carte : construit le décor si c'est cette
//   carte, le retire sinon.
// Les murs viennent de buildingMesh.js, les voitures de cityProps.js, le propane de props.js, le chien de chien.js. Tout est posé dans le
// repère de map.plan, façades au sud, puis retourné avec la carte (decor.js), sauf les barricades : elles ont leur place dans l'état.
// Tout est percé autour du héros (occlusion.js).
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { COMPAGNIES, NIVEAU } from '../sim/port.js';
import { devantLui, PV_BARRICADE } from '../sim/siege.js';
import { hauteurMur } from './buildingMesh.js';
import { percer } from './occlusion.js';
import { POLICE_TEXTE } from './hud.js';
import { alea, detruire, ecrire as poserTexte, sacs, semer as poserBoites } from './decor.js';

const JOUR = 3;                                      // jour entre deux conteneurs [u]
const NOIR = '#25282c', NOIR_2 = '#3a3e44', ACIER = '#8f979e', CREME = '#e6decd', MARINE = '#22384f', ROUGE = '#a33a2c', JAUNE = '#d2a62b', GRUE = '#c4562c', GRUE_2 = '#9c4220', BOIS = '#a5814f', BOIS_2 = '#8a6238';
const PLANCHES = 5, BOUFFEES = 16;                   // une barricade perd ses planches une à une ; fumée du ferry

// ---------- textures, en niveaux de gris : la couleur vient de chaque conteneur ----------
function toile(l, h, peindre) {
  const cv = document.createElement('canvas'); cv.width = l; cv.height = h; peindre(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const rouille = (c, l, h, n, graine) => { for (let i = 0; i < n; i++) { const x = alea(i, graine) * l, y = alea(i, graine, 1) * h; c.fillStyle = `rgba(96,48,24,${.12 + alea(i, graine, 2) * .25})`; c.fillRect(x, y, 2 + alea(i, 3, graine) * 5, 3 + alea(i, 4, graine) * 16); } };
// une case de long : quatre plis de tôle, un longeron en haut et en bas
const texFlanc = () => toile(64, 80, c => {
  c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, 64, 80);
  for (let i = 0; i < 4; i++) { c.fillStyle = '#9d9d9d'; c.fillRect(i * 16, 0, 4, 80); c.fillStyle = '#c4c4c4'; c.fillRect(i * 16 + 4, 0, 3, 80); c.fillStyle = '#ffffff'; c.fillRect(i * 16 + 13, 0, 3, 80); }
  c.fillStyle = '#b4b4b4'; c.fillRect(0, 0, 64, 6); c.fillStyle = '#7c7c7c'; c.fillRect(0, 6, 64, 1.5); c.fillRect(0, 73, 64, 7); rouille(c, 64, 80, 5, 7);
});
// un bout : deux portes, quatre barres de fermeture
const texPortes = () => toile(64, 80, c => {
  c.fillStyle = '#dedede'; c.fillRect(0, 0, 64, 80); c.fillStyle = '#a2a2a2'; for (const [x, y, w, h] of [[0, 0, 64, 5], [0, 74, 64, 6], [0, 0, 4, 80], [60, 0, 4, 80]]) c.fillRect(x, y, w, h);
  c.fillStyle = '#6a6a6a'; c.fillRect(31, 5, 2, 69); c.fillStyle = '#b9b9b9'; for (const y of [24, 48]) c.fillRect(4, y, 56, 2);
  for (const x of [11, 22, 41, 52]) { c.fillStyle = '#f6f6f6'; c.fillRect(x, 5, 2, 69); c.fillStyle = '#5a5a5a'; c.fillRect(x - 1, 42, 5, 3); } rouille(c, 64, 80, 7, 11);
});
const texDessus = () => toile(64, 64, c => {
  c.fillStyle = '#d6d6d6'; c.fillRect(0, 0, 64, 64); for (let i = 0; i < 4; i++) { c.fillStyle = '#b2b2b2'; c.fillRect(i * 16, 0, 5, 64); c.fillStyle = '#e6e6e6'; c.fillRect(i * 16 + 10, 0, 3, 64); } rouille(c, 64, 64, 6, 17);
});
const texNom = nom => toile(512, 96, c => { c.clearRect(0, 0, 512, 96); c.fillStyle = 'rgba(245,242,232,.92)'; c.textAlign = 'center'; c.textBaseline = 'middle'; let px = 74; const police = () => { c.font = `900 ${px}px ${POLICE_TEXTE}`; }; police(); const w = c.measureText(nom).width; if (w > 490) { px *= 490 / w; police(); } c.fillText(nom, 256, 52); });

// ---------- conteneurs : un lot par format ; le grand flanc suit la longueur, les portes sont aux bouts ----------
export function poserPiles(g, tr, piles) {
  const flanc = texFlanc(), portes = texPortes(), dessus = texDessus(), m = tex => percer(new THREE.MeshLambertMaterial({ map: tex })), F = m(flanc), O = m(portes), D = m(dessus), lots = new Map(), noms = COMPAGNIES.map(() => []);
  for (const p of piles) for (let n = 0; n < p.n; n++) {
    const [c, r, l, q] = tr ? [p.r, p.c, p.p, p.l] : [p.c, p.r, p.l, p.p], cle = l + 'x' + q; if (!lots.has(cle)) lots.set(cle, { l, q, liste: [] });
    lots.get(cle).liste.push({ x: (c + l / 2) * T, y: (n + .5) * NIVEAU, z: (r + q / 2) * T, couleur: p.teintes[n] });
    const long = Math.max(l, q); if (long === 6 && alea(p.c, p.r, n) < .55) noms[Math.floor(alea(p.r, p.c, n + 5) * COMPAGNIES.length)].push({ x: (c + l / 2) * T, y: (n + .52) * NIVEAU, z: (r + q / 2) * T, l, q });
  }
  const _m = new THREE.Matrix4(), _c = new THREE.Color();
  for (const { l, q, liste } of lots.values()) {
    const geo = new THREE.BoxGeometry(l * T - JOUR, NIVEAU - 1.5, q * T - JOUR), uv = geo.attributes.uv.array, enX = l > q;   // faces : +x, −x, +y, −y, +z, −z, 4 sommets chacune
    const etirer = (f, u, v = 1) => { for (let i = f * 4; i < f * 4 + 4; i++) { uv[i * 2] *= u; uv[i * 2 + 1] *= v; } };
    for (const f of enX ? [4, 5] : [0, 1]) etirer(f, Math.max(l, q));
    if (enX) for (const f of [2, 3]) etirer(f, l, q); else for (const f of [2, 3]) for (let i = f * 4; i < f * 4 + 4; i++) { const u = uv[i * 2]; uv[i * 2] = uv[i * 2 + 1] * q; uv[i * 2 + 1] = u * l; }
    const lot = new THREE.InstancedMesh(geo, enX ? [O, O, D, D, F, F] : [F, F, D, D, O, O], liste.length);
    liste.forEach((o, i) => { lot.setMatrixAt(i, _m.makeTranslation(o.x, o.y, o.z)); lot.setColorAt(i, _c.set(o.couleur)); });
    lot.castShadow = lot.receiveShadow = true; lot.frustumCulled = false; g.add(lot);
  }
  noms.forEach((l, i) => {                         // les compagnies, sur le grand flanc que voit la caméra
    if (!l.length) return;
    const lot = new THREE.InstancedMesh(new THREE.PlaneGeometry(190, 34), percer(new THREE.MeshLambertMaterial({ map: texNom(COMPAGNIES[i]), transparent: true, depthWrite: false })), l.length);
    l.forEach((o, k) => { if (o.l > o.q) _m.makeTranslation(o.x, o.y, o.z + o.q * T / 2 - JOUR / 2 + .6); else _m.makeRotationY(Math.PI / 2).setPosition(o.x + o.l * T / 2 - JOUR / 2 + .6, o.y, o.z); lot.setMatrixAt(k, _m); });
    lot.frustumCulled = false; g.add(lot);
  });
}
// Grue portique ; mobile : la charge peut tomber (elements/port.js)
export function grue(B, { c, r, l, p, charge, teinte, mobile }) {   // mobile : la charge peut tomber (elements/port.js)
  const X = c * T, Z = r * T, W = l * T, D = p * T, H = 236;
  for (const x of [X + 14, X + W - 34]) for (const z of [Z + 14, Z + D - 34]) B.push([x - 8, 0, z - 8, 36, 16, 36, NOIR_2], [x, 16, z, 20, H - 16, 20, GRUE], [x - 2, 84, z - 2, 24, 6, 24, GRUE_2]);
  for (const x of [X + 14, X + W - 34]) B.push([x + 2, 100, Z + 24, 16, 14, D - 48, GRUE_2], [x, H, Z - 190, 20, 20, D + 220, GRUE], [x + 4, H + 20, Z - 190, 3, 14, D + 220, GRUE_2]);
  for (const z of [Z + 14, Z + D - 34]) B.push([X + 24, H - 4, z + 2, W - 48, 16, 16, GRUE_2]); B.push([X + 14, H, Z - 190, W - 28, 20, 18, GRUE_2]);
  const tz = Z - 110; B.push([X + 20, H + 20, tz, W - 40, 14, 50, NOIR_2], [X + W / 2 - 17, H - 42, tz - 2, 34, 40, 34, CREME]);
  if (charge && !mobile) { for (const x of [X + W / 2 - 66, X + W / 2 + 62]) B.push([x, 150, tz + 22, 2, H - 130, 2, NOIR]); B.push([X + W / 2 - 76, 142, tz + 4, 152, 7, 40, JAUNE], [X + W / 2 - 72, 82, tz + 2, 144, 60, 45, teinte]); for (let i = 0; i < 12; i++) B.push([X + W / 2 - 70 + i * 12, 86, tz + 47, 4, 52, 1.5, teinte]); }
}
// Retire ce groupe : detruire (decor.js) n'attend qu'une matière par objet, les conteneurs en ont six.
export function viderPort(scene, g) {
  g.traverse(o => { if (o.isMesh && Array.isArray(o.material)) { for (const m of new Set(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } o.material = new THREE.MeshBasicMaterial(); } });
  detruire(scene, g);
}

export function createPort(scene) {
  let g = null, map = null, tr = false, visee = null, fumee = null, feux = null, voyant = null, planches = new Map(), t = 0;
  const semer = (parent, boites, o) => poserBoites(parent, boites, { ...o, tr });
  const ecrire = (parent, lignes, fond, encre, x, y, z, l, h, o) => poserTexte(parent, lignes, fond, encre, x, y, z, l, h, { ...o, tr });
  function retirer() {
    if (!g) return;
    viderPort(scene, g); g = map = visee = fumee = feux = voyant = null; planches = new Map();
  }

  // ---------- le ferry ----------
  function ferry(B, L, F) {
    const X = F.c * T, Z = F.r * T, W = F.l * T, D = F.p * T, C = F.cabine * T, S = Z + D, E = X + W, rx = F.rampe * T, rl = F.rampeL * T;
    // coque et pavois ; l'étrave dépasse au-dessus de l'eau
    const pavois = (x, z, w, d) => B.push([x, 0, z, w, 30, d, MARINE], [x - 1, 30, z - 1, w + 2, 4, d + 2, CREME], [x - .5, 9, z - .5, w + 1, 4, d + 1, ROUGE]);
    pavois(X + C, Z + 16, W - C, 14); pavois(X + C, S - 30, rx - X - C, 14); pavois(rx + rl, S - 30, E - rx - rl, 14); pavois(E - 30, Z + 16, 14, D - 32);
    for (let i = 0; i < 6; i++) { const d = D - 40 - i * i * 7; B.push([E - 16 + i * 17, 0, Z + D / 2 - d / 2, 18, 27 + i * 2.5, d, MARINE], [E - 16 + i * 17, 27 + i * 2.5, Z + D / 2 - d / 2 - 1, 18, 4, d + 2, CREME]); }
    B.push([X - 8, 0, Z + 14, C + 8, 16, D - 28, MARINE], [X - 9, 12, Z + 13, C + 10, 5, D - 26, ROUGE]);
    // rampe d'accès, sur l'eau
    if (!(map.elements || []).some(e => e.sorte === 'passerelleFerry')) { B.push([rx + 3, .5, S - 52, rl - 6, 3, 64, '#7a6a50']); for (let i = 0; i < 7; i++) B.push([rx + 5, 3.5, S - 48 + i * 9, rl - 10, 1.4, 3, BOIS_2]); }   // sinon elle se lève (elements/port.js)
    for (const x of [rx - 3, rx + rl - 3]) B.push([x, 0, S - 30, 6, 40, 6, JAUNE]);
    // cabines : deux ponts, la passerelle, la cheminée
    const cz = Z + 20, cd = D - 40; B.push([X + 4, 16, cz, C - 6, 50, cd, CREME], [X, 66, cz - 5, C + 4, 5, cd + 10, '#c9c0ac'], [X + 26, 71, cz + 22, C - 66, 44, cd - 44, CREME], [X + 20, 115, cz + 16, C - 54, 5, cd - 32, '#c9c0ac'], [X + C - 150, 120, cz + 46, 92, 36, cd - 92, CREME], [X + C - 156, 156, cz + 40, 104, 5, cd - 80, MARINE]);
    B.push([X + 60, 120, cz + cd / 2 - 24, 48, 62, 48, ROUGE], [X + 58, 164, cz + cd / 2 - 26, 52, 9, 52, NOIR], [X + 62, 182, cz + cd / 2 - 22, 44, 2, 44, '#141518']);
    for (let x = X + 6; x < X + C; x += 30) B.push([x, 71, cz + cd + 2, 2.4, 15, 2.4, CREME]); B.push([X, 84, cz + cd + 2, C + 2, 2.4, 2.4, CREME]);
    for (let x = X + 22; x < X + C - 40; x += 40) { L.push([x, 34, cz + cd, 24, 18, 1.2, '#ffffff']); if (x > X + 40 && x < X + C - 90 && Math.abs(x + 12 - X - C / 2 + 8) > 96) L.push([x, 86, cz + cd - 22, 24, 16, 1.2, '#ffffff']); }
    for (let z = cz + 14; z < cz + cd - 30; z += 40) L.push([X + C - 2, 34, z, 1.2, 18, 24, '#ffffff']); for (let i = 0; i < 4; i++) L.push([X + C - 58, 130, cz + 54 + i * (cd - 108) / 4, 1.2, 17, (cd - 108) / 4 - 5, '#ffffff']);
    for (const [x, z] of [[X + C + 60, Z + 22], [X + C + 330, Z + 22]]) B.push([x, 34, z, 30, 9, 10, '#d9662c'], [x + 9, 34, z - .5, 4, 9.4, 11, CREME]);   // bouées et coffres
    for (const [c, r] of F.caisses) B.push([c * T + 3, 0, r * T + 4, 42, 30, 38, BOIS_2], [c * T + 2, 30, r * T + 3, 44, 4, 40, BOIS]);
    ecrire(g, [['BAY QUEEN', 1]], CREME, MARINE, X + C / 2 - 8, 93, cz + cd - 21, 150, 26); ecrire(g, [['HARBOR FERRY', 1]], MARINE, CREME, rx - 95, 19, S - 15.4, 130, 15);
    // le poste de démarrage, contre la cabine
    B.push([X + C - 2, 0, Z + D / 2 - 17, 16, 36, 34, ACIER], [X + C + 12, 22, Z + D / 2 - 13, 3, 10, 26, NOIR]);
    return { x: X + 84, y: 186, z: cz + cd / 2, voyant: [X + C + 14.6, 25, Z + D / 2 - 4, 1.6, 5, 8, '#ffffff'] };
  }

  function construire(m) {
    const P = m.plan, B = [], L = [], C = [], F = []; map = m; tr = P.retourne;   // F : ce qui tient aux entrepôts
    g = new THREE.Group(); g.name = 'port'; scene.add(g);
    poserPiles(g, tr, P.piles); const f = ferry(B, L, P.ferry); for (const q of P.grues) grue(C, q);

    // ---------- entrepôts : portes roulantes, quai de chargement, enseigne ----------
    for (const e of P.entrepots) { if (e.ouvert) continue;   // rendu par interieurs.js
      const X = e.c * T, S = (e.r + e.p) * T, W = e.l * T, H = hauteurMur(7);
      F.push([X - 2, H - 5, S - 6, W + 4, 11, 10, '#b5a88e']);
      for (const c of e.portes) { const x = c * T, w = 4 * T; F.push([x - 6, 0, S, w + 12, 74, 3, NOIR_2], [x, 0, S + 3, w, 68, 1, '#7c8489']); for (let y = 6; y < 66; y += 8) F.push([x, y, S + 4, w, 2, 1, '#666e74']); F.push([x - 8, 0, S + 3, 6, 26, 6, JAUNE], [x + w + 2, 0, S + 3, 6, 26, 6, JAUNE], [x - 10, 74, S, w + 20, 5, 22, '#5f6468']); }
      const l = Math.min(W - 60, e.nom.length * 20 + 24), x = X + W / 2; F.push([x - l / 2 - 3, H + 4, S - 10, l + 6, 36, 5, NOIR_2]); ecrire(g, [[e.nom, 1]], '#ded5bf', '#33291f', x, H + 22, S - 4.4, l, 30, { attache: true });
      for (let i = 0; i < 3; i++) F.push([X + W * (.18 + .3 * i), H, (e.r + 2 + 3 * alea(e.c, i)) * T, 70, 26, 50, i % 2 ? '#7c8489' : '#6f777c']);
    }

    // ---------- quai : bittes, bord jaune, bouées, feu du chenil ----------
    B.push([3 * T, .4, 24 * T + 2, 90 * T, 1, 9, JAUNE]);
    for (const [c, r] of P.bittes) B.push([c * T + 14, 0, r * T + 14, 20, 5, 20, NOIR_2], [c * T + 18, 5, r * T + 18, 12, 11, 12, NOIR], [c * T + 15, 16, r * T + 15, 18, 5, 18, NOIR_2]);
    for (let i = 0; i < 5; i++) { const x = (8 + 18 * i + 8 * alea(i, P.ferry.c)) * T, z = (9.5 + 3 * alea(P.ferry.c, i)) * T; B.push([x, 0, z, 22, 12, 22, i % 2 ? ROUGE : '#3f7a55'], [x + 5, 12, z + 5, 12, 20, 12, i % 2 ? ROUGE : '#3f7a55'], [x + 9, 32, z + 9, 4, 5, 4, CREME]); }
    { const { c, r } = P.chenil, X = c * T, S = (r + 3) * T; B.push([X + 5, 3, S - 1.4, T - 10, NIVEAU - 9, 1.2, '#0b0c0e'], [X - 1, 2, S, 3, NIVEAU - 6, 24, '#7d8186'], [X + T - 5, 2, S - 1, 3, NIVEAU - 6, 26, '#8b8f94'], [X + 14, .5, S + 8, 13, .8, 17, '#5a1512'], [X + 25, .5, S + 20, 9, .8, 9, '#6b1a15'], [X + 36, 0, S + 6, 9, 4, 9, '#8f979e']); }
    sacs(B, P.sacs);
    semer(g, B); semer(g, C); semer(g, F, { attache: true });
    feux = semer(g, L, { ombre: false, lumineux: true }); voyant = semer(g, [f.voyant], { ombre: false, lumineux: true });

    // la fumée des moteurs
    fumee = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#4b4d50', transparent: true, opacity: .5, depthWrite: false }), BOUFFEES);
    fumee.frustumCulled = false; fumee.userData.p = tr ? [f.z, f.y, f.x] : [f.x, f.y, f.z]; fumee.visible = false; g.add(fumee);
    // la case où se poserait la barricade qu'il porte
    visee = new THREE.Mesh(new THREE.PlaneGeometry(T - 4, T - 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: .4, depthWrite: false })); visee.visible = false; visee.renderOrder = 1; g.add(visee);
  }

  // Une barricade : deux montants croisés, des planches qui partent une à une.
  function barricade() {
    const o = new THREE.Group(), geo = new THREE.BoxGeometry(1, 1, 1), mat = c => percer(new THREE.MeshLambertMaterial({ color: c })), piece = (x, y, z, w, h, d, c, rx = 0, rz = 0) => { const q = new THREE.Mesh(geo, mat(c)); q.scale.set(w, h, d); q.position.set(x, y, z); q.rotation.set(rx, 0, rz); q.castShadow = q.receiveShadow = true; o.add(q); return q; };
    for (const x of [-18, 18]) { piece(x, 20, -4, 5, 46, 4, '#6e4a24', .42); piece(x, 20, 4, 5, 46, 4, '#6e4a24', -.42); }
    o.userData.planches = [[8, .03], [17, -.04], [26, .02], [34, -.03], [41, .05]].map(([y, a], i) => piece(i % 2 ? 1 : -1, y, 9 - i * .9, 47 - i % 2 * 3, 7, 3, i % 2 ? BOIS_2 : BOIS, -.2, a));
    piece(0, 30, 10, 14, 5, 1, JAUNE, -.2);
    g.add(o); return o;
  }

  return {
    preparer(m) { retirer(); if (m.plan && !m.plan.lieux && m.id === 'port') construire(m); },
    sync(state, dt) {
      const r = state.rogue; if (!g || !r || !r.siege || state.map !== map) return;
      const p = state.player, s = r.siege, marche = s.etat !== 'calme'; t += dt;
      for (const c of state.conteneurs) {
        if (c.sorte !== 'barriere') continue;
        let o = planches.get(c.id); if (!o) planches.set(c.id, o = barricade());
        o.visible = !(p.porte === c || c.fouille); if (!o.visible) continue;
        const pose = c.k >= 0, n = Math.max(1, Math.ceil(c.pv / PV_BARRICADE * PLANCHES)), secoue = o.userData.pv > c.pv ? 1 : Math.max(0, (o.userData.choc || 0) - dt * 6);
        o.userData.pv = c.pv; o.userData.choc = secoue;
        o.position.set(c.x + Math.sin(t * 60) * 2 * secoue, 0, c.y + Math.cos(t * 53) * 2 * secoue); o.rotation.y = pose ? (c.travers ? Math.PI / 2 : 0) : (c.id * 1.7) % Math.PI;
        o.userData.planches.forEach((q, i) => { q.visible = [0, 3, 1, 4, 2].indexOf(i) < n; });
      }
      if (visee.visible = !!p.porte && p.porte.sorte === 'barriere' && !state.over) { const q = devantLui(state); visee.position.set(q.x + T / 2, 2.2, q.y + T / 2); visee.material.color.set(q.ok ? '#59e07a' : '#ff4a3a'); }
      // le ferry vit : hublots allumés, fumée, vibration du voyant
      feux.material.color.set(marche ? '#ffe2a0' : '#2c3c48'); voyant.material.color.set(s.etat === 'pret' ? '#4dff7a' : t % 1 < .5 ? (marche ? '#ffb347' : '#ff4030') : '#401210');
      fumee.visible = marche;
      if (marche) {
        const [x, y, z] = fumee.userData.p, _m = new THREE.Matrix4(), f = .35 + .65 * s.chauffe / 90;
        for (let i = 0; i < BOUFFEES; i++) { const a = (t * .35 + i / BOUFFEES) % 1, k = (10 + a * 46) * f * Math.min(1, (1 - a) * 3); fumee.setMatrixAt(i, _m.makeRotationY(i * 1.3 + a).scale(new THREE.Vector3(k, k, k)).setPosition(x - a * 60 + Math.sin(i * 7) * 10 * a, y + a * 150, z - a * 40 + Math.cos(i * 5) * 10 * a)); }
        fumee.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
