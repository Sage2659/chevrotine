// L'ouverture d'un casier d'armes ou d'une caisse cadenassée (sim/inventaire.js : ouvrir, conclure). La partie est arrêtée ; le cadenas saute aussitôt, le casier s'ouvre d'un
// coup dans des rayons de la couleur de la rareté, et l'arme en jaillit. On la prend ou on la laisse par terre : rien à déverrouiller, rien à attendre.
//   createButinEcran(parent, { manette, tactile, enJeu(), surOuvrir(), surFermer(), son(nom) }) → { ouverte, etape, sync(state, dt), pause(), fermer(state) }
// Souris, doigt, E, Entrée, Espace ou A : prendre ; Échap ou B : laisser. Images : render/butinVoxel.js (casier, caisse, cadenas).
import { WEAPONS } from './sim/config.js';
import { CADENAS, EMPLACEMENTS, RARETES, conclure, emplacement, portee, rareteDe } from './sim/inventaire.js';
import { reglee } from './sim/ameliorations.js';
import { createManetteMenu } from './menu.js';

import { profilArme } from './render/weaponModels.js';
import { butinVoxel } from './render/butinVoxel.js';

const OUVRE_S = .26;   // s : le cadenas saute, puis tout s'ouvre
const CSS = `
  #butin { z-index: 2; --r: #888; } #butin section { flex-direction: column; align-items: center; justify-content: center; background: radial-gradient(ellipse at 50% 46%, rgba(30,24,22,.78), rgba(5,4,5,.95) 72%); overflow: hidden; animation: bu-la .18s; }
  @keyframes bu-la { from { opacity: 0; } }
  .bu-fond { position: absolute; left: 50%; top: 46%; width: 170vmax; height: 170vmax; margin: -85vmax; border-radius: 50%; opacity: 0; pointer-events: none; background: radial-gradient(circle, var(--r) 0, transparent 46%), repeating-conic-gradient(var(--r) 0 7deg, transparent 7deg 18deg); -webkit-mask: radial-gradient(circle, #000 8%, transparent 62%); mask: radial-gradient(circle, #000 8%, transparent 62%); }
  .gagne .bu-fond { animation: bu-tourne 40s linear infinite, bu-monte .35s forwards; } @keyframes bu-tourne { to { transform: rotate(360deg); } } @keyframes bu-monte { to { opacity: .62; } }
  .bu-scene { position: relative; width: min(58vh, 80vw); height: min(58vh, 80vw); flex: none; cursor: pointer; }
  .bu-scene > :is(.bu-ferme, .bu-ouvert, .bu-cadenas) { position: absolute; inset: 0; width: 100%; height: 100%; filter: drop-shadow(0 1.2em 1.6em rgba(0,0,0,.8)); }
  .bu-scene > .bu-eclats { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; pointer-events: none; }
  .bu-ferme { animation: bu-choc .26s; } .bu-ouvert { opacity: 0; } .gagne .bu-ferme { opacity: 0; } .gagne .bu-ouvert { opacity: 1; animation: bu-pan .42s cubic-bezier(.2,2.2,.4,1); filter: drop-shadow(0 0 2.4em var(--r)); }
  @keyframes bu-pan { from { transform: scale(1.12,.84); } } @keyframes bu-choc { 0%,100% { transform: none; } 20% { transform: translate(-1.4%,.6%) rotate(-.8deg); } 50% { transform: translate(1.2%,-.6%) rotate(.7deg); } 80% { transform: translate(-.6%,0); } }
  .bu-scene > .bu-cadenas { inset: auto; transform-origin: 50% 8%; animation: bu-saute .7s cubic-bezier(.3,.1,.7,1) forwards; }
  @keyframes bu-saute { 0% { transform: scale(1.25) rotate(-8deg); } 25% { transform: translate(40%,-70%) rotate(70deg); } 100% { transform: translate(150%,480%) rotate(420deg); opacity: 0; } }
  .bu-prix { position: absolute; left: 50%; top: 46%; transform: translate(-50%,-50%); display: none; flex-direction: column; align-items: center; pointer-events: none; } .gagne .bu-prix { display: flex; animation: bu-prix .5s cubic-bezier(.2,1.7,.4,1); } @keyframes bu-prix { from { transform: translate(-50%,-50%) scale(.3); } }
  .bu-scene .bu-prix { top: 24%; } .bu-prix canvas { filter: drop-shadow(0 .4em .1em rgba(0,0,0,.65)) drop-shadow(0 0 1.4em var(--r)); }
  .bu-bas { position: relative; min-height: 9.6em; margin-top: .6em; display: flex; flex-direction: column; align-items: center; text-align: center; gap: .3em; } .bu-bas h2 { margin: 0; font: 3em/1 Pixelta, monospace; letter-spacing: .05em; color: #fff; text-shadow: 0 .08em 0 #000; } .bu-bas b { padding: .25em 1em; border-radius: 2em; background: var(--r); color: #14100e; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; font-size: .9em; } .bu-bas p { color: var(--doux); } .bu-bas .m-rangee { margin-top: .7em; min-width: 24em; } .bu-bas .m-bouton { min-height: 44px; white-space: nowrap; }
  @media (max-height: 480px) { .bu-scene { width: 54vh; height: 54vh; } .bu-bas { min-height: 0; margin-top: 0; font-size: 12px; } .bu-bas h2 { font-size: 2em; } .bu-bas .m-rangee { margin-top: .3em; } }
`;
const TOUCHES = { Enter: 'ok', Space: 'ok', KeyE: 'ok', Escape: 'retour', ArrowLeft: 'gauche', ArrowRight: 'droite', KeyA: 'gauche', KeyQ: 'gauche', KeyD: 'droite' };
const degats = a => reglee(WEAPONS[a.id], { plus: a.plus || { rarete: a.rarete || 0 } }).dmg;

export function createButinEcran(parent = document.body, opts = {}) {
  const manette = opts.manette || createManetteMenu(), fenetre = opts.fenetre || globalThis, son = opts.son || (() => {}), appel = nom => { if (opts[nom]) opts[nom](); };
  if (!document.getElementById('butin-style')) { const s = document.createElement('style'); s.id = 'butin-style'; s.textContent = CSS; document.head.append(s); }
  const racine = document.createElement('div'); racine.id = 'butin'; racine.className = 'menu' + (opts.tactile ? ' doigt' : ''); racine.hidden = true;
  racine.innerHTML = '<section role="dialog" aria-modal="true" aria-label="Coffre"><div class="bu-fond"></div><div class="bu-scene"><canvas class="bu-eclats" width="180" height="180"></canvas><div class="bu-prix"></div></div><div class="bu-bas"></div></section>';
  parent.append(racine);
  const $ = s => racine.querySelector(s), section = $('section'), prix = $('.bu-prix'), bas = $('.bu-bas'), ctx = $('.bu-eclats').getContext('2d');
  if (!opts.fenetre) ['caisse', 'casier'].forEach((n, i) => setTimeout(() => butinVoxel(n), 1500 + 400 * i));   // dessinés d'avance : rien ne saccade au premier casier
  let ouverture = null, etape = '', t = 0, choix = 0, demandes = [], reprise = false, eclats = [];

  const el = (nom, classe, texte) => { const n = document.createElement(nom); if (classe) n.className = classe; if (texte) n.textContent = texte; return n; };
  function montrer() {
    const { c, arme } = ouverture, sorte = CADENAS[c.sorte] || 'caisse'; etape = 'ferme'; t = 0; choix = 0; demandes = []; eclats = []; section.className = ''; racine.style.setProperty('--r', RARETES[arme.rarete].couleur);
    const V = butinVoxel(sorte), pc = q => `${q * 100}%`; for (const n of racine.querySelectorAll('.bu-scene > canvas:not(.bu-eclats)')) n.remove();
    for (const n of ['ferme', 'ouvert', 'cadenas']) { V[n].className = 'bu-' + n; $('.bu-eclats').before(V[n]); } const [x, y, w, h] = V.place; Object.assign(V.cadenas.style, { left: pc(x), top: pc(y), width: pc(w), height: pc(h) });
    prix.textContent = ''; prix.append(profilArme(arme.id, 14)); son('casse'); bas.textContent = ''; dessiner(0); racine.hidden = false; manette.oublier(); appel('surOuvrir');
  }
  // Les éclats de couleur qui en sortent (gros pixels).
  function dessiner(dt) {
    const c = RARETES[ouverture.arme.rarete].couleur; ctx.clearRect(0, 0, 180, 180);
    if (etape === 'gagne' && t < .7 && dt) for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 1.7, w = 90 + Math.random() * 130; eclats.push({ x: 90 + (Math.random() - .5) * 60, y: 78, vx: Math.cos(a) * w, vy: Math.sin(a) * w, t: 0, d: .5 + Math.random() * .6, c: Math.random() < .3 ? '#fff' : Math.random() < .4 ? '#ffd24a' : c, n: 2 + Math.floor(Math.random() * 3) }); }
    eclats = eclats.filter(e => { e.t += dt; e.vy += 260 * dt; e.x += e.vx * dt; e.y += e.vy * dt; ctx.fillStyle = e.c; ctx.fillRect(Math.round(e.x), Math.round(e.y), e.n, e.n); return e.t < e.d; });
  }
  function gagner(state) {
    etape = 'gagne'; t = 0; section.classList.add('gagne');
    const a = ouverture.arme, w = WEAPONS[a.id], e = emplacement(a.id), avant = portee(state, e), r = RARETES[a.rarete], melee = w.type === 'melee';
    son(a.rarete >= 2 ? 'unlock' : 'pickup'); if (a.rarete === 3) son('boom');
    bas.textContent = ''; bas.append(el('h2', '', w.name.toUpperCase()), el('b', '', r.nom));
    const memo = avant && { id: avant, rarete: rareteDe(state.arsenal[avant]) };
    bas.append(el('p', '', `${EMPLACEMENTS[e].nom} · ${degats(a)} de dégâts${melee ? '' : ` · ${a.n} munitions`}${!avant ? '' : avant === a.id && a.rarete <= memo.rarete ? melee ? ' · remet la vôtre à neuf' : ' · vous l’avez déjà : ses munitions' : ` · remplace : ${WEAPONS[avant].name.toLowerCase()} (${RARETES[memo.rarete].nom.toLowerCase()}, ${degats(memo)})`}`));
    const l = el('div', 'm-rangee'); for (const [i, texte] of [[0, 'PRENDRE'], [1, 'LAISSER']]) { const b = el('button', 'm-bouton' + (i ? '' : ' fort'), texte); b.type = 'button'; b.tabIndex = -1; b.dataset.choix = i; l.append(b); } bas.append(l); marquer();
  }
  function marquer() { for (const b of bas.querySelectorAll('[data-choix]')) b.classList.toggle('choisi', +b.dataset.choix === choix); }
  function cacher() { ouverture = null; etape = ''; racine.hidden = true; demandes = []; appel('surFermer'); }

  racine.addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('[data-choix]'); if (b) { choix = +b.dataset.choix; demandes.push('ok'); } });
  for (const g of ['contextmenu', 'mousedown']) racine.addEventListener(g, e => e.preventDefault());
  fenetre.addEventListener('keydown', e => { if (!ouverture || opts.enJeu && !opts.enJeu()) return; if (e.code === 'KeyP') return; e.preventDefault(); e.stopImmediatePropagation(); const a = TOUCHES[e.code]; if (a && !e.repeat) demandes.push(a); }, true);

  return {
    get ouverte() { return !!ouverture; },
    get etape() { return etape; },
    pause() { reprise = true; },
    fermer(state) { if (state && state.rogue) state.rogue.ouverture = null; if (ouverture) cacher(); },
    sync(state, dt) {
      const lues = manette.lire(dt), l = reprise ? [] : [...lues], voulue = state.rogue && !state.over ? state.rogue.ouverture : null; reprise = false;
      if (voulue !== ouverture) { if (!voulue) { cacher(); return; } ouverture = voulue; montrer(); return; }
      if (!ouverture) return;
      t += dt; l.push(...demandes.splice(0));
      if (etape === 'ferme' && t >= OUVRE_S) gagner(state);
      else if (etape === 'gagne' && t > .2) for (const a of l) {
        if (a === 'gauche' || a === 'droite') { choix = 1 - choix; marquer(); son('option'); }
        else if (a === 'ok' || a === 'retour') { const pris = a === 'ok' && choix === 0; conclure(state, pris); son(pris ? 'refermer' : 'option'); cacher(); return; }
      }
      dessiner(dt);
    },
  };
}
