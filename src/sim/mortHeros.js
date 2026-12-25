// La mort d'un héros, comme celle d'un zombie : un corps physique (ragdoll.js), des membres arrachés (gibs.js) selon ce qui l'a tué. Pur.
//   abattre(state, p, cause, ang, { coupe, entier })  mort pour de bon : p.corps (id de son cadavre, ou 'eclate') jusqu'à son retour ;
//     cause : 'bullet', 'heavy' (chevrotine, armes lourdes : tout peut partir), 'blade' (katana, coupe : le sens du coup), 'explosion', 'griffe' ; entier : rien d'autre n'est arraché.
//   effondrer(state, p, ang)                          à terre, qu'on peut encore relever (coop.js) : p.chute, un corps qui tombe sans être un cadavre
//   redresser(state, p), suivreChutes(state)          il se relève là où gisait son corps ; il est là où est son corps
//   perdreBras(state, p, cote), perdreJambe(state, p, cote)  'L' ou 'R', vivant ; entierDeNouveau(p)
import { dismemberDead, signaler, spawnGib } from './gibs.js';
import { chuter, relever, spawnRagdoll } from './ragdoll.js';

const MEMBRES = ['armL', 'armR', 'legL', 'legR'];
export function entierDeNouveau(p) { for (const m of MEMBRES) p[m] = true; p.headless = p.crawl = false; p.corps = null; }
// Ce que ragdoll.js et gibs.js attendent d'un ennemi ; heros : son numéro (sa tenue à l'image).
const forme = (state, p, ang) => ({
  id: state.nextId++, heros: p.n || 0, type: 'hero', x: p.x, y: p.y, z0: p.z0 || 0, r: p.r, ang: p.angle, hitAng: ang ?? p.angle + Math.PI, kvx: 0, kvy: 0, burn: 0,
  armL: p.armL !== false, armR: p.armR !== false, legL: p.legL !== false, legR: p.legR !== false, headless: !!p.headless, crawl: !!p.crawl,
});

export function abattre(state, p, cause, ang, { coupe = 0, entier = false } = {}) {
  if (p.corps) return; if (p.chute) redresser(state, p);
  const e = Object.assign(forme(state, p, ang), { coupe });
  const eclate = !entier && dismemberDead(state, e, cause);
  if (!eclate) spawnRagdoll(state, e, cause);
  p.corps = eclate ? 'eclate' : e.id; p.moving = false; p.glisse = null; p.accroupi = false;
  state.events.push({ type: 'mortHeros', x: p.x, y: p.y, z0: p.z0 || 0, n: p.n || 0, cause, ang: e.hitAng, eclate, headless: !!e.headless, crawl: !!p.crawl });
}

export function effondrer(state, p, ang) { if (p.chute) return; const e = forme(state, p, ang); chuter(state, e); p.chute = e.chute; p.accroupi = false; }
export function redresser(state, p) { if (!p.chute) return; const e = { chute: p.chute, x: p.x, y: p.y }; relever(state, e); p.chute = null; p.x = e.x; p.y = e.y; }
export function suivreChutes(state) { for (const p of state.joueurs) if (p.chute) { p.x = p.chute.x; p.y = p.chute.y; } }

export function perdreBras(state, p, cote) { if (p['arm' + cote] === false) return false; p['arm' + cote] = false; spawnGib(state, p, 'arm', .9, cote); signaler(state, p, 'arm', cote); return true; }
export function perdreJambe(state, p, cote) { if (p['leg' + cote] === false) return false; p['leg' + cote] = false; spawnGib(state, p, 'leg', .9, cote); signaler(state, p, 'leg', cote); return true; }
