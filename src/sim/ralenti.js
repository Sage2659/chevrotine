// Ralenti sur la mort du dernier ennemi d'une vague. Pur : compté avec les dt reçus, jamais avec une horloge.
//   avancerRalenti(state, dt) → dt du monde, à appeler une fois au début du pas, avec le dt réel ;
//   lancerRalenti(state), arreterRalenti(state).
// state.ralentiT : s réelles écoulées depuis le début, −1 : aucun. state.echelleTemps : part du temps réel que le monde a vécue
// pendant le dernier pas (1 en temps normal) ; écrite ici seulement, au début du pas. Le pas où le dernier ennemi meurt est donc entier.
// Événement ralenti { debut } : vrai au départ, faux à la fin.
// Long ralenti pour souffler : jusqu'à LENT_S s réelles ; n'importe quel bouton (sauf la direction) l'arrête et lance la vague
// suivante (game.js : input.passer).
export const LENT = .12, LENT_S = 15, RETOUR_S = .3;
const TOTAL = LENT_S + RETOUR_S;

// Temps du monde écoulé t secondes réelles après le début : lent, puis une remontée douce. La différence de deux valeurs donne le
// même total quel que soit le découpage en images.
function monde(t) {
  if (t <= LENT_S) return t * LENT;
  const u = Math.min(1, (t - LENT_S) / RETOUR_S);
  return LENT_S * LENT + RETOUR_S * (LENT * u + (1 - LENT) * (u * u * u - u * u * u * u / 2)) + Math.max(0, t - TOTAL);
}

// mort : { x, y, z0, cause, sx, sy } (sx, sy : le héros) pour la caméra du dernier kill (render/killcam.js) ; null : aucune.
export function lancerRalenti(state, mort = null) {
  state.ralentiT = 0; state.events.push({ type: 'ralenti', debut: true, mort });
}
export function arreterRalenti(state) {
  state.echelleTemps = 1;
  if (state.ralentiT < 0) return;
  state.ralentiT = -1; state.events.push({ type: 'ralenti', debut: false });
}
export function avancerRalenti(state, dt) {
  if (state.ralentiT < 0) { state.echelleTemps = 1; return dt; }
  if (!(dt > 0)) return 0;
  const t = state.ralentiT + dt, passe = monde(t) - monde(state.ralentiT);
  if (t >= TOTAL - 1e-9) arreterRalenti(state); else state.ralentiT = t;
  state.echelleTemps = passe / dt;
  return passe;
}
