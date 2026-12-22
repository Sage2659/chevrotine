// Commandes tactiles (téléphone, tablette) : deux sticks sous les pouces et quelques boutons, présentés au jeu comme une manette.
//   estTactile(params, media) : vrai sur un appareil sans souris ; ?tactile=1 ou 0 l'impose.
//   createTactile(racine, opts) → { api, montrer(oui), maj(state), viser(state, cmd), relacher() }
//     api : remplace navigator dans createInput ; une vraie manette branchée passe devant ;
//     maj : boutons utiles à l'arme en main ; viser : aide à la visée, corrige cmd (jamais l'état) ; relacher : plus aucun doigt ne compte ;
//     opts : surPause(), surArme(rang), api (navigator).
// Moitié gauche : stick de déplacement, né sous le doigt. Moitié droite : glisser vise et tire ; garder le doigt sans glisser tire
// sur l'ennemi visible le plus proche.
import { WEAPONS } from './sim/config.js';
import { isWall } from './sim/arena.js';

export const RAYON = 52, SEUIL_TIR = .35, SEUIL_GLISSE = .2;       // px de course du stick ; fraction de la course
const CONE = .3, PORTEE_AIDE = 640, PORTEE_PROCHE = 520, PAS_MUR = 12;   // rad, unités

export function estTactile(params, media = q => !!globalThis.matchMedia && matchMedia(q).matches) {
  const force = params.get('tactile');
  return force === '1' || force !== '0' && media('(hover: none) and (pointer: coarse)');
}

function libre(map, x, y, tx, ty) {
  const d = Math.hypot(tx - x, ty - y), ux = (tx - x) / (d || 1), uy = (ty - y) / (d || 1);
  for (let t = PAS_MUR; t < d; t += PAS_MUR) if (isWall(map, x + ux * t, y + uy * t)) return false;
  return true;
}
// Ennemi que le joueur veut toucher : dans la direction visée à CONE près, ou (proche) le plus proche tout autour. null : aucun.
export function cibleAidee(state, aimX, aimY, proche) {
  const p = state.player, a = Math.atan2(aimY - p.y, aimX - p.x); let cible = null, mieux = Infinity;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d > (proche ? PORTEE_PROCHE : PORTEE_AIDE)) continue;
    let q = Math.abs(Math.atan2(dy, dx) - a); if (q > Math.PI) q = Math.PI * 2 - q;
    const note = proche ? d : q + d / 3000;
    if (!proche && q > CONE || note >= mieux || !libre(state.map, p.x, p.y, e.x, e.y)) continue;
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
  .t-grenade.vide { opacity: .4; }
  .t-laser.allume { color: #ff8d84; border-color: #ff4a3d; }
  body.tactile .hud-sante { left: max(44px, env(safe-area-inset-left)); top: 12px; width: 150px; } body.tactile .hud-ligne { font-size: 13px; gap: 6px; }
  body.tactile .hud-rue { font-size: 11px; margin-top: 4px; }
  body.tactile .hud-vague { top: 8px; } body.tactile .hud-vague .hud-titre, body.tactile .hud-score .hud-titre { font-size: 26px; line-height: 26px; } body.tactile .hud-vague span { font-size: 11px; }
  body.tactile .hud-score { right: 60px; top: 8px; } body.tactile .hud-record, body.tactile .hud-son { font-size: 10px; } body.tactile .hud-combo { font-size: 13px; }
  body.tactile .hud-laser { display: none !important; }
  body.tactile .hud-arme { right: 170px; bottom: 10px; gap: 14px; } body.tactile .hud-jauge { height: 14px; } body.tactile .hud-mun { font-size: 30px; line-height: 28px; } body.tactile .hud-nom { font-size: 11px; }
  body.tactile .hud-armes { gap: 4px; } body.tactile .hud-grenades { padding-bottom: 32px; font-size: 15px; }
  body.tactile .hud-case { width: 34px; height: 28px; border-radius: 6px; background: rgba(12,13,16,.6); box-shadow: inset 0 0 0 2px rgba(255,255,255,.25); pointer-events: auto; touch-action: none; }
  body.tactile .hud-case.courante { box-shadow: inset 0 0 0 2px var(--hud-accent); background: rgba(0,0,0,.6); } body.tactile .hud-case.prochaine { opacity: .35; }
  body.tactile .hud-case.vide:not(.courante) { box-shadow: inset 0 0 0 2px rgba(232,71,59,.7); }
  body.tactile .hud-mention { right: 6px; font-size: 10px; bottom: 2px; }
  @media (max-width: 560px) { body.tactile .hud-score { top: 52px; right: 8px; } body.tactile .hud-sante { width: 120px; }
    body.tactile .hud-arme { right: auto; left: 50%; transform: translateX(-50%); } body.tactile .hud-courante { text-align: center; } body.tactile .hud-armes { justify-content: center; } }
`;

export function createTactile(racine, opts = {}) {
  const vraie = opts.api || globalThis.navigator, surPause = opts.surPause || (() => {}), surArme = opts.surArme || (() => {});
  if (!document.getElementById('tactile-style')) { const s = document.createElement('style'); s.id = 'tactile-style'; s.textContent = CSS; document.head.append(s); }
  document.body.classList.add('tactile');
  racine.id = 'tactile'; racine.hidden = true; racine.textContent = '';
  const noeud = (balise, classe, texte = '') => { const n = document.createElement(balise); n.className = classe; n.textContent = texte; racine.append(n); return n; };

  const pad = { connected: true, index: 90, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }, liste = [pad];
  const appui = (i, oui) => { pad.buttons[i].pressed = oui; pad.buttons[i].value = oui ? 1 : 0; };
  const stick = (axe, classe) => { const n = noeud('div', 't-stick ' + classe); n.append(document.createElement('i')); return { n, bouton: n.firstChild, axe, doigt: null, x0: 0, y0: 0, dx: 0, dy: 0 }; };
  const gauche = stick(0, 'marche'), droite = stick(2, 'tir');
  const pause = noeud('button', 't-pause', '❚❚'), recharge = noeud('button', 't-recharge', '↻'), laser = noeud('button', 't-laser', 'LASER');
  const grenade = noeud('button', 't-grenade', 'GREN.'), nbGrenades = document.createElement('b'); grenade.append(nbGrenades);
  for (const [n, nom] of [[pause, 'Pause'], [recharge, 'Recharger'], [laser, 'Visée laser'], [grenade, 'Lancer une grenade']]) { n.type = 'button'; n.tabIndex = -1; n.setAttribute('aria-label', nom); }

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
  for (const [n, i] of [[recharge, 2], [laser, 11], [grenade, 4]]) n.addEventListener('pointerdown', () => demandes.add(i));
  document.addEventListener('pointerdown', e => {
    const c = !racine.hidden && e.target.closest && e.target.closest('.hud-case.vue'); if (!c || c.classList.contains('prochaine')) return;
    e.preventDefault(); surArme([...c.parentNode.children].indexOf(c));
  });
  // Safari zoome encore au double appui et au pincement
  for (const g of ['gesturestart', 'dblclick']) document.addEventListener(g, e => e.preventDefault());

  const relacher = () => { lacher(gauche); lacher(droite); demandes.clear(); for (let i = 0; i < 16; i++) appui(i, false); };
  relacher();
  let vuRecharge = null, vuLaser = null, vuGrenades = null;
  return {
    api: {
      getGamepads() {
        let l = null; try { l = vraie && vraie.getGamepads ? vraie.getGamepads() : null; } catch { /* interdit dans ce cadre */ }
        if (l) for (const g of l) if (g && g.connected !== false) return l;
        appui(2, demandes.delete(2)); appui(11, demandes.delete(11)); appui(4, demandes.delete(4));
        return liste;
      },
    },
    relacher,
    montrer(oui) { if (racine.hidden === !oui) return; racine.hidden = !oui; relacher(); },
    maj(state) {
      const r = !!WEAPONS[state.player.weapon].mag, l = WEAPONS[state.player.weapon].type === 'melee' || !state.laser.niveau ? 0 : state.laser.actif ? 2 : 1;
      if (r !== vuRecharge) { vuRecharge = r; recharge.hidden = !r; }
      if (l !== vuLaser) { vuLaser = l; laser.hidden = !l; laser.classList.toggle('allume', l === 2); }
      const g = state.player.grenades || 0;
      if (g !== vuGrenades) { vuGrenades = g; nbGrenades.textContent = g; grenade.classList.toggle('vide', !g); }
    },
    viser(state, cmd) {
      if (droite.doigt === null) return;
      const proche = Math.hypot(droite.dx, droite.dy) < SEUIL_GLISSE;
      if (!proche && !cmd.fire) return;
      const e = cibleAidee(state, cmd.aimX, cmd.aimY, proche);
      if (e) { cmd.aimX = e.x; cmd.aimY = e.y; }
      if (proche) cmd.fire = !!e;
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
