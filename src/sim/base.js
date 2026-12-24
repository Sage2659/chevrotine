// La base du mode roguelite (docs/game-design/chevrotine-roguelite.md, section 13) : une maison qu'on agrandit entre les parties. Pur :
// l'heure (ms) est toujours donnée par l'appelant ; refuge.js garde la base dans le navigateur, refugeEcran.js la montre.
//   base : { v, ouverte (après la première victoire), stock { matériau: n }, pieces { id: { n (niveau 0 à 3), t (ms du dernier calcul), pret (produit, fraction comprise) } },
//     reserve { cartouches, nourriture, bandage } (récolté, prêt à partir), survivants [{ nom, piece }], points, talents { id: true } }
//   nouvelleBase(), lireBase(objet) → base saine (tout ce qui est douteux est remis à zéro)
//   avancer(b, ms) : ce que les pièces ont produit depuis, jeu fermé compris ; production(b, id) → { n, max, reste (s avant la prochaine) } | null
//   cout(b, id) → { matériau: n } | null (niveau 3) ; refus(b, id, chien) → texte | '' ; batir, recolter, toutRecolter, affecter, apprendre
//   rapporter(b, { sac, quartier, victoire }) → { n, nouveau (survivant), ouverte } : arrivée à un abri, ou victoire
//   preparer(b) → ce que la partie emporte (retiré de la réserve) ; equiper(state, depart) : le donne au héros
//   matériaux en jeu : materiaux(map, conteneur) → [{ k: 'materiau', id, n }] ; ranger(p, id, n) → n pris (le sac à dos a SAC places)
import { graine } from './chantier.js';

export const MATERIAUX = { planches: 'planche', ferraille: 'ferraille', tissu: 'tissu', graines: 'graine', composants: 'composant' };
export const nomMateriau = (id, n) => (n > 1 && id !== 'ferraille' && id !== 'tissu' ? MATERIAUX[id] + 's' : MATERIAUX[id]);
const RARES = ['graines', 'composants'];             // sac plein : elles prennent toujours la place du plus courant
export const SAC = 12, GRAND_SAC = 18, NIVEAU_MAX = 3;
const MIN = 60e3;

// Pièces, de haut en bas et de gauche à droite. effets[n − 1] : ce que donne le niveau n. produit : { k, pas (ms pour un), max par niveau }.
export const PIECES = {
  radio: { nom: 'Poste de radio', role: 'Écouter la ville avant d’y aller', couts: [{ composants: 4, ferraille: 5 }, { composants: 9, ferraille: 8, planches: 4 }, { composants: 16, ferraille: 14, planches: 8 }],
    effets: ['Une montre dès le départ', 'La sortie de chaque quartier est repérée sur la carte', 'Chaque carte est connue dès l’arrivée'] },
  dortoir: { nom: 'Dortoir', role: 'Un lit, et un survivant croisé dans un abri vous rejoint', couts: [{ planches: 6, tissu: 5 }, { planches: 12, tissu: 10 }, { planches: 20, tissu: 18, ferraille: 6 }],
    effets: ['1 lit', '2 lits', '3 lits'] },
  infirmerie: { nom: 'Infirmerie', role: 'Prépare des bandages', couts: [{ tissu: 6, planches: 4 }, { tissu: 12, planches: 6, composants: 3 }, { tissu: 20, ferraille: 8, composants: 8 }],
    produit: { k: 'bandage', pas: 60 * MIN, max: [1, 2, 3] }, effets: ['1 bandage par heure, 1 au plus', '1 bandage par heure, 2 au plus', '1 bandage par heure, 3 au plus'] },
  potager: { nom: 'Potager', role: 'De quoi manger', couts: [{ graines: 3, planches: 5 }, { graines: 7, planches: 9, ferraille: 4 }, { graines: 12, planches: 14, composants: 6 }],
    produit: { k: 'nourriture', pas: 30 * MIN, max: [2, 3, 5] }, effets: ['1 ration par demi-heure, 2 au plus', '1 ration par demi-heure, 3 au plus', '1 ration par demi-heure, 5 au plus'] },
  armurerie: { nom: 'Armurerie', role: 'Une arme de plus au départ', couts: [{ ferraille: 8, planches: 4 }, { ferraille: 15, composants: 5 }, { ferraille: 26, composants: 12, planches: 8 }],
    effets: ['Une barre de fer', 'Et un pistolet, 12 balles', 'Et un fusil à pompe, 6 cartouches'] },
  entrainement: { nom: 'Salle d’entraînement', role: 'Des talents, gardés d’une partie à l’autre', couts: [{ tissu: 5, planches: 5 }, { tissu: 10, planches: 8, ferraille: 6 }, { tissu: 16, ferraille: 16, composants: 5 }],
    effets: ['Trois premiers talents', 'Trois talents de plus', 'Les deux derniers talents'] },
  atelier: { nom: 'Atelier', role: 'Recharge des cartouches', couts: [{ ferraille: 5, planches: 4 }, { ferraille: 11, planches: 8 }, { ferraille: 20, planches: 10, composants: 6 }],
    produit: { k: 'cartouches', pas: 15 * MIN, max: [4, 7, 10] }, effets: ['1 cartouche par quart d’heure, 4 au plus', '1 cartouche par quart d’heure, 7 au plus', '1 cartouche par quart d’heure, 10 au plus'] },
  chenil: { nom: 'Chenil', role: 'Dresser le berger allemand', chien: true, couts: [{ planches: 6, tissu: 3 }, { planches: 10, tissu: 6, ferraille: 6 }, { planches: 14, tissu: 12, ferraille: 12 }],
    effets: ['Il en finit deux fois plus vite avec les rampants', 'Il chasse moitié plus loin', 'Il s’en prend aussi aux zombies debout'] },
};
export const PRODUITS = { cartouches: { nom: 'cartouche', emporte: 10 }, bandage: { nom: 'bandage', emporte: 2 }, nourriture: { nom: 'ration', emporte: 3 } };   // emporte : au plus par départ
export const AIDE = 1.5;                             // un survivant au travail : la pièce va moitié plus vite
export const NOMS = ['Rosa', 'Walt', 'June', 'Marcus', 'Edie', 'Tom', 'Nadia', 'Hank'];
// niveau : celui de la salle d'entraînement ; prix en points (un par quartier traversé, deux de plus pour une victoire).
export const TALENTS = {
  pas: { nom: 'Pas feutrés', texte: 'Courir s’entend à 5 m au lieu de 8', niveau: 1, prix: 1 },
  flair: { nom: 'Œil du voleur', texte: 'Montre les voitures dont l’alarme est branchée', niveau: 1, prix: 1 },
  soigneur: { nom: 'Secouriste', texte: 'Chaque soin rend un quart de plus', niveau: 1, prix: 1 },
  poigne: { nom: 'Bonne poigne', texte: 'Les armes de mêlée s’usent un tiers moins vite', niveau: 2, prix: 2 },
  sac: { nom: 'Grand sac', texte: `${GRAND_SAC} places dans le sac à dos au lieu de ${SAC}`, niveau: 2, prix: 2 },
  ombre: { nom: 'Dans l’ombre', texte: 'Les zombies vous voient de moins loin', niveau: 2, prix: 2 },
  bourse: { nom: 'Bas de laine', texte: '60 $ en poche au départ', niveau: 3, prix: 3 },
  sursis: { nom: 'Second souffle', texte: 'Une fois par partie, un coup mortel vous laisse 30 de santé', niveau: 3, prix: 3 },
};
const GRACE_S = 1.5;                                 // second souffle : rien ne le touche pendant ce temps

// ---------- la base gardée ----------
const vide = noms => Object.fromEntries(Object.keys(noms).map(k => [k, 0]));
export function nouvelleBase() {
  return { v: 1, ouverte: false, stock: vide(MATERIAUX), pieces: Object.fromEntries(Object.keys(PIECES).map(id => [id, { n: 0, t: 0, pret: 0 }])), reserve: vide(PRODUITS), survivants: [], points: 0, talents: {} };
}
const entier = (v, max = 1e6) => (Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0);
export function lireBase(o) {
  const b = nouvelleBase(); if (!o || typeof o !== 'object') return b;
  b.ouverte = o.ouverte === true; b.points = entier(o.points);
  for (const k in b.stock) b.stock[k] = entier(o.stock && o.stock[k]);
  for (const k in b.reserve) b.reserve[k] = entier(o.reserve && o.reserve[k]);
  for (const id in b.pieces) { const p = o.pieces && o.pieces[id]; if (p) b.pieces[id] = { n: entier(p.n, NIVEAU_MAX), t: entier(p.t, Infinity), pret: Number.isFinite(p.pret) && p.pret > 0 ? p.pret : 0 }; }
  for (const k in TALENTS) if (o.talents && (o.talents[k] === true || k === 'flair' && o.talents.mains === true)) b.talents[k] = true;   // mains : ancien talent, remplacé
  if (Array.isArray(o.survivants)) for (const s of o.survivants.slice(0, b.pieces.dortoir.n)) if (s && NOMS.includes(s.nom)) b.survivants.push({ nom: s.nom, piece: PIECES[s.piece] && PIECES[s.piece].produit && !b.survivants.some(x => x.piece === s.piece) ? s.piece : null });
  return b;
}

// ---------- le temps qui passe ----------
const max = (b, id) => PIECES[id].produit.max[b.pieces[id].n - 1] || 0;
const pas = (b, id) => PIECES[id].produit.pas / (b.survivants.some(s => s.piece === id) ? AIDE : 1);
export function avancer(b, ms) {
  for (const id in PIECES) {
    const p = b.pieces[id]; if (!PIECES[id].produit || !p.n) continue;
    p.pret = Math.min(max(b, id), p.pret + Math.max(0, ms - p.t) / pas(b, id)); p.t = ms;   // horloge reculée : rien de perdu, rien de gagné
  }
}
export function production(b, id) {
  const p = b.pieces[id]; if (!PIECES[id].produit || !p.n) return null;
  const n = Math.floor(p.pret + 1e-9), m = max(b, id);
  return { n, max: m, part: n >= m ? 1 : p.pret - n, reste: n >= m ? 0 : (n + 1 - p.pret) * pas(b, id) / 1000 };
}
export function recolter(b, id) {
  const p = production(b, id); if (!p || !p.n) return 0;
  b.pieces[id].pret = Math.max(0, b.pieces[id].pret - p.n); b.reserve[PIECES[id].produit.k] += p.n;
  return p.n;
}
export const toutRecolter = b => Object.keys(PIECES).reduce((n, id) => n + recolter(b, id), 0);

// ---------- bâtir ----------
export const cout = (b, id) => PIECES[id].couts[b.pieces[id].n] || null;
export const manque = (b, id) => Object.entries(cout(b, id) || {}).filter(([k, n]) => b.stock[k] < n).map(([k, n]) => [k, n - b.stock[k]]);
export function refus(b, id, chien = false) {
  if (!cout(b, id)) return 'Au maximum';
  if (PIECES[id].chien && !chien) return 'Il faut un chien : il attend au port';
  const m = manque(b, id); return m.length ? 'Il manque ' + m.map(([k, n]) => `${n} ${nomMateriau(k, n)}`).join(', ') : '';
}
export function batir(b, id, ms, chien = false) {
  if (refus(b, id, chien)) return false;
  avancer(b, ms); for (const [k, n] of Object.entries(cout(b, id))) b.stock[k] -= n;
  b.pieces[id].n++; b.pieces[id].t = ms; return true;
}
// Met un survivant libre au travail dans la pièce (à défaut, celui d'une autre pièce), ou l'en retire. → son nom, ou null.
export function affecter(b, id, ms) {
  if (!PIECES[id].produit || !b.pieces[id].n) return null;
  avancer(b, ms);
  const la = b.survivants.find(s => s.piece === id); if (la) { la.piece = null; return la.nom; }
  const s = b.survivants.find(x => !x.piece) || b.survivants[0]; if (!s) return null;
  s.piece = id; return s.nom;
}
export const refusTalent = (b, k) => (b.talents[k] ? 'Acquis' : b.pieces.entrainement.n < TALENTS[k].niveau ? `Salle au niveau ${TALENTS[k].niveau}` : b.points < TALENTS[k].prix ? 'Pas assez de points' : '');
export function apprendre(b, k) { if (refusTalent(b, k)) return false; b.points -= TALENTS[k].prix; b.talents[k] = true; return true; }

// ---------- d'une partie à l'autre ----------
export function rapporter(b, { sac = {}, quartier = 1, victoire = false }) {
  let n = 0; for (const k in b.stock) { b.stock[k] += sac[k] || 0; n += sac[k] || 0; }
  b.points += victoire ? 3 : 1;
  const ouverte = victoire && !b.ouverte; if (victoire) b.ouverte = true;
  let nouveau = null;                                // au deuxième abri de la partie (ou à la fin), quelqu'un le suit s'il reste un lit
  if ((quartier === 2 || victoire) && b.survivants.length < b.pieces.dortoir.n) { nouveau = NOMS.find(x => !b.survivants.some(s => s.nom === x)); b.survivants.push({ nom: nouveau, piece: null }); }
  return { n, nouveau, ouverte };
}
export function preparer(b, chien = false) {
  const p = b.pieces, d = { cartouches: 0, bandage: 0, nourriture: 0, armurerie: 0, radio: 0, chenil: 0, talents: {} };
  if (!b.ouverte) return d;
  for (const k in PRODUITS) { d[k] = Math.min(PRODUITS[k].emporte, b.reserve[k]); b.reserve[k] -= d[k]; }
  return Object.assign(d, { armurerie: p.armurerie.n, radio: p.radio.n, chenil: chien ? p.chenil.n : 0, talents: { ...b.talents } });
}
// Au tout début de la partie : ce que la base donne au héros. Le reste (radio, chenil, talents) suit de carte en carte : state.rogue.base.
export function equiper(state, d, donner) {
  const p = state.player;
  if (d.armurerie > 0) donner(state, { k: 'arme', id: 'barre', n: 1 });
  if (d.armurerie > 1) donner(state, { k: 'arme', id: 'pistol', n: 12 });
  if (d.armurerie > 2) donner(state, { k: 'arme', id: 'shotgun', n: 6, echange: true, jeter: false });
  if (d.armurerie > 0) p.weapon = 'barre';
  for (const k of ['cartouches', 'bandage', 'nourriture']) if (d[k]) donner(state, { k, n: d[k] });
  if (d.talents.bourse) p.dollars += 60;
  suivre(state, { radio: d.radio, chenil: d.chenil, talents: d.talents, sursis: !!d.talents.sursis });
}
// À chaque carte : { radio, chenil, talents, sursis (encore disponible) }.
export function suivre(state, base) {
  const r = state.rogue; r.base = base; if (!base) return;
  state.player.sacMax = base.talents.sac ? GRAND_SAC : SAC;
  if (r.abri) return;
  if (base.radio > 0) r.montre = true;
  if (base.radio > 2) r.vus.fill(1);
  else if (base.radio > 1) { const o = state.map.issue ? state.map.sortie : state.map.objectif; if (o) reveler(state, o); }   // morceau : sa sortie, inscrite sur la carte (missions.js : sue)
}
function reveler(state, o) {
  const { map } = state, R = 4, c0 = Math.floor(o.x / map.tile), r0 = Math.floor(o.y / map.tile);
  for (let r = r0 - R; r <= r0 + R; r++) for (let c = c0 - R; c <= c0 + R; c++) if (c >= 0 && r >= 0 && c < map.cols && r < map.rows && Math.hypot(c - c0, r - r0) <= R) state.rogue.vus[r * map.cols + c] = 1;
}
export const talent = (state, k) => !!(state.rogue && state.rogue.base && state.rogue.base.talents[k]);
// Second souffle : le coup était mortel ; vrai s'il s'en relève.
export function sursis(state, p) {
  const b = state.rogue && state.rogue.base; if (!b || !b.sursis) return false;
  b.sursis = false; p.hp = 30; state.rogue.grace = state.time + GRACE_S;
  state.events.push({ type: 'sursis', x: p.x, y: p.y }); return true;
}

// ---------- les matériaux, dans les fouilles ----------
// [matériau, chance, au moins, au plus] ; tirés à part du reste du butin (la graine de la carte et la place du conteneur), pour ne pas changer les cartes.
const VETEMENTS = [['tissu', .5, 1, 1]], SOIN = [['tissu', .65, 1, 2]], ARMES = [['ferraille', .8, 1, 2], ['composants', .3, 1, 1]], VIVRES = [['graines', .9, 1, 2], ['planches', .4, 1, 2]];
const DONNE = {
  voiture: [['ferraille', .5, 1, 2], ['composants', .15, 1, 1]], police: ARMES, maison: [['tissu', .45, 1, 2], ['graines', .22, 1, 1], ['planches', .2, 1, 1]], appart: [['tissu', .4, 1, 2], ['graines', .25, 1, 1], ['composants', .12, 1, 1]],
  caisse: [['planches', .65, 1, 2]], palette: [['planches', .9, 1, 3]], garage: [['ferraille', 1, 2, 3], ['planches', .6, 1, 2]], cadavre: VETEMENTS, voisin: VETEMENTS, pillard: VETEMENTS,
  gunshop: ARMES, armurerie: ARMES, munitions: [['ferraille', .7, 1, 2]], drugstore: SOIN, pharmacie: SOIN, armoire: SOIN, chariot: SOIN, sherif: [['composants', 1, 1, 2]], epicerie: VIVRES, superette: VIVRES,
  rayon: [['tissu', .2, 1, 1], ['graines', .15, 1, 1], ['composants', .15, 1, 1], ['planches', .15, 1, 1]], benne: [['ferraille', .5, 1, 2], ['tissu', .3, 1, 1]], diner: [['graines', .5, 1, 1]], cafe: [['graines', .5, 1, 1]],
  laverie: [['tissu', 1, 2, 3]], quincaillerie: [['planches', 1, 2, 2], ['ferraille', 1, 2, 2], ['graines', .6, 1, 2]], station: [['ferraille', .7, 1, 2]], alcool: [['planches', .6, 1, 2]], centre: [['tissu', .7, 1, 2], ['graines', .5, 1, 2]],
  banque: [['composants', .6, 1, 2]], bureau: [['composants', .35, 1, 1], ['planches', .2, 1, 1]], casier: [['tissu', .4, 1, 1], ['ferraille', .2, 1, 1]], distributeur: [['composants', .4, 1, 1], ['ferraille', .4, 1, 1]],
  maritime: [['planches', .6, 1, 2], ['ferraille', .7, 1, 2], ['composants', .4, 1, 2]], entrepot: [['planches', 1, 2, 3], ['composants', .6, 1, 2], ['graines', .4, 1, 2]],
};
export function materiaux(map, c) {
  const liste = DONNE[c.sorte]; if (!liste) return [];
  const rng = graine(Math.imul((map.seed || 0) + 1, 7919) ^ Math.imul(Math.round(c.x), 31) ^ Math.round(c.y)), out = [];
  for (const [id, p, a, z] of liste) { const oui = rng() < p, n = a + Math.floor(rng() * (z - a + 1)); if (oui) out.push({ k: 'materiau', id, n }); }
  return out;
}
export const poids = sac => Object.values(sac || {}).reduce((s, n) => s + n, 0);
export function ranger(p, id, n) {
  const s = p.sac; let pris = 0;
  for (; pris < n; pris++) {
    if (poids(s) >= p.sacMax) {
      const k = ['planches', 'ferraille', 'tissu'].sort((a, b) => s[b] - s[a])[0];   // plein : on lâche ce qu'on a le plus, tant que le sac y gagne en variété
      if (!s[k] || !RARES.includes(id) && s[k] < s[id] + 2) break; s[k]--;
    }
    s[id]++;
  }
  return pris;
}
export const sacVide = () => vide(MATERIAUX);
