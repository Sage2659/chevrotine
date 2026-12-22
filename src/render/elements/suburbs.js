// Suburbs : ce qu'on voit de ses douze éléments (sim/elements/suburbs.js). Le trampoline et le barbecue viennent de chaos.js, la bouteille de props.js.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../../sim/city.js';
import { createChienRendu } from '../chien.js';
import { ACIER, ACIER_2, BOIS, BOIS_2, CREME, JAUNE, NOIR, NOIR_2, ROUGE, SANG, clouer } from './outils.js';

export const suburbs = {
  croixRouge: (K, e, map) => clouer(K, e, map, true),
  compteur(K, e) {
    K.murer(e.cote); K.lot([[0, 28, 3, 22, 30, 7, '#7d868b'], [0, 58, 3, 24, 2, 8, ACIER_2], [0, 40, 6.6, 12, 12, 2, NOIR], [-7, 60, 2, 3, 38, 3, ACIER_2], [5, 0, 2, 3, 28, 3, ACIER_2], [8, 34, 7, 3, 8, 2, ROUGE]]);
    const led = K.lueur([[-6, 33, 6.8, 3, 3, 1, '#ffffff']]), teles = e.postes.map(([x, y]) => { const h = K.halo(74, '#6fa8ff', 0, K.monde); h.position.x = x; h.position.z = y; h.visible = false; return h; });
    return (state, dt, t) => { led.material.color.set(e.marche ? '#6dff7a' : '#ff4a34'); if (e.allumes) teles.forEach((h, i) => { h.visible = e.allumes.some(q => q[0] === e.postes[i][0] && q[1] === e.postes[i][1]); h.material.opacity = .28 + .2 * Math.abs(Math.sin(t * 7.3 + i) * Math.sin(t * 3.1 + i * 2)); }); };
  },
  garage(K, e) {
    K.murer(e.cote); const p = K.pivot(0, 82, 0), l = []; for (let i = 0; i < 8; i++) l.push([0, -82 + i * 10.2, 1.4, 46, 9.6, 2.4, i % 2 ? '#d3cebf' : '#a9a494']); l.push([0, -76, 3, 14, 3, 2, NOIR]); K.lot(l, p);
    K.lot([[-25, 0, 1.4, 4, 86, 4, CREME], [25, 0, 1.4, 4, 86, 4, CREME], [0, 82, 1.4, 54, 7, 5, CREME]]); return () => { p.scale.y = 1 - .9 * (e.t || 0); };
  },
  abriBlinde(K, e, map) {
    const B = [[0, 0, 0, 88, 5, 88, '#6f6a60'], [0, 5, -2, 80, 56, 78, '#5b6660'], [0, 61, -2, 88, 5, 86, NOIR_2], [0, 66, -2, 64, 5, 62, '#4a5450'], [0, 5, 37.6, 40, 54, 1.4, '#0c0d0e'], [0, 59, 38, 46, 4, 4, ACIER_2]];
    for (const x of [-39, 39]) for (let y = 12; y < 58; y += 14) B.push([x, y, 37.5, 4, 4, 2, ACIER]); for (const x of [-30, 30]) B.push([x, 5, 37.6, 3, 56, 3, ACIER_2]); K.lot(B); K.lot([[29, 26, 39, 11, 15, 3, NOIR]]);
    const led = K.lueur([[29, 36, 40.8, 6, 3, 1, '#ffffff']]), p = K.pivot(-19, 5, 39); K.lot([[19, 0, 0, 38, 53, 3.4, '#7b867f'], [19, 24, 2, 38, 4, 1.4, JAUNE], [33, 22, 3, 4, 10, 3, NOIR]], p); K.texte([['KEEP OUT', 1]], '#7b867f', '#1d1e21', 19, 40, 2.4, 30, 8, p);
    const f = map.conteneurs.find(c => c.mot === e.id); let papier = null; if (f && f.pied) { papier = K.pivot(f.pied[0], 0, f.pied[1], K.monde); papier.rotation.y = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 }[f.dos] || 0; K.lueur([[-6, 34, 13.6, 9, 11, .6, '#f2e58a'], [-6, 44, 14, 3, 3, 1, '#c0261c']], papier); }
    return () => { p.rotation.y = -(e.t || 0) * 1.9; led.material.color.set(e.su ? '#6dff7a' : '#ff4a34'); if (papier) papier.visible = !f.fouille; };
  },
  arroseurs(K, e) {
    K.murer(e.cote); K.lot([[0, 0, 3, 4, 20, 4, ACIER_2], [0, 20, 5, 6, 5, 8, ACIER]]); const roue = K.pivot(0, 24, 10); K.lot([[0, -7, 0, 3, 14, 2, ROUGE], [0, -1.5, 0, 14, 3, 2, ROUGE]], roue);
    const l = e.tetes.map(([x, y]) => {
      const o = K.pivot(x, 0, y, K.monde), jets = K.pivot(0, 0, 0, o), B = []; K.lot([[0, 0, 0, 8, 3, 8, NOIR_2], [0, 3, 0, 4, 5, 4, ACIER]], o); for (const s of [0, 1, 2]) for (let i = 1; i < 13; i++) { const d = i * 11, a = s * 2.094 + i * .035; B.push([Math.cos(a) * d, 5 + Math.sin(i / 13 * Math.PI) * 38, Math.sin(a) * d, 4.4 - i * .16, 3, 4.4 - i * .16, i % 3 ? '#a8d3e6' : '#dff3fb']); }
      K.lueur(B, jets); const eau = K.halo(150, '#1c2a30', .45, o, true); return { jets, eau };
    });
    return (state, dt, t) => { const on = e.t > 0; roue.rotation.z = on ? 1.5 : 0; for (const [i, q] of l.entries()) { q.jets.visible = on; q.jets.rotation.y = t * 1.7 + i; q.eau.visible = e.t !== undefined; } };
  },
  chienChaine(K, e) {
    const n = K.pivot(e.ax, 0, e.ay, K.monde); K.lot([[0, 0, 0, 42, 4, 40, BOIS_2], [0, 4, -2, 38, 26, 34, '#8a4a3a'], [0, 30, -2, 46, 5, 42, NOIR_2], [0, 35, -2, 34, 5, 42, NOIR_2], [0, 40, -2, 20, 5, 42, NOIR_2], [0, 4, 15.2, 18, 20, 1, '#0f0d0c'], [24, 0, 26, 12, 5, 12, ACIER], [24, 4, 26, 9, 1.4, 9, SANG]], n); K.texte([['REX', 1]], '#8a4a3a', CREME, 0, 27, 15.6, 16, 5, n);
    const chien = createChienRendu(K.monde), M = K.lot(Array.from({ length: 16 }, () => [0, 0, 0, 4, 2.4, 2.4, ACIER]), K.monde), m = new THREE.Matrix4(), q = new THREE.Quaternion(), axe = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), un = new THREE.Vector3(); M.frustumCulled = false;
    return (state, dt) => {
      chien.sync({ map: state.map, tas: state.tas, chien: { x: e.x, y: e.y, ang: e.ang, anim: e.anim, pas: e.pas, blesse: e.mort } }, e.mort ? 0 : dt);
      const dx = e.x - e.ax, dy = e.y - e.ay - 12; q.setFromAxisAngle(axe, -Math.atan2(dy, dx)); for (let i = 0; i < 16; i++) { const k = (i + .5) / 16; m.compose(pos.set(e.ax + dx * k, Math.abs(Math.sin(k * Math.PI)) * (e.rageT > 0 ? 8 : 1) + 1, e.ay + 12 + dy * k), q, un.set(5, 2.2, 2.2)); M.setMatrixAt(i, m); } M.instanceMatrix.needsUpdate = true;
    };
  },
  tondeuse(K, e) {
    const c = K.pivot(0, 0, 0), roues = []; K.lot([[0, 3, 0, 34, 5, 32, NOIR_2], [13, 9, 0, 24, 13, 18, ROUGE], [25.4, 11, 0, 2, 7, 14, NOIR], [-9, 9, 0, 20, 6, 18, ROUGE], [-9, 15, 0, 13, 4, 14, NOIR], [-16, 19, 0, 4, 13, 14, NOIR], [3, 20, 0, 3, 11, 3, ACIER_2], [18, 22, 6, 3, 8, 3, ACIER], [-20, 6, 0, 6, 4, 26, SANG]], c); K.lot([[2, 30, 0, 9, 2, 11, NOIR]], c);
    for (const [x, z, r] of [[16, -11, 6], [16, 11, 6], [-12, -13, 9], [-12, 13, 9]]) { const o = K.pivot(x, r, z, c); K.rond(r, 6, '#1b1b1d', 0, 0, 0, o, true); K.lot([[0, -1.5, 0, r * 1.3, 3, 7, ACIER]], o); roues.push([o, r]); }
    return (state, dt, t) => { K.g.rotation.y = K.cap(e.ang); c.position.y = e.roule ? Math.abs(Math.sin(t * 45)) * 1.3 : 0; for (const [o, r] of roues) o.rotation.z = -(e.pas || 0) / r; };
  },
  cabane(K, e) {
    K.g.position.y = 0; const L = e.l * T / 2 - 4, P = e.p * T / 2 - 4, z = e.z, B = [[-6, 0, -8, 26, z - 6, 24, '#5b4632'], [8, 0, 4, 14, 46, 14, '#54402d'], [-6, z - 40, -8, 60, 10, 12, '#5b4632'], [-6, z - 30, -8, 12, 10, 60, '#5b4632']];
    for (let i = 0; i < L * 2; i += 12) B.push([-L + i + 6, z - 5, 0, 11.4, 4.6, P * 2, (i / 12) % 3 ? BOIS : BOIS_2]);
    for (const [x, y] of [[-L, -P], [L, -P], [-L, P], [L, P]]) B.push([x, z, y, 5, 25, 5, BOIS_2]); for (const h of [10, 20]) { B.push([0, z + h, -P, L * 2, 4, 3, BOIS], [-L, z + h, 0, 3, 4, P * 2, BOIS], [L, z + h, 0, 3, 4, P * 2, BOIS]); for (const s of [-1, 1]) B.push([s * (L + 17) / 2, z + h, P, L - 17, 4, 3, BOIS]); }
    const bas = P + 30; for (const x of [-10, 10]) for (let i = 0; i < 10; i++) B.push([x, i * z / 10, bas - i * 3.4, 3.4, z / 10 + 1, 3.4, BOIS_2]); for (let i = 1; i < 10; i++) B.push([0, i * z / 10, bas - i * 3.4, 22, 2.6, 3, BOIS]);
    for (const [x, y, zz, s] of [[-L - 6, z + 22, -P - 10, 44], [-L + 26, z + 40, -P - 16, 38], [L - 20, z + 18, -P - 16, 36], [-L - 14, z + 14, 10, 32], [-L - 4, z + 54, -P - 2, 26], [16, z - 34, P - 22, 22], [L + 2, z - 30, -8, 26]]) B.push([x, y, zz, s, s * .7, s, '#5a6430'], [x + s * .2, y + s * .5, zz + 3, s * .6, s * .4, s * .6, '#6b7236']);
    K.lot(B); K.texte([['NO ZOMBIES', 1]], BOIS, SANG, 0, z - 16, P + 1.8, 54, 13);
  },
  alarmeMaison(K, e, map) {
    K.murer(e.cote); K.lot([[0, 32, 3, 18, 22, 7, '#d6d2c4'], [0, 38, 6.8, 12, 8, 1, NOIR], [-5, 54, 2, 2.6, 34, 2.6, ACIER]]); const led = K.lueur([[5, 34, 7, 3, 3, 1, '#ffffff']]);
    const [sx, sy, k] = e.sirene, S = K.pivot(sx, 0, sy, K.monde), v = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[k], d = k === 'N' || k === 'W' ? 27.8 : 5.8; S.position.x -= v[0] * d; S.position.z -= v[1] * d; S.rotation.y = K.face(v); K.lot([[0, 78, 4, 18, 11, 8, ROUGE], [0, 76, 4, 20, 2, 9, CREME]], S); const feu = K.lueur([[0, 89, 4, 9, 6, 7, '#ffffff']], S), h = K.halo(150, '#5a86ff', .5, S); h.position.z = 60;
    const p = K.pivot(e.panneau[0], 0, e.panneau[1], K.monde); p.rotation.y = K.face(v); K.lot([[0, 0, 0, 2.6, 24, 2.6, ACIER], [0, 20, 1, 27, 19, 1.6, '#22384f']], p); K.texte([['ALARM', 3], ['HOUSE PROTECTED', 1]], '#22384f', CREME, 0, 29.5, 2.2, 25, 17, p); const b = map.interieurs[e.b];
    return (state, dt, t) => { const sonne = e.sonne && !e.coupe && state.rogue.alarmes.some(a => a.el === e.id), f = sonne && Math.sin(t * 16) > 0; led.material.color.set(e.coupe ? '#3a3a3a' : '#ff4a34'); feu.material.color.set(f ? '#9dbcff' : '#26324a'); h.visible = f; S.visible = k === 'N' || k === 'W' || !(b.ferme < .5); };
  },
  cache(K, e) {
    const ferme = K.pivot(0, 0, 0), ouvert = K.pivot(0, 0, 0); K.g.rotation.y = e.n % 6; K.lot([[0, 0, 0, 44, 12, 32, '#3f5566'], [2, 12, 1, 34, 7, 24, '#48617a'], [-20, 0, 14, 9, 7, 9, '#8a8373'], [21, 0, -13, 10, 8, 9, '#77716a'], [18, 0, 15, 8, 6, 8, '#8a8373']], ferme); K.lot([[0, 0, 0, 34, 14, 22, BOIS_2], [0, 13, 0, 30, 1.4, 18, '#16110c'], [0, 6, -17, 46, 3, 13, '#3f5566'], [-23, 0, 4, 10, 4, 30, '#48617a']], ouvert);
    for (const [x, y, a] of e.fleches) { const o = K.pivot(x, .9, y, K.monde); o.rotation.y = K.cap(a); K.lot([[-6, 0, 0, 26, .5, 5, '#e0661e'], [-16, 0, 6, 5, .5, 3, '#e0661e']], o); for (const s of [-1, 1]) { const q = K.pivot(9, 0, 0, o); q.rotation.y = s * .75; K.lot([[-7, 0, 0, 16, .55, 5, '#e0661e']], q); } }
    return () => { ferme.visible = !e.ouvert; ouvert.visible = !!e.ouvert; };
  },
};
