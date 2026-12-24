// Un niveau gagné (sim/progres.js) : trois bonus proposés, un seul à prendre. La partie est arrêtée.
//   createPrimeEcran(parent, { manette, tactile, enJeu(), surOuvrir(), surFermer(), son(nom) }) → { ouverte, sync(state, dt), pause(), fermer() }
// Mêmes gestes que le choix du quartier (choixEcran.js) : gauche et droite puis A, Entrée ou Espace ; 1, 2, 3 ; un clic ou un doigt.
import { createManetteMenu } from './menu.js';
import { BONUS, bonus, choisirPrime } from './sim/progres.js';
import { icone } from './render/icones.js';

const CSS = `
  #prime section { flex-direction: column; align-items: center; justify-content: center; gap: 1.1em; background: radial-gradient(ellipse at 50% 46%, rgba(34,24,6,.84), rgba(5,4,5,.92) 74%); animation: pr-la .14s; }
  @keyframes pr-la { from { opacity: 0; } }
  #prime h2 { margin: 0; font: 2.6em/1 Pixelta, monospace; letter-spacing: .05em; color: #ffd24a; text-shadow: 0 .08em 0 #000; } #prime h2 + p { margin: -.5em 0 0; color: #e6d6b4; font-weight: 600; }
  .pr-cartes { display: flex; gap: 1em; flex-wrap: wrap; justify-content: center; }
  .pr-carte { width: 13.5em; padding: 1.1em .9em 1em; box-sizing: border-box; font: inherit; color: #f4ece4; text-align: center; background: #1b1716; border: 3px solid #3a322f; border-radius: 4px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: .55em; transition: transform .1s, border-color .1s; animation: pr-monte .26s cubic-bezier(.2,1.5,.4,1) backwards; }
  .pr-carte:nth-child(2) { animation-delay: .05s; } .pr-carte:nth-child(3) { animation-delay: .1s; } @keyframes pr-monte { from { transform: translateY(2.5em) scale(.94); opacity: 0; } }
  .pr-carte.choisi { border-color: #ffd24a; background: #2a2314; transform: translateY(-.5em) scale(1.03); }
  .pr-carte canvas { width: 4.6em; height: 4.6em; image-rendering: pixelated; } .pr-carte h3 { margin: 0; font: 1.35em/1.1 Pixelta, monospace; } .pr-carte p { margin: 0; font-size: .92em; line-height: 1.3; font-weight: 500; color: #d8ccc2; min-height: 3.9em; } .pr-carte small { font-weight: 700; color: #ffd24a; min-height: 1.2em; }
  @media (max-height: 520px), (max-width: 620px) { #prime section { gap: .5em; } #prime h2 { font-size: 1.7em; } .pr-carte { width: 11em; padding: .5em; font-size: 12px; gap: .25em; } .pr-carte canvas { width: 3em; height: 3em; } .pr-carte p { min-height: 0; } }
`;
const TOUCHES = { Enter: 'ok', Space: 'ok', KeyE: 'ok', ArrowLeft: 'gauche', ArrowRight: 'droite', KeyA: 'gauche', KeyQ: 'gauche', KeyD: 'droite', Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };
const ATTENTE_S = .4;                                // il se battait encore : pas de choix par mégarde

export function createPrimeEcran(parent = document.body, opts = {}) {
  const manette = opts.manette || createManetteMenu(), fenetre = opts.fenetre || globalThis, son = opts.son || (() => {}), appel = nom => { if (opts[nom]) opts[nom](); };
  if (!document.getElementById('prime-style')) { const s = document.createElement('style'); s.id = 'prime-style'; s.textContent = CSS; document.head.append(s); }
  const racine = document.createElement('div'); racine.id = 'prime'; racine.className = 'menu' + (opts.tactile ? ' doigt' : ''); racine.hidden = true;
  racine.innerHTML = '<section role="dialog" aria-modal="true" aria-label="Niveau supérieur"><h2></h2><p>Un bonus, jusqu’à la fin de la partie</p><div class="pr-cartes"></div></section>'; parent.append(racine);
  const cartes = racine.querySelector('.pr-cartes'), titre = racine.querySelector('h2'); let prime = null, rang = 0, t = 0, demandes = [], reprise = false;
  const el = (nom, classe, texte) => { const n = document.createElement(nom); if (classe) n.className = classe; if (texte) n.textContent = texte; return n; };
  const marquer = () => { [...cartes.children].forEach((b, i) => b.classList.toggle('choisi', i === rang)); };
  function montrer(state) {
    const q = state.rogue.progres; rang = 0; t = 0; demandes = []; cartes.textContent = ''; titre.textContent = `NIVEAU ${q.niveau - q.attente + 1}`;
    prime.options.forEach((id, i) => {
      const B = BONUS[id], n = bonus(state, id), b = el('button', 'pr-carte'); b.type = 'button'; b.tabIndex = -1; b.dataset.n = i;
      b.append(icone(B.icone, 72), el('h3', '', B.nom), el('p', '', B.texte), el('small', '', n ? `Rang ${n} → ${n + 1}` : '')); cartes.append(b);
    });
    marquer(); racine.hidden = false; manette.oublier(); appel('surOuvrir');
  }
  function cacher() { prime = null; racine.hidden = true; demandes = []; appel('surFermer'); }
  racine.addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('[data-n]'); if (b) demandes.push(+b.dataset.n, 'ok'); });
  racine.addEventListener('pointermove', e => { const b = e.target.closest('[data-n]'); if (b && e.pointerType === 'mouse' && +b.dataset.n !== rang) { rang = +b.dataset.n; marquer(); } });
  for (const g of ['contextmenu', 'mousedown']) racine.addEventListener(g, e => e.preventDefault());
  fenetre.addEventListener('keydown', e => { if (!prime || opts.enJeu && !opts.enJeu()) return; if (e.code === 'KeyP' || e.code === 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); const a = TOUCHES[e.code]; if (a === undefined || e.repeat) return; demandes.push(a); if (typeof a === 'number') demandes.push('ok'); }, true);
  return {
    get ouverte() { return !!prime; },
    pause() { reprise = true; },
    fermer() { if (prime) cacher(); },
    sync(state, dt) {
      const lues = manette.lire(dt), l = reprise ? [] : [...lues], voulu = state.rogue && !state.over ? state.rogue.prime : null; reprise = false;
      if (voulu !== prime) { if (!voulu) { cacher(); return; } prime = voulu; montrer(state); return; }
      if (!prime) return;
      t += dt; l.push(...demandes.splice(0)); if (t < ATTENTE_S) return;
      const n = prime.options.length;
      for (const a of l) {
        if (typeof a === 'number') { if (a < n) { rang = a; marquer(); } else return; }
        else if (a === 'gauche' || a === 'droite') { rang = (rang + (a === 'droite' ? 1 : n - 1)) % n; marquer(); son('option'); }
        else if (a === 'ok') { const id = prime.options[rang]; cacher(); choisirPrime(state, id); return; }
      }
    },
  };
}
