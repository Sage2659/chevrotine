// Écran d'entrée « Chevrotine » : zombie intact, amorçage du fusil à pompe, bouton de tir, coup de feu, noir, fondu vers le jeu.
//   createSequence(opts) → déroulé pur, sans affichage ni son (testé) ;
//   calerSon(tampon, niveau) → silence à sauter et volume d'un enregistrement ;
//   createTitre(racine, opts) → l'écran complet : { sequence, appuyer(), dispose() }.
// opts de createTitre : base (dossier des images), sons (dossier des sons), surNoir() appelé quand l'écran est tout noir (y lancer la partie ; peut
//   renvoyer une promesse, le noir dure jusqu'à sa fin), surFin() quand le jeu est entièrement visible, muet, attendre (promesse :
//   le zombie reste immobile jusqu'à sa fin, 15 s au plus ; le jeu y charge sa carte sans faire saccader l'animation).
// api.visible : promesse tenue quand la première image, titre compris, est dessinée.
// Les navigateurs bloquent le son avant un premier geste : dans ce cas « ENTRER » s'affiche, et ce geste lance l'amorçage.

export const DUREES = { pose: .8, amorce: .62, tir: 1.25, versNoir: .35, fondu: .9 };
export const ATTENTE_SON = .4;                       // s : au-delà, on continue sans le son
const SUITE = { pose: 'verrou', amorce: 'pret', tir: 'versNoir', versNoir: 'noir', fondu: 'fini' };

// Étapes : pose → (verrou) → amorce → pret → tir → versNoir → noir → fondu → fini.
export function createSequence({ surEtape = () => {}, sonPret = () => true } = {}) {
  const s = {
    etape: 'pose', t: 0, geste: false, charge: true, jeuPret: false,
    // Un appui neuf du joueur. Renvoie true s'il a déclenché le tir.
    appuyer() {
      if (s.etape === 'pose' || s.etape === 'verrou') { if (!s.geste) { s.geste = true; if (s.etape === 'verrou') s.t = 0; } return false; }
      if (s.etape !== 'pret') return false;
      passer('tir', 0); return true;
    },
    avancer(dt) {
      s.t += dt;
      for (let garde = 0; garde < 10; garde++) {
        if (s.etape === 'verrou') {
          if (sonPret() || (s.geste && s.t >= ATTENTE_SON)) { passer('amorce', 0); continue; }
          return;
        }
        if (s.etape === 'noir') { if (s.jeuPret) { passer('fondu', 0); continue; } return; }
        const d = DUREES[s.etape];
        if (d === undefined || s.t < d || (s.etape === 'pose' && !s.charge)) return;
        passer(SUITE[s.etape], s.etape === 'pose' ? 0 : s.t - d);
      }
    },
  };
  function passer(etape, t) { s.etape = etape; s.t = t; surEtape(etape); }
  return s;
}

// ---------- sons ----------
// Enregistrements de assets/sons/ (origine : assets/CREDITS.md). niveau : énergie visée au début du son.
const SONS = { amorcage: { fichier: 'amorcage.mp3', niveau: .12 }, tir: { fichier: 'tir.mp3', niveau: .3 } };
export const CLACS = [.1, .26];                      // s : les deux chocs de amorcage.mp3, silence du début coupé
// Silence du début à sauter (s) et volume à appliquer, sans saturer. seuil : part du pic où le son commence ; duree : s mesurées ensuite.
export function calerSon(tampon, niveau, seuil = .06, duree = .4) {
  const d = tampon.getChannelData(0), sr = tampon.sampleRate; let pic = 0, e = 0;
  for (let i = 0; i < d.length; i++) pic = Math.max(pic, Math.abs(d[i]));
  if (!pic) return { debut: 0, volume: 0 };
  let k = 0; while (Math.abs(d[k]) < pic * seuil) k++;
  const fin = Math.min(d.length, k + Math.round(sr * duree));
  for (let i = k; i < fin; i++) e += d[i] * d[i];
  return { debut: Math.max(0, k / sr - .003), volume: Math.min(niveau / Math.sqrt(e / (fin - k)), .95 / pic) };
}

// ---------- dessin ----------
export const COLS = 23, LIGNES = 31;                 // cadre du zombie (cases), marge de 2 comprise
const CORPS = 'M14 2h2v1h-2zM13 3h4v1h-4zM2 4h2v1h-2zM13 4h4v1h-4zM3 5h5v1h-5zM13 5h4v1h-4zM5 6h10v1h-10zM10 7h6v1h-6zM9 8h7v1h-7zM3 9h3v1h-3zM7 9h8v1h-8zM4 10h5v1h-5zM11 10h4v1h-4zM11 11h4v1h-4zM11 12h4v1h-4zM10 13h5v1h-5zM10 14h5v1h-5zM10 15h4v1h-4zM9 16h5v1h-5zM8 17h6v1h-6zM7 18h6v1h-6zM6 19h7v1h-7zM6 20h2v1h-2zM10 20h3v1h-3zM5 21h2v1h-2zM10 21h3v1h-3zM5 22h2v1h-2zM10 22h3v1h-3zM5 23h2v1h-2zM11 23h2v1h-2zM5 24h2v1h-2zM11 24h3v1h-3zM4 25h3v1h-3zM13 25h3v1h-3zM4 26h2v1h-2zM14 26h3v1h-3zM3 27h3v1h-3zM15 27h2v1h-2zM2 28h4v1h-4zM14 28h2v1h-2z';
export const ECLATS = [[20, 8], [18, 9], [17, 10], [18, 10], [16, 11], [17, 11], [16, 13], [16, 14], [19, 13], [17, 16], [18, 17], [19, 18]];
const IMPACT = [14, 13];                             // sortie des plombs, dans le dos
// Fond noir ; au tir, un éclair rouge puis le bordeaux du logo.
const FOND = '#000', FOND_TIR = '#4f1018', ECLAIR = '#c22b38';
const TITRE = { w: 864 / 18.6, h: 172 / 18.6, y: 32.96 - 24 / 18.6, dx: -17 / 18.6 };   // titre.png en cases : cadre avec sa marge ; y depuis le haut du corps

// Recul du corps (cases) après le tir : projeté vers l'arrière, puis retour exact au dessin du logo.
export const recul = t => (t < .09 ? 2 : t < .24 ? 1 : 0);
// Position d'un éclat : jaillit du dos et s'arrête à sa place du logo.
export function placeEclat([x, y], t) {
  const k = 1 - (1 - Math.min(1, t / .2)) ** 3;
  return [Math.round(IMPACT[0] + (x - IMPACT[0]) * k), Math.round(IMPACT[1] + (y - IMPACT[1]) * k)];
}

const CSS = `
.titre { position: fixed; inset: 0; z-index: 10; background: ${FOND}; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: manipulation; }
.titre canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.titre button { position: absolute; transform: translateX(-50%); display: flex; align-items: center; gap: calc(var(--k) * 7); margin: 0; border: 0; border-radius: 0; cursor: pointer;
  padding: calc(var(--k) * 6) calc(var(--k) * 10); background: ${FOND}; box-shadow: 0 calc(var(--k) * -2) #fff, 0 calc(var(--k) * 2) #fff, calc(var(--k) * -2) 0 #fff, calc(var(--k) * 2) 0 #fff; }
.titre button[hidden] { display: none; }
.titre button:focus { outline: none; }
.titre button img { display: block; image-rendering: pixelated; height: calc(var(--k) * 22); }
.titre button svg { display: block; width: calc(var(--k) * 13); height: calc(var(--k) * 20); }
.titre button .t-rt { height: calc(var(--k) * 11); padding: calc(var(--k) * 4); box-shadow: 0 0 0 calc(var(--k) * 1) #fff; }
.titre button.t-clignote { animation: t-clignote 1.1s steps(1) infinite; }
@keyframes t-clignote { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .titre button.t-clignote { animation: none; } }`;
// Souris en pixels, bouton gauche plein.
const SOURIS = '<svg viewBox="0 0 13 20" shape-rendering="crispEdges" fill="#fff" aria-hidden="true"><path d="M3 0h7v1h-7zM1 1h2v1h-2zM10 1h2v1h-2zM0 2h1v15h-1zM12 2h1v15h-1zM1 17h1v2h-1zM11 17h1v2h-1zM2 19h9v1h-9zM6 1h1v8h-1zM1 8h11v1h-11zM1 3h5v5h-5zM2 2h4v1h-4z"/></svg>';

export function createTitre(racine, opts = {}) {
  const base = opts.base || './assets/logo/', doux = globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const boite = document.createElement('div'); boite.className = 'titre';
  boite.innerHTML = `<style>${CSS}</style><canvas aria-hidden="true"></canvas><button type="button" hidden></button>`;
  racine.appendChild(boite);
  const toile = boite.querySelector('canvas'), g = toile.getContext('2d'), bouton = boite.querySelector('button');
  const corps = new Path2D(CORPS), imgTitre = new Image();
  const fini = new AbortController(), on = (cible, type, f) => cible.addEventListener(type, f, { signal: fini.signal });

  // --- son : contexte propre à cet écran, fermé à la fin
  let ctx = null, sortie = null;
  const Contexte = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!opts.muet && Contexte) {
    try {
      ctx = new Contexte(); sortie = ctx.createGain(); sortie.gain.value = .5;
      const limite = ctx.createDynamicsCompressor(); sortie.connect(limite); limite.connect(ctx.destination);
    } catch (e) { ctx = null; console.warn('Écran titre sans son :', e.message); }
  }
  const reveiller = () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  // un fichier absent ou illisible : l'écran continue sans ce son
  const prets = {}, chargerSons = ctx ? Promise.all(Object.entries(SONS).map(async ([nom, { fichier, niveau }]) => {
    try {
      const r = await fetch((opts.sons || './assets/sons/') + fichier, { signal: fini.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const tampon = await ctx.decodeAudioData(await r.arrayBuffer()); prets[nom] = { tampon, ...calerSon(tampon, niveau) };
    } catch (e) { if (!fini.signal.aborted) console.warn(`Écran titre : son ${fichier} illisible`, e.message); }
  })) : Promise.resolve();
  function jouer(nom) {
    const p = prets[nom]; if (!p || ctx.state !== 'running') return;
    const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = p.tampon; v.gain.value = p.volume;
    s.connect(v); v.connect(sortie); s.start(0, p.debut);
  }

  // --- déroulé
  const sequence = createSequence({
    sonPret: () => !ctx || ctx.state === 'running',
    surEtape(etape) {
      if (etape === 'amorce') jouer('amorcage');
      if (etape === 'tir') jouer('tir');
      if (etape === 'noir') Promise.resolve().then(() => opts.surNoir && opts.surNoir())
        .catch(e => console.error('Écran titre : lancement du jeu', e)).then(() => { sequence.jeuPret = true; });
      if (etape === 'fini') { api.dispose(); if (opts.surFin) opts.surFin(); }
      else majBouton();
    },
  });
  let manette = false, montre = '';
  function majBouton() {
    const mot = sequence.etape === 'pret' ? 'tirer' : sequence.etape === 'verrou' && !sequence.geste ? 'entrer' : '', cle = mot + manette;
    if (cle === montre) return;
    montre = cle; bouton.hidden = !mot;
    if (!mot) return;
    bouton.setAttribute('aria-label', mot === 'tirer' ? 'Tirer' : 'Entrer');
    bouton.innerHTML = `${manette ? `<img class="t-rt" src="${base}rt.png" alt="">` : opts.tactile ? '' : SOURIS}<img src="${base}${mot}.png" alt="">`;
    bouton.classList.toggle('t-clignote', mot === 'tirer');
  }
  const appuyer = parManette => { manette = parManette; reveiller(); const tire = sequence.appuyer(); majBouton(); return tire; };

  on(boite, 'pointerdown', e => { if (e.button === 0) { e.preventDefault(); appuyer(false); } });
  on(boite, 'pointerup', reveiller);                                         // au doigt, le son n'est permis qu'au relâchement
  on(boite, 'contextmenu', e => e.preventDefault());
  on(bouton, 'click', e => { if (e.detail === 0) appuyer(false); });         // lecteur d'écran : clic sans souris
  // en capture : le menu, dessous, ne reçoit aucune touche tant que cet écran est là
  globalThis.addEventListener('keydown', e => {
    e.stopImmediatePropagation();
    if (e.code === 'Tab') e.preventDefault();
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    e.preventDefault(); if (!e.repeat) appuyer(false);
  }, { signal: fini.signal, capture: true });
  // manette : gâchettes (tir du jeu) ou A ; un bouton déjà tenu à l'arrivée ne compte pas
  let tenu = true;
  function lireManette() {
    let pads = []; try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch { /* interdit ici */ }
    let bas = false;
    for (const p of pads) if (p && p.connected) for (const i of [7, 6, 0]) { const b = p.buttons[i]; if (b && (b.pressed || b.value > .5)) bas = true; }
    if (bas && !tenu) appuyer(true);
    tenu = bas;
  }

  // --- image
  let W = 0, H = 0, e = 1;
  function taille() {
    const dpr = globalThis.devicePixelRatio || 1;
    W = toile.width = Math.max(1, Math.round(boite.clientWidth * dpr)); H = toile.height = Math.max(1, Math.round(boite.clientHeight * dpr));
    e = Math.max(2, Math.floor(Math.min(W / 52, H / 60)));                  // une case = un nombre entier de pixels
    boite.style.setProperty('--k', `${Math.max(1, Math.round(e * .2)) / dpr}px`);
    bouton.style.top = `${(haut() + 43.5 * e) / dpr}px`;
    bouton.style.left = `${(W / 2 + TITRE.dx * e) / dpr}px`;                 // sous le titre, décalé comme dans le logo
  }
  const haut = () => Math.round((H - 39.6 * e) / 2 - 2 * e);                // haut du corps : dessin centré, place du bouton dessous
  function dessiner() {
    const { etape, t } = sequence, tir = etape === 'tir', apres = tir || etape === 'versNoir', tt = tir ? t : 9;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = tir && t < .06 && !doux ? ECLAIR : apres ? FOND_TIR : FOND; g.fillRect(0, 0, W, H);
    let sx = 0, sy = 0;
    if (!doux) {
      if (tir && t < .3) { const a = e * (1 - t / .3) * .9; sx = Math.round((Math.random() * 2 - 1) * a); sy = Math.round((Math.random() * 2 - 1) * a); }
      if (etape === 'amorce') { if (t > CLACS[0] && t < CLACS[0] + .05) sx = Math.round(e * .3); if (t > CLACS[1] && t < CLACS[1] + .05) sx = -Math.round(e * .3); }
    }
    const x0 = Math.round(W / 2 - 11.5 * e) + sx, y0 = haut() + sy;          // cadre du zombie centré, comme dans le logo
    g.fillStyle = '#fff';
    g.setTransform(e, 0, 0, e, x0 + (apres && !doux ? recul(tt) : 0) * e, y0 - 2 * e);
    g.fill(corps);
    if (apres) for (const c of ECLATS) { const [x, y] = doux ? c : placeEclat(c, tt); g.fillRect(x, y, 1, 1); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (imgTitre.complete && imgTitre.naturalWidth) {
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(imgTitre, Math.round(W / 2 + (TITRE.dx - TITRE.w / 2) * e) + sx, Math.round(y0 + TITRE.y * e), Math.round(TITRE.w * e), Math.round(TITRE.h * e));
    }
    const noir = etape === 'versNoir' ? t / DUREES.versNoir : etape === 'noir' || etape === 'fondu' ? 1 : 0;
    if (noir) { g.fillStyle = `rgba(0,0,0,${Math.min(1, noir)})`; g.fillRect(0, 0, W, H); }
    boite.style.opacity = etape === 'fondu' ? String(1 - Math.min(1, t / DUREES.fondu)) : '1';
    if (etape === 'fondu' || etape === 'noir') boite.style.background = '#000';
  }

  let image = 0, avant = 0, mort = false;
  function boucle(ms) {
    if (mort) return;
    const dt = avant ? Math.min(.05, (ms - avant) / 1000) : 0; avant = ms;
    lireManette(); sequence.avancer(dt);
    if (mort) return;                                                       // fini pendant cette image
    dessiner(); image = requestAnimationFrame(boucle);
  }
  const api = {
    sequence, appuyer: () => appuyer(false), dessiner,
    dispose() {
      if (mort) return;
      mort = true; cancelAnimationFrame(image); fini.abort(); boite.remove();
      if (ctx) ctx.close().catch(() => {});
    },
  };
  on(globalThis, 'resize', taille);
  taille(); dessiner();
  // les images d'abord (1,5 s au plus) : le titre ne doit pas surgir après le zombie
  for (const n of ['tirer', 'entrer', 'rt']) new Image().src = `${base}${n}.png`;
  imgTitre.src = `${base}titre.png`;
  api.visible = Promise.race([imgTitre.decode().catch(() => console.warn('Écran titre : titre.png introuvable')), new Promise(r => setTimeout(r, 1500))])
    .then(() => { if (!mort) { dessiner(); image = requestAnimationFrame(boucle); } });
  if (opts.attendre || ctx) {
    sequence.charge = false;
    Promise.race([Promise.all([opts.attendre, chargerSons]).catch(() => {}), new Promise(r => setTimeout(r, 15000))]).then(() => { sequence.charge = true; });
  }
  return api;
}
