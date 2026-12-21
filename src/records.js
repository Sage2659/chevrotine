// Meilleurs scores, un par carte. createRecords(stockage) → { lire(id), proposer(id, score) → vrai si le record est battu }.
// Le stockage n'est écrit que si le record est battu. Les records des versions précédentes (une clé par carte) sont repris au
// premier passage si leur valeur est plus haute ; les anciennes clés ne sont jamais modifiées ni effacées.
// Stockage absent ou bloqué : les records valent pour la session.
export const CARTES = ['city', 'arena'];
export const cleRecord = id => `bunkerRush3dBest_${id}`;
const ANCIENNES = { arena: 'bunkerRush3dRecord', city: 'bunkerRush3dRecord-city' };

export function createRecords(stockage) {
  // l'accès à localStorage peut lui-même lever une erreur
  const lireCle = cle => { try { const v = Number((stockage || globalThis.localStorage).getItem(cle)); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; } };
  const ecrire = (cle, v) => { try { (stockage || globalThis.localStorage).setItem(cle, String(v)); } catch { /* record de la session */ } };
  const valeurs = {};
  for (const id of CARTES) {
    const actuel = lireCle(cleRecord(id)), ancien = lireCle(ANCIENNES[id]);
    valeurs[id] = Math.max(actuel, ancien);
    if (ancien > actuel) ecrire(cleRecord(id), ancien);
  }
  return {
    lire: id => valeurs[id] || 0,
    proposer(id, score) {
      valeurs[id] = Math.max(valeurs[id] || 0, lireCle(cleRecord(id)));   // un autre onglet a pu faire mieux entre-temps
      if (!(score > valeurs[id])) return false;
      valeurs[id] = score; ecrire(cleRecord(id), score);
      return true;
    },
  };
}
