// Le casier d'armes et la caisse cadenassée de l'écran du butin (butinEcran.js), en cubes, aux couleurs de ceux de la carte (conteneurs.js). Dessinés une fois, à plat.
//   butinVoxel(nom) → { ferme, ouvert, cadenas (canevas), place [x, y, largeur] du cadenas (part du dessin) } ; nom : 'casier' ou 'caisse'. Fermé et ouvert se superposent.
// Un modèle : des cubes de côté 1 sur une grille ; x vers la droite, y vers le haut, z vers nous.
const COTE = 640, LACET = .34;                       // pixels du dessin ; rad : on le voit un peu de sa droite
const BOIS = '#7d5d3b', BOIS_2 = '#6f5236', BOIS_3 = '#553d28', RAIL = '#886642', FER = '#5c6367', FER_2 = '#737c81', RIVET = '#98a2a6', LAITON = '#c9a13e', TOLE = '#59624f', PORTE = '#6b755e', ROUILLE = '#8a5a34', NOIR = '#1b1816', PAILLE = '#a3874d';
const hasard = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };

function grille() {
  const v = new Map(), cle = (x, y, z) => (x + 64) * 65536 + (y + 64) * 256 + z + 64;
  return {
    v, a: (x, y, z) => v.get(cle(x, y, z)),
    // un bloc ; couleur : '#…' ou (x, y, z) → '#…'
    b(x, y, z, l, h, p, couleur) { for (let i = x; i < x + l; i++) for (let j = y; j < y + h; j++) for (let k = z; k < z + p; k++) v.set(cle(i, j, k), [i, j, k, typeof couleur === 'function' ? couleur(i, j, k) : couleur]); },
    vide(x, y, z, l, h, p) { for (let i = x; i < x + l; i++) for (let j = y; j < y + h; j++) for (let k = z; k < z + p; k++) v.delete(cle(i, j, k)); },
  };
}
const FACES = [
  { n: [1, 0, 0], k: .66, u: [0, 1, 0], w: [0, 0, 1], q: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [0, 1, 0], k: 1.14, u: [1, 0, 0], w: [0, 0, 1], q: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, 1], k: .96, u: [1, 0, 0], w: [0, 1, 0], q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
];
// Peint du plus loin au plus près ; chaque face a son grain, son liseré, et s'assombrit dans les creux.
function peindre(m, { pente, e, ox, oy, large = COTE, haut = COTE }) {
  const cv = document.createElement('canvas'); cv.width = large; cv.height = haut; const c = cv.getContext('2d'); c.lineWidth = Math.max(.8, e * .07);
  const ca = Math.cos(LACET), sa = Math.sin(LACET), cp = Math.cos(pente), sp = Math.sin(pente), pt = (x, y, z) => [ox + (x * ca - z * sa) * e, oy - (y * cp - (x * sa + z * ca) * sp) * e];
  for (const [x, y, z, couleur] of [...m.v.values()].sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0])) for (const f of FACES) {
    const [a, b, d] = f.n; if (m.a(x + a, y + b, z + d)) continue;
    let creux = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((i || j) && m.a(x + a + f.u[0] * i + f.w[0] * j, y + b + f.u[1] * i + f.w[1] * j, z + d + f.u[2] * i + f.w[2] * j)) creux++;
    const k = f.k * (.93 + .14 * hasard(x, y, z)) * (1 - .075 * creux), t = rgb(couleur), ton = q => `rgb(${t.map(o => Math.min(255, Math.round(o * k * q)))})`;
    c.beginPath(); f.q.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...pt(x + q[0], y + q[1], z + q[2]))); c.closePath(); c.fillStyle = ton(1); c.fill(); c.strokeStyle = ton(.86); c.stroke();
  }
  return { cv, pt };
}

// ---------- la caisse ----------
const planches = (n, teintes) => (x, y, z) => { const i = Math.floor(x / n); return ((x % n) + n) % n === n - 1 ? BOIS_3 : teintes[((i % teintes.length) + teintes.length) % teintes.length]; };
const cote = (x, y, z) => (y % 5 === 4 ? BOIS_3 : [BOIS, BOIS_2][Math.floor(y / 5) % 2]);
function caisse(ouverte) {
  const m = grille(), L = 34, H = 17, P = 22, devant = planches(6, [BOIS, BOIS_2, '#765638']);
  m.b(0, 0, 0, L, H, P, (x, y, z) => (z >= P - 1 ? devant(x, y, z) : cote(x, y, z)));
  if (ouverte) { m.vide(2, 7, 2, L - 4, H, P - 4); m.b(2, 6, 2, L - 4, 1, P - 4, NOIR); for (let x = 2; x < L - 2; x++) for (let z = 2; z < P - 2; z++) { const h = hasard(x, 3, z); m.b(x, 7, z, 1, h > .72 ? 3 : 2, 1, h < .3 ? '#86703f' : h > .8 ? '#bfa263' : PAILLE); } }
  for (const y of [0, H - 3]) { m.b(0, y, P, L, 3, 1, RAIL); m.b(L, y, 0, 1, 3, P, RAIL); }                      // lisses du bas et du haut
  for (const x of [3, L - 7]) { m.b(x, 0, P + 1, 4, H, 1, FER); for (const y of [2, H - 3]) m.b(x + 1, y, P + 2, 2, 1, 1, RIVET); }
  for (const x of [-1, L - 3]) { m.b(x, 0, P - 3, 4, 5, 4, FER_2); m.b(x + 1, 2, P + 1, 1, 1, 1, RIVET); } m.b(L, 0, 0, 1, 5, 4, FER_2); m.b(L, 3, 9, 2, 8, 4, FER);
  if (!ouverte) {
    m.b(-1, H, -1, L + 2, 5, P + 3, (x, y, z) => (z >= P ? (y === H ? BOIS_3 : RAIL) : planches(6, [BOIS, '#856241'])(z, y, x))); m.b(0, H + 5, 1, L, 1, P - 1, (x, y, z) => planches(6, [BOIS, '#856241'])(z, y, x));
    for (const x of [3, L - 7]) { m.b(x, H, P + 2, 4, 5, 1, FER); m.b(x, H + 5, -1, 4, 1, P + 4, FER); m.b(x, H + 6, 1, 4, 1, P - 1, FER_2); m.b(x + 1, H + 2, P + 3, 2, 1, 1, RIVET); for (const z of [4, P - 5]) m.b(x + 1, H + 7, z, 2, 1, 1, RIVET); }
    m.b(L / 2 - 3, H - 5, P + 2, 6, 8, 1, FER_2); m.b(L / 2 - 2, H + 1, P + 3, 4, 1, 1, RIVET);
  } else {
    // le couvercle debout sur sa charnière : on voit son dessous
    m.b(-1, H, -6, L + 2, P + 3, 5, (x, y, z) => ((y - H) % 6 === 5 ? BOIS_3 : [BOIS_2, '#765638'][Math.floor((y - H) / 6) % 2])); m.vide(2, H + 3, -3, L - 4, P - 3, 2);
    for (const x of [3, L - 7]) { m.b(x, H + 1, -2, 4, P + 2, 2, FER); for (const y of [H + 4, H + P - 2]) m.b(x + 1, y, 0, 2, 2, 1, RIVET); } m.b(L / 2 - 3, H + P - 1, -1, 6, 5, 1, FER_2);
    m.b(L / 2 - 3, H - 6, P + 2, 6, 6, 1, FER_2); m.b(L / 2 - 1, H - 5, P + 2, 2, 3, 1, NOIR);
  }
  return m;
}
// ---------- le casier ----------
const tole = base => (x, y, z) => { const h = hasard(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2) + 9); return h > .955 ? ROUILLE : h < .04 ? '#7d8770' : base; };
function battant(m, x0, sens) {                      // une porte de 13 cubes ; sens 0 : fermée, sinon ouverte à angle droit
  const pose = (a, y, l, h, p, d, c) => (sens ? m.b(sens > 0 ? x0 + 1 - d - p : x0 + d, y, 17 + a, p, h, l, c) : m.b(x0 + a, y, 17 + d, l, h, p, c));
  pose(0, 3, 13, 45, 1, 0, tole(PORTE)); const dos = sens < 0;                                                  // battant de gauche : on en voit le dedans
  for (const y of [37, 8]) for (let i = 0; i < 4; i++) pose(3, y + i * 2, 7, 1, 1, dos ? 0 : 0, NOIR);
  for (const [a, y, l, h] of [[0, 3, 13, 1], [0, 47, 13, 1], [0, 3, 1, 45], [12, 3, 1, 45]]) pose(a, y, l, h, 1, 1, dos ? TOLE : '#78836a');
}
function casier(ouvert) {
  const m = grille(), L = 30, H = 50, P = 17;
  m.b(0, 2, 0, L, H, P, tole(TOLE)); for (const x of [0, L - 5]) for (const z of [0, P - 4]) m.b(x, 0, z, 5, 2, 4, '#3f4639');
  m.b(-1, H + 1, -1, L + 2, 2, P + 3, tole('#6a745c'));
  for (const y of [9, 11, 13, 15]) m.b(L - 1, y, 5, 1, 1, 7, NOIR);
  if (!ouvert) { battant(m, 2, 0); battant(m, 15, 0); for (const x of [0, L - 2]) for (const y of [9, 40]) m.b(x, y, P, 2, 5, 2, FER_2); m.b(11, 24, P + 1, 8, 5, 1, FER); m.b(12, 25, P + 2, 1, 1, 1, RIVET); m.b(17, 25, P + 2, 1, 1, 1, RIVET); return m; }
  m.vide(2, 3, 2, L - 4, H - 4, P); m.b(2, 3, 1, L - 4, H - 4, 1, '#3a4034'); m.b(2, 3, 2, 1, H - 4, P - 2, '#454c3d'); m.b(2, 37, 2, L - 4, 1, P - 3, '#78836a');
  // ce qui traîne dedans : des boîtes de cartouches, une gourde, un chiffon
  m.b(5, 38, 5, 7, 4, 6, '#8f3a30'); m.b(5, 40, 11, 7, 1, 1, '#d8c9a0'); m.b(14, 38, 6, 5, 6, 5, '#56623c'); m.b(15, 44, 7, 3, 1, 3, FER_2); m.b(5, 3, 4, 10, 5, 8, BOIS_2); m.b(5, 6, 12, 10, 1, 1, FER); m.b(18, 3, 6, 6, 2, 7, '#7a3b34');
  for (const x of [8, 20]) m.b(x, 33, 2, 1, 3, 2, FER_2);
  battant(m, 1, -1); battant(m, L - 2, 1); return m;
}
function cadenas() {
  const m = grille(); m.b(0, 0, 0, 9, 8, 4, (x, y) => (y === 0 || y === 7 ? '#a98530' : LAITON)); m.b(3, 2, 4, 3, 4, 1, '#a98530'); m.b(4, 3, 5, 1, 2, 1, NOIR);
  for (const x of [1, 6]) m.b(x, 8, 1, 2, 5, 2, RIVET); m.b(1, 12, 1, 7, 2, 2, RIVET); return m;
}
const VUES = { caisse: { pente: .5, e: 10.6, ox: 183, oy: 450, fait: caisse, cad: [12.5, 6, 25] }, casier: { pente: .3, e: 9.8, ox: 227, oy: 512, fait: casier, cad: [10.5, 14, 20] } }, faits = new Map();
export function butinVoxel(nom) {
  if (faits.has(nom)) return faits.get(nom);
  const V = VUES[nom] || VUES.caisse, ferme = peindre(V.fait(false), V), ouvert = peindre(V.fait(true), V).cv, g = 14 * V.e, h = 19 * V.e, l = peindre(cadenas(), { ...V, ox: 3 * V.e, oy: 16 * V.e, large: g, haut: h }).cv, [x, y] = ferme.pt(...V.cad);
  const r = { ferme: ferme.cv, ouvert, cadenas: l, place: [(x - 3 * V.e) / COTE, (y - 16 * V.e) / COTE, g / COTE, h / COTE] }; faits.set(nom, r); return r;
}
