// Affichage du mode duel (sim/duel.js), par-dessus le HUD : score en haut, éliminations à droite, arme et couteau, retour en jeu.
//   createDuelHud(parent, { invite(p) → nom de la touche de ramassage de ce joueur }) → { handle(events, state), update(state, dt, view), montrer(oui), reset() }
//   nomsDuel(state) → [nom du joueur 1, nom de l'autre], selon que l'adversaire est joué par l'ordinateur ou non.
import { WEAPONS } from '../sim/config.js';
import { DUEL } from '../sim/duel.js';
import { aAchever, BAROUD } from '../sim/duelCorps.js';
import { profilArme } from './weaponModels.js';
import { COULEURS_DUEL } from './duel.js';

export const nomsDuel = state => (state.duel.bot ? ['VOUS', 'ADVERSAIRE'] : ['JOUEUR 1', 'JOUEUR 2']);
const FIL_S = 5, FIL_N = 4;
const CSS = `
  .hud-duel { font-family: Rubik, "Segoe UI", system-ui, sans-serif; color: #f4ece4; text-shadow: 0 1px 0 #000, 0 0 6px rgba(0,0,0,.8); pointer-events: none; } .hud-duel[hidden] { display: none; }
  .hud-duel .d-score { position: fixed; z-index: 1; top: 14px; left: 50%; transform: translateX(-50%); display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 0 14px; }
  .hud-duel .d-score span { font-weight: 700; font-size: 13px; letter-spacing: .06em; white-space: nowrap; } .hud-duel .d-score span:first-child { text-align: right; }
  .hud-duel .d-score b { font: 400 40px/1 Pixelta, monospace; } .hud-duel .d-score b i { font-style: normal; } .hud-duel .d-score b u { text-decoration: none; opacity: .5; margin: 0 .3em; }
  .hud-duel .d-score small { grid-column: 1 / 4; text-align: center; font-size: 12px; font-weight: 600; color: #d9b9b4; }
  .hud-duel .d-fil { position: fixed; z-index: 1; top: 16px; right: 22px; display: grid; gap: 5px; justify-items: end; font-weight: 700; font-size: 14px; }
  .hud-duel .d-fil div { display: flex; align-items: center; gap: 9px; padding: 3px 10px; border-radius: 4px; background: rgba(16,13,13,.62); transition: opacity .5s; } .hud-duel .d-fil canvas { height: 15px; width: auto; image-rendering: pixelated; }
  .hud-duel .d-invite { position: fixed; z-index: 1; transform: translate(-50%, -100%); padding: 5px 11px; border-radius: 5px; background: rgba(16,13,13,.78); font-weight: 700; font-size: 15px; white-space: nowrap; } .hud-duel .d-invite kbd { font: inherit; color: #ffd24a; margin-right: 7px; }
  .hud-duel .d-mort { position: fixed; z-index: 1; left: 50%; top: 62%; transform: translateX(-50%); text-align: center; font-weight: 700; font-size: 17px; } .hud-duel .d-mort i { display: block; width: 190px; height: 5px; margin: 8px auto 0; border-radius: 3px; background: linear-gradient(90deg, #ff6a55 var(--f, 0%), rgba(255,255,255,.2) 0); }
  .hud-duel .d-lame { position: fixed; z-index: 1; right: 22px; bottom: 92px; display: flex; align-items: center; gap: 9px; font-weight: 700; font-size: 13px; color: #d9b9b4; } .hud-duel .d-lame canvas { height: 13px; width: auto; image-rendering: pixelated; } .hud-duel .d-lame.sans { opacity: .4; }
  body.tactile .hud-duel .d-lame { display: none; } body.tactile .hud-duel .d-fil { top: 70px; }
  .hud-duel.deux .d-lame { display: none; } .hud-duel.deux .d-fil { top: 176px; }   /* deux humains : chacun son bloc dans son coin (hudDuo.js) */
  @media (max-width: 700px) { .hud-duel .d-score { top: 8px; } .hud-duel .d-score b { font-size: 28px; } .hud-duel .d-fil { top: 62px; right: 10px; font-size: 12px; } }`;

export function createDuelHud(parent = document.body, { invite = () => 'E' } = {}) {
  if (!document.getElementById('duel-style')) { const s = document.createElement('style'); s.id = 'duel-style'; s.textContent = CSS; document.head.append(s); }
  const el = (nom, classe, dans, texte = '') => { const n = document.createElement(nom); if (classe) n.className = classe; n.textContent = texte; dans.append(n); return n; };
  const racine = el('div', 'hud-duel', parent); racine.hidden = true;
  const score = el('div', 'd-score', racine), noms = [el('span', '', score)], b = el('b', '', score), pts = [el('i', '', b)]; el('u', '', b, '·'); pts.push(el('i', '', b)); noms.push(el('span', '', score)); const but = el('small', '', score);
  COULEURS_DUEL.forEach((c, i) => { noms[i].style.color = pts[i].style.color = c; });
  const fil = el('div', 'd-fil', racine), invites = [0, 1].map(() => { const d = el('div', 'd-invite', racine); d.hidden = true; const k = el('kbd', '', d), t = el('span', '', d); return { d, k, t }; });
  const mort = el('div', 'd-mort', racine), mortTexte = el('span', '', mort), mortJauge = el('i', '', mort), lame = el('div', 'd-lame', racine); mort.hidden = true; lame.append(profilArme('couteau', 3)); const lameTexte = el('span', '', lame);
  const cache = {}, change = (k, v) => (cache[k] === v ? false : (cache[k] = v, true));
  let visible = false, lignes = [];
  return {
    racine,
    montrer(oui) { visible = !!oui; if (!oui) racine.hidden = true; },
    handle(events, state) {
      if (!state.duel) return;
      for (const e of events) if (e.type === 'duelMort') {
        const n = nomsDuel(state), d = el('div', '', fil), a = el('span', '', d, n[e.par]); a.style.color = COULEURS_DUEL[e.par];
        d.append(profilArme(e.weapon === 'lame' || !e.weapon ? 'couteau' : e.weapon, 3)); if (e.weapon === 'lame') el('span', '', d, 'lancé'); el('span', '', d, n[e.n]).style.color = COULEURS_DUEL[e.n];
        lignes.push({ d, t: 0 }); if (lignes.length > FIL_N) lignes.shift().d.remove();
      }
    },
    update(state, dt, view) {
      const D = state.duel; if (change('vu', !!D && visible)) racine.hidden = !(D && visible); if (!D || !visible) return;
      if (change('deux', !D.bot)) racine.classList.toggle('deux', !D.bot);
      if (change('noms', D.bot)) nomsDuel(state).forEach((t, i) => { noms[i].textContent = t; }); if (change('but', D.but)) but.textContent = `Premier à ${D.but}`;
      D.scores.forEach((s, i) => { if (change('s' + i, s)) pts[i].textContent = s; });
      for (const l of lignes.slice()) { l.t += dt; if (l.t > FIL_S) { l.d.remove(); lignes.splice(lignes.indexOf(l), 1); } else if (l.t > FIL_S - .6) l.d.style.opacity = 0; }
      const p = state.joueurs[0];
      state.joueurs.forEach((q, n) => {
        const v = !state.over && !(n && D.bot) && aAchever(state, q), i = invites[n], oui = (!!v || !!q.stand) && !q.aTerre && !q.agonie && !state.over && !(n && D.bot) && D.attente <= 0; if (change('i' + n, oui)) i.d.hidden = !oui; if (!oui) return;
        const [x, y] = view.groundToScreen(q.x, q.y, 100); i.d.style.left = `${Math.round(x)}px`; i.d.style.top = `${Math.round(y)}px`;
        const quoi = v ? 'Achever' : WEAPONS[q.stand].name; if (change('t' + n, quoi + invite(q))) { i.k.textContent = invite(q); i.t.textContent = quoi; }
      });
      const m = (p.aTerre || !!p.agonie) && !state.over && D.finT < 0; if (change('mort', m)) mort.hidden = !m;
      if (m) { const t = p.agonie ? 'Vous êtes à terre : rampez' : 'De retour dans un instant'; if (change('mortT', t)) mortTexte.textContent = t; mortJauge.style.setProperty('--f', `${Math.round((p.agonie ? p.agonie.t / BAROUD.duree : 1 - p.retourT / DUEL.retour) * 100)}%`); }
      const la = p.arsenal.couteau.unlocked, dit = p.lameSienne && p.lameAutre ? 'COUTEAU ×2' : la ? 'COUTEAU' : D.lames.some(l => l.prop === p.n) ? 'COUTEAU LANCÉ' : 'COUTEAU PRIS'; if (change('lame', dit)) { lame.className = la ? 'd-lame' : 'd-lame sans'; lameTexte.textContent = dit; }
    },
    reset() { fil.textContent = ''; lignes = []; },
  };
}
