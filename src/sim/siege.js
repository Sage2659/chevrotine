// Le port (port.js) : préparer la défense, démarrer le ferry, tenir jusqu'à ce que ses moteurs soient chauds. Pur, aléatoire par state.rng.
//   state.rogue.siege : null ailleurs ; { etat ('calme' | 'chauffe' | 'pret'), t (s depuis le démarrage), chauffe (s, à CHAUFFE_S c'est prêt),
//     loin (le héros est trop loin : la chauffe attend), vague (rang de la prochaine), reste, pasT (zombies à venir, s avant le suivant) }
//   state.rogue.barricades : les conteneurs 'barriere' posés, avec k (leur case), sous (ce qu'elle était), pv, travers (sens de la barricade)
//   state.rogue.pousse : la voiture que le héros pousse { n, dx, dy, t, … } ; elle avance d'une case à la fois, dans son axe
//   state.rogue.chien : le berger allemand a été soigné (il attendait dans son conteneur : state.chien.blesse)
// Seules choses de la carte qu'une partie modifie : grid et carAt ; map.neuf les garde, casse.js les rétablit.
// Une barricade arrête la marche et la vue, pas les balles. Pour le champ de navigation, la traverser vaut un détour de COUT_BARRICADE
// cases (field.js) : la horde prend un passage libre s'il n'est pas trop loin, sinon elle défonce.
// Événements : siege, assaut { n, i }, objectif (les moteurs sont chauds), barricadeCoup { x, y }, barricadeCasse { x, y }, pousse { x, y }, chien { x, y }.
import { BARREL_R, creerEnnemi, distancePerdu, spawnPoint, surEcran } from './game.js';
import { ETYPES } from './config.js';
import { isSolid } from './arena.js';
import { BARRICADE, ROUTE, VOITURE } from './chantier.js';
import { carAtXY } from './cars.js';
import { createChien } from './chien.js';
import { bruit, SOINS, sonner } from './rogue.js';
import { renfortType } from './especes.js';
import { centre } from './coop.js';

export const CHAUFFE_S = 90, RAYON_FERRY = 13;       // s ; cases autour du ferry où il faut rester
export const VAGUES = [[1, 12], [21, 18], [42, 26], [63, 36]], ENTRE_VAGUES = 22, VAGUE_SUIVANTE = 14, VIVANTS_SIEGE = 80;   // [s, zombies] ; ensuite, une petite toutes les ENTRE_VAGUES s
export const PAS_VAGUE = .35, COUREURS = [.15, .55];   // s entre deux zombies ; part des coureurs, de la première vague à la dernière
export const PV_BARRICADE = 600, SOUFFLE = 240;      // une explosion à bout portant en retire SOUFFLE
export const POUSSE_S = .8, APPUI_S = .3;            // une case ; il faut appuyer un instant avant qu'elle roule
const FERRY_M = 60, DEVANT = [50, 66];               // bruit des moteurs [m] ; où se pose une barricade, devant le héros [u]

export function initSiege(state) {
  const r = state.rogue, { map } = state;
  r.siege = { etat: 'calme', t: 0, chauffe: 0, loin: false, vague: 0, reste: 0, pasT: 0 };
  state.cars.forEach((v, n) => { v.cells = map.cars[n].cells.slice(); });
  for (const c of state.conteneurs) if (c.sorte === 'propane') poserBaril(state, c); else if (c.sorte === 'barriere') { c.k = -1; c.pv = PV_BARRICADE; }
  refaireChamp(state); state.chien = createChien(state); Object.assign(state.chien, { x: map.chien.x, y: map.chien.y - 8, ang: map.plan.retourne ? 0 : Math.PI / 2, blesse: true });
}
// Le chien est déjà à nous (une partie gagnée) : il suit dès le départ, et son conteneur n'a plus que du butin.
export function suivreDesLeDepart(state) {
  state.chien = createChien(state); if (!state.rogue.siege) return;
  const c = state.conteneurs.find(q => q.sorte === 'chien'); state.rogue.chien = true;
  if (c) Object.assign(c, { sorte: 'maritime', nom: 'le conteneur', butin: [{ k: 'trousse', n: 1 }, { k: 'cartouches', n: 5 }] });
}

// ---------- ce que propose chaque chose ----------
const soinDuChien = p => ['pansement', 'bandage'].find(k => p.soins[k] > 0) || null;
// { texte, bref (bouton du téléphone), ok } ; null : rien de particulier au port.
export function inviteSiege(state, c) {
  const s = state.rogue.siege; if (!s) return null;
  if (c.sorte === 'ferry') return s.etat === 'calme' ? { texte: 'Démarrer le ferry · la horde viendra', bref: 'DÉMARRER', ok: true } : s.etat === 'pret' ? { texte: 'Larguer les amarres', bref: 'PARTIR', ok: true } : { texte: 'Les moteurs chauffent encore', bref: 'ATTENDEZ', ok: false };
  if (c.sorte === 'chien') return soinDuChien(state.player) ? { texte: 'Soigner le chien blessé', bref: 'SOIGNER', ok: true } : { texte: 'Le chien est blessé : il faut un pansement ou un bandage', bref: 'SOIGNER', ok: false };
  if (c.sorte === 'barriere') return { texte: c.k >= 0 ? 'Reprendre la barricade' : 'Prendre la barricade', bref: 'PRENDRE', ok: true };
  return c.sorte === 'propane' ? { texte: 'Prendre la bouteille de propane', bref: 'PRENDRE', ok: true } : null;
}
export function soignerChien(state, c) {
  const p = state.player, k = soinDuChien(p); if (!k) return;
  p.soins[k]--; c.fouille = true; state.rogue.chien = true; if (state.chien) state.chien.blesse = false;
  state.events.push({ type: 'chien', x: c.x, y: c.y }, { type: 'pickup', x: c.x, y: c.y, textes: [`−1 ${SOINS[k].nom}`] });
}

// ---------- propane et barricades (portés : porter.js) ----------
export function poserBaril(state, c) { state.barrels.push({ x: c.x, y: c.y, r: BARREL_R, fuse: -1, exploded: false, c }); }
export function prendreBaril(state, c) { state.barrels = state.barrels.filter(b => b.c !== c); }
const refaireChamp = state => { state.fieldCase = -1; state.fieldT = 0; };

// La case où se poserait la barricade qu'il porte : { k, x, y (coin), ok } ; travers : elle s'étend le long de y.
export function devantLui(state) {
  const { map, player: p } = state, T = map.tile, ici = Math.floor(p.y / T) * map.cols + Math.floor(p.x / T); let c = 0, l = 0, k = ici;
  for (const d of DEVANT) if (k === ici) { c = Math.floor((p.x + Math.cos(p.angle) * d) / T); l = Math.floor((p.y + Math.sin(p.angle) * d) / T); k = l * map.cols + c; }
  const dedans = (o, m) => o.x > c * T - m && o.x < (c + 1) * T + m && o.y > l * T - m && o.y < (l + 1) * T + m;
  const ok = k !== ici && c >= 0 && l >= 0 && c < map.cols && l < map.rows && !isSolid(map, k) && !state.enemies.some(e => dedans(e, e.r * .6)) && !state.barrels.some(b => !b.exploded && dedans(b, 4));
  return { k, x: c * T, y: l * T, ok, travers: Math.abs(Math.cos(p.angle)) > Math.abs(Math.sin(p.angle)) };
}
export function poserBarricade(state, c) {
  const { map } = state, q = devantLui(state); if (!q.ok) return false;
  Object.assign(c, { k: q.k, sous: map.grid[q.k], travers: q.travers, x: q.x + map.tile / 2, y: q.y + map.tile / 2, fouille: false });
  map.grid[q.k] = BARRICADE; state.rogue.barricades.push(c); refaireChamp(state); return true;
}
export function oterBarricade(state, c) {
  if (!(c.k >= 0)) return;
  state.map.grid[c.k] = c.sous; c.k = -1; state.rogue.barricades = state.rogue.barricades.filter(b => b !== c); refaireChamp(state);
}
function abimer(state, c, degats) {
  c.pv -= degats; if (c.pv > 0) return;
  oterBarricade(state, c); c.fouille = true; state.events.push({ type: 'barricadeCasse', x: c.x, y: c.y });
}
export function souffler(state, x, y, rayon) {
  for (const c of state.rogue.barricades.slice()) { const d = Math.hypot(c.x - x, c.y - y); if (d < rayon) abimer(state, c, SOUFFLE * (1 - .6 * d / rayon)); }
}
// Un zombie dont le chemin traverse la barricade de la case (c, r) : contre elle, il la frappe. Vrai s'il est occupé à ça.
export function defoncer(state, e, c, r, cadence) {
  const { map } = state, T = map.tile, k = r * map.cols + c; if (map.grid[k] !== BARRICADE) return false;
  const d = Math.hypot(Math.max(c * T - e.x, 0, e.x - (c + 1) * T), Math.max(r * T - e.y, 0, e.y - (r + 1) * T)); if (d > e.r + 5) return false;
  const b = state.rogue.barricades.find(q => q.k === k); if (!b) return false;
  e.ang = Math.atan2(b.y - e.y, b.x - e.x);
  if (e.atkCd <= 0 && !(e.stagger > 0)) { e.atkCd = cadence; e.atkAnim = .35; state.events.push({ type: 'barricadeCoup', x: b.x, y: b.y }); abimer(state, b, ETYPES[e.type].dmg); }
  return true;
}

// ---------- pousser une voiture ----------
// Il marche contre l'un de ses bouts : au bout d'APPUI_S, elle roule d'une case, et continue tant qu'il appuie et que c'est libre.
export function pousser(state, input, dt) {
  const r = state.rogue, p = state.player, { map } = state, T = map.tile, q = r.pousse;
  if (q) {
    q.t += dt; const f = Math.min(1, q.t / POUSSE_S), v = state.cars[q.n];
    v.x = q.vx + q.dx * T * f; v.y = q.vy + q.dy * T * f; if (q.c) { q.c.x = v.x; q.c.y = v.y; }
    p.x = q.px + q.dx * T * f; p.y = q.py + q.dy * T * f; p.moving = true; p.walk += dt * 8;
    if (f < 1) return; r.pousse = null;
  }
  const mx = input.moveX || 0, my = input.moveY || 0, m = Math.hypot(mx, my), rien = () => { r.appuiT = 0; };
  if (m < .5 || p.porte || p.accroupi || p.exec || r.fouille) return rien();
  const n = carAtXY(map, p.x + mx / m * (p.r + 8), p.y + my / m * (p.r + 8)), v = state.cars[n]; if (!v || v.wreck) return rien();
  const couche = Math.abs(v.cells[0] - v.cells[1]) === 1, [dx, dy] = couche ? [Math.sign(mx), 0] : [0, Math.sign(my)];
  if ((couche ? Math.abs(mx) : Math.abs(my)) < m * .8 || Math.abs(couche ? p.y - v.y : p.x - v.x) > T * .6) return rien();
  const pas = dx + dy * map.cols, tete = (v.cells[0] - v.cells[1]) * pas > 0 ? 0 : 1, k = v.cells[tete] + pas, tx = (k % map.cols + .5) * T, ty = (Math.floor(k / map.cols) + .5) * T;
  if (isSolid(map, k) || state.enemies.some(e => Math.abs(e.x - tx) < T / 2 + e.r && Math.abs(e.y - ty) < T / 2 + e.r) || state.barrels.some(b => !b.exploded && Math.abs(b.x - tx) < T / 2 + b.r && Math.abs(b.y - ty) < T / 2 + b.r)) return rien();
  if (!q && (r.appuiT = (r.appuiT || 0) + dt) < APPUI_S) return;
  const queue = v.cells[1 - tete]; map.grid[queue] = ROUTE; map.carAt[queue] = 0; map.grid[k] = VOITURE; map.carAt[k] = n + 1; v.cells = [k, v.cells[tete]]; refaireChamp(state);
  r.pousse = { n, dx, dy, t: 0, vx: v.x, vy: v.y, px: p.x, py: p.y, c: state.conteneurs.find(c => c.voiture === n) || null };
  state.events.push({ type: 'pousse', x: v.x, y: v.y }); bruit(state, v.x, v.y, 5);
}

// ---------- le siège ----------
export function demarrer(state, c) {
  const s = state.rogue.siege; s.etat = 'chauffe'; s.t = 0; 
  state.events.push({ type: 'siege', x: c.x, y: c.y });
  sonner(state, c.x, c.y, -1, { t: CHAUFFE_S, metres: FERRY_M, pas: 4, moteur: true });
}
// Cases entre le héros et le ferry (0 : à bord).
export function ecartFerry(state) {                  // à deux : il suffit que l'un reste à bord
  const { map } = state, T = map.tile, [c0, r0, c1, r1] = map.ferry;
  const J = state.joueurs || [state.player];
  return Math.min(...J.filter(p => !p.aTerre || J.length < 2).map(p => Math.hypot(Math.max(c0 - p.x / T, 0, p.x / T - c1), Math.max(r0 - p.y / T, 0, p.y / T - r1))));
}
// Un point du parc à conteneurs, hors de l'écran et relié au héros : ils viennent toujours du même côté du rempart. null : aucun, ou pas
// de siège. game.js s'en sert pour tous les arrivants, et pour ceux qu'il rapproche.
export function pointAssaut(state) {
  if (!state.rogue || !state.rogue.siege || state.rogue.siege.etat === 'calme') return null;
  const { map, rng } = state, p = centre(state), max = distancePerdu(state) - 60, T = map.tile, [c0, r0, c1, r1] = map.assaut;
  for (let t = 0; t < 70; t++) { const c = Math.floor(c0 + rng() * (c1 - c0)), r = Math.floor(r0 + rng() * (r1 - r0)), k = r * map.cols + c; if (state.field[k] < Infinity && !isSolid(map, k) && Math.hypot((c + .5) * T - p.x, (r + .5) * T - p.y) < max && !surEcran(state, (c + .5) * T, (r + .5) * T)) return [(c + .5) * T, (r + .5) * T]; }
  return null;
}
export function updateSiege(state, dt) {
  const r = state.rogue, s = r.siege; if (!s) return;
  for (const b of state.barrels) if (b.c && (b.exploded || b.fuse >= 0)) b.c.fouille = true;   // allumée, on n'y touche plus
  if (s.etat === 'calme') return;
  s.t += dt; s.loin = ecartFerry(state) > RAYON_FERRY;
  if (s.etat === 'chauffe' && !s.loin && (s.chauffe += dt) >= CHAUFFE_S) { s.chauffe = CHAUFFE_S; s.etat = 'pret'; r.cles = true; state.events.push({ type: 'objectif' }); }
  const der = VAGUES.length - 1, [quand, combien] = s.vague <= der ? VAGUES[s.vague] : [VAGUES[der][0] + (s.vague - der) * ENTRE_VAGUES, VAGUE_SUIVANTE];
  if (s.t >= quand) { const moins = Math.min(combien - 4, s.moins || 0); s.moins = (s.moins || 0) - moins; s.reste += combien - moins;   // moins : ceux d'un conteneur vidé d'avance (elements/port.js)
    s.pasT = 0; s.vague++; state.events.push({ type: 'assaut', n: combien, i: s.vague }); }
  if (s.reste > 0 && (s.pasT -= dt) <= 0) {
    s.pasT = PAS_VAGUE * (.6 + state.rng() * .8);
    const pt = state.enemies.length < VIVANTS_SIEGE && spawnPoint(state); if (!pt) return;
    const f = Math.min(1, s.t / VAGUES[der][0]), e = creerEnnemi(state, state.rng() < (COUREURS[0] + (COUREURS[1] - COUREURS[0]) * f) * .7 ? 'runner' : renfortType(state.rng, 'port', state.rng() < f), pt[0], pt[1]);
    e.etat = 'alerte'; e.horde = true; if (r.nuit) e.speed *= 1.1; s.reste--;
  }
}
