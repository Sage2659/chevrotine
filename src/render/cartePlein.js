// Mode roguelite : la carte en plein écran (Tab, M, Select), sous le brouillard de guerre. Le jeu continue derrière.
//   createCartePlein(parent, { tactile }) → { basculer(), fermer(), ouverte, draw(state, dt) } ; draw : à chaque image (ne fait rien fermée).
//   tactile : un appui n'importe où la ferme (un pouce déjà posé sur un stick continue de le commander).
// Orientée comme l'écran du jeu (sol tourné de 45°, écrasé de moitié) : le haut de la carte est le haut de l'écran.
// On y voit : ce qui est découvert (state.rogue.vus), les conteneurs vus (grisés une fois fouillés), l'objectif une fois
// repéré, la sortie une fois vue, le héros et sa visée.
import { POLICE_TEXTE, POLICE_TITRE } from './hud.js';
import { texteHeure } from '../sim/rogue.js';
import { etape, missionDe } from '../sim/missions.js';

// Couleur de chaque type de case (arena.js), carte découverte.
const COULEURS = ['#6f6a5e', '#a1714f', '#3a3d42', '#8a7a62', '#4f6b3a', '#2f5c74', '#16181c', '#8d8a82', '#b83a32', '#4a4f2c', '#2f4a24', '#3c5a2a', '#5b4a36', '#a9a294', '#d0632f', '#5f6468', '#b39a62', '#6b7076', '#6d5236', '#8f9698', '#0c0c0e', '#8a5a3a', '#d8a83a'];
const RGB = COULEURS.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
const NOIR = [12, 12, 14];

export function createCartePlein(parent = document.body, { tactile = false } = {}) {
  const fond = document.createElement('div');
  fond.style.cssText = 'position:fixed;inset:0;z-index:30;display:none;background:rgba(8,8,10,.82);touch-action:none;pointer-events:' + (tactile ? 'auto' : 'none');
  const canvas = document.createElement('canvas'); canvas.style.cssText = 'width:100%;height:100%;display:block';
  fond.appendChild(canvas); parent.appendChild(fond);
  const ctx = canvas.getContext('2d'), cases = document.createElement('canvas'), cctx = cases.getContext('2d');
  let ouverte = false, attente = 0, image = null, carte = null;

  function peindreCases(state) {
    const { map } = state, vus = state.rogue.vus;
    if (carte !== map) { carte = map; cases.width = map.cols; cases.height = map.rows; image = cctx.createImageData(map.cols, map.rows); }
    const d = image.data;
    for (let k = 0; k < map.grid.length; k++) {
      const c = vus[k] ? RGB[map.grid[k]] || NOIR : NOIR;
      d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = 255;
    }
    cctx.putImageData(image, 0, 0);
  }

  function dessiner(state) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const { map } = state, r = state.rogue, T = map.tile, cols = map.cols, rows = map.rows;
    peindreCases(state);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    // case (c, r) → écran : u = (c − r) / √2, v = (c + r) / √2 / 2
    const zone = map.zones && map.zones[r.zone], Q = map.morceau && !r.zone && map.morceau.rect, [c0, r0, c1, r1] = Q ? [Math.max(0, Q[0] - 2), Math.max(0, Q[1] - 2), Math.min(cols, Q[2] + 2), Math.min(rows, Q[3] + 2)] : zone ? zone.rect : [0, 0, cols, rows], n = c1 - c0 + r1 - r0;   // carte à étages : la zone où il est
    const largeur = n / Math.SQRT2, hauteur = n / Math.SQRT2 / 2;
    const k = Math.min(W * .9 / largeur, (H - 150) / hauteur), ox = W / 2 - k * (c0 + c1 - r0 - r1) / Math.SQRT2 / 2, oy = 84 + (H - 150 - k * hauteur) / 2 - k * (c0 + r0) / Math.SQRT2 / 2;
    const versEcran = (x, y) => { const c = x / T, l = y / T; return [ox + k * (c - l) / Math.SQRT2, oy + k * (c + l) / Math.SQRT2 / 2]; };
    ctx.save();
    ctx.setTransform(dpr * k / Math.SQRT2, dpr * k / Math.SQRT2 / 2, -dpr * k / Math.SQRT2, dpr * k / Math.SQRT2 / 2, dpr * ox, dpr * oy);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(cases, c0, r0, c1 - c0, r1 - r0, c0, r0, c1 - c0, r1 - r0);
    ctx.restore();
    const vu = (x, y) => { const c = Math.floor(x / T), l = Math.floor(y / T); return c >= c0 && l >= r0 && c < c1 && l < r1 && r.vus[l * cols + c] === 1; };
    // conteneurs vus
    for (const c of state.conteneurs) {
      if (!vu(c.x, c.y) || c.sorte === 'pickup' || c.discret || c.hors) continue;
      const [x, y] = versEcran(c.x, c.y);
      ctx.fillStyle = c.fouille ? 'rgba(120,120,120,.8)' : c.sorte === 'escalier' ? '#5fd0ff' : c.sorte === 'propane' || c.sorte === 'barriere' ? '#ff8a3a' : '#ffd24a';
      ctx.beginPath(); ctx.arc(x, y, c.fouille ? 2.5 : 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const repere = (x, y, texte, couleur) => {
      const [sx, sy] = versEcran(x, y);
      ctx.fillStyle = couleur; ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = `800 13px ${POLICE_TEXTE}`; ctx.fillStyle = '#000'; ctx.fillText(texte, sx + 1, sy - 16); ctx.fillStyle = couleur; ctx.fillText(texte, sx, sy - 17);
    };
    const but = etape(state);
    if (but.cible && !map.issue && (but.sue || vu(but.cible.x, but.cible.y))) repere(but.cible.x, but.cible.y, but.repere, '#ff5a4a');
    if (r.decor && vu(r.decor.x, r.decor.y)) repere(r.decor.x, r.decor.y, r.decor.sorte === 'marchand' ? 'MARCHAND' : 'CONVOI', '#ffd24a');
    if (r.tombe && !r.tombe.prise) repere(r.tombe.x, r.tombe.y, 'VOTRE TOMBE', '#ffd27a');
    for (const a of r.alarmes) if (!a.moteur) repere(a.x, a.y, 'ALARME', '#ffb03a');
    if (vu(map.sortie.x, map.sortie.y) || but.sue && map.issue) repere(map.sortie.x, map.sortie.y, map.issue ? but.repere : missionDe(state).sortie, '#7fe07f');
    // le héros : un triangle vers sa visée (même rotation que l'écran)
    (state.joueurs || [state.player]).forEach((p, j, J) => { const [hx, hy] = versEcran(p.x, p.y), [ax, ay] = versEcran(p.x + Math.cos(p.angle) * T, p.y + Math.sin(p.angle) * T);
    const a = Math.atan2(ay - hy, ax - hx);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(a);
    ctx.fillStyle = J.length < 2 ? '#fff' : j ? '#5fd0ff' : '#ffb347'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore(); });
    // titre et aide
    ctx.font = `40px ${POLICE_TITRE}`; ctx.fillStyle = '#e8473b'; ctx.fillText(zone ? zone.nom : map.nom || 'CARTE', W / 2, 42);
    ctx.font = `600 14px ${POLICE_TEXTE}`; ctx.fillStyle = '#d9b9b4';
    ctx.fillText(`${but.texte}${r.montre ? ` · ${texteHeure(r.heure)}` : ''}${r.abri ? '' : ` · graine ${map.seed}`}`, W / 2, 70);
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText(tactile ? 'Touchez l’écran pour fermer · le jeu continue' : 'Tab, M ou Select : fermer · le jeu continue', W / 2, H - 28);
  }

  if (tactile) fond.addEventListener('pointerdown', e => { e.preventDefault(); api.fermer(); });
  const api = {
    get ouverte() { return ouverte; },
    basculer() { ouverte = !ouverte; fond.style.display = ouverte ? 'block' : 'none'; attente = 0; },
    fermer() { ouverte = false; fond.style.display = 'none'; },
    draw(state, dt) {
      if (!ouverte) return;
      if (!state.rogue) { api.fermer(); return; }
      attente -= dt; if (attente > 0) return;
      attente = .1; dessiner(state);
    },
  };
  return api;
}
