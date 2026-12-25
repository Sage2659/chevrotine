// Duel : comment un corps encaisse et tombe. Pur, hasard par state.rng.
//   pousser(p, arme, ang, dist)              une balle qui ne le tue pas le repousse (p.rvx, p.rvy : game.js) : à peine au pistolet, franchement au fusil, au Deagle ou
//                                            au sniper, et davantage de près ; chaque plomb donne sa part
//   trembler(state, p, arme) ; viseeSecouee(p, t, x, y) → [x, y]   le coup reçu dévie sa visée, qui tremble et revient en TREMBLE.duree s
//   choisirChute(state, p, arme, ang, dist) → chute, pour abattre (mortHeros.js) : { jeu (marionnette.js), doux, ang, elan(c) } ; une façon de tomber parmi CHUTES
//   chuteDebout(state) ; suivreDebout(state, p, par)   il est mort, mais reste debout un instant (marionnette.js : debout), encaisse encore deux ou trois balles, puis s'écroule.
//                                            Le point est déjà compté : ce n'est plus qu'un corps (state.duel.debouts : { id, n, par, volee })
//   toucherDebout(state, b) ; frapperDebout(state, p) ; corpsDebout(state, n) → le cadavre encore debout du joueur n, ou null
// Événement : corpsTouche { x, y, z0, n, ang, weapon, fin }.
import { WEAPONS } from './config.js';
import { secouerDebout } from './marionnette.js';

// Vitesse donnée à celui qui est touché, [de près, de loin] (unités/s, vite amortie : il recule d'un douzième) ; force d'un corps projeté.
const POUSSEE = { pistol: [70, 40], m1911: [90, 50], deagle: [330, 170], verrou: [380, 230], sniper: [440, 300], spas: [560, 170], double: [680, 190] }, PRES = 90, LOIN = 320;
const LOURDES = new Set(['deagle', 'verrou', 'sniper', 'spas', 'double']), LAMES = new Set(['couteau', 'lame', 'katana']);
export const TREMBLE = { duree: .42, tours: 2.5 }, SECOUSSE = { pistol: .05, m1911: .055, deagle: .11, verrou: .12, sniper: .12, spas: .1, double: .11 };   // s ; oscillations ; rad
export const DEBOUT_MORT = { part: 1 / 6, rayon: 15 };
const RT = 1 / 60;                                   // pas des corps (ragdoll.js)

const force = (arme, dist) => { const F = POUSSEE[arme]; return F ? F[1] + (F[0] - F[1]) * Math.max(0, Math.min(1, (LOIN - dist) / (LOIN - PRES))) : 0; };
export function pousser(p, arme, ang, dist) {
  const w = WEAPONS[arme], v = force(arme, dist) / (w && w.pellets > 1 ? w.pellets : 1); if (!v || ang === undefined) return;
  p.rvx = (p.rvx || 0) + Math.cos(ang) * v; p.rvy = (p.rvy || 0) + Math.sin(ang) * v; if (v > 100) p.glisse = null;
}
export function trembler(state, p, arme) {
  const t = p.tremble; if (t && state.time - t.t < .04) return;   // toute une cartouche : une seule secousse
  p.tremble = { t: state.time, f: SECOUSSE[arme] || .06, s: t && t.s > 0 ? -1 : 1 };
}
export function viseeSecouee(p, t, x, y) {
  const q = p.tremble, u = q ? (t - q.t) / TREMBLE.duree : 1; if (u >= 1 || u < 0) return [x, y];
  const a = q.f * q.s * Math.cos(u * TREMBLE.tours * Math.PI * 2) * (1 - u) * (1 - u), c = Math.cos(a), s = Math.sin(a), dx = x - p.x, dy = y - p.y;
  return [p.x + dx * c - dy * s, p.y + dx * s + dy * c];
}

// ---------- façons de tomber ----------
const elan = (c, i, vx, vy, vz = 0) => { const p = c.pts[i]; p.ox -= vx * RT; p.oy -= vy * RT; p.oz -= vz * RT; };
const vers = (c, ang, v, parts, vz = 0) => parts.forEach((k, i) => elan(c, i, Math.cos(ang) * v * k, Math.sin(ang) * v * k, vz * k));
const HAUT = [1, .85, .45, .9, .9, .1, .1], TOUT = [1, 1, 1, 1, 1, .8, .8];   // tête, poitrine, bassin, mains, pieds
function tourner(c, w) { const b = c.pts[1]; c.pts.forEach((p, i) => { if (i > 2) elan(c, i, -(p.y - b.y) * w, (p.x - b.x) * w); }); }   // autour de son axe : bras et jambes l'entraînent
const CHUTES = {
  recule: () => ({}),                                // dans le sens du coup, comme un zombie
  genoux: () => ({ jeu: 'genoux' }), pas: () => ({ jeu: 'pas' }),
  ventre: (p, ang, f, h) => ({ doux: true, ang: p.angle, elan: c => vers(c, p.angle + (h - .5) * .9, 150, HAUT) }),   // il pique du nez
  cote: (p, ang, f, h) => ({ doux: true, elan: c => vers(c, p.angle + (h < .5 ? -1.45 : 1.45), 170, HAUT) }),
  toupie: (p, ang, f, h) => ({ doux: true, elan: c => { vers(c, ang, 110 + f * .25, HAUT, 30); tourner(c, (h < .5 ? -1 : 1) * (13 + f * .012)); } }),   // touché à l'épaule, il tourne sur lui-même
  fauche: (p, ang, f, h) => ({ doux: true, elan: c => { vers(c, ang + Math.PI, 90, HAUT); for (const i of [5, 6]) elan(c, i, Math.cos(ang) * 330, Math.sin(ang) * 330, 170 + h * 60); } }),   // les jambes partent en arrière
  projete: (p, ang, f) => ({ doux: true, elan: c => vers(c, ang, 170 + f * .45, TOUT, 125 + f * .2) }),   // soulevé et jeté
  culbute: (p, ang, f) => ({ doux: true, elan: c => { vers(c, ang, 170 + f * .42, [.75, .85, 1, .8, .8, 1.3, 1.3], 140); for (const i of [5, 6]) elan(c, i, 0, 0, 260); } }),   // les pieds passent par-dessus la tête
};
const TIRAGES = {
  projete: [['projete', .55], ['culbute', .2], ['toupie', .25]],
  lourd: [['recule', .25], ['toupie', .25], ['ventre', .2], ['fauche', .15], ['genoux', .15]],
  leger: [['recule', .18], ['ventre', .2], ['genoux', .2], ['pas', .15], ['toupie', .15], ['cote', .12]],
  lame: [['genoux', .3], ['ventre', .25], ['toupie', .15], ['pas', .15], ['cote', .15]],
};
export function choisirChute(state, p, arme, ang, dist) {
  const l = TIRAGES[LAMES.has(arme) ? 'lame' : !LOURDES.has(arme) ? 'leger' : dist < 190 ? 'projete' : 'lourd'], h = state.rng(), k = state.rng(); let s = 0, nom = l[0][0];
  for (const [n, part] of l) if (h < (s += part)) { nom = n; break; }
  return { nom, ...CHUTES[nom](p, ang ?? p.angle + Math.PI, force(arme, dist), k) };
}

// ---------- mort, mais encore debout ----------
export const resteDebout = arme => !LAMES.has(arme) && !!WEAPONS[arme] && !(WEAPONS[arme].pellets > 1);
export function suivreDebout(state, p, par, volee = 0) {
  const c = state.corpses.find(o => o.id === p.corps); if (!c || !c.jeu) return;
  c.jeu.max = 2 + (state.rng() < .5 ? 0 : 1); state.duel.debouts.push({ id: c.id, n: p.n, par, volee });
}
const leCorps = (state, d) => { const c = state.corpses.find(o => o.id === d.id); return c && c.jeu && c.jeu.mode === 'debout' && !c.jeu.lache ? c : null; };
export function corpsDebout(state, n) { for (const d of state.duel.debouts) if (d.n === n) { const c = leCorps(state, d); if (c) return c; } return null; }
export function nettoyerDebouts(state) { const D = state.duel; if (D.debouts.length) D.debouts = D.debouts.filter(d => leCorps(state, d)); }
function encaisser(state, d, c, ang, arme, f, volee, dernier) {
  d.volee = volee; const fin = secouerDebout(c, ang, f, dernier), t = c.pts[1];
  state.events.push({ type: 'corpsTouche', x: t.x, y: t.y, z0: 0, n: d.n, ang, weapon: arme, fin });
  return fin;
}
export function toucherDebout(state, b) {
  for (const d of state.duel.debouts) {
    const c = leCorps(state, d); if (!c || Math.hypot(c.pts[2].x - b.x, c.pts[2].y - b.y) >= DEBOUT_MORT.rayon) continue;
    if (b.volee && d.volee === b.volee) return true;   // le reste de la cartouche
    const lourd = LOURDES.has(b.weapon), dist = Math.hypot(b.x - b.ox, b.y - b.oy);
    encaisser(state, d, c, Math.atan2(b.vy, b.vx), b.weapon, 120 + force(b.weapon, dist) * .5, b.volee, lourd && dist < 190);   // une arme lourde, de près, l'abat d'un coup
    state.events.push({ type: 'duelTouche', n: b.tireur, corps: true }); return true;
  }
  return false;
}
// Une lame passe : il tombe.
export function frapperDebout(state, p) {
  for (const d of state.duel.debouts) {
    const c = leCorps(state, d), b = c && c.pts[2], a = c && Math.atan2(b.y - p.y, b.x - p.x); if (!c || Math.hypot(b.x - p.x, b.y - p.y) > 74 || Math.abs(Math.atan2(Math.sin(a - p.angle), Math.cos(a - p.angle))) > 1.1) continue;
    encaisser(state, d, c, a, 'couteau', 200, 0, true); state.events.push({ type: 'duelTouche', n: p.n, corps: true });
  }
}
