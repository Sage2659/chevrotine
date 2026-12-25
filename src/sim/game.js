// Simulation de jeu pure (aucun DOM, aucun Three.js). Toute l'aléatoire passe par `rng`.
// Logique reprise de l'ancien index.html : update, spawnEnemy, hurtEnemy, killEnemy, explode, fire.
import { WEAPONS, WEAPON_LIST, ETYPES, KB_MASS } from './config.js';
import { dansParoi, isSolid, isWall } from './arena.js';
import { abattre, effondrer, suivreChutes } from './mortHeros.js';
import { createField, computeField, fieldStep } from './field.js';
import { createArsenal, selectWeapon, cycleWeapon, echangerArme, suivreArme, fire, monterLaser, recharger, reglerLaser, tickWeapons, assassiner } from './weapons.js';
import { addScore, checkUnlocks, registerKill, updateCombo } from './score.js';
import { rollLimbs, dismemberDead, blastGibs, updateGibs, loseLeg, loseHead } from './gibs.js';
import { createTas, spawnRagdoll, updateRagdolls, pushRagdolls, groundAt, chuter, relever, mourirAuSol, seRelever, mourirEnMarionnette } from './ragdoll.js';
import { DUREES } from './marionnette.js';
import { arreterRalenti, avancerRalenti, lancerRalenti } from './ralenti.js';
import { calmerVoitures, blastCars, carAtXY, createCars, damageCar, updateCars } from './cars.js';
import { GRENADES_DEPART, GRENADES_MAX, lancerGrenade, ramasserGrenade, tenirGrenade, updateGrenades } from './grenades.js';
import { createChien, updateChien } from './chien.js';
import { geantLance, updateLancers } from './lancer.js';
import { sursis } from './base.js';
import { defibriller } from './elements.js';
import { centre, incarner, plusProche, tomber, reanimer, rejoindre, retenir } from './coop.js';
import { initRogue, updateRogue, allureRogue, actionsRogue, decouvrir, entendre } from './rogue.js';
import { percevoir, alerter } from './furtif.js';
import { avancerExecution } from './executions.js';
import { arrete, memeNiveau } from './couvert.js';
import { agirPillard, mordre, mortPillard, proieDe } from './pillards.js';
import { dormir } from './dormeurs.js';
import { EMPLACEMENTS, mainsNues, portee } from './inventaire.js';
import { avancerPied, corpsACorps, coupDePied, porter } from './porter.js';
import { lancerArme, updateJets } from './jets.js';
import { encaisse } from './progres.js';
import { allureLibre, faucher, passeSous } from './glisse.js';
import { concentrer, noterDegats, tempsHeros } from './nettoyage.js';
import { updateChocs } from './chocs.js';
import { pointAssaut } from './siege.js';
import { balleArretee, balleTraverse, battantEn, forcer } from './casse.js';
import { PORTE } from './chantier.js';
import { chezQui } from './interieurs.js';
import { aborder, avancer, escalader, gravir, pied as piedDe } from './marches.js';
import { devierBalle } from './parade.js';
import { blesser, commandesDuel, entreesDuel, initDuel, toucherDuel, updateDuel } from './duel.js';
import { percerParoi } from './parois.js';
import { memeZone, parLEscalier, suivre, zoneEn } from './zones.js';

export const DT_MAX = 0.05;
export const PLAYER_R = 14, PLAYER_SPEED = 205, PLAYER_HP = 100;
export const BARREL_R = 12, EXPLOSION_R = 125, EXPLOSION_DMG = 150;
export const REGEN_DELAY = 4, REGEN_RATE = 3;
export const MAX_VIVANTS = 50, KV_MAX = 1100;       // vivants en même temps ; les autres ennemis de la vague attendent
export const BRULURE_S = 2.5;
export const MAX_PICKUPS = 6, PICKUP_LIFE = 20, ATTACK_DELAY = .9, CRAWL_ATTACK_DELAY = 1.2;
// Ville (map.spawnMode 'roam') : un ennemi hors de l'écran, à plus de LOIN_CASES (davantage sur un très grand écran, où l'on
// apparaît plus loin) ou hors du champ depuis PERDU_S d'affilée, est déplacé à un point d'apparition, tel qu'il est.
export const LOIN_CASES = 45, PERDU_S = 6;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Ennemis de la vague n.
export const vagueTaille = n => 6 + 4 * n;
// Poids des types dans une vague. Les classiques pèsent double et les brutes moitié de l'ancien tirage (10 et wave × .6) ;
// la vague grandit d'autant (tailleVague) : en moyenne, deux fois plus de classiques, deux fois moins de brutes, autant des autres.
// Nuée (toutes les NUEE vagues) : deux fois plus de classiques, autant des autres ; la vague grandit d'autant.
export const NUEE = 5, estNuee = wave => wave > 0 && wave % NUEE === 0;
// Manche sur mesure (menu développeur) : seulement les types cochés. Un type pas encore de cette vague prend son poids
// de la vague 10, pour qu'on puisse avoir des géants dès la première.
const POIDS_DEV = { zombie: 20, runner: 11, spitter: 6, brute: 3 };
export function typesVague(state) {
  const t = poidsVague(state.wave), coches = state.dev && state.dev.types;
  if (!coches || !coches.length) return t;
  return coches.map(k => [k, (t.find(x => x[0] === k) || [k, POIDS_DEV[k]])[1]]);
}
export function poidsVague(wave) {
  const t = [['zombie', estNuee(wave) ? 40 : 20]];
  if (wave >= 2) t.push(['runner', 1 + wave]);
  if (wave >= 4) t.push(['spitter', 1 + wave * .5]);
  if (wave >= 5) t.push(['brute', wave * .3]);
  return t;
}
export function tailleVague(wave) {
  const ancien = 10 + (wave >= 2 ? 1 + wave : 0) + (wave >= 4 ? 1 + wave * .5 : 0) + (wave >= 5 ? wave * .6 : 0);
  return Math.round(vagueTaille(wave) * poidsVague(wave).reduce((s, t) => s + t[1], 0) / ancien);
}

export function knockbackSpeed(dmg, kb) { return Math.min(700, dmg * kb * 3.5); }

export function createGame(map, rng = Math.random) {
  const ville = map.spawnMode === 'roam';
  const state = {
    map, rng, time: 0,
    player: { x: map.start[0], y: map.start[1], r: PLAYER_R, angle: 0, hp: PLAYER_HP, walk: 0, moving: false, weapon: 'pistol', dispersion: 1, lastHit: -99, z0: 0, grenades: GRENADES_DEPART, grenadeCd: 0, rvx: 0, rvy: 0 },   // dispersion : weapons.js ; grenades : grenades.js
    grenades: [],
    enemies: [], chutes: [], projetes: [], bullets: [], eshots: [], gibs: [],   // eshots : crachats acides ; gibs : morceaux (gibs.js)
    // barils : ceux de la carte (le rendu les masque par indice). Un baril explosé reste dans la liste
    // (exploded: true). fuse < 0 : éteint ; sinon secondes avant l'explosion.
    barrels: map.barrels.map(([x, y]) => ({ x, y, r: BARREL_R, fuse: -1, exploded: false })),
    cars: createCars(map),   // voitures garées, à neuf à chaque partie (cars.js) ; vide dans l'arène
    corpses: [], tas: createTas(map), corpsT: 0,   // corps physiques et leur relief (ragdoll.js)
    events: ville ? [{ type: 'start' }] : [],
    wave: 0, toSpawn: 0, inBreak: true, breakT: ville ? 4 : 2.2, spawnTimer: 0, spawnInterval: 1.2,
    score: 0, kills: 0, over: false, arret: 0,
    // Absents d'une partie ordinaire, écrits exprès : nouvellePartie (restart.js) recopie cet état par-dessus l'ancien.
    duel: null, rogue: null, conteneurs: null, dev: null,   // mode roguelite (rogue.js) ; manche sur mesure (menu développeur)
    casse: null, elements: null, flammes: null, flaques: null, impacts: null,   // roguelite : ce qui casse, éléments de la carte, feux et flaques
    jets: [],                              // armes lancées (jets.js)
    laser: { niveau: 0, actif: true },   // visée laser (weapons.js)
    tempo: 1,                            // vitesse de tout le jeu, tirs exceptés (config.js : TEMPO, posé par restart.js)
    echelleTemps: 1, ralentiT: -1,       // ralenti du dernier ennemi (ralenti.js)
    arsenal: createArsenal(), combo: 0, comboT: 0, maxCombo: 0,
    pickups: [], pickupT: 9,
    nextId: 1, champ: createField(map), field: null, fieldCase: -1, fieldT: 0,   // field : distances (champ.dist)
    vueL: 1920, vueH: 1080,   // étendue visible en unités (view.visibleSize), reçue par input.vueL et vueH : rien n'apparaît dedans
  };
  state.player.n = 0; state.player.arsenal = state.arsenal; state.player.laser = state.laser;
  state.joueurs = [state.player];                   // coopération : coop.js
  refreshField(state);
  state.chien = createChien(state); collideWalls(map, state.chien);   // berger allemand (chien.js)
  if (map.mode === 'roguelite') initRogue(state);   // carte générée, discrétion, fouille (rogue.js)
  if (map.mode === 'duel') initDuel(state);         // un contre un (duel.js)
  return state;
}

// Recalcule le champ de navigation depuis le joueur.
// À deux : depuis chacun des héros debout (les ennemis vont vers le plus proche).
function casesDesHeros(state) {
  const { map } = state, J = state.joueurs || [state.player], out = [];
  for (const p of J) {
    if (p.aTerre && J.length > 1) continue;
    if (p.toit) { for (const e of map.toits[p.toit - 1].echelles) out.push(caseEn(map, e.pied[0], e.pied[1])); continue; }   // sur un toit : on le rejoint par l'escalier
    const [x, y] = piedDe(p); out.push(clamp(Math.floor(y / map.tile), 0, map.rows - 1) * map.cols + clamp(Math.floor(x / map.tile), 0, map.cols - 1));
  }
  return out.length ? out : [caseEn(map, J[0].x, J[0].y)];
}
export function refreshField(state) {
  const { map } = state, cases = casesDesHeros(state), s = cases[0];
  state.field = computeField(map, s % map.cols, Math.floor(s / map.cols), { max: map.fieldMax, champ: state.champ, autres: cases.slice(1) });
  state.fieldCase = cases.join(',');
  state.fieldT = 0.2;
}
// Toutes les .2 s : le même calcul donnerait le même champ si le joueur est resté sur sa case.
function suivreChamp(state, dt) {
  state.fieldT -= dt;
  if (state.fieldT > 0) return;
  if (casesDesHeros(state).join(',') === state.fieldCase) state.fieldT = 0.2;
  else refreshField(state);
}
// Index de la case du point (x, y) ; -1 hors carte.
function caseEn(map, x, y) {
  const c = Math.floor(x / map.tile), r = Math.floor(y / map.tile);
  return c < 0 || r < 0 || c >= map.cols || r >= map.rows ? -1 : r * map.cols + c;
}

// Case pleine pour la marche : mur, bâtiment, eau, arbre… ou hors carte.
const casePleine = (map, c, r) => solidCell(map, c, r);
export function solidCell(map, c, r) {
  return c < 0 || r < 0 || c >= map.cols || r >= map.rows || isSolid(map, r * map.cols + c);
}

// La même chose en un point : un mur mince (parois.js) ne prend pas toute sa case.
export function pleinEn(map, x, y) {
  const c = Math.floor(x / map.tile), r = Math.floor(y / map.tile), q = map.parois && c >= 0 && c < map.cols && map.parois.get(r * map.cols + c);
  return q ? dansParoi(q, x, y) : solidCell(map, c, r);
}
function pousserHors(o, B) {                         // le cercle o hors du rectangle mince B, par le plus court
  const nx = clamp(o.x, B[0], B[2]), ny = clamp(o.y, B[1], B[3]), dx = o.x - nx, dy = o.y - ny, d2 = dx * dx + dy * dy;
  if (d2 >= o.r * o.r) return;
  if (d2 > 1e-4) { const d = Math.sqrt(d2), p = o.r - d; o.x += dx / d * p; o.y += dy / d * p; }
  else if (B[2] - B[0] > B[3] - B[1]) o.y = o.y < (B[1] + B[3]) / 2 ? B[1] - o.r : B[3] + o.r; else o.x = o.x < (B[0] + B[2]) / 2 ? B[0] - o.r : B[2] + o.r;
}

// Pousse un cercle {x,y,r} hors des tuiles-murs (hors carte = mur).
// Sur un toit (o.toit, couvert.js), c'est l'inverse : il ne quitte pas ce toit.
export function collideWalls(map, o) {
  if (o.saut || o.marches || o.grimpe) return;       // en l'air (trampoline, elements.js), sur un escalier (marches.js)
  const T = map.tile;
  const plein = o.toit ? (_, c, r) => c < 0 || r < 0 || c >= map.cols || r >= map.rows || map.toitDe[r * map.cols + c] !== o.toit : o.embrasures && o.embrasures.size ? (m, c, r) => casePleine(m, c, r) || o.embrasures.has(r * m.cols + c) : casePleine;   // embrasures : fenêtres cassées, que le héros enjambe (casse.js)
  for (let pass = 0; pass < 2; pass++) {
    const c0 = Math.floor((o.x - o.r) / T), c1 = Math.floor((o.x + o.r) / T);
    const r0 = Math.floor((o.y - o.r) / T), r1 = Math.floor((o.y + o.r) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (!plein(map, c, r)) continue;
      const Q = map.parois && map.parois.get(r * map.cols + c); if (Q) { for (const b of Q.rects) pousserHors(o, b); continue; }
      const B = map.portes && !o.toit && map.grid[r * map.cols + c] === PORTE ? battantEn(map, r * map.cols + c) : null;   // une porte : son battant seulement
      const rx = c * T, ry = r * T;
      const nx = B ? clamp(o.x, B[0], B[2]) : clamp(o.x, rx, rx + T), ny = B ? clamp(o.y, B[1], B[3]) : clamp(o.y, ry, ry + T);
      const dx = o.x - nx, dy = o.y - ny, d2 = dx * dx + dy * dy;
      if (d2 >= o.r * o.r) continue;
      if (d2 > 1e-4) { const d = Math.sqrt(d2), p = o.r - d; o.x += dx / d * p; o.y += dy / d * p; }
      else if (B) { if (B[2] - B[0] > B[3] - B[1]) o.y = o.y < (B[1] + B[3]) / 2 ? B[1] - o.r : B[3] + o.r; else o.x = o.x < (B[0] + B[2]) / 2 ? B[0] - o.r : B[2] + o.r; }
      else { // centre dans le mur : sortir par le côté le plus proche, en évitant les murs voisins
        const opts = [[o.x - rx, -1, 0], [rx + T - o.x, 1, 0], [o.y - ry, 0, -1], [ry + T - o.y, 0, 1]];
        opts.sort((a, b) => a[0] - b[0]);
        for (const [, sx, sy] of opts) {
          if (!plein(map, c + sx, r + sy)) {
            if (sx) o.x = sx < 0 ? rx - o.r : rx + T + o.r; else o.y = sy < 0 ? ry - o.r : ry + T + o.r;
            break;
          }
        }
      }
    }
  }
}

function collideBarrels(state, o) {
  if (o.toit) return;
  for (const b of state.barrels) {
    if (b.exploded) continue;
    const dx = o.x - b.x, dy = o.y - b.y, rr = o.r + BARREL_R, d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 1e-4) { const d = Math.sqrt(d2), p = rr - d; o.x += dx / d * p; o.y += dy / d * p; }
  }
}

// Ligne de vue dégagée, échantillonnée tous les 10 px. Tout ce qui arrête la marche la coupe, eau, haies et arbres compris
// (ancien:358) : un zombie qui « voit » fonce tout droit, il ne doit pas rester au bord de l'eau.
export function lineClear(state, x0, y0, x1, y1) {
  const { map } = state, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10);
  for (let i = 1; i < n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    const k = caseEn(map, x, y);
    if (k < 0 || isSolid(map, k)) return false;
  }
  return true;
}

// ---------- vagues ----------
// Le point du sol est-il à l'écran ? Projection de view.js, écran centré sur le joueur. marge : unités en plus tout autour ; en bas,
// la hauteur d'une brute s'y ajoute (sa tête dépasse avant ses pieds).
export function surEcran(state, x, y, marge = 40) {
  const o = centre(state), dx = x - o.x, dy = y - o.y, u = (dx - dy) * Math.SQRT1_2, v = (dx + dy) * Math.SQRT1_2 / 2;
  return Math.abs(u) < state.vueL / 2 + marge && v > -state.vueH / 2 - marge && v < state.vueH / 2 + marge + 85;
}

// Unités au sol, du joueur au milieu du bord de l'écran le plus éloigné ; les coins sont plus loin encore (surEcran).
const porteeVue = state => Math.max(state.vueL / 2, state.vueH);
// Distance au-delà de laquelle un ennemi hors de l'écran est déplacé, toujours plus loin que les points d'apparition. La minicarte
// n'en montre aucun au-delà (overlay.js).
export const distancePerdu = state => (state.map.spawnMode === 'roam' ? Math.max(LOIN_CASES * state.map.tile, porteeVue(state) + 20 * state.map.tile) : Infinity);

// Ville (ancien:1436-1446) : une case libre, reliée au joueur par le champ, juste hors de l'écran, tirée autour de lui.
// null s'il n'y en a aucune.
function pointAutour(state) {
  const { map, rng, field, champ } = state, player = centre(state), T = map.tile, R = porteeVue(state) / T;
  const bon = k => field[k] < Infinity && !surEcran(state, (k % map.cols + .5) * T, (Math.floor(k / map.cols) + .5) * T);
  const point = k => [(k % map.cols + .5) * T, (Math.floor(k / map.cols) + .5) * T];
  for (let t = 0; t < 80; t++) {
    const a = rng() * TAU, rad = R * .6 + rng() * (R * .4 + 14), k = caseEn(map, player.x + Math.cos(a) * rad * T, player.y + Math.sin(a) * rad * T);
    if (k >= 0 && bon(k)) return point(k);
  }
  // quartier fermé, tirages malchanceux : la plus proche des cases atteintes par le champ, pour que la vague ne traîne pas
  let pres = -1;
  for (let i = 0; i < champ.n; i++) { const k = champ.cases[i]; if ((pres < 0 || field[k] < field[pres]) && bon(k)) pres = k; }
  return pres < 0 ? null : point(pres);
}

export function spawnPoint(state) {
  const { map, player, rng } = state, T = map.tile;
  if (map.zones && zoneEn(map, player.x, player.y)) return parLEscalier(state);   // à l'étage, sous terre : ils arrivent par les escaliers
  if (map.spawnMode === 'roam') return pointAssaut(state) || pointAutour(state);
  const far = map.spawns.filter(([c, r]) => Math.hypot((c + .5) * T - player.x, (r + .5) * T - player.y) > 260);
  const list = far.length ? far : map.spawns;
  const [c, r] = list[Math.floor(rng() * list.length) % list.length];
  return [(c + .5) * T + (rng() * 8 - 4), (r + .5) * T + (rng() * 8 - 4)];
}

// false : aucun point d'apparition, l'ennemi reste à venir.
function spawnEnemy(state) {
  const { rng } = state;
  const p = spawnPoint(state);
  if (!p) return false;
  const types = typesVague(state);
  let pick = rng() * types.reduce((s, t) => s + t[1], 0), type = 'zombie';
  for (const [t, w] of types) { pick -= w; if (pick <= 0) { type = t; break; } }
  creerEnnemi(state, type, p[0], p[1]);
  return true;
}
// Nouvel ennemi de type `type` en (x, y), ajouté à state.enemies ; renvoyé.
export function creerEnnemi(state, type, x, y) {
  const { rng, wave } = state;
  // seule la brute durcit avec les vagues : le reste de la difficulté vient du nombre
  const T = ETYPES[type], hp = T.hp * (type === 'brute' ? 1 + .1 * Math.max(0, wave - 5) : 1);
  const e = {
    id: state.nextId++, type, x, y, r: T.r,
    hp, max: hp,
    speed: T.speed * (.9 + rng() * .2) * (1 + Math.min(.25, wave * .015)),
    ang: 0, atkCd: .5, kvx: 0, kvy: 0, stagger: 0, burn: 0, dead: false, deathT: 0, anim: 'walk', atkAnim: 0,
    armL: T.arms, armR: T.arms, legL: true, legR: true, headless: false, crawl: false, z0: 0,
    shootCd: 1.5 + rng() * 1.5, perduT: 0,
  };
  state.enemies.push(e);
  return e;
}

function updateWaves(state, dt) {
  if (state.inBreak) {
    state.breakT -= dt;
    if (state.breakT <= 0) {
      state.inBreak = false; state.wave++;
      state.toSpawn = state.dev ? state.dev.zombies : tailleVague(state.wave);   // manche sur mesure (menu développeur)
      state.spawnInterval = Math.max(.3, 1.2 - state.wave * .06);
      if (state.dev) state.spawnInterval = Math.max(.06, Math.min(state.spawnInterval, 25 / state.dev.zombies));   // tous arrivés en ~25 s
      state.spawnTimer = .5;
      state.events.push({ type: 'wave', n: state.wave, nuee: estNuee(state.wave) });
      for (const j of state.joueurs) { incarner(state, j); monterLaser(state); }
      incarner(state, state.joueurs[0]);
    }
  } else if (state.toSpawn > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.enemies.length < MAX_VIVANTS) {
      if (spawnEnemy(state)) state.toSpawn--;
      state.spawnTimer = state.spawnInterval * (.5 + state.rng() * .9);
    }
  } else if (state.enemies.length === 0) {
    state.inBreak = true; state.breakT = 4;
    const bonus = state.wave * 250;
    state.score += bonus; checkUnlocks(state);
    state.events.push({ type: 'waveEnd', bonus });
  }
}

// ---------- dégâts ----------
// cause, ang : ce qui l'a frappé et dans quel sens (mortHeros.js).
export function hurtPlayer(state, dmg, p = state.player, cause = 'griffe', ang = undefined) {
  if (state.duel) { blesser(state, p, dmg, null, null, ang); return; }
  if (state.over || p.aTerre || state.rogue && state.rogue.grace > state.time) return;
  if (state.rogue) { dmg = encaisse(state, dmg); noterDegats(state, dmg); }
  p.hp = Math.max(0, p.hp - dmg); p.lastHit = state.time;
  const fin = p.hp <= 0 && !(state.rogue && defibriller(state, p)) && !sursis(state, p) && tomber(state, p);       // à deux : à terre tant que l'autre tient debout (coop.js)
  state.events.push({ type: 'playerHurt', x: p.x, y: p.y, z0: p.z0 || 0, dmg, mort: fin, n: p.n || 0 });
  if (fin) { state.over = true; abattre(state, p, cause, ang); } else if (p.aTerre) effondrer(state, p, ang);
}

// Balles : pas de recul ; une réaction selon l'endroit touché (e.reac, e.reacN compte les coups pour le rendu), qui ralentit
// (e.stagger s à la vitesse e.lent) ou fige (tête). La brute a la réaction sans ralentir.
const ZONES = [['torse', .3], ['epauleG', .2], ['epauleD', .2], ['tete', .14], ['jambes', .16]];
const REACTION = { tete: [.42, 0], epauleG: [.32, .35], epauleD: [.32, .35], torse: [.38, .3], jambes: [.6, .4] };   // s, part de la vitesse gardée
// Batte : renversé (pas un rampant), il glisse, reste au sol puis se relève (RELEVE_S, à la fin de AU_SOL_S) ; coup à plat : projeté
// sur le côté, dans le sens du coup ; en diagonale : en arrière.
export const RELEVE_S = DUREES.releve, AU_SOL_S = .9 + RELEVE_S;   // au sol, puis relevé en poupée de chiffon (marionnette.js)
export const TOMBE_RAMPANT_S = .9;                  // jambes perdues : il tombe (ragdoll), puis rampe
const TETE_ARRACHEE = 2;                            // sur 8 balles dans la tête
const DEVIE = 1.1;                                  // rad : coup à plat, projeté sur le côté
// Tirages tirés de l'id et du nombre de coups, pas de state.rng : la suite des autres tirages (membres, caisses) ne change pas.
const hacher = (a, b) => (Math.imul(a + 1, 2654435761) ^ Math.imul(b + 7, 40503)) >>> 0 & 1023;
function reagir(state, e, m, cause) {
  let r = hacher(e.id, e.reacN || 0) / 1024, z = ZONES[ZONES.length - 1][0];
  for (const [n, p] of ZONES) { if (r < p) { z = n; break; } r -= p; }
  e.reac = z; e.reacN = (e.reacN || 0) + 1;
  if (!(m > 0) || e.auSol > 0) return;
  const [s, k] = REACTION[z];
  e.lent = Math.min(k, e.stagger > 0 ? e.lent ?? 1 : 1);
  e.stagger = Math.max(e.stagger, s * (cause === 'heavy' ? 1.3 : 1));
}

// cause : 'bullet' | 'heavy' (plombs) | 'melee' (batte) | 'blade' (katana) | 'explosion' | 'fire'
// arme : id de l'arme du joueur qui a porté le coup, donnée par les événements hit et death (weapon) ; null : aucune.
// sens : coup de mêlée, 1 de la droite du héros vers sa gauche, −1 l'inverse (weapons.js) ; le katana coupe et projette dans ce sens.
// incline : 1, coup en diagonale de haut en bas ; 0, à plat.
export function hurtEnemy(state, e, dmg, kx = 0, ky = 0, cause = 'bullet', arme = null, sens = 0, incline = 0) {
  if (e.dead) return;
  e.hp -= dmg;
  if (kx || ky) {
    const m = KB_MASS[e.type] * (e.crawl ? 1.2 : 1);
    e.hitAng = Math.atan2(ky, kx);
    if (e.chute) { if (cause === 'melee' && !e.crawl && !e.chute.porte) { e.auSol = AU_SOL_S; e.chute.jeu = null; } }   // au sol : le coup porte, sans recul (il ne glisse pas)
    else if (cause === 'bullet' || cause === 'heavy') reagir(state, e, m, cause);
    else if (m > 0) {
      if (cause === 'melee' && !e.crawl) {
        const a = e.hitAng + (incline ? 0 : sens * -DEVIE), k = Math.hypot(kx, ky) * (incline < 0 ? .7 : 1);
        kx = Math.cos(a) * k; ky = Math.sin(a) * k; e.hitAng = a;
        e.auSol = AU_SOL_S;                           // part dans le sens du coup ; son corps garde l'orientation qu'il avait (pas de saut)
        if (e.chute) e.chute.jeu = null;              // frappé en se relevant : il retombe
      }
      e.kvx += kx * m; e.kvy += ky * m;
      const kv = Math.hypot(e.kvx, e.kvy);
      if (kv > KV_MAX) { e.kvx *= KV_MAX / kv; e.kvy *= KV_MAX / kv; }
      if (e.auSol === AU_SOL_S && !e.chute && e.hp > 0) { chuter(state, e); e.kvx = e.kvy = 0; }   // le corps part, le zombie suit
      if (!(e.auSol > 0)) { e.lent = .25; e.stagger = Math.max(e.stagger, Math.min(.45, Math.hypot(kx, ky) * m / 900)); }
    }
  }
  // pistolet : une balle dans la tête l'arrache parfois ; il continue
  if (cause === 'bullet' && e.reac === 'tete' && e.hp > 0 && !e.headless && e.type !== 'brute' && e.type !== 'pillard' && !e.crawl && (hacher(e.id, e.reacN + 50) & 7) < TETE_ARRACHEE) loseHead(state, e);
  if (cause === 'blade' && sens) { e.hitAng = Math.atan2(ky, kx) - sens * Math.PI / 2 * (incline > 0 ? .6 : incline < 0 ? .2 : 1); e.coupe = sens; e.coupeBas = incline > 0 ? 1 : 0; }
  e.souleve = (cause === 'melee' || cause === 'blade') && incline < 0;   // uppercut : le corps décolle (ragdoll.js)
  if (cause === 'melee') e.coupe = sens || 0;   // la lame file vers la gauche du héros si sens = 1
  state.events.push({ type: 'hit', x: e.x, y: e.y, id: e.id, etype: e.type, crawl: !!e.crawl, z0: e.z0 || 0, dmg, cause, weapon: arme, ang: Math.atan2(ky, kx), zone: e.reac && (cause === 'bullet' || cause === 'heavy') ? e.reac : null });
  if (e.hp <= 0) killEnemy(state, e, cause, arme); else { rollLimbs(state, e, cause); tomberRampant(state, e); if (state.rogue && cause !== 'morsure') alerter(state, e); if (e.type === 'pillard' && (e.geste === 'vise' || e.geste === 'tire')) { e.geste = 'cache'; e.gesteT = .35; e.viseT = 0; } }   // touché : il rate son tir
  e.coupe = 0; e.coupeBas = 0; e.souleve = false;
}

// Mort lente, parfois (AGONIE), au lieu de tomber tout de suite : à genoux puis s'effondre, quelques pas puis tombe, ou à terre en
// rampant un peu. Compté mort dès le début (score, vague) : le cadavre est un ragdoll tenu par des fils (marionnette.js), qui lâchent.
export const AGONIE = .3;
const MODES_AGONIE = ['genoux', 'pas', 'rampe'];
// Vient de perdre ses jambes (gibs.js : e.tombe) : il s'effondre pour de vrai (ragdoll), puis rampe.
function tomberRampant(state, e) {
  if (!e.tombe) return; e.tombe = false;
  if (e.dead || e.tenu) return;
  if (e.chute) { e.chute.jeu = null; e.auSol = TOMBE_RAMPANT_S; return; }   // déjà à terre : il y reste, et rampera
  chuter(state, e, true); e.auSol = TOMBE_RAMPANT_S; e.kvx = e.kvy = 0;
}
function agoniser(state, e, cause) {
  if (state.sansAgonie || !['bullet', 'heavy', 'blade', 'melee'].includes(cause) || e.crawl || e.auSol > 0 || e.tenu) return false;
  const h = hacher(e.id, 977);
  if (h / 1024 >= AGONIE) return false;
  const mode = MODES_AGONIE[(h >>> 2) % MODES_AGONIE.length];
  e.kvx = e.kvy = 0; e.hitAng = e.ang;
  mourirEnMarionnette(state, e, cause, mode);
  return true;
}

// Cracheur qui éclate : une gerbe d'acide qui blesse les zombies autour (jamais le héros ni le chien), en chaîne s'il y a d'autres cracheurs.
export const ACIDE_R = 85, ACIDE_DMG = 70;
function eclaboussure(state, s) {
  state.events.push({ type: 'acideEclat', x: s.x, y: s.y, radius: ACIDE_R, z0: s.z0 || 0 });
  for (const e of state.enemies.slice()) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - s.x, e.y - s.y);
    if (d >= ACIDE_R + e.r) continue;
    const f = 1 - .5 * Math.min(1, d / ACIDE_R), k = 300 * f / Math.max(d, 1);
    hurtEnemy(state, e, ACIDE_DMG * f, (e.x - s.x) * k, (e.y - s.y) * k, 'explosion');
  }
}
// e.execute (executions.js) : ni membres au hasard ni mort lente tirée au sort ; e.mortMode : comment il s'effondre
export function killEnemy(state, e, cause, arme = null) {
  e.dead = true; e.anim = 'death'; e.deathT = 0;
  state.kills++;
  registerKill(state); addScore(state, ETYPES[e.type].score, e.x, e.y);
  const i = state.enemies.indexOf(e);
  if (i >= 0) state.enemies.splice(i, 1);
  const execute = !!e.enExec && e.type !== 'spitter';
  const eclate = !execute && dismemberDead(state, e, cause);
  if (e.chute) { if (eclate) relever(state, e); else mourirAuSol(state, e, cause); }   // tué à terre : son corps tombé reste
  else if (execute && e.mortMode) mourirEnMarionnette(state, e, cause, e.mortMode);
  else if (!eclate && (execute || !agoniser(state, e, cause))) spawnRagdoll(state, e, cause);   // éclaté : il ne reste que des morceaux
  state.events.push({ type: 'death', x: e.x, y: e.y, id: e.id, etype: e.type, cause, weapon: arme, ang: e.hitAng ?? e.ang, headless: !!e.headless, crawl: !!e.crawl, z0: e.z0 || 0, eclate, execution: !!e.execute });
  if (e.type === 'spitter') eclaboussure(state, e);
  if (e.type === 'pillard' && state.rogue) mortPillard(state, e, eclate);
  if (!state.rogue && state.rng() < (e.type === 'brute' ? .6 : .15)) dropPickup(state, e.x, e.y);   // roguelite : on fouille, rien ne tombe
}

// ---------- caisses (ancien:1537-1540, 1827-1846, 1879-1890) ----------
function dropPickup(state, x, y) {
  if (state.pickups.length >= MAX_PICKUPS) return;
  state.pickups.push({ x, y, life: PICKUP_LIFE });
}

// Une caisse sur trois donne aussi une grenade, s'il reste de la place (grenades.js).
export const CHANCE_GRENADE = 1 / 3;
function collectPickup(state, p) {
  const { rng, player } = state;
  const grenade = player.grenades < GRENADES_MAX && rng() < CHANCE_GRENADE && ramasserGrenade(state), plus = grenade ? ['+1 grenade'] : [];
  const owned = WEAPON_LIST.filter(w => w.pickup && state.arsenal[w.id].unlocked && state.arsenal[w.id].ammo < w.max);
  if ((player.hp < 70 && rng() < .4) || (!owned.length && player.hp < 100)) {
    player.hp = Math.min(100, player.hp + 40);
    state.events.push({ type: 'pickup', x: p.x, y: p.y, textes: ['+40 santé', ...plus] });
    return;
  }
  if (!owned.length) {
    state.score += 250; checkUnlocks(state);
    state.events.push({ type: 'pickup', x: p.x, y: p.y, textes: ['+250', ...plus] });
    return;
  }
  for (let i = owned.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [owned[i], owned[j]] = [owned[j], owned[i]]; }
  const textes = [...plus];
  for (const w of owned.slice(0, 2)) {
    const a = state.arsenal[w.id];
    a.ammo = Math.min(w.max, a.ammo + w.pickup); textes.push(`+${w.pickup} ${w.name}`);
  }
  state.events.push({ type: 'pickup', x: p.x, y: p.y, textes });
}

function updatePickups(state, dt) {
  const { map, player, rng } = state;
  state.pickupT -= dt;
  if (state.pickupT <= 0) {
    state.pickupT = 8 + rng() * 4;
    for (let tries = 0; tries < 60; tries++) {   // arène : n'importe quelle case accessible ; ville : entre 7 et 20 cases du joueur
      let c, r;
      if (map.spawnMode === 'roam') {
        const a = rng() * TAU, rad = 7 + rng() * 13;
        c = Math.floor(player.x / map.tile + Math.cos(a) * rad); r = Math.floor(player.y / map.tile + Math.sin(a) * rad);
        if (c < 1 || r < 1 || c >= map.cols - 1 || r >= map.rows - 1) continue;
      } else { c = 1 + Math.floor(rng() * (map.cols - 2)); r = 1 + Math.floor(rng() * (map.rows - 2)); }
      const x = (c + .5) * map.tile, y = (r + .5) * map.tile;
      if (isSolid(map, r * map.cols + c) || !(state.field[r * map.cols + c] < Infinity) || Math.hypot(x - player.x, y - player.y) < 180) continue;
      dropPickup(state, x, y); break;
    }
  }
  for (const p of state.pickups) {
    p.life -= dt;
    for (const j of state.joueurs) {
      if (j.aTerre || p.life <= 0 || Math.hypot(p.x - j.x, p.y - j.y) >= j.r + 14) continue;
      p.life = 0; incarner(state, j); collectPickup(state, p); incarner(state, state.joueurs[0]);
    }
  }
  state.pickups = state.pickups.filter(p => p.life > 0);
}

// Allume la mèche d'un baril (ancien:1730, 1565) : toute touche .04 s, réaction en chaîne .14 s.
// Sans effet s'il brûle déjà ou a explosé ; l'explosion a lieu dans updateBarrels.
export function igniteBarrel(state, b, fuse = .04) {
  if (b.exploded || b.fuse >= 0) return;
  b.fuse = fuse;
}

function updateBarrels(state, dt) {
  for (const b of state.barrels) {
    if (b.exploded || b.fuse < 0) continue;
    b.fuse -= dt;
    if (b.fuse <= 0) { b.exploded = true; explode(state, b.x, b.y, EXPLOSION_R, EXPLOSION_DMG); }
  }
}

// Explosion d'un baril ou d'une voiture (ancien:1541). Sûre dans une boucle sur les ennemis, balles ou barils : elle n'ajoute
// ni ne retire rien à ces listes (les ennemis tués sortent de state.enemies, d'où la copie), elle allume seulement les
// mèches des barils et des voitures voisins. Un ennemi qui survit près du centre (PART_FEU du rayon) prend feu.
const PART_FEU = .6;
// rampants : part des ennemis touchés (sauf les géants et ceux qui rampent déjà) qui survivent sans jambes au lieu de mourir.
export function explode(state, x, y, radius, dmg, echelleVoitures = 1, rampants = 0) {
  state.events.push({ type: 'explosion', x, y, radius });
  for (const e of state.enemies.slice()) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < radius + e.r) {
      const f = 1 - .5 * Math.min(1, d / radius), k = 560 * f / Math.max(d, 1);
      if (rampants && e.type !== 'brute' && e.type !== 'pillard' && !e.crawl && state.rng() < rampants) {
        loseLeg(state, e, 'L'); loseLeg(state, e, 'R');
        hurtEnemy(state, e, Math.min(dmg * f, e.hp * .5), (e.x - x) * k * .4, (e.y - y) * k * .4, 'explosion');   // jamais mortel
        if (!e.dead && d < radius * PART_FEU) e.burn = BRULURE_S * .3;
        continue;
      }
      hurtEnemy(state, e, dmg * f, (e.x - x) * k, (e.y - y) * k, 'explosion');
      if (!e.dead && d < radius * PART_FEU) e.burn = BRULURE_S;
    }
  }
  pushRagdolls(state, x, y, radius * 1.15, 380);   // les corps se réveillent et sont projetés
  blastGibs(state, x, y, radius);
  for (const p of state.joueurs) {
    const pd = Math.hypot(p.x - x, p.y - y);
    if (pd < radius + p.r) hurtPlayer(state, dmg * .35 * (1 - .5 * Math.min(1, pd / radius)), p, 'explosion', Math.atan2(p.y - y, p.x - x));
  }
  blastCars(state, x, y, radius, dmg, echelleVoitures);
  for (const b of state.barrels) if (Math.hypot(b.x - x, b.y - y) < radius) igniteBarrel(state, b, .14);
}

// ---------- joueur / tirs ----------
export const ARRET_LENT = .08;                      // part du temps qui passe pendant l'arrêt sur un coup (state.arret)
export const RECUL_LENT = .3, CHASSE_LENT = .1;     // à reculons : 30 % moins vite ; de côté : 10 %
// Part de la vitesse gardée selon c, cosinus entre la marche et la visée : 1 devant (c > .75), 1 − CHASSE_LENT de côté
// (|c| < .55), 1 − RECUL_LENT dos à la visée (c < −.75) ; en douceur entre les deux.
export function allure(c) {
  const t = u => Math.max(0, Math.min(1, u)), cote = 1 - CHASSE_LENT;
  return c >= 0 ? cote + (1 - cote) * t((c - .55) / .2) : cote + (1 - RECUL_LENT - cote) * t((-c - .55) / .2);
}
const PRESSION = .12;                                // s : une pression sur la gâchette d'un pistolet attend que l'arme soit prête
export const AMORTI_RECUL = 12;                      // /s : le héros recule de recul / 12 unités (12 au double canon)
function updatePlayer(state, input, dt) {
  const p = state.player, map = state.map; if (map.portes) map.chezHeros = p.toit ? null : chezQui(map, p.x, p.y);   // le battant d'une porte suit la façade (casse.js)
  if (state.duel) input = commandesDuel(state, p, input);
  if (p.leveT > 0) p.leveT -= dt;                    // accroupi, il se relève le temps de tirer (couvert.js)
  const vitesse = state.rogue ? allureRogue(state, input, dt) : allureLibre(state, input, dt) * (p.allure ?? 1);   // accroupi, glissade ; roguelite : marche, fouille, exécution ; duel : blessé (allure)
  let mx = input.moveX || 0, my = input.moveY || 0;
  if (p.impose) [mx, my] = p.impose;                 // roguelite : il pousse un chariot (elements.js)
  else if (p.glisse) [mx, my] = [p.glisse.ux, p.glisse.uy];   // il file tout droit (glisse.js)
  const x0 = p.x, y0 = p.y;
  const ml = Math.hypot(mx, my);
  p.moving = ml > .01 && vitesse > 0;
  if (p.grimpe) { if (escalader(state, p, dt)) decouvrir(state); }
  else if (p.marches) { if (avancer(state, p, mx, my, p.exec ? 0 : PLAYER_SPEED * vitesse, dt)) decouvrir(state); }
  else if (p.moving) {
    // selon sa visée : en avant, pleine vitesse ; de côté (pas chassés), CHASSE_LENT moins vite ; à reculons, RECUL_LENT
    const c = (mx * Math.cos(p.angle) + my * Math.sin(p.angle)) / ml;
    const k = PLAYER_SPEED * vitesse * (p.glisse ? 1 : allure(c)) * Math.min(1, ml) / ml * dt;
    p.x += mx * k; p.y += my * k; p.walk += dt * 13;
  }
  if (p.rvx || p.rvy) {                              // recul des armes lourdes (config.js : recul, unités/s), vite amorti
    p.x += p.rvx * dt; p.y += p.rvy * dt;
    const k = Math.exp(-AMORTI_RECUL * dt); p.rvx *= k; p.rvy *= k;
    if (Math.hypot(p.rvx, p.rvy) < 2) p.rvx = p.rvy = 0;
  }
  if (p.exec) avancerExecution(state, p, dt);        // roguelite : il se place et frappe, sans rien pouvoir faire d'autre
  collideWalls(map, p); collideBarrels(state, p); collideWalls(map, p); if (p.glisse) faucher(state, dt, x0, y0);
  if (p.exec) { tickWeapons(state, dt); return; }
  if (state.rogue && !p.marches && !p.grimpe && !p.toit && !p.saut) aborder(state, p, mx, my);
  if (input.aimX !== undefined && input.aimY !== undefined && (input.aimX !== p.x || input.aimY !== p.y))
    p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  if (input.achever && state.rogue && !state.rogue.abri && !state.rogue.passage && assassiner(state)) { tickWeapons(state, dt); return; }   // LT + RB : l'assassinat (executions.js) ; personne à saisir : un coup ordinaire
  suivreArme(state);
  if (p.feuTenu) { if (input.fire) input = { ...input, fire: false }; else p.feuTenu = false; }   // après une grenade : la gâchette doit être relâchée (grenades.js)
  if (p.grenadeMain && (input.cac || input.achever || input.crosse) && WEAPONS[p.weapon].type === 'melee') selectWeapon(state, p.weapon);   // corps à corps : il reprend l'arme de mêlée
  if (input.cac || input.achever) input = { ...input, [p.porte ? 'pied' : WEAPONS[p.weapon].type === 'melee' ? 'fire' : 'crosse']: true };   // RB : l'arme de mêlée en main, sinon la crosse
  if (p.porte) { tickWeapons(state, dt); porter(state, state.rogue.passage || state.rogue.boutique ? {} : input, dt); actionsRogue(state, input, dt); return; }   // downtown : les deux mains prises
  if (input.weaponIndex >= 100 && input.weaponIndex < 104) { const id = portee(state, Object.keys(EMPLACEMENTS)[input.weaponIndex - 100]); if (id) selectWeapon(state, id); }   // roguelite : par emplacement
  else if (input.weaponIndex !== null && input.weaponIndex !== undefined && WEAPON_LIST[input.weaponIndex]) selectWeapon(state, WEAPON_LIST[input.weaponIndex].id);
  if (input.arme) selectWeapon(state, input.arme);   // choisie dans la roue (render/roue.js)
  if (input.weaponStep) cycleWeapon(state, input.weaponStep);
  if (input.echange) echangerArme(state);
  if (input.reload && !p.grenadeMain && !(state.rogue && input.interagir && state.rogue.proche)) recharger(state);   // roguelite : X fouille s'il y a de quoi
  reglerLaser(state, input.laser);
  tickWeapons(state, dt);
  const range = state.rogue && (state.rogue.abri || state.rogue.passage);   // à l'abri, on ne tire pas
  if (p.grenadeMain) input = range ? { ...input, fire: false, lancer: false } : tenirGrenade(state, input);
  else if (mainsNues(state)) input = { ...input, pied: input.pied || input.fire || input.crosse, fire: false, crosse: false };   // couteau lancé : il ne reste que les pieds
  if (input.pied && !range && !(p.execT > 0)) coupDePied(state);
  if (input.crosse && !range && !(p.execT > 0) && !(p.piedT >= 0)) corpsACorps(state);
  if (input.lancer && !range && state.rogue) lancerArme(state);
  // pistolets (config.js : semi) : une pression, une balle ; pressé un peu trop tôt, le coup part dès qu'il peut
  const semi = WEAPONS[p.weapon].semi; if (input.fire && !p.gachette) p.pressT = PRESSION; else if (p.pressT > 0) p.pressT -= dt; p.gachette = !!input.fire;
  if (!avancerPied(state, dt) && (semi ? p.pressT > 0 : input.fire) && !range && !(p.execT > 0)) { const n = state.arsenal[p.weapon].cd; fire(state); if (semi && state.arsenal[p.weapon].cd > n) { p.salve = !!WEAPONS[p.weapon].dual && !p.salve; p.pressT = p.salve ? .3 : 0; } } else if (!(p.pressT > 0)) p.salve = false;   // akimbo : une pression, un coup de chaque main
  if (input.grenade && !range) lancerGrenade(state, input.aimX ?? p.x, input.aimY ?? p.y);
  if (state.rogue) actionsRogue(state, input, dt);
}

// Si la case pleine que touche la balle est une voiture, elle l'abîme (vrai).
const RECUL_IMPACT = 4;                             // unités : l'impact est dessiné devant la tôle
function toucherVoiture(state, b) {
  const n = carAtXY(state.map, b.x, b.y);
  if (n < 0) return false;
  damageCar(state, state.cars[n], b.dmg);
  const k = RECUL_IMPACT / Math.hypot(b.vx, b.vy);
  state.events.push({ type: 'carHit', x: b.x - b.vx * k, y: b.y - b.vy * k, n });
  return true;
}

// Retire les balles déjà arrêtées. Une balle qui s'arrête (life <= 0) reste dans la liste, au point touché, jusqu'au pas suivant :
// même tirée à bout portant, elle est dessinée au moins une fois (render/projectiles.js).
function oterBalles(state) {
  const l = state.bullets; let n = 0;
  for (let i = 0; i < l.length; i++) if (l[i].life > 0) l[n++] = l[i];
  l.length = n;
}
// Triple-deckers : d'un toit vers la rue, la balle descend (z0, z1, dz : couvert.js) ; sinon elle reste à hauteur de canon.
const hauteurBalle = b => 44 + (b.pillard ? b.z0 + (b.z1 - b.z0) * Math.min(1, Math.hypot(b.x - b.ox, b.y - b.oy) / b.dz) : 0);
// Balle arrêtée par une case pleine : ramenée à sa dernière place libre. impact { x, y, ang } : mur ou bâtiment ; une voiture
// a son propre événement.
function arreterAuMur(state, b, dx, dy) {
  if (!toucherVoiture(state, b)) state.events.push({ type: 'impact', x: b.x - dx, y: b.y - dy, ang: Math.atan2(b.vy, b.vx), arme: b.weapon, ...(state.map.toits && { h: hauteurBalle(b) }) });
  b.x -= dx; b.y -= dy; b.life = -2;
}

// Balles et plombs du joueur, avancés de 8 unités au plus à la fois : ils ne sautent ni un mur ni un ennemi.
function updateBullets(state, dt) {
  const { map } = state;
  oterBalles(state);
  if (state.remparts && state.remparts.length) state.remparts = state.remparts.filter(q => state.bullets.some(b => b.volee === q.volee));
  for (const b of state.bullets) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 8));
    b.life -= dt;
    for (let s = 0; s < steps && b.life > -1; s++) {
      b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
      if (state.casse) balleTraverse(state, b);
      if (arrete(state, b)) { if (state.duel && percerParoi(state, b)) continue; if (state.casse) balleArretee(state, b); arreterAuMur(state, b, b.vx * dt / steps, b.vy * dt / steps); break; }
      let hit = false;
      for (const br of state.barrels) {
        if (!br.exploded && br.fuse < 0 && Math.hypot(br.x - b.x, br.y - b.y) < BARREL_R) { igniteBarrel(state, br); hit = true; break; }
      }
      if (!hit && b.pillard) for (const p of state.joueurs) {   // tirée par un pillard : elle blesse le héros et les zombies, pas les siens
        if (p.aTerre || Math.hypot(p.x - b.x, p.y - b.y) >= p.r || passeSous(state, p)) continue;
        if (devierBalle(state, p, b)) { hit = true; break; }
        hurtPlayer(state, b.dmg, p, b.heavy ? 'heavy' : 'bullet', Math.atan2(b.vy, b.vx)); hit = true; break;
      }
      if (!hit && state.duel) hit = toucherDuel(state, b);
      if (hit) { b.life = -2; break; }
      for (const e of state.enemies) {
        if (b.pillard && e.type === 'pillard') continue;
        const dx = e.x - b.x, dy = e.y - b.y, rr = e.r + 2;
        if (dx * dx + dy * dy >= rr * rr) continue;
        const k = knockbackSpeed(b.dmg, b.kb) / Math.hypot(b.vx, b.vy);
        hurtEnemy(state, e, b.dmg, b.vx * k, b.vy * k, b.heavy ? 'heavy' : 'bullet', b.weapon);
        if (e.dead && b.volee) (state.remparts || (state.remparts = [])).push({ volee: b.volee, x: e.x, y: e.y, r: rr });
        hit = true; break;                          // tout de suite : l'ennemi tué a quitté la liste
      }
      // les plombs de la même cartouche s'arrêtent dans celui qu'elle vient de tuer : ils ne traversent pas (un jour, une amélioration)
      if (!hit && b.volee && state.remparts) for (const q of state.remparts) if (q.volee === b.volee && Math.hypot(q.x - b.x, q.y - b.y) < q.r) { hit = true; break; }
      if (hit) { b.life = -2; break; }
    }
  }
}

// ---------- crachats acides (ancien:1656-1664, 1745-1758) ----------
function spit(state, e) {
  const { rng } = state;
  e.shootCd = 1.8 + rng();
  const a = e.ang + (rng() * .16 - .08), x = e.x + Math.cos(a) * 14, y = e.y + Math.sin(a) * 14;
  state.eshots.push({ x, y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, life: 2.2, owner: e, trav: 0, bas: !!e.crawl, z0: e.z0 || 0 });   // bas : craché du sol
  state.events.push({ type: 'spit', x, y, ang: a, id: e.id, crawl: !!e.crawl, z0: e.z0 || 0 });
}

function updateEshots(state, dt) {
  const { map } = state;
  for (const s of state.eshots) {
    let cible = null; const p = plusProche(state, s.x, s.y);
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.trav += 320 * dt;
    if (isWall(map, s.x, s.y)) s.life = 0;
    else if (Math.hypot(p.x - s.x, p.y - s.y) < p.r + 5 && !passeSous(state, p)) { hurtPlayer(state, ETYPES.spitter.dmg + 2, p, 'griffe', Math.atan2(s.vy, s.vx)); s.life = 0; cible = p; }
    else if (s.trav > 30) for (const e of state.enemies) {
      if (e === s.owner || Math.hypot(e.x - s.x, e.y - s.y) >= e.r + 4) continue;
      hurtEnemy(state, e, 18, s.vx * .25, s.vy * .25); s.life = 0; cible = e; break;
    }
    const h = s.z0 || 0;                             // sans cible : hauteur du vol (fx.js), de la bouche vers le héros
    if (s.life <= 0) state.events.push({ type: 'spitHit', x: s.x, y: s.y, bas: s.bas, z0: cible ? cible.z0 || 0 : h + ((p.z0 || 0) - h) * Math.min(1, s.trav / 280) });
  }
  state.eshots = state.eshots.filter(s => s.life > 0);
}

// ---------- ennemis ----------
function moveEnemy(state, e, dt, dirx, diry) {
  const { map } = state, kv = Math.hypot(e.kvx, e.kvy);
  const spd = e.auSol > 0 ? 0 : e.speed * (e.burn > 0 ? 1.25 : 1) * (e.stagger > 0 ? e.lent ?? .25 : 1) * (e.freine ?? 1);
  const n = Math.max(1, Math.ceil((kv + spd) * dt / 8)), h = dt / n, damp = Math.exp(-9 * h);
  for (let i = 0; i < n; i++) {
    if (e.kvx || e.kvy) {
      e.x += e.kvx * h; e.y += e.kvy * h;
      e.kvx *= damp; e.kvy *= damp;
      if (Math.abs(e.kvx) + Math.abs(e.kvy) < 4) e.kvx = e.kvy = 0;
    }
    e.x += dirx * spd * h; e.y += diry * spd * h;
    collideWalls(map, e); collideBarrels(state, e);
  }
}

// Ville : l'ennemi ne peut plus rejoindre le joueur. Il repart d'un point d'apparition, dans le même pas : une vague peut toujours
// finir, et le joueur ne voit personne disparaître. L'ancien jeu n'avait que la distance ; un zombie sorti du champ et arrêté par
// un bâtiment y restait bloqué.
function estPerdu(state, e, d, dt) {
  const { map } = state;
  if (map.spawnMode !== 'roam') return false;
  const k = caseEn(map, e.x, e.y), loin = d > distancePerdu(state);
  e.perduT = (!loin && k >= 0 && state.field[k] < Infinity) || surEcran(state, e.x, e.y) ? 0 : (e.perduT || 0) + dt;
  return e.perduT > PERDU_S || (loin && e.perduT > 0);
}
// Garde son type, sa santé, ses membres perdus et son feu. false : aucun point d'apparition, il reste où il est ; nouvel essai 1 s
// plus tard s'il est trop loin, 7 s s'il est hors du champ.
const SURSIS_S = 1;
function rapprocher(state, e) {
  const p = spawnPoint(state);
  if (!p) { e.perduT = -SURSIS_S; return false; }
  if (e.chute) relever(state, e);
  e.x = p[0]; e.y = p[1]; e.z0 = 0; e.toit = 0; e.kvx = e.kvy = 0; e.stagger = 0; e.auSol = 0; e.perduT = 0;
  return true;
}

// Triple-deckers. Vrai s'il a agi : il se jette sur un pillard plus proche que le héros ; il rejoint le héros sur son toit par
// l'escalier de secours, un à la fois ; il en redescend quand le héros n'y est plus ; la horde de la nuit va au camp (e.camp).
const PIED_ECHELLE = 30, MONTEE_S = 1.1;             // unités ; s entre deux zombies sur les escaliers
function zombieEnVille(state, e, p, d, dt) {
  const { map } = state, G = state.rogue && state.rogue.pillards, avancer = (x, y, arret = 0) => {
    const dx = x - e.x, dy = y - e.y, m = Math.hypot(dx, dy) || 1; e.ang = Math.atan2(dy, dx);
    moveEnemy(state, e, dt, m > arret ? dx / m : 0, m > arret ? dy / m : 0);
    e.anim = e.crawl ? 'crawl' : e.atkAnim > 0 ? 'attack' : m <= arret ? 'idle' : e.type === 'runner' ? 'run' : 'walk'; return m;
  };
  const changer = ([x, y], toit) => { e.toit = toit; e.x = x; e.y = y; e.stagger = Math.max(e.stagger, .5); e.lent = 0; if (G) G.montee = state.time + MONTEE_S; };
  const libre = !G || state.time >= G.montee;
  if (e.toit && e.toit !== p.toit) { const l = map.toits[e.toit - 1].echelles[0]; if (avancer(l.haut[0], l.haut[1], 10) < PIED_ECHELLE && libre) changer(l.pied, 0); return true; }
  if (!e.toit && p.toit && !e.crawl) for (const l of map.toits[p.toit - 1].echelles) {
    if (l.bloquee || map.toits[p.toit - 1].interdit) { if (Math.hypot(l.pied[0] - e.x, l.pied[1] - e.y) < 90) { avancer(l.pied[0], l.pied[1], 42); return true; } continue; }   // cabane, escalier bouché : ils attendent en bas
    if (Math.hypot(l.pied[0] - e.x, l.pied[1] - e.y) < PIED_ECHELLE + 14) { if (libre) changer(l.haut, p.toit); else avancer(l.pied[0], l.pied[1], 20); return true; }
  }
  if (!G) return false;
  const q = proieDe(state, e, d);
  if (q) { const m = avancer(q.x, q.y, e.r + q.r); if (m < e.r + q.r + 5 && e.atkCd <= 0 && !(e.stagger > 0)) mordre(state, e, q); return true; }
  if (e.camp && d > 200) {                            // vers le camp, tant que le héros n'est pas tout près
    const s = G.champ && fieldStep(map, G.champ, e.x, e.y); if (!s) { e.camp = false; return false; }
    avancer((s.c + .5) * map.tile, (s.r + .5) * map.tile); if (G.champ[Math.floor(e.y / map.tile) * map.cols + Math.floor(e.x / map.tile)] < 5) e.camp = false; return true;
  }
  return false;
}

// Roguelite : au contact, le zombie arme d'abord son coup, bras levés, sur place (e.frappeT : s restantes ; e.armeS : en tout), puis frappe.
// Le héros n'est blessé que s'il est encore à portée, devant lui : reculer ou s'écarter suffit. Un coup qui l'arrête l'interrompt.
export const ARMER_S = { zombie: .52, runner: .4, brute: .8, spitter: .55, rampe: .55 }, FRAPPE = { debut: 7, allonge: 15, demi: 1.25, repos: .75 };   // unités ajoutées aux deux rayons, rad, s
function armerCoup(state, e) { e.frappeT = e.armeS = e.crawl ? ARMER_S.rampe : ARMER_S[e.type] || .5; }
function frapperHeros(state, e, p, d, dt) {
  const a = Math.atan2(p.y - e.y, p.x - e.x), k = Math.atan2(Math.sin(a - e.ang), Math.cos(a - e.ang));
  if (e.frappeT > e.armeS * .4) e.ang += k * Math.min(1, 9 * dt);   // il suit le héros des yeux, puis son coup est parti
  moveEnemy(state, e, dt, 0, 0); e.marche = false; e.marcheT = 0; e.anim = e.crawl ? 'crawl' : 'idle';
  if ((e.frappeT -= dt) > 0) return;
  e.frappeT = 0; e.atkCd = e.crawl ? CRAWL_ATTACK_DELAY : FRAPPE.repos; e.atkAnim = .35; e.anim = 'attack';
  if (d < e.r + p.r + FRAPPE.allonge && Math.abs(k) < FRAPPE.demi && memeNiveau(e, p) && !passeSous(state, p)) mordreHeros(state, e);
}
function mordreHeros(state, e) {
  const manchot = ETYPES[e.type].arms && e.armL === false && e.armR === false;
  hurtPlayer(state, ETYPES[e.type].dmg * (manchot ? .7 : 1) * (e.crawl ? .6 : 1), state.player, 'griffe', Math.atan2(state.player.y - e.y, state.player.x - e.x));
}

export const MARCHE_S = .12;
function updateEnemies(state, dt) {
  const { map } = state;
  for (const e of state.enemies.slice()) {   // copie : une mort par le feu retire l'ennemi de la liste
    const p = plusProche(state, e.x, e.y); incarner(state, p);   // à deux : il s'en prend au héros debout le plus proche
    if (e.atkCd > 0) e.atkCd -= dt;
    if (e.atkAnim > 0) e.atkAnim -= dt;
    if (e.stagger > 0 && (e.stagger -= dt) <= 0) e.lent = 1;
    if (e.frappeT > 0 && (e.stagger > 0 || e.auSol > 0 || e.tenu || e.enExec)) { e.frappeT = 0; e.atkCd = Math.max(e.atkCd, .3); }
    if (e.burn > 0) {   // brûlure : 14 PV/s pendant BRULURE_S (ancien:1647)
      e.burn -= dt; e.hp -= 14 * dt;
      if (e.hp <= 0) { killEnemy(state, e, 'fire'); continue; }
    }
    if (e.tenu) { e.anim = 'crawl'; continue; }   // plaqué par le chien (chien.js)
    if (e.enExec) {                                 // roguelite : tenu par le héros qui l'exécute (executions.js)
      if (e.chute) { e.x = e.chute.pts[2].x; e.y = e.chute.pts[2].y; }
      e.kvx = e.kvy = 0; e.anim = e.crawl ? 'crawl' : e.chute ? 'auSol' : 'idle'; continue;
    }
    if (e.etat === 'dort' && dormir(state, e, p, dt)) { e.anim = 'auSol'; continue; }   // downtown : dormeur (dormeurs.js)
    if (e.auSol > 0) {                              // renversé : glisse, reste au sol, se relève
      e.auSol -= dt;
      if (e.chute) { e.x = e.chute.pts[2].x; e.y = e.chute.pts[2].y; e.kvx = e.kvy = 0; /* il est là où son corps est tombé */ if (e.auSol <= RELEVE_S && !e.crawl) seRelever(state, e); } else moveEnemy(state, e, dt, 0, 0);
      e.anim = e.crawl ? 'crawl' : e.auSol > RELEVE_S ? 'auSol' : 'releve';
      if (e.auSol <= 0) { e.auSol = 0; e.anim = e.crawl ? 'crawl' : 'idle'; if (e.chute) relever(state, e); }
      continue;
    }
    if (e.marches) { gravir(state, e, dt); continue; }   // dans l'escalier, derrière le héros
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), plus = p.marches ? 24 : 0, [vx, vy] = piedDe(p);   // sur les marches, on l'attrape d'en bas
    if (e.type === 'pillard') { agirPillard(state, e, p, dt, moveEnemy); continue; }   // humain armé (pillards.js)
    if (e.frappeT > 0) { frapperHeros(state, e, p, d - plus, dt); continue; }
    if (e.type === 'brute' && geantLance(state, e, dt, d)) continue;   // il ramasse un corps et le lance (rare)
    const ailleurs = map.zones && !memeZone(map, e, p);   // downtown : il est resté en bas, ou en haut
    if (ailleurs && e.etat === 'alerte' && suivre(state, e, dt, moveEnemy, spawnPoint)) continue;
    if (!e.camp && !ailleurs && (!state.rogue || e.etat === 'alerte') && estPerdu(state, e, d, dt) && rapprocher(state, e)) continue;
    if (state.rogue) {                              // roguelite : calme ou intrigué, il erre ou va voir (furtif.js)
      const m = percevoir(state, e, p, dt);
      if (m) {
        const px = e.x, py = e.y, v = e.speed;
        e.speed = v * m.k; moveEnemy(state, e, dt, m.ux, m.uy); e.speed = v;
        if (m.ux || m.uy) e.ang = Math.atan2(m.uy, m.ux);
        e.anim = e.crawl ? 'crawl' : Math.hypot(e.x - px, e.y - py) / dt < 5 ? 'idle' : 'walk';
        continue;
      }
    }
    if (map.toits && zombieEnVille(state, e, p, d, dt)) continue;   // triple-deckers : il mord un pillard, monte sur un toit ou en descend
    let ux = 0, uy = 0, recule = false, face = null;
    const cracheur = e.type === 'spitter', vu = d < (cracheur ? 340 : 170) && (e.toit ? memeNiveau(e, p) : lineClear(state, e.x, e.y, vx, vy));
    if (cracheur && vu) {   // garde ses distances et crache, toujours face au joueur
      if (d < 190) { recule = true; ux = -dx / (d || 1); uy = -dy / (d || 1); }
      else if (d >= 300) { ux = dx / d; uy = dy / d; }
      face = Math.atan2(dy, dx);
    } else if (vu) { ux = dx / (d || 1); uy = dy / (d || 1); }
    else {
      const s = fieldStep(map, state.field, e.x, e.y);
      if (s && state.rogue && forcer(state, e, s.c, s.r, e.crawl ? CRAWL_ATTACK_DELAY : ATTACK_DELAY)) {   // une barricade, une porte ou une fenêtre en travers (casse.js)
        moveEnemy(state, e, dt, 0, 0); e.anim = e.crawl ? (e.atkAnim > 0 ? 'attack' : 'crawl') : e.atkAnim > 0 ? 'attack' : 'idle'; continue;
      }
      if (s) { const m = Math.hypot(s.dc, s.dr); ux = s.dc / m; uy = s.dr / m; }
      else if (d > 1) { ux = dx / d; uy = dy / d; }
    }
    if (face !== null) e.ang = face; else if (ux || uy) e.ang = Math.atan2(uy, ux);
    if (cracheur) { e.shootCd = (e.shootCd || 0) - dt; if (vu && e.shootCd <= 0) spit(state, e); }
    const px = e.x, py = e.y, contact = d < e.r + p.r && !recule;
    moveEnemy(state, e, dt, contact ? 0 : ux, contact ? 0 : uy);
    if (d - plus < e.r + p.r + (state.rogue ? FRAPPE.debut : 4) && memeNiveau(e, p) && e.atkCd <= 0 && !(e.stagger > 0)) {
      if (state.rogue) { if (vu) { armerCoup(state, e); e.ang = Math.atan2(dy, dx); e.anim = e.crawl ? 'crawl' : 'idle'; continue; } }
      else { mordreHeros(state, e); e.atkCd = e.crawl ? CRAWL_ATTACK_DELAY : ATTACK_DELAY; e.atkAnim = .35; }
    }
    // marche ou arrêt : il faut MARCHE_S d'affilée pour changer (une poussée d'un voisin ne fait pas un pas)
    const bouge = Math.hypot(e.x - px, e.y - py) / dt >= 5;
    if (bouge === !!e.marche) e.marcheT = 0; else if ((e.marcheT = (e.marcheT || 0) + dt) >= MARCHE_S) { e.marche = bouge; e.marcheT = 0; }
    // recul : l'ennemi glisse en arrière dans sa pose de marche (plus de geste « touché »)
    e.anim = e.crawl ? (e.atkAnim > 0 ? 'attack' : 'crawl') : e.atkAnim > 0 && !(e.stagger > 0) ? 'attack' : !e.marche ? 'idle' : e.type === 'runner' ? 'run' : 'walk';
  }
  // séparation ennemis / ennemis et ennemis / joueur
  const list = state.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (a.enExec || a.etat === 'dort') continue;      // le héros est collé à lui
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j], dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 1e-4 && !a.chute && !b.chute && !b.enExec && memeNiveau(a, b)) {   // un corps à terre (ou porté par un géant) ne pousse personne
        const d = Math.sqrt(d2), pen = (rr - d) / 2, ux = dx / d, uy = dy / d, wa = b.r / rr, wb = a.r / rr;
        a.x -= ux * pen * wa * 2; a.y -= uy * pen * wa * 2; b.x += ux * pen * wb * 2; b.y += uy * pen * wb * 2;
      }
    }
    for (const p of state.joueurs) {
      const dx = p.x - a.x, dy = p.y - a.y, rr = a.r + p.r, d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 1e-4 && !p.aTerre && memeNiveau(a, p)) {
        const d = Math.sqrt(d2), pen = rr - d;
        p.x += dx / d * pen * .5; p.y += dy / d * pen * .5; a.x -= dx / d * pen * .5; a.y -= dy / d * pen * .5;
      }
    }
  }
  incarner(state, state.joueurs[0]);
  for (const e of list) { collideWalls(map, e); collideBarrels(state, e); }
  for (const p of state.joueurs) collideWalls(map, p);
}

// Le héros et les ennemis montent sur les tas de corps (ancien:1824). Hauteur d'image seulement : les coups et les
// collisions restent à plat.
function monterSurLesTas(state, dt) {
  const k = Math.min(1, dt * 10);
  const sol = o => (state.map.perche && o.toit ? state.map.toits[o.toit - 1].z : groundAt(state, o.x, o.y));
  for (const e of state.enemies) e.z0 = e.marches ? e.marches.z : (e.z0 || 0) + (sol(e) - (e.z0 || 0)) * k;
  for (const p of state.joueurs) if (p.marches || p.grimpe) p.z0 = (p.marches || p.grimpe).z; else p.z0 += (sol(p) + (p.sautZ || 0) - p.z0) * (p.saut ? Math.min(1, k * 3) : k);
}

// ---------- fin de partie ----------
// Héros mort : ce qui volait finit sa course sans rien blesser, allumer ni marquer. Balles et crachats s'arrêtent sur ce qu'ils
// touchent.
function finirLesTirs(state, dt) {
  const { map, player: p } = state;
  oterBalles(state);
  for (const b of state.bullets) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 8));
    const pres = (o, r) => Math.hypot(o.x - b.x, o.y - b.y) < r;
    b.life -= dt;
    for (let s = 0; s < steps && b.life > 0; s++) {
      b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
      if (arrete(state, b)) { b.x -= b.vx * dt / steps; b.y -= b.vy * dt / steps; b.life = 0; }
      else if (state.enemies.some(e => pres(e, e.r + 2)) || state.barrels.some(o => !o.exploded && pres(o, BARREL_R))) b.life = 0;
    }
  }
  for (const s of state.eshots) {
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.trav += 320 * dt;
    if (isWall(map, s.x, s.y) || Math.hypot(p.x - s.x, p.y - s.y) < p.r + 5
      || (s.trav > 30 && state.enemies.some(e => e !== s.owner && Math.hypot(e.x - s.x, e.y - s.y) < e.r + 4))) s.life = 0;
    if (s.life <= 0) state.events.push({ type: 'spitHit', x: s.x, y: s.y, bas: s.bas, z0: s.z0 || 0 });
  }
  state.eshots = state.eshots.filter(s => s.life > 0);
}

// ---------- pas de simulation ----------
// dt : temps réel (s). Tout le monde simulé (héros compris) avance de dt × state.echelleTemps, réduite pendant le ralenti ; seule la
// visée est immédiate. Par-dessus, state.tempo ralentit tout sauf les armes à feu. Qui dessine ce monde doit l'avancer du même temps (main.js : renderFrame).
export const ROUE_LENT = .2;                         // vitesse du monde pendant que la roue des armes est ouverte
export function stepGame(state, input = {}, dt = 0) {
  dt = clamp(dt, 0, DT_MAX);
  if (state.rogue && (state.rogue.ouverture || state.rogue.choix || state.rogue.prime || state.rogue.boutique && !state.rogue.abri) && !state.over) return state;   // roguelite : un casier s'ouvre (butinEcran.js), ou il choisit la suite (choixEcran.js) : tout attend
  if (state.over) arreterRalenti(state); else { dt = avancerRalenti(state, dt); if (state.rogue && state.echelleTemps > 0) dt = concentrer(state, input, dt); }
  if (input.roue && !input.joueurs && !state.duel) { dt *= ROUE_LENT; state.echelleTemps *= ROUE_LENT; }   // seul, le temps de choisir son arme
  state.echelleRalenti = state.echelleTemps;        // sans l'arrêt sur un coup : ce que le HUD montre (bords assombris)
  if (state.arret > 0 && !state.over) {            // coup de mêlée qui porte : tout se fige un instant (weapons.js)
    state.arret -= dt; dt *= ARRET_LENT; state.echelleTemps *= ARRET_LENT;
  }
  const tues = state.kills, dtTir = dt; dt *= state.tempo || 1;   // tout le jeu, sauf les armes à feu et ce qu'elles tirent (tickWeapons, updateBullets)
  if (state.over) {   // les derniers tirs, membres et corps finissent leur course
    finirLesTirs(state, dtTir); updateGibs(state, dt); updateRagdolls(state, dt); calmerVoitures(state, dt);
    return state;
  }
  state.time += dt;
  if (input.vueL > 0 && input.vueH > 0) { state.vueL = input.vueL; state.vueH = input.vueH; }
  if (state.rogue) updateRogue(state, dt); else if (state.duel) updateDuel(state, dt); else updateWaves(state, dt);
  if (state.duel && state.over) return state;       // duel : le ralenti de la dernière mort est fini
  // chaque héros debout, avec ses commandes (input.joueurs : une par héros, à deux) ; ses événements portent son numéro (j)
  const entrees = state.duel ? entreesDuel(state, input, dt) : input.joueurs || [input];
  for (let i = 0; i < state.joueurs.length; i++) {
    const p = state.joueurs[i];
    if (p.aTerre && !p.exec) continue;
    incarner(state, p); if (p.aTerre) { avancerExecution(state, p, dt); continue; }   // tombé pendant qu'il en tenait un : le geste se termine
    const n0 = state.events.length;
    updatePlayer(state, entrees[i] || {}, dt * tempsHeros(state));   // au ralenti, il garde un peu d'avance (nettoyage.js)
    if (i) for (let k = n0; k < state.events.length; k++) state.events[k].j = i;
    if (!state.rogue && !state.duel && state.time - p.lastHit > REGEN_DELAY && p.hp < PLAYER_HP) p.hp = Math.min(PLAYER_HP, p.hp + REGEN_RATE * dt);   // ancien:1632
  }
  incarner(state, state.joueurs[0]);
  if (state.joueurs.length > 1 && !state.duel) { rejoindre(state); retenir(state); for (const p of state.joueurs) collideWalls(state.map, p); reanimer(state, dt, PLAYER_HP); }
  suivreChamp(state, dt);
  updateCombo(state);
  if (!state.rogue && !state.duel) updatePickups(state, dt);
  updateEnemies(state, dt);
  updateChien(state, dt);
  updateBullets(state, dtTir);
  updateEshots(state, dt);
  updateBarrels(state, dt);
  updateGrenades(state, dt, explode);
  if (state.rogue) updateJets(state, dt);
  updateCars(state, dt);
  updateGibs(state, dt);
  updateRagdolls(state, dt); suivreChutes(state);
  if (state.rogue) updateChocs(state, dt);          // ceux qu'un coup de pied a projetés
  updateLancers(state, dt);                         // corps levés par un géant, impacts des corps lancés
  monterSurLesTas(state, dt);
  if (state.rogue) entendre(state);                 // tirs, coups, explosions et morts de ce pas : bruit et jauge (rogue.js)
  incarner(state, state.joueurs[0]);
  // à la fin du pas : une seule fois pour plusieurs morts, et jamais si le héros est mort dans le même pas
  if (state.kills > tues && !state.over && !state.inBreak && !state.toSpawn && !state.enemies.length) {
    let m = null; for (const ev of state.events) if (ev.type === 'death') m = ev;   // le dernier mort : la caméra va le voir
    { const t = state.joueurs[m && m.j || 0]; lancerRalenti(state, m && { x: m.x, y: m.y, z0: m.z0, cause: m.cause, sx: t.x, sy: t.y, j: m.j || 0 }); }
  }
  return state;
}
