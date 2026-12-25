// Le directeur (mode roguelite) : il ne règle pas combien c'est dur, mais quand. D'après celui de Left 4 Dead. Pur, aléatoire par state.rng.
//   Il suit un nombre caché, le stress du héros (0 à 1) : un coup reçu le fait monter, un mort près de lui aussi, d'autant plus qu'il est près ; il retombe quand plus personne ne le menace.
//   montee    : des meutes arrivent, hors de l'écran, surtout devant, sur le chemin ; elles se suivent jusqu'à ce que le stress atteigne PIC
//   pic       : quelques secondes de plus, avec ce qui est déjà là
//   retombee  : plus personne n'arrive, ceux qui l'ont perdu de vue renoncent, jusqu'à ce que le stress soit redescendu et que plus personne ne le poursuive
//   repit     : rien, le temps de fouiller et de se soigner ; écourté s'il avance beaucoup
//   Deux parties sur la même carte n'ont donc jamais leurs pics au même endroit. Une fois la nuit tombée, la horde (rogue.js) a son propre rythme ; il lui dit seulement quand se retenir (enCalme).
//   state.rogue.directeur = { stress, phase, t (s restantes de la phase, ou avant la meute suivante), depuis (s dans la phase), menaces, pics, meutes, ou (la dernière case du chemin où il était : cases depuis le départ), de (ou, au début du répit), trace [{ t, s, p }] } ; null hors des cartes d'un seul tenant.
//   initDirecteur(state) ; ressentir(state, événement) : rogue.js lui passe chaque coup et chaque mort ; diriger(state, dt) ; avancement(state) → 0 à 1, part du chemin parcourue
// Événement : meute { x, y, n }.
import { creerEnnemi, surEcran } from './game.js';
import { chezQui } from './interieurs.js';
import { isSolid } from './arena.js';
import { intriguer } from './furtif.js';
import { renfortType } from './especes.js';
import { plusProche } from './coop.js';
import { vif } from './rogue.js';

export const PHASES = ['montee', 'pic', 'retombee', 'repit'];
// parPV : stress par point de vie perdu ; mort : pour un mort contre lui, MORT_LOIN au-delà de morts cases ; assassinat : part pour un mort par surprise ;
// repos : ce qui s'en va par seconde ; pendant la montée, seulement attente ; tendu : tant qu'on le menace ; menace : cases à parcourir ; un zombie alerté plus près que ça le tient en haleine.
export const STRESS = { parPV: .018, mort: .06, loin: .012, morts: 8, assassinat: .3, repos: .04, attente: .014, tendu: .006, menace: 10 };
export const PIC = .95, CALME = .45;
// Durées en s. entrees : avant la première meute de la partie ; entre : entre deux meutes ; repit ; retombee : au plus.
export const TEMPS = { entrees: [14, 20], entre: [11, 18], pic: [3, 5], retombee: 30, repit: [30, 45], reprise: [2, 5] };
export const REPIT_CASES = 45;                       // cases de chemin parcourues qui mettent fin au répit
// Une meute : n zombies au départ, davantage au fil des quartiers et du chemin ; devant : part de celles qui l'attendent plus loin sur le chemin ; de, a : cases à parcourir jusqu'à lui ; loin : s'il n'y a pas de place plus près.
export const MEUTE = { n: 6, quartier: 1.2, chemin: 4, alea: 2, max: 15, devant: .65, de: 13, a: 34, loin: 58, actifs: 30 };
const RENONCE = 28 * 48;                    // au-delà, un poursuivant qui ne le voit plus renonce, à la retombée

export function initDirecteur(state) {
  const { map, rogue: r, rng } = state; r.directeur = null; if (!map.morceau || !map.morceau.entier || map.abri || !map.chemin) return;
  r.directeur = { stress: 0, phase: 'montee', t: entre(rng, TEMPS.entrees), depuis: 0, menaces: 0, pics: 0, meutes: 0, ou: 0, de: 0, trace: [], traceT: 0 };
}
const entre = (rng, [a, b]) => a + rng() * (b - a), caseDe = (map, o) => Math.floor(o.y / map.tile) * map.cols + Math.floor(o.x / map.tile);
const surChemin = (map, k) => { const v = map.chemin[k]; return v === undefined ? -1 : v; };
export const avancement = state => { const d = state.rogue.directeur; return d ? Math.max(0, Math.min(1, d.ou / state.map.cheminLong)) : 0; };
export const enCalme = state => { const d = state.rogue.directeur; return !!d && (d.phase === 'retombee' || d.phase === 'repit'); };

export function ressentir(state, e) {
  const d = state.rogue.directeur, p = plusProche(state, e.x, e.y), T = state.map.tile; if (!d) return;
  if (e.type === 'playerHurt') d.stress += e.dmg * STRESS.parPV;
  else if (e.type === 'death' && e.cause !== 'morsure') { const k = Math.min(1, Math.hypot(e.x - p.x, e.y - p.y) / T / STRESS.morts); d.stress += (STRESS.mort + (STRESS.loin - STRESS.mort) * k) * (e.execution ? STRESS.assassinat : 1); }
  d.stress = Math.min(1, d.stress);
}

export const tailleMeute = (state, part = avancement(state)) => Math.min(MEUTE.max, Math.round(MEUTE.n + MEUTE.quartier * (state.rogue.quartier - 1) + MEUTE.chemin * part + (state.rng() * 2 - 1) * MEUTE.alea));

// Où l'on peut faire arriver quelqu'un : à pied sec, hors de l'écran, dans la rue ou un grand bâtiment, jamais dans une maison ni une pièce de butin.
// Dans un intérieur serré, tout ce qui est à portée est parfois déjà à l'écran : on part alors de plus loin (MEUTE.loin).
function lieu(state, devant, max = MEUTE.a) {
  const { map, field, champ, rng } = state, T = map.tile, { ou } = state.rogue.directeur; let ici = -1, n = 0, ailleurs = -1, m = 0;
  for (let i = 0; i < champ.n; i++) {
    const k = champ.cases[i], f = field[k]; if (!(f >= MEUTE.de && f <= max) || isSolid(map, k) || map.dehors[k]) continue;
    const x = (k % map.cols + .5) * T, y = (Math.floor(k / map.cols) + .5) * T, b = chezQui(map, x, y); if (surEcran(state, x, y) || (b && (!b.dedale || b.butin))) continue;
    if (devant === surChemin(map, k) > ou + MEUTE.de / 2) { if (rng() * ++n < 1) ici = k; } else if (rng() * ++m < 1) ailleurs = k;
  }
  return n ? ici : m || max >= MEUTE.loin ? ailleurs : lieu(state, devant, MEUTE.loin);
}
export function envoyer(state, n = tailleMeute(state)) {
  const { map, rogue: { directeur: d }, field, rng } = state, T = map.tile, k0 = lieu(state, rng() < MEUTE.devant); if (k0 < 0) return 0;
  const c0 = k0 % map.cols, r0 = Math.floor(k0 / map.cols), b0 = chezQui(map, (c0 + .5) * T, (r0 + .5) * T), l = [];
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const k = (r0 + j) * map.cols + c0 + i, x = (c0 + i + .5) * T, y = (r0 + j + .5) * T; if (c0 + i > 0 && c0 + i < map.cols && Math.abs(field[k] - field[k0]) < 9 && !isSolid(map, k) && !map.dehors[k] && !surEcran(state, x, y) && chezQui(map, x, y) === b0) l.push([x, y, Math.hypot(i, j) + rng() * 1.5]); }
  l.sort((a, b) => a[2] - b[2]); let faits = 0, sx = 0, sy = 0;
  for (const [x, y] of l) {
    if (faits >= n) break; const e = vif(creerEnnemi(state, renfortType(rng, map.id, 1 + Math.floor(avancement(state) * 2)), x, y));
    const p = plusProche(state, x, y); if (p.accroupi) { e.etat = 'calme'; intriguer(state, e, p.x, p.y); } else e.etat = 'alerte'; e.meute = e.etat === 'alerte';   // accroupi, il garde une chance de les laisser passer
    faits++; sx += x; sy += y;
  }
  if (faits) { d.meutes++; state.events.push({ type: 'meute', x: sx / faits, y: sy / faits, n: faits }); } return faits;
}

// À la retombée : ceux qui l'ont perdu de vue renoncent.
function rappeler(state) {
  for (const e of state.enemies) if (e.etat === 'alerte' && !e.horde && e.type !== 'pillard' && !e.chute && state.joueurs.every(p => Math.hypot(e.x - p.x, e.y - p.y) > RENONCE) && !surEcran(state, e.x, e.y)) { e.etat = 'calme'; e.meute = false; }
}

function passer(state, phase) {
  const d = state.rogue.directeur, { rng } = state; d.phase = phase; d.depuis = 0;
  if (phase === 'pic') { d.t = entre(rng, TEMPS.pic); d.pics++; } else if (phase === 'retombee') d.t = TEMPS.retombee;
  else if (phase === 'repit') { d.t = entre(rng, TEMPS.repit); d.de = d.ou; } else d.t = entre(rng, TEMPS.reprise);
}

export function diriger(state, dt) {
  const r = state.rogue, d = r.directeur, { map } = state; if (!d || state.over || r.passage) return;
  let actifs = 0; d.menaces = 0; for (const e of state.enemies) if (e.etat === 'alerte') { actifs++; if (state.field[caseDe(map, e)] < STRESS.menace) d.menaces++; }
  d.stress = Math.max(0, d.stress - (d.menaces ? STRESS.tendu : d.phase === 'montee' ? STRESS.attente : STRESS.repos) * dt);
  { const k = Math.max(...state.joueurs.map(p => surChemin(map, caseDe(map, p)))); if (k >= 0) d.ou = k; }   // à deux : celui qui est le plus avancé
  d.t -= dt; d.depuis += dt; if ((d.traceT -= dt) <= 0) { d.traceT = .5; d.trace.push({ t: r.t, s: d.stress, p: d.phase }); if (d.trace.length > 1200) d.trace.shift(); }
  if (d.phase === 'montee') {
    if (d.stress >= PIC) passer(state, 'pic');
    else if (d.t <= 0) { const ferme = r.nuit || r.zone || state.joueurs.every(p => p.toit); d.t = !ferme && actifs < MEUTE.actifs && envoyer(state) ? entre(state.rng, TEMPS.entre) : 2; }   // la nuit, c'est la horde ; à l'étage ou sous terre, on le laisse
  } else if (d.phase === 'pic') { if (d.t <= 0) passer(state, 'retombee'); }
  else if (d.phase === 'retombee') { rappeler(state); if ((d.stress <= CALME && !d.menaces) || d.t <= 0) passer(state, 'repit'); }
  else { rappeler(state); if (d.t <= 0 || d.ou - d.de > REPIT_CASES) passer(state, 'montee'); }
}
