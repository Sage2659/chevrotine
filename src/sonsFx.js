// Sons du jeu générés avec ElevenLabs et choisis à l'écoute par le propriétaire du projet (origine : assets/CREDITS.md). Aucun
// WebAudio ici : audio.js charge les paquets et joue.
//   FX       mêmes entrées que ENREGISTREMENTS (audio.js), plus un 5e réglage : part du pic où commence le son (.12 par défaut ;
//            plus haut : on saute une montée trop lente). Les fichiers « fx/… » sont dans un paquet (assets/sons/fx/*.mp3).
//   FX_TENUS sons tenus : [fichiers (un au hasard par partie), niveau, longueur de la boucle (s)], chargés au premier besoin.
//   sonsAction(events, state) → [[nom, volume 0…1]] : ce qui s'ajoute aux sons d'audio.js, dans tous les modes ;
//   ambiances(state) → [[nom, volume]] : le fond de la carte, les voitures qui brûlent ;
//   createSonsVivants(alea) → { avancer(state, dt) → [[nom, volume]], reset() } : pas, râles, chien, bruits au loin. Lit state, ne l'écrit jamais.
import { PAR_METRE } from './sim/furtif.js';
import { chezQui } from './sim/interieurs.js';
import { zoneEn } from './sim/zones.js';
import { HERBE, EAU, BOIS, CARRELAGE, SOL } from './sim/chantier.js';

const f = (nom, ...n) => n.map(i => `fx/${nom}-${i}`);
export const FX = {
  // armes à feu
  pistol: [f('pistolet', 1), .25, .5], dual: [f('tir-akimbo', 1, 2, 3), .22, .4], double: [f('tir-double', 2), .33, 1.1],
  shotgun: [[...f('pompe-b', 1, 2), ...f('pompe-c', 1, 2), ...f('pompe-d', 1, 2)], .3, 1], autoshotgun: [f('tir-semi', 1, 3), .27, .7],
  empty: [f('clic-vide', 3), .1, .25], cartouches: [f('cartouche', 2), .12, .35], chargeurSorti: [f('chargeur-sorti', 2), .12, .35],
  rechargement: [f('rechargement', 3), .13, .5], culasse: [f('culasse', 1), .13, .3], doubleOuvrir: [f('double-ouvrir', 3), .12, 1.1],
  arme: [f('changement-arme', 3), .06, .4], douille: [f('douille-laiton', 1, 2, 3), .05, .5], douilleRouge: [f('douille-plastique', 1, 2, 3), .05, .45],
  impactBeton: [f('impact-beton', 2, 3), .1, .3], impactBois: [f('impact-bois', 2, 3), .1, .3],
  doubleFermer: [[...f('double-fermer-b', 2), ...f('double-fermer-c', 1, 2)], .13, .7, 1, .2],
  hit: [[...f('impact-chair-b', 1, 2), ...f('impact-chair-c', 1, 2)], .14, .35, 1, .25], tirVoiture: [[...f('impact-metal-c', 1, 2), ...f('impact-metal-e', 1, 2)], .13, .4, 1, .25],
  // corps à corps : dans le vide, puis au contact
  hache: [[...f('hache-vide-b', 1, 2), ...f('hache-vide-c', 1, 2)], .18, .5], coupPied: [[...f('coup-pied-c', 2), ...f('coup-pied-d', 1, 2), ...f('coup-pied-e', 1, 2)], .22, .45, 1, .25], crosse: [[...f('crosse-b', 1, 2), ...f('crosse-c', 1, 2)], .2, .45, 1, .25],
  lancerArme: [[...f('lancer-arme-b', 1, 2), ...f('lancer-arme-c', 1)], .1, .6], armePlantee: [f('arme-plantee', 1, 2), .2, .5, 1, .25],
  bat: [f('batte-vide', 1, 2, 3), .17, .4], barre: [f('barre-vide', 1, 2, 3), .17, .4], katana: [f('katana-vide', 1, 2, 3), .15, .35],
  couteau: [f('couteau-vide', 1, 2, 3), .08, .4], pied: [f('pied-biche-vide', 1, 2, 3), .17, .4],
  choc: [f('batte-impact', 1, 2, 3), .22, .35, 1, .25], contondant: [f('contondant', 1, 3), .22, .35, 1, .25], tranche: [f('katana', 1, 2, 3), .2, .45, 1, .25],
  os: [f('os', 1, 2, 3), .15, .4, 1, .3], armeMetal: [f('arme-metal', 2, 3), .16, .35, 1, .25], coupSaute: [f('coup-saute', 2, 3), .24, .6, 1, .25],
  // gore
  tete: [f('tete', 2, 3), .22, .55, 1, .25], splat: [f('eclate', 1, 2, 3), .22, .9], jetSang: [f('jet-sang', 1, 2, 3), .08, 1.2],
  membre: [[...f('membre-a', 1, 2), ...f('membre-b', 1, 2), ...f('membre-c', 1, 2), ...f('membre-d', 1, 2)], .17, .8, 1, .1],
  corps: [f('chute-corps', 2, 3), .13, .5, 1, .25],
  morceauxSol: [[...f('morceaux-sol-b', 1, 2), ...f('morceaux-sol-c', 1, 2)], .1, .7, 1, .2],
  // zombies et chien
  rale: [[...f('rale-e', 1, 2), ...f('rale-f', 1, 2), ...f('rale-g', 1, 2)], .09, 3.2], raleGeant: [[...f('geant-e', 1, 2), ...f('geant-f', 1, 2)], .17, 2.8], cri: [[...f('cri-h', 2), ...f('cri-i', 1, 2), ...f('cri-j', 2)], .16, 1.3],
  kill: [[...f('mort-h', 1, 2), ...f('mort-i', 1, 2)], .14, 1.8], alerte: [f('alerte-e', 1, 2), .26, 1.4], douleur: [[...f('douleur-d', 1, 2), ...f('douleur-e', 1, 2)], .12, .6], morsure: [[...f('morsure-d', 1, 2), ...f('morsure-e', 1, 2)], .15, .9],
  rampant: [[...f('rampant-d', 1, 2), ...f('rampant-e', 1, 2)], .09, 2.4], coureur: [f('coureur-e', 2), .1, 2.2], pasGeant: [f('pas-geant-d', 1, 2), .16, .8, 1, .2], spit: [[...f('acide-crachat-d', 1, 2), ...f('acide-crachat-e', 1, 2)], .14, 1],
  releve: [f('releve', 1, 2, 3), .09, 1.6], acide: [f('acide-eclat', 1, 2, 3), .13, .6], jetGeant: [f('jet-geant', 2, 3), .16, .9],
  aboie: [f('chien-aboie', 2), .16, 1], grogneChien: [f('chien-grogne', 1), .1, 1.4], mordChien: [f('chien-mord', 1, 2, 3), .14, 1.2], devore: [[...f('chien-mange-c', 1, 2), ...f('chien-mange-d', 1, 2), ...f('chien-mange-e', 1, 2)], .1, 2.2], halete: [f('chien-halete', 1, 2, 3), .03, 1.9],
  // héros
  pasBeton: [f('pas-beton', 1, 2, 3), .05, .3, 1, .2], pasHerbe: [f('pas-herbe', 1, 2, 3), .045, .35], pasBois: [f('pas-bois', 1, 2, 3), .05, .35, 1, .2], pasFlaque: [f('pas-flaque', 1, 2, 3), .055, .4], pasCarrelage: [[...f('pas-carrelage-c', 1, 2), ...f('pas-carrelage-d', 1, 2), ...f('pas-carrelage-e', 1, 2)], .05, .4, 1, .2],
  pasEscalier: [f('pas-escalier', 1, 2), .1, 1.8], hurt: [[...f('heros-blesse-b', 1, 2), ...f('heros-blesse-d', 1, 2), ...f('heros-blesse-e', 1, 2)], .14, .7], herosMort: [[...f('heros-mort-d', 1, 2), ...f('heros-mort-e', 1, 2)], .18, 1.8],
  coeur: [f('coeur', 1), .2, .9], souffle: [f('essouffle', 2), .05, 3.2], manger: [f('manger', 2, 3), .1, 1.4],
  // grenades, feu, explosions
  goupille: [f('goupille', 3), .1, .25], tombe: [f('grenade-rebond', 2, 3), .14, .5], boom: [f('grenade', 1, 2, 3), .35, 1.8], boomVoiture: [f('voiture-explose', 1, 2), .36, 2.4],
  meche: [[...f('meche-b', 2), ...f('meche-c', 2)], .1, 2.2], gaz: [f('gaz', 1, 2), .07, 3], foudre: [f('foudre', 1, 2), .3, 3.2],
  // décor et fouille
  vitre: [f('casse-verre', 1, 2, 3), .13, .85], tole: [f('casse-metal', 1, 2, 3), .13, .9], casse: [f('casse-bois', 1, 2, 3), .15, .8], pierre: [f('casse-pierre', 1, 2, 3), .16, .9],
  porteOuvre: [[...f('porte-ouvre-b', 1, 2), ...f('porte-ouvre-c', 1, 2)], .1, 1.6], sacOuvre: [[...f('sac-b', 1, 2), ...f('sac-c', 1, 2)], .1, .9],
  porteClaque: [f('porte-ferme', 1, 2, 3), .14, .7, 1, .2], barricadeCoup: [f('barricade-coup', 1, 2, 3), .18, .4, 1, .25], barricadeCasse: [f('barricade-casse', 1, 2, 3), .2, 1.1],
  portiere: [f('portiere', 1, 2, 3), .14, 1], tiroirOuvre: [f('tiroir', 1, 2, 3), .11, 1.1, 1, .05], pickup: [f('ramasser', 1, 2, 3), .08, .55], cles: [f('cles', 1, 2, 3), .13, 1.4], cadenas: [f('cadenas', 1, 2, 3), .13, 1.1],
  lampe: [f('lampe', 1), .08, .3], pigeons: [f('pigeons', 1, 2), .16, 3.2],
  // menus, fin de partie, bruits au loin
  survol: [[...f('survol-b', 1), ...f('survol-c', 1, 2)], .035, .2, 1, .2], valider: [[...f('valider-b', 2), ...f('valider-c', 1)], .12, .5, 1, .2], retour: [f('retour', 2), .1, .5],
  unlock: [[...f('deblocage-b', 1, 2), ...f('deblocage-c', 1, 2)], .18, 2.2], wave: [[...f('debut-vague-c', 1, 2), ...f('debut-vague-d', 1, 2), ...f('debut-vague-e', 1, 2)], .22, 5], finVague: [[...f('fin-vague-d', 1, 2), ...f('fin-vague-e', 2), ...f('fin-vague-f', 1, 2)], .13, 3], horde: [f('horde-c', 1, 2), .22, 6.5],
  nuit: [[...f('nuit-b', 1, 2), ...f('nuit-c', 1, 2)], .14, 6.5], victoire: [[...f('victoire-b', 2), ...f('victoire-c', 1, 2)], .2, 6.8],
  aTerre: [f('joueur-a-terre', 1), .24, 3.4], mort: [f('defaite', 1), .25, 2.5],
  loinChien: [f('loin-chien', 1, 2), .045, 3.8], loinTir: [f('loin-tir', 1, 2), .06, 1.4], loinTole: [f('loin-tole', 1, 2), .04, 3],
  loinHurlement: [[...f('loin-hurlement-d', 1, 2), ...f('loin-hurlement-e', 1, 2)], .045, 4], loinSirene: [f('loin-sirene-c', 2), .035, 6.8], loinVent: [[...f('loin-vent-b', 1, 2), ...f('loin-vent-c', 1, 2)], .045, 6.8],
};
// Nom du son fabriqué par audio.js qui prend la place d'un enregistrement pas encore chargé.
export const SECOURS = {
  chargeurSorti: 'reload', rechargement: 'cartouches', culasse: 'refermer', doubleOuvrir: 'reload', contondant: 'choc', armeMetal: 'choc', coupSaute: 'choc', tete: 'splat',
  crosse: 'choc', lancerArme: 'bat', herosMort: 'hurt', raleGeant: 'kill', boomVoiture: 'boom', douilleRouge: 'douille', acide: 'splat',
  doubleFermer: 'refermer', coupPied: 'choc', armePlantee: 'tranche', morceauxSol: 'splat', mordChien: 'aboie', meche: 'hit',
};
const FOND = .022;                                  // énergie d'un fond de carte : sous les pas
export const FX_TENUS = {
  ...Object.fromEntries(['banlieue', 'stripmall', 'triple', 'centre', 'port', 'hopital', 'interieur', 'arene', 'bressuire', 'refuge', 'cave'].map(n => ['amb-' + n, [f('amb-' + n, 1, 2), FOND, 19]])),
  grillons: [f('ambiance-nuit', 1, 2, 3), FOND * 1.3, 19], alarme: [[...f('alarme-b', 1, 2), ...f('alarme-c', 2)], .13, 6.5], bandage: [[...f('bandage-b', 1, 2), ...f('bandage-c', 2)], .05, 2.1], voitureFeu: [f('voiture-feu', 1, 2), .05, 19],
};
// Ce qui s'entend au combat, dans son propre paquet, chargé avant « base » (audio.js) : armes, coups, gore, zombies, grenades.
const COMBAT = ['pistol', 'dual', 'double', 'shotgun', 'autoshotgun', 'empty', 'cartouches', 'chargeurSorti', 'rechargement', 'culasse', 'doubleOuvrir', 'doubleFermer', 'arme', 'douille', 'douilleRouge',
  'impactBeton', 'impactBois', 'hit', 'tirVoiture', 'hache', 'coupPied', 'crosse', 'lancerArme', 'armePlantee', 'bat', 'barre', 'katana', 'couteau', 'pied', 'choc', 'contondant', 'tranche', 'os', 'armeMetal', 'coupSaute',
  'tete', 'splat', 'jetSang', 'membre', 'corps', 'morceauxSol', 'rale', 'raleGeant', 'cri', 'kill', 'alerte', 'douleur', 'morsure', 'rampant', 'coureur', 'pasGeant', 'spit', 'releve', 'acide', 'jetGeant',
  'goupille', 'tombe', 'boom'];
const AU_COMBAT = new Set(COMBAT.flatMap(n => FX[n][0]));
// Paquet où se trouve un fichier « fx/nom-1 ».
export function paquetDe(fichier) {
  if (AU_COMBAT.has(fichier)) return 'combat';
  const nom = fichier.slice(3).replace(/-\d+$/, '');
  return nom.startsWith('amb-') || nom === 'voiture-feu' ? nom : nom.startsWith('alarme') ? 'alarme' : nom === 'ambiance-nuit' ? 'amb-nuit' : 'base';
}
// Contenu d'un paquet (ArrayBuffer) → { nom: ArrayBuffer d'un MP3 }. Format : outils/paquet-sons.pl.
export function lirePaquet(octets) {
  const n = new DataView(octets).getUint32(0, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(octets, 4, n)));
  return Object.fromEntries(Object.entries(index).map(([nom, [debut, longueur]]) => [nom, octets.slice(4 + n + debut, 4 + n + debut + longueur)]));
}

const PORTEE = { rale: 15, corps: 18, impact: 22, coup: 28, feu: 22, chien: 9, explosion: 70 };   // m : au-delà, on n'entend plus
const LOIN = ['loinChien', 'loinTir', 'loinTole', 'loinSirene', 'loinHurlement', 'loinVent', 'loinVent'];
const loinDe = (p, o) => Math.hypot(o.x - p.x, o.y - p.y) / PAR_METRE;
const baisse = (state, o, portee) => state && state.player && o.x !== undefined ? Math.max(0, 1 - loinDe(state.player, o) / portee) ** 1.5 : 1;
const TETE = new Set(['tete', 'crane', 'head']);

export function sonsAction(events, state) {
  const out = new Map(), ajouter = (nom, v = 1) => { if (v > .03 && v > (out.get(nom) || 0)) out.set(nom, Math.min(1, v)); };
  for (const e of events) switch (e.type) {
    case 'changeArme': ajouter('arme'); break;
    case 'impact': ajouter(e.bois || state && state.map && chezQui(state.map, e.x, e.y) ? 'impactBois' : 'impactBeton', .7 * baisse(state, e, PORTEE.impact)); break;
    case 'dismember': if (TETE.has(e.part)) ajouter('tete', baisse(state, e, PORTEE.coup)); else { ajouter('membre', baisse(state, e, PORTEE.coup)); ajouter('jetSang', .8 * baisse(state, e, PORTEE.corps)); } break;
    case 'hit': if (state && e.id >= 0 && e.etype !== 'brute' && !events.some(m => m.type === 'death' && m.id === e.id)) ajouter(e.etype === 'pillard' ? 'hurt' : 'douleur', .8 * baisse(state, e, PORTEE.coup)); break;
    case 'playerHurt': if (state && state.enemies.some(z => z.atkAnim > .25 && z.type !== 'brute' && z.type !== 'pillard' && loinDe(e, z) < 3)) ajouter('morsure'); break;   // atkAnim : il vient de frapper
    case 'execCoup': if (!e.cut) ajouter('os', .9); break;
    case 'corpseSettle': ajouter('corps', .3 * baisse(state, e, PORTEE.corps)); break;
    case 'releveZombie': ajouter('releve', baisse(state, e, PORTEE.rale)); break;
    case 'geantRamasse': ajouter('raleGeant', baisse(state, e, PORTEE.coup)); break;
    case 'geantLance': ajouter('jetGeant', baisse(state, e, PORTEE.coup)); break;
    case 'impactLance': ajouter('corps', baisse(state, e, PORTEE.coup)); ajouter('os', .7 * baisse(state, e, PORTEE.coup)); break;
    case 'spitHit': ajouter('acide', .7 * baisse(state, e, PORTEE.impact)); break;
    case 'grenadeThrow': ajouter('goupille'); break;
    case 'joueurATerre': ajouter('aTerre'); break;
  }
  return [...out];
}

// ---------- fond de la carte ----------
const CARTES = { arena: 'arene', duel: 'arene', stand: 'arene', city: 'bressuire', suburbs: 'banlieue', stripmall: 'stripmall', tripledeckers: 'triple', downtown: 'centre', port: 'port', abri: 'refuge' };
const ZONES = { etage: 'hopital', morgue: 'hopital', quai: 'arene' };
export function lieu(state) {
  const { map, player: p } = state, z = map.zones ? map.zones[zoneEn(map, p.x, p.y)] : null;
  if (z && z.maison && z.id === 'cave') return { fond: 'cave', dedans: true };
  if (z && ZONES[z.id] && !z.maison) return { fond: ZONES[z.id], dedans: true };
  if (z && z.maison || !p.toit && chezQui(map, p.x, p.y)) return { fond: 'interieur', dedans: true, dehors: CARTES[map.id] };
  return { fond: CARTES[map.id] || null, dedans: false };
}
export function ambiances(state) {
  const l = lieu(state), nuit = state.rogue && state.rogue.nuit && !state.rogue.abri, out = [];
  if (l.fond) out.push(['amb-' + l.fond, nuit && !l.dedans ? .5 : 1]);
  if (l.dehors) out.push(['amb-' + l.dehors, .25]);   // la rue, à travers les murs
  let feu = 0; for (const c of state.cars || []) if (c.burnT > 0) feu = Math.max(feu, baisse(state, c, PORTEE.feu));
  if (feu > .03) out.push(['voitureFeu', feu]);
  return out;
}

// ---------- pas, râles, chien, bruits au loin ----------
// Unités parcourues entre deux pas et volume, selon l'allure.
const PAS = { course: [62, 1], marche: [40, .55], accroupi: [28, .22] };
const PAS_GEANT = 46;
export function solSous(state, p) {
  const { map } = state, c = Math.floor(p.x / map.tile), r = Math.floor(p.y / map.tile), t = map.grid[r * map.cols + c];
  if ((state.flaques || []).some(q => q.sorte === 'eau' && Math.hypot(q.x - p.x, q.y - p.y) < q.r) || t === EAU) return 'pasFlaque';
  if (p.toit) return 'pasBeton';
  if (t === HERBE || t === BOIS) return 'pasHerbe';
  if (t === CARRELAGE) return 'pasCarrelage';
  if (t === SOL && chezQui(map, p.x, p.y)) return 'pasBois';
  return 'pasBeton';
}
export function createSonsVivants(alea = Math.random) {
  let traces = [], armes = new WeakMap(), geants = new WeakMap(), rale = 2, loin = 15, souffleChien = 6;
  return {
    reset() { traces = []; armes = new WeakMap(); geants = new WeakMap(); rale = 2; loin = 15; souffleChien = 6; },
    avancer(state, dt) {
      const out = [], p0 = state.player;
      for (const [i, p] of (state.joueurs || [p0]).entries()) {
        const tr = traces[i] || (traces[i] = { x: p.x, y: p.y, d: 0 }), d = Math.hypot(p.x - tr.x, p.y - tr.y); tr.x = p.x; tr.y = p.y;
        if (!p.moving || p.saut || p.exec || d > 40) { tr.d = Math.max(tr.d, 20); continue; }   // le premier pas s'entend vite
        const [pas, v] = PAS[p.accroupi ? 'accroupi' : p.marche ? 'marche' : 'course'];
        if ((tr.d += d) >= pas) { tr.d %= pas; out.push([solSous(state, p), v]); }
      }
      const proches = state.enemies.filter(e => !e.dead && !e.gisant && e.type !== 'pillard' && e.etat !== 'dort' && loinDe(p0, e) < PORTEE.rale);
      for (const e of proches) {
        const g = e.type === 'brute', leve = e.frappeT > 0; if (leve && !armes.get(e)) out.push([g ? 'raleGeant' : 'cri', baisse(state, e, PORTEE.coup)]); armes.set(e, leve);   // il arme son coup : le cri prévient
        if (!g) continue;
        const q = geants.get(e) || { x: e.x, y: e.y, d: 0 }; q.d += Math.hypot(e.x - q.x, e.y - q.y); q.x = e.x; q.y = e.y; geants.set(e, q);
        if (q.d >= PAS_GEANT) { q.d %= PAS_GEANT; out.push(['pasGeant', baisse(state, e, PORTEE.rale)]); }
      }
      if ((rale -= dt) <= 0) {
        rale = Math.max(1.1, 4 - proches.length * .15) + alea() * 2;
        if (proches.length) { const e = proches[Math.floor(alea() * proches.length)]; out.push([e.type === 'brute' ? 'raleGeant' : e.crawl ? 'rampant' : e.type === 'runner' ? 'coureur' : 'rale', baisse(state, e, PORTEE.rale) * (e.type === 'brute' ? 1 : .85)]); }
      }
      if ((loin -= dt) <= 0) { loin = 25 + alea() * 35; if (!(state.rogue && state.rogue.abri) && !lieu(state).dedans) out.push([LOIN[Math.floor(alea() * LOIN.length)], .6 + alea() * .4]); }
      const c = state.chien;
      if (c && (souffleChien -= dt) <= 0) { souffleChien = 7 + alea() * 8; if (!c.mange) out.push([c.cible != null ? 'grogneChien' : 'halete', baisse(state, c, PORTEE.chien)]); }
      return out.filter(([, v]) => v > .03);
    },
  };
}
