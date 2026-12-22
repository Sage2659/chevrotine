// Strip mall : le micro de l'accueil, l'essence qui coule, le chariot bélier, les rayonnages qui basculent, la chambre froide, le portique antivol,
// les machines du lavomatique, le juke-box, le chariot élévateur, l'échelle de toit et sa verrière, les mannequins, le stand de tir.
import { T, METRE, CARRELAGE, DIR, DUR, MOBILIER, dire, flaque, pousserBelier, prendreBelier, refaireChamp, rouler, touche, zone } from './outils.js';
import { CLOISON, RIDEAU } from '../chantier.js';
import { bruit, donner, sonner } from '../rogue.js';
import { explode, hurtEnemy, hurtPlayer, killEnemy } from '../game.js';
import { isSolid } from '../arena.js';
import { tirer } from '../inventaire.js';

const Z_BOUTIQUE = 103;                              // dessus d'une terrasse (render/interieurs.js : H + 3)
export function semer(o) {
  const { map, rng, unDe, alea, melange } = o, P = map.plan, tourne = ([c, r]) => (P.retourne ? [r, c] : [c, r]), M = map.magasin, inside = { sols: [CARRELAGE], au: [M[0] + 1, M[1] + 1, M[2] - 1, M[3] - 1] };
  const lieu = s => map.interieurs.find(b => b.lieu === s), [pc, pr] = tourne([P.magasin.porte + P.magasin.porteL / 2, P.magasin.r + P.magasin.p - 1]), entree = [(pc + .5) * T, (pr + .5) * T];
  // ---------- le micro ----------
  { const q = o.trouver(1, 1, { ...inside, pres: entree, min: 2.5, max: 9 }); if (q) { o.plein(q); const z = melange(P.rayons).slice(0, 12).map(k => tourne([k.c + .5, k.r + .5])).map(([c, r]) => [c * T, r * T]), e = o.element('micro', q.x, q.y, { postes: z }); o.geste(e, q.x, q.y, { nom: 'le micro de l’accueil', verbe: 'Parler dans', bref: 'MICRO', duree: .8, bruit: 1, portee: 60 }); } }
  // ---------- les pompes et la citerne ----------
  const pente = [[1, 0], [0, 1], [-1, 0], [0, -1], [.7, .7], [-.7, .7]][alea(0, 5)];
  for (const q of P.pompes) { const [c, r] = tourne(q); o.element('pompe', (c + .5) * T, (r + .5) * T, { pente, reste: 9, rayon: 30 }); }
  for (const d of o.decors.filter(d => d.sorte === 'citerne')) o.element('pompe', d.x, d.y, { pente, reste: 18, rayon: 62, citerne: true });
  // ---------- les chariots ----------
  for (const [pres, min, max] of [[entree, 4, 16], [[map.cols / 2 * T, map.rows / 2 * T], 0, 60]]) { const q = o.trouver(1, 1, { sols: DUR, pres, min, max }); if (q) { const e = o.element('chariots', q.x, q.y, { ang: rng() * 6.28 }); o.prendre(q.x, q.y, 1); o.geste(e, q.x, q.y, { nom: 'les chariots', verbe: 'Pousser', bref: 'POUSSER', bruit: 5 }); } }
  // ---------- les rayonnages : les files de plus de trois cases ----------
  { const files = [], vus = new Set(), par = new Map(P.rayons.map(k => [k.c + ',' + k.r, k])); for (const k of P.rayons) { if (vus.has(k)) continue; const l = [k]; vus.add(k); for (let n; (n = par.get((k.long ? k.c : k.c + l.length) + ',' + (k.long ? k.r + l.length : k.r))) && n.long === k.long && !vus.has(n);) { l.push(n); vus.add(n); } if (l.length >= 3) files.push({ long: P.retourne ? !k.long : k.long, cases: l.map(n => tourne([n.c, n.r])), tombe: 0 }); }
    if (files.length) { const e = o.element('rayonnages', (M[0] + M[2]) / 2 * T, (M[1] + M[3]) / 2 * T, { files }); files.forEach((f, i) => { const [c, r] = f.cases[f.cases.length - 1], [a, b] = f.cases[0]; for (const [x, y] of f.long ? [[c, r + 1], [a, b - 1]] : [[c + 1, r], [a - 1, b]]) if (o.lire(x, y) === CARRELAGE && !o.pris.has(y * map.cols + x)) { o.geste(e, (x + .5) * T, (y + .5) * T, { nom: 'le rayonnage, devant vous', verbe: 'Renverser', bref: 'RENVERSER', duree: .5, bruit: 4, act: String(i), discret: true }); break; } }); } }
  // ---------- la chambre froide ----------
  { const q = o.trouver(5, 3, { sols: DUR, pres: entree, min: 7, max: 45 }); if (q) {
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) o.plein({ c: q.c + i, r: q.r + j, l: 1, p: 1 }, j === 1 && i > 0 ? CARRELAGE : CLOISON);
    const e = o.element('chambreFroide', q.x, q.y, { rect: [q.c, q.r, q.c + 5, q.r + 3], k: (q.r + 1) * map.cols + q.c + 4 }), x = (q.c + 5.45) * T;
    o.geste(e, x, (q.r + 2.2) * T, { nom: 'la porte de la chambre froide', verbe: 'Manœuvrer', bref: 'PORTE', duree: .4, bruit: 5, act: 'porte' }); o.geste(e, x, (q.r + .6) * T, { nom: 'l’alarme de la chambre froide', verbe: 'Déclencher', bref: 'APPÂT', bruit: 2, act: 'appat' });
    o.conteneur('caisse', (q.c + 1.4) * T, (q.r + 1.5) * T, { nom: 'les vivres gelés', butin: [{ k: 'nourriture', n: 3 }, { k: 'dollars', n: alea(10, 30) }] }); } }
  // ---------- le portique ----------
  { const e = o.element('portique', entree[0], entree[1], { long: P.retourne ? 'r' : 'c', l: P.magasin.porteL }), [a, b] = tourne([P.magasin.porte + P.magasin.porteL + .4, P.magasin.r + P.magasin.p - 2.1]); o.geste(e, a * T, b * T, { nom: 'le portique antivol', verbe: 'Débrancher', bref: 'COUPER', duree: 1.4, bruit: 1 }); }
  // ---------- les machines, le juke-box ----------
  { const b = lieu('laverie'), q = b && o.dedans(b); if (q) { const e = o.element('machines', q.x, q.y); o.geste(e, q.x, q.y, { nom: 'les machines à laver', verbe: 'Lancer', bref: 'LANCER', duree: .6, bruit: 4, dedans: true }); } }
  { const b = lieu('diner') || lieu('quincaillerie') || lieu('drugstore') || lieu('laverie'), q = b && o.dedans(b); if (q) { const e = o.element('jukebox', q.x, q.y); o.geste(e, q.x, q.y, { nom: 'le juke-box', verbe: 'Mettre une pièce dans', bref: 'MUSIQUE', duree: .4, bruit: 2, dedans: true }); } }
  // ---------- le chariot élévateur, et ce que cachent les palettes ----------
  { const h = rng() < .5, q = o.trouver(h ? 5 : 1, h ? 1 : 5, { sols: DUR }) || o.trouver(h ? 1 : 5, h ? 5 : 1, { sols: DUR }); if (q) {
    const enX = q.l > 1, at = i => [q.c + (enX ? i : 0), q.r + (enX ? 0 : i)], u = i => at(i).map(v => (v + .5) * T); o.plein({ c: at(0)[0], r: at(0)[1], l: 1, p: 1 }); o.plein({ c: at(1)[0], r: at(1)[1], l: 1, p: 1 }); for (const i of [2, 3, 4]) o.prendre(...u(i), .5);
    const e = o.element('elevateur', ...u(0), { enX, palettes: u(1), cases: [0, 1, 2, 3].map(i => at(i)[1] * map.cols + at(i)[0]) }); o.geste(e, ...u(0), { nom: 'le chariot élévateur', verbe: 'Démarrer', bref: 'DÉMARRER', duree: 1.2, bruit: 6, portee: 60, act: 'rouler' });
    e.cache = o.conteneur('caisseArmes', ...u(1), { arme: tirer(rng, o.quartier + 2), discret: true, nom: 'la caisse sous les palettes' }).id; } }
  // ---------- l'échelle de toit : toutes les boutiques qui se touchent, jusqu'à une verrière ----------
  { const arm = lieu('armurerie'), l = map.interieurs.slice(), chaine = [arm]; if (arm) { for (let n = 0; n < l.length; n++) { const b = l.find(q => !chaine.includes(q) && chaine.some(a => (a.rect[2] === q.rect[0] || q.rect[2] === a.rect[0]) && a.rect[1] === q.rect[1] || (a.rect[3] === q.rect[1] || q.rect[3] === a.rect[1]) && a.rect[0] === q.rect[0])); if (b) chaine.push(b); }
    let bout, m; for (const large of [false, true]) for (const b of chaine.slice().reverse()) if (!m) { bout = b; m = o.contreMur(b, { cotes: P.retourne ? 'WNS' : 'NEW', large }) || o.contreMur(b, { large }); }
    const v = o.dedans(arm); if (m && v) {
      const D = map.toitDe = new Uint8Array(map.cols * map.rows); for (const b of chaine) { const [a, c, d, e] = b.rect; for (let r = c; r < e; r++) for (let q = a; q < d; q++) D[r * map.cols + q] = 1; for (const [q, r] of [[a, c], [a + 1, c], [a, c + 1], [a + 1, c + 1]]) D[r * map.cols + q] = 129; }   // la climatisation, dans le coin
      const [dx, dy] = DIR[m.k]; let haut = [(m.c + .5 - dx * .3) * T, (m.r + .5 - dy * .3) * T]; for (let i = 0; i < 4 && D[Math.floor(haut[1] / T) * map.cols + Math.floor(haut[0] / T)] !== 1; i++) haut = [haut[0] + Math.abs(dy) * T, haut[1] + Math.abs(dx) * T];
      map.perche = true; map.toits = [{ id: 1, z: Z_BOUTIQUE, rect: bout.rect, rects: chaine.map(b => b.rect), blocs: [], echelles: [{ pied: [m.x, m.y], haut }] }];
      o.conteneur('echelle', m.x, m.y, { nom: 'l’échelle de toit', vers: haut.slice(), versToit: 1, toit: 0 }); o.conteneur('echelle', haut[0], haut[1], { nom: 'l’échelle de toit', vers: [m.x, m.y], versToit: 0, toit: 1, z: Z_BOUTIQUE });
      o.element('toitBoutiques', m.x, m.y, { cote: m.k, z: Z_BOUTIQUE, verriere: [v.x, v.y] }); o.conteneur('echelle', v.x, v.y, { nom: 'la verrière', verbe: 'Sauter par', bref: 'SAUTER', vers: [v.x, v.y], versToit: 0, toit: 1, z: Z_BOUTIQUE, bruit: 14, duree: .3 }); } } }
  // ---------- les mannequins, et trois qui n'en sont pas ----------
  for (let i = 0; i < 12; i++) { const q = o.trouver(1, 1, { ...inside, marge: 0 }); if (!q) break; o.prendre(q.x, q.y, 1); if (i < 9) o.element('mannequin', q.x, q.y, { ang: rng() * 6.28 }); else o.zombie(q.x, q.y, 'zombie', { fige: true }); }
  // ---------- le stand de tir ----------
  { const arm = lieu('armurerie'), pres = arm ? o.milieu(arm) : entree, q = o.trouver(8, 1, { sols: DUR, pres, max: 40 }) || o.trouver(1, 8, { sols: DUR, pres, max: 40 }); if (q) {
    const enX = q.l > 1, u = (i, k = 0) => [(q.c + .5 + (enX ? i : 0)) * T + (enX ? 0 : k), (q.r + .5 + (enX ? 0 : i)) * T + (enX ? k : 0)]; for (let i = 0; i < 8; i++) o.prendre(...u(i), .5);
    const e = o.element('stand', ...u(0), { enX, cibles: [u(5, -17), u(6, 0), u(7, 17)].map(([x, y]) => ({ x, y, bas: 0 })) }); o.geste(e, ...u(0), { nom: 'une série au stand de tir', verbe: 'Tirer', bref: 'STAND', duree: .3, bruit: 1 }); } }
}
const enBas = (state, x, y) => state.events.push({ type: 'choc', x, y });

// Une file de rayons tombe d'un côté (sx, sy) : elle écrase l'allée d'à côté, et pousse la suivante.
function renverser(state, e, i, sx, sy) {
  const f = e.files[i], { map, casse: C } = state; if (!f || f.sens) return; f.sens = [sx, sy]; f.t = 0;
  for (const [c, r] of f.cases) { const k = r * map.cols + c; map.grid[k] = CARRELAGE; C.seuils.add(k); C.seuils.add((r + sy) * map.cols + c + sx); }
  for (const g of state.conteneurs) if (g.sorte === 'element' && g.el === e.id && g.act === String(i)) g.fouille = true;
  f.suivante = e.files.findIndex(q => !q.sens && q.long === f.long && (f.long ? (q.cases[0][0] - f.cases[0][0]) * sx : (q.cases[0][1] - f.cases[0][1]) * sy) === 3 && q.cases.some(([a, b]) => f.cases.some(([c, d]) => (f.long ? b === d : a === c)))); refaireChamp(state);
}
export const defs = {
  micro: { repete: true, refus: (state, e) => (!state.rogue.courant ? 'Le micro est mort : il faut remettre le courant' : e.t > 0 ? 'L’annonce passe encore' : ''), maj(state, e, dt) { if (e.t > 0) e.t -= dt; },
    utiliser(state, e) { const p = state.player, l = e.postes.slice().sort((a, b) => Math.hypot(b[0] - p.x, b[1] - p.y) - Math.hypot(a[0] - p.x, a[1] - p.y))[0]; e.t = 18; if (l) sonner(state, l[0], l[1], -1, { t: 16, metres: 46, pas: 2, cri: '« Promotion au rayon du fond ! »' }); } },
  pompe: {
    maj(state, e, dt) {
      if (e.fini) return; if (!e.perce && touche(state, e.x, e.y, e.rayon, dt, true)) { e.perce = true; e.n0 = 0; e.t = 0; state.events.push({ type: 'fuite', x: e.x, y: e.y }); dire(state, 'L’essence coule… une étincelle suffira'); return; }
      if (state.flammes.some(f => Math.hypot(f.x - e.x, f.y - e.y) < e.rayon + f.r + 6)) { if ((e.chaud = (e.chaud || 0) + dt) > .7) { e.fini = true; explode(state, e.x, e.y, e.citerne ? 230 : 150, e.citerne ? 320 : 190); } }
      if (e.perce && e.n0 < e.reste && (e.t -= dt) <= 0) { e.t = .42; const i = e.n0++, d = e.rayon + 12 + i * 24, s = Math.sin(i * 1.7) * 16, x = e.x + e.pente[0] * d - e.pente[1] * s, y = e.y + e.pente[1] * d + e.pente[0] * s, k = Math.floor(y / T) * state.map.cols + Math.floor(x / T); if (isSolid(state.map, k)) { e.n0 = e.reste; return; } flaque(state, x, y, 27 + (i % 3) * 5, 'essence'); }
    },
  },
  chariots: { repete: true, refus: (state, e) => (e.roule ? 'Ils roulent encore' : ''), utiliser(state, e) { prendreBelier(state, e); }, maj(state, e, dt) { pousserBelier(state, e, dt); rouler(state, e, dt); suivre(state, e); } },
  rayonnages: {
    repete: true, utiliser(state, e, c) { const i = +c.act, f = e.files[i], p = state.player; c.fouille = true; if (f.long) renverser(state, e, i, Math.cos(p.angle) >= 0 ? 1 : -1, 0); else renverser(state, e, i, 0, Math.sin(p.angle) >= 0 ? 1 : -1); bruit(state, c.x, c.y, 38); },
    maj(state, e, dt) {
      for (const f of e.files) {
        if (!f.sens || f.tombe >= 1) continue; f.t += dt; f.tombe = Math.min(1, (f.t / .55) ** 2); const [sx, sy] = f.sens;
        if (f.suivante >= 0 && f.tombe > .8) { renverser(state, e, f.suivante, sx, sy); f.suivante = -1; }
        if (f.tombe >= 1) for (const [c, r] of f.cases) {
          const x = (c + .5 + sx * .9) * T, y = (r + .5 + sy * .9) * T, dessous = q => Math.abs(q.x - x) < (sx ? 46 : 28) && Math.abs(q.y - y) < (sy ? 46 : 28); if ((c + r) % 2 === 0) enBas(state, x, y);
          for (const z of state.enemies.slice()) if (!z.dead && !z.toit && dessous(z)) hurtEnemy(state, z, z.type === 'brute' ? 160 : 260, sx * 60, sy * 60, 'heavy'); const p = state.player; if (!p.toit && dessous(p) && !(f.touche)) { f.touche = true; hurtPlayer(state, 30, p); }
        }
        if (f.tombe >= 1) bruit(state, (f.cases[0][0] + .5) * T, (f.cases[0][1] + .5) * T, 34, null, false);
      }
    },
  },
  chambreFroide: {
    repete: true, dedans: (e, q) => q.x > (e.rect[0] + 1) * T && q.x < (e.rect[2] - .2) * T && q.y > (e.rect[1] + 1) * T && q.y < (e.rect[3] - 1) * T,
    refus: (state, e, c) => (c.act === 'appat' && e.ferme ? 'Ouvrez d’abord la porte' : c.act === 'porte' && !e.ferme && [state.player, ...state.enemies].some(q => Math.floor(q.y / T) * state.map.cols + Math.floor(q.x / T) === e.k) ? 'Quelque chose bloque la porte' : ''),
    utiliser(state, e, c) {
      if (c.act === 'appat') { sonner(state, (e.rect[0] + 2) * T, (e.rect[1] + 1.5) * T, -1, { t: 14, metres: 34, pas: 1.8, cri: 'DRIIIING !' }); return; }
      e.ferme = !e.ferme; state.map.grid[e.k] = e.ferme ? RIDEAU : CARRELAGE; refaireChamp(state); enBas(state, c.x, c.y); if (e.ferme) for (const a of state.rogue.alarmes) if (Math.hypot(a.x - (e.rect[0] + 2) * T, a.y - (e.rect[1] + 1.5) * T) < 5) a.t = 0;
      if (e.ferme) { const n = state.enemies.filter(q => this.dedans(e, q)).length; if (n) dire(state, n > 1 ? `${n} d’entre eux sont enfermés dans le froid` : 'Il est enfermé dans le froid'); }
    },
    maj(state, e, dt) { e.battant = Math.max(0, Math.min(1, (e.battant || 0) + (e.ferme ? dt : -dt) * 4)); if (!e.ferme) return; for (const q of state.enemies.slice()) if (this.dedans(e, q)) { q.freine = .15; q.atkCd = 1; q.perduT = 0; if ((q.gel = (q.gel || 0) + dt) > 3.2) killEnemy(state, q, 'gel'); } },
  },
  portique: {
    utiliser(state, e) { e.coupe = true; dire(state, 'Le portique ne sonnera plus'); },
    entendre(state, e, ev) { if (ev.type === 'fouilleFin' && state.rogue.dedans && ['rayon', 'palette', 'jerrican', 'tiroir'].includes(ev.sorte)) e.charge = true; },
    maj(state, e, dt) { if (e.sonneT > 0) e.sonneT -= dt; const r = state.rogue, p = state.player; if (e.dedans && !r.dedans && e.charge && r.courant && !e.coupe && Math.hypot(p.x - e.x, p.y - e.y) < 4 * T) { e.charge = false; sonner(state, e.x, e.y, -1, { t: 14, metres: 44, cri: 'BIP BIP BIP !' }); e.sonneT = 14; } e.dedans = r.dedans; },
  },
  machines: { repete: true, refus: (state, e) => (e.t > 0 ? 'Elles tournent déjà' : ''), utiliser(state, e) { e.t = 60; zone(state, 'masque', e.x, e.y, 17 * METRE, 60); sonner(state, e.x, e.y, -1, { t: 60, metres: 7, pas: 8, moteur: true }); dire(state, 'Le vacarme des machines couvre vos pas pendant une minute'); }, maj(state, e, dt) { if (e.t > 0) e.t -= dt; } },
  jukebox: { repete: true, refus: (state, e) => (e.t > 0 ? 'Le morceau n’est pas fini' : ''), utiliser(state, e) { e.t = 48; sonner(state, e.x, e.y, -1, { t: 48, metres: 46, pas: 2.2, cri: '♪ ♫ ♪' }); }, maj(state, e, dt) { if (e.t > 0) e.t -= dt; } },
  elevateur: {
    debut(state, e) { state.conteneurs[e.cache].fouille = true; },
    utiliser(state, e) { e.marche = 0; const g = state.map.grid; g[e.cases[0]] = g[e.cases[1]] = state.map.dessous.get(e.cases[1]); g[e.cases[2]] = g[e.cases[3]] = MOBILIER; state.map.dessous.set(e.cases[2], g[e.cases[1]]); refaireChamp(state); sonner(state, e.x, e.y, -1, { t: 6, metres: 36, pas: 2, moteur: true }); bruit(state, e.x, e.y, 30); e.x0 = e.x; e.y0 = e.y; },
    maj(state, e, dt) { if (e.marche === undefined || e.marche >= 1) return; e.marche = Math.min(1, e.marche + dt / 2.2); const d = e.marche * 2 * T, [a, b] = e.enX ? [d, 0] : [0, d]; e.x = e.x0 + a; e.y = e.y0 + b; for (const q of [state.player, ...state.enemies.slice()]) for (const s of [0, T]) { const dx = q.x - e.x - (e.enX ? s : 0), dy = q.y - e.y - (e.enX ? 0 : s); if (Math.abs(dx) < 34 && Math.abs(dy) < 34 && !q.toit) { if (e.enX) q.y += (dy >= 0 ? 1 : -1) * 160 * dt; else q.x += (dx >= 0 ? 1 : -1) * 160 * dt; if (q.type && s && !q.broye) { q.broye = true; hurtEnemy(state, q, 70, 0, 0, 'melee'); } } } if (e.marche >= 1) { state.conteneurs[e.cache].fouille = false; enBas(state, e.x, e.y); } },
  },
  toitBoutiques: { entendre(state, e, ev) { if (!e.casse && ev.type === 'fouilleFin' && ev.sorte === 'echelle' && Math.hypot(ev.x - e.verriere[0], ev.y - e.verriere[1]) < 3) { e.casse = true; state.events.push({ type: 'bris', x: ev.x, y: ev.y, quoi: 'verriere', matiere: 'verre', metres: 12 }); } } },
  mannequin: {
    tomber(state, e, ang) { if (e.tombe) return; e.tombe = true; e.ang = ang; e.t = 0; enBas(state, e.x, e.y); bruit(state, e.x, e.y, 6); },
    maj(state, e, dt) { if (e.tombe) { e.t = Math.min(1, e.t + dt * 3); return; } const p = state.player; if (touche(state, e.x, e.y, 13, dt)) this.tomber(state, e, Math.atan2(e.y - p.y, e.x - p.x)); else if (Math.hypot(p.x - e.x, p.y - e.y) < 17 && p.moving && !p.accroupi) this.tomber(state, e, p.angle); },
    entendre(state, e, ev) { const d = Math.hypot(e.x - ev.x, e.y - ev.y); if (((ev.type === 'swing' || ev.type === 'coupPied') && d < 58 && Math.cos(Math.atan2(e.y - ev.y, e.x - ev.x) - ev.ang) > .5) || (ev.type === 'explosion' && d < ev.radius)) this.tomber(state, e, Math.atan2(e.y - ev.y, e.x - ev.x)); },
  },
  stand: {
    utiliser(state, e) { e.t = 16; for (const o of [{ k: 'balles', n: 14 }, { k: 'cartouches', n: 4 }]) state.events.push({ type: 'pickup', x: e.x, y: e.y, textes: [donner(state, o)] }); dire(state, 'Trois cibles, seize secondes'); },
    maj(state, e, dt) { for (const c of e.cibles) if (c.bas > 0 && c.bas < 1) c.bas = Math.min(1, c.bas + dt * 5); if (!(e.t > 0)) return; e.t -= dt; for (const c of e.cibles) if (!c.bas && touche(state, c.x, c.y, 15, dt)) { c.bas = .01; enBas(state, c.x, c.y); }
      if (e.cibles.every(c => c.bas)) { e.t = 0; const l = [{ k: 'cartouches', n: 8 }, { k: 'balles', n: 24 }, { k: 'grenade', n: 2 }, { k: 'dollars', n: 45 }]; state.events.push({ type: 'pickup', x: state.player.x, y: state.player.y, textes: ['Trois sur trois !', ...l.map(o => donner(state, o))] }); } else if (e.t <= 0) dire(state, 'Raté : le stand se referme'); },
  },
};
// Le geste suit l'objet qui a bougé.
function suivre(state, e) { for (const c of state.conteneurs) if (c.sorte === 'element' && c.el === e.id) { c.x = e.x; c.y = e.y; } }
