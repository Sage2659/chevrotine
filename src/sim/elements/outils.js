// Outils communs aux éléments des cartes (elements.js) : où les poser, et ce qu'ils savent faire (rouler, sauter, masquer, toucher). Pur.
//   terrain(map, rng, quartier) → { trouver, contreMur, dedans, chemin, element, geste, … } : à la création de la carte
//   le reste s'emploie pendant la partie : lancer / rouler (ce qui fonce), bond (sauter une haie), touche (une balle), zone, ouvrirMur.
import { BATI, CARRELAGE, DIR, HAIE, HERBE, MOBILIER, PALISSADE, GRILLAGE, PAVE, RAYON, ROUTE, SAC, SOL, SORTES, TROTTOIR, VOITURE, BARRICADE } from '../chantier.js';
import { isSolid } from '../arena.js';
import { hurtEnemy, hurtPlayer } from '../game.js';
import { bruit } from '../rogue.js';

export const DEHORS = [HERBE, PAVE, ROUTE, SOL, TROTTOIR], DUR = [PAVE, ROUTE, SOL, TROTTOIR];
export const T = 48, METRE = 24;

export function terrain(map, rng, quartier = 1) {
  const { cols, rows, grid } = map, D = map.dessous || (map.dessous = new Map()), elements = map.elements = [], decors = map.decors || (map.decors = []);
  const lire = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows ? -1 : grid[r * cols + c]), libre = t => DEHORS.includes(t) || t === CARRELAGE;
  const unDe = l => l[Math.floor(rng() * l.length)], alea = (a, b) => a + Math.floor(rng() * (b - a + 1)), melange = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const pris = new Set(), prendre = (x, y, d) => { const n = Math.ceil(d), c = Math.floor(x / T), r = Math.floor(y / T); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i, j) <= d) pris.add((r + j) * cols + c + i); };
  for (const c of map.conteneurs) { prendre(c.x, c.y, 1.5); if (c.pied) prendre(...c.pied, 2); } for (const b of map.barrels) prendre(b[0], b[1], 1);
  for (const o of [map.sortie, map.objectif, map.essence, map.ralliement, map.chien]) if (o) prendre(o.x, o.y, 3); prendre(map.start[0], map.start[1], 4);
  for (const b of map.interieurs || []) for (const [c, r] of b.portes) prendre((c + .5) * T, (r + .5) * T, 2.3);
  for (const z of map.zombies) if (z.ronde) { const [[a, b], [d, e]] = z.ronde, n = Math.ceil(Math.hypot(d - a, e - b) / 24) || 1; for (let i = 0; i <= n; i++) prendre(a + (d - a) * i / n, b + (e - b) * i / n, 1); }

  // Ce que l’on rejoint à pied, portes fermées et escaliers compris : une arrière-cour enclavée ne reçoit rien.
  const joint = new Uint8Array(cols * rows); { const f = []; for (const [x, y] of [map.start, ...map.conteneurs.filter(c => c.vers).map(c => c.vers)]) f.push(Math.floor(y / T) * cols + Math.floor(x / T)); for (const k of f) joint[k] = 1; for (let i = 0; i < f.length; i++) for (const s of [1, -1, cols, -cols]) { const k = f[i] + s; if (k >= 0 && k < joint.length && !joint[k] && (grid[k] === 23 || !isSolid(map, k))) { joint[k] = 1; f.push(k); } } }
  // Un rectangle dont le tour est libre lui aussi : ce qu'on y pose se contourne toujours.
  //   { sols, pres [x, y], max, min (cases), au (rect permis), si (c, r) , marge (0 : sans le tour) }
  function trouver(l, p, { sols = DEHORS, pres = null, max = Infinity, min = 0, au = null, si = null, marge = 1 } = {}) {
    const L = [], [a0, b0, a1, b1] = au || [4, 4, cols - 4, rows - 4];
    for (let r = b0; r <= b1 - p; r++) for (let c = a0; c <= a1 - l; c++) {
      if (!sols.includes(grid[r * cols + c]) || pris.has(r * cols + c) || !joint[r * cols + c]) continue;
      const d = pres ? Math.hypot(c + l / 2 - pres[0] / T, r + p / 2 - pres[1] / T) : 0; if (d > max || d < min) continue;
      let bon = true; for (let j = -marge; j < p + marge && bon; j++) for (let i = -marge; i < l + marge && bon; i++) { const k = (r + j) * cols + c + i, coeur = i >= 0 && j >= 0 && i < l && j < p; if (!(coeur ? sols.includes(grid[k]) : libre(grid[k])) || (coeur && pris.has(k))) bon = false; }
      if (bon && (!si || si(c, r))) L.push([d, c, r]);
    }
    if (!L.length) return null; if (pres) L.sort((a, b) => a[0] - b[0]);
    const [, c, r] = L[Math.floor(rng() * (pres ? Math.min(14, L.length) : L.length))]; return { c, r, l, p, x: (c + l / 2) * T, y: (r + p / 2) * T };
  }
  // Rend ces cases pleines ; le sol d'avant reste peint dessous.
  function plein({ c, r, l, p }, t = MOBILIER) { for (let j = r; j < r + p; j++) for (let i = c; i < c + l; i++) { const k = j * cols + i; if (!D.has(k)) D.set(k, grid[k]); grid[k] = t; pris.add(k); } }
  // Contre un mur du bâtiment, dehors, face libre ; les côtés que voit la caméra d'abord. → { x, y (au pied du mur), k (côté), mur [c, r] }
  function contreMur(b, { cotes = 'SEWN', si = null, trou = false, large = false } = {}) {
    const [c0, r0, c1, r1] = b.rect, ouv = new Set([...b.portes, ...b.fenetres].map(q => q[0] + ',' + q[1])), L = [];
    for (const k of cotes) { const [dx, dy] = DIR[k]; for (let i = 1; i < (k === 'N' || k === 'S' ? c1 - c0 : r1 - r0) - 1; i++) {
      const c = k === 'W' ? c0 : k === 'E' ? c1 - 1 : c0 + i, r = k === 'N' ? r0 : k === 'S' ? r1 - 1 : r0 + i; if (ouv.has(c + ',' + r) || !libre(lire(c + dx, r + dy)) || !joint[(r + dy) * cols + c + dx] || (!large && pris.has((r + dy) * cols + c + dx)) || (trou && lire(c - dx, r - dy) !== CARRELAGE) || (si && !si(c - dx, r - dy))) continue;
      L.push({ k, c, r, x: (c + .5 + dx * .62) * T, y: (r + .5 + dy * .62) * T, n: cotes.indexOf(k) < 2 ? 0 : 1 });
    } }
    if (!L.length) return null; const m = Math.min(...L.map(q => q.n)), q = unDe(L.filter(o => o.n === m)); prendre(q.x, q.y, 1); return q;
  }
  // Une case libre dans le bâtiment (une pièce de ce genre s'il y en a une), loin des portes.
  function dedans(b, genre = null) {
    const p = genre && b.pieces.find(q => q.genre === genre), l = b.libres.filter(([c, r]) => !pris.has(r * cols + c) && (!p || (c >= p.rect[0] && c < p.rect[2] && r >= p.rect[1] && r < p.rect[3])));
    const q = l.length ? unDe(l) : unDe(b.libres); if (!q) return null; pris.add(q[1] * cols + q[0]); return { c: q[0], r: q[1], x: (q[0] + .5) * T, y: (q[1] + .5) * T };
  }
  // Distances à pied depuis une case, et le chemin qui en revient.
  function parcours(x, y) {
    const d = new Int32Array(cols * rows).fill(-1), file = [Math.floor(y / T) * cols + Math.floor(x / T)]; d[file[0]] = 0;
    for (let i = 0; i < file.length; i++) for (const s of [1, -1, cols, -cols]) { const k = file[i] + s; if (k >= 0 && k < d.length && d[k] < 0 && !isSolid(map, k)) { d[k] = d[file[i]] + 1; file.push(k); } }
    return { d, vers(k) { const l = [k]; while (d[k] > 0) { k = [1, -1, cols, -cols].map(s => k + s).find(q => d[q] === d[k] - 1); l.push(k); } return l.reverse(); } };
  }
  function element(sorte, x, y, plus = {}) { const e = { id: elements.length, sorte, x, y, n: Math.floor(rng() * 1e6), ...plus }; elements.push(e); return e; }
  // Ce qu'on y fait, à portée de main : un conteneur (rogue.js) qui renvoie à son élément. act : lequel, s'il y en a plusieurs.
  function geste(e, x, y, o) { const c = { id: map.conteneurs.length, x, y, sorte: 'element', el: e.id, act: '', nom: '', verbe: 'Prendre', bref: 'AGIR', duree: 0, bruit: 1, alarme: 0, butin: [], ...o }; map.conteneurs.push(c); return c; }
  function conteneur(sorte, x, y, plus = {}) { const s = SORTES[sorte], c = { id: map.conteneurs.length, x, y, sorte, nom: s.nom, duree: s.duree || 0, bruit: s.bruit, alarme: 0, butin: [], ...plus }; map.conteneurs.push(c); return c; }
  const milieu = b => [(b.rect[0] + b.rect[2]) / 2 * T, (b.rect[1] + b.rect[3]) / 2 * T], loinDepart = (b, d) => Math.hypot(milieu(b)[0] - map.start[0], milieu(b)[1] - map.start[1]) > d * T;
  const zombie = (x, y, type = 'zombie', plus = {}) => map.zombies.push({ x, y, type, ang: rng() * Math.PI * 2, ...plus });
  return { map, rng, quartier, T, cols, rows, lire, libre, unDe, alea, melange, pris, prendre, trouver, plein, contreMur, dedans, parcours, element, geste, conteneur, milieu, loinDepart, zombie, decors, interieurs: map.interieurs || [] };
}

// ---------- pendant la partie ----------
export const dire = (state, texte) => state.events.push({ type: 'message', texte });
const plein = (map, x, y) => { const c = Math.floor(x / T), r = Math.floor(y / T); return c < 0 || r < 0 || c >= map.cols || r >= map.rows || isSolid(map, r * map.cols + c); };

// Lance un objet dans une direction : v [u/s], freine [u/s²], r [u], degats, recul, cause, bruit [m], heros (il blesse aussi le héros), fin (state, e, contre) quand il s'arrête.
export function lancer(e, ux, uy, v, o = {}) { e.roule = { ux, uy, v, freine: 0, r: 20, degats: 30, recul: 420, cause: 'melee', bruit: 0, bruitT: 0, touches: new Set(), ...o }; e.pas = e.pas || 0; }
export function rouler(state, e, dt) {
  const q = e.roule; if (!q) return false; const n = Math.max(1, Math.ceil(q.v * dt / 8)), h = q.v * dt / n, { map } = state;
  for (let i = 0; i < n; i++) {
    const x = e.x + q.ux * h, y = e.y + q.uy * h, fx = x + q.ux * q.r, fy = y + q.uy * q.r;
    if (!q.traverse && [0, .75, -.75].some(k => plein(map, fx - q.uy * q.r * k, fy + q.ux * q.r * k))) { e.roule = null; state.events.push({ type: 'choc', x: e.x, y: e.y }); if (q.fin) q.fin(state, e, true); return false; }
    e.x = x; e.y = y; e.pas += h;
    for (const o of state.enemies.slice()) {
      if (o.dead || o.toit || q.touches.has(o) || Math.hypot(o.x - e.x, o.y - e.y) > q.r + o.r) continue;
      q.touches.add(o); const cote = Math.sign((o.x - e.x) * -q.uy + (o.y - e.y) * q.ux) * .4; hurtEnemy(state, o, q.degats, (q.ux - q.uy * cote) * q.recul, (q.uy + q.ux * cote) * q.recul, q.cause); if (q.surCoup) q.surCoup(state, e, o); if (!e.roule) return false;
    }
    const p = state.player; if (q.heros && !p.toit && !q.touches.has(p) && Math.hypot(p.x - e.x, p.y - e.y) < q.r + p.r) { q.touches.add(p); hurtPlayer(state, q.heros, p); }
  }
  q.v -= q.freine * dt; if (q.bruit && (q.bruitT -= dt) <= 0) { q.bruitT = .7; bruit(state, e.x, e.y, q.bruit); }
  if (q.v <= 25 || (q.t !== undefined && (q.t -= dt) <= 0)) { e.roule = null; if (q.fin) q.fin(state, e, false); return false; }
  return true;
}

// Il pousse devant lui (chariots, brancard) : allure [part de sa vitesse], t [s] ; au bout, ou contre un mur, l'objet file seul.
export function prendreBelier(state, e, o = {}) { const p = state.player; p.belier = { e, ux: Math.cos(p.angle), uy: Math.sin(p.angle), allure: 1.25, t: 2.6, touches: new Set(), degats: 14, r: 24, ...o }; e.ang = p.angle; p.accroupi = false; }
export function pousserBelier(state, e, dt) {
  const p = state.player, q = p.belier; if (!q || q.e !== e) return;
  const a = Math.atan2(q.uy, q.ux), d = Math.atan2(Math.sin(p.angle - a), Math.cos(p.angle - a)), b = a + Math.max(-1.3 * dt, Math.min(1.3 * dt, d)); q.ux = Math.cos(b); q.uy = Math.sin(b); e.ang = b; q.t -= dt;
  const nx = p.x + q.ux * 36, ny = p.y + q.uy * 36, mur = plein(state.map, nx + q.ux * 14, ny + q.uy * 14); if (!mur) { e.pas = (e.pas || 0) + Math.hypot(nx - e.x, ny - e.y); e.x = nx; e.y = ny; }
  if ((q.bruitT = (q.bruitT || 0) - dt) <= 0) { q.bruitT = .5; bruit(state, e.x, e.y, 12); }
  for (const o of state.enemies.slice()) if (!o.dead && !o.toit && !q.touches.has(o) && Math.hypot(o.x - e.x, o.y - e.y) < q.r + o.r) { q.touches.add(o); const cote = Math.sign((o.x - e.x) * -q.uy + (o.y - e.y) * q.ux) * .7; hurtEnemy(state, o, q.degats, (q.ux - q.uy * cote) * 520, (q.uy + q.ux * cote) * 520, 'melee'); if (o.type === 'brute') q.t = 0; }
  if (mur || q.t <= 0) { p.belier = null; if (q.fin) q.fin(state, e); if (!mur) lancer(e, q.ux, q.uy, 190, { freine: 170, degats: 10, r: q.r, recul: 420 }); else state.events.push({ type: 'choc', x: e.x, y: e.y }); }
}

// Le héros saute (trampoline) par-dessus ce qui est bas, dans la direction de sa visée ; faux s'il n'y a rien à franchir par là.
const BAS = [HAIE, PALISSADE, GRILLAGE, SAC, VOITURE, MOBILIER, BARRICADE];
export function bond(state, loin = 7, duree = .8, haut = 78) {
  const p = state.player, { map } = state, ux = Math.cos(p.angle), uy = Math.sin(p.angle); let franchi = false; if (p.marches || p.grimpe) return false;
  for (let d = 12; d < loin * T; d += 8) {
    const x = p.x + ux * d, y = p.y + uy * d, c = Math.floor(x / T), r = Math.floor(y / T); if (c < 1 || r < 1 || c >= map.cols - 1 || r >= map.rows - 1) return false; const k = r * map.cols + c;
    if (isSolid(map, k)) { if (!BAS.includes(map.grid[k])) return false; franchi = true; continue; }
    if (franchi && ![[-15, 0], [15, 0], [0, -15], [0, 15]].some(([a, b]) => plein(map, x + a, y + b))) { p.saut = { x0: p.x, y0: p.y, x1: x, y1: y, t: 0, duree, haut }; return true; }
  }
  return false;
}
// Une balle a-t-elle touché ce point pendant le pas ? Renvoie ses dégâts (0 : non) ; garde : elle continue sa course.
export function touche(state, x, y, r, dt, garde = false) {
  for (const [a, b, d] of state.impacts) if (Math.hypot(a - x, b - y) < r + 10) return d;
  for (const b of state.bullets) {
    if (b.life <= 0 || b.toit) continue; const px = b.x - b.vx * dt, py = b.y - b.vy * dt, dx = b.x - px, dy = b.y - py, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / l));
    if (Math.hypot(px + dx * t - x, py + dy * t - y) < r) { if (!garde) b.life = 0; return b.dmg || 10; }
  }
  return 0;
}
export const zone = (state, sorte, x, y, r, t, plus = {}) => { const z = { sorte, x, y, r, t, t0: t, ...plus }; state.elements.zones.push(z); return z; };
export const flaque = (state, x, y, r, sorte) => { const q = { x, y, r, sorte, feu: -1 }; state.flaques.push(q); return q; };
export const refaireChamp = state => { state.fieldCase = -1; state.fieldT = 0; };
// Un pan de mur s'ouvre (porte de garage, conteneur) : la case devient un passage.
export function ouvrirCase(state, k, quoi, b) { const { map, casse: C } = state, o = C.par.get(k); if (o) C.par.delete(k); map.grid[k] = CARRELAGE; refaireChamp(state); if (b) C.journal.push({ quoi, k, x: (k % map.cols + .5) * T, y: (Math.floor(k / map.cols) + .5) * T, ux: 0, uy: 0, force: 0, b }); }
// Ferme des cases en cours de partie, sauf si cela coupe le héros de la sortie. Vrai si c'est fait.
export function boucher(state, cases, t, but = state.map.sortie) {
  const { map } = state, { cols, grid } = map, avant = cases.map(k => grid[k]), but0 = Math.floor(but.y / T) * cols + Math.floor(but.x / T), p = state.player, dep = Math.floor(p.y / T) * cols + Math.floor(p.x / T);
  if (cases.some(k => k === dep)) return false; for (const k of cases) grid[k] = t;
  const vus = new Uint8Array(grid.length), file = [dep]; vus[dep] = 1; let bon = false; const pres = k => Math.abs(k % cols - but0 % cols) <= 2 && Math.abs(Math.floor(k / cols) - Math.floor(but0 / cols)) <= 2;
  for (let i = 0; i < file.length && !bon; i++) { if (pres(file[i])) { bon = true; break; } for (const s of [1, -1, cols, -cols]) { const k = file[i] + s; if (k >= 0 && k < vus.length && !vus[k] && !isSolid(map, k)) { vus[k] = 1; file.push(k); } } }
  if (!bon) { cases.forEach((k, i) => { grid[k] = avant[i]; }); return false; }
  refaireChamp(state); return true;
}
export { BATI, CARRELAGE, DIR, HAIE, HERBE, MOBILIER, PAVE, RAYON, ROUTE, SOL, TROTTOIR };
