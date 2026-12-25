// Ce que le héros gagne en se battant, le temps d'une partie (roguelite) : l'élan, l'expérience et les bonus. Pur, aléatoire par state.rng.
//   state.rogue.progres = { elan (0 à 1), elanT (s depuis le dernier mort), xp, niveau, attente (niveaux gagnés, bonus pas encore choisi), bonus { id: rang } }
//   state.rogue.prime = { options: [id] } : il a gagné un niveau, la partie attend son choix (primeEcran.js), jusqu'à choisirPrime(state, id).
//     Seulement si REGLES.choix ; sinon l'expérience et les niveaux montent sans rien arrêter ni rien donner.
//   Élan : chaque mort remplit la jauge ; tant qu'elle tient, il court et frappe plus vite et reprend son souffle plus vite ; elle retombe dès qu'il s'arrête de tuer.
//   Tout se perd à la mort ; de carte en carte, abri.js l'emporte (emporterProgres, reprendreProgres).
// Événements : niveau { x, y, n }, prime { id }, elanPlein { x, y }.

import { WEAPONS } from './config.js';

// parMort, parExecution : part de la jauge ; tient : s sans tuer avant qu'elle retombe ; chute : part perdue par seconde ensuite.
// vitesse, cadence, souffle : ce que donne la jauge pleine (part en plus).
export const ELAN = { parMort: .2, parExecution: .34, tient: 2.6, chute: .28, vitesse: .25, cadence: .3, souffle: .8 };
export const XP = { zombie: 10, runner: 12, spitter: 14, pillard: 20, brute: 60 }, XP_EXECUTION = 1.5;
export const xpPour = niveau => 80 + 40 * (niveau - 1);   // pour passer au niveau suivant : 8 zombies, puis 12, 16…
export const REGLES = { choix: false };              // choix d'un bonus à chaque niveau : en sommeil (2026-12-24), l'expérience s'accumule seulement
const CHOIX = 3, POSE_S = .55, GRACE_S = .7;         // POSE_S : le coup finit de porter avant que le choix s'ouvre ; GRACE_S : rien ne touche le héros juste après

// max : combien de fois on peut le prendre ; valeur : ce que donne un rang.
export const BONUS = {
  ricochet: { nom: 'Ricochet', icone: 'outil', max: 1, texte: 'L’arme lancée rebondit vers un second zombie' },
  botte: { nom: 'Bottes ferrées', icone: 'botte', max: 2, valeur: .35, texte: 'Coup de pied : projette plus loin, et le choc fait plus mal' },
  sang: { nom: 'Sang-froid', icone: 'crane', max: 2, valeur: 10, texte: 'Chaque exécution rend 10 de santé' },
  premiere: { nom: 'Première balle', icone: 'balles', max: 1, valeur: 1, texte: 'La première balle du chargeur fait double dégât' },
  poudre: { nom: 'Poudre noire', icone: 'munitions', max: 2, valeur: .2, texte: 'Armes à feu : 20 % de dégâts en plus' },
  bras: { nom: 'Bras solide', icone: 'lame', max: 2, valeur: .2, texte: 'Corps à corps : 20 % de dégâts en plus' },
  poumons: { nom: 'Grands poumons', icone: 'souffle', max: 2, valeur: .5, texte: 'Le souffle revient moitié plus vite' },
  cuir: { nom: 'Cuir épais', icone: 'bouclier', max: 2, valeur: .15, texte: 'Les coups reçus font 15 % de moins' },
  mains: { nom: 'Mains agiles', icone: 'chargeur', max: 2, valeur: .22, texte: 'Recharge plus rapide d’un cinquième' },
  fougue: { nom: 'Fougue', icone: 'eclair', max: 1, valeur: .5, texte: 'L’élan monte et tient moitié plus' },
  fouineur: { nom: 'Fouineur', icone: 'dollars', max: 2, valeur: .3, texte: '30 % de dollars et de munitions en plus dans les fouilles' },
  acier: { nom: 'Acier trempé', icone: 'serrure', max: 1, valeur: 1 / 3, texte: 'Les armes trouvées s’usent un tiers moins vite' },
  jambes: { nom: 'Bonnes jambes', icone: 'course', max: 2, valeur: .06, texte: 'Vous courez 6 % plus vite' },
};

export const nouveauProgres = () => ({ elan: 0, elanT: 0, xp: 0, niveau: 1, attente: 0, poseT: 0, bonus: {} });
const P = state => (state.rogue && state.rogue.progres) || null;
export const bonus = (state, id) => { const q = P(state); return (q && q.bonus[id]) || 0; };
export const force = (state, id) => bonus(state, id) * (BONUS[id].valeur || 0);   // somme des rangs
export const elan = state => { const q = P(state); return q ? q.elan : 0; };

// ---------- ce que ça change ----------
export const vitesseProgres = state => (1 + ELAN.vitesse * elan(state)) * (1 + force(state, 'jambes'));
export const cadenceProgres = state => 1 + ELAN.cadence * elan(state);
export const souffleProgres = state => (1 + ELAN.souffle * elan(state)) * (1 + force(state, 'poumons'));
export const encaisse = (state, dmg) => dmg * (1 - force(state, 'cuir'));
export const usureProgres = state => 1 - force(state, 'acier');
// Une arme déjà réglée (ameliorations.js), avec les bonus du héros ; la même tant que rien ne la change.
const renforcees = new WeakMap();
// Les fusils de ce mode : beaucoup de cartouches, peu de dégâts par plomb ; on tire sans compter (les autres modes gardent ceux de config.js).
export const FUSILS = { double: { dmg: 8, reload: .55, rate: .16, max: 200 }, shotgun: { dmg: 13, max: 200 }, autoshotgun: { dmg: 11 } };
const regles = new WeakMap();
function regler(w) {
  const f = FUSILS[w.id]; if (!f) return w; let q = regles.get(w);
  if (!q) { const o = WEAPONS[w.id]; regles.set(w, q = { ...w }); for (const k in f) q[k] = k === 'max' ? f[k] : f[k] * w[k] / o[k]; }   // ce que la rareté et l'atelier ont changé reste
  return q;
}
export function renforcer(state, w) {
  if (!P(state)) return w; w = regler(w);
  const d = force(state, w.type === 'melee' ? 'bras' : 'poudre'), r = w.reload ? force(state, 'mains') : 0; if (!d && !r) return w;
  let m = renforcees.get(w); if (!m) renforcees.set(w, m = new Map());
  const cle = d * 100 + r; let q = m.get(cle);
  if (!q) m.set(cle, q = { ...w, dmg: FUSILS[w.id] ? w.dmg * (1 + d) : Math.round(w.dmg * (1 + d)), ...(w.reload && { reload: w.reload * (1 - r) }) });
  return q;
}
// La première balle du chargeur (avant qu'elle parte).
export const coupDouble = (state, w, st) => w.mag > 1 && st.mag === w.mag && bonus(state, 'premiere') > 0;

// ---------- ce qui le fait monter ----------
export function compterMort(state, e) {
  const q = P(state), p = state.player; if (!q || e.cause === 'morsure') return;
  const plein = q.elan >= 1; q.elanT = 0; q.elan = Math.min(1, q.elan + (e.execution ? ELAN.parExecution : ELAN.parMort) * (1 + force(state, 'fougue')));
  if (!plein && q.elan >= 1) state.events.push({ type: 'elanPlein', x: p.x, y: p.y });
  if (e.execution && bonus(state, 'sang') && p.hp < 100) p.hp = Math.min(100, p.hp + force(state, 'sang'));
  q.xp += Math.round((XP[e.etype] ?? 10) * (e.execution ? XP_EXECUTION : 1));
  while (q.xp >= xpPour(q.niveau)) {
    q.xp -= xpPour(q.niveau); q.niveau++; if (REGLES.choix && disponibles(q).length) { q.attente++; q.poseT = POSE_S; }
    state.events.push({ type: 'niveau', x: p.x, y: p.y, n: q.niveau });
  }
}
const disponibles = q => Object.keys(BONUS).filter(id => (q.bonus[id] || 0) < BONUS[id].max);
export function updateProgres(state, dt) {
  const r = state.rogue, q = r.progres, p = state.player;
  q.elanT += dt; if (q.elan > 0 && q.elanT > ELAN.tient * (1 + force(state, 'fougue'))) q.elan = Math.max(0, q.elan - ELAN.chute * dt);
  if (!q.attente || (q.poseT -= dt) > 0 || p.exec || r.prime || r.choix || r.ouverture || r.boutique || r.passage || state.over) return;
  const l = disponibles(q); if (!l.length) { q.attente = 0; return; }
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(state.rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  r.prime = { options: l.slice(0, CHOIX) }; r.fouille = null;
}
export function choisirPrime(state, id) {
  const r = state.rogue, q = r.progres; if (!r.prime || !r.prime.options.includes(id)) return false;
  q.bonus[id] = (q.bonus[id] || 0) + 1; q.attente = Math.max(0, q.attente - 1); r.prime = null; r.grace = Math.max(r.grace, state.time + GRACE_S);
  state.events.push({ type: 'prime', id }); return true;
}

// ---------- d'une carte à l'autre ----------
export const emporterProgres = state => { const q = state.rogue.progres; return { ...q, bonus: { ...q.bonus } }; };
export function reprendreProgres(state, s) { if (s) state.rogue.progres = { ...nouveauProgres(), ...s, bonus: { ...s.bonus } }; }
