// Duel : les coups d'arme blanche et leurs contres. Un coup porte PARADE.arme s après son départ : si l'autre frappe vers lui avant, les deux s'annulent dans
// un tintement et chacun est repoussé. Un coup donné au bon moment renvoie aussi un couteau lancé, et deux couteaux qui se croisent se renvoient. Pur.
//   frapperDuel(state, p, q, arme, sens) : p atteint q (weapons.js : fireMelee) ; updateFrappes(state, dt, porter) : porter(frappe) au coup qui porte ;
//   repousser(state, p, F) : le coup de pied (porter.js : PIED) ; il éloigne l'autre sans le blesser ; vrai s'il a porté
//   devierBalle(state, p, b) : au katana, dans tous les modes ; un coup donné PARADE.balle s au plus avant l'impact, vers la balle, la renvoie d'où elle vient (une seule fois)
//   pare(state, q, l) : q frappait-il vers ce couteau ? ; devier(state, l, ang) : il repart au hasard, en sens opposé, et ne blesse plus
// Événement : contre { x, y, ang, lames }.
import { ligneDeTir } from './duel.js';

export const PARADE = { arme: .09, garde: .16, demi: 1.3, recul: 520, portee: 95, devie: 170, balle: .1, renvoi: .22 };   // balle : s après le départ du coup où un katana renvoie une balle ; renvoi : rad, de part et d'autre

const ecart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export function frapperDuel(state, p, q, arme, sens) {
  const F = state.duel.frappes, i = F.findIndex(f => f.p === q && f.q === p);
  if (i >= 0) { F.splice(i, 1); contrer(state, p, q); return; }
  if (!F.some(f => f.p === p)) F.push({ p, q, arme, sens, t: PARADE.arme });
}
// L'autre frappait déjà vers lui sans l'atteindre tout à fait : même portée courte, mêmes lames qui se touchent.
export function croiser(state, p) {
  const F = state.duel.frappes, i = F.findIndex(f => f.q === p); if (i < 0) return false;
  const { p: q } = F[i]; if (Math.hypot(q.x - p.x, q.y - p.y) > PARADE.portee || ecart(Math.atan2(q.y - p.y, q.x - p.x), p.angle) > PARADE.demi) return false;
  F.splice(i, 1); contrer(state, p, q); return true;
}
function contrer(state, p, q) {
  const a = Math.atan2(q.y - p.y, q.x - p.x); state.duel.frappes = state.duel.frappes.filter(f => f.p !== p && f.p !== q);
  for (const [o, s] of [[p, -1], [q, 1]]) { o.rvx = Math.cos(a) * PARADE.recul * s; o.rvy = Math.sin(a) * PARADE.recul * s; o.glisse = null; }
  state.arret = Math.max(state.arret || 0, .08);
  state.events.push({ type: 'contre', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, ang: a, lames: false });
}
export function repousser(state, p, F) {
  const q = state.joueurs[1 - p.n], d = Math.hypot(q.x - p.x, q.y - p.y), a = d > 1 ? Math.atan2(q.y - p.y, q.x - p.x) : p.angle;
  if (q.aTerre || q.agonie || q.enExec || q.exec || d > F.portee + q.r || d > p.r + q.r && ecart(a, p.angle) > F.arc * Math.PI / 360 || !ligneDeTir(state.map, p.x, p.y, q.x, q.y)) return false;
  q.rvx = Math.cos(a) * F.recul; q.rvy = Math.sin(a) * F.recul; q.glisse = null; return true;
}
export function updateFrappes(state, dt, porter) {
  const D = state.duel;
  for (const f of D.frappes.slice()) {
    if (f.p.aTerre || f.p.agonie || f.q.aTerre) { D.frappes = D.frappes.filter(g => g !== f); continue; }
    if ((f.t -= dt) > 0) continue;
    D.frappes = D.frappes.filter(g => g !== f); porter(f);
  }
}
export const pare = (state, q, l) => state.time - (q.frappeA ?? -9) < PARADE.garde && ecart(l.ang + Math.PI, q.angle) < PARADE.demi;
export function devierBalle(state, p, b) {
  const ang = Math.atan2(b.vy, b.vx);
  if (p.weapon !== 'katana' || b.devie || p.agonie || p.exec || state.time - (p.frappeA ?? -9) > PARADE.balle + 1e-6 || ecart(ang + Math.PI, p.angle) > PARADE.demi) return false;
  const a = ang + Math.PI + (state.rng() * 2 - 1) * PARADE.renvoi, v = Math.hypot(b.vx, b.vy);
  state.bullets.push({ ...b, x: p.x, y: p.y, ox: p.x, oy: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 700 / v, devie: true, perce: false, pillard: 0, toit: p.toit || 0, tireur: p.n || 0 });
  if (!b.volee || p.renvoi !== b.volee) { p.renvoi = b.volee; tinter(state, b.x, b.y, a); state.arret = Math.max(state.arret || 0, .06); }   // toute une cartouche : un seul tintement
  return true;
}
export function devier(state, l, ang) { l.ang = ang + (state.rng() * 2 - 1) * .9; l.fait = 0; l.devie = true; }
export function tinter(state, x, y, ang) { state.events.push({ type: 'contre', x, y, ang, lames: true }); }
