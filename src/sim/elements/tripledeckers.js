// Triple-deckers : la maison pleine à lâcher sur le camp, la passerelle entre ses deux toits, les fils à boîtes de conserve, le prisonnier, les cocktails
// Molotov du bar, les projecteurs, la tenue de pillard, le frigo dans l'escalier, le pigeonnier, les cordes à linge, le panier de basket.
// Le talkie-walkie se trouve sur les corps (pillards.js : mortPillard).
import { T, METRE, HERBE, DUR, DEHORS, MOBILIER, PAVE, dire, touche } from './outils.js';
import { bruit, donner } from '../rogue.js';
import { hurtEnemy, hurtPlayer } from '../game.js';
import { alerter } from '../furtif.js';
import { alerterPillard } from '../pillards.js';
import { ceder } from '../casse.js';
import { isSolid } from '../arena.js';
import { computeField, fieldStep } from '../field.js';

const FAISCEAU = 62, PORTEE_PROJO = 190, FIL = 5;     // unités : rayon du rond de lumière, sa distance, épaisseur d'un fil
export function semer(o) {
  const { map, rng, unDe, alea, melange } = o, K = map.camp, centre = [(K[0] + K[2]) / 2 * T, (K[1] + K[3]) / 2 * T], [tA, tB] = [0, 1].map(i => map.toits[i]), dist = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
  const mil = t => [(t.rect[0] + t.rect[2]) / 2 * T, (t.rect[1] + t.rect[3]) / 2 * T], logis = map.interieurs.filter(b => b.type !== 'boutique').sort((a, b) => dist(o.milieu(a), centre) - dist(o.milieu(b), centre));
  // ---------- la maison pleine, au plus près du camp ----------
  { const b = logis.find(q => q.libres.length >= 6 && o.loinDepart(q, 9)); if (b) {
    b.fermee = 1; b.clouee = true; const [x, y] = o.milieu(b), e = o.element('maisonPleine', x, y, { b: map.interieurs.indexOf(b), portes: b.portes, fenetres: b.fenetres });
    for (const [c, r] of melange(b.libres).slice(0, Math.min(9, b.libres.length))) o.zombie((c + .5) * T, (r + .5) * T, rng() < .3 ? 'runner' : 'zombie');
    const [c, r, k] = b.portes[0], [dx, dy] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[k]; o.geste(e, (c + .5 + dx * 1.1) * T, (r + .5 + dy * 1.1) * T, { nom: 'les planches · la porte cédera dans 6 s', verbe: 'Desserrer', bref: 'LIBÉRER', duree: 1.4, bruit: 3, portee: 60 }); } }
  // ---------- la passerelle entre les deux toits du camp ----------
  { const long = tA.rect[1] === tB.rect[1], a0 = long ? 1 : 0, lo = tA.rect[a0], hi = tA.rect[a0 + 2]; let u = lo + 2 + alea(0, hi - lo - 5); const bloc = (t, c, r) => t.blocs.some(([a, b]) => Math.abs(a - c) < 1 && Math.abs(b - r) < 1);
    const bout = (t, fin) => { const s = long ? (fin ? t.rect[2] - 1 : t.rect[0]) : (fin ? t.rect[3] - 1 : t.rect[1]); return long ? [s, u] : [u, s]; }, premier = (long ? tA.rect[0] < tB.rect[0] : tA.rect[1] < tB.rect[1]) ? [tA, tB] : [tB, tA];
    for (let i = 0; i < 8 && (bloc(premier[0], ...bout(premier[0], true)) || bloc(premier[1], ...bout(premier[1], false))); i++) u = lo + 1 + ((u - lo) % (hi - lo - 2)); const p = bout(premier[0], true), q = bout(premier[1], false), P = [(p[0] + .5) * T, (p[1] + .5) * T], Q = [(q[0] + .5) * T, (q[1] + .5) * T], e = o.element('passerelle', (P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, { a: P, b: Q, toits: [premier[0].id, premier[1].id], z: tA.z });
    [P, Q].forEach((m, i) => o.geste(e, m[0], m[1], { nom: 'la passerelle', verbe: 'Traverser', bref: 'TRAVERSER', bruit: 2, act: String(i), toit: premier[i].id, z: tA.z })); }
  // ---------- les fils tendus : dans les passages étroits, d'abord autour du camp ----------
  { const L = [], libre = (c, r) => DEHORS.includes(o.lire(c, r)); for (let r = 4; r < o.rows - 4; r++) for (let c = 4; c < o.cols - 4; c++) for (const [dx, dy] of [[1, 0], [0, 1]]) { if (!libre(c, r) || libre(c - dx, r - dy)) continue; let n = 1; while (n < 5 && libre(c + dx * n, r + dy * n)) n++; if (n > 3 || !isSolid(map, (r - dy) * o.cols + c - dx) || !isSolid(map, (r + dy * n) * o.cols + c + dx * n)) continue;
      if (![-1, 1].every(s => libre(c + dy * s, r + dx * s))) continue; const a = [c * T, r * T], b = [(c + dx * n) * T, (r + dy * n) * T], m = dx ? [(a[0] + b[0]) / 2, a[1] + T / 2] : [a[0] + T / 2, (a[1] + b[1]) / 2]; L.push({ x: m[0], y: m[1], x0: dx ? a[0] : m[0], y0: dx ? m[1] : a[1], x1: dx ? b[0] : m[0], y1: dx ? m[1] : b[1], d: dist(m, centre) }); }
    const pose = []; for (const q of [...L.filter(q => q.d < 17 * T).sort((a, b) => a.d - b.d), ...melange(L)]) { if (pose.length >= 6) break; if (dist([q.x, q.y], map.start) < 9 * T || pose.some(m => dist([m.x, m.y], [q.x, q.y]) < 7 * T)) continue; pose.push(q); }
    for (const q of pose) { const e = o.element('boites', q.x, q.y, { x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 }); for (const act of ['desamorcer', 'tendre']) o.geste(e, q.x, q.y, act === 'tendre' ? { act, nom: 'le fil contre eux', verbe: 'Retendre', bref: 'PIÉGER', duree: .8, bruit: 1, portee: 70 } : { act, nom: 'le fil et ses boîtes', verbe: 'Décrocher', bref: 'DÉCROCHER', duree: .8, bruit: 1, portee: 70 }); } }
  // ---------- le prisonnier ----------
  { const q = o.trouver(1, 1, { sols: DUR.concat(HERBE), au: [K[0] + 1, K[1] + 1, K[2] - 1, K[3] - 1], pres: centre }) || o.trouver(1, 1, { pres: centre, marge: 0 }); if (q) { const e = o.element('prisonnier', q.x, q.y, { ang: rng() * 6.28, pv: 60, anim: 'assis', pas: 0 }); o.prendre(q.x, q.y, 1); o.geste(e, q.x, q.y, { nom: 'le prisonnier', verbe: 'Détacher', bref: 'LIBÉRER', duree: 1.6, bruit: 1, portee: 60 }); } }
  // ---------- les cocktails ----------
  { const b = map.interieurs.find(q => q.lieu === 'alcool') || map.interieurs.find(q => q.type === 'boutique') || logis[0], q = b && o.dedans(b); if (q) { const e = o.element('cocktails', q.x, q.y); o.geste(e, q.x, q.y, { nom: 'des cocktails Molotov avec ces bouteilles', verbe: 'Préparer', bref: 'MOLOTOV', duree: 1.5, bruit: 1, dedans: true }); } }
  // ---------- les projecteurs, leur câble ----------
  { const l = []; for (let i = 0; i < 2; i++) { const q = o.trouver(1, 1, { sols: [PAVE, HERBE, ...DUR], pres: [(i ? K[2] : K[0]) * T, (K[1] + K[3]) / 2 * T], max: 13, min: 1 }); if (!q) continue; o.plein(q); o.prendre(q.x, q.y, 1); l.push(o.element('projecteur', q.x, q.y, { base: Math.atan2(centre[1] - q.y, centre[0] - q.x) + (i ? 1 : -1) * 1.1, phase: rng() * 6.28 }).id); }
    const q = o.trouver(1, 1, { pres: centre, min: 5, max: 16 }); if (q) { o.plein(q); const e = o.element('groupeCamp', q.x, q.y, { projos: l }), v = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([a, b]) => o.libre(o.lire(q.c + a, q.r + b))); o.geste(e, q.x + v[0] * 34, q.y + v[1] * 34, { nom: 'le câble des projecteurs', verbe: 'Couper', bref: 'COUPER', duree: 1, bruit: 1 }); } }
  // ---------- la tenue ----------
  { const q = o.trouver(1, 1, { pres: centre, min: 13, max: 32 }); if (q) { o.prendre(q.x, q.y, 1); const e = o.element('tenue', q.x, q.y, { ang: unDe([0, 1.57]) }); o.geste(e, q.x, q.y, { nom: 'la veste d’un pillard', verbe: 'Enfiler', bref: 'ENFILER', duree: 1, bruit: 1 }); } }
  // ---------- le frigo en haut d'un escalier ----------
  { const t = unDe(map.toits.filter(q => q !== tA && q !== tB)) || tA, l = t.echelles[0], long = Math.abs(l.haut[1] - l.pied[1]) > Math.abs(l.haut[0] - l.pied[0]), libre = ([x, y]) => { const c = Math.floor(x / T), r = Math.floor(y / T); return c >= t.rect[0] && c < t.rect[2] && r >= t.rect[1] && r < t.rect[3] && !t.blocs.some(([a, b]) => a === c && b === r); };
    const [x, y] = [-46, 46].map(d => (long ? [l.haut[0] + d, l.haut[1]] : [l.haut[0], l.haut[1] + d])).find(libre) || l.haut, e = o.element('frigoToit', x, y, { toit: t.id, z: t.z, pied: l.pied.slice() }); o.geste(e, x, y, { nom: 'le frigo dans l’escalier', verbe: 'Pousser', bref: 'POUSSER', duree: .9, bruit: 4, toit: t.id, z: t.z }); }
  // ---------- les pigeonniers : un sur un toit, deux dans les cours ----------
  { const t = unDe(map.toits.slice(2)) || tB, [c0, r0, c1, r1] = t.rect; for (let i = 0; i < 20; i++) { const c = c0 + 1 + alea(0, c1 - c0 - 3), r = r0 + 1 + alea(0, r1 - r0 - 3), p = [(c + .5) * T, (r + .5) * T]; if (t.blocs.some(([a, b]) => a === c && b === r) || map.conteneurs.some(q => q.toit === t.id && dist([q.x, q.y], p) < 60)) continue; o.element('pigeonnier', p[0], p[1], { toit: t.id, z: t.z }); break; }
    for (let i = 0; i < 2; i++) { const q = o.trouver(1, 1, { sols: [HERBE, PAVE], pres: i ? map.start : centre, min: 8, max: 40 }); if (q) { o.plein(q); o.element('pigeonnier', q.x, q.y); } } }
  // ---------- les cordes à linge ----------
  for (let i = 0; i < 6; i++) { const h = rng() < .5, q = o.trouver(h ? 3 : 1, h ? 1 : 3, { sols: [HERBE, PAVE], pres: i < 3 ? centre : null, max: i < 3 ? 26 : Infinity }) || o.trouver(h ? 1 : 3, h ? 3 : 1, { sols: [HERBE, PAVE] }); if (!q) continue; const enX = q.l > 1; o.prendre(q.x, q.y, 2); o.element('linge', q.x, q.y, { x0: enX ? q.c * T : q.x, y0: enX ? q.y : q.r * T, x1: enX ? (q.c + 3) * T : q.x, y1: enX ? q.y : (q.r + 3) * T }); }
  // ---------- le panier de basket ----------
  { const [c0, r0, c1, r1] = map.plan.retourne ? [map.plan.terrain[1], map.plan.terrain[0], map.plan.terrain[3], map.plan.terrain[2]] : map.plan.terrain, q = [1, 0].map(marge => o.trouver(1, 1, { sols: DUR, au: [c0 + 1, r0 + 1, c1 - 1, r1 - 1], marge })).find(Boolean), enX = !map.plan.retourne, m = [(c0 + c1 + 1) / 2 * T, (r0 + r1 + 1) / 2 * T];   // sous les cercles (render/tripledeckers.js)
    if (q) { const e = o.element('basket', q.x, q.y, { paniers: enX ? [[(c0 + 2.1) * T, m[1]], [(c1 - 2.1) * T, m[1]]] : [[m[0], (r0 + 2.1) * T], [m[0], (r1 - 2.1) * T]] }); o.geste(e, q.x, q.y, { nom: 'le ballon', verbe: 'Ramasser', bref: 'BALLON' }); } }
}
const chez = (b, z) => z.x > b.rect[0] * T && z.x < b.rect[2] * T && z.y > b.rect[1] * T && z.y < b.rect[3] * T;
// Le chemin de a vers b coupe-t-il ce segment ?
const coupe = (e, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, ex = e.x1 - e.x0, ey = e.y1 - e.y0, q = dx * ey - dy * ex; if (Math.abs(q) < 1e-6) return false; const t = ((e.x0 - ax) * ey - (e.y0 - ay) * ex) / q, u = ((e.x0 - ax) * dy - (e.y0 - ay) * dx) / q; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };

export const defs = {
  maisonPleine: {
    utiliser(state, e) { e.t = 6; dire(state, 'La porte va céder : éloignez-vous'); },
    entendre(state, e, ev) { if (!e.lachee && (ev.type === 'bris' || ev.type === 'fouilleFin') && (['porte', 'vitre', 'mur'].includes(ev.quoi) || ev.sorte === 'porte') && chez(state.map.interieurs[e.b], ev)) this.lacher(state, e); },
    lacher(state, e) {
      e.lachee = true; const { map } = state, b = map.interieurs[e.b], G = state.rogue.pillards, q = map.ralliement; if (!G.champ) G.champ = computeField(map, Math.floor(q.x / T), Math.floor(q.y / T));
      for (const z of state.enemies) if (z.type !== 'pillard' && !z.toit && chez(b, z)) { alerter(state, z, false); z.camp = true; z.horde = true; } dire(state, 'Ils sortent, et courent vers le camp');
    },
    maj(state, e, dt) { if (!(e.t > 0) || (e.t -= dt) > 0) return; for (const [c, r] of e.portes) { const o = state.casse.par.get(r * state.map.cols + c); if (o && o.sorte === 'porte') ceder(state, o, 0, 0, 1); } if (!e.lachee) this.lacher(state, e); },
  },
  passerelle: {
    repete: true, utiliser(state, e, c) { const p = state.player, i = +c.act, a = i ? e.b : e.a, b = i ? e.a : e.b; e.passe = { vers: e.toits[1 - i], t: 0 }; p.saut = { x0: a[0], y0: a[1], x1: b[0], y1: b[1], t: 0, duree: Math.hypot(b[0] - a[0], b[1] - a[1]) / 150, haut: 0 }; p.angle = Math.atan2(b[1] - a[1], b[0] - a[0]); },
    maj(state, e, dt) { const p = state.player; if (!e.passe) return; if (p.saut) { p.saut.pont = e.z; if (p.saut.t + dt * 1.5 >= p.saut.duree) p.toit = e.passe.vers; return; } p.toit = e.passe.vers; p.sautZ = 0; e.passe = null; state.fieldCase = -1; state.fieldT = 0; },
  },
  boites: {
    repete: true, debut(state, e) { e.etat = 'tendu'; },
    refus: (state, e, c) => ((c.act === 'tendre') !== (e.etat === 'decroche') ? 'Rien à faire ici' : ''),
    utiliser(state, e, c) { e.etat = c.act === 'tendre' ? 'piege' : 'decroche'; this.gestes(state, e); if (e.etat === 'piege') dire(state, 'Le premier qui passe s’étalera, à grand bruit'); },
    gestes(state, e) { for (const c of state.conteneurs) if (c.sorte === 'element' && c.el === e.id) c.fouille = e.etat === 'tombe' || (c.act === 'tendre') !== (e.etat === 'decroche'); },
    tomber(state, e, qui) { e.etat = 'tombe'; e.t = 0; this.gestes(state, e); bruit(state, e.x, e.y, 35, null, qui === 'heros'); state.events.push({ type: 'boites', x: e.x, y: e.y }); },
    maj(state, e, dt) {
      if (!e.pret) { e.pret = true; this.gestes(state, e); } if (e.etat === 'tombe') { e.t += dt; return; } if (e.etat === 'decroche') { e.px = undefined; return; }
      const p = state.player; if (Math.hypot(p.x - e.x, p.y - e.y) < 130) { if (e.px !== undefined && !p.toit && !p.saut && !p.accroupi && coupe(e, e.px, e.py, p.x, p.y)) { this.tomber(state, e, 'heros'); dire(state, 'Un fil et des boîtes : accroupi, on passe dessous'); return; } e.px = p.x; e.py = p.y; } else e.px = undefined;
      if (e.etat !== 'piege') return; for (const o of state.enemies.slice()) if (!o.dead && !o.toit && !o.crawl) { const dx = e.x1 - e.x0, dy = e.y1 - e.y0, l = Math.hypot(dx, dy), u = ((o.x - e.x0) * dx + (o.y - e.y0) * dy) / l, v = Math.abs((o.x - e.x0) * dy - (o.y - e.y0) * dx) / l; if (u > 0 && u < l && v < FIL + o.r * .6) { this.tomber(state, e, 'eux'); hurtEnemy(state, o, 10, Math.cos(o.ang) * 520, Math.sin(o.ang) * 520, 'melee'); o.stagger = Math.max(o.stagger || 0, 1.4); return; } }
    },
  },
  prisonnier: {
    utiliser(state, e) { e.libre = true; e.anim = 'idle'; state.rogue.talkieT = Math.max(state.rogue.talkieT || 0, 60); dire(state, '« Merci… Je sais où ils se tiennent. Ramenez-moi au pick-up, je vous paierai »'); },
    maj(state, e, dt) {
      if (e.mort || e.parti) return; const p = state.player, v = touche(state, e.x, e.y, 13, dt, false); if (v && e.libre) e.pv -= v;
      if (e.libre) for (const o of state.enemies) if (o.type !== 'pillard' && !o.dead && !o.toit && o.auSol <= 0 && Math.hypot(o.x - e.x, o.y - e.y) < 26) e.pv -= 9 * dt;
      if (e.pv <= 0) { e.mort = true; e.anim = 'mort'; state.events.push({ type: 'hit', x: e.x, y: e.y, id: -1, etype: 'zombie', z0: 0, dmg: 20, cause: 'bullet', weapon: null, ang: e.ang }); dire(state, 'Le prisonnier est mort'); return; }
      if (!e.libre) return; const s = state.map.sortie; if (Math.hypot(s.x - e.x, s.y - e.y) < 130) { e.parti = true; state.events.push({ type: 'pickup', x: e.x, y: e.y, textes: ['Il est sauf !', donner(state, { k: 'dollars', n: 90 }), donner(state, { k: 'trousse', n: 1 })] }); return; }
      const d = Math.hypot(p.x - e.x, p.y - e.y); if (d < 58 || p.toit) { e.anim = p.accroupi ? 'accroupi' : 'idle'; return; } const q = d > 90 && state.field && fieldStep(state.map, state.field.dist || state.field, e.x, e.y), tx = q ? (q.c + .5) * T : p.x, ty = q ? (q.r + .5) * T : p.y, m = Math.hypot(tx - e.x, ty - e.y) || 1, v2 = Math.min(m, (d > 160 ? 200 : 125) * dt), nx = e.x + (tx - e.x) / m * v2, ny = e.y + (ty - e.y) / m * v2;
      if (!isSolid(state.map, Math.floor(ny / T) * state.map.cols + Math.floor(nx / T))) { e.x = nx; e.y = ny; e.pas += v2; e.ang = Math.atan2(ty - e.y, tx - e.x); } e.anim = p.accroupi ? 'accroupi' : 'marche';
    },
  },
  cocktails: { utiliser(state, e, c) { state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, { k: 'special', id: 'molotov', n: 3 })] }); } },
  projecteur: {
    debut(state, e) { e.allume = true; e.ang = e.base; },
    maj(state, e, dt) {
      if (!e.allume) return; if (touche(state, e.x, e.y, 24, dt)) { e.allume = false; state.events.push({ type: 'bris', x: e.x, y: e.y, quoi: 'projecteur', matiere: 'verre', metres: 14 }); return; }
      e.ang = e.base + Math.sin(state.time * .42 + e.phase) * .85; e.lx = e.x + Math.cos(e.ang) * PORTEE_PROJO; e.ly = e.y + Math.sin(e.ang) * PORTEE_PROJO; const p = state.player; if (!p.toit && Math.hypot(p.x - e.lx, p.y - e.ly) < FAISCEAU) p.eclaire = 2;
    },
    entendre(state, e, ev) { if (e.allume && ev.type === 'explosion' && Math.hypot(ev.x - e.x, ev.y - e.y) < ev.radius) e.allume = false; },
  },
  groupeCamp: { utiliser(state, e) { for (const i of e.projos) state.elements.liste[i].allume = false; e.coupe = true; dire(state, 'Les projecteurs du camp s’éteignent'); } },
  tenue: {
    utiliser(state, e, c) { e.prise = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, { k: 'tenue' })] }); },
    entendre(state, e, ev) {                          // un coup de feu ou de couteau à leur vue, et la ruse est éventée
      const p = state.player; if (!p.deguise || !['shot', 'swing', 'coupPied'].includes(ev.type)) return; if (!state.enemies.some(o => o.type === 'pillard' && !o.dead && Math.hypot(o.x - p.x, o.y - p.y) < (ev.type === 'shot' ? 520 : 230))) return;
      p.deguise = false; dire(state, 'Votre tenue ne trompe plus personne'); if (ev.type === 'shot') for (const o of state.enemies) if (o.type === 'pillard' && Math.hypot(o.x - p.x, o.y - p.y) < 300) alerterPillard(state, o, false);
    },
  },
  frigoToit: {
    debut(state, e) { for (const l of state.map.toits[e.toit - 1].echelles) l.bloquee = false; },
    utiliser(state, e) { e.tombe = true; e.t = 0; e.fait = false; },
    maj(state, e, dt) {
      if (!e.tombe || e.fait) return; e.t = Math.min(1, e.t + dt / .7); if (e.t < 1) return; e.fait = true; const [x, y] = e.pied, l = state.map.toits[e.toit - 1].echelles[0]; l.bloquee = true; bruit(state, x, y, 40); state.events.push({ type: 'choc', x, y });
      for (const o of state.enemies.slice()) { const d = Math.hypot(o.x - x, o.y - y); if (!o.toit && !o.dead && d < 74) hurtEnemy(state, o, 320, (o.x - x) / (d || 1) * 300, (o.y - y) / (d || 1) * 300, 'heavy'); } const p = state.player; if (!p.toit && Math.hypot(p.x - x, p.y - y) < 40) hurtPlayer(state, 40, p);
      for (const c of state.conteneurs) if (c.sorte === 'echelle' && Math.hypot(c.x - (c.toit ? l.haut : l.pied)[0], c.y - (c.toit ? l.haut : l.pied)[1]) < 4) { c.duree = 2.4; c.nom = 'l’escalier encombré'; } dire(state, 'L’escalier est bouché : eux ne monteront plus, vous si, plus lentement');
    },
  },
  pigeonnier: { maj(state, e, dt) { if (e.vol !== undefined) { e.vol += dt; return; } const p = state.player; if ((p.toit || 0) === (e.toit || 0) && p.moving && !p.marche && !p.accroupi && Math.hypot(p.x - e.x, p.y - e.y) < 5 * METRE) this.envoler(state, e); }, envoler(state, e) { e.vol = 0; bruit(state, e.x, e.y, 40); state.events.push({ type: 'pigeons', x: e.x, y: e.y }); },
    entendre(state, e, ev) { if (e.vol === undefined && (ev.type === 'explosion' || ev.type === 'shot') && Math.hypot(ev.x - e.x, ev.y - e.y) < 9 * METRE) this.envoler(state, e); } },
  linge: { debut(state, e) { state.elements.draps.push([e.x0, e.y0, e.x1, e.y1]); } },
  basket: {
    utiliser(state, e, c) { e.pris = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, { k: 'special', id: 'ballon', n: 1 })] }); },
    entendre(state, e, ev) { if (e.marque || ev.type !== 'choc' || !ev.ballon || !e.paniers.some(([x, y]) => Math.hypot(ev.x - x, ev.y - y) < 38)) return; e.marque = true; state.events.push({ type: 'pickup', x: ev.x, y: ev.y, textes: ['Panier !', donner(state, { k: 'dollars', n: 30 }), donner(state, { k: 'grenade', n: 1 })] }); },
  },
};
void MOBILIER;
