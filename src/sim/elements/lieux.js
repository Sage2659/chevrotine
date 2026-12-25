// Les lieux ouverts (sim/lieux) : leurs énigmes et leurs machines, d'après map.plan.notes. Les éléments des anciennes cartes y resservent (elements.js) ; ici, ceux
// qui sont nouveaux : serrure (une clé à trouver, ou à prendre au garde), levier (la grue déplace un conteneur), fissure (un mur mitoyen à enfoncer), appel (un
// bruit au loin les attire), elevateurFou (il part tout droit), seuil (un passage qui se ferme derrière le héros).
import { T, CARRELAGE, HERBE, boucher, dire, lancer, ouvrirCase, refaireChamp, rouler, zone } from './outils.js';
import { MARITIME, SOL } from '../chantier.js';
import { bruit, sonner } from '../rogue.js';
import { isSolid } from '../arena.js';
import { hurtPlayer, killEnemy } from '../game.js';

const PRISES = {                                     // ce qu'on ramasse ou déclenche, sans plus : [nom, verbe, bref, durée, bruit]
  cocktails: ['des cocktails Molotov avec ces bouteilles', 'Préparer', 'MOLOTOV', 1.5, 1], fumigenes: ['les fumigènes', 'Prendre', 'PRENDRE', 0, 1], fusees: ['les fusées de détresse', 'Prendre', 'PRENDRE', 0, 1], filets: ['les filets de pêche', 'Prendre', 'PRENDRE', 0, 1],
  radio: ['l’hélicoptère à la radio', 'Appeler', 'RADIO', 1.5, 2], douche: ['la douche de décontamination', 'Passer sous', 'DOUCHE', 1.5, 3], bobine: ['la bobine de câble', 'Pousser', 'POUSSER', .3, 5], chariots: ['les chariots', 'Pousser', 'POUSSER', 0, 5],
  tondeuse: ['la tondeuse · elle partira devant vous', 'Lancer', 'LANCER', .6, 8], elevateur: ['le chariot élévateur · il partira devant vous', 'Lancer', 'LANCER', .8, 8],
};
const DEBOUT = {                                     // plein, posé sur sa case ; on s'en sert d'à côté
  hautParleur: ['le haut-parleur · il hurlera dans 5 s', 'Brancher', 'BRANCHER', .6, 2], corne: ['la corne de brume', 'Sonner', 'SONNER', 1, 1], cable: ['le courant dans la flaque', 'Envoyer', 'COURANT', .5, 3], jukebox: ['le juke-box', 'Mettre une pièce dans', 'MUSIQUE', .4, 2], machines: ['les distributeurs', 'Secouer', 'SECOUER', .6, 4],
};
const APPELS = {                                     // un bruit au loin : [nom, verbe, bref, ce qu'on entend, portée (m), durée (s), ce qu'on lit]
  stadium: ['les projecteurs du stade', 'Allumer', 'LUMIÈRE', 'CLAC !', 46, 40, 'Tous vers la lumière : éblouis, ils avancent moins vite'], appelEcole: ['la cloche de l’école', 'Sonner', 'SONNER', 'DING ! DING !', 50, 26, 'La cloche les rassemble devant l’école'],
  film: ['le film', 'Lancer', 'FILM', '« … et la nuit tomba sur la ville… »', 52, 60, 'Ils se pressent devant l’écran : la voie est libre au fond'],
};

export function semer(o) {
  const { map, rng } = o, u = p => [p[0] * T, p[1] * T], chez = (x, y) => o.interieurs.find(({ rect: [a, b, c, d] }) => x > a * T && x < c * T && y > b * T && y < d * T), tour = [[0, 1], [1, 0], [-1, 0], [0, -1]];
  const g = (e, x, y, [nom, verbe, bref, duree, bruit], plus) => o.geste(e, x, y, { nom, verbe, bref, duree, bruit, ...plus });
  // La case libre la plus proche, à trois cases au plus.
  const place = (x, y) => { const c = Math.floor(x / T), r = Math.floor(y / T); if (o.libre(o.lire(c, r))) return [(c + .5) * T, (r + .5) * T]; for (let d = 1; d < 4; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (Math.max(Math.abs(i), Math.abs(j)) === d && o.libre(o.lire(c + i, r + j))) return [(c + i + .5) * T, (r + j + .5) * T]; return null; };
  const debout = (e, x, y, d) => { const c = Math.floor(x / T), r = Math.floor(y / T); if (o.libre(o.lire(c, r))) o.plein({ c, r, l: 1, p: 1 }); const v = tour.find(([a, b]) => o.libre(o.lire(c + a, r + b))) || tour[0]; o.prendre(x, y, 1); return g(e, x + v[0] * 36, y + v[1] * 36, d); };
  for (const n of map.plan.notes) {
    const q = n.b ? o.dedans(n.b) : n.dedans ? (b => b && o.dedans(b))(chez(...u(n.p.ici))) : null, ici = q ? [q.x, q.y] : n.p.ici && (['fissure', 'etageres', 'serrure', 'pompe'].includes(n.nom) ? u(n.p.ici) : place(...u(n.p.ici))); if (!ici) continue; const [x, y] = ici, vise = n.p.vise && u(n.p.vise);
    if (PRISES[n.nom]) {
      const sorte = n.nom === 'elevateur' ? 'elevateurFou' : n.nom, e = o.element(sorte, x, y, { ang: Math.floor(rng() * 4) * Math.PI / 2, ...(n.nom === 'tondeuse' ? { plein: 4 } : n.nom === 'elevateur' ? { plein: 2 } : {}) }); o.prendre(x, y, 1); g(e, x, y, PRISES[n.nom], q ? { dedans: true } : {});
    } else if (DEBOUT[n.nom]) debout(o.element(n.nom, x, y, n.nom === 'cable' ? { flaque: vise, r: 110 } : {}), x, y, DEBOUT[n.nom]);
    else if (APPELS[n.nom]) { const a = APPELS[n.nom], e = o.element('appel', x, y, { quoi: n.nom, cible: vise ? place(...vise) || vise : [x, y] }), d = [a[0], a[1], a[2], .8, 2]; if (q) g(e, x, y, d, { dedans: true }); else debout(e, x, y, d); }
    else if (n.nom === 'ballon' || n.nom === 'basket') map.conteneurs.push({ id: map.conteneurs.length, x, y, sorte: 'ballon', nom: 'le ballon', verbe: 'Ramasser', bref: 'BALLON', duree: 0, bruit: 0, alarme: 0, butin: [{ k: 'special', id: 'ballon', n: 1 }] });
    else if (n.nom === 'propane' || (n.nom === 'barriere' && map.ferry)) { o.conteneur(n.nom, x, y); o.prendre(x, y, 1); }
    else if (n.nom === 'linge') { const [a, b] = u(n.p.ici), [c, d] = u(n.p.bout); o.element('linge', (a + c) / 2, (b + d) / 2, { x0: a, y0: b, x1: c, y1: d }); }
    else if (n.nom === 'pompe') { const l = map.plan.retourne ? [1, .3] : [.3, 1], h = Math.hypot(...l); if (!o.libre(o.lire(Math.floor(x / T), Math.floor(y / T)))) continue; o.plein({ c: Math.floor(x / T), r: Math.floor(y / T), l: 1, p: 1 }); o.element('pompe', x, y, { pente: l.map(v => v / h), reste: 9, rayon: 30 }); map.plan.pompes = (map.plan.pompes || []).concat([[Math.floor(x / T), Math.floor(y / T)]]); }
    else if (n.nom === 'arroseur') {
      const b = o.interieurs.filter(q => q.type !== 'boutique').sort((a, c) => Math.hypot(o.milieu(a)[0] - x, o.milieu(a)[1] - y) - Math.hypot(o.milieu(c)[0] - x, o.milieu(c)[1] - y))[0], m = b && o.contreMur(b); if (!m) continue;
      const l = [0, 1].map(i => o.trouver(1, 1, { sols: [HERBE], pres: [m.x, m.y], min: i * 5, max: 8 + i * 5 })).filter(Boolean).map(q => [q.x, q.y]), e = o.element('arroseurs', m.x, m.y, { cote: m.k, tetes: l }); g(e, m.x, m.y, ['la vanne d’arrosage', 'Ouvrir', 'VANNE', .5, 2]);
    } else if (n.nom === 'fissure') {
      const e = o.element('fissure', x, y, { cases: n.cases, rangs: n.murs.map(b => map.interieurs.indexOf(b)), enX: !map.plan.retourne }), [a, b] = e.enX ? [T * 1.5, 0] : [0, T * 1.5];
      for (const s of [-1, 1]) { if (!o.libre(o.lire(Math.floor((x + a * s) / T), Math.floor((y + b * s) / T)))) continue; g(e, x + a * s, y + b * s, ['le mur fissuré', 'Enfoncer', 'ENFONCER', .9, 30], { act: String(s), dedans: true, discret: true }); }
    } else if (n.nom === 'etageres') {
      const e = o.element('rayonnages', x, y, { files: n.files.map(l => ({ cases: l, long: l[0][0] === l[1][0] })) });
      e.files.forEach((f, i) => { const [c, r] = f.cases[f.cases.length - 1], [a, b] = f.cases[0]; for (const [i1, j1] of f.long ? [[c + 1, r - 2], [a - 1, b + 2]] : [[c - 2, r + 1], [a + 2, b - 1]]) if (o.libre(o.lire(i1, j1))) { g(e, (i1 + .5) * T, (j1 + .5) * T, ['le rayonnage, devant vous', 'Renverser', 'RENVERSER', .5, 4], { act: String(i), discret: true }); break; } });
    } else if (n.nom === 'levier') {
      const [cx, cy] = n.p.a, [l, p] = map.plan.retourne ? [n.q, n.l] : [n.l, n.q], cible = []; for (let j = 0; j < p; j++) for (let i = 0; i < l; i++) cible.push((Math.round(cy - p / 2) + j) * map.cols + Math.round(cx - l / 2) + i);
      debout(o.element('levier', x, y, { quoi: n.quoi, cases: n.cases, cible, de: u(n.p.de), a: u(n.p.a), l: n.l, q: n.q, enX: !map.plan.retourne, teinte: n.teinte }), x, y, [n.quoi + ', avec la grue', 'Déplacer', 'GRUE', 1, 6]); for (const k of cible) o.prendre((k % map.cols + .5) * T, (Math.floor(k / map.cols) + .5) * T, .5);
    } else if (n.nom === 'grue') {
      const [c, r] = vise.map(v => Math.floor(v / T)), enX = !map.plan.retourne, cases = [-1, 0, 1].map(i => (enX ? r * map.cols + c + i : (r + i) * map.cols + c)), m = [(c + .5) * T, (r + .5) * T], de = enX ? [m[0], m[1] - 3 * T] : [m[0] - 3 * T, m[1]];
      debout(o.element('grue', ...m, { cases, de, teinte: '#2f5d7c', enX, rang: 0, poste: [x, y] }), x, y, ['la commande de la grue', 'Lâcher avec', 'LÂCHER', .8, 4]);
    } else if (n.nom === 'serrure') {
      const e = o.element('serrure', x, y, { quoi: n.quoi, cases: n.cases, cle: n.cle, indice: n.indice, garde: n.garde, bat: n.p.coffre ? 'porte' : n.cases.length ? 'grille' : 'fourgon', a: false, ouvert: false, caches: [] });
      const la = n.cases.length || o.libre(o.lire(Math.floor(x / T), Math.floor(y / T))) ? [x, y] : place(x, y) || [x, y]; g(e, ...la, [n.quoi, 'Ouvrir', 'OUVRIR', .8, 4], { act: 'ouvrir', portee: 60 });
      const k = place(...u(n.p.cle)); if (k) { o.prendre(...k, 1); g(e, ...k, [n.cle, 'Prendre', 'CLÉ', 0, 1], { act: 'cle' }); }
      if (n.arme) n.arme.forEach((arme, i) => { const v = tour.map(([a, b]) => [la[0] + a * T, la[1] + b * T]).filter(([a, b]) => o.libre(o.lire(Math.floor(a / T), Math.floor(b / T)))), s = v[i % Math.max(1, v.length)] || la; e.caches.push(o.conteneur('caisseArmes', ...s, { arme, discret: true }).id); });
    }
  }
  map.plan.seuils.forEach((s, i) => { const [a, b, c, d] = s.rect; o.element('seuil', (a + c) / 2 * T, (b + d) / 2 * T, { rang: i, cases: s.cases, par: s.par, sens: s.sens, type: s.type }); });
}

const suivre = (state, e) => { for (const c of state.conteneurs) if (c.sorte === 'element' && c.el === e.id) { c.x = e.x; c.y = e.y; } };
const caseDe = (map, q) => Math.floor(q.y / T) * map.cols + Math.floor(q.x / T), rendre = (state, k) => { const { map } = state; map.grid[k] = map.dessous.get(k) ?? SOL; };
export const defs = {
  serrure: {
    repete: true,
    debut(state, e) {
      for (const i of e.caches) state.conteneurs[i].fouille = true; if (!e.garde) return;
      const c = state.conteneurs.find(q => q.sorte === 'element' && q.el === e.id && q.act === 'cle'); if (!c) return; let m = null, d = 60; for (const z of state.enemies) { const l = Math.hypot(z.x - c.x, z.y - c.y); if (l < d) { d = l; m = z; } } if (m) { e.gardien = m.id; m.sergent = true; c.fouille = true; }
    },
    refus: (state, e, c) => (c.act === 'cle' || e.a ? '' : `C’est fermé. ${e.indice}`),
    utiliser(state, e, c) {
      if (c.act === 'cle') { c.fouille = true; e.a = true; state.events.push({ type: 'pickup', x: c.x, y: c.y, textes: [e.cle[0].toUpperCase() + e.cle.slice(1)] }); dire(state, `Vous avez ${e.cle} : elle ouvre ${e.quoi}`); return; }
      c.fouille = true; e.ouvert = true; e.t = 0; for (const k of e.cases) state.map.grid[k] = e.bat === 'porte' ? CARRELAGE : state.map.dessous.get(k) ?? SOL; for (const i of e.caches) state.conteneurs[i].fouille = false; refaireChamp(state); state.events.push({ type: 'choc', x: c.x, y: c.y }); bruit(state, c.x, c.y, 8);
    },
    entendre(state, e, ev) { if (ev.type !== 'death' || ev.id !== e.gardien) return; e.gardien = -1; const c = state.conteneurs.find(q => q.sorte === 'element' && q.el === e.id && q.act === 'cle'); if (!isSolid(state.map, caseDe(state.map, ev))) { c.x = ev.x; c.y = ev.y; } c.fouille = false; dire(state, 'Quelque chose brille à sa ceinture : des clés'); },
    maj(state, e, dt) { if (e.ouvert && e.t < 1) e.t = Math.min(1, e.t + dt * 2.4); },
  },
  levier: {
    utiliser(state, e) { e.t = 0; for (const k of e.cases) rendre(state, k); refaireChamp(state); sonner(state, e.x, e.y, -1, { t: 5, metres: 30, pas: 1.4, moteur: true }); dire(state, 'La grue soulève le conteneur'); },
    maj(state, e, dt) {
      if (e.t === undefined || e.pose) return; e.t = Math.min(1, e.t + dt / 4.2); if (e.t < 1) return; e.pose = true; const { map } = state, sur = q => !q.toit && e.cible.includes(caseDe(map, q)); for (const z of state.enemies.slice()) if (sur(z)) killEnemy(state, z, 'heavy');
      const p = state.player; if (sur(p)) { hurtPlayer(state, 60, p); if (e.enX) p.y = e.a[1] + (p.y >= e.a[1] ? 1 : -1) * (e.q * T / 2 + p.r + 3); else p.x = e.a[0] + (p.x >= e.a[0] ? 1 : -1) * (e.q * T / 2 + p.r + 3); } boucher(state, e.cible.filter(k => !isSolid(map, k)), MARITIME); state.events.push({ type: 'fracas', x: e.a[0], y: e.a[1] }); bruit(state, e.a[0], e.a[1], 40);
    },
  },
  fissure: {
    repete: true, refus: (state, e) => (e.ouvert ? 'Le passage est ouvert' : ''), utiliser(state, e) { this.ceder(state, e); },
    ceder(state, e) { if (e.ouvert) return; e.ouvert = true; for (const c of state.conteneurs) if (c.sorte === 'element' && c.el === e.id) c.fouille = true; e.cases.forEach((k, i) => { if (state.map.grid[k] !== CARRELAGE) ouvrirCase(state, k, 'mur', state.map.interieurs[e.rangs[i]]); }); state.events.push({ type: 'bris', x: e.x, y: e.y, quoi: 'mur', matiere: 'pierre', metres: 25 }); bruit(state, e.x, e.y, 25); },
    maj(state, e) { if (!e.ouvert && e.cases.some(k => state.map.grid[k] === CARRELAGE)) this.ceder(state, e); },   // une décharge suffit
  },
  appel: {
    repete: true, refus: (state, e) => (e.t > 0 ? 'C’est déjà lancé' : ''),
    utiliser(state, e) { const [, , , cri, metres, duree, texte] = APPELS[e.quoi]; e.t = duree; sonner(state, e.cible[0], e.cible[1], -1, { t: duree, metres, pas: 2.4, cri }); if (e.quoi === 'stadium') zone(state, 'lumiere', e.cible[0], e.cible[1], 230, duree); dire(state, texte); },
    maj(state, e, dt) { if (e.t > 0) e.t -= dt; },
  },
  elevateurFou: {
    repete: true, refus: (state, e) => (e.roule ? 'Il est lancé' : e.plein <= 0 ? 'La batterie est vide' : ''),
    utiliser(state, e) { const a = Math.round(state.player.angle / (Math.PI / 4)) * Math.PI / 4; e.ang = a; e.plein--; lancer(e, Math.cos(a), Math.sin(a), 150, { t: 9, r: 20, degats: 400, recul: 260, cause: 'heavy', bruit: 40, heros: 35 }); e.roule.touches.add(state.player); },
    maj(state, e, dt) { if (!e.roule) return; const p = state.player; if (Math.hypot(p.x - e.x, p.y - e.y) > 60) e.roule.touches.delete(p); rouler(state, e, dt); suivre(state, e); },
  },
  // Un passage : le héros l'a franchi de deux cases et personne n'est dans l'embrasure, il se ferme.
  seuil: {
    maj(state, e, dt) {
      if (e.ferme) { if (e.t < 1) e.t = Math.min(1, e.t + dt * 2.2); return; } const p = state.player, { map } = state; if (state.rogue.zone || !e.cases.length || map.dehors && map.dehors[e.cases[0]] === 1) return;
      const [a, b, c, d] = map.plan.seuils[e.rang].rect, [sx, sy] = e.sens, m = e.cases.map(k => [(k % map.cols + .5) * T, (Math.floor(k / map.cols) + .5) * T]), loin = Math.min(...m.map(([x, y]) => (p.x - x) * sx + (p.y - y) * sy)), travers = sx ? p.y > (b - 1) * T && p.y < (d + 1) * T : p.x > (a - 1) * T && p.x < (c + 1) * T;
      if (p.toit || loin < 2.1 * T || loin > 9 * T || !travers || state.enemies.some(z => m.some(([x, y]) => Math.abs(z.x - x) < 24 + z.r && Math.abs(z.y - y) < 24 + z.r))) return;
      for (const k of e.cases) { map.grid[k] = e.type; state.casse.par.delete(k); } for (const q of state.conteneurs) if (q.sorte === 'porte' && e.cases.includes(q.k)) q.fouille = true;
      e.ferme = true; e.t = 0; refaireChamp(state); const x = m.reduce((s, q) => s + q[0], 0) / m.length, y = m.reduce((s, q) => s + q[1], 0) / m.length; state.events.push({ type: 'fracas', x, y }); bruit(state, x, y, 14, null, false);
    },
  },
};
