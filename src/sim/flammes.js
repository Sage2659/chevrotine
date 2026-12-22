// Le feu qui prend par terre, sur les cartes du mode roguelite : haie touchée par une explosion, cocktail Molotov, essence allumée. Pur, aléatoire par state.rng.
//   state.flammes [{ x, y, r (rayon) [u], t (s qui restent), dose }] ; allumer(state, x, y, r, duree) ; updateFlammes(state, dt)
//   state.flaques [{ x, y, r, sorte ('essence' | 'eau' | 'glace'), feu (s avant de prendre, -1 : non) }] : elements.js en pose ; l'essence s'enflamme de proche en proche.
// Dedans, les zombies prennent feu, le héros brûle, les barils sautent, la haie se consume et passe le feu à ses voisines.
import { hurtPlayer, igniteBarrel } from './game.js';
import { bruler } from './casse.js';

const BRULE_S = 1.6, DOULEUR = 7, PAS_S = .45, PROPAGE = .4, MAX = 60;
export function allumer(state, x, y, r, duree) {
  const l = state.flammes || (state.flammes = []), d = l.find(f => Math.hypot(f.x - x, f.y - y) < Math.min(20, r * .5));
  if (d) { d.t = Math.max(d.t, duree); d.r = Math.max(d.r, r); return d; }
  if (l.length >= MAX) return null;
  const f = { x, y, r, t: duree, dose: 0 }; l.push(f); return f;
}
export function updateFlammes(state, dt) {
  const { map, flaques } = state, T = map.tile, p = state.player;
  if (flaques) for (const q of flaques) if (q.feu >= 0 && (q.feu -= dt) < 0) { allumer(state, q.x, q.y, q.r, 9 + state.rng() * 4); q.pris = true; }
  if (flaques && flaques.some(q => q.pris)) state.flaques = flaques.filter(q => !q.pris);
  const l = state.flammes; if (!l || !l.length) return;
  for (const f of l.slice()) {
    f.t -= dt; const R = f.r * Math.min(1, f.t / .8);
    for (const e of state.enemies) if (!e.toit && Math.hypot(e.x - f.x, e.y - f.y) < R + e.r * .5) e.burn = Math.max(e.burn, BRULE_S);
    for (const b of state.barrels) if (!b.exploded && Math.hypot(b.x - f.x, b.y - f.y) < R + 10) igniteBarrel(state, b, .5);
    if ((f.dose -= dt) > 0) continue; f.dose = PAS_S;
    if (!p.toit && Math.hypot(p.x - f.x, p.y - f.y) < R + 4) hurtPlayer(state, DOULEUR, p);
    for (const q of state.flaques || []) if (q.sorte === 'essence' && q.feu < 0 && Math.hypot(q.x - f.x, q.y - f.y) < f.r + q.r + 8) q.feu = .12;
    const c = Math.floor(f.x / T), r = Math.floor(f.y / T), k = r * map.cols + c;
    if (bruler(state, k, PAS_S)) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (bruler(state, k + a + b * map.cols, 0) === false && state.rng() < PROPAGE) allumer(state, (c + a + .5) * T, (r + b + .5) * T, 26, 4);
  }
  state.flammes = l.filter(f => f.t > 0);
}
