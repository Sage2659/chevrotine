// L'écran « Préparer le duel », entre le choix du mode et la partie (menu.js) : la carte, le nombre d'éliminations, la tenue et le viseur de chacun.
//   createDuelEcran({ el, bouton, option, vignette, cartes, reglages, pied }) → {
//     n, rangs, defaut, ouvrir({ carte, aDeux, look }), changer(clé, sens), onglet(n), autre(), hasard(), look() (celui du joueur 1), apercu() (celui qui est montré), carte(), tick(dt) }
//   option(clé, nom, valeurs) : une ligne ◀ valeur ▶ du menu ; les clés d'ici commencent par « duel. » (menu.js : changerOption). reglages : reglagesDuel.js, écrit à chaque changement.
import { LOOK_OPTS, TENUES, lookJoueur2 } from './render/look.js';
import { dessinerReticule, dessinerTouche, RETICULE_OPTS } from './render/reticule.js';
import { COULEURS_DUEL } from './render/duel.js';
import { BUTS } from './reglagesDuel.js';

export const CSS_DUEL = `
  .m-duel .m-panneau.m-panneau { width: 48em; max-width: 100%; padding: 1.4em 1.8em 1.6em; } .m-duel .m-option { margin: .4em 0; }
  .m-duel-haut { display: grid; grid-template-columns: 15em 1fr; gap: 0 1.4em; align-items: center; } .m-duel-haut img { display: block; width: 100%; height: 8em; object-fit: cover; border-radius: .5em; } .m-duel-haut .m-option { grid-template-columns: 6.5em 2.4em 1fr 2.4em; }
  .m-duel-lieu { margin: 0 .6em .2em; color: var(--doux); font-size: .92em; }
  .m-onglets { display: flex; gap: .5em; margin: 1.1em 0 .5em; } .m-onglets .m-bouton { flex: 1 1 0; } .m-onglets [aria-selected=true] { background: rgba(232,71,59,.2); box-shadow: inset 0 0 0 2px var(--accent); } .m-onglets .m-bouton:focus { box-shadow: inset 0 0 0 2px var(--accent), 0 0 0 2px #fff; }
  .m-duel-corps { display: grid; grid-template-columns: 1fr 1fr; gap: 0 1.4em; } .m-duel-corps .m-option { grid-template-columns: 4.8em 2em 1fr 2em; } .m-duel-corps .m-note { grid-column: 1 / 3; }
  .m-essai { display: block; width: 100%; height: 5.2em; margin: .4em 0; border-radius: .5em; background: #2c2a28 center 62% / cover; }
  @media (max-aspect-ratio: 4/3) { .m-duel .m-panneau.m-panneau { width: 100%; padding: 1em 1.2em; } .m-duel-haut img { height: 6.4em; } }
  @media (max-width: 560px) { .m-duel-haut, .m-duel-corps { grid-template-columns: 1fr; } .m-duel-haut img { height: 5em; } .m-duel-corps .m-note { grid-column: 1; } }
  .doigt .m-duel .m-option { margin: .2em 0; grid-template-columns: 4.6em 40px 1fr 40px; } .doigt .m-duel .m-panneau { width: 50em; } .doigt .m-duel .m-rangee { position: sticky; bottom: 0; padding: .5em 0; background: #100d0d; }
`;
const pris = (l, v, sens) => { const i = l.findIndex(x => x[0] === v); return l[(i + sens + l.length) % l.length][0]; };

export function createDuelEcran({ el, bouton, option, vignette, cartes, reglages, pied }) {
  const lieux = cartes.map(c => [c.id, c.nom]), oCarte = option('duel.carte', 'Carte', lieux), oBut = option('duel.but', 'Victoire', BUTS.map(n => [n, `${n} éliminations`]));
  const oLook = LOOK_OPTS.map(([k, nom, v]) => ({ k, ...option('duel.look.' + k, nom, v) })), oVise = RETICULE_OPTS.map(([k, nom, v]) => ({ k, ...option('duel.viseur.' + k, nom, v) }));
  const onglets = [0, 1].map(n => { const b = bouton('onglet', ''); b.dataset.n = n; b.setAttribute('role', 'tab'); return b; }), image = vignette(cartes[0].id), detail = el('p.m-duel-lieu'), essai = el('canvas.m-essai'), note = el('p.m-note');
  const lancer = bouton('lancer', 'LANCER LE DUEL', '.fort'), hasard = bouton('hasard', 'AU HASARD'), retour = bouton('retour', 'RETOUR'), viser = el('div', {}, essai, ...oVise.map(o => o.n)), barre = el('div.m-onglets', {}, ...onglets); barre.setAttribute('role', 'tablist');
  const n = el('section.m-look.m-duel', { ecran: 'duel' }, el('div.m-panneau', {}, el('h2', {}, 'PRÉPARER LE DUEL'),
    el('div.m-duel-haut', {}, image, el('div', {}, detail, oCarte.n, oBut.n)), barre, el('div.m-duel-corps', {}, el('div', {}, ...oLook.map(o => o.n)), viser, note), el('div.m-rangee', {}, lancer, hasard, retour)), pied);
  let carte = cartes[0].id, aDeux = false, j = 0, t = 0; const looks = [null, null];
  const look = () => looks[j] || lookJoueur2(looks[0]), vise = () => reglages.viseur(j);
  function maj() {
    const c = cartes.find(q => q.id === carte), l = look(), r = vise(), T = TENUES[l.outfit]; oCarte.montrer(carte); oBut.montrer(reglages.but()); image.src = vignette(carte).src; detail.textContent = c.detail;
    for (const o of oLook) o.montrer(l[o.k]); for (const o of oVise) o.montrer(r[o.k]);
    onglets[1].textContent = aDeux ? 'JOUEUR 2' : 'ADVERSAIRE'; onglets[0].textContent = aDeux ? 'JOUEUR 1' : 'VOUS'; onglets.forEach((b, i) => b.setAttribute('aria-selected', String(i === j)));
    viser.hidden = j === 1 && !aDeux; essai.style.backgroundImage = `linear-gradient(rgba(10,8,9,.25), rgba(10,8,9,.25)), url("${image.src}")`;   // l'ordinateur n'a pas de viseur
    note.textContent = T.masque ? 'Le masque cache la barbe et les cheveux courts.' : T.couvre ? 'Le casque cache la coupe, sauf les cheveux longs.' : '';
  }
  const garder = l => { looks[j] = l; if (j) reglages.changer({ look2: l }); };
  return {
    n, defaut: lancer, rangs: [[oCarte.n], [oBut.n], onglets, ...oLook.map(o => [o.n]), ...oVise.map(o => [o.n]), [lancer, hasard, retour]],
    ouvrir(o) { carte = o.carte; aDeux = !!o.aDeux; j = 0; looks[0] = { ...o.look }; looks[1] = reglages.look2(); maj(); },
    changer(cle, sens) {
      const [, quoi, k] = cle.split('.');
      if (quoi === 'carte') carte = pris(lieux, carte, sens); else if (quoi === 'but') { const v = BUTS.indexOf(reglages.but()); reglages.changer({ but: BUTS[(v + sens + BUTS.length) % BUTS.length] }); }
      else if (quoi === 'look') garder({ ...look(), [k]: pris(LOOK_OPTS.find(o => o[0] === k)[2], look()[k], sens) });
      else { const v = [0, 1].map(i => reglages.viseur(i)); v[j] = { ...v[j], [k]: pris(RETICULE_OPTS.find(o => o[0] === k)[2], v[j][k], sens) }; reglages.changer({ viseurs: v }); t = .5; }
      maj();
    },
    onglet(i) { j = i ? 1 : 0; maj(); return onglets[j]; }, autre() { return this.onglet(1 - j); },
    hasard() { garder(Object.fromEntries(LOOK_OPTS.map(([k, , v]) => [k, v[Math.floor(Math.random() * v.length)][0]]))); maj(); },
    look: () => looks[0], apercu: look, carte: () => carte,
    // Le viseur, à sa vraie taille ; de temps en temps un tir qui porte, pour voir comment il s'ouvre et ce que donne la marque.
    tick(dt) {
      if (viser.hidden) return; t += dt; if (t > 2.4) t = 0;
      const d = Math.min(2, globalThis.devicePixelRatio || 1), l = essai.clientWidth, h = essai.clientHeight; if (!l) return; if (essai.width !== Math.round(l * d) || essai.height !== Math.round(h * d)) { essai.width = Math.round(l * d); essai.height = Math.round(h * d); }
      const ctx = essai.getContext('2d'), r = vise(); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, l, h);
      dessinerReticule(ctx, l / 2, h / 2, 5.6 + (r.ouverture === 'fixe' || t < 1.4 ? 0 : 3.8 * Math.exp(-3.2 * (t - 1.4))), r, { couleur: aDeux ? COULEURS_DUEL[j] : undefined }); if (t >= 1.4) dessinerTouche(ctx, l / 2, h / 2, 7, t - 1.4, false);
    },
  };
}
