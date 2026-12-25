// Mode roguelite : ce que voient et entendent les zombies (docs/game-design/chevrotine-roguelite.md, section 5). Pur.
//   e.etat : 'calme' (il erre ou reste planté), 'intrigue' (il a entendu ou entrevu : il va voir e.cible), 'alerte' (il a vu
//   le joueur : il charge, comme dans les autres modes). Un zombie sans état (horde, nuit) est alerté.
//   e.vuT : s passées à voir le joueur ; e.perduT2 : s depuis qu'un alerté ne le voit plus ; e.dernier : où il l'a vu.
// Événements : alerte { x, y, z0, id } (il grogne : les voisins s'alertent aussi), intrigue { x, y, z0, id }.
import { lineClear } from './game.js';
import { fieldStep } from './field.js';
import { vue } from './couvert.js';
import { alerterPillard } from './pillards.js';
import { talent } from './base.js';
import { ouvrirLesYeux, SOMMEIL } from './dormeurs.js';
import { voile } from './elements.js';

export const PAR_METRE = 24;                         // unités par mètre (1 case = 2 m = 48 unités)
// Vision : cône (degrés) et portée (m), bulle tout autour (m) ; accroupi : portée × ACCROUPI ; nuit : portée NUIT, lampe
// allumée la nuit ou dans un intérieur noir : × LAMPE ; sans lampe dans un intérieur noir : × NOIR ; vuS : s à voir le joueur avant de l'alerter ; plus vite la nuit, intrigué ou s'il court tout près
// (VITE chacun), jamais en moins de vuS / VITE_MAX : même devant lui, il reste un court instant pour l'assassiner (executions.js).
// Bulle : il sent le héros tout autour de lui, même dans son dos ; accroupi, pas de bulle ; elle compte comme le voir.
export const VUE = { cone: 100, portee: 10, nuit: 13, bulle: 2, accroupi: .6, lampe: 1.8, noir: .65, ombre: .82, propre: .7, vuS: 1.1 };
const VITE = 1.5, VITE_MAX = 2;
const court = p => p.moving && !p.marche && !p.accroupi;
export const CRI_M = 5;                              // un zombie qui s'alerte alerte ceux qui sont à moins de CRI_M
export const PERDU_S2 = 5, INTRIGUE_S = 9;           // s : alerté qui ne voit plus le joueur ; intrigué qui ne trouve rien
// Allures (part de la vitesse du type) : calme, intrigué.
export const ALLURE_CALME = .3, ALLURE_INTRIGUE = .6;

const ecartAngle = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };

// Le zombie e voit-il le héros p ?
export function voit(state, e, p) {
  const r = state.rogue, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
  const libre = () => !voile(state, e.x, e.y, p.x, p.y) && (state.map.toits && (!state.map.perche || p.toit || e.toit) ? vue(state.map, e, p) : lineClear(state, e.x, e.y, p.x, p.y));
  if (!p.accroupi && !(p.propreT > 0) && d < VUE.bulle * PAR_METRE + e.r + p.r) return libre();   // lavé (downtown) : plus d'odeur, plus de bulle
  let portee = (r && r.nuit ? VUE.nuit : VUE.portee) * PAR_METRE;
  if (p.accroupi) portee *= VUE.accroupi;
  if (talent(state, 'ombre')) portee *= VUE.ombre;
  if (p.propreT > 0) portee *= VUE.propre;
  if (r && (r.nuit || r.noir) && p.lampe) portee *= VUE.lampe;
  else if (r && r.noir && !r.nuit) portee *= VUE.noir;
  if (d > portee) return false;
  if (ecartAngle(Math.atan2(dy, dx), e.ang) > VUE.cone * Math.PI / 360) return false;
  return libre();
}

// Le héros est-il dans le dos du zombie (hors de son cône, avec une marge) ?
export function dansLeDos(e, p) {
  return ecartAngle(Math.atan2(p.y - e.y, p.x - e.x), e.ang) > VUE.cone * Math.PI / 360 + .35;
}

export function alerter(state, e, crier = true) {
  if (e.dead || e.etat === 'alerte') return;
  if (e.type === 'pillard') { alerterPillard(state, e, crier); return; }
  if (e.etat === 'dort') ouvrirLesYeux(state, e);
  e.etat = 'alerte'; e.perduT2 = 0; e.alerteT = state.time;
  const p = state.player; e.dernier = { x: p.x, y: p.y };
  state.events.push({ type: 'alerte', x: e.x, y: e.y, z0: e.z0 || 0, id: e.id });
  if (!crier) return;
  for (const o of state.enemies) if (o !== e && !(o.gisant && o.etat === 'dort') && o.type !== 'pillard' && o.etat !== 'alerte' && Math.hypot(o.x - e.x, o.y - e.y) < (o.etat === 'dort' ? SOMMEIL.cri : CRI_M) * PAR_METRE) alerter(state, o, false);
}

// Bruit entendu : les zombies calmes ou intrigués vont voir (x, y) ; champ (field.js) : le chemin jusque-là, si le bruit ne vient pas du héros.
export function intriguer(state, e, x, y, champ = null) {
  if (e.dead || e.etat === 'alerte') return;
  if (e.etat === 'dort') ouvrirLesYeux(state, e);
  if (e.etat !== 'intrigue') state.events.push({ type: 'intrigue', x: e.x, y: e.y, z0: e.z0 || 0, id: e.id, humain: e.type === 'pillard' });
  e.etat = 'intrigue'; e.cible = { x, y, champ }; e.intrigueT = INTRIGUE_S;
}

// Une fois par pas et par zombie, avant qu'il bouge. Renvoie null s'il est alerté (il charge, game.js s'en occupe), sinon
// la direction de sa marche { ux, uy, k } (k : part de sa vitesse).
export function percevoir(state, e, p, dt) {
  if (!e.etat) e.etat = 'alerte';
  const nuit = state.rogue && state.rogue.nuit;
  if (voit(state, e, p)) {
    const d = Math.hypot(p.x - e.x, p.y - e.y), bulle = VUE.bulle * PAR_METRE + e.r + p.r;
    e.vuT = (e.vuT || 0) + dt * Math.min(VITE_MAX, (nuit ? VITE : 1) * (e.etat === 'intrigue' ? VITE : 1) * (d < bulle && court(p) ? VITE : 1));
    if (e.etat !== 'alerte' && e.vuT >= VUE.vuS) alerter(state, e);
    if (e.etat !== 'alerte') { e.ang = Math.atan2(p.y - e.y, p.x - e.x); return { ux: 0, uy: 0, k: 0 }; }   // il le fixe
    e.dernier = { x: p.x, y: p.y }; e.perduT2 = 0;
    return null;
  }
  e.vuT = Math.max(0, (e.vuT || 0) - dt);
  if (e.etat === 'alerte') {
    if (e.horde || e.meute) return null;              // horde, nuit, meute (directeur.js) : ils savent où il est
    e.perduT2 = (e.perduT2 || 0) + dt;
    if (e.perduT2 < PERDU_S2) return null;
    e.etat = 'intrigue'; e.cible = e.dernier || { x: p.x, y: p.y }; e.intrigueT = INTRIGUE_S;
  }
  if (e.etat === 'intrigue') {
    e.intrigueT -= dt;
    if (e.intrigueT <= 0) { e.etat = 'calme'; e.errance = null; return { ux: 0, uy: 0, k: 0 }; }
    return allerVers(state, e, e.cible, ALLURE_INTRIGUE * (nuit ? 1.3 : 1), dt);
  }
  return errer(state, e, dt);
}

// Vers un point : tout droit s'il est en vue, sinon par son champ de navigation (à défaut, celui du héros : le bruit venait de lui).
function allerVers(state, e, c, k, dt) {
  const dx = c.x - e.x, dy = c.y - e.y, d = Math.hypot(dx, dy);
  if (d < 20) { e.ang += dt * 1.2; return { ux: 0, uy: 0, k: 0 }; }   // arrivé : il regarde autour
  if (lineClear(state, e.x, e.y, c.x, c.y)) return { ux: dx / d, uy: dy / d, k };
  const s = fieldStep(state.map, c.champ || state.field, e.x, e.y);
  if (s) { const m = Math.hypot(s.dc, s.dr); return { ux: s.dc / m, uy: s.dr / m, k }; }
  return { ux: dx / d, uy: dy / d, k };
}

// Calme : la moitié restent plantés et tournent la tête ; les autres font quelques pas, s'arrêtent, repartent.
function errer(state, e, dt) {
  const plante = (Math.imul(e.id, 2654435761) >>> 0) % 2 === 0, arret = { ux: 0, uy: 0, k: 0 };
  if (e.fige) return arret;                          // au milieu des mannequins : il ne bouge pas d'un cil
  e.errT = (e.errT ?? 0) - dt;
  if (plante) {
    if (e.errT <= 0) { e.errT = 2 + state.rng() * 4; e.angVise = e.ang + (state.rng() - .5) * 2.2; }
    if (e.angVise !== undefined) e.ang += Math.sign(e.angVise - e.ang) * Math.min(Math.abs(e.angVise - e.ang), dt * 1.5);
    return arret;
  }
  if (e.errance && e.errT <= 0) { e.errance = null; e.errT = 2 + state.rng() * 3; }   // pause
  if (!e.errance) {
    if (e.errT > 0) return arret;
    const a = state.rng() * Math.PI * 2, r = 40 + state.rng() * 100, x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r;
    if (!lineClear(state, e.x, e.y, x, y)) { e.errT = .5; return { ux: 0, uy: 0, k: 0 }; }
    e.errance = { x, y }; e.errT = 6;
  }
  const dx = e.errance.x - e.x, dy = e.errance.y - e.y, d = Math.hypot(dx, dy);
  if (d < 10) { e.errT = 0; return { ux: 0, uy: 0, k: 0 }; }
  return { ux: dx / d, uy: dy / d, k: ALLURE_CALME };
}
