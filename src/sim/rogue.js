// Mode roguelite : la partie sur une carte générée (suburbs.js). Pur, aléatoire par state.rng.
// docs/game-design/chevrotine-roguelite.md, sections 5 à 7.
//   state.rogue : { t (s depuis l'aube), heure (6 à 24+), nuit, tapage (jauge cachée), calmeT, nerveux, horde, nuitT,
//     abri (vrai entre deux quartiers, abri.js), quartier (1 à QUARTIERS), duree (s jouées avant cette carte), passage ('abri' ou la carte suivante, missions.js :
//     cette carte est finie, main.js charge l'autre), cles (de quoi faire partir le pick-up), montre, victoire, proche (conteneur à portée), fouille { c, t }, vus (cases découvertes),
//     alarmes [{ x, y, n (rang de la voiture, -1 : aucune), t, pouls, metres, pas, moteur (le groupe électrogène), champ }] : bruits qui durent, sonnees (voitures dont l'alarme a servi),
//     courant (le groupe électrogène tourne), dedans (dans le magasin géant), noir (dedans et sans courant : la lampe y sert comme la nuit),
//     siege, barricades, pousse, chien (port : siege.js),
//     zone (rang dans map.zones, zones.js), traque (zones.js), glaciere, trouvee (la glacière, porter.js : cles suit ce qu'il porte),
//     boutique ('etabli' ou 'marchand' : le commerce ouvert, il ne bouge plus), rayon et armeDuJour (boutiques.js), evN (événements déjà entendus) }
//   state.conteneurs : copie de map.conteneurs, avec fouille (déjà fouillé)
//     base (ce que la base apporte à cette partie, base.js : radio, chenil, talents, sursis ; null : rien), grace (state.time jusqu'où rien ne le touche)
//   joueur : sac { matériau: n }, sacMax (places) ; soins { nourriture, pansement, bandage, trousse }, dollars, accroupi, lampe, marche, soin { k, t, duree }, execT
// Événements : horde { n, appat (elle court vers une alarme) }, hordeFin, nerveux, nuit, fouille { x, y, duree }, fouilleFin, alarme { x, y }, message { texte },
//   objectif (de quoi partir), courant { x, y }, victoire ; et 'pickup' { x, y, textes } pour le butin (textes flottants, comme les caisses).
import { WEAPONS, WEAPON_LIST } from './config.js';
import { creerEnnemi, spawnPoint, MAX_VIVANTS } from './game.js';
import { GRENADES_MAX } from './grenades.js';
import { intriguer, PAR_METRE } from './furtif.js';
import { armer, initPillards, renfortsPillards, updatePillards } from './pillards.js';
import { memeNiveau } from './couvert.js';
import { isSolid } from './arena.js';
import { computeField } from './field.js';
import { CARRELAGE, RIDEAU } from './chantier.js';
import { carteDe, missionDe } from './missions.js';
import { BOUTIQUES, HEURE_ABRI, QUARTIERS, invite, servir } from './abri.js';
import { auSeuil, casserAvec, initCasse, ouvrirPorte, SEUIL } from './casse.js';
import { updateFlammes } from './flammes.js';
import { DEFS, allureElement, donnerElement, entendreElements, initElements, masque, refusElement, updateElements, utiliserElement } from './elements.js';
import { reglee, usureMax } from './ameliorations.js';
import { PLANCHER, dansLaRue, memeZone, franchir, zoneEn } from './zones.js';
import { coucher, endormir, planter, SOMMEIL } from './dormeurs.js';
import { renfortType } from './especes.js';
import { LENTEUR, PORTES, prendre, poser } from './porter.js';
import { materiaux, nomMateriau, ranger, sacVide, SAC, talent } from './base.js';
import { CADENAS, capacite, ouvrir, portee, prendre as prendreArme, reserve, trouver } from './inventaire.js';
import { demarrer, initSiege, inviteSiege, pousser, soignerChien, souffler, updateSiege } from './siege.js';

export const AUBE = 6, NUIT = 21;                    // heures
export const AVANT_NUIT_S = 420;                     // 7 min de l'aube à la nuit, sauf carte qui en décide autrement (map.avantNuit)
// Jauge de tapage : seuils, décroissance (/s) après CALME_S s sans bruit fort.
export const NERVEUX = 60, HORDE = 130, DECROIT = 3, CALME_S = 4;
export const HORDE_TAILLE = 10, HORDE_PAS = .7;      // zombies d'une horde, s entre deux
const PART_CAMP = .6;                                // part des zombies de la nuit qui vont d'abord au camp des pillards
// Bruits (m) : allures, armes (par coup ou tir), explosion.
export const BRUIT_ALLURE = { accroupi: 0, marche: 3, course: 8 };
export const BRUIT_ARME = { couteau: 1, bat: 6, pied: 6, barre: 6, hache: 6, katana: 3, pistol: 25, dual: 25, double: 45, shotgun: 45, autoshotgun: 45 };
export const BRUIT_EXPLOSION = 70, ALARME_M = 60, ALARME_S = 20;
// Voiture à alarme (strip mall) : elle sonne à coup sûr si on la fouille debout, une fois sur quatre accroupi, et si une balle,
// un coup ou une explosion la touche. Au-delà de APPAT_M, la horde que déclenche une alarme court vers elle, pas vers le héros.
export const ALARME_DOUCE = .25, ALARME_SOUFFLE = 200, APPAT_M = 12;
export const MOTEUR_M = 30, MOTEUR_S = 40, MOTEUR_DEPART = 45;   // groupe électrogène : portée et durée du ronflement, démarrage
// Vitesse du héros (part de PLAYER_SPEED) : accroupi, en marchant, en se soignant.
export const VITESSE = { accroupi: .45, marche: .55, soin: .4 };
export const PORTEE_FOUILLE = 46, PORTEE_VOITURE = 74;   // unités, du héros au point du conteneur
const GLACIERE_PRES = 120;                           // 5 m (écrit en clair : furtif.js peut se charger après) ; posée à côté du pick-up, elle compte comme portée
// Soins : gain de santé et durée de la pose (s).
export const SOINS = { pansement: { gain: 20, duree: 0, nom: 'pansement' }, nourriture: { gain: 15, duree: 1, nom: 'nourriture' }, bandage: { gain: 40, duree: 2, nom: 'bandage' }, trousse: { gain: 80, duree: 4, nom: 'trousse de soins' } };
// Usure des armes contondantes trouvées : coups qui portent avant qu'elles cassent.
export const USURE = { bat: 45, pied: 60, barre: 55, hache: 40, katana: 80 };
export const DECOUVERTE = { jour: 11, nuit: 6, lampe: 9, toit: 1.6 };   // cases : rayon de ce que le héros découvre

export function initRogue(state) {
  const { map } = state, p = state.player;
  state.rogue = {
    t: 0, heure: AUBE, nuit: false, tapage: 0, calmeT: 0, nerveux: false, horde: null, nuitT: 0, hordes: 0,
    cles: false, montre: false, victoire: false, proche: null, fouille: null, alarmes: [], sonnees: new Set(), courant: false, dedans: false, noir: false, interAvant: false, soinAvant: false,
    vus: new Uint8Array(map.cols * map.rows), vusT: 0, evN: 0, bruitT: 0,
    abri: !!map.abri, quartier: 1, duree: 0, passage: null, boutique: null, ouverture: null, rayon: null, armeDuJour: null, zone: 0, traque: null, passeA: 0, glaciere: null, trouvee: false,
    siege: null, barricades: [], pousse: null, appuiT: 0, chien: false, base: null, grace: 0, rapporte: null,
  };
  state.conteneurs = map.conteneurs.map(c => ({ ...c, fouille: false }));
  initCasse(state); state.flammes = []; state.flaques = [];
  state.rogue.glaciere = state.conteneurs.find(c => c.sorte === 'glaciere') || null;
  if (map.rideau) for (const k of map.rideau) map.grid[k] = RIDEAU;
  state.chien = null;                                // roguelite : il se trouve au port, puis nous suit (restart.js)
  state.inBreak = true; state.breakT = Infinity;
  state.events.length = 0;
  state.events.push({ type: 'start' });
  if (map.abri) Object.assign(state.rogue, { heure: HEURE_ABRI, cles: true, vus: state.rogue.vus.fill(1) });
  Object.assign(p, { soins: { nourriture: 0, pansement: 1, bandage: 0, trousse: 0 }, dollars: 0, accroupi: false, lampe: false, marche: false, soin: null, execT: 0, toit: 0, leveT: 0, porte: null, piedT: -1, piedCd: 0, sac: sacVide(), sacMax: SAC });
  // armes : le couteau et le double canon (6 cartouches) ; rien ne se gagne au score
  for (const w of WEAPON_LIST) { const a = state.arsenal[w.id]; a.unlocked = false; a.ammo = 0; a.mag = 0; a.horsJeu = true; }
  const c = state.arsenal.couteau; c.unlocked = true; c.ammo = Infinity; c.horsJeu = false;
  const d = state.arsenal.double; d.unlocked = true; d.ammo = 6; d.mag = 2; d.horsJeu = false;
  p.weapon = 'couteau';
  p.grenades = 0;
  if (map.ferry) initSiege(state);
  if (map.camp) initPillards(state);
  const morts = [];
  for (const z of map.zombies) { const e = creerEnnemi(state, z.type, z.x, z.y); e.etat = 'calme'; e.ang = z.ang; if (z.fige) e.fige = true; if (z.type === 'pillard') armer(state, e, z); else if (z.dort || z.gisant || z.mort) { endormir(state, e, !!z.gisant); if (z.mort) morts.push(e); } }
  coucher(state); planter(state, morts); initElements(state);
  decouvrir(state);
}

// ---------- bruit ----------
// Un bruit de rayon `metres` en (x, y) : les zombies qui l'entendent viennent voir ; la jauge monte au-delà de 5 m.
// champ : chemins vers (x, y), quand ce n'est pas le héros qui fait ce bruit ; jauge faux : il ne fait pas monter le tapage.
export function bruit(state, x, y, metres, champ = null, jauge = true) {
  const r = state.rogue; if (!r || r.abri || !(metres > 0)) return;
  const R = metres * PAR_METRE;
  for (const e of state.enemies) if (Math.hypot(e.x - x, e.y - y) < (e.gisant && e.etat === 'dort' ? 0 : e.etat === 'dort' ? R * SOMMEIL.oreille : R) && memeZone(state.map, e, { x, y })) intriguer(state, e, x, y, champ);
  if (jauge && metres > 5) { r.tapage += metres - 5; r.calmeT = 0; }
  const d = dansLaRue(state.map, x, y); if (d) bruit(state, d[0], d[1], metres * PLANCHER, computeField(state.map, Math.floor(d[0] / state.map.tile), Math.floor(d[1] / state.map.tile), { max: Math.ceil(metres * PLANCHER / 2) + 4 }), false);   // de l’étage ou de la cave, on l’entend aussi dehors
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
  if (ev.length < r.evN) r.evN = 0;                  // vidés par le rendu
  for (let i = r.evN; i < ev.length; i++) {
    const e = ev[i]; casserAvec(state, e); entendreElements(state, e);
    if (e.type === 'shot' || e.type === 'swing') bruit(state, e.x, e.y, BRUIT_ARME[e.weapon] ?? 6);
    else if (e.type === 'bris') bruit(state, e.x, e.y, e.metres);
    else if (e.type === 'porteCoup') bruit(state, e.x, e.y, 9, null, false);
    else if (e.type === 'coupPied') bruit(state, e.x, e.y, e.hits ? 5 : 2);
    else if (e.type === 'tirPillard') bruit(state, e.x, e.y, BRUIT_ARME[e.weapon], null, false);   // leurs tirs attirent aussi, sans compter dans le tapage
    else if (e.type === 'explosion') {
      bruit(state, e.x, e.y, BRUIT_EXPLOSION); if (r.barricades.length) souffler(state, e.x, e.y, e.radius);
      state.cars.forEach((v, n) => { if (antivol(state, n) && Math.hypot(v.x - e.x, v.y - e.y) < ALARME_SOUFFLE) sonner(state, v.x, v.y, n); });
    } else if (e.type === 'carHit' && antivol(state, e.n)) sonner(state, state.cars[e.n].x, state.cars[e.n].y, e.n);
    else if (e.type === 'death') { r.tapage += e.execution ? 1 : 5; if (e.execution) r.executions = (r.executions || 0) + 1; }
  }
  r.evN = ev.length;
}

// ---------- horloge, jauge, hordes, nuit ----------
// Heure après t secondes sur une carte où la nuit tombe au bout de avantNuit secondes.
export function heureDe(t, avantNuit = AVANT_NUIT_S) { return AUBE + t * (NUIT - AUBE) / avantNuit; }
export function texteHeure(h) { const m = Math.floor(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

function renfort(state, etat) {
  let actifs = 0; for (const e of state.enemies) if (e.etat !== 'dort' && e.etat !== 'calme') actifs++;   // ceux qui dorment ou errent au loin ne comptent pas
  if (actifs >= MAX_VIVANTS || state.enemies.length >= MAX_VIVANTS * 2) return null;
  const pt = spawnPoint(state); if (!pt) return null;
  const e = creerEnnemi(state, renfortType(state.rng, state.map.id, state.rogue.nuit), pt[0], pt[1]);
  e.etat = etat; if (etat === 'alerte') e.horde = true;
  if (state.rogue.nuit) e.speed *= 1.2;
  if (state.rogue.pillards) e.camp = state.rng() < PART_CAMP;   // la horde de la nuit attaque le camp
  return e;
}

export function updateRogue(state, dt) {
  updateFlammes(state, dt);
  const r = state.rogue, p = state.player;
  r.t += dt; if (r.abri) return;                     // à l'abri : ni horloge, ni bruit, ni zombies
  const avantNuit = state.map.avantNuit || AVANT_NUIT_S; r.heure = heureDe(r.t, avantNuit);
  if (!r.nuit && r.heure >= NUIT) {
    r.nuit = true; if (r.pillards) { const { ralliement: q, tile: T } = state.map; r.tapage = 0; r.pillards.champ = computeField(state.map, Math.floor(q.x / T), Math.floor(q.y / T)); }   // la rue du camp
    state.events.push({ type: 'nuit' }); }
  const assiege = !!r.siege && r.siege.etat !== 'calme'; if (assiege) r.tapage = 0; updateSiege(state, dt);   // port : la horde est déjà là (siege.js)
  const humains = !!r.pillards && !r.nuit; if (r.pillards) updatePillards(state, dt);   // triple-deckers (pillards.js)
  // la jauge retombe doucement quand on se fait oublier
  r.calmeT += dt;
  if (r.calmeT > CALME_S) r.tapage = Math.max(0, r.tapage - DECROIT * dt);
  if (!r.nerveux && r.tapage >= NERVEUX) {
    r.nerveux = true; if (!humains) state.events.push({ type: 'nerveux' });
    for (const e of state.enemies) if (e.etat !== 'dort' && Math.hypot(e.x - p.x, e.y - p.y) < 40 * PAR_METRE) intriguer(state, e, p.x, p.y);
    if (humains) renfortsPillards(state, 2); else for (let i = 0; i < 3; i++) { const e = renfort(state, 'intrigue'); if (e) { e.cible = { x: p.x, y: p.y }; e.intrigueT = 20; } }
  } else if (r.nerveux && r.tapage < NERVEUX / 2 && !r.horde) r.nerveux = false;
  if (humains && r.tapage >= HORDE) { renfortsPillards(state, 3); r.tapage = NERVEUX; }   // pas de horde le jour : la bande rapplique
  if (!humains && !r.horde && r.tapage >= HORDE) {
    // déclenchée par une alarme, loin du héros : elle court vers l'alarme (un appât)
    const loin = r.alarmes.find(a => !a.moteur && Math.hypot(a.x - p.x, a.y - p.y) > APPAT_M * PAR_METRE) || null;
    r.hordes++; r.horde = { reste: HORDE_TAILLE + (r.nuit ? 6 : 0), pasT: 1.5, vivants: [], appat: loin };
    state.events.push({ type: 'horde', n: r.horde.reste, appat: !!loin });
  }
  if (r.horde) {
    const h = r.horde;
    if (h.reste > 0 && (h.pasT -= dt) <= 0) {
      h.pasT = HORDE_PAS * (.6 + state.rng() * .8);
      const e = renfort(state, h.appat ? 'intrigue' : 'alerte'); if (e) { h.reste--; h.vivants.push(e); if (h.appat) { e.cible = h.appat; e.intrigueT = 25; } }
    }
    h.vivants = h.vivants.filter(e => !e.dead && !(h.appat && e.etat === 'calme'));
    if (!h.reste && !h.vivants.length) { r.horde = null; r.tapage = 0; r.nerveux = false; state.events.push({ type: 'hordeFin' }); }
  }
  // la nuit : il en arrive sans cesse, de plus en plus vite
  if (r.nuit) {
    r.nuitT -= dt;
    if (r.nuitT <= 0) { const m = (r.t - avantNuit) / 60; r.nuitT = Math.max(1.2, 7 - m * 1.5); renfort(state, 'alerte'); }
  }
  // alarmes et groupe électrogène ; à plusieurs, un seul fait monter la jauge. Une voiture détruite se tait.
  if (r.alarmes.length) {
    const premiere = r.alarmes.find(a => !a.moteur);
    for (const a of r.alarmes) {
      a.t -= dt; if (a.n >= 0 && state.cars[a.n].wreck) a.t = 0;
      if (a.t > 0 && (a.pouls -= dt) <= 0) { a.pouls = a.pas; bruit(state, a.x, a.y, a.metres, a.champ, a === premiere); }
    }
    r.alarmes = r.alarmes.filter(a => a.t > 0);
  }
  if (state.map.magasin) {                           // dans le magasin géant ?
    const [c0, r0, c1, r1] = state.map.magasin, c = p.x / state.map.tile, l = p.y / state.map.tile;
    r.dedans = c > c0 && c < c1 && l > r0 && l < r1; r.noir = r.dedans && !r.courant;
  }
  if (state.map.zones) { r.zone = zoneEn(state.map, p.x, p.y); if (!state.map.magasin) r.noir = state.map.zones[r.zone].noir; else if (state.map.zones[r.zone].noir) r.noir = true; const tient = r.horde && state.map.zones[r.zone].maison;   // une horde monte tant qu’il y est
    if (r.traque && r.traque.t <= dt && !tient) r.traque = null; for (const k in r.pistes) { const q = r.pistes[k]; if ((q.t -= dt) <= 0) { if (tient) q.t = 1; else delete r.pistes[k]; } } }   // étage, morgue, métro : jamais de jour
  if (r.talkieT > 0) r.talkieT -= dt; updateElements(state, dt);
  r.vusT -= dt; if (r.vusT <= 0) { r.vusT = .2; decouvrir(state); }
}

// ---------- le héros : allure, fouille, soins ----------
// Avant le déplacement : accroupi, lampe, marche ; renvoie le facteur de vitesse.
export function allureRogue(state, input, dt) {
  const r = state.rogue, p = state.player;
  if (input.accroupi) p.accroupi = !p.accroupi;
  if (input.lampe) { p.lampe = !p.lampe; state.events.push({ type: 'lampe', allumee: p.lampe }); }
  p.marche = !!input.marche;
  if (p.exec || r.passage || r.boutique || r.ouverture || r.pousse) { r.fouille = null; return 0; }
  let k = p.accroupi ? VITESSE.accroupi : p.marche ? VITESSE.marche : 1;
  if (p.soin) k = Math.min(k, VITESSE.soin);
  if (p.porte) k *= LENTEUR;
  if (auSeuil(state, p)) k *= SEUIL;
  if (r.fouille) k = 0;
  return k * allureElement(state, dt);
}

// Après le déplacement : bruit de pas, conteneur à portée, fouille, soins.
export function actionsRogue(state, input, dt) {
  const r = state.rogue, p = state.player;
  if (r.passage || r.boutique || r.ouverture) return;
  if (r.siege) { pousser(state, input, dt); if (r.pousse) { r.proche = null; return; } }
  // pas : un petit bruit régulier selon l'allure
  r.bruitT -= dt;
  if (p.moving && r.bruitT <= 0 && !masque(state, p.x, p.y)) { r.bruitT = .4; bruit(state, p.x, p.y, BRUIT_ALLURE[p.accroupi ? 'accroupi' : p.marche ? 'marche' : 'course'] - (talent(state, 'pas') && !p.accroupi && !p.marche ? 3 : 0)); }
  // conteneur le plus proche, pas encore fouillé
  if (r.glaciere) r.cles = !!p.porte || (r.trouvee && Math.hypot(r.glaciere.x - state.map.sortie.x, r.glaciere.y - state.map.sortie.y) < GLACIERE_PRES);
  let proche = null, dmin = Infinity;
  for (const c of state.conteneurs) {
    if (c.fouille || !memeNiveau(c, p) || (p.porte && c.sorte !== 'escalier' && c.sorte !== 'pickup' && !c.mains) || p.belier || p.saut) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y), max = c.portee ? c.portee : r.abri || c.sorte === 'voiture' || c.sorte === 'police' || c.sorte === 'pickup' || c.k >= 0 ? PORTEE_VOITURE : PORTEE_FOUILLE;
    if (d < max && d < dmin) { dmin = d; proche = c; }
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
  if (r.abri && BOUTIQUES[c.sorte]) { r.boutique = c.sorte; state.events.push({ type: 'boutique', sorte: c.sorte }); return; }
  if (r.abri) { const i = invite(state, c); if (!i.ok) { state.events.push({ type: 'message', texte: i.texte }); return; } }
  { const i = inviteSiege(state, c); if (i && !i.ok) { state.events.push({ type: 'message', texte: i.texte }); return; } }
  if (c.sorte === 'element') { const q = refusElement(state, c); if (q) { state.events.push({ type: 'message', texte: q }); return; } }
  if (c.sorte === 'pickup' && !r.cles) { state.events.push({ type: 'message', texte: missionDe(state).refus }); return; }
  state.events.push({ type: 'fouille', x: c.x, y: c.y, duree: c.duree, sorte: c.sorte });
  bruit(state, c.x, c.y, c.bruit);
  if (c.antivol && !r.sonnees.has(c.voiture)) { if (!p.accroupi || state.rng() < ALARME_DOUCE) sonner(state, c.x, c.y, c.voiture); }
  else if (c.alarme && state.rng() < c.alarme) sonner(state, c.x, c.y, c.voiture);
  p.accroupi = p.accroupi && c.sorte !== 'pickup';
  if (c.duree > 0) r.fouille = { c, t: 0 }; else finirFouille(state, c);   // le butin est immédiat ; seuls quelques gestes durent (chantier.js : SORTES)
}

function finirFouille(state, c) {
  const r = state.rogue, p = state.player;
  if (r.abri && c.sorte !== 'pickup') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); servir(state, c); return; }
  if (c.sorte === 'element') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); utiliserElement(state, c); return; }
  if (c.sorte === 'echelle') { [p.x, p.y] = c.vers; p.toit = c.versToit; state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); decouvrir(state); return; }   // sur le toit, ou en bas
  if (c.sorte === 'escalier') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); franchir(state, c); r.zone = c.versZone; state.fieldT = 0; decouvrir(state); return; }
  if (c.sorte === 'ferry' && r.siege.etat === 'calme') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); demarrer(state, c); return; }
  if (c.sorte === 'chien') { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); soignerChien(state, c); return; }
  if (CADENAS[c.sorte]) { ouvrir(state, c); return; }   // l'écran du cadenas (butinEcran.js) finit le geste
  if (c.sorte === 'porte') { ouvrirPorte(state, c); state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); return; }
  if (c.sorte === 'arme') { c.fouille = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [prendreArme(state, c.arme, c.x, c.y)] }); return; }
  if (PORTES[c.sorte]) { state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte }); prendre(state, c); return; }
  c.fouille = true; if (c.sorte === 'voiture' && state.cars[c.voiture]) state.cars[c.voiture].ouvert = true;   // le coffre reste béant
  state.events.push({ type: 'fouilleFin', x: c.x, y: c.y, sorte: c.sorte });
  if (c.sorte === 'pickup' || c.sorte === 'ferry') {   // le quartier est fini : l'abri, puis le suivant ; après le dernier, la partie est gagnée
    if (r.abri || r.quartier < QUARTIERS) { r.passage = r.abri ? carteDe(r.quartier + 1) : 'abri'; state.events.push({ type: 'depart' }); return; }
    r.victoire = true; state.over = true; state.events.push({ type: 'victoire' }); return;
  }
  if (c.sorte === 'generateur') { rallumer(state, c); return; }
  if (c.sorte === 'leurre') { sonner(state, c.x, c.y, -1, { cri: c.cri }); return; }
  const textes = [];
  for (const o of c.butin) textes.push(donner(state, o));
  for (const o of materiaux(state.map, c)) textes.push(donner(state, o));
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

// Donne un objet au héros ; renvoie le texte à afficher.
export function donner(state, o) {
  const p = state.player, r = state.rogue;
  switch (o.k) {
    case 'cartouches': { const a = reserve(state, 'epaule'); a.ammo = Math.min(capacite(portee(state, 'epaule') || 'double'), a.ammo + o.n); } return `+${o.n} cartouche${o.n > 1 ? 's' : ''}`;
    case 'balles': { const a = reserve(state, 'poing'); a.ammo = Math.min(capacite(portee(state, 'poing') || 'pistol'), a.ammo + o.n); } return `+${o.n} balles`;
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
