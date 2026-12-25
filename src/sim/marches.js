// Les escaliers se prennent à pied : on marche dessus et l'on arrive à l'étage, à la cave ou dans le métro, sans bouton ni attente. Pur.
//   Chaque bout est un conteneur 'escalier' (zones.js) avec sa pente { debut, fond, haut, demi } : distance du pied à la première marche, distance où l'on
//   change de zone, hauteur atteinte là (négative : on s'enfonce ; 0 : une porte), demi-largeur [unités]. Le sens est celui de pied vers (x, y).
//   o.marches (héros ou zombie) = { a, b (les deux bouts), t (chemin fait depuis a), z (hauteur), ox, oy (écart au chemin, vite résorbé), elan }
//   p.palier : la direction tenue en arrivant ; tant qu'il la garde, il ne reprend pas les marches
//   aborder(state, p, mx, my) : il pousse vers les marches, il s'y engage ; avancer(state, p, mx, my, v, dt) : il monte, redescend ou s'arrête
//   suivreMarches(state, e, c) : un zombie s'y engage ; gravir(state, e, dt) : il avance ; pied(p) : où le chercher quand il est dessus
//   grimper(state, p, c), escalader(state, p, dt) : l'escalier de secours et les échelles (conteneur 'echelle'), p.grimpe
import { franchir } from './zones.js';

export const ALLURE = .66, GRIMPE_S = .9;            // part de la vitesse gardée sur les marches ; s pour un escalier de secours
const AXE = .5, ELAN = .6;                           // cosinus : pousse vers les marches ; garde la direction tenue au changement de zone
const sens = c => { const x = c.x - c.pied[0], y = c.y - c.pied[1], m = Math.hypot(x, y) || 1; return [x / m, y / m]; };
const escaliers = state => state.escaliers || (state.escaliers = state.conteneurs.filter(c => c.sorte === 'escalier' && c.pente));
const autre = (state, c) => escaliers(state).find(q => q.zone === c.versZone && q.versZone === c.zone && Math.hypot(q.pied[0] - c.vers[0], q.pied[1] - c.vers[1]) < 2);
const bout = m => (m.t < m.a.pente.fond ? m.a : m.b);
const hauteur = ({ debut, fond, haut }, s) => { const d = haut < 0 ? debut - 14 : debut - 2; return haut * Math.max(0, Math.min(1, (s - d) / (fond - d))); };

function placer(o) {
  const m = o.marches, c = bout(m), s = c === m.a ? m.t : m.a.pente.fond + m.b.pente.fond - m.t, [ux, uy] = sens(c);
  o.x = c.pied[0] + ux * s + m.ox; o.y = c.pied[1] + uy * s + m.oy; m.z = hauteur(c.pente, s); return s;
}
function engager(state, o, c) {
  const b = autre(state, c); if (!b) return false; const [ux, uy] = sens(c), dx = o.x - c.pied[0], dy = o.y - c.pied[1], t = Math.max(0, dx * ux + dy * uy);
  o.marches = { a: c, b, t, z: 0, ox: dx - ux * t, oy: dy - uy * t, elan: null }; return true;
}
export function aborder(state, p, mx, my) {
  const ml = Math.hypot(mx, my), q = p.palier; if (!ml) { p.palier = null; return false; }
  if (q === true) { p.palier = [mx / ml, my / ml]; return false; }   // amené là par l'autre héros (coop.js)
  if (q) { if ((mx * q[0] + my * q[1]) / ml > ELAN) return false; p.palier = null; }   // il vient d'arriver, la même direction toujours tenue : il ne repart pas dans l'autre sens
  for (const c of escaliers(state)) {
    if (c.hors || Math.abs(c.x - p.x) > 120 || Math.abs(c.y - p.y) > 120) continue;
    const [ux, uy] = sens(c), dx = p.x - c.pied[0], dy = p.y - c.pied[1], s = dx * ux + dy * uy, { debut, demi } = c.pente;
    if (s > debut - p.r - 3 && s < debut + 12 && Math.abs(dx * uy - dy * ux) < demi && (mx * ux + my * uy) / ml > AXE) return engager(state, p, c);
  }
  return false;
}
// Avance de v le long du chemin ; vrai au changement de zone.
function pousser(o, v, dt) {
  const m = o.marches, avant = bout(m), k = Math.exp(-9 * dt); m.ox *= k; m.oy *= k; m.t += v * dt;
  const change = bout(m) !== avant; if (change) m.t += v > 0 ? 3 : -3;   // un pas de plus : jamais d'aller-retour sur la limite
  return change ? avant : null;
}
const sorti = m => m.t <= m.a.pente.debut - 14 || m.t >= m.a.pente.fond + m.b.pente.fond - m.b.pente.debut + 14;
export function avancer(state, p, mx, my, v, dt) {
  const m = p.marches, ml = Math.hypot(mx, my), [ux, uy] = sens(bout(m)), s = bout(m) === m.a ? 1 : -1; let f = 0;
  if (m.elan && !(ml > .01 && (mx * m.elan[0] + my * m.elan[1]) / ml > ELAN)) m.elan = null;
  if (ml > .01) f = m.elan ? m.elan[2] : (mx * ux + my * uy) / ml * s;
  if (Math.abs(f) < .25) f = 0; else f = Math.sign(f);
  p.moving = f !== 0 && v > 0; if (p.moving) p.walk += dt * 11;
  const quitte = pousser(p, f * v * ALLURE * Math.min(1, ml), dt);
  if (quitte) { franchir(state, quitte); state.rogue.zone = quitte.versZone; state.fieldT = 0; if (ml > .01) m.elan = [mx / ml, my / ml, f]; }
  placer(p); if (sorti(m)) { p.marches = null; p.palier = m.elan; }
  return !!quitte;
}
export function suivreMarches(state, e, c) { return !!(c && c.pente) && engager(state, e, c); }
export function gravir(state, e, dt) {
  const quitte = pousser(e, e.speed * ALLURE * (e.stagger > 0 ? e.lent ?? .3 : 1), dt), x = e.x, y = e.y; placer(e); e.kvx = e.kvy = 0;
  if (quitte) { e.perduT = e.perduT2 = 0; } else if (Math.hypot(e.x - x, e.y - y) > .01) e.ang = Math.atan2(e.y - y, e.x - x);
  e.anim = e.crawl ? 'crawl' : e.type === 'runner' ? 'run' : 'walk';
  if (e.marches.t >= e.marches.a.pente.fond && sorti(e.marches)) e.marches = null;
}
export function pied(p) { const m = p.marches; if (!m) return [p.x, p.y]; const c = bout(m), [ux, uy] = sens(c), s = Math.max(0, c.pente.debut - 16); return [c.pied[0] + ux * s, c.pied[1] + uy * s]; }

// ---------- les escaliers de secours et les échelles ----------
export function grimper(state, p, c) { const t = c.versToit || p.toit, z = state.map.toits[t - 1].z; p.grimpe = { c, t: 0, duree: c.duree || GRIMPE_S, x: p.x, y: p.y, z0: p.z0 || 0, z1: c.versToit ? z : 0, monte: !!c.versToit, z: p.z0 || 0 }; p.accroupi = false; }
// Il grimpe d'abord, puis passe le rebord ; en descendant, l'inverse. Vrai quand il est arrivé.
export function escalader(state, p, dt) {
  const g = p.grimpe; g.t = Math.min(1, g.t + dt / g.duree); const d = k => { const u = Math.max(0, Math.min(1, k)); return u * u * (3 - 2 * u); }, k = d(g.monte ? (g.t - .55) / .45 : g.t / .45);
  p.x = g.x + (g.c.vers[0] - g.x) * k; p.y = g.y + (g.c.vers[1] - g.y) * k; g.z = g.z0 + (g.z1 - g.z0) * Math.max(0, Math.min(1, g.monte ? g.t / .8 : (g.t - .2) / .8)); p.moving = true; p.walk += dt * 11;
  if (g.monte ? g.t > .6 : g.t > .3) p.toit = g.c.versToit; if (g.t < 1) return false;
  p.toit = g.c.versToit; [p.x, p.y] = g.c.vers; p.grimpe = null; return true;
}
