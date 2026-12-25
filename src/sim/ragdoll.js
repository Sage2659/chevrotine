// Corps physiques qui s'empilent (ancien:1128-1242). Pur, aléatoire par state.rng, pas fixes de 1/60 s.
// Un cadavre (state.corpses) EST un corps physique :
//   { id, type, x, y (bassin), ang, r, z0, armL, armR, legL, legR, headless, crawl, cause, hitAng, burnt, deathT,
//     H (taille), pts, L (longueurs des tiges), tronc (poitrine-pied, corps droit), settled, version, still, life, box, cuit }
//   pts : 7 points { x, y, z (hauteur) } — 0 tête, 1 poitrine, 2 bassin, 3 main G, 4 main D, 5 pied G, 6 pied D — avec
//     ox, oy, oz (Verlet : vitesse = déplacement par pas), px, py, pz (pas précédent, pour l'image), rx, ry, rz (dernier repère d'immobilité) et g (sol dessous) ;
//   settled : figé, ne coûte plus rien et compte dans la grille de hauteur ; version : +1 à chaque réveil.
// state.tas : hauteur des corps figés, par cases de HMC unités (cols × rows). La ville en compterait 7,7 millions : seuls les
//   blocs de 32 × 32 cases qui portent un corps existent. bloc[…] donne la place d'un bloc dans h ; la place 0, toujours nulle,
//   est partagée par tous les blocs vides, si bien que lire une hauteur ne demande aucun test. Lire et écrire : hauteur(), ecrire().
// state.corpsT : reste de pas (s).
// Événements : corpseSettle { x, y, id, etype }, corpseFlatten { x, y, x2, y2 (tête), id, etype, burnt }, goutte.
//
// ÉCHELLE. Dans l'ancien jeu la tête d'un zombie était à 30,6 px (36 × .85) ; ici à 59,8 (.92 × 65) : K = 1,95.
//   - gravité et vitesses verticales × K : une chute dure le même temps et un corps soufflé monte d'autant de tailles ;
//   - vitesses horizontales : × KH (1,5) pour un coup reçu, qui agit surtout en haut du corps et doit le faire basculer
//     aussi vite malgré sa taille ; × 1 pour une explosion, qui pousse tout le corps : la carte n'a pas grandi, il doit
//     retomber à la même distance qu'avant.
import { ETYPES } from './config.js';
import { pleinEn } from './game.js';
import { hauteurToit, toitEn } from './couvert.js';
import { eclater } from './gibs.js';
import { lancerJeu, tirerFils } from './marionnette.js';

export const MAX_CORPSES = 100;
export const HMC = 8, HAUTEUR_PERSO = 65;
export const RD_PAS = 1 / 60;
const K = 1.95, KH = 1.5;
const G = 900 * K * RD_PAS * RD_PAS;               // unités par pas²
// Figé quand aucun point ne s'est écarté de plus de BOUGE × H en FIGE_S. L'ancien jeu additionnait les vitesses : un pied qui
// tremble au bord d'une case du relief gardait un corps du tas éveillé jusqu'à VIE_MAX.
const BOUGE = .05, FIGE_S = .3, VIE_MAX = 5;
const MONTEE = 1.2;                                // unités par pas : un corps pris dans un tas remonte sans saut
const ITERATIONS = 4;
const PAS_MAX = 36;                                // unités par pas, à plat : moins qu'une case (40), aucun mur n'est sauté
// Hauteurs et rayons : fractions de la taille H. Avant et côté : ancien jeu, rapportés à sa taille.
//             tête   poitrine bassin   main G        main D       pied G        pied D
export const DEBOUT = [[0, .026, .92], [0, 0, .74], [0, 0, .52], [-.154, .256, .68], [.154, .256, .68], [-.082, 0, .04], [.082, 0, .04]];   // [côté, avant, haut]
const RAMPE = [[0, .36, .15], [0, .10, .13], [0, -.13, .10], [-.18, .36, .05], [.18, .36, .05], [-.08, -.60, .05], [.08, -.60, .05]];
export const RAYONS = [.1, .09, .09, .04, .04, .04, .04];
const TIGES = [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [2, 6], [0, 2], [5, 6], [3, 2], [4, 2]];
// Hanches : la poitrine ne s'approche pas des pieds à moins de cette part de la distance debout. Sans cela le corps peut
// se figer plié en deux, fesses en l'air (ancien jeu : invisible à sa taille).
const HANCHES = .88;
// Mains : elles s'écartent pendant la chute (part de H, en MAINS_S). Sinon elles tombent toutes deux du même côté et tout
// corps finit à plat ventre ; ainsi il reste sur le dos quand il part en arrière. Un rampant est déjà à plat ventre.
const MAINS = [.3, .55], MAINS_S = .4;
const ELAN = [1, .85, .45, .9, .9, .12, .12];      // part de l'élan par point : surtout le haut du corps, pour qu'il bascule
// Morceaux du corps qui font du relief : [point, point, rayon à plat, épaisseur, membre]. Le tronc est plus large qu'épais.
const SEGS = [[2, 5, .05, .04, 'legL'], [2, 6, .05, .04, 'legR'], [1, 2, .13, .09, null], [1, 3, .05, .04, 'armL'], [1, 4, .05, .04, 'armR'], [0, 0, .1, .1, 'head']];
const rand = (state, a, b) => a + state.rng() * (b - a);

const BL = 5, BN = 1 << BL, BM = BN - 1, BA = BN * BN;   // bloc : 32 × 32 cases
export function createTas(map) {
  const cols = Math.ceil(map.cols * map.tile / HMC), rows = Math.ceil(map.rows * map.tile / HMC), bc = (cols + BM) >> BL;
  return { cols, rows, bc, bloc: new Uint16Array(bc * ((rows + BM) >> BL)), pris: [], h: new Float32Array(BA * 16) };
}
const hauteur = (t, c, r) => t.h[(t.bloc[(r >> BL) * t.bc + (c >> BL)] << BL * 2) + ((r & BM) << BL) + (c & BM)];
function ecrire(t, c, r, v) {
  const b = (r >> BL) * t.bc + (c >> BL);
  if (!t.bloc[b]) {                                // pris : blocs qui ont une place, dans l'ordre des places 1, 2…
    t.pris.push(b); t.bloc[b] = t.pris.length;
    if ((t.pris.length + 1) * BA > t.h.length) { const h = new Float32Array(t.h.length * 2); h.set(t.h); t.h = h; }
  }
  t.h[(t.bloc[b] << BL * 2) + ((r & BM) << BL) + (c & BM)] = v;
}
function toutEffacer(t) {
  t.h.fill(0, 0, (t.pris.length + 1) * BA);
  for (const b of t.pris) t.bloc[b] = 0;
  t.pris.length = 0;
}
// Hauteur du sol en ce point, tas de corps et toits praticables compris (0 : sol nu, ou hors carte).
export function groundAt(state, x, y) {
  const t = state.tas, c = Math.floor(x / HMC), r = Math.floor(y / HMC);
  const h = c < 0 || r < 0 || c >= t.cols || r >= t.rows ? 0 : hauteur(t, c, r);
  return state.map.toits ? Math.max(h, hauteurToit(state.map, x, y)) : h;
}

// ---------- relief des corps figés ----------
function present(c, m) {
  if (m === null) return true;
  if (m === 'head') return !c.headless;
  return c[m] !== false || (m[0] === 'a' && !ETYPES[c.type].arms);   // un cracheur entier a armL = armR = false
}
// Dessus d'un segment au point (x, y) ; 0 s'il n'y est pas.
function dessus(c, s, x, y) {
  const A = c.pts[s[0]], B = c.pts[s[1]], rad = s[2] * c.H, dx = B.x - A.x, dy = B.y - A.y;
  const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / (dx * dx + dy * dy || 1e-9)));
  const qx = A.x + dx * t - x, qy = A.y + dy * t - y, d2 = qx * qx + qy * qy;
  return d2 > rad * rad ? 0 : A.z + (B.z - A.z) * t + Math.sqrt(1 - d2 / (rad * rad)) * s[3] * c.H * .8;
}
function cuire(state, c) {
  const T = state.tas, box = c.box;
  box[0] = box[2] = 1e9; box[1] = box[3] = -1;
  for (const s of SEGS) {
    if (!present(c, s[4])) continue;
    const A = c.pts[s[0]], B = c.pts[s[1]], rad = s[2] * c.H;
    const ca = Math.max(0, Math.floor((Math.min(A.x, B.x) - rad) / HMC)), cb = Math.min(T.cols - 1, Math.floor((Math.max(A.x, B.x) + rad) / HMC));
    const ra = Math.max(0, Math.floor((Math.min(A.y, B.y) - rad) / HMC)), rb = Math.min(T.rows - 1, Math.floor((Math.max(A.y, B.y) + rad) / HMC));
    for (let r = ra; r <= rb; r++) for (let k = ca; k <= cb; k++) {
      const h = dessus(c, s, (k + .5) * HMC, (r + .5) * HMC);
      if (h > hauteur(T, k, r)) ecrire(T, k, r, h);
    }
    box[0] = Math.min(box[0], ca); box[1] = Math.max(box[1], cb); box[2] = Math.min(box[2], ra); box[3] = Math.max(box[3], rb);
  }
  c.cuit = true;
}

// Hauteur sous un point d'un corps figé, sans compter ce corps.
export function supportAt(state, c, x, y) {
  const k = Math.floor(x / HMC), r = Math.floor(y / HMC), X = (k + .5) * HMC, Y = (r + .5) * HMC;
  let h = hauteurToit(state.map, x, y);
  for (const o of state.corpses) {
    if (o === c || !o.settled || !o.cuit || k < o.box[0] || k > o.box[1] || r < o.box[2] || r > o.box[3]) continue;
    for (const s of SEGS) if (present(o, s[4])) h = Math.max(h, dessus(o, s, X, Y));
  }
  return h;
}
function perdAppui(state, c) {
  for (let i = 0; i < 7; i++) {
    const p = c.pts[i];
    if (p.g > 1 && p.z - RAYONS[i] * c.H - p.g < 2 && supportAt(state, c, p.x, p.y) < p.g - 2) return true;
  }
  return false;
}
function reveiller(c) { c.settled = false; c.version++; c.still = c.life = 0; }
// Des corps ont quitté le relief (réveillés, ou ôtés de la liste) : ceux qui reposaient dessus retombent, puis le relief est refait.
function apresRetrait(state) {
  for (let encore = true; encore;) {
    encore = false;
    for (const c of state.corpses) if (c.settled && perdAppui(state, c)) { reveiller(c); encore = true; }
  }
  toutEffacer(state.tas);
  for (const c of state.corpses) { c.cuit = false; if (c.settled) cuire(state, c); }
}
// Un géant ramasse ce cadavre (lancer.js) : il quitte le relief, ceux qui reposaient dessus retombent.
export function decrocher(state, c) { const cuit = c.cuit; reveiller(c); c.cuit = false; if (cuit) apresRetrait(state); }
// Coup vertical sur un cadavre (weapons.js) : il tressaute et saigne ; au COUPS_CADAVRE-ième coup il éclate en morceaux.
export const COUPS_CADAVRE = 2;
export function frapperCadavre(state, c, ang, cause) {
  const m = c.pts[1];
  c.coups = (c.coups || 0) + 1;
  state.events.push({ type: 'hitCadavre', x: m.x, y: m.y, id: c.id, etype: c.type, cause, ang });
  if (c.coups < COUPS_CADAVRE) { pushRagdolls(state, m.x, m.y, 16, 60); return false; }
  const i = state.corpses.indexOf(c); state.corpses.splice(i, 1);
  if (c.cuit) apresRetrait(state);
  const e = { id: c.id, type: c.type, x: m.x, y: m.y, z0: 0, hitAng: ang, burn: c.burnt ? 1 : 0, headless: c.headless, armL: c.armL, armR: c.armR, legL: c.legL, legR: c.legR };
  eclater(state, e, .8);
  state.events.push({ type: 'eclatCadavre', x: m.x, y: m.y, id: c.id, etype: c.type, ang });
  return true;
}
// Plus aucun corps ni relief (mesure, tests ; une nouvelle partie recrée l'état).
export function clearRagdolls(state) { state.corpses.length = 0; toutEffacer(state.tas); state.corpsT = 0; }

// ---------- murs ----------
// Au-dessus d'un toit praticable (couvert.js), rien n'arrête un corps : il s'y pose, ou tombe dans la rue.
const plein = (state, x, y, z) => pleinEn(state.map, x, y) && !(state.map.toits && z > hauteurToit(state.map, x, y) - 10 && toitEn(state.map, x, y));
const bloque = (state, x, y, m, z = 0) => plein(state, x - m, y, z) || plein(state, x + m, y, z) || plein(state, x, y - m, z) || plein(state, x, y + m, z);

// ---------- vie d'un corps ----------
// Ajoute à state.corpses le corps d'un ennemi mort et le renvoie. cause : voir hurtEnemy.
export function spawnRagdoll(state, e, cause) {
  const c = corps(state, e, cause);
  state.corpses.push(c);
  while (state.corpses.length > MAX_CORPSES) aplatir(state);
  return c;
}
// Renversé vivant (game.js : coup de batte) : son corps tombe pour de vrai (state.chutes, e.chute), sans entrer dans le tas ;
// relever : il le quitte pour se remettre debout ; mourirAuSol : tué à terre, ce corps devient son cadavre.
// debout : le corps part de la pose debout même si e.crawl est déjà vrai (il vient de perdre ses jambes : il tombe).
export function chuter(state, e, debout = false) { const c = corps(state, debout ? { ...e, crawl: false } : e, 'melee'); c.vivant = true; (state.chutes ||= []).push(c); e.chute = c; return c; }
// Se relève en poupée de chiffon : des fils tirent son corps tombé vers le haut (marionnette.js) ; relever() à la fin.
export function seRelever(state, e) { if (e.chute && !e.chute.jeu) lancerJeu(e.chute, 'releve'); }
// Mort lente : le cadavre est tout de suite un ragdoll, tenu un moment par des fils (marionnette.js : genoux, pas, rampe).
export function mourirEnMarionnette(state, e, cause, mode) {
  e.doux = true; const c = spawnRagdoll(state, e, cause); e.doux = false;
  lancerJeu(c, mode);
  return c;
}
function oter(state, e) { const i = state.chutes.indexOf(e.chute); if (i >= 0) state.chutes.splice(i, 1); const c = e.chute; e.chute = null; return c; }
export function relever(state, e) {
  const c = oter(state, e); if (!c) return;
  const [t, b] = [c.pts[0], c.pts[2]];
  e.x = b.x; e.y = b.y;
  if (c.jeu && c.jeu.mode === 'releve') e.ang = Math.atan2(c.jeu.fy, c.jeu.fx);   // face où il s'est relevé
  else e.ang = e.crawl ? Math.atan2(t.y - b.y, t.x - b.x) : Math.atan2(b.y - t.y, b.x - t.x);   // rampant : tête devant ; sinon face à ses pieds
  c.jeu = null;
}
export function mourirAuSol(state, e, cause) {
  const c = oter(state, e);
  Object.assign(c, { vivant: false, jeu: null, cause, armL: e.armL, armR: e.armR, legL: e.legL, legR: e.legR, headless: !!e.headless, burnt: cause === 'fire' || e.burn > 0, settled: false, still: 0, life: 0, deathT: 0 });
  state.corpses.push(c);
  while (state.corpses.length > MAX_CORPSES) aplatir(state);
  return c;
}
function corps(state, e, cause) {
  const H = HAUTEUR_PERSO * ETYPES[e.type].scale, ang = e.ang || 0, ca = Math.cos(ang), sa = Math.sin(ang), z0 = e.z0 || 0, forme = e.crawl ? RAMPE : DEBOUT;
  const pts = forme.map(([cote, avant, haut]) => {
    const x = e.x + (ca * avant - sa * cote) * H, y = e.y + (sa * avant + ca * cote) * H, z = z0 + haut * H;
    return { x, y, z, ox: x, oy: y, oz: z, px: x, py: y, pz: z, rx: x, ry: y, rz: z, g: 0 };
  });
  const L = Float64Array.from(TIGES, ([a, b]) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y, pts[a].z - pts[b].z));
  // élan : dans le sens du coup reçu ; sans coup, il tombe en arrière
  const ha = e.hitAng !== undefined ? e.hitAng : ang + Math.PI, expl = cause === 'explosion';
  const M = e.doux ? 8 : ((expl ? rand(state, 260, 420) : cause === 'heavy' ? rand(state, 170, 260) : cause === 'fire' ? 25 : rand(state, 70, 130)) + Math.hypot(e.kvx || 0, e.kvy || 0) * .45) * (expl ? 1 : KH);
  const haut = e.doux ? 0 : (expl ? rand(state, 220, 380) : e.souleve ? rand(state, 230, 320) : cause === 'heavy' ? rand(state, 40, 90) : 0) * K;   // souleve : uppercut
  pts.forEach((p, i) => {
    const m = M * (expl ? rand(state, .8, 1.2) : ELAN[i]) * rand(state, .85, 1.15), a = ha + rand(state, -.35, .35);
    const vz = haut * (expl || e.souleve ? rand(state, .8, 1.2) : ELAN[i]), marge = RAYONS[i] * H;
    for (let t = .8; t > -.1 && bloque(state, p.x, p.y, marge, z0 + 1); t -= .2) { p.x = e.x + (p.x - e.x) * t; p.y = e.y + (p.y - e.y) * t; }   // mort contre un mur
    p.px = p.x; p.py = p.y;
    p.ox = p.x - Math.cos(a) * m * RD_PAS; p.oy = p.y - Math.sin(a) * m * RD_PAS; p.oz = p.z - vz * RD_PAS;
  });
  const c = {
    id: e.id, type: e.type, heros: e.heros, x: e.x, y: e.y, ang, r: e.r, z0, deathT: 0,
    armL: e.armL, armR: e.armR, legL: e.legL, legR: e.legR, headless: !!e.headless, crawl: !!e.crawl, cause, hitAng: e.hitAng, burnt: cause === 'fire' || e.burn > 0,
    jambe: e.jambe || null, H, pts, L, tronc: L[1] + L[4], settled: false, version: 0, still: 0, life: 0, box: new Int32Array(4), cuit: false,
  };
  return c;
}

// Un corps qui s'en va sans laisser de trace (duel.js : le plus ancien de son joueur).
export function retirerCorps(state, id) {
  const i = state.corpses.findIndex(c => c.id === id); if (i < 0) return;
  const [c] = state.corpses.splice(i, 1); if (c.cuit) apresRetrait(state);
}
// Le plus ancien corps figé (à défaut, le plus ancien) devient une tache au sol.
function aplatir(state) {
  const i = Math.max(0, state.corpses.findIndex(c => c.settled)), c = state.corpses.splice(i, 1)[0], etait = c.cuit;
  if (etait) apresRetrait(state);
  state.events.push({ type: 'corpseFlatten', x: c.pts[2].x, y: c.pts[2].y, x2: c.pts[0].x, y2: c.pts[0].y, id: c.id, etype: c.type, burnt: c.burnt });
}

const _depart = new Float64Array(14);              // place des 7 points au début du pas (valide : hors des murs)

// Sol sous un point, à la fin d'un mouvement. haut : hauteur au début du pas. Renvoie vrai s'il touche.
function poser(state, p, marge, haut) {
  const gz = groundAt(state, p.x, p.y) + marge;
  if (p.z >= gz) return false;
  p.z = haut >= gz - MONTEE ? gz : Math.min(gz, Math.max(p.z, haut + MONTEE));   // entré de côté dans un tas : remonte peu à peu
  return true;
}

// Ramène un point à PAS_MAX au plus de (x0, y0), à plat.
function borner(p, x0, y0) {
  const dx = p.x - x0, dy = p.y - y0, d = Math.sqrt(dx * dx + dy * dy);
  if (d > PAS_MAX) { p.x = x0 + dx / d * PAS_MAX; p.y = y0 + dy / d * PAS_MAX; }
}

// Tient deux points à `min` au moins l'un de l'autre.
function ecarter(A, B, min) {
  const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
  if (d >= min) return;
  const f = (d - min) / d * .5;
  A.x += dx * f; A.y += dy * f; A.z += dz * f; B.x -= dx * f; B.y -= dy * f; B.z -= dz * f;
}

function pas(state, c) {
  const { pts, L, H } = c;
  c.life += RD_PAS;
  for (let i = 0; i < 7; i++) {
    const p = pts[i], m = RAYONS[i] * H;
    const v = Math.sqrt((p.x - p.ox) * (p.x - p.ox) + (p.y - p.oy) * (p.y - p.oy)), k = v > PAS_MAX ? .99 * PAS_MAX / v : .99;
    const vx = (p.x - p.ox) * k, vy = (p.y - p.oy) * k, vz = (p.z - p.oz) * .99;
    _depart[i * 2] = p.ox = p.px = p.x; _depart[i * 2 + 1] = p.oy = p.py = p.y; p.oz = p.pz = p.z;
    p.x += vx; p.y += vy; p.z += vz - G;
    if (bloque(state, p.x, p.py, m, p.pz)) p.x = p.px - vx * .3;
    if (bloque(state, p.x, p.y, m, p.pz)) p.y = p.py - vy * .3;
    if (poser(state, p, m, p.pz)) { p.oz = p.z + Math.min(0, vz) * .15; p.ox = p.x - vx * .55; p.oy = p.y - vy * .55; }
  }
  if (c.jeu) tirerFils(c, RD_PAS);                  // marionnette : des fils le tiennent (relevé, mort lente)
  for (let it = 0; it < ITERATIONS; it++) for (let t = 0; t < TIGES.length; t++) {
    const A = pts[TIGES[t][0]], B = pts[TIGES[t][1]], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - L[t]) / d * .5;
    A.x += dx * f; A.y += dy * f; A.z += dz * f; B.x -= dx * f; B.y -= dy * f; B.z -= dz * f;
  }
  ecarter(pts[1], pts[5], c.tronc * HANCHES); ecarter(pts[1], pts[6], c.tronc * HANCHES);
  if (!c.crawl) ecarter(pts[3], pts[4], (MAINS[0] + (MAINS[1] - MAINS[0]) * Math.min(1, c.life / MAINS_S)) * H);
  for (let i = 0; i < 7; i++) {
    const p = pts[i], m = RAYONS[i] * H, x0 = _depart[i * 2], y0 = _depart[i * 2 + 1];
    borner(p, x0, y0);
    // les tiges ont pu tirer un point dans un mur : il garde sa place d'avant (sauf s'il y était déjà)
    if (bloque(state, p.x, p.y, m, p.pz) && !bloque(state, x0, y0, m, p.pz)) {
      if (!bloque(state, p.x, y0, m, p.pz)) p.y = y0; else if (!bloque(state, x0, p.y, m, p.pz)) p.x = x0; else { p.x = x0; p.y = y0; }
    }
    poser(state, p, m, p.pz);
  }
  if (c.life < .6 && !c.jeu && state.rng() < .3) state.events.push({ type: 'goutte', x: pts[1].x, y: pts[1].y, z: pts[1].z, etype: c.type });
  c.still = c.jeu ? 0 : c.still + RD_PAS;           // tenu par des fils : jamais figé
  for (const p of pts) if (Math.abs(p.x - p.rx) + Math.abs(p.y - p.ry) + Math.abs(p.z - p.rz) > BOUGE * H) {
    c.still = 0; for (const q of pts) { q.rx = q.x; q.ry = q.y; q.rz = q.z; }
    break;
  }
  if (c.vivant && (c.still > FIGE_S || c.life > VIE_MAX)) {   // renversé : immobile, hors du tas
    c.settled = true; for (const p of pts) { p.g = groundAt(state, p.x, p.y); p.px = p.x; p.py = p.y; p.pz = p.z; }
  } else if (c.still > FIGE_S || c.life > VIE_MAX) {
    c.settled = true;
    for (const p of pts) { p.g = groundAt(state, p.x, p.y); p.px = p.x; p.py = p.y; p.pz = p.z; }
    cuire(state, c);
    state.events.push({ type: 'corpseSettle', x: pts[1].x, y: pts[1].y, id: c.id, etype: c.type });
  } else for (const p of pts) p.g = groundAt(state, p.x, p.y);
  c.x = pts[2].x; c.y = pts[2].y;
}

// Avance les corps qui bougent. Appelée une fois par image ; le reste de pas est gardé dans state.corpsT.
export function updateRagdolls(state, dt) {
  state.corpsT += dt;
  for (const c of state.corpses) c.deathT += dt;
  while (state.corpsT >= RD_PAS - 1e-9) {
    state.corpsT = Math.max(0, state.corpsT - RD_PAS);
    for (const c of state.corpses) if (!c.settled) pas(state, c);
    if (state.chutes) for (const c of state.chutes) if (!c.settled) pas(state, c);
  }
}

// Souffle d'explosion : les corps proches se réveillent et volent ; ceux qu'ils portaient retombent.
export function pushRagdolls(state, x, y, radius, power) {
  let fige = false;
  for (const c of state.corpses) {
    const b = c.pts[2], d = Math.hypot(b.x - x, b.y - y);
    if (d > radius) continue;
    if (c.settled) { reveiller(c); fige = true; }
    c.still = c.life = 0;
    const f = power * (.35 + .65 * (1 - d / radius)) * RD_PAS;
    for (const p of c.pts) {
      const a = Math.atan2(p.y - y, p.x - x);
      p.ox -= Math.cos(a) * f * rand(state, .7, 1.2); p.oy -= Math.sin(a) * f * rand(state, .7, 1.2); p.oz -= f * K * rand(state, .8, 1.3);
    }
  }
  if (fige) apresRetrait(state);
}
