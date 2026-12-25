// La mort d'un héros, comme celle d'un zombie : un corps physique (ragdoll.js), des membres arrachés (gibs.js) selon ce qui l'a tué. Pur.
//   abattre(state, p, cause, ang, { coupe, entier })  mort pour de bon : p.corps (id de son cadavre, ou 'eclate') jusqu'à son retour ;
//     chute (duel : duelChutes.js) : { jeu (des fils le tiennent : marionnette.js), doux (sans l'élan du coup), ang, elan(corps), dos (il gisait sur le dos) } ;
//     cause : 'bullet', 'heavy' (chevrotine, armes lourdes : tout peut partir), 'blade' (katana, coupe : le sens du coup), 'explosion', 'griffe' ; entier : rien d'autre n'est arraché.
//   effondrer(state, p, ang)                          à terre, qu'on peut encore relever (coop.js) : p.chute, un corps qui tombe sans être un cadavre
//   redresser(state, p), suivreChutes(state)          il se relève là où gisait son corps ; il est là où est son corps
//   perdreBras(state, p, cote)                        'L' ou 'R', vivant ; entierDeNouveau(p)
import { dismemberDead, signaler, spawnGib } from './gibs.js';
import { chuter, mourirEnMarionnette, relever, spawnRagdoll } from './ragdoll.js';

const MEMBRES = ['armL', 'armR', 'legL', 'legR'];
export function entierDeNouveau(p) { for (const m of MEMBRES) p[m] = true; p.headless = p.crawl = false; p.corps = null; }
// Ce que ragdoll.js et gibs.js attendent d'un ennemi ; heros : son numéro (sa tenue à l'image).
const forme = (state, p, ang) => ({
  id: state.nextId++, heros: p.n || 0, type: 'hero', x: p.x, y: p.y, z0: p.z0 || 0, r: p.r, ang: p.angle, hitAng: ang ?? p.angle + Math.PI, kvx: 0, kvy: 0, burn: 0,
  armL: p.armL !== false, armR: p.armR !== false, legL: p.legL !== false, legR: p.legR !== false, headless: !!p.headless, crawl: !!p.crawl,
  jambe: p.jambe || null, jambesFixes: !!state.duel,   // duel : une jambe criblée, jamais arrachée
});

// Couché sur le dos : les pieds du côté où il regarde, la gauche et la droite échangées (ragdollPose.js lit là de quel côté est son ventre).
const PLACES = ['x', 'y', 'z', 'ox', 'oy', 'oz', 'px', 'py', 'pz'];
function retourner(c) { for (const [i, k] of [[3, 4], [5, 6]]) for (const q of PLACES) [c.pts[i][q], c.pts[k][q]] = [c.pts[k][q], c.pts[i][q]]; for (const i of [3, 4]) for (const q of ['z', 'oz', 'pz']) c.pts[i][q] += .06 * c.H; }

export function abattre(state, p, cause, ang, { coupe = 0, entier = false, chute = null } = {}) {
  if (p.corps) return; if (p.chute) redresser(state, p);
  const e = Object.assign(forme(state, p, ang), { coupe });
  const eclate = !entier && dismemberDead(state, e, cause);
  const sens = e.hitAng;
  if (!eclate) {
    if (chute && chute.dos) e.ang += Math.PI; if (chute && chute.ang !== undefined) e.hitAng = chute.ang; if (chute && chute.doux) e.doux = true;
    const c = chute && chute.jeu ? mourirEnMarionnette(state, e, cause, chute.jeu) : spawnRagdoll(state, e, cause);
    if (chute && chute.dos) retourner(c); if (chute && chute.elan) chute.elan(c); c.hitAng = e.hitAng = sens;
  }
  p.corps = eclate ? 'eclate' : e.id; p.moving = false; p.glisse = null; p.accroupi = false;
  state.events.push({ type: 'mortHeros', x: p.x, y: p.y, z0: p.z0 || 0, n: p.n || 0, cause, ang: e.hitAng, eclate, headless: !!e.headless, crawl: !!p.crawl });
}

export function effondrer(state, p, ang) { if (p.chute) return; const e = forme(state, p, ang); chuter(state, e); p.chute = e.chute; p.accroupi = false; }
export function redresser(state, p) { if (!p.chute) return; const e = { chute: p.chute, x: p.x, y: p.y }; relever(state, e); p.chute = null; p.x = e.x; p.y = e.y; }
export function suivreChutes(state) { for (const p of state.joueurs) if (p.chute) { p.x = p.chute.x; p.y = p.chute.y; } }

export function perdreBras(state, p, cote) { if (p['arm' + cote] === false) return false; p['arm' + cote] = false; spawnGib(state, p, 'arm', .9, cote); signaler(state, p, 'arm', cote); return true; }
