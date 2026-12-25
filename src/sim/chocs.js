// Un corps projeté par un coup de pied (porter.js) : ce qu'il heurte lui fait mal. Pur.
//   projeter(state, e, ang) : à appeler juste après le coup ; e.pousse = { ux, uy, t, v (vitesse à l'image d'avant), touches }
//   updateChocs(state, dt) : après les corps physiques (ragdoll.js). Contre un mur, une voiture, un arbre, un meuble : un gros choc, qui casse aussi ce qui casse
//     (casse.js). Contre un autre zombie : les deux encaissent, et l'autre tombe. Contre un géant : comme un mur.
// Événement : percute { x, y, z, ang, force (0 à 1), quoi ('mur' | 'zombie'), id }.
import { hurtEnemy, killEnemy, solidCell } from './game.js';
import { VIDE } from './chantier.js';
import { force as forceBonus } from './progres.js';

// Dégâts à pleine vitesse ; depart : vitesse (u/s) sous laquelle un choc ne compte plus ; pleine : vitesse du plus gros choc ; renverse : recul du zombie heurté.
export const CHOC = { mur: 58, zombie: 18, depart: 130, pleine: 420, renverse: 320, duree: 1.1, devant: 13 };
const TRONC = [0, 1, 2];                             // tête, poitrine, bassin

export function projeter(state, e, ang) { if (!e.dead && e.chute) e.pousse = { ux: Math.cos(ang), uy: Math.sin(ang), t: 0, v: 0, touches: [e.id] }; }

export function updateChocs(state, dt) {
  const T = state.map.tile; let n = 0; if (state.engloutis && state.engloutis.length) { for (const q of state.engloutis) q.t += dt; state.engloutis = state.engloutis.filter(q => q.t < .7); }
  for (const e of state.enemies) if (e.pousse) n++;
  if (!n) return;
  for (const e of state.enemies.slice()) {
    const q = e.pousse; if (!q || e.dead) continue;
    const c = e.chute; q.t += dt; if (!c || q.t > CHOC.duree) { e.pousse = null; continue; }
    // la plus grande vitesse du tronc dans le sens du coup, au dernier pas des corps
    let v = 0, mur = null; for (const i of TRONC) { const p = c.pts[i]; v = Math.max(v, ((p.x - p.px) * q.ux + (p.y - p.py) * q.uy) * 60); }
    for (const i of TRONC) { const p = c.pts[i], d = CHOC.devant + e.r * .3; if (!mur && solidCell(state.map, Math.floor((p.x + q.ux * d) / T), Math.floor((p.y + q.uy * d) / T))) mur = p; }
    const avant = Math.max(q.v, v); q.v = v;
    if (mur && state.rogue && !e.toit && avant > CHOC.depart * .6) {   // au bord d'un trou : il y tombe, et son corps avec
      const d = CHOC.devant + e.r * .3, k = Math.floor((mur.y + q.uy * d) / T) * state.map.cols + Math.floor((mur.x + q.ux * d) / T);
      if (state.map.grid[k] === VIDE) { const x = mur.x + q.ux * T, y = mur.y + q.uy * T; e.pousse = null; killEnemy(state, e, 'melee'); for (const n of ['corpses', 'chutes']) if (state[n]) state[n] = state[n].filter(o => o.id !== e.id); (state.engloutis ||= []).push({ x: mur.x, y: mur.y, ux: q.ux, uy: q.uy, t: 0 }); state.events.push({ type: 'gouffre', x, y, id: e.id }, { type: 'choc', x, y }); continue; }   // engloutis : la chute, vue par render/lieux.js
    }
    if (mur && avant > CHOC.depart) { percuter(state, e, mur.x, mur.y, avant, 'mur'); e.pousse = null; continue; }
    if (v < CHOC.depart) { if (q.t > .2) e.pousse = null; continue; }
    const m = c.pts[1];
    for (const o of state.enemies.slice()) {
      if (o.dead || q.touches.includes(o.id) || o.auSol > 0 || !!o.toit !== !!e.toit || Math.hypot(o.x - m.x, o.y - m.y) > o.r + e.r + 4) continue;
      q.touches.push(o.id);
      if (o.type === 'brute') { o.lent = .25; o.stagger = Math.max(o.stagger, .5); percuter(state, e, m.x, m.y, v, 'mur'); e.pousse = null; break; }
      const f = Math.min(1, v / CHOC.pleine), a = Math.atan2(o.y - m.y, o.x - m.x);
      hurtEnemy(state, o, CHOC.zombie * f * (1 + forceBonus(state, 'botte')), Math.cos(a) * CHOC.renverse, Math.sin(a) * CHOC.renverse, 'melee');
      percuter(state, e, m.x, m.y, v, 'zombie'); if (e.dead) break;
    }
  }
}
function percuter(state, e, x, y, v, quoi) {
  const q = e.pousse, f = Math.min(1, v / CHOC.pleine);
  state.events.push({ type: 'percute', x, y, z: 30, ang: Math.atan2(q.uy, q.ux), force: f, quoi, id: e.id });
  hurtEnemy(state, e, CHOC[quoi] * f * (1 + forceBonus(state, 'botte')), q.ux, q.uy, 'melee');
}
