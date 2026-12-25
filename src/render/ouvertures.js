// Ce qu'on voit par les ouvertures d'une maison : porte ouverte, fenêtre cassée, mur percé.
//   createOuvertures() → { sync(state, dt), jours }   avant interieurs.sync
// Du dehors, devant une ouverture proche : un aperçu de la pièce derrière ; façade et toit s'effacent en rond au-dessus d'elle (occlusion.js, regards) et la
//   pièce s'éclaire un peu (b.vue, 0…1 : interieurs.js).
// Du dedans : le voile de la rue s'éclaircit devant chaque ouverture (jours, lus par voile.js) ; plus la brèche est large, plus on voit dehors.
import { chezQui } from '../sim/interieurs.js';
import { isSolid } from '../sim/arena.js';
import { REGARDS, regards, regarder } from './occlusion.js';

export const JOURS = 6;                              // ouvertures qui éclaircissent la rue en même temps
const LOIN = 6, PRES = 3.2, FACE = .3, FONDU = 5;    // aperçu : cases de l'ouverture au héros, il s'ouvre entre LOIN et PRES ; cosinus où il est en plein devant ; vitesse du fondu [/s]
const RAYON = 118, RECUL = 1.5;                      // aperçu : son rayon [u], son milieu, cases derrière l'ouverture
const PORTEE = 11, AVANT = 2.6;                      // dedans : cases où une ouverture compte ; milieu de l'éclaircie, cases devant elle
const doux = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

export function createOuvertures() {
  let map = null, vives = new Map(), fait = [];      // case → { x, y, dx, dy, b, dedans, but, k }
  const jours = Array.from({ length: JOURS }, () => ({ x: 0, y: 0, k: 0 }));
  // Les cases ouvertes du tour d'une maison, sauf les coins : f(k, dx, dy), le sens du dehors.
  function tour(b, f) {
    const [c0, r0, c1, r1] = b.rect, n = map.cols, voir = (c, r, dx, dy) => { const k = r * n + c; if (!isSolid(map, k)) f(k, dx, dy); };
    for (let c = c0 + 1; c < c1 - 1; c++) { voir(c, r0, 0, -1); voir(c, r1 - 1, 0, 1); }
    for (let r = r0 + 1; r < r1 - 1; r++) { voir(c0, r, -1, 0); voir(c1 - 1, r, 1, 0); }
  }
  return {
    jours,
    sync(state, dt) {
      if (state.map !== map) { map = state.map; vives.clear(); for (const b of map.interieurs || []) b.vue = 0; }
      if (!map.interieurs || !map.interieurs.length || !state.casse) { regarder(0); for (const j of jours) j.k = 0; return; }
      const J = state.joueurs || [state.player], T = map.tile, chez = J.map(p => (p.toit ? null : chezQui(map, p.x, p.y))), ici = chez.find(b => b) || null;
      for (const o of vives.values()) o.but = 0;
      J.forEach((p, j) => { const lui = chez[j], dansRue = !p.toit && !p.marches && !p.grimpe && !lui;
      const voir = (b, dedans, poids) => tour(b, (k, dx, dy) => {
        const x = (k % map.cols + .5) * T, y = (Math.floor(k / map.cols) + .5) * T, but = poids(p.x - x, p.y - y, dx, dy); if (but <= 0) return;
        let o = vives.get(k); if (!o || o.dedans !== dedans) vives.set(k, o = { x, y, dx, dy, b, dedans, but, k: 0 }); o.but = Math.max(o.but, but);
      });
      if (lui && !lui.parent) voir(lui, true, (x, y) => doux((PORTEE - Math.hypot(x, y) / T) / 4));
      else if (dansRue) for (const b of map.interieurs) {
        const [c0, r0, c1, r1] = b.rect; if (b.masse || chez.includes(b) || p.x < (c0 - LOIN) * T || p.y < (r0 - LOIN) * T || p.x > (c1 + LOIN) * T || p.y > (r1 + LOIN) * T) continue;
        voir(b, false, (x, y, dx, dy) => { const d = Math.hypot(x, y) || 1; return doux((LOIN - d / T) / (LOIN - PRES)) * doux(d < T ? 1 : (x * dx + y * dy) / d / FACE); });
      } });
      // les plus nettes d'abord ; les autres se referment
      fait = [...vives.values()].sort((a, b) => b.but - a.but || b.k - a.k); let n = 0; for (const o of fait) if (++n > (o.dedans ? JOURS : REGARDS)) o.but = 0;
      for (const b of map.interieurs) b.vue = 0; for (const j of jours) j.k = 0; let nj = 0, nr = 0;
      for (const [k, o] of vives) { o.k = dt ? o.k + Math.sign(o.but - o.k) * Math.min(Math.abs(o.but - o.k), dt * FONDU) : o.but; if (o.k < .01 && !o.but) vives.delete(k); }
      fait.sort((a, b) => b.k - a.k);
      for (const o of fait) {
        if (o.k < .01) continue;
        if (o.dedans) { if (o.b === ici && nj < JOURS) { const j = jours[nj++]; j.x = o.x + o.dx * AVANT * T; j.y = o.y + o.dy * AVANT * T; j.k = o.k; } continue; }
        if (chez.includes(o.b)) continue; o.b.vue = Math.max(o.b.vue, o.k);
        if (nr < REGARDS) regards[nr++].set(o.x - o.dx * RECUL * T, 18, o.y - o.dy * RECUL * T, RAYON * doux(o.k));
      }
      regarder(nr);
    },
  };
}
