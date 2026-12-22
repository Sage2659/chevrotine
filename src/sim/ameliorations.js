// Améliorations d'armes (mode roguelite, achetées à l'armurier de l'abri). Pur.
//   arsenal[id].plus : { degats, solidite, recharge, chargeur } : niveaux achetés (0 à max) ; rarete : son rang (inventaire.js), qui multiplie dégâts et solidité. Jamais modifié sur place : remplacé.
//   reglee(w, st) → les valeurs de l'arme avec ses améliorations (w telle quelle sans amélioration) : à utiliser partout où
//     comptent dmg, mag ou reload ; usureMax(id, st) → coups d'une arme neuve ; ameliorations(id) → celles qu'elle accepte.
// Tout est perdu à la mort, avec l'arme ; une arme cassée puis réparée garde les siennes.
import { WEAPONS } from './config.js';
import { USURE } from './rogue.js';
import { RARETES } from './inventaire.js';

const SOLIDE = .5;                                   // part de coups en plus, par niveau
// prix[n] : prix du niveau n + 1 (par arme pour les dégâts). armes : celles qui l'acceptent.
// Dégâts : une valeur par arme, choisie pour qu'un zombie (70 points de vie) tombe toujours en un coup de moins ; un pourcentage
//   ne changeait souvent rien. La hache et le katana le tuent déjà d'un coup : rien à gagner.
const DEGATS = { couteau: 36, bat: 70, pied: 70, barre: 70, pistol: 36 };
export const AMELIORATIONS = {
  degats: { nom: 'Dégâts', prix: { couteau: [70], bat: [120], pied: [110], barre: [100], pistol: [90] }, armes: Object.keys(DEGATS) },
  solidite: { nom: 'Solidité', prix: [50, 100], pas: SOLIDE, armes: ['bat', 'pied', 'barre', 'hache', 'katana'] },
  recharge: { nom: 'Recharge rapide', prix: [60], pas: .35, armes: ['double', 'pistol'] },
  chargeur: { nom: 'Chargeur allongé', prix: [60, 120], pas: 6, armes: ['pistol'] },
};
export const ameliorations = id => Object.keys(AMELIORATIONS).filter(k => AMELIORATIONS[k].armes.includes(id));
export const prixDe = (id, k) => { const p = AMELIORATIONS[k].prix; return Array.isArray(p) ? p : p[id]; };

const memoire = new WeakMap();                       // plus → arme réglée (lue plusieurs fois par image)
export function reglee(w, st) {
  const p = st && st.plus; if (!p) return w;
  let r = memoire.get(p);
  if (!r || r.id !== w.id) {
    const n = k => p[k] || 0; r = { ...w, dmg: Math.round((n('degats') ? DEGATS[w.id] : w.dmg) * RARETES[n('rarete')].degats) };
    if (w.mag) { r.mag = w.mag + AMELIORATIONS.chargeur.pas * n('chargeur'); r.reload = w.reload * (1 - AMELIORATIONS.recharge.pas * n('recharge')); }
    memoire.set(p, r);
  }
  return r;
}
export const usureMax = (id, st) => Math.round((USURE[id] ?? 50) * (1 + SOLIDE * (st && st.plus && st.plus.solidite || 0)) * RARETES[st && st.plus && st.plus.rarete || 0].solidite);

// Monte une amélioration d'un niveau ; la solidité rend aussitôt les coups gagnés.
export function ameliorer(state, id, k) {
  const st = state.arsenal[id], avant = usureMax(id, st);
  st.plus = { ...st.plus, [k]: (st.plus && st.plus[k] || 0) + 1 };
  if (k === 'solidite' && st.usure !== undefined) st.usure += usureMax(id, st) - avant;
}
