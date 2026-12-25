// Où dessiner les projectiles. La simulation les fait partir du joueur, au ras de son corps ; à l'écran ils doivent sortir du
// canon. À la première image d'une balle on note de combien le canon est à côté de sa ligne de tir ; cet écart, de côté
// seulement, s'efface sur RACCORD unités. En avant, rien n'est ajouté : le trait finit là où la balle est vraiment.
// Une balle arrêtée (life <= 0, voir oterBalles dans game.js) reste une image dans state.bullets : c'est elle qui montre le tir à
// bout portant, tiré et arrêté dans la même image. La hauteur reste celle du canon.
// Lit state, ne le modifie jamais. Fiches réutilisées : rien n'est créé en régime établi.
//   update(state, bouche, dt)  à chaque image, AVANT que state.events soit vidé ; bouche : THREE.Vector3 du bout
//                              du canon (character.muzzleWorld) ou null (capsules de secours) ;
//   trait(b, out)              remplit out { x0, y0, x1, y1, h } : le trajet de la balle pendant l'image, de l'arrière (0) à
//                              l'avant (1) ; false si elle n'est pas encore sortie du canon, ou si elle s'arrête là où
//                              l'image d'avant la montrait déjà. Seul le bout du trajet est dessiné (PART_TRAIT) ;
//   reset(), count().
import { isWall } from '../sim/arena.js';

export const HAUT_DEFAUT = 48;                      // hauteur sans arme connue (torse)
// Hauteur du plan visé à la souris quand rien n'est sous le curseur (visee.js) : celle des tirs et des coups, pour qu'ils passent
// sous le viseur.
export const hauteurVisee = state => HAUT_DEFAUT + (state.player.z0 || 0);
export const RACCORD = 160;                         // unités de trajet
const HAUT_PILLARD = 44, HAUT_CIBLE = 40;            // canon d'un pillard, poitrine visée
const PAS_MAX = .06;                                // s simulées au plus dans une image
const LONG_MIN = 10.5;                              // unités : au ralenti ou à bout portant, un trait plus court ne se verrait pas
export const PART_TRAIT = .34;                             // part du trajet de l'image qui est dessinée, à l'avant : les balles vont plus vite, leur trait est plus court

export function createProjectiles() {
  const suivis = new Map(), libres = [];
  let image = 0;

  // Tir d'un projectile neuf : l'événement `shot` de l'image dont le point de départ est sur sa trajectoire.
  // s : direction (ux, uy) ; origine (ox, oy) ; canon : sa distance de l'origine le long du tir ; (lx, ly) : écart de côté.
  function naissance(s, b, events, bouche, dt) {
    const sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp;
    let tir = null, best = 30;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.type !== 'shot') continue;
      const rx = b.x - e.x, ry = b.y - e.y, t = Math.max(0, Math.min(sp * PAS_MAX, rx * ux + ry * uy));
      const d = Math.hypot(rx - ux * t, ry - uy * t);
      if (d < best) { best = d; tir = e; }
    }
    s.ux = ux; s.uy = uy; s.ox = b.x; s.oy = b.y; s.canon = -Infinity; s.lx = s.ly = 0; s.h = HAUT_DEFAUT;
    s.x = b.x - b.vx * dt; s.y = b.y - b.vy * dt; s.bx = NaN;
    if (!tir) return;
    if (Array.isArray(bouche)) bouche = bouche[tir.j || 0];   // à deux : le canon du héros qui a tiré
    const mx = bouche ? bouche.x : tir.x, my = bouche ? bouche.z : tir.y, a = (mx - b.x) * ux + (my - b.y) * uy;
    s.canon = a; s.lx = mx - b.x - ux * a; s.ly = my - b.y - uy * a; s.x = mx; s.y = my;
    if (bouche) s.h = bouche.y;
  }
  // Triple-deckers : d'un toit vers le sol, ou l'inverse, la balle descend ou monte jusqu'à sa cible, à s.pente unités du départ.
  function pencher(s, b, state) {
    s.pente = 0; s.h1 = s.h;
    if (b.pillard) { s.h = HAUT_PILLARD + (b.z0 || 0); s.h1 = HAUT_CIBLE + (b.z1 || 0); s.pente = b.dz || 0; return; }
    if (!state.map.toits) return;
    let c = null, d = 700;
    for (const e of state.enemies) { const dx = e.x - b.ox, dy = e.y - b.oy, t = dx * s.ux + dy * s.uy; if (t > 0 && t < d && Math.abs(dx * s.uy - dy * s.ux) < e.r + 12) { d = t; c = e; } }
    if ((c ? c.toit || 0 : 0) === (b.toit || 0) && (c || !b.toit)) return;
    s.h1 = HAUT_CIBLE + (c && c.z0 || 0); s.pente = c ? d : 340;
  }
  function avancer(s, b, map) {
    const surPlace = b.x === s.bx && b.y === s.by;
    if (surPlace && b.life === s.vie) return;       // pause : le trait reste entier
    s.vie = b.life;
    s.montree = surPlace && s.loin > 0;             // arrêtée là où l'image d'avant la montrait déjà : pas une seconde fois
    s.bx = b.x; s.by = b.y; s.x0 = s.x; s.y0 = s.y;
    s.loin = (b.x - s.ox) * s.ux + (b.y - s.oy) * s.uy - s.canon;   // trajet depuis le canon
    if (s.loin <= 0 && b.life > 0) return;          // encore dans l'arme
    const f = b.life > 0 ? Math.max(0, 1 - s.loin / RACCORD) : 0;   // arrêtée : exactement au point touché
    s.x = b.x + s.lx * f; s.y = b.y + s.ly * f;
    if (f && !map.toits && isWall(map, s.x, s.y)) { s.x = b.x; s.y = b.y; }       // l'écart de côté ne la fait pas entrer dans un mur
  }
  const nettoyer = (s, b) => { if (s.image !== image) { suivis.delete(b); libres.push(s); } };

  return {
    update(state, bouche, dt) {
      image++;
      const bs = state.bullets;
      for (let i = 0; i < bs.length; i++) {
        let s = suivis.get(bs[i]);
        if (!s) { s = libres.pop() || {}; naissance(s, bs[i], state.events, bouche, dt); pencher(s, bs[i], state); suivis.set(bs[i], s); }
        avancer(s, bs[i], state.map); s.image = image;
      }
      if (suivis.size > bs.length) suivis.forEach(nettoyer);
    },
    trait(b, out) {
      const s = suivis.get(b), finie = !(b.life > 0);
      if (!s || s.montree || (s.loin <= 0 && !finie)) return false;
      out.x1 = s.x; out.y1 = s.y; out.x0 = s.x + (s.x0 - s.x) * PART_TRAIT; out.y0 = s.y + (s.y0 - s.y) * PART_TRAIT;
      out.h = s.pente ? s.h + (s.h1 - s.h) * Math.min(1, Math.hypot(s.x - s.ox, s.y - s.oy) / s.pente) : s.h;
      const recule = finie ? LONG_MIN : Math.min(LONG_MIN, s.loin);     // jamais derrière le canon, sauf tir à bout portant
      if (s.loin <= 0 || Math.hypot(s.x - s.x0, s.y - s.y0) * PART_TRAIT < recule) { out.x0 = s.x - s.ux * recule; out.y0 = s.y - s.uy * recule; }
      return true;
    },
    reset() { image++; suivis.forEach(nettoyer); },
    count() { return suivis.size; },
  };
}
