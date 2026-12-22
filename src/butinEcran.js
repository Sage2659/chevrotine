// L'ouverture d'un casier d'armes ou d'une caisse cadenassée (sim/inventaire.js : ouvrir, conclure). La partie est arrêtée ; au milieu de
// l'écran, le casier fermé : un clic fait sauter le cadenas, le casier s'ouvre, les silhouettes des armes possibles défilent comme
// à la roulette et s'arrêtent sur celle qu'il contient, sur un fond de la couleur de sa rareté. On la prend ou on la laisse par terre.
//   createButinEcran(parent, { manette, tactile, enJeu(), surOuvrir(), surFermer(), son(nom) }) → { ouverte, sync(state, dt), pause(), fermer(state) }
// Souris, doigt, E, Entrée, Espace ou A : l'action ; Échap ou B : laisser. Images : assets/butin/ (casier, caisse, cadenas).
import { WEAPONS } from './sim/config.js';
import { CADENAS, EMPLACEMENTS, RARETES, tirer, conclure, emplacement, portee, rareteDe } from './sim/inventaire.js';
import { reglee } from './sim/ameliorations.js';
import { createManetteMenu } from './menu.js';
import { profilArme } from './render/weaponModels.js';

const IMAGE = nom => new URL(`../assets/butin/${nom}.png`, import.meta.url).href;
const CASE = 11, TOUR_S = 3.4, ARRIVEE = 24;         // largeur d'une case de la roulette (em), durée (s), rang de l'arme gagnée
const CSS = `
  #butin { z-index: 2; --r: #888; } #butin section { flex-direction: column; align-items: center; justify-content: center; background: radial-gradient(ellipse at 50% 46%, rgba(30,24,22,.78), rgba(5,4,5,.95) 72%); overflow: hidden; animation: bu-la .18s; }
  @keyframes bu-la { from { opacity: 0; } }
  .bu-fond { position: absolute; left: 50%; top: 46%; width: 170vmax; height: 170vmax; margin: -85vmax; border-radius: 50%; opacity: 0; pointer-events: none; background: radial-gradient(circle, var(--r) 0, transparent 46%), repeating-conic-gradient(var(--r) 0 7deg, transparent 7deg 18deg); -webkit-mask: radial-gradient(circle, #000 8%, transparent 62%); mask: radial-gradient(circle, #000 8%, transparent 62%); }
  .gagne .bu-fond { animation: bu-tourne 40s linear infinite, bu-monte .35s forwards; } @keyframes bu-tourne { to { transform: rotate(360deg); } } @keyframes bu-monte { to { opacity: .62; } }
  .bu-scene { position: relative; width: min(60vh, 86vw); height: min(60vh, 86vw); flex: none; cursor: pointer; }
  .bu-scene > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; image-rendering: auto; -webkit-user-drag: none; filter: drop-shadow(0 1.2em 1.6em rgba(0,0,0,.8)); }
  .bu-ouvert { opacity: 0; } .ouverte .bu-ouvert { opacity: 1; animation: bu-pan .28s cubic-bezier(.2,1.6,.4,1); } .ouverte .bu-ferme { opacity: 0; } .gagne .bu-ouvert { filter: drop-shadow(0 0 2.4em var(--r)); }
  @keyframes bu-pan { from { transform: scale(.93); } }
  .bu-scene .bu-cadenas { inset: auto; width: 21%; height: 21%; left: 39.5%; top: var(--y); transform-origin: 50% 8%; animation: bu-pend 2.4s ease-in-out infinite; } .bu-scene:hover .bu-cadenas { filter: brightness(1.35) drop-shadow(0 0 1em rgba(255,214,110,.7)); }
  @keyframes bu-pend { 0%,100% { transform: rotate(-2.5deg); } 50% { transform: rotate(2.5deg); } }
  .saute .bu-cadenas { animation: bu-saute .75s cubic-bezier(.3,.1,.7,1) forwards !important; } .saute .bu-ferme { animation: bu-choc .3s; }
  @keyframes bu-saute { 0% { transform: scale(1.25) rotate(-8deg); } 25% { transform: translate(40%,-70%) rotate(70deg); } 100% { transform: translate(150%,480%) rotate(420deg); opacity: 0; } }
  @keyframes bu-choc { 0%,100% { transform: none; } 20% { transform: translate(-1.4%,.6%) rotate(-.8deg); } 50% { transform: translate(1.2%,-.6%) rotate(.7deg); } 80% { transform: translate(-.6%,0); } }
  .bu-roue { position: absolute; left: 50%; top: 46%; width: min(66em, 100vw); height: 8.4em; margin: -4.2em 0 0; transform: translateX(-50%); overflow: hidden; opacity: 0; background: linear-gradient(180deg, rgba(8,7,8,.9), rgba(20,17,16,.86), rgba(8,7,8,.9)); box-shadow: 0 0 0 1px rgba(244,236,228,.16), 0 .8em 2.6em rgba(0,0,0,.7); -webkit-mask: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent); mask: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent); pointer-events: none; }
  .ouverte .bu-roue { opacity: 1; transition: opacity .2s; } .gagne .bu-roue { opacity: 0; transition: opacity .15s; }
  .bu-bande { position: absolute; left: 50%; top: 0; height: 100%; display: flex; will-change: transform; } .bu-bande span { width: ${CASE}em; box-sizing: border-box; flex: none; height: 100%; display: flex; align-items: center; justify-content: center; border-left: 1px solid rgba(244,236,228,.08); border-bottom: .3em solid var(--c); background: linear-gradient(0deg, color-mix(in srgb, var(--c) 26%, transparent), transparent 60%); } .bu-bande canvas { max-width: 78%; max-height: 56%; image-rendering: pixelated; }
  .bu-roue::after { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: .24em; margin-left: -.12em; background: #fff; box-shadow: 0 0 1em #fff; }
  .bu-prix { position: absolute; left: 50%; top: 46%; transform: translate(-50%,-50%); display: none; flex-direction: column; align-items: center; pointer-events: none; } .gagne .bu-prix { display: flex; animation: bu-prix .5s cubic-bezier(.2,1.7,.4,1); } @keyframes bu-prix { from { transform: translate(-50%,-50%) scale(.3); } }
  .bu-prix canvas { width: min(30em, 70vw); max-height: 30vh; object-fit: contain; image-rendering: pixelated; filter: drop-shadow(0 .4em .1em rgba(0,0,0,.65)) drop-shadow(0 0 1.4em var(--r)); }
  .bu-bas { position: relative; min-height: 9.6em; margin-top: .6em; display: flex; flex-direction: column; align-items: center; text-align: center; gap: .3em; } .bu-bas h2 { margin: 0; font: 3em/1 Pixelta, monospace; letter-spacing: .05em; color: #fff; text-shadow: 0 .08em 0 #000; } .bu-bas b { padding: .25em 1em; border-radius: 2em; background: var(--r); color: #14100e; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; font-size: .9em; } .bu-bas p { color: var(--doux); } .bu-bas .m-rangee { margin-top: .7em; min-width: 24em; } .bu-bas .m-bouton { min-height: 44px; white-space: nowrap; }
  @media (max-height: 480px) { .bu-scene { width: 56vh; height: 56vh; } .bu-bas { min-height: 0; margin-top: 0; font-size: 12px; } .bu-bas h2 { font-size: 2em; } .bu-bas .m-rangee { margin-top: .3em; } }
`;
const TOUCHES = { Enter: 'ok', Space: 'ok', KeyE: 'ok', Escape: 'retour', ArrowLeft: 'gauche', ArrowRight: 'droite', KeyA: 'gauche', KeyQ: 'gauche', KeyD: 'droite' };
const degats = a => reglee(WEAPONS[a.id], { plus: a.plus || { rarete: a.rarete || 0 } }).dmg;

export function createButinEcran(parent = document.body, opts = {}) {
  const manette = opts.manette || createManetteMenu(), fenetre = opts.fenetre || globalThis, son = opts.son || (() => {}), appel = nom => { if (opts[nom]) opts[nom](); };
  if (!document.getElementById('butin-style')) { const s = document.createElement('style'); s.id = 'butin-style'; s.textContent = CSS; document.head.append(s); }
  const racine = document.createElement('div'); racine.id = 'butin'; racine.className = 'menu' + (opts.tactile ? ' doigt' : ''); racine.hidden = true;
  racine.innerHTML = '<section role="dialog" aria-modal="true" aria-label="Casier d’armes"><div class="bu-fond"></div><div class="bu-scene"><img class="bu-ferme" alt=""><img class="bu-ouvert" alt=""><img class="bu-cadenas" alt="Cadenas"></div><div class="bu-roue"><div class="bu-bande"></div></div><div class="bu-prix"></div><div class="bu-bas"></div></section>';
  parent.append(racine);
  const $ = s => racine.querySelector(s), section = $('section'), bande = $('.bu-bande'), prix = $('.bu-prix'), bas = $('.bu-bas'), images = {};
  for (const n of ['casier_ferme', 'casier_ouvert', 'caisse_ferme', 'caisse_ouvert', 'cadenas']) { images[n] = new Image(); images[n].src = IMAGE(n); }   // prêtes avant le premier casier
  let ouverture = null, etape = '', t = 0, cran = 0, decalage = 0, choix = 0, demandes = [], reprise = false;

  const el = (nom, classe, texte) => { const n = document.createElement(nom); if (classe) n.className = classe; if (texte) n.textContent = texte; return n; };
  function montrer(state) {
    const { c, arme } = ouverture, sorte = CADENAS[c.sorte], r = RARETES[arme.rarete];
    etape = 'ferme'; t = 0; cran = 0; choix = 0; demandes = []; section.className = ''; racine.style.setProperty('--r', r.couleur);
    $('.bu-ferme').src = IMAGE(sorte + '_ferme'); $('.bu-ouvert').src = IMAGE(sorte + '_ouvert'); $('.bu-cadenas').src = IMAGE('cadenas'); $('.bu-scene').style.setProperty('--y', sorte === 'casier' ? '49%' : '47%');
    // les cases : des armes au hasard, la bonne au rang ARRIVEE ; tirage d'affichage seulement
    bande.textContent = ''; decalage = (Math.random() - .5) * .62;
    for (let i = 0; i < ARRIVEE + 7; i++) {
      const { id, rarete: q } = i === ARRIVEE ? arme : tirer(Math.random, 1 + i % 5);
      const n = el('span'); n.style.setProperty('--c', RARETES[q].couleur); n.append(profilArme(id, 6, '#0b0a0b')); n.firstChild.style.filter = 'drop-shadow(0 0 .12em rgba(255,255,255,.75))'; bande.append(n);
    }
    prix.textContent = ''; prix.append(profilArme(arme.id, 14));
    bas.textContent = ''; bas.append(el('h2', '', sorte === 'casier' ? 'CASIER D’ARMES' : 'CAISSE CADENASSÉE'), el('p', '', opts.tactile ? 'Touchez le cadenas pour le faire sauter' : 'Cliquez (E, A) pour faire sauter le cadenas'));
    defiler(0); racine.hidden = false; manette.oublier(); appel('surOuvrir');
  }
  function defiler(f) { const x = (ARRIVEE + .5 + decalage) * f + (1 - f) * 2.5; bande.style.transform = `translateX(${-x * CASE}em)`; return Math.floor(x); }
  function gagner(state) {
    etape = 'gagne'; section.classList.add('gagne');
    const a = ouverture.arme, w = WEAPONS[a.id], e = emplacement(a.id), avant = portee(state, e), r = RARETES[a.rarete], melee = w.type === 'melee';
    son(a.rarete >= 2 ? 'unlock' : 'pickup'); if (a.rarete === 3) son('boom');
    bas.textContent = ''; bas.append(el('h2', '', w.name.toUpperCase()), el('b', '', r.nom));
    const memo = avant && { id: avant, rarete: rareteDe(state.arsenal[avant]) };
    bas.append(el('p', '', `${EMPLACEMENTS[e].nom} · ${degats(a)} de dégâts${melee ? '' : ` · ${a.n} munitions`}${!avant ? '' : avant === a.id && a.rarete <= memo.rarete ? melee ? ' · remet la vôtre à neuf' : ' · vous l’avez déjà : ses munitions' : ` · remplace : ${WEAPONS[avant].name.toLowerCase()} (${RARETES[memo.rarete].nom.toLowerCase()}, ${degats(memo)})`}`));
    const l = el('div', 'm-rangee'); for (const [i, texte] of [[0, 'PRENDRE'], [1, 'LAISSER']]) { const b = el('button', 'm-bouton' + (i ? '' : ' fort'), texte); b.type = 'button'; b.tabIndex = -1; b.dataset.choix = i; l.append(b); } bas.append(l); marquer();
  }
  function marquer() { for (const b of bas.querySelectorAll('[data-choix]')) b.classList.toggle('choisi', +b.dataset.choix === choix); }
  function cacher() { ouverture = null; etape = ''; racine.hidden = true; demandes = []; appel('surFermer'); }

  racine.addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('[data-choix]'); if (b) { choix = +b.dataset.choix; demandes.push('ok'); } else if (etape !== 'gagne') demandes.push('ok'); });
  for (const g of ['contextmenu', 'mousedown']) racine.addEventListener(g, e => e.preventDefault());
  fenetre.addEventListener('keydown', e => { if (!ouverture || opts.enJeu && !opts.enJeu()) return; if (e.code === 'KeyP') return; e.preventDefault(); e.stopImmediatePropagation(); const a = TOUCHES[e.code]; if (a && !e.repeat) demandes.push(a); }, true);

  const api = {
    get ouverte() { return !!ouverture; },
    get etape() { return etape; },
    pause() { reprise = true; },
    fermer(state) { if (state && state.rogue) state.rogue.ouverture = null; if (ouverture) cacher(); },
    sync(state, dt) {
      const lues = manette.lire(dt), l = reprise ? [] : [...lues], voulue = state.rogue && !state.over ? state.rogue.ouverture : null; reprise = false;
      if (voulue !== ouverture) { if (!voulue) { cacher(); return; } ouverture = voulue; montrer(state); return; }
      if (!ouverture) return;
      t += dt; l.push(...demandes.splice(0));
      for (const a of l) {
        if (etape === 'ferme' && a === 'ok') { etape = 'saute'; t = 0; section.classList.add('saute'); son('casse'); }
        else if (etape === 'ferme' && a === 'retour') { state.rogue.ouverture = null; cacher(); return; }   // il le laisse fermé, pour plus tard
        else if (etape === 'roule' && a === 'ok' && t > .4) t = Math.max(t, TOUR_S);   // pressé
        else if (etape === 'gagne' && t > .25) {
          if (a === 'gauche' || a === 'droite') { choix = 1 - choix; marquer(); son('option'); }
          else if (a === 'ok' || a === 'retour') { conclure(state, a === 'ok' && choix === 0); son(choix === 0 && a === 'ok' ? 'refermer' : 'option'); cacher(); return; }
        }
      }
      if (etape === 'saute' && t > .5) { etape = 'roule'; t = 0; section.classList.add('ouverte'); son('portiere'); }
      else if (etape === 'roule') {
        const f = Math.min(1, t / TOUR_S), k = defiler(1 - (1 - f) ** 3.2); if (k !== cran) { cran = k; son('option'); }
        if (t >= TOUR_S + .35 || (f >= 1 && t > TOUR_S + .3)) { t = 0; gagner(state); }
      }
    },
  };
  return api;
}
