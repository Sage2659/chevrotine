// Murs plus minces que leur case (carte du duel) : map.parois, case → { rects [[x0, y0, x1, y1]…], pv, max, impacts [{ x, y, force }], version, bas }.
// Une fenêtre (map.fenetres : cases) est un muret mince (bas : vrai) : on ne passe pas, les balles passent au-dessus.
// Béton : rien ne l'entame (pv infinis). Contreplaqué : chaque balle l'effrite, la chevrotine bien plus ; à moins de SEUIL de ses points, des balles passent
// par les trous ; à 0, le panneau tombe et le passage est ouvert. Le Deagle traverse le contreplaqué, affaibli (b.perce). Pur, hasard par state.rng.
//   poserParois(map) : au début de chaque partie, tout est neuf ; percerParoi(state, b) : la balle touche un mur ; vrai : elle continue.
// Événements : impact { …, bois : vrai }, bris { x, y, quoi : 'panneau', matiere : 'bois', k (case), ang, force }.
import { dansParoi } from './arena.js';

const BETON = 1, BOIS = 18, EPAIS = { [BETON]: 20, [BOIS]: 8 }, TIENT = new Set([BETON, BOIS, 6, 21]);   // TIENT : ce à quoi un mur se raccroche
export const PAROI = { pv: 60, seuil: .5, passe: .7, impacts: 40 };
// Ce qu'une balle ou un plomb enlève à un panneau.
const ENTAILLE = { pistol: 7, m1911: 8, deagle: 16, double: 8, spas: 6, verrou: 24, sniper: 30 };

export function poserParois(map) {
  if (map.pleins) return;                              // carte aux murs épais : rien ne cède
  if (map.grilleNeuve) map.grid.set(map.grilleNeuve); else map.grilleNeuve = map.grid.slice();
  const { cols, grid, tile: T } = map; map.parois = new Map(); map.paroisN = (map.paroisN || 0) + 1;
  for (let k = 0; k < grid.length; k++) {
    const t = grid[k], bas = !!map.fenetres && map.fenetres.has(k), e = bas ? EPAIS[BOIS] : EPAIS[t]; if (!e) continue;
    const c = k % cols, x = c * T, y = (k - c) / cols * T, a = (T - e) / 2, b = (T + e) / 2, tient = i => TIENT.has(grid[i]) || !!map.fenetres && map.fenetres.has(i);
    const g = tient(k - 1), d = tient(k + 1), h = tient(k - cols), s = tient(k + cols), rects = [];
    if (g || d || !h && !s) rects.push([x + (g ? 0 : a), y + a, x + (d ? T : b), y + b]);
    if (h || s) rects.push([x + a, y + (h ? 0 : a), x + b, y + (s ? T : b)]);
    map.parois.set(k, { k, rects, pv: t === BOIS ? PAROI.pv : Infinity, max: PAROI.pv, impacts: [], version: 0, bas });
  }
}

export function percerParoi(state, b) {
  const { map } = state; if (!map.parois) return false;
  const k = Math.floor(b.y / map.tile) * map.cols + Math.floor(b.x / map.tile), q = map.parois.get(k);
  if (!q || q.pv === Infinity || !dansParoi(q, b.x, b.y)) return false;
  if (b.paroi === k) return true;                      // déjà en train de le traverser
  const f = q.pv / q.max, trou = f < PAROI.seuil && state.rng() < (1 - f / PAROI.seuil) * PAROI.passe, ang = Math.atan2(b.vy, b.vx);
  q.pv -= (ENTAILLE[b.weapon] || 6) * (trou ? .5 : 1); q.version++;   // par un trou, elle en arrache encore le bord
  if (trou) { b.paroi = k; if (q.pv <= 0) ouvrir(state, q, ang, 1); return true; }
  if (q.impacts.length < PAROI.impacts) q.impacts.push({ x: b.x, y: b.y, force: b.heavy && b.weapon !== 'double' && b.weapon !== 'spas' ? 1.6 : 1 });
  state.events.push({ type: 'impact', x: b.x, y: b.y, ang, arme: b.weapon, bois: true });
  if (q.pv <= 0) ouvrir(state, q, ang, b.heavy ? 1.5 : 1);
  if (b.weapon === 'deagle') { b.paroi = k; b.perce = (b.perce || 0) + 1; return true; }
  if (q.pv <= 0) { b.paroi = k; return b.weapon !== 'double' && b.weapon !== 'spas'; }   // le plomb qui l'achève s'arrête là
  b.life = -2; return true;                            // arrêtée : l'impact est déjà donné
}
function ouvrir(state, q, ang, force) {
  const { map } = state, c = q.k % map.cols, r = (q.k - c) / map.cols;
  map.parois.delete(q.k); map.grid[q.k] = 0; map.paroisN++;
  state.events.push({ type: 'bris', x: (c + .5) * map.tile, y: (r + .5) * map.tile, quoi: 'panneau', matiere: 'bois', k: q.k, ang, force });
}
