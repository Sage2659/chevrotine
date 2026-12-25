// Les maisons rasées (mode roguelite) : ce qui cache la rue près du héros s'efface en fondu ; il reste le bas des murs et une dalle sombre,
// comme pour la maison voisine quand il est à l'intérieur (interieurs.js).
//   createRase(scene) → { sync(state, dt), rases (immeubles fermés effacés, par numéro), fermer() } ; à appeler avant conteneurs.js, interieurs.js et downtown.js
// Trois sortes de bâtiments : les immeubles fermés (map.buildings), effacés ici par leur matière (occlusion.js : userData.bati, userData.attache) ;
// les maisons où l'on entre (b.rase, lu par interieurs.js) ; l'hôpital ou le grand magasin (map.rase, lu par downtown.js et stripmall.js).
// Une maison s'efface si elle cache ENTRE cases de rue à moins de PORTEE cases de lui, et revient GARDE secondes après n'en cacher presque plus.
// Celle qu'il longe côté caméra ne s'efface jamais : c'est lui qui est devant.
import * as THREE from 'three';
import { BORD_CARTE, PAS, SOUS, caches, relief } from './buildingMesh.js';
import { zoneEn } from '../sim/zones.js';
import { centre } from '../sim/coop.js';
import { AUTRE, MAX_RASES, PLAN_N, uRase } from './occlusion.js';

export const PORTEE = 9;
const ENTRE = 9, RESTE = 4, GARDE = .8, FONDU = .3, CADENCE = .12;   // cases ; s
const PIED = 10, MONTEE = Math.SQRT2 * Math.tan(Math.PI / 6);       // hauteur du mur qui reste ; pente du rayon vers la caméra
const GRAND = 'grand', DALLE = '#26241f', TRANCHE = '#8f8878';

// Ce qui cache la rue autour de (x, y) → Map(clé → nombre de cases) ; clé : numéro d'immeuble, maison (objet) ou GRAND.
export function cachent(map, x, y, portee = PORTEE) {
  if (map.zones && zoneEn(map, x, y)) return new Map();   // dans un étage, une cave : il n’y a pas de rue à découvrir
  const T = map.tile, { larg, haut, own, h } = relief(map), P = plan(map), c0 = Math.floor(x / T), r0 = Math.floor(y / T), ici = P.maison[r0 * map.cols + c0], nb = new Map(), vus = [];
  for (let r = Math.max(0, r0 - portee); r <= Math.min(map.rows - 1, r0 + portee); r++) for (let c = Math.max(0, c0 - portee); c <= Math.min(map.cols - 1, c0 + portee); c++) {
    const k = r * map.cols + c, t = map.grid[k]; if (Math.hypot(c - c0, r - r0) > portee || t === 0 || t === 1 || t === 6 || t === 21 || (P.maison[k] && P.maison[k] !== ici)) continue;
    vus.length = 0;
    for (let d = 6; d < P.loin; d += PAS) {
      const X = (c + .5) * T + d, Y = (r + .5) * T + d, z = PIED + d * MONTEE, a = Math.floor(X / PAS), b = Math.floor(Y / PAS); if (a >= larg || b >= haut) break;
      const i = b * larg + a; if (own[i] && own[i] !== BORD_CARTE && h[i] * 4 > z && !vus.includes(own[i])) vus.push(own[i]);
      const m = P.maison[Math.floor(Y / T) * map.cols + Math.floor(X / T)]; if (m && m !== ici && P.liste[m - 1].h > z && !vus.includes(P.liste[m - 1].cle)) vus.push(P.liste[m - 1].cle);
    }
    for (const v of vus) nb.set(v, (nb.get(v) || 0) + 1);
  }
  return nb;
}

// Par carte : la maison ouverte de chaque case, la boîte de chaque bâtiment [cases], les toits où l'on monte.
const plans = new WeakMap();
function plan(map) {
  let P = plans.get(map); if (P) return P;
  const maison = new Uint16Array(map.cols * map.rows), liste = [], poser = (cle, rect, h) => { liste.push({ cle, rect, h }); for (let r = rect[1]; r < rect[3]; r++) for (let c = rect[0]; c < rect[2]; c++) maison[r * map.cols + c] = liste.length; };
  if (map.magasin) poser(GRAND, map.magasin, map.hautMagasin || 122);
  for (const b of map.interieurs || []) if (!b.etage) poser(b, b.rect, (b.haut || 1) * 100 + 30);   // un étage est à part, plus bas dans la grille
  const { own, larg } = relief(map), boites = new Map(), toits = new Map();
  for (let i = 0; i < own.length; i++) { const id = own[i]; if (!id || id === BORD_CARTE) continue; const c = i % larg / SOUS, r = Math.floor(i / larg) / SOUS, q = boites.get(id); if (!q) boites.set(id, [c, r, c + .25, r + .25]); else { q[0] = Math.min(q[0], c); q[2] = Math.max(q[2], c + .25); q[3] = r + .25; } }
  for (const t of map.toits || []) for (const [a, b, d, e] of t.rects || [t.rect]) toits.set(own[Math.floor((b + e) / 2 * SOUS) * larg + Math.floor((a + d) / 2 * SOUS)], t);   // triple-deckers, boutiques du strip mall
  P = { maison, liste, boites, toits, loin: Math.min(480, 40 + Math.max(0, ...liste.map(q => q.h), map.buildings.length ? 300 : 0) / MONTEE) };
  plans.set(map, P); return P;
}

// Le héros est-il du côté de la caméra, contre la façade sud ou est ?
export const deFace = ([c0, r0, c1, r1], c, r) => (r >= r1 && c >= c0) || (c >= c1 && r >= r0);

export function createRase(scene) {
  const etats = new Map(), places = new Array(MAX_RASES).fill(null), rases = new Set();   // etats : clé → { k (0 debout … 1 rasé), voulu, t } ; places : rang de chacun dans le shader
  const dalles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(.5, .5, .5), new THREE.MeshLambertMaterial(), 4096); dalles.name = 'rase:dalles'; dalles.count = 0; dalles.visible = false; dalles.frustumCulled = false; scene.add(dalles);
  dalles.setColorAt(0, new THREE.Color());
  const _m = new THREE.Matrix4(), _c = new THREE.Color(); let map = null, attente = 0;

  // Quelqu'un ou quelque chose sur ce toit : l'immeuble reste debout, sinon ils flotteraient.
  const occupe = (state, t) => map.perche || (state.joueurs || [state.player]).some(p => p.toit === t.id) || state.enemies.some(e => !e.dead && e.toit === t.id) || (map.elements || []).some(e => !e.fini && (e.toit === t.id || (e.toits && e.toits.some(q => q === t.id || q.id === t.id))));

  function fermer() {
    for (const cle of etats.keys()) if (cle.rect) cle.rase = false;
    if (map) { map.rase = false; for (const t of map.toits || []) t.masse = false; }
    etats.clear(); places.fill(null); rases.clear(); caches.clear(); uRase.uNbRases.value = 0; uRase.uRases.value.fill(0); dalles.count = 0; dalles.visible = false; map = null; attente = 0;
  }

  // Le plan des bâtiments autour du héros, pour le shader : rang + 1 de celui qui s'efface, AUTRE pour les autres, 0 dehors ; et les dalles.
  function dessiner(x, y) {
    const { larg, haut, own } = relief(map), D = uRase.uPlan.value.image.data, a = Math.floor(x / PAS) - PLAN_N / 2, b = Math.floor(y / PAS) - PLAN_N / 2, rang = new Map(); places.forEach((id, i) => { if (id) rang.set(id, i + 1); });
    uRase.uCoin.value.set(a * PAS, b * PAS); let n = 0;
    const id = (c, r) => (c < 0 || r < 0 || c >= larg || r >= haut ? 0 : own[r * larg + c]);
    for (let r = 0; r < PLAN_N; r++) for (let c = 0; c < PLAN_N; c++) { const v = id(a + c, b + r); D[r * PLAN_N + c] = v ? rang.get(v) || AUTRE : 0; }
    uRase.uPlan.value.needsUpdate = true;
    const bande = (c, r, l, bord) => { if (n >= dalles.instanceMatrix.count) return; dalles.setMatrixAt(n, _m.makeScale(l * PAS, bord ? PIED + .4 : PIED - 1, PAS).setPosition(c * PAS, 0, r * PAS)); dalles.setColorAt(n++, _c.set(bord ? TRANCHE : DALLE)); };
    for (const v of rang.keys()) {
      const [c0, r0, c1, r1] = plan(map).boites.get(v).map(q => Math.round(q * SOUS));
      for (let r = r0; r < r1; r++) for (let c = c0, d = c0, avant = -1; c <= c1; c++) {   // par rangées : le mur tranché, clair ; le reste, sombre
        const q = c < c1 && id(c, r) === v ? (id(c - 1, r) !== v || id(c + 1, r) !== v || id(c, r - 1) !== v || id(c, r + 1) !== v ? 1 : 0) : -1; if (q === avant) continue;
        if (avant >= 0) bande(d, r, c - d, avant); avant = q; d = c;
      }
    }
    dalles.count = n; dalles.visible = n > 0; dalles.instanceMatrix.needsUpdate = dalles.instanceColor.needsUpdate = true;
  }

  // Les maisons où l'on entre qui sont entre le héros et la caméra.
  function masquantes(P, x, y, z0, f) {
    const T = map.tile, ici = P.maison[Math.floor(y / T) * map.cols + Math.floor(x / T)];
    for (const e of [0, -12, 12]) for (let d = 8; d < 250; d += 12) {
      const c = Math.floor((x + e + d) / T), r = Math.floor((y - e + d) / T), m = c < map.cols && r < map.rows && P.maison[r * map.cols + c], q = m && P.liste[m - 1];
      if (m && m !== ici && q.cle !== GRAND && q.h > z0 + 24 + d * MONTEE) f(q.cle);
    }
  }
  function regarder(state) {
    const P = plan(map), boite = cle => (cle === GRAND ? map.magasin : cle.rect || P.boites.get(cle)); for (const e of etats.values()) e.voulu = false;
    for (const p of state.joueurs || [state.player]) {                 // à deux : ce qui cache l'un ou l'autre
    const c = p.x / map.tile, r = p.y / map.tile, nb = p.toit ? new Map() : cachent(map, p.x, p.y);
    if (!p.toit && !(map.zones && zoneEn(map, p.x, p.y))) masquantes(P, p.x, p.y, p.z0 || 0, cle => nb.set(cle, ENTRE));   // une maison devant lui s'efface toujours : un trou dans son toit montrerait ce qu'elle contient
    for (const [cle, n] of nb) {
      const e = etats.get(cle), t = P.toits.get(cle);
      if (n < (e ? RESTE : ENTRE) || deFace(boite(cle), c, r) || (t && occupe(state, t))) continue;
      if (e) { e.voulu = true; e.t = GARDE; } else etats.set(cle, { k: 0, voulu: true, t: GARDE });
    } }
    // on ne laisse personne en l'air ; sur un toit, il voit déjà par-dessus : tout revient
    for (const [cle, e] of etats) { const t = P.toits.get(cle); if ((state.joueurs || [state.player]).every(p => p.toit) || (t && occupe(state, t))) e.t = 0; }
  }

  return {
    rases, fermer,
    sync(state, dt) {
      if (!state.rogue || !state.map.buildings) { if (map) fermer(); return; }
      if (state.map !== map) { fermer(); map = state.map; }
      if ((attente -= dt) <= 0 || !dt) { attente = CADENCE; regarder(state); }
      let change = false; const U = uRase.uRases.value, P = plan(map); let dernier = 0;
      for (const [cle, e] of etats) {
        if (!e.voulu) e.t -= dt; const but = e.voulu || e.t > 0 ? 1 : 0, ferme = typeof cle === 'number';
        e.k = dt ? Math.max(0, Math.min(1, e.k + (but ? dt : -dt) / FONDU)) : but;
        if (cle === GRAND) map.rase = !!but; else if (!ferme) cle.rase = !!but;
        else {
          let i = places.indexOf(cle); if (i < 0 && but) { i = places.indexOf(null); if (i < 0) { etats.delete(cle); continue; } places[i] = cle; rases.add(cle); caches.add(cle); change = true; }
          if (i >= 0) { U[i] = e.k; if (e.k > 0 || but) dernier = Math.max(dernier, i + 1); else { places[i] = null; rases.delete(cle); caches.delete(cle); change = true; } }
          const t = P.toits.get(cle); if (t) t.masse = e.k > 0;
        }
        if (!but && !e.k) etats.delete(cle);
      }
      if (map.rase) caches.add(GRAND); else caches.delete(GRAND);
      uRase.uNbRases.value = dernier; if (change) { const o = centre(state); dessiner(o.x, o.y); }
    },
  };
}
