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

export function createChien(state) {
  const p = state.player;
  return { x: p.x - 30, y: p.y + 10, r: CHIEN_R, ang: 0, anim: 'idle', cible: null, mange: 0, mordCd: 0, pas: 0 };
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
  } else {
    // au pied : un peu derrière le joueur, du côté opposé à la visée
    const tx = p.x - Math.cos(p.angle) * 34 + Math.sin(p.angle) * 18, ty = p.y - Math.sin(p.angle) * 34 - Math.cos(p.angle) * 18;
    const d = Math.hypot(tx - c.x, ty - c.y);
    if (d > 12) { parcouru = avancer(state, c, tx, ty, VITESSE_CHIEN * Math.min(1, .35 + d / 40), dt); c.anim = 'run'; }
    else { c.anim = 'idle'; c.ang = p.angle; }
  }
  c.pas += parcouru;
}
