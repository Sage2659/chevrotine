// Personnages vivants : un Character (characters.js + tenue outfits.js) par ennemi de la
// simulation (clé `enemy.id`) et un pour le héros. Lit l'état, ne le modifie jamais.
//  - crée / retire selon state.enemies ; un ennemi disparu dont le cadavre (même id) est dans
//    state.corpses passe au gestionnaire de cadavres : il quitte ses animations et suit son corps physique ;
//  - orientation : sim `ang` (0 = +x) → modèle (face +Z local) : rotation.y = π/2 − ang ;
//  - clip : `anim` de la simulation, la vitesse mesurée départage marche (< 90 px/s) et course ;
//    `hit` pendant le chancellement ;
//  - héros : tient state.player.weapon ; haut du corps en visée (characters.js, aimPose.js), Pistol_Shoot
//    aux tirs lents, recul à chaque tir, mouvement de l'arme à chaque coup de mêlée (`swing`), recharge du double canon
//    (arsenal[…].reloadT) ; partie finie : `death`, sans visée ;
//  - setPack(id) : charge le pack, puis remplace les vivants (même position, clip rejoué) ; les
//    mourants et cadavres gardent leur modèle. Atomique : en cas d'échec (chargement, ou création
//    d'un personnage du nouveau pack), le pack courant et son identifiant sont gardés ;
//  - reset() : nouvelle partie (vivants, héros, cadavres libérés ; les identifiants repartent à 1).
//  - membres perdus (limbs.js) : relus à chaque image sur l'ennemi, puis sur son cadavre ; un corps éclaté n'a pas de
//    cadavre, son personnage est retiré ; les morceaux de state.gibs sont dessinés ici (gibs()) ;
//  - rampant (e.crawl) : clip `crawl` à plat ; jamais `hit`, qui le relèverait ;
//  - rendu voxel (voxel.js) : tout personnage habillé (vivant, héros, cadavre) est affiché en cubes ; le
//    coût (une fois par tenue) est payé dans l'essai à blanc de setPack, au chargement, comme celui des armes.
// count() = nombre d'ennemis vivants affichés (le héros n'est pas compté).
// opts.loadPack (tests : faux packs sans réseau), opts.corpses (gestionnaire de cadavres),
// opts.precharger (tests : remplace la construction d'avance des armes),
// opts.look : personnalisation du héros (look.js) ; absent : tenue civile du pack. Ses cubes sont construits au chargement du pack
// et par setLook(look), jamais en jeu, et gardés d'une partie à l'autre ; ceux du look précédent sont libérés.
// opts.voxel === false : garder les modèles d'origine (tests, comparaisons de mesure).
import { loadPack as loadPackDefaut, ROLE_KEYS, descVariante, nbVariantes, poserLieu, varianteDe } from './packs.js';
import { createCharacter, CLIP_VISEE } from './characters.js';
import { applyOutfit } from './outfits.js';
import { applyLook, preparerLook, lookJoueur2 } from './look.js';
import { createCorpses } from './corpses.js';
import { voxeliserPersonnage } from './voxel.js';
import { applyMissing, cribler, lossesOf, createGibs } from './limbs.js';
import { BOITEMENT } from '../sim/duelCorps.js';
import { prechargerSilhouette, poseFromPoints, figerPose, fondrePose } from './ragdollPose.js';
import { prechargerArmes } from './weaponModels.js';
import { ETYPES, WEAPONS } from '../sim/config.js';
import { GENRES } from '../sim/executions.js';
import { CROSSE, PIED } from '../sim/porter.js';
import { reglee } from '../sim/ameliorations.js';
import { renforcer } from '../sim/progres.js';
import { mainsNues } from '../sim/inventaire.js';
import { poseExecution } from './execPose.js';
import { capBassin } from './demarche.js';
import { zoneEn } from '../sim/zones.js';
import { chezQui } from '../sim/interieurs.js';

export const SEUIL_COURSE = 90;            // px/s
const SEUIL_COURSE_ROGUE = 142;            // roguelite : la même chose, à son allure plus lente (rogue.js : RYTHME)
export const SEUIL_COURSE_HEROS = 172;     // px/s : le héros ne court que le stick poussé à fond (≥ 84 % de sa vitesse), sinon il marche
const ONE_SHOT = { attack: true, hit: true, death: true, shoot: true };
const LISSAGE = 10;                        // 1/s, lissage de la vitesse mesurée
const ADOPTIONS = 2;                       // personnages créés par image pour des cadavres qui n'en ont pas
const TIR_LENT = .21;                      // s entre deux coups : en dessous, Pistol_Shoot n'a pas le temps d'être joué
const forceTir = w => w.heavy ? 1 : w.semi && !w.dual || w.rate >= TIR_LENT ? .7 : .4;   // recul de l'arme, 0 à 1
const TENUE_S = .06;                       // s au-delà de la cadence avant de revenir en garde : des coups enchaînés s'enchaînent aussi à l'image
// Zombie au sol : bascule (rad), hauteur, recul du corps (tête au point simulé : elle atteint
// les jambes sans les traverser). Sans clip `crawl`, la marche basculée à 80°.
const AU_SOL = [0, 14.5, -20], AU_SOL_BASCULE = [80 * Math.PI / 180, 6, -30];
const DOS = [-84 * Math.PI / 180, 7, 30];  // sur le dos (duel : baroud d'honneur) : la tête derrière lui
const HAUT_VENTRE = 5;                     // un rampant ventru est posé sur son ventre, pas enfoncé dans le sol
const TOURNE_ZOMBIE = 5;                   // 1/s : un zombie qui change de direction tourne en ~0,4 s
const HORS_VUE = 3.5 * 48;                  // u : à plus de cette distance du bord de l'écran, un zombie n'est ni animé ni dessiné ; il l'est de nouveau bien avant d'être vu
const RECUL_COS = .5, PAS_RECUL = 1.35;   // héros : recule s'il va à plus de 120° de sa visée ; pas plus courts et plus rapides
const FONDU_S = .3, ENTREE_S = .12;        // ENTREE_S : de l'animation au ragdoll quand il est renversé                        // s : de la dernière pose du ragdoll (relevé, chute d'un rampant) à l'animation
const ACCROUPI = 16, GLISSADE_BAS = 21, BOITE_BAS = 9;                       // unités : le bassin descend quand il est accroupi (roguelite)
const FENTE_S = .3;                        // s : l'élan du zombie qui abat son coup
const COUP_S = .35, BOND = 6, CRACHAT_S = .4, SALUT = .3;   // morsure d'un rampant (s, unités) ; coup de tête du cracheur (s, rad)

// Clip à jouer selon l'anim de la simulation et la vitesse mesurée (px/s).
export function clipFor(anim, speed, seuil = SEUIL_COURSE) {
  if (anim === 'walk' || anim === 'run') return speed < seuil ? 'walk' : 'run';
  return anim || 'idle';
}

// Vitesse de lecture des clips de déplacement, pour limiter le patinage des pieds.
function rate(clip, speed) {
  if (clip === 'walk') return Math.min(1.6, Math.max(0.6, speed / 60));
  if (clip === 'run') return Math.min(1.6, Math.max(0.7, speed / 160));
  return 1;
}

const FOULE = 45;                                  // ennemis : au-delà, une pose sur deux
export function createActors(scene, packId, opts = {}) {
  const load = opts.loadPack || loadPackDefaut;
  const corpses = opts.corpses || createCorpses(scene), gibs = createGibs(scene);
  const vivants = new Map();               // id → acteur
  let pack = null, idCourant = null, demande = 0, stamp = 0, foule = false, hero = null, hero2 = null;   // hero2 : le héros 2, à deux (coop.js)
  let look = opts.look || null, look2 = null, lookPret = null, look2Pret = null;   // lookPret : retient les cubes du look, même sans héros dans la scène ; look2 : celui du héros 2, s'il a été choisi (duel)
  const tenue2 = () => look && (look2 || lookJoueur2(look));

  // variante : tenue du rôle (0) ou l'une de ses variantes (packs.js : varianteDe) ; ancien : le héros de la partie précédente, devenu zombie (sim/tombe.js)
  function makeCharacter(role, type, lp = pack, variante = 0, lookHeros = look, ancien = false) {
    const lr = lp.roles[role], d = descVariante(lr.desc, variante);
    const ch = createCharacter(lp, role, d.outfit);
    if (ancien && look && d.outfit) applyLook(ch, lp, { ...look, skin: '#8d5524' });
    else if (role === 'hero' && lookHeros && d.outfit) applyLook(ch, lp, lookHeros);
    else if (d.outfit) {
      applyOutfit(ch, d.outfit, d);
      if (opts.voxel !== false) voxeliserPersonnage(ch, { yeux: d.yeux });
    }
    ch.object3D.scale.multiplyScalar(type ? ETYPES[type].scale : 1);
    ch.object3D.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(ch.object3D);
    return ch;
  }

  function retenirLook(lp) {
    const avant = lookPret;
    lookPret = look && lp.roles.hero.desc.outfit ? preparerLook(lp, look) : null;
    if (avant) avant.liberer();
    const avant2 = look2Pret;
    look2Pret = look && lp.roles.hero.desc.outfit ? preparerLook(lp, tenue2()) : null;   // prêt avant la 1re partie à deux
    if (avant2) avant2.liberer();
    if (lookPret && opts.voxel !== false) gibs.heros(lp, [lookPret.geometry, look2Pret.geometry]);   // ses morceaux, à sa tenue
  }

  // Un pillard : son arme en main, en joue tant qu'il est sur ses gardes, accroupi derrière son abri. tirs : ses coups de feu de l'image.
  function tenirPillard(c, e, tire) {
    c.holdWeapon(e.arme || null);
    const garde = e.etat === 'alerte' && !e.enExec && !e.chute;
    c.setAiming(!!e.arme && !e.enExec && !e.chute); c.setRepos(!garde || e.geste === 'va' || e.geste === 'fuit');
    if (c.isUpperFree()) c.setUpperClip(c.hasClip(CLIP_VISEE) ? CLIP_VISEE : null);
    if (tire) c.kick(forceTir(WEAPONS[e.arme]));
    c.setPlie(e.bas && !e.chute ? ACCROUPI : 0);
  }

  const varianteDeId = (id, role) => (role === 'hero' || id === undefined ? 0 : varianteDe(id, pack.roles[role].desc));
  function newActor(role, type, x, y, id, lookHeros, ancien = false) {   // lookHeros : seulement le héros 2 (sinon, le look courant)
    const variante = varianteDeId(id, role);
    return { character: makeCharacter(role, type, pack, variante, lookHeros, ancien), role, ancien, type, variante, id, x, y, v: 0, clip: null, stamp, sol: false, coup: 0, crachat: 0, anim: null, lookHeros };
  }

  // Remplace le modèle d'un acteur par celui du pack courant (même position/orientation).
  // libererAncien = false : l'appelant libère l'ancien personnage (retour en arrière possible).
  function remake(a, libererAncien = true) {
    const old = a.character;
    a.variante = varianteDeId(a.id, a.role);
    a.character = makeCharacter(a.role, a.type, pack, a.variante, a.lookHeros, a.ancien);
    a.character.object3D.position.copy(old.object3D.position);
    a.character.object3D.rotation.copy(old.object3D.rotation);
    a.clip = null; a.sol = false;
    if (libererAncien) old.dispose();
  }

  // Couche le personnage (rampant). Renvoie le clip de reptation.
  function coucher(c) {
    const plat = c.hasClip('crawl');
    const [bascule, haut, avance] = plat ? AU_SOL : AU_SOL_BASCULE;
    c.setPosture(bascule, haut + (pack.roles[c.role].desc.ventre ? HAUT_VENTRE : 0), avance);
    return plat ? 'crawl' : 'walk';
  }
  // Rampant : un seul clip, plus ou moins vite ; mordre = bras plus rapides et bond en avant.
  function ramper(a, e, dt) {
    const c = a.character, clip = c.hasClip('crawl') ? 'crawl' : 'walk';
    if (!a.sol) { a.sol = true; coucher(c); }
    if (e.anim === 'attack' && a.anim !== 'attack') a.coup = COUP_S;
    if (a.clip !== clip) { c.play(clip, { fade: .25 }); a.clip = clip; }
    c.setRampe(true);                                // bras tendus loin devant, l'un après l'autre (characters.js)
    c.setSpeed(a.coup > 0 ? 2.4 : e.stagger > 0 ? .4 : Math.min(1.7, Math.max(.5, a.v / 30)));
    a.coup = Math.max(0, a.coup - dt);
  }

  // Baroud d'honneur, tombé sur le dos : il se pousse des talons, l'un après l'autre des genoux qui plient.
  function gisant(a, p, dt) {
    const c = a.character; if (!a.sol) { a.sol = true; a.pousse = 0; c.setPosture(DOS[0], DOS[1], DOS[2]); }
    if (a.clip !== 'idle') { c.play('idle', { fade: .2 }); a.clip = 'idle'; }
    c.setRampe(false); c.setSpeed(1); a.pousse += dt * Math.min(1.4, .35 + a.v / 26); c.setPlie(7 + 6 * Math.sin(a.pousse * 5)); c.setElan(.05 * Math.sin(a.pousse * 5), 0);
  }
  // À terre (game.js : e.chute) : renversé, en train de se relever ou de tomber sans jambes, le personnage EST son corps physique
  // (ragdoll.js, tiré par des fils pour se relever : marionnette.js). Rendu à l'animation, il part de la dernière pose du ragdoll.
  function animate(a, x, y, z0, ang, anim, dt, e = null) {
    const o = a.character.object3D;
    if (e && e.chute) {
      if (!a.chute) a.entree = { f: figerPose(a.character), p: o.position.clone(), r: o.rotation.y, t: 0 };   // part de sa pose animée
      a.x = x; a.y = y; a.chute = true; a.clip = null; a.fondu = null;
      o.rotation.y = Math.PI / 2 - ang;
      if (!poseFromPoints(a.character, e.chute.pts, { alpha: 1, poids: 1 })) o.position.set(x, z0 || 0, y);
      const n = a.entree;
      if (n && (n.t += dt) < ENTREE_S) {           // les premiers instants : de la pose animée au corps physique, sans saut
        const k = n.t / ENTREE_S, w = 1 - k * k * (3 - 2 * k), r = o.rotation.y, d = Math.atan2(Math.sin(n.r - r), Math.cos(n.r - r));
        fondrePose(n.f, w); o.position.lerp(n.p, w); o.rotation.y = r + d * w;
      } else a.entree = null;
      return;
    }
    if (a.chute) {
      a.chute = false; a.sol = false; a.character.setPosture(0, 0, 0);
      a.fondu = figerPose(a.character); a.fonduT = 0; a.fonduRot = o.rotation.y; a.fonduP = o.position.clone();
    }
    // marche en arrière : le cracheur qui garde ses distances ; le héros qui recule face à sa visée (petits pas rapides)
    const dx = x - a.x, dy = y - a.y, avance = dx * Math.cos(ang) + dy * Math.sin(ang);
    const recule = e ? e.type === 'spitter' && avance < 0 : a.role === 'hero' && avance < -RECUL_COS * Math.hypot(dx, dy);
    if (dt > 0) {
      const inst = Math.hypot(x - a.x, y - a.y) / dt;
      a.v += (inst - a.v) * Math.min(1, LISSAGE * dt);
    }
    a.x = x; a.y = y;
    o.position.set(x, z0 || 0, y);                // z0 : monté sur un tas de corps
    if (a.fonduP) { a.fonduDec = a.fonduP.sub(o.position); a.fonduP = null; }   // où était le corps tombé, par rapport à ses pieds
    o.rotation.y = Math.PI / 2 - ang;
    if (e && e.agonie && e.agonie.dos) gisant(a, e, dt);
    else if (e && e.crawl) ramper(a, e, dt);
    else {
      if (anim === 'auSol' || anim === 'releve') anim = 'idle';   // sans corps tombé (capsules, tests) : debout
      const clip = recule && !e && anim === 'run' ? 'walk' : clipFor(anim, a.v, a.role === 'hero' ? a.seuil || SEUIL_COURSE_HEROS : SEUIL_COURSE);
      if (clip !== a.clip) {
        a.character.play(clip, { loop: !ONE_SHOT[clip] });
        a.clip = clip;
      }
      a.character.setSpeed(rate(clip, a.v) * (recule && clip === 'walk' ? (e ? -1 : -PAS_RECUL) : 1));
    }
    if (e) {
      if (e.enExec && !e.crawl && !e.chute) {         // il se fait exécuter
        a.execT = (a.execT || 0) + dt; const G = GENRES[e.enExec], t = a.execT - (G.reac === 'saisi' ? .08 : G.coups[0]);
        if (t > 0 && G.reac) a.character.setReaction(G.reac, Math.min(.06, t * .7) * (.9 + .1 * Math.sin(a.execT * 45)));
      } else if (e.frappeT > 0 && !e.crawl && !e.chute) {   // il lève les bras : le héros a le temps de s'écarter
        a.arme = Math.min(1, (1 - e.frappeT / e.armeS) / .55); a.arme *= 2 - a.arme; a.character.setReaction('arme', .06 * a.arme * (1 + .04 * Math.sin(e.frappeT * 60)));
      } else if (a.arme > 0 && !e.chute) {           // et les abat
        if (a.arme >= 1 && e.atkAnim > 0) a.fente = FENTE_S; a.arme = Math.max(0, Math.min(.99, a.arme) - dt / .11); a.character.setReaction(a.arme > 0 ? 'arme' : null, .06 * a.arme);
      } else if (e.reacN !== a.reacN) { a.reacN = e.reacN; if (e.reac && !e.crawl) { a.reacT = 0; a.character.setReaction(e.reac, 0); } }
      else if (a.reacT !== undefined && a.character.reaction()) { a.reacT += dt; a.character.setReaction(e.reac, a.reacT); }
      if (a.crachat > 0) a.crachat = Math.max(0, a.crachat - dt);
      const salut = a.crachat > 0 ? Math.sin(a.crachat / CRACHAT_S * Math.PI) * SALUT : 0;   // tout le corps se penche, puis revient
      a.fente = Math.max(0, (a.fente || 0) - dt); const fente = Math.sin(a.fente / FENTE_S * Math.PI), ramasse = e.crawl && e.frappeT > 0 ? 7 * (1 - e.frappeT / e.armeS) : 0;   // il se jette en avant ; un rampant recule avant de bondir
      if (!(e.agonie && e.agonie.dos)) a.character.setElan(e.crawl ? 0 : salut + fente * .3, Math.sin(a.coup / COUP_S * Math.PI) * BOND * (ramasse ? 0 : 1) + fente * 9 - ramasse + (e.crawl ? salut * 20 : 0));
      applyMissing(a.character, lossesOf(e));
    }
    a.anim = anim;
    // dans une grande horde, la pose des zombies ordinaires est calculée une image sur deux, à tour de rôle ; leur place, à chaque image
    a.dtPose = (a.dtPose || 0) + dt; if (foule && e && !e.enExec && !e.arme && !a.fondu && !(e.frappeT > 0) && (a.id + stamp) & 1) return;
    a.character.update(a.dtPose); a.dtPose = 0;
    if (a.fondu) {                                   // sort du ragdoll en douceur
      a.fonduT += dt;
      if (a.fonduT >= FONDU_S) a.fondu = a.fonduDec = null;
      else {
        const k = a.fonduT / FONDU_S, w = 1 - k * k * (3 - 2 * k), r = o.rotation.y, d = Math.atan2(Math.sin(a.fonduRot - r), Math.cos(a.fonduRot - r));
        fondrePose(a.fondu, w); o.rotation.y = r + d * w;   // le corps tourne vers où il regarde en même temps
        if (a.fonduDec) o.position.addScaledVector(a.fonduDec, w);   // et glisse de là où gisait son corps : pas de saut
      }
    }
  }


  // Arme à montrer : celle qui a tiré dans l'image, sinon celle du joueur. À la dernière munition la simulation
  // a déjà changé d'arme ; flash et balles doivent quand même sortir du bon canon.
  function armeAffichee(state, p, j) {
    if (p.porte) return p.porte.sorte;                 // roguelite : les deux mains prises (sim/porter.js)
    for (let i = state.events.length - 1; i >= 0; i--) {
      const e = state.events[i];
      if ((e.j || 0) === j && (e.type === 'shot' || e.type === 'swing') && WEAPONS[e.weapon]) return e.weapon;
    }
    if (p.grenadeMain && !p.exec) return 'grenade';
    if (state.duel && p.arsenal.couteau.cd > .06) return 'couteau';   // le temps d'un coup rapide
    return mainsNues(state, p) ? null : p.weapon;
  }

  // Réaction du héros à un événement de la simulation.
  function animerTir(c, e, p) {
    if (e.type === 'grenadeThrow' && e.main) { c.swing(1, 1.4, .2); return; }
    const w = WEAPONS[e.weapon];
    if (!w) return;
    if (e.type === 'jet') { c.swing(1, e.weapon === 'couteau' ? 1.4 : 2.2, e.weapon === 'couteau' ? .2 : .3); return; }
    if (e.type === 'swing') c.swing(e.side, w.arc * Math.PI / 180, w.rate + TENUE_S, e.incline || 0);
    if (e.type !== 'shot') return;
    // pistolets akimbo : côté du départ de la balle par rapport à l'axe de visée (droite du héros = +)
    const gauche = p.armR === false || !!w.dual && (e.y - p.y) * Math.cos(e.ang) - (e.x - p.x) * Math.sin(e.ang) < 0;
    c.kick(forceTir(w), gauche);
    if (w.semi && !w.dual || w.rate >= TIR_LENT) c.setUpperClip('shoot', { loop: false, fade: .04 });
  }

  // Un héros : p, celui de la simulation ; hero, son acteur ; j, son numéro (ses événements portent j, sauf le héros 1).
  function syncHero(state, dt, p = state.player, hero = api.heroActeur(0), j = 0) {
    if (p.corps) {                                   // mort (sim/mortHeros.js) : son personnage devient son cadavre ; un autre, caché, attend son retour
      if (!hero.parti) {
        const k = p.corps !== 'eclate' && findCorpse(state, p.corps), vieux = hero.character;
        remake(hero, false); hero.parti = true; hero.chute = false; hero.fondu = null; hero.v = 0; hero.bassin = null;
        if (k && !corpses.has(k)) { vieux.holdWeapon(null); vieux.setFrontale(null); applyMissing(vieux, lossesOf(k)); cribler(vieux, k.jambe); corpses.add(k, vieux); } else vieux.dispose();
      }
      hero.character.object3D.visible = false; hero.x = p.x; hero.y = p.y; hero.character.object3D.position.set(p.x, p.z0 || 0, p.y); return;
    }
    if (hero.parti) { hero.parti = false; hero.character.object3D.visible = true; hero.x = p.x; hero.y = p.y; }
    const sol = !!(p.chute || p.agonie);              // à terre : renversé (coop), ou il rampe (baroud d'honneur du duel)
    cribler(hero.character, p.jambe);
    if (sol) {
      const c = hero.character; c.holdWeapon(null); c.setAiming(false); c.setUpperClip(null); c.setDemarche(null); c.setVrille(0); c.setPlie(0); c.setAccroupi(false); c.setExec(null); c.setReload(-1);
      if (hero.bassin) hero.bassin.cap = undefined; animate(hero, p.x, p.y, p.z0, p.angle, 'crawl', dt, p); return;
    }
    const c = hero.character, mien = e => (e.j || 0) === j, mort = !!p.aTerre || state.over && !(state.duel && state.duel.gagnant === p.n);   // à terre (coop) : comme mort
    const arsenal = p.arsenal || state.arsenal; hero.seuil = state.rogue ? SEUIL_COURSE_ROGUE : SEUIL_COURSE_HEROS;
    applyMissing(c, lossesOf(p)); const arme = armeAffichee(state, p, j), gauche = p.armR === false && (arme === 'pistol' || arme === 'm1911' || arme === 'deagle');   // bras droit perdu : le pistolet passe à gauche (celui de droite part avec la main)
    c.holdWeapon(gauche ? 'dual' : arme, state.events.some(e => e.type === 'changeArme' && mien(e)));   // choisie par le joueur : il range l'autre d'abord
    c.setAiming(!mort);
    c.setRepos(!!p.repos && !p.porte);
    c.setPied(p.piedT >= 0 ? Math.min(1, p.piedT / PIED.duree) : -1); c.setCrosse(p.crosseT >= 0 ? Math.min(1, p.crosseT / CROSSE.duree) : -1);
    if (mort) c.setUpperClip(null);
    else {
      if (c.isUpperFree()) c.setUpperClip(c.hasClip(CLIP_VISEE) ? CLIP_VISEE : null);
      for (let i = 0; i < state.events.length; i++) if (mien(state.events[i])) animerTir(c, state.events[i], p);
      const w = WEAPONS[p.weapon], reste = w && w.mag && arsenal && !p.porte && !p.grenadeMain ? arsenal[p.weapon].reloadT : 0;
      c.setReload(reste > 0 ? 1 - reste / renforcer(state, reglee(w, arsenal[p.weapon])).reload : -1);
    }
    let anim = mort ? 'death' : p.moving ? 'run' : 'idle';
    // ses jambes : le bassin a son propre cap, les pieds de vrais appuis (demarche.js), par-dessus un clip immobile
    const mx = p.x - hero.x, my = p.y - hero.y, dist = Math.hypot(mx, my), avance = !mort && p.moving && dist > 1e-4, bas = !mort && !p.exec && p.accroupi && !(p.leveT > 0);
    const b = hero.bassin || (hero.bassin = {}); if (mort || p.exec) b.cap = undefined;
    if (avance) hero.route = Math.atan2(my, mx); capBassin(b, p.angle, !mort && p.moving && hero.route !== undefined ? hero.route : null, dt); hero.cap = b.cap;
    c.setAccroupi(bas); c.setFrontale(state.rogue ? !!p.lampe : null);
    if (c.setDemarche(mort ? null : { x: p.x, z: p.y, cap: hero.cap, dx: mx, dz: my, marche: p.moving, accroupi: bas, glisse: !!p.glisse && !p.exec }) && !mort) anim = 'idle';
    c.setVrille(-Math.atan2(Math.sin(p.angle - hero.cap), Math.cos(p.angle - hero.cap)));   // buste et arme sur la visée tout de suite
    // roguelite : accroupi, genoux pliés ; pendant une exécution, ses gestes à lui (execPose.js)
    const ex = p.exec && !mort ? poseExecution(p.exec.genre, p.exec.t, p.exec.arme) : null;
    const boite = p.jambe && p.moving ? BOITE_BAS * Math.max(0, Math.sin(state.time * BOITEMENT)) : 0;   // duel : il s'affaisse un pas sur deux
    c.setExec(ex); c.setPlie(mort ? 0 : ex ? ex.plie : p.glisse ? GLISSADE_BAS : p.accroupi && !(p.leveT > 0) ? ACCROUPI : boite);
    animate(hero, p.x, p.y, p.z0, hero.cap, anim, dt);
  }

  function findCorpse(state, id) {
    for (let i = state.corpses.length - 1; i >= 0; i--) if (state.corpses[i].id === id) return state.corpses[i];
    return null;
  }

  // Cadavres de la simulation sans personnage (morts avant le chargement du pack, ou id perdu) : créés dans la pose de
  // leurs points, quelques-uns par image.
  function adopterCadavres(state) {
    for (let i = 0, n = 0; i < state.corpses.length && n < ADOPTIONS; i++) {
      const c = state.corpses[i];
      if (corpses.has(c)) continue;
      const ch = makeCharacter(c.type, c.type, pack, varianteDeId(c.id, c.type), c.heros && look ? tenue2() : look);
      ch.object3D.position.set(c.x, c.z0 || 0, c.y);
      ch.object3D.rotation.y = Math.PI / 2 - (c.ang || 0);
      applyMissing(ch, lossesOf(c));
      corpses.add(c, ch, 0); n++;
    }
  }

  // Loin de l'écran, ou à un autre étage que les héros : il sort de la scène. Un corps qui tombe ou qui se relève finit d'abord son geste.
  function horsVue(state, a, e, x, y, zones) {
    if (e.chute || e.enExec || a.chute || a.fondu) return false;
    if (zones && !zones.includes(zoneEn(state.map, e.x, e.y))) return true;
    const dx = e.x - x, dy = e.y - y; return Math.abs(dx - dy) * Math.SQRT1_2 > state.vueL / 2 + HORS_VUE || Math.abs(dx + dy) * Math.SQRT1_2 / 2 > state.vueH / 2 + HORS_VUE;
  }

  const api = {
    corpses,
    ready: null,
    isReady() { return !!pack; },
    packId() { return idCourant; },
    count() { return vivants.size; },
    vivant(id) { return vivants.get(id); },   // acteur d'un ennemi vivant (outils, tests)
    gibs() { return gibs; },
    hero(j = 0) { const a = j ? hero2 : hero; return a && a.character; },
    // Acteur du héros j, créé au besoin (le héros 2 : sa propre tenue, lookJoueur2).
    heroActeur(j, p = { x: 0, y: 0 }) {
      if (j) return hero2 || (hero2 = newActor('hero', null, p.x, p.y, undefined, tenue2()));
      return hero || (hero = newActor('hero', null, p.x, p.y));
    },
    personnageDe(id) { const a = vivants.get(id); return a ? a.character : null; },
    objectOf(id) { const a = vivants.get(id); return a ? a.character.object3D : null; },

    sync(state, dt) {
      if (!pack) return; if (state.map) poserLieu(state.map.id);
      stamp++; foule = state.enemies.length > FOULE;
      corpses.purger(state);                        // avant d'ajouter les morts de l'image
      const J = state.joueurs || [state.player];
      for (let j = 0; j < J.length; j++) syncHero(state, dt, J[j], api.heroActeur(j, J[j]), j);
      if (J.length < 2 && hero2) { hero2.character.dispose(); hero2 = null; }
      for (let i = 0; i < state.events.length; i++) {
        const ev = state.events[i], a = ev.type === 'spit' && vivants.get(ev.id);
        if (a) a.crachat = CRACHAT_S;
      }
      const mx = J.reduce((s, p) => s + p.x, 0) / J.length, my = J.reduce((s, p) => s + p.y, 0) / J.length, zones = state.map && state.map.zones ? J.map(p => zoneEn(state.map, p.x, p.y)) : null;   // le milieu de l'écran
      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        let a = vivants.get(e.id);
        if (!a) { a = newActor(e.type, e.type, e.x, e.y, e.id, undefined, !!e.ancien); vivants.set(e.id, a); }
        a.stamp = stamp;
        const o = a.character.object3D;
        const chez = state.map && chezQui(state.map, e.x, e.y);     // dans une maison réduite à une dalle : on ne le voit pas
        if ((chez && chez.masse && !e.enExec) || horsVue(state, a, e, mx, my, zones)) { if (o.parent) o.removeFromParent(); o.position.set(e.x, e.z0 || 0, e.y); a.x = e.x; a.y = e.y; a.v = 0; a.cap = undefined; continue; }
        if (!o.parent) scene.add(o);
        // il tourne pour de vrai, pas d'un coup : l'angle affiché rattrape le sien (à terre : celui de son corps)
        if (a.cap === undefined || e.chute || e.crawl) a.cap = e.ang;
        else { const d = Math.atan2(Math.sin(e.ang - a.cap), Math.cos(e.ang - a.cap)); a.cap += d * (1 - Math.exp(-TOURNE_ZOMBIE * dt)); }
        if (e.arme) tenirPillard(a.character, e, state.events.some(v => v.type === 'tirPillard' && v.id === e.id));
        animate(a, e.x, e.y, e.z0, a.cap, e.anim, dt, e);   // balles : réaction selon la zone (characters.js), plus de clip « touché »
      }
      for (const [id, a] of vivants) {
        if (a.stamp === stamp) continue;
        vivants.delete(id);
        const c = findCorpse(state, id);
        if (c && !corpses.has(c)) { applyMissing(a.character, lossesOf(c)); corpses.add(c, a.character, a.chute ? 0 : undefined); }   // déjà à terre : il est déjà dans la pose de son corps, sans fondu
        else a.character.dispose();
        a.character.object3D.visible = true;
      }
      adopterCadavres(state);
      corpses.sync(state, dt);
      gibs.sync(state);
    },

    // Change de pack. La promesse rejette (message) si le chargement échoue ; le pack courant reste.
    setPack(id) {
      const n = ++demande;
      return load(id).then(lp => {
        if (n !== demande) return idCourant;       // une demande plus récente l'emporte
        // Essai à blanc : un personnage par rôle avec le nouveau pack, libéré aussitôt. Une erreur
        // de description (couleur, os, clip, tenue) lève ici, avant tout changement.
        for (const r of ROLE_KEYS) {
          // chaque variante : rien à voxeliser en jeu à la première apparition
          for (let v = 0; v < (r === 'hero' ? 1 : nbVariantes(lp.roles[r].desc)); v++) {
            let essai;
            try { essai = makeCharacter(r, r === 'hero' ? null : r, lp, v); }
            catch (e) { throw new Error(`Pack « ${id} » inutilisable (${r}${v ? ', variante ' + v : ''}) : ${e && e.message ? e.message : e}`); }
            prechargerSilhouette(essai);   // rien à calculer à la première mort
            essai.dispose();
          }
        }
        (opts.precharger || prechargerArmes)();
        if (opts.voxel !== false) gibs.prepare(lp);   // morceaux et moignons : rien à construire au premier démembrement
        const avant = pack, idAvant = idCourant;
        const refaits = [];                          // [acteur, ancien personnage, ancien clip]
        pack = lp; idCourant = id;
        try {
          for (const a of [...vivants.values(), ...(hero ? [hero] : []), ...(hero2 ? [hero2] : [])]) {
            const old = a.character, clip = a.clip;
            remake(a, false);
            refaits.push([a, old, clip]);
          }
        } catch (e) {                                // retour en arrière complet
          for (const [a, old, clip] of refaits) { const neuf = a.character; a.character = old; a.clip = clip; neuf.dispose(); }
          pack = avant; idCourant = idAvant;
          if (avant && opts.voxel !== false) gibs.prepare(avant);
          throw new Error(`Pack « ${id} » inutilisable : ${e && e.message ? e.message : e}`);
        }
        retenirLook(lp);
        for (const [, old] of refaits) old.dispose();
        return id;
      });
    },

    // Change l'apparence du héros. À appeler hors du jeu : le héros déjà affiché est refait tout de suite.
    setLook(neuf) {
      look = { ...neuf };
      if (!pack) return;
      retenirLook(pack);
      if (hero) remake(hero);
      if (hero2) { hero2.lookHeros = tenue2(); remake(hero2); }
    },
    // Celle du héros 2 ; null : d'après celle du premier (look.js : lookJoueur2).
    setLook2(neuf) {
      if (JSON.stringify(neuf || null) === JSON.stringify(look2)) return; look2 = neuf ? { ...neuf } : null;
      if (!pack) return; retenirLook(pack); if (hero2) { hero2.lookHeros = tenue2(); remake(hero2); }
    },

    // Nouvelle partie : libère vivants, héros et cadavres, vide les morceaux. Le pack courant est gardé.
    reset() {
      for (const a of vivants.values()) a.character.dispose();
      vivants.clear();
      if (hero) { hero.character.dispose(); hero = null; }
      if (hero2) { hero2.character.dispose(); hero2 = null; }
      corpses.clear(); gibs.reset();
    },

    dispose() {
      for (const a of vivants.values()) a.character.dispose();
      vivants.clear();
      if (hero) { hero.character.dispose(); hero = null; }
      if (hero2) { hero2.character.dispose(); hero2 = null; }
      corpses.clear(); gibs.dispose();
      if (lookPret) { lookPret.liberer(); lookPret = null; }
      if (look2Pret) { look2Pret.liberer(); look2Pret = null; }
    },
  };
  api.ready = api.setPack(packId);
  api.ready.catch(() => {});                       // l'appelant affiche l'erreur
  return api;
}
