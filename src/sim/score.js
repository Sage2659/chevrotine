// Score, combo et déblocages d'armes (ancien:1311-1325, 1505-1507). Pur : tout passe par `state`.
import { WEAPON_LIST } from './config.js';

export const COMBO_WINDOW = 2.6;
export const comboMult = combo => Math.min(10, 1 + Math.floor(combo / 4));

// Ajoute des points multipliés par le combo. x/y absents : pas d'événement `score` (rien à afficher).
export function addScore(state, base, x, y) {
  const mult = comboMult(state.combo), pts = base * mult;
  state.score += pts;
  if (x !== undefined) state.events.push({ type: 'score', x, y, pts, mult });
  checkUnlocks(state);
}

export function checkUnlocks(state) {
  for (const j of state.joueurs || [{ arsenal: state.arsenal }]) for (const w of WEAPON_LIST) {   // à deux : pour chacun
    const a = j.arsenal[w.id];
    if (!a.unlocked && !a.horsJeu && state.score >= w.unlock) {
      a.unlocked = true; a.ammo = w.start; a.mag = w.mag || 0;
      state.events.push({ type: 'unlock', weapon: w.id });
    }
  }
}

// Une élimination prolonge le combo si la précédente date de moins de 2,6 s.
export function registerKill(state) {
  state.combo = state.time - state.comboT < COMBO_WINDOW ? state.combo + 1 : 1;
  state.comboT = state.time;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
}

export function updateCombo(state) {
  if (state.time - state.comboT > COMBO_WINDOW) state.combo = 0;
}
