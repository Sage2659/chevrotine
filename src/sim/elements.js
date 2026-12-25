// Les éléments propres à chaque carte du mode roguelite : douze par carte, à déclencher, pousser, éteindre, détourner. Pur, aléatoire par la graine.
//   semerElements(map, seed, quartier) → map, complétée (monde.js, après semerChaos) : map.elements [{ id, sorte, x, y, n, … }], et dans map.conteneurs
//     leurs gestes (sorte 'element', el : l'élément, act : lequel de ses gestes).
//   state.elements : { liste (copie de map.elements, vivante), zones [{ sorte, x, y, r, t }], draps [[x0, y0, x1, y1]] }
//     zones : masque (couvre les pas), fumee (coupe la vue), filet et lumiere (ralentissent les zombies), courant (foudroie)
//   state.impacts [[x, y, dégâts]] : les balles arrêtées depuis le dernier pas (casse.js), pour ce qui se perce d'un tir
//   DEFS[sorte] : { utiliser (state, e, c), refus (state, e, c) → texte ou '', maj (state, e, dt), entendre (state, e, evenement), debut (state, e) }
//   joueur : specials [{ id, n }] (molotov, fumigene, fusee, filet, ballon : lancés avant les grenades), saut, impose [x, y] (il avance malgré lui),
//     deguise, defib, propreT, belier (ce qu'il pousse)
import { terrain, zone, dire, flaque, METRE, T } from './elements/outils.js';
import * as suburbs from './elements/suburbs.js';
import * as stripmall from './elements/stripmall.js';
import * as tripledeckers from './elements/tripledeckers.js';
import * as downtown from './elements/downtown.js';
import * as port from './elements/port.js';
import * as lieux from './elements/lieux.js';
import { graine, HAIE } from './chantier.js';
import { lineClear, hurtEnemy, hurtPlayer } from './game.js';
import { bruit, sonner } from './rogue.js';
import { hauteurToit } from './couvert.js';
import { incarner, plusProche } from './coop.js';
import { intriguer } from './furtif.js';
import { allumer } from './flammes.js';
import { poserBaril } from './siege.js';

const CARTES = { suburbs, stripmall, tripledeckers, downtown, port };
export const DEFS = Object.assign({}, ...Object.values(CARTES).map(m => m.defs), lieux.defs);

export function semerElements(map, seed = 1, quartier = 1) {
  const C = map.plan && map.plan.lieux ? lieux : CARTES[map.id]; if (!C) return map;   // lieux.js : ce que ses lieux ont noté
  C.semer(terrain(map, graine((seed ^ 0x1c9d2b7) >>> 0), quartier)); return map;
}

export function initElements(state) {
  const p = state.player;
  state.elements = { liste: (state.map.elements || []).map(e => ({ ...e })), zones: [], draps: [] }; state.impacts = [];
  Object.assign(p, { specials: [], saut: null, sautZ: 0, impose: null, deguise: false, defib: 0, propreT: 0, belier: null });
  if (!state.map.ferry) for (const c of state.conteneurs) if (c.sorte === 'propane') poserBaril(state, c);
  for (const e of state.elements.liste) { const d = DEFS[e.sorte]; if (d && d.debut) d.debut(state, e); }
}
const de = (state, c) => state.elements && state.elements.liste[c.el];
export function refusElement(state, c) { const e = c.sorte === 'element' && de(state, c), d = e && DEFS[e.sorte]; return d && d.refus ? d.refus(state, e, c) || '' : ''; }
export function utiliserElement(state, c) {
  const e = de(state, c), d = e && DEFS[e.sorte]; if (!d || !d.utiliser) { c.fouille = true; return; }
  if (!d.repete) c.fouille = true; e.qui = state.player.n || 0; d.utiliser(state, e, c);
}
export function entendreElements(state, ev) {
  if (!state.elements) return;
  if (ev.type === 'explosion') for (const q of state.flaques) if (q.sorte === 'essence' && q.feu < 0 && Math.hypot(q.x - ev.x, q.y - ev.y) < q.r + ev.radius * .7) q.feu = .1;
  for (const e of state.elements.liste) { const d = DEFS[e.sorte]; if (d.entendre) d.entendre(state, e, ev); }
}

export function updateElements(state, dt) {
  const E = state.elements, lui = state.player; if (!E) return;
  for (const p of state.joueurs) p.eclaire = p.eclaire > 0 ? p.eclaire - 1 : 0;
  for (const e of state.enemies) e.freine = 1;
  for (const e of E.liste) { const d = DEFS[e.sorte]; if (d.maj) { incarner(state, celuiDe(state, e)); d.maj(state, e, dt); } } incarner(state, lui);
  if (state.impacts.length) { for (const q of state.flaques) if (q.sorte === 'essence' && q.feu < 0 && state.impacts.some(([x, y]) => Math.hypot(x - q.x, y - q.y) < q.r)) q.feu = .05; state.impacts.length = 0; }
  if (E.zones.length) {
    for (const z of E.zones) {
      z.t -= dt; if (z.sorte === 'filet' || z.sorte === 'lumiere') { const k = z.sorte === 'filet' ? .4 : .7; for (const e of state.enemies) if (!e.toit && Math.hypot(e.x - z.x, e.y - z.y) < z.r) e.freine = Math.min(e.freine, k); }
      else if (z.sorte === 'courant' && (z.coup = (z.coup || 0) - dt) <= 0) {
        z.coup = .5; for (const e of state.enemies.slice()) if (!e.toit && Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r * .5) { hurtEnemy(state, e, 24, 0, 0, 'fire'); e.stagger = Math.max(e.stagger, .6); e.lent = .1; }
        for (const p of state.joueurs) if (!p.toit && Math.hypot(p.x - z.x, p.y - z.y) < z.r) hurtPlayer(state, 9, p);
      }
    }
    E.zones = E.zones.filter(z => z.t > 0);
  }
  for (const p of state.joueurs) avancerHeros(state, p, dt); incarner(state, lui);
}
// Qui ça regarde : celui qui s'en sert en ce moment, sinon le plus proche (à deux).
const celuiDe = (state, e) => state.joueurs.length < 2 ? state.player : state.joueurs.find(p => p.belier && p.belier.e === e || p.saut && p.n === e.qui) || (e.passe || e.leg !== undefined && !e.fini ? state.joueurs[e.qui || 0] : plusProche(state, e.x, e.y));
function avancerHeros(state, p, dt) {
  incarner(state, p); glisser(state, dt);
  if (p.propreT > 0) p.propreT -= dt; if (p.vuT > 0) p.vuT -= dt;
  if (p.saut) {
    const s = p.saut; s.t += dt; const k = Math.min(1, s.t / s.duree); p.x = s.x0 + (s.x1 - s.x0) * k; p.y = s.y0 + (s.y1 - s.y0) * k; p.sautZ = s.pont ? s.pont - hauteurToit(state.map, p.x, p.y) : Math.sin(k * Math.PI) * s.haut;   // pont : à hauteur constante
    if (k >= 1) { p.saut = null; p.sautZ = 0; bruit(state, p.x, p.y, 5); state.events.push({ type: 'choc', x: p.x, y: p.y, doux: true }); }
  }
}

// La glace : le héros garde son élan, les zombies qui courent dessus tombent.
function glisser(state, dt) {
  const p = state.player, l = state.flaques.filter(q => q.sorte === 'glace'); if (!l.length) { p.elan = null; return; }
  const sur = o => !o.toit && l.some(q => Math.hypot(o.x - q.x, o.y - q.y) < q.r);
  const vx = p.xAvant === undefined ? 0 : (p.x - p.xAvant) / Math.max(dt, .001), vy = p.xAvant === undefined ? 0 : (p.y - p.yAvant) / Math.max(dt, .001); p.xAvant = p.x; p.yAvant = p.y;
  if (sur(p)) { const e = p.elan || (p.elan = [0, 0]), k = Math.min(1, dt * 1.6), n = Math.hypot(vx, vy); if (n < 260) { e[0] += (vx - e[0]) * k; e[1] += (vy - e[1]) * k; } p.x += e[0] * dt * .55; p.y += e[1] * dt * .55; } else p.elan = null;
  for (const e of state.enemies) if (e.etat !== 'dort' && e.auSol <= 0 && !e.crawl && (e.glisseT = (e.glisseT || 0) - dt) <= 0 && sur(e)) { e.glisseT = 2.5; if (e.etat === 'alerte' || e.etat === 'intrigue') hurtEnemy(state, e, 2, Math.cos(e.ang) * 260, Math.sin(e.ang) * 260, 'melee'); }
}

// ---------- ce que les autres modules demandent ----------
const dansZone = (state, sorte, x, y) => !!state.elements && state.elements.zones.some(z => z.sorte === sorte && Math.hypot(x - z.x, y - z.y) < z.r);
export const masque = (state, x, y) => dansZone(state, 'masque', x, y);          // le bruit d'à côté couvre les pas
// Un drap qui sèche ou de la fumée entre les deux points ?
export function voile(state, x0, y0, x1, y1) {
  const E = state.elements; if (!E) return false; const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1;
  for (const z of E.zones) if (z.sorte === 'fumee') { const t = Math.max(0, Math.min(1, ((z.x - x0) * dx + (z.y - y0) * dy) / l)), r = z.r * Math.min(1, (z.t0 - z.t) * 1.4, z.t / 2); if (Math.hypot(x0 + dx * t - z.x, y0 + dy * t - z.y) < r) return true; }
  for (const [a, b, c, d] of E.draps) { const ex = c - a, ey = d - b, q = dx * ey - dy * ex; if (Math.abs(q) < 1e-6) continue; const t = ((a - x0) * ey - (b - y0) * ex) / q, u = ((a - x0) * dy - (b - y0) * dx) / q; if (t > 0 && t < 1 && u > 0 && u < 1) return true; }
  return false;
}
// Avant le déplacement (rogue.js) : part de sa vitesse ; saut, ou ce qu'il pousse.
export function allureElement(state, dt) { const p = state.player; p.impose = null; if (p.saut) return 0; const q = p.belier; if (!q) return 1; p.impose = [q.ux, q.uy]; return q.allure; }

// Ce que rapporte une fouille, en plus du reste (rogue.js : donner).
export const SPECIALS = { molotov: { nom: 'cocktail Molotov', pluriel: 'cocktails Molotov', bref: 'MOLOTOV' }, fumigene: { nom: 'fumigène', pluriel: 'fumigènes', bref: 'FUMÉE' }, fusee: { nom: 'fusée de détresse', pluriel: 'fusées de détresse', bref: 'FUSÉE' }, filet: { nom: 'filet de pêche', pluriel: 'filets de pêche', bref: 'FILET' }, ballon: { nom: 'ballon', pluriel: 'ballons', bref: 'BALLON' } };
export function donnerElement(state, o) {
  const p = state.player, r = state.rogue;
  if (o.k === 'special') { const q = p.specials.find(s => s.id === o.id); if (q) q.n += o.n; else p.specials.unshift({ id: o.id, n: o.n }); const s = SPECIALS[o.id]; return `+${o.n} ${o.n > 1 ? s.pluriel : s.nom}`; }
  if (o.k === 'talkie') { r.talkieT = 120; return 'Un talkie-walkie : leurs positions pendant 2 min'; }
  if (o.k === 'tenue') { p.deguise = true; return 'Une tenue de pillard : de loin, ils vous prennent pour l’un d’eux'; }
  if (o.k === 'defib') { p.defib = 1; return 'Un défibrillateur : une décharge'; }
  return null;
}
// Un spécial retombe (grenades.js) ; vrai s'il a fini de servir.
export function atterrir(state, g) {
  const { x, y } = g;
  if (g.special === 'molotov') { allumer(state, x, y, 46, 7); for (let i = 0; i < 5; i++) { const a = state.rng() * Math.PI * 2, d = 26 + state.rng() * 34; allumer(state, x + Math.cos(a) * d, y + Math.sin(a) * d, 26 + state.rng() * 14, 4 + state.rng() * 4); } state.events.push({ type: 'bris', x, y, quoi: 'bouteille', matiere: 'verre', metres: 12 });
    const c = Math.floor(x / T), r = Math.floor(y / T);   // la haie d'à côté s'enflamme avec
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (state.map.grid[(r + b) * state.map.cols + c + a] === HAIE) allumer(state, (c + a + .5) * T, (r + b + .5) * T, 30, 5); }
  else if (g.special === 'fumigene') { zone(state, 'fumee', x, y, 105, 16); for (const e of state.enemies) if (e.etat === 'alerte' && !e.horde && Math.hypot(e.x - x, e.y - y) < 150) e.perduT2 = 3; }
  else if (g.special === 'fusee') { zone(state, 'lumiere', x, y, 150, 26, { fusee: true }); sonner(state, x, y, -1, { t: 25, metres: 42, pas: 1.6, moteur: true }); }
  else if (g.special === 'filet') zone(state, 'filet', x, y, 82, 150);
  else if (g.special === 'ballon') {
    for (const e of state.enemies) if (Math.hypot(e.x - x, e.y - y) < 17 * METRE) intriguer(state, e, x, y); state.events.push({ type: 'choc', x, y, ballon: true });
    state.conteneurs.push({ id: state.conteneurs.length, x, y, sorte: 'ballon', nom: 'le ballon', verbe: 'Ramasser', bref: 'BALLON', duree: 0, bruit: 0, alarme: 0, butin: [{ k: 'special', id: 'ballon', n: 1 }], fouille: false });
  }
  return true;
}
// Le héros va mourir (game.js) : le défibrillateur le relève, une fois.
export function defibriller(state, p) {
  if (!p.defib) return false; p.defib = 0; p.hp = 45; state.rogue.grace = state.time + 2; state.events.push({ type: 'foudre', x: p.x, y: p.y });
  for (const e of state.enemies.slice()) { const d = Math.hypot(e.x - p.x, e.y - p.y) || 1; if (d < 110) hurtEnemy(state, e, 20, (e.x - p.x) / d * 480, (e.y - p.y) / d * 480, 'melee'); }
  dire(state, 'Le défibrillateur vous a relevé'); return true;
}
export { T, lineClear, flaque };
