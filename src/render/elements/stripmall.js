// Strip mall : ce qu'on voit de ses douze éléments (sim/elements/stripmall.js).
import * as THREE from 'three';
import { TILE_VILLE as T } from '../../sim/city.js';
import { effacerCase } from '../decor.js';
import { ACIER, ACIER_2, BOIS, BOIS_2, CREME, JAUNE, NOIR, NOIR_2, ROUGE, figure } from './outils.js';

// Un chariot élévateur, fourches vers +X ; → la partie qui tremble.
export function elevateurDe(K, dans, teinte = '#d2a62b') {
  const c = K.pivot(0, 0, 0, dans); K.lot([[-6, 5, 0, 32, 15, 24, teinte], [-18, 6, 0, 10, 20, 26, NOIR_2], [-8, 20, 0, 13, 4, 15, NOIR], [-15, 24, 0, 4, 13, 15, NOIR], [3, 20, 0, 3, 13, 3, ACIER_2], [4, 31, 0, 3, 2, 11, NOIR], [14, 3, -7, 4, 62, 4, NOIR_2], [14, 3, 7, 4, 62, 4, NOIR_2], [16, 6, 0, 3, 24, 22, ACIER_2], [26, 4, -7, 22, 2.4, 4, ACIER], [26, 4, 7, 22, 2.4, 4, ACIER]], c);
  for (const x of [-19, 6]) for (const z of [-11, 11]) K.lot([[x, 20, z, 2.6, 38, 2.6, NOIR]], c); K.lot([[-6.5, 57, 0, 30, 2.6, 25, NOIR]], c); for (const [x, r] of [[8, 7], [-15, 6]]) for (const z of [-12, 12]) K.rond(r, 6, '#1b1b1d', x, r, z, c, true); return c;
}
const palettes = [[0, 0, 0, 44, 5, 42, BOIS_2], [-10, 5, -9, 22, 18, 20, '#b08a55'], [11, 5, -9, 18, 22, 20, '#9a7848'], [-9, 5, 11, 20, 24, 18, '#a88050'], [11, 5, 11, 20, 17, 18, '#b08a55'], [0, 27, 0, 40, 4, 38, BOIS_2], [-4, 31, -4, 28, 18, 26, '#9a7848'], [0, 14, 21, 43, 3, 1, JAUNE]];

export const stripmall = {
  micro(K, e) {
    K.lot([[0, 0, 0, 44, 32, 40, '#8a4a3a'], [0, 32, 0, 48, 3.4, 44, CREME], [-10, 35, -6, 16, 3, 12, NOIR_2], [8, 35, 4, 13, 2, 9, CREME], [-10, 38, -8, 2, 13, 2, ACIER], [-10, 50, -5, 4, 4, 8, NOIR]]); K.texte([['CUSTOMER SERVICE', 1]], '#22384f', CREME, 0, 18, 20.6, 40, 10); const l = K.lueur([[-3, 38, -4, 3, 2, 3, '#ffffff']]);
    return (state, dt, t) => l.material.color.set(!state.rogue.courant ? '#3a1512' : e.t > 0 ? (t % .4 < .2 ? '#ffd84a' : '#8a6a1a') : '#6dff7a');
  },
  pompe(K, e) {
    const a = Math.atan2(e.pente[1], e.pente[0]), jet = K.pivot(0, 0, 0); jet.rotation.y = K.cap(a); const r = e.citerne ? 34 : 13; K.lot([[r + 3, 15, 0, 6, 2.6, 2.6, '#5a4a1a'], [r + 7, 9, 0, 3, 7, 2.6, '#6a581f'], [r + 9, 1, 0, 3, 9, 2.6, '#5a4a1a'], [r, 14, 0, 1.4, 5, 5, '#0c0c0c']], jet); return () => { jet.visible = !!e.perce && !e.fini; };
  },
  chariots(K, e) {
    const B = []; for (let i = 0; i < 4; i++) { const x = 14 - i * 11; for (const z of [-11, 11]) B.push([x, 13, z, 26, 2, 1.6, ACIER], [x, 24, z, 28, 2, 1.6, ACIER], [x - 12, 13, z, 1.6, 12, 1.6, ACIER], [x + 12, 13, z, 1.6, 12, 1.6, ACIER], [x, 18, z, 26, 1.2, 1.2, ACIER_2], [x + 9, 0, z, 5, 5, 3, NOIR], [x - 9, 0, z, 5, 5, 3, NOIR]); B.push([x + 13, 13, 0, 1.6, 12, 22, ACIER_2], [x, 12, 0, 26, 1.4, 22, '#a9b0b5'], [x, 5, 0, 24, 2, 14, ACIER_2]); }
    B.push([-34, 26, 0, 4, 3, 25, ROUGE], [8, 14, 0, 12, 9, 14, '#8f7048']); K.lot(B); return (state, dt, t) => { K.g.rotation.y = K.cap(e.ang); K.g.position.y = e.roule || state.player.belier && state.player.belier.e === e ? Math.abs(Math.sin(t * 38)) * 1.2 : 0; };
  },
  // Les rayons viennent du décor : à la chute, leurs boîtes changent de lot et basculent d'un bloc.
  rayonnages(K, e) {
    const tombes = new Map();
    return state => e.files.forEach((f, i) => {
      if (!f.sens) return; let o = tombes.get(i); const [sx, sy] = f.sens;
      if (!o) {
        const decor = K.scene.getObjectByName(K.map.plan.lieux ? 'lieux' : 'stripmall'), B = decor ? f.cases.flatMap(([c, r]) => effacerCase(decor, c, r)) : [], [c, r] = f.cases[0], x = (c + .5 + sx * .36) * T, z = (r + .5 + sy * .36) * T; o = K.pivot(x, 0, z, K.monde);
        if (B.length) K.lot(B.map(([a, y, b, w, h, d, k]) => [a + w / 2 - x, y, b + d / 2 - z, w, h, d, k]), o); tombes.set(i, o);
      }
      const a = f.tombe * 1.36; if (sx) o.rotation.z = -sx * a; else o.rotation.x = sy * a; o.position.y = f.tombe * 6;
    });
  },
  chambreFroide(K, e) {
    const W = '#c9cfd0', G = '#9fa8ab', B = [[0, 0, -60, 236, 74, 22, W], [0, 0, 60, 236, 30, 22, W], [-108, 0, 0, 22, 74, 98, W], [0, .2, 0, 214, 1, 98, '#8fb0b8'], [0, 74, -60, 238, 4, 24, G], [-108, 74, 0, 24, 4, 100, G], [0, 30, 60, 238, 3, 24, G], [-50, 78, -58, 60, 20, 26, ACIER_2], [-50, 98, -58, 40, 3, 18, NOIR], [109, 0, -36, 20, 74, 28, W], [109, 0, 37, 20, 74, 26, W], [109, 74, 0, 22, 5, 100, G]];
    for (let x = -106; x < 118; x += 24) B.push([x, 2, 71.2, 1.6, 28, .8, G]); for (let i = 0; i < 5; i++) B.push([-70 + i * 34, 1, -40 + (i % 2) * 5, 22, 14 + (i * 7) % 18, 17, i % 2 ? '#d8e6ea' : '#a3754a']); B.push([0, 1, -46, 180, 3, 8, '#e6f2f5']);
    K.lot(B); K.texte([['WALK-IN FREEZER', 1]], '#22384f', '#ffffff', 0, 16, 71.8, 130, 17); const p = K.pivot(121, 0, 0); K.lot([[0, 3, 0, 5, 68, 46, '#dfe5e6'], [3, 32, -17, 3, 13, 4, NOIR], [3, 58, 0, 1, 4, 44, '#3f7f9a']], p); K.lot([[124, 24, -52, 6, 17, 13, ROUGE], [128, 30, -52, 3, 6, 6, CREME]]);
    const brume = K.halo(120, '#cfeaf2', .22); brume.position.y = 4; return (state, dt, t) => { p.position.z = -(1 - (e.battant || 0)) * 44; brume.visible = !!e.ferme; brume.material.opacity = .22 + .06 * Math.sin(t * 2); };
  },
  portique(K, e) {
    const l = e.l * T / 2, B = [], L = []; for (const s of [-1, -.34, .34, 1]) { B.push([s * (l - 6), 0, 0, 5, 58, 22, CREME], [s * (l - 6), 0, 0, 9, 4, 28, NOIR_2]); L.push([s * (l - 6), 54, 0, 6, 5, 18, '#ffffff']); } if (e.long === 'r') K.g.rotation.y = Math.PI / 2; K.lot(B); const f = K.lueur(L); return (state, dt, t) => f.material.color.set(e.coupe || !state.rogue.courant ? '#2a2a2a' : e.sonneT > 0 ? (t % .3 < .15 ? '#ff2a1e' : '#5a120c') : '#4fae5a');
  },
  machines(K, e) {
    K.adosser(15); const B = [], v = []; for (const x of [-11, 11]) { B.push([x, 0, 0, 21, 30, 17, '#dfe2e0'], [x, 30, 0, 21, 5, 17, '#b9c0c0'], [x, 7, 8.8, 14, 14, 1, NOIR]); } K.lot(B); for (const x of [-11, 11]) { const o = K.pivot(x, 14, 9.6); K.lot([[0, -5, 0, 10, 10, .8, '#5f8fa3'], [2, -3, .6, 5, 4, .6, '#d9e8ee'], [-3, 1, .6, 4, 3, .6, '#c9453a']], o); v.push(o); } const l = K.lueur([[-11, 31.5, 8.8, 4, 2, .8, '#ffffff'], [11, 31.5, 8.8, 4, 2, .8, '#ffffff']]), mousse = K.halo(40, '#eef6fa', .5, K.g, true); mousse.position.z = 22;
    return (state, dt, t) => { const on = e.t > 0; l.material.color.set(on ? '#6dff7a' : '#ff8a34'); for (const o of v) if (on) o.rotation.z += dt * 9; K.g.position.y = on ? Math.abs(Math.sin(t * 40)) : 0; mousse.visible = e.t !== undefined; };
  },
  jukebox(K, e) {
    K.adosser(15); K.lot([[0, 0, 0, 32, 40, 17, '#6b2a22'], [0, 40, 0, 26, 6, 16, '#7a322a'], [0, 46, 0, 18, 4, 15, '#8a3a30'], [0, 8, 8.8, 22, 14, 1, NOIR], [0, 26, 8.8, 20, 10, 1, CREME]]); const l = K.lueur([[-14, 4, 9, 3, 36, 1.4, '#ffffff'], [14, 4, 9, 3, 36, 1.4, '#ffffff'], [0, 41, 8.6, 20, 3, 1.4, '#ffffff']]), h = K.halo(110, '#ff7ad0', .4); h.position.z = 40; const c = new THREE.Color();
    return (state, dt, t) => { const on = e.t > 0; if (on) c.setHSL(t * .35 % 1, .9, .6); else c.set('#7a3a1a'); l.material.color.copy(c); h.visible = on; if (on) { h.material.color.copy(c); h.material.opacity = .22 + .2 * Math.abs(Math.sin(t * 6)); } };
  },
  elevateur(K, e) {
    K.g.rotation.y = e.enX ? 0 : -Math.PI / 2; const c = elevateurDe(K, K.g), p = K.pivot(T, 0, 0); K.lot(palettes, p); return (state, dt, t) => { const on = e.marche !== undefined && e.marche < 1; c.position.y = on ? Math.abs(Math.sin(t * 40)) : 0; p.position.y = on ? 7 : e.marche >= 1 ? 0 : 2; };
  },
  toitBoutiques(K, e, map) {
    K.g.position.y = 0; K.murer(e.cote); const B = []; for (const x of [-10, 10]) B.push([x, 0, 7, 3, e.z + 22, 3, ACIER_2]); for (let y = 8; y < e.z + 20; y += 11) B.push([0, y, 7, 20, 2.4, 2.4, ACIER]); K.lot(B); K.b = null;
    const [x, y] = e.verriere, o = K.pivot(x, e.z, y, K.monde), v = K.pivot(0, 0, 0, o), b = map.interieurs.find(q => x > q.rect[0] * T && x < q.rect[2] * T && y > q.rect[1] * T && y < q.rect[3] * T); K.lot([[0, 0, -21, 46, 9, 5, ACIER_2], [0, 0, 21, 46, 9, 5, ACIER_2], [-21, 0, 0, 5, 9, 46, ACIER_2], [21, 0, 0, 5, 9, 46, ACIER_2], [0, .6, 0, 38, .8, 38, '#0c0f11']], o); K.lot([[0, 7, 0, 38, 1.4, 38, '#7f9fae'], [0, 8, 0, 2.4, 1.6, 40, ACIER], [0, 8, 0, 40, 1.6, 2.4, ACIER]], v);
    return () => { v.visible = !e.casse; o.visible = !b || !(b.ferme < .5); };
  },
  mannequin(K, e) {
    const c = ['#7f93a3', '#a0563f', '#5f6d4a', '#8a6a8a'][e.n % 4], f = figure(K, { peau: '#e6ded0', haut: c, bas: ['#3f4650', '#6a5a48'][e.n % 2], cheveux: '#e6ded0', chaussures: '#d2cabb', ombre: c }), a = e.n % 7 * .12; f.bras[0].rotation.z = -.35 - a; f.bras[1].rotation.x = -.9; f.jambes[0].rotation.z = -.05; K.lot([[0, 0, 0, 20, 1.6, 20, ACIER_2]]);
    return () => { const t = e.t || 0; K.g.rotation.y = Math.PI / 2 - e.ang; f.racine.rotation.x = t * t * 1.5; f.racine.position.y = t * 5; };
  },
  stand(K, e) {
    K.g.rotation.y = e.enX ? 0 : -Math.PI / 2; K.lot([[20, 0, 0, 7, 26, 46, BOIS], [20, 26, 0, 14, 3, 50, BOIS_2], [16, 29, 12, 12, 4, 9, NOIR_2]]); const p = K.pivot(20, 0, 0); p.rotation.y = -Math.PI / 2; K.texte([['SHOOTING RANGE', 1]], '#7a2f2a', CREME, 0, 15, 4, 44, 12, p);
    const l = e.cibles.map(q => { const dx = q.x - e.x, dy = q.y - e.y, o = K.pivot(e.enX ? dx : dy, 0, e.enX ? dy : -dx); K.lot([[0, 0, 0, 14, 4, 16, NOIR_2]], o); const v = K.pivot(0, 4, 0, o); K.lot([[0, 0, 0, 3, 14, 4, BOIS_2], [0, 13, 0, 3, 24, 22, CREME], [0, 37, 0, 3, 11, 11, CREME]], v); K.lot([[-2, 19, 0, 1, 12, 12, ROUGE], [-2.6, 22, 0, 1, 6, 6, CREME]], v); return [v, q]; }), barre = K.lueur([[0, 0, 0, 1, 1, 1, '#ffffff']]); barre.position.set(20, 32, 0);
    return () => { for (const [v, q] of l) v.rotation.z = -q.bas * 1.45; const on = e.t > 0; barre.visible = on; if (on) { barre.scale.set(3, 3, 44 * e.t / 16); barre.material.color.set(e.t < 5 ? '#ff4a34' : '#6dff7a'); } };
  },
};
