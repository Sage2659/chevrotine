// Mode roguelite : la partie sur une carte générée (suburbs.js). Pur, aléatoire par state.rng.
// docs/game-design/chevrotine-roguelite.md, sections 5 à 7.
//   state.rogue : { t (s depuis l'arrivée sur la carte, d'un morceau à l'autre), heure (6 à 24+), nuit (le temps est écoulé), essaim (la horde : { niveau, pasT, arrives } ; null avant),
//     rang (morceau de la carte, 1 à RANGS, morceaux.js ; 0 : carte entière), pris (morceaux déjà joués), choix (devant la sortie : { options } ; la partie attend, choixEcran.js),
//     abri (vrai entre deux quartiers, abri.js), quartier (1 à QUARTIERS), duree (s jouées avant cette carte), passage ('abri', la carte suivante (missions.js) ou { morceau } :
//     c'est fini ici, main.js ouvre la suite), cles (de quoi faire partir le pick-up), montre, victoire, proche (conteneur à portée), fouille { c, t }, vus (cases découvertes),
//     alarmes [{ x, y, n (rang de la voiture, -1 : aucune), t, pouls, metres, pas, moteur (le groupe électrogène), champ }] : bruits qui durent, sonnees (voitures dont l'alarme a servi),
//     courant (le groupe électrogène tourne), dedans (dans le magasin géant), noir (dedans et sans courant : la lampe y sert comme la nuit),
//     siege, barricades, pousse, chien (port : siege.js), progres, prime (élan, expérience, bonus : progres.js), special, speciaux, decor (speciaux.js), tombe (tombe.js), directeur (directeur.js : quand arrivent les meutes),
//     zone (rang dans map.zones, zones.js), traque (zones.js), glaciere, trouvee (la glacière, porter.js : cles suit ce qu'il porte),
//     qui (numéro du héros qui a ouvert le commerce ou le casier ; coop.js),
//     boutique ('etabli' ou 'marchand' : le commerce ouvert, il ne bouge plus), rayon et armeDuJour (boutiques.js), evN (événements déjà entendus) }
//   state.conteneurs : copie de map.conteneurs, avec fouille (déjà fouillé)
//     base (ce que la base apporte à cette partie, base.js : radio, chenil, talents, sursis ; null : rien), grace (state.time jusqu'où rien ne le touche)
//   joueur : sac { matériau: n }, sacMax (places) ; soins { nourriture, pansement, bandage, trousse }, dollars, accroupi, lampe, marche, soin { k, t, duree }, execT
// Événements : horde { niveau } (le temps est écoulé, puis à chaque niveau), nuit, escalade { x, y, dx, dy } (un zombie passe la clôture), sortie, fouille { x, y, duree }, fouilleFin, alarme { x, y }, message { texte },
//   objectif (de quoi partir), courant { x, y }, victoire ; et 'pickup' { x, y, textes } pour le butin (textes flottants, comme les caisses).
import { WEAPONS, WEAPON_LIST } from './config.js';
import { creerEnnemi, spawnPoint, surEcran, MAX_VIVANTS } from './game.js';
import { GRENADES_MAX } from './grenades.js';
import { intriguer, PAR_METRE } from './furtif.js';
import { armer, initPillards, updatePillards } from './pillards.js';
import { memeNiveau } from './couvert.js';
import { chacun } from './coop.js';
import { isSolid } from './arena.js';
import { computeField } from './field.js';
import { CARRELAGE, RIDEAU } from './chantier.js';
import { carteDe, missionDe } from './missions.js';
import { RANGS, aChoisir } from './morceaux.js';
import { BOUTIQUES, HEURE_ABRI, QUARTIERS, invite, servir } from './abri.js';
import { auSeuil, casserAvec, enjamber, fermerPorte, initCasse, ouvrirPorte, SEUIL } from './casse.js';
import { chezQui, cloitre, sansLumiere } from './interieurs.js';
import { updateFlammes } from './flammes.js';
import { DEFS, allureElement, donnerElement, entendreElements, initElements, masque, refusElement, updateElements, utiliserElement } from './elements.js';
import { reglee, usureMax } from './ameliorations.js';
import { PLANCHER, dansLaRue, memeZone, zoneEn } from './zones.js';
import { grimper } from './marches.js';
import { coucher, endormir, planter, SOMMEIL } from './dormeurs.js';
import { renfortType } from './especes.js';
import { LENTEUR, PORTES, prendre, poser } from './porter.js';
import { materiaux, nomMateriau, ranger, sacVide, SAC, talent } from './base.js';
import { CADENAS, capacite, ouvrir, portee, prendre as prendreArme, reserve, trouver } from './inventaire.js';
import { demarrer, initSiege, inviteSiege, pousser, soignerChien, souffler, updateSiege } from './siege.js';
import { compterMort, force, nouveauProgres, updateProgres, vitesseProgres } from './progres.js';
import { TEMPS_MAUDIT, abondance, installer, proposer } from './speciaux.js';
import { diriger, enCalme, initDirecteur, ressentir } from './directeur.js';
import { reprendreTombe } from './tombe.js';
import { allureGlissade, commencerGlissade } from './glisse.js';
import { bilan, compterStyle, initNettoyage, updateNettoyage } from './nettoyage.js';

export const AUBE = 6, NUIT = 21;                    // heures
export const AVANT_NUIT_S = 390;                     // 6 min 30 pour une carte, de l'aube à la nuit ; ensuite, l'essaim
// L'essaim : une déferlante toutes les NIVEAU_S, annoncée, chacune plus grosse que la précédente et venue de plus de côtés à la fois ; entre deux, il en
// arrive encore au compte-gouttes. Jusqu'au départ. debut, plus : zombies de la première, puis en plus à chaque fois ; quartier : part en plus par
// quartier déjà traversé ; annonce : s entre l'alerte et les premiers ; deferle : s pour qu'elle soit là ; goutte : s entre deux zombies ensuite ;
// vivants, vivantsPlus, plafond : debout en même temps, à la première, par déferlante, au plus ; geants : la première menée par un géant.
export const NIVEAU_S = 25, ESSAIM = { debut: 16, plus: 12, quartier: .12, annonce: 1.4, deferle: 9, goutte: 1.5, vivants: 46, vivantsPlus: 14, plafond: 110, geants: 3, vitesse: .05, sante: .07 };
export const tailleDeferlante = (niveau, quartier = 1) => Math.round((ESSAIM.debut + ESSAIM.plus * (niveau - 1)) * (1 + ESSAIM.quartier * (quartier - 1)));
export const cotesDeferlante = niveau => Math.min(4, 1 + Math.floor(niveau / 2));   // 1, 2, 2, 3, 3, 4…
// Le rythme : l'allure de tous, à laquelle l'élan du héros s'ajoute (progres.js : à fond, + 25 %) ; les simples zombies tombent plus vite que dans les autres modes.
export const RYTHME = { heros: .92, zombie: 1, sante: .75, geant: .4 };
export const CARTOUCHES_DEPART = 80;
// Bruits (m) : allures, armes (par coup ou tir), explosion. Un tir n'attire que ceux qui sont dans ce rayon.
export const BRUIT_ALLURE = { accroupi: 0, marche: 2, course: 5 };
export const BRUIT_ARME = { couteau: 1, bat: 4, pied: 4, barre: 4, hache: 4, katana: 2, pistol: 11, dual: 11, double: 16, shotgun: 16, autoshotgun: 16 };
export const BRUIT_EXPLOSION = 24, ALARME_M = 28, ALARME_S = 15;
// Voiture à alarme (strip mall) : elle sonne à coup sûr si on la fouille debout, une fois sur quatre accroupi, et si une balle,
// un coup ou une explosion la touche.
export const ALARME_DOUCE = .25, ALARME_SOUFFLE = 200;
export const MOTEUR_M = 16, MOTEUR_S = 30, MOTEUR_DEPART = 22;   // groupe électrogène : portée et durée du ronflement, démarrage
// Vitesse du héros (part de PLAYER_SPEED) : accroupi, en marchant, en se soignant.
export const VITESSE = { accroupi: .45, marche: .55, soin: .4 };
export const PORTEE_FOUILLE = 56, PORTEE_VOITURE = 74;   // unités, du héros au point du conteneur
const GLACIERE_PRES = 120;                           // 5 m (écrit en clair : furtif.js peut se charger après) ; posée à côté du pick-up, elle compte comme portée
// Soins : gain de santé et durée de la pose (s).
export const SOINS = { pansement: { gain: 20, duree: 0, nom: 'pansement' }, nourriture: { gain: 15, duree: .6, nom: 'nourriture' }, bandage: { gain: 40, duree: 1.2, nom: 'bandage' }, trousse: { gain: 80, duree: 2.2, nom: 'trousse de soins' } };
// Usure des armes contondantes trouvées : coups qui portent avant qu'elles cassent.
export const USURE = { bat: 45, pied: 60, barre: 55, hache: 40, katana: 80 };
export const DECOUVERTE = { jour: 11, nuit: 6, lampe: 9, toit: 1.6 };   // cases : rayon de ce que le héros découvre

export function initRogue(state) {
  const { map } = state, p = state.player;
  state.rogue = {
    t: 0, heure: AUBE, nuit: false, essaim: null, rang: map.morceau ? map.morceau.rang : 0, pris: map.morceau ? [map.morceau.id] : [], choix: null,
    cles: !!map.issue, montre: false, victoire: false, proche: null, fouille: null, alarmes: [], sonnees: new Set(), courant: false, dedans: false, noir: false, etaitNoir: false, lampeAuto: false, interAvant: false, soinAvant: false,
    vus: new Uint8Array(map.cols * map.rows), vusT: 0, evN: 0, bruitT: 0,
    abri: !!map.abri, quartier: 1, duree: 0, passage: null, boutique: null, ouverture: null, rayon: null, armeDuJour: null, zone: 0, traque: null, passeA: 0, glaciere: null, trouvee: false,
    siege: null, barricades: [], pousse: null, appuiT: 0, chien: false, base: null, grace: 0, rapporte: null,
    progres: nouveauProgres(), prime: null, special: null, speciaux: [], decor: null, tombe: null, directeur: null,
  };
  state.conteneurs = map.conteneurs.map(c => ({ ...c, fouille: false }));
  initCasse(state); state.flammes = []; state.flaques = [];
  state.rogue.glaciere = state.conteneurs.find(c => c.sorte === 'glaciere') || null;
  if (map.rideau) { const g = state.conteneurs.find(c => c.sorte === 'generateur'); if (g && !g.hors) for (const k of map.rideau) map.grid[k] = RIDEAU; }   // le groupe est dans un autre morceau : la réserve est ouverte
  if (map.issue && map.issue.pickup) { const q = map.issue.pickup; state.conteneurs.push({ id: state.conteneurs.length, x: q.x, y: q.y, sorte: 'pickup', nom: 'le pick-up blindé', duree: 0, bruit: 0, alarme: 0, butin: [], blinde: true, fouille: false }); }
  state.chien = null;                                // roguelite : il se trouve au port, puis nous suit (restart.js)
  state.inBreak = true; state.breakT = Infinity;
  state.events.length = 0;
  state.events.push({ type: 'start' });
  if (map.abri) Object.assign(state.rogue, { heure: HEURE_ABRI, cles: true, vus: state.rogue.vus.fill(1) });
  Object.assign(p, { soins: { nourriture: 0, pansement: 1, bandage: 0, trousse: 0 }, dollars: 0, accroupi: false, lampe: false, marche: false, soin: null, execT: 0, toit: 0, leveT: 0, porte: null, piedT: -1, piedCd: 0, crosseT: -1, crosseCd: 0, jetCd: 0, sac: sacVide(), sacMax: SAC });
  // armes : le double canon en main, de quoi tirer longtemps, et le couteau ; rien ne se gagne au score
  for (const w of WEAPON_LIST) { const a = state.arsenal[w.id]; a.unlocked = false; a.ammo = 0; a.mag = 0; a.horsJeu = true; }
  const c = state.arsenal.couteau; c.unlocked = true; c.ammo = Infinity; c.horsJeu = false;
  const d = state.arsenal.double; d.unlocked = true; d.ammo = CARTOUCHES_DEPART; d.mag = 2; d.horsJeu = false;
  p.weapon = 'double'; p.glisse = null; p.glisseCd = 0;
  p.grenades = 0;
  if (map.ferry) initSiege(state);
  if (map.camp) initPillards(state);
  const morts = [];
  for (const z of map.zombies) { const e = creerEnnemi(state, z.type, z.x, z.y); e.etat = 'calme'; e.ang = z.ang; vif(e); if (z.fige) e.fige = true; if (z.type === 'pillard') armer(state, e, z); else if (z.dort || z.gisant || z.mort) { endormir(state, e, !!z.gisant); if (z.mort) morts.push(e); } }
  coucher(state); planter(state, morts); initElements(state); installer(state); initNettoyage(state); initDirecteur(state);
  decouvrir(state);
}

// Au rythme de ce mode : moins coriace, et plus rapide avec les niveaux de la horde. Géants et pillards gardent leur santé.
export function vif(e, niveau = 0) {
  if (e.type === 'pillard') return e;
  e.speed *= RYTHME.zombie * (1 + ESSAIM.vitesse * niveau); e.hp = e.max = e.max * (e.type === 'brute' ? RYTHME.geant : RYTHME.sante);
  e.hp = e.max = e.max * (1 + ESSAIM.sante * niveau); return e;
}

// ---------- bruit ----------
// Un bruit de rayon `metres` en (x, y) : les zombies qui l'entendent viennent voir, les autres n'en savent rien.
// champ : chemins vers (x, y), quand ce n'est pas le héros qui fait ce bruit.
export function bruit(state, x, y, metres, champ = null) {
  const r = state.rogue; if (!r || r.abri || !(metres > 0)) return;
  const R = metres * PAR_METRE;
  for (const e of state.enemies) if (Math.hypot(e.x - x, e.y - y) < (e.gisant && e.etat === 'dort' ? 0 : e.etat === 'dort' ? R * SOMMEIL.oreille : R) && memeZone(state.map, e, { x, y })) intriguer(state, e, x, y, champ);
  const d = dansLaRue(state.map, x, y); if (d) bruit(state, d[0], d[1], metres * PLANCHER, computeField(state.map, Math.floor(d[0] / state.map.tile), Math.floor(d[1] / state.map.tile), { max: Math.ceil(metres * PLANCHER / 2) + 4 }));   // de l’étage ou de la cave, on l’entend aussi dehors
}

// Un bruit qui dure à sa place : alarme de voiture (n : son rang, elle ne sonne qu'une fois) ou groupe électrogène.
export function sonner(state, x, y, n = -1, plus = {}) {
  const r = state.rogue, { map } = state, T = map.tile;
  if (n >= 0) { if (r.sonnees.has(n) || (state.cars[n] && state.cars[n].wreck)) return; r.sonnees.add(n); }
  r.alarmes.push({ x, y, n, t: ALARME_S, pouls: 0, metres: ALARME_M, pas: 2, moteur: false, champ: computeField(map, Math.floor(x / T), Math.floor(y / T), { max: map.fieldMax }), ...plus });
  if (!plus.moteur) state.events.push({ type: 'alarme', x, y, cri: plus.cri });
}
const antivol = (state, n) => !!(state.map.cars && state.map.cars[n] && state.map.cars[n].antivol);

// Les événements de ce pas qui font du bruit : tirs, coups, explosions, morts.
export function entendre(state) {
  const r = state.rogue, ev = state.events;
  if (ev.length < r.evN || r.evN && ev[r.evN - 1] !== r.evVu) r.evN = 0;   // vidés par le rendu, même si autant d'autres sont arrivés depuis
  for (let i = r.evN; i < ev.length; i++) {
    const e = ev[i]; casserAvec(state, e); entendreElements(state, e); ressentir(state, e);
    if (e.type === 'shot' || e.type === 'swing') bruit(state, e.x, e.y, BRUIT_ARME[e.weapon] ?? 6);
    else if (e.type === 'bris') bruit(state, e.x, e.y, e.metres);
    else if (e.type === 'porteCoup') bruit(state, e.x, e.y, 7);
    else if (e.type === 'coupPied') bruit(state, e.x, e.y, e.hits ? 5 : 2);
    else if (e.type === 'jetMur' || e.type === 'jetTouche') bruit(state, e.x, e.y, e.weapon !== 'couteau' ? 5 : e.type === 'jetMur' ? 3 : 1);
    else if (e.type === 'tirPillard') bruit(state, e.x, e.y, BRUIT_ARME[e.weapon]);   // leurs tirs attirent aussi
    else if (e.type === 'explosion') {
      bruit(state, e.x, e.y, BRUIT_EXPLOSION); if (r.barricades.length) souffler(state, e.x, e.y, e.radius);
      state.cars.forEach((v, n) => { if (antivol(state, n) && Math.hypot(v.x - e.x, v.y - e.y) < ALARME_SOUFFLE) sonner(state, v.x, v.y, n); });
    } else if (e.type === 'carHit' && antivol(state, e.n)) sonner(state, state.cars[e.n].x, state.cars[e.n].y, e.n);
    else if (e.type === 'percute') { bruit(state, e.x, e.y, e.quoi === 'mur' ? 7 : 4); if (e.quoi === 'mur' && r.style) r.style.mur = e.id; }
    else if (e.type === 'glisse') bruit(state, e.x, e.y, 4); if (e.type === 'jetTouche' && r.style) r.style.jet = e.id;
    else if (e.type === 'death') { if (e.execution) r.executions = (r.executions || 0) + 1; compterMort(state, e); compterStyle(state, e); reprendreTombe(state, e); }
  }
  r.evN = ev.length; r.evVu = ev[r.evN - 1];
}

// ---------- horloge, essaim ----------
// Heure après t secondes sur la carte. La nuit tombe quand le temps est écoulé.
export function heureDe(t) { return AUBE + t * (NUIT - AUBE) / AVANT_NUIT_S; }
export const resteS = state => Math.max(0, AVANT_NUIT_S - state.rogue.t) / (state.rogue.special === 'maudit' ? TEMPS_MAUDIT : 1);   // s avant l'essaim, au rythme de ce quartier
export function texteHeure(h) { const m = Math.floor(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

// Où arrive un zombie de l'essaim : par-dessus la clôture du morceau, hors de l'écran si possible, jamais contre le héros ; dans un étage, par
// l'escalier ; sur une carte entière, hors de l'écran (game.js).
const LOIN_ACCES = 9, PRES_ACCES = 6;                // cases du héros : préféré, au moins
const PART_CAMP = .6;                                // part de la horde qui va d'abord au camp des pillards
function pointCloture(state, cote = null) {          // cote : le point de la clôture que cette partie de la déferlante enfonce, tous ensemble
  const { map, player: p, rng, field } = state, L = map.acces, T = map.tile; if (!L || !L.length || (map.zones && zoneEn(map, p.x, p.y))) return null;
  let mieux = null, note = -1e9;
  for (let i = 0; i < 24; i++) {
    const a = L[Math.floor(rng() * L.length)], d = Math.min(...state.joueurs.map(q => Math.hypot(a[0] - q.x, a[1] - q.y))) / T; if (d < PRES_ACCES || !(field[Math.floor(a[1] / T) * map.cols + Math.floor(a[0] / T)] < Infinity)) continue;
    const n = (surEcran(state, a[0], a[1]) ? 0 : 20) + (cote ? -1.6 * Math.hypot(a[0] - cote[0], a[1] - cote[1]) / T : Math.min(d, LOIN_ACCES)) + rng() * 6; if (n > note) { note = n; mieux = a; }
  }
  return mieux;
}
// Les côtés d'où vient une déferlante : n points de la clôture, les plus écartés possible vus du héros.
function choisirCotes(state, n) {
  const { player: p } = state, l = [];
  for (let k = 0; k < n; k++) {
    let mieux = null, note = -1;
    for (let i = 0; i < 6; i++) {
      const a = pointCloture(state); if (!a) return l; const cap = Math.atan2(a[1] - p.y, a[0] - p.x);
      const ecart = l.reduce((m, b) => Math.min(m, Math.abs(Math.atan2(Math.sin(cap - b[2]), Math.cos(cap - b[2])))), 9); if (ecart > note) { note = ecart; mieux = [a[0], a[1], cap]; }
    }
    if (k && note < .6) break; l.push(mieux);          // le morceau est petit : pas deux fois le même côté
  }
  return l;
}
export const vivantsMax = niveau => Math.min(ESSAIM.plafond, ESSAIM.vivants + ESSAIM.vivantsPlus * (niveau - 1));
function arriver(state, cote = null, meneur = false) {
  const r = state.rogue, max = vivantsMax(r.essaim.niveau);
  let actifs = 0; for (const e of state.enemies) if (e.etat !== 'dort' && e.etat !== 'calme') actifs++;   // ceux qui dorment ou errent au loin ne comptent pas
  if (actifs >= max || state.enemies.length >= max + MAX_VIVANTS) return null;
  const a = pointCloture(state, cote), pt = a || spawnPoint(state); if (!pt) return null;
  const e = vif(creerEnnemi(state, meneur ? 'brute' : renfortType(state.rng, state.map.id, r.essaim.niveau), pt[0], pt[1]), r.essaim.niveau - 1);
  e.etat = 'alerte'; e.horde = true; r.essaim.arrives++; if (r.pillards) e.camp = state.rng() < PART_CAMP;
  if (a) { e.stagger = .4; e.lent = .3; e.ang = Math.atan2(-a[3], -a[2]); state.events.push({ type: 'escalade', x: a[0] + a[2] * state.map.tile / 2, y: a[1] + a[3] * state.map.tile / 2, dx: a[2], dy: a[3] }); }
  return e;
}
// Le temps de la carte est écoulé : tous ceux qui sont debout savent où il est, et il en arrive sans arrêt.
function updateEssaim(state, dt) {
  const r = state.rogue, niveau = 1 + Math.floor((r.t - AVANT_NUIT_S) / NIVEAU_S); let E = r.essaim;
  // Une déferlante de plus. Ce qui restait de la précédente s'y ajoute, dans la limite de sa taille.
  const deferler = () => {
    const n = tailleDeferlante(niveau, r.quartier), cotes = choisirCotes(state, cotesDeferlante(niveau));
    Object.assign(E, { niveau, reste: n + Math.min(n, E.reste), taille: n, cotes, pasT: ESSAIM.annonce, meneurs: niveau < ESSAIM.geants ? 0 : 1 + Math.floor((niveau - ESSAIM.geants) / 3) });
    state.events.push({ type: 'horde', niveau, n, cotes: cotes.map(c => [c[0], c[1]]) });
  };
  if (!E) {
    E = r.essaim = { niveau: 0, pasT: 0, arrives: 0, reste: 0, cotes: [] }; deferler();
    if (r.pillards) { const { ralliement: q, tile: T } = state.map; r.pillards.champ = computeField(state.map, Math.floor(q.x / T), Math.floor(q.y / T)); }   // la rue du camp
    for (const e of state.enemies) if (e.etat !== 'dort' && e.type !== 'pillard') { e.etat = 'alerte'; e.horde = true; }
  } else if (niveau > E.niveau) deferler();
  if ((E.pasT -= dt) > 0) return;
  if (E.reste <= 0 && enCalme(state)) { E.pasT = 1; return; }   // entre deux déferlantes, le directeur le laisse souffler
  if (E.reste <= 0) { E.pasT = ESSAIM.goutte * (.7 + state.rng() * .6); arriver(state); return; }
  E.pasT = .3;                                       // par paquets, chacun d'un seul côté : une masse, pas une file
  const cote = E.cotes.length ? E.cotes[Math.floor(state.rng() * E.cotes.length)] : null;
  for (let i = Math.max(1, Math.round(E.taille * E.pasT / ESSAIM.deferle + state.rng() - .5)); i > 0 && E.reste > 0; i--) { if (!arriver(state, cote, E.meneurs > 0)) break; E.reste--; if (E.meneurs > 0) E.meneurs--; }
}

export function updateRogue(state, dt) {
  updateFlammes(state, dt);
  const r = state.rogue, p = state.player;
  updateProgres(state, dt); updateNettoyage(state, dt, intriguer);
  r.t += dt; if (r.abri) return;                     // à l'abri : ni horloge, ni bruit, ni zombies
  if (r.special === 'maudit') r.t += dt * (TEMPS_MAUDIT - 1);
  r.heure = heureDe(r.t);
  if (!r.nuit && r.heure >= NUIT) { r.nuit = true; for (const q of state.joueurs) q.lampe = true; state.events.push({ type: 'nuit' }); }   // sa lampe s'allume toute seule
  updateSiege(state, dt); if (r.pillards) updatePillards(state, dt);
  if (r.nuit) updateEssaim(state, dt); diriger(state, dt);
  // alarmes et groupe électrogène ; une voiture détruite se tait
  if (r.alarmes.length) {
    for (const a of r.alarmes) {
      a.t -= dt; if (a.n >= 0 && state.cars[a.n].wreck) a.t = 0;
      if (a.t > 0 && (a.pouls -= dt) <= 0) { a.pouls = a.pas; bruit(state, a.x, a.y, a.metres, a.champ); }
    }
    r.alarmes = r.alarmes.filter(a => a.t > 0);
  }
  chacun(state, () => situer(state));
  if (state.map.zones) { const tient = r.essaim && state.map.zones[r.zone].maison;   // l'essaim monte tant qu’il y est
    if (r.traque && r.traque.t <= dt && !tient) r.traque = null; for (const k in r.pistes) { const q = r.pistes[k]; if ((q.t -= dt) <= 0) { if (tient) q.t = 1; else delete r.pistes[k]; } } }
  if (r.talkieT > 0) r.talkieT -= dt; updateElements(state, dt);
  r.vusT -= dt; if (r.vusT <= 0) { r.vusT = .2; chacun(state, () => decouvrir(state)); }
}
// Où est le héros en cours : l'étage, le noir, sa lampe.
function situer(state) {
  const r = state.rogue, p = state.player;
  if (state.map.magasin) {                           // dans le magasin géant ?
    const [c0, r0, c1, r1] = state.map.magasin, c = p.x / state.map.tile, l = p.y / state.map.tile;
    r.dedans = c > c0 && c < c1 && l > r0 && l < r1; r.noir = r.dedans && !r.courant;
  }
  if (state.map.zones) { r.zone = zoneEn(state.map, p.x, p.y); if (!state.map.magasin) r.noir = state.map.zones[r.zone].noir; else if (state.map.zones[r.zone].noir) r.noir = true; }   // étage, morgue, métro : jamais de jour
  // un bâtiment sans courant : sa lampe s'allume en entrant et s'éteint en sortant ; ce qu'il règle lui-même est gardé. À la cave et dans le métro, à lui de voir : elle réveille les dormeurs
  const coupe = !p.toit && sansLumiere(chezQui(state.map, p.x, p.y)); if (coupe) r.noir = true;
  if (coupe !== r.etaitNoir) { r.etaitNoir = coupe; if (coupe && !p.lampe) { p.lampe = r.lampeAuto = true; state.events.push({ type: 'lampe', allumee: true }); } else if (!coupe && r.lampeAuto) { r.lampeAuto = false; if (!r.nuit) { p.lampe = false; state.events.push({ type: 'lampe', allumee: false }); } } }
}

// ---------- la sortie du morceau ----------
// Il passe le bord par l'ouverture : il choisit la suite. Au dernier morceau, c'est le pick-up blindé qui l'emmène (finirFouille).
const SEUIL_SORTIE = 34;                             // unités du bord
function aLaSortie(state) {
  const q = state.map.issue, p = state.player; if (!q || q.pickup || p.toit) return false;
  const dx = p.x - q.x, dy = p.y - q.y, [ux, uy] = q.dir, T = state.map.tile;
  return Math.abs(dx * ux + dy * uy) < SEUIL_SORTIE && Math.abs(dx * uy + dy * ux) < Math.max(1, q.larg / 2) * T;
}
// Sa note, une fois par morceau : quelques dollars de plus.
function noter(state) {
  const r = state.rogue; if (r.bilan || !r.zones || r.abri) return; r.bilan = bilan(state); if (r.bilan.prime) state.player.dollars += r.bilan.prime; state.events.push({ type: 'bilan', ...r.bilan });
}
export function choisir(state, id) {
  const r = state.rogue; if (!r.choix || !r.choix.options.some(m => m.id === id)) return false;
  const { special = null } = r.choix.options.find(m => m.id === id); r.choix = null; r.passage = { morceau: id, special }; state.events.push({ type: 'depart' }); return true;
}

// ---------- le héros : allure, fouille, soins ----------
// Avant le déplacement : accroupi, lampe, marche ; renvoie le facteur de vitesse.
export function allureRogue(state, input, dt) {
  const r = state.rogue, p = state.player;
  if (input.accroupi && !commencerGlissade(state, input)) p.accroupi = !p.accroupi;   // en courant, il se jette au sol (glisse.js)
  if (input.lampe) { p.lampe = !p.lampe; r.lampeAuto = false; state.events.push({ type: 'lampe', allumee: p.lampe }); }
  p.marche = !!input.marche && !p.glisse;
  if (r.passage || r.choix || r.boutique || r.ouverture) p.glisse = null; const g = allureGlissade(state, dt);
  if (p.exec || r.passage || r.choix || r.boutique || r.ouverture || r.pousse) { r.fouille = null; return 0; }
  let k = g || (p.accroupi ? VITESSE.accroupi : p.marche ? VITESSE.marche : 1);
  if (p.soin) k = Math.min(k, VITESSE.soin);
  if (p.porte) k *= LENTEUR;
  if (auSeuil(state, p)) k *= SEUIL;
  if (r.fouille || p.grimpe) k = 0;
  return k * RYTHME.heros * vitesseProgres(state) * allureElement(state, dt);
}

// Après le déplacement : bruit de pas, conteneur à portée, fouille, soins.
export function actionsRogue(state, input, dt) {
  const r = state.rogue, p = state.player;
  if (r.passage || r.choix || r.boutique || r.ouverture) return;
  if (r.siege) { pousser(state, input, dt); if (r.pousse) { r.proche = null; return; } }
  if (aLaSortie(state)) { noter(state); r.choix = { options: proposer(state, aChoisir(state.map, r.pris, state.rng, r.rang + 1)) }; r.fouille = null; state.events.push({ type: 'sortie', x: p.x, y: p.y }); if (r.choix.options.length) return; r.choix = null; r.passage = 'abri'; return; }
  // pas : un petit bruit régulier selon l'allure
  r.bruitT -= dt;
  if (p.moving && r.bruitT <= 0 && !masque(state, p.x, p.y)) { r.bruitT = .4; bruit(state, p.x, p.y, BRUIT_ALLURE[p.accroupi ? 'accroupi' : p.marche ? 'marche' : 'course'] - (talent(state, 'pas') && !p.accroupi && !p.marche ? 3 : 0)); }
  // conteneur le plus proche, pas encore fouillé
  if (r.glaciere && !state.map.issue) r.cles = !!p.porte || (r.trouvee && Math.hypot(r.glaciere.x - state.map.sortie.x, r.glaciere.y - state.map.sortie.y) < GLACIERE_PRES);
  let proche = null, dmin = Infinity;
  for (const c of state.conteneurs) {
    if (c.fouille || c.hors || c.sorte === 'escalier' || !memeNiveau(c, p) || (p.porte && c.sorte !== 'pickup' && !c.mains) || p.belier || p.saut || p.marches || p.grimpe) continue;   // un escalier : on y marche (marches.js)
    const d = Math.hypot(c.x - p.x, c.y - p.y), max = c.portee ? c.portee : r.abri || c.sorte === 'voiture' || c.sorte === 'police' || c.sorte === 'pickup' || c.k >= 0 ? PORTEE_VOITURE : PORTEE_FOUILLE;
    if (c.ouverte && (Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y)) < 26 || d > 58)) continue;   // refermer une porte : tout près, mais pas dans l'embrasure
    const n = c.ouverte ? d + 40 : d; if (d < max && n < dmin && (c.k >= 0 || c.toit || !state.map.interieurs || !cloitre(state.map, p, c))) { dmin = n; proche = c; }   // pas à travers un mur
  }
  r.proche = proche;
  if (r.fouille) {
    const f = r.fouille;
    if (p.moving && (input.moveX || input.moveY) && f.t > .15) { r.fouille = null; state.events.push({ type: 'fouilleFin', annulee: true }); }
    else if ((f.t += dt) >= f.c.duree) { r.fouille = null; finirFouille(state, f.c); }
  } else if (input.interagir && proche) commencerFouille(state, proche);
  else if (input.interagir && p.porte) poser(state);
  if (p.soin && (p.soin.t += dt) >= p.soin.duree) { const s = SOINS[p.soin.k]; p.soin = null; soigner(state, s); }
  if (input.soigner && !p.soin) { if (p.porte) state.events.push({ type: 'message', texte: `Posez ${PORTES[p.porte.sorte]} d’abord` }); else choisirSoin(state); }
}

function commencerFouille(state, c) {
  const r = state.rogue, p = state.player;
  if (c.ambulant && r.essaim) { state.events.push({ type: 'message', texte: 'Il plie boutique : la horde est là' }); return; }
  if ((r.abri || c.ambulant) && BOUTIQUES[c.sorte]) { r.boutique = c.sorte; r.qui = p.n || 0; state.events.push({ type: 'boutique', sorte: c.sorte }); return; }
  if (r.abri) { const i = invite(state, c); if (!i.ok) { state.events.push({ type: 'message', texte: i.texte }); return; } }
  { const i = inviteSiege(state, c); if (i && !i.ok) { state.events.push({ type: 'message', texte: i.texte }); return; } }
  if (c.sorte === 'element') { const q = refusElement(state, c); if (q) { state.events.push({ type: 'message', texte: q }); return; } }
  if (c.sorte === 'pickup' && !r.cles) { state.events.push({ type: 'message', texte: missionDe(state).refus }); return; }
  state.events.push({ type: 'fouille', x: c.x, y: c.y, duree: c.duree, sorte: c.sorte });
  bruit(state, c.x, c.y, c.bruit);
  if (c.antivol && !r.sonnees.has(c.voiture)) { if (!p.accroupi || state.rng() < ALARME_DOUCE) sonner(state, c.x, c.y, c.voiture); }
  else if (c.alarme && state.rng() < c.alarme) sonner(state, c.x, c.y, c.voiture);
  p.accroupi = p.accroupi && c.sorte !== 'pickup';
  if (c.duree > 0 && c.sorte !== 'echelle') r.fouille = { c, t: 0 }; else finirFouille(state, c);   // le butin est immédiat ; seuls quelques gestes durent (chantier.js : SORTES)
}

function finirFouille(state, c) {
  const r = state.rogue, p = state.player;
  if (r.abri && c.sorte !== 'pickup') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); servir(state, c); return; }
  if (c.sorte === 'element') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); utiliserElement(state, c); return; }
  if (c.sorte === 'echelle') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); grimper(state, p, c); return; }   // vers le toit, ou vers la rue
  if (c.sorte === 'ferry' && r.siege.etat === 'calme') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); demarrer(state, c); return; }
  if (c.sorte === 'chien') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); soignerChien(state, c); return; }
  if (CADENAS[c.sorte]) { ouvrir(state, c); return; }   // l'écran du cadenas (butinEcran.js) finit le geste
  if (c.sorte === 'porte' && c.ouverte) { if (!fermerPorte(state, c)) state.events.push({ type: 'message', texte: 'Quelque chose bloque la porte' }); return; }
  if (c.sorte === 'porte') { ouvrirPorte(state, c); state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); return; }
  if (c.sorte === 'fenetre') { if (!enjamber(state, c)) state.events.push({ type: 'message', texte: 'Rien où poser le pied derrière' }); return; }
  if (c.sorte === 'arme') { c.fouille = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [prendreArme(state, c.arme, c.x, c.y)] }); return; }
  if (PORTES[c.sorte]) { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); prendre(state, c); return; }
  c.fouille = true; if (c.sorte === 'voiture' && state.cars[c.voiture]) state.cars[c.voiture].ouvert = true;   // le coffre reste béant
  state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte });
  if (c.sorte === 'pickup' || c.sorte === 'ferry') {   // le quartier est fini : l'abri, puis le suivant ; après le dernier, la partie est gagnée
    noter(state); if (r.abri || r.quartier < QUARTIERS) { r.passage = r.abri ? carteDe(r.quartier + 1) : 'abri'; state.events.push({ type: 'depart' }); return; }
    r.victoire = true; state.over = true; state.events.push({ type: 'victoire' }); return;
  }
  if (c.sorte === 'generateur') { rallumer(state, c); return; }
  if (c.sorte === 'leurre') { sonner(state, c.x, c.y, -1, { cri: c.cri }); return; }
  const textes = [];
  for (const o of c.butin) textes.push(donner(state, abondance(state, o)));
  for (const o of materiaux(state.map, c)) textes.push(donner(state, abondance(state, o)));
  state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: textes.length ? textes : ['Rien'] });
  if (c.mot !== undefined && state.elements) { const e = state.elements.liste[c.mot]; DEFS[e.sorte].mot(state, e); }
}

// Le groupe électrogène démarre : la lumière revient, le rideau de fer de la réserve s'ouvre, et tout le quartier l'entend.
function rallumer(state, c) {
  const r = state.rogue; r.courant = true; r.noir = false;
  for (const k of state.map.rideau) state.map.grid[k] = CARRELAGE;
  state.events.push({ type: 'courant', x: c.x, y: c.y });
  sonner(state, c.x, c.y, -1, { t: MOTEUR_S, metres: MOTEUR_M, pas: 4, moteur: true });
  bruit(state, c.x, c.y, MOTEUR_DEPART, r.alarmes[r.alarmes.length - 1].champ);
}

const pour = (state, o, f) => (o.achete ? f() : chacun(state, f));
// Donne un objet au héros ; renvoie le texte à afficher.
export function donner(state, o) {
  const p = state.player, r = state.rogue; if (force(state, 'fouineur') && ['dollars', 'cartouches', 'balles'].includes(o.k) && !o.achete) o = { ...o, n: Math.round(o.n * (1 + force(state, 'fouineur'))) };
  switch (o.k) {
    // les munitions servent à tous : à deux, chacun reçoit la même chose (un achat, non)
    case 'cartouches': pour(state, o, () => { const a = reserve(state, 'epaule'); a.ammo = Math.min(capacite(portee(state, 'epaule') || 'double'), a.ammo + o.n); }); return `+${o.n} cartouche${o.n > 1 ? 's' : ''}`;
    case 'balles': pour(state, o, () => { const a = reserve(state, 'poing'); a.ammo = Math.min(capacite(portee(state, 'poing') || 'pistol'), a.ammo + o.n); }); return `+${o.n} balles`;
    case 'arme': return o.echange ? prendreArme(state, o, p.x, p.y, { jeter: o.jeter !== false }) : trouver(state, o);
    case 'nourriture': case 'pansement': case 'bandage': case 'trousse': p.soins[o.k] += o.n; return `+${o.n} ${SOINS[o.k].nom}`;
    case 'dollars': p.dollars += o.n; return `+${o.n} $`;
    case 'grenade': p.grenades = Math.min(GRENADES_MAX, (p.grenades || 0) + o.n); return '+1 grenade';
    case 'materiau': { const avant = { ...p.sac }, n = ranger(p, o.id, o.n), l = Object.keys(avant).find(k => p.sac[k] < avant[k]); return n ? `+${n} ${nomMateriau(o.id, n)}${l ? ` · −${avant[l] - p.sac[l]} ${nomMateriau(l, avant[l] - p.sac[l])}` : ''}` : 'Sac à dos plein'; }
    case 'montre': r.montre = true; return 'Une montre';
    case 'cles': case 'essence': r.cles = true; state.events.push({ type: 'objectif' }); return missionDe(state).trouve;
    default: return donnerElement(state, o) || '';
  }
}

// Le soin le plus juste : le plus petit qui comble ce qui manque, sinon le plus gros qu'on ait.
// Renvoie vrai s'il se soigne. voulu : ce soin-là (inventaireEcran.js), sinon le plus juste.
export function choisirSoin(state, voulu = null) {
  const p = state.player, manque = 100 - p.hp;
  if (manque < 3) { state.events.push({ type: 'message', texte: 'Santé pleine' }); return false; }
  const dispo = Object.keys(SOINS).filter(k => p.soins[k] > 0 && (!voulu || k === voulu)).sort((a, b) => SOINS[a].gain - SOINS[b].gain);
  if (!dispo.length) { state.events.push({ type: 'message', texte: 'Aucun soin' }); return false; }
  const k = dispo.find(x => SOINS[x].gain >= manque) || dispo[dispo.length - 1];
  p.soins[k]--;
  if (SOINS[k].duree > 0) { p.soin = { k, t: 0, duree: SOINS[k].duree }; state.events.push({ type: 'soin', k, duree: SOINS[k].duree }); }
  else soigner(state, SOINS[k]);
  return true;
}
function soigner(state, s) {
  const p = state.player;
  const gain = Math.round(s.gain * (talent(state, 'soigneur') ? 1.25 : 1)); p.hp = Math.min(100, p.hp + gain);
  state.events.push({ type: 'pickup', x: p.x, y: p.y, textes: [`+${gain} santé`] });
}

// ---------- brouillard ----------
// Marque les cases que le héros voit : rayons qui s'arrêtent au premier mur, bâtiment ou haie (découverts eux aussi).
export function decouvrir(state) {
  const { map, player: p } = state, r = state.rogue, T = map.tile;
  const R = (r.nuit || r.noir ? (p.lampe ? DECOUVERTE.lampe : DECOUVERTE.nuit) : DECOUVERTE.jour) * (p.toit ? DECOUVERTE.toit : 1), c0 = p.x / T, r0 = p.y / T;
  for (let a = 0; a < 96; a++) {
    const ux = Math.cos(a * Math.PI / 48), uy = Math.sin(a * Math.PI / 48);
    for (let d = 0; d <= R; d += .5) {
      const c = Math.floor(c0 + ux * d), rr = Math.floor(r0 + uy * d);
      if (c < 0 || rr < 0 || c >= map.cols || rr >= map.rows) break;
      const k = rr * map.cols + c; r.vus[k] = 1;
      const t = map.grid[k]; if (p.toit) continue;   // d'un toit, on voit par-dessus tout
      if (t === 1 || t === 6 || t === 11 || (isSolid(map, k) && t !== 8 && t !== 10 && t !== 5 && t !== 22 && !((map.zones || map.ferry) && t >= 15 && t <= 17))) break;   // par-dessus un lit, une table, des sacs de sable
    }
  }
}
export const vuCase = (state, x, y) => { const T = state.map.tile, c = Math.floor(x / T), r = Math.floor(y / T); return c >= 0 && r >= 0 && c < state.map.cols && r < state.map.rows && state.rogue.vus[r * state.map.cols + c] === 1; };
