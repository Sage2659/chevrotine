// Ce qui casse (sim/casse.js) vu par le joueur : l'objet disparaît de son lot, ses morceaux volent (debris.js) ; brèches et portes fermées.
//   createCasse(scene, { interieurs, chaos, groupes (noms des décors de carte), decor () → cityProps }) → { preparer(state), sync(state, dt), debris }
// Lit state.casse.journal : à lui seul, il redonne tout ce qui manque.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { createDebris } from './debris.js';
import { alea, effacerCase, semer, detruire } from './decor.js';

const GRAVATS = ['#8a8373', '#6f6a60', '#9a9384', '#5b4a3a'], VERRE = ['#7f959b', '#a9bcc0', '#5f747a'], BATTANTS = ['#7a2f2a', '#3f5566', '#5b422b', '#4c5a4a'];
const COMBIEN = { decor: 16, meuble: 34, porte: 12, vitre: 16, mur: 44, cloison: 24, haie: 26, palissade: 12, grillage: 8, sac: 14 };
export function createCasse(scene, { interieurs, chaos, groupes = [], decor = () => null }) {
  const debris = createDebris(scene); let g = null, journal = null, lus = 0, portes = new Map();
  function vider() { if (g) detruire(scene, g); g = null; journal = null; lus = 0; portes = new Map(); debris.reset(); }

  // Porte fermée : un battant sur ses gonds ; celui de devant suit son mur quand la maison s'ouvre (interieurs.js), et disparaît avec une maison réduite à une dalle.
  const DEHORS = T - 16, DEDANS = 2;
  function battant(k, map, b, ouverte) {
    const c = k % map.cols, r = Math.floor(k / map.cols), q = b.portes.find(p => p[0] === c && p[1] === r)[2], long = q === 'N' || q === 'S', o = new THREE.Group(), couleur = BATTANTS[Math.floor(alea(c, r, 9) * 4)], e = q === 'S' || q === 'E' ? DEHORS : T - 7;   // dans l'épaisseur du mur montré
    o.position.set(c * T + (long ? 1 : e), 0, r * T + (long ? e : 1)); const B = [[0, 1, 0, 46, 78, 5, couleur], [38, 38, -3, 4, 4, 11, '#b9a24a']];
    for (const [y, h] of [[8, 26], [42, 28]]) B.push([6, y, -.7, 34, h, 6.4, '#' + new THREE.Color(couleur).multiplyScalar(.75).getHexString()]);
    semer(o, long ? B : B.map(([x, y, z, w, h, d, k2]) => [z, y, x, d, h, w, k2])); g.add(o); portes.set(k, { o, b, long, devant: e === DEHORS, base: long ? o.position.z : o.position.x, a: ouverte ? (q === 'S' || q === 'W' ? 1 : -1) : 0, but: ouverte ? (q === 'S' || q === 'W' ? 1 : -1) : 0, vu: null, boites: B.map(([x, y, z, w, h, d, k2]) => long ? [o.position.x + x, y, o.position.z + z, w, h, d, k2] : [o.position.x + z, y, o.position.z + x, d, h, w, k2]) });
  }
  function traiter(e, map, vif) {
    const c = e.k % map.cols, r = Math.floor(e.k / map.cols); let B = [];
    if (e.quoi === 'ouverte') { const p = portes.get(e.k); if (p) { p.but = (p.long ? -e.uy : e.ux) >= 0 ? 1 : -1; if (!vif) p.a = p.but; } return; }
    if (e.quoi === 'fermee') { const p = portes.get(e.k); if (p) { p.but = 0; if (!vif) p.a = 0; } return; }
    if (e.quoi === 'porte') { const p = portes.get(e.k); if (p) { B = p.boites; g.remove(p.o); portes.delete(e.k); } }
    else if (e.quoi === 'decor') B = chaos.oter(e.i);
    else if (e.quoi === 'haie') {   // des feuilles et des brindilles ; brûlée (force .3, flammes.js) : de la cendre et des tiges noires
      const feu = e.force < .5, d = decor(); if (d) d.oter(e.x, e.y);
      for (let i = 0; i < (feu ? 9 : 26); i++) { const s = 4 + alea(i, c, r) * (feu ? 14 : 8), x = c * T + 4 + alea(i, 1, c + r) * 32, z = r * T + 4 + alea(i, 2, c - r) * 32, tige = i % 3 === 0;
        if (feu) debris.poser([x, .3 + i * .05, z, tige ? 12 + s : s, tige ? 2 : .9, tige ? 2 : s * .8, tige ? '#1a1613' : ['#2b2622', '#3a3430', '#211d1a'][i % 3]], alea(i, 3) * 3); else B.push([x, 6 + alea(i, 4, c) * 32, z, tige ? 10 + s : s, tige ? 2 : 3, tige ? 2 : s, tige ? '#5e4a2c' : ['#4f5a2c', '#6b6a30', '#7d6a2c'][i % 3]]); }
    }
    else if (['palissade', 'grillage', 'sac'].includes(e.quoi)) { for (const n of groupes) { const q = scene.getObjectByName(n); if (q) B.push(...effacerCase(q, c, r)); } }
    else B = interieurs.oter(e);
    if (e.quoi === 'vitre') B = Array.from({ length: 14 }, (_, i) => [c * T + 6 + alea(i, c, r) * 34, 36 + alea(i, r, c) * 36, r * T + 6 + alea(c, i, r) * 34, 4 + alea(i, 1) * 8, .8, 3 + alea(i, 2) * 7, VERRE[i % 3]]);
    if (e.quoi === 'garage') { debris.poser([c * T, .2, r * T, T, .9, T, '#4a453d']); return; }   // la porte qui remonte est dessinée par elements/suburbs.js
    if (vif) debris.jeter(B, { x: e.x - e.ux * 10, y: e.y - e.uy * 10, ux: e.ux, uy: e.uy, force: e.force, max: COMBIEN[e.quoi] || 14 });
    if (e.quoi === 'mur' || e.quoi === 'cloison') {   // le sol de la brèche, son tas de gravats
      debris.poser([c * T, .2, r * T, T, .9, T, '#4a453d']); const n = e.quoi === 'mur' ? 22 : 11;
      for (let i = 0; i < n; i++) { const s = 5 + alea(i, c, r) * 15, d = (alea(i, 5, c) - .5) * T * 1.5, f = (alea(i, 6, r) - .5) * T * 1.5; debris.poser([(c + .5) * T + d - s / 2, .4, (r + .5) * T + f - s / 2, s, 3 + (1 - Math.hypot(d, f) / T) * 9 * alea(i, 7), s * .8, GRAVATS[i % 4]], alea(i, 8) * 3); }
    }
  }
  return {
    debris,
    preparer(state) {
      vider(); const C = state.casse, { map } = state; if (!C) return; journal = C.journal;
      g = new THREE.Group(); g.name = 'casse'; scene.add(g);
      for (const c of state.conteneurs || []) if (c.sorte === 'porte') battant(c.k, map, map.portes.get(c.k).b, c.ouverte);
    },
    sync(state, dt) {
      const C = state.casse; if (!C || C.journal !== journal || !g) return;
      while (lus < journal.length) traiter(journal[lus++], state.map, dt > 0);
      for (const p of portes.values()) { p.o.visible = !p.b.masse; if (p.devant) p.o.position[p.long ? 'z' : 'x'] = p.base + (DEDANS - DEHORS) * (1 - (p.b.ferme ?? 1)); if (p.a !== p.but) p.a += Math.sign(p.but - p.a) * Math.min(Math.abs(p.but - p.a), dt * 7); if (p.a !== p.vu) { p.vu = p.a; const k = Math.sign(p.a) * (1 - (1 - Math.abs(p.a)) ** 2); p.o.rotation.y = k * 1.75 * (p.long ? 1 : -1); } }
      debris.sync(dt);
    },
    vider,
  };
}
