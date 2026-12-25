// Le nettoyage des niveaux (mode roguelite, à l'essai) : tuer avec style, au ralenti si l'on veut, et ne laisser personne debout. Pur.
//   state.rogue.style = { points, chaine (morts d'affilée), mult, meilleur, figures (Map nom → nombre), montre [{ nom, t }], degats (reçus sur ce morceau), jauge (0 à 1), lent (le ralenti est demandé), k (0 à 1) }
//   state.rogue.zones = [{ nom, rect [cases], total, reste, fait }] : un lieu, ou une pièce dans un bâtiment ; rogue.zoneDe : numéro du zombie → la sienne ; total : tous ceux du morceau, tues.
// Le ralenti : LT + LB, clic de la molette ou N. Tout le monde ralentit, le héros moins que les autres, sa visée pas du tout ; la jauge se vide, chaque mort la remplit.
// L'enchaînement tient tant que l'élan n'est pas retombé (progres.js) : il multiplie les points. Une figure rapporte davantage et allonge l'enchaînement.
//   concentrer(state, input, dt) → dt du monde ; tempsHeros(state) → part en plus pour lui ; compterStyle(state, e) : un mort de plus ; bilan(state) → { note, part, … }
// Événements : concentration { debut }, figure { nom, x, y }, zone { nom, fin (la dernière du morceau), x, y, cartouches }.
import { capacite, portee, reserve } from './inventaire.js';
import { lancerRalenti } from './ralenti.js';
import { chacun } from './coop.js';

// lent : vitesse du monde ; heros : le sien, en plus ; duree : s réelles d'une jauge pleine ; parMort, parFigure, repos (/s) : ce qui la remplit ; entree : s pour ralentir.
export const FOCUS = { lent: .3, heros: 1.7, duree: 3.6, parMort: .1, parFigure: .07, repos: .035, entree: .12, mini: .08 };
export const STYLE = { mort: 100, figure: 60, parMult: 3, multMax: 10, doubleS: .09, montre: 1.5 };
export const FIGURES = { glissade: 'Glissade', ralenti: 'Au ralenti', double: 'Doublé', triple: 'Triplé', carnage: 'Carnage', mur: 'Contre le mur', souffle: 'Soufflé', lance: 'Lancé', execution: 'Assassinat', contre: 'Sous le coup' };
export const NOTES = [['S', .88], ['A', .74], ['B', .56], ['C', .36], ['D', 0]];
export const PRIME = { S: 60, A: 40, B: 25, C: 12, D: 0 };            // dollars à la sortie
export const PLEIN = { cartouches: 8, jauge: .35, ameute: 3 };          // une zone vidée ; ameute : quand il n'en reste que tant, ils viennent d'eux-mêmes

export const nouveauStyle = () => ({ points: 0, chaine: 0, mult: 1, meilleur: 0, figures: {}, montre: [], degats: 0, jauge: 1, lent: false, k: 0, volee: null, esquiveT: -9 });
const actif = state => state.rogue && !state.rogue.abri && state.rogue.style;

// ---------- les zones à vider ----------
export function initNettoyage(state) {
  const { map, rogue: r } = state, T = map.tile, l = []; r.style = nouveauStyle(); r.bilan = null;
  if (!map.abri) {
    const m = map.morceau, ici = q => !m || !map.morceaux || (m.entier || q.bande === undefined || q.bande === m.id);
    for (const q of (map.plan && map.plan.lieux && map.plan.places) || []) if (ici(q)) {
      const b = q.dedans ? map.interieurs.find(b => b.rect[0] >= q.rect[0] && b.rect[1] >= q.rect[1] && b.rect[2] <= q.rect[2] && b.rect[3] <= q.rect[3] && b.dedale && !b.butin) : null;
      if (b) for (const p of b.pieces) l.push({ nom: p.nom || q.nom, rect: p.rect, piece: true }); l.push({ nom: q.nom, rect: q.rect });
    }
    if (!l.length) l.push({ nom: (m && m.nom) || map.nom, rect: m ? m.rect : [0, 0, map.cols, map.rows] });
  }
  for (const z of l) Object.assign(z, { total: 0, reste: 0, fait: false }); r.zoneDe = new Map();
  for (const e of state.enemies) {
    if (e.type === 'pillard' || e.gisant) continue; const c = e.x / T, q = e.y / T, n = l.findIndex(({ rect: [a, b, d, f] }) => c >= a && c < d && q >= b && q < f); if (n < 0) continue;
    r.zoneDe.set(e.id, n); l[n].total++; l[n].reste++;
  }
  r.zones = l; r.aTuer = l.reduce((s, z) => s + z.total, 0); r.tues = 0; r.zonesFaites = 0;
}

// ---------- le ralenti ----------
export function concentrer(state, input, dt) {
  const q = actif(state); if (!q) return dt; const r = state.rogue, veut = input && (input.joueurs ? { ralentir: input.joueurs.some(c => c && c.ralentir) } : input);   // à deux, l'un ou l'autre
  const bloque = r.passage || r.choix || r.boutique || r.ouverture || state.ralentiT >= 0 || state.over;
  if (veut && veut.ralentir && !bloque) { const avant = q.lent; q.lent = !q.lent && q.jauge > FOCUS.mini; if (q.lent !== avant) state.events.push({ type: 'concentration', debut: q.lent }); else if (!avant) state.events.push({ type: 'essouffle' }); }
  if (q.lent) { q.jauge = Math.max(0, q.jauge - dt / FOCUS.duree); if (q.jauge <= 0 || bloque) { q.lent = false; state.events.push({ type: 'concentration', debut: false }); } }
  else q.jauge = Math.min(1, q.jauge + FOCUS.repos * dt);
  q.k = Math.max(0, Math.min(1, q.k + (q.lent ? dt : -dt * .6) / FOCUS.entree)); if (!q.k || state.ralentiT >= 0) return dt;
  const f = 1 + (FOCUS.lent - 1) * q.k; state.echelleTemps *= f; return dt * f;
}
export const auRalenti = state => { const q = actif(state); return !!q && q.k > .5; };
export const tempsHeros = state => { const q = actif(state); return q && !state.player.exec ? 1 + (FOCUS.heros - 1) * q.k : 1; };

// ---------- le style ----------
export function figure(state, nom, x = state.player.x, y = state.player.y) {
  const q = actif(state); if (!q) return; q.figures[nom] = (q.figures[nom] || 0) + 1; q.points += STYLE.figure * q.mult; q.jauge = Math.min(1, q.jauge + FOCUS.parFigure);
  q.montre = q.montre.filter(o => o.nom !== nom).concat({ nom, t: state.time }).slice(-3); state.events.push({ type: 'figure', nom, x, y });
}
export function noterEsquive(state) { const q = actif(state); if (q) q.esquiveT = state.time; }
export const noterDegats = (state, dmg) => { const q = actif(state); if (q) q.degats += dmg; };
export function compterStyle(state, e) {
  const q = actif(state), r = state.rogue, p = state.joueurs[e.j || 0] || state.player; if (!q || e.cause === 'morsure') return;
  q.chaine++; q.meilleur = Math.max(q.meilleur, q.chaine); q.mult = Math.min(STYLE.multMax, 1 + Math.floor(q.chaine / STYLE.parMult)); q.points += STYLE.mort * q.mult; q.jauge = Math.min(1, q.jauge + FOCUS.parMort);
  const v = q.volee && state.time - q.volee.t < STYLE.doubleS ? q.volee : (q.volee = { n: 0 }); v.t = state.time; v.n++;
  if (v.n === 2) figure(state, 'double', e.x, e.y); else if (v.n === 3) figure(state, 'triple', e.x, e.y); else if (v.n === 5) figure(state, 'carnage', e.x, e.y);
  if (p.glisse) figure(state, 'glissade', e.x, e.y); if (q.k > .5) figure(state, 'ralenti', e.x, e.y);
  if (e.execution) figure(state, 'execution', e.x, e.y); else if (e.cause === 'explosion') figure(state, 'souffle', e.x, e.y);
  else if (q.mur === e.id) figure(state, 'mur', e.x, e.y); else if (q.jet === e.id) figure(state, 'lance', e.x, e.y);
  if (state.time - q.esquiveT < 1.2) { q.esquiveT = -9; figure(state, 'contre', e.x, e.y); }
  // la zone
  const z = r.zones[r.zoneDe.get(e.id)]; if (!z) return; r.zoneDe.delete(e.id); z.reste--; r.tues++; if (z.reste > 0 || z.fait) return;
  z.fait = true; r.zonesFaites++; const fin = r.zones.every(o => o.fait || !o.total); let n = 0;
  chacun(state, () => { const a = reserve(state, 'epaule'), m = Math.min(PLEIN.cartouches, Math.max(0, capacite(portee(state, 'epaule') || 'double') - a.ammo)); a.ammo += m; n = Math.max(n, m); });
  q.jauge = Math.min(1, q.jauge + PLEIN.jauge); if (z.total >= 3 || fin) state.events.push({ type: 'zone', nom: z.nom, piece: !!z.piece, fin, x: e.x, y: e.y, cartouches: n });
  if (fin && r.aTuer >= 6 && !state.over && state.ralentiT < 0) lancerRalenti(state, { x: e.x, y: e.y, z0: e.z0 || 0, cause: e.cause, sx: p.x, sy: p.y, j: 0 });   // le dernier : la caméra va le voir (killcam.js)
}
// À chaque pas : l'enchaînement retombe avec l'élan ; les derniers d'une zone où il est viennent à lui (appeler : rogue.js).
export function updateNettoyage(state, dt, appeler) {
  const q = actif(state), r = state.rogue; if (!q) return; if (q.chaine && !(r.progres.elan > 0)) { q.chaine = 0; q.mult = 1; }
  if (q.montre.length) q.montre = q.montre.filter(o => state.time - o.t < STYLE.montre);
  if ((q.appelT = (q.appelT || 0) - dt) > 0) return; q.appelT = 1;
  const T = state.map.tile, la = ([a, b, d, f]) => state.joueurs.find(({ x, y, aTerre }) => !aTerre && x >= a * T && x < d * T && y >= b * T && y < f * T);
  r.zones.forEach((z, n) => {
    const p = !z.fait && z.reste <= PLEIN.ameute && z.total >= 5 && la(z.rect); if (!p) return;
    for (const e of state.enemies) if (r.zoneDe.get(e.id) === n && e.etat === 'calme') appeler(state, e, p.x, p.y);
  });
}

// ---------- la note, à la sortie ----------
export function bilan(state) {
  const r = state.rogue, q = r.style, n = r.aTuer || 0, part = n ? Math.min(1, r.tues / n) : 1, nb = Object.values(q.figures).reduce((a, b) => a + b, 0);
  const v = part * .45 + Math.min(1, q.meilleur / 14) * .2 + Math.min(1, nb / Math.max(6, n * .7)) * .2 + (1 - Math.min(1, q.degats / 90)) * .15 * Math.min(1, part * 2);
  const note = NOTES.find(([, m]) => v >= m)[0]; return { note, valeur: v, part, tues: r.tues, total: n, points: Math.round(q.points), meilleur: q.meilleur, figures: nb, degats: Math.round(q.degats), prime: PRIME[note] };
}
