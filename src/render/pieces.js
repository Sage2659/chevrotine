// L'habillage des pièces (interieurs.js) : sols, tapis, papiers peints et lambris, ce qui pend aux murs, escaliers. En boîtes de decor.js.
//   habit(genre, n) → { mur, motif, bas, sol } ; n : le style de la maison, une même maison garde le même papier au rez-de-chaussée et à l'étage
//   sol(B, c, r, H, S)   ·   tapis(B, t, S, v)   ·   pan(P, J, o) : la face intérieure d'une case de mur   ·   escalier(B, e, S, ouvert, HH, cave)
import { TILE_VILLE as T } from '../sim/city.js';
import { alea } from './decor.js';
import { ECRU, LAITON, METAL, METAL_2, NOIR, SANG, teinte } from './meubles.js';

const BLANC = '#b9b5a8', SANG_2 = '#45100e';
export const APPUI = 34, LINTEAU = 78, PORTE = 80;               // bas et haut des fenêtres [u]
const DEBRIS = ['#a39c88', '#8a8372', '#3a332c', '#6a5a44', '#8fa3a6'];
// mur : au choix de la maison ; motif du haut ; bas : ce qui habille le bas du mur ; sol : [façon, deux couleurs]
const H = {
  salon: { mur: ['#828768', '#8f8062', '#74827f', '#86695f', '#8a7a52'], motif: 'raies', bas: 'bois', sol: ['lames', '#5d4836', '#523f30'] },
  cuisine: { mur: ['#a9a283', '#98a18c', '#aa9a7b', '#8f9f9d'], motif: 'uni', bas: 'carreaux', sol: ['damier', '#a39c86', '#6f7f6c'] },
  chambre: { mur: ['#838998', '#93827f', '#879079', '#998e74', '#7f8d8f'], motif: 'fleurs', bas: 'blanc', sol: ['lames', '#66513d', '#5b4836'] },
  enfant: { mur: ['#86a0ad', '#a8956c', '#929f7e', '#a08a90'], motif: 'frise', bas: 'blanc', sol: ['lames', '#746048', '#69563f'] },
  bains: { mur: ['#97aba6', '#a8a28f', '#a39a9a'], motif: 'uni', bas: 'carreaux', sol: ['mosaique', '#aab0ab', '#5f6b6c'] },
  garage: { mur: ['#7d7a73'], motif: 'parpaings', bas: null, sol: ['beton', '#66645f', '#605e59'] },
  cave: { mur: ['#716d64', '#69665f'], motif: 'pierres', bas: null, sol: ['beton', '#5b5852', '#55524c'] },
  refuge: { mur: ['#7a6d57', '#6f6a58'], motif: 'lattes', bas: null, sol: ['lames', '#5b4937', '#50402f'] },
  caravane: { mur: ['#96825f', '#87775a', '#8f8a6e'], motif: 'lattes', bas: null, sol: ['damier', '#8d836a', '#7d7560'] },
  diner: { mur: ['#aa9f85'], motif: 'uni', bas: 'chrome', sol: ['damier', '#a9a297', '#343034'] },
  cuisine_pro: { mur: ['#a6aaa4'], motif: 'uni', bas: 'carreaux', sol: ['mosaique', '#8d8f89', '#70736e'] },
  epicerie: { mur: ['#a39d84'], motif: 'uni', bas: 'vert', sol: ['damier', '#9a9686', '#868270'] },
  superette: { mur: ['#a8a48f'], motif: 'uni', bas: 'vert', sol: ['damier', '#a3a094', '#8f8c80'] },
  pharmacie: { mur: ['#a3aea2'], motif: 'uni', bas: 'vert', sol: ['damier', '#b0b3a9', '#8a9a90'] },
  laverie: { mur: ['#8fa9ad'], motif: 'uni', bas: 'carreaux', sol: ['damier', '#a3b0ae', '#7f979a'] },
  bar: { mur: ['#5f453c'], motif: 'raies', bas: 'bois', sol: ['lames', '#4a382b', '#403126'] },
  armurerie: { mur: ['#6f6650'], motif: 'lattes', bas: null, sol: ['lames', '#574532', '#4c3c2b'] },
  sherif: { mur: ['#8f8a74'], motif: 'uni', bas: 'vert', sol: ['damier', '#8d8772', '#777260'] },
  quincaillerie: { mur: ['#857a5f'], motif: 'lattes', bas: null, sol: ['lames', '#665641', '#5b4c39'] },
  banque: { mur: ['#8f9a8f'], motif: 'uni', bas: 'marbre', sol: ['damier', '#a6a294', '#4d5853'] },
  bureaux: { mur: ['#8f8b7a'], motif: 'uni', bas: 'vert', sol: ['uni', '#5a5f5c', '#555a57'] },
  reserve: { mur: ['#7d7a70'], motif: 'parpaings', bas: null, sol: ['beton', '#625f59', '#5c5953'] },
  cellule: { mur: ['#7f8278'], motif: 'parpaings', bas: null, sol: ['beton', '#5f5e59', '#595853'] },
  entrepot: { mur: ['#6f4d40'], motif: 'briques', bas: null, sol: ['beton', '#62605b', '#5b5954'] },
  centre: { mur: ['#a09880'], motif: 'uni', bas: 'vert', sol: ['damier', '#a19c8a', '#8c8775'] },
};
H.palier = H.entree = H.salon;
export function habit(genre, n = 0) { const h = H[genre] || H.salon; return { ...h, mur: h.mur[Math.floor(alea(n, genre.length, 7) * h.mur.length)] }; }

export function sol(B, c, r, { sol: [facon, u, v] }) {
  const X = c * T, Z = r * T, q = i => alea(c, r, i);
  if (facon === 'damier') for (let i = 0; i < 4; i++) B.push([X + (i % 2) * 24, .2, Z + (i >> 1) * 24, 24, 1, 24, teinte((i % 2) ^ (i >> 1) ? u : v, .93 + q(i + 3) * .14)]);
  else if (facon === 'mosaique') { B.push([X, .2, Z, T, 1, T, u]); for (let i = 0; i < 8; i++) B.push([X + 3 + (i % 4) * 12 + (i > 3 ? 6 : 0), .3, Z + (i > 3 ? 27 : 3), Math.min(6, 48 - (3 + (i % 4) * 12 + (i > 3 ? 6 : 0))), 1, 6, v], [X + ((i * 12 + 9) % 48), .3, Z + (i > 3 ? 39 : 15), 6, 1, 6, v]); }
  else if (facon === 'lames') { B.push([X, .1, Z, T, .8, T, teinte(v, .6)]); for (let i = 0; i < 6; i++) { const k = q(i + 9) * 36 + 6; B.push([X, .2, Z + i * 8, k - .5, 1, 7.5, teinte(i % 2 ? u : v, .86 + q(i) * .28)], [X + k, .2, Z + i * 8, T - k, 1, 7.5, teinte(i % 2 ? v : u, .86 + q(i + 20) * .28)]); } }
  else if (facon === 'beton') { B.push([X, .2, Z, T, 1, T, q(1) < .5 ? u : v]); if (q(2) < .3) for (let i = 0; i < 4; i++) B.push([X + 5 + i * 8, 1.1, Z + 8 + q(i + 40) * 30, 10, .2, 1.2, teinte(v, .6)]); if (q(3) < .16) B.push([X + 8, 1.15, Z + 10, 25, .2, 20, teinte(v, .72)], [X + 13, 1.2, Z + 6, 14, .2, 30, teinte(v, .72)]); }
  else B.push([X, .2, Z, T, 1, T, q(1) < .5 ? u : v]);
  for (let i = 0; i < 2; i++) if (q(20 + i) < .16) { const s = q(30 + i); B.push([X + q(40 + i) * 38, 1.25, Z + q(50 + i) * 38, 4 + s * 7, .4, 4 + q(60 + i) * 6, DEBRIS[Math.floor(s * 5)]]); }   // papiers, plâtre
  if (q(70) < .035) for (let i = 0; i < 5; i++) B.push([X + alea(c, i, 71) * 36, 1.3, Z + alea(r, i, 72) * 36, 6 + alea(c + r, i) * 14, .35, 5 + alea(c - r, i) * 12, i % 2 ? SANG : SANG_2]);
}

// Un tapis [cases] : bordures emboîtées, motifs, franges aux petits côtés.
export function tapis(B, { c, r, l, p, sorte }, S, v = 0) {
  const x = c * T, z = r * T, w = l * T, d = p * T, enX = w >= d, k = (m, y, h, col) => B.push([x + m, 1.1 + y, z + m, w - 2 * m, h, d - 2 * m, col]), q = i => alea(Math.round(c * 10), Math.round(r * 10), i + v);
  const long = Math.max(w, d), court = Math.min(w, d), P = (a, b, la, lb, y, col) => B.push(enX ? [x + a, 1.1 + y, z + b, la, .3, lb, col] : [x + b, 1.1 + y, z + a, lb, .3, la, col]);   // a : le long du grand côté
  if (sorte === 'persan' || sorte === 'couloir') {
    const f = ['#5a2a2c', '#2f3f4f', '#4a4a30'][Math.floor(q(1) * 3)], o = '#a08a58', n = '#2b2422'; for (let i = 2; i < court - 2; i += 4) { P(-3, i, 3, 1.6, -.5, ECRU); P(long, i, 3, 1.6, -.5, ECRU); }
    k(0, 0, .7, n); k(3, .3, .6, o); k(5, .6, .5, teinte(f, .8)); for (let a = 9; a < long - 11; a += 8) { P(a, 7, 4, 3, .85, o); P(a, court - 10, 4, 3, .85, o); } for (let b = 12; b < court - 14; b += 8) { P(7, b, 3, 4, .85, o); P(long - 10, b, 3, 4, .85, o); } k(12, .8, .5, o); k(13.6, 1, .5, f);
    const m = long / 2, t = court / 2, e = Math.min(1, (court - 30) / 40); if (sorte === 'persan' && e > .2) { for (const [a, b, y, col] of [[26, 10, 1.3, o], [17, 17, 1.4, o], [22, 8, 1.6, n], [14, 14, 1.7, teinte(f, 1.35)], [6, 6, 1.9, o]]) P(m - a * e, t - b * e, 2 * a * e, 2 * b * e, y, col); for (const s of [-1, 1]) P(m + s * 40 * e - 3, t - 3, 6, 6, 1.3, o); } else for (let a = 24; a < long - 26; a += 16) { P(a, t - 3.4, 7, 6.8, 1.3, o); P(a + 2, t - 1.6, 3, 3.2, 1.5, n); }
  } else if (sorte === 'laine') { const f = teinte(S.tissu, 1.25); k(0, 0, 1.4, teinte(f, .72)); k(4, .4, 1.4, f); for (let i = 0; i < 9; i++) P(6 + q(i) * (long - 22), 6 + q(i + 9) * (court - 20), 6 + q(i + 20) * 7, 3 + q(i + 30) * 4, 1.7, teinte(f, .85 + q(i + 40) * .4)); }
  else if (sorte === 'jeu') { k(0, 0, .8, '#5f7048'); const g = '#55565a'; P(6, court * .3, long - 12, 9, .7, g); P(long * .3, 5, 9, court - 10, .75, g); P(long * .72, court * .3, 9, court * .64, .75, g); for (let a = 10; a < long - 14; a += 9) P(a, court * .3 + 4, 4, 1, 1.1, ECRU); for (const [a, b, col] of [[.42, .55, '#8a3f38'], [.5, .68, '#3f6b86'], [.14, .6, '#b39a4a'], [.86, .1, '#8a3f38']]) P(long * a, court * b, 9, 8, .9, col); B.push([x + w * .4, 2, z + d * .33, 7, 3, 4, '#a3322a'], [x + w * .7, 2, z + d * .5, 4, 3, 7, '#c9a13e']); }
  else if (sorte === 'natte') { k(0, 0, .6, '#8a7a55'); for (let a = 3; a < long - 3; a += 5) P(a, 0, 1.4, court, .4, '#6f6243'); }
  else if (sorte === 'bain') { k(0, 0, 1.2, '#7f9a9a'); k(3, .3, 1.3, '#a3b5b0'); }
  else { k(0, 0, .8, '#4a3a28'); k(2, .2, .8, '#6b5637'); P(long * .24, court * .42, long * .52, 1.6, 1, '#2f261b'); P(long * .3, court * .58, long * .4, 1.4, 1, '#2f261b'); }   // paillasson
}

// ---------- les murs ----------
const lignes = { bois: 33, blanc: 0, carreaux: 58, vert: 36, chrome: 40, marbre: 44 };
// P(u, y, s, largeur, hauteur, épaisseur, couleur) : u le long du mur, s depuis le mur. J : pareil, ce qui luit (le jour aux carreaux).
// o : { c, r, k, hab, genre, S, fe (fenêtre), libre (rien de haut ni d'ouvert devant), vide (rien du tout devant), HH, boutique, cave }
export function pan(P, J, { c, r, k, hab, genre, S, fe, po, libre, vide, HH, cave }) {
  const { mur: w, motif, bas } = hab, q = i => alea(c * 3 + k, r, i + 5), bande = (y0, y1, f) => { if (po) { if (y1 > PORTE) f(Math.max(y0, PORTE), y1); } else if (!fe) f(y0, y1); else { if (y0 < APPUI) f(y0, Math.min(y1, APPUI)); if (y1 > LINTEAU) f(Math.max(y0, LINTEAU), y1); } };
  const h0 = bas ? lignes[bas] : 0, haut = HH - 4; bande(0, HH, (a, b) => P(0, a, 0, T, b - a, 1.4, w));
  if (motif === 'raies') bande(h0, haut, (a, b) => { for (let i = 0; i < 4; i++) { P(1.6 + i * 12, a, 1.4, 5, b - a, .25, teinte(w, 1.13)); P(9 + i * 12, a, 1.4, 1, b - a, .25, teinte(w, .84)); } });
  else if (motif === 'fleurs') bande(h0, haut, (a, b) => { for (let y = a + 5; y < b - 5; y += 11) for (let i = 0; i < 4; i++) { const u = 4 + i * 12 + (Math.round(y / 11) % 2 ? 6 : 0); if (u < 46) { P(u, y, 1.4, 2.4, 2.4, .3, teinte(w, 1.28)); P(u + .8, y - 2.2, 1.4, .8, 2.2, .3, teinte(w, .75)); } } });
  else if (motif === 'frise') bande(h0, haut, (a, b) => { if (b > 70) { P(0, 80, 1.4, T, 9, .4, teinte(w, 1.25)); for (let i = 0; i < 4; i++) P(3 + i * 12, 82, 1.8, 5, 5, .3, ['#a3524a', '#c0a04e', '#4f7486', '#71824e'][(i + c) % 4]); } });
  else if (motif === 'lattes') bande(0, haut, (a, b) => { for (let i = 0; i < 6; i++) { P(i * 8, a, 1.4, 7.2, b - a, .5, teinte(w, .9 + q(i + 40) * .2)); } });
  else if (motif === 'briques' || motif === 'parpaings' || motif === 'pierres') {
    const [hh, l] = motif === 'briques' ? [8, 16] : motif === 'parpaings' ? [12, 24] : [13, 16]; bande(0, HH, (a, b) => { for (let y = a, j = Math.round(a / hh); y < b - 2; y += hh, j++) for (let i = -1; i < T / l; i++) { const g = motif === 'pierres' ? (q(j * 7 + i + 60) - .5) * 5 : 0, u0 = Math.max(0, i * l + (j % 2 ? l / 2 : 0) + g), u1 = Math.min(T, (i + 1) * l + (j % 2 ? l / 2 : 0) + g - .9); if (u1 - u0 > 1.5) P(u0, y, 1.4, u1 - u0, Math.min(hh - .9, b - y), .5 + (motif === 'pierres' ? q(j * 5 + i + 90) * 1.2 : 0), teinte(w, .84 + q(j * 9 + i + 30) * .32)); } });
  }
  if (po) { const k = bas === 'bois' ? S.bois3 : BLANC; if (bas) P(0, haut, 1.4, T, 4, 2.2, bas === 'bois' ? S.bois : BLANC); P(-1, 0, -13, 5, PORTE + 4, 16, k); P(T - 4, 0, -13, 5, PORTE + 4, 16, k); P(-2, PORTE - 1, -13, T + 4, 6, 16.6, k); return; }   // une porte : son chambranle
  // le bas du mur
  if (bas === 'bois') bande(0, h0, (a, b) => { P(0, a, 1.4, T, b - a, 1, S.bois2); for (let i = 0; i < 3; i++) P(1.6 + i * 16, 8, 2.4, 12.8, Math.min(20, b - 10), .8, S.bois); if (!fe || h0 < APPUI) P(0, h0 - 3, 1.4, T, 3, 2.8, S.bois3); });
  else if (bas === 'carreaux') bande(0, h0, (a, b) => { const f = genre === 'bains' ? '#a9b5af' : genre === 'laverie' ? '#9fb3b3' : '#b3ae9b'; P(0, a, 1.4, T, b - a, .7, f); for (let y = a + 8; y < b; y += 8) P(0, y, 2, T, .7, .3, teinte(f, .78)); for (let i = 1; i < 6; i++) P(i * 8, a, 2, .7, b - a, .3, teinte(f, .78)); if (b === h0) P(0, h0 - 2, 1.4, T, 3, 1.6, genre === 'bains' ? '#4f6a70' : S.cuisine); });
  else if (bas === 'vert') bande(0, h0, (a, b) => { const f = teinte('#5f7566', genre === 'sherif' || genre === 'bureaux' ? .85 : 1); P(0, a, 1.4, T, b - a, .6, f); for (let i = 0; i < 6; i++) P(i * 8, a, 2, .8, b - a, .3, teinte(f, .75)); if (b === h0) P(0, h0 - 1, 1.4, T, 2.6, 1.8, teinte(f, 1.35)); });
  else if (bas === 'chrome') bande(0, h0, (a, b) => { P(0, a, 1.4, T, b - a, .6, '#77332f'); for (let y = a + 8; y < b - 2; y += 9) P(0, y, 2, T, 1.4, .8, '#a9b0b3'); if (b === h0) { P(0, h0 - 1, 1.4, T, 2.4, 1.8, '#a9b0b3'); for (let i = 0; i < 8; i++) P(i * 6, h0 + 2, 1.4, 6, 5, .4, i % 2 ? '#b9b3a3' : NOIR); } });
  else if (bas === 'marbre') bande(0, h0, (a, b) => { P(0, a, 1.4, T, b - a, 1, '#4d5853'); P(2, a + 8, 2.4, T - 4, Math.max(2, b - a - 13), .6, '#5f6b64'); P(8, a + 12, 3, 13, .7, .2, '#8f9a92'); P(26, a + 22, 3, 15, .7, .2, '#8f9a92'); if (b === h0) P(0, h0 - 2, 1.4, T, 3, 2.4, LAITON); });
  else if (bas === 'blanc') { P(0, 0, 1.4, T, 7, 1.4, BLANC); if (!fe) P(0, 38, 1.4, T, 2, 1.4, BLANC); }
  if (bas !== 'blanc') P(0, 0, 1.4, T, 5, bas === 'bois' ? 1.8 : 1.2, bas === 'bois' ? teinte(S.bois2, .8) : bas ? BLANC : teinte(w, .6));
  if (bas || motif === 'raies') P(0, haut, 1.4, T, 4, 2.2, bas === 'bois' ? S.bois : BLANC);   // corniche

  if (fe) {                                          // la fenêtre : le jour derrière, châssis, planches ou rideaux
    J(5, APPUI + 1, .2, 38, LINTEAU - APPUI - 2, 1, k ? '#b5c2bd' : '#c9ccb8'); const B = bas === 'bois' ? S.bois3 : BLANC; P(1, APPUI - 2, 0, 5, LINTEAU - APPUI + 6, 3, B); P(T - 6, APPUI - 2, 0, 5, LINTEAU - APPUI + 6, 3, B); P(1, LINTEAU - 1, 0, T - 2, 5, 3, B); P(0, APPUI - 3, 0, T, 3, 6, B); P(22.8, APPUI, .8, 2.4, 44, 1.4, B); P(5, APPUI + 21, .8, 38, 2, 1.4, B);
    if (q(1) < .32) for (let j = 0; j < 3; j++) { P(-1 + q(j + 2) * 2, APPUI + 4 + j * 13.4, 3, T + 1, 8, 1.8, j % 2 ? '#6f5a42' : '#5d4a36'); for (const u of [3, 43]) P(u, APPUI + 7 + j * 13.4, 4.8, 1, 1, .5, NOIR); }
    else if (bas !== 'chrome' && genre !== 'garage' && !cave) { const t = S.second; P(-2, LINTEAU + 4, 3, T + 4, 1.6, 1.6, LAITON); for (const u of [-1.5, T - 9.5]) { for (let j = 0; j < 3; j++) P(u + j * 3.6, APPUI - 9, 3 + (j % 2) * 1.2, 3.8, LINTEAU - APPUI + 13, 1.6, teinte(t, j % 2 ? 1.12 : .88)); P(u, APPUI + 8, 4.6, 11, 2.4, 1.4, ECRU); } P(-1.5, LINTEAU - 5, 3.6, T + 3, 9, 2, t); for (let j = 0; j < 6; j++) P(-1 + j * 8.4, LINTEAU - 7, 3.6, 5, 3, 1.8, t); }
    if (vide && q(4) < .6 && !cave && genre !== 'caravane') { for (let j = 0; j < 8; j++) { P(7 + j * 4.4, 3, 3, 3.4, 22, 6, '#a39f92'); } P(6, 5, 4, 36, 2, 4, '#8f8b7f'); P(6, 20, 4, 36, 2, 4, '#8f8b7f'); P(42, 5, 5, 4, 2, 2, LAITON); P(44, 0, 5, 1.6, 6, 1.6, METAL_2); }   // radiateur de fonte
    return;
  }
  if (cave) { P(0, HH - 12, 2, T, 3, 3, '#735441'); P(0, HH - 18, 2, T, 2, 2, METAL_2); if (q(2) < .4) { P(20, HH - 12.6, 1.6, 4, 4.4, 4, METAL); P(21, 30, 2.4, 2, HH - 40, 2, METAL_2); } if (q(3) < .3) for (let i = 0; i < 4; i++) P(6 + q(i + 50) * 24, 4 + i * 4, 2.6, 14 - i * 2, 5, .3, teinte(w, .62)); }
  if (!libre) return;
  const a = q(6), y = 56, cadre = (u, v, l, h, cc) => { P(u, v, 1.6, l, h, 1.6, cc); P(u + 2, v + 2, 3, l - 4, h - 4, .4, '#c9c2ab'); };
  const paysage = (u, v, l, h) => { cadre(u, v, l, h, a < .1 ? LAITON : S.bois2); P(u + 3.4, v + 3.4, 3.3, l - 6.8, (h - 7) * .5, .3, ['#5f6d48', '#7a6a42', '#4f6672'][Math.floor(q(7) * 3)]); P(u + 3.4, v + 3.4 + (h - 7) * .5, 3.3, l - 6.8, (h - 7) * .5, .3, '#93a4a8'); P(u + l * .3, v + h * .42, 3.5, l * .22, h * .22, .3, '#8a4a3c'); P(u + l * .66, v + h * .4, 3.5, l * .1, h * .28, .3, '#3f4f34'); };
  const eclabousse = () => { for (let j = 0; j < 7; j++) P(8 + alea(c, j, r) * 26, 24 + alea(r, j, c) * 42, 3.4, 2.4 + alea(j, c) * 9, 2.4 + alea(j, r) * 11, .3, j % 2 ? SANG : SANG_2); P(20, 14, 3.4, 2, 22, .3, SANG_2); };
  if (a > .955) return eclabousse();
  switch (genre) {
    case 'salon': case 'entree': case 'palier': if (a < .34) paysage(11, y, 26, 20); else if (a < .5) { cadre(8, y + 4, 12, 15, S.bois2); P(11.6, y + 8, 3.3, 5, 7, .3, '#6b5d50'); cadre(26, y, 14, 18, LAITON); P(30, y + 4, 3.3, 6, 9, .3, '#5b4a48'); cadre(27, y + 21, 11, 9, S.bois2); } else if (a < .62) { P(6, 60, 1.4, 36, 2, 9, S.bois3); P(9, 54, 1.4, 2, 6, 7, S.bois2); P(37, 54, 1.4, 2, 6, 7, S.bois2); P(10, 62, 4, 5, 8, 5, '#8fa3b4'); P(20, 62, 4, 7, 5, 5, '#a3754a'); P(31, 62, 3, 6, 9, 2, S.bois2); } else if (a < .7) P(12, 44, 1.6, 22, 34, .4, teinte(w, .72)); break;   // un cadre a disparu
    case 'chambre': if (a < .26) paysage(12, y, 24, 18); else if (a < .4) { P(22.6, 60, 1.6, 2.8, 20, 1.6, S.bois2); P(17, 72, 1.6, 14, 2.8, 1.6, S.bois2); } else if (a < .55) { cadre(9, y, 13, 17, S.bois2); P(13, y + 4, 3.3, 5, 9, .3, '#6b5d50'); cadre(26, y + 2, 13, 13, S.bois2); P(29, y + 5, 3.3, 7, 6, .3, '#7a8a80'); } break;
    case 'enfant': if (a < .45) for (let i = 0; i < 4; i++) { const u = 5 + (i % 2) * 20 + q(i + 9) * 3, v = 46 + (i >> 1) * 17 + q(i + 11) * 3; P(u, v, 1.6, 15, 12, .4, '#cfcab6'); P(u + 2, v + 2, 2, 11, 2, .3, '#71824e'); P(u + 4 + i, v + 4, 2, 4, 4, .3, ['#a3524a', '#4f7486', '#c0a04e', '#8a5a7a'][i]); P(u + 11, v + 8, 2, 2.6, 2.6, .3, '#d0a840'); } else if (a < .62) { for (let i = 0; i < 6; i++) P(9 + i * 5, 58 + i * .9, 1.6, 5, 15 - i * 1.8, .8, '#8a3f38'); P(7, 56, 1.6, 2.4, 19, 1.4, ECRU); P(12, 64, 2.4, 12, 3, .3, ECRU); } break;
    case 'cuisine': if (a < .3) { P(16, 62, 1.6, 17, 24, .8, '#cfcab6'); P(17, 75, 2.4, 15, 10, .3, '#93703f'); for (let i = 0; i < 3; i++) P(18, 64 + i * 3.4, 2.4, 13, 1, .3, '#6b6555'); P(19, 67, 2.7, 4, 1.4, .3, '#a3322a'); P(23, 86, 2, 2, 2, 1, METAL); } else if (a < .55) { P(15, 64, 1.6, 18, 18, 2, S.second); P(17, 66, 3.6, 14, 14, .4, '#d0c9b2'); P(23.4, 72, 4, 1.2, 6, .3, NOIR); P(23.4, 72, 4, 5, 1.2, .3, NOIR); } else if (a < .75) { P(5, 70, 1.4, 38, 2, 8, S.bois3); for (let i = 0; i < 5; i++) { P(7 + i * 7, 72, 3, 5, 6 + (i % 2) * 2, 5, i % 2 ? '#a3754a' : '#7f8f86'); P(9 + i * 7, 64, 5, 1, 5, 1, METAL); } } break;
    case 'bains': if (a < .5) { P(8, 48, 2, 30, 1.4, 4, METAL); P(11, 28, 4, 22, 21, 1.6, S.second); P(11, 34, 5.4, 22, 2, .4, ECRU); } break;
    case 'garage': case 'reserve': case 'entrepot': case 'cave': if (a < .3) { P(6, 60, 2, 36, 3, 2, '#6f5a42'); P(10, 34, 3, 2, 28, 2, '#8f7348'); P(7, 26, 3, 8, 9, 1.6, METAL_2); P(22, 40, 3, 10, 18, 3, '#7f6f46'); P(24, 42, 5, 6, 14, .8, teinte(w, .5)); P(36, 38, 3, 2, 24, 2, '#8f7348'); P(33, 36, 3, 8, 3, 2, '#8a3f38'); } else if (a < .5) { P(14, 48, 2, 20, 26, 5, '#6d7276'); P(16, 50, 7, 16, 22, .5, '#7d8286'); P(29, 60, 7.4, 2, 4, 1, NOIR); P(23, 74, 3, 2, 22, 2, METAL_2); } else if (a < .62) { P(20, 40, 2, 9, 20, 7, '#8f3028'); P(22, 60, 3, 5, 4, 4, NOIR); } break;
    case 'refuge': if (a < .4) { P(7, 44, 2, 34, 28, .4, '#b0a587'); for (let i = 0; i < 6; i++) P(9 + i * 5, 47 + q(i + 9) * 18, 2.5, 6, 1, .3, '#7a6f58'); P(12, 47, 2.5, 1, 22, .3, '#7a6f58'); P(26, 58, 2.6, 5, 1.4, .3, '#a3322a'); P(27.6, 56, 2.6, 1.6, 5.4, .3, '#a3322a'); } else if (a < .8) { for (let g = 0; g < 4; g++) { for (let i = 0; i < 4; i++) P(6 + g * 9.6 + i * 1.9, 50, 2, .8, 9, .3, '#d0c9b2'); P(5 + g * 9.6, 54, 2.2, 9, .9, .3, '#d0c9b2'); } for (let i = 0; i < 3; i++) P(6 + i * 1.9, 38, 2, .8, 9, .3, '#d0c9b2'); } break;   // les jours comptés
    case 'caravane': if (a < .3) paysage(12, y, 22, 16); else if (a < .5) { P(17, 60, 1.6, 14, 18, .8, '#cfcab6'); P(18, 69, 2.4, 12, 8, .3, '#4f7486'); } break;
    case 'diner': if (a < .4) { P(7, 58, 1.6, 34, 20, 2, NOIR); P(9, 60, 3.6, 30, 16, .4, '#77332f'); P(12, 69, 4, 24, 3, .3, ECRU); P(15, 63, 4, 18, 3, .3, '#c0a04e'); } else if (a < .7) { cadre(6, y, 16, 20, '#a9b0b3'); P(9, y + 4, 3.3, 10, 11, .3, '#5b6f78'); cadre(27, y + 3, 14, 14, '#a9b0b3'); P(30, y + 6, 3.3, 8, 8, .3, '#7a4a40'); } break;
    case 'bar': if (a < .4) { P(6, 54, 1.6, 36, 26, 2, S.bois2); P(8, 56, 3.6, 32, 22, .4, '#5b6b6e'); P(14, 64, 4, 20, 3, .3, LAITON); } else if (a < .7) { P(19, 64, 1.6, 10, 12, 4, S.bois); P(20, 60, 3, 8, 9, 7, '#7a6246'); for (const [u, s] of [[12, 1], [29, 0]]) { P(u, 70, 6, 7, 1.8, 1.8, '#b5a98a'); P(s ? 11 : 35, 70, 6, 1.8, 9, 1.8, '#b5a98a'); } } break;   // trophée de cerf
    case 'sherif': case 'bureaux': case 'banque': if (a < .3) { P(9, 58, 1.6, 30, 20, .8, '#b0a587'); for (let i = 0; i < 5; i++) P(11, 61 + i * 3.4, 2.4, 14 + q(i) * 11, 1, .3, '#6b6555'); P(28, 68, 2.4, 9, 7, .3, '#5b6f78'); } else if (a < .55) { P(16, 62, 1.6, 16, 16, 2, NOIR); P(17.6, 63.6, 3.6, 12.8, 12.8, .4, '#d0c9b2'); P(23.4, 69.6, 4, 1.2, 5, .3, NOIR); P(23.4, 69.6, 4, 4, 1.2, .3, NOIR); } else if (a < .72) { P(8, 48, 2, 3, 34, 2, LAITON); P(11, 60, 2, 26, 20, 1, '#77332f'); for (let i = 0; i < 3; i++) P(11, 63 + i * 6, 2.4, 26, 2.6, .8, '#c5bfa9'); P(11, 70, 3, 11, 10, .6, '#35465c'); } break;
    default: if (a < .24) { P(8, 58, 1.6, 32, 19, .8, '#c5bfa9'); P(10, 68, 2.4, 28, 6, .3, '#a3322a'); P(12, 62, 2.4, 20, 2.4, .3, '#35465c'); } else if (a < .4) { P(20, 40, 2, 8, 18, 7, '#8f3028'); P(22, 58, 3, 4, 4, 4, NOIR); } else if (a < .5) { P(16, 64, 1.6, 16, 16, 2, NOIR); P(17.6, 65.6, 3.6, 12.8, 12.8, .4, '#d0c9b2'); P(23.4, 72, 4, 1.2, 5, .3, NOIR); }
  }
}

// ---------- les escaliers ----------
// e : { sorte, c, r, l, p, vers } ; ouvert(côté) : on peut s'y tenir, il faut donc une rampe ; cave : l'escalier de planches d'une cave
export function escalier(B, e, S, ouvert, HH, cave = false) {
  const x0 = e.c * T, z0 = e.r * T, x1 = x0 + e.l * T, z1 = z0 + e.p * T, enX = e.vers === 'E' || e.vers === 'W', L = (enX ? e.l : e.p) * T, W = (enX ? e.p : e.l) * T;
  const P = (a, y, b, la, h, lb, k) => B.push(e.vers === 'N' ? [x0 + b, y, z1 - a - la, lb, h, la, k] : e.vers === 'S' ? [x0 + b, y, z0 + a, lb, h, la, k] : e.vers === 'E' ? [x0 + a, y, z0 + b, la, h, lb, k] : [x1 - a - la, y, z0 + b, la, h, lb, k]);   // a : dans le sens de la montée, b : en travers
  const cotes = enX ? ['N', 'S'] : ['W', 'E'], fond = { N: 'S', S: 'N', E: 'W', W: 'E' }[e.vers], tapis = S.second;
  if (e.sorte === 'monte') {
    const n = 11, u = L / n, h = HH / n, bois = cave ? '#6f5a42' : S.bois;
    for (let i = 0; i < n; i++) {
      const a = i * u, y = (i + 1) * h; if (cave) { P(a, y - 2.6, 4, u + 1.6, 2.6, W - 8, teinte(bois, .85 + (i % 3) * .12)); } else { P(a, 0, 4, u, y - 1.8, W - 8, teinte(BLANC, .92)); P(a - 1.2, y - 2, 2.4, u + 1.2, 2, W - 4.8, S.bois3); P(a - 1.4, y, W * .27, u + .6, .5, W * .46, tapis); P(a - .5, y - h, W * .27, .6, h - 2, W * .46, teinte(tapis, .75)); P(a - 1.5, y + .1, W * .27, u + .7, .5, 1.6, LAITON); P(a - 1.5, y + .1, W * .73 - 1.6, u + .7, .5, 1.6, LAITON); }
      cotes.forEach((k, j) => {
        const b = j ? W - 4.4 : 1.6; if (cave) P(a, Math.max(0, y - 9), b, u, 8, 2.8, '#5b4936'); else { P(a, 0, b, u, y - 3, 2.8, S.bois2); if (y > 26) P(a + .8, 5, j ? b + 2.8 : b - .5, u - 1.6, y - 14, .5, S.bois); P(a, y - 4, b - .6, u, 3.4, 4, S.bois); }
        if (!ouvert(k) || y > HH - 4) return; P(a + 1, y - 1, b + .6, 1.8, 18, 1.8, cave ? bois : S.bois3); if (!cave) P(a + u / 2 + 1, y - 1, b + .6, 1.8, 18, 1.8, S.bois3); P(a - 1, y + 17 - h * .5, b - .4, u + 2, 5 + h * .5, 3.6, cave ? bois : S.bois2);
      });
    }
    if (!cave) { P(L - .4, 0, 1.6, 1.4, HH - 2, W - 3.2, S.bois2); for (let i = 0; i < 4; i++) P(L + .8, 5, 5 + i * (W - 10) / 4, .6, HH - 14, (W - 10) / 4 - 2, S.bois); }   // le dos, lambrissé
    if (!cave) cotes.forEach((k, j) => { if (!ouvert(k)) return; const b = j ? W - 6 : 0; P(-4, 0, b, 6, 36, 6, S.bois2); P(-3.4, 4, b - .4, 4.8, 24, 6.8, S.bois); P(-5, 36, b - 1, 8, 3, 8, S.bois3); P(-3, 39, b + 1, 4, 3.4, 4, S.bois3); });
    return;
  }
  if (e.sorte === 'tremie') {                        // l'escalier s'enfonce : marches de plus en plus sombres, garde-corps là où l'on tomberait
    P(0, .3, 0, L, .9, W, S.bois2); P(0, .6, 4, L, .9, W - 8, '#0b0a09'); const n = Math.round(L / 9); for (let i = 0; i < n; i++) { const f = Math.max(.06, 1 - i / (n - .5)), a = L - (i + 1) * L / n; P(a, 1.2, 5, L / n - 1.4, .7, W - 10, teinte(S.bois3, f)); P(a, 1.7, W * .27, L / n - 1.4, .4, W * .46, teinte(tapis, f)); }
    const barre = (a, b, la, lb) => { const long = Math.max(la, lb); for (let i = 3; i < long; i += 7) P(la > lb ? a + i : a + .8, 1, la > lb ? b + .8 : b + i, 1.8, 25, 1.8, S.bois3); P(a, 25, b, la, 3, lb, S.bois2); }, poteau = (a, b) => { P(a, 0, b, 5.4, 32, 5.4, S.bois2); P(a - 1, 32, b - 1, 7.4, 3, 7.4, S.bois3); };
    cotes.forEach((k, j) => { if (!ouvert(k)) return; barre(0, j ? W - 3.6 : 0, L, 3.6); poteau(L - 5, j ? W - 5.4 : 0); poteau(0, j ? W - 5.4 : 0); }); if (ouvert(fond)) { barre(0, 2, 3.6, W - 4); for (const b of [0, W - 5.4]) poteau(0, b); }
    return;
  }
  // la trappe de la cave : ouverte contre le mur, des marches raides dans le noir
  P(3, .3, 3, L - 8, 1.6, W - 6, S.bois2); P(6, 1.3, 6, L - 14, .9, W - 12, '#0b0a09'); for (let i = 0; i < 4; i++) P(9 + i * 7, 2, 8, 4, .5, W - 16, teinte('#8a7050', .9 - i * .24));
  P(L - 6, 1, 4, 3, 38, W - 8, S.bois); for (let i = 0; i < 4; i++) P(L - 6.6, 2, 5 + i * (W - 10) / 4, .8, 36, (W - 10) / 4 - 1, teinte(S.bois, 1.05 + (i % 2) * .12)); for (const y of [8, 29]) P(L - 7.6, y, 5, 1.2, 3.4, W - 10, S.bois2); P(L - 8.4, 19, W / 2 - 3, 1.6, 5, 6, METAL_2);
}
