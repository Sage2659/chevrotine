// La tombe de la partie précédente, gardée dans le navigateur (sim/tombe.js). createTombeau(stockage) → { lire(), garder(tombe), oublier() }
import { lireTombe } from './sim/tombe.js';

export const CLE_TOMBE = 'chevrotineTombe';
export function createTombeau(stockage) {
  let ici = null; const s = () => stockage || globalThis.localStorage;   // stockage refusé : elle vaut pour la visite
  return {
    lire() { try { return lireTombe(JSON.parse(s().getItem(CLE_TOMBE) || 'null')) || ici; } catch { return ici; } },
    garder(t) { if (!t) return; ici = t; try { s().setItem(CLE_TOMBE, JSON.stringify(t)); } catch { /* stockage refusé */ } },
    oublier() { ici = null; try { s().removeItem(CLE_TOMBE); } catch { /* stockage refusé */ } },
  };
}
