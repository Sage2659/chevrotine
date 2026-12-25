// Ce que le héros peut porter (mode roguelite) : le couteau, un objet de corps à corps, une arme de poing, une arme d'épaule. Pur.
//   RARETES : [{ id, nom, couleur, degats, solidite }] du rang 0 (commun) au rang 3 (légendaire) ; rang gardé dans arsenal[id].plus.rarete, lu par reglee et usureMax (ameliorations.js).
//   emplacement(id) → 'couteau' | 'melee' | 'poing' | 'epaule' ; portee(state, e) → l'arme qui s'y trouve, ou null ; reserve(state, e) → { ammo } de son calibre, même sans arme.
//   prendre(state, a, x, y) : a { id, rarete, n (munitions), usure, plus } ; l'arme de la même place tombe en (x, y) ; renvoie le texte à afficher.
//   tomber(state, a, x, y) : une arme par terre (conteneur 'arme', que l'on reprend d'une touche).
//   tirer(rng, quartier) → { id, rarete, n } : ce que contient un casier.
//   ouvrir(state, c) : casier ou caisse cadenassée : state.rogue.ouverture = { c, arme } ; la partie s'arrête (game.js) jusqu'à conclure(state, garder).
import { WEAPONS } from './config.js';
import { reglee, usureMax } from './ameliorations.js';
import { FUSILS } from './progres.js';

export const RARETES = [
  { id: 'commun', nom: 'Commun', couleur: '#4fbf5a', degats: 1, solidite: 1 },
  { id: 'rare', nom: 'Rare', couleur: '#e23b32', degats: 1.2, solidite: 1.4 },
  { id: 'epique', nom: 'Épique', couleur: '#a259e6', degats: 1.45, solidite: 1.9 },
  { id: 'legendaire', nom: 'Légendaire', couleur: '#ffc83a', degats: 1.8, solidite: 3 },
];
export const EMPLACEMENTS = {
  couteau: { nom: 'Couteau', armes: ['couteau'] }, melee: { nom: 'Corps à corps', armes: ['bat', 'pied', 'barre', 'hache', 'katana'] },
  poing: { nom: 'Arme de poing', armes: ['pistol', 'dual'] }, epaule: { nom: 'Arme d’épaule', armes: ['double', 'shotgun', 'autoshotgun'] },
};
const PLACE = Object.fromEntries(Object.entries(EMPLACEMENTS).flatMap(([e, o]) => o.armes.map(id => [id, e])));
export const emplacement = id => PLACE[id];
export const portee = (state, e) => EMPLACEMENTS[e].armes.find(id => state.arsenal[id].unlocked) || null;
export const reserve = (state, e) => state.arsenal[portee(state, e) || (e === 'poing' ? 'pistol' : 'double')];
export const rareteDe = st => (st && st.plus && st.plus.rarete) || 0;
export const capacite = id => (FUSILS[id] && FUSILS[id].max) || WEAPONS[id].max || (id === 'pistol' ? 200 : Infinity);

// Chances de chaque rareté [%], par quartier ; à partir du cinquième, plus rien ne change.
const CHANCES = [[54, 31, 12, 3], [46, 34, 15, 5], [38, 36, 19, 7], [30, 37, 23, 10], [22, 38, 27, 13]];
const CONTENU = [['pistol', 'bat', 'pied', 'barre', 'pistol'], ['pistol', 'hache', 'pied', 'barre', 'shotgun'], ['hache', 'katana', 'dual', 'shotgun'], ['katana', 'dual', 'autoshotgun', 'shotgun']];
const MUNITIONS = { pistol: 27, dual: 60, double: 40, shotgun: 50, autoshotgun: 60 };
export function tirer(rng, quartier = 1) {
  const c = CHANCES[Math.min(CHANCES.length, Math.max(1, quartier)) - 1]; let x = rng() * 100, rarete = 0;
  while (rarete < 3 && (x -= c[rarete]) >= 0) rarete++;
  const l = CONTENU[rarete], id = l[Math.floor(rng() * l.length)];
  return { id, rarete, n: MUNITIONS[id] || 0 };
}

const vider = st => { Object.assign(st, { unlocked: false, horsJeu: true, cassee: false, usure: undefined, plus: undefined, ammo: 0, mag: 0, reloadT: 0 }); };
// Retire du héros l'arme de cet emplacement ; ses munitions restent sur lui.
function sortir(state, id) {
  const st = state.arsenal[id], a = { id, rarete: rareteDe(st), n: 0, usure: st.usure, plus: st.plus };
  vider(st); return a;
}
export function tomber(state, a, x, y) {
  const c = { id: state.conteneurs.length, x, y, sorte: 'arme', nom: WEAPONS[a.id].name.toLowerCase(), duree: 0, bruit: 0, alarme: 0, butin: [], arme: { ...a }, fouille: false, z: state.player.z0 || 0, toit: state.player.toit || 0 };
  state.conteneurs.push(c); return c;
}
const nomDe = a => WEAPONS[a.id].name + (a.rarete ? ` · ${RARETES[a.rarete].nom.toLowerCase()}` : '');

export function prendre(state, a, x = state.player.x, y = state.player.y, { jeter = true, main = true } = {}) {
  const e = emplacement(a.id), w = WEAPONS[a.id], st = state.arsenal[a.id], avant = portee(state, e), melee = w.type === 'melee', r = a.rarete || 0;
  if (e === 'couteau') { if (!st.unlocked) rendreCouteau(state, a.plus); return w.name; }
  // la même, pas meilleure : ses munitions, ou de quoi remettre la nôtre à neuf
  if (avant === a.id && r <= rareteDe(st)) {
    if (melee) { st.usure = usureMax(a.id, st); return `${w.name} : comme neuve`; }
    st.ammo = Math.min(capacite(a.id), st.ammo + a.n); if (!st.mag) st.mag = Math.min(reglee(w, st).mag || 0, st.ammo);
    return a.n ? `+${a.n} ${w.short.toLowerCase()}` : w.name;
  }
  const munitions = melee ? Infinity : reserve(state, e).ammo + (a.n || 0);
  if (avant) { const v = sortir(state, avant); if (jeter) tomber(state, v, x, y); }
  for (const id of EMPLACEMENTS[e].armes) vider(state.arsenal[id]);   // une arme cassée laisse la place : elle ne sera plus réparée
  Object.assign(st, { unlocked: true, horsJeu: false, plus: a.plus ? { ...a.plus } : r ? { rarete: r } : undefined, ammo: Math.min(capacite(a.id), munitions) });
  if (melee) st.usure = a.usure ?? usureMax(a.id, st); else st.mag = Math.min(reglee(w, st).mag || 0, st.ammo);
  if (main && !(st.ammo <= 0)) { state.player.weapon = a.id; state.events.push({ type: 'changeArme', weapon: a.id }); }
  else if (avant && state.player.weapon === avant) { state.player.weapon = 'couteau'; state.events.push({ type: 'changeArme', weapon: 'couteau' }); }
  return nomDe(a);
}
// Trouvée en fouillant : en main si la place est libre (ou si c'est la même), sinon posée devant lui, à lui de choisir.
export function trouver(state, a) {
  const avant = portee(state, emplacement(a.id));
  if (!avant || (avant === a.id && (a.rarete || 0) <= rareteDe(state.arsenal[avant]))) return prendre(state, a);
  const p = state.player; tomber(state, a, p.x + Math.cos(p.angle) * 26, p.y + Math.sin(p.angle) * 26); return `${nomDe(a)} · par terre`;
}
// Depuis l'inventaire : il pose l'arme de cet emplacement.
export function lacher(state, e, lance = false) {     // le couteau ne se pose pas ; il se lance (jets.js)
  const id = portee(state, e), p = state.player; if (!id || (e === 'couteau' && !lance)) return false;
  tomber(state, sortir(state, id), p.x, p.y);
  if (p.weapon === id) { p.weapon = 'couteau'; state.events.push({ type: 'changeArme', weapon: 'couteau' }); }
  return true;
}

// Le couteau revient : ramassé, ou un autre au quartier suivant.
export function rendreCouteau(state, plus) { Object.assign(state.arsenal.couteau, { unlocked: true, horsJeu: false, ammo: Infinity }, plus ? { plus: { ...plus } } : {}); }
// Couteau lancé, rien d'autre en main : player.weapon reste 'couteau', mais il n'y a que les pieds pour frapper (game.js).
export const mainsNues = (state, p = state.player) => !!state.rogue && p.weapon === 'couteau' && !(p.arsenal || state.arsenal).couteau.unlocked;

// ---------- casiers et caisses cadenassés ----------
export const CADENAS = { casierArmes: 'casier', caisseArmes: 'caisse' };
export function ouvrir(state, c) { state.rogue.ouverture = { c, arme: c.arme }; state.rogue.qui = state.player.n || 0; state.events.push({ type: 'cadenas', x: c.x, y: c.y }); }
export function conclure(state, garder) {
  const o = state.rogue.ouverture; if (!o) return null;
  const { c, arme } = o, p = state.player; state.rogue.ouverture = null; c.fouille = true;
  const l = Math.hypot(p.x - c.x, p.y - c.y) || 1, x = c.x + (p.x - c.x) / l * 24, y = c.y + (p.y - c.y) / l * 24;
  state.events.push({ type: 'casier', x: c.x, y: c.y, rarete: arme.rarete, id: c.id });
  if (garder) state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [prendre(state, arme, x, y)] }); else tomber(state, arme, x, y);
  return arme;
}
