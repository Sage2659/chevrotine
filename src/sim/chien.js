// Le berger allemand du joueur. Pur : ni DOM ni Three.js.
//   state.chien : { x, y, r, ang, anim ('idle' | 'run' | 'attack'), cible (id d'un ennemi ou null), mange (s passées à le manger), mordCd, pas }
// Invulnérable : les ennemis l'ignorent et les tirs le traversent. Il suit le joueur et part tuer les rampants (e.crawl) qu'il
// voit à moins de PORTEE_CHASSE du joueur. Il le plaque et le mange pendant MANGER_S (le rampant, e.tenu, ne bouge plus ni ne
// mord), puis le tue et revient. Un rampant abattu entre-temps le libère.
// Événements : chienMord { x, y, id } (il le saisit), chienMange { x, y, id } (toutes les CADENCE_MORSURE s), puis la mort.
import { lineClear, collideWalls, hurtEnemy } from './game.js';

export const CHIEN_R = 9, VITESSE_CHIEN = 245, VITESSE_CHASSE = 275;     // le joueur : 205
export const PORTEE_CHASSE = 300, TROP_LOIN = 520;                      // unités
export const MANGER_S = 5, CADENCE_MORSURE = .45;                        // s
// Balade : de temps en temps (tous les BALADE_ATTENTE s, au hasard), il s'écarte un peu du joueur et y reste un moment.
export const BALADE_ATTENTE = [4, 9], BALADE_S = [1.6, 3.2], BALADE_DIST = [60, 140], VITESSE_BALADE = 95;
const hasard = (n, k) => ((Math.imul(n + 11, 2654435761) ^ Math.imul(k + 3, 40503)) >>> 0) % 1000 / 1000;   // sans state.rng
const entre = ([a, b], u) => a + (b - a) * u;

export function createChien(state) {
  const p = state.player;
  return { x: p.x - 30, y: p.y + 10, r: CHIEN_R, ang: 0, anim: 'idle', cible: null, mange: 0, mordCd: 0, pas: 0, balade: null, attente: BALADE_ATTENTE[0], nBalade: 0 };
}

function avancer(state, c, tx, ty, v, dt) {
  const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
  if (d < 1) return 0;
  const k = Math.min(d, v * dt) / d;
  c.x += dx * k; c.y += dy * k; c.ang = Math.atan2(dy, dx);
  collideWalls(state.map, c);
  return Math.min(d, v * dt);
}

function lacher(state, c) {
  const e = c.cible !== null && state.enemies.find(x => x.id === c.cible);
  if (e) e.tenu = false;
  c.cible = null; c.mange = 0;
}

function choisirCible(state, c) {
  const p = state.player;
  let mieux = null, dm = Infinity;
  for (const e of state.enemies) {
    if (!e.crawl || e.dead || e.tenu || Math.hypot(e.x - p.x, e.y - p.y) > PORTEE_CHASSE) continue;
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    if (d < dm && lineClear(state, c.x, c.y, e.x, e.y)) { dm = d; mieux = e; }
  }
  return mieux;
}

// Vrai tant qu'il se balade (et il a bougé de c.dernierPas). Une cible le rappelle aussitôt (updateChien).
function balader(state, c, dt) {
  const p = state.player;
  if (!c.balade) {
    c.attente -= dt;
    if (c.attente > 0) return false;
    const n = c.nBalade++, a = hasard(n, 1) * Math.PI * 2, d = entre(BALADE_DIST, hasard(n, 2));
    c.balade = { dx: Math.cos(a) * d, dy: Math.sin(a) * d, t: entre(BALADE_S, hasard(n, 3)) };
    c.attente = entre(BALADE_ATTENTE, hasard(n, 4));
  }
  const b = c.balade;
  b.t -= dt;
  if (b.t <= 0 || Math.hypot(p.x - c.x, p.y - c.y) > BALADE_DIST[1] * 1.6) { c.balade = null; return false; }
  const tx = p.x + b.dx, ty = p.y + b.dy, d = Math.hypot(tx - c.x, ty - c.y);
  c.dernierPas = 0;
  if (d > 10) { c.dernierPas = avancer(state, c, tx, ty, VITESSE_BALADE, dt); c.anim = 'run'; }
  else c.anim = 'idle';
  return true;
}
export function updateChien(state, dt) {
  const c = state.chien, p = state.player;
  if (!c) return;
  if (c.mordCd > 0) c.mordCd -= dt;
  if (Math.hypot(p.x - c.x, p.y - c.y) > TROP_LOIN) {            // perdu (téléporté, coincé) : il rejoint le joueur
    lacher(state, c);
    c.x = p.x - Math.cos(p.angle) * 30; c.y = p.y - Math.sin(p.angle) * 30; collideWalls(state.map, c);
  }
  let e = c.cible !== null ? state.enemies.find(x => x.id === c.cible && x.crawl && !x.dead) : null;
  if (!e) c.mange = 0;
  if (!e || (!c.mange && Math.hypot(e.x - p.x, e.y - p.y) > PORTEE_CHASSE * 1.3)) { if (e) e.tenu = false; e = choisirCible(state, c); c.mange = 0; }
  c.cible = e ? e.id : null;
  let parcouru = 0;
  if (e) {
    c.balade = null;
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    if (!c.mange && d > e.r + c.r + 4) { parcouru = avancer(state, c, e.x, e.y, VITESSE_CHASSE, dt); c.anim = 'run'; }
    else {
      c.ang = Math.atan2(e.y - c.y, e.x - c.x); c.anim = 'attack';
      if (!c.mange) { e.tenu = true; e.kvx = e.kvy = 0; c.mordCd = CADENCE_MORSURE; state.events.push({ type: 'chienMord', x: e.x, y: e.y, id: e.id }); }
      c.mange += dt;
      if (c.mange >= MANGER_S) {
        c.cible = null; c.mange = 0;
        hurtEnemy(state, e, e.hp + 1, Math.cos(c.ang) * 30, Math.sin(c.ang) * 30, 'melee');
      } else if (c.mordCd <= 0) {
        c.mordCd = CADENCE_MORSURE;
        state.events.push({ type: 'chienMange', x: e.x, y: e.y, id: e.id });
      }
    }
  } else if (balader(state, c, dt)) parcouru = c.dernierPas;
  else {
    // au pied : un peu derrière le joueur, du côté opposé à la visée
    const tx = p.x - Math.cos(p.angle) * 34 + Math.sin(p.angle) * 18, ty = p.y - Math.sin(p.angle) * 34 - Math.cos(p.angle) * 18;
    const d = Math.hypot(tx - c.x, ty - c.y);
    // hystérésis : il repart au-delà de 16, s'arrête en deçà de 6 ; sans elle, à petite vitesse, il part et s'arrête à chaque image
    if (d > (c.anim === 'run' ? 6 : 16)) { parcouru = avancer(state, c, tx, ty, VITESSE_CHIEN * Math.min(1, .35 + d / 40), dt); c.anim = 'run'; }
    else { c.anim = 'idle'; c.ang = p.angle; }
  }
  c.pas += parcouru;
}
