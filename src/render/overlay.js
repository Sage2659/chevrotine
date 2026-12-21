// Calque 2D transparent posé sur la vue 3D : viseur, textes flottants, bannières, repères des derniers
// zombies, minicarte tournée de 45°, et santé des brutes. Lit l'état, ne le modifie jamais.
// Le viseur montre aussi les cartouches du chargeur de l'arme en main, puis l'avancement de la recharge.
//   handle(events, state)        bannières et textes de l'image, AVANT que state.events soit vidé ;
//   draw(state, view, dt, souris) souris : [x, y] en px, ou null (manette : viseur projeté sur le point visé) ;
//                                visee : [x, y, hauteur] monde, utilisée seulement sans souris ;
//   montrer(oui)                 caché derrière un menu ; reprend la taille de la fenêtre en revenant ;
//   resize(w, h), reset(), stats().
// La carte passe par map.id ('city' : palette et cadrage de la ville ; sinon ceux de l'arène).
import { WEAPONS, WEAPON_LIST, TILE } from '../sim/config.js';
import { distancePerdu } from '../sim/game.js';
import { toucheArme } from './hud.js';

const POLICE = '"Segoe UI",system-ui,sans-serif', TAU = Math.PI * 2;
const BORD = 34, HAUT_REPERE = 30;
const VIE_TEXTE = 1.1, MONTEE = 32, MAX_TEXTES = 40, REUNION = 130;
const ORANGE = '#ffb347', VERT = '#7fe07f', JAUNE = '#ffd24a', BLEU = '#8fd0ff', ROUGE = '#ff5a4a';
// Couleurs des cases (ancien:310-318), par valeur de map.grid.
const PALETTES = {
  city: [[47, 47, 42], [132, 82, 62], [80, 82, 90], [118, 114, 106], [61, 107, 53], [45, 95, 138], [30, 31, 36], [108, 109, 114], [150, 70, 60], [40, 72, 36], [28, 84, 32], [52, 98, 44]],
  arene: [[52, 55, 61], [90, 95, 105], [52, 55, 61], [52, 55, 61], [52, 55, 61], [45, 95, 138], [110, 115, 128], [52, 55, 61], [52, 55, 61], [52, 55, 61], [52, 55, 61], [52, 55, 61]],
};
const estVille = map => map.id === 'city';
// Côté de la minicarte, en cases. En ville, la moitié est la distance où un ennemi perdu est déplacé (game.js : LOIN_CASES) : son point
// sort par un bord ; dans les coins, plus éloignés, il s'efface sur les FONDU dernières cases.
const COTE_VILLE = 90, COTE_ARENE = 52, FONDU = 6;
const parMetre = map => (estVille(map) ? 24 : TILE);  // unités de jeu par mètre affiché

// Repères des derniers ennemis de la vague (5 au plus, quand plus aucun ne doit arriver).
// bord : ennemi hors de l'écran, point à 34 px du bord dans sa direction ; sinon position de sa poitrine ; tete : px de là au-dessus de sa tête.
export function lastZombieMarkers(state, view, w, h) {
  const n = state.enemies.length;
  if (state.over || state.inBreak || state.toSpawn > 0 || !n || n > 5) return [];
  const cx = w / 2, cy = h / 2, p = state.player, out = [];
  for (const e of state.enemies) {
    const [x, y] = view.groundToScreen(e.x, e.y, (e.crawl ? 10 : HAUT_REPERE) + (e.z0 || 0)), dx = x - cx, dy = y - cy;
    const m = { x, y, bord: false, tete: e.crawl ? 22 : e.type === 'brute' ? 78 : 40, angle: Math.atan2(dy, dx), metres: Math.round(Math.hypot(e.x - p.x, e.y - p.y) / parMetre(state.map)) };
    if (!(x > BORD && x < w - BORD && y > BORD + 40 && y < h - BORD)) {
      const k = Math.min((cx - BORD) / Math.max(1e-3, Math.abs(dx)), (cy - BORD) / Math.max(1e-3, Math.abs(dy)));
      m.bord = true; m.x = cx + dx * k; m.y = cy + dy * k;
    }
    out.push(m);
  }
  return out;
}

// opts.manette() : la manette est le dernier appareil utilisé (touches nommées dans les bannières). opts.tactile : téléphone, panneaux plus petits.
export function createOverlay(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, temps = 0, fond = null, fondDe = null, fondId, fonds = 0;
  const bannieres = [];
  const textes = Array.from({ length: MAX_TEXTES }, () => ({ x: 0, y: 0, h: 0, vie: 0, texte: '', couleur: '', taille: 0, pts: 0, n: 0, lot: 0 }));   // n, pts, lot : points de n morts réunis, image où ils l'ont été
  let iTexte = 0, lot = 0, visible = true, ville = false;   // ville : carte de l'image en cours

  // Caché, le calque n'a pas de taille à l'écran : il garde la sienne (W, en px de page : canvas.width compte la densité), montrer() la corrige.
  function resize(w = canvas.clientWidth || W || canvas.width, h = canvas.clientHeight || H || canvas.height) {
    W = w; H = h; dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  resize();

  const banniere = (texte, sous, couleur, duree = 2.4) => bannieres.push({ texte, sous, couleur, t: duree, duree });
  function texteFlottant(x, y, texte, couleur, taille, etage = 0) {
    const f = textes[iTexte]; iTexte = (iTexte + 1) % MAX_TEXTES;
    f.x = x; f.y = y; f.h = HAUT_REPERE + etage * 24; f.vie = VIE_TEXTE; f.texte = texte; f.couleur = couleur; f.taille = taille; f.n = 0;
    return f;
  }
  // Points d'un même coup (même image, à moins de REUNION) : un seul texte, au milieu. Au corps à corps, plus haut que le coup.
  function textePoints(e, melee) {
    let f = null;
    for (const t of textes) if (t.n && t.lot === lot && Math.hypot(t.x - e.x, t.y - e.y) < REUNION) { f = t; break; }
    if (!f) { f = texteFlottant(e.x, e.y, '', '#fff', 14, melee ? 2 : 0); f.lot = lot; f.pts = 0; }
    f.n++; f.pts += e.pts; f.x += (e.x - f.x) / f.n; f.y += (e.y - f.y) / f.n; f.texte = `+${f.pts}`;
    if (e.mult > 1) { f.couleur = JAUNE; f.taille = 17; }
  }

  function cadre(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  // Fond de la minicarte : une case = un pixel, construit une fois par carte.
  function preparerFond(map) {
    if (fondDe === map.grid && fondId === map.id) return;
    fondDe = map.grid; fondId = map.id; fonds++;
    fond = document.createElement('canvas'); fond.width = map.cols; fond.height = map.rows;
    const g = fond.getContext('2d'), img = g.createImageData(map.cols, map.rows), pal = PALETTES[estVille(map) ? 'city' : 'arene'];
    for (let k = 0; k < map.grid.length; k++) { const c = pal[map.grid[k]] || pal[0]; img.data[k * 4] = c[0]; img.data[k * 4 + 1] = c[1]; img.data[k * 4 + 2] = c[2]; img.data[k * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }

  function minicarte(state, x, y, taille) {
    const { map, player: p } = state, T = map.tile, s = taille / (ville ? COTE_VILLE : COTE_ARENE), limite = distancePerdu(state) / T;
    preparerFond(map);
    ctx.fillStyle = 'rgba(12,13,16,.72)'; cadre(x - 4, y - 4, taille + 8, taille + 8, 8); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, taille, taille); ctx.clip();
    ctx.fillStyle = '#16171b'; ctx.fillRect(x, y, taille, taille);
    // tournée de 45° : le haut de la carte est le haut de l'écran
    ctx.translate(x + taille / 2, y + taille / 2); ctx.rotate(Math.PI / 4); ctx.scale(s, s);
    ctx.translate(ville ? -p.x / T : -map.cols / 2, ville ? -p.y / T : -map.rows / 2);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(fond, 0, 0);
    ctx.fillStyle = '#ff4d3d';
    for (const e of state.enemies) {
      const reste = limite - Math.hypot(e.x - p.x, e.y - p.y) / T; if (reste <= 0) continue;
      ctx.globalAlpha = Math.min(1, reste / FONDU); ctx.fillRect(e.x / T - 1.5 / s, e.y / T - 1.5 / s, 3 / s, 3 / s);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = JAUNE;
    for (const c of state.pickups) ctx.fillRect(c.x / T - 2 / s, c.y / T - 2 / s, 4 / s, 4 / s);
    ctx.translate(p.x / T, p.y / T); ctx.rotate(p.angle); ctx.scale(1 / s, 1 / s);
    ctx.fillStyle = '#5fb4ff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (ville) { ctx.fillStyle = '#aab0bd'; ctx.font = `700 10px ${POLICE}`; ctx.fillText('N', x + taille * .9, y + taille * .1); }
  }

  // Panneaux du HUD (hud.js) et minicarte, agrandis du rayon d'un repère : un repère n'y est jamais dessiné.
  const petit = !!opts.tactile, M = 24, tailleCarte = () => (petit ? 88 : Math.max(110, Math.min(170, Math.min(W, H) * .2)));
  const hautCarte = () => (petit ? (ville ? 78 : 54) : ville ? 112 : 78);        // en ville, le nom de la rue est au-dessus
  const surPanneau = (x, y) => petit ? y > H - 66 - M || y < 48 + M || y < hautCarte() + tailleCarte() + M && x < 18 + tailleCarte() + M || y < 102 + M && x > W - 178 - M
    : y > H - 80 - M || (y < 64 + M && Math.abs(x - W / 2) < 110 + M) || (y < (ville ? 98 : 64) + M && x < 264 + M)
    || (y < hautCarte() + 4 + tailleCarte() + M && x < 22 + tailleCarte() + M) || (y < 182 + M && x > W - 234 - M);

  function reperes(state, view) {
    const l = lastZombieMarkers(state, view, W, H), pouls = .65 + .35 * Math.sin(temps * 6);
    for (const m of l) {
      ctx.save();
      if (!m.bord) {
        ctx.translate(m.x, m.y - m.tete - 4 * Math.sin(temps * 6));
        ctx.fillStyle = `rgba(255,80,60,${pouls})`; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(8, -10); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        // du bord vers le centre, jusqu'à sortir des panneaux
        let x = m.x, y = m.y;
        for (let k = 0; k < 80 && surPanneau(x, y); k++) { x -= Math.cos(m.angle) * 5; y -= Math.sin(m.angle) * 5; }
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); ctx.fill();
        ctx.rotate(m.angle); ctx.fillStyle = `rgba(255,80,60,${pouls})`;
        ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(19, -9); ctx.lineTo(19, 9); ctx.closePath(); ctx.fill();
        ctx.rotate(-m.angle); ctx.fillStyle = '#fff'; ctx.font = `700 12px ${POLICE}`; ctx.fillText(`${m.metres} m`, 0, 0);
      }
      ctx.restore();
    }
  }

  // Repères attachés au monde.
  function monde(state, view) {
    for (const e of state.enemies) {
      if (e.type !== 'brute' || !(e.hp < e.max)) continue;
      const [x, y] = view.groundToScreen(e.x, e.y, 108 + (e.z0 || 0));
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 22, y, 44, 6);
      ctx.fillStyle = '#e04a3a'; ctx.fillRect(x - 21, y + 1, 42 * Math.max(0, e.hp / e.max), 4);
    }
  }

  function viseur(state, x, y) {
    const w = WEAPONS[state.player.weapon], a = state.arsenal[w.id], g = 6 + Math.max(0, a.cd) * 20;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath();
    ctx.moveTo(x - g - 7, y); ctx.lineTo(x - g, y); ctx.moveTo(x + g, y); ctx.lineTo(x + g + 7, y);
    ctx.moveTo(x, y - g - 7); ctx.lineTo(x, y - g); ctx.moveTo(x, y + g); ctx.lineTo(x, y + g + 7);
    ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#ff9f2e'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    if (w.mag) chargeur(x, y, w, a);
  }
  // Recharge : un cercle qui se referme. Sinon une cartouche par coup prêt, à droite sous le viseur.
  function chargeur(x, y, w, a) {
    if (a.reloadT > 0) {
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(x, y, 21, 0, TAU); ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = ORANGE; ctx.beginPath(); ctx.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - a.reloadT / w.reload)); ctx.stroke();
      return;
    }
    for (let i = 0; i < w.mag; i++) {
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x + 11 + i * 8, y + 9, 7, 12);
      ctx.fillStyle = i < a.mag ? ORANGE : 'rgba(160,166,178,.55)'; ctx.fillRect(x + 12 + i * 8, y + 10, 5, 10);
    }
  }

  function dessinerBanniere(b) {
    const p = 1 - b.t / b.duree, a = Math.max(0, Math.min(1, p * 6, b.t * 2.5)), y = H * .28 - (1 - Math.min(1, p * 6)) * 20;
    ctx.globalAlpha = a;
    const k = Math.min(1, W / 640);
    ctx.font = `900 ${46 * k}px ${POLICE}`; ctx.fillStyle = '#000'; ctx.fillText(b.texte, W / 2 + 3, y + 3); ctx.fillStyle = b.couleur; ctx.fillText(b.texte, W / 2, y);
    if (b.sous) { ctx.font = `700 ${Math.max(13, 20 * k)}px ${POLICE}`; ctx.fillStyle = '#000'; ctx.fillText(b.sous, W / 2 + 2, y + 40 * k + 2); ctx.fillStyle = '#fff'; ctx.fillText(b.sous, W / 2, y + 40 * k); }
    ctx.globalAlpha = 1;
  }

  return {
    resize,
    montrer(oui) { if (visible === !!oui) return; visible = !!oui; canvas.style.display = visible ? '' : 'none'; if (visible) resize(); },
    handle(events, state) {
      lot++;
      let melee = false; for (let i = 0; i < events.length; i++) if (events[i].type === 'swing') melee = true;
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (e.type === 'score') textePoints(e, melee);
        else if (e.type === 'pickup') e.textes.forEach((t, k) => texteFlottant(e.x, e.y, t, /santé/.test(t) ? VERT : /[a-z]/i.test(t) ? BLEU : JAUNE, 16, k));
        else if (e.type === 'wave') banniere(`VAGUE ${e.n}`, e.n === 1 ? (estVille(state.map) ? 'Ils arrivent de toutes les rues' : 'Ils arrivent par les portes') : `${state.toSpawn} ennemis`, ORANGE);
        else if (e.type === 'start') banniere('BRESSUIRE', '28 rue Duguesclin · tenez bon', ORANGE, 3.2);
        else if (e.type === 'waveEnd') banniere('VAGUE TERMINÉE', `Bonus +${e.bonus}`, VERT, 2.6);
        else if (e.type === 'laserNiveau') {
          const sous = e.niveau === 1 ? (state.laser.actif ? 'Obtenue' : 'Obtenue, mais éteinte') : `Niveau ${e.niveau} · porte plus loin, tirs plus serrés`;
          banniere(e.niveau === 1 ? 'VISÉE LASER' : 'LASER AMÉLIORÉ', sous + (petit ? (state.laser.actif && e.niveau > 1 ? '' : ' · bouton LASER') : e.niveau === 1 ? ' · touche L ou clic du stick droit' : state.laser.actif ? '' : ` · éteint (${opts.manette && opts.manette() ? 'clic du stick droit' : 'touche L'})`), ROUGE, 3.4);
        } else if (e.type === 'unlock') {
          banniere('NOUVELLE ARME', `${WEAPONS[e.weapon].name}  ·  ${petit ? 'dans la barre du bas' : `touche ${toucheArme(WEAPON_LIST.findIndex(w => w.id === e.weapon))}`}`, VERT, 3);
        }
      }
    },
    draw(state, view, dt, souris = null, visee = null) {
      temps += dt; ville = estVille(state.map);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      monde(state, view);
      for (const f of textes) {
        if (f.vie <= 0) continue;
        f.vie -= dt; f.h += MONTEE * dt;
        if (f.vie <= 0) continue;
        const [x, y] = view.groundToScreen(f.x, f.y, f.h);
        ctx.globalAlpha = Math.min(1, f.vie / VIE_TEXTE * 2); ctx.font = `800 ${f.taille}px ${POLICE}`;
        ctx.fillStyle = '#000'; ctx.fillText(f.texte, x + 1.5, y + 1.5); ctx.fillStyle = f.couleur; ctx.fillText(f.texte, x, y);
      }
      ctx.globalAlpha = 1;
      minicarte(state, petit ? 12 : 18, hautCarte(), tailleCarte());
      reperes(state, view);
      if (state.over) bannieres.length = 0;          // l'écran de fin prend la place
      else if (bannieres.length) {
        const b = bannieres[0]; b.t -= dt;
        if (b.t <= 0) bannieres.shift(); else dessinerBanniere(b);
      }
      if (state.over) return;
      if (souris) viseur(state, souris[0], souris[1]);
      else if (visee) { const [x, y] = view.groundToScreen(visee[0], visee[1], visee[2]); viseur(state, x, y); }
    },
    reset() { bannieres.length = 0; for (const f of textes) f.vie = 0; },
    stats() { return { bannieres: bannieres.map(b => ({ texte: b.texte, sous: b.sous })), textes: textes.reduce((n, f) => n + (f.vie > 0 ? 1 : 0), 0), liste: textes.filter(f => f.vie > 0).map(f => ({ texte: f.texte, x: f.x, h: f.h })), fonds }; },
  };
}
