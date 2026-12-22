// Dormeurs (downtown.js) : des zombies effondrés contre un mur, qu'on ne remarque qu'à la lampe. Le faisceau les réveille, comme une
// course tout près d'eux, un bruit proche ou le cri d'un voisin. Endormis, on les achève sans danger. Pur.
//   e.etat : 'dort' ; leur corps est celui d'un zombie renversé (e.chute, ragdoll.js), déjà retombé quand la partie commence.
// Événement : reveil { x, y, id }. Ils se relèvent en RELEVE_S (game.js), puis sont alertés ou vont voir.
import { lineClear, RELEVE_S } from './game.js';
import { chuter, updateRagdolls } from './ragdoll.js';
import { alerter, PAR_METRE } from './furtif.js';

// lampe : portée (m), demi-angle (rad), s dans le faisceau ; course : m ; oreille : part de la portée d'un bruit ; cri : m
export const SOMMEIL = { lampe: 15, angle: .34, lueurS: .7, course: 2.6, oreille: .35, cri: 3 };

export function endormir(state, e) {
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
// Il ouvre les yeux. L'appelant lui donne son nouvel état.
export function ouvrirLesYeux(state, e) {
  e.etat = 'calme'; e.auSol = Math.min(e.auSol || RELEVE_S, RELEVE_S);
  state.events.push({ type: 'reveil', x: e.x, y: e.y, id: e.id });
}
// À chaque pas ; vrai s'il dort encore.
export function dormir(state, e, p, dt) {
  const r = state.rogue, dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
  if (d < SOMMEIL.lampe * PAR_METRE) {
    if (p.moving && !p.marche && !p.accroupi && d < SOMMEIL.course * PAR_METRE && lineClear(state, p.x, p.y, e.x, e.y)) { alerter(state, e); return false; }
    const a = Math.atan2(dy, dx) - p.angle, vise = p.lampe && (r.noir || r.nuit) && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < SOMMEIL.angle && lineClear(state, p.x, p.y, e.x, e.y);
    e.lueurT = Math.max(0, (e.lueurT || 0) + (vise ? dt : -dt));
    if (e.lueurT >= SOMMEIL.lueurS) { alerter(state, e); return false; }
  }
  return true;
}
