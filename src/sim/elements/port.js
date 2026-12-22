// Le port : la grue, le conteneur qui grouille, les fusées de détresse, la corne de brume, les bobines de câble, les filets, la barque, les projecteurs
// du quai, le chariot élévateur, le bac à glace, la flaque et le câble électrique, la passerelle du ferry.
import { T, DUR, MOBILIER, boucher, dire, flaque, lancer, refaireChamp, rouler, zone } from './outils.js';
import { MARITIME } from '../chantier.js';
import { bruit, donner, sonner } from '../rogue.js';
import { creerEnnemi, hurtPlayer, killEnemy } from '../game.js';
import { alerter } from '../furtif.js';

const QUAI = 24, REMPART = 32, GROUILLE = 8, TENUE_S = 22;   // rangées (sim/port.js) ; zombies d'un conteneur ; s que tient la passerelle levée
export function semer(o) {
  const { map, unDe, melange } = o, P = map.plan, tourne = ([c, r]) => (P.retourne ? [r, c] : [c, r]), pt = (c, r) => tourne([c, r]).map(v => v * T), cel = (c, r) => { const [a, b] = tourne([c, r]); return b * o.cols + a; }, dir = v => tourne(v), lire = (c, r) => o.lire(...tourne([c, r])), libre = (c, r) => o.libre(lire(c, r)) && !o.pris.has(cel(c, r));
  const F = P.ferry, rampe = pt(F.rampe + 1.5, QUAI + 1), quai = (() => { const [a, b] = tourne([4, QUAI + 1]), [c, d] = tourne([92, REMPART]); return [a, b, c, d]; })(), parc = (() => { const [a, b] = tourne([4, REMPART + 3]), [c, d] = tourne([92, 63]); return [a, b, c, d]; })(), pose = (sorte, q, plus, g) => { o.prendre(q.x, q.y, 1); const e = o.element(sorte, q.x, q.y, plus); if (g) o.geste(e, q.x, q.y, g); return e; };
  for (const p of map.passages) o.prendre(p.x, p.y, 1.6); for (let r = QUAI - 2; r < QUAI + 3; r++) for (let c = F.rampe - 1; c < F.rampe + 4; c++) o.pris.add(cel(c, r));
  // ---------- le chariot élévateur : son conteneur bouche un passage ----------
  { const l5 = melange(map.passages); for (const [p, S] of [...l5.map(p => [p, 1]), ...l5.map(p => [p, -1])]) { const R = k => (S > 0 ? REMPART - k : REMPART + 2 + k); const c0 = Math.round((P.retourne ? p.y : p.x) / T - p.l / 2), l = Array.from({ length: p.l }, (_, i) => c0 + i); const ok = i => [1, 2, 3].every(k => o.libre(lire(c0 + i, R(k)))); if (![...l.keys()].every(ok) || !(ok(-1) || ok(p.l)) || !o.libre(lire(c0 + Math.floor(p.l / 2), R(4))) || l.some(c => [2, 3].some(k => { const [x, y] = pt(c + .5, R(k) + .5); return map.conteneurs.some(q => Math.hypot(q.x - x, q.y - y) < 40) || map.barrels.some(q => Math.hypot(q[0] - x, q[1] - y) < 40); }))) continue;
      const m = c0 + Math.floor(p.l / 2); for (const c of l) o.plein({ ...rect(tourne([c, R(2)])), l: 1, p: 1 }); o.plein({ ...rect(tourne([m, R(3)])), l: 1, p: 1 }); const [x, y] = pt(m + .5, R(3) + .5), [bx, by] = pt(c0 + p.l / 2, R(2) + .5), [gx, gy] = pt(m + .5, R(3) + .5 - 1.25 * S), e = o.element('elevateurPort', x, y, { boite: [bx, by], l: p.l, enX: !P.retourne, sens: dir([0, S]), avant: [...l.map(c => cel(c, R(2))), cel(m, R(3))], apres: l.map(c => cel(c, REMPART + 1)), derriere: cel(m, REMPART + 1 - S), teinte: '#c98a2b' }); o.prendre(x, y, 1); o.geste(e, gx, gy, { nom: 'le chariot élévateur · il bouche ce passage', verbe: 'Démarrer', bref: 'DÉMARRER', duree: 1.2, bruit: 6, portee: 60 }); break; } }
  // ---------- la grue : sa charge pend au-dessus de l'eau, revient sur le quai et tombe ----------
  { if (!P.grues.some(g => g.charge) && P.grues[0]) P.grues[0].charge = true;
    P.grues.forEach((g, i) => { if (!g.charge) return; const cases = [1, 2, 3].map(k => cel(g.c + k, g.r + 2)), [x, y] = pt(g.c + 2.5, g.r + 2.5), [gx, gy] = pt(g.c + 5.5, g.r + 3.6), e = o.element('grue', x, y, { cases, de: pt(g.c + 2.5, g.r - 1.8), teinte: g.teinte, enX: !P.retourne, rang: i }); g.mobile = true; for (const k of cases) o.pris.add(k); o.geste(e, gx, gy, { nom: 'la commande de la grue', verbe: 'Lâcher avec', bref: 'LÂCHER', duree: .8, bruit: 4, portee: 60 }); }); }
  // ---------- le conteneur qui grouille ----------
  { const ouverts = new Set(P.ouverts.map(q => q.join())), l = melange(P.piles.filter(p => p.p === 1 && p.l >= 3 && p.r > REMPART + 3 && libre(p.c + p.l, p.r) && !ouverts.has([p.c + p.l, p.r].join()))), p = l.find(q => Math.hypot(pt(q.c + q.l, q.r)[0] - map.start[0], pt(q.c + q.l, q.r)[1] - map.start[1]) > 12 * T) || l[0] || P.piles.find(q => q.p === 1 && libre(q.c + q.l, q.r)); if (p) { const [x, y] = pt(p.c + p.l + .5, p.r + .5); pose('grouille', { x, y }, { sens: dir([1, 0]), pile: P.piles.indexOf(p) }, { nom: 'le conteneur · ça gratte, il s’ouvrira dans 5 s', verbe: 'Déverrouiller', bref: 'OUVRIR', duree: 1, bruit: 5 }); } }
  // ---------- ce qui se prend : fusées, filets ----------
  { const q = o.trouver(1, 1, { sols: DUR, au: quai, pres: rampe, min: 3 }); if (q) pose('fusees', q, {}, { nom: 'les fusées de détresse', verbe: 'Prendre', bref: 'PRENDRE' }); }
  { const q = o.trouver(1, 1, { sols: DUR, au: quai }) || o.trouver(1, 1, { sols: DUR }); if (q) pose('filets', q, {}, { nom: 'les filets de pêche', verbe: 'Prendre', bref: 'PRENDRE', duree: .6 }); }
  // ---------- la corne de brume, loin du ferry ----------
  { const q = o.trouver(1, 1, { sols: DUR, au: quai, pres: pt(F.c > 46 ? 8 : 88, QUAI + 3), max: 18 }) || o.trouver(1, 1, { sols: DUR, au: quai }); if (q) { o.plein(q); const e = o.element('corne', q.x, q.y), v = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([a, b]) => o.libre(o.lire(q.c + a, q.r + b))); o.prendre(q.x, q.y, 1); o.geste(e, q.x + v[0] * 36, q.y + v[1] * 36, { nom: 'la corne de brume', verbe: 'Sonner', bref: 'SONNER', duree: 1, bruit: 1 }); } }
  // ---------- les bobines ----------
  for (let i = 0; i < 5; i++) { const q = o.trouver(1, 1, { sols: DUR, au: i < 2 ? quai : parc }); if (q) pose('bobine', q, { ang: unDe([0, 1.5708]) }, { nom: 'la bobine de câble', verbe: 'Pousser', bref: 'POUSSER', bruit: 5, portee: 54 }); }
  // ---------- la barque : du bout du quai jusqu'au pont du ferry ----------
  { let mieux = null; for (let c = 5; c < 91; c++) { if ((c > F.c - 5 && c < F.c + F.l + 5) || !libre(c, QUAI) || !libre(c, QUAI + 1) || P.grues.some(g => c >= g.c - 1 && c <= g.c + g.l) || (P.chenil && Math.abs(c - P.chenil.c) < 3)) continue; const d = Math.abs(c - F.c - F.l / 2); if (!mieux || d > mieux[0]) mieux = [d, c]; }
    if (mieux) { const c = mieux[1], [x, y] = pt(c + .5, QUAI + .5), arrivee = [[F.l - 3, 3], [F.l - 4, 3], [F.l - 6, 3], [F.cabine + 2, 3]].map(([a, b]) => [F.c + a, F.r + b]).find(([a, b]) => o.libre(lire(a, b))) || [F.rampe + 1, F.r + 3]; o.prendre(x, y, 1); const e = o.element('barque', ...pt(c + .5, QUAI - .7), { trajet: [pt(c + .5, QUAI - .7), pt(c + .5, F.r - 1.6), pt(arrivee[0] + .5, F.r - 1.6), pt(arrivee[0] + .5, arrivee[1] + .5)], ang: Math.atan2(...dir([1, 0]).reverse()) }); o.geste(e, x, y, { nom: 'jusqu’au ferry, dans la barque', verbe: 'Ramer', bref: 'BARQUE', duree: .8, bruit: 2 }); } }
  // ---------- les projecteurs du quai ----------
  for (const i of [0, 1]) { const q = o.trouver(1, 1, { sols: DUR, au: quai, pres: pt(F.rampe + (i ? 12 : -9), QUAI + 4), max: 14 }); if (!q) continue; o.plein(q); const s = dir([0, 1]), v = [s, [s[1], s[0]], [-s[1], -s[0]]].find(([a, b]) => o.libre(o.lire(q.c + a, q.r + b))) || s; o.prendre(q.x, q.y, 1); const e = o.element('projoQuai', q.x, q.y, { sens: s, cible: [q.x + s[0] * 150, q.y + s[1] * 150] }); o.geste(e, q.x + v[0] * 36, q.y + v[1] * 36, { nom: 'le projecteur du quai', verbe: 'Allumer', bref: 'ALLUMER', duree: .6, bruit: 2 }); }
  // ---------- le bac à glace ----------
  { const q = o.trouver(1, 1, { sols: DUR, au: parc, pres: pt(46, 62), max: 46 }); if (q) { o.plein(q); o.prendre(q.x, q.y, 2); const e = o.element('glace', q.x, q.y), v = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([a, b]) => o.libre(o.lire(q.c + a, q.r + b))); o.geste(e, q.x + v[0] * 36, q.y + v[1] * 36, { nom: 'le bac à glace', verbe: 'Renverser', bref: 'RENVERSER', duree: 1, bruit: 6 }); } }
  // ---------- la flaque et le câble : devant un passage ----------
  { for (const p of melange(map.passages)) { const c = (P.retourne ? p.y : p.x) / T, [x, y] = pt(c, REMPART + 4.4), q = o.trouver(1, 1, { sols: DUR, pres: [x, y], min: 2.6, max: 9 }); if (!q) continue; o.plein(q); const e = o.element('cable', q.x, q.y, { flaque: [x, y], r: 78 }), v = [[0, 1], [1, 0], [-1, 0], [0, -1]].filter(([a, b]) => o.libre(o.lire(q.c + a, q.r + b))).sort((a, b) => Math.hypot(q.x + b[0] * 36 - x, q.y + b[1] * 36 - y) - Math.hypot(q.x + a[0] * 36 - x, q.y + a[1] * 36 - y))[0]; o.prendre(q.x, q.y, 1); o.geste(e, q.x + v[0] * 36, q.y + v[1] * 36, { nom: 'le courant dans la flaque', verbe: 'Envoyer', bref: 'COURANT', duree: .5, bruit: 3 }); break; } }
  // ---------- la passerelle du ferry ----------
  { const l = [0, 1, 2].map(i => cel(F.rampe + i, QUAI - 1)), [x, y] = pt(F.rampe + 1.5, QUAI - .5), a = [[4, 5], [-1, 5], [4, 4], [-1, 4]].map(([i, j]) => [F.rampe + i, F.r + j]).find(([c, r]) => o.libre(lire(c, r))) || [F.rampe + 1, F.r + 4], [gx, gy] = pt(a[0] + .5, a[1] + .5), e = o.element('passerelleFerry', x, y, { cases: l, enX: !P.retourne, sens: dir([0, -1]) }); o.geste(e, gx, gy, { nom: 'la manivelle de la passerelle', verbe: 'Tourner', bref: 'LEVER', duree: 5, bruit: 6 }); }
}
const rect = ([c, r]) => ({ c, r }), suivre = (state, e) => { for (const c of state.conteneurs) if (c.sorte === 'element' && c.el === e.id) { c.x = e.x; c.y = e.y; } }, choc = (state, x, y) => state.events.push({ type: 'choc', x, y });

export const defs = {
  grue: {
    utiliser(state, e) { e.t = 0; e.hx = e.de[0]; e.hy = e.de[1]; e.h = 1; sonner(state, e.x, e.y, -1, { t: 3, metres: 26, pas: 1, moteur: true }); dire(state, 'La charge revient au-dessus du quai…'); },
    maj(state, e, dt) {
      if (e.t === undefined || e.pose) return; e.t += dt; const k = Math.min(1, e.t / 2.4), q = k * k * (3 - 2 * k); e.hx = e.de[0] + (e.x - e.de[0]) * q; e.hy = e.de[1] + (e.y - e.de[1]) * q; if (e.t < 2.8) return; e.h = Math.max(0, 1 - ((e.t - 2.8) / .45) ** 2); if (e.h > 0) return;
      e.pose = true; const L = e.enX ? 80 : 30, W = e.enX ? 30 : 80, dessous = o => Math.abs(o.x - e.x) < L + (o.r || 14) && Math.abs(o.y - e.y) < W + (o.r || 14), p = state.player; for (const o of state.enemies.slice()) if (!o.dead && !o.toit && dessous(o)) killEnemy(state, o, 'heavy');
      if (dessous(p)) { hurtPlayer(state, 80, p); if (e.enX) p.y = e.y + (p.y >= e.y ? 1 : -1) * (24 + p.r + 2); else p.x = e.x + (p.x >= e.x ? 1 : -1) * (24 + p.r + 2); } boucher(state, e.cases, MARITIME); refaireChamp(state); choc(state, e.x, e.y); state.events.push({ type: 'fracas', x: e.x, y: e.y }); bruit(state, e.x, e.y, 60);
    },
  },
  grouille: {
    utiliser(state, e) { e.t = 5; dire(state, 'La serrure cède… reculez'); },
    maj(state, e, dt) {
      if (e.ouvert) { e.battant = Math.min(1, (e.battant || 0) + dt * 3); if (e.reste > 0 && (e.pasT -= dt) <= 0) { e.pasT = .32; e.reste--; const z = creerEnnemi(state, state.rng() < .3 ? 'runner' : 'zombie', e.x + (state.rng() - .5) * 14, e.y + (state.rng() - .5) * 14); z.etat = 'calme'; alerter(state, z, false); } return; }
      if (!(e.t > 0) || (e.t -= dt) > 0) return; e.ouvert = true; e.reste = GROUILLE; e.pasT = 0; bruit(state, e.x, e.y, 30); choc(state, e.x, e.y); const s = state.rogue.siege; if (s && s.etat === 'calme') { s.moins = (s.moins || 0) + GROUILLE; dire(state, 'Autant de moins pour le premier assaut'); }
    },
  },
  fusees: { utiliser(state, e, c) { e.pris = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, { k: 'special', id: 'fusee', n: 2 })] }); } },
  filets: { utiliser(state, e, c) { e.pris = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, { k: 'special', id: 'filet', n: 2 })] }); } },
  corne: { repete: true, refus: (state, e) => (e.t > 0 ? 'La pression remonte' : ''), utiliser(state, e) { e.t = 45; sonner(state, e.x, e.y, -1, { t: 8, metres: 130, pas: 2.6, cri: 'TUUUUUUT !' }); dire(state, 'Tout le port arrive ici : filez'); }, maj(state, e, dt) { if (e.t > 0) e.t -= dt; } },
  bobine: { repete: true, refus: (state, e) => (e.roule ? 'Elle roule' : ''), utiliser(state, e) { const p = state.player; e.ang = p.angle; lancer(e, Math.cos(p.angle), Math.sin(p.angle), 330, { freine: 62, r: 20, degats: 70, recul: 560, bruit: 26, heros: 0 }); }, maj(state, e, dt) { if (e.roule) { rouler(state, e, dt); suivre(state, e); } } },
  barque: {
    utiliser(state, e) { const p = state.player; e.leg = 0; p.accroupi = false; this.suite(state, e, [p.x, p.y]); },
    suite(state, e, de) { const p = state.player, l = e.trajet, i = e.leg, a = i ? l[i - 1] : de, b = l[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), rame = i > 0 && i < l.length - 1; p.saut = { x0: a[0], y0: a[1], x1: b[0], y1: b[1], t: 0, duree: Math.max(.35, d / (rame ? 270 : 170)), haut: rame ? 0 : 26, pont: rame ? .01 : 0 }; p.angle = Math.atan2(b[1] - a[1], b[0] - a[0]); e.rame = rame; },
    maj(state, e) { if (e.leg === undefined || e.fini) return; const p = state.player; if (p.saut) { if (e.rame) { e.x = p.x; e.y = p.y; e.ang = p.angle; } return; } if (++e.leg < e.trajet.length) this.suite(state, e, e.trajet[e.leg - 1]); else { e.fini = true; dire(state, 'À bord, par derrière'); } },
  },
  projoQuai: { utiliser(state, e) { e.allume = true; zone(state, 'lumiere', e.cible[0], e.cible[1], 150, 1e9); zone(state, 'lumiere', e.x + e.sens[0] * 60, e.y + e.sens[1] * 60, 80, 1e9); dire(state, 'Éblouis, ils avancent moins vite dans la lumière'); } },
  elevateurPort: {
    repete: true, refus: (state, e) => { if (e.marche !== undefined) return 'Il est en place'; const { map } = state, l = e.apres; if (l.some(k => !DUR.includes(map.grid[k]))) return 'Quelque chose bouche déjà ce passage'; const avant = l.map(k => map.grid[k]), bon = boucher(state, l, MARITIME); l.forEach((k, i) => { map.grid[k] = avant[i]; }); return bon ? '' : 'Vous vous enfermeriez de ce côté'; },
    utiliser(state, e, c) { c.fouille = true; e.marche = 0; e.x0 = e.x; e.y0 = e.y; const { map } = state; for (const k of e.avant) map.grid[k] = map.dessous.get(k); refaireChamp(state); sonner(state, e.x, e.y, -1, { t: 4, metres: 34, pas: 1.5, moteur: true }); },
    maj(state, e, dt) {
      if (e.marche === undefined || e.marche >= 1) return; e.marche = Math.min(1, e.marche + dt / 2.6); const d = e.marche * 3 * T; e.x = e.x0 + e.sens[0] * d; e.y = e.y0 + e.sens[1] * d; const bx = e.boite[0] + e.sens[0] * d, by = e.boite[1] + e.sens[1] * d, demi = e.l * T / 2;
      for (const o of [state.player, ...state.enemies.slice()]) { if (Math.abs(o.x - bx) < (e.enX ? demi : 24) + o.r && Math.abs(o.y - by) < (e.enX ? 24 : demi) + o.r) { o.x += e.sens[0] * 110 * dt; o.y += e.sens[1] * 110 * dt; } }
      if (e.marche < 1) return; const { map, player: p } = state, sur = o => e.apres.includes(Math.floor(o.y / T) * map.cols + Math.floor(o.x / T)); for (const o of [p, ...state.enemies.slice()]) if (sur(o)) { if (o.type) killEnemy(state, o, 'heavy'); else { o.x += e.sens[0] * T * 1.2; o.y += e.sens[1] * T * 1.2; } } for (const k of [...e.apres, e.derriere]) map.grid[k] = MARITIME; e.pose = true; refaireChamp(state); choc(state, bx, by); bruit(state, bx, by, 30);
    },
  },
  glace: { utiliser(state, e, c) { e.verse = true; const a = Math.atan2(c.y - e.y, c.x - e.x); for (let i = 0; i < 5; i++) { const d = 50 + i * 34, b = a + Math.sin(i * 2.1) * .5; flaque(state, e.x + Math.cos(b) * d, e.y + Math.sin(b) * d, 34, 'glace'); } dire(state, 'Ça glisse : eux tombent, vous dérapez'); } },
  cable: { repete: true, refus: (state, e) => (e.t > 0 ? 'Le disjoncteur refroidit' : ''), utiliser(state, e) { e.t = 34; zone(state, 'courant', e.flaque[0], e.flaque[1], e.r, 12); bruit(state, e.flaque[0], e.flaque[1], 14); }, maj(state, e, dt) { if (e.t > 0) e.t -= dt; } },
  passerelleFerry: {
    repete: true, refus: (state, e) => (e.t > 0 ? 'Elle est levée' : e.repos > 0 ? 'La manivelle est coincée, attendez' : ''),
    utiliser(state, e) { const { map } = state; e.dessous = e.dessous || e.cases.map(k => map.grid[k]); if (state.enemies.concat(state.player).some(o => e.cases.includes(Math.floor(o.y / T) * map.cols + Math.floor(o.x / T)))) { dire(state, 'Il y a du monde sur la passerelle'); return; } for (const k of e.cases) map.grid[k] = MOBILIER; refaireChamp(state); e.t = TENUE_S; dire(state, 'La passerelle est levée. Le frein ne tiendra pas longtemps'); },
    maj(state, e, dt) { e.leve = Math.max(0, Math.min(1, (e.leve || 0) + (e.t > 0 ? dt : -dt * 3))); if (e.repos > 0) e.repos -= dt; if (!(e.t > 0) || (e.t -= dt) > 0) return; e.cases.forEach((k, i) => { state.map.grid[k] = e.dessous[i]; }); refaireChamp(state); e.repos = 12; choc(state, e.x, e.y); bruit(state, e.x, e.y, 20); },
  },
};
