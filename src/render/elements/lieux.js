// Les lieux ouverts : ce qu'on voit de leurs énigmes (sim/elements/lieux.js). Les passages qui se ferment sont dessinés avec leur lieu (render/lieux.js).
import { TILE_VILLE as T } from '../../sim/city.js';
import { isSolid } from '../../sim/arena.js';
import { caisson } from './port.js';
import { elevateurDe } from './stripmall.js';
import { ACIER, ACIER_2, BOIS, BOIS_2, CREME, JAUNE, NOIR, NOIR_2, ROUGE } from './outils.js';

const doux = k => k * k * (3 - 2 * k);
// Le poste de commande d'une grue : un pupitre, son manche, son voyant.
export function pupitre(K, dans) { K.lot([[0, 0, 0, 26, 30, 18, JAUNE], [0, 30, 0, 28, 3, 20, NOIR_2], [0, 6, 9.2, 18, 16, 1, NOIR_2]], dans); const m = K.pivot(-4, 33, 0, dans); K.lot([[0, 0, 0, 2.6, 15, 2.6, NOIR], [0, 14, 0, 6, 5, 6, ROUGE]], m); return { m, led: K.lueur([[8, 33, 2, 4, 3, 4, '#ffffff']], dans) }; }

export const lieux = {
  // La grille d'une cage, la porte d'une chambre, ou le voyant du fourgon ; au-dessus, un cadenas tant que c'est fermé.
  serrure(K, e, map) {
    if (e.bat === 'fourgon') { const l = K.lueur([[0, 74, 0, 8, 5, 8, '#ffffff']]); return () => l.material.color.set(e.ouvert ? '#6dff7a' : e.a ? '#ffd84a' : '#ff4a34'); }
    const cs = e.cases.map(k => [k % map.cols, Math.floor(k / map.cols)]), [c, r] = cs[0], long = cs.length > 1 ? cs[1][0] !== c : isSolid(map, r * map.cols + c - 1) && isSolid(map, r * map.cols + c + 1), n = cs.length * T, x = cs.reduce((a, q) => a + q[0] + .5, 0) / cs.length * T, z = cs.reduce((a, q) => a + q[1] + .5, 0) / cs.length * T;
    const o = K.pivot(x, 0, z, K.monde); o.rotation.y = long ? 0 : Math.PI / 2; const v = K.pivot(-n / 2, 0, 0, o), B = [];
    if (e.bat === 'grille') { for (let i = 4; i < n; i += 9) B.push([i, 0, 0, 2.4, 78, 2.4, ACIER]); for (const y of [4, 40, 76]) B.push([n / 2, y, 0, n, 4, 4, ACIER_2]); } else { B.push([n / 2, 0, 0, n - 2, 74, 5, BOIS_2], [n / 2, 8, 0, n - 14, 26, 6, BOIS], [n / 2, 42, 0, n - 14, 24, 6, BOIS]); K.texte([[(e.quoi.match(/\d+/) || ['•'])[0], 1]], BOIS, CREME, n / 2, 56, 3.4, 16, 13, v); }
    B.push([n - 8, 34, 0, 6, 12, 11, JAUNE]); K.lot(B, v); return () => { v.rotation.y = -doux(e.t || 0) * 1.5; };
  },
  levier(K, e) {
    const p = pupitre(K, K.g), h = K.geste(); if (h) K.g.rotation.y = K.face([h.x - e.x, h.y - e.y]);
    const o = K.pivot(e.de[0], 0, e.de[1], K.monde), L = e.l * T, W = e.q * T; o.rotation.y = e.enX ? 0 : Math.PI / 2; K.lot(caisson(L - 3, W - 3, 60, e.teinte || '#8a4a3a'), o);
    const s = K.pivot(0, 60, 0, o), a = L / 2 - 14, b = W / 2 - 8; K.lot([[0, 1, 0, L - 4, 6, W - 10, JAUNE], ...[-a, a].flatMap(x => [-b, b].map(z => [x, 7, z, 2, 260, 2, NOIR]))], s); const ombre = K.halo(80, '#000000', .4, K.monde, true); ombre.scale.set(e.enX ? L * .6 : W * .8, 1, e.enX ? W * .8 : L * .6);
    return () => {
      const t = e.t === undefined ? 0 : e.t, y = Math.min(1, t / .25, (1 - t) / .18), m = doux(Math.max(0, Math.min(1, (t - .22) / .6))), vif = t > 0 && !e.pose; o.position.set(e.de[0] + (e.a[0] - e.de[0]) * m, vif ? 96 * doux(Math.max(0, y)) : 0, e.de[1] + (e.a[1] - e.de[1]) * m);
      s.visible = vif; ombre.visible = vif; ombre.position.set(o.position.x, 1.3, o.position.z); p.m.rotation.z = e.t === undefined ? .5 : -.5; p.led.material.color.set(e.pose ? '#ff4a34' : vif ? '#ffd84a' : '#6dff7a');
    };
  },
  // Un mur mitoyen lézardé, vu des deux côtés, ses gravats au pied.
  fissure(K, e) {
    const o = K.pivot(0, 0, 0); o.rotation.y = e.enX ? 0 : Math.PI / 2; const N = '#17120f', l = [[8, 0, 3], [18, 5, 3], [27, -2, 3.4], [37, 6, 3], [47, 1, 2.6], [57, 8, 2]], B = [];
    for (const s of [-1, 1]) { const x = s * (T * .5 + 4); for (const [y, z, h] of l) B.push([x, y - 6, z, 1.4, 11, h, N], [x, y, z + 5, 1.4, h * .8, 11, N], [x, y + 3, z - 6, 1.4, h * .7, 9, N]); for (let i = 0; i < 6; i++) B.push([x + s * (6 + (i * 7) % 13), 0, -16 + i * 6.4, 5 + i % 3 * 2, 3 + i % 2 * 2, 5, i % 2 ? '#8e6b58' : '#a9a093']); }
    K.lot(B, o); return () => { o.visible = !e.ouvert; };
  },
  // Ce qui appelle au loin : l'armoire électrique du stade, la chaîne de la cloche, le projecteur de cinéma.
  appel(K, e) {
    const h = K.geste(); if (h && (h.x !== e.x || h.y !== e.y)) K.g.rotation.y = K.face([h.x - e.x, h.y - e.y]); let l;
    if (e.quoi === 'film') { K.lot([[0, 0, 0, 5, 30, 5, NOIR_2], [0, 0, 0, 26, 3, 26, NOIR_2], [0, 30, 0, 20, 18, 30, ACIER_2], [0, 36, 17, 8, 8, 8, NOIR]]); for (const z of [-9, 9]) K.rond(10, 4, '#1b1b1d', 0, 57, z, K.g, true).rotation.set(0, 0, Math.PI / 2); l = K.lueur([[0, 38, 21, 6, 5, 1, '#ffffff']]); }
    else if (e.quoi === 'appelEcole') { K.lot([[0, 0, 0, 24, 8, 24, '#9a958b'], [0, 8, 0, 7, 62, 7, NOIR_2], [0, 66, 6, 7, 5, 18, NOIR_2], [0, 34, 13, 2, 32, 2, ACIER], [0, 28, 13, 7, 6, 4, ROUGE]]); l = K.lueur([[0, 70, 0, 8, 6, 8, '#ffffff']]); }
    else { K.lot([[0, 0, 0, 34, 52, 16, '#6d7a72'], [0, 52, 0, 36, 3, 18, NOIR_2], [0, 6, 8.4, 28, 40, 1, '#7d8b82'], [8, 22, 9, 4, 12, 3, ROUGE]]); K.texte([['LIGHTS', 1]], JAUNE, NOIR, 0, 42, 9.2, 22, 7); l = K.lueur([[-8, 26, 9, 5, 5, 1, '#ffffff']]); }
    return (state, dt, t) => l.material.color.set(e.t > 0 ? (e.quoi === 'film' ? '#e8f2ff' : t % .8 < .4 ? '#fff2c0' : '#c9a24a') : '#6dff7a');
  },
  elevateurFou(K, e) { const c = elevateurDe(K, K.g); return (state, dt, t) => { K.g.rotation.y = K.cap(e.ang); c.position.y = e.roule ? Math.abs(Math.sin(t * 40)) * 1.2 : 0; }; },
};
