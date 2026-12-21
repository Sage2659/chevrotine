// Démembrement (ancien:1057-1074, 1105-1127, 1492-1531). Pur, aléatoire par state.rng.
// Ennemi : armL, armR, legL, legR (false = perdu ; armL/armR valent aussi false pour un cracheur, qui n'en
// perd jamais), headless, crawl. Un membre perdu part en morceau dans state.gibs :
//   { id, src (id de l'ennemi), kind: 'head'|'arm'|'leg'|'torso'|'chunk', side: 'L'|'R'|null, etype, burnt, x, y, z (hauteur), vx, vy, vz,
//     ang, va (rotation autour de la verticale), age (s), rest (s à l'arrêt), pose (immobile) }
// L'ancien jeu fondait les morceaux posés dans le sol ; ici ils restent dans la liste, 60 au plus (les plus
// anciens partent), et une explosion peut les relancer.
// Événements : dismember { part, side, x, y, id, etype, ang, crawl, z0 }, gibBounce et goutte { x, y, z?, etype }.
import { ETYPES } from './config.js';
import { solidCell } from './game.js';

export const MAX_GIBS = 60;
const TAU = Math.PI * 2;
const rand = (state, a, b) => a + state.rng() * (b - a);

export function spawnGib(state, e, kind, power = 1, side = null) {
  while (state.gibs.length >= MAX_GIBS) state.gibs.shift();
  const base = e.hitAng !== undefined ? e.hitAng : rand(state, 0, TAU);
  const a = base + rand(state, -1.1, 1.1), s = rand(state, 50, 150) * power;
  state.gibs.push({
    id: state.nextId++, src: e.id, kind, side, etype: e.type, burnt: e.burn > 0,
    x: e.x + rand(state, -4, 4), y: e.y + rand(state, -4, 4), z: 6 + (e.z0 || 0),
    vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(state, 80, 170) * Math.min(1.4, power),
    ang: rand(state, 0, TAU), va: rand(state, -14, 14), age: 0, rest: 0, pose: false,
  });
}

function evenement(state, e, part, side) {
  state.events.push({ type: 'dismember', part, side, x: e.x, y: e.y, id: e.id, etype: e.type, ang: e.hitAng ?? e.ang, crawl: !!e.crawl, z0: e.z0 || 0 });
}

export function loseArm(state, e, side) {
  const cle = side === 'L' ? 'armL' : 'armR';
  if (!e[cle]) return;
  e[cle] = false;
  spawnGib(state, e, 'arm', .8, side);
  evenement(state, e, 'arm', side);
}

// Le zombie continue en rampant ; une jambe restante aide un peu.
export function loseLeg(state, e, side) {
  const cle = side === 'L' ? 'legL' : 'legR';
  if (!e[cle]) return;
  e[cle] = false;
  spawnGib(state, e, 'leg', .9, side);
  evenement(state, e, 'leg', side);
  if (!e.crawl) { e.crawl = true; e.stagger = .6; }
  e.speed = ETYPES[e.type].speed * (e.legL || e.legR ? .42 : .32) * rand(state, .9, 1.1);
}

// Une lame coupe toujours : un membre restant au hasard. La brute garde ses jambes, le cracheur ses bras.
function trancher(state, e) {
  const reste = [];
  if (ETYPES[e.type].arms) { if (e.armL) reste.push('armL'); if (e.armR) reste.push('armR'); }
  if (e.type !== 'brute') { if (e.legL) reste.push('legL'); if (e.legR) reste.push('legR'); }
  if (!reste.length) return;
  const m = reste[Math.floor(state.rng() * reste.length) % reste.length];
  (m[0] === 'a' ? loseArm : loseLeg)(state, e, m[3]);
}

// Membres arrachés par un coup non mortel : la lame coupe à chaque fois ; pour le reste, un seul tirage par salve (.15 s), les
// plombs d'une cartouche comptent pour un. À appeler après les dégâts.
export function rollLimbs(state, e, cause) {
  if (cause === 'blade') { trancher(state, e); return; }
  if (state.time - (e.limbT ?? -9) < .15) return;
  e.limbT = state.time;
  if (cause === 'fire') return;
  if (ETYPES[e.type].arms && e.hp < e.max * .65 && state.rng() < (cause === 'bullet' ? .12 : .35)) loseArm(state, e, state.rng() < .5 ? 'L' : 'R');
  if (e.type !== 'brute' && e.hp < e.max * .7 && state.rng() < (cause === 'explosion' ? .5 : cause === 'heavy' ? .18 : .02))
    loseLeg(state, e, e.legL && (!e.legR || state.rng() < .5) ? 'L' : 'R');
}

// Mort : true si le corps vole en morceaux (aucun cadavre), sinon des membres peuvent encore partir.
const TETE = { explosion: .35, heavy: .55, blade: .55, melee: .3, bullet: .15 };
export function dismemberDead(state, e, cause) {
  const { rng } = state;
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
    const pJambe = cause === 'explosion' ? .35 : .12;
    if (e.armL && rng() < .45) { e.armL = false; spawnGib(state, e, 'arm', 1.1, 'L'); }
    if (e.armR && rng() < .45) { e.armR = false; spawnGib(state, e, 'arm', 1.1, 'R'); }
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
  const plein = (x, y) => solidCell(map, Math.floor(x / map.tile), Math.floor(y / map.tile));
  for (const b of state.gibs) {
    b.age += dt;
    if (b.pose) continue;
    b.vz -= 700 * dt; b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (b.vz < -70) { b.vz *= -.35; b.va *= .6; events.push({ type: 'gibBounce', x: b.x, y: b.y, etype: b.etype }); } else b.vz = 0;
      const f = Math.exp(-7 * dt); b.vx *= f; b.vy *= f; b.va *= f;
    } else { const f = Math.exp(-1.2 * dt); b.vx *= f; b.vy *= f; }
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    if (plein(nx, b.y)) b.vx *= -.4; else b.x = nx;
    if (plein(b.x, ny)) b.vy *= -.4; else b.y = ny;
    b.ang += b.va * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 40 && state.rng() < 6 * dt) events.push({ type: 'goutte', x: b.x, y: b.y, z: b.z, etype: b.etype });   // .1 par image à 60 i/s
    if (b.z === 0 && b.vz === 0 && sp < 6) {
      b.rest += dt;
      if (b.rest > .25) { b.pose = true; b.vx = b.vy = b.va = 0; }
    }
  }
}
