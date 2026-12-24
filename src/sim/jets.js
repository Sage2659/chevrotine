// Lancer l'arme qu'il a en main (roguelite), à feu comprise : elle part en tournoyant, frappe le premier zombie, rebondit et tombe ; en marchant dessus, on la reprend. Pur.
//   lancerArme(state) → vrai si elle part ; aLancer(state) → l'arme en main, ou null à mains nues. Une arme à feu ne tire pas : elle assomme, ses munitions restent sur lui.
//   Le couteau file droit, presque sans bruit, et ne s'use pas ; perdu, le héros en a un autre au quartier suivant (abri.js). Sans lui ni autre arme : mains nues (inventaire.js).
//   updateJets(state, dt) : vol, choc, chute ; state.jets = [{ id, arme, x, y, z, ang, v, t, chute, tour }].
//   ramasser(state) : reprise au passage (conteneur 'arme' marqué lancee, inventaire.js : tomber), si la place est libre.
// Événements : jet { x, y, ang, weapon }, jetTouche { x, y, z, ang, weapon, id }, jetMur { x, y, ang, weapon }, jetSol { x, y, weapon }, puis ceux du ramassage.
import { WEAPONS } from './config.js';
import { hurtEnemy, knockbackSpeed, lineClear, solidCell } from './game.js';
import { emplacement, lacher, portee, prendre, reserve, tomber } from './inventaire.js';
import { reglee } from './ameliorations.js';
import { alerter } from './furtif.js';
import { bonus, renforcer } from './progres.js';

export const JET = { vitesse: 760, vol: .5, cout: 16, degats: 1.35, recul: 1.5, surprise: 2.5, chute: .3, cd: .35, rayon: 10, prise: 30, usure: 1 };   // u/s, s de vol au plus ; surprise : × dégâts sur un zombie qui ne l'a pas vu

const COUTEAU = { ...JET, vitesse: 980, degats: 1.9, recul: .6 };
const POING = { ...JET, vitesse: 700, fixe: 26, assomme: .9 }, EPAULE = { ...JET, vitesse: 600, fixe: 48, assomme: 1.3 };   // fixe : dégâts (pas ceux de ses balles) ; assomme : s
const PAR_PLACE = { couteau: COUTEAU, poing: POING, epaule: EPAULE };
export const jetDe = id => PAR_PLACE[emplacement(id)] || JET;
export const aLancer = state => { const { weapon } = state.player, e = emplacement(weapon); return e && portee(state, e) === weapon ? weapon : null; };

export function lancerArme(state) {
  const p = state.player, id = aLancer(state); if (!id || p.jetCd > 0 || p.exec || p.porte || p.toit) return false;
  const st = state.arsenal[id], a = { id, rarete: (st.plus && st.plus.rarete) || 0, n: 0, usure: st.usure, plus: st.plus }, n = state.conteneurs.length, place = emplacement(id), ammo = st.ammo;
  if (!lacher(state, place, true)) return false;
  if (jetDe(id).fixe) reserve(state, place).ammo = ammo;
  if (id === 'couteau') st.plus = a.plus;            // perdu, le suivant garde ses améliorations
  state.conteneurs.length = n;                       // elle ne tombe pas à ses pieds : elle vole
  const autre = ['poing', 'epaule', 'melee'].map(q => portee(state, q)).find(q => q && state.arsenal[q].ammo > 0); if (autre) { p.weapon = autre; state.events.push({ type: 'changeArme', weapon: autre }); }
  p.jetCd = JET.cd;
  state.jets.push({ id: state.jetN = (state.jetN || 0) + 1, arme: a, x: p.x + Math.cos(p.angle) * 12, y: p.y + Math.sin(p.angle) * 12, z: (p.z0 || 0) + 40, ang: p.angle, v: jetDe(id).vitesse, t: 0, chute: -1, tour: 0, touches: [] });
  state.events.push({ type: 'jet', x: p.x, y: p.y, ang: p.angle, weapon: id });
  return true;
}
const plein = (state, x, y) => { const T = state.map.tile; return solidCell(state.map, Math.floor(x / T), Math.floor(y / T)); };
function tombe(state, j, ang, v) { j.chute = 0; j.z0 = j.z; j.ang = ang; j.v = v; }

export function updateJets(state, dt) {
  const p = state.player; if (p.jetCd > 0) p.jetCd -= dt;
  if (state.jets.length) state.jets = state.jets.filter(j => {
    j.t += dt; j.tour += dt * (j.chute < 0 ? 22 : 9);
    const n = Math.max(1, Math.ceil(j.v * dt / 8));
    for (let i = 0; i < n; i++) {
      const x = j.x + Math.cos(j.ang) * j.v * dt / n, y = j.y + Math.sin(j.ang) * j.v * dt / n;
      if (plein(state, x, y)) { if (j.chute < 0) { state.events.push({ type: 'jetMur', x: j.x, y: j.y, ang: j.ang, weapon: j.arme.id }); tombe(state, j, j.ang + Math.PI, 90); } else j.v = 0; break; }
      j.x = x; j.y = y; if (j.chute >= 0) continue;
      const e = state.enemies.find(o => !o.dead && !o.masque && !j.touches.includes(o.id) && Math.hypot(o.x - x, o.y - y) < o.r + JET.rayon && Math.abs((o.z0 || 0) - (p.z0 || 0)) < 40); if (!e) continue;
      const w = renforcer(state, reglee(WEAPONS[j.arme.id], { plus: j.arme.plus || { rarete: j.arme.rarete } })), sournois = e.etat && e.etat !== 'alerte', J = jetDe(j.arme.id), dmg = J.fixe || w.dmg, k = knockbackSpeed(dmg, J.fixe ? 1.5 : w.kb) * J.recul;
      j.arme.usure = j.arme.usure === undefined ? undefined : j.arme.usure - JET.usure;
      state.events.push({ type: 'jetTouche', x: e.x, y: e.y, z: j.z, ang: j.ang, weapon: j.arme.id, id: e.id });
      hurtEnemy(state, e, dmg * J.degats * (sournois ? J.surprise : 1), Math.cos(j.ang) * k, Math.sin(j.ang) * k, w.cut ? 'blade' : 'melee', w.id, 1, 0); if (!e.dead) { alerter(state, e); if (J.assomme && e.type !== 'brute') e.stagger = Math.max(e.stagger, J.assomme); }
      state.arret = Math.max(state.arret || 0, .05); j.touches.push(e.id);
      const s = bonus(state, 'ricochet') && j.touches.length < 2 ? suivant(state, j) : null;   // bonus : elle repart vers un second zombie
      if (s) { j.ang = Math.atan2(s.y - j.y, s.x - j.x); j.t = Math.max(0, JET.vol - (Math.hypot(s.x - j.x, s.y - j.y) + 40) / j.v); break; }
      if (J === COUTEAU) tombe(state, j, j.ang, 30); else tombe(state, j, j.ang + Math.PI + (state.rng() - .5) * 1.4, 110); break;   // la lame reste dans le corps, et tombe avec lui
    }
    if (j.chute < 0) { if (j.t >= JET.vol) tombe(state, j, j.ang, 160); return true; }
    j.chute += dt; const u = Math.min(1, j.chute / JET.chute); j.z = (j.z0 + 26 * u) * (1 - u) + 2; j.v *= Math.exp(-3 * dt);
    if (u < 1) return true;
    if (j.arme.usure !== undefined && j.arme.usure <= 0) { state.events.push({ type: 'casse', x: j.x, y: j.y, weapon: j.arme.id }); return false; }
    const c = tomber(state, j.arme, j.x, j.y); c.lancee = true; c.z = 0; c.toit = 0; state.events.push({ type: 'jetSol', x: j.x, y: j.y, weapon: j.arme.id }); return false;
  });
  ramasser(state);
}
const REBOND = 260;                                  // unités : le plus loin où elle rebondit
function suivant(state, j) {
  let q = null, m = REBOND; for (const o of state.enemies) { const d = Math.hypot(o.x - j.x, o.y - j.y); if (!o.dead && !o.masque && !j.touches.includes(o.id) && !o.toit && d < m && lineClear(state, j.x, j.y, o.x, o.y)) { m = d; q = o; } }
  return q;
}
function ramasser(state) {
  const p = state.player; if (p.exec || p.porte || p.toit || p.jetCd > 0) return;
  for (const c of state.conteneurs) if (c.lancee && !c.fouille && Math.hypot(c.x - p.x, c.y - p.y) < JET.prise && !portee(state, emplacement(c.arme.id))) {
    c.fouille = true; const t = prendre(state, c.arme, c.x, c.y, { main: WEAPONS[p.weapon].type === 'melee' }); state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [t] }); return;
  }
}
