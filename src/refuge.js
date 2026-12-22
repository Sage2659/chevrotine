// La base gardée dans le navigateur (règles : sim/base.js). Rien à voir avec le dessin : refugeEcran.js.
//   createRefuge({ stockage, horloge () → ms, chien () → bool }) → {
//     lire() → la base à jour (production comprise) ; faire(f) : relit, f(base, ms), enregistre, renvoie ce que f renvoie ;
//     ouverte(), chien(), et les gestes : batir(id), recolter(id | rien : tout), affecter(id), apprendre(k), ouvrir(plein), rapporter(quoi), preparer() }
// Relue avant chaque geste : deux onglets ne s'écrasent pas. Stockage absent ou bloqué : la base vaut pour la session.
import { affecter, apprendre, avancer, batir, lireBase, MATERIAUX, preparer, rapporter, recolter, toutRecolter } from './sim/base.js';

export const CLE_BASE = 'chevrotineBase';
export function createRefuge({ stockage, horloge = () => Date.now(), chien = () => false } = {}) {
  let memoire = null, bloque = false;             // memoire : la base de la session, si le navigateur refuse de la garder
  const cave = () => stockage || globalThis.localStorage;   // l'accès peut lui-même lever une erreur
  function lire() {
    let brut = bloque ? memoire : null;
    if (!bloque) try { brut = JSON.parse(cave().getItem(CLE_BASE)); } catch { brut = memoire; }
    const b = lireBase(brut); if (chien()) b.ouverte = true;   // il a déjà gagné avant que la base existe
    avancer(b, horloge()); return b;
  }
  function faire(f) {
    const b = lire(), r = f(b, horloge()); memoire = b;
    try { cave().setItem(CLE_BASE, JSON.stringify(b)); bloque = false; } catch { bloque = true; }
    return r;
  }
  return {
    lire, faire, chien, ouverte: () => lire().ouverte,
    batir: id => faire((b, t) => batir(b, id, t, chien())), recolter: id => faire(b => (id ? recolter(b, id) : toutRecolter(b))),
    affecter: id => faire((b, t) => affecter(b, id, t)), apprendre: k => faire(b => apprendre(b, k)),
    ouvrir: plein => faire(b => { b.ouverte = true; if (plein) { for (const k in MATERIAUX) b.stock[k] = Math.max(b.stock[k], 60); b.points = Math.max(b.points, 15); } }),
    rapporter: quoi => faire(b => rapporter(b, quoi)), preparer: () => faire(b => preparer(b, chien())),
  };
}
