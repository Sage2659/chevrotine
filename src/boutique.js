// Panneau d'un commerce de l'abri (sim/boutiques.js) : l'armurier ou le marchand. Souris, clavier, manette, doigt.
//   createBoutique(parent, { manette, tactile, enJeu() (faux en pause), surOuvrir(), surFermer(), surChoix() }) → { ouverte, sync(state, dt), pause(), fermer(state) }
//   sync : à chaque image de jeu, après la simulation et avant les sons ; ouvre et ferme selon state.rogue.boutique, lit la manette et
//     fait les achats demandés depuis l'image précédente (leurs événements seront donc bien entendus).
// Ouvert, il garde pour lui les touches du clavier (Échap ferme le panneau, sans mettre en pause) ; en pause, il les laisse au menu.
// Reprend les couleurs et les boutons du menu (menu.js : classe « menu »).
import { acheter, offres } from './sim/boutiques.js';
import { createManetteMenu } from './menu.js';

const TITRES = { etabli: ['L’ARMURIER', 'Il répare vos armes et les améliore.'], marchand: ['LE MARCHAND', 'Un rayon par abri : ce qui est vendu ne revient pas.'] };
const CSS = `
  #boutique { z-index: 2; } #boutique section { align-items: safe center; justify-content: safe center; background: rgba(6,5,6,.5); overflow-y: auto; }
  .b-panneau { width: min(40em, calc(100vw - 16px)); max-height: calc(100vh - 16px); max-height: calc(100dvh - 16px); display: flex; flex-direction: column; padding: 1.6em 1.8em 1.4em; }
  .b-tete { display: flex; align-items: baseline; justify-content: space-between; gap: 1em; } .b-tete h2 { margin: 0; font: 2.6em/1 Pixelta, monospace; letter-spacing: .05em; color: var(--accent); } .b-tete b { font: 2.2em/1 Pixelta, monospace; white-space: nowrap; }
  .b-note { min-height: 1.4em; margin: .2em 0 .5em !important; color: var(--doux); } .b-note.bon { color: var(--vert); } .b-note.refus { color: #ffb9a8; }
  .b-liste { flex: 1 1 auto; min-height: 5em; overflow-y: auto; overscroll-behavior: contain; margin: 0 -.5em; padding: 0 .5em; touch-action: pan-y; }
  .b-liste h3 { margin: .9em 0 .35em; font-size: .78em; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: var(--doux); } .b-liste h3:first-child { margin-top: .2em; }
  .b-offre { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0 1em; width: 100%; box-sizing: border-box; min-height: 44px; margin: 0 0 .35em; padding: .4em .8em; border: 0; border-radius: .5em; background: rgba(244,236,228,.06); box-shadow: inset 0 0 0 1px var(--trait); text-align: left; cursor: pointer; }
  .b-offre b { font-weight: 700; } .b-offre small { display: block; font-size: .84em; color: var(--doux); } .b-offre em { font-style: normal; font-weight: 800; white-space: nowrap; text-align: right; } .b-offre em small { font-weight: 500; }
  .b-offre.non { opacity: .55; } .b-offre.non em { color: #ffb9a8; }
  .b-offre.choisi { background: rgba(232,71,59,.16); box-shadow: inset 0 0 0 2px var(--accent); opacity: 1; }
  .b-bas { display: flex; align-items: center; justify-content: space-between; gap: 1em; margin-top: .9em; } .b-bas span { font-size: .82em; color: var(--doux); } .b-bas .m-bouton { min-height: 44px; } .b-bas .choisi { box-shadow: 0 .22em 0 var(--accent-fonce), 0 0 0 3px #fff; }
`;
const AMBULANT = ['MARCHAND AMBULANT', 'Il range tout dès que la horde arrive.'];   // sim/speciaux.js
const FERMER = 'fermer';
const TOUCHES = { ArrowUp: 'haut', KeyW: 'haut', KeyZ: 'haut', ArrowDown: 'bas', KeyS: 'bas', Enter: 'ok', Space: 'ok', KeyE: 'ok', Escape: 'retour' };

export function createBoutique(parent = document.body, opts = {}) {
  const manette = opts.manette || createManetteMenu(), appel = nom => { if (opts[nom]) opts[nom](); }, fenetre = opts.fenetre || globalThis;
  if (!document.getElementById('boutique-style')) { const s = document.createElement('style'); s.id = 'boutique-style'; s.textContent = CSS; document.head.append(s); }
  const racine = document.createElement('div'); racine.id = 'boutique'; racine.className = 'menu' + (opts.tactile ? ' doigt' : ''); racine.hidden = true;
  racine.innerHTML = `<section><div class="m-panneau b-panneau" role="dialog" aria-modal="true"><div class="b-tete"><h2></h2><b></b></div><p class="b-note" role="status"></p><div class="b-liste"></div><div class="b-bas"><span></span><button type="button" class="m-bouton fort" data-cle="${FERMER}">FERMER</button></div></div></section>`;
  parent.append(racine);
  const $ = s => racine.querySelector(s), titre = $('h2'), argent = $('.b-tete b'), note = $('.b-note'), liste = $('.b-liste'), aide = $('.b-bas span'), bFermer = $('.b-bas button');
  let sorte = null, signature = '', cles = [], choix = '', demandes = [], reprise = false;

  const ecrire = (t, classe = '') => { note.textContent = t; note.className = 'b-note ' + classe; };
  function marquer(montrer = true) {
    for (const n of racine.querySelectorAll('[data-cle]')) { const oui = n.dataset.cle === choix; n.classList.toggle('choisi', oui); if (oui && montrer) n.scrollIntoView({ block: 'nearest' }); }
  }
  function remplir(state) {
    const l = offres(state, sorte), s = JSON.stringify([sorte, state.player.dollars, l]); if (s === signature) return;
    signature = s; argent.textContent = `${state.player.dollars || 0} $`;
    const rang = cles.indexOf(choix), haut = liste.scrollTop; cles = [...l.map(o => o.cle), FERMER];
    liste.textContent = ''; let groupe = null;
    for (const o of l) {
      if (o.groupe !== groupe) { const h = document.createElement('h3'); h.textContent = groupe = o.groupe; liste.append(h); }
      const n = document.createElement('button'); n.type = 'button'; n.tabIndex = -1; n.className = 'b-offre' + (o.ok ? '' : ' non'); n.dataset.cle = o.cle; n.setAttribute('aria-disabled', !o.ok);
      const g = document.createElement('span'), b = document.createElement('b'), d = document.createElement('small'), e = document.createElement('em');
      b.textContent = o.nom; d.textContent = o.detail; g.append(b, d); e.textContent = `${o.prix} $`;
      const sous = o.refus || (o.reste > 1 ? `${o.reste} en rayon` : ''); if (sous) { const p = document.createElement('small'); p.textContent = sous; e.append(p); }
      n.append(g, e); liste.append(n);
    }
    // l'offre choisie a disparu (vendue, au maximum) : la suivante prend sa place
    if (!cles.includes(choix)) choix = cles[Math.max(0, Math.min(rang, cles.length - 1))];
    liste.scrollTop = haut; marquer(rang >= 0);
  }
  function bouger(pas) { const i = cles.indexOf(choix); choix = cles[(i + pas + cles.length) % cles.length]; marquer(); appel('surChoix'); }
  const agir = a => { if (a === 'haut' || a === 'bas') bouger(a === 'haut' ? -1 : 1); else if (a === 'ok') demandes.push(choix); else if (a === 'retour') demandes.push(FERMER); };

  racine.addEventListener('click', e => { const n = e.target.closest('[data-cle]'); if (n) { choix = n.dataset.cle; marquer(false); demandes.push(choix); } });
  racine.addEventListener('mousemove', e => { if (!e.movementX && !e.movementY) return; const n = e.target.closest('[data-cle]'); if (n && n.dataset.cle !== choix) { choix = n.dataset.cle; marquer(false); } });
  for (const g of ['contextmenu', 'mousedown']) racine.addEventListener(g, e => e.preventDefault());   // mousedown : aucun bouton ne prend le clavier

  fenetre.addEventListener('keydown', e => {
    if (!sorte || opts.enJeu && !opts.enJeu()) return;
    const a = TOUCHES[e.code]; if (!a && e.code !== 'Tab' && e.code !== 'KeyM') return;   // Tab et M : pas de carte ici ; le reste (P : pause) passe
    e.preventDefault(); e.stopImmediatePropagation();
    if (a && (!e.repeat || a === 'haut' || a === 'bas')) agir(a);
  }, true);

  function cacher() { sorte = null; signature = ''; demandes = []; racine.hidden = true; appel('surFermer'); }
  return {
    get ouverte() { return !!sorte; },
    pause() { reprise = true; },                     // jeu en pause : le bouton qui le reprend n'achète rien
    fermer(state) { if (state && state.rogue) state.rogue.boutique = null; if (sorte) cacher(); },
    sync(state, dt) {
      const lues = manette.lire(dt), l = reprise ? [] : lues, voulue = state.rogue && !state.over ? state.rogue.boutique : null;   // lue même fermée : un bouton tenu à l'ouverture ne compte pas
      reprise = false;
      if (voulue !== sorte) {
        if (!voulue) { cacher(); return; }
        sorte = voulue; signature = ''; cles = []; demandes = []; racine.hidden = false; manette.oublier(); liste.scrollTop = 0;
        const [t, sous] = !state.rogue.abri ? AMBULANT : TITRES[sorte]; titre.textContent = t + (state.joueurs && state.joueurs.length > 1 ? ` · J${(state.player.n || 0) + 1}` : ''); ecrire(sous); choix = '';
        aide.textContent = opts.tactile ? '' : '↑↓ choisir · E, Entrée ou A acheter · Échap ou B fermer';
        remplir(state); choix = cles[0]; marquer(); appel('surOuvrir'); return;
      }
      if (!sorte) return;
      for (const a of l) agir(a);
      for (const cle of demandes.splice(0)) {
        if (cle === FERMER) { this.fermer(state); return; }
        const o = offres(state, sorte).find(x => x.cle === cle); if (!o) continue;
        if (acheter(state, sorte, cle)) ecrire(cle.startsWith('reparer:') ? `${o.nom} : c’est réparé.` : cle.startsWith('plus:') ? `${o.groupe} : ${o.nom.toLowerCase()}, c’est fait.` : `${o.nom} : dans le sac.`, 'bon');
        else ecrire(`${o.nom} : ${o.refus.toLowerCase()}.`, 'refus');
      }
      remplir(state);
    },
  };
}
