// Cartes à étages (downtown.js) : les étages et les sous-sols sont d'autres zones de la même grille, loin de la rue, séparées par du
// vide. On passe de l'une à l'autre par un escalier ou une porte (conteneur 'escalier' : vers, versZone). Pur.
//   map.zones : [{ id, nom, rect [c0, r0, c1, r1] (cases), noir (jamais de jour) }] ; la zone 0 est la rue. Absent ailleurs : tout est
//   dans la zone 0.
//   zoneEn(map, x, y) → rang ; memeZone(map, a, b) ; prochain(state, zone, but, de, vers) → le passage à prendre depuis `zone` vers la zone `but`
//   Poursuite : state.rogue.traque { zone, x, y, vers, champ, t } : par où le héros vient de passer ; les zombies alertés le suivent.
import { computeField, fieldStep } from './field.js';

export const TRAQUE_S = 16, ENTRE_DEUX_S = .9;       // s : temps qu'ont les zombies pour suivre ; entre deux dans l'escalier

export function zoneEn(map, x, y) {
  if (!map.zones) return 0;
  const c = x / map.tile, r = y / map.tile;
  for (let i = 1; i < map.zones.length; i++) { const [c0, r0, c1, r1] = map.zones[i].rect; if (c >= c0 && r >= r0 && c < c1 && r < r1) return i; }
  return 0;
}
export const memeZone = (map, a, b) => !map.zones || zoneEn(map, a.x, a.y) === zoneEn(map, b.x, b.y);
const passages = state => state.conteneurs.filter(c => c.sorte === 'escalier');

// Premier passage du chemin le plus court à vol d'oiseau, de la position `de` (zone `zone`) à la position `vers` (zone `but`) ; null si
// l'on y est déjà ou s'il n'y en a pas.
export function prochain(state, zone, but, de = state.player, vers = null) {
  if (zone === but || !state.map.zones) return null;
  const l = passages(state), T = state.map.tile, loin = (x, y, q) => Math.hypot(q[0] - x, q[1] - y), cout = new Map(), fait = new Set();
  for (const c of l) if (c.zone === zone) cout.set(c, [loin(de.x, de.y, c.pied), c]);
  let mieux = null;
  for (;;) {
    let c = null; for (const [q, [d]] of cout) if (!fait.has(q) && (!c || d < cout.get(c)[0])) c = q;
    if (!c || (mieux && cout.get(c)[0] >= mieux[0])) return mieux && mieux[1];
    fait.add(c); const [d0, premier] = cout.get(c), d = d0 + 4 * T;
    if (c.versZone === but) { const fin = d + (vers ? loin(vers.x, vers.y, c.vers) : 0); if (!mieux || fin < mieux[0]) mieux = [fin, premier]; continue; }
    for (const n of l) if (n.zone === c.versZone) { const e = d + loin(c.vers[0], c.vers[1], n.pied); if (!cout.has(n) || e < cout.get(n)[0]) cout.set(n, [e, premier]); }
  }
}

// Le héros prend le passage c. Ceux qui l'ont vu partir le suivent un moment.
export function franchir(state, c) {
  const p = state.player, r = state.rogue, { map } = state, T = map.tile;
  r.traque = { zone: c.zone, x: c.x, y: c.y, vers: c.vers.slice(), t: TRAQUE_S, libreA: state.time + 1.2, champ: computeField(map, Math.floor(p.x / T), Math.floor(p.y / T), { max: map.fieldMax }) };
  [p.x, p.y] = c.vers;
  state.events.push({ type: 'passage', x: p.x, y: p.y, haut: !!c.haut });
}

// Point d'arrivée d'un renfort quand le héros est à l'étage ou sous terre : au pied d'un escalier, jamais contre lui.
export function parLEscalier(state) {
  const p = state.player, z = zoneEn(state.map, p.x, p.y), l = passages(state).filter(c => c.zone === z && Math.hypot(c.x - p.x, c.y - p.y) > 6 * state.map.tile);
  if (!l.length) return null;
  const c = l[Math.floor(state.rng() * l.length)]; return [c.pied[0], c.pied[1]];
}

// Un zombie alerté dont le héros a changé de zone : il va à l'escalier et le prend à son tour. Ceux d'une horde savent toujours où il
// est. bouger : moveEnemy (game.js). Vrai s'il a agi.
export function suivre(state, e, dt, bouger, spawnPoint) {
  const r = state.rogue, t = r.traque, T = state.map.tile;
  const arriver = ([x, y]) => { e.x = x; e.y = y; e.stagger = Math.max(e.stagger, .4); e.lent = 0; e.perduT2 = e.perduT = 0; r.passeA = state.time + ENTRE_DEUX_S; };
  if (t && zoneEn(state.map, e.x, e.y) === t.zone) {
    const d = Math.hypot(t.x - e.x, t.y - e.y);
    if (d < e.r + 34) { if (state.time >= Math.max(t.libreA, r.passeA)) { arriver(t.vers); return true; } e.anim = 'idle'; return true; }
    const s = fieldStep(state.map, t.champ, e.x, e.y), dx = s && d > T ? s.dc : t.x - e.x, dy = s && d > T ? s.dr : t.y - e.y, m = Math.hypot(dx, dy) || 1;
    e.ang = Math.atan2(dy, dx); bouger(state, e, dt, dx / m, dy / m); e.anim = e.crawl ? 'crawl' : e.type === 'runner' ? 'run' : 'walk'; return true;
  }
  if (!e.horde || state.time < r.passeA) return !!e.horde;
  const p = spawnPoint(state); if (p) arriver(p); else r.passeA = state.time + 1;
  return true;
}
