// Roue des armes (Y tenu) : ce qu'elle propose, et l'arme montrée. Pur.
//   choixRoue(state, p) → [{ id, nom, ok }] : les armes qu'il a, puis la grenade (id 'grenade') ; roguelite : ses emplacements, dans l'ordre. ok : utilisable tout de suite.
//   secteur([x, y], n) → rang du secteur visé, le premier en haut, puis dans le sens des aiguilles d'une montre ([x, y] à l'écran, y vers le bas).
import { WEAPONS, WEAPON_LIST } from './config.js';
import { EMPLACEMENTS } from './inventaire.js';
import { grenadePrete } from './grenades.js';
import { SPECIALS } from './elements.js';

export function choixRoue(state, p = state.player) {
  const A = p.arsenal || state.arsenal, special = p.specials && p.specials[0];
  const ids = (state.rogue ? Object.values(EMPLACEMENTS).flatMap(e => e.armes) : WEAPON_LIST.map(w => w.id)).filter(id => A[id].unlocked);
  return [...ids.map(id => ({ id, nom: WEAPONS[id].name, ok: A[id].ammo > 0 })),
    { id: 'grenade', nom: special ? SPECIALS[special.id].nom : 'Grenade', ok: grenadePrete(p) }];
}
export function secteur([x, y], n) {
  const pas = Math.PI * 2 / n, a = Math.atan2(x, -y);
  return ((Math.round(a / pas) % n) + n) % n;
}
