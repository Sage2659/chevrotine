// Le sac du héros (mode roguelite) : ses quatre emplacements d'armes, ses soins, ses munitions, ce qu'il rapporte. La partie attend.
//   createInventaireEcran(parent, { manette, tactile, enJeu(), surOuvrir(), surFermer(), son(nom) }) → { ouverte, basculer(state), sync(state, dt), pause(), fermer() }
// I, croix bas ou SAC l'ouvre et le ferme ; flèches et E : prendre en main, se soigner ; X, R ou le bouton POSER : poser l'arme par terre.
import { WEAPONS } from './sim/config.js';
import { EMPLACEMENTS, RARETES, lacher, portee, rareteDe, reserve } from './sim/inventaire.js';
import { reglee, usureMax } from './sim/ameliorations.js';
import { selectWeapon } from './sim/weapons.js';
import { SOINS, choisirSoin, texteHeure } from './sim/rogue.js';
import { MATERIAUX, poids } from './sim/base.js';
import { BONUS } from './sim/progres.js';
import { icone as pixels } from './render/icones.js';
import { GRENADES_MAX } from './sim/grenades.js';
import { createManetteMenu } from './menu.js';
import { profilArme } from './render/weaponModels.js';
import { icone } from './render/baseDessin.js';

const CSS = `
  #inventaire { z-index: 2; } #inventaire section { align-items: safe center; justify-content: safe center; background: rgba(6,5,6,.62); overflow-y: auto; }
  .i-panneau { width: min(62em, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--trait) transparent; padding: 1.4em 1.8em 1.3em; }
  .i-tete { display: flex; align-items: baseline; justify-content: space-between; gap: 1em; } .i-tete h2 { margin: 0; font: 2.6em/1 Pixelta, monospace; letter-spacing: .05em; color: var(--accent); } .i-tete b { font: 2.2em/1 Pixelta, monospace; }
  .i-armes { display: grid; grid-template-columns: repeat(4, 1fr); gap: .6em; margin: .9em 0 1em; }
  .i-arme { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 11.5em; padding: .6em .7em .7em; border: 0; border-radius: .5em; text-align: left; cursor: pointer; background: linear-gradient(0deg, color-mix(in srgb, var(--r) 26%, #14100f), #171313 70%); box-shadow: inset 0 0 0 1px var(--trait), inset 0 -.25em 0 var(--r); }
  .i-arme small { color: var(--doux); font-size: .76em; text-transform: uppercase; letter-spacing: .08em; } .i-arme b { font-weight: 800; line-height: 1.15; } .i-arme em { font-style: normal; font-size: .84em; color: var(--r); font-weight: 700; } .i-arme p { font-size: .84em; color: var(--doux); }
  .i-arme .profil { flex: 1 1 0; min-height: 0; width: 100%; height: 4em; object-fit: contain; image-rendering: pixelated; margin: .3em 0; } .i-arme.vide { opacity: .55; cursor: default; } .i-arme.main::after { content: 'EN MAIN'; position: absolute; right: .7em; top: .65em; font-size: .7em; font-weight: 800; letter-spacing: .06em; color: #fff; }
  .i-jauge { height: .3em; border-radius: .2em; background: rgba(0,0,0,.5); overflow: hidden; margin-top: .3em; } .i-jauge i { display: block; height: 100%; background: var(--r); }
  .i-sac { display: grid; grid-template-columns: 1.15fr 1fr; gap: 0 1.6em; } .i-sac h3 { margin: 0 0 .4em; font-size: .78em; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: var(--doux); }
  .i-soin { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 38px; margin: 0 0 .3em; padding: .3em .8em; border: 0; border-radius: .45em; background: rgba(244,236,228,.06); cursor: pointer; } .i-soin small { color: var(--doux); } .i-soin.vide { opacity: .45; }
  .i-ligne { display: flex; justify-content: space-between; padding: .22em 0; border-bottom: 1px solid var(--trait); } .i-ligne .r-icone { width: 1.25em; height: 1.25em; image-rendering: pixelated; vertical-align: -.25em; margin-right: .4em; }
  .i-bonus { display: flex; flex-wrap: wrap; gap: .4em 1.2em; margin: -.3em 0 1em; font-size: .86em; color: var(--doux); } .i-bonus span { display: flex; align-items: center; gap: .4em; } .i-bonus b { color: #ffd24a; } .i-bonus canvas { width: 1.6em; height: 1.6em; image-rendering: pixelated; }
  #inventaire .choisi { box-shadow: inset 0 0 0 2px #fff, inset 0 -.25em 0 var(--r, transparent); opacity: 1; }
  .i-bas { display: flex; align-items: center; justify-content: space-between; gap: 1em; margin-top: 1em; } .i-bas span { font-size: .82em; color: var(--doux); } .i-bas div { display: flex; gap: .6em; } .i-bas .m-bouton { min-height: 44px; }
  @media (max-width: 620px) { .i-armes { grid-template-columns: repeat(2, 1fr); } .i-sac { grid-template-columns: 1fr; } }
  @media (max-height: 480px) { .i-panneau { padding: .8em 1.2em; font-size: 12px; } .i-arme { min-height: 8.6em; } .i-armes { margin: .5em 0; } .i-soins { display: grid; grid-template-columns: 1fr 1fr; gap: 0 .4em; align-content: start; } .i-soins h3 { grid-column: 1 / -1; } .i-soin { min-height: 44px; } .i-bas { margin-top: .5em; } }
`;
const TOUCHES = { ArrowUp: 'haut', KeyW: 'haut', KeyZ: 'haut', ArrowDown: 'bas', KeyS: 'bas', ArrowLeft: 'gauche', KeyA: 'gauche', KeyQ: 'gauche', ArrowRight: 'droite', KeyD: 'droite', Enter: 'ok', Space: 'ok', KeyE: 'ok', Escape: 'retour', KeyI: 'retour', KeyX: 'poser', KeyR: 'poser' };
const PLACES = Object.keys(EMPLACEMENTS), NOMS = { pansement: 'Pansements', nourriture: 'Nourriture', bandage: 'Bandages', trousse: 'Trousses de soins' };

export function createInventaireEcran(parent = document.body, opts = {}) {
  const manette = opts.manette || createManetteMenu(), fenetre = opts.fenetre || globalThis, son = opts.son || (() => {}), appel = nom => { if (opts[nom]) opts[nom](); };
  if (!document.getElementById('inventaire-style')) { const s = document.createElement('style'); s.id = 'inventaire-style'; s.textContent = CSS; document.head.append(s); }
  const racine = document.createElement('div'); racine.id = 'inventaire'; racine.className = 'menu' + (opts.tactile ? ' doigt' : ''); racine.hidden = true;
  racine.innerHTML = '<section><div class="m-panneau i-panneau" role="dialog" aria-modal="true" aria-label="Sac à dos"></div></section>';
  parent.append(racine);
  const panneau = racine.querySelector('.i-panneau');
  let ouvert = false, choix = 'arme:couteau', demandes = [], reprise = false, etat = null, tenueSac = false;
  const el = (nom, classe = '', ...enfants) => { const n = document.createElement(nom); if (classe) n.className = classe; n.append(...enfants.filter(e => e !== null && e !== undefined && e !== '')); if (nom === 'button') { n.type = 'button'; n.tabIndex = -1; } return n; };
  const cles = () => [...PLACES.map(e => 'arme:' + e), ...Object.keys(SOINS).map(k => 'soin:' + k)];
  function marquer() { for (const n of racine.querySelectorAll('[data-cle]')) n.classList.toggle('choisi', n.dataset.cle === choix); }

  function remplir(state) {
    const p = state.player, r = state.rogue, haut = panneau.scrollTop, armes = el('div', 'i-armes');
    for (const e of PLACES) {
      const id = portee(state, e), n = el('button', 'i-arme'); n.dataset.cle = 'arme:' + e;
      if (!id) { n.classList.add('vide'); n.style.setProperty('--r', '#55504d'); n.append(el('small', '', EMPLACEMENTS[e].nom), el('b', '', 'Rien')); if (e === 'poing' || e === 'epaule') { const a = reserve(state, e).ammo; if (a > 0) n.append(el('p', '', `${a} ${e === 'poing' ? 'balles' : 'cartouches'} dans le sac`)); } armes.append(n); continue; }
      const st = state.arsenal[id], w = reglee(WEAPONS[id], st), q = RARETES[rareteDe(st)]; n.style.setProperty('--r', q.couleur); if (p.weapon === id) n.classList.add('main');
      n.append(el('small', '', EMPLACEMENTS[e].nom), profilArme(id, 6), el('b', '', w.name), el('em', '', q.nom), el('p', '', `${w.dmg} de dégâts${w.type === 'melee' ? '' : ` · ${st.mag || 0} / ${Math.max(0, st.ammo - (st.mag || 0))}`}`));
      if (st.usure !== undefined) { const j = el('i'); j.style.width = `${Math.round(Math.min(1, st.usure / usureMax(id, st)) * 100)}%`; n.append(el('div', 'i-jauge', j)); }
      armes.append(n);
    }
    const soins = el('div', 'i-soins', el('h3', '', 'Se soigner'));
    for (const k in SOINS) { const n = el('button', 'i-soin' + (p.soins[k] ? '' : ' vide'), el('span', '', NOMS[k] + ' ', el('small', '', `+${SOINS[k].gain} santé`)), el('b', '', `×${p.soins[k]}`)); n.dataset.cle = 'soin:' + k; soins.append(n); }
    const ligne = (nom, v, ic) => el('div', 'i-ligne', el('span', '', ic ? icone(ic) : '', nom), el('b', '', String(v))), butin = el('div', '', el('h3', '', `Dans le sac · ${poids(p.sac)} / ${p.sacMax}`));
    for (const k in MATERIAUX) if (p.sac[k]) butin.append(ligne(MATERIAUX[k][0].toUpperCase() + MATERIAUX[k].slice(1), p.sac[k], k));
    butin.append(ligne('Grenades', `${p.grenades || 0} / ${GRENADES_MAX}`)); if (r.montre) butin.append(ligne('Montre', texteHeure(r.heure))); if (r.cles && !state.map.issue) butin.append(ligne('De quoi partir', 'oui'));
    const pris = el('div', 'i-bonus'), Q = r.progres; for (const id in Q ? Q.bonus : {}) pris.append(el('span', '', pixels(BONUS[id].icone, 26), el('b', '', BONUS[id].nom + (Q.bonus[id] > 1 ? ` ${Q.bonus[id]}` : '')), BONUS[id].texte));
    const poser = el('button', 'm-bouton', 'POSER L’ARME'), fermer = el('button', 'm-bouton fort', 'FERMER'); poser.dataset.geste = 'poser'; fermer.dataset.geste = 'retour';
    panneau.replaceChildren(el('div', 'i-tete', el('h2', '', 'SAC À DOS' + (state.joueurs && state.joueurs.length > 1 ? ` · J${(state.player.n || 0) + 1}` : '')), el('b', '', `${p.dollars || 0} $`)), armes, pris.childNodes.length ? pris : '', el('div', 'i-sac', soins, butin), el('div', 'i-bas', el('span', '', opts.tactile ? 'Touchez une arme pour la prendre en main' : 'E prendre en main, se soigner · X poser · I fermer'), el('div', '', poser, fermer)));
    panneau.scrollTop = haut; marquer();
  }
  function bouger(a) {
    const l = cles(), i = l.indexOf(choix), n = PLACES.length;
    if (a === 'gauche') choix = l[(i + l.length - 1) % l.length]; else if (a === 'droite') choix = l[(i + 1) % l.length];
    else if (a === 'bas') choix = l[i < n ? n : Math.min(l.length - 1, i + 1)]; else choix = l[i <= n ? 0 : i - 1];
    marquer(); son('option');
  }
  racine.addEventListener('click', e => { const g = e.target.closest('[data-geste]'), n = e.target.closest('[data-cle]'); if (g) demandes.push(g.dataset.geste); else if (n) { choix = n.dataset.cle; demandes.push('ok'); } else if (!e.target.closest('.i-panneau')) demandes.push('retour'); });
  for (const g of ['contextmenu', 'mousedown']) racine.addEventListener(g, e => e.preventDefault());
  fenetre.addEventListener('keydown', e => { if (!ouvert || opts.enJeu && !opts.enJeu()) return; if (e.code === 'KeyP') return; e.preventDefault(); e.stopImmediatePropagation(); const a = TOUCHES[e.code]; if (a && (!e.repeat || a !== 'ok' && a !== 'poser' && a !== 'retour')) demandes.push(a); }, true);
  function cacher() { ouvert = false; racine.hidden = true; demandes = []; appel('surFermer'); }
  return {
    get ouverte() { return ouvert; },
    basculer(state) {
      if (ouvert) { cacher(); return; } if (!state.rogue || state.over || state.rogue.ouverture || state.rogue.boutique || state.player.exec) return;
      ouvert = true; etat = state; demandes = []; racine.hidden = false; panneau.scrollTop = 0; manette.oublier(); remplir(state); son('refermer'); appel('surOuvrir'); tenueSac = true;
    },
    pause() { reprise = true; },
    fermer() { if (ouvert) cacher(); },
    sync(state, dt) {
      const l = manette.lire(dt), lues = reprise || tenueSac ? [] : [...l]; reprise = false; tenueSac = false; if (!ouvert) return;
      if (state.over || etat !== state) { cacher(); return; }
      for (const a of [...lues, ...demandes.splice(0)]) {
        const [quoi, k] = choix.split(':');
        if (a === 'retour') { cacher(); return; }
        if (a === 'poser') { if (quoi === 'arme' && lacher(state, k)) son('refermer'); else son('empty'); remplir(state); }
        else if (a === 'ok') {
          if (quoi === 'arme') { const id = portee(state, k); if (id) { selectWeapon(state, id); son('option'); remplir(state); } }
          else if (choisirSoin(state, k)) { cacher(); return; } else son('empty');
        } else if (a !== 'lb' && a !== 'rb' && a !== 'start') bouger(a);
      }
    },
  };
}
