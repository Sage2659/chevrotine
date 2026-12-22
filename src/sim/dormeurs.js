// Dormeurs (downtown.js) : des zombies effondrés contre un mur, qu'on ne remarque qu'à la lampe. Le faisceau les réveille, comme une
// course tout près d'eux, un bruit proche ou le cri d'un voisin. Endormis, on les achève sans danger. Pur.
//   e.etat : 'dort' ; leur corps est celui d'un zombie renversé (e.chute, ragdoll.js), déjà retombé quand la partie commence.
// Gisants (e.gisant, toutes les cartes) : ils font les morts au milieu de vrais corps (planter). Ils se relèvent quand le héros passe tout près,
// un peu plus tard que prévu. Ni la lampe ni un bruit ne les trahissent ; on peut les achever avant.
// Événement : reveil { x, y, id, gisant }. Ils se relèvent en RELEVE_S (game.js), puis sont alertés ou vont voir.
import { lineClear, RELEVE_S } from './game.js';
import { chuter, mourirAuSol, updateRagdolls } from './ragdoll.js';
import { alerter, PAR_METRE } from './furtif.js';

// lampe : portée (m), demi-angle (rad), s dans le faisceau ; course : m ; oreille : part de la portée d'un bruit ; cri : m
export const SOMMEIL = { lampe: 15, angle: .34, lueurS: .7, course: 2.6, oreille: .35, cri: 3 };
const GISANT = { pres: 3.4, accroupi: 1.7 };         // m

export function endormir(state, e, gisant = false) {
  if (gisant) { e.gisant = true; e.gisantT = .15 + state.rng() * .9; }
  e.etat = 'dort'; e.hitAng = e.ang + Math.PI;       // il a glissé contre le mur, derrière lui
  e.doux = true; chuter(state, e); e.doux = false; e.auSol = 9; e.anim = 'auSol';
}
// Au début de la partie : leurs corps finissent de tomber avant la première image.
export function coucher(state) {
  if (!state.chutes || !state.chutes.length) return;
  for (let t = 0; t < 6 && state.chutes.some(c => !c.settled); t += .25) updateRagdolls(state, .25);
  for (const e of state.enemies) if (e.chute) { e.x = e.chute.pts[2].x; e.y = e.chute.pts[2].y; }
  state.events = state.events.filter(e => e.type !== 'goutte');
}
// Ceux qui sont vraiment morts : des corps comme les autres, là depuis le début.
export function planter(state, liste) {
  for (const e of liste) { const i = state.enemies.indexOf(e); if (i >= 0) state.enemies.splice(i, 1); e.hp = 0; e.dead = true; mourirAuSol(state, e, 'melee'); }
}
// Il ouvre les yeux. L'appelant lui donne son nouvel état.
export function ouvrirLesYeux(state, e) {
  e.etat = 'calme'; e.auSol = Math.min(e.auSol || RELEVE_S, RELEVE_S);
  state.events.push({ type: 'reveil', x: e.x, y: e.y, id: e.id, gisant: !!e.gisant });
}
// À chaque pas ; vrai s'il dort encore.
export function dormir(state, e, p, dt) {
  const r = state.rogue, dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
  if (e.gisant) {
    if (d < (p.accroupi ? GISANT.accroupi : GISANT.pres) * PAR_METRE && !p.toit && lineClear(state, p.x, p.y, e.x, e.y) && (e.gisantT -= dt) <= 0) { alerter(state, e, false); return false; }
    return true;
  }
  if (d < SOMMEIL.lampe * PAR_METRE) {
    if (p.moving && !p.marche && !p.accroupi && d < SOMMEIL.course * PAR_METRE && lineClear(state, p.x, p.y, e.x, e.y)) { alerter(state, e); return false; }
    const a = Math.atan2(dy, dx) - p.angle, vise = p.lampe && (r.noir || r.nuit) && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < SOMMEIL.angle && lineClear(state, p.x, p.y, e.x, e.y);
    e.lueurT = Math.max(0, (e.lueurT || 0) + (vise ? dt : -dt));
    if (e.lueurT >= SOMMEIL.lueurS) { alerter(state, e); return false; }
  }
  return true;
}
