// Sons fabriqués par WebAudio (ancien:844-898) : bruit filtré et oscillateurs, aucun fichier.
//   init()          à appeler sur un geste de l'utilisateur (règle des navigateurs) ; répétable ;
//   handle(events, echelle)  joue les sons des événements de l'image, à lire AVANT que state.events soit vidé ;
//   play(nom, echelle)  echelle : state.echelleTemps, 1 par défaut. Au ralenti, les sons qui commencent sont plus graves et plus
//                   longs, y compris ceux de la mort qui le lance ; un son déjà lancé finit tel quel (.7 s au plus) ;
//   muted (lecture / écriture), reset() : nouvelle partie.
// Sans AudioContext, ou s'il est bloqué, tout est muet et rien ne lève d'erreur.
import { LENT } from './sim/ralenti.js';

const ECART = 45;                                   // ms entre deux sons identiques
// Événement → son. `shot` et `swing` : celui de l'arme, chacune le sien ; `hit` : selon la cause ; `death` : « splat » si le corps
// éclate ou perd la tête (ancien:1519, 1533).
const SONS = {
  spit: 'spit', explosion: 'boom', playerHurt: 'hurt', pickup: 'pickup', unlock: 'unlock', wave: 'wave', empty: 'empty', carFuse: 'hit', reload: 'reload', laserNiveau: 'laser',
};
const RECHARGE = { charge: 'cartouches', ferme: 'refermer' };   // étapes de `recharge`
const ECARTS = { douille: 110 };                    // ms : en rafale, pas un tintement par douille
const IMPACTS = { melee: 'choc', blade: 'tranche' };

export function createAudio(opts = {}) {
  const Contexte = opts.Contexte !== undefined ? opts.Contexte : globalThis.AudioContext || globalThis.webkitAudioContext;
  const horloge = opts.horloge || (() => performance.now()), VOLUME = .32;
  let ctx = null, sortie = null, bruitBuf = null, muet = false, echec = false, ton = 1;   // ton : hauteur du son en cours, 1 en temps normal
  const derniers = new Map();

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
    katana() { bruit(.13, 3000, .4, 'bandpass'); note(2500, 1800, .14, .03, 'sine'); },                    // souffle fin, l'acier chante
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
        ctx = neuf; reprendre();
      } catch (e) { echec = true; console.warn('Sons indisponibles :', e.message); }
    },
    play(nom, echelle = 1) {
      // contexte suspendu : son horloge est arrêtée, les sons s'empileraient jusqu'à la reprise
      if (!ctx || muet || ctx.state === 'suspended') return;
      const recette = RECETTES[nom], t = horloge();
      if (!recette || t - (derniers.get(nom) ?? -Infinity) < (ECARTS[nom] || ECART)) return;
      derniers.set(nom, t);
      ton = Math.sqrt(echelle);                      // au quart de la vitesse : une octave plus bas
      try { recette(); } catch (e) { console.warn('Son ignoré :', nom, e.message); }
    },
    handle(events, echelle = 1) {
      for (let i = 0; i < events.length; i++) if (events[i].type === 'ralenti' && events[i].debut) echelle = LENT;
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (e.type === 'shot' || e.type === 'swing') api.play(e.weapon, echelle);
        else if (e.type === 'hit') api.play(IMPACTS[e.cause] || 'hit', echelle);
        else if (e.type === 'death') api.play(e.eclate || e.headless ? 'splat' : 'kill', echelle);
        else if (e.type === 'recharge') { if (RECHARGE[e.etape]) api.play(RECHARGE[e.etape], echelle); }
        else if (e.type === 'carHit') { if (e.melee) api.play('choc', echelle); }
        else if (SONS[e.type]) api.play(SONS[e.type], echelle);
      }
    },
    get muted() { return muet; },
    set muted(v) { muet = !!v; if (sortie) sortie.gain.value = muet ? 0 : VOLUME; },
    reset() { derniers.clear(); },
  };
  return api;
}
