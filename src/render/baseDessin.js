// La base vue en coupe, comme une maison de poupée, en gros pixels (canvas 2D, un pixel du dessin = plusieurs pixels d'écran).
//   planBase(L, H, zone { x, y, l, h }) → { x, y (coin haut gauche de la maison), pieces: { id: [x, y, l, h] } } : la maison posée dans la zone, au centre et en bas
//   dessinerBase(ctx, L, H, plan, b (base.js), t (s), heure (0 à 24), chien) : une image complète
//   icone(nom, taille) → <canvas> : matériaux, produits, points
import { production } from '../sim/base.js';

const LARG = 216, ETAGE = 34, DALLE = 3, TOIT = 36, MUR = 4;
export const MAISON = { l: LARG + MUR * 2 + 16, h: TOIT + (ETAGE + DALLE) * 4 + 5 };   // place à prévoir, avec le débord du toit
// étage (0 : grenier), début, largeur
const PLACES = { radio: [0, 60, 96], dortoir: [1, 0, 216], infirmerie: [2, 0, 101], potager: [2, 104, 112], armurerie: [3, 0, 104], entrainement: [3, 107, 109], atelier: [4, 0, 122], chenil: [4, 125, 91] };

export function planBase(L, H, zone = { x: 0, y: 0, l: L, h: H }) {
  const x = Math.round(zone.x + (zone.l - LARG) / 2), y = Math.round(zone.y + zone.h - (MAISON.h - 1)), pieces = {};
  for (const id in PLACES) {
    const [e, dx, l] = PLACES[id];
    pieces[id] = e === 0 ? [x + dx, y + 8, l, TOIT - 8] : [x + dx, y + TOIT + DALLE + (e - 1) * (ETAGE + DALLE), l, ETAGE];
  }
  return { x, y, sol: y + TOIT + DALLE + 3 * (ETAGE + DALLE) - 1, pieces };
}

const h01 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const mele = (a, b, k) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
// Ciel selon l'heure : [heure, haut, bas, ville lointaine]
const CIELS = [[0, '#0b0f1e', '#1b2036', '#11152a'], [5, '#141a30', '#3a3048', '#1a1c34'], [6.5, '#4a4a70', '#d98a62', '#4b3b55'], [9, '#7f98a8', '#c3c4b4', '#6f7f88'], [16, '#7c93a3', '#cdbf9f', '#6d7a80'], [19, '#4b3f62', '#d9724a', '#45334b'], [21, '#131830', '#3b2c46', '#191a31'], [24, '#0b0f1e', '#1b2036', '#11152a']];
function ciel(h) { let i = 0; while (i < CIELS.length - 2 && CIELS[i + 1][0] <= h) i++; const a = CIELS[i], b = CIELS[i + 1], k = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(j => mele(a[j], b[j], k)); }

export function dessinerBase(ctx, L, H, plan, b, t, heure = 12, chien = false) {
  const R = (x, y, l, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(l), Math.round(h)); };
  const A = (a, f) => { ctx.globalAlpha = a; f(); ctx.globalAlpha = 1; };
  const nuit = heure < 6 || heure > 20, sol = plan.sol, [haut, bas, loin] = ciel(heure), X = plan.x, Y = plan.y;

  // ---------- dehors ----------
  const bandes = 14; for (let i = 0; i < bandes; i++) R(0, sol * i / bandes, L, sol / bandes + 1, mele(haut, bas, i / (bandes - 1)));
  if (nuit) for (let i = 0; i < 50; i++) if (h01(i + 9) + Math.sin(t * 1.3 + i) * .15 > .3) R(h01(i) * L, h01(i + 50) * sol * .6, 1, 1, '#aab2cc');
  for (let i = 0; i < 5; i++) { const l = 40 + h01(i) * 50, x = (h01(i + 3) * L + t * (1 + h01(i + 7))) % (L + l) - l, y = 12 + h01(i + 11) * sol * .3; A(.22, () => { R(x, y, l, 4, loin); R(x + 8, y - 3, l * .5, 3, loin); R(x + 4, y + 4, l * .7, 2, loin); }); }
  // la ville au loin, puis les maisons du quartier
  const pres = mele(loin, '#0a0a10', .35);
  for (let x = -4, i = 0; x < L; i++) { const l = 9 + Math.floor(h01(i + 20) * 14), h = 24 + h01(i + 40) * 62; R(x, sol - h, l, h, loin); if (h > 70) R(x + l / 2, sol - h - 9, 1, 9, loin); for (let k = 0; k < 7; k++) if (h01(i * 7 + k) > (nuit ? .84 : .97)) R(x + 2 + h01(i + k) * (l - 4), sol - h + 5 + k * 6, 1, 2, '#d9b56a'); x += l + 1; }
  for (let x = -10, i = 0; x < L; i++) { const l = 26 + Math.floor(h01(i + 60) * 14), h = 17 + h01(i + 80) * 12; R(x, sol - h, l, h, pres); for (let k = 0; k < 6; k++) R(x + k * 2, sol - h - k, l - k * 4, 1, pres); R(x + l * .7, sol - h - 8, 3, 5, pres); x += l + 3; }
  // les zombies derrière la clôture
  for (let i = 0; i < 7; i++) { const v = (h01(i) - .5) * 5, x = ((h01(i + 5) * L + t * v) % (L + 20) + L + 20) % (L + 20) - 10, y = sol - 14 - (i % 2), c = mele(pres, '#000000', .45), s = Math.sin(t * 2.2 + i * 2) > 0 ? 1 : 0; R(x + 1, y, 3, 3, c); R(x, y + 3, 5, 6, c); R(v < 0 ? x - 3 : x + 5, y + 4, 3, 1, c); R(x + s, y + 9, 2, 5, c); R(x + 3 - s, y + 9, 2, 5, c); }
  for (let x = -2; x < L; x += 5) { const g = h01(x + 3) * 3; R(x, sol - 11 - g, 4, 11 + g, x % 3 ? '#3b3029' : '#453830'); } R(0, sol - 8, L, 1, '#2c231e'); R(0, sol - 3, L, 1, '#2c231e');
  R(0, sol, L, 3, nuit ? '#263021' : '#3d4a2c'); R(0, sol + 3, L, H - sol, '#2a211d');
  for (let i = 0; i < 70; i++) R(h01(i + 200) * L, sol + 6 + h01(i + 300) * (H - sol), 2 + (i % 3), 1, i % 2 ? '#3a2e28' : '#201916');

  // la cour : baril qui brûle à gauche, pick-up à droite
  const feu = X - 26; R(feu, sol - 9, 8, 9, '#4a4038'); R(feu, sol - 7, 8, 1, '#2f2823'); for (let i = 0; i < 5; i++) { const f = (t * 1.6 + i / 5) % 1; R(feu + 1 + (i * 3 % 6) + Math.sin(t * 5 + i), sol - 10 - f * 9, 2, 3 - f * 2, f < .4 ? '#ffd76a' : '#e8733b'); }
  A(.05 + Math.sin(t * 7) * .01, () => { for (let i = 1; i < 7; i++) R(feu + 4 - i * 4, sol - 12 - (7 - i) * 3, i * 8, 12 + (7 - i) * 3, '#ff9a4a'); });
  const pk = X + LARG + 9; R(pk, sol - 9, 36, 5, '#a8342d'); R(pk + 9, sol - 15, 13, 6, '#a8342d'); R(pk + 11, sol - 14, 4, 4, '#8fb0b8'); R(pk + 16, sol - 14, 4, 4, '#8fb0b8'); R(pk + 34, sol - 8, 2, 2, '#ffe9a0'); for (const q of [5, 26]) { R(pk + q, sol - 5, 6, 5, '#17161a'); R(pk + q + 2, sol - 3, 2, 1, '#8a8a90'); }

  // ---------- la maison ----------
  const BOIS = '#6d5444', BOISC = '#836854', OMBRE = '#2b211c', bardage = nuit ? '#5f5a58' : '#8c8478';
  // toit : deux pentes ; la cheminée et l'antenne
  R(X + 30, Y - 1, 9, 20, '#6a3a30'); R(X + 29, Y - 2, 11, 2, '#4c2a24');
  for (let i = 0; i < TOIT + 2; i++) { const l = 44 + i * 5.1; R(X + LARG / 2 - l / 2, Y + i, l, 1, i % 4 === 3 ? '#352b2c' : '#443839'); }
  R(X - 9, Y + TOIT, LARG + 18, DALLE, '#2f2627');
  R(X - MUR, Y + TOIT + DALLE, LARG + MUR * 2, sol - Y - TOIT - DALLE, bardage); for (let y = Y + TOIT + DALLE + 3; y < sol; y += 3) R(X - MUR, y, LARG + MUR * 2, 1, mele(bardage, '#000000', .25));
  R(X - MUR - 2, sol, LARG + MUR * 2 + 4, ETAGE + DALLE + 5, '#57504c'); for (let i = 0; i < 26; i++) R(X - MUR - 2 + h01(i) * (LARG + 6), sol + (i * 7 % 38), 6, 1, '#48423f');   // fondations
  // porche
  R(X - MUR - 14, sol - 30, 14, 2, '#3a3031'); R(X - MUR - 13, sol - 28, 2, 28, '#b9ab93'); R(X - MUR - 14, sol - 4, 14, 4, '#7b6a58'); R(X - MUR - 18, sol - 2, 5, 2, '#7b6a58');
  R(X, Y + TOIT + DALLE, LARG, sol - Y - TOIT - DALLE + ETAGE + 1, OMBRE);
  const nr = b.pieces.radio.n; if (nr) { const ax = X + 158, ay = Y + 14; R(ax, ay - 16 - nr * 3, 1, 16 + nr * 6, '#9a9aa0'); for (let i = 0; i <= nr; i++) R(ax - 5 + i, ay - 15 - nr * 3 + i * 4, 11 - i * 2, 1, '#b9b9c0'); if (nr > 1) { R(ax + 6, ay - 2, 6, 6, '#c9c9cf'); R(ax + 8, ay, 4, 2, '#6a6a72'); } if (t % 1.6 < .8) R(ax, ay - 17 - nr * 3, 1, 1, '#ff4a3a'); }

  // ---------- les pièces ----------
  function lampe(x, y, h, c = '#ffd38a') { R(x, y, 1, 4, '#1c1613'); R(x - 2, y + 4, 5, 2, '#2f2a28'); R(x - 1, y + 6, 3, 1, '#fff3cf'); A(.1, () => { for (let i = 0; i < 9; i++) R(x - 4 - i * 3, y + 7 + i * 3, 9 + i * 6, 3, c); }); A(.05, () => { for (let i = 0; i < 3; i++) R(x - 22 - i * 9, y + i * 3, 45 + i * 18, h - i * 3, c); }); }
  function gens(x, y, i, geste = 0) {                // debout, 5 × 13 ; y : le sol. geste 1 : il travaille
    const veste = ['#7d4a3a', '#4a6a7a', '#6b7a45', '#8a7a4a', '#6a4a72', '#4f5f8a'][i % 6], cheveux = ['#2c201b', '#a77b45', '#5a3323', '#1d1a1d', '#8a8784'][i % 5], bras = geste && Math.sin(t * 6 + i) > 0 ? 1 : 0;
    R(x + 1, y - 13, 3, 1, cheveux); R(x + 1, y - 12, 3, 3, '#d9a883'); R(x + 1, y - 12, 1, 2, cheveux); R(x, y - 9, 5, 5, veste); R(x + 4, y - 8 - bras, 3, 1, '#d9a883'); R(x + 1, y - 4, 1, 4, '#2c3040'); R(x + 3, y - 4, 1, 4, '#2c3040');
  }
  const caisse = (x, y, l, h, c = '#8a6844') => { R(x, y - h, l, h, c); R(x, y - h, l, 1, mele(c, '#ffffff', .2)); R(x, y - 1, l, 1, mele(c, '#000000', .35)); R(x + l / 2 - 1, y - h + 1, 1, h - 2, mele(c, '#000000', .2)); };
  const etagere = (x, y, l, objets) => { R(x, y, l, 1, '#4a382c'); objets.forEach(([dx, h, c]) => R(x + dx, y - h, 3, h, c)); };

  function piece(id, x, y, l, h) {
    const n = b.pieces[id].n, s = y + h, qui = b.survivants.findIndex(q => q.piece === id);
    if (!n) {                                        // à l'abandon : papier déchiré, gravats, planches aux fenêtres
      R(x, y, l, h, '#221b1a'); for (let i = 0; i < l / 9; i++) R(x + h01(i + l) * (l - 6), y + 3 + h01(i + l + 9) * (h - 12), 4 + h01(i) * 5, 2 + h01(i + 4) * 4, i % 2 ? '#2c2322' : '#1a1414');
      R(x, s - 2, l, 2, '#3a2d27'); for (let i = 0; i < l / 14; i++) { const q = 3 + h01(i + 30 + l) * 6; R(x + 4 + h01(i + 70 + l) * (l - 14), s - 2 - q / 2, q, q / 2, '#3b322f'); }
      R(x + l * .7, y + h * .4, 9, 1, '#4a382c'); R(x + l * .7 - 1, y + h * .4 + 4, 10, 1, '#4a382c');
      return;
    }
    const [mur, plinthe] = { radio: ['#4f4a44', '#3d3833'], dortoir: ['#5a4a4c', '#46383b'], infirmerie: ['#6e7d78', '#53635f'], potager: ['#54604a', '#3f4a38'], armurerie: ['#5b5046', '#463c34'], entrainement: ['#70503f', '#573c30'], atelier: ['#4b4c50', '#393a3f'], chenil: ['#575248', '#443f37'] }[id];
    R(x, y, l, h, mur); R(x, s - 11, l, 9, plinthe); R(x, s - 12, l, 1, mele(plinthe, '#000000', .3)); R(x, s - 2, l, 2, '#7a5d47'); for (let i = 0; i < l; i += 9) R(x + i, s - 2, 1, 2, '#5c4535');
    s2[id](x, y, l, h, n, s - 2, qui);
    lampe(x + l * (l > 120 ? .28 : .5), y, h - 2); if (l > 120) lampe(x + l * .74, y, h - 2);
  }
  const s2 = {
    radio(x, y, l, h, n, s, qui) {
      R(x + 34, y + 5, 22, 10, '#c9b98e'); R(x + 37, y + 7, 6, 3, '#8fa06a'); R(x + 45, y + 9, 8, 4, '#7fa0ac'); R(x + 48, y + 8, 1, 1, '#d03a2e');   // plan de la ville
      R(x + 26, s - 8, 42, 2, '#6d5038'); R(x + 28, s - 6, 2, 6, '#4a3626'); R(x + 64, s - 6, 2, 6, '#4a3626');
      for (let i = 0; i <= n; i++) { const q = x + 29 + i * 10; R(q, s - 14, 8, 6, '#2d3a35'); R(q + 1, s - 13, 3, 3, i % 2 ? '#e0b13a' : '#6ad08a'); R(q + 5, s - 13, 1, 1, Math.sin(t * 5 + i * 2) > 0 ? '#ff5a3a' : '#5a1a14'); R(q + 5, s - 11, 2, 1, '#9a9a90'); }
      if (n > 1) { R(x + 74, s - 16, 9, 16, '#3a3f44'); for (let i = 0; i < 4; i++) R(x + 76, s - 14 + i * 3, 5, 1, Math.sin(t * 4 + i * 1.7) > 0 ? '#7fe0a0' : '#2f5a40'); }
      if (n > 2) { R(x + 12, s - 13, 11, 8, '#22262a'); R(x + 13, s - 12, 9, 6, '#1f5a3a'); const q = Math.floor(t * 3) % 9; R(x + 13 + q, s - 12, 1, 6, '#6affa0'); caisse(x + 11, s, 13, 5); }
      R(x + 47, s - 5, 6, 1, '#3a2a20'); R(x + 49, s - 4, 1, 4, '#3a2a20');
    },
    dortoir(x, y, l, h, n, s) {
      R(x + 86, s - 1, 44, 1, '#8a3a36'); R(x + 88, s - 1, 40, 1, '#a84a40');   // tapis
      for (const [q, c] of [[14, '#b9a97e'], [108, '#8fa0a8'], [178, '#b98a6a']]) { R(x + q, y + 8, 7, 9, c); R(x + q + 1, y + 10, 5, 3, mele(c, '#000000', .3)); }
      for (let i = 0; i < 3; i++) {
        const q = x + 8 + i * 58 + (i > 1 ? 14 : 0), la = i < n, couv = ['#7a3b3b', '#3f5f6f', '#6a6f3f'][i];
        if (!la) { A(.5, () => { R(q, s - 1, 30, 1, '#3a2d27'); }); continue; }
        R(q, s - 7, 32, 2, '#5a4030'); R(q, s - 13, 2, 13, '#5a4030'); R(q + 30, s - 9, 2, 9, '#5a4030'); R(q + 2, s - 10, 28, 3, '#d8d0c0'); R(q + 11, s - 11, 19, 4, couv); R(q + 3, s - 11, 6, 2, '#f0eadc');
        const p = b.survivants[i];
        if (p && nuit && !p.piece) { R(q + 5, s - 13, 4, 3, '#d9a883'); R(q + 5, s - 14, 3, 1, '#2c201b'); if (t % 3 < 2) R(q + 10 + t % 3, s - 17 - t % 3 * 2, 2, 1, '#dfe6ff'); }
        else if (p && !p.piece) gens(q + 36, s, i);
        caisse(q + 34 + (p && !p.piece ? 9 : 0), s, 6, 5, '#6a5644');
      }
      R(x + 199, s - 19, 14, 19, '#5c6468'); R(x + 206, s - 18, 1, 17, '#41484b'); R(x + 204, s - 11, 1, 2, '#c9c9c9');
    },
    infirmerie(x, y, l, h, n, s, qui) {
      R(x + 8, y + 7, 14, 10, '#d9e0da'); R(x + 14, y + 8, 2, 7, '#c63a34'); R(x + 12, y + 10, 6, 2, '#c63a34');
      const lit = q => { R(q, s - 7, 27, 2, '#aeb8b8'); R(q + 2, s - 5, 1, 4, '#7a8484'); R(q + 24, s - 5, 1, 4, '#7a8484'); R(q + 1, s - 9, 25, 2, '#eef2ee'); R(q + 1, s - 11, 6, 2, '#ffffff'); R(q + 12, s - 10, 14, 3, '#7fb0a8'); };
      lit(x + 6); R(x + 37, s - 20, 1, 20, '#b9c4c4'); R(x + 35, s - 20, 5, 1, '#b9c4c4'); R(x + 34, s - 18, 3, 5, '#d98a8a');
      R(x + 46, s - 8, 18, 1, '#c9d0cc'); R(x + 47, s - 7, 1, 7, '#8a9494'); R(x + 62, s - 7, 1, 7, '#8a9494');
      const p = production(b, 'infirmerie'); for (let i = 0; i < p.n; i++) { R(x + 48 + i * 5, s - 11, 4, 3, '#f4efe2'); R(x + 49 + i * 5, s - 10, 2, 1, '#c63a34'); }
      if (n > 1) { etagere(x + 44, y + 13, 24, [[1, 4, '#a84a40'], [6, 3, '#e0e4da'], [11, 5, '#5f8a9a'], [16, 3, '#d8b45a']]); }
      if (n > 2) lit(x + 70); else caisse(x + 82, s, 12, 8, '#7d8a86');
      if (qui >= 0) gens(x + 54, s, qui, 1);
    },
    potager(x, y, l, h, n, s, qui) {
      const p = production(b, 'potager'), bacs = 1 + n;
      for (let i = 0; i < bacs; i++) {
        const q = x + 8 + i * 23; R(q, s - 7, 20, 5, '#6a4a34'); R(q, s - 7, 20, 1, '#3a2a1e'); R(q + 1, s - 2, 2, 2, '#4a3424'); R(q + 17, s - 2, 2, 2, '#4a3424');
        const pousse = Math.max(.25, Math.min(1, (p.n + p.part) / p.max * bacs - i + .35));
        for (let k = 0; k < 5; k++) { const g = Math.round((3 + (k * 7 + i) % 3 * 1.6) * pousse), v = Math.sin(t * 1.4 + k + i) > .6 ? 1 : 0; R(q + 2 + k * 4, s - 7 - g, 1, g, '#3f7a3a'); R(q + 1 + k * 4 + v, s - 7 - g, 3, 2, k % 2 ? '#6fb04a' : '#5a9a44'); if (pousse > .9 && k % 2) R(q + 2 + k * 4, s - 5 - g, 2, 2, '#d8452e'); }
        if (n > 1) { R(q + 1, y + 11, 18, 1, '#c9a0ff'); A(.12, () => R(q, y + 12, 20, h - 21, '#c080ff')); }
      }
      if (n > 2) etagere(x + 78 + 8, y + 9, 20, [[1, 4, '#c9663a'], [6, 4, '#6f9a4a'], [11, 4, '#c9a23a'], [16, 4, '#b03a3a']]);
      else caisse(x + l - 14, s, 11, 7);
      if (qui >= 0) gens(x + 26 + Math.sin(t * .4) * 12, s, qui, 1);
    },
    armurerie(x, y, l, h, n, s) {
      R(x + 8, y + 6, 62, 14, '#7d6448'); for (let i = 0; i < 15; i++) R(x + 10 + i * 4, y + 8 + i % 3 * 4, 1, 1, '#5a4632');
      const fusil = (q, r, long) => { R(q, r, long, 2, '#24262a'); R(q, r + 1, 6, 3, '#6a4128'); R(q + 9, r + 2, 2, 2, '#24262a'); };
      R(x + 12, y + 8, 1, 10, '#b9bec4'); R(x + 15, y + 8, 1, 10, '#8d9298');   // barres de fer
      if (n > 1) { R(x + 22, y + 9, 8, 2, '#3a3d44'); R(x + 22, y + 10, 3, 4, '#24262a'); R(x + 33, y + 9, 8, 2, '#3a3d44'); R(x + 33, y + 10, 3, 4, '#24262a'); }
      if (n > 2) { fusil(x + 45, y + 8, 22); fusil(x + 45, y + 14, 22); }
      R(x + 10, s - 8, 56, 2, '#7a5a3c'); R(x + 12, s - 6, 3, 6, '#54402c'); R(x + 61, s - 6, 3, 6, '#54402c'); R(x + 20, s - 10, 7, 2, '#4a4f55'); R(x + 46, s - 11, 9, 3, '#4f5f3a');
      caisse(x + 74, s, 13, 8, '#56603f'); if (n > 1) caisse(x + 76, s - 8, 10, 6, '#56603f'); caisse(x + 90, s, 11, 6, '#56603f');
    },
    entrainement(x, y, l, h, n, s) {
      R(x + 24, y, 1, 7, '#2c2c30'); const b0 = Math.sin(t * 1.1) * 1.2; R(x + 21 + b0, y + 7, 7, 15, '#9a3a30'); R(x + 21 + b0, y + 10, 7, 1, '#6a231d'); R(x + 21 + b0, y + 18, 7, 1, '#6a231d');
      R(x + 40, s - 2, 30, 2, '#3f6a7a'); R(x + 40, s - 2, 30, 1, '#5a8a9a');
      R(x + 76, s - 17, 7, 9, '#c9b27c'); R(x + 78, s - 20, 3, 3, '#c9b27c'); R(x + 79, s - 8, 1, 8, '#6a5038'); R(x + 78, s - 14, 3, 3, '#c63a34'); R(x + 79, s - 13, 1, 1, '#ffffff');
      if (n > 1) { R(x + 44, s - 8, 20, 1, '#a8acb0'); R(x + 43, s - 11, 3, 7, '#2f3238'); R(x + 62, s - 11, 3, 7, '#2f3238'); R(x + 48, s - 5, 12, 2, '#5a3a30'); R(x + 50, s - 3, 1, 1, '#2f3238'); R(x + 58, s - 3, 1, 1, '#2f3238'); }
      if (n > 2) { R(x + 92, s - 17, 7, 9, '#c9b27c'); R(x + 94, s - 20, 3, 3, '#c9b27c'); R(x + 95, s - 8, 1, 8, '#6a5038'); R(x + 94, s - 14, 3, 3, '#c63a34'); R(x + 42, y + 8, 22, 6, '#e0d8c4'); R(x + 44, y + 10, 18, 1, '#8a3a34'); R(x + 44, y + 12, 12, 1, '#6a6a6a'); }
    },
    atelier(x, y, l, h, n, s, qui) {
      R(x + 8, y + 7, 44, 12, '#6a5a48'); for (let i = 0; i < 8; i++) { const q = x + 11 + i * 5; R(q, y + 9, 1, 7, i % 2 ? '#a8acb0' : '#8a5a34'); R(q - 1, y + 9, 3, 2, i % 3 ? '#b9bec4' : '#c0862f'); }   // outils
      R(x + 14, s - 8, 58, 2, '#7a5a3c'); R(x + 16, s - 6, 3, 6, '#54402c'); R(x + 67, s - 6, 3, 6, '#54402c');
      for (let i = 0; i < n; i++) { const q = x + 20 + i * 15, m = qui >= 0 && Math.sin(t * 4 + i) > 0 ? 1 : 0; R(q, s - 16, 5, 8, '#4f6a5a'); R(q + 1, s - 18 + m, 3, 3, '#b9bec4'); R(q + 5, s - 15 + m * 2, 4, 1, '#b9bec4'); }   // presses
      const p = production(b, 'atelier'); for (let i = 0; i < p.n; i++) { R(x + 78 + i % 5 * 3, s - 3 - Math.floor(i / 5) * 5, 2, 2, '#d8a83a'); R(x + 78 + i % 5 * 3, s - 5 - Math.floor(i / 5) * 5, 2, 2, '#c63a34'); }
      R(x + 98, s - 12, 9, 12, '#3f5a6a'); R(x + 98, s - 9, 9, 1, '#2c404c'); R(x + 98, s - 4, 9, 1, '#2c404c'); caisse(x + 109, s, 11, 7);
      if (qui >= 0) gens(x + 40, s, qui, 1);
    },
    chenil(x, y, l, h, n, s) {
      R(x + 50, s - 11, 22, 11, '#8a5a3a'); for (let i = 0; i < 7; i++) R(x + 48 + i * 1.8, s - 11 - i, 26 - i * 3.6, 1, '#5a3a2a'); R(x + 56, s - 8, 9, 8, '#241a16'); R(x + 57, s - 13, 7, 2, '#d8c89a');
      R(x + 8, s - 2, 7, 2, '#a8acb0'); R(x + 9, s - 3, 5, 1, '#8a4a2a');
      if (n > 1) { R(x + 78, s - 15, 1, 15, '#8a8e94'); R(x + 74, s - 15, 10, 1, '#8a8e94'); R(x + 75, s - 14, 8, 6, '#c9b27c'); }   // mannequin à mordre
      if (n > 2) { R(x + 10, y + 7, 16, 9, '#7d6448'); for (let i = 0; i < 3; i++) R(x + 12 + i * 5, y + 9, 3, 4, ['#d8a83a', '#c9c9cf', '#b0703a'][i]); }
      if (chien) berger(x + 24 + (Math.sin(t * .35) > .2 ? Math.sin(t * .7) * 9 : 0), s, Math.cos(t * .7) < 0, Math.sin(t * .35) > .2);
    },
  };
  function berger(x, y, gauche, marche) {
    const m = q => (gauche ? 14 - q : q), P = (q, r, l, h, c) => R(x + (gauche ? m(q) - l : q), y - r, l, h, c), j = marche && Math.sin(t * 9) > 0 ? 1 : 0;
    // selle noire, poitrail fauve, museau noir, queue basse : un berger, pas une biche
    P(3 - j, 3, 2, 3, '#a06a34'); P(9 + j, 3, 2, 3, '#a06a34'); P(5, 3, 1, 3, '#7a4f26'); P(8, 3, 1, 3, '#7a4f26');
    P(2, 8, 10, 5, '#b07a3e'); P(2, 9, 8, 3, '#1a1614'); P(10, 11, 5, 5, '#b07a3e'); P(10, 11, 2, 2, '#1a1614'); P(10, 13, 2, 2, '#1a1614'); P(13, 12, 1, 1, '#1a1614'); P(13, 10, 1, 1, '#f0e0c0'); P(15, 9, 2, 2, '#1a1614');
    const q = Math.sin(t * 8) > 0 ? 1 : 0; P(0, 8 + q, 2, 2, '#1a1614'); P(-1, 6 + q, 2, 3, '#1a1614');
  }
  for (const id in PLACES) piece(id, ...plan.pieces[id]);
  // dalles par-dessus
  for (let e = 0; e < 4; e++) { const y = Y + TOIT + e * (ETAGE + DALLE); R(X - 1, y, LARG + 2, DALLE, BOIS); R(X - 1, y, LARG + 2, 1, BOISC); }
  R(X - 1, plan.pieces.atelier[1] + ETAGE, LARG + 2, DALLE, '#3a3431');
}

// ---------- icônes ----------
const DESSINS = {
  planches: ['.........', '.bbbbbbb.', '.bcbbbcb.', '.........', 'bbbbbbbbb', 'bcbbbbbcb', '.........', '.bbbbbbb.', '.bcbbbcb.'],
  ferraille: ['...ggg...', '.g.ggg.g.', '.ggggggg.', 'ggg...ggg', 'gg.....gg', 'ggg...ggg', '.ggggggg.', '.g.ggg.g.', '...ggg...'],
  tissu: ['.rrrrrrr.', 'rrrrrrrrr', 'rsrsrsrsr', 'rrrrrrrrr', '.rrrrrrr.', 'rrrrrrrrr', 'rsrsrsrsr', 'rrrrrrrrr', '.........'],
  graines: ['....v....', '..v.v.v..', '..vvvvv..', '...vvv...', '....v....', '....v....', '..bbbbb..', '.bbbbbbb.', '.bbbbbbb.'],
  composants: ['..j.j.j..', '.kkkkkkk.', 'jkkkkkkkj', '.kkjjjkk.', 'jkkjjjkkj', '.kkjjjkk.', 'jkkkkkkkj', '.kkkkkkk.', '..j.j.j..'],
  cartouches: ['.........', '.rr...rr.', '.rr...rr.', '.rr...rr.', '.rr...rr.', '.rr...rr.', '.jj...jj.', '.jj...jj.', '.........'],
  bandage: ['.........', '.wwwwwww.', 'wwwwrwwww', 'wwwwrwwww', 'wwrrrrrww', 'wwwwrwwww', 'wwwwrwwww', '.wwwwwww.', '.........'],
  nourriture: ['..ggggg..', '.ggggggg.', '.rrrrrrr.', '.rwwwwwr.', '.rwrrrwr.', '.rwwwwwr.', '.rrrrrrr.', '.ggggggg.', '..ggggg..'],
  points: ['....j....', '....j....', '...jjj...', 'jjjjjjjjj', '.jjjjjjj.', '..jjjjj..', '..jjjjj..', '.jjj.jjj.', '.j.....j.'],
};
const TONS = { b: '#b98a58', c: '#6a4a2e', g: '#b4b9bf', r: '#c8483c', s: '#e08a7a', v: '#7fc05a', k: '#3f7a5a', j: '#e6b84a', w: '#f2ece0' };
export function icone(nom) {
  const c = document.createElement('canvas'); c.width = c.height = 9; c.className = 'r-icone';
  const x = c.getContext('2d'); DESSINS[nom].forEach((l, r) => [...l].forEach((q, i) => { if (q !== '.') { x.fillStyle = TONS[q]; x.fillRect(i, r, 1, 1); } }));
  return c;
}
