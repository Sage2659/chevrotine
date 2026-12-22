// Mode roguelite : exécutions au corps à corps (docs/game-design/chevrotine-roguelite.md, section 5). Pur.
// Frapper un zombie qui n'est pas alerté, dans son dos, ou un zombie à terre, lance une courte mise à mort qui dépend de l'arme :
//   egorge   (couteau)              : saisi par-derrière, la gorge tranchée ; il gicle, puis s'effondre à genoux ;
//   decapite (katana)               : un seul coup à plat, la tête vole ; le corps reste debout un instant ;
//   fend     (hache)                : à deux mains au-dessus de la tête, le fer reste dans le crâne, puis il l'arrache ;
//   matraque (batte, pied, barre)   : un coup à la nuque le couche, deux autres lui écrasent la tête au sol ;
//   plante   (lames, zombie à terre): un genou au sol, deux coups de pointe ;
//   acheve   (autres, à terre)      : deux coups de haut en bas sur la tête.
// p.exec : { e (la victime, tenue : e.enExec), genre, t (s), k (prochain coup), arme, ang } ; p.execT : s restantes. Le héros ne
// bouge plus et ne pare rien, mais la victime meurt même s'il est frappé. Dessin : render/execPose.js, sur les mêmes durées.
// Événements : execution { x, y, z0, id, weapon, genre, ang } au départ ; execCoup { x, y, z0, id, etype, weapon, genre, ang, cut,
//   sol, final } à chaque coup qui porte ; puis death { …, execution: true }.
import { WEAPONS } from './config.js';
import { killEnemy } from './game.js';
import { spawnGib, loseHead } from './gibs.js';
import { chuter } from './ragdoll.js';
import { user } from './weapons.js';
import { dansLeDos } from './furtif.js';

// duree : s où le héros est pris ; coups : instants où ils portent ; mort : instant où la victime est lâchée et meurt ;
// dist : où il se place, du centre de la victime debout ou de la tête de celle qui est à terre ; sol : la victime est à terre.
export const GENRES = {
  egorge: { duree: 1.05, coups: [.4], mort: .85, dist: 13 },
  decapite: { duree: .85, coups: [.3], mort: .7, dist: 28 },
  fend: { duree: 1.05, coups: [.42], mort: .85, dist: 23 },
  matraque: { duree: 1.4, coups: [.2, .8, 1.14], mort: 1.14, dist: 30 },
  plante: { duree: .95, coups: [.34, .66], mort: .66, dist: 20, sol: true },
  acheve: { duree: .95, coups: [.34, .7], mort: .7, dist: 27, sol: true },
};
const GLISSE = 14;                                   // 1/s : il se met en place sans saut
const ARRET = .07, ARRET_FINAL = .15;                // s où le monde se fige sur un coup

const aTerre = e => !!(e.crawl || e.chute || e.auSol > 0);
export function genreExecution(arme, e) {
  const lame = WEAPONS[arme].cut && arme !== 'hache';
  if (aTerre(e)) return lame ? 'plante' : 'acheve';
  return arme === 'couteau' ? 'egorge' : arme === 'katana' ? 'decapite' : arme === 'hache' ? 'fend' : 'matraque';
}
export const executable = (state, e, p) => !!state.rogue && !e.dead && !e.tenu && !e.enExec && e.type !== 'brute' && (aTerre(e) || (e.etat !== 'alerte' && dansLeDos(e, p)));

// Où frapper : la tête du corps tombé, celle du rampant (son point simulé), ou la victime debout.
const tete = e => (e.chute ? e.chute.pts[0] : e);

export function commencerExecution(state, e, arme) {
  const p = state.player, genre = genreExecution(arme, e), G = GENRES[genre];
  p.exec = { e, genre, t: 0, k: 0, arme, ang: Math.atan2(e.y - p.y, e.x - p.x) };
  p.execT = G.duree; p.soin = null; p.angle = p.exec.ang;
  e.enExec = genre; e.execute = true; e.kvx = e.kvy = 0;
  if (e.chute) { e.chute.jeu = null; e.auSol = 9; }   // il se relevait : il retombe
  state.events.push({ type: 'execution', x: e.x, y: e.y, z0: e.z0 || 0, id: e.id, weapon: arme, genre, ang: p.exec.ang });
}

function coup(state, x, G) {
  const { e, genre } = x, t = tete(e), n = x.k++, final = x.k === G.coups.length, sol = aTerre(e);
  e.hitAng = x.ang;
  state.arret = Math.max(state.arret || 0, final ? ARRET_FINAL : ARRET);
  state.events.push({ type: 'execCoup', x: t.x, y: t.y, z0: e.z0 || 0, id: e.id, etype: e.type, weapon: x.arme, genre, ang: x.ang, cut: !!WEAPONS[x.arme].cut, sol, final });
  if (genre === 'decapite') { e.hitAng = x.ang + Math.PI / 2; e.coupe = 1; loseHead(state, e); e.coupe = 0; e.hitAng = x.ang; }   // la tête part du côté de la lame
  if (genre === 'matraque' && n === 0) { chuter(state, e); e.auSol = 9; }
  if (final && (genre === 'matraque' || genre === 'acheve') && !e.headless) {   // le crâne éclate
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
  if (!e.dead) {
    const t = tete(e), f = 1 - Math.exp(-GLISSE * dt);
    if (aTerre(e) && Math.hypot(t.x - p.x, t.y - p.y) > 4) x.ang = Math.atan2(t.y - p.y, t.x - p.x);
    const px = p.x, py = p.y;
    p.x += (t.x - Math.cos(x.ang) * G.dist - p.x) * f; p.y += (t.y - Math.sin(x.ang) * G.dist - p.y) * f;
    p.moving = dt > 0 && Math.hypot(p.x - px, p.y - py) / dt > 40;   // il fait les pas
    if (!aTerre(e)) e.ang += Math.atan2(Math.sin(x.ang - e.ang), Math.cos(x.ang - e.ang)) * f;   // il lui tourne bien le dos
  }
  p.angle = x.ang;
  if (!e.dead) {
    while (x.k < G.coups.length && x.t >= G.coups[x.k]) coup(state, x, G);
    if (x.t >= G.mort) {
      e.doux = !e.chute; e.mortMode = aTerre(e) ? null : 'genoux'; e.hitAng = x.ang;
      killEnemy(state, e, WEAPONS[x.arme].cut ? 'blade' : 'melee', x.arme);
      e.enExec = null;
    }
  }
  if (x.t >= G.duree || (e.dead && x.t < G.mort)) { p.exec = null; p.execT = 0; user(state, x.arme); }   // tué par autre chose : il est libre
}
