// Point visé à la souris : ce qu'on voit sous le curseur.
//   createVisee(view) → { viser(state, px, py) } → [x, y, hauteur], toujours le même tableau ; ne modifie pas l'état.
// Curseur sur la silhouette d'un ennemi, d'un baril ou d'une voiture : son x, y. Sinon le point sous le curseur à la hauteur de
// l'arme (hauteurVisee, projectiles.js). Plusieurs silhouettes : la plus proche de la caméra. Ce qu'un mur cache à cet endroit
// n'attire pas, sauf à travers un trou ouvert (occlusion.js). Les arbres et les lampadaires ne comptent pas comme des murs.
// Toutes les armes visent ainsi, mêlée comprise : cliquer un ennemi collé au héros donne bien sa direction.
// Calcul : tout point du rayon du curseur est (sol + h × RAYON) à la hauteur h. L'écran se mesure en unités : u vers la droite,
// v vers le haut, depuis le pied de la cible.
import { ETYPES } from '../sim/config.js';
import { hauteurVisee } from './projectiles.js';
import { hauteurBati, HAUT_MAX } from './buildingMesh.js';
import { WALL_H } from './arenaMesh.js';
import { troue } from './occlusion.js';

const RAYON = Math.sqrt(3) * Math.SQRT1_2, MONTE = Math.sqrt(3) / 2, PAS = 6;
// Silhouettes, en unités à l'échelle 1, relevées sur les os des personnages. Rampant : sa tête est au-dessus de e.x, e.y, le corps derrière.
const LARGE = 17, HAUT = 62, PIED = 4, TETE = 9, QUEUE = 50, EPAIS = 13, DOS = 9;
const BARIL_R = 12, BARIL_H = 31, CAISSE_H = 26, TOIT_H = 42, HABITACLE = .62;

export function createVisee(view) {
  const sortie = [0, 0, 0], sol = [0, 0];
  let map = null;
  const enU = (x, y) => (x - y) * Math.SQRT1_2, enV = (x, y) => (x + y) * -Math.SQRT1_2 / 2;

  // Le rayon du curseur, depuis la hauteur h, atteint-il la caméra ?
  function visible(h) {
    const ville = map.id === 'city', plafond = ville ? HAUT_MAX : WALL_H; let mur = false;
    const plein = (x, y, h) => (ville ? hauteurBati(map, x, y) : map.grid[Math.floor(y / map.tile) * map.cols + Math.floor(x / map.tile)] === 6 ? WALL_H : 0) > h;
    for (;; h += PAS / RAYON) {
      const x = sol[0] + h * RAYON, y = sol[1] + h * RAYON;
      let dans = false;
      if (h < plafond) dans = plein(x, y, h);
      if (mur && !dans && !troue(x - PAS, h - PAS / RAYON, y - PAS, plein(x, y - PAS, h) ? 0 : 1, plein(x - PAS, y, h) ? 0 : 1)) return false;   // sortie du mur : la face que l'on voit
      if (h >= plafond) return true;
      mur = dans;
    }
  }

  // Hauteur à laquelle le rayon touche la cible, -1 s'il passe à côté.
  function surEnnemi(e) {
    const s = ETYPES[e.type].scale, z0 = e.z0 || 0, u = enU(sol[0] - e.x, sol[1] - e.y), v = enV(sol[0] - e.x, sol[1] - e.y) - z0 * MONTE;
    if (!e.crawl) return Math.abs(u) <= LARGE * s && v >= -PIED && v <= HAUT * s * MONTE ? z0 + Math.max(1, v / MONTE) : -1;
    const c = Math.cos(e.ang), n = Math.sin(e.ang), du = enU(c, n), dv = enV(c, n), w = v - DOS * s * MONTE;
    const t = Math.max(-QUEUE * s, Math.min(TETE * s, (u * du + w * dv) / (du * du + dv * dv)));
    return Math.hypot(u - du * t, w - dv * t) <= EPAIS * s ? Math.max(1, (e.x + e.y + t * (c + n) - sol[0] - sol[1]) / (2 * RAYON)) : -1;
  }
  function surBaril(b) {
    const u = enU(sol[0] - b.x, sol[1] - b.y), v = enV(sol[0] - b.x, sol[1] - b.y);
    return Math.abs(u) <= BARIL_R && v >= -BARIL_R / 2 && v <= BARIL_H * MONTE + BARIL_R / 2 ? Math.max(1, Math.min(BARIL_H, v / MONTE)) : -1;
  }
  // Boîte orientée de demi-longueur L, demi-largeur l et hauteur H : point du rayon le plus haut, donc le plus proche de la caméra.
  function surBoite(o, L, l, H) {
    const c = Math.cos(o.ang), n = Math.sin(o.ang), dx = sol[0] - o.x, dy = sol[1] - o.y;
    let bas = 0, haut = H;
    for (let i = 0; i < 2; i++) {
      const p = i ? dy * c - dx * n : dx * c + dy * n, q = RAYON * (i ? c - n : c + n), m = i ? l : L;
      if (Math.abs(q) < 1e-6) { if (Math.abs(p) > m) return -1; continue; }
      const a = (-m - p) / q, b = (m - p) / q; bas = Math.max(bas, Math.min(a, b)); haut = Math.min(haut, Math.max(a, b));
    }
    return bas <= haut ? haut : -1;
  }
  const surVoiture = c => Math.max(surBoite(c, c.L / 2, c.Wd / 2, CAISSE_H), surBoite(c, c.L / 2 * HABITACLE, c.Wd / 2, TOIT_H));

  let devant = 0, somme = 0;
  // Retient o s'il est sous le curseur, visible, et devant le précédent : plus haut sur le rayon, c'est plus près de la caméra.
  // À égalité (deux corps cliqués au ras du sol), le centre le plus proche de la caméra.
  function essayer(o, sur) {
    const h = sur(o), s = o.x + o.y;
    if (h < 0 || h < devant || h === devant && s <= somme || !visible(h)) return;
    devant = h; somme = s; sortie[0] = o.x; sortie[1] = o.y;
  }

  return {
    viser(state, px, py) {
      const h = hauteurVisee(state);
      map = state.map; view.screenToGround(px, py, 0, sol);
      sortie[0] = sol[0] + h * RAYON; sortie[1] = sol[1] + h * RAYON; sortie[2] = h;
      devant = 0; somme = -Infinity;
      for (const e of state.enemies) if (!e.dead) essayer(e, surEnnemi);
      for (const b of state.barrels) if (!b.exploded) essayer(b, surBaril);
      for (const c of state.cars) if (!c.wreck) essayer(c, surVoiture);
      return sortie;
    },
  };
}
