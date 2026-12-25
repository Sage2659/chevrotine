// La glissade (tous les modes) : en courant, le bouton pour s'accroupir le jette au sol, dans le sens de sa course. Il va plus vite, passe sous les coups, les
// crachats et les balles, fauche les jambes de ceux qu'il touche, enfonce les portes, et tire où il veut tout du long. Pur.
//   player.glisse = { t, ux, uy, touches [id], bute (s arrêté contre un mur) } ou null ; player.glisseCd : s avant la suivante.
//   commencerGlissade(state, input) → vrai si l'appui a servi (sinon il s'accroupit) ; allureGlissade(state, dt) → part de sa vitesse de course, 0 : aucune glissade ;
//   faucher(state, dt, x0, y0) : après le déplacement, (x0, y0) étant la place d'avant ;
//   allureLibre(state, input, dt) : l'allure hors du roguelite (rogue.js : allureRogue) : s'accroupir, glisser.
// Événements : glisse { x, y, ang }, faucher { x, y, ang, id }, coupPied (glisse : vrai) contre une porte, esquive { x, y }.
import { hurtEnemy, lineClear } from './game.js';
import { projeter } from './chocs.js';
import { ENDURANCE } from './weapons.js';
import { noterEsquive } from './nettoyage.js';

// vite, fin : part de sa vitesse au départ et à l'arrivée ; tient : part de la durée à pleine vitesse ; large : unités ajoutées aux deux rayons.
export const ACCROUPI = .45;                         // part de sa vitesse, accroupi
export const GLISSE = { duree: .42, vite: 1.65, fin: .8, tient: .45, cout: 12, cd: .25, degats: 10, recul: 620, large: 9, bute: .05 };

export function commencerGlissade(state, input) {
  const p = state.player, m = Math.hypot(input.moveX || 0, input.moveY || 0); if (p.glisse) return true;
  if (p.accroupi || p.marche || !p.moving || m < .5 || p.porte || p.soin || p.exec || p.saut || p.marches || p.grimpe || p.sansJambe || state.rogue && (state.rogue.fouille || state.rogue.pousse)) return false;
  if (p.glisseCd > 0) return true;
  p.endurance ??= ENDURANCE.max; if (p.endurance < GLISSE.cout) { if (!p.essouffle) state.events.push({ type: 'essouffle' }); p.essouffle = true; return true; }
  p.essouffle = false; p.endurance -= GLISSE.cout; p.reposEndurance = 0;
  p.glisse = { t: 0, ux: input.moveX / m, uy: input.moveY / m, touches: [], bute: 0 };
  state.events.push({ type: 'glisse', x: p.x, y: p.y, ang: Math.atan2(p.glisse.uy, p.glisse.ux) }); return true;
}
export function allureLibre(state, input, dt) {
  const p = state.player; if (input.accroupi && !commencerGlissade(state, input)) p.accroupi = !p.accroupi;
  return allureGlissade(state, dt) || (p.accroupi ? ACCROUPI : 1);
}
export function arreterGlissade(p) { if (p.glisse) { p.glisse = null; p.glisseCd = GLISSE.cd; } }
export function allureGlissade(state, dt) {
  const p = state.player, g = p.glisse; if (!g) { if (p.glisseCd > 0) p.glisseCd -= dt; return 0; }
  if (p.exec || p.porte || p.saut || p.marches || p.grimpe || (g.t += dt) >= GLISSE.duree) { arreterGlissade(p); return 0; }
  const u = Math.max(0, (g.t / GLISSE.duree - GLISSE.tient) / (1 - GLISSE.tient)); return GLISSE.vite + (GLISSE.fin - GLISSE.vite) * u * u;
}
export function faucher(state, dt, x0, y0) {
  const p = state.player, g = p.glisse; if (!g || !(dt > 0)) return; const ang = Math.atan2(g.uy, g.ux);
  for (const e of state.enemies.slice()) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy); if (e.dead || g.touches.includes(e.id) || !!e.toit !== !!p.toit || d > e.r + p.r + GLISSE.large || (d > e.r && dx * g.ux + dy * g.uy < 0) || !lineClear(state, p.x, p.y, e.x, e.y)) continue;
    g.touches.push(e.id); state.events.push({ type: 'faucher', x: e.x, y: e.y, ang, id: e.id });
    if (e.type === 'brute') { e.lent = .25; e.stagger = Math.max(e.stagger, .6); arreterGlissade(p); return; }   // un géant l'arrête net
    // de côté plutôt que droit devant : il passe, les corps s'écartent
    const s = g.ux * dy - g.uy * dx >= 0 ? 1 : -1, a = ang + s * .7;
    hurtEnemy(state, e, GLISSE.degats, Math.cos(a) * GLISSE.recul, Math.sin(a) * GLISSE.recul, 'melee'); if (!e.dead) { if (state.rogue) projeter(state, e, a); e.fauche = state.time; }
  }
  // contre un mur, il s'arrête ; contre une porte, il passe
  const fait = (p.x - x0) * g.ux + (p.y - y0) * g.uy, voulu = Math.hypot(p.x - x0, p.y - y0);
  if (fait > voulu * .5 && fait > 30 * dt) { g.bute = 0; return; }
  if ((g.bute += dt) < GLISSE.bute) return;
  if (!g.porte) { g.porte = true; g.bute = -.06; state.events.push({ type: 'coupPied', x: p.x, y: p.y, ang, hits: 0, crosse: false, glisse: true }); return; }
  arreterGlissade(p);
}
// Ce qui l'aurait touché passe au-dessus de lui.
export function passeSous(state, p) {
  if (!p.glisse) return false; if (!p.glisse.esquive) { p.glisse.esquive = true; state.events.push({ type: 'esquive', x: p.x, y: p.y }); noterEsquive(state); } return true;
}
