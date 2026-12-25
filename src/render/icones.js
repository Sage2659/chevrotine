// Icônes en pixels, dessinées ici même (aucun fichier) : une couleur, son ombre, son éclat, un contour noir ajouté autour.
//   dessinerIcone(ctx, nom, x, y, taille, { f }) : centrée en (x, y), taille en px ; f (0…1) : elle se remplit du bas vers le haut, le reste est éteint
//   icone(nom, taille) → canvas pour la page ; ICONES : les noms ; etincelle(ctx, x, y, t, couleur) : l'étincelle à la tête d'un zombie, t de 0 à 1
// Dessins : 12 × 12. X : la couleur, o : l'ombre, + : l'éclat, W : blanc, k : noir.
const V = '#5fd06a', O = '#ffb03a', R = '#ff4a3a', J = '#ffd24a', B = '#7fc4e8', G = '#c9d0d8', M = '#b9793f';
const DESSINS = {
  soin: [V, '............', '....++++....', '....+XXo....', '....+XXo....', '.++++XXXXXX.', '.+XXXXXXXXo.', '.+XXXXXXXXo.', '.XXXXXXXooo.', '....+XXo....', '....+XXo....', '....Xooo....', '............'],
  nourriture: [O, '............', '...GGGGGG...', '..GWWWWWWG..', '..GGGGGGGG..', '..+XXXXXXo..', '..+XWWWWXo..', '..+XWRRWXo..', '..+XWWWWXo..', '..+XXXXXXo..', '..GGGGGGGG..', '...GGGGGG...', '............'],
  bandage: [G, '............', '...++++.....', '..+WWWXX....', '.+WoooWXX...', '.+WoXoWXXX..', '.+WoooWXXX..', '.+WWWWWXXXX.', '..oXXXXXXXX.', '...oooXRRXX.', '......XRRXX.', '......ooooo.', '............'],
  trousse: [R, '............', '....GGGG....', '....G..G....', '.++++++++++.', '.+XXXWWXXXo.', '.+XXXWWXXXo.', '.+XWWWWWWXo.', '.+XWWWWWWXo.', '.+XXXWWXXXo.', '.+XXXWWXXXo.', '.oooooooooo.', '............'],
  fouille: [J, '...++++.....', '..+....X....', '.+..W...X...', '.+.W....X...', '.+......X...', '.X......o...', '..X....o....', '...XoooXo...', '........MM..', '.........MM.', '..........MM', '............'],
  coffre: [M, '............', '..++++++++..', '.+XXXXXXXXo.', '.+XXXXXXXXo.', '.+XXXJJXXXo.', '.kkkkJJkkkk.', '.+XXXJJXXXo.', '.+XXXXXXXXo.', '.+XXXXXXXXo.', '.JXXXXXXXXJ.', '.oooooooooo.', '............'],
  porte: [M, '..++++++++..', '..+XXXXXXo..', '..+XooooXo..', '..+XoXXoXo..', '..+XooooXo..', '..+XXXXXXo..', '..+XXXXJXo..', '..+XooooXo..', '..+XoXXoXo..', '..+XooooXo..', '..+XXXXXXo..', '..oooooooo..'],
  echelle: [O, '..+X....+X..', '..+XXXXXXo..', '..+X....+o..', '..+X....+o..', '..+XXXXXXo..', '..+X....+o..', '..+X....+o..', '..+XXXXXXo..', '..+X....+o..', '..+X....+o..', '..+XXXXXXo..', '..+o....+o..'],
  escalier: [B, '............', '.........++.', '.........Xo.', '......+++Xo.', '......XXXXo.', '...+++XXXXo.', '...XXXXXXXo.', '+++XXXXXXXo.', 'XXXXXXXXXXo.', 'XXXXXXXXXXo.', 'ooooooooooo.', '............'],
  moteur: [J, '......++....', '.....+X.....', '....+XX.....', '...+XX......', '..+XXXXXX...', '...ooXXXo...', '.....XXo....', '....XXo.....', '....Xo......', '...Xo.......', '...o........', '............'],
  volant: [G, '...++++++...', '..+XXXXXXo..', '.+Xo....XXo.', '+Xo......oXo', '+X........Xo', '+XXXXXXXXXXo', '+XoooXXoooXo', '+X...XX...Xo', '.+X..XX..Xo.', '.+XX.XX.XXo.', '..oXXXXXXo..', '...oooooo...'],
  patte: [M, '............', '...XX..XX...', '...XX..XX...', '.XX.X..X.XX.', '.XX......XX.', '.....XX.....', '....XXXX....', '...XXXXXX...', '...XXXXXX...', '...XXooXX...', '....o..o....', '............'],
  feu: [O, '.....X......', '.....XX.....', '....RXX.....', '...RXXXR....', '...RXXXXR...', '..RXX+XXR...', '..RX+++XXR..', '..RX+WWXXR..', '..RX+WW+XR..', '...RX++XR...', '....RRRR....', '............'],
  arme: [G, '............', '............', '.++++++++++.', '.+XXXXXXXXXo', '.oXXXXXXXooo', '..ooXXoo....', '...+XXo.....', '...+XXo.....', '..+XXo......', '..+XXo......', '..oooo......', '............'],
  munitions: [J, '............', '..+...+...+.', '.+X..+X..+X.', '.RRo.RRo.RRo', '.RRo.RRo.RRo', '.RRo.RRo.RRo', '.RRo.RRo.RRo', '.RRo.RRo.RRo', '.+Xo.+Xo.+Xo', '.+Xo.+Xo.+Xo', '.ooo.ooo.ooo', '............'],
  crane: ['#efe6d8', '............', '...++++++...', '..+XXXXXXX..', '.+XXXXXXXXo.', '.+XkkXXkkXo.', '.+XkkXXkkXo.', '.XXXXkkXXXo.', '..oXXXXXXo..', '...XkXkXk...', '...XkXkXk...', '...oooooo...', '............'],
  pillards: [R, '............', '...GGGGGG...', '..GGGGGGGG..', '..GkkGGkkG..', '..GGGGGGGG..', '.++++++++++.', '.+XXXXXXXXo.', '..XXXXXXXo..', '...XXXXXo...', '....XXXo....', '.....Xo.....', '............'],
  sortie: [V, '............', '.....+......', '.....+X.....', '.....+XX....', '.+++++XXX...', '.+XXXXXXXX..', '.+XXXXXXXXo.', '.oooooXXXo..', '.....XXXo...', '.....XXo....', '.....Xo.....', '............'],
  serrure: [J, '............', '....GGGG....', '...GG..GG...', '...GG..GG...', '..++++++++..', '..+XXXXXXo..', '..+XXkkXXo..', '..+XXkkXXo..', '..+XXXkXXo..', '..+XXXXXXo..', '..oooooooo..', '............'],
  sac: [M, '............', '....XXXX....', '...+....o...', '..++++++++..', '.+XXXXXXXXo.', '.+XXXXXXXXo.', '.+XooooooXo.', '.+XoXXXXoXo.', '.+XoXJJXoXo.', '.+XooooooXo.', '..oooooooo..', '............'],
  outil: [G, '..++....++..', '..+X....Xo..', '..+XX..XXo..', '...XXXXXo...', '....XXXo....', '....+Xo.....', '....+Xo.....', '....RRo.....', '....RRo.....', '....RRo.....', '....RRo.....', '....ooo.....'],
  dollars: [V, '............', '....++++....', '..++XWWXXX..', '.+XXWXXWXXo.', '.+XXWXXXXXo.', '.+XXXWWXXXo.', '.+XXXXXWXXo.', '.+XXWXXWXXo.', '..XXXWWXXo..', '...oooooo...', '............', '............'],
  balles: [J, '............', '............', '....+...+...', '...+M..+M...', '...MM..MM...', '...+X..+X...', '...+X..+X...', '...+X..+X...', '...+X..+X...', '...ooo.ooo..', '............', '............'],
  grenade: ['#6f8a3c', '.....GGGG...', '....GG..JJ..', '....GG...JJ.', '...++++..J..', '..+XXoXX....', '.+XXXoXXXo..', '.oooooooooo.', '.+XXXoXXXo..', '.+XXXoXXXo..', '.oooooooooo.', '..XXXoXXo...', '...ooooo....'],
};
Object.assign(DESSINS, {                             // bonus (sim/progres.js)
  botte: [M, '............', '...++XXX....', '...+XXXo....', '...+XXXo....', '...+XXXo....', '...+XXXo....', '...+XXXXo...', '..+XXXXXXXo.', '..+XXXXXXXXo', '..GGGGGGGGGG', '..kk.kk.kkkk', '............'],
  chargeur: [G, '..JJ..JJ....', '..JJ..JJ....', '.+XXXXXXX...', '.+XkXkXko...', '.+XXXXXXo.W.', '.+XkXkXkoWWW', '.+XXXXXXo.W.', '.+XkXkXko.W.', '.+XXXXXXo.W.', '.+XXXXXXo.W.', '.+oooooooWW.', '............'],
  course: [V, '............', '++....++....', '+XX...+XX...', '.XXX...XXX..', '..XXX...XXX.', '...XXX...XXX', '...XXo...XXo', '..XXo...XXo.', '.XXo...XXo..', 'XXo...XXo...', 'oo....oo....', '............'],
  lame: [G, '..........+.', '.........+X.', '........+Xo.', '.......+Xo..', '......+Xo...', '.....+Xo....', '....+Xo.....', '.M.+Xo......', '.MMXo.......', '..MM........', '.MMMM.......', 'MM..........'],
  souffle: [B, '............', '.....WW.....', '.....WW.....', '..++.WW.++..', '.+XX.WW.XXo.', '.+XXXWWXXXo.', '+XXXX..XXXXo', '+XXXX..XXXXo', '+XXXX..XXXXo', '+XXX....XXXo', '.+X......Xo.', '............'],
  bouclier: [G, '............', '.++++++++++.', '.+XXXRRXXXo.', '.+XXXRRXXXo.', '.+XRRRRRRXo.', '.+XRRRRRRXo.', '.+XXXRRXXXo.', '..+XXRRXXo..', '..+XXXXXXo..', '...+XXXXo...', '....+Xoo....', '............'],
  lampe: [J, '............', '.........++.', '.GGGGGoXX++.', '.GGGGGoXXX+.', '.oooooo.XX+.', '............', '............', '............', '............', '............', '............', '............'],
  eclair: [J, '......+++...', '.....+XX....', '....+XX.....', '...+XX......', '..+XXXXXX...', '..XXXXXXo...', '.....XXo....', '....XXo.....', '...XXo......', '...Xo.......', '..Xo........', '............'],
});
export const ICONES = Object.keys(DESSINS);
const NUIT = '#0b0a0b', FIXES = { W: '#ffffff', k: NUIT, G, J, R, M, O };
const teinte = (c, k) => { const n = parseInt(c.slice(1), 16), v = [n >> 16, n >> 8 & 255, n & 255].map(x => Math.round(k > 1 ? x + (255 - x) * (k - 1) : x * k)); return `rgb(${v})`; };
const faites = new Map();
// Deux images par icône : en couleurs, et éteinte. 14 × 14 avec le contour.
function images(nom) {
  let q = faites.get(nom); if (q) return q;
  const [c, ...l] = DESSINS[nom] || DESSINS.fouille, plein = (x, y) => !!l[y] && !!l[y][x] && l[y][x] !== '.';
  q = [false, true].map(eteinte => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 14; const x = cv.getContext('2d');
    for (let j = -1; j < 13; j++) for (let i = -1; i < 13; i++) {
      const p = plein(i, j) ? l[j][i] : '.';
      if (p === '.') { if (plein(i - 1, j) || plein(i + 1, j) || plein(i, j - 1) || plein(i, j + 1)) { x.fillStyle = NUIT; x.fillRect(i + 1, j + 1, 1, 1); } continue; }
      const coul = p === 'X' ? c : p === 'o' ? teinte(c, .62) : p === '+' ? teinte(c, 1.45) : FIXES[p] || c;
      x.fillStyle = eteinte ? (p === 'k' ? NUIT : p === 'o' ? '#34363a' : '#4b4e54') : coul; x.fillRect(i + 1, j + 1, 1, 1);
    }
    return cv;
  });
  faites.set(nom, q); return q;
}
export function dessinerIcone(ctx, nom, x, y, taille = 36, { f = 1 } = {}) {
  const [pleine, eteinte] = images(nom), gx = Math.round(x - taille / 2), gy = Math.round(y - taille / 2), lisse = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  if (f < 1) ctx.drawImage(eteinte, gx, gy, taille, taille);
  const n = f >= 1 ? 14 : Math.max(0, Math.round(1 + 12 * f)); if (n) ctx.drawImage(pleine, 0, 14 - n, 14, n, gx, gy + taille * (14 - n) / 14, taille, taille * n / 14);
  ctx.imageSmoothingEnabled = lisse;
}
export function icone(nom, taille = 28) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 14; cv.getContext('2d').drawImage(images(nom)[0], 0, 0); cv.className = 'icone'; cv.style.cssText = `width:${taille}px;height:${taille}px;image-rendering:pixelated;flex:none`; return cv;
}
// Quelques éclats qui jaillissent autour de la tête, sans mot ni signe.
export function etincelle(ctx, x, y, t, couleur, force = 1) {
  const n = force > 1 ? 7 : 5, r = (7 + 15 * force * (1 - (1 - t) ** 3)), a = Math.min(1, (1 - t) * 1.8), l = (5 + 4 * force) * (1 - t);
  ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'round';
  for (const [c, e] of [['rgba(0,0,0,.55)', 4.5], [couleur, 2.4]]) {
    ctx.strokeStyle = c; ctx.lineWidth = e; ctx.beginPath();
    for (let i = 0; i < n; i++) { const q = -Math.PI / 2 + (i - (n - 1) / 2) * .52, u = Math.cos(q), v = Math.sin(q); ctx.moveTo(x + u * r, y + v * r); ctx.lineTo(x + u * (r + l), y + v * (r + l)); }
    ctx.stroke();
  }
  ctx.restore();
}
