// Mode roguelite : exécutions au corps à corps (docs/game-design/chevrotine-roguelite.md, section 5). Pur.
// LT + RB (weapons.js : assassiner) sur un zombie qui n'est pas encore alerté, ou à terre, lance une courte mise à mort qui dépend de l'arme.
// De face aussi, tant qu'il n'a pas réagi (furtif.js : VUE.vuS) et SURSAUT s après : il est empoigné et retourné. Sans coup de feu ni bruit.
//   egorge   (couteau)              : saisi par-derrière, la gorge tranchée ; il gicle, puis s'effondre à genoux ;
//   decapite (katana)               : un seul coup à plat, la tête vole ; le corps reste debout un instant ;
//   fend     (hache)                : à deux mains au-dessus de la tête, le fer reste dans le crâne, puis il l'arrache ;
//   matraque (batte)                : un coup à la nuque le couche, deux autres lui écrasent la tête au sol ;
//   crochete (pied-de-biche)        : le crochet planté dans le crâne, puis arraché en arrière ;
//   etrangle (barre)                : la barre en travers de la gorge, tirée à deux mains jusqu'à ce que ça craque ;
//   pommeau  (armes de poing)       : tenu par l'épaule, deux coups de crosse à la tempe ;
//   nuque    (armes d'épaule)       : un coup de crosse à la nuque le couche, la crosse retombe sur la tête ;
//   à terre : plante (couteau, katana : un genou au sol, deux coups de pointe), acheve (hache : deux coups de haut en bas),
//   golf (batte : un grand coup de bas en haut, la tête s'envole), arrache (pied-de-biche : planté, puis levier), empale (barre : à la verticale),
//   crosseSol (armes de poing : un genou au sol, trois coups de crosse), pilon (armes d'épaule : la crosse en pilon, deux fois).
// Chaque arme en a plusieurs (PAR_ARME), jouées à tour de rôle, dans l'ordre de la liste :
//   rein (couteau : ceinturé, trois coups dans les reins), tempe (couteau : la lame dans la tempe), cloue (à deux mains dans le crâne) ;
//   transperce (katana : au travers du corps, puis arraché), fauche (katana : les jambes, puis la pointe), billot (katana, hache : la tête tranchée au sol) ;
//   hachoir (hache : deux coups dans le cou, la tête tombe), jarret (hache, barre : derrière le genou, puis le crâne) ;
//   homerun (batte : la tête s'envole), uppercut (batte : le dos, puis de bas en haut), bouillie (batte, pied-de-biche, barre : quatre coups secs au sol) ;
//   croc (pied-de-biche : tiré au sol par le cou), machoire (pied-de-biche : la mâchoire arrachée), embroche (barre : empalé et soulevé) ;
//   visage (armes de poing : trois coups de crosse), culbute (armes de poing : jeté à terre, puis la crosse), cognee (un seul grand coup au sol) ;
//   garrot (armes d'épaule : le canon en travers de la gorge), estoc (armes d'épaule : le canon dans le dos, la crosse sous le menton), enfonce (la crosse, trois fois).
// Duel (PAR_ARME_DUEL) : l'adversaire est toujours à terre, et chaque arme sert vraiment ; les armes à feu tirent (tire : lesquels des coups sont des tirs) :
//   coupDeGrace (armes de poing : debout, le bras tendu vers la tête), genouTir (un genou au sol, le canon sur le front) ;
//   boutPortant (pompe, double : les deux mains, le canon contre lui), deuxCartouches (une dans le corps, il réarme, une dans la tête) ;
//   fusille (fusils : épaulé vers le sol, puis la culasse), crosseTir (un coup de crosse, l'arme retournée, le tir) ;
//   cloueSol (katana : à deux mains au travers du corps, tourné, arraché d'un grand geste), egorgeSol (couteau : tête relevée par les cheveux, la gorge).
// p.exec : { e (la victime, tenue : e.enExec), genre, t (s), k (prochain coup), arme, ang } ; p.execT : s restantes. Le héros ne
// bouge plus et ne pare rien, mais la victime meurt même s'il est frappé. Dessin : render/execPose.js, sur les mêmes durées.
// Événements : execution { x, y, z0, id, weapon, genre, ang } au départ ; execCoup { x, y, z0, id, etype, weapon, genre, ang, cut,
//   sol, final } à chaque coup qui porte ; puis death { …, execution: true }.
import { WEAPONS } from './config.js';
import { killEnemy } from './game.js';
import { spawnGib, loseHead } from './gibs.js';
import { chuter } from './ragdoll.js';
import { user } from './weapons.js';
import { achever } from './duel.js';
import { chevrotine } from './duelCorps.js';

// duree : s où le héros est pris ; coups : instants où ils portent ; mort : instant où la victime est lâchée et meurt ;
// dist : où il se place, du centre de la victime debout ou de la tête de celle qui est à terre ; sol : la victime est à terre.
// distSol : sa place une fois qu'elle est tombée ; couche : le premier coup la jette à terre ; broie : le crâne éclate au dernier coup ; tranche : la tête
// s'envole au dernier coup ; reac : ce que fait son corps (characters.js : REACTIONS), 'saisi' dès le début, les autres au premier coup.
export const GENRES = {
  egorge: { duree: 1.05, coups: [.4], mort: .85, dist: 13, reac: 'saisi', gicle: true },
  decapite: { duree: .85, coups: [.3], mort: .7, dist: 28, tranche: true },
  fend: { duree: 1.05, coups: [.42], mort: .85, dist: 23, reac: 'crane' },
  matraque: { duree: 1.4, coups: [.2, .8, 1.14], mort: 1.14, dist: 30, couche: true, broie: true },
  plante: { duree: .95, coups: [.34, .66], mort: .66, dist: 20, sol: true },
  acheve: { duree: .95, coups: [.34, .7], mort: .7, dist: 27, sol: true, broie: true },
  crochete: { duree: 1.1, coups: [.32, .78], mort: .78, dist: 26, reac: 'crane', broie: true },
  etrangle: { duree: 1.3, coups: [1.02], mort: 1.02, dist: 13, reac: 'saisi' },
  pommeau: { duree: 1, coups: [.3, .66], mort: .66, dist: 18, reac: 'saisi' },
  nuque: { duree: 1.25, coups: [.26, .96], mort: .96, dist: 26, couche: true, broie: true },
  golf: { duree: 1, coups: [.52], mort: .52, dist: 27, sol: true, tranche: true },
  arrache: { duree: 1.1, coups: [.32, .8], mort: .8, dist: 25, sol: true, broie: true },
  empale: { duree: 1, coups: [.36, .72], mort: .72, dist: 17, sol: true, broie: true },
  crosseSol: { duree: 1.1, coups: [.3, .56, .84], mort: .84, dist: 20, sol: true, broie: true },
  pilon: { duree: 1, coups: [.36, .74], mort: .74, dist: 17, sol: true, broie: true },

  rein: { duree: 1.05, coups: [.26, .46, .72], mort: .72, dist: 14, reac: 'saisi' },
  tempe: { duree: .98, coups: [.34], mort: .74, dist: 15, reac: 'crane' },
  cloue: { duree: .92, coups: [.42], mort: .42, dist: 18, sol: true, broie: true },
  transperce: { duree: 1.15, coups: [.3, .84], mort: .84, dist: 25, reac: 'embroche' },
  fauche: { duree: 1.25, coups: [.28, .92], mort: .92, dist: 28, distSol: 20, couche: true },
  billot: { duree: 1, coups: [.46], mort: .46, dist: 27, sol: true, tranche: true },
  hachoir: { duree: 1.15, coups: [.28, .8], mort: .8, dist: 26, reac: 'crane', tranche: true },
  jarret: { duree: 1.25, coups: [.26, .94], mort: .94, dist: 27, couche: true, broie: true },
  homerun: { duree: 1.05, coups: [.5], mort: .74, dist: 29, tranche: true },
  uppercut: { duree: 1.15, coups: [.27, .8], mort: .8, dist: 28, reac: 'torse', broie: true },
  bouillie: { duree: 1.2, coups: [.24, .48, .72, .98], mort: .98, dist: 27, sol: true, broie: true },
  croc: { duree: 1.25, coups: [.24, .92], mort: .92, dist: 27, couche: true, broie: true },
  machoire: { duree: 1.05, coups: [.28, .74], mort: .74, dist: 21, reac: 'saisi', broie: true },
  embroche: { duree: 1.25, coups: [.32, .94], mort: .94, dist: 24, reac: 'embroche' },
  visage: { duree: 1.1, coups: [.2, .42, .74], mort: .74, dist: 18, reac: 'saisi', broie: true },
  culbute: { duree: 1.3, coups: [.24, .94], mort: .94, dist: 18, distSol: 20, couche: true, broie: true },
  cognee: { duree: .95, coups: [.44], mort: .44, dist: 20, sol: true, broie: true },
  garrot: { duree: 1.3, coups: [1], mort: 1, dist: 13, reac: 'saisi' },
  estoc: { duree: 1.1, coups: [.24, .74], mort: .74, dist: 25, reac: 'torse', broie: true },
  coupDeGrace: { duree: 1, coups: [.46], mort: .46, dist: 27, sol: true, tire: [0] },
  genouTir: { duree: 1.15, coups: [.56], mort: .56, dist: 23, sol: true, tire: [0] },
  boutPortant: { duree: 1.15, coups: [.5], mort: .5, dist: 28, sol: true, broie: true, tire: [0] },
  deuxCartouches: { duree: 1.4, coups: [.28, .9], mort: .9, dist: 29, sol: true, broie: true, tire: [0, 1] },
  fusille: { duree: 1.25, coups: [.5], mort: .5, dist: 31, sol: true, tire: [0] },
  crosseTir: { duree: 1.35, coups: [.3, .9], mort: .9, dist: 24, sol: true, tire: [1] },
  cloueSol: { duree: 1.25, coups: [.42, .92], mort: .92, dist: 21, sol: true },
  egorgeSol: { duree: 1.2, coups: [.64], mort: .64, dist: 19, sol: true, gicle: true },
  enfonce: { duree: 1.15, coups: [.28, .54, .88], mort: .88, dist: 17, sol: true, broie: true },
};
// Par arme : [debout, à terre] ; les armes à feu, selon leur place.
const POING = [['pommeau', 'visage', 'culbute'], ['crosseSol', 'cognee']], EPAULE = [['nuque', 'garrot', 'estoc'], ['pilon', 'enfonce']];
export const PAR_ARME = {
  couteau: [['egorge', 'rein', 'tempe'], ['plante', 'cloue']], katana: [['decapite', 'transperce', 'fauche'], ['plante', 'billot']], hache: [['fend', 'hachoir', 'jarret'], ['acheve', 'billot']],
  bat: [['matraque', 'homerun', 'uppercut'], ['golf', 'bouillie']], pied: [['crochete', 'croc', 'machoire'], ['arrache', 'bouillie']], barre: [['etrangle', 'embroche', 'jarret'], ['empale', 'bouillie']],
  pistol: POING, dual: POING, m1911: POING, deagle: POING, double: EPAULE, shotgun: EPAULE, autoshotgun: EPAULE,
};
const FEU_POING = ['coupDeGrace', 'genouTir'], POMPE = ['boutPortant', 'deuxCartouches'], FUSIL = ['fusille', 'crosseTir'];
export const PAR_ARME_DUEL = { pistol: FEU_POING, m1911: FEU_POING, deagle: FEU_POING, spas: POMPE, double: POMPE, verrou: FUSIL, sniper: FUSIL, katana: ['cloueSol', 'plante'], couteau: ['egorgeSol', 'cloue', 'plante'] };
export const SURSAUT = .5;                           // s : alerté, il met ce temps à réagir ; on peut encore le saisir
const GLISSE = 14;                                   // 1/s : il se met en place sans saut
const ARRET = .07, ARRET_FINAL = .15;                // s où le monde se fige sur un coup

const aTerre = e => !!(e.crawl || e.chute || e.auSol > 0);
// n : combien d'assassinats de cette sorte déjà faits ; la liste tourne, on ne revoit jamais deux fois de suite la même.
export function genreExecution(arme, e, n = 0, duel = false) { const l = duel && PAR_ARME_DUEL[arme] || (PAR_ARME[arme] || EPAULE)[aTerre(e) ? 1 : 0]; return l[n % l.length]; }
export const executable = (state, e) => !!state.rogue && !e.dead && !e.tenu && !e.enExec && !e.marches && !e.masque && e.type !== 'brute' && (aTerre(e) || e.etat && (e.etat !== 'alerte' || state.time - e.alerteT < SURSAUT));

// Où frapper : la tête du corps tombé, celle du rampant (son point simulé ; un joueur à terre, lui, a la tête devant), ou la victime debout.
const TETE_JOUEUR = 25;                              // unités
const tete = e => (e.chute ? e.chute.pts[0] : e.agonie ? { x: e.x + Math.cos(e.angle) * TETE_JOUEUR * (e.agonie.dos ? -1 : 1), y: e.y + Math.sin(e.angle) * TETE_JOUEUR * (e.agonie.dos ? -1 : 1) } : e);   // sur le dos : les pieds devant

export function commencerExecution(state, e, arme) {
  const p = state.player, M = state.rogue || state.duel, vus = M.execVus || (M.execVus = {}), cle = arme + (aTerre(e) ? ' sol' : ''), genre = genreExecution(arme, e, vus[cle] || 0, !!state.duel), G = GENRES[genre];
  vus[cle] = (vus[cle] || 0) + 1;
  p.exec = { e, genre, t: 0, k: 0, arme, ang: Math.atan2(e.y - p.y, e.x - p.x) };
  p.execT = G.duree; p.soin = null; p.angle = p.exec.ang;
  e.enExec = genre; e.execute = true; e.kvx = e.kvy = 0;
  e.frappeT = 0; if (e.chute) { e.chute.jeu = null; e.auSol = 9; }   // il se relevait : il retombe
  state.events.push({ type: 'execution', x: e.x, y: e.y, z0: e.z0 || 0, id: e.id, weapon: arme, genre, ang: p.exec.ang });
}

function coup(state, x, G) {
  const { e, genre } = x, t = tete(e), n = x.k++, final = x.k === G.coups.length, sol = aTerre(e), tir = !!G.tire && G.tire.includes(n), arrache = !state.duel || chevrotine(x.arme);
  e.hitAng = x.ang;
  state.arret = Math.max(state.arret || 0, final ? ARRET_FINAL : ARRET);
  if (tir) state.events.push({ type: 'shot', x: t.x - Math.cos(x.ang) * 8, y: t.y - Math.sin(x.ang) * 8, weapon: x.arme, ang: x.ang });   // la flamme part du canon (fx.js) ; aucune balle
  state.events.push({ type: 'execCoup', x: t.x, y: t.y, z0: e.z0 || 0, id: e.id, etype: e.type, weapon: x.arme, genre, ang: x.ang, cut: !!WEAPONS[x.arme].cut, sol, final, cote: final && !!G.tranche && !sol, gicle: !!G.gicle, tir });
  if (final && G.tranche && arrache && !e.headless) { e.hitAng = x.ang + Math.PI / 2; e.coupe = 1; loseHead(state, e); e.coupe = 0; e.hitAng = x.ang; }   // la tête part du côté de la lame
  if (G.couche && n === 0 && !aTerre(e)) { chuter(state, e); e.auSol = 9; }
  if (final && G.broie && arrache && !e.headless) {              // le crâne éclate
    e.headless = true;
    const ici = { ...e, x: t.x, y: t.y };
    for (let i = 0; i < 4; i++) spawnGib(state, ici, 'chunk', .7);
    state.events.push({ type: 'dismember', part: 'crane', side: null, x: t.x, y: t.y, id: e.id, etype: e.type, ang: x.ang, crawl: true, z0: e.z0 || 0 });
  }
}

// Une fois par pas, pour le héros en cours (game.js : updatePlayer, avant les murs).
export function avancerExecution(state, p, dt) {
  const x = p.exec; if (!x) return;
  const G = GENRES[x.genre], { e } = x;
  x.t += dt; p.execT = Math.max(0, G.duree - x.t);
  p.moving = false;
  const mort = () => e.dead || x.fini;               // fini : un joueur achevé (duelCorps.js)
  if (!mort()) {
    const t = tete(e), f = 1 - Math.exp(-GLISSE * dt);
    if (aTerre(e) && Math.hypot(t.x - p.x, t.y - p.y) > 4) x.ang = Math.atan2(t.y - p.y, t.x - p.x);
    const px = p.x, py = p.y, dist = !G.sol && aTerre(e) ? G.distSol ?? G.dist : G.dist;
    p.x += (t.x - Math.cos(x.ang) * dist - p.x) * f; p.y += (t.y - Math.sin(x.ang) * dist - p.y) * f;
    p.moving = dt > 0 && Math.hypot(p.x - px, p.y - py) / dt > 40;   // il fait les pas
    if (!aTerre(e) && !state.duel) e.ang += Math.atan2(Math.sin(x.ang - e.ang), Math.cos(x.ang - e.ang)) * f;   // il lui tourne bien le dos
  }
  p.angle = x.ang;
  if (!mort()) {
    while (x.k < G.coups.length && x.t >= G.coups[x.k]) coup(state, x, G);
    if (x.t >= G.mort) {
      e.doux = !e.chute; e.mortMode = aTerre(e) ? null : 'genoux'; e.hitAng = x.ang;
      if (state.duel) { x.fini = true; achever(state, e, p, x.arme); } else killEnemy(state, e, WEAPONS[x.arme].cut ? 'blade' : 'melee', x.arme);
      e.enExec = null;
    }
  }
  if (x.t >= G.duree || (mort() && x.t < G.mort)) { p.exec = null; p.execT = 0; user(state, x.arme); }   // tué par autre chose : il est libre
}
