// Downtown : les bouteilles d'oxygène, l'ascenseur, la rame de métro, les tiroirs de la morgue, le brancard roulant, le défibrillateur, les portes
// magnétiques, la radio de l'hélicoptère, la douche de décontamination, les fumigènes, la salle des coffres, les haut-parleurs.
// Le courant de secours (disjoncteur de la morgue) ouvre les portes magnétiques et rend l'ascenseur : state.rogue.secours.
import { T, CARRELAGE, DUR, MOBILIER, dire, lancer, prendreBelier, pousserBelier, refaireChamp, rouler, touche } from './outils.js';
import { CLOISON, RIDEAU } from '../chantier.js';
import { bruit, donner, sonner } from '../rogue.js';
import { creerEnnemi, explode, hurtEnemy, hurtPlayer, killEnemy } from '../game.js';
import { alerter } from '../furtif.js';
import { franchir } from '../zones.js';
import { tirer } from '../inventaire.js';
import { isSolid } from '../arena.js';

export function semer(o) {
  const { map, rng, unDe, alea, melange } = o, P = map.plan, tourne = ([c, r]) => (P.retourne ? [r, c] : [c, r]), au = i => map.zones[i].rect, rect = ({ c, r, l, p }) => { const [a, b] = tourne([c, r]), [d, e] = tourne([c + l, r + p]); return [a, b, d, e]; };
  const H = rect(P.hopital), dans = (x, y, [a, b, c, d]) => x > a * T && x < c * T && y > b * T && y < d * T, mur = (c, r) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => o.lire(c + a, r + b) === CLOISON || o.lire(c + a, r + b) === 1), parvis = tourne([P.hopital.entree + 2, P.hopital.r + P.hopital.p + 4]).map(v => v * T);
  for (const q of P.portes) for (let i = 0; i < q[2]; i++) { const [c, r] = tourne([q[0] + i, q[1]]); o.prendre((c + .5) * T, (r + .5) * T, 1.2); }
  for (const [c, l] of [[P.hopital.entree, 4], [P.hopital.entreeU, 3]]) { const [a, b] = tourne([c + l / 2, P.hopital.r + P.hopital.p]); o.prendre(a * T, b * T, 3); }
  const coin = (zone, plus = {}) => o.trouver(1, 1, { sols: [CARRELAGE], au: zone, marge: 0, si: mur, ...plus });
  // ---------- les portes magnétiques : des culs-de-sac bien garnis, sans la glacière ni un escalier ----------
  { const e = o.element('verrous', 0, 0, { cases: [], salles: [] }), interdits = map.conteneurs.filter(c => c.sorte === 'glaciere' || c.sorte === 'escalier'); map.verrous = [];
    for (const [i, q] of melange(P.portes.map((q, j) => [j, q]))) {
      if (e.salles.length >= 2) break; const s = map.pieces[i]; if (!s || interdits.some(c => dans(c.x, c.y, s.rect))) continue; const l = Array.from({ length: q[2] }, (_, k) => tourne([q[0] + k, q[1]])), ks = l.map(([c, r]) => r * o.cols + c); if (ks.some(k => map.grid[k] !== CARRELAGE)) continue;
      ks.forEach(k => { map.grid[k] = RIDEAU; }); let dep = -1; for (let r = s.rect[1]; r < s.rect[3] && dep < 0; r++) for (let c = s.rect[0]; c < s.rect[2]; c++) if (map.grid[r * o.cols + c] === CARRELAGE) { dep = r * o.cols + c; break; }
      const n = dep < 0 ? 999 : o.parcours((dep % o.cols + .5) * T, (Math.floor(dep / o.cols) + .5) * T).d.reduce((a, v) => a + (v >= 0 ? 1 : 0), 0); if (n > 75 || n < 8) { ks.forEach(k => { map.grid[k] = CARRELAGE; }); continue; }
      map.verrous.push(s.rect); e.cases.push(...ks); e.salles.push({ rect: s.rect, cases: l }); const [x, y] = [(l[0][0] + l[l.length - 1][0] + 1) / 2 * T, (l[0][1] + l[l.length - 1][1] + 1) / 2 * T]; if (e.salles.length === 1) { e.x = x; e.y = y; }
      const c = coin(s.rect); if (c) { o.conteneur('caisseArmes', c.x, c.y, { arme: tirer(rng, o.quartier + 1) }); o.prendre(c.x, c.y, 1); } const d = coin(s.rect); if (d) { o.conteneur('armoire', d.x, d.y, { nom: 'la réserve sous clé', butin: [{ k: 'trousse', n: 1 }, { k: 'dollars', n: alea(20, 50) }] }); o.prendre(d.x, d.y, 1); }
    }
    const q = coin(au(2), { min: 5, pres: [(au(2)[0] + 1) * T, (au(2)[1] + 4) * T] }) || coin(au(2)); if (q) { o.prendre(q.x, q.y, 1); const d = o.element('disjoncteur', q.x, q.y, { verrous: e.id }); o.geste(d, q.x, q.y, { nom: 'le courant de secours', verbe: 'Remettre', bref: 'COURANT', duree: 1.6, bruit: 6, mains: true }); } }
  // ---------- l'ascenseur : même place aux deux étages ----------
  { const L = []; for (let i = 6; i < P.hopital.l - 6; i++) for (const m of [7, 11]) { const v = m === 7 ? 1 : -1, bas = [P.hopital.c + i, P.hopital.r + m], haut = [P.etage.c + i, P.etage.r + m]; if ([bas, haut].every(([c, r]) => [0, 1].every(k => o.lire(...tourne([c + k, r])) === CLOISON && o.lire(...tourne([c + k, r + v])) === CARRELAGE && !o.pris.has(tourne([c + k, r + v])[1] * o.cols + tourne([c + k, r + v])[0])))) L.push([bas, haut, v]); }
    if (L.length) { const [bas, haut, v] = unDe(L), pt = ([c, r], d) => tourne([c + 1, r + .5 + v * d]).map(q => q * T), a = pt(bas, .85), b = pt(haut, .85), e = o.element('ascenseur', a[0], a[1], { portes: [pt(bas, .5), pt(haut, .5)], v, enX: !P.retourne, sorties: [a, b] });
      [a, b].forEach((q, i) => { o.prendre(q[0], q[1], 1.5); o.geste(e, q[0], q[1], { nom: i ? 'au rez-de-chaussée par l’ascenseur' : 'au 3e étage par l’ascenseur', verbe: i ? 'Descendre' : 'Monter', bref: 'ASCENSEUR', duree: 1.6, bruit: 4, act: String(i), mains: true, portee: 56 }); }); } }
  // ---------- la rame : la voiture de tête repart, jusqu'au bout du quai ----------
  { const l = P.meubles.filter(m => m.sorte === 'rame').sort((a, b) => (P.miroir ? a.c - b.c : b.c - a.c)), m = l[0]; if (m) {
    const s = P.miroir ? -1 : 1; let n = 0; const libre = c => [0, 1, 2].every(k => o.libre(o.lire(...tourne([c, m.r + k])))); while (n < 7 && libre(s < 0 ? m.c - n - 1 : m.c + m.l + n)) n++; n = Math.max(0, n - 2);
    m.mobile = true; const [ux, uy] = tourne([s, 0]), [x, y] = tourne([m.c + m.l / 2, m.r + m.p / 2]), e = o.element('rame', x * T, y * T, { ux, uy, l: m.l, p: m.p, course: n, cases: Array.from({ length: m.l * m.p }, (_, i) => { const [c, r] = tourne([m.c + i % m.l, m.r + Math.floor(i / m.l)]); return r * o.cols + c; }) });
    const g = tourne([s < 0 ? m.c + 1.5 : m.c + m.l - 1.5, m.r - .55]), h = tourne([s < 0 ? m.c + 1.5 : m.c + m.l - 1.5, m.r + m.p + .55]); for (const [a, b] of [g, h]) o.geste(e, a * T, b * T, { nom: 'la cabine de la rame', verbe: 'Lancer', bref: 'LANCER', duree: 1.2, bruit: 6 }); } }
  // ---------- les tiroirs de la morgue ----------
  { const l = P.meubles.filter(m => m.sorte === 'tiroirs'); let n = 0; for (const m of l) for (let i = 0; i < m.l; i++) { const [x, y] = tourne([m.c + i + .5, m.r + 1.3]), k = rng(), plein = n++ % 3 === 1, e = o.element('tiroir', x * T, y * T, { cogne: plein, dir: tourne([0, 1]), t: 0 });
    o.geste(e, x * T, y * T, { nom: plein ? 'le tiroir · ça cogne à l’intérieur' : 'le tiroir de la morgue', verbe: 'Tirer', bref: 'TIROIR', duree: .4, bruit: 2, butin: plein ? [k < .5 ? { k: 'cartouches', n: alea(6, 10) } : { k: 'balles', n: alea(18, 30) }, { k: 'dollars', n: alea(40, 80) }] : k < .35 ? [{ k: 'dollars', n: alea(8, 24) }] : k < .55 ? [{ k: 'pansement', n: 1 }] : [] }); } }
  // ---------- les brancards à roulettes ----------
  for (const i of [0, 1]) { const q = o.trouver(1, 1, { sols: [CARRELAGE], au: i ? au(1) : H, pres: tourne([(i ? P.etage : P.hopital).c + 20, (i ? P.etage : P.hopital).r + 9.5]).map(v => v * T), max: 14, si: (c, r) => { const [, b] = tourne([c, r]), y = b - (i ? P.etage : P.hopital).r; return y >= 8 && y <= 10; }, marge: 0 }); if (q) { o.prendre(q.x, q.y, 1); const e = o.element('brancardRoulant', q.x, q.y, { ang: P.retourne ? Math.PI / 2 : 0 }); o.geste(e, q.x, q.y, { nom: 'le brancard', verbe: 'Pousser', bref: 'POUSSER', bruit: 5, mains: true }); } }
  // ---------- le défibrillateur, l'oxygène ----------
  { const q = coin(unDe([au(1), H]), {}); if (q) { o.prendre(q.x, q.y, 1); const v = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => o.lire(q.c + a, q.r + b) === CLOISON || o.lire(q.c + a, q.r + b) === 1), e = o.element('defib', q.x, q.y, { vers: v }); o.geste(e, q.x, q.y, { nom: 'le défibrillateur', verbe: 'Décrocher', bref: 'PRENDRE', duree: .6, bruit: 1 }); } }
  for (let i = 0; i < 9; i++) { const q = coin(i < 4 ? H : i < 8 ? au(1) : au(2)); if (!q) continue; o.prendre(q.x, q.y, 1); const v = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => isSolid(map, (q.r + b) * o.cols + q.c + a))[0] || [0, 0]; o.element('oxygene', q.x + v[0] * 9, q.y + v[1] * 9, { ang: rng() * 6.28 }); }
  // ---------- l'armée : radio, douche, fumigènes ----------
  const devant = P.tentes.map(([c, r]) => tourne([c + 1.2, r + 3.45]).map(v => v * T)), poste = i => { const d = devant[i]; if (d && !map.conteneurs.some(c => Math.hypot(c.x - d[0], c.y - d[1]) < 40)) return { x: d[0], y: d[1] }; return o.trouver(1, 1, { sols: DUR, pres: parvis, max: 24, au: au(0) }); };
  { const q = poste(0); if (q) { o.prendre(q.x, q.y, 1); const e = o.element('radio', q.x, q.y); o.geste(e, q.x, q.y, { nom: 'l’hélicoptère à la radio', verbe: 'Appeler', bref: 'RADIO', duree: 1.5, bruit: 2 }); } }
  { const q = o.trouver(2, 2, { sols: DUR, pres: parvis, max: 26, au: au(0), min: 3 }) || o.trouver(2, 2, { sols: DUR, au: au(0) }); if (q) { o.prendre(q.x, q.y, 2); const e = o.element('douche', q.x, q.y); o.geste(e, q.x, q.y, { nom: 'la douche de décontamination', verbe: 'Passer sous', bref: 'DOUCHE', duree: 1.5, bruit: 3 }); } }
  { const q = poste(1); if (q) { o.prendre(q.x, q.y, 1); const e = o.element('fumigenes', q.x, q.y); o.geste(e, q.x, q.y, { nom: 'les fumigènes de la police', verbe: 'Prendre', bref: 'PRENDRE' }); } }
  // ---------- la salle des coffres ----------
  { const b = map.interieurs.find(q => q.lieu === 'banque') || map.interieurs.find(q => q.type === 'boutique') || map.interieurs[0], q = b && o.dedans(b); if (q) { const e = o.element('coffres', q.x, q.y); o.geste(e, q.x, q.y, { nom: 'le coffre · 25 s de perceuse', verbe: 'Percer', bref: 'PERCER', duree: 1, bruit: 6, dedans: true }); e.cache = o.conteneur('caisseArmes', q.x, q.y, { arme: tirer(rng, o.quartier + 3), discret: true, nom: 'le coffre ouvert', dedans: true }).id; } }
  // ---------- les haut-parleurs de la quarantaine ----------
  { const l = []; for (let i = 0; i < 40 && l.length < 4; i++) { const q = o.trouver(1, 1, { sols: DUR, au: au(0) }); if (!q || l.some(m => Math.hypot(m.x - q.x, m.y - q.y) < 18 * T) || Math.hypot(q.x - map.start[0], q.y - map.start[1]) < 9 * T) continue; o.plein(q); l.push(q); const e = o.element('hautParleur', q.x, q.y); const v = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([a, b]) => o.libre(o.lire(q.c + a, q.r + b))); o.geste(e, q.x + v[0] * 36, q.y + v[1] * 36, { nom: 'le haut-parleur · il hurlera dans 5 s', verbe: 'Brancher', bref: 'BRANCHER', duree: .6, bruit: 2 }); } }
}

export const defs = {
  oxygene: {
    maj(state, e, dt) {
      if (e.fini) return; const p = state.player;
      if (!e.roule && !e.perce) { const v = touche(state, e.x, e.y, 12, dt); if (v) this.percer(state, e, Math.atan2(e.y - p.y, e.x - p.x) + (state.rng() - .5) * .9); }
      if (e.perce) { rouler(state, e, dt); if (state.flammes.some(f => Math.hypot(f.x - e.x, f.y - e.y) < f.r + 16)) this.sauter(state, e); }
    },
    percer(state, e, a) { e.perce = true; e.ang = a; state.events.push({ type: 'fuite', x: e.x, y: e.y }); lancer(e, Math.cos(a), Math.sin(a), 560, { t: 1.5, r: 12, degats: 150, recul: 640, heros: 22, bruit: 24, fin: (s, q) => { if (s.rng() < .4) this.sauter(s, q); else q.vide = true; } }); e.roule.touches.add(state.player); },
    sauter(state, e) { if (e.fini) return; e.fini = true; e.roule = null; explode(state, e.x, e.y, 120, 130); },
    entendre(state, e, ev) { if (ev.type === 'explosion' && !e.perce && !e.fini && Math.hypot(ev.x - e.x, ev.y - e.y) < ev.radius) this.percer(state, e, Math.atan2(e.y - ev.y, e.x - ev.x)); else if (ev.type === 'coupPied' && !e.perce && Math.hypot(ev.x - e.x, ev.y - e.y) < 50 && Math.cos(Math.atan2(e.y - ev.y, e.x - ev.x) - ev.ang) > .6) this.percer(state, e, ev.ang); },
  },
  verrous: {},
  disjoncteur: { utiliser(state, e) {
    const v = state.elements.liste[e.verrous]; state.rogue.secours = true; e.mis = true; for (const k of v.cases) state.map.grid[k] = CARRELAGE; v.ouvert = true; v.t = 0; refaireChamp(state); bruit(state, e.x, e.y, 16);
    dire(state, 'Le courant de secours : l’ascenseur répond, les portes magnétiques s’ouvrent'); state.events.push({ type: 'courant', x: e.x, y: e.y, secours: true });
  } },
  ascenseur: {
    repete: true, refus: state => (state.rogue.secours ? '' : 'Pas de courant : le disjoncteur est à la morgue'),
    utiliser(state, e, c) { const i = +c.act, [x, y] = e.sorties[1 - i]; franchir(state, { zone: i ? 1 : 0, versZone: i ? 0 : 1, x: c.x, y: c.y, vers: [x, y], haut: !i }); state.rogue.traque = state.rogue.pistes = null; state.rogue.zone = i ? 0 : 1; e.ouvreT = 2; bruit(state, x, y, 22); state.events.push({ type: 'ding', x, y }); },
    maj(state, e, dt) { if (e.ouvreT > 0) e.ouvreT -= dt; },
  },
  rame: {
    refus: (state, e) => (e.course < 1 ? 'La voie est bouchée' : ''),
    utiliser(state, e) { for (const c of state.conteneurs) if (c.sorte === 'element' && c.el === e.id) c.fouille = true; e.marche = 0; e.v = 0; e.x0 = e.x; e.y0 = e.y; e.touches = new Set(); sonner(state, e.x, e.y, -1, { t: 7, metres: 48, pas: 1.5, cri: 'La rame s’ébranle !' }); },
    maj(state, e, dt) {
      if (e.marche === undefined || e.marche >= 1) return; const { map } = state, D = e.course * T; e.v = Math.min(300, e.v + 130 * dt); e.marche = Math.min(1, e.marche + e.v * dt / D); e.x = e.x0 + e.ux * D * e.marche; e.y = e.y0 + e.uy * D * e.marche;
      const L = e.l * T / 2, W = e.p * T / 2; for (const o of [...state.enemies.slice(), state.player]) { const dx = o.x - e.x, dy = o.y - e.y, u = dx * e.ux + dy * e.uy, v = dx * -e.uy + dy * e.ux; if (o.toit || o.dead || Math.abs(v) > W + 4 || Math.abs(u) > L + 10) continue; const s = v >= 0 ? 1 : -1; if (o === state.player) { o.x += -e.uy * s * 40; o.y += e.ux * s * 40; if (!e.touches.has(o)) { e.touches.add(o); hurtPlayer(state, 40, o); } } else killEnemy(state, o, 'heavy'); }
      if (e.marche < 1) return; const saut = e.course * (e.ux + e.uy * map.cols), neuves = e.cases.map(k => k + saut); for (const k of e.cases) map.grid[k] = map.dessous.get(k) ?? 2; for (const k of neuves) map.grid[k] = MOBILIER; e.cases = neuves; refaireChamp(state); state.events.push({ type: 'choc', x: e.x + e.ux * L, y: e.y + e.uy * L }); bruit(state, e.x, e.y, 40);
    },
  },
  tiroir: {
    utiliser(state, e, c) {
      e.ouvert = true; e.t = 0; const textes = c.butin.map(o => donner(state, o)); state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: textes.length ? textes : ['Vide'] });
      if (e.cogne) { const z = creerEnnemi(state, state.rng() < .3 ? 'runner' : 'zombie', c.x + e.dir[0] * 20, c.y + e.dir[1] * 20); z.etat = 'calme'; alerter(state, z, false); z.stagger = .9; }
    },
    maj(state, e, dt) { if (e.ouvert) e.t = Math.min(1, e.t + dt * 4); else if (e.cogne && (e.coupT = (e.coupT ?? state.rng() * 3) - dt) <= 0) { e.coupT = 1.8 + state.rng() * 3; if (Math.hypot(state.player.x - e.x, state.player.y - e.y) < 260) state.events.push({ type: 'cogne', x: e.x, y: e.y }); } },
  },
  brancardRoulant: { repete: true, refus: (state, e) => (e.roule ? 'Il roule encore' : ''), utiliser(state, e) { prendreBelier(state, e, { t: 5.5, allure: state.player.porte ? 1.5 : 1.25, r: 22 }); }, maj(state, e, dt) { pousserBelier(state, e, dt); rouler(state, e, dt); for (const c of state.conteneurs) if (c.sorte === 'element' && c.el === e.id) { c.x = e.x; c.y = e.y; } } },
  defib: {
    utiliser(state, e, c) { e.pris = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, { k: 'defib' })] }); },
    entendre(state, e, ev) {                          // le coup de pied part avec la décharge, sur une brute
      const p = state.player; if (ev.type !== 'coupPied' || !(p.defib > 0) || !e.pris) return; const b = state.enemies.find(o => o.type === 'brute' && !o.dead && Math.hypot(o.x - p.x, o.y - p.y) < 74 && Math.cos(Math.atan2(o.y - p.y, o.x - p.x) - p.angle) > .5); if (!b) return;
      p.defib = 0; state.events.push({ type: 'foudre', x: b.x, y: b.y }); hurtEnemy(state, b, 900, Math.cos(p.angle) * 500, Math.sin(p.angle) * 500, 'heavy'); dire(state, 'La décharge foudroie la brute');
    },
  },
  radio: {
    utiliser(state, e) { const [a, b, c, d] = state.map.zones[0].rect, enX = !state.map.plan.retourne, y = (enX ? b + (d - b) * .78 : a + (c - a) * .78) * T, s = state.rng() < .5; e.vol = { t: -8, d: 46, a: enX ? [(s ? a : c) * T, y] : [y, (s ? b : d) * T], b: enX ? [(s ? c : a) * T, y] : [y, (s ? d : b) * T], bruitT: 0 }; dire(state, '« Ici Shérif 6, on survole la zone. Ne restez pas sous nous »'); },
    maj(state, e, dt) {
      const q = e.vol; if (!q) return; q.t += dt; if (q.t < 0) return; if (q.t > q.d) { e.vol = null; return; } const k = q.t / q.d, w = Math.sin(q.t * .35) * 60; e.hx = q.a[0] + (q.b[0] - q.a[0]) * k + (q.a[0] === q.b[0] ? w : 0); e.hy = q.a[1] + (q.b[1] - q.a[1]) * k + (q.a[1] === q.b[1] ? w : 0);
      if ((q.bruitT -= dt) <= 0) { q.bruitT = 9; const { map } = state, C = Math.max(4, Math.min(map.cols - 5, Math.floor(e.hx / T))), R = Math.max(4, Math.floor(e.hy / T)); for (let d = 0; d < 8; d++) { const l = [[C + d, R], [C - d, R], [C, R + d], [C, R - d]].find(([c, r]) => c > 3 && c < map.cols - 4 && r > 3 && r < map.rows - 4 && !isSolid(map, r * map.cols + c)); if (l) { sonner(state, (l[0] + .5) * T, (l[1] + .5) * T, -1, { t: 9, metres: 62, pas: 1.8, moteur: true }); break; } } }
    },
  },
  douche: { repete: true, refus: state => (state.player.propreT > 60 ? 'Vous sentez déjà le désinfectant' : ''), utiliser(state, e) { state.player.propreT = 90; e.t = 4; dire(state, 'Plus d’odeur pendant 90 s : ils vous repèrent de moins loin, et pas dans leur dos'); }, maj(state, e, dt) { if (e.t > 0) e.t -= dt; } },
  fumigenes: { utiliser(state, e, c) { e.pris = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [donner(state, { k: 'special', id: 'fumigene', n: 3 })] }); } },
  coffres: {
    debut(state, e) { state.conteneurs[e.cache].fouille = true; },
    utiliser(state, e) { e.t = 25; sonner(state, e.x, e.y, -1, { t: 25, metres: 34, pas: 2, cri: 'La perceuse hurle !' }); },
    maj(state, e, dt) { if (!(e.t > 0) || (e.t -= dt) > 0) return; e.ouvert = true; state.conteneurs[e.cache].fouille = false; state.events.push({ type: 'choc', x: e.x, y: e.y }, { type: 'pickup', x: e.x, y: e.y, textes: ['Le coffre est ouvert', donner(state, { k: 'dollars', n: 120 })] }); },
  },
  hautParleur: { repete: true, refus: (state, e) => (e.t > 0 ? 'Il hurle déjà' : ''), utiliser(state, e) { e.t = 50; e.sonne = false; }, maj(state, e, dt) { if (!(e.t > 0)) return; e.t -= dt; if (e.t < 45 && !e.sonne) { e.sonne = true; sonner(state, e.x, e.y, -1, { t: 45, metres: 50, pas: 2.4, cri: '« Restez chez vous. Restez chez vous. »' }); } } },
};
