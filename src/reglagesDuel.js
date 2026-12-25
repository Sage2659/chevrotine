// Ce que l'on choisit avant un duel (duelEcran.js), gardé d'une visite à l'autre : nombre d'éliminations, tenue de l'adversaire (ou du joueur 2), viseur de chacun.
//   createReglagesDuel(stockage) → { but(), look2() (null : d'après le joueur 1), viseur(n), changer({ but, look2, viseurs }) }
import { DUEL } from './sim/duel.js';
import { LOOK_DEFAUT, LOOK_OPTS } from './render/look.js';
import { reticuleValide } from './render/reticule.js';

export const CLE_DUEL = 'chevrotineDuel', BUTS = [3, 5, 10, 15, 20, 30];
const lookValide = l => (l && typeof l === 'object' ? Object.fromEntries(LOOK_OPTS.map(([k, , o]) => [k, o.some(v => v[0] === l[k]) ? l[k] : LOOK_DEFAUT[k]])) : null);
const valide = r => ({ but: BUTS.includes(r && r.but) ? r.but : DUEL.but, look2: lookValide(r && r.look2), viseurs: [0, 1].map(n => reticuleValide(r && Array.isArray(r.viseurs) ? r.viseurs[n] : null)) });
export function createReglagesDuel(stockage) {
  let r; try { r = valide(JSON.parse((stockage || globalThis.localStorage).getItem(CLE_DUEL))); } catch { r = valide(null); }
  return {
    but: () => r.but, look2: () => r.look2, viseur: n => r.viseurs[n],
    changer(v) { r = valide({ ...r, ...v }); try { (stockage || globalThis.localStorage).setItem(CLE_DUEL, JSON.stringify(r)); } catch { /* gardé pour la session */ } },
  };
}
