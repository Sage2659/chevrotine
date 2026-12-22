// Entrées : clavier, souris, manette. Tout accès DOM passe par les paramètres (testable).
const DEAD = 0.2;
const PORTEE = 220, PORTEE_STICK = 200;   // distance visée à la manette : 220, plus 200 stick droit à fond, 100 sans stick (ancien:1623)
const KEYS = {
  up: ['KeyW', 'KeyZ', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'KeyQ', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
};
const DIRECTIONS = Object.values(KEYS).flat();
const SQ = Math.SQRT1_2;
// Base par défaut : directions écran -> monde (vue isométrique de l'ancien jeu : droite = (1,-1), bas = (1,1)).
export const DEFAULT_BASIS = { right: [SQ, -SQ], down: [SQ, SQ] };

function dead(v) { return Math.abs(v) < DEAD ? 0 : v; }

export function createInput(canvas, gamepadApi = (typeof navigator !== 'undefined' ? navigator : null), keyTarget = globalThis, opts = {}) {
  const basis = opts.basis || DEFAULT_BASIS;
  const keys = new Set();
  const m = { px: 0, py: 0, seen: false, down: false, droit: false };
  let stepReq = 0, indexReq = null, reloadReq = false, laserReq = false, grenadeReq = false, usePad = false, passerReq = false, padAvant = null;
  let padSuivant = false, padPrecedent = false, padRecharge = false, padLaser = false, padGrenade = false;   // boutons d'arme à l'image précédente
  let lastAim = [1, 0], portee = PORTEE + PORTEE_STICK / 2;

  const rel = e => {
    const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const on = (t, ev, fn) => t && t.addEventListener && t.addEventListener(ev, fn);
  on(keyTarget, 'keydown', e => {
    keys.add(e.code); usePad = false;
    if (!e.repeat && !DIRECTIONS.includes(e.code)) passerReq = true;   // passer le ralenti de fin de vague
    const chiffre = /^(?:Digit|Numpad)(\d)$/.exec(e.code);   // 1–9 puis 0 : rangs 0 à 9 ; sans effet au-delà de la dernière arme (game.js)
    if (chiffre) indexReq = (Number(chiffre[1]) + 9) % 10;
    if (!e.repeat) { if (e.code === 'KeyE') stepReq++; else if (e.code === 'KeyR') reloadReq = true; else if (e.code === 'KeyL') laserReq = true; else if (e.code === 'KeyG') grenadeReq = true; }
  });
  on(keyTarget, 'keyup', e => keys.delete(e.code));
  on(keyTarget, 'blur', () => { keys.clear(); m.down = m.droit = false; });
  on(canvas, 'mousemove', e => { [m.px, m.py] = rel(e); m.seen = true; usePad = false; });
  // clic gauche : tir, coups de mêlée au hasard ; clic droit : coup vertical (armes à feu : tir aussi)
  on(canvas, 'mousedown', e => { passerReq = true; if (e.button === 0 || e.button === 2) { m[e.button ? 'droit' : 'down'] = true; [m.px, m.py] = rel(e); m.seen = true; usePad = false; } });
  on(keyTarget, 'mouseup', e => { if (e.button === 0) m.down = false; else if (e.button === 2) m.droit = false; });
  on(canvas, 'contextmenu', e => { if (e.preventDefault) e.preventDefault(); });
  on(canvas, 'wheel', e => { stepReq += e.deltaY < 0 ? -1 : 1; if (e.preventDefault) e.preventDefault(); });

  const toWorld = (sx, sy) => [basis.right[0] * sx + basis.down[0] * sy, basis.right[1] * sx + basis.down[1] * sy];
  // Stick : la direction à l'écran est exactement la sienne, sol écrasé 2:1 compris (ancien:1613). Le clavier et la croix gardent
  // la base ci-dessus : leurs diagonales suivent les axes de la carte (les murs de l'arène ; à Bressuire, les rues vont en tous sens).
  const stickToWorld = (sx, sy) => { const [x, y] = toWorld(sx, sy * 2), k = Math.hypot(sx, sy) / (Math.hypot(x, y) || 1); return [x * k, y * k]; };
  const anyKey = list => list.some(k => keys.has(k));

  function findPad() {
    let pads = null;
    try { pads = gamepadApi && gamepadApi.getGamepads ? gamepadApi.getGamepads() : null; } catch (_) { pads = null; }
    if (!pads) return null;
    for (const g of pads) if (g && g.connected !== false) return g;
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
    relacher() { passerReq = false; padAvant = null; keys.clear(); m.down = m.droit = false; stepReq = 0; indexReq = null; reloadReq = laserReq = grenadeReq = false; padSuivant = padPrecedent = padRecharge = padLaser = padGrenade = true; },
    // reload : R ou bouton X. laser : L ou clic du stick droit. grenade : G ou LB. Une fois par appui.
    read(screenToGround, player) {
      const out = { passer: passerReq, moveX: 0, moveY: 0, aimX: player.x + lastAim[0] * portee, aimY: player.y + lastAim[1] * portee, fire: false, vertical: false, reload: false, laser: false, grenade: false, weaponStep: 0, weaponIndex: null };
      // clavier : direction écran
      let sx = (anyKey(KEYS.right) ? 1 : 0) - (anyKey(KEYS.left) ? 1 : 0);
      let sy = (anyKey(KEYS.down) ? 1 : 0) - (anyKey(KEYS.up) ? 1 : 0);
      const g = findPad();
      api.gamepadConnected = !!g;
      if (!g) usePad = false;
      let padFire = false, padVertical = false, padStep = 0, aimStick = null, stick = null;
      if (g) {
        const ax = g.axes || [];
        const lx = dead(ax[0] || 0), ly = dead(ax[1] || 0), rx = dead(ax[2] || 0), ry = dead(ax[3] || 0);
        const suivant = btn(g, 5), precedent = btn(g, 3), recharge = btn(g, 2), laser = btn(g, 11), grenade = btn(g, 4);   // RB, Y, X, clic du stick droit, LB
        padFire = btn(g, 7) || btn(g, 6); padVertical = btn(g, 6) && !btn(g, 7);   // RT : tir, coups au hasard ; LT : coup vertical
        padStep = (suivant && !padSuivant ? 1 : 0) - (precedent && !padPrecedent ? 1 : 0);
        if (recharge && !padRecharge) { reloadReq = true; usePad = true; }
        if (laser && !padLaser) { laserReq = true; usePad = true; }
        if (grenade && !padGrenade) { grenadeReq = true; usePad = true; }
        const boutons = (g.buttons || []).map((b, i) => i < 12 || i > 15 ? !!b && (b.pressed || b.value > .5) : false);   // croix exclue : c'est la direction
        if (padAvant && boutons.some((b, i) => b && !padAvant[i])) out.passer = true;
        padAvant = boutons;
        padSuivant = suivant; padPrecedent = precedent; padRecharge = recharge; padLaser = laser; padGrenade = grenade;
        const cx = (btn(g, 15) ? 1 : 0) - (btn(g, 14) ? 1 : 0), cy = (btn(g, 13) ? 1 : 0) - (btn(g, 12) ? 1 : 0);   // croix
        if (cx || cy || lx || ly || rx || ry || padFire || padStep) usePad = true;
        sx += cx; sy += cy;
        if (lx || ly) stick = stickToWorld(lx, ly);
        if (rx || ry) aimStick = [rx, ry];
      } else padSuivant = padPrecedent = padRecharge = padLaser = padGrenade = false;
      let [wx, wy] = toWorld(sx, sy);
      if (stick) { wx += stick[0]; wy += stick[1]; }
      const ml = Math.hypot(wx, wy);
      if (ml > .01) { out.moveX = wx / Math.max(1, ml); out.moveY = wy / Math.max(1, ml); }
      if (usePad && g) {
        portee = PORTEE + PORTEE_STICK * (aimStick ? Math.min(1, Math.hypot(aimStick[0], aimStick[1])) : .5);
        if (aimStick) { const [x, y] = stickToWorld(aimStick[0], aimStick[1]), l = Math.hypot(x, y) || 1; lastAim = [x / l, y / l]; }
        else if (ml > .3) { const l = Math.hypot(out.moveX, out.moveY) || 1; lastAim = [out.moveX / l, out.moveY / l]; }
        out.aimX = player.x + lastAim[0] * portee; out.aimY = player.y + lastAim[1] * portee;
        out.fire = padFire || m.down || !!m.droit; out.vertical = padVertical || !!m.droit && !m.down;
      } else if (m.seen && screenToGround) {
        const r = screenToGround(m.px, m.py);
        if (r) {
          const gx = Array.isArray(r) ? r[0] : r.x, gy = Array.isArray(r) ? r[1] : r.y;
          out.aimX = gx; out.aimY = gy;
          const l = Math.hypot(gx - player.x, gy - player.y);
          if (l > 1) lastAim = [(gx - player.x) / l, (gy - player.y) / l];
        }
        out.fire = m.down || !!m.droit;
      } else out.fire = m.down || !!m.droit;
      if (!usePad || !g) out.vertical = !!m.droit && !m.down;
      out.weaponStep = Math.max(-1, Math.min(1, stepReq + padStep));
      stepReq = 0;
      out.reload = reloadReq; out.laser = laserReq; out.grenade = grenadeReq; reloadReq = laserReq = grenadeReq = passerReq = false;
      if (indexReq !== null) { out.weaponIndex = indexReq; indexReq = null; }
      return out;
    },
  };
  return api;
}
