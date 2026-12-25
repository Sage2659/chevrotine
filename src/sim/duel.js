// Mode duel : un contre un, sur l'une des cartes scierie.js ou shoothouse.js (map.mode : 'duel'). Pur : ni DOM ni Three.js, hasard par state.rng.
// Chacun a DUEL.pv points de vie (deux balles de pistolet, une d'arme lourde, deux ou trois cartouches), revient très vite avec le petit pistolet, et prend mieux sur
// l'établi de son camp. Une seule grande arme à la fois (p.feu, katana compris) ; le couteau est toujours l'arme secondaire : il se lance, et se reprend en marchant
// dessus (ou revient seul). Celui qui marche sur le couteau de l'autre le lui prend (p.lameSienne, p.lameAutre) : il en a deux à lancer, et l'autre n'en a plus
// tant que le voleur est en vie ou que lui-même n'est pas revenu en jeu. Bras perdu, jambe criblée, baroud d'honneur : duelCorps.js ; contres : parade.js ; murs qui cèdent : parois.js.
//   state.duel = { but (victoires à atteindre), scores [j1, j2], bot (l'adversaire est joué par duelBot.js), attente (s avant le départ),
//                  debouts (morts encore debout : duelChutes.js), lames (couteaux lancés), frappes (coups partis, pas encore portés), restes (par joueur : { vie, corps } de ses dernières morts), armes (par joueur : { id, x, y, t (s restantes), corps, sol }, l'arme laissée à sa dernière mort, ou null), vuT (s où le joueur 1 voit encore l'autre), finT (s avant la fin, −1 : la partie continue), gagnant (−1 : personne), ia (duelBot.js) }
//   Chaque héros : feu (son arme à feu), retourT (s avant son retour), protegeT (s d'invulnérabilité), stand (arme de l'établi à portée de main, ou null) et place (où elle est).
//   initDuel(state)                    depuis createGame : pas de chien, pas de zombies, deux héros face à face
//   updateDuel(state, dt)              à la place des vagues : départ, retours, établi, couteaux lancés
//   entreesDuel(state, input, dt)      les commandes de chacun, le bot compris
//   commandesDuel(state, p, input)     ne garde que ce qu'un duel permet ; ramassage, lancer et coup de couteau se font ici
//   toucherDuel(state, b)              une balle : a-t-elle touché l'adversaire ? ; blesser(state, cible, dégâts, auteur, arme, angle)
// Événements : duelCompte { n }, duelDepart, armePrise { x, y, n, weapon }, duelMort { x, y, n, par, weapon }, duelRetour { x, y, n }, lameReprise { x, y, n, vole },
//   duelFin { gagnant }, duelTouche { n (le tireur), mort, corps } : son coup a porté, baroud { x, y, n, ang }, contre { x, y, ang, lames }, playerHurt (game.js), et ceux du lancer (jets.js) : jet, jetTouche, jetMur, jetSol.
import { ARMES_DUEL, WEAPONS } from './config.js';
import { isWall } from './arena.js';
import { ajouterJoueur2, incarner } from './coop.js';
import { coupDeCouteau, createArsenal, ENDURANCE } from './weapons.js';
import { lancerRalenti } from './ralenti.js';
import { collideWalls } from './game.js';
import { commandeBot, oublier } from './duelBot.js';
import { abattre } from './mortHeros.js';
import { retirerCorps } from './ragdoll.js';
import { aAchever, allure, BAROUD, cause, chevrotine, deuxMains, entier, manchot, membre, tomberEnBaroud } from './duelCorps.js';
import { devier, devierBalle, pare, PARADE, tinter, updateFrappes } from './parade.js';
import { poserParois } from './parois.js';
import { protege } from './couvert.js';
import { commencerExecution } from './executions.js';
import { choisirChute, DEBOUT_MORT, frapperDebout, nettoyerDebouts, pousser, resteDebout, suivreDebout, toucherDebout, trembler, viseeSecouee } from './duelChutes.js';

export const DUEL = { pv: 100, but: 10, retour: 1.2, protege: 1, attente: 3, soinDelai: 4, soin: 50, stand: 34, fin: .5, vu: .3 };   // s, PV, PV/s, unités
export const LAME = { vitesse: 780, portee: 620, rayon: 18, prise: 30, retour: 5, delai: .45, vol: .2 };                                // unités/s, unités, s
const ARME_SOL = 15;                                 // s : l'arme du dernier mort de chaque joueur se ramasse près de lui
export const CADAVRES = 3;                           // par joueur : au suivant, le plus ancien s'en va avec ses morceaux ; le sang reste
const CROISE = 24, PARE_R = 58;                      // unités : deux couteaux se touchent ; une lame en atteint un
export const ARME_DEPART = 'pistol';
export const LISTE_DUEL = [WEAPONS.pistol, WEAPONS.double, ...ARMES_DUEL, WEAPONS.katana, WEAPONS.couteau];
// Dégâts d'une balle, d'un plomb ou d'un coup : un seul nombre, ou [[jusqu'à cette distance, dégâts], …].
// Chevrotine (SPAS 8 plombs, double 10) : au corps à corps, une cartouche tue si presque tous les plombs portent ; de près il en faut deux, de loin trois.
export const DEGATS = { pistol: 50, m1911: 50, deagle: 100, spas: [[64, 15], [250, 11], [Infinity, 6]], double: [[64, 13], [210, 9], [Infinity, 4.8]], verrou: 100, sniper: 100, couteau: 100, lame: 100, katana: 100 };
const PERCE = .6, GLISSE_RAYON = .6;                  // une balle de Deagle qui a traversé un panneau ; en glissade, plus dur à toucher
// Ouverture des tirs : à la hanche, puis en visant (clic droit, LT). Le sniper ne sert qu'à la lunette.
const TENUE = { pistol: [1.9, 1.2], m1911: [1, .5], deagle: [1.3, .6], verrou: [4, .5], sniper: [45, .5] }, PAS_LUNETTE = .5;

export const degatsDuel = (arme, d) => { const g = DEGATS[arme] || 25; return Array.isArray(g) ? g.find(q => d < q[0])[1] : g; };
export const adversaire = (state, p) => state.joueurs[1 - p.n];

function arsenalDuel() {
  const a = createArsenal(); for (const k in a) { a[k].unlocked = false; a[k].ammo = 0; a[k].horsJeu = true; }
  for (const w of LISTE_DUEL) a[w.id] = { unlocked: false, ammo: Infinity, cd: 0, side: 1, mag: w.mag || 0, reloadT: 0, repos: 0 };
  a.couteau.unlocked = a[ARME_DEPART].unlocked = true;
  return a;
}
function equiper(state, p) {
  p.arsenal = arsenalDuel(); if (state.player === p) state.arsenal = p.arsenal;
  entier(p); Object.assign(p, { glisse: null, accroupi: false, gachette: true, pressT: 0, exec: null, execT: 0, enExec: null, frappeA: -9, place: null, feu: ARME_DEPART, weapon: ARME_DEPART, hp: DUEL.pv, lastHit: -99, grenades: 0, grenadeMain: false, specials: null, endurance: ENDURANCE.max, essouffle: false, dispersion: 1, rvx: 0, rvy: 0, suiviArme: null, armeAvant: null, lameCd: 0, piedT: -1, piedCd: 0, lameSienne: true, lameAutre: false, stand: null, tremble: null, frappeVue: -9 });
}
export function initDuel(state) {
  state.chien = null; state.laser.niveau = 0; poserParois(state.map);
  state.duel = { but: DUEL.but, scores: [0, 0], bot: true, attente: DUEL.attente, vuT: 0, debouts: [], lames: [], frappes: [], restes: [[], []], armes: [null, null], finT: -1, gagnant: -1, ia: null };
  const [p] = state.joueurs, q = ajouterJoueur2(state), A = state.map.apparitions;
  for (const j of [p, q]) { equiper(state, j); [j.x, j.y] = A[4 + j.n]; j.angle = j.n ? Math.PI : 0; j.retourT = j.protegeT = 0; }
  incarner(state, p);
}

// Rien n'arrête une balle entre ces deux points (elle passe au-dessus des caisses basses et des sacs, à travers le grillage).
export function ligneDeTir(map, x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
  for (let i = 1; i < n; i++) if (isWall(map, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
  return true;
}

// ---------- blessures ----------
// ou : { x, y (où la balle est entrée), dist (parcourue), volee (sa cartouche), sens (coup de lame) }.
export function blesser(state, cible, dmg, auteur, arme, ang = undefined, ou = {}) {
  const D = state.duel;
  if (state.over || D.finT >= 0 || cible.aTerre || cible.enExec || cible.protegeT > 0) return;
  const fini = !!cible.agonie; if (fini && cible.agonie.t > BAROUD.duree - .25) return;   // le reste de la même cartouche
  cible.hp = Math.max(0, cible.hp - dmg); cible.lastHit = state.time;
  // un coup mortel sur quelques-uns : il tombe sans être mort (baroud), ou il est mort sans être tombé (debout)
  const dist = ou.dist ?? (auteur ? Math.hypot(cible.x - auteur.x, cible.y - auteur.y) : 0), mort = cible.hp <= 0, h = mort && !fini && auteur ? state.rng() : .5;
  const baroud = h < BAROUD.part, debout = h > 1 - DEBOUT_MORT.part && resteDebout(arme) && D.scores[1 - cible.n] + 1 < D.but;
  state.events.push({ type: 'playerHurt', x: cible.x, y: cible.y, z0: 0, dmg, mort: mort && !baroud, n: cible.n, j: cible.n, ang });
  if (auteur) state.events.push({ type: 'duelTouche', n: auteur.n, mort, corps: false });
  if (!mort || baroud) pousser(cible, arme, ang, dist);
  if (baroud) { tomberEnBaroud(state, cible, auteur, arme, ang); return; }
  if (mort) {
    const chute = fini ? null : debout ? { jeu: 'debout' } : choisirChute(state, cible, arme, ang, dist);
    tuer(state, cible, auteur ? auteur.n : 1 - cible.n, arme, ang, { coupe: arme === 'katana' ? ou.sens || 1 : 0, chute }); if (debout) suivreDebout(state, cible, 1 - cible.n, ou.volee);
    return;
  }
  trembler(state, cible, arme);
  if (membre(state, cible, arme, ou.x, ou.y, ou.volee) === 'arm' && deuxMains(cible.feu)) lacher(state, cible);
}
// Un bras en moins : l'arme à deux mains tombe, il ressort le petit pistolet.
function lacher(state, p) { p.arsenal[p.feu].unlocked = false; p.arsenal[ARME_DEPART].unlocked = true; p.feu = ARME_DEPART; if (p.weapon !== 'couteau') p.weapon = ARME_DEPART; state.events.push({ type: 'changeArme', weapon: p.weapon, j: p.n }); }
// Fin d'une mise à mort (executions.js) : le point, et le corps reste tel que les coups l'ont laissé.
export function achever(state, cible, auteur, arme) { if (cible.aTerre) return; cible.enExec = null; tuer(state, cible, auteur.n, arme, cible.hitAng ?? auteur.angle, { entier: true }); }
// Ce qu'il laisse à chaque mort : son corps, et les morceaux de cette vie-là (g.vie).
function compterCorps(state, p) {
  const R = state.duel.restes[p.n], vie = p.vies = (p.vies || 0) + 1; R.push({ vie, corps: p.corps });
  for (const g of state.gibs) if (g.etype === 'hero' && g.src === p.n) g.vie ??= vie;
  while (R.length > CADAVRES) { const v = R.shift(); retirerCorps(state, v.corps); state.gibs = state.gibs.filter(g => g.etype !== 'hero' || g.src !== p.n || g.vie !== v.vie); }
}
function tuer(state, cible, par, arme, ang, opts) {
  const D = state.duel, dos = !!cible.agonie && cible.agonie.dos; if (D.finT >= 0) return;
  cible.hp = 0; cible.aTerre = true; cible.moving = false; cible.retourT = DUEL.retour; cible.stand = null; cible.agonie = null; cible.exec = null; cible.execT = 0; cible.piedT = -1; D.scores[par]++;
  if (cible.lameAutre) { cible.lameAutre = false; const q = state.joueurs[1 - cible.n]; if (!q.aTerre) { q.lameSienne = true; ranger(q); } }   // l'autre retrouve son couteau
  abattre(state, cible, cause(arme), ang, { ...opts, chute: opts.chute || (dos ? { dos } : null), entier: opts.entier || !chevrotine(arme) }); compterCorps(state, cible);
  D.armes[cible.n] = cible.feu === ARME_DEPART ? null : { id: cible.feu, x: cible.x, y: cible.y, t: ARME_SOL, corps: cible.corps, sol: true };
  state.events.push({ type: 'duelMort', x: cible.x, y: cible.y, n: cible.n, par, weapon: arme });
  if (D.scores[par] < D.but) return;
  D.finT = DUEL.fin; D.vainqueur = par;                // le dernier coup au ralenti, puis la fin
  const g = state.joueurs[par]; lancerRalenti(state, { x: cible.x, y: cible.y, z0: 0, cause: cause(arme) === 'blade' ? 'blade' : 'bullet', sx: g.x, sy: g.y, j: par });
}
export function toucherDuel(state, b) {
  for (const p of state.joueurs) {
    if (p.n === b.tireur || p.aTerre || Math.hypot(p.x - b.x, p.y - b.y) >= (p.r + 1) * (p.glisse ? GLISSE_RAYON : 1)) continue;
    const ang = Math.atan2(b.vy, b.vx); if (devierBalle(state, p, b)) return true;
    if (!p.glisse && !p.agonie && protege(state.map, p, b.ox, b.oy) >= 0) { state.events.push({ type: 'impact', x: b.x, y: b.y, ang, arme: b.weapon, bois: true }); return true; }   // accroupi derrière un tas de planches : il arrête la balle
    const dist = Math.hypot(b.x - b.ox, b.y - b.oy); blesser(state, p, degatsDuel(b.weapon, dist) * (b.perce ? PERCE : 1), state.joueurs[b.tireur], b.weapon, ang, { x: b.x, y: b.y, volee: b.volee, dist }); return true;
  }
  return state.duel.debouts.length > 0 && toucherDebout(state, b);
}

// ---------- retour en jeu ----------
// Le point le plus loin de l'adversaire, hors de sa vue si possible.
function reapparaitre(state, p) {
  const q = adversaire(state, p), { map } = state; let mieux = null, note = -Infinity;
  for (const [x, y] of map.apparitions) {
    const n = Math.hypot(x - q.x, y - q.y) + state.rng() * 200 - (!q.aTerre && ligneDeTir(map, q.x, q.y, x, y) ? 700 : 0);
    if (n > note) { note = n; mieux = [x, y]; }
  }
  state.duel.lames = state.duel.lames.filter(l => l.prop !== p.n);   // il revient avec le sien
  equiper(state, p); [p.x, p.y] = mieux; p.angle = Math.atan2(q.y - p.y, q.x - p.x); p.aTerre = false; p.retourT = 0; p.protegeT = DUEL.protege;
  if (p.n && state.duel.bot) oublier(state);
  state.events.push({ type: 'duelRetour', x: p.x, y: p.y, n: p.n });
}

// ---------- établi des armes ----------
export function prendre(state, p, id) {
  if (manchot(p) && deuxMains(id)) return;             // il lui manque un bras
  if (id !== p.feu) p.arsenal[p.feu].unlocked = false;   // une seule arme à feu : l'ancienne reste au mur
  Object.assign(p.arsenal[id], { unlocked: true, ammo: Infinity, mag: WEAPONS[id].mag, reloadT: 0, cd: .25 });
  p.feu = p.weapon = id;
  state.events.push({ type: 'armePrise', x: p.x, y: p.y, n: p.n, weapon: id }, { type: 'changeArme', weapon: id });
}

// ---------- couteau lancé ----------
const ranger = p => { p.arsenal.couteau.unlocked = p.lameSienne || p.lameAutre; };
export function lancerCouteau(state, p) {
  const st = p.arsenal.couteau; if (!st.unlocked || p.lameCd > 0) return false;
  const prop = p.lameAutre ? 1 - p.n : p.n; if (p.lameAutre) p.lameAutre = false; else p.lameSienne = false; ranger(p);   // celui de l'autre d'abord
  if (!st.unlocked && p.weapon === 'couteau') p.weapon = p.feu;
  p.lameCd = LAME.delai; p.protegeT = 0; const g = p.arsenal[p.feu]; g.cd = Math.max(g.cd, .3);
  state.duel.lames.push({ n: p.n, prop, x: p.x, y: p.y, z: 44, ang: p.angle, fait: 0, pose: false, mur: false, t: 0 });
  state.events.push({ type: 'jet', x: p.x, y: p.y, ang: p.angle, weapon: 'couteau' });
  return true;
}
function poser(state, l, type, mur) { l.pose = true; l.mur = mur; l.t = 0; l.z = mur ? 38 : 0; state.events.push({ type, x: l.x, y: l.y, ang: l.ang, weapon: 'couteau', j: l.n }); }
function updateLames(state, dt) {
  const D = state.duel;
  for (const l of D.lames.slice()) {
    const p = state.joueurs[l.n]; l.t += dt;
    if (l.pose) {
      const o = state.joueurs[l.prop], peut = j => !j.aTerre && !j.agonie && !j.exec && Math.hypot(j.x - l.x, j.y - l.y) < LAME.prise && !(j === o ? j.lameSienne : j.lameAutre), v = state.joueurs[1 - l.prop], par = peut(o) ? o : l.t > LAME.vol && peut(v) ? v : null;
      if (!par && (l.t < LAME.retour || o.aTerre)) continue;
      D.lames.splice(D.lames.indexOf(l), 1); if (par === v) v.lameAutre = true; else o.lameSienne = true; ranger(par || o);
      if (par) state.events.push({ type: 'lameReprise', x: l.x, y: l.y, n: par.n, vole: par === v });
      continue;
    }
    const c = Math.cos(l.ang), s = Math.sin(l.ang), n = Math.max(1, Math.ceil(LAME.vitesse * dt / 6)), pas = LAME.vitesse * dt / n;
    for (let i = 0; i < n; i++) {
      const x = l.x + c * pas, y = l.y + s * pas;
      if (isWall(state.map, x, y)) { poser(state, l, 'jetMur', true); break; }
      l.x = x; l.y = y; l.fait += pas;
      const q = state.joueurs[1 - l.n], o = D.lames.find(m => m !== l && !m.pose && !m.devie && !l.devie && Math.hypot(m.x - x, m.y - y) < CROISE);
      if (o) { const a = l.ang; devier(state, l, a + Math.PI); devier(state, o, a); tinter(state, x, y, a); break; }   // deux couteaux se heurtent en vol
      if (l.devie) { if (l.fait >= PARADE.devie) { poser(state, l, 'jetSol', false); break; } continue; }
      if (!q.aTerre && !q.agonie && Math.hypot(q.x - x, q.y - y) < PARE_R && pare(state, q, l)) { tinter(state, x, y, l.ang); devier(state, l, l.ang + Math.PI); break; }   // renvoyé d'un coup de lame
      if (!q.aTerre && Math.hypot(q.x - x, q.y - y) < LAME.rayon) { poser(state, l, 'jetTouche', false); blesser(state, q, DEGATS.lame, p, 'lame', l.ang); break; }
      if (l.fait >= LAME.portee) { poser(state, l, 'jetSol', false); break; }
    }
  }
}

// ---------- commandes ----------
export function entreesDuel(state, input, dt) {
  const J = input.joueurs || [input]; return state.duel.bot ? [J[0], commandeBot(state, dt)] : [J[0], J[1] || {}];
}
export function commandesDuel(state, p, input) {
  const D = state.duel; let { aimX, aimY } = input; if (p.tremble && aimX !== undefined) [aimX, aimY] = viseeSecouee(p, state.time, aimX, aimY);   // il vient d'être touché
  if (D.attente > 0) return { aimX, aimY };             // le départ n'est pas donné : il ne fait que regarder
  if (p.agonie) return p.enExec ? {} : { aimX, aimY, moveX: input.moveX || 0, moveY: input.moveY || 0 };   // il rampe, c'est tout
  if (p.exec) return {};
  if (aimX !== undefined && Math.hypot(aimX - p.x, aimY - p.y) > 1) p.angle = Math.atan2(aimY - p.y, aimX - p.x);   // le couteau part vers la visée de ce pas
  const c = { aimX, aimY, moveX: input.moveX || 0, moveY: input.moveY || 0, fire: !!input.fire, accroupi: !!input.accroupi, reload: input.reload && !(input.interagir && p.stand) }, w = WEAPONS[p.weapon], t = TENUE[p.weapon] || [1, .85];
  p.dispersion = input.vise ? t[1] : t[0];
  if (input.vise && w.lunette) { c.moveX *= PAS_LUNETTE; c.moveY *= PAS_LUNETTE; }
  const v = (input.crosse || input.cac || input.achever || input.interagir) && aAchever(state, p); if (v) { p.protegeT = 0; commencerExecution(state, v, p.weapon); return {}; }
  if (input.interagir && p.stand) { prendre(state, p, p.stand); D.armes = D.armes.map(a => (a && a === p.place ? null : a)); }
  // 1 : l'arme à feu ; 2 : le couteau ; E, Y ou la molette : l'autre
  const autre = input.weaponStep || input.echange, k = input.weaponIndex;
  if (k === 0 || autre && p.weapon === 'couteau') c.arme = p.feu;
  else if (k === 1 || autre) c.arme = 'couteau';
  if (input.lancer || input.grenade) lancerCouteau(state, p);
  else if (input.pied) { p.protegeT = 0; c.pied = true; }   // il repousse, sans blesser (parade.js)
  else if ((input.crosse || input.cac) && !(p.piedT >= 0)) { p.protegeT = 0; if (p.weapon === 'katana') c.fire = true; else coupDeCouteau(state); }   // un coup rapide, sans quitter son arme
  if (c.fire) p.protegeT = 0;
  return c;
}

export function updateDuel(state, dt) {
  const D = state.duel;
  if (D.finT >= 0 && (D.finT -= dt) <= 0) { D.gagnant = D.vainqueur; state.over = true; state.events.push({ type: 'duelFin', gagnant: D.gagnant }); return; }
  if (D.attente > 0) {
    const avant = Math.ceil(D.attente); D.attente -= dt;
    if (state.time <= dt + 1e-9 || Math.ceil(D.attente) < avant && D.attente > 0) state.events.push({ type: 'duelCompte', n: Math.ceil(D.attente) });
    if (D.attente <= 0) { D.attente = 0; state.events.push({ type: 'duelDepart' }); }
  }
  D.armes.forEach((a, n) => {                          // près de la main du mort, tant que son corps bouge
    if (!a) return; if ((a.t -= dt) <= 0) { D.armes[n] = null; return; }
    const c = a.corps !== 'eclate' && state.corpses.find(o => o.id === a.corps); if (c && !isWall(state.map, c.pts[4].x, c.pts[4].y)) { a.x = c.pts[4].x; a.y = c.pts[4].y; }
  });
  const places = [...state.map.stands, ...D.armes.filter(Boolean)];
  for (const p of state.joueurs) {
    if (p.lameCd > 0) p.lameCd -= dt;
    if (p.protegeT > 0) p.protegeT -= dt;
    p.allure = allure(p, state.time);
    if (p.agonie && !p.enExec && (p.agonie.t -= dt) <= 0) tuer(state, p, p.agonie.par, p.agonie.arme, p.agonie.ang, { entier: true });   // vidé de son sang
    if (p.agonie) continue;
    if (p.aTerre) { if (D.finT < 0 && (p.retourT -= dt) <= 0) reapparaitre(state, p); continue; }
    if (p.frappeA !== p.frappeVue) { p.frappeVue = p.frappeA; if (state.time - p.frappeA < .1) frapperDebout(state, p); }
    if (p.hp < DUEL.pv && state.time - p.lastHit > DUEL.soinDelai) p.hp = Math.min(DUEL.pv, p.hp + DUEL.soin * dt);
    p.stand = p.place = null; let d = DUEL.stand; for (const s of places) { const e = Math.hypot(s.x - p.x, s.y - p.y); if (e < d && s.id !== p.feu && !(manchot(p) && deuxMains(s.id))) { d = e; p.stand = s.id; p.place = s; } }
  }
  const [a, b] = state.joueurs, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), trop = a.r + b.r - d;   // ils ne se traversent pas
  if (trop > 0 && !a.aTerre && !b.aTerre && !a.agonie && !b.agonie) {
    const ux = d > .01 ? dx / d : 1, uy = d > .01 ? dy / d : 0; a.x -= ux * trop / 2; a.y -= uy * trop / 2; b.x += ux * trop / 2; b.y += uy * trop / 2; collideWalls(state.map, a); collideWalls(state.map, b);
  }
  updateFrappes(state, dt, f => { if (Math.hypot(f.q.x - f.p.x, f.q.y - f.p.y) < WEAPONS[f.arme].reach + f.q.r + 24) blesser(state, f.q, DEGATS[f.arme], f.p, f.arme, Math.atan2(f.q.y - f.p.y, f.q.x - f.p.x), { sens: f.sens }); });
  updateLames(state, dt); nettoyerDebouts(state);
  if (a.aTerre || ligneDeTir(state.map, a.x, a.y, b.x, b.y)) D.vuT = DUEL.vu; else if (D.vuT > 0) D.vuT -= dt;
}
