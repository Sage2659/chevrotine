// Sons fabriqués par WebAudio (ancien:844-898) : bruit filtré et oscillateurs. Les armes ont en plus des enregistrements
// (assets/sons/, ENREGISTREMENTS ; origine : assets/CREDITS.md), chargés à init() ; tant qu'ils ne sont pas prêts, ou s'ils sont
// illisibles, le son fabriqué les remplace.
//   init()          à appeler sur un geste de l'utilisateur (règle des navigateurs) ; répétable ;
//   handle(events, echelle, state)  (state : pour les sons du roguelite, facultatif) joue les sons des événements de l'image, à lire AVANT que state.events soit vidé ;
//   play(nom, echelle)  echelle : state.echelleTemps, 1 par défaut. Au ralenti, les sons qui commencent sont plus graves et plus
//                   longs, y compris ceux de la mort qui le lance ; un son déjà lancé finit tel quel (.7 s au plus) ;
//   ambiance(state)  à chaque image de jeu : fond de la carte, pas, râles, coeur, feu, sons tenus du roguelite ; taire() : coupe les sons tenus (pause, fin) ;
//   muted (lecture / écriture), reset() : nouvelle partie.
// Sans AudioContext, ou s'il est bloqué, tout est muet et rien ne lève d'erreur.
import { LENT } from './sim/ralenti.js';
import { WEAPONS } from './sim/config.js';
import { calerSon } from './titre.js';
import { SONS_SUBURBS, TENUS, sonsBrefs, sonsTenus, boucler } from './sonsSuburbs.js';
import { FX, FX_TENUS, SECOURS, paquetDe, lirePaquet, sonsAction, ambiances, createSonsVivants } from './sonsFx.js';

// Enregistrements : [fichiers, niveau (énergie visée au début), durée gardée (s, fondu sur la fin), hauteur (1 par défaut)]. Plusieurs fichiers : un au hasard
// à chaque fois, jamais deux fois le même d'affilée. Chacun est joué un peu plus haut ou plus bas (VARIATION) pour éviter la répétition.
export const ENREGISTREMENTS = {
  // banque de sons du joueur et CC0 (voir CREDITS.md) : ce qui n'a pas encore de son choisi dans FX (sonsFx.js) ; sans recette : muets tant que le fichier manque
  refermer: [['armes/banque-refermer.wav'], .12, .6],
  debris: [['jeu/debris.wav'], .08, 1.6], feu: [['jeu/feu.wav'], .06, 1.5],
  lancer: [['jeu/grenade-lancer.wav'], .15, .8], ralenti: [['jeu/ralenti.wav'], .18, 1.4],
  ...FX,
};
const SANTE_BASSE = 35;                             // PV : le coeur bat en dessous
const VARIATION = .04;                              // ± hauteur
const GAIN_FICHIERS = 2.5;                          // les niveaux ci-dessus sont ceux de la page d'écoute (sortie .8 ; ici VOLUME .32)
const DOSSIER = new URL('../assets/sons/', import.meta.url).href;

const ECART = 45;                                   // ms entre deux sons identiques
// Événement → son. `shot` et `swing` : celui de l'arme, chacune le sien ; `hit` : selon la cause ; `death` : « splat » si le corps
// éclate ou perd la tête (ancien:1519, 1533).
const SONS = {
  spit: 'spit', explosion: 'boom', waveEnd: 'finVague', pickup: 'pickup', unlock: 'unlock', wave: 'wave', empty: 'empty', carFuse: 'meche', laserNiveau: 'laser',
  grenadeThrow: 'lancer', grenadeSol: 'tombe', grenadeVide: 'empty', chienMord: 'mordChien', chienMange: 'devore',
};
const RECHARGE = { charge: 'cartouches', cartouche: 'cartouches', ferme: 'refermer' };   // étapes de `recharge`, puis celles qui ont leur propre son selon l'arme
const PISTOLET = { debut: 'chargeurSorti', charge: 'rechargement', ferme: 'culasse' };
const RECHARGE_DE = { pistol: PISTOLET, dual: PISTOLET, shotgun: { ferme: 'culasse' }, autoshotgun: { ferme: 'culasse' }, double: { debut: 'doubleOuvrir', ferme: 'doubleFermer' },
  m1911: PISTOLET, deagle: PISTOLET, spas: { ferme: 'culasse' }, verrou: PISTOLET, sniper: PISTOLET };
// Mode duel (sim/duel.js) : le couteau lancé, le décompte ; les armes du mur prennent le son d'une autre (config.js : son).
const SONS_DUEL = { jet: 'lancerArme', jetMur: 'armeMetal', jetSol: 'douille', jetTouche: 'armePlantee', lameReprise: 'arme', duelCompte: 'option', duelDepart: 'unlock', contre: 'armeMetal', bris: 'casse' };
const IMPACT_DE = { couteau: 'tranche', katana: 'tranche', pied: 'contondant', barre: 'contondant', hache: 'contondant' };   // coup porté : selon l'arme
const MORCEAUX_S = .55;                             // s : les morceaux retombent
const CHUTE_S = .4;                                 // s : un corps touche le sol après la mort
const TOUS = { ...ENREGISTREMENTS, ...SONS_SUBURBS }, BOUCLES = { ...TENUS, ...FX_TENUS };
const ECARTS = { cri: 300, douleur: 450, morsure: 500, kill: 120, coureur: 900, rampant: 900, pasGeant: 200, hurt: 450, morceauxSol: 160, mordChien: 500, survol: 60, membre: 140, jetSang: 160, corps: 130, impactBeton: 90, impactBois: 90, devore: 1900, os: 120, douilleRouge: 110, rale: 900, tirVoiture: 120, alerte: 700, intrigue: 900, lampe: 100, douille: 110, vitre: 120, debris: 300, coeur: 1150, feu: 1400 };   // coeur et feu : joués à chaque image, un par cycle                    // ms : en rafale, pas un tintement par douille
const IMPACTS = { melee: 'choc', blade: 'tranche' };

export function createAudio(opts = {}) {
  const Contexte = opts.Contexte !== undefined ? opts.Contexte : globalThis.AudioContext || globalThis.webkitAudioContext;
  const horloge = opts.horloge || (() => performance.now()), VOLUME = .32;
  let ctx = null, sortie = null, bruitBuf = null, muet = false, echec = false, ton = 1;   // ton : hauteur du son en cours, 1 en temps normal
  const derniers = new Map(), enregistres = {}, dernierFichier = {}, boucles = {}, tenus = new Map(), paquets = new Map(), demandes = new Set(), vivants = createSonsVivants();
  let differes = [], dernierT = null;             // differes : [{ dans (s), nom, v }]   // tenus : nom → { s, g, t }
  let suburbsCharges = false;
  // Chargés une fois, en arrière-plan ; un contexte sans décodage (tests) n'en charge aucun.
  const lisible = () => opts.fichiers !== false && typeof ctx.decodeAudioData === 'function' && typeof fetch === 'function';
  const telecharger = f => fetch((opts.sons || DOSSIER) + f).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
  // Un paquet n'est utilisable qu'entier : « combat » passe seul d'abord, « base » attend qu'il soit là (ou qu'il ait échoué).
  function paquet(n) {
    if (!paquets.has(n)) paquets.set(n, (n === 'base' ? paquet('combat').catch(() => {}) : Promise.resolve()).then(() => telecharger(`fx/${n}.mp3`)).then(lirePaquet));
    return paquets.get(n);
  }
  // Un fichier seul, ou un morceau de paquet (« fx/… »), lu une seule fois.
  function octets(f) {
    if (!f.startsWith('fx/')) return telecharger(f);
    const n = paquetDe(f);
    return paquet(n).then(p => { const o = p[f.slice(3)]; if (!o) throw new Error('absent du paquet ' + n); return o.slice(0); });   // une copie : le décodage vide la sienne
  }
  // Sons brefs : une seule voie, deux fois moins de mémoire.
  function mono(a) {
    if (a.numberOfChannels < 2) return a;
    const b = ctx.createBuffer(1, a.length, a.sampleRate), o = b.getChannelData(0), g = a.getChannelData(0), d = a.getChannelData(1);
    for (let i = 0; i < o.length; i++) o[i] = (g[i] + d[i]) / 2;
    return b;
  }
  function chargerFichiers(table = ENREGISTREMENTS) {
    if (!lisible()) return;
    const caches = new Map();
    for (const [nom, [fichiers, niveau, , , seuil]] of Object.entries(table)) {
      Promise.all(fichiers.map(f => {
        if (!caches.has(f)) caches.set(f, octets(f).then(b => ctx.decodeAudioData(b)).then(mono));
        return caches.get(f).then(tampon => ({ tampon, ...calerSon(tampon, niveau, seuil || (f.startsWith('fx/') ? .12 : .06)) }));
      })).then(l => { enregistres[nom] = l.filter(p => p.volume > 0); }).catch(e => console.warn('Son enregistré illisible :', nom, e.message));
    }
  }
  // Sons du roguelite : seulement à la première partie de ce mode.
  function chargerSuburbs() {
    if (suburbsCharges || !ctx) return;
    suburbsCharges = true; if (!lisible()) return;
    chargerFichiers(SONS_SUBURBS); for (const nom of Object.keys(TENUS)) chargerTenu(nom);
  }
  // Un son tenu, au premier besoin (le fond d'une carte n'est chargé que si l'on y joue).
  function chargerTenu(nom) {
    if (demandes.has(nom) || !lisible()) return;
    demandes.add(nom);
    const [fichiers, niveau, longueur, part = 1] = BOUCLES[nom], choix = Array.isArray(fichiers) ? fichiers[Math.floor(Math.random() * fichiers.length)] : fichiers, long = choix !== fichiers;
    octets(choix).then(b => ctx.decodeAudioData(b)).then(mono).then(a => { const c = long ? calerSon(a, niveau, 0, 1e3) : calerSon(a, niveau); if (c.volume > 0) boucles[nom] = { tampon: boucler(ctx, a, c.debut, longueur), volume: c.volume * GAIN_FICHIERS * part }; })
      .catch(e => console.warn('Son enregistré illisible :', nom, e.message));
  }
  // Sons tenus : montés et baissés en douceur. Chacun s'éteint seul s'il n'est plus renouvelé (onglet caché, jeu figé).
  function tenir(liste) {
    const t = ctx.currentTime, voulus = new Map(liste);
    for (const [nom, x] of tenus) if (!voulus.has(nom)) { x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(0, t, .05); x.s.stop(t + .4); tenus.delete(nom); }
    for (const [nom, v] of voulus) {
      const b = boucles[nom]; if (!b) { chargerTenu(nom); continue; }
      let x = tenus.get(nom);
      if (!x) {
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b.tampon; s.loop = true; g.gain.setValueAtTime(0, t);
        s.connect(g); g.connect(sortie); s.start(t); tenus.set(nom, x = { s, g, t: -1 });
      } else if (t - x.t < .1) continue;
      x.t = t; x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(b.volume * v, t, nom === 'grillons' || nom.startsWith('amb-') ? .8 : .05); x.g.gain.setTargetAtTime(0, t + .5, .08);
    }
  }
  function jouerFichier(nom, gain = 1) {
    const liste = enregistres[nom], duree = TOUS[nom][2] / ton, hauteur = TOUS[nom][3] || 1;
    let k = Math.floor(Math.random() * liste.length);
    if (liste.length > 1 && k === dernierFichier[nom]) k = (k + 1 + Math.floor(Math.random() * (liste.length - 1))) % liste.length;
    dernierFichier[nom] = k;
    const p = liste[k], t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(), v = p.volume * GAIN_FICHIERS * gain;
    s.buffer = p.tampon; s.playbackRate.value = hauteur * ton * (1 - VARIATION + Math.random() * 2 * VARIATION);
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + duree * .7); g.gain.linearRampToValueAtTime(0, t + duree);
    s.connect(g); g.connect(sortie); s.start(t, p.debut); s.stop(t + duree + .05);
  }

  function bruit(duree, freq, vol, type = 'lowpass', retard = 0) {
    duree /= ton;
    const t = ctx.currentTime + retard / ton, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = bruitBuf; f.type = type; f.frequency.value = freq * ton; if (ton !== 1) s.playbackRate.value = ton;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + duree);
    s.connect(f); f.connect(g); g.connect(sortie); s.start(t, Math.random() * .25); s.stop(t + duree);
  }
  function note(f0, f1, duree, vol, type = 'square', retard = 0) {
    duree /= ton; f0 *= ton; f1 *= ton;
    const t = ctx.currentTime + retard / ton, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duree);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + duree);
    o.connect(g); g.connect(sortie); o.start(t); o.stop(t + duree + .02);
  }
  const RECETTES = {
    pistol() { bruit(.09, 2600, .45); note(520, 110, .07, .12); },
    dual() { bruit(.06, 3600, .34); note(700, 180, .05, .1); },
    double() { bruit(.38, 950, .9); bruit(.07, 3200, .4); note(125, 32, .3, .34); },                          // le plus grave
    shotgun() { bruit(.25, 1400, .7); note(180, 50, .18, .2); bruit(.05, 3000, .2, 'bandpass', .18); },     // puis la culasse
    autoshotgun() { bruit(.14, 2000, .6); note(240, 70, .1, .18); },
    bat() { bruit(.17, 420, .8, 'bandpass'); },                                                            // grand souffle grave
    pied() { bruit(.15, 650, .9, 'bandpass'); },                                                           // souffle sec
    hache() { bruit(.19, 300, .7, 'bandpass'); note(160, 90, .12, .05); },                                  // lourd
    barre() { bruit(.16, 520, .8, 'bandpass'); note(900, 700, .1, .02, 'sine'); },                          // le fer siffle
    katana() { bruit(.13, 3000, .4, 'bandpass'); note(2500, 1800, .14, .03, 'sine'); },                    // souffle fin, l'acier chante
    couteau() { bruit(.07, 2300, .22, 'bandpass'); note(3400, 2900, .05, .012, 'sine'); },                 // presque rien : la lame est courte
    choc() { bruit(.09, 420, .7); note(120, 45, .11, .28, 'sine'); },
    tranche() { bruit(.07, 3800, .3, 'highpass'); bruit(.13, 700, .35, 'lowpass', .02); },
    // double canon : canons ouverts, deux cartouches, canons refermés, chacun à son étape de la recharge
    reload() { bruit(.05, 1800, .35, 'bandpass'); note(330, 170, .05, .09); },
    cartouches() { note(760, 420, .03, .08); note(820, 460, .03, .08, 'square', .14); },
    refermer() { bruit(.06, 2300, .45, 'bandpass'); note(260, 120, .06, .14); },
    douille() { const f = 3300 + Math.random() * 1500; note(f, f * .93, .05, .022, 'triangle'); note(f * 1.5, f * 1.42, .03, .01, 'sine', .055); },   // discret
    boom() { bruit(.7, 500, .9); note(120, 30, .5, .35, 'sine'); },
    hit() { note(260, 120, .05, .08); },
    kill() { bruit(.12, 900, .25); note(160, 60, .12, .1); },
    splat() { bruit(.18, 600, .35); note(110, 40, .15, .12, 'sine'); },
    hurt() { note(220, 90, .18, .22, 'sawtooth'); },
    option() { note(240, 360, .08, .12); bruit(.06, 1200, .2); },                                          // un choix de menu change
    pickup() { note(520, 1040, .12, .14, 'triangle'); note(780, 1560, .12, .1, 'triangle', .07); },
    unlock() { [523, 659, 784, 1046].forEach((f, i) => note(f, f, .16, .13, 'triangle', i * .09)); },
    laser() { note(620, 1240, .1, .1, 'triangle', .5); note(1240, 1860, .16, .09, 'triangle', .62); },      // après l'annonce de la vague
    spit() { bruit(.15, 1800, .25, 'bandpass'); },
    empty() { note(900, 700, .03, .06); },
    // grenade : la goupille, puis le souffle du lancer ; elle tombe lourdement au sol avant d'exploser (« boom »)
    lancer() { note(2300, 2100, .025, .06, 'triangle'); bruit(.2, 900, .32, 'bandpass', .05); },
    tombe() { note(170, 80, .07, .26, 'sine'); bruit(.05, 2600, .14, 'bandpass'); note(150, 70, .05, .12, 'sine', .11); },
    // chien : deux aboiements quand il saisit un rampant, puis il grogne et mord en le mangeant
    aboie() { [0, .16].forEach(r => { note(460, 250, .09, .2, 'sawtooth', r); bruit(.08, 1100, .3, 'bandpass', r); }); },
    devore() { const f = 85 + Math.random() * 25; note(f, f * .8, .3, .11, 'sawtooth'); bruit(.05, 700, .3, 'lowpass', .05 + Math.random() * .1); },
    wave() { note(200, 400, .4, .12, 'sawtooth'); note(300, 600, .4, .1, 'sawtooth', .15); },
  };

  function reprendre() {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;   // iPhone : aussi « interrupted », après un appel ou une veille
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* au prochain geste */ }
  }
  const api = {
    init() {
      if (ctx || echec || !Contexte) { reprendre(); return; }
      try {
        const neuf = new Contexte();
        sortie = neuf.createGain(); sortie.gain.value = muet ? 0 : VOLUME; sortie.connect(neuf.destination);
        bruitBuf = neuf.createBuffer(1, neuf.sampleRate, neuf.sampleRate);
        const d = bruitBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        ctx = neuf; reprendre(); chargerFichiers();
      } catch (e) { echec = true; console.warn('Sons indisponibles :', e.message); }
    },
    play(nom, echelle = 1, gain = 1) {
      // contexte suspendu : son horloge est arrêtée, les sons s'empileraient jusqu'à la reprise
      if (!ctx || muet || ctx.state === 'suspended') return;
      const recette = RECETTES[nom] || RECETTES[SECOURS[nom]], t = horloge();
      if (!recette && !TOUS[nom] || t - (derniers.get(nom) ?? -Infinity) < (ECARTS[nom] || ECART)) return;
      derniers.set(nom, t);
      ton = Math.sqrt(Math.max(.25, echelle));       // au quart de la vitesse : une octave plus bas, jamais plus
      try { if (enregistres[nom] && enregistres[nom].length) jouerFichier(nom, gain); else if (recette) recette(); } catch (e) { console.warn('Son ignoré :', nom, e.message); }
    },
    handle(events, echelle = 1, state = null) {
      if (state && state.rogue && events.length) for (const [nom, v] of sonsBrefs(events, state)) api.play(nom, echelle, v);
      for (let i = 0; i < events.length; i++) if (events[i].type === 'ralenti' && events[i].debut) { echelle = LENT; api.play('ralenti'); }
      for (const [nom, v] of sonsAction(events, state)) api.play(nom, echelle, v);
      const voiture = events.some(e => e.type === 'carExplode'); if (voiture) api.play('boomVoiture', echelle);
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (e.type === 'shot' || e.type === 'swing') api.play((WEAPONS[e.weapon] || {}).son || e.weapon, echelle);
        else if (state && state.duel && SONS_DUEL[e.type]) api.play(SONS_DUEL[e.type], echelle);
        else if (e.type === 'coupPied') { if (!state || !state.rogue) { api.play('bat', echelle); if (e.hits) api.play(e.crosse ? 'crosse' : 'coupPied', echelle); } }   // roguelite : déjà dans sonsBrefs
        else if (e.type === 'execCoup') { if (e.genre === 'decapite') api.play('katana', echelle); if (!e.tir) api.play(e.cut ? 'tranche' : 'choc', echelle); }   // roguelite : exécution
        else if (e.type === 'hit' || e.type === 'hitCadavre' || e.type === 'corpsTouche') { api.play(IMPACTS[e.cause] && IMPACT_DE[e.weapon] || IMPACTS[e.cause] || 'hit', echelle); if (e.type === 'hitCadavre' && IMPACTS[e.cause]) api.play('coupSaute', echelle); }
        else if (e.type === 'playerHurt') api.play(e.mort ? 'herosMort' : 'hurt', echelle);
        else if (e.type === 'dismember') differes.push({ dans: MORCEAUX_S, nom: 'morceauxSol', v: .6 });
        else if (e.type === 'eclatCadavre') api.play('splat', echelle);
        else if (e.type === 'acideEclat') api.play('acide', echelle);
        else if (e.type === 'death') { api.play(e.eclate ? 'splat' : e.headless ? 'tete' : e.etype === 'brute' ? 'raleGeant' : e.etype === 'pillard' ? 'herosMort' : 'kill', echelle); if (e.eclate) differes.push({ dans: MORCEAUX_S, nom: 'morceauxSol', v: 1 }); else if (!e.crawl) differes.push({ dans: CHUTE_S, nom: 'corps', v: .8 }); }
        else if (e.type === 'reload') api.play((RECHARGE_DE[e.weapon] || {}).debut || 'reload', echelle);
        else if (e.type === 'recharge') { const n = (RECHARGE_DE[e.weapon] || {})[e.etape] || RECHARGE[e.etape]; if (n) api.play(n, echelle); }
        else if (e.type === 'carHit') api.play(e.melee ? 'armeMetal' : 'tirVoiture', echelle);
        else if (e.type === 'explosion') { if (!voiture) api.play('boom', echelle); api.play('debris', echelle); }
        else if (SONS[e.type]) api.play(SONS[e.type], echelle);
      }
    },
    // à chaque image de jeu : le coeur sous SANTE_BASSE PV, le grésillement tant qu'un zombie brûle
    ambiance(state) {
      if (state.over) return;
      if (state.rogue) chargerSuburbs();
      if (ctx && ctx.state === 'running' && state.map) tenir([...ambiances(state), ...(state.rogue ? sonsTenus(state) : [])]);
      const t = horloge(), dt = dernierT === null ? 0 : Math.min(.1, Math.max(0, (t - dernierT) / 1000)) * (state.echelleTemps ?? 1); dernierT = t;
      if (state.map) for (const [nom, v] of vivants.avancer(state, dt)) api.play(nom, state.echelleTemps, v);
      for (const d of differes) if ((d.dans -= dt) <= 0) api.play(d.nom, state.echelleTemps, d.v);
      differes = differes.filter(d => d.dans > 0);
      if (state.player.hp > 0 && state.player.hp < SANTE_BASSE) api.play('coeur');
      if (state.rogue && state.rogue.abri || state.enemies.some(e => e.burn > 0 && !e.dead)) api.play('feu', state.echelleTemps);
    },
    taire() { if (ctx && tenus.size) tenir([]); },
    tenus: () => [...tenus.keys()],
    enregistres: () => Object.keys(enregistres).filter(n => enregistres[n].length),   // noms des sons dont les fichiers sont prêts
    get muted() { return muet; },
    set muted(v) { muet = !!v; if (sortie) sortie.gain.value = muet ? 0 : VOLUME; },
    reset() { derniers.clear(); differes = []; dernierT = null; vivants.reset(); api.taire(); for (const n of Object.keys(FX_TENUS)) if (n.startsWith('amb-')) { delete boucles[n]; demandes.delete(n); } },   // l'autre prise du fond, peut-être
  };
  return api;
}
