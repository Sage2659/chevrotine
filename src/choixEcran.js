// À la sortie d'un morceau de carte (sim/morceaux.js) : deux ou trois quartiers, un seul choix. La partie est arrêtée.
//   createChoixEcran(parent, { manette, tactile, enJeu(), surOuvrir(), surFermer(), son(nom) }) → { ouverte, sync(state, dt), pause(), fermer(state) }
// Gauche et droite puis A, Entrée ou Espace ; 1, 2, 3 ; un clic ou un doigt.
import { createManetteMenu } from './menu.js';
import { RANGS } from './sim/morceaux.js';
import { choisir } from './sim/rogue.js';
import { icone } from './render/icones.js';
import { SPECIAUX } from './sim/speciaux.js';

// La note du morceau qu'il quitte (sim/nettoyage.js), en une ligne ; le grade à part.
export const texteBilan = b => [b.total ? `${b.tues} sur ${b.total} nettoyés` : '', b.meilleur > 1 ? `${b.meilleur} d’affilée` : '', b.figures ? `${b.figures} figure${b.figures > 1 ? 's' : ''}` : '', b.degats ? `${b.degats} dégâts reçus` : 'aucun dégât', b.prime ? `+${b.prime} $` : ''].filter(Boolean).join(' · ');

const COULEURS = ['#6f6a5e', '#c58a5c', '#4a4e55', '#a08c6c', '#5f8045', '#3d7c9a', '#2a2c31', '#a19e93', '#c4473e', '#6a5a3a', '#3f6432', '#4c7236', '#7a6048', '#d8d0ba', '#d0632f', '#7f8a92', '#b39a62', '#8a959c', '#8d6a42', '#b8c0c4', '#101012', '#b06f42', '#d8a83a'].map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
const DANGER = ['', 'Calme', 'Rôdeurs', 'Infesté'], BUTIN = ['', 'Maigre', 'Correct', 'Riche'], TRESOR = { armes: ['arme', 'Armes'], soins: ['soin', 'Soins'], munitions: ['munitions', 'Munitions'], pillards: ['pillards', 'Pillards'], chien: ['patte', 'Un chien'], noir: ['lampe', 'Sans lumière'] };
const CSS = `
  #choix section { flex-direction: column; align-items: center; justify-content: center; gap: 1.1em; background: radial-gradient(ellipse at 50% 46%, rgba(40,16,14,.72), rgba(5,4,5,.94) 74%); animation: cx-la .16s; }
  @keyframes cx-la { from { opacity: 0; } }
  #choix h2 { margin: 0; font: 2.6em/1 Pixelta, monospace; letter-spacing: .05em; color: #fff; text-shadow: 0 .08em 0 #000; } #choix h2 + p { margin: -.5em 0 0; color: #d9b9b4; font-weight: 600; }
  .cx-bilan { display: flex; align-items: center; gap: .8em; font-weight: 600; color: #e6dcd5; } .cx-bilan[hidden] { display: none; } .cx-bilan b { font: 3.2em/.9 Pixelta, monospace; color: #ffd24a; text-shadow: 0 .06em 0 #000; } .cx-bilan.C b, .cx-bilan.D b { color: #b9ada6; } .cx-bilan.S b { color: #ff7a3c; }
  .cx-cartes { display: flex; gap: 1.1em; flex-wrap: wrap; justify-content: center; }
  .cx-carte { width: 15.5em; padding: .9em .9em 1em; box-sizing: border-box; font: inherit; color: #f4ece4; text-align: center; background: #1b1716; border: 3px solid #3a322f; border-radius: 4px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: .5em; transition: transform .1s, border-color .1s; animation: cx-monte .28s cubic-bezier(.2,1.5,.4,1) backwards; }
  .cx-carte:nth-child(2) { animation-delay: .05s; } .cx-carte:nth-child(3) { animation-delay: .1s; } @keyframes cx-monte { from { transform: translateY(2.5em) scale(.94); opacity: 0; } }
  .cx-carte.choisi { border-color: #e8473b; background: #2a1c19; transform: translateY(-.5em) scale(1.03); }
  .cx-carte.special { border-color: #b98a1c; background: linear-gradient(#2c2412, #1b1716 45%); } .cx-carte.special.choisi { border-color: #ffd24a; background: #332914; }
  .cx-rare { display: flex; align-items: center; justify-content: center; gap: .4em; width: 100%; margin: -.3em 0 0; font: 1.05em/1 Pixelta, monospace; color: #ffd24a; } .cx-carte .cx-quoi { margin: 0; font-size: .86em; line-height: 1.3; font-weight: 600; color: #ffe9b0; }
  .cx-carte > canvas { width: 100%; height: 7.4em; object-fit: contain; image-rendering: pixelated; } .cx-carte h3 { margin: 0; font: 1.35em/1.1 Pixelta, monospace; min-height: 2.2em; display: flex; align-items: center; }
  .cx-ligne { display: flex; align-items: center; justify-content: space-between; width: 100%; font-size: .88em; font-weight: 600; color: #cbbfb8; } .cx-ligne span { display: flex; gap: 1px; }
  .cx-ligne .eteint { opacity: .2; filter: grayscale(1); } .cx-tresors { display: flex; gap: .5em; flex-wrap: wrap; justify-content: center; min-height: 1.9em; } .cx-tresors i { display: flex; align-items: center; gap: .25em; font-style: normal; font-size: .82em; font-weight: 700; color: #ffd24a; }
  @media (max-height: 520px), (max-width: 620px) { #choix section { gap: .5em; } #choix h2 { font-size: 1.7em; } .cx-carte { width: 11em; padding: .5em; font-size: 12px; gap: .25em; } .cx-carte > canvas { height: 5em; } .cx-carte h3 { min-height: 1.2em; } }
`;
const TOUCHES = { Enter: 'ok', Space: 'ok', KeyE: 'ok', ArrowLeft: 'gauche', ArrowRight: 'droite', KeyA: 'gauche', KeyQ: 'gauche', KeyD: 'droite', Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };

// Le morceau vu du ciel, tourné comme à l'écran.
function vignette(map, m) {
  const [c0, r0, c1, r1] = m.rect, l = c1 - c0, h = r1 - r0, plan = document.createElement('canvas'); plan.width = l; plan.height = h;
  const x = plan.getContext('2d'), im = x.createImageData(l, h), g = (map.neuf || map).grid;
  for (let r = 0; r < h; r++) for (let c = 0; c < l; c++) { const k = (r + r0) * map.cols + c + c0, i = (r * l + c) * 4, q = COULEURS[g[k]] || COULEURS[6]; im.data[i] = q[0]; im.data[i + 1] = q[1]; im.data[i + 2] = q[2]; im.data[i + 3] = m.etude.D[k] ? 40 : 255; }
  x.putImageData(im, 0, 0);
  const cv = document.createElement('canvas'), e = 4, n = (l + h) * Math.SQRT1_2; cv.width = Math.ceil(n * e); cv.height = Math.ceil(n * e / 2); const y = cv.getContext('2d'); y.imageSmoothingEnabled = false;
  y.setTransform(e * Math.SQRT1_2, e * Math.SQRT1_2 / 2, -e * Math.SQRT1_2, e * Math.SQRT1_2 / 2, h * Math.SQRT1_2 * e, 0); y.drawImage(plan, 0, 0); return cv;
}

export function createChoixEcran(parent = document.body, opts = {}) {
  const manette = opts.manette || createManetteMenu(), fenetre = opts.fenetre || globalThis, son = opts.son || (() => {}), appel = nom => { if (opts[nom]) opts[nom](); };
  if (!document.getElementById('choix-style')) { const s = document.createElement('style'); s.id = 'choix-style'; s.textContent = CSS; document.head.append(s); }
  const racine = document.createElement('div'); racine.id = 'choix'; racine.className = 'menu' + (opts.tactile ? ' doigt' : ''); racine.hidden = true; racine.innerHTML = '<section role="dialog" aria-modal="true" aria-label="Choisir la suite"><h2>PAR OÙ ALLER ?</h2><p></p><div class="cx-bilan" hidden><b></b><span></span></div><div class="cx-cartes"></div></section>'; parent.append(racine);
  const cartes = racine.querySelector('.cx-cartes'), sous = racine.querySelector('p'), note = racine.querySelector('.cx-bilan'); let choix = null, rang = 0, t = 0, demandes = [], reprise = false;
  const el = (nom, classe, texte) => { const n = document.createElement(nom); if (classe) n.className = classe; if (texte) n.textContent = texte; return n; };
  const marquer = () => { [...cartes.children].forEach((b, i) => b.classList.toggle('choisi', i === rang)); };
  function montrer(state) {
    const r = state.rogue; rang = 0; t = 0; demandes = []; cartes.textContent = ''; sous.textContent = r.rang + 1 === RANGS ? 'Dernière étape : le pick-up blindé vous y attend' : `Étape ${r.rang + 1} sur ${RANGS}`; note.hidden = !r.bilan; if (r.bilan) { note.className = `cx-bilan ${r.bilan.note}`; note.firstChild.textContent = r.bilan.note; note.lastChild.textContent = texteBilan(r.bilan); }
    choix.options.forEach((m, i) => {
      const s = SPECIAUX[m.special], b = el('button', s ? 'cx-carte special' : 'cx-carte'); b.type = 'button'; b.tabIndex = -1; b.dataset.n = i;
      if (s) { const x = el('div', 'cx-rare'); x.append(icone(s.icone, 24), s.nom); b.append(x); }
      b.append(vignette(state.map, m), el('h3', '', m.nom)); if (s) b.append(el('p', 'cx-quoi', s.texte));
      for (const [mot, n, ic] of [[DANGER[m.danger], m.danger, 'crane'], [`Butin ${BUTIN[m.butin].toLowerCase()}`, m.butin, 'coffre']]) { const l = el('div', 'cx-ligne'), s = el('span'); for (let k = 1; k <= 3; k++) { const c = icone(ic, 21); if (k > n) c.classList.add('eteint'); s.append(c); } l.append(el('b', '', mot), s); b.append(l); }
      const q = el('div', 'cx-tresors'); for (const x of m.noir ? [...m.tresors, 'noir'] : m.tresors) if (TRESOR[x]) { const c = el('i'); c.append(icone(TRESOR[x][0], 21), TRESOR[x][1]); q.append(c); } b.append(q); cartes.append(b);
    });
    marquer(); racine.hidden = false; manette.oublier(); appel('surOuvrir');
  }
  function cacher() { choix = null; racine.hidden = true; demandes = []; appel('surFermer'); }
  racine.addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('[data-n]'); if (b) { demandes.push(+b.dataset.n, 'ok'); } });
  racine.addEventListener('pointermove', e => { const b = e.target.closest('[data-n]'); if (b && e.pointerType === 'mouse' && +b.dataset.n !== rang) { rang = +b.dataset.n; marquer(); } });
  for (const g of ['contextmenu', 'mousedown']) racine.addEventListener(g, e => e.preventDefault());
  fenetre.addEventListener('keydown', e => { if (!choix || opts.enJeu && !opts.enJeu()) return; if (e.code === 'KeyP' || e.code === 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); const a = TOUCHES[e.code]; if (a === undefined || e.repeat) return; demandes.push(a); if (typeof a === 'number') demandes.push('ok'); }, true);
  return {
    get ouverte() { return !!choix; },
    pause() { reprise = true; },
    fermer() { if (choix) cacher(); },
    sync(state, dt) {
      const lues = manette.lire(dt), l = reprise ? [] : [...lues], voulu = state.rogue && !state.over ? state.rogue.choix : null; reprise = false;
      if (voulu !== choix) { if (!voulu) { cacher(); return; } choix = voulu; montrer(state); return; }
      if (!choix) return;
      t += dt; l.push(...demandes.splice(0)); if (t < .25) return;   // il courait encore : pas de choix par mégarde
      const n = choix.options.length;
      for (const a of l) {
        if (typeof a === 'number') { if (a < n) { rang = a; marquer(); } else return; }
        else if (a === 'gauche' || a === 'droite') { rang = (rang + (a === 'droite' ? 1 : n - 1)) % n; marquer(); son('option'); }
        else if (a === 'ok') { const id = choix.options[rang].id; son('refermer'); cacher(); choisir(state, id); return; }
      }
    },
  };
}
