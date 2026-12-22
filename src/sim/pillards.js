// Les pillards : humains armés de la troisième carte (tripledeckers.js ; docs/game-design/chevrotine-roguelite.md, section 9). Pur.
//   Calmes, ils gardent leur poste ou font leur ronde ; intrigués, ils vont voir. Ils voient plus loin que les zombies le jour,
//   moins loin la nuit, et on peut les approcher et les exécuter de dos. Alertés, ils courent à un abri d'où l'on voit le héros,
//   s'y accroupissent, se relèvent, visent (viseT : le trait de visée laisse le temps de réagir) et tirent ; ceux qui ne le voient
//   plus le contournent ; blessés, ils s'enfuient. Ceux des toits ne quittent pas leur poste. Zombies et pillards se battent.
//   Champs d'un pillard : arme ('pistol' ou 'shotgun'), poste { x, y, ang }, ronde, toit, bas (accroupi, à couvert), geste
//     ('va', 'cache', 'vise', 'tire', 'fuit'), gesteT, abri { x, y } sa place, vise (sa cible), viseT (0…1 : le tir part à 1), salve.
//   state.rogue.pillards : { vu { x, y, toit, t } (où l'un d'eux a vu le héros pour la dernière fois), renforts, leves (morts qui se relèveront), champs (chemins gardés),
//     champ (vers le camp, la nuit : la horde le suit), couverts, montee (escaliers, game.js) }
// Événements : tirPillard { x, y, z0, ang, weapon, id }, alerte et intrigue { …, humain: true }, renforts { n }, releveZombie { x, y }.
import { ETYPES } from './config.js';
import { creerEnnemi, hurtEnemy, lineClear, spawnPoint, MAX_VIVANTS } from './game.js';
import { computeField, createField, fieldStep } from './field.js';
import { isSolid } from './arena.js';
import { SORTES, SAC, VOITURE, MOBILIER } from './chantier.js';
import { decrocher } from './ragdoll.js';
import { bas, protege, toitEn, vue } from './couvert.js';
import { voile } from './elements.js';

const U = 24, TAU = Math.PI * 2;                     // unités par mètre
export const VUE_P = { cone: 115, jour: 13, nuit: 8, toit: 1.35, accroupi: .55, bulle: 1.8, lampe: 1.7, vuS: .75 };   // m, s
export const CRI_P = 16;                             // m : l'alerte de l'un prévient les autres jusque-là
export const OUBLI_S = 11, FUITE = .35;              // s sans voir le héros avant d'abandonner ; part de santé où il s'enfuit
// Armes : dégâts et plombs d'un tir, ouverture, coups d'une salve, s pour viser, portée utile [u], bruit [m].
export const ARMES_P = {
  pistol: { dmg: 8, n: 1, ouv: .055, salve: 3, pas: .2, vise: .75, portee: 430, vitesse: 860 },
  shotgun: { dmg: 6, n: 5, ouv: .13, salve: 1, pas: .3, vise: .95, portee: 260, vitesse: 800 },
};
export const RENFORTS_MAX = 6, LEVE_S = 6, PART_LEVE = .5;   // pillards appelés par le vacarme ; s avant qu'un mordu se relève ; chance
const ecart = (a, b) => { const d = (a - b) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- naissance, mort ----------
export function armer(state, e, z) {
  e.arme = z.arme || 'pistol'; e.toit = z.toit || 0; e.ronde = z.ronde || null; e.rondeN = 1; e.ang = z.ang || 0;
  e.poste = { x: z.x, y: z.y, ang: e.ang }; e.bas = false; e.geste = null; e.gesteT = 0; e.viseT = 0; e.vise = null; e.abri = null;
  if (e.toit) e.z0 = state.map.toits[e.toit - 1].z;
  return e;
}
export function initPillards(state) { state.rogue.pillards = { vu: null, renforts: 0, leves: [], couverts: null, champs: [], champ: null, montee: 0 }; }

function butinDe(state, e) {
  const si = p => state.rng() < p, n = (a, b) => a + Math.floor(state.rng() * (b - a + 1)), b = [{ k: 'dollars', n: n(8, 28) }];
  if (e.arme === 'shotgun') { b.push({ k: 'cartouches', n: n(2, 4) }); if (si(.3)) b.push({ k: 'arme', id: 'shotgun', n: 4 }); }
  else { b.push({ k: 'balles', n: n(5, 11) }); if (si(.4)) b.push({ k: 'arme', id: 'pistol', n: 6 }); if (si(.35)) b.push({ k: 'cartouches', n: 1 }); }
  if (si(.3)) b.push({ k: 'pansement', n: 1 }); else if (si(.12)) b.push({ k: 'bandage', n: 1 });
  if (si(.08)) b.push({ k: 'grenade', n: 1 });
  const G = state.rogue.pillards; if (!G.talkie && si(.4)) { G.talkie = true; b.push({ k: 'talkie', n: 1 }); }   // leur fréquence (elements.js) ; un par partie
  return b;
}
// Appelée par killEnemy : son corps se fouille ; mordu, il se relèvera peut-être.
export function mortPillard(state, e, eclate) {
  const s = SORTES.pillard;
  state.conteneurs.push({ id: 10000 + e.id, x: e.x, y: e.y, sorte: 'pillard', nom: s.nom, duree: s.duree, bruit: 0, alarme: 0, butin: butinDe(state, e), fouille: false, corps: e.id, toit: e.toit || 0, z: 0 });
  if (e.mordu && !eclate && state.rng() < PART_LEVE) state.rogue.pillards.leves.push({ id: e.id, t: LEVE_S });
}

// ---------- perception ----------
const DEGUISE = 78;                                  // unités : à cette distance, sa tenue ne trompe plus personne
export function voitHeros(state, e, p) {
  if (p.aTerre || voile(state, e.x, e.y, p.x, p.y)) return false;
  const r = state.rogue, d = dist(e, p), dessus = !!e.toit !== !!p.toit;
  if (d < VUE_P.bulle * U + e.r && !p.accroupi && !dessus) return vue(state.map, e, p);
  let m = (r.nuit ? VUE_P.nuit : VUE_P.jour) * U * (e.toit ? VUE_P.toit : 1);
  if (r.nuit && p.lampe) m *= VUE_P.lampe;
  if (e.etat === 'alerte') m = Math.max(m, 420); else if (bas(p)) m *= VUE_P.accroupi;
  if (p.eclaire) m *= 1.7;                           // dans le faisceau d'un projecteur du camp
  if (p.deguise && e.etat !== 'alerte') m = Math.min(m, DEGUISE);
  if (d > m) return false;
  if (Math.abs(ecart(Math.atan2(p.y - e.y, p.x - e.x), e.ang)) > VUE_P.cone * Math.PI / 360 * (e.etat === 'alerte' ? 1.5 : 1)) return false;
  return vue(state.map, e, p);
}
const reveler = (state, p) => { state.rogue.pillards.vu = { x: p.x, y: p.y, toit: p.toit || 0, t: state.time }; };
export function alerterPillard(state, e, crier = true) {
  if (e.dead || e.etat === 'alerte') return;
  e.etat = 'alerte'; e.geste = null; e.gesteT = .25 + state.rng() * .3; e.perduT2 = 0;   // un temps de surprise
  const G = state.rogue.pillards; if (!G.vu || state.time - G.vu.t > 1) reveler(state, state.player);
  state.events.push({ type: 'alerte', x: e.x, y: e.y, z0: e.z0 || 0, id: e.id, humain: true });
  if (crier) for (const o of state.enemies) if (o !== e && o.type === 'pillard' && dist(o, e) < CRI_P * U) alerterPillard(state, o, false);
}

// ---------- marche ----------
// Champ vers cette destination, partagé et gardé : CHAMPS au plus, le moins récent est refait. Borné à ce qu'il faut pour rejoindre e.
const CHAMPS = 16;
function champVers(state, e, x, y) {
  const { map } = state, L = state.rogue.pillards.champs, c = Math.floor(x / map.tile), r = Math.floor(y / map.tile), k = r * map.cols + c, ici = Math.floor(e.y / map.tile) * map.cols + Math.floor(e.x / map.tile);
  let q = L.find(o => o.k === k);
  if (q && (q.F.dist[ici] < Infinity || q.max >= map.fieldMax)) { q.t = state.time; return q.F.dist; }
  if (!q) { if (L.length < CHAMPS) L.push(q = { F: createField(map) }); else q = L.reduce((a, b) => (a.t < b.t ? a : b)); q.max = 0; }
  const max = q.max ? map.fieldMax : Math.min(map.fieldMax, Math.hypot(x - e.x, y - e.y) / map.tile * 1.8 + 12);
  computeField(map, c, r, { max, champ: q.F }); q.k = k; q.max = max; q.t = state.time; return q.F.dist;
}
// Un pas vers (x, y) : tout droit si la voie est libre, sinon par un champ calculé une fois pour cette destination.
function vers(state, e, x, y) {
  const dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy); if (d < 7) return null;
  if (e.toit || d < 40 || (d < 260 && lineClear(state, e.x, e.y, x, y) && lineClear(state, e.x - dy / d * 11, e.y + dx / d * 11, x, y) && lineClear(state, e.x + dy / d * 11, e.y - dx / d * 11, x, y))) return [dx / d, dy / d];
  const { map } = state, s = fieldStep(map, champVers(state, e, x, y), e.x, e.y);
  if (!s) return null;
  const tx = (s.c + .5) * map.tile - e.x, ty = (s.r + .5) * map.tile - e.y, m = Math.hypot(tx, ty) || 1;
  return [tx / m, ty / m];
}
function aller(state, e, dt, x, y, k, moveEnemy, regard = true) {
  const v = vers(state, e, x, y), px = e.x, py = e.y, s = e.speed;
  if (v) { e.speed = s * k; moveEnemy(state, e, dt, v[0], v[1]); e.speed = s; if (regard) e.ang += ecart(Math.atan2(v[1], v[0]), e.ang) * Math.min(1, dt * 12); }
  const fait = Math.hypot(e.x - px, e.y - py) / dt;
  e.anim = fait < 8 ? 'idle' : k > .6 ? 'run' : 'walk';
  e.bloqueT = v && fait < 8 ? (e.bloqueT || 0) + dt : 0;
  return !v || e.bloqueT > 1;                        // arrivé, ou coincé
}

// ---------- couvert ----------
// Cases libres contre un obstacle bas : { x, y, dx, dy } (dx, dy : vers l'obstacle).
function couverts(state) {
  const G = state.rogue.pillards; if (G.couverts) return G.couverts;
  const { map } = state, T = map.tile, out = [];
  for (let r = 1; r < map.rows - 1; r++) for (let c = 1; c < map.cols - 1; c++) {
    if (isSolid(map, r * map.cols + c)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = map.grid[(r + dy) * map.cols + c + dx]; if (t === SAC || t === VOITURE || t === MOBILIER) out.push({ x: (c + .5 + dx * .16) * T, y: (r + .5 + dy * .16) * T, dx, dy }); }
  }
  return G.couverts = out;
}
// La meilleure place contre la menace m : à couvert, d'où l'on voit, pas trop près, pas trop loin, pas déjà prise.
export function choisirAbri(state, e, m, contourner = false) {
  const portee = ARMES_P[e.arme].portee, pris = state.enemies.filter(o => o !== e && o.type === 'pillard' && o.abri).map(o => o.abri);
  const actuel = Math.atan2(e.y - m.y, e.x - m.x), l = [];
  for (const a of couverts(state)) {
    const de = dist(a, e); if (de > (contourner ? 620 : 420)) continue;
    const dm = dist(a, m); if (dm < 110 || dm > portee * .95) continue;
    const c = ((m.x - a.x) * a.dx + (m.y - a.y) * a.dy) / dm; if (c < .55) continue;
    if (pris.some(q => dist(q, a) < 44)) continue;
    const tour = Math.abs(ecart(Math.atan2(a.y - m.y, a.x - m.x), actuel));
    l.push([de * (contourner ? .35 : 1) + Math.abs(dm - portee * .55) * .4 - c * 60 - (contourner ? Math.min(tour, 1.8) * 230 : 0) + (dist(e, m) < dm ? 30 : 0), a]);
  }
  l.sort((a, b) => a[0] - b[0]);
  for (const [, a] of l.slice(0, 8)) if (vue(state.map, { x: a.x, y: a.y, toit: 0 }, { x: m.x, y: m.y, toit: m.toit || 0 }, true)) return { x: a.x, y: a.y };
  return null;
}

// ---------- tir ----------
function tirer(state, e, c) {
  const A = ARMES_P[e.arme], a0 = Math.atan2(c.y - e.y, c.x - e.x), rng = state.rng; e.ang = a0;
  const x = e.x + Math.cos(a0) * 20, y = e.y + Math.sin(a0) * 20;
  // un héros qui court ou qui est loin est plus dur à toucher ; la première balle d'une salve est la plus juste
  const ouv = A.ouv * (c.moving && !c.accroupi && !c.marche ? 1.7 : 1) * (e.salveN > 0 ? 1.3 : 1) * (state.rogue.nuit ? 1.25 : 1);
  for (let i = 0; i < A.n; i++) {
    const a = a0 + (A.n > 1 ? (2 * i + 1 + (rng() * 2 - 1) * .5) / A.n - 1 : rng() + rng() - 1) * ouv, v = A.vitesse * (.95 + rng() * .1);
    state.bullets.push({ x, y, ox: e.x, oy: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg: A.dmg, kb: .6, life: 620 / v, heavy: A.n > 1, weapon: e.arme, pillard: e.id, toit: e.toit || 0, z0: e.z0 || 0, z1: c.z0 || 0, dz: Math.max(40, dist(e, c)) });
  }
  state.events.push({ type: 'tirPillard', x, y, z0: e.z0 || 0, ang: a0, weapon: e.arme, id: e.id });
}

// La cible : le héros s'il le voit, sinon le zombie visible le plus proche.
function cibler(state, e, p, voit) {
  let z = null, dz = state.rogue.nuit ? 300 : 340;
  if (state.rogue.pillards.zombies) for (const o of state.enemies) {
    if (o.type === 'pillard' || o.dead) continue;
    const d = dist(o, e); if (d < dz && vue(state.map, e, o)) { z = o; dz = d; }
  }
  if (z && (!voit || dz < dist(e, p) * .8)) return z;
  return voit ? p : null;
}

// ---------- un pillard, un pas ----------
export function agirPillard(state, e, p, dt, moveEnemy) {
  const G = state.rogue.pillards, voit = voitHeros(state, e, p); e.bas = false;
  if (!e.etat) e.etat = 'calme';
  const zombie = G.zombies && (e.cibleT = (e.cibleT || 0) - dt) <= 0 ? (e.cibleT = .25, e.menace = cibler(state, e, p, false)) : e.menace;
  if (zombie && zombie.dead) e.menace = null;
  if (voit) {
    e.vuT = (e.vuT || 0) + dt * (e.etat === 'intrigue' ? 2 : 1) * (dist(e, p) < 120 ? 2 : 1);
    if (e.etat !== 'alerte') {
      e.ang += ecart(Math.atan2(p.y - e.y, p.x - e.x), e.ang) * Math.min(1, dt * 7); e.anim = 'idle';
      if (e.vuT >= VUE_P.vuS) alerterPillard(state, e);
      if (e.etat !== 'alerte') return;
    }
    reveler(state, p); e.perduT2 = 0;
  } else e.vuT = Math.max(0, (e.vuT || 0) - dt * .6);
  if (e.etat !== 'alerte' && e.menace) { e.etat = 'alerte'; e.geste = null; e.gesteT = .2; }
  if (e.etat !== 'alerte') { flaner(state, e, dt, moveEnemy); return; }
  if (!voit) {
    e.perduT2 = (e.perduT2 || 0) + dt;
    if (e.perduT2 > OUBLI_S && !e.menace && (!G.vu || state.time - G.vu.t > OUBLI_S)) { e.etat = 'intrigue'; e.cible = G.vu || { x: p.x, y: p.y }; e.intrigueT = 8; e.abri = null; e.geste = null; return; }
  }
  combattre(state, e, p, voit, dt, moveEnemy);
}

// Calme ou intrigué.
function flaner(state, e, dt, moveEnemy) {
  if (e.etat === 'intrigue') {
    e.intrigueT -= dt;
    if (e.intrigueT <= 0) { e.etat = 'calme'; return; }
    const c = e.cible;
    if (e.toit) { e.ang += ecart(Math.atan2(c.y - e.y, c.x - e.x), e.ang) * Math.min(1, dt * 4); e.anim = 'idle'; return; }
    if (aller(state, e, dt, c.x, c.y, .55, moveEnemy) || dist(e, c) < 40) { e.anim = 'idle'; e.ang += dt * 1.3; }
    return;
  }
  if (e.ronde) {
    if (e.pauseT > 0) { e.pauseT -= dt; e.anim = 'idle'; e.ang += Math.sin(state.time * 1.1 + e.id) * dt * .9; return; }
    const [x, y] = e.ronde[e.rondeN];
    if (aller(state, e, dt, x, y, .32, moveEnemy) || dist(e, { x, y }) < 24) { e.rondeN = 1 - e.rondeN; e.pauseT = 1.5 + state.rng() * 2.5; }
    return;
  }
  const q = e.poste;
  if (dist(e, q) > 26) { aller(state, e, dt, q.x, q.y, .4, moveEnemy); return; }
  e.anim = 'idle'; e.ang += ecart(q.ang + Math.sin(state.time * .45 + e.id * 1.7) * .75, e.ang) * Math.min(1, dt * 2);   // il balaie du regard
}

function combattre(state, e, p, voit, dt, moveEnemy) {
  const G = state.rogue.pillards, A = ARMES_P[e.arme], cible = e.menace && (!voit || dist(e, e.menace) < dist(e, p) * .8) ? e.menace : voit ? p : null;
  const m = cible || G.vu || p, face = () => { e.ang += ecart(Math.atan2(m.y - e.y, m.x - e.x), e.ang) * Math.min(1, dt * 10); };
  e.gesteT -= dt; e.vise = null;
  if (e.geste !== 'tire' && e.geste !== 'vise') e.viseT = 0;
  // blessé : il lâche tout, une seule fois
  if (!e.toit && !e.aFui && e.hp < e.max * FUITE) { e.aFui = true; e.geste = 'fuit'; e.gesteT = 5; e.abri = fuite(state, e, m); }
  switch (e.geste) {
    case 'fuit':
      if (!e.abri || aller(state, e, dt, e.abri.x, e.abri.y, 1, moveEnemy) || e.gesteT <= 0) { e.geste = 'cache'; e.gesteT = 1.5; }
      return;
    case 'va': {
      const la = aller(state, e, dt, e.abri.x, e.abri.y, 1, moveEnemy);
      if (cible && dist(e, m) < 95) { e.geste = 'vise'; e.viseT = .3; return; }   // nez à nez : il tire
      if (la || e.gesteT <= 0) { e.geste = 'cache'; e.gesteT = .2 + state.rng() * .5; }
      return;
    }
    case 'cache':
      e.anim = 'idle'; face(); e.bas = !e.toit;
      if (e.gesteT > 0) return;
      e.geste = 'vise'; e.viseT = 0; e.attente = 0; return;
    case 'vise': {
      e.anim = 'idle'; face();
      const tir = cible && dist(e, m) < A.portee * (e.toit ? 1.3 : 1) && vue(state.map, e, m, true), couche = !cible && G.vu && state.time - G.vu.t < 2.5 && e.id % 2 === 0;
      if (tir || couche) { e.viseT = Math.min(1, e.viseT + dt / A.vise); e.vise = { x: m.x, y: m.y, z0: m.z0 || 0 }; }
      else { e.viseT = Math.max(0, e.viseT - dt * 2); if ((e.attente = (e.attente || 0) + dt) > 1.1) { prendreParti(state, e, m, true); return; } }
      if (e.viseT >= 1) { e.geste = 'tire'; e.salve = A.salve - (state.rng() < .4 && A.salve > 1 ? 1 : 0); e.salveN = 0; e.gesteT = 0; }
      return;
    }
    case 'tire':
      e.anim = 'idle'; face(); e.vise = { x: m.x, y: m.y, z0: m.z0 || 0 };
      if (e.gesteT > 0) return;
      tirer(state, e, m === G.vu ? { x: m.x, y: m.y, z0: p.z0 } : m); e.salveN++; e.gesteT = A.pas;
      if (e.salveN >= e.salve) { e.viseT = 0; e.tours = (e.tours || 0) + 1; e.vise = null;
        if (!e.toit && (e.tours % 3 === 0 || (e.abri && !abriBon(e, m, state)))) prendreParti(state, e, m, e.tours % 2 === 1);
        else { e.geste = 'cache'; e.gesteT = .9 + state.rng() * 1.1; } }
      return;
    default:                                         // il vient d'être alerté
      e.anim = 'idle'; face(); if (e.gesteT > 0) return;
      prendreParti(state, e, m, (Math.imul(e.id, 2654435761) >>> 0) % 3 === 0);
  }
}
// À couvert de m, là où il est ? À découvert exprès (aucun abri trouvé), ça va aussi.
const abriBon = (e, m, state) => protege(state.map, { x: e.x, y: e.y, type: 'pillard', bas: true }, m.x, m.y) >= 0;
function prendreParti(state, e, m, contourner) {
  if (e.toit) { e.geste = 'cache'; e.gesteT = .6 + state.rng(); return; }
  const a = choisirAbri(state, e, m, contourner) || (contourner && choisirAbri(state, e, m));
  if (a) { e.abri = a; e.geste = 'va'; e.gesteT = 6; return; }
  // pas d'abri : il se rapproche s'il est loin ou s'il ne voit rien, sinon il tire d'où il est
  e.abri = null;
  if (dist(e, m) > ARMES_P[e.arme].portee * .8 || (!vue(state.map, e, { x: m.x, y: m.y, toit: m.toit || 0 }) && !m.toit)) { e.abri = { x: m.x, y: m.y }; e.geste = 'va'; e.gesteT = 1.2; return; }
  e.geste = 'vise'; e.viseT = 0; e.attente = 0;
}
function fuite(state, e, m) {
  const { map } = state, T = map.tile; let mieux = null, v = -Infinity;
  for (let i = 0; i < 14; i++) {
    const a = Math.atan2(e.y - m.y, e.x - m.x) + (state.rng() - .5) * 2.4, d = 260 + state.rng() * 260, x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d, c = Math.floor(x / T), r = Math.floor(y / T);
    if (c < 1 || r < 1 || c >= map.cols - 1 || r >= map.rows - 1 || isSolid(map, r * map.cols + c)) continue;
    const s = Math.hypot(x - m.x, y - m.y) + (vue(map, m, { x, y, toit: 0 }) ? 0 : 200); if (s > v) { v = s; mieux = { x: (c + .5) * T, y: (r + .5) * T }; }
  }
  return mieux;
}

// ---------- la bande, une fois par pas ----------
export function updatePillards(state, dt) {
  const G = state.rogue.pillards; G.zombies = state.enemies.some(e => e.type !== 'pillard');
  // la place du corps à fouiller suit le corps
  for (const c of state.conteneurs) {
    if (c.corps === undefined || c.fouille) continue;
    const k = state.corpses.find(o => o.id === c.corps); if (!k) continue;
    c.x = k.pts[2].x; c.y = k.pts[2].y; c.z = k.pts[2].z; c.toit = c.z > 60 ? toitEn(state.map, c.x, c.y) : 0;
  }
  if (!G.leves.length) return;
  for (const l of G.leves) {
    if ((l.t -= dt) > 0) continue;
    const i = state.corpses.findIndex(o => o.id === l.id); if (i < 0 || state.enemies.length >= MAX_VIVANTS) continue;
    const c = state.corpses[i], b = c.pts[2]; if (b.z > 60 || isSolid(state.map, Math.floor(b.y / state.map.tile) * state.map.cols + Math.floor(b.x / state.map.tile))) continue;
    decrocher(state, c); state.corpses.splice(i, 1); state.conteneurs = state.conteneurs.filter(o => o.corps !== l.id);
    const z = creerEnnemi(state, 'zombie', b.x, b.y); z.etat = 'alerte'; z.stagger = 1.2; z.lent = 0;
    state.events.push({ type: 'releveZombie', x: b.x, y: b.y });
  }
  G.leves = G.leves.filter(l => l.t > 0);
}
// Le vacarme fait venir du monde : n pillards, hors de l'écran, qui savent où est le héros.
export function renfortsPillards(state, n) {
  const G = state.rogue.pillards; let k = 0;
  for (let i = 0; i < n && G.renforts < RENFORTS_MAX && state.enemies.length < MAX_VIVANTS; i++) {
    const p = spawnPoint(state); if (!p) break;
    const e = armer(state, creerEnnemi(state, 'pillard', p[0], p[1]), { x: p[0], y: p[1], arme: state.rng() < .3 ? 'shotgun' : 'pistol' });
    alerterPillard(state, e, false); G.renforts++; k++;
  }
  if (k) { reveler(state, state.player); state.events.push({ type: 'renforts', n: k }); }
  return k;
}

// Un zombie s'en prend au pillard le plus proche s'il est plus près que le héros ; il le mord. Renvoie sa proie ou null.
export function proieDe(state, e, d) {
  let q = null, dm = Math.min(d, 280);
  for (const o of state.enemies) { if (o.type !== 'pillard' || o.dead || o.toit || e.toit) continue; const k = dist(o, e); if (k < dm && lineClear(state, e.x, e.y, o.x, o.y)) { dm = k; q = o; } }
  return q;
}
export function mordre(state, e, q) {
  q.mordu = true; hurtEnemy(state, q, ETYPES[e.type].dmg * 1.6, (q.x - e.x) * 2, (q.y - e.y) * 2, 'morsure');
  q.menace = e; e.atkCd = .9; e.atkAnim = .35;
}
