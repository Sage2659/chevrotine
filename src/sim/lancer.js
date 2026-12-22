// Les géants lancent parfois un cadavre, ou un zombie vivant, sur le joueur. Rare : pas leur façon première de se battre.
// Le géant s'arrête, ramasse le corps à ses pieds, le lève au-dessus de sa tête (LEVER_S), puis le jette en cloche vers le
// joueur. Le corps vole en ragdoll ; s'il tombe près du joueur, il le blesse. Un zombie vivant lancé reste au sol à
// l'arrivée, puis se relève en poupée de chiffon comme tout zombie renversé (game.js : e.auSol, ragdoll.js : chuter).
// Tout est déterministe (state.rng). updateLancers : après updateRagdolls, pour tenir les corps levés là où il faut.
import { ETYPES } from './config.js';
import { chuter, decrocher } from './ragdoll.js';
import { AU_SOL_S, hurtPlayer, lineClear } from './game.js';

export const LANCER = {
  attente: [9, 18],          // s entre deux lancers possibles d'un même géant (et avant le premier)
  chance: .55,               // l'occasion se présente : il la saisit une fois sur deux à peu près
  reessai: 2.5,              // s avant de retenter quand il a laissé passer l'occasion
  portee: [90, 320],         // distance au joueur où il lance
  ramasse: 48,               // rayon où il trouve de quoi lancer
  lever: .6,                 // s : il se baisse, prend le corps et le lève au-dessus de sa tête
  vitesse: 330,              // u/s à l'horizontale : vol entre VOL[0] et VOL[1] s
  vol: [.45, .95],
  ecart: 14,                 // u : il ne vise pas parfaitement
  degats: 14, rayon: 30,     // blessure si le corps tombe à moins de rayon du joueur
};
const G = 900 * 1.95;        // gravité des ragdolls (ragdoll.js : 900 × K), u/s²
const lisse = u => u * u * (3 - 2 * u);
const entre = (state, [a, b]) => a + state.rng() * (b - a);

// Un corps à prendre près du géant : un cadavre libre, ou un petit zombie vivant debout.
function trouver(state, g) {
  const r2 = LANCER.ramasse * LANCER.ramasse, pres = (x, y) => (x - g.x) ** 2 + (y - g.y) ** 2 < r2;
  for (const c of state.corpses) if (c.type !== 'brute' && !c.jeu && !c.porte && pres(c.pts[2].x, c.pts[2].y)) return { c };
  for (const e of state.enemies) if (e !== g && e.type !== 'brute' && !e.dead && !e.chute && !e.tenu && !(e.auSol > 0) && pres(e.x, e.y)) return { e };
  return null;
}

// Dans updateEnemies, pour un géant : true s'il est occupé à lancer (il ne marche pas, n'attaque pas cette image).
export function geantLance(state, g, dt, d) {
  const p = state.player;
  if (g.lancer) {
    const L = g.lancer; L.t += dt;
    g.ang = Math.atan2(p.y - g.y, p.x - g.x); g.anim = 'idle';
    if (!present(state, L.c)) { g.lancer = null; return false; }   // le corps a disparu (aplati, éclaté)
    if (L.t >= LANCER.lever) { jeter(state, g, L.c); g.lancer = null; g.atkAnim = .35; }
    return true;
  }
  if (g.cdLancer === undefined) g.cdLancer = entre(state, LANCER.attente);
  if ((g.cdLancer -= dt) > 0) return false;
  if (d < LANCER.portee[0] || d > LANCER.portee[1] || !lineClear(state, g.x, g.y, p.x, p.y)) return false;
  const proie = trouver(state, g);
  if (!proie) return false;
  if (state.rng() > LANCER.chance) { g.cdLancer = LANCER.reessai; return false; }
  g.cdLancer = entre(state, LANCER.attente);
  let c = proie.c;
  if (proie.e) { const e = proie.e; c = chuter(state, e); e.kvx = e.kvy = 0; e.auSol = Infinity; e.lance = true; }   // il le saisit : son corps est désormais un ragdoll
  else decrocher(state, c);
  c.porte = g.id;
  const m = centre(c);
  g.lancer = { c, t: 0, x0: m[0], y0: m[1], z0: m[2], gx: g.x, gy: g.y };   // gx, gy : il ne bouge plus d'ici jusqu'au lancer
  g.kvx = g.kvy = 0;
  state.events.push({ type: 'geantRamasse', x: g.x, y: g.y, id: g.id });
  return true;
}

function present(state, c) { return state.corpses.includes(c) || (state.chutes && state.chutes.includes(c)); }
function centre(c) {
  let x = 0, y = 0, z = 0; for (const q of c.pts) { x += q.x; y += q.y; z += q.z; }
  const n = c.pts.length; return [x / n, y / n, z / n];
}
// Déplace tout le corps (sans lui donner de vitesse) pour que son centre soit en (x, y, z).
function placer(c, x, y, z) {
  const [cx, cy, cz] = centre(c), dx = x - cx, dy = y - cy, dz = z - cz;
  for (const q of c.pts) { q.x += dx; q.y += dy; q.z += dz; q.ox = q.px = q.x; q.oy = q.py = q.y; q.oz = q.z; }
  c.settled = false; c.still = c.life = 0; c.version = (c.version || 0) + 1;
}
function auDessus(g) {
  const h = 65 * ETYPES.brute.scale;   // tête du géant, environ (ragdoll.js : HAUTEUR_PERSO × échelle)
  return [g.x + Math.cos(g.ang) * 6, g.y + Math.sin(g.ang) * 6, h * 1.05];
}

function jeter(state, g, c) {
  const p = state.player, a = state.rng() * Math.PI * 2, r = state.rng() * LANCER.ecart;
  const tx = p.x + Math.cos(a) * r, ty = p.y + Math.sin(a) * r;
  const [x0, y0, z0] = centre(c), D = Math.hypot(tx - x0, ty - y0);
  const T = Math.min(LANCER.vol[1], Math.max(LANCER.vol[0], D / LANCER.vitesse));
  const vx = (tx - x0) / T, vy = (ty - y0) / T, vz = G * T / 2 - z0 / T;
  const pas = 1 / 60;
  for (const q of c.pts) { q.ox = q.x - vx * pas; q.oy = q.y - vy * pas; q.oz = q.z - vz * pas; }
  c.porte = null; c.settled = false; c.still = c.life = 0; c.hitAng = Math.atan2(vy, vx);
  const vivant = state.enemies.find(e => e.chute === c);
  if (vivant) { vivant.auSol = T + AU_SOL_S; vivant.hitAng = c.hitAng; }   // il vole, reste au sol, puis se relève
  (state.projetes ||= []).push({ x: tx, y: ty, t: T });
  state.events.push({ type: 'geantLance', x: g.x, y: g.y, id: g.id, ang: c.hitAng });
}

// Après updateRagdolls : les corps levés suivent le géant ; un corps lancé qui retombe près du joueur le blesse.
export function updateLancers(state, dt) {
  for (const g of state.enemies) {
    const L = g.lancer; if (!L) continue;
    g.x = L.gx; g.y = L.gy; g.kvx = g.kvy = 0;          // planté : ni les autres ni le corps qu'il porte ne le poussent
    const u = lisse(Math.min(1, L.t / LANCER.lever)), [hx, hy, hz] = auDessus(g);
    placer(L.c, L.x0 + (hx - L.x0) * u, L.y0 + (hy - L.y0) * u, L.z0 + (hz - L.z0) * u);
  }
  // un géant mort lâche ce qu'il tenait
  for (const c of state.corpses) if (c.porte && !state.enemies.some(g => g.id === c.porte && g.lancer)) c.porte = null;
  if (state.chutes) for (const c of state.chutes) if (c.porte && !state.enemies.some(g => g.id === c.porte && g.lancer)) {
    c.porte = null; const e = state.enemies.find(e => e.chute === c); if (e && e.auSol === Infinity) e.auSol = AU_SOL_S;
  }
  const P = state.projetes; if (!P) return;
  for (let i = P.length - 1; i >= 0; i--) {
    if ((P[i].t -= dt) > 0) continue;
    const { x, y } = P[i]; P.splice(i, 1);
    state.events.push({ type: 'impactLance', x, y });
    for (const p of state.joueurs || [state.player]) if (Math.hypot(p.x - x, p.y - y) < LANCER.rayon) hurtPlayer(state, LANCER.degats, p);
  }
}
