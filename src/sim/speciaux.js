// Les quartiers spéciaux, rares : une carte en est parfois un, dès l'arrivée. Pur, aléatoire par state.rng.
//   tirerSpecial(alea, deja) → id ou null : celui d'une carte entière (main.js), jamais deux fois le même dans une partie ;
//   proposer(state, options) (anciennes cartes, à la sortie d'un morceau) → les mêmes, l'une d'elles peut-être marquée special ; un seul par choix, jamais le même deux fois dans une partie.
//   installer(state) : à l'arrivée (map.morceau.special), pose ce qu'il a de particulier ; placeLibre(state, { de, a }) → un endroit dehors, dégagé, atteint à pied.
//   convoi : un fourgon de transport de fonds éventré : une caisse d'armes au moins épique, des billets, et du monde autour ;
//   marchand : un marchand ambulant y tient boutique (boutiques.js) ; il ferme quand la horde arrive ;
//   maudit : le temps y passe TEMPS_MAUDIT fois plus vite, les fouilles y rapportent le double.
//   state.rogue.special : id ou null ; state.rogue.speciaux : ceux déjà proposés dans la partie ; state.rogue.decor : { sorte, x, y } pour l'image (render/speciaux.js).
import { creerEnnemi } from './game.js';
import { isSolid } from './arena.js';
import { computeField, createField } from './field.js';
import { MOBILIER, SOL, ROUTE, PAVE, HERBE, TROTTOIR } from './chantier.js';
import { tirer } from './inventaire.js';
import { garnir } from './boutiques.js';
import { vif } from './rogue.js';

export const CHANCE_SPECIAL = .16, CHANCE_CARTE = .2, TEMPS_MAUDIT = 1.5, BUTIN_MAUDIT = 2;
export function tirerSpecial(alea, deja = []) { const l = Object.keys(SPECIAUX).filter(k => !deja.includes(k)); return l.length && alea() < CHANCE_CARTE ? l[Math.floor(alea() * l.length)] : null; }
export const SPECIAUX = {
  convoi: { nom: 'Convoi de fonds', texte: 'Une caisse d’armes et des billets, bien gardés', icone: 'serrure', danger: 3, butin: 3 },
  marchand: { nom: 'Marchand ambulant', texte: 'Il vend de quoi tenir, jusqu’à l’arrivée de la horde', icone: 'sac' },
  maudit: { nom: 'Quartier maudit', texte: 'Fouilles doublées, mais le temps y passe plus vite', icone: 'crane', butin: 3 },
};
const DEHORS = [SOL, ROUTE, PAVE, HERBE, TROTTOIR], GARDES = [5, 3];   // gardes du convoi : zombies, coureurs

export function proposer(state, options) {
  const r = state.rogue, reste = Object.keys(SPECIAUX).filter(k => !r.speciaux.includes(k)); if (options.length < 2 || !reste.length || state.rng() >= CHANCE_SPECIAL) return options;
  const k = reste[Math.floor(state.rng() * reste.length)], i = Math.floor(state.rng() * options.length), s = SPECIAUX[k]; r.speciaux.push(k);
  return options.map((m, n) => (n === i ? { ...m, special: k, danger: s.danger || m.danger, butin: s.butin || m.butin } : m));
}

// de, a : part de la distance du plus loin qu'on puisse aller depuis l'arrivée. Une case libre, comme ses huit voisines, loin de la sortie.
export function placeLibre(state, { de = .35, a = .75 } = {}) {
  const { map } = state, { cols, tile: T, dehors: D, issue: q } = map, F = createField(map); let l = []; computeField(map, Math.floor(map.start[0] / T), Math.floor(map.start[1] / T), { champ: F });
  const libre = k => D[k] === 0 && !isSolid(map, k) && DEHORS.includes(map.grid[k]); let fin = 0;
  for (let i = 0; i < F.n; i++) {
    const k = F.cases[i]; if (!libre(k)) continue; fin = Math.max(fin, F.dist[k]);
    if ([1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols].every(d => libre(k + d))) l.push(k);
  }
  const point = k => ({ x: (k % cols + .5) * T, y: (Math.floor(k / cols) + .5) * T, k }), loin = k => { const p = point(k); return !q || Math.hypot(p.x - q.x, p.y - q.y) > 5 * T; };
  const gene = [...(map.lamps || []), ...state.conteneurs, ...state.cars], degage = l.filter(k => { const p = point(k); return !gene.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 1.7 * T); }); if (degage.length) l = degage;   // ni sous un lampadaire, ni sur une fouille
  const bons = l.filter(k => F.dist[k] >= Math.max(6, fin * de) && F.dist[k] <= fin * a && loin(k)), choix = bons.length ? bons : l.filter(k => F.dist[k] >= 5 && loin(k));
  return choix.length ? point(choix[Math.floor(state.rng() * choix.length)]) : null;
}

const poste = (state, sorte, nom, x, y, plus) => { const c = { id: state.conteneurs.length, sorte, nom, x, y, duree: 0, bruit: 0, alarme: 0, butin: [], fouille: false, ...plus }; state.conteneurs.push(c); return c; };
// Le marchand, sur sa case ; on lui parle d'à côté ; personne tout près quand on arrive (loin : en cases).
function tenirBoutique(state, q, loin) {
  const { map } = state, T = map.tile; map.grid[q.k] = MOBILIER; poste(state, 'marchand', 'le marchand ambulant', q.x, q.y + T * .62, { ambulant: true, verbe: 'Voir', bref: 'VOIR', portee: 74 });
  for (const e of state.enemies.slice()) if (!e.chute && Math.hypot(e.x - q.x, e.y - q.y) < loin * T) state.enemies.splice(state.enemies.indexOf(e), 1);
  garnir(state);
}
// Des lieux où il s'arrête volontiers (lieux/places.js) : une fois sur deux, il y est, sans que la carte l'annonce.
export const CHANCE_ARRET = .5;
function chezLui(state) {
  const { map } = state, { cols, tile: T } = map, l = map.plan && map.plan.lieux ? map.plan.notes.filter(n => n.nom === 'marchand').map(({ p }) => { const c = Math.floor(p.ici[0]), r = Math.floor(p.ici[1]); return { x: (c + .5) * T, y: (r + .5) * T, k: r * cols + c }; }).filter(q => map.dehors && map.dehors[q.k] === 0 && !isSolid(map, q.k) && !isSolid(map, q.k + cols) && !map.dehors[q.k + cols]) : [];
  if (!l.length || state.rng() > CHANCE_ARRET) return; const q = l[0]; state.rogue.decor = { sorte: 'marchand', x: q.x, y: q.y }; tenirBoutique(state, q, 4);
}
export function installer(state) {
  const { map } = state, r = state.rogue, k = map.morceau && map.morceau.special, T = map.tile; r.special = null; r.decor = null;
  if (k !== 'convoi' && k !== 'marchand') chezLui(state); if (!SPECIAUX[k]) return;
  r.special = k; if (!r.speciaux.includes(k)) r.speciaux.push(k); if (k === 'maudit') return;
  const q = placeLibre(state, k === 'marchand' ? { de: .15, a: .5 } : { de: .45, a: .85 }); if (!q) { r.special = null; return; }
  r.decor = { sorte: k, x: q.x, y: q.y };
  if (k === 'marchand') { tenirBoutique(state, q, 7); return; }
  let arme = tirer(state.rng, r.quartier); for (let i = 0; i < 200 && arme.rarete < 2; i++) arme = tirer(state.rng, r.quartier + 4);
  poste(state, 'caisseArmes', 'la caisse du convoi', q.x - 18, q.y, { bruit: 6, arme });
  poste(state, 'caisse', 'les sacs de billets', q.x + 24, q.y + 6, { bruit: 1, butin: [{ k: 'dollars', n: 45 + 15 * Math.min(5, r.quartier) + Math.floor(state.rng() * 20) }] });
  GARDES.forEach((n, j) => { for (let i = 0; i < n; i++) for (let t = 0; t < 12; t++) {
    const a = state.rng() * Math.PI * 2, d = (1.6 + state.rng() * 2) * T, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d, c = Math.floor(y / T) * map.cols + Math.floor(x / T);
    if (map.dehors[c] || isSolid(map, c)) continue; const e = creerEnnemi(state, j ? 'runner' : 'zombie', x, y); e.etat = 'calme'; e.ang = a; vif(e); break;
  } });
}
export const abondance = (state, o) => (state.rogue.special === 'maudit' && ['dollars', 'cartouches', 'balles', 'materiau'].includes(o.k) ? { ...o, n: o.n * BUTIN_MAUDIT } : o);
