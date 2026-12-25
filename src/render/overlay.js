// Calque 2D transparent posé sur la vue 3D : viseur, textes flottants, bannières, repères des derniers
// zombies et santé des brutes (plus de minicarte). Lit l'état, ne le modifie jamais.
// Le viseur : un petit cercle et quatre traits en diagonale ; il s'ouvre quand on court et quand on tire, se remplit pendant la recharge.
//   handle(events, state)        bannières et textes de l'image, AVANT que state.events soit vidé ;
//   draw(state, view, dt, souris) souris : [x, y] en px, ou null (manette : viseur projeté sur le point visé) ;
//                                visee : [x, y, hauteur] monde, utilisée seulement sans souris ;
//   montrer(oui)                 caché derrière un menu ; reprend la taille de la fenêtre en revenant ;
//   resize(w, h), reset(), stats().
// La carte passe par map.id ('city' : palette et cadrage de la ville ; sinon ceux de l'arène).
import { BONUS } from '../sim/progres.js';
import { SPECIAUX } from '../sim/speciaux.js';
import { WEAPONS, WEAPON_LIST, TILE } from '../sim/config.js';
import { RARETES } from '../sim/inventaire.js';
import { talent } from '../sim/base.js';
import { toucheArme, THEME } from './hud.js';
import { COULEUR_J1, COULEUR_J2 } from './hudDuo.js';
import { REANIME_S, chacun } from '../sim/coop.js';
import { invite, QUARTIERS } from '../sim/abri.js';
import { etape, missionDe } from '../sim/missions.js';
import { reglee } from '../sim/ameliorations.js';
import { CHAUFFE_S, inviteSiege } from '../sim/siege.js';
import { refusElement } from '../sim/elements.js';
import { RANGS } from '../sim/morceaux.js';
import { dessinerIcone, etincelle } from './icones.js';
import { cloitre } from '../sim/interieurs.js';
import { COULEURS_DUEL } from './duel.js';
import { viseeSecouee } from '../sim/duelChutes.js';
import { dessinerReticule, dessinerTouche, RETICULE_DEFAUT } from './reticule.js';

// Titres (bannières) en Pixelta, textes en Rubik (hud.js : polices déclarées et chargées).
const POLICE = 'Rubik,"Segoe UI",system-ui,sans-serif', TITRE = 'Pixelta,"Segoe UI",monospace', TAU = Math.PI * 2;
const BORD = 34, HAUT_REPERE = 30;
const VIE_TEXTE = 1.1, MONTEE = 32, MAX_TEXTES = 40, REUNION = 130;
const ORANGE = THEME.accent, VERT = '#7fe07f', JAUNE = '#ffd24a', BLEU = '#8fd0ff', ROUGE = '#ff5a4a';

const estVille = map => map.id === 'city' || map.mode === 'roguelite';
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
// opts.auDoigt() : on joue au doigt (tactile.js) : invites sans nom de touche, le bouton d'action est à l'écran.
export function createOverlay(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, temps = 0;
  const bannieres = [], etincelles = new Map();   // id du zombie → { e, t, couleur, force } : l'étincelle autour de sa tête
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
    if (state.rogue && state.rogue.talkieT > 0) for (const e of state.enemies) {   // au talkie-walkie, ils disent où ils sont
      if (e.type !== 'pillard' || e.dead) continue; const [x, y] = view.groundToScreen(e.x, e.y, 74 + (e.z0 || 0)); if (x < 0 || y < 0 || x > W || y > H) continue;
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 9, y); ctx.fill(); ctx.fillStyle = ORANGE; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 6, y); ctx.fill();
    }
    for (const e of state.enemies) {
      if (e.type !== 'brute' || !(e.hp < e.max) || cache(state, e)) continue;
      const [x, y] = view.groundToScreen(e.x, e.y, 108 + (e.z0 || 0));
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 22, y, 44, 6);
      ctx.fillStyle = '#e04a3a'; ctx.fillRect(x - 21, y + 1, 42 * Math.max(0, e.hp / e.max), 4);
    }
  }

  // Viseur (¤) : un cercle et quatre traits en diagonale. Il est serré accroupi, plus large en marchant, et s'ouvre à chaque tir
  // (image seulement : la dispersion des balles ne change pas). En recharge, le cercle se remplit. p : le héros du viseur (coop :
  // chacun le sien) ; couleur : la sienne.
  // Duel : la forme et la couleur choisies avant la partie (opts.reticule(n)) ; touché, il tremble avec la visée ; ses coups qui portent y sont marqués.
  const VISEUR = { accroupi: 4.8, repos: 5.6, marche: 6.4, tir: 3.8 }, touches = [null, null], ouvertures = new Map();   // px ; ouvertures : héros → { r, tir, cd }
  function viseur(state, x, y, dt, p = state.player, couleur = '#f2f6f5') {
    const w = WEAPONS[p.weapon], a = (p.arsenal || state.arsenal)[w.id], o = ouvertures.get(p.n || 0) || { r: VISEUR.repos, tir: 0, cd: 0, arme: w.id };
    if (o.arme === w.id && a.cd > o.cd + 1e-6) o.tir = Math.min(1, o.tir + .32 + Math.min(.6, w.rate || 0));   // un coup vient de partir : une arme lente ouvre d'un coup, une rapide petit à petit
    o.arme = w.id; o.cd = a.cd; o.tir *= Math.exp(-3.2 * dt);
    o.r += ((p.accroupi ? VISEUR.accroupi : p.moving ? VISEUR.marche : VISEUR.repos) + VISEUR.tir * o.tir - o.r) * (1 - Math.exp(-30 * dt)); ouvertures.set(p.n || 0, o);
    const reglage = state.duel && opts.reticule && opts.reticule(p.n || 0) || RETICULE_DEFAUT; let recharge = null;
    if (w.mag && !p.porte && a.reloadT > 0) { const b = reglee(w, a), n = b.mag; recharge = (b.parCartouche ? a.mag + 1 - a.reloadT / b.reload : a.mag + (Math.min(n, a.ammo) - a.mag) * (1 - a.reloadT / b.reload)) / n; }
    dessinerReticule(ctx, x, y, reglage.ouverture === 'fixe' ? VISEUR.repos : o.r, reglage, { couleur, recharge });
  }
  // Ce que le coup reçu a décalé, à l'écran : le viseur va où partent vraiment ses balles.
  const _s = [0, 0];
  function secousse(state, view, p, v) {
    _s[0] = _s[1] = 0; if (!v || !p.tremble) return _s; const [x, y] = viseeSecouee(p, state.time, v[0], v[1]); if (x === v[0] && y === v[1]) return _s;
    const a = view.groundToScreen(v[0], v[1], v[2]), b = view.groundToScreen(x, y, v[2]); _s[0] = b[0] - a[0]; _s[1] = b[1] - a[1]; return _s;
  }
  function marquer(n, x, y, dt) { const t = touches[n]; if (!t) return; if (!dessinerTouche(ctx, x, y, 7, t.t, t.mort)) touches[n] = null; else t.t += dt; }

  // ---------- mode roguelite (sim/rogue.js) ----------
  const AIDE_S = 9; let aideT = 0;                  // le rappel des commandes de la glacière s'efface après quelques secondes
  // Vrai si l'événement est traité ici (les autres suivent leur chemin habituel).
  function evenementRogue(e, state) {
    const p = state.player;
    switch (e.type) {
      case 'start':
        if (state.rogue.abri) { const q = state.rogue.rapporte, n = state.rogue.bilan; banniere(n ? `${state.map.nom} · NOTE ${n.note}` : state.map.nom, q && q.nouveau ? `${q.nouveau} vous rejoindra à la base · ${q.n} matériaux mis en sûreté` : q && q.n ? `${q.n} matériau${q.n > 1 ? 'x' : ''} mis en sûreté · dépensez vos dollars, reposez-vous` : 'Ici, rien ne vous suit · dépensez vos dollars, reposez-vous', ORANGE, 4); }
        else if (state.rogue.special) banniere(SPECIAUX[state.rogue.special].nom.toUpperCase(), SPECIAUX[state.rogue.special].texte, state.rogue.special === 'maudit' ? ROUGE : JAUNE, 4);
        else if (state.rogue.rang) banniere(state.map.morceau.nom.toUpperCase(), `${state.rogue.quartier > 1 ? `Quartier ${state.rogue.quartier} sur ${QUARTIERS} · ` : ''}${state.map.morceau.entier ? '' : `${state.rogue.rang} sur ${RANGS} · `}${etape(state).texte}`, ORANGE, 2.6);
        else banniere(state.map.nom, etape(state).texte, ORANGE, 3);
        return true;
      case 'sursis': banniere('SECOND SOUFFLE', 'Vous vous relevez · ce sera la seule fois', VERT, 3); return true;
      case 'horde': {
        const k = (e.cotes || []).length, d = k > 3 ? 'de tous les côtés' : k > 1 ? `de ${['deux', 'trois'][k - 2]} côtés` : '';
        deferlante = { cotes: e.cotes || [], t: 5 };
        if (e.niveau === 1) banniere('LA HORDE', 'Elle grossira sans fin · trouvez la sortie', ROUGE, 2.6); else banniere(`DÉFERLANTE ${e.niveau}`, `${e.n} de plus${d ? ', ' + d : ''}`, ROUGE, 1.9);
        return true; }
      case 'nuit': case 'sortie': case 'percute': return true;
      case 'niveau': texteFlottant(e.x, e.y, 'NIVEAU SUPÉRIEUR', JAUNE, 18, 2); return true;
      case 'prime': texteFlottant(p.x, p.y, BONUS[e.id].nom, JAUNE, 18, 1); return true;
      case 'elanPlein': texteFlottant(p.x, p.y, 'À FOND !', ORANGE, 17, .6); return true;
      case 'zone': if (e.fin) banniere('TOUT EST NETTOYÉ', 'Plus personne debout · trouvez la sortie', VERT, 2.8); else texteFlottant(e.x, e.y, e.cartouches ? `NETTOYÉ · +${e.cartouches} cartouches` : 'NETTOYÉ', VERT, 18, .8); return true;
      case 'glisse': case 'faucher': case 'esquive': case 'figure': case 'concentration': case 'bilan': return true;
      case 'tombe': texteFlottant(p.x, p.y, 'Vous êtes mort ici, la dernière fois…', '#ffd27a', 16, 1.6); return true;
      case 'tombePrise': texteFlottant(e.x, e.y, `+${e.n} $ · repris à vous-même`, JAUNE, 17, 1); return true;
      case 'pickup': if (e.textes.includes('Sac à dos plein')) texteFlottant(e.x, e.y, 'Sac à dos plein', '#ccc', 14, 0); return true;   // le butin se voit : ses icônes sautent dans les poches (butins.js)
      case 'prise': aideT = temps + AIDE_S; return true;
      case 'objectif': aideT = temps + AIDE_S; banniere(...missionDe(state).annonce, VERT, 3.5); return true;

      case 'releveZombie': texteFlottant(e.x, e.y, 'Il se relève…', ROUGE, 15, 1.6); return true;
      case 'reveil': texteFlottant(e.x, e.y, e.gisant ? 'Il n’était pas mort !' : 'Il se réveille…', ROUGE, 15, 1); return true;
      case 'pose': texteFlottant(e.x, e.y, POSE[e.sorte] || 'Glacière posée', '#fff', 14, 0); return true;
      case 'siege': banniere('LES MOTEURS CHAUFFENT', `Restez près du ferry · tenez ${CHAUFFE_S} secondes`, ROUGE, 3.5); return true;
      case 'assaut': if (e.i > 1) banniere('ILS REVIENNENT', `${e.n} de plus, du côté des conteneurs`, ROUGE, 2.6); return true;
      case 'barricadeCasse': texteFlottant(e.x, e.y, 'Barricade détruite', ROUGE, 15, 0); return true;
      case 'chien': banniere('LE CHIEN VOUS SUIT', 'Un berger allemand · il se bat à vos côtés', VERT, 3.5); return true;
      case 'courant': banniere('LE COURANT REVIENT', e.secours ? 'Les portes magnétiques s’ouvrent · l’ascenseur répond' : 'Le rideau de la réserve est ouvert · ils ont entendu', VERT, 3.5); return true;
      case 'message': texteFlottant(p.x, p.y, e.texte, '#fff', 15, 1); return true;
      case 'alarme': texteFlottant(e.x, e.y, e.cri || 'ALARME !', ROUGE, 18, 0); return true;
      case 'alerte': case 'intrigue': { const z = state.enemies.find(q => q.id === e.id) || e; etincelles.set(e.id, { e: z, t: 0, couleur: e.type === 'alerte' ? ROUGE : JAUNE, force: 1 }); return true; }
      case 'casse': texteFlottant(e.x, e.y, 'Arme cassée · réparable à l’abri', ROUGE, 15, 1); return true;
      case 'fouilleFin': if (e.annulee) texteFlottant(p.x, p.y, 'Fouille interrompue', '#ccc', 13, 1); else if (e.sorte === 'voiture' && state.rogue.siege) texteFlottant(e.x, e.y, 'Marchez contre son bout pour la pousser', '#fff', 14, 1); return true;
      default: return false;
    }
  }
  const ACTIONS = { feu: 'Vous soufflez un peu…', pickup: 'Le pick-up démarre…', generateur: 'Vous tirez sur le lanceur…', jerrican: 'Vous prenez un jerrican…', echelle: 'Vous grimpez…', escalier: 'Vous y allez…', glaciere: 'Vous prenez la glacière…',
    ferry: 'Vous êtes aux commandes…', chien: 'Vous soignez le chien…', propane: 'Vous prenez la bouteille…', barriere: 'Vous prenez la barricade…' };
  const ICONE_DE = { pickup: 'volant', ferry: 'volant', generateur: 'moteur', jerrican: 'moteur', echelle: 'echelle', escalier: 'escalier', porte: 'porte', chien: 'patte', feu: 'feu', arme: 'arme', munitions: 'munitions', caisse: 'coffre', casierArmes: 'serrure', caisseArmes: 'serrure', glaciere: 'soin', pharmacie: 'soin', armoire: 'soin', element: 'outil', propane: 'feu', barriere: 'outil' };
  // Étincelles : jaune, il a entendu quelque chose ; rouge, il attaque.
  function etinceler(state, view, dt) {
    for (const e of state.enemies) if (!e.dead && e.type !== 'pillard' && e.frappeT > e.armeS * .6 && !(etincelles.get(e.id) || {}).coup) etincelles.set(e.id, { e, t: 0, couleur: ROUGE, force: 1, coup: e.armeS });   // il arme son coup : l'étincelle dure jusqu'à ce qu'il l'abatte
    for (const [id, q] of etincelles) {
      q.t += dt / (q.coup || .5); if (q.t >= 1 || q.e.dead || q.coup && !(q.e.frappeT > 0)) { etincelles.delete(id); continue; }
      if (cache(state, q.e)) continue;
      const [x, y] = view.groundToScreen(q.e.x, q.e.y, (q.e.crawl ? 24 : q.e.type === 'brute' ? 96 : 70) + (q.e.z0 || 0)); if (x > -30 && y > -30 && x < W + 30 && y < H + 30) etincelle(ctx, x, y, q.t, q.couleur, q.force);
    }
  }
  // La horde est là : une flèche verte, au bord de l'écran, vers la sortie ; des rouges, le temps que la déferlante arrive, vers ses côtés.
  let deferlante = { cotes: [], t: 0 };
  function versSortie(state, view, dt) {
    const q = state.map.sortie, r = state.rogue; if (!r.essaim || !r.rang) return;
    if ((deferlante.t -= dt) > 0) for (const c of deferlante.cotes) fleche(view, c[0], c[1], ROUGE);
    if (q) fleche(view, q.x, q.y, VERT);
  }
  function fleche(view, cx, cy, couleur) {
    const [x, y] = view.groundToScreen(cx, cy, 30), dx = x - W / 2, dy = y - H / 2; if (x > 60 && x < W - 60 && y > 80 && y < H - 60) return;
    const k = Math.min((W / 2 - 62) / Math.max(1, Math.abs(dx)), (H / 2 - 92) / Math.max(1, Math.abs(dy))), X = W / 2 + dx * k, Y = H / 2 + dy * k, a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(X, Y); ctx.rotate(a); ctx.globalAlpha = .75 + .25 * Math.sin(temps * 6); ctx.fillStyle = couleur; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-8, -15); ctx.lineTo(-2, 0); ctx.lineTo(-8, 15); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  }
  const POSE = { propane: 'Bouteille posée · un tir la fait sauter', barriere: 'Barricade posée' };
  const VERBES = { leurre: 'Déclencher', generateur: 'Démarrer', jerrican: 'Prendre', glaciere: 'Prendre', arme: 'Prendre', casierArmes: 'Ouvrir', caisseArmes: 'Ouvrir', voiture: 'Ouvrir' };
  const echelle = c => c.verbe ? `${c.verbe} ${c.nom}` : c.versToit ? `Monter ${c.dans || 'sur le toit'}` : `Descendre ${/cabane/.test(c.nom) ? 'de la cabane' : 'du toit'}`;
  const verbeDe = c => c.verbe || VERBES[c.sorte] || 'Fouiller';
  const NOM_SOIN = { pansement: 'Pansement', nourriture: 'Nourriture', bandage: 'Bandage', trousse: 'Trousse de soins' };
  // Enfermé dans une maison où personne ne le voit.
  const cache = (state, e) => (state.joueurs || [state.player]).every(p => cloitre(state.map, p, e));
  // Invite du conteneur à portée, avancement de la fouille et du soin, sous le héros en cours.
  function rogue(state, view) {
    const r = state.rogue, p = state.player; if (p.aTerre) return; const touche = p.n ? 'X · ' : opts.auDoigt && opts.auDoigt() ? '' : opts.manette && opts.manette() ? 'X · ' : 'E · ';
    const [sx, sy] = view.groundToScreen(p.x, p.y, 0);
    const jauge = (f, nom) => { const [x, y] = view.groundToScreen(p.x, p.y, 96 + (p.z0 || 0)); dessinerIcone(ctx, nom, x, y, 42, { f: Math.min(1, f) }); };   // une icône se remplit au-dessus de sa tête
    const etiquette = (texte, x, y, couleur = '#fff') => {
      ctx.font = `700 14px ${POLICE}`; const demi = ctx.measureText(texte).width / 2 + 8; x = Math.max(demi, Math.min(W - demi, x));   // jamais hors de l'écran
      ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillText(texte, x + 1.5, y + 1.5); ctx.fillStyle = couleur; ctx.fillText(texte, x, y);
    };
    if (r.tombe && !r.tombe.prise && !p.n) { const z = state.enemies.find(q => q.id === r.tombe.id), q = z || r.tombe; if (Math.hypot(q.x - p.x, q.y - p.y) < 460 && !cloitre(state.map, p, q)) { const [x, y] = view.groundToScreen(q.x, q.y, z ? 92 : 60); etiquette('VOUS, LA DERNIÈRE FOIS', x, y, '#ffd27a'); } }
    if (r.fouille) { jauge(r.fouille.t / r.fouille.c.duree, ICONE_DE[r.fouille.c.sorte] || 'fouille'); etiquette(ACTIONS[r.fouille.c.sorte] || (r.fouille.c.sorte === 'element' ? `${r.fouille.c.verbe} ${r.fouille.c.nom.split(' · ')[0]}…` : `Fouille de ${r.fouille.c.nom}…`), sx, sy + 30); }
    else if (p.soin) jauge(p.soin.t / p.soin.duree, 'soin');
    else if (r.proche) {
      const c = r.proche, [x, y] = view.groundToScreen(c.x, c.y, (c.sorte === 'voiture' || c.sorte === 'police' || c.sorte === 'pickup' ? 60 : 40) + (c.z || 0));
      if (r.abri) { const i = invite(state, c); etiquette(i.ok ? touche + i.texte : i.texte, x, y - 10, !i.ok ? '#ccc' : c.sorte === 'pickup' ? VERT : JAUNE); }
      else if (refusElement(state, c)) etiquette(refusElement(state, c), x, y - 10, '#ccc');
      else if (inviteSiege(state, c)) { const i = inviteSiege(state, c); etiquette(i.ok ? touche + i.texte : i.texte, x, y - 10, i.ok ? JAUNE : '#ccc'); }
      else {
      const m = missionDe(state), sonne = c.antivol && talent(state, 'flair') && !r.sonnees.has(c.voiture),   // il faut avoir appris à la voir (base.js)
        rang = c.sorte === 'arme' ? RARETES[c.arme.rarete || 0] : null, verbe = c.blinde ? 'Partir avec' : c.sorte === 'pickup' ? (r.cles ? m.partir : m.manque) : verbeDe(c);
      etiquette(`${touche}${c.sorte === 'echelle' ? echelle(c) : `${verbe} ${c.nom}`}${rang ? ` · ${rang.nom.toLowerCase()} · ${reglee(WEAPONS[c.arme.id], { plus: c.arme.plus || { rarete: c.arme.rarete || 0 } }).dmg} de dégâts` : ''}${sonne ? (p.accroupi ? ' · alarme' : ' · alarme ! accroupissez-vous') : ''}`, x, y - 10, c.sorte === 'pickup' ? (r.cles ? VERT : '#ccc') : sonne ? ROUGE : rang ? rang.couleur : JAUNE);
      }
    }
    else if (r.pousse) etiquette('Vous poussez la voiture…', sx, sy + 30);
    else if (p.porte && temps < aideT) etiquette(opts.auDoigt && opts.auDoigt() ? 'Tir : coup de pied' : `${touche}Poser · tir : coup de pied`, sx, sy + 30, '#c9d0d8');
  }

  // Port : la chauffe des moteurs, sous l'objectif.
  function jaugeSiege(state) {
    const s = state.rogue.siege; if (!s || s.etat === 'calme') return;
    const l = Math.min(240, W * .3), x = W / 2 - l / 2, y = petit ? 60 : 84, f = s.chauffe / CHAUFFE_S;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 3, y - 3, l + 6, 12);
    ctx.fillStyle = s.etat === 'pret' ? VERT : s.loin && temps % .8 < .4 ? ROUGE : ORANGE; ctx.fillRect(x, y, l * f, 6);
  }

  function dessinerBanniere(b, state) {
    const p = 1 - b.t / b.duree, a = Math.max(0, Math.min(1, p * 6, b.t * 2.5)), y = H * .28 - (1 - Math.min(1, p * 6)) * 20;
    ctx.globalAlpha = a;
    const k = Math.min(1, W / 640) * (ville && state.rogue ? .78 : 1);
    ctx.font = `${52 * k}px ${TITRE}`; ctx.fillStyle = '#000'; ctx.fillText(b.texte, W / 2 + 3, y + 3); ctx.fillStyle = b.couleur; ctx.fillText(b.texte, W / 2, y);
    if (!b.sous) { ctx.globalAlpha = 1; return; }
    // Sous-titre : rétréci s'il dépasse un peu, sur deux lignes (coupé au « · ») s'il dépasse trop.
    const place = W - 32, police = t => { ctx.font = `700 ${t}px ${POLICE}`; }, t0 = Math.max(13, 20 * k); let t = t0, lignes = [b.sous]; police(t);
    if (ctx.measureText(b.sous).width > place) { lignes = b.sous.split(' · '); const l = Math.max(...lignes.map(s => ctx.measureText(s).width)); if (l > place) police(t = t0 * place / l); }
    lignes.forEach((s, i) => { const yy = y + Math.max(40 * k, 26 * k + t * .8) + i * t * 1.3; ctx.fillStyle = '#000'; ctx.fillText(s, W / 2 + 2, yy + 2); ctx.fillStyle = '#fff'; ctx.fillText(s, W / 2, yy); });
    ctx.globalAlpha = 1;
  }

  return {
    resize,
    montrer(oui) { if (visible === !!oui) return; visible = !!oui; canvas.style.display = visible ? '' : 'none'; if (visible) resize(); },
    handle(events, state) {
      lot++;
      let melee = false; for (let i = 0; i < events.length; i++) if (events[i].type === 'swing' || events[i].type === 'coupPied') melee = true;
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (state.rogue && evenementRogue(e, state)) continue;
        if (e.type === 'score' && (!opts.points || opts.points())) textePoints(e, melee);   // points au-dessus des zombies : réglage du menu
        else if (e.type === 'pickup') e.textes.forEach((t, k) => texteFlottant(e.x, e.y, t, /santé/.test(t) ? VERT : /[a-z]/i.test(t) ? BLEU : JAUNE, 16, k));
        else if (e.type === 'wave' && e.nuee) banniere(`VAGUE ${e.n} · NUÉE`, `${state.toSpawn} ennemis, deux fois plus de zombies`, ROUGE);
        else if (e.type === 'wave') banniere(`VAGUE ${e.n}`, e.n === 1 ? (estVille(state.map) ? 'Ils arrivent de toutes les rues' : 'Ils arrivent par les portes') : `${state.toSpawn} ennemis`, ORANGE);
        else if (e.type === 'joueurATerre') banniere(`JOUEUR ${e.n + 1} À TERRE`, `Restez ${REANIME_S} s près de lui pour le relever`, ROUGE, 3);
        else if (e.type === 'joueurReleve') banniere(`JOUEUR ${e.n + 1} RELEVÉ`, '', VERT, 1.8);
        else if (e.type === 'duelCompte') banniere(String(e.n), `Premier à ${state.duel.but} · ${state.map.ouArmes}`, ORANGE, .95);
        else if (e.type === 'duelDepart') banniere('COMBAT !', '', VERT, 1);
        else if (e.type === 'duelTouche') { const t = touches[e.n]; touches[e.n] = { t: 0, mort: e.mort || !!t && t.mort && t.t < .1 }; }
        else if (e.type === 'duelMort' && (!state.duel.bot || !e.par)) texteFlottant(e.x, e.y, '+1', JAUNE, 22, 1);
        else if (e.type === 'start') banniere('BRESSUIRE', '28 rue Duguesclin · tenez bon', ORANGE, 3.2);
        else if (e.type === 'waveEnd') banniere('VAGUE TERMINÉE', `Bonus +${e.bonus}`, VERT, 2.6);
        else if (e.type === 'laserNiveau') {
          const sous = e.niveau === 1 ? (state.laser.actif ? 'Obtenue' : 'Obtenue, mais éteinte') : `Niveau ${e.niveau} · porte plus loin, tirs plus serrés`;
          banniere(e.niveau === 1 ? 'VISÉE LASER' : 'LASER AMÉLIORÉ', sous + (petit ? (state.laser.actif && e.niveau > 1 ? '' : ' · bouton LASER') : e.niveau === 1 ? ' · touche L ou croix droite' : state.laser.actif ? '' : ` · éteint (${opts.manette && opts.manette() ? 'croix droite' : 'touche L'})`), ROUGE, 3.4);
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
      if (state.rogue && !state.over) { if ((state.joueurs || []).length > 1) chacun(state, () => rogue(state, view)); else rogue(state, view); jaugeSiege(state); etinceler(state, view, dt); versSortie(state, view, dt); }
      const J = state.joueurs || [state.player], coop = J.length > 1;
      for (const p of J) {
        if (!coop || state.over || state.duel && (state.duel.bot || p.aTerre)) continue;
        // à deux : J1 / J2 au-dessus de chacun ; à terre, l'anneau de la réanimation
        const c = state.duel ? COULEURS_DUEL[p.n] : p.n ? COULEUR_J2 : COULEUR_J1, [tx, ty] = view.groundToScreen(p.x, p.y, p.aTerre ? 30 : 92 + (p.z0 || 0));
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
        if (b.t <= 0) bannieres.shift(); else dessinerBanniere(b, state);
      }
      if (state.over) return;
      const J2 = J[1], p1 = J[0], c1 = state.duel ? (state.duel.bot ? undefined : COULEURS_DUEL[0]) : coop ? COULEUR_J1 : undefined;
      if (souris || visee) {
        const [dx, dy] = secousse(state, view, p1, visee), [x, y] = souris || view.groundToScreen(visee[0], visee[1], visee[2]);
        if (!p1.aTerre) viseur(state, x + dx, y + dy, dt, p1, c1); marquer(0, x + dx, y + dy, dt);
      }
      if (visee2 && coop) {
        const [dx, dy] = secousse(state, view, J2, visee2), [x, y] = view.groundToScreen(visee2[0], visee2[1], visee2[2]);
        if (!J2.aTerre) viseur(state, x + dx, y + dy, dt, J2, state.duel ? COULEURS_DUEL[1] : COULEUR_J2); marquer(1, x + dx, y + dy, dt);
      }
    },
    reset() { bannieres.length = 0; touches[0] = touches[1] = null; etincelles.clear(); for (const f of textes) f.vie = 0; },
    stats() { return { bannieres: bannieres.map(b => ({ texte: b.texte, sous: b.sous })), textes: textes.reduce((n, f) => n + (f.vie > 0 ? 1 : 0), 0), liste: textes.filter(f => f.vie > 0).map(f => ({ texte: f.texte, x: f.x, h: f.h })) }; },
  };
}
