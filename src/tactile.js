// Commandes tactiles (téléphone, tablette) : deux sticks sous les pouces et quelques boutons, présentés au jeu comme une manette.
//   estTactile(params, media) : vrai sur un appareil sans souris ; ?tactile=1 ou 0 l'impose.
//   createTactile(racine, opts) → { api, montrer(oui), maj(state), viser(state, cmd), relacher() }
//     api : remplace navigator dans createInput ; une vraie manette branchée passe devant ;
//     maj : boutons utiles à l'arme en main, et en mode roguelite : agir (près de quelque chose à fouiller), se baisser, soin, lampe, carte ; viser : aide à la visée, corrige cmd (jamais l'état) ; relacher : plus aucun doigt ne compte ;
//     opts : surPause(), surArme(rang), api (navigator).
// Moitié gauche : stick de déplacement, né sous le doigt. Moitié droite : glisser vise et tire ; garder le doigt sans glisser tire
// sur l'ennemi visible le plus proche.
import { WEAPONS } from './sim/config.js';
import { PIED } from './sim/porter.js';
import { inviteSiege } from './sim/siege.js';
import { vue } from './sim/couvert.js';
import { isWall } from './sim/arena.js';
import { invite } from './sim/abri.js';
import { refusElement, SPECIALS } from './sim/elements.js';
import { aLancer } from './sim/jets.js';
import { victime } from './sim/weapons.js';

export const RAYON = 52, SEUIL_TIR = .35, SEUIL_GLISSE = .2;       // px de course du stick ; fraction de la course
const CONE = .3, PORTEE_AIDE = 640, PORTEE_PROCHE = 520, PAS_MUR = 12;   // rad, unités
const RAFALE = 200;                                // ms entre deux coups d'un pistolet, doigt posé
const ELAN_MELEE = 26;                             // roguelite, doigt posé, arme de mêlée : il ne frappe qu'à portée, à cette marge près
// Mode roguelite : ce que fait le bouton d'action devant chaque chose (sinon : FOUILLER).
const VERBES = { pickup: 'PARTIR', generateur: 'DÉMARRER', jerrican: 'PRENDRE', etabli: 'ARMURIER', marchand: 'MARCHAND', feu: 'REPOS', echelle: 'GRIMPER', glaciere: 'PRENDRE', arme: 'PRENDRE', casierArmes: 'OUVRIR', caisseArmes: 'OUVRIR', voiture: 'COFFRE' };
const RALENTIR = 19, ACHEVER = 18, LANCER = 17, INTERAGIR = 16;                // boutons propres au tactile (input.js) : assassiner, lancer l'arme en main, fouiller sans recharger

export function estTactile(params, media = q => !!globalThis.matchMedia && matchMedia(q).matches) {
  const force = params.get('tactile');
  return force === '1' || force !== '0' && media('(hover: none) and (pointer: coarse)');
}

// Peut-on toucher l'ennemi e d'où est le héros ? Toits et obstacles bas compris (couvert.js) sur la carte qui en a.
const touchable = (map, p, e) => (map.toits ? vue(map, p, e, true) : libre(map, p.x, p.y, e.x, e.y));
function libre(map, x, y, tx, ty) {
  const d = Math.hypot(tx - x, ty - y), ux = (tx - x) / (d || 1), uy = (ty - y) / (d || 1);
  for (let t = PAS_MUR; t < d; t += PAS_MUR) if (isWall(map, x + ux * t, y + uy * t)) return false;
  return true;
}
// Ennemi que le joueur veut toucher : dans la direction visée à CONE près, ou (proche) le plus proche tout autour. null : aucun.
// portee : au-delà, personne (défaut : selon proche).
export function cibleAidee(state, aimX, aimY, proche, portee = proche ? PORTEE_PROCHE : PORTEE_AIDE) {
  const p = state.player, a = Math.atan2(aimY - p.y, aimX - p.x); let cible = null, mieux = Infinity;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d > portee) continue;
    let q = Math.abs(Math.atan2(dy, dx) - a); if (q > Math.PI) q = Math.PI * 2 - q;
    const note = proche ? d : q + d / 3000;
    if (!proche && q > CONE || note >= mieux || !touchable(state.map, p, e)) continue;
    mieux = note; cible = e;
  }
  return cible;
}

const CSS = `
  html, body { overscroll-behavior: none; -webkit-text-size-adjust: 100%; }
  body.tactile { touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
  #tactile { position: fixed; inset: 0; z-index: 1; touch-action: none; }
  #tactile[hidden] { display: none; }
  .t-stick { position: absolute; width: ${RAYON * 2}px; height: ${RAYON * 2}px; margin: -${RAYON}px 0 0 -${RAYON}px; border-radius: 50%; box-sizing: border-box; border: 2px solid rgba(255,255,255,.4); background: rgba(12,13,16,.22); pointer-events: none; opacity: .55; }
  .t-stick.tenu { opacity: 1; } .t-stick.tir { border-color: rgba(232,71,59,.7); } .t-stick.tir.feu { background: rgba(232,71,59,.25); }
  .t-stick i { position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; background: rgba(255,255,255,.6); } .t-stick.tir i { background: rgba(232,71,59,.85); }
  #tactile button { position: absolute; box-sizing: border-box; padding: 0; border: 2px solid rgba(255,255,255,.4); border-radius: 50%; background: rgba(12,13,16,.7); color: #fff; font: 800 10px/1 "Segoe UI",system-ui,sans-serif; touch-action: none; }
  #tactile button[hidden] { display: none; } #tactile button:active { background: var(--hud-accent, #e8473b); color: #fff; }
  .t-pause { right: 8px; top: 8px; width: 44px; height: 44px; font-size: 15px !important; border-radius: 10px !important; border-color: transparent !important; }
  .t-recharge, .t-laser { right: 14px; width: 54px; height: 54px; } .t-recharge { bottom: 186px; font-size: 24px !important; } .t-laser { bottom: 316px; }
  .t-grenade { right: 11px; bottom: 246px; width: 60px; height: 60px; line-height: 1.15 !important; } .t-grenade b { display: block; font-size: 17px; }
  .t-pied { right: 80px; bottom: 264px; width: 50px; height: 50px; }
  .t-crosse { right: 134px; bottom: 264px; } .t-jeter { right: 156px; bottom: 206px; } .t-tuer { right: 188px; bottom: 264px; background: rgba(176,34,24,.9) !important; border-color: #ff8d84 !important; }
  .t-grenade.vide { opacity: .4; } .t-grenade.long { font-size: 10px !important; }
  #tactile .t-laser.allume { color: #ff8d84; border-color: #ff4a3d; }
  #tactile .t-r { display: none; } #tactile.rogue .t-r:not([hidden]), #tactile .t-baisser { display: block; }
  .t-r { width: 52px; height: 52px; font-size: 9px !important; line-height: 1.15 !important; } .t-r b { display: block; font-size: 16px; }
  .t-baisser { left: 12px; bottom: 186px; } .t-soin { left: 70px; bottom: 186px; } .t-lampe { left: 12px; bottom: 244px; } .t-carte { left: 70px; bottom: 244px; } .t-sac { left: 128px; bottom: 244px; }
  .t-ralentir { left: 128px; bottom: 186px; }
  .t-r.vide { opacity: .4; } #tactile .t-r.allume { color: #ffd24a; border-color: #ffd24a; background: rgba(120,88,16,.75); }
  .t-agir { right: 80px; bottom: 186px; width: 70px; height: 70px; font-size: 10px !important; background: rgba(190,138,20,.85) !important; border-color: #ffd24a !important; } .t-agir.vide { background: rgba(12,13,16,.7) !important; }
  body.tactile .hud-soins { display: none; }   /* le nombre est sur le bouton SOIN */
  @media (max-height: 480px) { .t-lampe { left: 128px; bottom: 186px; } .t-carte { left: 186px; bottom: 186px; } .t-sac { left: 244px; bottom: 186px; } .t-ralentir { left: 156px; bottom: 122px; } }
  body.tactile .hud-sante { left: max(44px, env(safe-area-inset-left)); top: 12px; width: 150px; } body.tactile .hud-ligne { font-size: 13px; gap: 6px; }
  body.tactile .hud-rue { font-size: 11px; margin-top: 4px; }
  body.tactile .hud-vague { top: 8px; } body.tactile .hud-vague .hud-titre, body.tactile .hud-score .hud-titre { font-size: 26px; line-height: 26px; } body.tactile .hud-vague span { font-size: 11px; }
  body.tactile .hud-score { right: 60px; top: 8px; } body.tactile .hud-record, body.tactile .hud-temps, body.tactile .hud-son { font-size: 10px; } body.tactile .hud-combo { font-size: 13px; }
  body.tactile .hud-laser { display: none !important; }
  body.tactile .hud-arme { right: 170px; bottom: 10px; gap: 14px; } body.tactile .hud-jauge { height: 14px; } body.tactile .hud-mun { font-size: 30px; line-height: 28px; } body.tactile .hud-nom { font-size: 11px; }
  body.tactile .hud-armes { gap: 4px; } body.tactile .hud-grenades { padding-bottom: 32px; font-size: 15px; }
  body.tactile .hud-case { width: 34px; height: 28px; border-radius: 6px; background: rgba(12,13,16,.6); box-shadow: inset 0 0 0 2px rgba(255,255,255,.25); pointer-events: auto; touch-action: none; }
  body.tactile .hud-case.courante { box-shadow: inset 0 0 0 2px var(--hud-accent); background: rgba(0,0,0,.6); } body.tactile .hud-case.prochaine { opacity: .35; }
  body.tactile .hud-case.vide:not(.courante) { box-shadow: inset 0 0 0 2px rgba(232,71,59,.7); }
  body.tactile .hud-mention { right: 6px; font-size: 10px; bottom: 2px; }
  @media (max-width: 720px) { body.tactile .hud-vague { left: max(44px, env(safe-area-inset-left)); top: 52px; } body.tactile .hud-ville .hud-vague { top: 68px; } body.tactile :has(> .hud-sante .hud-xp.vu) > .hud-vague { top: 76px; } }
  @media (max-width: 560px) { body.tactile .hud-score { top: 58px; right: 8px; } body.tactile .hud-sante { width: 120px; }
    body.tactile .hud-arme { right: auto; left: 50%; transform: translateX(-50%); } body.tactile .hud-courante { text-align: center; } body.tactile .hud-armes { justify-content: center; } }
`;

export function createTactile(racine, opts = {}) {
  const vraie = opts.api || globalThis.navigator, surPause = opts.surPause || (() => {}), surArme = opts.surArme || (() => {});
  if (!document.getElementById('tactile-style')) { const s = document.createElement('style'); s.id = 'tactile-style'; s.textContent = CSS; document.head.append(s); }
  document.body.classList.add('tactile');
  racine.id = 'tactile'; racine.hidden = true; racine.textContent = '';
  const noeud = (balise, classe, texte = '') => { const n = document.createElement(balise); n.className = classe; n.textContent = texte; racine.append(n); return n; };

  const pad = { connected: true, tactile: true, index: 90, axes: [0, 0, 0, 0], buttons: Array.from({ length: 20 }, () => ({ pressed: false, value: 0 })) }, liste = [pad];
  const appui = (i, oui) => { pad.buttons[i].pressed = oui; pad.buttons[i].value = oui ? 1 : 0; };
  const stick = (axe, classe) => { const n = noeud('div', 't-stick ' + classe); n.append(document.createElement('i')); return { n, bouton: n.firstChild, axe, doigt: null, x0: 0, y0: 0, dx: 0, dy: 0 }; };
  const gauche = stick(0, 'marche'), droite = stick(2, 'tir');
  const pause = noeud('button', 't-pause', '❚❚'), recharge = noeud('button', 't-recharge', '↻'), laser = noeud('button', 't-laser', 'LASER');
  const grenade = noeud('button', 't-grenade', 'GREN.'), nbGrenades = document.createElement('b'), pied = noeud('button', 't-pied', 'PIED'); grenade.append(nbGrenades);
  // mode roguelite (masqués ailleurs) : [élément, bouton de manette, nom]
  const agir = noeud('button', 't-r t-agir'), baisser = noeud('button', 't-r t-baisser', 'SE BAISSER'), soin = noeud('button', 't-r t-soin', 'SOIN'), nbSoins = document.createElement('b'); soin.append(nbSoins);
  const lampe = noeud('button', 't-r t-lampe', 'LAMPE'), carte = noeud('button', 't-r t-carte', 'CARTE'), sac = noeud('button', 't-r t-sac', 'SAC'), ralentir = noeud('button', 't-r t-ralentir', 'RALENTIR'); agir.hidden = true;
  const crosse = noeud('button', 't-r t-crosse', 'CORPS'), jeter = noeud('button', 't-r t-jeter', 'LANCER'), tuer = noeud('button', 't-r t-tuer', 'TUER'); jeter.hidden = tuer.hidden = true;
  for (const [n, nom] of [[pause, 'Pause'], [recharge, 'Recharger'], [laser, 'Visée laser'], [grenade, 'Lancer une grenade'], [pied, 'Coup de pied'], [crosse, 'Coup au corps à corps'], [jeter, 'Lancer l’arme en main'], [tuer, 'Assassiner'], [agir, 'Agir'], [baisser, 'Se baisser'], [soin, 'Se soigner'], [lampe, 'Lampe'], [carte, 'Carte'], [sac, 'Sac à dos'], [ralentir, 'Ralentir le temps']]) { n.type = 'button'; n.tabIndex = -1; n.setAttribute('aria-label', nom); }

  function placer(s) {
    s.n.style.left = s.doigt === null ? (s === gauche ? '78px' : 'calc(100% - 78px)') : `${s.x0}px`; s.n.style.top = s.doigt === null ? 'calc(100% - 122px)' : `${s.y0}px`;
    s.bouton.style.transform = `translate(${s.dx * RAYON}px, ${s.dy * RAYON}px)`;
    s.n.classList.toggle('tenu', s.doigt !== null);
  }
  function poser(s) {
    pad.axes[s.axe] = s.dx; pad.axes[s.axe + 1] = s.dy;
    if (s === droite) { const feu = Math.hypot(s.dx, s.dy) > SEUIL_TIR; appui(7, feu); s.n.classList.toggle('feu', feu || s.doigt !== null && Math.hypot(s.dx, s.dy) < SEUIL_GLISSE); }
    placer(s);
  }
  function lacher(s) { s.doigt = null; s.dx = s.dy = 0; poser(s); }
  function bouger(s, x, y) {
    let dx = x - s.x0, dy = y - s.y0; const d = Math.hypot(dx, dy);
    if (d > RAYON) { const k = 1 - RAYON / d; s.x0 += dx * k; s.y0 += dy * k; dx -= dx * k; dy -= dy * k; }   // le stick suit un pouce qui s'éloigne
    s.dx = dx / RAYON; s.dy = dy / RAYON; poser(s);
  }

  racine.addEventListener('pointerdown', e => {
    e.preventDefault();                                              // pas de souris simulée ensuite
    if (e.target.closest('button')) return;
    const r = racine.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, s = x < r.width / 2 ? gauche : droite;
    if (s.doigt !== null) return;
    s.doigt = e.pointerId; s.x0 = x; s.y0 = y;
    try { racine.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
    bouger(s, x, y);
  });
  racine.addEventListener('pointermove', e => {
    for (const s of [gauche, droite]) if (s.doigt === e.pointerId) { const r = racine.getBoundingClientRect(); bouger(s, e.clientX - r.left, e.clientY - r.top); }
  });
  for (const fin of ['pointerup', 'pointercancel', 'lostpointercapture']) racine.addEventListener(fin, e => { for (const s of [gauche, droite]) if (s.doigt === e.pointerId) lacher(s); });
  racine.addEventListener('contextmenu', e => e.preventDefault());

  // boutons : un appui dure jusqu'à la lecture suivante, même si le doigt est déjà levé
  const demandes = new Set();
  pause.addEventListener('pointerdown', () => surPause());
  const BOUTONS = [[recharge, 2], [laser, 11], [grenade, 4], [pied, 0], [crosse, 1], [jeter, LANCER], [tuer, ACHEVER], [agir, INTERAGIR], [baisser, 10], [soin, 13], [lampe, 12], [carte, 8], [sac, 14], [ralentir, RALENTIR]];
  for (const [n, i] of BOUTONS) n.addEventListener('pointerdown', () => demandes.add(i));
  document.addEventListener('pointerdown', e => {
    const c = !racine.hidden && e.target.closest && e.target.closest('.hud-case.vue'); if (!c || c.classList.contains('prochaine')) return;
    e.preventDefault(); surArme([...c.parentNode.children].indexOf(c));
  });
  // Safari zoome encore au double appui et au pincement
  for (const g of ['gesturestart', 'dblclick']) document.addEventListener(g, e => e.preventDefault());

  // Boutons du mode roguelite : réécrits seulement quand quelque chose change.
  function majRogue(state) {
    const r = state.rogue, p = state.player, c = r && !r.fouille && !r.passage && r.proche || null, port = c && inviteSiege(state, c);
    const n = r ? Object.values(p.soins).reduce((a, b) => a + b, 0) : 0;
    const melee = !!r && !!aLancer(state), saisi = !!r && !!victime(state);
    const ok = !c ? !!(r && p.porte) : (r.abri ? invite(state, c).ok : refusElement(state, c) ? false : port ? port.ok : c.sorte !== 'pickup' || r.cles), cle = r ? `${c ? c.sorte + (c.versToit || c.bref || (port ? port.bref : '')) : p.porte ? 'poser' : ''},${ok},${n},${p.accroupi},${p.lampe},${melee},${saisi},${!!(r.style && r.style.lent)}` : '';
    if (cle === vuRogue) return;
    vuRogue = cle; racine.classList.toggle('rogue', !!r); if (!r) return;
    agir.hidden = !c && !p.porte; if (!c) agir.textContent = 'POSER'; else agir.textContent = port ? port.bref : c.bref ? c.bref : c.sorte === 'echelle' && !c.versToit ? 'DESCENDRE' : VERBES[c.sorte] || 'FOUILLER'; agir.classList.toggle('vide', !ok);
    jeter.hidden = !melee; tuer.hidden = !saisi;
    nbSoins.textContent = n; soin.classList.toggle('vide', !n);
    ralentir.classList.toggle('allume', !!(r.style && r.style.lent)); lampe.classList.toggle('allume', !!p.lampe);
  }

  const relacher = () => { lacher(gauche); lacher(droite); demandes.clear(); for (let i = 0; i < pad.buttons.length; i++) appui(i, false); };
  relacher();
  let vuRecharge = null, vuLaser = null, vuGrenades = null, vuRogue = null, vuBas = null, reelle = false;
  return {
    api: {
      getGamepads() {
        let l = null; try { l = vraie && vraie.getGamepads ? vraie.getGamepads() : null; } catch { /* interdit dans ce cadre */ }
        if (l) for (const g of l) if (g && g.connected !== false) { reelle = true; return l; }
        reelle = false; for (const [, i] of BOUTONS) appui(i, demandes.delete(i));
        return liste;
      },
    },
    relacher,
    // Vrai quand on joue au doigt : aucune vraie manette branchée.
    auDoigt: () => !reelle,
    montrer(oui) { if (racine.hidden === !oui) return; racine.hidden = !oui; relacher(); },
    maj(state) {
      const r = !!WEAPONS[state.player.weapon].mag, l = WEAPONS[state.player.weapon].type === 'melee' || !state.laser.niveau ? 0 : state.laser.actif ? 2 : 1;
      if (r !== vuRecharge) { vuRecharge = r; recharge.hidden = !r; }
      if (l !== vuLaser) { vuLaser = l; laser.hidden = !l; laser.classList.toggle('allume', l === 2); }
      const S = state.player.specials && state.player.specials[0], lame = !!state.duel, g = lame ? +state.player.lameSienne + +state.player.lameAutre : S ? S.n : state.player.grenades || 0, cleG = (lame ? 'lame' : S ? S.id : '') + g;   // duel : ce bouton lance le couteau
      if (cleG !== vuGrenades) { vuGrenades = cleG; grenade.firstChild.textContent = lame ? 'LAME' : S ? SPECIALS[S.id].bref : 'GREN.'; grenade.classList.toggle('long', !!S); nbGrenades.textContent = g; grenade.classList.toggle('vide', !g); }
      const bas = !!state.player.accroupi; if (bas !== vuBas) { vuBas = bas; baisser.classList.toggle('allume', bas); }
      majRogue(state);
    },
    viser(state, cmd) {
      if (droite.doigt === null) return;
      const proche = Math.hypot(droite.dx, droite.dy) < SEUIL_GLISSE;
      if (!proche && !cmd.fire) return;
      const w = WEAPONS[state.player.weapon], e = cibleAidee(state, cmd.aimX, cmd.aimY, proche, proche && state.rogue && (w.type === 'melee' || state.player.porte) ? (state.player.porte ? PIED.portee : w.reach + ELAN_MELEE) : undefined);
      if (e) { cmd.aimX = e.x; cmd.aimY = e.y; }
      if (proche) cmd.fire = !!e;
      if (w.semi && cmd.fire) cmd.fire = performance.now() % RAFALE < RAFALE / 2;   // au doigt, un pistolet tire coup par coup, tout seul
    },
  };
}

// Plein écran et paysage, quand l'appareil l'accepte (pas sur iPhone). À appeler pendant un appui.
export function pleinEcran(page = document) {
  try {
    const p = page.documentElement.requestFullscreen && !page.fullscreenElement && page.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (p) p.then(() => screen.orientation.lock('landscape')).catch(() => {});
  } catch { /* refusé : le jeu reste dans la page */ }
}
