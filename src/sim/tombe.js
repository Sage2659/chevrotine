// La tombe de la partie précédente (roguelite) : là où le héros est mort, à la même étape de la même carte, l'ancien héros rôde encore. L'abattre rend
// un peu de ses dollars. Une seule tombe à la fois : une nouvelle mort l'efface, et elle disparaît une fois reprise. Pur : refuge du navigateur dans tombeau.js.
//   creerTombe(state) → { carte, quartier, rang, dollars } ou null (rien à garder) ; lireTombe(objet) → tombe saine ou null
//   poserTombe(state, t) → vrai si elle est ici : state.rogue.tombe = { x, y, id (l'ancien héros), dollars, prise }
//   reprendreTombe(state, e) : à chaque mort (rogue.js). Événements : tombe { x, y }, tombePrise { x, y, n }.
import { creerEnnemi } from './game.js';
import { PARCOURS } from './missions.js';
import { RANGS } from './morceaux.js';
import { placeLibre } from './speciaux.js';
import { vif } from './rogue.js';

export const PART_TOMBE = .4, TOMBE_MIN = 15, TOMBE_MAX = 90, SANTE_ANCIEN = 1.8;

export function creerTombe(state) {
  const r = state.rogue; if (!r || r.victoire || r.abri || !r.rang) return null;
  return { carte: state.map.id, quartier: r.quartier, rang: r.rang, dollars: Math.max(TOMBE_MIN, Math.min(TOMBE_MAX, Math.round((state.player.dollars || 0) * PART_TOMBE))) };
}
export function lireTombe(o) {
  const n = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  return o && typeof o === 'object' && PARCOURS.includes(o.carte) && n(o.quartier, 1, PARCOURS.length) && n(o.rang, 1, RANGS) && n(o.dollars, 1, TOMBE_MAX) ? { carte: o.carte, quartier: o.quartier, rang: o.rang, dollars: o.dollars } : null;
}
export function poserTombe(state, t) {
  const r = state.rogue; if (!r || !t || !r.rang || t.carte !== state.map.id || t.quartier !== r.quartier || t.rang !== r.rang) return false;
  const q = placeLibre(state, { de: .25, a: .7 }); if (!q) return false;
  const e = creerEnnemi(state, 'zombie', q.x + 26, q.y + 20); vif(e); e.hp = e.max = e.max * SANTE_ANCIEN; e.etat = 'calme'; e.ang = state.rng() * Math.PI * 2; e.ancien = true;
  r.tombe = { x: q.x, y: q.y, id: e.id, dollars: t.dollars, prise: false }; state.events.push({ type: 'tombe', x: q.x, y: q.y }); return true;
}
export function reprendreTombe(state, e) {
  const t = state.rogue.tombe; if (!t || t.prise || e.id !== t.id) return;
  t.prise = true; state.player.dollars += t.dollars; state.events.push({ type: 'tombePrise', x: e.x, y: e.y, n: t.dollars });
}
