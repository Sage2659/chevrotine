// Le port : ce qu'on voit de ses douze éléments (sim/elements/port.js).
import { TILE_VILLE as T } from '../../sim/city.js';
import { elevateurDe } from './stripmall.js';
import { pupitre } from './lieux.js';
import { ACIER, ACIER_2, BOIS, BOIS_2, CREME, JAUNE, NOIR, NOIR_2, ROUGE, SANG } from './outils.js';

const teinte = (c, k) => '#' + [1, 3, 5].map(i => Math.round(Math.min(255, parseInt(c.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
// Une boîte de conteneur, longue de l le long de X, ses plis de tôle des deux côtés.
export function caisson(l, p, h, c) {
  const B = [[0, 2, 0, l, h - 4, p - 3, c], [0, 0, 0, l + 1, 4, p, teinte(c, .6)], [0, h - 4, 0, l + 1, 4, p, teinte(c, .7)]]; for (let x = -l / 2 + 6; x < l / 2; x += 11) B.push([x, 4, 0, 5, h - 8, p, teinte(c, .84)]);
  for (const s of [-1, 1]) { B.push([s * l / 2, 4, 0, 1.6, h - 8, 1.6, NOIR]); for (const z of [-12, -5, 5, 12]) B.push([s * l / 2, 5, z, 2.6, h - 10, 1.6, '#cfd3d5']); } return B;
}
const crate = (K, texte, c, couvercle = '#7a5834') => { K.lot([[0, 0, 0, 40, 16, 26, c], [0, 16, 0, 36, .8, 22, NOIR], [0, 9, -15, 42, 16, 3, couvercle]]); K.texte([[texte, 1]], c, CREME, 0, 8, 13.3, 34, 8); };

export const port = {
  grue(K, e) {
    K.g.rotation.y = e.enX ? 0 : Math.PI / 2; const o = K.pivot(0, 0, 0); K.lot(caisson(144, 46, 60, e.teinte || '#8a4a3a'), o); const levage = K.pivot(0, 0, 0); K.lot([[0, 61, 0, 152, 7, 42, JAUNE], ...[-64, 64].flatMap(x => [-16, 16].map(z => [x, 68, z, 2, 90, 2, NOIR]))], levage);
    const cable = K.lot([[-64, 0, 0, 2.4, 1, 2.4, NOIR], [64, 0, 0, 2.4, 1, 2.4, NOIR]]), ombre = K.halo(84, '#000000', .4, K.g, true), alerte = K.halo(110, '#ff3a2a', .5);
    if (e.poste) { const h = K.geste(), p = K.pivot(e.poste[0], 0, e.poste[1], K.monde); if (h) p.rotation.y = K.face([h.x - e.poste[0], h.y - e.poste[1]]); pupitre(K, p); }   // les lieux ouverts : sa commande est à part, au bord du quai
    return (state, dt, t) => { const x = e.t === undefined ? e.de[0] : e.hx, y = e.t === undefined ? e.de[1] : e.hy, h = 82 * (e.h === undefined ? 1 : e.h); K.g.position.set(x, 0, y); const b = e.t !== undefined && !e.pose; o.position.y = h; o.position.z = b ? Math.sin(t * 2.4) * 2 : 0; levage.visible = !e.pose; levage.position.y = 82; cable.visible = !e.pose; cable.position.y = 172; cable.scale.y = 70; ombre.visible = !e.pose && e.t !== undefined; alerte.visible = b && t % .3 < .18; alerte.position.set(0, 1.9, 0); };
  },
  grouille(K, e) {
    K.g.rotation.y = K.face(e.sens); const p = K.pivot(0, 0, -23); K.lot([[0, 3, -.4, 42, 54, 1, '#0a0b0c'], [0, .4, 14, 26, .6, 22, SANG], [-9, .5, 26, 9, .6, 12, SANG]], p); const l = [-1, 1].map(s => { const o = K.pivot(s * 22, 0, 1.4, p); K.lot([[-s * 11, 3, 0, 21.6, 54, 2, '#6a4a3a'], [-s * 5, 3, 1.4, 1.8, 54, 1.4, '#cfd3d5'], [-s * 15, 3, 1.4, 1.8, 54, 1.4, '#cfd3d5'], [-s * 13, 20 + s * 4, 1.3, 9, 11, .8, SANG], [-s * 8, 36, 1.3, 3, 15, .8, SANG]], o); return [o, s]; }); K.texte([['DO NOT OPEN', 1]], '#b5ad98', '#8a1f18', 0, 45, 4.6, 34, 8, l[0][0]).position.x = 13; const verrou = K.lot([[0, 24, 4, 13, 5, 3, JAUNE]], p);
    return (state, dt, t) => { const s = e.t > 0 ? 1.6 : !e.ouvert && Math.sin(t * .9 + e.n) > .72 ? .8 : 0; p.position.x = s ? Math.sin(t * 60) * s : 0; verrou.visible = e.t === undefined; for (const [o, d] of l) o.rotation.y = d * (e.battant || 0) * 1.95; };
  },
  fusees(K, e) { crate(K, 'FLARES', ROUGE, '#7a2a22'); const o = K.lot(Array.from({ length: 6 }, (_, i) => [-11 + i % 3 * 11, 12, i > 2 ? 5 : -5, 4.4, 11, 4.4, i % 2 ? '#e0661e' : '#d2352b'])); return () => { o.visible = !e.pris; }; },
  filets(K, e) { K.lot([[0, 0, 0, 44, 4, 36, BOIS_2]]); const o = K.lot(Array.from({ length: 11 }, (_, i) => [Math.sin(i * 2.4) * 11, 4 + i * 1.7, Math.cos(i * 3.1) * 8, 24 - i, 3, 20 - i, i % 2 ? '#3f7a6a' : '#4f8a78']).concat([[-14, 5, 13, 7, 6, 6, '#e0661e'], [9, 8, 13, 6, 6, 6, '#e0661e'], [15, 7, -9, 6, 6, 6, CREME]])); return () => { o.visible = !e.pris; }; },
  corne(K, e) {
    K.lot([[0, 0, 0, 34, 7, 34, NOIR_2], [0, 7, 0, 9, 46, 9, '#7a2f2a'], [-11, 7, 0, 11, 27, 11, ACIER]]); const h = K.pivot(0, 56, 0); K.lot([[0, -4, -9, 10, 10, 14, ACIER_2], [0, -5, 2, 13, 13, 9, '#c43a30'], [0, -8, 11, 20, 19, 9, '#c43a30'], [0, -11, 20, 28, 26, 7, '#d2493c'], [0, -8, 23.8, 21, 20, 1, NOIR]], h); const o = K.halo(1, '#ffd27a', .5);
    return (state, dt, t) => { const on = e.t > 37; h.scale.setScalar(on ? 1 + Math.sin(t * 60) * .03 : 1); o.visible = on; if (on) { const k = t * 1.2 % 1; o.scale.set(40 + k * 340, 1, 40 + k * 340); o.material.opacity = .4 * (1 - k); } };
  },
  bobine(K, e) {
    const o = K.pivot(0, 21, 0); for (const z of [-13, 13]) K.rond(21, 4, BOIS, 0, 0, z, o, true); K.rond(14, 24, '#23262a', 0, 0, 0, o, true); for (const z of [-15.4, 15.4]) K.lot([[0, -2, z, 36, 4, 1, BOIS_2], [0, -18, z, 4, 36, 1, BOIS_2], [0, -3, z, 7, 7, 1.6, NOIR]], o); return () => { K.g.rotation.y = K.cap(e.ang); o.rotation.z = -(e.pas || 0) / 21; };
  },
  barque(K, e) {
    const c = K.pivot(0, 0, 0); K.lot([[0, 2, 0, 66, 4, 24, '#7a5834'], [-1, 6, -13, 62, 8, 3, '#3f6a7a'], [-1, 6, 13, 62, 8, 3, '#3f6a7a'], [-33, 4, 0, 4, 10, 26, '#3f6a7a'], [32, 4, 0, 6, 11, 18, '#3f6a7a'], [37, 6, 0, 6, 10, 9, '#3f6a7a'], [-1, 14, -13, 62, 1.6, 4, CREME], [-1, 14, 13, 62, 1.6, 4, CREME], [-14, 9, 0, 8, 2, 24, BOIS], [10, 9, 0, 8, 2, 24, BOIS]], c); const r = [-1, 1].map(s => { const o = K.pivot(2, 15, s * 14, c); K.lot([[0, -1, s * 16, 2.4, 2.4, 40, BOIS], [0, -1, s * 36, 7, 2, 12, BOIS]], o); return [o, s]; });
    return (state, dt, t) => { const on = e.rame && !e.fini; K.g.rotation.y = K.cap(e.ang); c.position.y = Math.sin(t * 1.7) * 1.4 - 1; c.rotation.x = Math.sin(t * 1.2) * .04; for (const [o, s] of r) { o.rotation.y = on ? Math.sin(t * 5) * .6 * s : 1.3 * s; o.rotation.x = s * (on ? .25 + Math.cos(t * 5) * .18 : .05); } };
  },
  projoQuai(K, e) {
    K.g.rotation.y = K.face(e.sens); K.lot([[0, 0, 0, 34, 14, 26, JAUNE], [0, 14, 0, 30, 3, 22, NOIR_2], [0, 17, 0, 6, 62, 6, ACIER_2], [-14, 0, 14, 4, 3, 16, NOIR], [14, 0, 14, 4, 3, 16, NOIR]]); const h = K.pivot(0, 80, 0); h.rotation.x = .4; K.lot([[0, 0, 0, 44, 4, 5, ACIER_2], ...[-14, 14].flatMap(x => [2, 16].map(y => [x, y - 9, 3, 18, 13, 7, NOIR]))], h); const l = K.lueur([-14, 14].flatMap(x => [2, 16].map(y => [x, y - 7, 7, 14, 9, 1, '#ffffff'])), h);
    return () => l.material.color.set(e.allume ? '#fff6d8' : '#2f2f2d');
  },
  elevateurPort(K, e) {
    K.g.rotation.y = K.cap(Math.atan2(e.sens[1], e.sens[0])); const c = elevateurDe(K, K.g, e.teinte), o = K.pivot((e.boite[0] - e.x) * e.sens[0] + (e.boite[1] - e.y) * e.sens[1], 0, 0); o.rotation.y = Math.PI / 2; const lat = (e.boite[0] - e.x) * -e.sens[1] + (e.boite[1] - e.y) * e.sens[0]; o.position.z = lat; K.lot(caisson(e.l * T - 3, 46, 60, '#4f7a8a'), o);
    return (state, dt, t) => { const on = e.marche !== undefined && !e.pose; c.position.y = on ? Math.abs(Math.sin(t * 40)) : 0; o.position.y = on ? 8 : e.pose ? 0 : 5; };
  },
  glace(K, e) {
    const o = K.pivot(0, 0, 0), g = K.geste(), a = g ? Math.atan2(g.y - e.y, g.x - e.x) : 0; K.g.rotation.y = K.cap(a); K.lot([[0, 0, 0, 36, 4, 44, '#d5dadb'], [-17, 4, 0, 3, 28, 44, '#e6e9ea'], [17, 4, 0, 3, 28, 44, '#e6e9ea'], [0, 4, -21, 36, 28, 3, '#dde1e2'], [0, 4, 21, 36, 28, 3, '#dde1e2'], [19, 12, 0, 1, 10, 30, '#3f7f9a']], o); const l = K.lot(Array.from({ length: 22 }, (_, i) => [(i * 7 % 26) - 13, 22 + (i % 4) * 3, (i * 11 % 36) - 18, 7, 6, 7, i % 3 ? '#cfe6ef' : '#eef8fc']), o), sol = K.lot(Array.from({ length: 26 }, (_, i) => [26 + (i * 13 % 120), 0, Math.sin(i * 5.1) * (16 + i * 1.3), 6, 5, 6, i % 3 ? '#cfe6ef' : '#eef8fc']));
    let k = 0; return (state, dt) => { k = e.verse ? Math.min(1, k + (dt || 1) * 3) : 0; o.rotation.z = -k * 1.35; o.position.x = k * 12; o.position.y = k * 16; l.visible = k < .8; sol.visible = k > .6; };
  },
  cable(K, e) {
    const [fx, fy] = e.flaque, dx = fx - e.x, dy = fy - e.y, d = Math.hypot(dx, dy), g = K.geste(); K.lot([[0, 0, 0, 12, 62, 12, ACIER_2]]); const p = K.pivot(0, 0, 0); if (g) p.rotation.y = K.face([g.x - e.x, g.y - e.y]); K.lot([[0, 22, 9, 26, 34, 9, '#7d868b'], [0, 30, 14, 13, 13, 1.6, JAUNE]], p); K.texte([['HIGH VOLTAGE', 1]], JAUNE, NOIR, 0, 50, 14, 22, 6, p); const led = K.lueur([[-9, 25, 14, 3, 3, 1, '#ffffff']], p), m = K.pivot(9, 32, 14, p); K.lot([[0, 0, 0, 3, 13, 3, ROUGE]], m);
    const c = K.pivot(0, 0, 0); c.rotation.y = K.cap(Math.atan2(dy, dx)); K.lot(Array.from({ length: Math.ceil(d / 12) }, (_, i) => [i * 12 + 6, .4, Math.sin(i * .9) * 7, 14, 2.4, 3, '#141517']), c); const eau = K.halo(e.r * 1.15, '#1d323c', .75, K.monde, true); eau.position.x = fx; eau.position.z = fy; K.lot([[fx - 12, .6, fy, 16, 1, 3, '#7fa8b8'], [fx + 16, .6, fy + 18, 22, 1, 3, '#7fa8b8'], [fx + 4, .6, fy - 24, 13, 1, 3, '#7fa8b8']], K.monde);
    return () => { const on = e.t > 22; led.material.color.set(on ? '#ffd84a' : e.t > 0 ? '#ff3a2a' : '#6dff7a'); m.rotation.z = on ? 0 : 2.6; };
  },
  passerelleFerry(K, e) {
    K.g.rotation.y = K.face(e.sens); const g = K.geste(), o = K.pivot(0, 0, 28), l = e.cases.length * T; K.lot([[0, .5, -32, l - 6, 3, 64, '#7a6a50'], ...Array.from({ length: 7 }, (_, i) => [0, 3.5, -4 - i * 9, l - 10, 1.4, 3, BOIS_2])], o); const chaines = [-1, 1].map(s => { const c = K.pivot(s * (l / 2 - 1), 38, 30); K.lot([[0, 0, -30, 1.8, 1.8, 60, ACIER_2]], c); return c; });
    if (g) { const m = K.pivot(g.x, 0, g.y, K.monde); K.lot([[0, 0, -8, 12, 26, 12, '#22384f'], [0, 26, -8, 14, 3, 14, CREME]], m); const roue = K.pivot(0, 24, 0, m); K.lot([[0, -10, 0, 3, 20, 3, ROUGE], [0, -1.5, 0, 20, 3, 3, ROUGE]], roue); return () => { const k = e.leve || 0; o.rotation.x = k * 1.2; roue.rotation.z = k * 9; for (const c of chaines) { c.rotation.x = .6 - k * 1.1; c.visible = k > .02; } }; }
  },
};
