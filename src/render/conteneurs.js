// Mode roguelite : ce qui se fouille et se voit au sol (caisses, établis, corps), et la lampe torche du héros.
//   createConteneurs(scene) → { preparer(state), sync(state, dt), reset() } : preparer, facultatif, construit tout derrière l'écran de chargement ; lit state.conteneurs (sim/rogue.js), ne le modifie jamais. Fouillé, un conteneur
//   s'assombrit ; un meuble ouvre sa porte ou son tiroir, une voiture son coffre (hayon : cityProps.js), une caisse son couvercle. Les armes par
//   terre tournent sur un halo de la couleur de leur rareté ; un éclat signale de près ce qui reste à fouiller.
//   createLampe(scene) → { sync(state, dt) } : la lampe frontale du héros, dans la direction visée (touche F).
//   La lumière reste toujours dans la scène (intensité nulle éteinte) : en ajouter ou en retirer recompilerait les shaders.
import * as THREE from 'three';
import { buildWeaponModel, CUBE_ARME } from './weaponModels.js';
import { corpsCivil } from './civils.js';
import { hayon, poseVoitures } from './cityProps.js';
import { materiauVoxel } from './voxel.js';
import { battant, gout } from './meubles.js';
import { createButins, iconeDe } from './butins.js';
import { RARETES } from '../sim/inventaire.js';
import { memeNiveau } from '../sim/couvert.js';
import { duRogue } from '../sim/coop.js';
import { isSolid } from '../sim/arena.js';
import { chezQui, tousNiveaux } from '../sim/interieurs.js';

// Boîtes : [largeur, hauteur, profondeur, couleur, décalage en z, hauteur du bas, décalage en x] (unités ; 36 = 1 m).
const DROITS = new Set(['chariot', 'casier', 'armoire', 'pharmacie', 'distributeur']);   // parallèles aux murs, face au sud du plan
const FORMES = {
  caisse: [[24, 20, 24, '#a8733c', 0], [25, 3, 25, '#6e4a24', 0]],
  caisseArmes: [[40, 24, 28, '#7a5834', 0], [5, 25, 29, '#5c6367', 0, 0, -14], [5, 25, 29, '#5c6367', 0, 0, 14], [8, 9, 3, '#c9a13e', 14, 12, 0]],
  casierArmes: [[40, 84, 24, '#59624f', 0], [18, 76, 1.6, '#6b755e', 12.6, 4, -10], [18, 76, 1.6, '#6b755e', 12.6, 4, 10], [8, 7, 3, '#c9a13e', 13.4, 40, 0]],
  garage: [[46, 26, 20, '#6d7178', 0], [10, 6, 6, '#d2352b', -8], [16, 3, 4, '#c9d0d8', 10]],
  palette: [[44, 5, 36, '#8a6238', 0], [38, 20, 15, '#b08a55', -8], [36, 14, 14, '#9a7848', 8]],
  jerrican: [[17, 22, 9, '#b8302a', -7], [6, 4, 5, '#1f1f22', -7], [17, 22, 9, '#a32a25', 5]],
  // hôpital, morgue, métro (downtown.js)
  chariot: [[30, 3, 20, '#9aa3a9', 0], [30, 2, 20, '#c3cacd', 0, 14], [30, 2, 20, '#c3cacd', 0, 27], [2, 30, 20, '#737c83', 0, 2, -14], [2, 30, 20, '#737c83', 0, 2, 14], [9, 6, 8, '#e9e6de', -4, 29, -6], [6, 9, 6, '#3f7f9a', 5, 29, 5], [12, 4, 10, '#c9453a', 0, 16, 4]],
  casier: [[28, 54, 17, '#5f7583', 0], [12, 48, 1, '#6f8796', 9, 3, -7], [12, 48, 1, '#6f8796', 9, 3, 7], [1.6, 5, 1.4, '#25282c', 9.6, 26, -2], [1.6, 5, 1.4, '#25282c', 9.6, 26, 2]],
  armoire: [[32, 52, 16, '#dcd9cf', 0], [14, 40, 1, '#8fa8b0', 8.5, 8, -7.5], [14, 40, 1, '#8fa8b0', 8.5, 8, 7.5], [9, 3, 1, '#c8322b', 9, 49, 0], [3, 9, 1, '#c8322b', 9, 46, 0]],
  pharmacie: [[40, 24, 18, '#dcd9cf', 0], [42, 3, 20, '#5f7a72', 0, 24], [8, 9, 7, '#d8b04a', 0, 27, -10], [7, 6, 7, '#c9453a', 2, 27, 1], [9, 11, 6, '#e8e4d8', -2, 27, 11]],
  distributeur: [[34, 58, 24, '#2f5f8a', 0], [20, 34, 1.4, '#22313a', 12.4, 18, -4], [5, 14, 1.6, '#9aa3a9', 12.4, 26, 12], [22, 7, 1.4, '#25282c', 12.4, 6, -3]],
  ballon: [[9, 13, 9, '#d8742a', 0], [13, 9, 9, '#d8742a', 0, 2], [9, 9, 13, '#d8742a', 0, 2]],   // elements/tripledeckers.js
  munitions: [[40, 16, 24, '#56623c', 0], [41, 3, 25, '#3b4429', 0], [12, 4, 25.5, '#d8c33a', 0]],
};
// L'éclat de lumière à l'ouverture, par sorte : couleur, hauteur d'où il part, largeur [u] ; RAYON_S : sa durée.
const LUMIERE = { caisse: ['#ffe9b0', 20, 26], munitions: ['#e6ff9a', 16, 40], caisseArmes: ['#ffd24a', 24, 40], casierArmes: ['#ffd24a', 34, 40] }, OUVRE_COFFRE = .22, RAYON_S = .9;

// Ce qui s'ouvre, meuble par meuble : battant(m, style) de meubles.js. { p [largeur, hauteur, épaisseur, couleur], c charnière [a, y, b] dans le repère du meuble (a le long du mur, b depuis
// le mur), axe ('y' : porte, 'x' : couvercle, 'z' : tiroir), a : course (radians ou unités) }. Derrière une porte ou un couvercle, le noir qu'on découvre.
const TOUR = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 };
const ECLATS = 24, ECLAT_M = 8.5 * 24, OUVRE_S = .38;   // éclats montrés à la fois, à quelle distance [u] ; durée d'une ouverture
const elan = t => { const u = t - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u; };   // dépasse un peu, puis revient
const HAUT_ECLAT = { voiture: 40, voisin: 20, cadavre: 18, caisse: 30, arme: 26, caisseArmes: 36, casierArmes: 70 };

function etoile() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); c.translate(32, 32); c.fillStyle = '#fff';
  for (const [l, e] of [[30, 3.2], [3.2, 30]]) { c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, 0, 0, -e); c.quadraticCurveTo(0, 0, l, 0); c.quadraticCurveTo(0, 0, 0, e); c.quadraticCurveTo(0, 0, -l, 0); c.fill(); }
  const q = c.createRadialGradient(0, 0, 0, 0, 0, 14); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(-32, -32, 64, 64);
  return new THREE.CanvasTexture(cv);
}
function disque() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), q = c.createRadialGradient(32, 32, 4, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,.75)'); q.addColorStop(.6, 'rgba(255,255,255,.28)'); q.addColorStop(.72, 'rgba(255,255,255,.6)'); q.addColorStop(.8, 'rgba(255,255,255,.06)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
}

// L'éclat de lumière d'un coffre qui s'ouvre : un faisceau qui s'évase vers le haut.
function faisceau() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const c = cv.getContext('2d'); 
  for (let i = 0; i < 9; i++) { const a = (i - 4) * .11, q = c.createLinearGradient(0, 64, 0, 0); q.addColorStop(0, `rgba(255,255,255,${i % 2 ? .5 : .85})`); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.beginPath(); c.moveTo(32 + a * 40, 64); c.lineTo(32 + (a - .045) * 64, 0); c.lineTo(32 + (a + .045) * 64, 0); c.fill(); }
  return new THREE.CanvasTexture(cv);
}

export function createConteneurs(scene) {
  const g = new THREE.Group(); g.name = 'conteneurs'; scene.add(g);
  const butins = createButins(g), texFaisceau = faisceau(); let rayons = [];
  function eclater(c) {
    const [couleur, h, L] = LUMIERE[c.sorte], m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texFaisceau, color: couleur, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.y = Math.PI / 4; m.renderOrder = 4; m.position.set(c.x, 0, c.y); g.add(m); rayons.push({ m, t: 0, y: (c.z || 0) + h, L });
  }
  const geo = new THREE.BoxGeometry(1, 1, 1), mats = new Map(), texEtoile = etoile(), texDisque = disque();
  const mat = (couleur, sombre) => {
    const k = couleur + (sombre ? ':s' : '');
    if (!mats.has(k)) { const c = new THREE.Color(couleur); if (sombre) c.multiplyScalar(.45); mats.set(k, new THREE.MeshLambertMaterial({ color: c })); }
    return mats.get(k);
  };
  const halos = RARETES.map(r => new THREE.MeshBasicMaterial({ map: texDisque, color: r.couleur, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), plan = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // éclats : carrés face à la caméra, qui ne tourne jamais
  const eclats = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texEtoile, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), ECLATS);
  eclats.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ECLATS * 3), 3); eclats.frustumCulled = false; eclats.count = 0; eclats.visible = false; eclats.renderOrder = 3; g.add(eclats);
  const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 6, Math.PI / 4, 0, 'YXZ')), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  let liste = null, objets = [], glaciere = null, faits = 0, meubles = null, poses = [], t = 0;
  const chez = (map, c) => (c.toit && map.toits ? map.toits[c.toit - 1] : chezQui(map, c.x, c.y));   // un toit rasé (rase.js) emporte aussi ce qu'il porte
  const styles = new Map();                        // meuble → le goût de sa maison (mobilier/outils.js)
  const maisons = new Map();                       // ce qui est dans une maison disparaît avec elle quand elle devient une dalle (interieurs.js : b.masse)
  function vider() { for (const o of objets) o.groupe.removeFromParent(); for (const q of maisons.values()) g.remove(q); maisons.clear(); objets = []; liste = null; faits = 0; eclats.visible = false; if (glaciere) g.remove(glaciere.groupe); glaciere = null; for (const q of rayons) q.m.removeFromParent(); rayons = []; butins.vider(); }

  // Pièces mobiles : { groupe, bras: [{ o, axe, angle }], t (0 : fermé … 1 : ouvert) }
  const bras = (parent, mesh, pivot, axe, angle) => { const o = new THREE.Group(); o.position.set(...pivot); o.add(mesh); parent.add(o); return { o, axe, angle, z: pivot[2] }; };
  const boite = (w, h, d, couleur, x, y, z) => { const m = new THREE.Mesh(geo, mat(couleur, false)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
  function voiture(c, state) {
    const p = poses[c.voiture]; if (!p) return null;
    const groupe = new THREE.Group(), l = hayon(p.modele, state.map.cars[c.voiture].color).map(h => { const m = new THREE.Mesh(h.g, materiauVoxel()); m.castShadow = true; return bras(groupe, m, h.pivot, h.axe, h.angle); });
    groupe.position.set(p.x, 0, p.y); groupe.rotation.y = Math.PI / 2 - p.ang; return { groupe, bras: l, p, soloOuvert: true };   // fermé, le coffre fait partie de la voiture
  }
  function meuble(c, m) {
    const B = battant(m, gout(styles.get(m))), groupe = new THREE.Group(); groupe.position.set(c.pied[0], 0, c.pied[1]); groupe.rotation.y = TOUR[c.dos]; if (!B) return { groupe, bras: [] };
    const [w, h, d, couleur] = B.p, [a, y, b] = B.c, x0 = a - B.W / 2, z0 = b - B.Z / 2 - B.recul, l = [];
    if (B.axe === 'y') { l.push(bras(groupe, boite(w, h, d, couleur, w / 2, h / 2, d / 2), [x0, y, z0], 'y', B.a)); groupe.add(boite(w - 2, h - 2, .5, '#0e0f10', x0 + w / 2, y + h / 2, z0 - .1)); }
    else if (B.axe === 'x') { l.push(bras(groupe, boite(w, h, d, couleur, 0, h / 2, d / 2), [x0 + w / 2, y, z0], 'x', B.a)); groupe.add(boite(w - 4, .6, d - 4, '#0e0f10', x0 + w / 2, y + .2, z0 + d / 2)); }
    else l.push(bras(groupe, boite(w, h, d, couleur, w / 2, h / 2, d / 2), [x0, y, z0], 'z', B.a));
    return { groupe, bras: l, soloOuvert: B.axe !== 'z' };
  }
  function arme(c) {
    const groupe = new THREE.Group(), tourne = new THREE.Group(), m = buildWeaponModel(c.arme.id), b = new THREE.Box3().setFromObject(m), r = c.arme.rarete || 0, h = new THREE.Mesh(plan, halos[r]);
    b.getCenter(m.position).negate(); m.traverse(o => { o.castShadow = true; }); tourne.add(m); tourne.position.y = 17; tourne.rotation.z = .3; h.scale.setScalar(46 + r * 9); h.position.y = 1.6; h.renderOrder = 2; groupe.add(tourne, h); groupe.position.set(c.x, c.z || 0, c.y);
    return { groupe, bras: [], tourne };
  }
  // Un corps ne passe pas dans un mur : premier angle dont la tête et les pieds sont libres (à défaut, le sien).
  function couche(map, c) {
    const a0 = (c.id * 2.399) % (Math.PI * 2);
    for (let i = 0; i < 16; i++) { const a = a0 + i * Math.PI / 8; if ([-36, -24, 24, 36].every(d => !isSolid(map, Math.floor((c.y + Math.cos(a) * d) / map.tile) * map.cols + Math.floor((c.x + Math.sin(a) * d) / map.tile)))) return a; }
    return a0;
  }
  function ajouter(c, state, retourne) {
    let o = null;
    if (c.sorte === 'arme') o = arme(c);
    else if (c.sorte === 'cadavre' || c.sorte === 'voisin') { const groupe = corpsCivil(c.sorte === 'voisin' ? 'voisin' : c.id * 7 + (state.map.seed || 0) % 24); groupe.position.set(c.x, c.z || 0, c.y); groupe.rotation.y = couche(state.map, c); o = { groupe, bras: [] }; }
    else if (c.sorte === 'voiture' && c.voiture >= 0) o = voiture(c, state);
    else if (c.meuble) { const m = meubles && meubles.get(c.id); if (m) o = meuble(c, m); }
    else if (FORMES[c.sorte]) {
      const groupe = new THREE.Group(), boites = [];
      for (const [w, h, d, couleur, z, y = 0, x = 0] of FORMES[c.sorte]) { const m = boite(w, h, d, couleur, x, y + h / 2, z); m.userData.couleur = couleur; groupe.add(m); boites.push(m); }
      groupe.position.set(c.x, c.z || 0, c.y); groupe.rotation.y = DROITS.has(c.sorte) ? (retourne ? Math.PI / 2 : 0) : (c.id * 2.399) % (Math.PI * 2); o = { groupe, bras: [], boites };
      if (c.sorte === 'caisseArmes') o.bras.push(bras(groupe, boite(41, 4, 29, '#684a2a', 0, 2, 14.5), [0, 24, -14.5], 'x', -1.7));
    }
    if (!o) return;
    o.c = c; o.fouille = false; o.t = 0; o.groupe.visible = !o.soloOuvert; objets.push(o);
    const b = o.p || ((c.z || 0) > 20 && !c.toit) || c.sorte === 'glaciere' ? null : chez(state.map, c); if (b && !maisons.has(b)) { const q = new THREE.Group(); maisons.set(b, q); g.add(q); } (b ? maisons.get(b) : g).add(o.groupe);
  }
  // Les armes lancées (sim/jets.js) tournoient à plat ; le couteau tourne sur lui-même, lame en avant, dans l'axe du lancer.
  const vols = new Map();
  function voler(state) {
    for (const j of state.jets || []) {
      let o = vols.get(j.id); if (!o) { o = new THREE.Group(); const m = buildWeaponModel(j.arme.id); new THREE.Box3().setFromObject(m).getCenter(m.position).negate(); m.traverse(q => { q.castShadow = true; }); o.add(m); g.add(o); vols.set(j.id, o); }
      o.position.set(j.x, j.z, j.y); if (j.arme.id === 'couteau') { o.rotation.order = 'YXZ'; o.rotation.y = Math.PI / 2 - j.ang; o.rotation.x = j.tour * 1.3; } else o.rotation.y = -j.tour;
    }
    if (vols.size) for (const [id, o] of vols) if (!state.jets.some(j => j.id === id)) { o.removeFromParent(); vols.delete(id); }
  }
  function construire(state) {
    vider(); liste = state.conteneurs; poses = state.map.cars && state.map.cars.length ? poseVoitures(state.map) : [];
    meubles = new Map(); for (const b of tousNiveaux(state.map)) for (const m of b.meubles) if (m.fouille !== undefined) { meubles.set(m.fouille, m); styles.set(m, b.style); }
    const q = liste.find(c => c.sorte === 'glaciere');
    if (q) { const groupe = new THREE.Group(), m = buildWeaponModel('glaciere'); m.position.set(-13 * CUBE_ARME, 14 * CUBE_ARME, 0); groupe.add(m); groupe.rotation.y = .5; m.traverse(o => { o.castShadow = true; }); g.add(groupe); glaciere = { c: q, groupe }; }
  }
  const heros = state => state.joueurs || [state.player];
  function briller(state) {
    const J = heros(state).filter(p => !p.porte), r = state.rogue; let n = 0;
    if (r && !r.abri && J.length) for (const c of liste) {
      if (c.fouille || c.discret || c.hors || n >= ECLATS) continue; let d = Infinity; for (const p of J) if (memeNiveau(c, p)) d = Math.min(d, Math.hypot(c.x - p.x, c.y - p.y));
      if (d > ECLAT_M) continue; const b = maisons.size && chez(state.map, c); if (b && b.masse) continue;
      const f = Math.max(0, Math.sin(t * 2.3 + c.id * 1.7)) ** 3, k = Math.min(1, (ECLAT_M - d) / 60) * (.35 + .65 * f), h = (c.z || 0) + (HAUT_ECLAT[c.sorte] || (c.meuble ? 60 : 44)); if (k < .05) continue;
      let x = c.x, y = c.y; const q = c.sorte === 'voiture' && poses[c.voiture]; if (q) { x = q.x - Math.cos(q.ang) * (q.L / 2 - 6); y = q.y - Math.sin(q.ang) * (q.L / 2 - 6); }
      eclats.setMatrixAt(n, _m.compose(_p.set(x + 14, h + 9, y + 14), face, _s.setScalar(9 + 13 * f))); eclats.setColorAt(n, _c.set(c.arme ? RARETES[c.sorte === 'arme' ? c.arme.rarete || 0 : 3].couleur : '#ffe9b0').multiplyScalar(k)); n++;
    }
    eclats.count = n; eclats.visible = n > 0; if (n) { eclats.instanceMatrix.needsUpdate = true; eclats.instanceColor.needsUpdate = true; }
  }
  return {
    preparer(state) { this.sync(state, 0); },
    sync(state, dt = 1 / 60) {
      if (!state.conteneurs) { if (liste) vider(); return; }
      if (liste !== state.conteneurs) construire(state); t += dt;
      const retourne = !!(state.map.plan && state.map.plan.retourne); while (faits < liste.length) ajouter(liste[faits++], state, retourne);   // une arme posée s'ajoute en cours de partie
      if (glaciere) { const c = glaciere.c, porte = heros(state).some(p => p.porte === c); glaciere.groupe.visible = !porte; glaciere.groupe.position.set(c.x, 0, c.y); }   // par terre ; portée, elle est dans ses mains (actors.js)
      const ici = heros(state).map(p => chez(state.map, p)); for (const [b, q] of maisons) q.visible = b.parent ? ici.includes(b) : !b.masse;   // un étage : rien que celui où il est
      for (const o of objets) {
        if (o.tourne) { o.groupe.visible = !o.c.fouille; o.tourne.rotation.y = t * 1.1 + o.c.id; o.tourne.position.y = 17 + 2 * Math.sin(t * 2 + o.c.id); continue; }
        if (o.fouille !== o.c.fouille) {
          o.fouille = o.c.fouille;
          if (o.fouille && dt) { if (LUMIERE[o.c.sorte]) eclater(o.c); if (o.c.butin && o.c.butin.length) butins.jaillir(o.c.butin.map(iconeDe), o.c.x, o.c.y, (o.c.z || 0) + ((LUMIERE[o.c.sorte] || [])[1] || 26)); }
          if (o.boites) for (const m of o.boites) m.material = mat(m.userData.couleur, o.fouille); if (o.soloOuvert) o.groupe.visible = o.fouille; if (!o.fouille) o.t = 0; }
        if (o.p && o.fouille) { const v = state.cars[o.c.voiture]; o.groupe.visible = !v.wreck; o.groupe.position.set(o.p.x, 0, o.p.y); }
        if (o.c.debris) { o.groupe.visible = false; continue; }
        if (!o.bras.length || !o.fouille || o.t >= 1) continue;
        o.t = dt ? Math.min(1, o.t + dt / (LUMIERE[o.c.sorte] ? OUVRE_COFFRE : OUVRE_S)) : 1; const k = elan(o.t); for (const b of o.bras) if (b.axe === 'z') b.o.position.z = b.z + b.angle * k; else b.o.rotation[b.axe] = b.angle * k;
      }
      rayons = rayons.filter(q => { q.t += dt; const u = q.t / RAYON_S; if (u >= 1) { q.m.removeFromParent(); q.m.geometry.dispose(); q.m.material.dispose(); return false; } const h = 95 * (1 - (1 - Math.min(1, u * 4)) ** 2); q.m.scale.set(q.L * 2.3, h, 1); q.m.position.y = q.y + h / 2; q.m.material.opacity = (1 - u) ** 1.4 * .9; return true; });
      voler(state);
      butins.sync(heros(state), dt);
      briller(state);
    },
    reset: vider,
  };
}

export function createLampe(scene) {
  const l = new THREE.SpotLight(0xfff1d6, 0, 1000, .74, .75, 0);   // une frontale : large et douce
  l.name = 'lampe'; l.castShadow = false;
  scene.add(l, l.target);
  let force = 0;
  return {
    montrer(oui) { l.visible = oui; },               // celle du héros 2 n'existe qu'à deux : une lumière de moins à calculer
    // La lampe éclaire plus fort quand il fait noir. n : le numéro du héros.
    sync(state, dt, n = 0) {
      const p = (state.joueurs && state.joueurs[n]) || state.player, noir = state.rogue && duRogue(state, p, 'noir'), allumee = !!(state.rogue && p.lampe && !p.aTerre && !state.over);
      const nuit = !state.rogue ? 0 : noir ? 1 : Math.max(0, Math.min(1, (state.rogue.heure - 18.5) / 2.5));
      force += ((allumee ? 2.2 + 4 * nuit : 0) - force) * Math.min(1, dt * 12);
      l.intensity = force;
      const c = Math.cos(p.angle), s = Math.sin(p.angle), h = (p.accroupi ? 130 : 150) + (p.z0 || 0);
      l.position.set(p.x - c * 80, h, p.y - s * 80);   // d'un peu derrière et plus haut que la tête : le faisceau part de ses pieds et le détache du noir
      const loin = noir ? 215 : 170; l.target.position.set(p.x + c * loin, (p.z0 || 0) + 6, p.y + s * loin);   // dans le noir, elle porte plus loin
    },
  };
}
