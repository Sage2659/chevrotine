// Entrées : clavier, souris, manette. Tout accès DOM passe par les paramètres (testable).

const DEAD = 0.2;
export const EMPLACEMENT = 100;                     // roguelite : les touches 1 à 4 désignent un emplacement (inventaire.js), rendu en 100, 101…
export const VISE_ACTIF = .45;   // stick de visée poussé au-delà : il met en joue (en deçà, l'arme reste baissée)
// Le viseur est toujours à VISEE_MAX du héros (souris comme manette) : la souris, le stick ne donnent que la direction.
export const VISEE_MAX = 184;
export const ROUE_MS = 220;                         // Y tenu plus longtemps : la roue des armes ; relâché avant : l'arme d'avant
const ROUE_STICK = .5, ROUE_SOURIS = 26;            // stick droit poussé au-delà, souris déplacée de tant de px : une arme est montrée
const KEYS = {
  up: ['KeyW', 'KeyZ', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'KeyQ', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
};
const SQ = Math.SQRT1_2;
// Base par défaut : directions écran -> monde (vue isométrique de l'ancien jeu : droite = (1,-1), bas = (1,1)).
export const DEFAULT_BASIS = { right: [SQ, -SQ], down: [SQ, SQ] };

function dead(v) { return Math.abs(v) < DEAD ? 0 : v; }

export function createInput(canvas, gamepadApi = (typeof navigator !== 'undefined' ? navigator : null), keyTarget = globalThis, opts = {}) {
  const basis = opts.basis || DEFAULT_BASIS;
  const keys = new Set();
  const m = { px: 0, py: 0, seen: false, down: false, droit: false };
  const horloge = opts.horloge || (() => performance.now());
  // Y : depuis quand il est tenu (ms), null relâché ; un appui bref au clavier compte même entre deux lectures ; roue : ouverte, où était la souris
  let yDepuis = null, yAppui = false, yBloque = false, roue = null, stickBloque = false;
  let clicReq = false;                               // clic gauche plus bref qu'une image : il compte quand même
  let stepReq = 0, indexReq = null, reloadReq = false, laserReq = false, grenadeReq = false, piedReq = false, crosseReq = false, cacReq = false, lancerReq = false, acheverReq = false, ralentirReq = false, usePad = false;
  // s'accroupir (tous les modes) ; mode roguelite (api.roguelite) : lampe, se soigner, carte, fouiller ; une fois par appui
  let accroupiReq = false, lampeReq = false, soinReq = false, carteReq = false, interReq = false, sacReq = false;
  let padAccroupi = false, padLampe = false, padSoin = false, padCarte = false, padInter = false, padSac = false;
  let padRecharge = false, padLaser = false, padGrenade = false, padPied = false, padCrosse = false, padCac = false, padLancer = false, padAchever = false, padRalentir = false;   // boutons d'arme à l'image précédente
  // manette : il met en joue tant que le stick droit est poussé ou qu'il tire, et encore VISE_TENUE lectures après
  const VISE_TENUE = 30; let viseN = 0;
  let lastAim = [1, 0];   const portee = VISEE_MAX;

  const rel = e => {
    const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const on = (t, ev, fn) => t && t.addEventListener && t.addEventListener(ev, fn);
  on(keyTarget, 'keydown', e => {
    keys.add(e.code); usePad = false;
    const chiffre = /^(?:Digit|Numpad)(\d)$/.exec(e.code);   // 1–9 puis 0 : rangs 0 à 9 ; sans effet au-delà de la dernière arme (game.js)
    if (chiffre) indexReq = (Number(chiffre[1]) + 9) % 10 + (api.roguelite ? EMPLACEMENT : 0);
    if (!e.repeat && (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight')) accroupiReq = true;   // tous les modes : s'accroupir, glisser en courant
    if (!e.repeat && api.roguelite) {
      if (e.code === 'KeyF') lampeReq = true; else if (e.code === 'KeyH') soinReq = true; else if (e.code === 'KeyE') interReq = true; else if (e.code === 'KeyI') sacReq = true; else if (e.code === 'KeyX') acheverReq = true; else if (e.code === 'KeyN') ralentirReq = true;
      else if (e.code === 'Tab' || e.code === 'KeyM') carteReq = true;
      if (e.code === 'Tab' && e.preventDefault) e.preventDefault();
    }
    if (!e.repeat && api.duel && e.code === 'KeyE') interReq = true;   // duel : prendre une arme du mur (sim/duel.js)
    if (!e.repeat) { if (e.code === 'KeyE' && !api.roguelite && !api.duel) stepReq++; else if (e.code === 'KeyR') reloadReq = true; else if (e.code === 'KeyL') laserReq = true; else if (e.code === 'KeyG') grenadeReq = true; else if (e.code === 'KeyB' || e.code === 'Space') piedReq = true; else if (e.code === 'KeyV') crosseReq = true; else if (e.code === 'KeyT') lancerReq = true; else if (e.code === 'KeyY') yAppui = true; }
  });
  on(keyTarget, 'keyup', e => keys.delete(e.code));
  on(keyTarget, 'blur', () => { keys.clear(); m.down = m.droit = clicReq = false; });
  on(canvas, 'mousemove', e => { [m.px, m.py] = rel(e); m.seen = true; usePad = false; });
  // clic gauche : tir, coups de mêlée ; clic droit : il vise (out.vise)
  on(canvas, 'mousedown', e => { if (e.button === 1 || e.button === 3 || e.button === 4) { if (api.roguelite) ralentirReq = true; if (e.preventDefault) e.preventDefault(); } if (e.button === 0 || e.button === 2) { m[e.button ? 'droit' : 'down'] = true; if (!e.button) clicReq = true; [m.px, m.py] = rel(e); m.seen = true; usePad = false; } });
  on(keyTarget, 'mouseup', e => { if ((e.button === 3 || e.button === 4) && api.roguelite && e.preventDefault) e.preventDefault(); if (e.button === 0) m.down = false; else if (e.button === 2) m.droit = false; });
  on(canvas, 'contextmenu', e => { if (e.preventDefault) e.preventDefault(); });
  on(canvas, 'wheel', e => { stepReq += e.deltaY < 0 ? -1 : 1; if (e.preventDefault) e.preventDefault(); });

  const toWorld = (sx, sy) => [basis.right[0] * sx + basis.down[0] * sy, basis.right[1] * sx + basis.down[1] * sy];
  // Stick : la direction à l'écran est exactement la sienne, sol écrasé 2:1 compris (ancien:1613). Le clavier garde
  // la base ci-dessus : leurs diagonales suivent les axes de la carte (les murs de l'arène ; à Bressuire, les rues vont en tous sens).
  const stickToWorld = (sx, sy) => { const [x, y] = toWorld(sx, sy * 2), k = Math.hypot(sx, sy) / (Math.hypot(x, y) || 1); return [x * k, y * k]; };
  const anyKey = list => list.some(k => keys.has(k));

  function findPad() {
    let pads = null;
    try { pads = gamepadApi && gamepadApi.getGamepads ? gamepadApi.getGamepads() : null; } catch (_) { pads = null; }
    if (!pads) return null;
    let n = (typeof opts.pad === 'function' ? opts.pad() : opts.pad) || 0;   // coop : la 1re manette branchée pour le héros 1, la 2e pour le héros 2 ; une seule : au héros 2, le premier au clavier (−1 : aucune)
    for (const g of pads) if (g && g.connected !== false && n-- === 0) return g;
    return null;
  }
  const btn = (g, i) => { const b = g.buttons && g.buttons[i]; return !!b && (b.pressed || b.value > .5); };

  const api = {
    gamepadConnected: false,
    // Souris à l'écran [x, y] (px du canvas), ou null (manette, ou souris jamais bougée).
    pointer() { return m.seen && !usePad ? [m.px, m.py] : null; },
    // La manette est le dernier appareil utilisé.
    manetteUtilisee: () => usePad,
    // Stick droit, de gauche à droite (−1 à 1, zone morte comprise) : 0 sans manette. Aperçu du personnage (studio.js).
    stickDroitX() { const g = findPad(); return g ? dead((g.axes || [])[2] || 0) : 0; },
    // Rang de l'arme touchée à l'écran (tactile.js), pris en compte à la lecture suivante.
    choisirArme(i) { indexReq = i; },
    // Entrée ou sortie d'un menu : rien de ce qui a été pressé avant ne compte. Un bouton encore tenu doit être relâché
    // pour changer d'arme, recharger ou basculer le laser.
    relacher() { keys.clear(); m.down = m.droit = clicReq = false; stepReq = 0; indexReq = null; reloadReq = laserReq = grenadeReq = piedReq = crosseReq = cacReq = lancerReq = acheverReq = ralentirReq = accroupiReq = lampeReq = soinReq = carteReq = interReq = sacReq = false; padRecharge = padLaser = padGrenade = padLampe = padSoin = padCarte = padAccroupi = padInter = padSac = padPied = padCrosse = padCac = padLancer = padAchever = padRalentir = true; yDepuis = roue = null; yAppui = false; yBloque = true; },
    // echange : Y (clavier et manette), appui bref : l'arme d'avant. roue : Y tenu ; roueDir : [x, y] vers l'arme montrée (stick droit ou souris), à l'écran (render/roue.js).
    // reload : R ou bouton X. laser : L ou croix droite. grenade : G, lancée sans quitter son arme (à la manette, elle se prend en main par la roue). pied : Espace, B du clavier ou bouton A. crosse : V, coup au corps à corps.
    // cac : RB, le corps à corps (game.js : l'arme de mêlée en main, sinon la crosse). achever : LT + RB ou touche X (roguelite), l'assassinat (executions.js).
    // ralentir : LT + LB, N, clic de la molette ou bouton du côté de la souris (roguelite) : le temps ralentit, ou repart (nettoyage.js).
    // lancer : T ou LB : l'arme en main (roguelite). Une fois par appui. Croix : lampe (haut), sac (bas), soin (gauche), laser (droite). vise : LT ou clic droit tenu, la caméra s'avance vers la visée (main.js).
    read(screenToGround, player) {
      const out = { moveX: 0, moveY: 0, aimX: player.x + lastAim[0] * portee, aimY: player.y + lastAim[1] * portee, fire: false, reload: false, laser: false, grenade: false, pied: false, crosse: false, cac: false, lancer: false, achever: false, vise: false, weaponStep: 0, weaponIndex: null, echange: false, roue: false, roueDir: null };
      // clavier : direction écran
      const sx = (anyKey(KEYS.right) ? 1 : 0) - (anyKey(KEYS.left) ? 1 : 0);
      const sy = (anyKey(KEYS.down) ? 1 : 0) - (anyKey(KEYS.up) ? 1 : 0);
      const g = findPad();
      api.gamepadConnected = !!g;
      if (!g) usePad = false;
      let padFire = false, padVise = false, padY = false, aimStick = null, stick = null;
      if (g) {
        const ax = g.axes || [];
        const lx = dead(ax[0] || 0), ly = dead(ax[1] || 0), rx = dead(ax[2] || 0), ry = dead(ax[3] || 0);
        const doigt = !!g.tactile, recharge = btn(g, 2), laser = btn(g, doigt ? 11 : 15), grenade = doigt && btn(g, 4), pied = btn(g, 0), lb = btn(g, doigt ? 17 : 4), rb = !doigt && btn(g, 5), crosse = doigt && btn(g, 1);   // X, croix droite, A, LB, RB ; au doigt, la grenade, la crosse, le lancer et l'assassinat ont leur bouton (tactile.js)
        padVise = btn(g, 6); padY = !doigt && btn(g, 3);
        const arme = padVise && api.roguelite, ralentir = doigt ? btn(g, 19) : lb && arme, lancer = lb && (doigt || !arme), cac = rb && !arme, achever = doigt ? btn(g, 18) : rb && arme;   // LT tenu : RB assassine, LB ralentit le temps
        padFire = btn(g, 7);                         // RT : tir, coups de mêlée ; LT : viser
        if (recharge && !padRecharge) { reloadReq = true; usePad = true; if (api.duel) interReq = true; }
        if (laser && !padLaser) { laserReq = true; usePad = true; }
        if (grenade && !padGrenade) { grenadeReq = true; usePad = true; }
        if (pied && !padPied) { piedReq = true; usePad = true; }
        if (crosse && !padCrosse) { crosseReq = true; usePad = true; }
        if (cac && !padCac) { cacReq = true; usePad = true; }
        if (lancer && !padLancer) { lancerReq = true; usePad = true; }
        if (achever && !padAchever) { acheverReq = true; usePad = true; }
        if (ralentir && !padRalentir) { ralentirReq = true; usePad = true; }
        padPied = pied; padCrosse = crosse; padCac = rb; padLancer = lb; padRalentir = doigt ? ralentir : lb; padAchever = doigt ? achever : rb; padRecharge = recharge; padLaser = laser; padGrenade = grenade;   // LT relâché, bouton encore tenu : rien de plus
        if (lx || ly || rx || ry || padFire || padVise || padY) usePad = true;
        const l3 = btn(g, 10); if (l3 && !padAccroupi) { accroupiReq = true; usePad = true; } padAccroupi = l3;   // clic du stick gauche : accroupi, glissade
        if (api.roguelite) {                         // croix : lampe (haut), sac (bas), soin (gauche) ; Select : carte ; clic du stick gauche : accroupi ; X : fouiller
          const haut = btn(g, 12), soin = btn(g, doigt ? 13 : 14), sel = btn(g, 8), sac = btn(g, doigt ? 14 : 13);   // au doigt, les numéros de tactile.js
          if (haut && !padLampe) lampeReq = true; if (soin && !padSoin) soinReq = true; if (sel && !padCarte) carteReq = true;
          if (sac && !padSac) sacReq = true;
          // au doigt, recharger et fouiller ont chacun leur bouton (tactile.js)
          const inter = g.tactile ? btn(g, 16) : recharge; if (inter && !padInter) interReq = true;
          if (haut || soin || sel || inter || sac) usePad = true;
          padLampe = haut; padSoin = soin; padCarte = sel; padInter = inter; padSac = sac;
          if (lx || ly) out.marche = Math.hypot(lx, ly) < .65;   // stick à moitié poussé : il marche
        }
        if (lx || ly) stick = stickToWorld(lx, ly);
        if (rx || ry) aimStick = [rx, ry];
      } else padPied = padCrosse = padCac = padLancer = padAchever = padRalentir = padRecharge = padLaser = padGrenade = padLampe = padSoin = padCarte = padAccroupi = padInter = padSac = false;
      // Y : bref, l'arme d'avant ; tenu, la roue, dont le stick droit ou la souris montre une arme sans toucher à la visée
      const yTenu = padY || keys.has('KeyY') || yAppui; yAppui = false;
      if (yBloque) yBloque = yTenu;
      else if (yTenu) { const t = horloge(); if (yDepuis === null) yDepuis = t; if (t - yDepuis >= ROUE_MS && !roue) roue = { x: m.px, y: m.py }; }
      else if (yDepuis !== null) { if (roue) stickBloque = true; else out.echange = true; yDepuis = roue = null; }
      if (roue) {
        out.roue = true;
        if (usePad) out.roueDir = aimStick && Math.hypot(aimStick[0], aimStick[1]) > ROUE_STICK ? aimStick : null;
        else { const dx = m.px - roue.x, dy = m.py - roue.y; if (Math.hypot(dx, dy) > ROUE_SOURIS) out.roueDir = [dx, dy]; }
        aimStick = null;
      }
      if (stickBloque) { if (aimStick) aimStick = null; else if (!roue) stickBloque = false; }   // la roue fermée, il ne vise pas là où l'arme était : le stick revient d'abord au centre
      let [wx, wy] = toWorld(sx, sy);
      if (stick) { wx += stick[0]; wy += stick[1]; }
      const ml = Math.hypot(wx, wy);
      if (ml > .01) { out.moveX = wx / Math.max(1, ml); out.moveY = wy / Math.max(1, ml); }
      if (usePad && g) {
        if (aimStick) { const [x, y] = stickToWorld(aimStick[0], aimStick[1]), l = Math.hypot(x, y) || 1; lastAim = [x / l, y / l]; }
        else if (ml > .3 && !roue) { const l = Math.hypot(out.moveX, out.moveY) || 1; lastAim = [out.moveX / l, out.moveY / l]; }
        out.aimX = player.x + lastAim[0] * portee; out.aimY = player.y + lastAim[1] * portee;
        out.fire = padFire || m.down || clicReq; out.vise = padVise;
        // il ne met en joue que le stick vraiment poussé (VISE_ACTIF, en tout sens) : un stick qui dérive au repos ne compte pas
        const vise = aimStick && Math.hypot(aimStick[0], aimStick[1]) > VISE_ACTIF;
        viseN = vise || out.fire || padVise ? VISE_TENUE : Math.max(0, viseN - 1);
        out.repos = viseN === 0;   // arme baissée : il ne vise pas (la souris, elle, vise toujours)
      } else if (roue) out.borne = m.seen;
      else if (m.seen && screenToGround) {
        const r = screenToGround(m.px, m.py);
        if (r) {
          let gx = Array.isArray(r) ? r[0] : r.x, gy = Array.isArray(r) ? r[1] : r.y;
          const l = Math.hypot(gx - player.x, gy - player.y);
          if (l > 1) lastAim = [(gx - player.x) / l, (gy - player.y) / l];
          out.aimX = player.x + lastAim[0] * VISEE_MAX; out.aimY = player.y + lastAim[1] * VISEE_MAX; out.borne = true;   // toujours à la même distance
        }
        out.fire = m.down || clicReq;
      } else out.fire = m.down || clicReq;
      clicReq = false;
      if (!usePad || !g) out.vise = !!m.droit;
      if (roue) out.fire = out.vise = false;
      out.weaponStep = Math.max(-1, Math.min(1, stepReq));
      stepReq = 0;
      out.reload = reloadReq; out.laser = laserReq; out.grenade = grenadeReq; out.pied = piedReq; out.crosse = crosseReq; out.cac = cacReq; out.lancer = lancerReq; out.achever = acheverReq; reloadReq = laserReq = grenadeReq = piedReq = crosseReq = cacReq = lancerReq = acheverReq = false;
      if (indexReq !== null) { out.weaponIndex = indexReq; indexReq = null; }
      if (api.roguelite) {
        out.ralentir = ralentirReq; out.lampe = lampeReq; out.soigner = soinReq; out.carte = carteReq; out.interagir = interReq; out.sac = sacReq;
        if (keys.has('ShiftLeft') || keys.has('ShiftRight')) out.marche = true;
        out.marche = !!out.marche;
      }
      out.accroupi = accroupiReq; if (api.duel) out.interagir = interReq;
      ralentirReq = accroupiReq = lampeReq = soinReq = carteReq = interReq = sacReq = false;
      return out;
    },
  };
  return api;
}
