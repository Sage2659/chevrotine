// Se mettre à couvert, monter sur les toits (triple-deckers.js) : qui voit qui, et ce qui arrête une balle, quand il y a des toits
// praticables et des obstacles bas. Pur. Sur les autres cartes (pas de map.toits), tout redevient isWall et lineClear.
//   Un personnage a toit : id du toit où il est (map.toits), 0 au sol ; bas(o) : il est accroupi et ne tire pas.
//   Bas : voiture, sacs de sable, mobilier (porche, benne). Accroupi juste derrière, on n'est ni vu ni touché de l'autre côté ;
//   debout, on tire par-dessus et on est touché. Le grillage n'arrête ni la vue ni les balles.
//   D'un toit, on tire par-dessus son propre toit et tout ce qui est bas. Du sol, on touche qui se tient près du bord (BORD_TOIT).
import { isSolid, isWall } from './arena.js';
import { VOITURE, MOBILIER, SAC, GRILLAGE, BATI, HAIE, ARBRE, EAU, PALISSADE, VITRE } from './chantier.js';

export const ABRI_U = 58;                            // unités : au plus loin de l'obstacle bas qui protège
export const BORD_TOIT = 110;                        // unités depuis le bord du toit : au-delà, le sol ne voit ni ne touche
const LATERAL = 26;                                  // unités : écart de la trajectoire à qui se cache derrière

const estBas = t => t === VOITURE || t === SAC || t === MOBILIER;
export const bas = o => !!(o.type ? o.bas : o.glisse || (o.accroupi && !(o.leveT > 0)));
export function caseDe(map, x, y) {
  const c = Math.floor(x / map.tile), r = Math.floor(y / map.tile);
  return c < 0 || r < 0 || c >= map.cols || r >= map.rows ? -1 : r * map.cols + c;
}
// Id du toit praticable sous ce point, 0 sinon ; climatiseurs compris.
export const toitEn = (map, x, y) => { if (!map.toitDe) return 0; const k = caseDe(map, x, y); return k < 0 ? 0 : map.toitDe[k] & 127; };
export const hauteurToit = (map, x, y) => { if (map.perche) return 0;   // perche : on marche aussi dessous ; seul qui est monté est en haut (solDe, game.js)
  const t = toitEn(map, x, y); return t ? map.toits[t - 1].z : 0; };
export const memeNiveau = (a, b) => (a.toit || 0) === (b.toit || 0);
// Mur pour ce que fait o (tir, coup, lancer) : son propre toit n'en est pas un.
export const murPour = (map, o, x, y) => isWall(map, x, y) && !(o.toit && toitEn(map, x, y) === o.toit);

// La cible est-elle cachée derrière un obstacle bas, vue de (x, y) ? Renvoie la case de l'obstacle, -1 sinon.
export function protege(map, o, x, y) {
  if (o.toit || !bas(o)) return -1;
  const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy); if (d < 24) return -1;
  for (let t = 14; t <= Math.min(ABRI_U, d - 10); t += 6) { const k = caseDe(map, o.x + dx / d * t, o.y + dy / d * t); if (k >= 0 && estBas(map.grid[k])) return k; }
  return -1;
}

// a (debout) voit-il b ? Points { x, y, toit }. tir : la ligne d'une balle, que la haie n'arrête pas.
export function vue(map, a, b, tir = false) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), n = Math.ceil(d / 12), ta = a.toit || 0, tb = b.toit || 0, meme = ta === tb;
  let sous = 0;
  for (let i = 1; i < n; i++) {
    const k = caseDe(map, a.x + dx * i / n, a.y + dy * i / n); if (k < 0) return false;
    const t = map.grid[k]; if (!isSolid(map, k) || (map.perche && (map.toitDe[k] & 127) && (map.toitDe[k] & 127) === (ta || tb))) continue;
    if (t === BATI) {
      const q = map.toitDe ? map.toitDe[k] & 127 : 0;
      if (!q || (q !== ta && q !== tb)) return false;
      if (!meme && (sous += d / n) > BORD_TOIT) return false;
    } else if (t === VOITURE) {                      // haute : elle ne laisse passer qu'au plus près de l'un ou de l'autre
      const p = d * i / n; if (!ta && !tb && p > ABRI_U + 16 && d - p > ABRI_U + 16) return false;
    } else if (t === HAIE) { if (!tir && !ta && !tb) return false; }
    else if (t === PALISSADE) { if (!(ta && d * i / n < d * .6) && !(tb && d * i / n > d * .4)) return false; }
    else if (t !== SAC && t !== MOBILIER && t !== GRILLAGE && t !== VITRE && t !== ARBRE && t !== EAU) return false;
  }
  return protege(map, b, a.x, a.y) < 0;
}

// Celui que la balle va atteindre juste derrière cet obstacle : le héros, ou un pillard.
function derriere(state, b, l) {
  const v = Math.hypot(b.vx, b.vy), ux = b.vx / v, uy = b.vy / v;
  for (const o of l) {
    if (o.dead || o.toit || (o.type && o.type !== 'pillard')) continue;
    const dx = o.x - b.x, dy = o.y - b.y, p = dx * ux + dy * uy;
    if (p > -6 && p < ABRI_U + 24 && Math.abs(dx * uy - dy * ux) < LATERAL) return o;
  }
  return null;
}
const pres = (l, id, x, y) => l.some(o => !o.dead && o.toit === id && Math.abs(o.x - x) < BORD_TOIT && Math.abs(o.y - y) < BORD_TOIT);

// La balle b (ox, oy : son départ ; toit : celui du tireur ; pillard : tirée par l'un d'eux) s'arrête-t-elle là où elle est ?
export function arrete(state, b) {
  const { map } = state;
  if (!map.toits || (map.perche && !b.toit)) return isWall(map, b.x, b.y);   // perche : un seul poste haut (cabane, toit de boutique)
  const k = caseDe(map, b.x, b.y); if (k < 0) return true;
  if (map.perche && (map.toitDe[k] & 127) === b.toit) return false;
  const t = map.grid[k];
  if (t === BATI) {
    const q = map.toitDe[k] & 127;
    if (!q) return true;
    if (q === b.toit) return false;
    return !pres(b.pillard ? state.joueurs : state.enemies, q, b.x, b.y);   // elle monte vers qui s'y tient, sinon c'est un mur
  }
  if (estBas(t)) {
    if (Math.hypot(b.x - b.ox, b.y - b.oy) < ABRI_U + 20) return false;     // on tire par-dessus son propre abri
    const o = derriere(state, b, b.pillard ? state.joueurs : state.enemies);
    if (o) return bas(o);
    return t === VOITURE && !b.toit;
  }
  if (t === PALISSADE) return !b.toit || Math.hypot(b.x - b.ox, b.y - b.oy) > 200;
  return isWall(map, b.x, b.y);
}

// Accroupi contre un obstacle bas, dans une des quatre directions : l'affichage le dit au joueur.
export function aCouvert(state, p) {
  if (p.toit || !bas(p)) return false;
  for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (protege(state.map, p, p.x + ux * 200, p.y + uy * 200) >= 0) return true;
  return false;
}
