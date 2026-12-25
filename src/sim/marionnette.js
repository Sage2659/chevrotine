// Ragdoll tenu par des fils : le corps physique (ragdoll.js) reste mou, mais des fils tirent certains de ses points vers une
// place qui change avec le temps. Ainsi un zombie se relève, tombe à genoux, titube ou se traîne en poupée de chiffon,
// désarticulé, au lieu de jouer une animation. Pur : ni hasard (un tremblement tiré de l'id), ni DOM.
//   lancerJeu(c, mode) : c.jeu = { mode, t, duree, ax, ay (point d'appui au sol), fx, fy (face), lache } ;
//   tirerFils(c, dt) → false quand le jeu est fini (appelée à chaque pas de ragdoll.js, après le mouvement libre).
// Points : 0 tête, 1 poitrine, 2 bassin, 3 main G, 4 main D, 5 pied G, 6 pied D (hauteurs en unités, z = 0 : le sol du corps).
// Modes :
//   releve : renversé sur le dos, il s'assoit, pousse sur ses jambes, manque de retomber, se redresse, la tête pendante d'abord ;
//   genoux : (mort lente) s'affaisse à genoux, oscille, puis tombe en avant ;
//   pas    : (mort lente) quelques pas titubants de marionnette, penché de plus en plus, puis s'effondre en avant ;
//   rampe  : (mort lente) tombe en avant, puis se traîne un peu sur les mains ;
//   debout : (duel) mort, il reste debout, ballant ; chaque balle le secoue (secouerDebout) ; à la jeu.max-ième, ou au bout du temps, il s'écroule dans le sens du dernier coup.
export const DUREES = { releve: 1.5, genoux: 1.8, pas: 1.6, rampe: 3, debout: 2.6 };
const LACHE = { releve: Infinity, genoux: .72, pas: 1, rampe: 1, debout: .99 };   // part de la durée où les fils lâchent ; relevé : tenu jusqu'à relever() (ragdoll.js)
// rampe : il se traîne à VITESSE_TRAINE (u/s, régulier, sans élan qui s'accumule), TRAINE_MAX × H au plus ; une main par MAIN_S s.
const PAS_S = .55, VITESSE_PAS = 30, VITESSE_TRAINE = 6, TRAINE_MAX = .3, MAIN_S = 1.2;

const lisse = (u, a, b) => { const x = Math.min(1, Math.max(0, (u - a) / (b - a))); return x * x * (3 - 2 * x); };
const bosse = (u, c, l) => Math.max(0, 1 - Math.abs(u - c) / l);

function tirer(p, x, y, z, k) {
  if (x !== null) { const dx = (x - p.x) * k, dy = (y - p.y) * k; p.x += dx; p.y += dy; p.ox += dx * .6; p.oy += dy * .6; }   // amorti : il suit sans s'emballer
  if (z !== null) { const dz = (z - p.z) * k; p.z += dz; p.oz += dz * .6; }
}

export function lancerJeu(c, mode) {
  const P = c.pts, b = P[2], mx = (P[5].x + P[6].x) / 2, my = (P[5].y + P[6].y) / 2;
  let fx, fy, ax = b.x, ay = b.y;
  if (mode === 'releve') {                          // face à ses pieds, debout entre le bassin et les pieds
    const d = Math.hypot(mx - b.x, my - b.y) || 1; fx = (mx - b.x) / d; fy = (my - b.y) / d;
    ax = b.x + (mx - b.x) * .35; ay = b.y + (my - b.y) * .35;
  } else { fx = Math.cos(c.ang); fy = Math.sin(c.ang); }
  c.jeu = { mode, t: 0, duree: DUREES[mode], ax, ay, fx, fy, lache: false };
  c.settled = false; c.still = 0; c.life = 0;
}

function pousser(c, i, m) { const j = c.jeu, p = c.pts[i]; p.ox -= j.fx * m / 60; p.oy -= j.fy * m / 60; }   // élan (unités/s) vers l'avant

// Une balle de plus dans un mort encore debout : le haut du corps part, les fils mollissent un instant, il recule d'un pas. Vrai s'il tombe.
export function secouerDebout(c, ang, force, fin = false) {
  const j = c.jeu, ux = Math.cos(ang), uy = Math.sin(ang), H = c.H; j.coups = (j.coups || 0) + 1; j.mou = .16; j.fx = ux; j.fy = uy; j.touche = true;
  [1, 1, .5, 1.2, 1.2, 0, 0].forEach((k, i) => { c.pts[i].ox -= ux * force * k / 60; c.pts[i].oy -= uy * force * k / 60; c.pts[i].oz -= (i === 3 || i === 4 ? 120 : 0) / 60; });
  const s = j.coups % 2 ? 1 : -1; j.ax += ux * .16 * H - uy * s * .06 * H; j.ay += uy * .16 * H + ux * s * .06 * H;
  j.t = Math.min(j.t, j.duree * .45);                // encore un moment debout, s'il n'a pas eu son compte
  if (!fin && j.coups < (j.max || 3)) return false;
  for (const i of [0, 1, 2]) { c.pts[i].ox -= ux * force * .8 / 60; c.pts[i].oy -= uy * force * .8 / 60; } c.jeu = null; return true;
}

export function tirerFils(c, dt) {
  const j = c.jeu; if (!j) return false;
  j.t += dt;
  const u = Math.min(1, j.t / j.duree), H = c.H, P = c.pts, z0 = c.z0 || 0, sx = -j.fy, sy = j.fx;
  const tremble = .65 + .35 * Math.sin(j.t * 19 + c.id * 1.7);   // à-coups : il force, lâche, reforce
  if (u >= (LACHE[j.mode] ?? 1)) {                  // les fils lâchent : il tombe en avant
    if (!j.lache) { j.lache = true; if (j.mode !== 'rampe') { pousser(c, 0, 70); pousser(c, 1, 45); } }
    if (u >= 1) { c.jeu = null; return false; }
    return true;
  }
  if (j.mode === 'debout') {                        // pieds écartés, bras ballants, la tête sur la poitrine ; il oscille de plus en plus
    if (j.gx === undefined) { j.gx = j.fx; j.gy = j.fy; } if (j.mou > 0) j.mou -= dt;
    const k = j.mou > 0 ? .3 : 1, a = (.02 + .05 * u) * H, gx = j.gx, gy = j.gy, lx = -gy, ly = gx, bx = Math.sin(j.t * 3.1 + c.id) * a, by = Math.sin(j.t * 4.3) * a * .8, plie = lisse(u, .75, 1) * .1 * H;
    tirer(P[2], j.ax + lx * bx * .5, j.ay + ly * bx * .5, z0 + H * .52 - plie, .24 * k);
    tirer(P[1], j.ax + gx * (by - .02 * H) + lx * bx, j.ay + gy * (by - .02 * H) + ly * bx, z0 + H * .77 - plie, .3 * k);
    tirer(P[0], j.ax + gx * (.05 * H + by) + lx * bx * 1.4, j.ay + gy * (.05 * H + by) + ly * bx * 1.4, z0 + H * .94 - plie, .16 * k);   // elle pend un peu
    for (const [i, s] of [[5, -1], [6, 1]]) tirer(P[i], j.ax + lx * s * .12 * H - gx * s * .04 * H, j.ay + ly * s * .12 * H - gy * s * .04 * H, null, .14);
    for (const [i, s] of [[3, -1], [4, 1]]) tirer(P[i], j.ax + lx * (s * .19 * H + bx) + gx * .05 * H, j.ay + ly * (s * .19 * H + bx) + gy * .05 * H, z0 + H * .42, .04 * k);
  } else if (j.mode === 'releve') {
    const zb = z0 + H * (.52 * lisse(u, .25, .9) - .08 * bosse(u, .5, .12));             // pousse, manque de retomber
    const zc = z0 + H * (.35 * lisse(u, 0, .3) + .39 * lisse(u, .3, .95));                // s'assoit, puis se redresse
    const avant = .2 * H * (1 - lisse(u, .6, 1));                                          // penché sur ses pieds, puis droit
    tirer(P[2], j.ax, j.ay, zb, .1 * tremble);
    tirer(P[1], j.ax + j.fx * avant, j.ay + j.fy * avant, zc, .14 * tremble);
    tirer(P[0], j.ax + j.fx * (avant + .05 * H * (1 - lisse(u, .7, 1))), j.ay + j.fy * (avant + .05 * H * (1 - lisse(u, .7, 1))), zc + H * .2 * lisse(u, .45, .95), .05 + .07 * lisse(u, .5, .9));   // la tête pend
    const kp = .08 * lisse(u, .1, .5);
    for (const [i, s] of [[5, -1], [6, 1]]) tirer(P[i], j.ax + sx * s * .082 * H, j.ay + sy * s * .082 * H, null, kp);   // ramène les pieds sous lui
  } else if (j.mode === 'genoux') {
    const f = lisse(u, 0, .3), ax = j.ax - j.fx * .05 * H, ay = j.ay - j.fy * .05 * H;
    const balance = Math.sin(j.t * 5) * .04 * H;
    tirer(P[2], ax, ay, z0 + H * (.52 - .3 * f), .12 * tremble);
    tirer(P[1], ax + j.fx * (.06 * H + balance), ay + j.fy * (.06 * H + balance), z0 + H * (.74 - .24 * f), .1 * tremble);
    tirer(P[0], null, null, z0 + H * (.62 - .2 * f), .03);
    for (const [i, s] of [[5, -1], [6, 1]]) tirer(P[i], ax - j.fx * .22 * H * f + sx * s * .1 * H, ay - j.fy * .22 * H * f + sy * s * .1 * H, null, .1);   // pieds derrière : à genoux
  } else if (j.mode === 'pas') {
    const d = VITESSE_PAS * j.t, ax = j.ax + j.fx * d, ay = j.ay + j.fy * d, ph = j.t / PAS_S;
    const penche = (.08 + .14 * u) * H, bob = Math.abs(Math.sin(ph * Math.PI)) * .03 * H;
    tirer(P[2], ax, ay, z0 + H * .5 + bob, .12 * tremble);
    tirer(P[1], ax + j.fx * penche + sx * Math.sin(ph * Math.PI) * .05 * H, ay + j.fy * penche + sy * Math.sin(ph * Math.PI) * .05 * H, z0 + H * (.72 - .1 * u), .12 * tremble);
    tirer(P[0], null, null, z0 + H * (.84 - .14 * u), .03);
    for (const [i, s, dec] of [[5, -1, 0], [6, 1, 1]]) {   // un pied après l'autre, traîné plus que levé
      const q = (ph + dec) % 2, leve = q < 1, x = leve ? -.15 + .35 * q : .2 - .35 * (q - 1);
      tirer(P[i], ax + j.fx * x * H + sx * s * .09 * H, ay + j.fy * x * H + sy * s * .09 * H, leve ? z0 + Math.sin(q * Math.PI) * .06 * H : null, .2);
    }
  } else if (j.mode === 'rampe') {
    if (j.t < .02) { pousser(c, 0, 35); pousser(c, 1, 20); }   // tombe en avant, sans être projeté
    if (j.t > .6) {                                  // à plat : une main loin devant, puis l'autre ; le corps suit un peu
      if (j.bx === undefined) { j.bx = P[1].x; j.by = P[1].y; j.traine = 0; }   // les mains s'agrippent devant là où il est tombé
      const ph = (j.t - .6) / MAIN_S, b = { x: j.bx + j.fx * j.traine, y: j.by + j.fy * j.traine };
      for (const [i, dec] of [[3, 0], [4, .5]]) {
        const q = (ph + dec) % 1;
        tirer(P[i], b.x + j.fx * (.1 + .15 * (1 - q)) * H + sx * (i === 3 ? -1 : 1) * .12 * H, b.y + j.fy * (.1 + .15 * (1 - q)) * H + sy * (i === 3 ? -1 : 1) * .12 * H, null, .12);
      }
      if (j.traine < TRAINE_MAX * H) {                // le haut du corps glisse, d'un pas égal ; plus d'élan gardé
        const pas = Math.min(VITESSE_TRAINE * dt, TRAINE_MAX * H - j.traine); j.traine += pas;
        for (const i of [0, 1]) { P[i].x += j.fx * pas; P[i].y += j.fy * pas; P[i].ox += j.fx * pas; P[i].oy += j.fy * pas; }
      }
    }
  }
  return true;
}
