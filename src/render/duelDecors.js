// L'habillage des trois autres cartes de sim/carteDuel.js : Le Garage, Le Motel, Le Triage. Tout en cubes, dessins originaux ; scierieMesh.js construit la carte avec.
//   DECORS_DUEL : id de la carte → decor (voir scierieMesh.js). Ce qui arrête les balles monte à 52 ou plus ; ce par-dessus quoi l'on tire ne dépasse pas 30.
import { T, CAMPS, BLANC, PEINT, MEUBLES, au, bordure, bruit, conteneur, enseigne, murs, peindreSol, poseur, sacs } from './scierieMesh.js';

const BOIS = ['#8a5a34', '#7c4f2c', '#96643c'], ACIER = '#c9ccce', NOIR = '#1f2124';
const pair = v => 2 * Math.round(v / 2);
// Un objet long dessiné une fois : u le long de sa grande dimension, v en travers.
function enLong(l, x, y, w, d) {
  const long = w >= d, p = poseur(l, x, y);
  return { L: Math.max(w, d), W: Math.min(w, d), b: (u, h, v, lu, lh, lv, c) => (long ? p(pair(u), h, pair(v), pair(lu), lh, pair(lv), c) : p(pair(v), h, pair(u), pair(lv), lh, pair(lu), c)) };
}
// Une décapotable, assez basse pour tirer par-dessus ; ouverte : sans capot, le moteur à l'air.
function cabriolet(l, x, y, w, d, [ton, fonce], ouverte = false) {
  const { L, W, b } = enLong(l, x, y, w, d), m = W * .12, n = W - 2 * m;
  for (const u of [L * .13, L * .72]) for (const v of [m - 2, W - m - 6]) { b(u, 0, v, 20, 14, 8, NOIR); b(u + 6, 4, v < W / 2 ? v - 2 : v + 8, 8, 6, 2, ACIER); }
  b(6, 4, m, L - 12, 10, n, ton); b(6, 14, m + 2, L - 12, 6, n - 4, ton); b(6, 12, m, L - 12, 2, n, fonce);
  b(L * .38, 10, m + 6, L * .36, 10, n - 12, null); b(L * .38, 8, m + 6, L * .36, 2, n - 12, '#2b2624');
  for (const v of [m + 8, W / 2 + 2]) { b(L * .5, 10, v, 12, 6, n / 2 - 10, '#e9dcc4'); b(L * .5 + 10, 10, v, 4, 14, n / 2 - 10, '#d9c9ab'); }
  b(L * .67, 10, m + 8, 8, 12, n - 16, '#e9dcc4'); b(L * .36, 20, m + 4, 2, 10, n - 8, '#9fc3cf'); b(L * .36, 28, m + 4, 2, 2, n - 8, ACIER);
  if (ouverte) { b(14, 10, m + 6, L * .22, 10, n - 12, null); b(14, 6, m + 6, L * .22, 4, n - 12, '#26282b'); b(18, 10, m + 14, L * .16, 10, n - 28, '#6d7378'); b(22, 20, m + 20, L * .1, 4, n - 40, '#c8362b'); }
  for (const u of [2, L - 6]) b(u, 4, m, 4, 6, n, ACIER); for (const v of [m + 4, W - m - 12]) { b(4, 12, v, 2, 4, 8, '#ffe9a8'); b(L - 6, 12, v, 2, 4, 8, '#b32a22'); }
}
function bidons(l, x, y, tons, etages = 1) {         // quatre fûts par étage
  const b = poseur(l, x, y);
  for (let k = 0; k < etages; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const u = i * 20 + 1, v = j * 20 + 1, h = k * 26, c = au(tons, x + i * 7 + k, y + j * 5);
    b(u + 3, h, v, 12, 24, 18, c); b(u, h, v + 3, 18, 24, 12, c); b(u + 1, h, v + 1, 16, 24, 16, c);
    for (const e of [6, 16]) b(u, h + e, v + 3, 18, 2, 12, '#2e3236'); b(u + 3, h + 24, v + 3, 12, 2, 12, '#3a3f44');
  }
}

// ---------- Le Garage ----------
function servante(l, x, y) {                         // le grand meuble à tiroirs du mécanicien
  const b = poseur(l, x, y); b(4, 0, 4, 32, 4, 32, NOIR); b(2, 4, 2, 36, 46, 36, '#b3261e'); b(2, 50, 2, 36, 4, 36, '#2e3236');
  for (let h = 10; h < 48; h += 8) { b(4, h, 36, 32, 2, 4, '#7d1812'); b(36, h, 4, 4, 2, 32, '#7d1812'); b(14, h + 4, 38, 12, 2, 2, ACIER); b(38, h + 4, 14, 2, 2, 12, ACIER); }
  b(8, 54, 10, 14, 4, 6, ACIER); b(24, 54, 20, 8, 6, 8, '#e8b62c');
}
function moteur(l, x, y) {                           // un moteur posé sur sa palette
  const b = poseur(l, x, y); for (let i = 0; i < 4; i++) b(2, 4, 2 + i * 10, 36, 4, 6, BOIS[i % 3]); for (const e of [4, 28]) b(e, 0, 2, 6, 4, 36, BOIS[1]);
  b(10, 8, 8, 20, 12, 24, '#6d7378'); b(12, 20, 10, 6, 4, 20, '#c8362b'); b(22, 20, 10, 6, 4, 20, '#c8362b'); b(6, 10, 14, 4, 8, 12, NOIR); b(30, 12, 12, 2, 6, 16, ACIER);
}
const garage = {
  autour: '#43474b', blocs: { tons: ['#d8d5cb', '#cdcabf', '#e0ddd4'], joint: '#a19e94', chapeau: '#c8362b' },
  sol: map => peindreSol(map, (x, y) => [[116, 114, 108], x % 120 === 0 || y % 120 === 0 ? .8 : 1], ({ W, H, c, u, bande, cadre, texte, camps }) => {
    camps(3); cadre(6.4 * T, 3.4 * T, 3.2 * T, 5.2 * T, 5, PEINT); for (let i = 0; i < 8; i++) for (const y of [3.4 * T - 12, 8.6 * T + 4]) bande(6.4 * T + i * 16, y, 8, 8, PEINT);
    for (const [x, y, r] of [[8, 9.3, 26], [5.6, 7.6, 15], [10.7, 2.6, 18], [12.6, 9.6, 12], [4.4, 1.9, 14]]) { c.fillStyle = 'rgba(22,20,20,.34)'; for (let i = 0; i < 9; i++) c.fillRect((x * T + (bruit(i, r) - .5) * 2 * r) * u, (y * T + (bruit(r, i) - .5) * 1.6 * r) * u, r * .9 * u, r * .5 * u); }
    texte('1', 5.6 * T, 2.3 * T, 26, BLANC); texte('2', W - 5.6 * T, H - 2.3 * T, 26, BLANC);
  }),
  meubles: { ...MEUBLES, V: (l, x, y, w, d) => cabriolet(l, x, y, w, d, ['#3f7fae', '#2d5f86'], true), C: servante, t: moteur, s: (l, x, y) => bidons(l, x, y, ['#35618a', '#a5482f', '#3e7a58']) },
  monter({ map, H, lots, fixe, plat }) {
    const l = []; murs(l, map, { haut: 124, bas: ['#2f5d7c', '#2a5570'], tons: ['#d9d4c7', '#cfcabc'], lisere: '#c8362b', poteau: '#7d8388', creux: 0 }); bordure(l, map, '#8f9294');
    const b = poseur(l, 9.6 * T, 20);                 // le rideau de fer
    b(-6, 0, 4, 6, 108, 6, '#4a5056'); b(168, 0, 4, 6, 108, 6, '#4a5056'); b(-6, 104, 2, 180, 16, 10, '#4a5056'); for (let h = 0; h < 104; h += 8) { b(0, h, 4, 168, 4, 4, '#b9bec2'); b(0, h + 4, 4, 168, 4, 2, '#9aa0a5'); } b(72, 6, 8, 24, 4, 2, NOIR);
    lots(l, 'enceinte', 4);
    plat(enseigne([['GARAGE', 26]], 150, 40, '#c8362b', '#f7f1e4'), 5.5 * T, 96); plat(enseigne([['PNEUS · VIDANGE', 15]], 150, 28, '#20303a', '#f0ece0'), 8.6 * T, 84, true);
    const v = []; cabriolet(v, 2 * T, H + 60, 160, 80, ['#c9a13a', '#a07d25']); fixe(v, 'dehors', 2); const q = []; cabriolet(q, 9 * T, H + 80, 160, 80, ['#6d7378', '#555b60'], true); fixe(q, 'dehors', 2);
    for (const [x, y] of [[7.2, 50], [7.4, 96]]) { const p = []; MEUBLES.p(p, x * T, H + y); fixe(p, 'dehors', 2); }
  },
};

// ---------- Le Motel ----------
function distributeur(l, x, y) {
  const b = poseur(l, x, y); b(3, 0, 3, 34, 54, 34, '#c23b2c'); b(3, 0, 3, 34, 4, 34, NOIR); b(3, 50, 3, 34, 4, 34, '#e9e4d6');
  b(6, 22, 36, 20, 26, 2, '#f3ead2'); b(36, 22, 6, 2, 26, 28, '#f3ead2'); for (let i = 0; i < 3; i++) for (let h = 0; h < 3; h++) { const c = ['#e8b62c', '#3f7fae', '#4f9a68'][(i + h) % 3]; b(8 + i * 6, 24 + h * 8, 38, 4, 6, 2, c); b(38, 24 + h * 8, 10 + i * 8, 2, 6, 4, c); }
  b(28, 28, 36, 6, 12, 2, NOIR); b(8, 8, 36, 18, 6, 2, NOIR);
}
function jardiniere(l, x, y) {
  const b = poseur(l, x, y); b(2, 0, 2, 36, 12, 36, '#c4623f'); b(4, 10, 4, 32, 2, 32, '#5a4030'); b(0, 10, 0, 40, 2, 4, '#d97a55'); b(0, 10, 36, 40, 2, 4, '#d97a55'); b(0, 10, 0, 4, 2, 40, '#d97a55'); b(36, 10, 0, 4, 2, 40, '#d97a55');
  for (let i = 0; i < 7; i++) { const u = 8 + 2 * Math.floor(bruit(x + i, y) * 11), v = 8 + 2 * Math.floor(bruit(y, x + i) * 11); b(u, 12, v, 4, 8 + 2 * Math.floor(bruit(i, x) * 4), 4, au(['#4f8a4a', '#5f9c52', '#437a44'], i, x)); }
}
function lit(l, x, y, w, d, v) {
  const b = poseur(l, x, y), c = v.nord ? ['#d9694f', '#c25a42'] : ['#4f8fa8', '#417c93'];
  b(0, 0, 2, w, 8, d - 4, BOIS[0]); b(2, 8, 4, w - 4, 8, d - 8, '#efe9dd'); b(24, 14, 2, w - 26, 4, d - 4, c[0]); b(w - 20, 18, 2, 6, 2, d - 4, c[1]); b(6, 16, 8, 14, 4, d - 16, '#ffffff'); b(0, 0, 2, 4, 28, d - 4, BOIS[1]);
}
function fauteuil(l, x, y) { const b = poseur(l, x, y); b(4, 0, 4, 32, 14, 32, '#7a9c5a'); b(4, 0, 4, 32, 26, 8, '#6b8b4d'); for (const u of [2, 32]) b(u, 0, 6, 6, 18, 30, '#6b8b4d'); b(10, 14, 14, 20, 2, 20, '#8db06b'); }
function transat(l, x, y) {
  const b = poseur(l, x, y); for (const v of [2, 22]) { for (const u of [2, 34]) b(u, 0, v, 2, 8, 16, ACIER); for (let i = 0; i < 9; i++) b(2 + i * 4, i < 5 ? 8 : 8 + (i - 4) * 4, v, 4, 4, 16, i % 2 ? '#f3efe4' : '#e08a3c'); }
}
function piscine(l, x, y, w, d) {                    // l'eau est peinte sur le sol ; ici, sa margelle et ses échelles
  const b = poseur(l, x, y); b(0, 0, 0, w, 4, 6, '#efe9dc'); b(0, 0, d - 6, w, 4, 6, '#efe9dc'); b(0, 0, 0, 6, 4, d, '#efe9dc'); b(w - 6, 0, 0, 6, 4, d, '#efe9dc');
  for (const u of [w * .2, w * .8 - 16]) for (const e of [0, 14]) { b(u + e, 4, 2, 2, 12, 2, ACIER); b(u + e, 14, 2, 2, 2, 12, ACIER); b(u + e, 0, 12, 2, 16, 2, ACIER); }
}
function cactus(l, x, y, h) {
  const b = poseur(l, x, y), c = '#4f7f4a', s = '#3f6b3e'; b(0, 0, 0, 16, h, 16, c); for (let i = 0; i < 16; i += 8) { b(i, 0, 16, 4, h, 2, s); b(16, 0, i, 2, h, 4, s); }
  b(-24, h * .45, 4, 24, 10, 8, c); b(-24, h * .45, 4, 8, h * .3, 8, c); b(16, h * .3, 4, 22, 10, 8, c); b(30, h * .3, 4, 8, h * .35, 8, c);
}
const PISCINE = [10, 9, 18, 13], CHAMBRES = [[7, 4], [12, 4], [17, 4]];
const motel = {
  autour: '#a08a6c', soleil: '#ffe0bd', blocs: { tons: ['#8fc4b7', '#86bbae', '#9accc0'], joint: '#74a89b', chapeau: '#f6efe2' },
  sol(map) {
    const [a, b, c1, d] = PISCINE.map(v => v * T), chambre = (x, y) => { const c = Math.floor(x / T), r = Math.floor(y / T), k = r > map.rows / 2 ? map.rows - 1 - r : r; return c >= 6 && c <= 21 && k >= 3 && k <= 6; };
    return peindreSol(map, (x, y) => {
      if (x >= a && x < c1 && y >= b && y < d) return [au([[58, 158, 178], [66, 170, 188], [50, 146, 168]], Math.floor(x / 12 + Math.sin(y / 9)), Math.floor(y / 8)), bruit(Math.floor(x / 8), Math.floor(y / 4) + 40) > .94 ? 1.35 : 1];
      if (x >= a - 44 && x < c1 + 44 && y >= b - 34 && y < d + 34) return [[206, 190, 164], x % 20 === 0 || y % 20 === 0 ? .88 : 1];   // le dallage autour du bassin
      if (chambre(x, y)) return [y < map.rows * T / 2 ? [132, 74, 62] : [62, 92, 112], (x + y) % 24 === 0 ? .9 : 1];                                                       // moquette
      return [[146, 134, 118], x % 160 === 0 || y % 160 === 0 ? .86 : 1];
    }, ({ W, H, bande, texte, camps }) => {
      camps(3); for (const [i, [x]] of CHAMBRES.entries()) { texte(String(i + 1), (x + 2) * T, 7.5 * T, 24, BLANC); texte(String(i + 4), W - (x + 2) * T, H - 7.5 * T, 24, BLANC); }
      for (const y of [2.4, 6.1]) { bande(2.8 * T, y * T, 2.4 * T, 4, BLANC); bande(W - 5.2 * T, H - y * T - 4, 2.4 * T, 4, BLANC); }
      texte('PLONGEON INTERDIT', W / 2, 8.55 * T, 13, 'rgba(120,52,40,.75)'); texte('PLONGEON INTERDIT', W / 2, 13.45 * T, 13, 'rgba(120,52,40,.75)');
    });
  },
  meubles: { ...MEUBLES, V: (l, x, y, w, d, v) => cabriolet(l, x, y, w, d, v.nord ? ['#e58fa0', '#c56f82'] : ['#58b3b0', '#3f9390']), C: distributeur, t: jardiniere, c: fauteuil, s: transat, L: lit, O: piscine },
  monter({ map, L, H, lots, fixe, plat }) {
    const l = []; murs(l, map, { haut: 76, bas: ['#d9765a', '#cf6c51'], tons: ['#f0e2c8', '#e8d8bb'], lisere: '#fffaf0', poteau: '#d9765a', creux: 0 }); bordure(l, map, '#d8c7a8', ['#d9765a', '#f6efe2']);
    const b = poseur(l, 14 * T, 6); for (const u of [-72, 64]) b(u, 0, 4, 8, 150, 8, '#5a646b'); b(-104, 92, 4, 208, 68, 12, '#20303a'); lots(l, 'enceinte', 4);
    plat(enseigne([['MOTEL', 34], ['CHAMBRES LIBRES', 13]], 200, 60, '#20303a', '#ff9a73'), 14 * T, 126); plat(enseigne([['RÉCEPTION', 16]], 120, 26, '#f6efe2', '#a94a33'), 13 * T, 62, true);
    for (const [x, y, h] of [[3, H + 70, 92], [11, H + 120, 64], [19, H + 60, 108], [25, H + 130, 72]]) { const c = []; cactus(c, x * T, y, h); fixe(c, 'dehors', 4); }
    for (const [y, h] of [[4, 84], [13, 104], [19, 60]]) { const c = []; cactus(c, L + 80 + y * 3, y * T, h); fixe(c, 'dehors', 4); }
    const v = []; cabriolet(v, 6 * T, H + 60, 150, 80, ['#e8dcc0', '#c4b592']); fixe(v, 'dehors', 2);
  },
};

// ---------- Le Triage ----------
const WAGONS = [['#9a4a33', '#7f3a27', '#b05c43'], ['#4b6e5a', '#3b5a49', '#5f856f'], ['#6b6f8a', '#565a73', '#8084a0'], ['#a07a35', '#856427', '#b8924b']];
function wagon(l, x, y, w, d, [ton, fonce, porte]) {
  const b = poseur(l, x, y), m = 4 * Math.round(w / 8); b(4, 4, 12, w - 8, 8, d - 24, '#26282b'); for (const u of [16, 44, w - 64, w - 36]) b(u, 0, 8, 20, 12, d - 16, NOIR);
  b(4, 12, 4, w - 8, 44, d - 8, ton); for (let i = 4; i < w - 4; i += 16) b(i, 12, 0, 4, 44, d, fonce); for (let i = 4; i < d - 4; i += 16) b(0, 12, i, w, 44, 4, fonce);
  b(m - 32, 12, 0, 64, 44, d, fonce); b(m - 28, 16, 0, 56, 36, d, porte); for (let i = 0; i < 9; i++) b(m - 28 + i * 6, 16 + i * 4, 0, 4, 4, d, fonce); b(m + 20, 28, 0, 4, 12, d, ACIER);
  b(0, 56, 0, w, 4, d, '#5d6367'); b(0, 60, 16, w, 4, d - 32, '#73797d'); b(8, 64, d / 2 - 8, w - 16, 4, 16, '#8a5a34');
}
const TRAVERSE = ['#4f3a2b', '#5a4231', '#46332a'];
function traverses(l, x, y) { for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) l.push(k % 2 ? { x: x + 2 + i * 13, y: k * 6, z: y + 2, w: 10, h: 6, d: 36, couleur: au(TRAVERSE, x + i, k) } : { x: x + 2, y: k * 6, z: y + 2 + i * 13, w: 36, h: 6, d: 10, couleur: au(TRAVERSE, y + i, k) }); }
function touret(l, x, y) {                           // une bobine de câble, couchée
  const b = poseur(l, x, y), rond = (h, e, c) => { b(4, h, 10, 32, e, 20, c); b(10, h, 4, 20, e, 32, c); b(6, h, 6, 28, e, 28, c); };
  rond(0, 4, BOIS[0]); b(8, 4, 12, 24, 16, 16, '#22262a'); b(12, 4, 8, 16, 16, 24, '#22262a'); b(10, 4, 10, 20, 16, 20, '#2c3136'); rond(20, 4, BOIS[2]); b(16, 24, 16, 8, 2, 8, '#3a3f44');
}
function pupitre(l, x, y) { const b = poseur(l, x, y); b(2, 0, 6, 36, 18, 28, '#4d6a72'); b(2, 18, 6, 36, 4, 28, '#dcd8c8'); for (let i = 0; i < 4; i++) { b(6 + i * 8, 22, 16, 2, 8, 2, ACIER); b(6 + i * 8, 28, 16, 2, 2, 2, ['#c8362b', '#e8b62c', '#3f7fae', '#4f9a68'][i]); } }
const VOIES = [[136, 180], [620, 664]];                // les rails, en y : au milieu des wagons, au nord et au sud (la carte fait 800)
const triage = {
  autour: '#5c574f', blocs: { tons: ['#a5573f', '#9a4f39', '#b0604a'], joint: '#7d4534', chapeau: '#d8cfc0' },
  sol: map => peindreSol(map, (x, y) => {
    const voie = VOIES.some(([a, b]) => y >= a - 16 && y < b + 20), poste = x >= 14 * T && x < 22 * T && y >= 7 * T && y < 13 * T;
    if (poste) return [[112, 92, 70], x % 20 === 0 ? .82 : 1];
    return voie ? (x % 24 < 12 ? [[84, 64, 48], 1] : [[108, 104, 98], .84 + .3 * bruit(x + 3, y)]) : [[122, 116, 104], .84 + .26 * bruit(x + 9, y)];
  }, ({ W, H, bande, texte, camps }) => {
    camps(3); for (const [a, b] of VOIES) for (const y of [a - 30, b + 32]) for (let x = 4 * T; x < W - 4 * T; x += 26) bande(x, y, 14, 4, PEINT);
    texte('VOIE 1', 15 * T, 5.9 * T, 22, BLANC); texte('VOIE 2', W - 15 * T, H - 5.9 * T, 22, BLANC); texte('POSTE', W / 2, 9.5 * T, 18, BLANC); texte('DÉFENSE DE TRAVERSER', 26 * T, 5.9 * T, 13, PEINT); texte('DÉFENSE DE TRAVERSER', W - 26 * T, H - 5.9 * T, 13, PEINT);
  }),
  meubles: { ...MEUBLES, W: (l, x, y, w, d, v) => wagon(l, x, y, w, d, WAGONS[(v.nord ? 0 : 2) + (w > 7 * T ? 1 : 0)]), G: (l, x, y, w, d, v) => conteneur(l, x, y, w, d, v.nord ? ['#3f6f9a', '#315a80'] : ['#b7682f', '#985324']), C: (l, x, y) => bidons(l, x, y, ['#3f6f9a', '#a5482f', '#6b7a4a'], 2), t: traverses, p: touret, c: pupitre, s: sacs },
  monter({ map, L, H, lots, fixe, plat }) {
    const l = []; murs(l, map, { haut: 80, bas: ['#8d8f8c', '#858784'], tons: ['#a3a5a0', '#999b96'], lisere: '#d8a73a', poteau: '#6f716e', creux: 0 }); bordure(l, map);
    for (const v of VOIES) for (const y of v) l.push({ x: 28, y: 0, z: y, w: L - 56, h: 4, d: 4, couleur: '#8b8f93' }); lots(l, 'enceinte', 4);
    plat(enseigne([['GARE DE TRIAGE', 22]], 210, 40, '#20303a', '#f0ece0'), 12 * T, 58); plat(enseigne([['DANGER', 22]], 110, 34, '#e8b62c', '#25272b'), 26 * T, 58); plat(enseigne([['DÉPÔT', 18]], 100, 30, CAMPS[0], '#f0ece0'), 13 * T, 58, true);
    for (const [x, w, n] of [[2, 280, 3], [10, 320, 0], [19, 280, 2], [27, 320, 1]]) { const g = []; wagon(g, x * T, H + 80, w, 80, WAGONS[n]); fixe(g, 'dehors', 4); }
  },
};

export const DECORS_DUEL = { garage, motel, triage };
