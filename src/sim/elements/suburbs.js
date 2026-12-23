// Suburbs : la maison à la croix rouge, le compteur du quartier, la porte de garage, l'abri de jardin à code, les arroseurs, le chien enchaîné,
// la tondeuse autoportée, la cabane dans l'arbre, la bouteille du barbecue, l'alarme de maison, les flèches à la bombe, le trampoline.
import { T, METRE, DIR, HERBE, RAYON, bond, dire, lancer, ouvrirCase, rouler, touche, zone } from './outils.js';
import { bruit, donner, sonner } from '../rogue.js';
import { hurtPlayer, lineClear } from '../game.js';
import { ouvrir, tirer } from '../inventaire.js';

import { WEAPONS } from '../config.js';

const CHAINE = 128, VUE_CHIEN = 190;                 // unités : longueur de sa chaîne, d'où il voit le héros debout
export function semer(o) {
  const { map, rng, unDe, alea, melange } = o, maisons = melange(o.interieurs.filter(b => b.type !== 'boutique')), pris = new Set();
  const choisir = f => { const b = maisons.find(q => !pris.has(q) && f(q)); if (b) pris.add(b); return b; };
  const armee = b => b.fouilles.some(c => c.sorte === 'casierArmes' || c.sorte === 'caisseArmes'), missions = b => map.conteneurs.some(c => c.sorte === 'voisin' && chez(b, c));

  // ---------- la croix rouge : clouée de l'extérieur, pleine, une arme garantie ----------
  const croix = choisir(b => o.loinDepart(b, 16) && b.libres.length > 9 && armee(b) && !missions(b)) || choisir(b => o.loinDepart(b, 14) && b.libres.length > 9 && !missions(b)) || choisir(b => o.loinDepart(b, 9) && !missions(b));
  if (croix) {
    croix.fermee = 1; croix.clouee = true; const [x, y] = o.milieu(croix); o.element('croixRouge', x, y, { b: map.interieurs.indexOf(croix), portes: croix.portes, fenetres: croix.fenetres });
    const l = melange(croix.libres).slice(0, Math.min(8, Math.floor(croix.libres.length * .5))); for (const [c, r] of l) o.zombie((c + .5) * T, (r + .5) * T, rng() < .25 ? 'runner' : 'zombie');
    if (!armee(croix)) { const q = o.dedans(croix); o.conteneur('caisseArmes', q.x, q.y, { arme: tirer(rng, o.quartier + 1), dedans: true }); }
  }
  // ---------- le compteur du quartier ----------
  { let m = null; const b = choisir(q => o.loinDepart(q, 6) && (m = o.contreMur(q))); if (m) {
    const teles = map.interieurs.filter(q => q !== b && q.meubles.some(t => t.sorte === 'tele')), loin = (teles.length > 2 ? teles : map.interieurs.filter(q => q !== b)).slice().sort((p, q) => dist(o.milieu(q), m) - dist(o.milieu(p), m));
    const e = o.element('compteur', m.x, m.y, { cote: m.k, postes: loin.slice(0, 6).map(q => { const t = q.meubles.find(z => z.sorte === 'tele'); return t ? [(t.c + t.l / 2) * T, (t.r + t.p / 2) * T] : o.milieu(q); }) });
    o.geste(e, m.x, m.y, { nom: 'le courant du quartier', verbe: 'Remettre', bref: 'COURANT', duree: 1.2, bruit: 2 }); } }
  // ---------- la porte de garage ----------
  { let m = null; const b = choisir(q => q.pieces.some(p => p.genre === 'garage') && (m = o.contreMur(q, { trou: true, si: (c, r) => q.pieces.some(p => p.genre === 'garage' && c >= p.rect[0] && c < p.rect[2] && r >= p.rect[1] && r < p.rect[3]) }))) || choisir(q => (m = o.contreMur(q, { trou: true })));
    if (b && m) { const e = o.element('garage', m.x, m.y, { cote: m.k, k: m.r * map.cols + m.c, b: map.interieurs.indexOf(b) }), [dx, dy] = DIR[m.k]; for (const s of [0, -1.1]) o.geste(e, m.x + dx * s * T, m.y + dy * s * T, { nom: 'la porte de garage', verbe: 'Ouvrir', bref: 'GARAGE', duree: .8, bruit: 4 }); } }
  // ---------- l'abri de jardin blindé, et son code sur un frigo ----------
  { const q = o.trouver(2, 2, { sols: [HERBE], pres: map.start, min: 12, max: 60 }); if (q) {
    o.plein(q, RAYON); const code = String(alea(1000, 9999)), e = o.element('abriBlinde', q.x, q.y, { code, arme: tirer(rng, 5) });
    const frigos = map.conteneurs.filter(c => c.sorte === 'frigo').sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y)), f = frigos[0]; if (f) { f.mot = e.id; f.nom = 'le frigo · un mot est aimanté dessus'; } else e.sansMot = true;
    o.geste(e, q.x, q.y + 58, { nom: 'l’abri blindé', verbe: 'Taper le code de', bref: 'CODE', duree: .8, bruit: 1, act: 'code' }); e.cache = o.conteneur('caisseArmes', q.x, q.y + 58, { arme: e.arme, discret: true }).id; } }
  // ---------- les arroseurs ----------
  { let m = null; const b = choisir(q => (m = o.contreMur(q))); if (b) {
    const l = [0, 1, 2].map(i => o.trouver(1, 1, { sols: [HERBE], pres: [m.x, m.y], min: i * 5, max: 8 + i * 5 })).filter(Boolean).slice(0, 2).map(q => [q.x, q.y]), e = o.element('arroseurs', m.x, m.y, { cote: m.k, tetes: l });
    o.geste(e, m.x, m.y, { nom: 'la vanne d’arrosage', verbe: 'Ouvrir', bref: 'VANNE', duree: .5, bruit: 2 }); } }
  // ---------- le chien enchaîné, devant sa niche ----------
  { const q = o.trouver(1, 1, { sols: [HERBE], pres: map.start, min: 14, max: 45 }); if (q) { o.plein(q); const e = o.element('chienChaine', q.x, q.y + 30, { ax: q.x, ay: q.y, ang: Math.PI / 2, pv: 45, anim: 'idle', pas: 0 }); o.geste(e, q.x + 34, q.y + 34, { nom: 'la niche', verbe: 'Fouiller', bref: 'NICHE', act: 'niche' }); } }
  // ---------- la tondeuse ----------
  { const q = o.trouver(1, 1, { sols: [HERBE], pres: map.start, min: 7, max: 50 }); if (q) { const e = o.element('tondeuse', q.x, q.y, { ang: unDe([0, 1, 2, 3]) * Math.PI / 2, plein: 4 }); o.geste(e, q.x, q.y, { nom: 'la tondeuse · elle partira devant vous', verbe: 'Lancer', bref: 'LANCER', duree: .6, bruit: 8 }); } }
  // ---------- la cabane dans l'arbre ----------
  { const q = o.trouver(3, 3, { sols: [HERBE], pres: [map.cols / 2 * T, (map.zones ? map.zones[0].rect[3] : map.rows) / 2 * T] }) || o.trouver(2, 2, { sols: [HERBE] }); if (q) {
    o.plein(q); const t = { id: 1, z: 86, rect: [q.c, q.r, q.c + q.l, q.r + q.p], blocs: [], echelles: [], interdit: true }; map.toits = [t]; map.perche = true; map.toitDe = new Uint8Array(map.cols * map.rows); for (let r = q.r; r < q.r + q.p; r++) for (let c = q.c; c < q.c + q.l; c++) map.toitDe[r * map.cols + c] = 1;
    const x = q.x, y = (q.r + q.p + .5) * T, haut = [q.x, (q.r + q.p) * T - 20]; t.echelles.push({ pied: [x, y], haut }); o.element('cabane', q.x, q.y, { l: q.l, p: q.p, z: t.z }); o.prendre(x, y, 1);
    o.conteneur('echelle', x, y, { nom: 'l’échelle de la cabane', dans: 'dans la cabane', vers: haut.slice(), versToit: 1, toit: 0 }); o.conteneur('echelle', haut[0], haut[1], { nom: 'l’échelle de la cabane', vers: [x, y], versToit: 0, toit: 1, z: t.z });
    o.conteneur('caisse', q.x - 20, q.y - 20, { nom: 'la malle de la cabane', toit: 1, z: t.z, butin: [{ k: 'cartouches', n: 4 }, { k: 'balles', n: 12 }, { k: 'nourriture', n: 1 }] }); } }
  // ---------- les bouteilles des barbecues ----------
  for (const d of o.decors.filter(d => d.sorte === 'barbecue').slice(0, 5)) { const q = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([a, b]) => [d.x + a * 40, d.y + b * 40]).find(([x, y]) => o.libre(o.lire(Math.floor(x / T), Math.floor(y / T)))); if (q) o.conteneur('propane', q[0], q[1], { nom: 'la bouteille du barbecue', verbe: 'Dévisser', bref: 'PRENDRE' }); }
  // ---------- la maison sous alarme ----------
  { let m = null; const b = choisir(q => o.loinDepart(q, 8) && (m = o.contreMur(q, { cotes: 'NWES' }))); if (b && m) {
    b.fermee = 1; const s = o.contreMur(b, { cotes: 'SENW' }) || m, e = o.element('alarmeMaison', m.x, m.y, { cote: m.k, b: map.interieurs.indexOf(b), panneau: [s.x + DIR[s.k][0] * 34, s.y + DIR[s.k][1] * 34], sirene: [s.x, s.y, s.k] });
    o.geste(e, m.x, m.y, { nom: 'l’alarme au compteur', verbe: 'Couper', bref: 'COUPER', duree: 1.5, bruit: 1 }); const q = o.dedans(b); o.conteneur('caisse', q.x, q.y, { nom: 'le coffre de la maison', dedans: true, bruit: 3, butin: [{ k: 'dollars', n: alea(60, 110) }, { k: 'trousse', n: 1 }, { k: 'cartouches', n: alea(4, 6) }] }); } }
  // ---------- les flèches à la bombe, jusqu'à une cache ----------
  { const P = o.parcours(map.start[0], map.start[1]), q = o.trouver(1, 1, { pres: map.start, min: 16, max: 45, si: (c, r) => P.d[r * map.cols + c] > 28 && P.d[r * map.cols + c] < 75 }); if (q) {
    const l = P.vers(q.r * map.cols + q.c).map(k => [(k % map.cols + .5) * T, (Math.floor(k / map.cols) + .5) * T]), fleches = []; for (let i = 5; i < l.length - 3; i += 6) fleches.push([l[i][0], l[i][1], Math.atan2(l[i + 3][1] - l[i][1], l[i + 3][0] - l[i][0])]);
    const e = o.element('cache', q.x, q.y, { fleches }); o.geste(e, q.x, q.y, { nom: 'la cache sous la bâche', verbe: 'Ouvrir', bref: 'CACHE', duree: .6, butin: [{ k: 'cartouches', n: alea(5, 8) }, { k: 'balles', n: alea(12, 20) }, { k: 'grenade', n: 1 }, { k: 'trousse', n: 1 }, { k: 'dollars', n: alea(25, 60) }] }); } }
  // ---------- les trampolines ----------
  { let n = 0; for (const d of o.decors.filter(d => d.sorte === 'trampoline')) { const x = (d.c + d.l / 2) * T, y = (d.r + d.p / 2) * T, c = Math.floor(x / T), r = Math.floor(y / T); if (n >= 4 || [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => o.lire(c + a, r + b) !== HERBE)) continue; n++; const e = o.element('trampoline', x, y); o.geste(e, x, y, geste); }
    for (; n < 2; n++) { const q = o.trouver(2, 2, { sols: [HERBE], si: (c, r) => [[-2, 0], [3, 0], [0, -2], [0, 3]].some(([a, b]) => o.lire(c + a, r + b) === 11) }) || o.trouver(2, 2, { sols: [HERBE] }); if (!q) break; o.decors.push({ sorte: 'trampoline', c: q.c, r: q.r, l: 2, p: 2 }); o.prendre(q.x, q.y, 2); o.geste(o.element('trampoline', q.x, q.y), q.x, q.y, geste); } }
}
const geste = { nom: 'par-dessus, vers votre visée', verbe: 'Sauter', bref: 'SAUTER', bruit: 3, portee: 70 };
const dist = ([x, y], m) => Math.hypot(x - m.x, y - m.y), chez = (b, c) => c.x > b.rect[0] * T && c.x < b.rect[2] * T && c.y > b.rect[1] * T && c.y < b.rect[3] * T;

export const defs = {
  croixRouge: { entendre(state, e, ev) { if (!e.vue && (ev.type === 'bris' || ev.type === 'fouilleFin') && (ev.quoi === 'porte' || ev.sorte === 'porte') && chez(state.map.interieurs[e.b], ev)) { e.vue = true; bruit(state, ev.x, ev.y, 9, null, false); dire(state, 'Ils étaient tous là-dedans…'); } } },
  compteur: { utiliser(state, e) {
    const p = state.player, l = e.postes.filter(q => Math.hypot(q[0] - p.x, q[1] - p.y) > 9 * T).slice(0, 3); e.marche = true; state.rogue.lumieres = true; e.allumes = l.length ? l : e.postes.slice(0, 2);
    e.allumes.forEach(([x, y], i) => sonner(state, x, y, -1, { t: 28, metres: 36, pas: 2.4, moteur: i > 0, cri: 'La télé hurle !' })); dire(state, 'Le courant revient : des télés et des radios se rallument plus loin');
  } },
  garage: {
    utiliser(state, e) { for (const c of state.conteneurs) if (c.el === e.id && c.sorte === 'element') c.fouille = true; e.ouvert = true; ouvrirCase(state, e.k, 'garage', state.map.interieurs[e.b]); sonner(state, e.x, e.y, -1, { t: 5, metres: 40, pas: 1.6, cri: 'CLAC CLAC CLAC !' }); },
    maj(state, e, dt) { if (e.ouvert) e.t = Math.min(1, (e.t || 0) + dt / 1.6); },
  },
  abriBlinde: {
    repete: true, debut(state, e) { const c = state.conteneurs[e.cache]; if (c) c.fouille = true; if (e.sansMot) e.su = true; },
    refus: (state, e) => (e.su ? '' : 'Il faut un code. Quelqu’un l’a forcément noté dans une maison voisine'),
    utiliser(state, e, c) { c.fouille = true; e.ouvert = true; const q = state.conteneurs[e.cache]; q.fouille = false; for (const o of [{ k: 'cartouches', n: 6 }, { k: 'trousse', n: 1 }]) state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, o)] }); ouvrir(state, q); },
    maj(state, e, dt) { if (e.ouvert) e.t = Math.min(1, (e.t || 0) + dt * 2); },
    mot(state, e) { e.su = true; dire(state, `Un mot sur le frigo : « abri : ${e.code} »`); },
  },
  arroseurs: { repete: true, refus: (state, e) => (e.t > 0 ? 'Les arroseurs tournent déjà' : ''), utiliser(state, e) { e.t = 50; for (const [x, y] of e.tetes) { zone(state, 'masque', x, y, 9 * METRE, 50); sonner(state, x, y, -1, { t: 50, metres: 5, pas: 6, moteur: true }); } dire(state, 'L’eau couvre le bruit de vos pas près des jets'); }, maj(state, e, dt) { if (e.t > 0) e.t -= dt; } },
  chienChaine: {
    utiliser(state, e, c) { state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [{ k: 'dollars', n: 18 }, { k: 'bandage', n: 1 }, { k: 'cartouches', n: 3 }].map(o => donner(state, o)) }); },
    blesse(state, e, d, ang) { if (e.mort) return; e.pv -= d; state.events.push({ type: 'hit', x: e.x, y: e.y, id: -1, etype: 'runner', crawl: true, z0: 0, dmg: d, cause: 'bullet', weapon: null, ang }); if (e.pv <= 0) { e.mort = true; e.anim = 'mort'; } },
    entendre(state, e, ev) {
      if (e.mort) return; const d = Math.hypot(e.x - ev.x, e.y - ev.y), a = Math.atan2(e.y - ev.y, e.x - ev.x), devant = ev.ang === undefined || Math.abs(Math.atan2(Math.sin(a - ev.ang), Math.cos(a - ev.ang))) < 1.1;
      if (ev.type === 'swing' && devant && d < WEAPONS[ev.weapon].reach + 16) this.blesse(state, e, WEAPONS[ev.weapon].dmg || 30, ev.ang); else if (ev.type === 'coupPied' && devant && d < 62) { this.blesse(state, e, 12, ev.ang); e.sonneT = 1.2; } else if (ev.type === 'explosion' && d < ev.radius) this.blesse(state, e, 100, a);
    },
    maj(state, e, dt) {
      if (e.mort) return; const p = state.player, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), da = Math.hypot(p.x - e.ax, p.y - e.ay), v = touche(state, e.x, e.y, 15, dt); if (v) this.blesse(state, e, v, 0);
      e.mordT = Math.max(0, (e.mordT || 0) - dt); if (e.sonneT > 0) { e.sonneT -= dt; e.anim = 'idle'; return; }
      const voit = !p.toit && d < (p.accroupi ? 80 : p.marche ? 130 : VUE_CHIEN) && lineClear(state, e.x, e.y, p.x, p.y); e.rageT = voit ? 3 : Math.max(0, (e.rageT || 0) - dt);
      let tx = e.ax, ty = e.ay + 30; if (e.rageT > 0) { const k = Math.min(1, CHAINE / (da || 1)); tx = e.ax + (p.x - e.ax) * k; ty = e.ay + (p.y - e.ay) * k; }
      const ex = tx - e.x, ey = ty - e.y, m = Math.hypot(ex, ey), s = Math.min(m, (e.rageT > 0 ? 215 : 60) * dt); if (m > 3 && d > 20) { const nx = e.x + ex / m * s, ny = e.y + ey / m * s; if (lineClear(state, e.x, e.y, nx + ex / m * 12, ny + ey / m * 12)) { e.x = nx; e.y = ny; e.pas += s; } } e.anim = m > 3 && d > 20 ? 'run' : 'idle';
      if (e.rageT > 0) e.ang = Math.atan2(dy, dx); if (e.rageT > 0 && (e.aboieT = (e.aboieT || 0) - dt) <= 0) { e.aboieT = 1; bruit(state, e.x, e.y, 15); state.events.push({ type: 'aboie', x: e.x, y: e.y }); }
      if (!p.toit && d < 30 && !e.mordT) { e.mordT = .8; hurtPlayer(state, 11, p); } if (e.mordT > .5) e.anim = 'attack';
    },
  },
  tondeuse: {
    repete: true, refus: (state, e) => (e.roule ? 'Elle est lancée' : e.plein <= 0 ? 'Le réservoir est vide' : ''),
    utiliser(state, e) { const a = Math.round(state.player.angle / (Math.PI / 4)) * Math.PI / 4; e.ang = a; e.plein--; lancer(e, Math.cos(a), Math.sin(a), 118, { t: 14, r: 19, degats: 400, recul: 120, cause: 'blade', bruit: 45, heros: 35, surCoup(s, q, o) { if (o.type === 'brute') { q.roule = null; q.plein = 0; } } }); e.roule.touches.add(state.player); },
    maj(state, e, dt) { if (!e.roule) return; const p = state.player; if (Math.hypot(p.x - e.x, p.y - e.y) > 60) e.roule.touches.delete(p); rouler(state, e, dt); const c = state.conteneurs.find(q => q.el === e.id && q.sorte === 'element'); c.x = e.x; c.y = e.y; },
  },
  cabane: {},
  alarmeMaison: {
    utiliser(state, e) { e.coupe = true; dire(state, 'L’alarme de la maison est coupée'); },
    entendre(state, e, ev) { if (e.coupe || e.sonne) return; if ((ev.type === 'bris' && ['vitre', 'porte', 'mur'].includes(ev.quoi) || ev.type === 'fouilleFin' && ev.sorte === 'porte') && chez(state.map.interieurs[e.b], ev)) { e.sonne = true; sonner(state, e.sirene[0], e.sirene[1], -1, { t: 25, metres: 58, cri: 'ALARME !', el: e.id }); } },
    maj(state, e) { if (e.sonne && e.coupe) for (const a of state.rogue.alarmes) if (a.el === e.id) a.t = 0; },
  },
  cache: { utiliser(state, e, c) { e.ouvert = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: c.butin.map(o => donner(state, o)) }); } },
  trampoline: { repete: true, utiliser(state) { if (!bond(state)) dire(state, 'Rien à franchir de ce côté : visez une haie ou une clôture'); } },
};

