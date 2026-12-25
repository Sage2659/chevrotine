// Démarrage, états du jeu (menu.js) et boucle principale. En jeu : entrée -> simulation -> personnages, sons, effets, objets ->
// caméra -> rendu -> HUD. La simulation ne dépend pas de Three.js. Sons, calque 2D et effets lisent state.events AVANT qu'ils soient vidés.
// Au titre : la carte chargée défile lentement, sans simulation. En pause : rien n'avance, l'image reste affichée.
// Paramètres d'URL : ?carte=city (Bressuire) ou arena : carte choisie au titre ; ?bench=1 (mesure, voir render/bench.js ; &combat=1, &ralenti=1) ou
// ?manuel=1 : la partie démarre sans passer par le titre (arène par défaut) et ne se met jamais en pause toute seule ;
// ?qualite=basse|haute (basse par défaut au doigt) ; ?tactile=1|0 : commandes tactiles imposées ou non (tactile.js) ; ?pr=1 : densité de pixels imposée ; ?entree=0 : sans l'écran d'entrée (titre.js), qui précède le menu.
import { Vector3 } from 'three';
import { WEAPONS } from './sim/config.js';
import { frameDt } from './frameDt.js';
import { afficherPanne, createBoucle, createGarde } from './garde.js';
import { createMonde, DUELS } from './monde.js';
import { createRecords } from './records.js';
import { createRefuge } from './refuge.js';
import { createMenu, createPartie } from './menu.js';
import { createTitre } from './titre.js';
import { stepGame } from './sim/game.js';
import { QUARTIERS, emporter } from './sim/abri.js';
import { RANGS, activer, premier } from './sim/morceaux.js';
import { poids, sacVide } from './sim/base.js';
import { createInput } from './sim/input.js';
import { centre, incarner } from './sim/coop.js';
import { createAmorti } from './render/amorti.js';
import { zoneEn } from './sim/zones.js';
import { createView } from './render/view.js';
import { createImage } from './render/image.js';
import { createPanneauImage } from './render/panneauImage.js';
import { CIEL } from './render/lights.js';
import { createChaos } from './render/chaos.js';
import { fermerTrou } from './render/occlusion.js';
import { createCasse } from './render/casse.js';
import { createElements } from './render/elements.js';
import { createInterieurs } from './render/interieurs.js';
import { createVoile } from './render/voile.js';
import { createOuvertures } from './render/ouvertures.js';
import { createRase } from './render/rase.js';
import { PACKS, PACK_DEFAUT, loadPack } from './render/packs.js';
import { loadLook, saveLook } from './render/look.js';
import { createStudio, cadreLook } from './render/studio.js';
import { nouvellePartie } from './restart.js';
import { createActors } from './render/actors.js';
import { createCapsules } from './render/capsules.js';
import { createFx } from './render/fx.js';
import { createKillcam } from './render/killcam.js';
import { createRoue } from './render/roue.js';
import { createProps } from './render/props.js';
import { createChienRendu } from './render/chien.js';
import { createProjectiles, hauteurVisee } from './render/projectiles.js';
import { createDouilles } from './render/douilles.js';
import { createDuelRendu } from './render/duel.js';
import { aAchever } from './sim/duelCorps.js';
import { createDuelHud } from './render/duelHud.js';
import { createChoixLaser, createLaser } from './render/laser.js';
import { createVisee } from './render/visee.js';
import { createLunette } from './render/lunette.js';
import { createReglagesDuel } from './reglagesDuel.js';
import { createOverlay } from './render/overlay.js';
import { createAudio } from './audio.js';
import { createVibrations } from './vibrations.js';
import { createTactile, estTactile, pleinEcran } from './tactile.js';
import { createBoutique } from './boutique.js';
import { createChoixEcran } from './choixEcran.js';
import { createPrimeEcran } from './primeEcran.js';
import { createTombeau } from './tombeau.js';
import { creerTombe, poserTombe } from './sim/tombe.js';
import { createSpeciaux } from './render/speciaux.js';
import { tirerSpecial } from './sim/speciaux.js';
import { createPression } from './render/pression.js';
import { createMorceaux } from './render/morceaux.js';
import { createButinEcran } from './butinEcran.js';
import { createInventaireEcran } from './inventaireEcran.js';
import { createResolution } from './resolution.js';
import { createHud } from './render/hud.js';
import { createPortraits } from './render/portraits.js';
import { createConteneurs, createLampe } from './render/conteneurs.js';
import { modelesCivils } from './render/civils.js';
import { createCartePlein } from './render/cartePlein.js';
import { createAbri } from './render/abri.js';
import { createStripmall } from './render/stripmall.js';
import { createTripledeckers } from './render/tripledeckers.js';
import { createLieux } from './render/lieux.js';
import { createDowntown } from './render/downtown.js';
import { createPort } from './render/port.js';
import { createAlarmes } from './render/alarmes.js';
import { GENEREES, carteDe } from './sim/missions.js';
import { runBench } from './render/bench.js';
import { createChronoGpu } from './render/chronoGpu.js';

const params = new URLSearchParams(location.search);
const BENCH = params.get('bench') === '1', MANUEL = params.get('manuel') === '1', DIRECT = BENCH || MANUEL;
const TACTILE = estTactile(params);
const QUALITE = ['basse', 'haute'].includes(params.get('qualite')) ? params.get('qualite') : TACTILE ? 'basse' : 'haute';
const IMAGE = params.get('image') === '1' || QUALITE === 'haute' && params.get('image') !== '0';   // ombres et lumières de image.js : en qualité haute ; ?image=1 : avec le panneau de réglage, ?image=0 : sans
const QUARTIER = Math.max(1, Math.min(QUARTIERS, parseInt(params.get('quartier'), 10) || 1));   // ?quartier=2 : la partie roguelite commence là (essais)
const RANG = Math.max(1, Math.min(RANGS, parseInt(params.get('rang'), 10) || 1)), MORCEAU = parseInt(params.get('morceau'), 10);   // ?rang=3&morceau=2 : l'étape et le morceau de la première carte (essais)
const CARTE = ['city', 'arena', 'suburbs', ...Object.keys(DUELS)].includes(params.get('carte')) ? params.get('carte') : DIRECT ? 'arena' : 'suburbs';
const EN_L_AIR = Math.sqrt(1.5);                      // déplacement au sol, en x et en y, qui vaut à l'écran une unité de hauteur (caméra à 30°)
const VERS_LE_HAUT = .95;                           // part de la hauteur d'un toit dont la caméra recule ; 1,22 le mettrait au milieu de l'écran, sans la rue
const SPECIAL = params.get('special');              // ?special=marchand (convoi, maudit) : le premier quartier en est un (essais)
const pression = params.get('pression') === '1' ? createPression() : null;   // ?pression=1 : la courbe du directeur (essais)
const tombeau = createTombeau();                    // la tombe de la partie précédente (sim/tombe.js)
const CLE_CHIEN = 'chevrotineChien';                // le berger allemand du port, une fois ramené, suit le joueur à chaque partie roguelite
const chienSauve = () => { try { return localStorage.getItem(CLE_CHIEN) === '1'; } catch { return false; } };
const refuge = createRefuge({ chien: chienSauve });   // la base (sim/base.js) ; ?base=1 : ouverte sans avoir gagné, ?base=plein : avec de quoi bâtir (essais)
if (params.get('base')) refuge.ouvrir(params.get('base') === 'plein');
const CLE_POINTS = 'chevrotinePoints';   // points au-dessus des zombies : masqués tant que le joueur ne les rallume pas (menu)
// Menu développeur : manche sur mesure (nombre de zombies de chaque manche) et toutes les armes ; gardé d'une visite à l'autre.
const CLE_DEV = 'chevrotineDev', DEV_DEFAUT = { actif: false, zombies: 50, armes: false, temps: false, types: ['zombie', 'runner', 'spitter', 'brute'] };
let devManche = (() => { try { return { ...DEV_DEFAUT, ...JSON.parse(localStorage.getItem(CLE_DEV) || '{}') }; } catch { return { ...DEV_DEFAUT }; } })();
const CLE_RECHARGE = 'chevrotineRechargeAuto';   // recharge seule après REPOS_S s sans tirer : désactivée tant que le joueur ne l'allume pas
let rechargeAuto = (() => { try { return localStorage.getItem(CLE_RECHARGE) === '1'; } catch { return false; } })();
let avecPoints = (() => { try { return localStorage.getItem(CLE_POINTS) === '1'; } catch { return false; } })();
const dureeTexte = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;   // roguelite : durée de la partie
const FOND_IMAGE = 1 / 31, FOND_RAYON = 230, FOND_TOUR = 80;   // titre : 30 images/s ; promenade autour du départ (unités, s par tour)
const canvas = document.getElementById('jeu'), calque = document.getElementById('calque'), avisEl = document.getElementById('avis');
function erreur(msg) {
  console.error(msg);
  const e = document.getElementById('erreur'); e.textContent = msg; e.style.display = 'flex';
}
// Message non bloquant en haut de l'écran (le jeu continue). duree en ms, 0 = permanent.
let avisMinuterie = 0;
const CLE_CHOIX = 'chevrotineChoix', choixGarde = (() => { try { return JSON.parse(localStorage.getItem(CLE_CHOIX)) || {}; } catch { return {}; } })();   // le dernier mode lancé : { carte, aDeux }
let coopVoulue = params.get('coop') === '1', seulePad = false;   // la prochaine partie : à deux (menu : 2 JOUEURS ; ?coop=1, essais) ; seulePad : une seule manette au départ : elle est au héros 2, le premier joue au clavier et à la souris
const manettes = () => { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected !== false).length; } catch { return 0; } };
// Coopération : grossissement qui garde les deux héros à l'écran, avec une marge (1 : la vue normale ; jamais moins de ZOOM_COOP_MIN).
const ZOOM_COOP_MIN = .62, MARGE_L = 130, MARGE_H = 150;
// La caméra à deux : s pour rejoindre le milieu des héros, s pour son recul ; part de la secousse des tirs.
const SUIVI_A_DEUX = .34, RECUL_VUE_S = .6, TIR_A_DEUX = .12;
function zoomCoop2(view, a, b) {
  const [l, h] = view.visibleSize(), dx = b.x - a.x, dy = b.y - a.y;
  const sx = Math.abs(dx - dy) * Math.SQRT1_2, sy = Math.abs(dx + dy) * Math.SQRT1_2 / 2;   // écart à l'écran (sol écrasé 2:1)
  const z = view.zoomEnPlus ? view.zoomEnPlus() : 1, L = l * z, H = h * z;                    // étendue à grossissement 1
  return Math.max(ZOOM_COOP_MIN, Math.min(1, (L / 2) / (sx / 2 + MARGE_L), (H / 2) / (sy / 2 + MARGE_H)));
}
function avis(msg, duree = 0, console_ = 'warn') {
  if (console_) console[console_](msg);
  avisEl.textContent = msg; avisEl.style.display = 'block';
  clearTimeout(avisMinuterie);
  if (duree) avisMinuterie = setTimeout(() => { avisEl.style.display = 'none'; }, duree);
}
// Laisse le navigateur afficher l'écran courant avant un long travail (sans image si l'onglet est caché).
const peindre = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 120); });

// Écran d'entrée : couvre tout, reçoit seul clavier, souris et manette. La carte se charge pendant sa première image, immobile ;
// le fond du menu n'est dessiné qu'à partir du noir (ses shaders se compilent là). null : absent ou terminé.
let entree = null, fondVisible = true, chargementFini = () => {};
if (!DIRECT && params.get('entree') !== '0') {
  fondVisible = false;
  entree = createTitre(document.body, {
    tactile: TACTILE,
    attendre: new Promise(r => { chargementFini = r; }),
    async surNoir() { fondVisible = true; for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r)); },
    surFin() { entree = null; },
  });
}

try {
  const state = {}, view = createView(canvas, { lisse: !IMAGE }), garde = createGarde();
  const tactile = TACTILE ? createTactile(document.getElementById('tactile'), { surPause: () => partie.setPause(true), surArme: i => input.choisirArme(i) }) : null;
  const aDeux = () => !!state.joueurs && state.joueurs.length > 1;
  const input = createInput(canvas, tactile ? tactile.api : navigator, globalThis, { pad: () => (seulePad && !TACTILE && aDeux() ? -1 : 0) });
  const input2 = createInput(null, navigator, null, { pad: () => (seulePad ? 0 : 1) });   // coopération : la 2e manette branchée, pour le héros 2
  if (TACTILE) { view.densiteMax = 1.5; view.petitEcran = true; }
  view.setQuality(QUALITE);
  const image = IMAGE ? createImage(view) : null; if (image) { CIEL.actif = CIEL.rasant = true; if (params.get('image') === '1') createPanneauImage(image); }
  const prForce = parseFloat(params.get('pr'));             // mesures : densité de pixels imposée
  if (prForce > 0) view.pixelRatio = Math.min(3, prForce);
  view.resize();
  const resolution = DIRECT || prForce > 0 ? null : createResolution(e => { if (image && e <= .8) image.leger = true; view.setResolution(e); });   // mesures : pixels constants
  const monde = createMonde(view), records = createRecords(), studio = createStudio(view.renderer), portraits = createPortraits(view.renderer);
  const overlay = createOverlay(calque, { manette: input.manetteUtilisee, tactile: TACTILE, auDoigt: () => !!tactile && tactile.auDoigt(), points: () => points.lire(), reticule: n => reglagesDuel.viseur(n) }), fx = createFx(view.scene), props = createProps(view.scene), chien = createChienRendu(view.scene), projectiles = createProjectiles(), capsules = createCapsules(view.scene);
  const audio = createAudio(), vibrations = createVibrations(navigator, input.manetteUtilisee), hud = createHud(document.getElementById('hud'), { records, manette: input.manetteUtilisee, temps: () => devManche.temps });
  const douilles = createDouilles(view.scene, { surSol: genre => audio.play(genre === 'rouge' ? 'douilleRouge' : 'douille', state.echelleTemps) }), laser = createLaser(view.scene), choixLaser = createChoixLaser();
  hud.setStyle(`qualité ${QUALITE}`);
  // les navigateurs n'autorisent le son qu'après un geste
  for (const geste of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(geste, () => audio.init());

  // Les fichiers des modèles arrivent en parallèle, mais les personnages ne sont préparés qu'une fois la première carte construite :
  // mesuré, l'ordre inverse ajoute environ 1 ms de calcul par image en ville. Ni la carte graphique (même durée) ni les textures du
  // sol n'y sont pour quelque chose ; l'origine exacte n'est pas prouvée.
  let carteFaite; const premiereCarte = new Promise(r => { carteFaite = r; });
  const chargerCarte = (id, neuve = false, quartier = 1) => monde.charger(id, neuve, quartier).finally(carteFaite);
  // mode roguelite (suburbs) : conteneurs au sol, lampe torche (créée à la première partie), carte plein écran
  const rase = createRase(view.scene), conteneurs = createConteneurs(view.scene), carte = createCartePlein(document.body, { tactile: TACTILE }), abri = createAbri(view.scene), speciaux = createSpeciaux(view.scene), stripmall = createStripmall(view.scene), tripledeckers = createTripledeckers(view.scene), downtown = createDowntown(view.scene), port = createPort(view.scene), lieux = createLieux(view.scene), interieurs = createInterieurs(view.scene), voile = createVoile(view.scene), ouvertures = createOuvertures(), chaos = createChaos(view.scene), alarmes = createAlarmes(view.scene), casse = createCasse(view.scene, { interieurs, chaos, groupes: ['tripledeckers', 'downtown', 'port', 'stripmall', 'lieux'], decor: () => monde.ville && monde.ville.decor }), elements = createElements(view.scene), morceaux = createMorceaux(view.scene); let lampe = null, lampe2 = null;

  // l'armurier et le marchand de l'abri : panneau par-dessus le jeu, qui ne lit plus les commandes du héros tant qu'il est ouvert
  const relacherTout = () => { input.relacher(); if (tactile) tactile.montrer(partie.etat === 'play' && !panneauOuvert()); };
  const panneauOuvert = () => boutique.ouverte || butin.ouverte || choix.ouverte || prime.ouverte || inventaire.ouverte;
  const boutique = createBoutique(document.body, { tactile: TACTILE, enJeu: () => partie.etat === 'play', surOuvrir: relacherTout, surFermer: relacherTout, surChoix: () => audio.play('option') });
  // le cadenas d'un casier, et le sac à dos : la partie attend
  const ecran = { tactile: TACTILE, enJeu: () => partie.etat === 'play', surOuvrir: relacherTout, surFermer: relacherTout, son: nom => audio.play(nom) }, butin = createButinEcran(document.body, ecran), choix = createChoixEcran(document.body, ecran), prime = createPrimeEcran(document.body, ecran), inventaire = createInventaireEcran(document.body, ecran);

  // Personnages : modèles du pack réaliste ; capsules de secours s'il n'a pas pu être chargé (le jeu continue).
  let look = loadLook(), pack = null, modelesKO = false;
  const actors = createActors(view.scene, PACK_DEFAUT, { look, loadPack: async id => { const lp = await loadPack(id); await premiereCarte; return lp; } });
  // jets de sang : partent des os du zombie tel qu'il est affiché (fx.js)
  const osDe = new WeakMap();
  fx.ancrer((id, nom, out) => {
    const o = actors.objectOf(id); if (!o) return false;
    let m = osDe.get(o); if (!m) osDe.set(o, m = new Map());
    let b = m.get(nom); if (b === undefined) m.set(nom, b = o.getObjectByName(nom) || null);
    if (!b) return false; b.getWorldPosition(out); return true;
  });
  const pret = actors.ready.then(() => loadPack(PACK_DEFAUT)).then(lp => { pack = lp; modelesCivils(lp); })
    .catch(e => avis(`Modèles 3D non chargés : ${e.message}. Affichage simplifié (capsules) — le jeu continue.`, 0, 'error'));
  const roues = ['milieu', 'gauche', 'droite'].map(place => createRoue(document.body, { place, son: nom => audio.play(nom) }));   // Y tenu : une seule, ou une par joueur
  const killcam = createKillcam(view.scene), duelRendu = createDuelRendu(view.scene);
  const duelHud = createDuelHud(document.body, { invite: p => (TACTILE ? 'PIED' : p.n || input.manetteUtilisee() ? 'X' : 'E') });
  const reglagesDuel = createReglagesDuel(), optique = createLunette(view), joues = [false, false];   // ce qui a été choisi avant le duel ; la lunette du sniper, ouverte à qui vise
  const contreOrdi = () => !!state.duel && state.duel.bot;   // duel : l'autre héros est joué par l'ordinateur, la vue reste au premier
  const modules = { actors, capsules, fx, hud, view, props, overlay, projectiles, douilles, laser, audio, choixLaser, killcam };

  // ---------- états ----------
  let chaud = null, aRedessiner = false, bilan = {};         // chaud : carte dont les shaders sont prêts, modèles compris
  let apercu = null, apercuNeuf = false;                      // look montré dans l'écran de personnalisation
  const partie = createPartie({
    async demarrer(voulue, suite) {                  // suite (roguelite) : { vers, sac } ; la partie continue à l'abri ou dans le quartier suivant
      const quartier = suite ? suite.sac.quartier : QUARTIER, morceau = suite && suite.vers.morceau, meme = morceau !== undefined && morceau !== null, id = meme ? monde.id : suite ? suite.vers : voulue === 'suburbs' ? carteDe(quartier) : voulue;
      if (monde.id !== id || !actors.isReady()) await peindre();
      await chargerCarte(id, GENEREES.includes(id) && !meme, quartier); await pret;   // roguelite : un nouveau quartier à chaque partie, le même d'un morceau à l'autre
      if (GENEREES.includes(id)) activer(monde.map, meme ? morceau : MORCEAU >= 0 ? MORCEAU : premier(monde.map).id, { rang: suite ? suite.sac.rang : RANG, quartier, special: suite ? suite.vers.special || (typeof suite.vers === 'string' && suite.vers !== 'abri' ? tirerSpecial(Math.random, suite.sac.speciaux) : null) : SPECIAL });
      nouvellePartie(state, monde.map, { ...modules, dev: devManche, coop: suite ? !!suite.sac.j2 : coopVoulue, suite: suite && suite.sac, depart: !suite && monde.map.mode === 'roguelite' ? refuge.preparer() : null, compagnon: chienSauve() }); if (state.duel) state.duel.but = reglagesDuel.but(); actors.setLook2(state.duel ? reglagesDuel.look2() : null); if (!suite) seulePad = manettes() < 2;   // manche sur mesure : seulement à la partie lancée
      if (aDeux() && !contreOrdi() && pack && !modelesKO) garde('Portraits', () => hud.portraits(portraits.prendre(pack, look)));
      if (state.rogue && !suite) state.rogue.quartier = quartier;
      if (state.rogue) { poserTombe(state, tombeau.lire()); speciaux.preparer(state, pack); }
      input.roguelite = input2.roguelite = !!state.rogue; input.duel = input2.duel = !!state.duel; duelHud.reset();
      if (state.rogue && !lampe) lampe = createLampe(view.scene);   // avant la préparation des shaders
      if (state.rogue && aDeux() && !lampe2) { lampe2 = createLampe(view.scene); chaud = null; } if (lampe2) lampe2.montrer(!!state.rogue && aDeux());
      conteneurs.preparer(state); abri.preparer(monde.map, pack); stripmall.preparer(monde.map); tripledeckers.preparer(monde.map); downtown.preparer(monde.map); port.preparer(monde.map); lieux.preparer(monde.map); alarmes.preparer(monde.map); interieurs.preparer(monde.map); chaos.preparer(monde.map); casse.preparer(state); elements.preparer(state); morceaux.preparer(monde.map);   // leur décor, ou rien ailleurs
      chauffer();
    },
    abandonner() { boutique.fermer(state); butin.fermer(state); choix.fermer(); prime.fermer(); inventaire.fermer(); nouvellePartie(state, monde.map, modules); fondT = 0; input.roguelite = input2.roguelite = input.duel = input2.duel = false; duelRendu.reset(); carte.fermer(); },
    surEtat(etat, avant) {
      input.relacher(); input2.relacher(); for (const r of roues) r.fermer();
      if (tactile) tactile.montrer(etat === 'play' && !panneauOuvert());
      hud.montrer(etat !== 'title' && etat !== 'load'); overlay.montrer(etat !== 'title' && etat !== 'load'); duelHud.montrer(etat === 'play' || etat === 'pause');
      if (etat === 'play') avisEl.style.display = modelesKO || !actors.isReady() ? avisEl.style.display : 'none';
      if (etat === 'pause') aRedessiner = true;
      if (etat === 'over' && state.duel) audio.play(state.duel.bot && state.duel.gagnant ? 'mort' : 'unlock'); else if (etat === 'over' && !(state.rogue && state.rogue.victoire)) audio.play('mort');
      if (etat !== 'play' && etat !== 'pause') carte.fermer();
      // pas de son à l'ouverture ni à la fermeture du menu de pause
      if (etat === 'over' && state.rogue && state.rogue.victoire && state.rogue.chien) try { localStorage.setItem(CLE_CHIEN, '1'); } catch { /* stockage refusé */ }
      let decouverte = false; if (etat === 'over' && state.rogue && state.rogue.victoire) decouverte = refuge.rapporter({ sac: state.player.sac, quartier: state.rogue.quartier, victoire: true }).ouverte;
      const tombe = etat === 'over' ? creerTombe(state) : null; tombeau.garder(tombe);
      if (etat === 'over') bilan = { duel: state.duel && { bot: state.duel.bot, gagnant: state.duel.gagnant, scores: state.duel.scores.slice(), duree: dureeTexte(state.time) }, rogue: state.rogue && { decouverte, tombe: tombe ? tombe.dollars : 0, sac: poids(state.player.sac), victoire: state.rogue.victoire, chien: state.rogue.chien, dollars: state.player.dollars || 0, executions: state.rogue.executions || 0, duree: dureeTexte(state.rogue.duree + state.rogue.t), quartier: state.rogue.quartier, quartiers: QUARTIERS }, carte: monde.id, nomCarte: monde.id === 'city' ? 'BRESSUIRE' : monde.map.mode === 'roguelite' ? (monde.id === 'abri' ? 'ABRI' : `${monde.map.nom} · graine ${monde.map.seed}`) : state.duel ? 'DUEL' : 'ARÈNE', rue: hud.rue(), score: state.score, vague: state.wave, tues: state.kills, combo: state.maxCombo, nouveau: !state.rogue && !state.duel && records.proposer(monde.id, state.score) };   // roguelite : pas de record de score
      menu.montrer(etat, avant);
    },
  });
  const points = { lire: () => avecPoints, basculer() { avecPoints = !avecPoints; try { localStorage.setItem(CLE_POINTS, avecPoints ? '1' : '0'); } catch { /* stockage refusé */ } } };
  const dev = { lire: () => devManche, changer(v) { devManche = { ...devManche, ...v }; try { localStorage.setItem(CLE_DEV, JSON.stringify(devManche)); } catch { /* stockage refusé */ } } };
  const recharge = { lire: () => rechargeAuto, basculer() { rechargeAuto = !rechargeAuto; try { localStorage.setItem(CLE_RECHARGE, rechargeAuto ? '1' : '0'); } catch { /* stockage refusé */ } } };
  const son = { lire: () => audio.muted, basculer() { audio.muted = !audio.muted; hud.setMuted(audio.muted); menu.majSon(); } };
  const menu = createMenu(document.getElementById('menu'), {
    refuge, surRefuge: nom => audio.play({ batir: 'unlock', recolte: 'pickup', refus: 'empty' }[nom] || 'option'),
    partie, records, carte: params.get('carte') ? CARTE : choixGarde.carte, aDeux: choixGarde.aDeux, surChoix: c => { try { localStorage.setItem(CLE_CHOIX, JSON.stringify(c)); } catch { /* stockage refusé */ } }, look, son, points, recharge, dev, tactile: TACTILE,
    coop: { choisir(oui) { coopVoulue = !!oui; }, manettes }, autoPause: !DIRECT, bilan: () => bilan,
    duel: reglagesDuel, surApercu(l) { apercu = l; apercuNeuf = true; if (!l) studio.fermer(); },
    // chargement sans réponse : seule une nouvelle page redemande les fichiers
    surReessayer(id) { if (globalThis.top !== globalThis) { location.reload(); return; } const u = new URL(location.href); u.searchParams.set('carte', id); u.searchParams.set('entree', '0'); location.replace(u); },
    surLook(l) { look = l; saveLook(l); actors.setLook(l); },
    surOption: () => audio.play('option'), surRetour: () => audio.play('retour'), surSurvol: () => audio.play('survol'), surValider: () => audio.play('valider'),
  });
  hud.montrer(false); overlay.montrer(false);
  if (params.get('base')) menu.allerBase();
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !input.roguelite) son.basculer(); });   // roguelite : M ouvre la carte
  if (TACTILE) document.addEventListener('click', e => { if (e.target.closest('[data-action=jouer], [data-action=lancer]')) pleinEcran(); }, true);
  addEventListener('resize', () => { view.resize(); overlay.resize(); aRedessiner = true; });

  // ---------- image de jeu ----------
  // Rendu d'une image à partir de l'état : personnages, effets (événements de l'image), caméra.
  // dt : temps réel. Le monde (personnages, corps, balles, douilles, effets) avance de dtMonde, le temps que la simulation vient de
  // lui faire vivre (state.echelleTemps, ralenti.js) ; la caméra et sa secousse, les trous de visibilité, le calque et le HUD gardent le temps réel.
  // Mesure : temps (ms) synchronisation + effets + rendu, moyenne glissante.
  const _bouche = new Vector3(), _bouche2 = new Vector3(), _base = new Vector3(), _bout = new Vector3();
  const LUNETTE = { avance: 300, zoom: -.2 };         // le sniper du duel : la vue part loin devant et s'ouvre
  const VISER = { avance: 85, zoom: .14, vite: 9 }; let mire = 0, mireX = 0, mireY = 0, enJoue = false;   // en visant (LT, clic droit) : la caméra s'avance de tant d'unités vers la visée et grossit un peu ; mire : 0 à 1
  const visee2 = [0, 0, 0]; const zoomCoop = createAmorti(1); let sacDe = 0;      // coopération : point visé par le héros 2 ; recul de la caméra pour les montrer tous les deux
  const viseur = createVisee(view), sousCurseur = (x, y) => viseur.viser(state, x, y), visee = [0, 0, 0]; let viseeBornee = false;   // souris au-delà de VISEE_MAX : le viseur reste au bord   // visee : point visé, pour le viseur de la manette
  const ouEtait = [0, 0, 0]; let curseur = '', zoneCam;                       // zoneCam : la zone que montre la caméra (zones.js) ; de l'une à l'autre, elle saute
  const perf = { ms: 0, max: 0, n: 0, fps: 60 };
  const ouEst = q => view.groundToScreen(q.x, q.y, 40 + (q.z0 || 0));
  function renderFrame(dt) {
    const p = state.player, ville = monde.ville, dtTir = dt * state.echelleTemps, dtMonde = dtTir * (state.tempo || 1);   // dtTir : les balles ne sont pas ralenties (config.js : TEMPO)
    const t0 = performance.now();
    if (actors.isReady() && !modelesKO) {
      try { actors.sync(state, dtMonde); }
      catch (e) { // modèles hors service : retour définitif aux capsules, le jeu continue
        modelesKO = true;
        try { actors.dispose(); } catch { /* déjà cassé */ }
        avis(`Erreur d'affichage des modèles 3D : ${e.message}. Affichage simplifié (capsules) — le jeu continue.`, 0, 'error');
      }
    } else capsules.sync(state);
    const heros = actors.isReady() && !modelesKO ? actors.hero() : null, duo = state.joueurs.length > 1, coop = duo && !contreOrdi();
    let bouche = heros ? heros.muzzleWorld(_bouche) : null;   // null : aucune arme en main
    if (duo) { const h2 = actors.isReady() && !modelesKO ? actors.hero(1) : null; bouche = [bouche, h2 ? h2.muzzleWorld(_bouche2) : null]; }   // à deux : le canon de chacun
    if (heros && WEAPONS[state.player.weapon].type === 'melee' && heros.armeWorld(_base, _bout)) fx.suivreArme(_base, _bout);   // traînée des coups
    garde('Projectiles', () => projectiles.update(state, bouche, dtTir));
    garde('Douilles', () => douilles.update(state, dtMonde));
    garde('Laser', () => laser.update(state, heros, partie.etat === 'play' || partie.etat === 'load', duo && actors.isReady() && !modelesKO ? actors.hero(1) : null));
    garde('Sons', () => { audio.handle(state.events, state.echelleTemps, state); if (partie.etat === 'play' && !state.over) audio.ambiance(state); else audio.taire(); });
    garde('Vibrations', () => vibrations.handle(duo ? state.events.filter(e => !e.j) : state.events));   // celles du héros 1
    garde('Calque (événements)', () => { overlay.handle(state.events, state); hud.handle(state.events, state); duelHud.handle(state.events, state); });
    garde('Effets (événements)', () => fx.handle(state.events, bouche, coop ? TIR_A_DEUX : 1));
    garde('Caméra du dernier kill', () => killcam.handle(state.events, bouche));
    if (state.rogue && state.events.some(e => e.type === 'tombePrise')) tombeau.oublier();
    const revenu = !!state.duel && state.events.some(e => e.type === 'duelRetour' && !e.n);   // la vue saute à son nouveau départ
    state.events.length = 0;
    garde('Duel', () => { const h2 = duo && actors.isReady() && !modelesKO ? actors.hero(1) : null; duelRendu.sync(state, dtMonde, h2 && h2.object3D); duelHud.update(state, dt, view); });
    garde('Effets', () => fx.update(dtMonde, state, projectiles, dt));
    garde('Barils et caisses', () => props.sync(state));
    garde('Chien', () => chien.sync(state, dtMonde));
    garde('Conteneurs', () => { rase.sync(state, dt); conteneurs.sync(state, dtMonde); if (lampe) lampe.sync(state, dt); if (lampe2 && coop) lampe2.sync(state, dt, 1); abri.sync(state, dtMonde); speciaux.sync(state, dtMonde); chaos.sync(state, dtMonde); stripmall.sync(state, dtMonde); tripledeckers.sync(state, dtMonde); downtown.sync(state, dtMonde); port.sync(state, dtMonde); lieux.sync(state, dtMonde); alarmes.sync(state, dtMonde); ouvertures.sync(state, dt); interieurs.sync(state, dt); casse.sync(state, dtMonde); elements.sync(state, dtMonde); morceaux.sync(state, dtMonde); });
    if (dt > 0) perf.fps += (1 / dt - perf.fps) * 0.05;
    { const k = Math.min(1, dt * VISER.vite); mire += ((enJoue ? 1 : 0) - mire) * k; if (mire < .002) mire = 0; mireX += (Math.cos(p.angle) - mireX) * k; mireY += (Math.sin(p.angle) - mireY) * k; }

    const milieu = coop ? centre(state) : p, kc = killcam.update(dt, milieu.x, milieu.y);         // dernier kill : la caméra le montre, puis revient (killcam.js)
    if (kc) { view.follow(kc.x, kc.y, dt, true); view.setZoomEnPlus(kc.zoom * (coop ? zoomCoop.valeur() : 1)); }
    else if (coop) {                                 // à deux : le milieu, assez de recul pour les voir tous les deux
      let [a, b] = state.joueurs; if (a.rejoint) a = b; else if (b.rejoint) b = a;   // l'un change d'étage : l'autre l'y rejoint aussitôt (coop.js)
      const haut = p => (p.toit || p.marches || p.grimpe ? p.z0 * VERS_LE_HAUT : 0), k = (haut(a) + haut(b)) / 2, z = state.rogue ? zoneEn(state.map, a.x, a.y) : 0, saut = z !== zoneCam; zoneCam = z;
      if (saut) zoomCoop.poser(zoomCoop2(view, a, b));
      view.setZoomEnPlus(zoomCoop.vers(zoomCoop2(view, a, b), dt, RECUL_VUE_S)); view.suivreDoux((a.x + b.x) / 2 - k, (a.y + b.y) / 2 - k, dt, SUIVI_A_DEUX, saut);
    } else { const lunette = state.duel && WEAPONS[p.weapon].lunette; view.setZoomEnPlus(1 + (lunette ? LUNETTE.zoom : VISER.zoom) * mire); const v = (lunette ? LUNETTE.avance : VISER.avance) * mire, k = p.toit || p.marches || p.grimpe ? p.z0 * VERS_LE_HAUT : 0, z = state.rogue ? state.rogue.zone : 0, change = z !== zoneCam, saut = change && !p.marches || revenu; zoneCam = z;
      if (change && p.marches) view.decaler(p.x - ouEtait[0] - (p.z0 - ouEtait[2]) * EN_L_AIR, p.y - ouEtait[1] - (p.z0 - ouEtait[2]) * EN_L_AIR);   // dans l'escalier, d'un étage à l'autre : aucune coupure
      ouEtait[0] = p.x; ouEtait[1] = p.y; ouEtait[2] = p.z0; view.follow(p.x - k + mireX * v, p.y - k + mireY * v, dt, saut); }   // sur un toit, la caméra monte avec lui
    let manque = 0;
    if (ville && state.rogue && ville.lumieres) manque = ville.lumieres.regler(state.rogue.heure, Math.max(stripmall.sombre, downtown.sombre, lieux.sombre, interieurs.sombre * .35), stripmall.eclaire, state.map.id, interieurs.sombre, interieurs.cave, interieurs.noir);   // l'heure se lit dans la lumière
    voile.sync(view, interieurs, manque, ouvertures.jours);
    if (ville) garde('Ville', () => ville.update(p.x, p.y, p.z0, state.enemies, dt, state.cars, coop || duo && state.duel.vuT > 0 ? state.joueurs[1] : null));
    fx.applyShake(view.camera);
    if (image) image.rendre({ dt, heure: image.heure ?? (state.rogue ? state.rogue.heure : 12), dedans: state.rogue ? Math.max(interieurs.sombre, stripmall.sombre, downtown.sombre, lieux.sombre) : 0, lampes: state.map.lamps, x: p.x, y: p.y }); else view.renderer.render(view.scene, view.camera);
    if (state.duel) garde('Lunette', () => optique.rendre(state, dt, joues, [heros && heros.object3D, coop && actors.isReady() && !modelesKO && actors.hero(1) ? actors.hero(1).object3D : null]));
    fx.resetShake(view.camera);   // la visée de l'image suivante lit la caméra sans secousse
    const ms = performance.now() - t0;
    perf.ms += (ms - perf.ms) * 0.05; perf.max = Math.max(perf.max, ms); perf.n++;
    hud.update(state, perf.fps, perf.ms, ouEst); if (pression) pression.draw(state);
    // en pause : le curseur du système, pas de viseur ; manette, arme baissée (stick de visée lâché) : pas de viseur non plus
    const vise = (partie.etat === 'play' || partie.etat === 'load') && !state.player.repos;
    const vise2 = coop && (partie.etat === 'play' || partie.etat === 'load') && !state.joueurs[1].repos;
    garde('Carte', () => carte.draw(state, dt));
    garde('Calque', () => overlay.draw(state, view, dt, vise && !viseeBornee ? input.pointer() : null, vise ? visee : null, vise2 ? visee2 : null));
    const c = partie.etat === 'play' && !state.over ? 'none' : '';   // le viseur du calque remplace le curseur
    if (c !== curseur) canvas.style.cursor = curseur = c;
  }

  // ---------- titre ----------
  // Fond : la carte chargée, vue par une caméra qui se promène autour du départ. Aucun personnage, aucun trou de visibilité.
  let fondT = 0, fondAttente = 0;
  function renderFond(dt) {
    fondAttente += dt; if (fondAttente < FOND_IMAGE) return;
    const pas = Math.min(.1, fondAttente); fondAttente = 0;
    if (!monde.map || !state.map) return;
    const premier = !fondT; fondT += pas;
    const a = fondT / FOND_TOUR * Math.PI * 2, x = monde.map.start[0] + Math.sin(a) * FOND_RAYON, y = monde.map.start[1] + Math.sin(2 * a) * FOND_RAYON / 2;
    view.follow(x, y, pas, premier);
    if (monde.ville) garde('Ville', () => { monde.ville.update(x, y, 0, undefined, pas, state.cars); fermerTrou(); });
    if (premier) { props.sync(state); chien.reset(); }
    if (image) image.rendre({ dt: pas, heure: 12, lampes: state.map.lamps, x, y }); else view.renderer.render(view.scene, view.camera);
  }
  function renderStudio(dt) {
    if (apercuNeuf && pack) { apercuNeuf = false; garde('Aperçu du personnage', () => studio.montrer(pack, apercu)); }
    const l = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    studio.tourner(input.stickDroitX());           // stick droit : il tourne sur lui-même
    studio.image(dt, l, h, cadreLook(l, h, menu.panneauLook()));
  }

  // Roguelite : le pick-up démarre. Le héros emporte son sac ; l'écran de chargement couvre le changement de carte.
  function changerDeCarte() {
    const vers = state.rogue.passage, sac = emporter(state);
    if (vers === 'abri') { sac.rapporte = refuge.rapporter({ sac: sac.sac, quartier: state.rogue.quartier }); sac.sac = sacVide(); }   // ce qui atteint un abri est sauvé
    partie.startGame('suburbs', { vers, sac, attente: vers === 'abri' ? 'En route vers l’abri…' : vers.morceau !== undefined ? `${monde.map.morceaux[vers.morceau].nom}…` : `Quartier ${sac.quartier} sur ${QUARTIERS}…` })
      .catch(e => menu.avertir(`Impossible de continuer la partie : ${e.message}`));
  }

  // Une image du jeu, quel que soit l'état. dt en secondes.
  function tick(dt) {
    if (!entree) menu.tick(dt);
    const etat = partie.etat;
    if (etat === 'play' || etat === 'over') {
      const cmd = input.read(sousCurseur, state.player), J = state.joueurs;
      if (tactile) { tactile.maj(state); tactile.viser(state, cmd); }
      visee[0] = cmd.aimX; visee[1] = cmd.aimY; visee[2] = hauteurVisee(state); viseeBornee = !!cmd.borne;
      state.player.repos = !!cmd.repos;   // affichage seulement : arme baissée (actors.js)
      [cmd.vueL, cmd.vueH] = view.visibleSize();       // la simulation n'y fait rien apparaître
      let entree = cmd, c2 = null;
      if (TACTILE && state.duel && (cmd.pied && aAchever(state, J[0]) || J[0].stand && (cmd.pied || J[0].feu === 'pistol'))) { cmd.interagir = true; cmd.pied = false; }   // au doigt : le bouton PIED ; la première arme se prend en passant
      if (J.length > 1 && !contreOrdi()) {             // à deux : chaque manette commande son héros
        c2 = input2.read(null, J[1]);
        visee2[0] = c2.aimX; visee2[1] = c2.aimY; visee2[2] = 36 + (J[1].z0 || 0); J[1].repos = !!c2.repos;
        entree = { joueurs: [cmd, c2], vueL: cmd.vueL, vueH: cmd.vueH };
      }
      // le sac, le casier et le commerce sont à celui qui les a ouverts : il est le héros en cours tant que l'écran agit
      const pour = (j, f) => { if (!j || !J[j]) return f(); incarner(state, J[j]); try { f(); } finally { incarner(state, J[0]); } };
      if (state.rogue && !panneauOuvert()) { if (cmd.sac && !J[0].aTerre) { sacDe = 0; inventaire.basculer(state); } else if (c2 && c2.sac && !J[1].aTerre) { sacDe = 1; pour(1, () => inventaire.basculer(state)); } }
      if (panneauOuvert()) for (const c of c2 ? [cmd, c2] : [cmd]) Object.assign(c, { moveX: 0, moveY: 0, fire: false, reload: false, laser: false, grenade: false, pied: false, crosse: false, cac: false, vise: false, lancer: false, achever: false, ralentir: false, weaponStep: 0, weaponIndex: null, echange: false, roue: false, accroupi: false, lampe: false, soigner: false, carte: false, interagir: false });
      if (state.over || state.duel || panneauOuvert() || J.length < 2 && J[0].porte) for (const r of roues) r.fermer();
      else if (J.length < 2) roues[0].lire(state, J[0], cmd); else J.forEach((j, i) => { if (j.aTerre || j.porte) roues[i + 1].fermer(); else roues[i + 1].lire(state, j, entree.joueurs[i]); });
      joues[0] = !!cmd.vise; joues[1] = !!c2 && !!c2.vise;
      enJoue = !!cmd.vise && !state.over && (J.length < 2 || contreOrdi() && !J[0].aTerre);
      if (cmd.carte || c2 && c2.carte) carte.basculer();
      state.rechargeAuto = rechargeAuto; if (!inventaire.ouverte) stepGame(state, entree, dt);
      if (state.rogue || boutique.ouverte) { pour(state.rogue ? state.rogue.qui : 0, () => { boutique.sync(state, dt); butin.sync(state, dt); }); choix.sync(state, dt); prime.sync(state, dt); pour(sacDe, () => inventaire.sync(state, dt)); }   // avant les sons de l'image
      choixLaser.retenir(state.laser.actif);
      renderFrame(butin.ouverte || choix.ouverte || prime.ouverte || inventaire.ouverte || boutique.ouverte && !state.rogue.abri ? 0 : dt);
      if (state.over && etat === 'play') partie.finir();
      else if (etat === 'play' && state.rogue && state.rogue.passage) changerDeCarte();
    } else if (etat === 'pause') {
      audio.taire(); boutique.pause(); butin.pause(); choix.pause(); prime.pause(); inventaire.pause();
      if (aRedessiner) { aRedessiner = false; renderFrame(0); } else hud.update(state, perf.fps, perf.ms, ouEst);
    } else if (etat === 'title') { audio.taire(); if (apercu) renderStudio(dt); else if (fondVisible && menu.ecran() !== 'base') renderFond(dt); }
  }
  // Attente de la fin du travail GPU : lecture d'un pixel (bloque jusqu'à la fin du rendu).
  const gl = view.renderer.getContext(), pixel = new Uint8Array(4);
  const gpuSync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);

  // Derrière l'écran de chargement : shaders et images de tout ce qui est encore caché (une fois par carte), puis une première
  // image, pour que rien ne se compile ni ne s'envoie pendant le jeu.
  function chauffer() {
    if (chaud !== monde.id) {
      chaud = monde.id;
      garde('Préparation des effets', () => {
        view.renderer.compile(view.scene, view.camera);
        view.scene.traverse(o => { if (o.material && o.material.map && o.material.map.image) view.renderer.initTexture(o.material.map); });
      });
    }
    garde('Préparation du rendu', () => { renderFrame(0); gpuSync(); });
    dernier = performance.now();
  }
  let dernier = performance.now();
  const frame = createBoucle(now => {
    const dt = frameDt(now, dernier);
    if (resolution && partie.etat === 'play') resolution.mesurer(now - dernier);
    dernier = now;
    tick(dt);
  }, e => afficherPanne(document.getElementById('erreur'), e));

  // tick : pilotage manuel de la boucle (tests, débogage) ; perf : ms sync + rendu
  const jeu = {
    state, view, image, input, tactile, tick, renderFrame, actors, fx, hud, props, overlay, projectiles, douilles, laser, audio, perf, bench: null, gpuSync, monde, partie, menu, records, studio,
    get entree() { return entree; }, get map() { return monde.map; }, get ville() { return monde.ville; },
    startGame: partie.startGame, setPause: partie.setPause, toMenu: partie.toMenu,
  };
  if (DIRECT) {
    if (BENCH) avis('Mesure : chargement des modèles…', 0, null);
    await partie.startGame(CARTE);
    if (BENCH) {
      jeu.bench = runBench({
        state, frame: renderFrame, gpuSync, chrono: createChronoGpu(gl), manuel: MANUEL, combat: params.get('combat') === '1', ralenti: params.get('ralenti') === '1',
        afficher: msg => avis(msg, 0, null),
        info: () => ({
          style: modelesKO || !actors.isReady() ? 'capsules' : PACKS[PACK_DEFAUT].label, qualite: QUALITE,
          largeur: canvas.clientWidth, hauteur: canvas.clientHeight, pixelRatio: view.renderer.getPixelRatio(),
        }),
      }).then(r => { jeu.benchResultat = r; return r; });
    }
  } else {
    // le titre est déjà affiché : préparer la carte choisie derrière lui, sauf si le joueur a déjà lancé une partie
    const fond = (entree ? entree.visible : Promise.resolve()).then(peindre).then(() => (partie.etat === 'title' && !monde.id ? chargerCarte(CARTE) : false))
      .then(fait => { if (fait && partie.etat === 'title') nouvellePartie(state, monde.map, modules); })
      .catch(e => menu.avertir(`Carte non chargée : ${e.message}`));
    Promise.all([fond, pret]).then(chargementFini);
  }
  window.__jeu = jeu;
  if (!BENCH) { dernier = performance.now(); requestAnimationFrame(frame); }
} catch (e) {
  if (entree) { entree.dispose(); entree = null; }
  erreur('Impossible de démarrer le jeu : ' + e.message);
}
