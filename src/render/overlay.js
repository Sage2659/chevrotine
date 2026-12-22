// Calque 2D transparent posé sur la vue 3D : viseur, textes flottants, bannières, repères des derniers
// zombies et santé des brutes (plus de minicarte). Lit l'état, ne le modifie jamais.
// Le viseur montre aussi les cartouches du chargeur de l'arme en main, puis l'avancement de la recharge.
//   handle(events, state)        bannières et textes de l'image, AVANT que state.events soit vidé ;
//   draw(state, view, dt, souris) souris : [x, y] en px, ou null (manette : viseur projeté sur le point visé) ;
//                                visee : [x, y, hauteur] monde, utilisée seulement sans souris ;
//   montrer(oui)                 caché derrière un menu ; reprend la taille de la fenêtre en revenant ;
//   resize(w, h), reset(), stats().
// La carte passe par map.id ('city' : palette et cadrage de la ville ; sinon ceux de l'arène).
import { WEAPONS, WEAPON_LIST, TILE } from '../sim/config.js';
import { toucheArme, THEME } from './hud.js';
import { VERTICAL } from '../sim/weapons.js';
import { REANIME_S } from '../sim/coop.js';

// Titres (bannières) en Pixelta, textes en Rubik (hud.js : polices déclarées et chargées).
const POLICE = 'Rubik,"Segoe UI",system-ui,sans-serif', TITRE = 'Pixelta,"Segoe UI",monospace', TAU = Math.PI * 2;
const BORD = 34, HAUT_REPERE = 30;
const VIE_TEXTE = 1.1, MONTEE = 32, MAX_TEXTES = 40, REUNION = 130;
const ORANGE = THEME.accent, VERT = '#7fe07f', JAUNE = '#ffd24a', BLEU = '#8fd0ff', ROUGE = '#ff5a4a';
export const COULEUR_J1 = '#ffb347', COULEUR_J2 = '#5fd0ff';   // coopération : viseur et repère de chaque héros
const estVille = map => map.id === 'city';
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
  let W = 0, H = 0, dpr = 1, temps = 0;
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

  // Blocs du HUD (hud.js), agrandis du rayon d'un repère : un repère n'y est jamais dessiné. Téléphone : boutons à droite (tactile.js).
  const petit = !!opts.tactile, M = 24;
  const surPanneau = (x, y) => petit ? y < 50 + M || y > H - 64 - M || x > W - 84 - M
    : (y > H - 110 - M && Math.abs(x - W / 2) < 190 + M) || y > H - 20 || (y < 72 + M && Math.abs(x - W / 2) < 120 + M)
    || (y < (ville ? 60 : 40) + M && x < 250 + M) || (y < 96 + M && x > W - 210 - M);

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

  // p : le héros du viseur (coop : chacun le sien) ; couleur : celle des branches (héros 2 : COULEUR_J2).
  function viseur(state, x, y, p = state.player, couleur = '#fff') {
    const w = WEAPONS[p.weapon], a = (p.arsenal || state.arsenal)[w.id], g = 6 + Math.max(0, a.cd) * 20;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath();
    ctx.moveTo(x - g - 7, y); ctx.lineTo(x - g, y); ctx.moveTo(x + g, y); ctx.lineTo(x + g + 7, y);
    ctx.moveTo(x, y - g - 7); ctx.lineTo(x, y - g); ctx.moveTo(x, y + g); ctx.lineTo(x, y + g + 7);
    ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = couleur; ctx.stroke();
    ctx.fillStyle = '#ff9f2e'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    if (w.mag) chargeur(x, y, w, a);
  }
  // Chargeur : un anneau autour du viseur, une section par coup (double canon : deux moitiés). Pleine : orange ; tirée : grise.
  // En recharge, les sections se remplissent dans l'ordre (cartouche par cartouche : à mesure qu'elles entrent).
  const RAYON_CHARGEUR = 21, ECART_SECTION = .09;   // rad entre deux sections (moins quand il y en a beaucoup)
  function chargeur(x, y, w, a) {
    const n = w.mag, part = TAU / n, ecart = Math.min(ECART_SECTION, part * .25);
    const pleines = a.reloadT > 0 && !w.parCartouche ? a.mag + (Math.min(n, a.ammo) - a.mag) * (1 - a.reloadT / w.reload) : a.mag;
    for (let i = 0; i < n; i++) {
      const d = -Math.PI / 2 + i * part + ecart / 2, f = d + part - ecart, rempli = Math.max(0, Math.min(1, pleines - i));
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(x, y, RAYON_CHARGEUR, d, f); ctx.stroke();
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(160,166,178,.55)'; ctx.beginPath(); ctx.arc(x, y, RAYON_CHARGEUR, d, f); ctx.stroke();
      if (rempli > 0) { ctx.strokeStyle = ORANGE; ctx.beginPath(); ctx.arc(x, y, RAYON_CHARGEUR, d, d + (f - d) * rempli); ctx.stroke(); }
    }
  }

  function dessinerBanniere(b) {
    const p = 1 - b.t / b.duree, a = Math.max(0, Math.min(1, p * 6, b.t * 2.5)), y = H * .28 - (1 - Math.min(1, p * 6)) * 20;
    ctx.globalAlpha = a;
    const k = Math.min(1, W / 640);
    ctx.font = `${52 * k}px ${TITRE}`; ctx.fillStyle = '#000'; ctx.fillText(b.texte, W / 2 + 3, y + 3); ctx.fillStyle = b.couleur; ctx.fillText(b.texte, W / 2, y);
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
        if (e.type === 'score' && (!opts.points || opts.points())) textePoints(e, melee);   // points au-dessus des zombies : réglage du menu
        else if (e.type === 'pickup') e.textes.forEach((t, k) => texteFlottant(e.x, e.y, t, /santé/.test(t) ? VERT : /[a-z]/i.test(t) ? BLEU : JAUNE, 16, k));
        else if (e.type === 'wave' && e.nuee) banniere(`VAGUE ${e.n} · NUÉE`, `${state.toSpawn} ennemis, deux fois plus de zombies`, ROUGE);
        else if (e.type === 'wave') banniere(`VAGUE ${e.n}`, e.n === 1 ? (estVille(state.map) ? 'Ils arrivent de toutes les rues' : 'Ils arrivent par les portes') : `${state.toSpawn} ennemis`, ORANGE);
        else if (e.type === 'joueurATerre') banniere(`JOUEUR ${e.n + 1} À TERRE`, `Restez ${REANIME_S} s près de lui pour le relever`, ROUGE, 3);
        else if (e.type === 'joueurReleve') banniere(`JOUEUR ${e.n + 1} RELEVÉ`, '', VERT, 1.8);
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
    // visee2 : [x, y, hauteur] du héros 2 (coop), ou null.
    draw(state, view, dt, souris = null, visee = null, visee2 = null) {
      temps += dt; ville = estVille(state.map);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      monde(state, view);
      const J = state.joueurs || [state.player], coop = J.length > 1;
      for (const p of J) {
        const cdv = p.cdVertical, w = WEAPONS[p.weapon];
        if (cdv > 0 && w && w.type === 'melee' && !state.over && !p.aTerre) {   // coup vertical pas prêt : un anneau se remplit sous le héros
          const [sx, sy] = view.groundToScreen(p.x, p.y, 0), f = 1 - cdv / VERTICAL.attente;
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(sx, sy, 22, 11, 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = ORANGE; ctx.beginPath(); ctx.ellipse(sx, sy, 22, 11, 0, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
        }
        if (!coop || state.over) continue;
        // à deux : J1 / J2 au-dessus de chacun ; à terre, l'anneau de la réanimation
        const c = p.n ? COULEUR_J2 : COULEUR_J1, [tx, ty] = view.groundToScreen(p.x, p.y, p.aTerre ? 30 : 92 + (p.z0 || 0));
        ctx.font = `800 13px ${POLICE}`; ctx.fillStyle = '#000'; ctx.fillText(`J${p.n + 1}`, tx + 1.5, ty + 1.5); ctx.fillStyle = c; ctx.fillText(`J${p.n + 1}`, tx, ty);
        if (p.aTerre) {
          const [sx, sy] = view.groundToScreen(p.x, p.y, 0), f = Math.min(1, (p.releve || 0) / REANIME_S);
          ctx.lineWidth = 4; ctx.strokeStyle = `rgba(255,80,60,${.5 + .3 * Math.sin(temps * 6)})`; ctx.beginPath(); ctx.ellipse(sx, sy, 34, 17, 0, 0, TAU); ctx.stroke();
          if (f > 0) { ctx.strokeStyle = VERT; ctx.beginPath(); ctx.ellipse(sx, sy, 34, 17, 0, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke(); }
        }
      }
      for (const f of textes) {
        if (f.vie <= 0) continue;
        f.vie -= dt; f.h += MONTEE * dt;
        if (f.vie <= 0) continue;
        const [x, y] = view.groundToScreen(f.x, f.y, f.h);
        ctx.globalAlpha = Math.min(1, f.vie / VIE_TEXTE * 2); ctx.font = `800 ${f.taille}px ${POLICE}`;
        ctx.fillStyle = '#000'; ctx.fillText(f.texte, x + 1.5, y + 1.5); ctx.fillStyle = f.couleur; ctx.fillText(f.texte, x, y);
      }
      ctx.globalAlpha = 1;
      reperes(state, view);
      if (state.over) bannieres.length = 0;          // l'écran de fin prend la place
      else if (bannieres.length) {
        const b = bannieres[0]; b.t -= dt;
        if (b.t <= 0) bannieres.shift(); else dessinerBanniere(b);
      }
      if (state.over) return;
      const p1 = J[0], c1 = coop ? COULEUR_J1 : '#fff';
      if (!p1.aTerre) {
        if (souris) viseur(state, souris[0], souris[1], p1, c1);
        else if (visee) { const [x, y] = view.groundToScreen(visee[0], visee[1], visee[2]); viseur(state, x, y, p1, c1); }
      }
      if (visee2 && coop && !J[1].aTerre) { const [x, y] = view.groundToScreen(visee2[0], visee2[1], visee2[2]); viseur(state, x, y, J[1], COULEUR_J2); }
    },
    reset() { bannieres.length = 0; for (const f of textes) f.vie = 0; },
    stats() { return { bannieres: bannieres.map(b => ({ texte: b.texte, sous: b.sous })), textes: textes.reduce((n, f) => n + (f.vie > 0 ? 1 : 0), 0), liste: textes.filter(f => f.vie > 0).map(f => ({ texte: f.texte, x: f.x, h: f.h })) }; },
  };
}
