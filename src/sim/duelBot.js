// L'adversaire du mode duel, joué par l'ordinateur : il donne les mêmes commandes qu'un joueur (game.js : updatePlayer), sans rien savoir de plus que lui :
// il voit ce qu'aucun mur ne cache, à portée d'écran, et entend les tirs. Pur, hasard par state.rng.
//   commandeBot(state, dt) → commandes du héros 2 ; oublier(state) : il revient en jeu, il repart de zéro
// Au pistolet, il prend d'abord sur l'établi le plus proche l'arme dont il a envie ; il va achever celui qui rampe ; ensuite il fait sa ronde, ou va où il a vu ou entendu l'autre.
import { WEAPONS } from './config.js';
import { createField, computeField, fieldStep } from './field.js';
import { isSolid } from './arena.js';
import { ligneDeTir } from './duel.js';
import { deuxMains, manchot } from './duelCorps.js';
import { corpsDebout } from './duelChutes.js';

// Distance qu'il cherche et distance de tir, selon son arme (unités).
const JEU = { pistol: [200, 430], m1911: [220, 480], deagle: [230, 460], spas: [90, 210], double: [75, 170], verrou: [360, 640], sniper: [420, 720], katana: [20, 78] };
export const BOT = { reaction: .34, vue: 620, vueLunette: 760, tourne: 8, erreur: .17, erreurFine: .035, memoire: 5, ouie: 700 };   // s, unités, rad/s, rad

const neuf = map => ({ champ: createField(map), but: -1, butT: 0, vuT: 0, cap: null, err: 0, errT: 0, sens: 1, sensT: 0, pauseT: 0, souvenir: null, ronde: null, envie: null, bloqueT: 0, bx: 0, by: 0 });
export function oublier(state) { state.duel.ia = null; }

const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const libre = (map, x, y) => { const c = Math.floor(x / map.tile), r = Math.floor(y / map.tile); return c >= 0 && r >= 0 && c < map.cols && r < map.rows && !isSolid(map, r * map.cols + c); };

// Vers (x, y) par le chemin le plus court : [dx, dy] unitaire, [0, 0] arrivé.
function vers(state, I, b, x, y, dt) {
  const { map } = state, T = map.tile; let c = Math.floor(x / T), r = Math.floor(y / T);
  if (isSolid(map, r * map.cols + c)) {                 // contre un mur mince, dans sa case : la case libre du même côté
    let m = Infinity, cc = c, rr = r;
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = (c + i + .5) * T, Y = (r + j + .5) * T, d = Math.hypot(X - x, Y - y); if (d < m && libre(map, X, Y) && ligneDeTir(map, x, y, X, Y)) { m = d; cc = c + i; rr = r + j; } }
    c = cc; r = rr;
  }
  const but = r * map.cols + c;
  I.butT -= dt; if (but !== I.but || I.butT <= 0) { I.but = but; I.butT = 1.5; computeField(map, c, r, { champ: I.champ }); }
  const s = fieldStep(map, I.champ.dist, b.x, b.y), tx = s ? (s.c + .5) * T : x, ty = s ? (s.r + .5) * T : y, d = Math.hypot(tx - b.x, ty - b.y);
  return d < (s ? 1 : 8) ? [0, 0] : [(tx - b.x) / d, (ty - b.y) / d];
}

export function commandeBot(state, dt) {
  const D = state.duel, [h, b] = state.joueurs, { map, rng } = state, cmd = { moveX: 0, moveY: 0, fire: false };
  if (b.aTerre || D.attente > 0) return cmd;
  const I = D.ia || (D.ia = neuf(map));
  if (b.agonie) { const d = Math.hypot(b.x - h.x, b.y - h.y) || 1; return { moveX: (b.x - h.x) / d, moveY: (b.y - h.y) / d, aimX: b.agonie.dos ? h.x : 2 * b.x - h.x, aimY: b.agonie.dos ? h.y : 2 * b.y - h.y, fire: false }; }   // il rampe loin de l'autre ; sur le dos, il lui fait face
  if (h.agonie && !h.enExec) {                          // il vient l'achever
    const d = Math.hypot(h.x - b.x, h.y - b.y), [ux, uy] = d < 70 && ligneDeTir(map, b.x, b.y, h.x, h.y) ? [(h.x - b.x) / (d || 1), (h.y - b.y) / (d || 1)] : vers(state, I, b, h.x, h.y, dt);
    I.cap = Math.atan2(h.y - b.y, h.x - b.x); return { moveX: ux, moveY: uy, aimX: h.x, aimY: h.y, fire: false, cac: d < 56 };
  }
  const reste = h.aTerre && D.debouts.length && b.weapon === b.feu && WEAPONS[b.feu].type !== 'melee' ? corpsDebout(state, 0) : null;
  if (reste && ligneDeTir(map, b.x, b.y, reste.pts[2].x, reste.pts[2].y)) {   // mort mais debout : il l'achève sans bouger
    const c = reste.pts[2], a = I.cap = Math.atan2(c.y - b.y, c.x - b.x), g = b.arsenal[b.feu]; I.pauseT -= dt;
    const tire = g.cd <= 0 && !(g.reloadT > 0) && I.pauseT <= 0; if (tire) I.pauseT = .3 + rng() * .15;
    return { moveX: 0, moveY: 0, aimX: b.x + Math.cos(a) * 184, aimY: b.y + Math.sin(a) * 184, vise: true, fire: tire };
  }
  const w = WEAPONS[b.feu], [voulue, tir] = JEU[b.feu], st = b.arsenal[b.feu];
  const dx = h.x - b.x, dy = h.y - b.y, dist = Math.hypot(dx, dy), vu = !h.aTerre && dist < (w.lunette ? BOT.vueLunette : BOT.vue) && ligneDeTir(map, b.x, b.y, h.x, h.y);
  I.vuT = vu ? I.vuT + dt : Math.max(0, I.vuT - dt * 1.5); if (I.cap === null) I.cap = b.angle;
  if (vu) I.souvenir = { x: h.x, y: h.y, t: state.time };
  else if (!h.aTerre && dist < BOT.ouie && h.weapon === h.feu && h.arsenal[h.feu].repos < .1 && h.arsenal[h.feu].cd > 0) I.souvenir = { x: h.x + (rng() - .5) * 90, y: h.y + (rng() - .5) * 90, t: state.time };   // il l'a entendu tirer
  if (I.souvenir && (h.aTerre || state.time - I.souvenir.t > BOT.memoire)) I.souvenir = null;

  // ---------- où aller ----------
  const recharge = st.reloadT > 0 && !(w.parCartouche && st.mag > 1), arme = b.feu !== 'pistol';
  if (I.envie && I.envie.sol && !D.armes.includes(I.envie)) I.envie = null;   // l'arme du mort n'y est plus
  if (!arme && !I.envie) {
    const bras = manchot(b), choix = [...map.stands, ...D.armes.filter(Boolean)].filter(s => !(bras && deuxMains(s.id))), pres = Math.min(...choix.map(s => Math.hypot(s.x - b.x, s.y - b.y))), l = choix.filter(s => Math.hypot(s.x - b.x, s.y - b.y) < pres + 300);
    I.envie = l[Math.floor(rng() * l.length)];
  }
  let ax = 0, ay = 0;
  if (I.presseT > 0) I.presseT -= dt;
  if (vu && !(I.presseT > 0) && (arme || dist < 260)) {   // face à face : il garde sa distance en se décalant sans cesse
    I.sensT -= dt; if (I.sensT <= 0) { I.sensT = .35 + rng() * .7; I.sens = rng() < .5 ? -1 : 1; }
    const ux = dx / dist, uy = dy / dist, k = recharge ? -1 : dist > voulue + 40 ? 1 : dist < voulue - 40 ? -.8 : 0, l = arme ? .9 : .6;
    ax = ux * k - uy * I.sens * l; ay = uy * k + ux * I.sens * l;
    if (!libre(map, b.x + ax * 30, b.y + ay * 30)) { I.sens = -I.sens; ax = ux * k - uy * I.sens * l; ay = uy * k + ux * I.sens * l; }
  } else {
    let but = !arme ? I.envie : I.souvenir && !recharge ? I.souvenir : null; if (vu && arme) but = I.souvenir;
    if (!but) {                                         // ronde : trois points au hasard, celui qui rapproche le plus de l'autre
      if (!I.ronde || Math.hypot(I.ronde[0] - b.x, I.ronde[1] - b.y) < 44) {
        const l = [...map.rondes, ...map.apparitions], tirer = () => l[Math.floor(rng() * l.length)], d = z => Math.hypot(z[0] - h.x, z[1] - h.y); I.ronde = [tirer(), tirer(), tirer()].sort((q, r) => d(q) - d(r))[0];
      }
      but = { x: I.ronde[0], y: I.ronde[1] };
    }
    [ax, ay] = vers(state, I, b, but.x, but.y, dt);
    if (but === I.souvenir && Math.hypot(but.x - b.x, but.y - b.y) < 40) I.souvenir = null;
  }
  // coincé (un coin, l'autre joueur) : une autre idée
  if (Math.hypot(b.x - I.bx, b.y - I.by) > 12) { I.bx = b.x; I.by = b.y; I.bloqueT = 0; } else if ((I.bloqueT += dt) > 1) { I.bloqueT = 0; I.presseT = .9; I.ronde = null; I.souvenir = null; I.sens = -I.sens; }
  const m = Math.hypot(ax, ay); if (m > .05) { cmd.moveX = ax / Math.max(1, m); cmd.moveY = ay / Math.max(1, m); }
  if (!arme && b.stand && (I.envie && b.stand === I.envie.id || vu)) { cmd.interagir = true; I.envie = null; }

  // ---------- où regarder, quand tirer ----------
  I.errT -= dt; if (I.errT <= 0) { I.errT = .25 + rng() * .3; I.err = (rng() * 2 - 1) * (BOT.erreurFine + BOT.erreur * Math.exp(-I.vuT * 1.6)); }
  const voulu = vu ? Math.atan2(dy, dx) + I.err : I.souvenir ? Math.atan2(I.souvenir.y - b.y, I.souvenir.x - b.x) : m > .05 ? Math.atan2(ay, ax) : I.cap;
  I.cap += Math.max(-BOT.tourne * dt, Math.min(BOT.tourne * dt, ecart(voulu, I.cap)));
  cmd.aimX = b.x + Math.cos(I.cap) * 184; cmd.aimY = b.y + Math.sin(I.cap) * 184;
  if (!vu) { if (st.mag < w.mag * .6 && !I.souvenir) cmd.reload = true; return cmd; }
  const vise = Math.abs(ecart(Math.atan2(dy, dx), I.cap)), pret = I.vuT > BOT.reaction, couteau = b.arsenal.couteau.unlocked;
  cmd.vise = dist > 180;
  if (w.type === 'melee' && dist < tir && pret && vise < .6) { cmd.fire = b.arsenal[w.id].cd <= 0 && rng() < dt * 9; return cmd; }
  if (w.type === 'melee' && pret && vise < .6 && h.weapon === h.feu && b.endurance > 45 && b.arsenal[w.id].cd <= 0 && rng() < dt * 1.2) { cmd.fire = true; return cmd; }   // il avance sous les tirs : parfois, sa lame renvoie la balle
  if (couteau && dist < 62 && pret && vise < .5) { cmd.cac = true; return cmd; }
  if (dist < 58 && pret && vise < .5 && !(b.piedCd > 0)) { cmd.pied = true; return cmd; }   // son couteau est loin : il le repousse
  if (couteau && pret && dist > 80 && dist < 340 && vise < .09 && (recharge ? rng() < dt * 4 : rng() < dt * .12)) { cmd.lancer = true; return cmd; }
  I.pauseT -= dt;
  if (w.type !== 'melee' && pret && !recharge && I.pauseT <= 0 && dist < tir && vise < Math.max(.05, 20 / dist)) { cmd.fire = true; if (st.cd <= 0) I.pauseT = Math.max(w.rate, w.semi ? .24 : 0) + .05 + rng() * .22; }
  return cmd;
}
