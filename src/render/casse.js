// Ce qui casse (sim/casse.js) vu par le joueur : l'objet disparaît de son lot, ses morceaux volent (debris.js) ; brèches et portes fermées.
//   createCasse(scene, { interieurs, chaos, groupes (noms des décors de carte), decor () → cityProps }) → { preparer(state), sync(state, dt), debris }
// Lit state.casse.journal : à lui seul, il redonne tout ce qui manque.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../sim/city.js';
import { createDebris, eclat } from './debris.js';
import { alea, effacerCase, semer, detruire } from './decor.js';

const GRAVATS = ['#8a8373', '#6f6a60', '#9a9384', '#5b4a3a'], VERRE = ['#7f959b', '#a9bcc0', '#5f747a'], BATTANTS = ['#7a2f2a', '#3f5566', '#5b422b', '#4c5a4a'];
const CREUX = ['#2a2521', '#3b332b', '#6d543a'], LATTE = ['#8a6a45', '#6d5236', '#a07d52'], PLATRE = ['#b9b09c', '#a39a86', '#8d8574'];   // trou dans un mur : le vide, l'isolant, une latte ; ce qui en tombe
const MIETTES = { mur: 150, cloison: 70 }, TAS = { mur: 80, cloison: 36 }, MAX_MIETTES = 3200, MAX_CREUX = 90;   // murs : éclats qui volent, éclats du tas ; trous de plombs visibles en même temps
const EP = 9;                                         // épaisseur d'une façade (interieurs.js)
const COMBIEN = { decor: 16, meuble: 34, porte: 12, vitre: 16, haie: 26, palissade: 12, grillage: 8, sac: 14 };
export function createCasse(scene, { interieurs, chaos, groupes = [], decor = () => null }) {
  const debris = createDebris(scene), eclats = createDebris(scene, { nom: 'eclats', max: MAX_MIETTES, forme: eclat(), ombre: false }); let g = null, journal = null, lus = 0, portes = new Map(), faces = new Map(), creux = [];
  function vider() { if (g) detruire(scene, g); g = null; journal = null; lus = 0; portes = new Map(); faces = new Map(); creux = []; debris.reset(); eclats.reset(); }
  const h = Math.random, entre = (a, b) => a + h() * (b - a), unDe = l => l[Math.floor(h() * l.length)];

  // ---------- murs : friables, en éclats fins ----------
  // Éclats tirés de ces boîtes, de leurs couleurs : plaques de parement, miettes, lattes de l'ossature.
  function miettes(B, n) {
    const V = B.map(q => Math.sqrt(q[3] * q[4] * q[5])), S = V.reduce((a, b) => a + b, 0), out = []; if (!S) return out;
    for (let i = 0; i < n; i++) {
      let t = h() * S, j = 0; while (j < B.length - 1 && (t -= V[j]) > 0) j++; const [x, y, z, w, k, d, c] = B[j], q = h(), s = q < .24 ? [entre(5, 11), entre(1, 1.8), entre(3, 6)] : q < .36 ? [entre(9, 20), 1.5, 1.7] : [entre(1.6, 4.4), entre(1.2, 3.2), entre(1.6, 4)];
      if (h() < .5) [s[0], s[2]] = [s[2], s[0]]; out.push([x + h() * w - s[0] / 2, y + h() * Math.min(k, 100), z + h() * d - s[2] / 2, ...s, q >= .24 && q < .36 ? unDe(LATTE) : h() < .55 ? c : unDe(PLATRE)]);
    }
    return out;
  }
  // Un tas de gravats fins, plus haut au milieu, et la poussière autour.
  function tas(x, z, n, large, c, r) {
    for (let i = 0; i < n; i++) {
      const a = alea(i, c, r) * 6.28, d = alea(i, r, c) ** .7 * large, haut = Math.max(0, 1 - d / large), fin = alea(i, 3, c), l = i % 9 === 0, s = l ? 9 + fin * 9 : 1.6 + fin * 4.2, p = l ? 1.6 : s * (.5 + alea(i, 4, r) * .5);
      eclats.poser([x + Math.cos(a) * d - s / 2, .5 + haut * 6 * alea(i, 5, c), z + Math.sin(a) * d - p / 2, s, l ? 1.4 : 1 + haut * 2.6 * alea(i, 6, r) + fin, p, l ? LATTE[i % 3] : i % 4 ? PLATRE[i % 3] : GRAVATS[i % 3]], alea(i, 7) * 3);
    }
    for (let i = 0; i < 9; i++) { const a = alea(i, c, 21) * 6.28, d = alea(i, r, 22) * large, s = 9 + alea(i, 23) * 14; eclats.poser([x + Math.cos(a) * d - s / 2, .25 + i * .03, z + Math.sin(a) * d - s / 2, s, .5, s * .7, ['#6b6458', '#5c564b'][i % 2]], alea(i, 24) * 3); }
  }
  // Ce qui tient à une façade (trous, bords déchirés) : vu avec elle, dehors (la maison fermée) ou dedans (ouverte).
  function face(b, dedans) { let f = faces.get(b); if (!f) { f = [new THREE.Group(), new THREE.Group()]; g.add(...f); faces.set(b, f); } return f[dedans ? 1 : 0]; }
  function tenir(b, dedans, k, B) { const o = semer(face(b, dedans), B, { ombre: false }); creux.push({ o, k }); if (creux.length > MAX_CREUX) lacher(creux[0]); }
  function lacher(q) { q.o.removeFromParent(); q.o.geometry.dispose(); q.o.material.dispose(); q.o.dispose(); creux.splice(creux.indexOf(q), 1); }
  // Des plombs dans un mur : un trou déchiqueté par point d'arrivée, des éclats qui reviennent vers le tireur, un peu de gravats au pied.
  function entailler(e, map, vif) {
    const c = e.k % map.cols, r = Math.floor(e.k / map.cols), couleur = interieurs.couleur(e) || PLATRE[0]; let trou = 0;
    for (const [px, py] of e.points) {
      const dx = px - e.x, dy = py - e.y, enX = Math.abs(dx) > Math.abs(dy), s = Math.sign(enX ? dx : dy), u = Math.max(4, Math.min(T - 4, (enX ? py - r * T : px - c * T))), y = e.bas ? entre(8, 28) : entre(24, 66);
      if (vif) eclats.jeter(miettes([enX ? [px - 1, y - 5, py - 4, 2, 10, 8, couleur] : [px - 4, y - 5, py - 1, 8, 10, 2, couleur]], 5), { x: e.x, y: e.y, ux: -e.ux, uy: -e.uy, force: .8, max: 5 });
      if (e.sorte === 'mur' && s > 0 && trou++ < 6) {   // seules les faces sud et est se voient
        const [c0, r0, c1, r1] = e.b.rect, cc = c + (enX ? s : 0), rr = r + (enX ? 0 : s), dedans = cc >= c0 && cc < c1 && rr >= r0 && rr < r1, B = [];
        for (let i = 0; i < 6; i++) { const l = entre(3, 9) * (i ? .7 : 1), k = entre(3, 8), a = u + (i ? entre(-6, 6) : 0) - l / 2, z = y + (i ? entre(-6, 6) : 0) - k / 2, p = .5 + i * .09, F = (enX ? c + 1 : r + 1) * T + (dedans ? 0 : 1); B.push(enX ? [F, z, r * T + a, p, k, l, CREUX[i % 5 === 4 ? 2 : i % 2]] : [c * T + a, z, F, l, k, p, CREUX[i % 5 === 4 ? 2 : i % 2]]); }
        tenir(e.b, dedans, e.k, B);
      }
    }
    const m = Math.hypot(e.ux, e.uy) || 1; tas(e.x - e.ux / m * T * .62, e.y - e.uy / m * T * .62, Math.min(16, 3 + e.n * 2), 17, c + e.n, r + Math.floor(e.t * 60) % 97);
  }
  // Les bords d'une brèche ne sont pas droits : des dents de mur sur les cases voisines encore debout, et en haut.
  function dechirer(e, map, couleur) {
    const c = e.k % map.cols, r = Math.floor(e.k / map.cols), [c0, r0, c1, r1] = e.b.rect, sud = r === r1 - 1, est = c === c1 - 1; if (!sud && !est) return;
    const P = (a, y, l, k, col) => (sud ? [c * T + a, y, (r + 1) * T - EP, l, k, EP, col] : [(c + 1) * T - EP, y, r * T + a, EP, k, l, col]), mur = k => map.grid[k] === 19, HH = e.b.type === 'mobilhome' ? 88 : 100;
    for (const cote of [-1, 1]) { const k = e.k + (sud ? cote : cote * map.cols); if (!mur(k)) continue; const B = []; for (let y = 0; y < HH - 2; y += 7) { const l = 1 + alea(y, e.k, cote + 2) ** 2 * 12; B.push(P(cote < 0 ? 0 : T - l, y, l, 7, alea(y, e.k, 9) < .3 ? PLATRE[1] : couleur)); } tenir(e.b, false, k, B); }
    const B = []; for (let a = 0; a < T; a += 6) { const l = 2 + alea(a, e.k, 31) ** 2 * 16; B.push(P(a, HH - l, 6, l, alea(a, e.k, 32) < .3 ? PLATRE[1] : couleur)); } tenir(e.b, false, -1, B);
  }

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
    if (e.quoi === 'eclat') { entailler(e, map, vif); return; }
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
    if ((e.quoi === 'vitre' || e.quoi === 'mur') && e.b) e.b.percee = true;   // on voit chez eux : interieurs.js éclaire la pièce
    if (e.quoi === 'vitre') B = Array.from({ length: 14 }, (_, i) => [c * T + 6 + alea(i, c, r) * 34, 36 + alea(i, r, c) * 36, r * T + 6 + alea(c, i, r) * 34, 4 + alea(i, 1) * 8, .8, 3 + alea(i, 2) * 7, VERRE[i % 3]]);
    if (e.quoi === 'garage') { debris.poser([c * T, .2, r * T, T, .9, T, '#4a453d']); return; }   // la porte qui remonte est dessinée par elements/suburbs.js
    if (e.quoi === 'mur' || e.quoi === 'cloison') {   // le sol de la brèche, ses bords, ses gravats
      for (const q of creux.filter(q => q.k === e.k)) lacher(q);
      const gros = B.reduce((a, q) => (!a || q[3] * q[4] * q[5] > a[3] * a[4] * a[5] ? q : a), null); if (e.quoi === 'mur') dechirer(e, map, gros ? gros[6] : PLATRE[0]);
      if (vif) for (const [part, sens] of [[.65, 1], [.35, -.7]]) { const n = Math.round(MIETTES[e.quoi] * part); eclats.jeter(miettes(B, n), { x: e.x - e.ux * 14 * sens, y: e.y - e.uy * 14 * sens, ux: e.ux * sens, uy: e.uy * sens, force: e.force * 1.15, max: n }); }   // la plupart vers l'intérieur, le reste retombe devant
      debris.poser([c * T, .2, r * T, T, .9, T, '#4a453d']); tas((c + .5) * T, (r + .5) * T, TAS[e.quoi], T * .85, c, r); return;
    }
    if (vif) debris.jeter(B, { x: e.x - e.ux * 10, y: e.y - e.uy * 10, ux: e.ux, uy: e.uy, force: e.force, max: COMBIEN[e.quoi] || 14 });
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
      for (const [b, [dehors, dedans]] of faces) { dehors.visible = !b.masse && (b.ferme ?? 1) > .6; dedans.visible = !b.masse && (b.ferme ?? 1) < .4; }
      debris.sync(dt); eclats.sync(dt);
    },
    vider,
  };
}
