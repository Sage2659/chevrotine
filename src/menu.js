// États du jeu et menus (DOM) : titre, personnalisation, commandes, chargement, pause, fin de partie. Ne touche ni au rendu ni à la simulation.
//   createPartie({ demarrer(id) → Promise, abandonner(), surEtat(etat, avant) }) : machine d'états
//     etat : 'title' | 'load' (carte en préparation) | 'play' | 'pause' | 'over' ; startGame(id), setPause(oui), finir(), toMenu().
//   createManetteMenu(api) → { lire(dt) → actions, oublier(), sert(index), delaisser() } : appuis de la manette, une seule fois par appui ;
//     sert : cette manette est le dernier appareil utilisé (delaisser : le clavier ou la souris a repris la main).
//   createMenu(racine, opts) → { montrer(etat), tick(dt), ecran(), carte(), avertir(texte), majSon(), panneauLook() → place du panneau de personnalisation } ; tick : une fois par image, dans tous les états.
//     opts : partie, records (records.js), look, surApercu(look | null), surLook(look), surOption() (un choix vient de changer), surReessayer(id), bilan() → statistiques de fin,
//     tactile (téléphone : commandes au doigt, grands boutons), son { lire() → muet, basculer() }, carte, manette, fenetre et page (cibles des événements), autoPause (false : mesures).
import { LOOK_OPTS, LOOK_DEFAUT, TENUES } from './render/look.js';
import { ATTRIBUTION } from './render/hud.js';

export function createPartie({ demarrer, abandonner = () => {}, surEtat = () => {} }) {
  let etat = 'title', carte = null, pauseDue = false;
  const passer = e => { const avant = etat; etat = e; surEtat(e, avant); };
  return {
    get etat() { return etat; },
    get carte() { return carte; },
    // Renvoie vrai quand la partie est lancée, faux si une autre se prépare déjà. Un échec ramène au titre et rejette.
    async startGame(id) {
      if (etat === 'load') return false;
      carte = id; pauseDue = false; passer('load');
      try { await demarrer(id); } catch (e) { passer('title'); throw e; }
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
  function trouver() {
    try { for (const g of api.getGamepads() || []) if (g && g.connected !== false) return g; } catch { /* pas de manette */ }
    return null;
  }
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
      const g = trouver();
      if (!g) { vue = false; direction = null; return actions; }
      for (const i in BOUTONS) { const p = enfonce(g, i); if (p && !tenus[i] && vue) actions.push(BOUTONS[i]); tenus[i] = p; }
      const d = sens(g);
      if (g.axes && g.axes.some(v => Math.abs(v) >= .2) || g.buttons && g.buttons.some(b => b.pressed || b.value > .5)) active = g.index ?? 0;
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
const CARTES = [
  { id: 'city', nom: 'BRESSUIRE', detail: 'Centre-ville · départ 28 rue Duguesclin', attente: 'Construction des rues de Bressuire…' },
  { id: 'arena', nom: 'ARÈNE', detail: 'Bunker fermé, 4 portes', attente: 'Ouverture de l’arène…' },
];
const COMMANDES = [
  ['Clavier et souris', [[['ZQSD', 'WASD', '↑↓←→'], 'Se déplacer'], [['Souris'], 'Viser · clic gauche : tirer, frapper'], [['1', '…', '7', 'Molette', 'E'], 'Changer d’arme'], [['R'], 'Recharger'], [['G'], 'Lancer une grenade'], [['L'], 'Visée laser (dès la vague 3)'], [['Échap', 'P'], 'Pause'], [['M'], 'Couper le son']]],
  ['Manette', [[['Stick G', 'Croix'], 'Se déplacer'], [['Stick D'], 'Viser'], [['RT', 'LT'], 'Tirer, frapper'], [['RB', 'Y'], 'Changer d’arme'], [['LB'], 'Lancer une grenade'], [['X'], 'Recharger'], [['Clic stick D'], 'Visée laser'], [['Start'], 'Pause']]],
];
const COMMANDES_TACTILES = ['Écran tactile', [[['Pouce gauche'], 'Se déplacer'], [['Pouce droit'], 'Glisser : viser et tirer'], [['Appui à droite'], 'Tirer sur l’ennemi le plus proche'], [['Barre du bas'], 'Changer d’arme'], [['GREN.'], 'Lancer une grenade vers la visée'], [['↻'], 'Recharger le double canon'], [['LASER'], 'Visée laser (dès la vague 3)'], [['❚❚'], 'Pause']]];
// En dessous de ce rapport largeur / hauteur, le personnage passe au-dessus du menu de personnalisation (studio.js : cadreLook).
export const EMPILE = 4 / 3;
const STYLE = `
  #menu, .menu { position: fixed; inset: 0; z-index: 3; font: 600 clamp(13px, min(1.95vh, 1.5vw), 26px)/1.35 "Segoe UI",system-ui,sans-serif; color: #e9ecf2; user-select: none; }
  .menu[hidden], .menu [hidden] { display: none !important; }
  .menu section { position: absolute; inset: 0; box-sizing: border-box; display: flex; }
  .menu button { font: inherit; }
  .menu p { margin: 0; }
  .m-titre { flex-direction: row; align-items: center; justify-content: space-between; gap: 3em; padding: 1.6em 4em 2.6em; background: linear-gradient(90deg, rgba(10,11,14,.93) 0%, rgba(10,11,14,.8) 42%, rgba(10,11,14,.32) 72%, rgba(10,11,14,.5) 100%); }
  .m-gauche { width: 36em; max-width: 100%; flex: none; }
  .m-logo { margin: 0 0 .22em; font-size: 5.1em; line-height: .88; font-weight: 900; letter-spacing: .03em; color: #ffb347; text-shadow: .05em .05em 0 #7a3b00; }
  .m-sous { color: #b4bac6; }
  .m-cartes { display: grid; grid-template-columns: 1fr 1fr; gap: .8em; margin: 1.5em 0 1em; }
  .m-carte { text-align: left; padding: .8em 1em; border: 2px solid transparent; border-radius: .6em; background: rgba(12,13,16,.78); color: #b9bfcc; cursor: pointer; }
  .m-carte b { display: block; font-size: 1.45em; line-height: 1.2; font-weight: 800; color: #e9ecf2; letter-spacing: .03em; }
  .m-carte small { display: block; font-size: .88em; }
  .m-carte .m-record { margin-top: .45em; color: #9aa0ad; } .m-record em { font-style: normal; font-weight: 800; color: #7fd17f; }
  .m-carte[aria-checked=true] { border-color: #ff9f2e; background: rgba(92,58,20,.88); } .m-carte[aria-checked=true] b { color: #ffb347; }
  .m-bouton { padding: .62em 1.1em; border: 0; border-radius: .5em; background: #3a3e48; color: #f1f3f7; font-weight: 800 !important; letter-spacing: .04em; box-shadow: 0 .2em 0 #22252b; cursor: pointer; white-space: nowrap; }
  .m-bouton:hover { background: #4a4f5b; } .m-bouton:active { transform: translateY(.1em); box-shadow: 0 .1em 0 #22252b; }
  .m-bouton.fort { background: #ff9f2e; color: #1a1000; box-shadow: 0 .2em 0 #a35a00; } .m-bouton.fort:hover { background: #ffb34f; }
  .m-jouer { display: block; width: 100%; font-size: 1.5em !important; }
  .m-rangee { display: flex; gap: .8em; margin-top: 1em; } .m-rangee > * { flex: 1 1 0; }
  .menu :focus { outline: 3px solid #fff; outline-offset: 3px; }
  .m-panneau { box-sizing: border-box; background: rgba(12,13,16,.86); border-radius: .8em; padding: 1.4em 1.7em; }
  .m-centre { align-items: center; justify-content: center; background: rgba(10,10,14,.62); }
  .m-centre h2 { margin: 0 0 .1em; font-size: 2.6em; line-height: 1.1; font-weight: 900; letter-spacing: .04em; color: #ffb347; }
  .m-colonne { display: flex; flex-direction: column; gap: .85em; margin-top: 1.3em; }
  .m-commandes h3 { margin: 1em 0 .5em; font-size: 1em; font-weight: 800; color: #ffb347; } .m-commandes h3:first-child { margin-top: 0; }
  .m-commandes dl { display: grid; grid-template-columns: 11.2em auto; gap: .42em 1.1em; margin: 0; align-items: baseline; }
  .m-commandes dt { white-space: nowrap; } .m-commandes dd { margin: 0; color: #c9ced8; font-weight: 500; }
  .menu kbd { display: inline-block; margin-right: .3em; padding: 0 .5em; border: 1px solid #555b68; border-bottom-width: 3px; border-radius: .35em; background: #2c2f37; font: inherit; font-size: .86em; color: #fff; } .menu kbd.nu { border: 0; background: none; padding: 0; }
  .m-pied { position: absolute; left: 4em; right: 1em; bottom: .75em; display: flex; justify-content: space-between; gap: 2em; font-size: .88em; color: #aab0bd; text-shadow: 0 0 3px #000, 0 1px 2px #000; }
  .m-look { justify-content: flex-end; align-items: center; padding: 1em 4em 2.6em 0; }
  .m-look .m-panneau { width: 29em; } .m-look h2, .m-seul h2 { margin: 0 0 .5em; font-size: 1.9em; line-height: 1.1; font-weight: 900; color: #ffb347; letter-spacing: .03em; }
  .m-option { display: grid; grid-template-columns: 5em 2.4em 1fr 2.4em; align-items: center; gap: .4em; margin: .55em -.6em; padding: .35em .6em; border-radius: .5em; background: rgba(255,255,255,.05); }
  .m-option:focus { background: rgba(255,159,46,.2); outline-offset: 0; } .m-option > span { color: #b4bac6; }
  .m-option b { text-align: center; font-weight: 800; } .m-option i { display: inline-block; width: 1em; height: 1em; margin-right: .5em; border-radius: .2em; vertical-align: -.15em; box-shadow: 0 0 0 1px rgba(255,255,255,.35); }
  .m-option button { padding: .3em 0; border: 0; border-radius: .4em; background: #3a3e48; color: #fff; cursor: pointer; } .m-option button:hover { background: #ff9f2e; color: #1a1000; }
  .m-note { min-height: 1.4em; color: #ffd27a; font-weight: 500; }
  .m-fin { text-align: center; width: 36em; } .m-fin h2 { color: #ff6b5b; }
  .m-stats { display: grid; grid-template-columns: repeat(4, auto); gap: .8em 1.6em; justify-content: center; margin: 1.2em 0 .9em; } .m-stats span { color: #aab0bd; font-size: .92em; } .m-stats b { display: block; font-size: 1.9em; line-height: 1.15; font-weight: 800; color: #fff; } .m-stats > :first-child b { color: #ffb347; }
  .m-nouveau { display: inline-block; padding: .15em .9em; border-radius: .4em; background: #2f7a38; color: #fff; font-weight: 800; letter-spacing: .04em; }
  .m-charge { align-items: center; justify-content: center; flex-direction: column; gap: 1.1em; background: #14161a; font-size: 1.25em; }
  .m-tard { text-align: center; } .m-tard .m-bouton { margin-top: .9em; }
  .m-barre { width: 16em; height: .5em; border-radius: .3em; overflow: hidden; background: #2a2c33; } .m-barre i { display: block; width: 35%; height: 100%; background: #ff9f2e; animation: m-va 1.1s ease-in-out infinite alternate; }
  @keyframes m-va { from { transform: translateX(0); } to { transform: translateX(186%); } }
  .m-erreur { margin-top: .9em; color: #ff8f82; }
  @media (max-aspect-ratio: 4/3) { .m-look { justify-content: center; align-items: flex-end; padding: 1em 1em 2.6em; } .m-look .m-panneau { padding: 1em 1.4em; } .m-look .m-option { margin: .35em -.6em; padding: .25em .6em; } }
  @media (max-width: 1150px), (max-aspect-ratio: 3/2) { .m-titre > .m-commandes { display: none; } }
  .doigt { font-size: 13px; touch-action: manipulation; } .doigt section { overflow-y: auto; } .doigt .m-titre { padding: 12px 16px 30px; background: rgba(10,11,14,.72); justify-content: center; } .doigt .m-titre > .m-commandes { display: none; }
  .doigt .m-gauche, .doigt .m-panneau { margin: auto; max-width: 100%; } .doigt .m-logo { font-size: clamp(34px, 11vw, 56px); } .doigt .m-cartes { margin: .9em 0 .8em; } .doigt .m-bouton { min-height: 44px; } .doigt .m-rangee > * { padding-left: .4em; padding-right: .4em; }
  .doigt .m-pied { left: 12px; right: 8px; bottom: 4px; font-size: 10px; position: fixed; } .doigt .m-centre, .doigt .m-look { padding: 10px 12px 26px; } .doigt .m-panneau { padding: 1em 1.2em; } .doigt .m-commandes dl { grid-template-columns: 9.5em auto; }
  .doigt .m-colonne { gap: .6em; margin-top: .9em; } .doigt .m-centre h2 { font-size: 1.9em; } .doigt .m-stats { gap: .5em 1.2em; margin: .7em 0; } .doigt .m-option { margin: .3em -.6em; padding: .15em .6em; grid-template-columns: 5em 44px 1fr 44px; } .doigt .m-option button { min-height: 38px; } .doigt .m-look h2 { font-size: 1.4em; margin-bottom: .2em; } .doigt .m-look .m-panneau { margin: auto 0; width: 25em; }
  @media (max-aspect-ratio: 4/3) { .doigt .m-look .m-panneau { margin: auto auto 0; } }
`;
const nombre = v => Math.round(v).toLocaleString('fr-FR');

export function createMenu(racine, opts) {
  const { partie, records, surApercu = () => {}, surLook = () => {}, surOption = () => {}, surReessayer = () => {}, bilan = () => ({}), son = { lire: () => false, basculer() {} }, autoPause = true } = opts;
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
    const d = el('div.m-panneau.m-commandes');
    for (const [titre, lignes] of opts.tactile ? [COMMANDES_TACTILES] : COMMANDES) {
      const l = el('dl'); d.append(el('h3', {}, titre), l);
      for (const [touches, effet] of lignes) l.append(el('dt', {}, ...touches.map(t => el(t === '…' ? 'kbd.nu' : 'kbd', {}, t))), el('dd', {}, effet));
    }
    return d;
  };
  const aides = [];                                 // pieds de page : dépendent du dernier appareil utilisé
  const aide = () => { const n = el('span'); aides.push(n); return n; };

  // --- écrans : rangées d'éléments à parcourir ---
  const cartes = CARTES.map(c => {
    const rec = el('em'), n = el('button.m-carte', { action: 'carte', carte: c.id }, el('b', {}, c.nom), el('small', {}, c.detail), el('small.m-record', {}, 'Record ', rec));
    n.setAttribute('role', 'radio');
    return { ...c, n, rec };
  });
  const groupe = el('div.m-cartes', {}, ...cartes.map(c => c.n)); groupe.setAttribute('role', 'radiogroup'); groupe.setAttribute('aria-label', 'Carte');
  const sons = [bouton('son', ''), bouton('son', '')], erreurEl = el('p.m-erreur'); erreurEl.hidden = true; erreurEl.setAttribute('role', 'alert');
  const jouer = bouton('jouer', 'JOUER', '.fort.m-jouer'), secondaires = [bouton('look', 'PERSONNAGE'), bouton('commandes', 'COMMANDES'), sons[0]];
  const logo = el('h1.m-logo', {}, 'CHEVROTINE');
  const titre = el('section.m-titre', { ecran: 'title' },
    el('div.m-gauche', {}, logo, el('p.m-sous', {}, 'Survie zombie · 7 armes · tenez le plus de vagues possible'), groupe, jouer, el('div.m-rangee', {}, ...secondaires), erreurEl),
    commandes(), el('div.m-pied', {}, aide(), el('span', {}, ATTRIBUTION)));

  const options = LOOK_OPTS.map(([cle, nom, valeurs]) => {
    const b = el('b'), pastille = valeurs[0][0].startsWith('#') ? el('i') : null, texte = document.createTextNode('');
    const fleche = (sens, signe, quoi) => { const f = el('button', { action: 'option', sens }, signe); f.tabIndex = -1; f.setAttribute('aria-label', `${nom} ${quoi}`); return f; };
    if (pastille) b.append(pastille); b.append(texte);
    const n = el('div.m-option', { cle }, el('span', {}, nom), fleche(-1, '◀', 'précédente'), b, fleche(1, '▶', 'suivante')); n.tabIndex = 0;
    return { cle, valeurs, n, pastille, texte };
  });
  const note = el('p.m-note'), valider = bouton('valider', 'VALIDER', '.fort'), hasard = bouton('hasard', 'AU HASARD'), annuler = bouton('retour', 'ANNULER');
  const ecranLook = el('section.m-look', { ecran: 'look' }, el('div.m-panneau', {}, el('h2', {}, 'PERSONNAGE'), ...options.map(o => o.n), note, el('div.m-rangee', {}, valider, hasard, annuler)), el('div.m-pied', {}, aide()));
  const retourCom = bouton('retour', 'RETOUR', '.fort'), panneauCom = commandes(); panneauCom.prepend(el('h2', {}, 'COMMANDES')); panneauCom.append(el('div.m-colonne', {}, retourCom)); panneauCom.classList.add('m-seul');
  const mentionCom = el('span', {}, ATTRIBUTION), ecranCom = el('section.m-centre', { ecran: 'commandes' }, panneauCom, el('div.m-pied', {}, aide(), mentionCom));
  const pause = [bouton('reprendre', 'REPRENDRE', '.fort'), bouton('commandes', 'COMMANDES'), sons[1], bouton('quitter', 'QUITTER LA PARTIE')];
  const ecranPause = el('section.m-centre', { ecran: 'pause' }, el('div.m-panneau', {}, el('h2', {}, 'PAUSE'), el('p.m-sous', {}, 'La partie est figée. Quitter la partie perd le score en cours.'), el('div.m-colonne', {}, ...pause)));
  const finLieu = el('p.m-sous'), finStats = el('div.m-stats'), finRecord = el('p'), fin = [bouton('jouer', 'REJOUER', '.fort'), bouton('quitter', 'MENU')];
  const ecranFin = el('section.m-centre', { ecran: 'over' }, el('div.m-panneau.m-fin', {}, el('h2', {}, 'VOUS ÊTES TOMBÉ'), finLieu, finStats, finRecord, el('div.m-rangee', {}, ...fin)));
  const attente = el('p'), reessayer = bouton('reessayer', 'RÉESSAYER', '.fort'), tard = el('div.m-tard', {}, el('p', {}, 'Le chargement est plus long que prévu.'), reessayer);
  const ecranCharge = el('section.m-charge', { ecran: 'load' }, attente, el('div.m-barre', {}, el('i')), tard); ecranCharge.setAttribute('role', 'status');
  const ecrans = {
    title: { n: titre, rangs: [cartes.map(c => c.n), [jouer], secondaires], defaut: jouer }, look: { n: ecranLook, rangs: [...options.map(o => [o.n]), [valider, hasard, annuler]], defaut: options[0].n },
    commandes: { n: ecranCom, rangs: [[retourCom]], defaut: retourCom }, pause: { n: ecranPause, rangs: pause.map(b => [b]), defaut: pause[0] },
    over: { n: ecranFin, rangs: [fin], defaut: fin[0] }, load: { n: ecranCharge, rangs: [[reessayer]], defaut: reessayer },
  };
  for (const e of Object.values(ecrans)) racine.append(e.n);

  let ecran, etat = 'title', carte = CARTES.some(c => c.id === opts.carte) ? opts.carte : 'city', delai = 0, garde = 0, charge = 0, flecheNeuve = null;
  let look = { ...LOOK_DEFAUT, ...opts.look }, essai = look, foyerAvant = null;

  // --- contenu ---
  function choisirCarte(id) {
    carte = id;
    for (const c of cartes) { c.n.setAttribute('aria-checked', String(c.id === id)); c.n.tabIndex = c.id === id ? 0 : -1; }
  }
  const autreCarte = () => choisirCarte(carte === 'city' ? 'arena' : 'city');
  const majSon = () => { for (const b of sons) b.textContent = son.lire() ? 'SON : COUPÉ' : 'SON : ACTIVÉ'; };
  function majAide(avecManette) {
    if (opts.tactile && !avecManette) { for (const n of aides) if (n.textContent) n.textContent = ''; return; }
    const t = avecManette ? 'Croix ou stick : choisir · A : valider · B : retour' : 'Flèches : choisir · Entrée : valider · Échap : retour';
    aides.forEach((n, i) => { const x = avecManette && i === 0 ? t + ' · LB, RB : carte' : t; if (n.textContent !== x) n.textContent = x; });   // 0 : titre
  }
  function majLook() {
    for (const o of options) { const v = o.valeurs.find(x => x[0] === essai[o.cle]); o.texte.data = v[1]; if (o.pastille) o.pastille.style.background = v[0]; }
    const t = TENUES[essai.outfit];
    note.textContent = t.masque ? 'Le masque cache la barbe et les cheveux courts.' : t.couvre ? 'Le casque cache la coupe, sauf les cheveux longs.' : '';
    surApercu(essai);
  }
  function changerOption(cle, sens) {
    const v = LOOK_OPTS.find(o => o[0] === cle)[2], i = v.findIndex(x => x[0] === essai[cle]);
    essai = { ...essai, [cle]: v[(i + sens + v.length) % v.length][0] }; majLook(); surOption();
  }
  function majFin() {
    const b = bilan();
    finLieu.textContent = `${b.nomCarte || ''}${b.rue ? ` · ${b.rue}` : ''}`;
    finStats.replaceChildren(...[['Score', nombre(b.score)], [b.vague > 1 ? 'Vagues' : 'Vague', b.vague], ['Éliminés', nombre(b.tues)], ['Meilleur combo', b.combo]].map(([t, v]) => el('span', {}, el('b', {}, String(v)), t)));
    finRecord.className = b.nouveau ? 'm-nouveau' : 'm-sous'; finRecord.textContent = b.nouveau ? 'NOUVEAU RECORD !' : `Record ${nombre(records.lire(b.carte))}`;
  }

  // --- écrans ---
  function ouvrir(nom, foyer) {
    if (ecran === 'look' && nom !== 'look') surApercu(null);
    ecran = nom; flecheNeuve = null; manette.oublier();
    racine.hidden = nom === null;
    for (const [k, e] of Object.entries(ecrans)) e.n.hidden = k !== nom;
    if (nom === 'title') for (const c of cartes) c.rec.textContent = nombre(records.lire(c.id));
    if (nom === 'look') { essai = look; majLook(); }
    if (nom === 'over') { majFin(); garde = GARDE; }
    if (nom === 'commandes') mentionCom.hidden = etat === 'pause';   // en pause, celle du HUD reste visible
    if (nom === 'load') { charge = 0; tard.hidden = true; attente.textContent = (CARTES.find(c => c.id === partie.carte) || CARTES[0]).attente; }
    const f = nom && nom !== 'load' && (foyer || ecrans[nom].defaut);
    if (f) f.focus({ preventScroll: true }); else if (racine.contains(document.activeElement)) document.activeElement.blur();
  }
  const base = () => (etat === 'pause' ? 'pause' : 'title');
  function lancer(id) { erreurEl.hidden = true; partie.startGame(id).catch(e => { api.avertir(`Impossible de lancer la partie : ${e.message}`); }); }
  function agir(n, clavier) {
    if (garde > 0) return;
    const a = n.dataset.action;
    if (a === 'carte') { choisirCarte(n.dataset.carte); if (clavier) lancer(carte); }
    else if (a === 'jouer') lancer(ecran === 'over' ? partie.carte : carte);
    else if (a === 'look' || a === 'commandes') { foyerAvant = n; ouvrir(a); }
    else if (a === 'son') { son.basculer(); majSon(); }
    else if (a === 'reessayer') surReessayer(partie.carte);
    else if (a === 'reprendre') partie.setPause(false);
    else if (a === 'quitter') partie.toMenu();
    else if (a === 'retour') ouvrir(base(), foyerAvant);
    else if (a === 'valider') { look = essai; surLook(look); ouvrir('title', foyerAvant); }
    else if (a === 'hasard') { essai = Object.fromEntries(LOOK_OPTS.map(([k, , v]) => [k, v[Math.floor(Math.random() * v.length)][0]])); majLook(); surOption(); }
    else if (a === 'option') changerOption(n.parentNode.dataset.cle, Number(n.dataset.sens));
    else if (n.dataset.cle && clavier) changerOption(n.dataset.cle, 1);
  }
  // Déplace le foyer d'une rangée à l'autre, ou change la valeur de la rangée.
  function bouger(dir) {
    const { rangs, defaut } = ecrans[ecran]; if (!defaut) return;
    let r = -1, c = -1;
    rangs.forEach((l, i) => { const j = l.indexOf(document.activeElement); if (j >= 0) { r = i; c = j; } });
    if (r < 0) { defaut.focus({ preventScroll: true }); return; }
    const n = rangs[r][c], pas = dir === 'droite' || dir === 'bas' ? 1 : -1;
    if (dir === 'haut' || dir === 'bas') {
      const l = rangs[(r + pas + rangs.length) % rangs.length];
      (l.find(x => x.dataset.carte === carte) || l[Math.min(c, l.length - 1)]).focus({ preventScroll: true });
    } else if (n.dataset.cle) changerOption(n.dataset.cle, pas);
    else if (ecran === 'title' && r < 2) { autreCarte(); if (r === 0) cartes.find(x => x.id === carte).n.focus({ preventScroll: true }); }
    else rangs[r][(c + pas + rangs[r].length) % rangs[r].length].focus({ preventScroll: true });
  }
  function retour() {
    if (garde > 0) return;
    if (ecran === 'look' || ecran === 'commandes') ouvrir(base(), foyerAvant);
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
  // le foyer va à l'élément cliqué, et reste où il est après un clic à côté
  racine.addEventListener('mousedown', e => { e.preventDefault(); const n = e.target.closest('.m-option, .m-bouton, .m-carte'); if (n) n.focus({ preventScroll: true }); });
  racine.addEventListener('mousemove', e => {        // seulement si la souris bouge vraiment : un écran qui s'ouvre dessous garde son foyer
    if (!e.movementX && !e.movementY) return;
    const n = e.target.closest('.m-option, .m-bouton, .m-carte'); if (n && n !== document.activeElement) n.focus({ preventScroll: true });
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
        else if (a === 'start') { if (ecran === 'pause') partie.setPause(false); else if (garde <= 0 && (ecran === 'title' || ecran === 'over')) lancer(ecran === 'over' ? partie.carte : carte); }
        else if (a === 'lb' || a === 'rb') { if (ecran === 'title') autreCarte(); }
        else bouger(a);
      }
    },
    ecran: () => ecran,
    carte: () => carte,
    panneauLook: () => ecranLook.firstElementChild.getBoundingClientRect(),
    avertir(t) { erreurEl.textContent = t; erreurEl.hidden = false; },
    majSon,
  };
  choisirCarte(carte); majSon(); majAide(false); ouvrir('title');
  return api;
}
