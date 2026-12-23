// Ce que partagent les meubles (maison.js, service.js, boutiques.js) : couleurs, style d'une maison, petites pièces répétées (portes, tiroirs, livres, vaisselle…).
//   Un meuble : (K) => {} ; K : { P(a, y, b, largeur, hauteur, profondeur, couleur), W (le long du mur), Z (depuis le mur), q(i) (tirage fixe 0…1), S (style), m (le meuble), … } et les pièces ci-dessous.
//   Repère : a le long du mur, b depuis le mur. 36 unités = 1 m ; une case = 48.
import * as THREE from 'three';

export const BOIS = '#7a5a3a', BOIS_2 = '#5b422b', NOIR = '#1d1e21', METAL = '#7f878c', METAL_2 = '#5c6367', CHROME = '#aab2b6', SANG = '#5a1613', LUEUR = '#ffb45a', LAITON = '#b08a42', ECRU = '#d8cdac', FAIENCE = '#d3d3c8', PAPIER = '#cfc7b0', ROUGE = '#a3322a', TROU = '#17130f';
export const DRAPS = ['#7a3b3b', '#4a5d74', '#66704f', '#8a7a5a'];
export const LIVRES = ['#7a3b34', '#3f5566', '#8a7a4a', '#4c5a4a', '#5a4a6a', '#a3a08e', '#8f5a34', '#2f3d4a'], BOITES = ['#b04a36', '#c9a13e', '#4a7a8a', '#6a8a4a', '#c9c2b0', '#8a5a8a', '#d07a3a', '#3f5f8a'];
const tons = new Map(), _c = new THREE.Color();
export const teinte = (c, k) => { const n = c + k; let t = tons.get(n); if (!t) tons.set(n, t = '#' + _c.set(c).multiplyScalar(k).getHexString()); return t; };

// Une maison est meublée d'un seul goût : même bois, mêmes tissus, même cuisine partout.
const GOUTS = {
  bois: ['#594231', '#6a5440', '#46352a', '#796954', '#5f4a38'], tissu: ['#5c6544', '#643438', '#435465', '#7d6a48', '#63574c', '#4d635e'], second: ['#643438', '#7d6a48', '#5c6544', '#435465', '#94876e', '#75503f'],
  cuisine: ['#5d6a50', '#6f7e83', '#aba590', '#6a5440', '#5f7873', '#8b8672'], plan: ['#bdb7a6', '#4b4845', '#8f7f68'], blanc: ['#cdc7b4', '#cacbc6', '#cdc7b4', '#9ca286', '#ae9468'], abat: ['#cfc3a2', '#c2b294', '#b3b8a0', '#c6a994'],
};
export function gout(n) {
  let h = Math.imul((n | 0) + 11, 2654435761) >>> 0; const un = l => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return l[h % l.length]; }, S = {};
  for (const k in GOUTS) S[k] = un(GOUTS[k]); if (S.second === S.tissu) S.second = '#a08a64'; S.bois2 = teinte(S.bois, .72); S.bois3 = teinte(S.bois, 1.18); return S;
}

// Les pièces communes, liées au meuble en cours.
export function pieces(P, W, Z, q, S, m) {
  const K = { P, W, Z, q, S, m };
  K.pieds = (a, b, w, d, h, e, c) => { for (const x of [a, a + w - e]) for (const z of [b, b + d - e]) P(x, 0, z, e, h, e, c); };
  K.bouton = (a, y, b, c = LAITON) => P(a, y, b, 1.8, 1.8, 1.8, c);
  // porte à panneau : cadre, creux, poignée du côté cote (1 : à droite, 0 : à gauche)
  K.porte = (a, y, b, w, h, c, cote = 1, poignee = LAITON) => { P(a, y, b, w, h, 1.4, c); P(a + 2.6, y + 2.6, b + 1.4, w - 5.2, h - 5.2, .4, teinte(c, .74)); if (w > 11 && h > 13) P(a + 4.2, y + 4.2, b + 1.4, w - 8.4, h - 8.4, 1, teinte(c, 1.1)); P(cote ? a + w - 3 : a + 1.4, y + h * .56, b + 1.6, 1.6, 4, 1.8, poignee); };
  K.tiroir = (a, y, b, w, h, c, poignee = LAITON) => { P(a, y, b, w, h, 1.4, teinte(c, 1.08)); P(a + 1.6, y + 1.6, b + 1.4, w - 3.2, h - 3.2, .5, teinte(c, .9)); if (w > 26) for (const x of [.25, .75]) P(a + w * x - 2.5, y + h / 2 - .8, b + 1.6, 5, 1.6, 1.8, poignee); else P(a + w / 2 - 2.5, y + h / 2 - .8, b + 1.6, 5, 1.6, 1.8, poignee); };
  // caisson : socle en retrait, corps, dessus qui déborde
  K.caisson = (a, b, w, h, d, c, dessus = teinte(c, 1.16)) => { P(a + 1.5, 0, b, w - 3, 3.4, d - 3, teinte(c, .5)); P(a, 3.4, b, w, h - 5.8, d, c); P(a - 1, h - 2.4, b, w + 2, 2.4, d + 2, dessus); };
  K.livres = (a, y, b, w, h, d, g = 0, plein = .85) => { let x = a; for (let i = 0; x < a + w - 2.4; i++) { const l = 2.2 + Math.floor(q(g + i) * 3) * .8, k = q(g + i + 60); if (k < plein) P(x, y, b, l, h * (.68 + .32 * q(g + i + 30)), d * (.8 + .2 * k), LIVRES[Math.floor(q(g + i + 90) * 8)]); x += l + .3; } };
  K.boites = (a, y, b, w, h, d, g = 0, plein = .7, l = 6) => { for (let i = 0; i * l < w - l + 1; i++) if (q(g + i) < plein) { const c = BOITES[Math.floor(q(g + i + 40) * 8)], n = h * (.6 + .4 * q(g + i + 20)); P(a + i * l, y, b + q(g + i + 50) * 2, l - .8, n, d, c); if (l > 4.5) P(a + i * l, y + n * .35, b + q(g + i + 50) * 2 + d, l - .8, n * .3, .3, i % 2 ? PAPIER : teinte(c, .65)); } };
  K.lampe = (a, y, b, k = 1, c = S.abat) => { P(a + 3 * k, y, b + 3 * k, 5 * k, 1.2, 5 * k, S.bois2); P(a + 4.4 * k, y + 1.2, b + 4.4 * k, 2.2 * k, 8 * k, 2.2 * k, LAITON); P(a, y + 8 * k, b, 11 * k, 4.4 * k, 11 * k, c); P(a + 1.4 * k, y + 12.4 * k, b + 1.4 * k, 8.2 * k, 3.6 * k, 8.2 * k, teinte(c, 1.1)); };
  K.cadre = (a, y, b, w = 8, h = 10, c = S.bois2) => { P(a, y, b, w, h, 1.6, c); P(a + 1.4, y + 1.4, b + 1.6, w - 2.8, h - 2.8, .4, PAPIER); P(a + w * .36, y + h * .25, b + 2, w * .3, h * .38, .3, '#5d5348'); };
  K.tasse = (a, y, b, c = FAIENCE) => { P(a, y, b, 3.6, 4, 3.6, c); P(a + .7, y + 3.7, b + .7, 2.2, .5, 2.2, '#3a2a1c'); P(a + 3.6, y + 1, b + 1.2, 1.2, 2, 1.2, c); };
  K.assiette = (a, y, b, c = FAIENCE) => { P(a + 1, y, b, 8, .9, 10, c); P(a, y, b + 1, 10, .9, 8, c); P(a + 2.4, y + .7, b + 2.4, 5.2, .5, 5.2, '#8fa3b4'); };
  K.plante = (a, y, b, k = 1, vert = '#4c6636') => { P(a + 1.6 * k, y, b + 1.6 * k, 6 * k, 5 * k, 6 * k, '#97533a'); P(a + k, y + 5 * k, b + k, 7.2 * k, 1.8 * k, 7.2 * k, '#a8624a'); for (let i = 0; i < 5; i++) P(a + (q(i + 70) * 6 - .5) * k, y + (6 + q(i + 71) * 5) * k, b + (q(i + 72) * 6 - .5) * k, 4 * k, 4.5 * k, 4 * k, teinte(vert, .8 + (i % 3) * .2)); };
  // chaise de bois ; s : côté de son dossier dans le repère du meuble
  K.chaise = (a, b, s = 'N', c = S.bois, coussin = S.second) => {
    const e = 14; K.pieds(a, b, e, e, 16, 2, teinte(c, .8)); P(a, 15, b, e, 2, e, c); if (coussin) P(a + 1.4, 17, b + 1.4, e - 2.8, 1.4, e - 2.8, coussin); const lat = s === 'N' || s === 'S', z = s === 'N' ? b : b + e - 2, x = s === 'W' ? a : a + e - 2;
    for (const i of [0, 4, 8, 12]) { const fin = i === 0 || i === 12; if (lat) P(a + i, 17, z, 2, fin ? 20 : 15, 2, fin ? c : teinte(c, 1.12)); else P(x, 17, b + i, 2, fin ? 20 : 15, 2, fin ? c : teinte(c, 1.12)); }
    if (lat) P(a, 31, z - .2, e, 3.4, 2.4, teinte(c, 1.1)); else P(x - .2, 31, b, 2.4, 3.4, e, teinte(c, 1.1));
  };
  // linge plié
  K.pile = (a, y, b, w, d, n, l = DRAPS) => { for (let i = 0; i < n; i++) P(a + (i % 2) * .6, y + i * 2, b, w, 1.8, d, l[Math.floor(q(i + 77) * l.length)]); };
  K.sang = (a, y, b, w, d, s = 80) => { for (let i = 0; i < 4; i++) P(a + q(s + i) * w * .6, y, b + q(s + i + 5) * d * .6, 3 + q(s + i + 9) * w * .4, .5, 3 + q(s + i + 14) * d * .4, i % 2 ? SANG : '#45100e'); };
  return K;
}
