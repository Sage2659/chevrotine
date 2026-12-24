// Arsenal du joueur : sélection, tir, recharge, mêlée. Pur, aléatoire par state.rng.
// state.arsenal[id] = { unlocked, ammo, cd (s avant le prochain coup), side (±1), mag, reloadT, repos } :
//   ammo    toutes les cartouches possédées, celles du chargeur comprises (Infinity : pistolet et mêlée) ;
//   mag     cartouches prêtes à tirer (armes à chargeur seulement : w.mag) ; reloadT  s avant la fin de la recharge, 0 = aucune ;
//   repos   s écoulées depuis le dernier tir : chargeur entamé, la recharge part seule au bout de REPOS_S.
// La recharge (w.reload secondes) continue quand on change d'arme ; l'arme ne tire jamais pendant ce temps. Rangée, elle finit en
// silence : `reload` et `recharge` ne sont émis que si l'arme est en main à cet instant (ni son, ni douille).
// state.player.dispersion multiplie l'ouverture des tirs (1 : celle de la table ; moins : plus serrée).
// Visée laser : state.laser = { niveau (0 : pas encore obtenue, à 3), actif (le choix du joueur) }. Le niveau suit la vague ; allumée,
//   elle resserre les tirs. Événement laserNiveau { niveau } à l'obtention et à chaque amélioration. Le trait : render/laser.js.
// Événements : shot { x, y, ang, weapon } ; reload { x, y, weapon } au début de la recharge ; empty ;
//   recharge { x, y, z0, ang, weapon, etape } : 'ejecte' (n : étuis vides qui sautent), 'charge', 'ferme' (l'arme est prête) ;
//   swing { x, y, z0, ang, weapon, hits (ennemis touchés), side, incline } : side 1, le coup va de la droite du héros vers sa gauche ;
//     −1, l'inverse ; incline 1 : en diagonale, de haut en bas (0 : à plat) ; −1 : uppercut, de bas en haut. Cinq coups, au hasard (COUPS).
import { WEAPON_LIST, WEAPONS } from './config.js';
import { isWall } from './arena.js';
import { memeNiveau, murPour } from './couvert.js';
import { hurtEnemy, igniteBarrel, knockbackSpeed } from './game.js';
import { carAtXY } from './cars.js';
import { frapperCadavre } from './ragdoll.js';
import { commencerExecution, executable } from './executions.js';
import { mainsNues } from './inventaire.js';
import { reglee } from './ameliorations.js';
import { talent } from './base.js';
import { cadenceProgres, coupDouble, renforcer, souffleProgres, usureProgres } from './progres.js';

export { WEAPON_LIST, WEAPONS };

const BOUCHE = 22;                                  // distance du joueur au départ des balles
const LEVE_TIR = .7;                                 // s debout après un tir accroupi (couvert.js)
const HASARD = .5;                                  // écart d'un plomb dans son secteur (0 : au milieu, 1 : tout le secteur)
export const REPOS_S = 3;                           // option « recharge auto » (state.rechargeAuto) : après tant de s sans tirer
export const ECART_DUAL = 7;                        // unités, de l'axe du héros à la ligne de tir de chaque pistolet akimbo
// Par niveau de laser : portée du trait (unités, depuis le canon), ouverture des tirs, et vague où il est atteint.
export const PORTEES_LASER = [0, 260, 420, 700], DISPERSIONS_LASER = [1, .85, .7, .55], VAGUES_LASER = [0, 3, 6, 10];
const PORTEE = 860;                                 // unités parcourues par une balle ou un plomb qui ne touche rien
const EJECTE = .15, CHARGE = .45;                   // étapes de la recharge (part de sa durée), calées sur le geste (aimPose.js)
const MECHE_MELEE = 1.2;                            // s : un baril frappé laisse le temps de reculer

export function createArsenal() {
  const a = {};
  for (const w of WEAPON_LIST) a[w.id] = { unlocked: w.unlock === 0, ammo: w.unlock === 0 ? w.start : 0, cd: 0, side: 1, mag: w.mag || 0, reloadT: 0, repos: 0 };
  return a;
}

// Arme de mêlée de départ, tirée au sort à chaque partie (restart.js) ; elle remplace la batte et le héros l'a en main.
// Les autres armes de départ sont hors jeu (horsJeu : jamais gagnées au score), sauf le katana, toujours gagné à son score.
export const ARMES_DEPART = ['pied', 'bat', 'hache', 'katana', 'barre'];
export function armeDepart(state, id) {
  if (!ARMES_DEPART.includes(id)) return;
  for (const k of ARMES_DEPART) {
    const st = state.arsenal[k];
    if (k === id) { st.unlocked = true; st.ammo = Infinity; st.horsJeu = false; }
    else if (k !== 'katana') { st.unlocked = false; st.ammo = 0; st.horsJeu = true; }
  }
  state.player.weapon = id;
}

const utilisable = (state, id) => state.arsenal[id].unlocked && state.arsenal[id].ammo > 0;

export function selectWeapon(state, id) {
  if (WEAPONS[id] && utilisable(state, id) && state.player.weapon !== id) { state.player.weapon = id; state.events.push({ type: 'changeArme', weapon: id }); }
}

// dir : +1 suivante, −1 précédente ; saute les armes verrouillées ou vides.
export function cycleWeapon(state, dir) {
  const n = WEAPON_LIST.length, cur = WEAPON_LIST.findIndex(w => w.id === state.player.weapon);
  for (let k = 1; k <= n; k++) {
    const w = WEAPON_LIST[(cur + dir * k + n * 2) % n];
    if (utilisable(state, w.id)) { if (w.id !== state.player.weapon) state.events.push({ type: 'changeArme', weapon: w.id }); state.player.weapon = w.id; return; }
  }
}

// ---------- recharge ----------
const entame = (w, st) => !!w.mag && st.mag < Math.min(w.mag, st.ammo);
function commencerRecharge(state, w, st) {
  st.reloadT = w.reload;
  if (state.player.weapon === w.id) state.events.push({ type: 'reload', x: state.player.x, y: state.player.y, weapon: w.id });
}
// Recharge l'arme en main ; sans effet si elle n'a pas de chargeur, s'il est plein ou si la recharge est en cours.
export function recharger(state) {
  const st = state.arsenal[state.player.weapon], w = renforcer(state, reglee(WEAPONS[state.player.weapon], st));
  if (entame(w, st) && st.reloadT <= 0) commencerRecharge(state, w, st);
}
function etape(state, w, nom, n) {
  const p = state.player;
  if (p.weapon === w.id) state.events.push({ type: 'recharge', x: p.x, y: p.y, z0: p.z0 || 0, ang: p.angle, weapon: w.id, etape: nom, n });
}

// Délais et recharges de toutes les armes, en main ou non.
export function tickWeapons(state, dt) {
  const p = state.player, cadence = cadenceProgres(state);   // roguelite : l'élan et les bonus du héros (progres.js)
  p.endurance ??= ENDURANCE.max; p.reposEndurance = (p.reposEndurance || 0) + dt;
  if (p.reposEndurance >= ENDURANCE.attente && p.endurance < ENDURANCE.max) p.endurance = Math.min(ENDURANCE.max, p.endurance + ENDURANCE.regen * souffleProgres(state) * dt);
  if (p.cdVertical > 0) p.cdVertical = Math.max(0, p.cdVertical - dt);
  if (p.elan > 0 && (p.elan -= dt) <= 0) {         // il retombe : le coup s'abat
    p.elan = 0; const w = WEAPONS[p.weapon];
    if (w && w.type === 'melee' && !state.over) fireMelee(state, renforcer(state, reglee(w, state.arsenal[p.weapon])), state.arsenal[p.weapon], true);
  }
  for (const base of WEAPON_LIST) {
    const st = state.arsenal[base.id], w = renforcer(state, reglee(base, st));
    if (st.cd > 0) st.cd -= dt * cadence;
    if (!w.mag || !st.unlocked) continue;
    if (st.reloadT > 0 && w.parCartouche) {          // une cartouche à la fois ; tant qu'il en manque, la suivante
      st.reloadT -= dt;
      if (st.reloadT <= 0) {
        st.mag = Math.min(w.mag, st.ammo, st.mag + 1); etape(state, w, 'cartouche');
        if (entame(w, st)) st.reloadT += w.reload; else { st.reloadT = 0; etape(state, w, 'ferme'); }
      }
      continue;
    }
    if (st.reloadT > 0) {
      const avant = 1 - st.reloadT / w.reload, k = avant + dt / w.reload;
      st.reloadT -= dt;
      if (avant < EJECTE && k >= EJECTE) etape(state, w, 'ejecte', w.mag - st.mag);
      if (avant < CHARGE && k >= CHARGE) etape(state, w, 'charge');
      if (st.reloadT <= 0) { st.reloadT = 0; st.mag = Math.min(w.mag, st.ammo); etape(state, w, 'ferme'); }
      continue;
    }
    st.repos += dt;
    if (entame(w, st) && (st.mag <= 0 || (state.rechargeAuto && st.repos >= REPOS_S))) commencerRecharge(state, w, st);
  }
}

// ---------- visée laser ----------
export const niveauLaser = vague => VAGUES_LASER.findLastIndex(v => vague >= v);
// Au début d'une vague.
export function monterLaser(state) {
  const n = niveauLaser(state.wave), l = state.laser;
  if (n > l.niveau) { l.niveau = n; state.events.push({ type: 'laserNiveau', niveau: n }); }
}
// Une fois par pas, avant le tir. basculer : le joueur l'allume ou l'éteint ; sans effet tant qu'il ne l'a pas.
export function reglerLaser(state, basculer) {
  const l = state.laser; if (!l.niveau) return;
  if (basculer) l.actif = !l.actif;
  state.player.dispersion = l.actif ? DISPERSIONS_LASER[l.niveau] : 1;
}
// Le trait est-il visible ? Pas en mêlée, ni canons ouverts, ni une fois la partie finie.
export function laserAllume(state) {
  const { laser, player, arsenal, over } = state;
  return laser.niveau > 0 && laser.actif && !over && WEAPONS[player.weapon].type !== 'melee' && !(arsenal[player.weapon].reloadT > 0);
}

// ---------- tir ----------
export function shootBullet(state, x, y, a, w) {
  const sp = w.speed * (.92 + state.rng() * .16);
  const p = state.player;
  state.bullets.push({ x, y, ox: p.x, oy: p.y, toit: p.toit || 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: w.dmg, kb: w.kb || 1, life: PORTEE / sp, heavy: !!w.heavy, weapon: w.id });
}

// Plombs : un par secteur égal de la gerbe, avec un léger hasard. Une balle seule : n'importe où dans l'ouverture.
function fireBullets(state, w, st) {
  const p = state.player, ax = Math.cos(p.angle), ay = Math.sin(p.angle), ouverture = w.spread * p.dispersion, n = w.pellets;
  let sx = p.x + ax * BOUCHE, sy = p.y + ay * BOUCHE;
  if (w.dual) { st.side = -st.side; sx += -ay * ECART_DUAL * st.side; sy += ax * ECART_DUAL * st.side; }
  // canon enfoncé dans un mur : les balles partent d'avant lui, sinon elles en ressortiraient par un coin
  let bx = p.x, by = p.y;
  for (let k = 1; k <= 6; k++) { const x = p.x + (sx - p.x) * k / 6, y = p.y + (sy - p.y) * k / 6; if (murPour(state.map, p, x, y)) break; bx = x; by = y; }
  for (let i = 0; i < n; i++) {
    const h = state.rng() * 2 - 1, part = n > 1 ? (2 * i + 1 + h * HASARD) / n - 1 : h;
    shootBullet(state, bx, by, p.angle + part * ouverture, w);
  }
  if (p.accroupi) p.leveT = LEVE_TIR;                // il se relève le temps de tirer : il n'est plus à couvert
  state.events.push({ type: 'shot', x: sx, y: sy, weapon: w.id, ang: p.angle });
  if (w.recul) { p.rvx = (p.rvx || 0) - Math.cos(p.angle) * w.recul; p.rvy = (p.rvy || 0) - Math.sin(p.angle) * w.recul; }   // léger recul du héros (game.js)
}

// ---------- mêlée ----------
// Le chemin du coup est-il libre ? Seul ce qui arrête une balle l'arrête : murs, bâtiments, voitures.
function cheminLibre(map, p, x1, y1) {
  const x0 = p.x, y0 = p.y;
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 5);
  for (let i = 1; i < n; i++) if (murPour(map, p, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
  return true;
}
const frappees = [], touches = [];                  // voitures, ennemis touchés par le coup en cours                               // voitures déjà touchées par le coup en cours
const ecartAngle = (a, b) => { const d = (a - b) % (Math.PI * 2); return Math.abs(d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d); };

// Un coup porte d'un seul tenant, à l'instant où il part : l'image du mouvement suit. Il touche chaque cercle (ennemi, baril) qui
// déborde sur le secteur { portée, arc }, une fois. Voitures : la première
// rencontrée au milieu et sur chaque bord du secteur sonne (carHit, melee) sans rien perdre, elle n'exploserait qu'au nez du joueur.
// Directions d'un coup de mêlée : [side, incline] ; de gauche à droite, de droite à gauche, haut droite → bas gauche, haut gauche → bas droite,
// uppercut (de bas en haut, il soulève le zombie).
// Tirées d'un compteur de coups (pas de state.rng : les autres tirages ne changent pas), jamais deux fois la même d'affilée.
const COUPS = [[-1, 0], [1, 0], [1, 1], [-1, 1], [1, -1]];
function choisirCoup(st) {
  st.coups = (st.coups || 0) + 1;
  const h = (Math.imul(st.coups, 2654435761) >>> 0) >>> 13;
  let k = h % COUPS.length;
  if (k === st.dernierCoup) k = (k + 1 + (h >>> 4) % (COUPS.length - 1)) % COUPS.length;
  st.dernierCoup = k; [st.side, st.incline] = COUPS[k];
}
// Coup vertical (les deux gâchettes, clic droit) : de haut en bas, étroit ; achève un zombie au sol (rampant ou renversé) et
// frappe le cadavre le plus proche devant soi, qui éclate au COUPS_CADAVRE-ième coup (ragdoll.js).
// Coup vertical : arc (°), portée en plus, cadence × cd ; attente : s avant d'en refaire un (state.player.cdVertical).
// Il saute d'abord (élan : ELAN_S s, événement 'elan'), les bras montent avec lui ; le coup part quand il retombe (player.elan).
export const VERTICAL = { arc: 50, portee: 10, cd: 1.3, attente: 3 }, ELAN_S = .42;
// Coup qui porte : le monde se fige un instant (state.arret, s réelles ; game.js), plus longtemps au coup vertical.
// Endurance (player.endurance, 0 à max) : chaque coup de mêlée en coûte ; elle revient (regen /s) après `attente` s sans frapper.
// Trop basse pour le coup : il ne part pas (événement 'essouffle').
export const ENDURANCE = { max: 100, coup: 12, vertical: 28, regen: 32, attente: .6 };
export const ARRET_COUP = .06, ARRET_VERTICAL = .16;
// Le coup, donné du héros vers p.angle (demi-ouverture en rad), atteint-il o ?
function aPortee(state, o, reach, demi) {
  const p = state.player, dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
  if (d >= reach + o.r) return false;
  if (d > o.r && ecartAngle(Math.atan2(dy, dx), p.angle) > demi + Math.asin(o.r / d)) return false;
  return memeNiveau(o, p) && cheminLibre(state.map, p, o.x, o.y);
}
// Roguelite : l'arme trouvée s'use d'un cran (coup qui porte, exécution) et finit par casser ; le couteau reste.
export function user(state, arme) {
  const p = state.player, st = state.arsenal[arme];
  if (st.usure === undefined || (st.usure -= (talent(state, 'poigne') ? 2 / 3 : 1) * usureProgres(state)) > 0) return;
  st.unlocked = false; st.ammo = 0; st.usure = undefined; st.cassee = st.horsJeu = true;   // gardée : l'armurier de l'abri peut la refaire (abri.js)
  state.events.push({ type: 'casse', x: p.x, y: p.y, weapon: arme });
  p.weapon = armeDeSecours(state); state.events.push({ type: 'changeArme', weapon: p.weapon });
}
// Roguelite : le zombie le plus proche, devant lui, qui peut être assassiné (executions.js), ou null ; lu aussi par l'affichage (overlay.js, tactile.js).
export const SAISIE = { portee: 52, demi: 1.2 };      // unités, rad
export function victime(state) {
  const p = state.player; if (!state.rogue || p.exec || p.porte || p.saut || p.elan > 0 || mainsNues(state)) return null; let v = null, dmin = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y); if (d >= dmin || d > SAISIE.portee + e.r || !executable(state, e) || !aPortee(state, e, SAISIE.portee, SAISIE.demi)) continue;
    v = e; dmin = d;
  }
  return v;
}
// Assassinat, avec l'arme en main, à feu comprise (sans tirer). Vrai s'il a saisi quelqu'un.
export function assassiner(state) {
  const p = state.player, v = victime(state); if (!v || p.execT > 0) return false;
  const st = state.arsenal[p.weapon]; st.cd = Math.max(st.cd, .35); st.repos = 0; p.piedT = p.crosseT = -1;
  commencerExecution(state, v, p.weapon); return true;
}
function fireMelee(state, w, st, vertical = false) {
  if (vertical) { st.side = 1; st.incline = 2; } else choisirCoup(st);
  const p = state.player, { map } = state, demi = (vertical ? VERTICAL.arc : w.arc) * Math.PI / 360, cause = w.cut ? 'blade' : 'melee', reach = w.reach + (vertical ? VERTICAL.portee : 0);
  const atteint = o => aPortee(state, o, reach, demi);
  let hits = 0; touches.length = 0;
  for (const e of state.enemies.slice()) {          // copie : les morts quittent la liste
    if (e.dead || !atteint(e)) continue;
    hits++;
    const a = Math.hypot(e.x - p.x, e.y - p.y) > 1 ? Math.atan2(e.y - p.y, e.x - p.x) : p.angle, k = knockbackSpeed(w.dmg, w.kb);
    touches.push(e.id);
    const acheve = vertical && (e.crawl || e.auSol > 0) && e.type !== 'brute';   // au sol : achevé d'un coup
    hurtEnemy(state, e, acheve ? e.hp + w.dmg : w.dmg, Math.cos(a) * k, Math.sin(a) * k, cause, w.id, st.side, st.incline);
  }
  if (vertical) {                                   // le cadavre le plus proche devant soi
    let cible = null, dmin = Infinity;
    for (const c of state.corpses) {
      if (touches.includes(c.id)) continue;          // tué par ce coup-ci : le coup suivant l'écrasera
      const m = c.pts[1], dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
      if (d < reach + 12 && d < dmin && (d < 8 || ecartAngle(Math.atan2(dy, dx), p.angle) < demi + .2) && cheminLibre(map, p, m.x, m.y)) { cible = c; dmin = d; }
    }
    if (cible) { hits++; frapperCadavre(state, cible, p.angle, cause); }
  }
  for (const b of state.barrels) if (!b.exploded && atteint(b)) igniteBarrel(state, b, MECHE_MELEE);
  frappees.length = 0;
  if (!p.toit) for (let i = -1; i <= 1; i++) {
    const a = p.angle + i * demi * .7, c = Math.cos(a), s = Math.sin(a);
    let d = 0; while (d < w.reach && !isWall(map, p.x + c * d, p.y + s * d)) d += 3;
    const x = p.x + c * d, y = p.y + s * d, n = d < w.reach ? carAtXY(map, x, y) : -1;
    if (n < 0 || state.cars[n].wreck || frappees.includes(n)) continue;
    frappees.push(n); state.events.push({ type: 'carHit', x: x - c * 3, y: y - s * 3, n, melee: true });
  }
  state.events.push({ type: 'swing', x: p.x, y: p.y, z0: p.z0 || 0, ang: p.angle, weapon: w.id, hits, side: st.side, incline: st.incline });
  if (hits) state.arret = Math.max(state.arret || 0, vertical ? ARRET_VERTICAL : ARRET_COUP);
  if (hits && state.rogue) user(state, w.id);
}
// Arme prise quand celle en main est vide ou cassée : le couteau en roguelite, le pistolet ailleurs.
const armeDeSecours = state => (!state.rogue ? 'pistol' : state.arsenal.couteau.unlocked ? 'couteau' : WEAPON_LIST.find(w => w.type === 'melee' && utilisable(state, w.id))?.id || 'couteau');   // couteau lancé (jets.js) : une autre arme de mêlée, sinon mains nues

export function fire(state, vertical = false) {
  const p = state.player, st = state.arsenal[p.weapon], w = renforcer(state, reglee(WEAPONS[p.weapon], st));
  if (st.cd > 0) return;
  if (vertical && w.type === 'melee' && p.cdVertical > 0) return;   // coup vertical pas encore prêt
  if (p.elan > 0) return;                           // en l'air : il ne fait que retomber et frapper
  if (w.type === 'melee') {
    const cout = vertical ? ENDURANCE.vertical : ENDURANCE.coup;
    p.endurance ??= ENDURANCE.max;
    if (p.endurance < cout) { if (!p.essouffle) state.events.push({ type: 'essouffle' }); p.essouffle = true; return; }
    p.essouffle = false; p.endurance -= cout; p.reposEndurance = 0;
  }
  if (st.ammo <= 0) {
    state.events.push({ type: 'empty' });
    st.cd = .3; p.weapon = armeDeSecours(state);
    return;
  }
  if (w.parCartouche && st.reloadT > 0 && st.mag > 0) { st.reloadT = 0; etape(state, w, 'ferme'); }   // il tire : la recharge s'arrête là
  if (w.mag && (st.reloadT > 0 || st.mag <= 0)) return;   // en recharge, ou elle commence à l'image suivante
  st.cd = w.rate; st.repos = 0;
  if (w.type === 'melee' && vertical) {             // élan d'abord, coup à l'atterrissage (tickWeapons)
    st.cd = w.rate * VERTICAL.cd + ELAN_S; p.cdVertical = VERTICAL.attente; p.elan = ELAN_S;
    state.events.push({ type: 'elan', x: p.x, y: p.y, ang: p.angle, weapon: w.id }); return;
  }
  if (w.type === 'melee') { fireMelee(state, w, st); return; }
  fireBullets(state, coupDouble(state, w, st) ? { ...w, dmg: w.dmg * 2 } : w, st);
  if (w.mag) st.mag--;
  st.ammo--;                                        // Infinity le reste
  if (st.ammo <= 0) p.weapon = armeDeSecours(state);
  else if (w.mag && st.mag <= 0) commencerRecharge(state, w, st);
}
