// Objets de la partie, en cubes : barils de l'arène, caisses et grenades lancées.
// sync(state) recopie l'état à chaque image, sans jamais le modifier : un lot instancié par sorte d'objet, réservé à la
// création, agrandi (doublé) seulement s'il est plein. Les clignotements suivent state.time.
import * as THREE from 'three';
import { voxelGroup, materiauVoxel, VOXEL_U } from './voxel.js';
import { geometrieBaril } from './arenaMesh.js';
import { groundAt } from '../sim/ragdoll.js';
import { MECHE_S } from '../sim/grenades.js';

const KAKI = '#4d5a2c', KAKI_FONCE = '#333d1c', ACIER = '#9aa0a6';
const BOIS = '#a8733c', BOIS_CLAIR = '#c08a4c', BOIS_FONCE = '#6e4a24', JAUNE = '#f2c230';

// Boîte en nombres de cubes : x et z = bords minimaux.
const c = (x, y, z, w, h, d, couleur) => ({ x, y, z, w, h, d, couleur });
const modele = boites => voxelGroup(boites.map(b => ({ x: b.x * VOXEL_U, y: b.y * VOXEL_U, z: b.z * VOXEL_U, w: b.w * VOXEL_U, h: b.h * VOXEL_U, d: b.d * VOXEL_U, couleur: b.couleur })), VOXEL_U);

const GEOMETRIES = {
  'baril': geometrieBaril,
  // port : bouteille de propane blanche, bandeau rouge, robinet sous sa collerette
  'propane': () => modele([c(-4, 0, -4, 8, 1, 8, ACIER), c(-5, 1, -4, 10, 9, 8, '#e6e2d6'), c(-4, 1, -5, 8, 9, 10, '#e6e2d6'), c(-5, 5, -4, 10, 2, 8, '#d2352b'), c(-4, 5, -5, 8, 2, 10, '#d2352b'), c(-4, 10, -3, 8, 1, 6, '#cfcabb'), c(-1, 11, -1, 2, 2, 2, ACIER), c(-3, 11, -3, 6, 3, 1, '#cfcabb'), c(-3, 11, 2, 6, 3, 1, '#cfcabb')]),
  'caisse': () => {
    const b = [c(-6, 0, -6, 12, 10, 12, BOIS_CLAIR), c(-6, 3, -6, 12, 1, 12, BOIS_FONCE), c(-6, 6, -6, 12, 1, 12, BOIS_FONCE), c(-5, 9, -5, 10, 1, 10, BOIS)];
    for (const x of [-6, 4]) for (const z of [-6, 4]) b.push(c(x, 0, z, 2, 10, 2, BOIS_FONCE));
    b.push(c(-6, 9, -6, 12, 1, 2, BOIS_FONCE), c(-6, 9, 4, 12, 1, 2, BOIS_FONCE), c(-6, 9, -6, 2, 1, 12, BOIS_FONCE), c(4, 9, -6, 2, 1, 12, BOIS_FONCE));
    b.push(c(-1, 9, -3, 2, 1, 6, JAUNE), c(-3, 9, -1, 6, 1, 2, JAUNE));   // repère vu de dessus
    b.push(c(-2, 4, 5, 4, 2, 1, JAUNE), c(5, 4, -2, 1, 2, 4, JAUNE));
    return modele(b);
  },
  // grenade quadrillée, cuillère et goupille : un peu plus grosse que nature, pour être vue de loin
  'grenade': () => modele([c(-3, 0, -3, 6, 7, 6, KAKI), c(-3, 2, -3, 6, 1, 6, KAKI_FONCE), c(-3, 4, -3, 6, 1, 6, KAKI_FONCE),
    c(-1, 0, -3, 1, 7, 6, KAKI_FONCE), c(-1, 7, -1, 3, 2, 3, ACIER), c(2, 4, -1, 1, 5, 2, ACIER), c(-2, 8, 0, 1, 2, 1, ACIER)]),
  // ce qui se lance d'autre (sim/elements.js : SPECIALS)
  'molotov': () => modele([c(-2, 0, -2, 4, 7, 4, '#7a4f2a'), c(-1, 7, -1, 2, 3, 2, '#7a4f2a'), c(-1, 10, -1, 2, 2, 2, '#e2dac8'), c(-1, 12, -1, 2, 3, 2, '#ff9a3a'), c(0, 14, 0, 1, 2, 1, '#ffe08a')]),
  'fumigene': () => modele([c(-2, 0, -2, 4, 8, 4, ACIER), c(-2, 2, -2, 4, 2, 4, '#22384f'), c(-1, 8, -1, 2, 1, 2, KAKI)]),
  'fusee': () => modele([c(-1, 0, -1, 2, 9, 2, '#d2352b'), c(-1, 9, -1, 2, 2, 2, '#ffb08a'), c(0, 11, 0, 1, 2, 1, '#ffe8d8')]),
  'filet': () => modele([c(-5, 0, -5, 10, 3, 10, '#3f7a6a'), c(-3, 3, -3, 7, 3, 6, '#4f8a78'), c(-5, 1, 4, 2, 2, 2, '#e0661e'), c(4, 1, -4, 2, 2, 2, '#e0661e')]),
  'ballon': () => modele([c(-3, 1, -4, 6, 6, 8, '#d8742a'), c(-4, 1, -3, 8, 6, 6, '#d8742a'), c(-3, 0, -3, 6, 8, 6, '#d8742a'), c(-4, 3, -4, 8, 1, 8, '#3a2014')]),
};
const CAPACITE = { baril: 32, propane: 16, caisse: 8, grenade: 8, molotov: 2, fumigene: 2, fusee: 2, filet: 2, ballon: 2 };

export function createProps(scene) {
  const lots = {}, _m = new THREE.Matrix4(), _blanc = new THREE.Color(1, 1, 1), _chaud = new THREE.Color(4, 4, 4);
  let temps = 0;

  function maillage(L, capacite) {
    const m = new THREE.InstancedMesh(L.geometrie, L.materiau, capacite);
    m.name = 'objets:' + L.nom; m.frustumCulled = false; m.count = 0;
    m.castShadow = m.receiveShadow = true;
    // toujours une couleur par exemplaire : même programme que les murs, rien à compiler en cours de partie
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacite * 3).fill(1), 3);
    scene.add(m);
    return m;
  }
  for (const nom of Object.keys(GEOMETRIES)) {
    const L = lots[nom] = { nom, geometrie: GEOMETRIES[nom](), materiau: materiauVoxel(), n: 0, m: null };
    L.m = maillage(L, CAPACITE[nom]);
  }

  // Ajoute un exemplaire ; l'avant du modèle (+Z) regarde vers `ang` (angle du jeu).
  function poser(nom, x, h, y, ang, couleur = _blanc) {
    const L = lots[nom];
    if (L.n === L.m.instanceMatrix.count) {          // plein : lot deux fois plus grand, contenu gardé
      const vieux = L.m;
      L.m = maillage(L, vieux.instanceMatrix.count * 2);
      L.m.instanceMatrix.array.set(vieux.instanceMatrix.array); L.m.instanceColor.array.set(vieux.instanceColor.array);
      scene.remove(vieux); vieux.dispose();
    }
    _m.makeRotationY(Math.PI / 2 - ang);
    _m.setPosition(x, h, y);
    L.m.setMatrixAt(L.n, _m); L.m.setColorAt(L.n++, couleur);
  }
  const bat = f => Math.sin(temps * f) > 0;

  return {
    sync(state) {
      temps = state.time;
      for (const nom in lots) lots[nom].n = 0;
      for (const b of state.barrels) if (!b.exploded) poser(b.c ? 'propane' : 'baril', b.x, 0, b.y, Math.PI / 2, b.fuse >= 0 && bat(60) ? _chaud : _blanc);
      for (const p of state.pickups) {
        if (p.life < 4 && !bat(18)) continue;        // clignote avant de disparaître
        poser('caisse', p.x, groundAt(state, p.x, p.y) + 3 + Math.sin(temps * 4 + p.x) * 2, p.y, Math.PI / 2);
      }
      // en vol, elle tourne ; au sol, elle clignote de plus en plus vite
      for (const g of state.grenades || []) {
        const reste = MECHE_S - g.t, chaud = g.posee && reste < .9 && bat(reste < .4 ? 50 : 24);
        poser(g.special || 'grenade', g.x, (g.posee ? groundAt(state, g.x, g.y) : 0) + g.z, g.y, g.posee ? 0 : g.t * 14, chaud ? _chaud : _blanc);
      }
      for (const nom in lots) {
        const L = lots[nom]; L.m.count = L.n;
        if (L.n) { L.m.instanceMatrix.needsUpdate = true; L.m.instanceColor.needsUpdate = true; }
      }
    },
    reset() { for (const nom in lots) lots[nom].n = lots[nom].m.count = 0; },
    // Nombre d'exemplaires affichés par sorte.
    counts() {
      const out = {};
      for (const nom in lots) out[nom] = lots[nom].m.count;
      return out;
    },
  };
}
