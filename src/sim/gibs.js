// Démembrement (ancien:1057-1074, 1105-1127, 1492-1531). Pur, aléatoire par state.rng.
// Ennemi : armL, armR, legL, legR (false = perdu ; armL/armR valent aussi false pour un cracheur, qui n'en
// perd jamais), headless, crawl. Un membre perdu part en morceau dans state.gibs :
//   { id, src (id de l'ennemi), kind: 'head'|'arm'|'leg'|'torso'|'chunk', side: 'L'|'R'|null, etype, burnt, x, y, z (hauteur), vx, vy, vz,
//     ang, va (rotation autour de la verticale), age (s), rest (s à l'arrêt), pose (immobile) }
// L'ancien jeu fondait les morceaux posés dans le sol ; ici ils restent dans la liste, 60 au plus (les plus
// anciens partent), et une explosion peut les relancer.
// Événements : dismember { part, side, x, y, id, etype, ang, crawl, z0 }, gibBounce et goutte { x, y, z?, etype }.
import { ETYPES } from './config.js';
import { pleinEn } from './game.js';
import { hauteurToit, toitEn } from './couvert.js';

export const MAX_GIBS = 60;
const TAU = Math.PI * 2;
const rand = (state, a, b) => a + state.rng() * (b - a);

export function spawnGib(state, e, kind, power = 1, side = null) {
  while (state.gibs.length >= MAX_GIBS) state.gibs.shift();
  const base = e.hitAng !== undefined ? e.hitAng : rand(state, 0, TAU);
  const ecart = e.coupe ? .35 : 1.1;                // tranché : les morceaux partent dans le sens de la lame
  const a = base + rand(state, -ecart, ecart), s = rand(state, 50, 150) * power;
  state.gibs.push({
    id: state.nextId++, src: e.type ? e.heros ?? e.id : e.n || 0, kind, side, etype: e.type || 'hero', burnt: e.burn > 0,
    x: e.x + rand(state, -4, 4), y: e.y + rand(state, -4, 4), z: 6 + (e.z0 || 0),
    vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(state, 80, 170) * Math.min(1.4, power),
    ang: rand(state, 0, TAU), va: rand(state, -14, 14), age: 0, rest: 0, pose: false,
  });
}

// Un héros vivant (mortHeros.js) n'a pas de type : ses morceaux sont ceux de sa tenue (src : son numéro).
export function signaler(state, e, part, side) {
  state.events.push({ type: 'dismember', part, side, x: e.x, y: e.y, id: e.id, etype: e.type || 'hero', ang: e.hitAng ?? e.ang, crawl: !!e.crawl, z0: e.z0 || 0 });
}

export function loseArm(state, e, side) {
  const cle = side === 'L' ? 'armL' : 'armR';
  if (!e[cle]) return;
  e[cle] = false;
  spawnGib(state, e, 'arm', .8, side);
  signaler(state, e, 'arm', side);
}

// Tête arrachée d'une balle : il continue d'avancer et de frapper.
export function loseHead(state, e) {
  if (e.headless) return;
  e.headless = true;
  spawnGib(state, e, 'head', 1);
  signaler(state, e, 'head', null);
}

// Le zombie continue en rampant ; une jambe restante aide un peu.
export function loseLeg(state, e, side) {
  const cle = side === 'L' ? 'legL' : 'legR';
  if (!e[cle]) return;
  e[cle] = false;
  spawnGib(state, e, 'leg', .9, side);
  signaler(state, e, 'leg', side);
  if (!e.crawl) { e.crawl = true; e.stagger = .6; e.lent = .25; e.auSol = 0; e.tombe = true; }   // tombe : game.js (tomberRampant)
  e.speed = ETYPES[e.type].speed * (e.legL || e.legR ? .42 : .32) * rand(state, .9, 1.1);
}

// Une lame coupe toujours. Coup orienté (e.coupe : 1, de la droite du héros vers sa gauche, donc du côté gauche du zombie qui lui
// fait face) : d'abord le bras par où la lame entre, puis l'autre, puis une jambe du même côté. Sinon un membre restant au hasard.
// La brute garde ses jambes, le cracheur ses bras.
// En diagonale (e.coupeBas), la lame descend : le bras d'entrée, puis la jambe du côté où elle ressort.
function trancher(state, e) {
  const reste = [], entre = e.coupe > 0 ? 'L' : 'R', sort = entre === 'L' ? 'R' : 'L', bras = [], jambes = [];
  if (ETYPES[e.type].arms) for (const c of e.coupe ? [entre, sort] : ['L', 'R']) if (e['arm' + c]) bras.push('arm' + c);
  if (e.type !== 'brute') for (const c of e.coupe ? (e.coupeBas ? [sort, entre] : [entre, sort]) : ['L', 'R']) if (e['leg' + c]) jambes.push('leg' + c);
  if (e.coupe && e.coupeBas && !bras.includes('arm' + entre)) reste.push(...jambes, ...bras); else reste.push(...bras, ...jambes);
  if (!reste.length) return;
  const m = e.coupe ? reste[0] : reste[Math.floor(state.rng() * reste.length) % reste.length];
  (m[0] === 'a' ? loseArm : loseLeg)(state, e, m[3]);
}

// Membres arrachés par un coup non mortel : la lame coupe à chaque fois ; pour le reste, un seul tirage par salve (.15 s), les
// plombs d'une cartouche comptent pour un. À appeler après les dégâts.
// Un géant ne perd pas ses membres : chaque coup qui porte lui arrache de petits morceaux de chair (plus avec les plombs).
export const MORCEAU_GEANT = { bullet: .8, heavy: 1, melee: .8, explosion: 1 };
export const JAMBE_GEANT = { bullet: .012, heavy: .04, melee: .02, explosion: .15 };
function ecorner(state, e, cause) {
  if (state.rng() >= (MORCEAU_GEANT[cause] ?? 0)) return;
  const n = (cause === 'heavy' || cause === 'explosion' ? 3 : 1) + (state.rng() < .5 ? 1 : 0);   // il se défait par morceaux
  for (let i = 0; i < n; i++) spawnGib(state, e, 'chunk', .55);
  state.events.push({ type: 'goutte', x: e.x, y: e.y, z: 30 + (e.z0 || 0), etype: e.type });
}

export function rollLimbs(state, e, cause) {
  if (e.type === 'pillard') return;                 // un humain reste entier tant qu'il est debout
  if (cause === 'blade') { trancher(state, e); return; }
  if (state.time - (e.limbT ?? -9) < .15) return;
  e.limbT = state.time;
  if (cause === 'fire') return;
  if (e.type === 'brute') ecorner(state, e, cause);
  if (ETYPES[e.type].arms && e.hp < e.max * .65 && state.rng() < (cause === 'bullet' ? .12 : .35)) loseArm(state, e, state.rng() < .5 ? 'L' : 'R');
  if (e.type !== 'brute' && e.hp < e.max * .7 && state.rng() < (cause === 'explosion' ? .5 : cause === 'heavy' ? .18 : .02))
    loseLeg(state, e, e.legL && (!e.legR || state.rng() < .5) ? 'L' : 'R');
  // le géant : une jambe, très rarement, quand il est déjà bien entamé ; il finit alors à terre, à ramper
  else if (e.type === 'brute' && e.hp < e.max * .5 && state.rng() < (JAMBE_GEANT[cause] ?? 0))
    loseLeg(state, e, e.legL && (!e.legR || state.rng() < .5) ? 'L' : 'R');
}

// Mort : true si le corps vole en morceaux (aucun cadavre), sinon des membres peuvent encore partir. Éclatent : un cracheur toujours
// (il éclate sur place), sinon par une explosion (.4), une batte (ECLATE_BATTE) ou des plombs, torse ouvert (ECLATE_PLOMBS).
const TETE = { explosion: .35, heavy: .55, blade: .55, melee: .3, bullet: .15 };
export const ECLATE_BATTE = .2, ECLATE_PLOMBS = .22;
export function eclater(state, e, force) {
  if (!e.headless) spawnGib(state, e, 'head', 1.1 * force);
  spawnGib(state, e, 'torso', .9 * force);
  if (e.legL) spawnGib(state, e, 'leg', force, 'L'); if (e.legR) spawnGib(state, e, 'leg', force, 'R');
  if (e.armL) spawnGib(state, e, 'arm', 1.1 * force, 'L');
  if (e.armR) spawnGib(state, e, 'arm', 1.1 * force, 'R');
  for (let i = 0; i < 5; i++) spawnGib(state, e, 'chunk', 1.3 * force);
  return true;
}
export function dismemberDead(state, e, cause) {
  if (e.type === 'pillard' && cause !== 'explosion') return false;
  const { rng } = state;
  if (e.type === 'spitter' && cause !== 'fire') return eclater(state, e, .8);
  if (e.type !== 'brute' && (cause === 'melee' && rng() < ECLATE_BATTE || cause === 'heavy' && rng() < ECLATE_PLOMBS)) return eclater(state, e, 1.1);
  if (cause === 'explosion' && rng() < .4) {
    spawnGib(state, e, 'head', 1.4); spawnGib(state, e, 'torso', .9);
    spawnGib(state, e, 'leg', 1.2, 'L'); spawnGib(state, e, 'leg', 1.2, 'R');
    if (e.armL) spawnGib(state, e, 'arm', 1.3, 'L');
    if (e.armR) spawnGib(state, e, 'arm', 1.3, 'R');
    for (let i = 0; i < 5; i++) spawnGib(state, e, 'chunk', 1.5);
    return true;
  }
  if (rng() < (TETE[cause] || 0)) { e.headless = true; spawnGib(state, e, 'head', 1); }
  if (cause === 'explosion' || cause === 'heavy' || cause === 'blade') {
    const pJambe = e.jambesFixes ? 0 : cause === 'explosion' ? .35 : .12;   // jambesFixes : le duel (mortHeros.js)
    // katana : le bras par où la lame entre part toujours ; en diagonale, la jambe du côté où elle ressort, souvent
    const entre = e.coupe > 0 ? 'L' : e.coupe < 0 ? 'R' : null, sort = entre && (entre === 'L' ? 'R' : 'L');
    if (e.armL && rng() < (entre === 'L' ? 1 : .45)) { e.armL = false; spawnGib(state, e, 'arm', 1.1, 'L'); }
    if (e.armR && rng() < (entre === 'R' ? 1 : .45)) { e.armR = false; spawnGib(state, e, 'arm', 1.1, 'R'); }
    if (e.coupeBas && !e.jambesFixes && sort && e['leg' + sort] && e.type !== 'brute' && rng() < .6) { e['leg' + sort] = false; spawnGib(state, e, 'leg', 1.1, sort); }
    if (e.legL && rng() < pJambe) { e.legL = false; spawnGib(state, e, 'leg', 1.1, 'L'); }
    if (e.legR && rng() < pJambe) { e.legR = false; spawnGib(state, e, 'leg', 1.1, 'R'); }
    for (let i = 0; i < 2; i++) spawnGib(state, e, 'chunk', 1.2);
  }
  return false;
}

// Souffle d'une explosion : les morceaux proches repartent.
export function blastGibs(state, x, y, radius) {
  for (const b of state.gibs) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d >= radius) continue;
    const k = 300 / Math.max(d, 10) * .1;
    b.vx += (b.x - x) * k; b.vy += (b.y - y) * k; b.vz += 150; b.z = Math.max(b.z, 1); b.rest = 0; b.pose = false;
  }
}

export function updateGibs(state, dt) {
  const { map, events } = state;
  const plein = (x, y, z) => pleinEn(map, x, y) && !(map.toits && toitEn(map, x, y) && z > hauteurToit(map, x, y) - 10);
  for (const b of state.gibs) {
    b.age += dt;
    if (b.pose) continue;
    b.vz -= 700 * dt; b.z += b.vz * dt;
    const sol = hauteurToit(map, b.x, b.y);
    if (b.z <= sol) {
      b.z = sol;
      if (b.vz < -70) { b.vz *= -.35; b.va *= .6; events.push({ type: 'gibBounce', x: b.x, y: b.y, etype: b.etype }); } else b.vz = 0;
      const f = Math.exp(-7 * dt); b.vx *= f; b.vy *= f; b.va *= f;
    } else { const f = Math.exp(-1.2 * dt); b.vx *= f; b.vy *= f; }
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    if (plein(nx, b.y, b.z)) b.vx *= -.4; else b.x = nx;
    if (plein(b.x, ny, b.z)) b.vy *= -.4; else b.y = ny;
    b.ang += b.va * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 40 && state.rng() < 6 * dt) events.push({ type: 'goutte', x: b.x, y: b.y, z: b.z, etype: b.etype });   // .1 par image à 60 i/s
    if (b.z === sol && b.vz === 0 && sp < 6) {
      b.rest += dt;
      if (b.rest > .25) { b.pose = true; b.vx = b.vy = b.va = 0; }
    }
  }
}
