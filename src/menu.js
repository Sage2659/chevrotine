// États du jeu et menus (DOM) : titre, personnalisation, commandes, chargement, pause, fin de partie. Ne touche ni au rendu ni à la simulation.
//   createPartie({ demarrer(id) → Promise, abandonner(), surEtat(etat, avant) }) : machine d'états
//     etat : 'title' | 'load' (carte en préparation) | 'play' | 'pause' | 'over' ; startGame(id), setPause(oui), finir(), toMenu().
//   createManetteMenu(api) → { lire(dt) → actions, oublier(), sert(index), delaisser() } : appuis de la manette, une seule fois par appui ;
//     sert : cette manette est le dernier appareil utilisé (delaisser : le clavier ou la souris a repris la main).
//   createMenu(racine, opts) → { montrer(etat), tick(dt), ecran(), carte(), avertir(texte), majSon(), panneauLook() → place du panneau de personnalisation } ; tick : une fois par image, dans tous les états.
//     opts : partie, records (records.js), look, surApercu(look | null), surLook(look), surOption() (un choix vient de changer), surRetour() (retour à l'écran d'avant), surSurvol() (le foyer bouge), surValider() (un bouton est suivi), surReessayer(id), bilan() → statistiques de fin,
//     refuge (la base, refuge.js ; absent : pas de base), surRefuge(nom) (sons de la base : 'batir', 'recolte', 'refus', 'option'),
//     duel (reglagesDuel.js : ce que retient l'écran de préparation, duelEcran.js),
//     tactile (téléphone : commandes au doigt, grands boutons), son { lire() → muet, basculer() }, carte, manette, fenetre et page (cibles des événements), autoPause (false : mesures).
import { LOOK_OPTS, LOOK_DEFAUT, TENUES } from './render/look.js';
import { ATTRIBUTION } from './render/hud.js';
import { createRefugeEcran } from './refugeEcran.js';
import { createDuelEcran, CSS_DUEL } from './duelEcran.js';
import { createReglagesDuel } from './reglagesDuel.js';

export function createPartie({ demarrer, abandonner = () => {}, surEtat = () => {} }) {
  let etat = 'title', carte = null, suite = null, pauseDue = false;
  const passer = e => { const avant = etat; etat = e; surEtat(e, avant); };
  return {
    get etat() { return etat; },
    get carte() { return carte; },
    get suite() { return suite; },
    // Renvoie vrai quand la partie est lancée, faux si une autre se prépare déjà. Un échec ramène au titre et rejette.
    // suite : la partie continue sur une autre carte (roguelite) ; { attente } : texte de l'écran de chargement. Rejouer repart de zéro.
    async startGame(id, enCours = null) {
      if (etat === 'load') return false;
      carte = id; suite = enCours; pauseDue = false; passer('load');
      try { await demarrer(id, suite); } catch (e) { passer('title'); throw e; }
      passer('play');
      if (pauseDue) passer('pause');
      return true;
    },
    setPause(oui) {
      if (etat === 'load') pauseDue = !!oui;
      else if (oui && etat === 'play') passer('pause');
      else if (!oui && etat === 'pause') passer('play');
    },
    finir() { if (etat === 'play') passer('over'); },
    toMenu() { if (etat === 'title' || etat === 'load') return; abandonner(); passer('title'); },
  };
}

// ---------- manette ----------
const BOUTONS = { 0: 'ok', 1: 'retour', 4: 'lb', 5: 'rb', 9: 'start' }, REPETER = [.4, .13];
export function createManetteMenu(api = globalThis.navigator) {
  const tenus = {}, actions = [];
  let vue = false, direction = null, attente = 0, bloquee = false, active = null;
  const trouver = () => { try { return [...(api.getGamepads() || [])].filter(g => g && g.connected !== false); } catch { return []; } };   // toutes : à deux, chacun peut répondre avec la sienne
  const enfonce = (g, i) => { const b = g.buttons && g.buttons[i]; return !!b && (b.pressed || b.value > .5); };
  function sens(g) {
    const [x = 0, y = 0] = g.axes || [];
    if (enfonce(g, 12) || y < -.5 && Math.abs(y) >= Math.abs(x)) return 'haut';
    if (enfonce(g, 13) || y > .5 && Math.abs(y) >= Math.abs(x)) return 'bas';
    if (enfonce(g, 14) || x < -.5) return 'gauche';
    return enfonce(g, 15) || x > .5 ? 'droite' : null;
  }
  return {
    // Tableau réutilisé à chaque appel. Direction maintenue : répétée. Ce qui est déjà tenu quand la manette apparaît ne compte pas.
    lire(dt) {
      actions.length = 0;
      const l = trouver();
      if (!l.length) { vue = false; direction = null; return actions; }
      for (const i in BOUTONS) { const p = l.some(g => enfonce(g, i)); if (p && !tenus[i] && vue) actions.push(BOUTONS[i]); tenus[i] = p; }
      let d = null; for (const g of l) d = d || sens(g);
      for (const g of l) if (g.axes && g.axes.some(v => Math.abs(v) >= .2) || g.buttons && g.buttons.some(b => b.pressed || b.value > .5)) active = g.index ?? 0;
      if (d !== direction) { direction = d; attente = REPETER[0]; bloquee = !vue; if (d && vue) actions.push(d); }
      else if (d && !bloquee && (attente -= dt) <= 0) { attente = REPETER[1]; actions.push(d); }
      vue = true;
      return actions;
    },
    oublier() { bloquee = true; },                 // la direction tenue doit être relâchée avant de compter à nouveau
    sert: index => active !== null && (index === undefined || index === active),
    delaisser() { active = null; },
  };
}

// ---------- présentation ----------
// en s : chute du héros avant l’écran de fin ; puis touches ignorées (joueur encore en train de tirer) ; attente avant de proposer de réessayer
const DELAI_FIN = .9, GARDE = .4, DELAI_CHARGE = 15, DELAI_CHARGE_MOBILE = 60;
// Les modes de jeu, choisis sur l'écran « modes » ; l'aventure d'office. seul : ce que dit le bouton d'un joueur. vignette : l'image du mode (assets/menu, des vues du jeu).
const MODES = [
  { id: 'aventure', nom: 'AVENTURE', vignette: 'suburbs', seul: 'SEUL', detail: 'Cinq quartiers à traverser jusqu’au ferry. Fouiller, se faufiler, tenir la nuit.' },
  { id: 'survie', nom: 'SURVIE', vignette: 'arena', seul: 'SEUL', detail: 'Des vagues de zombies, toujours plus nombreuses. Tenir le plus longtemps possible.' },
  { id: 'duel', nom: 'DUEL', vignette: 'duel', seul: 'CONTRE L’ORDINATEUR', detail: 'Un contre un, sans zombies. Le premier à dix l’emporte.' },
];
// Les cartes de chaque mode. L'aventure n'en a qu'une, où elle commence : ses étapes sont montrées à la place. lieu : ce qui s'écrit au moment de lancer.
const CARTES = [
  { id: 'suburbs', mode: 'aventure', nom: 'SUBURBS', lieu: 'Aventure', attente: 'Génération du quartier…' },
  { id: 'city', mode: 'survie', nom: 'BRESSUIRE', lieu: 'Survie à Bressuire', detail: 'La vraie ville, ses rues', attente: 'Construction des rues de Bressuire…' },
  { id: 'arena', mode: 'survie', nom: 'ARÈNE', lieu: 'Survie dans l’arène', detail: 'Un bunker, quatre portes', attente: 'Ouverture de l’arène…' },
  { id: 'garage', mode: 'duel', nom: 'LE GARAGE', lieu: 'Duel au Garage', detail: 'Toute petite, corps à corps', attente: 'Ouverture du garage…' },
  { id: 'duel', mode: 'duel', nom: 'LA SCIERIE', lieu: 'Duel à La Scierie', detail: 'Moyenne, pièces et cloisons', attente: 'Ouverture de la scierie…' },
  { id: 'motel', mode: 'duel', nom: 'LE MOTEL', lieu: 'Duel au Motel', detail: 'Moyenne, chambres et piscine', attente: 'Ouverture du motel…' },
  { id: 'stand', mode: 'duel', nom: 'LE STAND', lieu: 'Duel au Stand', detail: 'Grande, trois couloirs', attente: 'Ouverture du stand…' },
  { id: 'triage', mode: 'duel', nom: 'LE TRIAGE', lieu: 'Duel au Triage', detail: 'Grande, longues lignes de tir', attente: 'Ouverture de la gare…' },
];
const ETAPES = [['Suburbs', 'suburbs'], ['Strip mall', 'strip'], ['Triple-deckers', 'deckers'], ['Downtown', 'downtown'], ['Port', 'port']];   // nom, vignette
const COMMANDES = [
  ['Clavier et souris', [[['ZQSD', 'WASD', '↑↓←→'], 'Se déplacer'], [['Souris'], 'Viser · clic gauche : tirer, frapper'], [['Clic droit'], 'Viser plus loin'], [['1', '…', '7', 'Molette', 'E'], 'Changer d’arme'], [['Y'], 'Reprendre l’arme d’avant ; tenu : la roue des armes, grenade comprise'], [['R'], 'Recharger'], [['G'], 'Lancer une grenade'], [['Espace', 'B'], 'Coup de pied : éloigne et jette à terre'], [['V'], 'Corps à corps : l’arme de mêlée en main, sinon la crosse'], [['C', 'Ctrl'], 'En courant : glisser au sol ; sinon s’accroupir'], [['L'], 'Visée laser (dès la vague 3)'], [['Échap', 'P'], 'Pause'], [['M'], 'Couper le son']]],
  ['Manette', [[['Stick G'], 'Se déplacer'], [['Stick D'], 'Viser'], [['RT'], 'Tirer, frapper'], [['LT'], 'Viser plus loin'], [['Y'], 'Reprendre l’arme d’avant'], [['Y tenu', 'Stick D'], 'Roue des armes, grenade comprise : relâcher prend l’arme montrée'], [['RB'], 'Corps à corps : l’arme de mêlée en main, sinon la crosse'], [['A'], 'Coup de pied : éloigne et jette à terre'], [['X'], 'Recharger'], [['Clic stick G'], 'En courant : glisser au sol ; sinon s’accroupir'], [['Croix →'], 'Visée laser'], [['Start'], 'Pause']]],
];
// Mode roguelite : ce qui s'ajoute aux commandes ci-dessus.
const COMMANDES_SUBURBS = ['Suburbs', [[['E', 'X'], 'Fouiller, prendre, ouvrir, partir ; enjamber une fenêtre brisée'], [['X', 'LT', 'RB'], 'Assassiner (au clavier X, à la manette LT + RB) : un zombie qui n’a pas encore réagi, ou à terre'], [['C', 'Clic stick G'], 'En courant : glisser au sol, sous les coups ; sinon s’accroupir, presque aucun bruit'], [['N', 'Clic molette', 'LT', 'LB'], 'Ralentir le temps (à la manette LT + LB) : la jauge bleue, remplie par chaque mort'], [['Maj', 'Stick à moitié'], 'Marcher : moins de bruit'], [['H', 'Croix ←'], 'Se soigner'], [['T', 'LB'], 'Lancer l’arme en main, ou la grenade ; marcher dessus la reprend'], [['F', 'Croix ↑'], 'Lampe frontale'], [['I', 'Croix ↓'], 'Sac à dos'], [['1 à 4'], 'Couteau, mêlée, poing, épaule'], [['Tab', 'M', 'Select'], 'Carte']]];
const COMMANDES_DUEL = ['Duel', [[['E', 'X'], 'Prendre une arme, sur l’établi de son camp, au mur des armes ou près du dernier mort (15 s)'], [['T', 'LB'], 'Lancer le couteau ; marcher dessus pour le reprendre, ou pour prendre celui de l’autre'], [['V', 'RB'], 'Coup de couteau rapide, ou du katana ; frapper en même temps que l’autre annule les deux coups ; près d’un blessé à terre : l’achever, avec l’arme en main'], [['Espace', 'B', 'A'], 'Coup de pied : repousse l’autre sans le blesser'], [['1', '2', 'Molette'], 'Grande arme, couteau'], [['Clic droit', 'LT'], 'Viser : tirs plus serrés, lunette du sniper']]];
const COMMANDES_SUBURBS_TACTILES = ['Suburbs', [[['Bouton doré'], 'Fouiller, acheter, partir'], [['SE BAISSER'], 'En courant : glisser au sol ; sinon s’accroupir'], [['RALENTIR'], 'Ralentir le temps, tant que dure la jauge bleue'], [['Pouce gauche'], 'À moitié : marcher, moins de bruit'], [['SOIN'], 'Se soigner'], [['LAMPE'], 'Lampe frontale'], [['CARTE'], 'Ouvrir ; toucher pour fermer']]];
const COMMANDES_TACTILES = ['Écran tactile', [[['Pouce gauche'], 'Se déplacer'], [['Pouce droit'], 'Glisser : viser et tirer'], [['Appui à droite'], 'Tirer sur l’ennemi le plus proche'], [['Barre du bas'], 'Changer d’arme'], [['GREN.'], 'Lancer une grenade vers la visée'], [['PIED'], 'Coup de pied : éloigne et jette à terre'], [['SE BAISSER'], 'En courant : glisser au sol ; sinon s’accroupir'], [['CORPS'], 'Corps à corps, coup de crosse'], [['TUER'], 'Assassiner le zombie à portée'], [['LANCER'], 'Lancer l’arme en main'], [['↻'], 'Recharger le double canon'], [['LASER'], 'Visée laser (dès la vague 3)'], [['❚❚'], 'Pause']]];
const fichier = chemin => new URL('../assets/' + chemin, import.meta.url).href;
const POLICE_TITRES = fichier('polices/Pixelta.ttf'), POLICE_TEXTE = fichier('polices/Rubik.ttf'), LOGO = fichier('logo/titre.png'), ZOMBIE = fichier('logo/zombie_intact.png');
const vignette = id => { const i = document.createElement('img'); i.src = fichier(`menu/${id}.jpg`); i.alt = ''; i.draggable = false; return i; };
// En dessous de ce rapport largeur / hauteur, le personnage passe au-dessus du menu de personnalisation (studio.js : cadreLook).
export const EMPILE = 4 / 3;
const STYLE = `
  @font-face { font-family: Pixelta; src: url(${POLICE_TITRES}) format('truetype'); font-display: swap; }
  @font-face { font-family: Rubik; src: url(${POLICE_TEXTE}) format('truetype'); font-weight: 300 900; font-display: swap; }
  #menu, .menu { --accent: #e8473b; --accent-fonce: #8e1f18; --texte: #f4ece4; --doux: #b9aaa6; --trait: rgba(244,236,228,.12); --vert: #7fd17f;
    position: fixed; inset: 0; z-index: 3; font: 500 clamp(13px, min(1.95vh, 1.5vw), 26px)/1.35 Rubik,"Segoe UI",system-ui,sans-serif; color: var(--texte); user-select: none; }
  .menu[hidden], .menu [hidden] { display: none !important; }
  .menu section { position: absolute; inset: 0; box-sizing: border-box; display: flex; }
  .menu button { font: inherit; color: inherit; }
  .menu p { margin: 0; }
  .menu :focus { outline: 2px solid var(--accent); outline-offset: 3px; }
  .m-titre { background: linear-gradient(90deg, rgba(6,5,5,.95) 0%, rgba(6,5,5,.78) 34%, rgba(6,5,5,.12) 68%, rgba(6,5,5,.3) 100%); }
  .m-gauche { position: absolute; left: 4em; top: 3.2em; bottom: 3em; width: 27em; max-width: calc(100% - 5em); display: flex; flex-direction: column; }
  .m-logo { width: 25em; max-width: 100%; height: 5em; margin: 0; flex: none; font-size: 1em; color: transparent; overflow: hidden; background: var(--accent);
    -webkit-mask: url(${LOGO}) left center / contain no-repeat; mask: url(${LOGO}) left center / contain no-repeat; filter: drop-shadow(0 .2em 0 var(--accent-fonce)); }
  .m-sous { color: var(--doux); }
  .m-liste { display: flex; flex-direction: column; gap: .15em; margin: 2em 0 0; }
  .m-mot { position: relative; display: flex; align-items: baseline; gap: .7em; padding: .28em 0 .28em 1.4em; border: 0; background: none; text-align: left; white-space: nowrap; cursor: pointer;
    font: 2.15em/1 Pixelta, monospace !important; letter-spacing: .05em; color: rgba(244,236,228,.62) !important; transition: color .12s, padding .12s; }
  .m-mot small { font: 600 .36em Rubik, sans-serif; letter-spacing: .02em; color: var(--doux); opacity: 0; transition: opacity .12s; }
  .m-mot:focus, .m-mot:hover { outline: 0; color: #fff !important; padding-left: 1.9em; } .m-mot:focus small, .m-mot:hover small { opacity: 1; }
  .m-mot:focus::before { content: ''; position: absolute; left: 0; top: 50%; width: 1.1em; height: .5em; margin-top: -.3em; background: var(--accent); clip-path: polygon(0 0, 70% 0, 100% 50%, 70% 100%, 0 100%, 25% 50%); }
  .m-mot.m-jouer { font-size: 3em !important; color: var(--accent) !important; } .m-mot.m-jouer:focus, .m-mot.m-jouer:hover { color: #ff6a5e !important; }
  /* choix du mode : trois grandes images ; dessous, les cartes du mode choisi ; en bas, à combien, et lancer */
  .m-modes { flex-direction: column; justify-content: safe center; gap: 1.3em; padding: 2em 4em 3em; background: rgba(8,6,7,.9); overflow-y: auto; }
  .m-modes > :not(.m-pied) { width: 100%; max-width: 78em; margin-inline: auto; box-sizing: border-box; flex: none; } .m-modes > h2:first-child { margin-block: 0; font: 3em/1 Pixelta, monospace; max-width: 26em; letter-spacing: .05em; color: var(--texte); }
  .m-choix { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.2em; }
  .m-carte { position: relative; display: block; min-width: 0; padding: 0; border: 0; border-radius: .6em; overflow: hidden; text-align: left; background: #151214; color: var(--doux); box-shadow: 0 0 0 1px var(--trait); cursor: pointer; }
  .m-carte img { display: block; width: 100%; height: 100%; object-fit: cover; filter: saturate(.35) brightness(.5); transition: filter .15s, transform .25s; }
  .m-carte:hover img, .m-carte:focus img { filter: saturate(.8) brightness(.8); } .m-carte[aria-checked=true] img { filter: none; } .m-mode[aria-checked=true] img { transform: scale(1.03); }
  .m-carte:focus { outline: 0; box-shadow: 0 0 0 3px #fff; } .m-carte[aria-checked=true] { box-shadow: 0 0 0 3px var(--accent); } .m-carte[aria-checked=true]:focus { box-shadow: 0 0 0 3px var(--accent), 0 0 0 6px #fff; }
  .m-carte b { display: block; font: 700 1em/1.3 Rubik, sans-serif; color: var(--texte); } .m-carte small { display: block; font-size: .86em; }
  .m-mode { height: 17.5em; } .m-mode > span { position: absolute; inset: auto 0 0; padding: 3.4em 1.2em 1em; background: linear-gradient(0deg, rgba(8,6,7,.96) 20%, rgba(8,6,7,.72) 62%, transparent); }
  .m-mode b { font: 2.6em/1 Pixelta, monospace; letter-spacing: .05em; } .m-mode small { min-height: 2.7em; margin-top: .35em; font-size: .92em; color: #d8ccc6; } .m-mode[aria-checked=true] b { color: #ff6a5e; }
  .m-lieux { display: grid; grid-template-columns: repeat(5, 1fr); gap: .9em; min-height: 11.4em; } .m-lieux[hidden] { display: none; }
  .m-lieu { display: flex; flex-direction: column; justify-content: flex-start; } .m-lieu img { flex: none; height: 7.2em; } .m-lieu > span { display: block; padding: .55em .8em .7em; } .m-record em { font-style: normal; font-weight: 700; color: var(--texte); }
  /* l'aventure : ses cinq étapes, dans l'ordre ; rien à choisir, pas de cadre */
  .m-etapes { display: grid; grid-template-columns: repeat(5, 1fr); gap: .9em; min-height: 11.4em; margin-block: 0; padding: 0; list-style: none; counter-reset: etape; } .m-etapes[hidden] { display: none; }
  .m-etapes li { counter-increment: etape; min-width: 0; } .m-etapes img { display: block; width: 100%; height: 8.4em; object-fit: cover; border-radius: .4em; } .m-etapes b { display: flex; align-items: center; gap: .55em; margin-top: .6em; }
  .m-etapes b::before { content: counter(etape); flex: none; width: 1.7em; line-height: 1.7em; border-radius: 50%; text-align: center; background: var(--accent); color: #fff; font-size: .9em; }
  .m-lancer { display: flex; align-items: center; gap: .7em; } .m-lancer .m-bouton { min-width: 11em; } .m-lancer .m-espace { flex: 1 1 0; } .m-lancer .fort { min-width: 15em; font-size: 1.25em; }
  .m-joueurs { box-shadow: inset 0 0 0 1px var(--trait); } .m-joueurs[aria-checked=true] { background: rgba(232,71,59,.2); box-shadow: inset 0 0 0 2px var(--accent); } .m-joueurs:focus { box-shadow: inset 0 0 0 2px var(--accent), 0 0 0 2px #fff; }
  .m-modes .m-note { min-height: 1.4em; margin-block: -.5em 0; }
  .m-zombie { position: absolute; right: 4.5em; top: 3em; width: 5.5em; height: 7.4em; opacity: .9; background: url(${ZOMBIE}) center / contain no-repeat; image-rendering: pixelated; pointer-events: none; }
  .m-titre > .m-commandes { display: none; }
  .m-bouton { display: flex; align-items: center; justify-content: center; padding: .7em 1.1em; border: 0; border-radius: .5em; background: rgba(244,236,228,.06); box-shadow: inset 0 0 0 1px var(--trait); font-weight: 700 !important; letter-spacing: .06em; cursor: pointer; white-space: nowrap; }
  .m-bouton:hover, .m-bouton:focus { outline: 0; background: rgba(232,71,59,.12); box-shadow: inset 0 0 0 2px var(--accent); }
  .m-bouton.fort { background: var(--accent); color: #fff; box-shadow: 0 .22em 0 var(--accent-fonce); } .m-bouton.fort:hover { background: #f05a4e; } .m-bouton.fort:focus { box-shadow: 0 .22em 0 var(--accent-fonce), 0 0 0 3px #fff; }
  .m-bouton:active { transform: translateY(.1em); }
  .m-rangee { display: flex; gap: .6em; margin-top: 1em; } .m-rangee > * { flex: 1 1 0; }
  .m-dev-nb { display: flex; align-items: center; justify-content: center; flex: 2 1 0 !important; letter-spacing: .05em; } .m-bouton.choisi { outline: 2px solid currentColor; }
  .m-panneau { position: relative; box-sizing: border-box; background: linear-gradient(180deg, rgba(26,20,20,.92), rgba(14,12,13,.94)); border-radius: .9em; padding: 2em 2.4em; box-shadow: 0 0 0 1px var(--trait), 0 1.4em 4em rgba(0,0,0,.7); }
  .m-panneau::before { content: ''; position: absolute; left: 2.4em; right: 2.4em; top: 0; height: .22em; background: var(--accent); border-radius: 0 0 .2em .2em; }
  .m-centre { align-items: safe center; justify-content: safe center; background: rgba(6,5,6,.74); }
  .m-centre h2, .m-look h2, .m-seul h2 { margin: 0 0 .1em; font: 3em/1 Pixelta, monospace; letter-spacing: .05em; color: var(--accent); }
  .m-centre .m-sous { margin: .3em 0 0; }
  .m-colonne { display: flex; flex-direction: column; gap: .55em; margin-top: 1.3em; min-width: 22em; }
  .m-commandes h3 { margin: 1em 0 .5em; font-size: .82em; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: var(--doux); } .m-blocs > div { break-inside: avoid; padding-bottom: .9em; } .m-commandes h3 { margin-top: 0; }
  @media (min-width: 620px) { .m-seul .m-blocs { columns: 2; column-gap: 2.6em; } .doigt .m-seul .m-blocs dl { grid-template-columns: 8em auto; } .doigt .m-seul .m-colonne { margin-top: 0; } }
  .m-commandes dl { display: grid; grid-template-columns: 11.2em auto; gap: .42em 1.1em; margin: 0; align-items: baseline; }
  .m-commandes dt { white-space: nowrap; } .m-commandes dd { margin: 0; color: var(--doux); }
  .menu kbd { display: inline-block; min-width: 1.4em; margin-right: .3em; padding: .05em .4em; text-align: center; border: 1px solid rgba(244,236,228,.3); border-bottom-width: 2px; border-radius: .3em; font: 700 .86em Rubik, sans-serif; color: var(--texte); } .menu kbd.nu { border: 0; padding: 0; min-width: 0; }
  .m-pied { position: absolute; left: 4em; right: 1.4em; bottom: .8em; display: flex; justify-content: space-between; gap: 2em; font-size: .78em; color: rgba(244,236,228,.6); text-shadow: 0 0 3px #000, 0 1px 2px #000; }
  .m-look { justify-content: flex-end; align-items: center; padding: 2.6em 3.2em 2.6em 0; }
  .m-look .m-panneau { width: 27em; padding: 1.6em 1.8em; } .m-look h2 { font-size: 2.4em; margin-bottom: .4em; }
  .m-option { display: grid; grid-template-columns: 5em 2.4em 1fr 2.4em; align-items: center; gap: .4em; margin: .45em -.6em; padding: .3em .6em; border-radius: .5em; background: rgba(244,236,228,.05); }
  .m-option:focus { background: rgba(232,71,59,.16); outline: 0; box-shadow: inset 0 0 0 2px var(--accent); } .m-option > span { font-size: .82em; text-transform: uppercase; letter-spacing: .08em; color: var(--doux); }
  .m-option b { text-align: center; font-weight: 700; } .m-option i { display: inline-block; width: 1em; height: 1em; margin-right: .5em; border-radius: .2em; vertical-align: -.15em; box-shadow: 0 0 0 1px rgba(255,255,255,.35); }
  .m-option button { padding: .3em 0; border: 0; border-radius: .4em; background: rgba(244,236,228,.08); cursor: pointer; } .m-option button:hover { background: var(--accent); color: #fff; }
  .m-note { min-height: 1.4em; color: #ffb9a8; }
  .m-fin { text-align: center; width: 36em; } .m-fin h2 { font-size: 4em; text-shadow: 0 .06em 0 var(--accent-fonce); } .m-fin > .m-sous { margin: .3em 0 1.2em; }
  .m-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: .6em; margin: 0 0 1.1em; }
  .m-stats span { padding: .7em .4em; border-radius: .5em; background: rgba(0,0,0,.35); font-size: .76em; text-transform: uppercase; letter-spacing: .08em; color: var(--doux); }
  .m-stats b { display: block; font: 2.4em/1.05 Pixelta, monospace; color: var(--texte); letter-spacing: .03em; text-transform: none; } .m-stats > :first-child b { color: var(--accent); }
  .m-nouveau { display: inline-block; padding: .35em 1em; border-radius: 2em; background: rgba(127,209,127,.15); color: var(--vert); font-weight: 800; letter-spacing: .06em; box-shadow: inset 0 0 0 1px rgba(127,209,127,.4); }
  .m-nouveau::before { content: '★ '; }
  .m-charge { flex-direction: column; justify-content: flex-end; gap: .2em; padding: 3em 4em; background: linear-gradient(0deg, #08070a 0%, rgba(8,7,10,.92) 45%, rgba(8,7,10,.75) 100%); }
  .m-charge > p:first-child { font: 2.6em Pixelta, monospace; letter-spacing: .05em; color: var(--texte); }
  .m-tard { margin-top: 1em; color: var(--doux); } .m-tard .m-bouton { display: inline-flex; margin-top: .9em; }
  .m-barre { width: 100%; height: .35em; margin-top: 1em; border-radius: .3em; overflow: hidden; background: rgba(244,236,228,.1); } .m-barre i { display: block; width: 35%; height: 100%; background: var(--accent); animation: m-va 1.1s ease-in-out infinite alternate; }
  @keyframes m-va { from { transform: translateX(0); } to { transform: translateX(186%); } }
  .m-erreur { margin-top: .9em; color: #ff8f82; }
  @media (max-aspect-ratio: 4/3) { .m-look { justify-content: center; align-items: flex-end; padding: 1em 1em 2.6em; } .m-look .m-panneau { padding: 1em 1.4em; } .m-look .m-option { margin: .35em -.6em; padding: .25em .6em; } }
  @media (max-aspect-ratio: 3/2) { .m-zombie { display: none; } }
  @media (max-height: 520px) { .m-gauche { top: 1.4em; bottom: 1.4em; } .m-logo { height: 3.6em; } .m-liste { margin-top: .7em; gap: 0; } .m-mot { font-size: 1.6em !important; } .m-mot.m-jouer { font-size: 2.2em !important; } .m-zombie { display: none; } }
  /* étroit : le texte des modes passe sous les titres, les cartes sur plusieurs lignes */
  @media (max-aspect-ratio: 4/3) { .m-modes { justify-content: safe center; padding: 1.6em 1.6em 3em; } .m-lieux, .m-etapes { grid-template-columns: repeat(3, 1fr); } .m-etapes { min-height: 0; } .m-etapes img { height: 5em; } .m-lancer { flex-wrap: wrap; position: sticky; bottom: -3em; padding: .8em 0 1em; background: rgba(10,8,9,.94); } .m-modes > .m-pied.m-pied { position: static; width: 100%; } .m-lancer .m-bouton { flex: 1 1 9em; min-width: max-content; } .m-lancer .m-espace { display: none; } }
  @media (max-aspect-ratio: 3/4) { .m-choix { grid-template-columns: 1fr; gap: .7em; } .m-mode { height: 8em; } .m-mode small { min-height: 0; } .m-lieux { grid-template-columns: repeat(2, 1fr); } }
  .doigt { font-size: 11.5px; touch-action: manipulation; } .doigt section { overflow-y: auto; }
  .doigt .m-gauche { left: 2.4em; top: 1.6em; bottom: 1.6em; width: 24em; } .doigt .m-liste { margin-top: .8em; } .doigt .m-mot { font-size: 2em !important; min-height: 40px; } .doigt .m-mot.m-jouer { font-size: 2.6em !important; }
  .doigt .m-mot small { opacity: 1; } .doigt .m-zombie { display: none; } .doigt .m-modes { gap: .8em; padding: 1em 1.8em 2.4em; } .doigt .m-modes > h2:first-child { font-size: 2em; max-width: 39em; } .doigt .m-mode { height: 9em; } .doigt .m-mode small { min-height: 0; } .doigt .m-lieu img { height: 3.6em; } .doigt .m-etapes img { height: 5.6em; } .doigt .m-lieux, .doigt .m-etapes { min-height: 7.6em; }
  @media (max-height: 520px) and (min-aspect-ratio: 1/1) { .doigt .m-mot { font-size: 1.7em !important; white-space: nowrap; } .doigt .m-mot.m-jouer { font-size: 2.3em !important; } .doigt .m-mot:not(.m-jouer) small { display: none; } }   /* téléphone couché */
  .doigt .m-bouton { min-height: 44px; } .doigt .m-rangee > * { padding-left: .4em; padding-right: .4em; }
  .doigt .m-pied { left: 2.4em; right: 8px; bottom: 4px; font-size: 10px; position: fixed; } .doigt .m-centre, .doigt .m-look { padding: 10px 12px 26px; } .doigt .m-panneau { padding: 1.4em 1.8em; } .doigt .m-commandes dl { grid-template-columns: 9.5em auto; }
  .doigt .m-colonne { gap: .6em; margin-top: .9em; } .doigt .m-centre h2 { font-size: 2.4em; } .doigt .m-fin h2 { font-size: 3em; } .doigt .m-stats { margin-bottom: .7em; }
  .doigt .m-option { margin: .3em -.6em; padding: .15em .6em; grid-template-columns: 5em 44px 1fr 44px; } .doigt .m-option button { min-height: 38px; } .doigt .m-look h2 { font-size: 1.8em; margin-bottom: .2em; } .doigt .m-look .m-panneau { margin: auto 0; width: 25em; }
  @media (max-aspect-ratio: 4/3) { .doigt .m-look .m-panneau { margin: auto auto 0; } }
${CSS_DUEL}`;
const nombre = v => Math.round(v).toLocaleString('fr-FR');

export function createMenu(racine, opts) {
  const { partie, records, surApercu = () => {}, surLook = () => {}, surOption = () => {}, surRetour = () => {}, surSurvol = () => {}, surValider = () => {}, surReessayer = () => {}, bilan = () => ({}), son = { lire: () => false, basculer() {} }, points = { lire: () => false, basculer() {} }, recharge = { lire: () => false, basculer() {} }, dev = { lire: () => ({ actif: false, zombies: 50, armes: false }), changer() {} }, autoPause = true,
    coop = { choisir() {}, manettes: () => 0 }, refuge = null, surRefuge = () => {}, surChoix = () => {}, duel = createReglagesDuel({ getItem: () => null, setItem() {} }) } = opts;   // coop : partie à deux (choisir(oui)) ; manettes() : combien sont branchées
  const manette = opts.manette || createManetteMenu(), fenetre = opts.fenetre || globalThis, page = opts.page || document;
  if (!document.getElementById('menu-style')) { const s = document.createElement('style'); s.id = 'menu-style'; s.textContent = STYLE; document.head.appendChild(s); }
  racine.textContent = ''; racine.classList.add('menu'); racine.classList.toggle('doigt', !!opts.tactile);

  // el('button.m-bouton.fort', { action: 'jouer' }, 'JOUER', enfant…)
  function el(quoi, donnees = {}, ...enfants) {
    const [balise, ...classes] = quoi.split('.'), n = document.createElement(balise);
    if (classes.length) n.className = classes.join(' ');
    if (balise === 'button') n.type = 'button';
    Object.assign(n.dataset, donnees); n.append(...enfants);
    return n;
  }
  const bouton = (action, texte, classe = '') => el('button.m-bouton' + classe, { action }, texte);
  const commandes = () => {
    const d = el('div.m-panneau.m-commandes'), blocs = el('div.m-blocs'); d.append(blocs);
    for (const [titre, lignes] of opts.tactile ? [COMMANDES_TACTILES, COMMANDES_SUBURBS_TACTILES] : [...COMMANDES, COMMANDES_SUBURBS, COMMANDES_DUEL]) {
      const l = el('dl'); blocs.append(el('div', {}, el('h3', {}, titre), l));
      for (const [touches, effet] of lignes) l.append(el('dt', {}, ...touches.map(t => el(t === '…' ? 'kbd.nu' : 'kbd', {}, t))), el('dd', {}, effet));
    }
    return d;
  };
  const aides = [];                                 // pieds de page : dépendent du dernier appareil utilisé
  const aide = () => { const n = el('span'); aides.push(n); return n; };

  // --- écrans : rangées d'éléments à parcourir ---
  const radio = n => { n.setAttribute('role', 'radio'); return n; }, groupe = (n, nom) => { n.setAttribute('role', 'radiogroup'); n.setAttribute('aria-label', nom); return n; };
  const modes = MODES.map(m => ({ ...m, n: radio(el('button.m-carte.m-mode', { action: 'mode', mode: m.id }, vignette(m.vignette), el('span', {}, el('b', {}, m.nom), el('small', {}, m.detail)))) }));
  const cartes = CARTES.filter(c => c.detail).map(c => {
    const rec = el('em'), n = radio(el('button.m-carte.m-lieu', { action: 'carte', carte: c.id }, vignette(c.id), el('span', {}, el('b', {}, c.nom), el('small', {}, c.detail), ...(c.mode === 'survie' ? [el('small.m-record', {}, 'Record ', rec)] : []))));
    return { ...c, n, rec };
  });
  const lieux = MODES.map(m => { const l = cartes.filter(c => c.mode === m.id); return { mode: m.id, n: l.length ? groupe(el('div.m-lieux', {}, ...l.map(c => c.n)), 'Carte') : el('ol.m-etapes', {}, ...ETAPES.map(([t, v]) => el('li', {}, vignette(v), el('b', {}, t)))) }; });
  const joueursB = [1, 2].map(n => radio(el('button.m-bouton.m-joueurs', { action: 'joueurs', n }, n === 2 ? 'À DEUX' : ''))), lancerB = bouton('lancer', 'LANCER', '.fort'), retourModes = bouton('retour', 'RETOUR'), noteModes = el('p.m-note'); noteModes.setAttribute('role', 'alert');
  const ecranModes = el('section.m-modes', { ecran: 'modes' }, el('h2', {}, 'CHOISIR UN MODE'), groupe(el('div.m-choix', {}, ...modes.map(m => m.n)), 'Mode de jeu'), ...lieux.map(l => l.n),
    el('div.m-lancer', {}, ...joueursB, el('span.m-espace'), retourModes, lancerB), noteModes, el('div.m-pied', {}, aide(), el('span', {}, ATTRIBUTION)));
  const mot = (action, texte, detail, classe = '') => el('button.m-mot' + classe, { action }, texte, el('small', {}, detail));
  const pointsB = [mot('points', '', 'Au-dessus des zombies'), bouton('points', '')];
  const rechargeB = [mot('rechargeAuto', '', 'Après 3 s sans tirer'), bouton('rechargeAuto', '')];
  const sons = [mot('son', '', 'Couper ou remettre'), bouton('son', '')], erreurEl = el('p.m-erreur'); erreurEl.hidden = true; erreurEl.setAttribute('role', 'alert');
  const jouer = mot('modes', 'JOUER', 'Aventure, survie ou duel', '.m-jouer');
  const baseB = mot('base', 'LA BASE', 'Bâtir, récolter, partir mieux armé'); baseB.hidden = true;   // montrée une fois la base découverte
  const secondaires = [baseB, mot('look', 'PERSONNAGE', 'Coupe, barbe, tenue'), mot('commandes', 'COMMANDES', 'Clavier, manette, écran'), sons[0], pointsB[0], rechargeB[0], mot('dev', 'DÉVELOPPEUR', 'Manche sur mesure')];
  const logo = el('h1.m-logo', {}, 'CHEVROTINE');
  const titre = el('section.m-titre', { ecran: 'title' },
    el('div.m-gauche', {}, logo, el('p.m-sous', {}, 'Cinq quartiers à traverser jusqu’au ferry'), el('div.m-liste', {}, jouer, ...secondaires), erreurEl),
    el('div.m-zombie'), commandes(), el('div.m-pied', {}, aide(), el('span', {}, ATTRIBUTION)));

  const option = (cle, nom, valeurs) => {            // une ligne ◀ valeur ▶
    const b = el('b'), pastille = valeurs.some(v => String(v[0]).startsWith('#')) ? el('i') : null, texte = document.createTextNode('');
    const fleche = (sens, signe, quoi) => { const f = el('button', { action: 'option', sens }, signe); f.tabIndex = -1; f.setAttribute('aria-label', `${nom} ${quoi}`); return f; };
    if (pastille) b.append(pastille); b.append(texte);
    const n = el('div.m-option', { cle }, el('span', {}, nom), fleche(-1, '◀', 'précédente'), b, fleche(1, '▶', 'suivante')); n.tabIndex = 0;
    return { cle, n, montrer(v) { texte.data = valeurs.find(x => x[0] === v)[1]; if (pastille) { pastille.style.background = v; pastille.hidden = !v; } } };
  };
  const options = LOOK_OPTS.map(o => option(...o));
  const note = el('p.m-note'), valider = bouton('valider', 'VALIDER', '.fort'), hasard = bouton('hasard', 'AU HASARD'), annuler = bouton('retour', 'ANNULER');
  const ecranLook = el('section.m-look', { ecran: 'look' }, el('div.m-panneau', {}, el('h2', {}, 'PERSONNAGE'), ...options.map(o => o.n), note, el('div.m-rangee', {}, valider, hasard, annuler)), el('div.m-pied', {}, aide()));
  const retourCom = bouton('retour', 'RETOUR', '.fort'), panneauCom = commandes(); panneauCom.prepend(el('h2', {}, 'COMMANDES')); panneauCom.append(el('div.m-colonne', {}, retourCom)); panneauCom.classList.add('m-seul');
  const mentionCom = el('span', {}, ATTRIBUTION), ecranCom = el('section.m-centre', { ecran: 'commandes' }, panneauCom, el('div.m-pied', {}, aide(), mentionCom));
  const pause = [bouton('reprendre', 'REPRENDRE', '.fort'), bouton('commandes', 'COMMANDES'), sons[1], pointsB[1], rechargeB[1], bouton('quitter', 'QUITTER LA PARTIE')];
  const ecranPause = el('section.m-centre', { ecran: 'pause' }, el('div.m-panneau', {}, el('h2', {}, 'PAUSE'), el('p.m-sous', {}, 'La partie est figée. Quitter la partie perd le score en cours.'), el('div.m-colonne', {}, ...pause)));
  const finLieu = el('p.m-sous'), finStats = el('div.m-stats'), finRecord = el('p'), finBase = bouton('base', 'LA BASE'), finDuel = bouton('preparer', 'RÉGLAGES'), fin = [bouton('jouer', 'REJOUER', '.fort'), finDuel, finBase, bouton('quitter', 'MENU')]; finBase.hidden = finDuel.hidden = true;
  const finTitre = el('h2', {}, 'VOUS ÊTES TOMBÉ');
  const ecranFin = el('section.m-centre', { ecran: 'over' }, el('div.m-panneau.m-fin', {}, finTitre, finLieu, finStats, finRecord, el('div.m-rangee', {}, ...fin)));
  const attente = el('p'), reessayer = bouton('reessayer', 'RÉESSAYER', '.fort'), tard = el('div.m-tard', {}, el('p', {}, 'Le chargement est plus long que prévu.'), reessayer);
  const ecranCharge = el('section.m-charge', { ecran: 'load' }, attente, el('div.m-barre', {}, el('i')), tard); ecranCharge.setAttribute('role', 'status');
  // Développeur : manche sur mesure (zombies par manche, ◀ ▶ de 10 en 10, ou 50 / 100 / 150) et toutes les armes.
  const DEV_PAS = 10, DEV_MIN = 10, DEV_MAX = 400, DEV_PRESETS = [50, 100, 150];
  const devActif = bouton('devActif', '', '.fort'), devMoins = bouton('devZombies', '◀'), devPlus = bouton('devZombies', '▶'), devNb = el('b.m-dev-nb');
  devMoins.dataset.sens = '-1'; devPlus.dataset.sens = '1';
  const devPresets = DEV_PRESETS.map(n => { const b = bouton('devPreset', `${n} ZOMBIES`); b.dataset.n = String(n); return b; });
  // les ennemis de la manche : une case par type ; il en reste toujours au moins une cochée
  const DEV_TYPES = [['zombie', 'CLASSIQUES'], ['runner', 'RUSHERS'], ['spitter', 'LANCEURS'], ['brute', 'GÉANTS']];
  const devTypes = DEV_TYPES.map(([id, nom]) => { const b = bouton('devType', nom); b.dataset.type = id; b.dataset.nom = nom; return b; });
  const devArmes = bouton('devArmes', ''), devTemps = bouton('devTemps', ''), retourDev = bouton('retour', 'RETOUR', '.fort');
  const ecranDev = el('section.m-centre', { ecran: 'dev' }, el('div.m-panneau', {}, el('h2', {}, 'DÉVELOPPEUR'),
    el('p.m-sous', {}, 'Manche sur mesure : chaque manche compte ce nombre de zombies. Pour pousser le jeu dans ses limites.'),
    devActif, el('div.m-rangee', {}, devMoins, devNb, devPlus), el('div.m-rangee', {}, ...devPresets), el('p.m-sous', {}, 'Ennemis de la manche :'), el('div.m-rangee', {}, ...devTypes), devArmes, devTemps, el('div.m-colonne', {}, retourDev)));
  const majDev = () => {
    const d = dev.lire();
    ecrire(devActif, d.actif ? 'MANCHE SUR MESURE : OUI' : 'MANCHE SUR MESURE : NON');
    devNb.textContent = `${d.zombies} ZOMBIES PAR MANCHE`;
    ecrire(devArmes, d.armes ? 'TOUTES LES ARMES : OUI' : 'TOUTES LES ARMES : NON');
    ecrire(devTemps, d.temps ? 'TEMPS DU NIVEAU : AFFICHÉ' : 'TEMPS DU NIVEAU : MASQUÉ');   // roguelite, montre ou pas (hud.js)
    for (const b of devPresets) b.classList.toggle('choisi', Number(b.dataset.n) === d.zombies);
    const coches = d.types || DEV_TYPES.map(t => t[0]);
    for (const b of devTypes) { const oui = coches.includes(b.dataset.type); b.classList.toggle('choisi', oui); ecrire(b, (oui ? '☑ ' : '☐ ') + b.dataset.nom); }
  };
  const ecrans = {
    title: { n: titre, rangs: [[jouer], ...secondaires.map(b => [b])], defaut: jouer },
    modes: { n: ecranModes, rangs: [modes.map(m => m.n), ...MODES.map(m => cartes.filter(c => c.mode === m.id).map(c => c.n)), [...joueursB, retourModes, lancerB]], defaut: modes[0].n }, look: { n: ecranLook, rangs: [...options.map(o => [o.n]), [valider, hasard, annuler]], defaut: options[0].n },
    commandes: { n: ecranCom, rangs: [[retourCom]], defaut: retourCom },
    dev: { n: ecranDev, rangs: [[devActif], [devMoins, devPlus], devPresets, devTypes, [devArmes], [devTemps], [retourDev]], defaut: devActif }, pause: { n: ecranPause, rangs: pause.map(b => [b]), defaut: pause[0] },
    over: { n: ecranFin, rangs: [fin], defaut: fin[0] }, load: { n: ecranCharge, rangs: [[reessayer]], defaut: reessayer },
  };
  const prep = createDuelEcran({ el, bouton, option, vignette, cartes: CARTES.filter(c => c.mode === 'duel'), reglages: duel, pied: el('div.m-pied', {}, aide()) }); ecrans.duel = { n: prep.n, rangs: prep.rangs, defaut: prep.defaut };
  const maison = refuge && createRefugeEcran(refuge, { tactile: opts.tactile, surSon: surRefuge }); if (maison) ecrans.base = { n: maison.n, rangs: [], defaut: maison.foyer() };
  for (const e of Object.values(ecrans)) racine.append(e.n);

  let ecran, etat = 'title', carte = CARTES.some(c => c.id === opts.carte) ? opts.carte : 'suburbs', aDeux = !!opts.aDeux, delai = 0, garde = 0, charge = 0, flecheNeuve = null;
  let look = { ...LOOK_DEFAUT, ...opts.look }, essai = look, foyerAvant = null;

  // --- contenu ---
  const derniere = {};                              // mode → sa dernière carte choisie, retrouvée en y revenant
  const laCarte = () => CARTES.find(c => c.id === carte), cocher = (n, oui) => { n.setAttribute('aria-checked', String(oui)); n.tabIndex = oui ? 0 : -1; };
  function choisirCarte(id) {
    carte = id; const { mode } = laCarte(); derniere[mode] = id; noteModes.textContent = '';
    for (const c of cartes) cocher(c.n, c.id === id); for (const m of modes) cocher(m.n, m.id === mode);
    for (const l of lieux) l.n.hidden = l.mode !== mode;
    lancerB.textContent = mode === 'duel' ? 'PRÉPARER' : 'LANCER'; joueursB[0].textContent = MODES.find(m => m.id === mode).seul; joueursB.forEach((b, i) => cocher(b, aDeux === !!i));
  }
  const choisirMode = id => choisirCarte(derniere[id] || CARTES.find(c => c.mode === id).id);
  const suivant = (l, i, sens) => l[(i + sens + l.length) % l.length];
  const autreMode = sens => { choisirMode(suivant(MODES, MODES.findIndex(m => m.id === laCarte().mode), sens).id); modes.find(m => m.id === laCarte().mode).n.focus({ preventScroll: true }); };
  const choisi = l => l.find(x => x.getAttribute('aria-checked') === 'true' || x.getAttribute('aria-selected') === 'true');
  const ecrire = (b, t) => { if (b.firstChild && b.firstChild.nodeType === 3 && b.classList.contains('m-mot')) b.firstChild.data = t; else b.textContent = t; };
  const majRecharge = () => { const t = recharge.lire() ? 'RECHARGE AUTO : OUI' : 'RECHARGE AUTO : NON'; for (const b of rechargeB) ecrire(b, t); };
  const majPoints = () => { const t = points.lire() ? 'POINTS : AFFICHÉS' : 'POINTS : MASQUÉS'; for (const b of pointsB) ecrire(b, t); };
  const majSon = () => { const t = son.lire() ? 'SON : COUPÉ' : 'SON : ACTIVÉ'; for (const b of sons) if (b.firstChild && b.firstChild.nodeType === 3 && b.classList.contains('m-mot')) b.firstChild.data = t; else b.textContent = t; };
  function majAide(avecManette) {
    if (opts.tactile && !avecManette) { for (const n of aides) if (n.textContent) n.textContent = ''; return; }
    const t = avecManette ? 'Croix ou stick : choisir · A : valider · B : retour' : 'Flèches : choisir · Entrée : valider · Échap : retour';
    aides.forEach((n, i) => { const x = avecManette && i === 0 ? t + ' · LB, RB : mode' : t; if (n.textContent !== x) n.textContent = x; });   // 0 : choix du mode
  }
  function majLook() {
    for (const o of options) o.montrer(essai[o.cle]);
    const t = TENUES[essai.outfit];
    note.textContent = t.masque ? 'Le masque cache la barbe et les cheveux courts.' : t.couvre ? 'Le casque cache la coupe, sauf les cheveux longs.' : '';
    surApercu(essai);
  }
  function changerOption(cle, sens) {
    if (ecran === 'duel') { prep.changer(cle, sens); if (prep.carte() !== carte) choisirCarte(prep.carte()); surApercu(prep.apercu()); surOption(); return; }
    const v = LOOK_OPTS.find(o => o[0] === cle)[2], i = v.findIndex(x => x[0] === essai[cle]);
    essai = { ...essai, [cle]: v[(i + sens + v.length) % v.length][0] }; majLook(); surOption();
  }
  function majFin() {
    const b = bilan();
    finLieu.textContent = `${b.nomCarte || ''}${b.rue ? ` · ${b.rue}` : ''}`;
    finTitre.textContent = b.rogue ? (b.rogue.victoire ? 'SORTI D’AFFAIRE' : 'VOUS ÊTES TOMBÉ') : 'VOUS ÊTES TOMBÉ';
    if (b.duel) finTitre.textContent = b.duel.bot ? (b.duel.gagnant ? 'DÉFAITE' : 'VICTOIRE') : `JOUEUR ${b.duel.gagnant + 1} GAGNE`;
    const stats = b.duel ? [[b.duel.bot ? 'Vous' : 'Joueur 1', b.duel.scores[0]], [b.duel.bot ? 'Adversaire' : 'Joueur 2', b.duel.scores[1]], ['Durée', b.duel.duree]] : b.rogue ? [['Dollars', nombre(b.rogue.dollars)], ['Éliminés', nombre(b.tues)], ['Exécutions', b.rogue.executions], ['Durée', b.rogue.duree]]
      : [['Score', nombre(b.score)], [b.vague > 1 ? 'Vagues' : 'Vague', b.vague], ['Éliminés', nombre(b.tues)], ['Meilleur combo', b.combo]];
    finStats.replaceChildren(...stats.map(([t, v]) => el('span', {}, el('b', {}, String(v)), t)));
    finRecord.className = b.nouveau ? 'm-nouveau' : 'm-sous'; finRecord.textContent = b.nouveau ? 'NOUVEAU RECORD !' : `Record ${nombre(records.lire(b.carte))}`;
    if (b.duel) { finRecord.className = 'm-sous'; finRecord.textContent = b.duel.bot ? (b.duel.gagnant ? 'La revanche ?' : 'Bien joué.') : 'La revanche ?'; }
    if (b.rogue) { finRecord.className = 'm-sous'; finRecord.textContent = b.rogue.victoire ? `${b.rogue.quartiers} quartiers traversés.${b.rogue.chien ? ' Le chien reste avec vous.' : ''}${b.rogue.decouverte ? ' Mais personne ne vous attendait ici : il faut bâtir votre refuge.' : ''}` : `Quartier ${b.rogue.quartier} sur ${b.rogue.quartiers} · les dollars${b.rogue.sac ? ` et ${b.rogue.sac} matériau${b.rogue.sac > 1 ? 'x' : ''}` : ''} sont perdus${b.rogue.tombe ? `, sauf ${b.rogue.tombe} $ qui vous attendent là où vous êtes tombé` : ''}.`; }
  }

  // --- écrans ---
  function ouvrir(nom, foyer) {
    if (ecran === 'duel' && nom !== 'duel' && JSON.stringify(prep.look()) !== JSON.stringify(look)) { look = { ...prep.look() }; surLook(look); }   // la tenue du joueur 1 est la sienne partout
    if ((ecran === 'look' || ecran === 'duel') && nom !== ecran) surApercu(null);
    ecran = nom; flecheNeuve = null; manette.oublier();
    racine.hidden = nom === null;
    for (const [k, e] of Object.entries(ecrans)) e.n.hidden = k !== nom;
    if (nom === 'modes') noteModes.textContent = ''; if (nom === 'modes') for (const c of cartes) c.rec.textContent = nombre(records.lire(c.id));
    if (nom === 'title' || nom === 'over') baseB.hidden = finBase.hidden = !(maison && refuge.ouverte());
    if (nom === 'base') maison.ouvrir();
    if (nom === 'look') { essai = look; majLook(); }
    if (nom === 'duel') { prep.ouvrir({ carte, aDeux, look }); surApercu(prep.apercu()); }
    if (nom === 'over') { majFin(); finDuel.hidden = !bilan().duel; garde = GARDE; }
    if (nom === 'commandes') mentionCom.hidden = etat === 'pause';   // en pause, celle du HUD reste visible
    if (nom === 'load') { charge = 0; tard.hidden = true; attente.textContent = partie.suite ? partie.suite.attente : (CARTES.find(c => c.id === partie.carte) || CARTES[0]).attente; }
    const f = nom && nom !== 'load' && (foyer || (nom === 'over' && !finBase.hidden && (bilan().rogue || {}).decouverte ? finBase : null) || (nom === 'base' ? maison.foyer() : nom === 'modes' ? choisi(modes.map(m => m.n)) : ecrans[nom].defaut));
    if (f) f.focus({ preventScroll: true }); else if (racine.contains(document.activeElement)) document.activeElement.blur();
  }
  const base = () => (etat === 'pause' ? 'pause' : 'title');
  // La partie choisie : à deux, une manette suffit (au joueur 2, le premier garde le clavier et la souris) ; deux : une chacun.
  function lancerChoix() {
    if (aDeux && !coop.manettes()) { if (ecran !== 'modes') ouvrir('modes'); noteModes.textContent = 'Pour jouer à deux, branchez une manette et appuyez sur un de ses boutons : elle sera au joueur 2, le joueur 1 garde le clavier et la souris. Avec deux manettes, chacun la sienne.'; return; }
    if (laCarte().mode === 'duel' && ecran !== 'duel') { ouvrir('duel'); return; }   // d'abord la tenue, le viseur, la carte et le nombre d'éliminations
    coop.choisir(aDeux); surChoix({ carte, aDeux }); lancer(carte);
  }
  function lancer(id) { erreurEl.hidden = true; partie.startGame(id).catch(e => { api.avertir(`Impossible de lancer la partie : ${e.message}`); }); }
  function agir(n, clavier) {
    if (garde > 0) return;
    const a = n.dataset.action;
    if (a && !['retour', 'option', 'hasard'].includes(a)) surValider();
    if (ecran === 'base') { const r = maison.agir(n, clavier); if (r === 'partir') { coop.choisir(false); choisirCarte('suburbs'); lancer('suburbs'); } else if (r === 'quitter') ouvrir('title', baseB); return; }
    if (a === 'base') { if (etat !== 'title') partie.toMenu(); ouvrir('base'); return; }
    if (a === 'modes') { foyerAvant = n; ouvrir('modes'); }
    else if (a === 'mode' || a === 'carte') { if (a === 'mode') choisirMode(n.dataset.mode); else choisirCarte(n.dataset.carte); if (clavier) lancerB.focus({ preventScroll: true }); }   // Entrée sur un mode ou une carte : prêt à lancer
    else if (a === 'joueurs') { aDeux = n.dataset.n === '2'; choisirCarte(carte); if (clavier) lancerB.focus({ preventScroll: true }); }
    else if (a === 'lancer') lancerChoix();
    else if (a === 'jouer') lancer(partie.carte);   // rejouer
    else if (a === 'preparer') { const c = partie.carte; partie.toMenu(); choisirCarte(c); ouvrir('duel'); }
    else if (a === 'onglet') { prep.onglet(+n.dataset.n); surApercu(prep.apercu()); surOption(); }
    else if (a === 'look' || a === 'commandes' || a === 'dev') { foyerAvant = n; ouvrir(a); if (a === 'dev') majDev(); }
    else if (a === 'devActif') { dev.changer({ actif: !dev.lire().actif }); majDev(); }
    else if (a === 'devZombies') { const z = dev.lire().zombies + Number(n.dataset.sens) * DEV_PAS; dev.changer({ zombies: Math.max(DEV_MIN, Math.min(DEV_MAX, z)), actif: true }); majDev(); }
    else if (a === 'devPreset') { dev.changer({ zombies: Number(n.dataset.n), actif: true }); majDev(); }
    else if (a === 'devType') {
      const coches = dev.lire().types || DEV_TYPES.map(t => t[0]), t = n.dataset.type;
      const types = coches.includes(t) ? coches.filter(x => x !== t) : DEV_TYPES.map(x => x[0]).filter(x => x === t || coches.includes(x));
      if (types.length) dev.changer({ types, actif: true }); majDev();
    }
    else if (a === 'devArmes') { dev.changer({ armes: !dev.lire().armes }); majDev(); }
    else if (a === 'devTemps') { dev.changer({ temps: !dev.lire().temps }); majDev(); }
    else if (a === 'son') { son.basculer(); majSon(); }
    else if (a === 'points') { points.basculer(); majPoints(); }
    else if (a === 'rechargeAuto') { recharge.basculer(); majRecharge(); }
    else if (a === 'reessayer') surReessayer(partie.carte);
    else if (a === 'reprendre') partie.setPause(false);
    else if (a === 'quitter') partie.toMenu();
    else if (a === 'retour') reculer();
    else if (a === 'hasard' && ecran === 'duel') { prep.hasard(); surApercu(prep.apercu()); surOption(); }
    else if (a === 'valider') { look = essai; surLook(look); ouvrir('title', foyerAvant); }
    else if (a === 'hasard') { essai = Object.fromEntries(LOOK_OPTS.map(([k, , v]) => [k, v[Math.floor(Math.random() * v.length)][0]])); majLook(); surOption(); }
    else if (a === 'option') changerOption(n.parentNode.dataset.cle, Number(n.dataset.sens));
    else if (n.dataset.cle && clavier) changerOption(n.dataset.cle, 1);
  }
  // L'écran d'avant : la préparation du duel revient au choix du mode, les autres au titre ou à la pause.
  function reculer() { surRetour(); if (ecran === 'duel') ouvrir('modes', lancerB); else ouvrir(base(), foyerAvant); }
  // Déplace le foyer d'une rangée à l'autre, ou change la valeur de la rangée.
  function bouger(dir) {
    const avant = document.activeElement; deplacer(dir); if (document.activeElement !== avant) surSurvol();
  }
  function deplacer(dir) {
    if (ecran === 'base') { maison.bouger(dir); return; }
    const { defaut } = ecrans[ecran]; if (!defaut) return;
    const rangs = ecrans[ecran].rangs.map(l => l.filter(x => !x.hidden && !x.parentNode.hidden)).filter(l => l.length);
    let r = -1, c = -1;
    rangs.forEach((l, i) => { const j = l.indexOf(document.activeElement); if (j >= 0) { r = i; c = j; } });
    if (r < 0) { defaut.focus({ preventScroll: true }); return; }
    const n = rangs[r][c], pas = dir === 'droite' || dir === 'bas' ? 1 : -1;
    if (dir === 'haut' || dir === 'bas') {
      const l = rangs[(r + pas + rangs.length) % rangs.length];
      (ecran === 'modes' && l.includes(lancerB) ? lancerB : choisi(l) || l[Math.min(c, l.length - 1)]).focus({ preventScroll: ecran !== 'modes' && ecran !== 'duel' });
    } else if (n.dataset.cle) changerOption(n.dataset.cle, pas);
    else if (n.dataset.action === 'onglet') { prep.autre().focus({ preventScroll: true }); surApercu(prep.apercu()); }
    else if (n.dataset.mode) autreMode(pas);
    else if (n.dataset.carte) { const s = suivant(rangs[r], c, pas); choisirCarte(s.dataset.carte); s.focus({ preventScroll: true }); }
    else rangs[r][(c + pas + rangs[r].length) % rangs[r].length].focus({ preventScroll: true });
  }
  function retour() {
    if (garde > 0) return;
    if (ecran === 'base') { if (!maison.retour()) ouvrir('title', baseB); }
    else if (['look', 'commandes', 'modes', 'duel'].includes(ecran)) reculer();
    else if (ecran === 'pause') partie.setPause(false);
    else if (ecran === 'over') partie.toMenu();
  }
  function valide() {
    if (!ecran || ecran === 'load' && tard.hidden) return;
    if (!racine.contains(document.activeElement)) {   // foyer perdu : rendu au choix par défaut, qui n'est suivi que si c'est un bouton
      const d = ecrans[ecran].defaut; d.focus({ preventScroll: true });
      if (d.dataset.cle) return;
    }
    const n = document.activeElement; if (racine.contains(n) && (n.dataset.action || n.dataset.cle)) agir(n, true);
  }

  // --- souris et clavier ---
  racine.addEventListener('click', e => { const n = e.target.closest('[data-action]'); if (n) agir(n, false); });
  racine.addEventListener('dblclick', e => { if (ecran === 'modes' && e.target.closest('.m-lieu')) lancerChoix(); });   // double-clic sur une carte : on y va
  // le foyer va à l'élément cliqué, et reste où il est après un clic à côté
  racine.addEventListener('mousedown', e => { e.preventDefault(); const n = e.target.closest('.m-option, .m-bouton, .m-carte, .r-piece'); if (n) n.focus({ preventScroll: true }); });
  racine.addEventListener('mousemove', e => {        // seulement si la souris bouge vraiment : un écran qui s'ouvre dessous garde son foyer
    if (!e.movementX && !e.movementY) return;
    const n = e.target.closest('.m-option, .m-bouton, .m-carte'); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); surSurvol(); }
  });
  const DIRS = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' };
  fenetre.addEventListener('mousemove', e => { if (e.movementX || e.movementY) manette.delaisser(); });
  fenetre.addEventListener('mousedown', () => manette.delaisser());
  fenetre.addEventListener('keydown', e => {
    manette.delaisser();
    const dir = DIRS[e.code];
    if (dir || e.code === 'Space' || e.code === 'Enter' || (e.code === 'Tab' && etat === 'play')) e.preventDefault();   // page fixe ; boutons activés ici seulement
    if (ecran) majAide(false);
    if (dir && ecran) { if (!e.repeat) flecheNeuve = e.code; if (flecheNeuve === e.code) bouger(dir); return; }
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (etat === 'play') partie.setPause(true);
      else if (e.code === 'Escape' || ecran === 'pause') retour();
    } else if (e.code === 'Enter' || e.code === 'Space') valide();
    else if (e.code === 'KeyR' && ecran === 'over' && !(garde > 0)) lancer(partie.carte);
  });
  fenetre.addEventListener('keyup', e => { if (e.code === 'Space' && ecran && e.preventDefault) e.preventDefault(); });
  fenetre.addEventListener('gamepadconnected', () => majAide(true));
  fenetre.addEventListener('gamepaddisconnected', () => majAide(false));
  if (autoPause) {
    fenetre.addEventListener('blur', () => partie.setPause(true));
    page.addEventListener('visibilitychange', () => { if (page.hidden) partie.setPause(true); });
    fenetre.addEventListener('gamepaddisconnected', e => { if (manette.sert(e.gamepad && e.gamepad.index)) partie.setPause(true); });
  }

  const api = {
    montrer(e) {
      etat = e; delai = garde = 0; foyerAvant = null;
      if (e === 'over') { delai = DELAI_FIN; ouvrir(null); } else ouvrir(e === 'play' ? null : e);
    },
    tick(dt) {
      if (garde > 0) garde -= dt;
      if (ecran === 'base') maison.tick(dt); else if (ecran === 'duel') prep.tick(dt);
      if (ecran === 'load' && tard.hidden && (charge += dt) >= (opts.tactile ? DELAI_CHARGE_MOBILE : DELAI_CHARGE)) { tard.hidden = false; reessayer.focus({ preventScroll: true }); }
      if (delai > 0 && (delai -= dt) <= 1e-6) { delai = 0; ouvrir('over'); }
      const l = manette.lire(dt);
      for (let i = 0; i < l.length; i++) {
        const a = l[i];
        if (etat === 'play') { if (a === 'start') partie.setPause(true); continue; }
        if (!ecran || ecran === 'load' && tard.hidden) continue;
        majAide(true);
        if (a === 'ok') valide();
        else if (a === 'retour') retour();
        else if (a === 'start') { if (ecran === 'pause') partie.setPause(false); else if (garde > 0) continue; else if (ecran === 'over') lancer(partie.carte); else if (ecran === 'title' || ecran === 'modes' || ecran === 'duel') lancerChoix(); }
        else if (a === 'lb' || a === 'rb') { if (ecran === 'modes') autreMode(a === 'lb' ? -1 : 1); else if (ecran === 'duel') { prep.autre(); surApercu(prep.apercu()); surOption(); } }
        else bouger(a);
      }
    },
    ecran: () => ecran,
    carte: () => carte,
    allerBase() { if (maison && etat === 'title') ouvrir('base'); },
    panneauLook: () => (ecran === 'duel' ? prep.n : ecranLook).firstElementChild.getBoundingClientRect(),
    avertir(t) { erreurEl.textContent = t; erreurEl.hidden = false; },
    majSon,
  };
  choisirCarte(carte); majSon(); majPoints(); majRecharge(); majAide(false); ouvrir('title');
  return api;
}
