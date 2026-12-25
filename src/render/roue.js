// La roue des armes à l'écran : ouverte tant que Y est tenu (sim/input.js), le stick droit ou la souris montre une arme, relâcher la prend.
//   createRoue(parent, { place, son(nom) }) → { ouverte, lire(state, p, cmd), fermer() }
//   lire, une fois par image, avant la simulation : à la fermeture, cmd.arme = l'arme montrée (rien de montré, ou arme vide : rien ne change).
//   place : 'milieu', ou 'gauche' et 'droite' à deux joueurs.
import { choixRoue, secteur } from '../sim/roue.js';
import { enMain } from '../sim/grenades.js';
import { WEAPONS } from '../sim/config.js';
import { reglee } from '../sim/ameliorations.js';
import { profilArme } from './weaponModels.js';
import { texteMunitions } from './hud.js';

const R = 200, TROU = 82, ECART = .018, ICONE = 143;   // rayons (unités du dessin, 400 de large), espace entre deux parts (rad), place des images
const CSS = `
  .roue { position: fixed; z-index: 2; top: 50%; width: min(64vmin, 520px); aspect-ratio: 1; transform: translate(-50%, -50%); pointer-events: none; font: 600 clamp(11px, 1.9vmin, 16px)/1.25 Rubik, "Segoe UI", system-ui, sans-serif; color: #f4ece4; }
  .roue[hidden] { display: none; } .roue.milieu { left: 50%; } .roue.gauche { left: 27%; width: min(46vw, 56vmin); } .roue.droite { left: 73%; width: min(46vw, 56vmin); }
  .roue svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .roue path { fill: rgba(16,13,13,.8); stroke: rgba(244,236,228,.16); stroke-width: 1.5; } .roue path.tenue { stroke: rgba(244,236,228,.6); } .roue path.montree { fill: #c43a30; stroke: #ffd9d4; }
  .roue path.vide { fill: rgba(16,13,13,.5); } .roue path.vide.montree { fill: rgba(90,60,58,.85); stroke: rgba(244,236,228,.3); } .roue circle { fill: rgba(16,13,13,.86); }
  .roue canvas { position: absolute; transform: translate(-50%, -50%); object-fit: contain; image-rendering: pixelated; filter: drop-shadow(0 2px 2px rgba(0,0,0,.6)); } .roue canvas.vide { opacity: .3; }
  .roue div { position: absolute; left: 50%; top: 50%; width: 36%; transform: translate(-50%, -50%); text-align: center; text-shadow: 0 1px 2px #000; } .roue b { display: block; font-weight: 800; } .roue i { font-style: normal; color: #cbbdb8; }
`;
const NS = 'http://www.w3.org/2000/svg', svg = (nom, attributs) => { const n = document.createElementNS(NS, nom); for (const k in attributs) n.setAttribute(k, attributs[k]); return n; };
function part(i, n) {
  const m = i / n * Math.PI * 2, d = Math.PI / n, p = (r, a) => `${(R + r * Math.sin(a)).toFixed(1)} ${(R - r * Math.cos(a)).toFixed(1)}`, g = d > Math.PI / 2 ? 1 : 0, e = ECART * R / TROU;
  return `M${p(R, m - d + ECART)}A${R} ${R} 0 ${g} 1 ${p(R, m + d - ECART)}L${p(TROU, m + d - e)}A${TROU} ${TROU} 0 ${g} 0 ${p(TROU, m - d + e)}Z`;
}
// Ce qu'il en reste, sous le nom.
export function resteDe(state, p, o) {
  if (o.id === 'grenade') { const S = p.specials && p.specials[0]; return `×${S ? S.n : p.grenades || 0}`; }
  const a = (p.arsenal || state.arsenal)[o.id], w = reglee(WEAPONS[o.id], a);
  return w.type === 'melee' ? texteMunitions(w, a)[1].trim() : texteMunitions(w, a).join('');
}

export function createRoue(parent = document.body, { place = 'milieu', son = () => {} } = {}) {
  if (!document.getElementById('roue-style')) { const s = document.createElement('style'); s.id = 'roue-style'; s.textContent = CSS; document.head.append(s); }
  const racine = document.createElement('div'); racine.className = 'roue ' + place; racine.hidden = true; parent.append(racine);
  let liste = null, montree = -1, parts = [], nom, reste;
  function ouvrir(state, p) {
    liste = choixRoue(state, p); montree = -1; const n = liste.length, dessin = svg('svg', { viewBox: `0 0 ${R * 2} ${R * 2}` }), tenue = enMain(p), images = [];
    parts = liste.map((o, i) => { const t = svg('path', { d: part(i, n) }); t.classList.toggle('tenue', o.id === tenue); t.classList.toggle('vide', !o.ok); dessin.append(t); return t; });
    dessin.append(svg('circle', { cx: R, cy: R, r: TROU - 5 }));
    for (const [i, o] of liste.entries()) {
      const a = i / n * Math.PI * 2, c = profilArme(o.id, 4), large = Math.min(24, 88 / n + 8); c.classList.toggle('vide', !o.ok);
      c.style.cssText = `left:${50 + ICONE / R * 50 * Math.sin(a)}%;top:${50 - ICONE / R * 50 * Math.cos(a)}%;width:${o.id === 'grenade' ? large * .45 : large}%;height:12%`; images.push(c);
    }
    const milieu = document.createElement('div'); nom = document.createElement('b'); reste = document.createElement('i'); milieu.append(nom, reste);
    racine.replaceChildren(dessin, ...images, milieu); ecrire(state, p, liste.findIndex(o => o.id === tenue)); racine.hidden = false; son('option');
  }
  function ecrire(state, p, i) { const o = liste[i]; nom.textContent = o ? o.nom : ''; reste.textContent = o ? resteDe(state, p, o) : ''; }
  function fermer() { liste = null; montree = -1; racine.hidden = true; }
  return {
    racine, fermer,
    get ouverte() { return !!liste; },
    lire(state, p, cmd) {
      if (!cmd.roue) { if (liste) { const o = liste[montree]; if (o && o.ok) cmd.arme = o.id; fermer(); } return; }
      if (!liste) ouvrir(state, p);
      if (!cmd.roueDir) return;                      // stick revenu au centre : la dernière arme montrée reste
      const i = secteur(cmd.roueDir, liste.length); if (i === montree) return;
      montree = i; parts.forEach((t, k) => t.classList.toggle('montree', k === i)); ecrire(state, p, i); son('survol');
    },
  };
}
