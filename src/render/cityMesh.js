// Bressuire en 3D : sol, noms de rues, bâtiments, lumière ; arbres, haies, voitures et lampadaires dans cityProps.js (decor).
//   createCityMesh(scene, map, view) → { update(x, y, z0, ennemis, dt, voitures), stats(), morceaux, decor, dispose() }
//     view : createView() (renderer, camera, visibleSize, quality) ; update : une fois par image, position du joueur ;
//     ennemis : state.enemies (petits trous devant ceux que les bâtiments cachent).
//     voitures : state.cars (absent : toutes neuves).
// La ville est faite de morceaux de 32 × 32 cases, chacun avec un sol (texture) et des bâtiments (un maillage). Un bâtiment
// appartient au seul morceau qui contient son centre ; le maillage est créé dès qu'un de ses bâtiments peut se voir.
// Le travail d'un morceau est coupé en petites tranches : BUDGET_MS par image, et une pièce finie
// par image au plus : jamais l'envoi d'une texture et d'un maillage ensemble. Les sols tournent dans une réserve fixe de
// textures, créées au chargement : créer et détruire des textures en marchant faisait attendre la carte graphique.
import * as THREE from 'three';
import { createLights } from './lights.js';
import { placerTrou, fermerTrou, suivreCaches } from './occlusion.js';
import { CASES, TEXELS, createStreetNames, marquer, peindreCases, tampons } from './groundPainter.js';
import { BORD_CARTE, HAUT_MAX, SOUS, buildingGeometry, devantHeros, createEcriture, masque, materiauBati, relief } from './buildingMesh.js';
import { chezQui } from '../sim/interieurs.js';
import { createCityProps } from './cityProps.js';
export { buildingGeometry };

export const MAX_MORCEAUX = 24, MAX_BASSE = 12, MAX_PAR_IMAGE = 1;   // gardés en mémoire (plus si un très grand écran en demande plus)
const BUDGET_MS = 2.5;
const MARGE = 420;                                   // unités chargées d'avance autour de l'écran (2 s de marche)
const SAUT = 1500;                                   // déplacement d'un coup (nouvelle partie) : charger d'abord ce que l'écran montre
const SOUS_ECRAN = HAUT_MAX * 1.75;                  // un toit se voit alors que son pied est sous l'écran

const AUCUN = [];

export function createCityMesh(scene, map, view) {
  const T = map.tile, nx = Math.ceil(map.cols / CASES), ny = Math.ceil(map.rows / CASES), { renderer } = view;
  const g = new THREE.Group(); g.name = 'ville'; scene.add(g);
  const lumieres = createLights(scene, view.quality), noms = createStreetNames(map), R = relief(map), tampon = tampons();
  const ecriture = createEcriture(), cache = (x, y, z) => { const chez = chezQui(map, x, y); return (!chez || chez === chezHeros || chez === chezAutre) && masque(map, x, y, z); };   // jamais de trou sur ce qui est enfermé dans une maison où il n'est pas
  let chezHeros = null, chezAutre = null;
  g.add(noms);

  // le mur qui ferme la carte passe-t-il par là ? (downtown.js : il n'est pas au bord de la grille)
  const muret = (c0, r0, c1, r1) => { for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) if (map.grid[r * map.cols + c] === 6) return true; return false; };
  // qui va où : boîte [unités] et bâtiments de chaque morceau
  const morceaux = [], pieces = [];
  for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) {
    const c1 = Math.min(map.cols, (cx + 1) * CASES), r1 = Math.min(map.rows, (cy + 1) * CASES);
    const bord = cx === 0 || cy === 0 || c1 === map.cols || r1 === map.rows || muret(cx * CASES, cy * CASES, c1, r1), boite = [cx * CASES * T, cy * CASES * T, c1 * T, r1 * T];
    const m = { cx, cy, ids: [], bord, zone: [cx * CASES, cy * CASES, c1, r1] };
    m.sol = { m, quoi: 'sol', bas: 0, boite, mesh: null, vu: 0 };
    m.bati = { m, quoi: 'bati', bas: SOUS_ECRAN, boite: bord ? boite.slice() : null, mesh: null, vu: 0 };
    morceaux.push(m); pieces.push(m.sol, m.bati);
  }
  for (const b of map.buildings) {
    const e = R.boite(b.id).map(v => v * T / SOUS), rang = (a, z, n) => Math.min(n - 1, Math.floor((a + z) / 2 / T / CASES));
    const m = morceaux[rang(e[1], e[3], ny) * nx + rang(e[0], e[2], nx)], q = m.bati.boite;
    m.ids.push(b.id);
    m.bati.boite = q ? [Math.min(q[0], e[0]), Math.min(q[1], e[1]), Math.max(q[2], e[2]), Math.max(q[3], e[3])] : e;
  }

  const decor = createCityProps(g, map, i => morceaux[i].sol.mesh !== null);

  // La boîte de p touche-t-elle l'écran centré en (x, y), agrandi de `marge` ?
  function visible(p, x, y, w, h, marge) {
    const b = p.boite, k = Math.SQRT1_2; if (!b) return false;
    const cx = (b[0] + b[2]) / 2 - x, cy = (b[1] + b[3]) / 2 - y, dx = (b[2] - b[0]) / 2, dy = (b[3] - b[1]) / 2, e = (dx + dy) * k;
    const travers = (cx - cy) * k, fond = (cx + cy) * k;   // axes de l'écran, au sol : vers la droite, vers le bas
    if (Math.abs(travers) > w / 2 + marge + e || fond > h + marge + p.bas + e || fond < -h - marge - e) return false;
    const demi = (w / 2 + h + 2 * marge + p.bas) * k;
    return Math.abs(cx) <= demi + dx && Math.abs(cy) <= demi + dy;
  }

  // réserve de sols : même carré, chacun sa texture
  const carre = new THREE.PlaneGeometry(CASES * T, CASES * T).rotateX(-Math.PI / 2).translate(CASES * T / 2, 0, CASES * T / 2), sols = [], libres = [];
  { const uv = carre.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }      // première ligne de pixels au nord
  function nouveauSol() {
    const tex = new THREE.DataTexture(new Uint8Array(tampon.pixels.buffer), TEXELS, TEXELS);
    tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(carre, new THREE.MeshLambertMaterial({ map: tex }));
    mesh.receiveShadow = true; mesh.name = 'sol'; sols.push(mesh);
    return mesh;
  }
  try { for (let i = 0; i < (view.quality === 'basse' ? MAX_BASSE : MAX_MORCEAUX); i++) { const m = nouveauSol(); m.material.map.needsUpdate = true; renderer.initTexture(m.material.map); libres.push(m); } }
  catch (e) { oterSols(); throw e; }                   // monde.js retire ce qui est dans la scène ; ces sols n'y sont pas
  function oterSols() { for (const m of sols) { m.material.map.dispose(); m.material.dispose(); } carre.dispose(); }
  function prendreSol() {                              // un libre, sinon le plus anciennement utile, sinon un de plus (très grand écran)
    if (!libres.length) {
      let vieux = null; for (const m of morceaux) if (m.sol.mesh && m.sol.vu < image && (!vieux || m.sol.vu < vieux.vu)) vieux = m.sol;
      if (vieux) liberer(vieux);
    }
    return libres.pop() || nouveauSol();
  }

  function* faireSol({ m: { cx, cy } }) {
    // 8 cases à la fois : la tranche reste courte même quand le navigateur doit recompiler la fonction de peinture
    for (let k = 0; k < CASES * 4; k++) { const r = k >> 2, c = (k & 3) * 8; peindreCases(tampon.pixels, tampon.sols, map, cx, cy, r, r + 1, c, c + 8); yield; }
    marquer(tampon.pixels, tampon.sols, map, cx, cy); yield;
    const mesh = prendreSol(), tex = mesh.material.map;
    tex.needsUpdate = true; renderer.initTexture(tex);   // envoi immédiat : le tampon sert ensuite au morceau suivant
    mesh.position.set(cx * CASES * T, 0, cy * CASES * T);
    return mesh;
  }
  function* faireBati({ m: { ids, bord, zone } }) {
    ecriture.vider();
    for (const id of ids) { R.preparer(id); yield; ecriture.ajouter(map, [id]); yield; }
    if (bord) { ecriture.ajouter(map, [BORD_CARTE], zone); yield; }
    const mesh = new THREE.Mesh(ecriture.geometrie(), materiauBati());
    mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'bati';
    return mesh;
  }

  let image = 0, tache = null, pos = null, portee = 0;
  const etat = { crees: 0, total: 0, msMax: 0, trancheMax: 0 };
  function manquant(x, y, w, h, marge) {               // la plus proche des pièces voulues et absentes
    let best = null, bd = Infinity;
    for (const p of pieces) {
      if (!visible(p, x, y, w, h, marge)) continue;
      p.vu = image;
      if (p.mesh) continue;
      const b = p.boite, d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function avancer(x, y, budget, max, marge = MARGE) {
    const [w, h] = view.visibleSize(), t0 = performance.now(); let faits = 0;
    image++;
    let voulu = manquant(x, y, w, h, marge);
    while (faits < max && (tache || voulu)) {
      if (!tache) tache = { p: voulu, it: voulu.quoi === 'sol' ? faireSol(voulu) : faireBati(voulu) };
      const t1 = performance.now(), { done, value } = tache.it.next();
      if (done) { tache.p.mesh = value; g.add(value); tache = null; faits++; etat.total++; voulu = manquant(x, y, w, h, marge); }
      const t2 = performance.now(); etat.trancheMax = Math.max(etat.trancheMax, t2 - t1);
      if (t2 - t0 >= budget) break;
    }
    etat.crees = faits;
    if (faits) {                                       // au-delà de MAX_MORCEAUX, les bâtis les plus anciennement utiles s'en vont
      const l = pieces.filter(p => p.mesh && p.quoi === 'bati').sort((a, b) => a.vu - b.vu);
      for (let i = 0; l.length - i > MAX_MORCEAUX && l[i].vu < image; i++) liberer(l[i]);
    }
    return performance.now() - t0;
  }
  function liberer(p) {
    g.remove(p.mesh);
    if (p.quoi === 'sol') libres.push(p.mesh); else p.mesh.geometry.dispose();
    p.mesh = null;
  }

  const trou = [0, 0], large = [1, 1];                          // ouverture du trou de chaque héros : seulement quand quelque chose le cache
  const percerPour = (n, x, y, z0, dt) => {
    trou[n] += ((devantHeros(map, x, y, z0) ? 1 : 0) - trou[n]) * (pos ? Math.min(1, dt * 9) : 1); large[n] += ((chezQui(map, x, y) ? 1.9 : 1) - large[n]) * Math.min(1, dt * 6); placerTrou(x, y, z0, trou[n] < .03 ? Infinity : view.camera.zoom / (trou[n] * large[n]), n);   // dans une maison, il voit toute sa pièce par-dessus celle d'en face
  };
  const api = {
    lumieres,                                        // ambiance du jour et de la nuit (mode roguelite : lights.js, regler)
    // autre : le héros 2 (coop) ; la ville se construit alors autour du milieu des deux.
    update(x, y, z0 = 0, ennemis = AUCUN, dt = 1 / 60, voitures = map.cars, autre = null) {
      const [w, h] = view.visibleSize(), pt = Math.ceil(Math.hypot(w / 2, h) / 100) * 100;   // ombres jusqu'aux coins de l'écran
      if (pt !== portee) lumieres.setPortee(portee = pt);
      percerPour(0, x, y, z0, dt); chezHeros = chezQui(map, x, y); chezAutre = autre && chezQui(map, autre.x, autre.y);
      if (autre) { percerPour(1, autre.x, autre.y, autre.z0 || 0, dt); x = (x + autre.x) / 2; y = (y + autre.y) / 2; } else if (trou[1]) { trou[1] = 0; placerTrou(0, 0, 0, Infinity, 1); }
      lumieres.follow(x, y); suivreCaches(ennemis, x, y, cache, view.camera.zoom, dt);
      const debut = !pos, saut = debut || Math.hypot(x - pos[0], y - pos[1]) > SAUT;
      pos = [x, y];
      if (saut) avancer(x, y, Infinity, Infinity, debut ? MARGE : 0); else etat.msMax = Math.max(etat.msMax, avancer(x, y, BUDGET_MS, MAX_PAR_IMAGE));
      decor.update(x, y, w, h, voitures, etat.total);
    },
    // sols, batis : pièces en mémoire ; manque : pièces à l'écran pas encore prêtes ; crees : finies à la dernière image ;
    // total : depuis le début ; msMax, trancheMax : durée maximale par image (hors premier chargement) et par tranche
    stats() {
      const [w, h] = view.visibleSize(), s = { sols: 0, batis: 0, manque: 0, triangles: 0, ...etat };
      for (const p of pieces) {
        if (p.mesh) { s[p.quoi + 's']++; s.triangles += p.mesh.geometry.index.count / 3; }
        else if (visible(p, ...pos, w, h, 0)) s.manque++;
      }
      return s;
    },
    morceaux, decor,
    dispose() {
      tache = null; decor.dispose();
      for (const p of pieces) if (p.mesh) liberer(p);
      oterSols(); noms.geometry.dispose(); noms.material.alphaMap.dispose(); noms.material.dispose();
      lumieres.dispose(); fermerTrou(); scene.remove(g);
    },
  };
  try { api.update(...map.start); } catch (e) { api.dispose(); throw e; }
  return api;
}
