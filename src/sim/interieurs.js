// Bâtiments où l'on entre : maisons, mobil-homes, boutiques de quartier, avec leurs étages et leurs caves. Pur ; les plans sont dans plans.js, le
// rendu dans render/interieurs.js.
//   createBatisseur(ch, rng, quartier, { etages: [r0, r1], zone0 }) → { batir(o), liste, niveaux, zones(rect, id, nom) } ; ch : le chantier
//     (chantier.js) ; etages : lignes de la grille réservées aux étages, sous la carte (sans elles, tout est de plain-pied) ; zone0 : première zone libre
//   batir({ type, c0, r0, w, h (murs compris), face (côté de la rue), genres ?, enseigne ?, couleur ?, haut (étages montrés dehors) }) → le bâtiment, ajouté à liste (map.interieurs) :
//     { type, plan, rect [c0, r0, c1, r1], face, haut, couleur, toit, style, portes [[c, r, cote]], fenetres [[c, r, cote]], cloisons [[c, r]], passages [[c, r, sens]] (entre deux pièces ; sens 'NS' ou 'EW'),
//       pieces [{ genre, rect }], tapis [{ c, r, l, p, sorte }], meubles [{ sorte, c, r, l, p, dos (côté du mur), v, mince (adossé à une cloison), fen (une fenêtre derrière) }],
//       escaliers [{ sorte ('monte', 'tremie', 'trappe'), c, r, l, p, vers (sens de la montée) }], fouilles [conteneurs], libres [[c, r]] (cases où marcher), enseigne }
//   niveaux (map.niveaux) : les étages et les caves, même format, avec etage (1, 2, -1), parent (le bâtiment), zone (rang dans map.zones) ; sans portes. Leur
//     rect est ailleurs dans la grille, à la même orientation : on y va par l'escalier (conteneur 'escalier', zones.js).
//   Murs : une case de CLOISON ; fenêtres : GRILLAGE (on tire et on regarde au travers, on n'y passe pas) ; meubles : MOBILIER.
import { COTES, DIR, CARRELAGE, CLOISON, GRILLAGE, MOBILIER, PORTE, VIDE, VITRE, graine } from './chantier.js';
import { tirer } from './inventaire.js';
import { CEDENT, JETONS, PLANS } from './plans.js';

// Les commerces des quartiers 2 à 5 : leurs pièces, la principale d'abord.
export const COMMERCE_PIECES = {
  diner: ['diner', 'cuisine'], laverie: ['laverie'], quincaillerie: ['quincaillerie', 'garage'], armurerie: ['armurerie', 'refuge'], drugstore: ['pharmacie', 'bains'], centre: ['centre', 'cuisine'], superette: ['superette', 'garage'],
  alcool: ['bar', 'garage'], epicerie: ['epicerie', 'cuisine'], banque: ['banque', 'bureaux'], cafe: ['diner', 'cuisine'], entrepot: ['entrepot', 'bureaux', 'refuge'],
};
const TOITS = ['#4f4a48', '#5d4a40', '#3f464c', '#6a4438'], MURS = { pavillon: ['#b9b7a8', '#8fa0a3', '#a99a80', '#8c9a84', '#c2b8a2'], bourgeois: ['#d2cdbf', '#7d3f36', '#9aa2a4'], mobilhome: ['#a9b0ac', '#9fb0a0', '#b7a98c'], boutique: ['#8d5a45', '#a48a6c', '#7a6a60', '#6f7a7d'] };
export const LOIN = 32, ENTRE = 5;                      // cases de vide entre la rue et les étages (jamais à l’écran ensemble, même très large), entre deux étages (plus que le souffle d’une grenade)
const ETAGE_H = 100;                                 // hauteur d'un étage [unités] (render/interieurs.js : H)
const PART_CASIER = .13, PART_CAVE = .55;            // part des maisons qui cachent un casier ou une caisse d'armes ; part de celles qui ont une cave, si leur plan en prévoit une
const FOUILLES = { maison: 4, niveau: 3 };           // au plus tant de meubles à fouiller par niveau ; dans un commerce, tous
export const BUTIN_MAISONS = { actif: false };       // les maisons sont vides pour l'instant (2026-12-25) : ni meuble à fouiller, ni arme cachée ; les commerces gardent les leurs
const COUCHES = new Set(['litDouble', 'lit', 'litFer', 'litEnfant', 'litsSuperposes', 'matelas', 'couchette']);   // la tête au mur, pas le côté
const TOUJOURS = new Set(['casierArmes', 'munitions', 'tiroir']), OPPOSE = { N: 'S', S: 'N', E: 'W', W: 'E' };
// La caméra regarde du sud-est : contre un mur du sud ou de l’est, un meuble haut cacherait la pièce ; un meuble bas le remplace.
const PLUS_BAS = { bi: 'bf', ar: 'co', cf: 'co', ej: 'cj', ho: 'pl', pm: 'ml', em: 'ct', gm: 'bf' };
// Le plan est dessiné la rue au sud ; ses côtés, une fois le bâtiment tourné vers la sienne.
const TOURNE = { S: { N: 'N', S: 'S', E: 'E', W: 'W' }, N: OPPOSE, E: { N: 'W', S: 'E', E: 'N', W: 'S' }, W: { N: 'E', S: 'W', E: 'S', W: 'N' } };

export function createBatisseur(ch, rng, quartier = 1, { etages = null, zone0 = 1, commerces = 9 } = {}) {   // commerces : meubles à fouiller, au plus, dans une boutique
  const { lire, poser, remplir, unDe, conteneur } = ch, liste = [], niveaux = [], zones = [];
  const place = etages && { c: 1, r: etages[0] + LOIN, h: 0, fin: etages[1] - 1 };   // rangement des étages, en lignes
  if (etages) remplir(0, etages[0], 1e4, etages[1] - etages[0], VIDE);
  function reserver(w, h) {
    if (!place) return null;
    if (place.c + w >= ch.largeur() - 1) { place.c = 1; place.r += place.h + ENTRE; place.h = 0; }
    if (place.r + h > place.fin) return null;
    const o = [place.c, place.r]; place.c += w + ENTRE; place.h = Math.max(place.h, h); return o;
  }

  function choisir(o, w, p, tirage) {
    const cles = [o.type, ...(o.genres || [])], ok = PLANS.filter(q => q.pour.some(k => cles.includes(k)));
    const exact = ok.filter(q => q.taille[1] === p && (q.taille[0] === w || (q.elargir && q.taille[0] < w))), l = exact.length ? exact : ok.filter(q => q.taille[0] <= w && q.taille[1] <= p);
    const note = q => { const g = new Set([].concat(q.niveaux[0]).flatMap(n => n.pieces.map(k => k[0]))); return (o.genres || []).reduce((s, k) => s + (g.has(k) ? 1 : 0) + (q.pour.includes(k) ? 1 : 0), 0) + (o.haut > 1 ? (q.niveaux[1] ? 3 : 0) : q.bas ? 1 : 0) + tirage() * 2.6; };
    return (l.length ? l : PLANS.filter(q => q.taille[0] <= w && q.taille[1] <= p)).map(q => [note(q) + q.taille[0] * q.taille[1] * .001, q]).sort((a, b) => b[0] - a[0])[0]?.[1] || PLANS.find(q => q.id === 'caravane');
  }
  // Un niveau du plan à la bonne largeur : colonnes doublées (elargir), jetons remplacés.
  function tailler(plan, niv, w, p, change) {
    const g = niv.g.map(l => l.map(k => change[k] || k)), pieces = niv.pieces.map(q => q.slice()), tapis = (niv.tapis || []).map(q => q.slice()), rang = (plan.elargir && plan.elargir[niv.rang]) ?? w - 1;
    for (let n = 0; g[0].length < w; n++) {
      const k = Array.isArray(rang) ? rang[n % rang.length] : rang, fin = k >= g[0].length;
      for (const l of g) l.splice(k + 1, 0, fin ? '..' : l[k]); for (const q of [...pieces, ...tapis]) { if (q[1] > k + (fin ? 9 : 0)) q[1]++; else if (q[1] + q[3] > k || fin) q[3]++; }
    }
    while (g.length < p) { g.push(g[0].map(() => '..')); for (const q of pieces) if (q[2] + q[4] === g.length - 1) q[4]++; }
    return { g, pieces, tapis, dos: niv.dos || {} };
  }

  // Pose un niveau dans la grille. porte, arriere : seulement au rez-de-chaussée. Renvoie le bâtiment et ses escaliers (repère du plan).
  function construire(B, niv, { miroir, porte = null, arriere = null, portes = [], vitres, maximum, tirage }) {
    const [c0, r0, c1, r1] = B.rect, { g } = niv, p = g.length, w = g[0].length, T_ = TOURNE[B.face], cote = k => T_[miroir && (k === 'E' || k === 'W') ? OPPOSE[k] : k];
    const point = (x, y) => { if (miroir) x = w - x; return B.face === 'S' ? [c0 + 1 + x, r0 + 1 + y] : B.face === 'N' ? [c1 - 1 - x, r1 - 1 - y] : B.face === 'E' ? [c0 + 1 + y, r1 - 1 - x] : [c1 - 1 - y, r0 + 1 + x]; };
    const boite = (x, y, l, q) => { const [a, b] = point(x, y), [c, d] = point(x + l, y + q); return [Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)]; }, laCase = (x, y) => boite(x, y, 1, 1).slice(0, 2);
    const jeton = (x, y) => (x < 0 || y < 0 || x >= w || y >= p ? '##' : g[y][x]), vide = (x, y) => jeton(x, y) === '..', mur = (x, y) => jeton(x, y) === '##', melange = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(tirage() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    remplir(c0, r0, c1 - c0, r1 - r0, CLOISON); remplir(c0 + 1, r0 + 1, c1 - c0 - 2, r1 - r0 - 2, CARRELAGE);
    B.pieces = niv.pieces.map(([genre, x, y, l, q, nom]) => { const [a, b, d, e] = boite(x, y, l, q); return { genre, rect: [a, b, a + d, b + e], ...(nom && { nom }) }; }); B.tapis = niv.tapis.map(([x, y, l, q, sorte]) => { const [c, r, a, b] = boite(x, y, l, q); return { c, r, l: a, p: b, sorte }; });
    // ---------- les blocs : jetons identiques qui se touchent ----------
    const blocs = [], fait = new Set();
    for (let y = 0; y < p; y++) for (let x = 0; x < w; x++) {
      const j = g[y][x]; if (j === '..' || fait.has(x + ',' + y)) continue;
      if (j === '##') { const q = laCase(x, y); poser(...q, CLOISON); B.cloisons.push(q); continue; }
      if (j === '[]') { const q = laCase(x, y), enX = !mur(x - 1, y) || !mur(x + 1, y); B.passages.push([...q, (enX ? cote('E') : cote('S')) === 'E' || (enX ? cote('E') : cote('S')) === 'W' ? 'EW' : 'NS']); continue; }
      let l = 1, q = 1; while (x + l < w && g[y][x + l] === j && !fait.has(x + l + ',' + y)) l++; while (y + q < p && g[y + q].slice(x, x + l).every(k => k === j)) q++;
      for (let b = 0; b < q; b++) for (let a = 0; a < l; a++) fait.add(x + a + ',' + (y + b));
      blocs.push({ j, x, y, l, q });
    }
    const dehors = ({ x, y, l, q }, k) => { const o = []; if (k === 'N' || k === 'S') for (let i = 0; i < l; i++) o.push([x + i, k === 'N' ? y - 1 : y + q]); else for (let i = 0; i < q; i++) o.push([k === 'W' ? x - 1 : x + l, y + i]); return o; };
    const libreDevant = (b, k) => { const o = dehors(b, OPPOSE[k]).filter(q => vide(...q)), m = [b.x + (b.l - 1) / 2, b.y + (b.q - 1) / 2]; return o.sort((u, v) => Math.hypot(u[0] - m[0], u[1] - m[1]) - Math.hypot(v[0] - m[0], v[1] - m[1]))[0]; };
    function adosser(b, sorte) {
      const voulu = niv.dos[b.j] || niv.dos[b.j.toLowerCase()], lit = COUCHES.has(sorte), long = b.l !== b.q, cotes = !long || lit === (b.l < b.q) ? ['N', 'S'] : ['W', 'E'], bons = long ? cotes : ['N', 'W', 'E', 'S'];
      if (voulu && bons.includes(voulu)) return voulu;
      const l = bons.filter(k => dehors(b, k).every(q => mur(...q))); return l.find(k => libreDevant(b, k)) || l[0] || bons[0];
    }
    // ---------- escaliers ----------
    const marches = {};
    for (const b of blocs) {
      const s = { es: 'monte', tr: 'tremie', tc: 'trappe' }[b.j]; if (!s) continue; const [c, r, l, q] = boite(b.x, b.y, b.l, b.q); b.pris = true; remplir(c, r, l, q, MOBILIER);
      if (s === 'trappe') { const a = adosser(b), k = libreDevant(b, a) ? a : COTES.find(z => libreDevant(b, z)) || a, d = libreDevant(b, k); marches.trappe = { haut: [b.x, b.y], pied: d }; B.escaliers.push({ sorte: s, c, r, l, p: q, vers: cote(k) }); continue; }
      const enX = b.l > 1 || (s === 'tremie' && niv.sens === 'x'), [a, z] = enX ? [[b.x - 1, b.y], [b.x + b.l, b.y]] : [[b.x, b.y - 1], [b.x, b.y + b.q]];
      // l'escalier part de la case libre ; la trémie débouche sur la case où il arrive
      const auBout = s === 'tremie' ? (niv.arrivee && niv.arrivee[0] === a[0] && niv.arrivee[1] === a[1]) : !vide(...z), pied = auBout ? a : z, sens = cote(s === 'tremie' ? (auBout ? (enX ? 'W' : 'N') : enX ? 'E' : 'S') : auBout ? (enX ? 'E' : 'S') : enX ? 'W' : 'N');
      marches[s] = { pied, haut: auBout ? [b.x + b.l - 1, b.y + b.q - 1] : [b.x, b.y], enX }; B.escaliers.push({ sorte: s, c, r, l, p: q, vers: sens });
    }
    // ---------- portes et fenêtres ----------
    const ouvrir = (k, i) => { const [x, y] = k === 'N' ? [i, -1] : k === 'S' ? [i, p] : k === 'W' ? [-1, i] : [w, i], q = laCase(x, y); poser(...q, CARRELAGE); B.portes.push([...q, cote(k)]); };
    if (porte !== null) ouvrir('S', porte); if (arriere !== null) Array.isArray(arriere) ? ouvrir(...arriere) : ouvrir('N', arriere); for (const q of portes) ouvrir(...q);
    const porteEn = ([c, r]) => B.portes.some(o => Math.abs(o[0] - c) + Math.abs(o[1] - r) < 2), derriere = new Map();
    for (const b of blocs) if (!b.pris) { let d = JETONS[b.j.toLowerCase()]; b.dos = adosser(b, d[0]); const vu = cote(b.dos), petit = PLUS_BAS[b.j.toLowerCase()]; if (petit && b.l * b.q === 1 && (vu === 'S' || vu === 'E')) { b.j = petit; d = JETONS[petit]; } b.sorte = d[0]; b.fouille = d[1]; for (let y = b.y; y < b.y + b.q; y++) for (let x = b.x; x < b.x + b.l; x++) derriere.set(x + ',' + y, b); } else for (let y = b.y; y < b.y + b.q; y++) for (let x = b.x; x < b.x + b.l; x++) derriere.set(x + ',' + y, b);
    if (B.etage !== -1) for (const k of COTES) if (vitres.includes(cote(k))) {
      const n = k === 'N' || k === 'S' ? w : p, vitrine = B.enseigne && k === 'S'; let dernier = -9;
      for (let i = 0; i < n; i++) {
        const [x, y] = k === 'N' ? [i, 0] : k === 'S' ? [i, p - 1] : k === 'W' ? [0, i] : [w - 1, i], q = laCase(...{ N: [x, -1], S: [x, p], W: [-1, y], E: [w, y] }[k]), b = derriere.get(x + ',' + y);
        if (i - dernier < 2 || mur(x, y) || porteEn(q) || (b && (b.pris || JETONS[b.j.toLowerCase()][2] || (b.dos !== k && b.q > 1 && b.l > 1)))) continue;
        if (tirage() > (vitrine ? .95 : b && b.sorte === 'evier' ? .9 : .6)) continue;
        dernier = vitrine ? i - 1 : i; if (B.etage === undefined) poser(...q, GRILLAGE); B.fenetres.push([...q, cote(k)]); if (b && b.dos === k) b.fen = true;
      }
    }
    // ---------- meubles ----------
    const aFouiller = []; for (const b of blocs) if (!b.pris) {
      const [c, r, l, q] = boite(b.x, b.y, b.l, b.q); remplir(c, r, l, q, MOBILIER);
      b.m = { sorte: b.sorte, c, r, l, p: q, dos: cote(b.dos), v: Math.floor(tirage() * 97) }; if (b.fen) b.m.fen = true;
      if (dehors(b, b.dos).every(([x, y]) => x >= 0 && y >= 0 && x < w && y < p && mur(x, y))) b.m.mince = true;
      B.meubles.push(b.m); if (b.fouille && libreDevant(b, b.dos)) aFouiller.push(b);
    }
    const fouiller = (b, sorte) => {
      const d = libreDevant(b, b.dos), k = b.dos, q = [Math.min(Math.max(d[0], b.x), b.x + b.l - 1), Math.min(Math.max(d[1], b.y), b.y + b.q - 1)], [c, r] = laCase(...q), [dx, dy] = DIR[cote(k)], m = b.m;
      const f = conteneur(sorte, c + .5 - dx * .55, r + .5 - dy * .55, { meuble: true }); m.fouille = f.id; f.dedans = true; f.dos = m.dos; f.pied = [(m.c + m.l / 2) * 48, (m.r + m.p / 2) * 48];
      if (sorte === 'casierArmes' || sorte === 'caisseArmes') f.arme = tirer(rng, quartier); B.fouilles.push(f); return f;
    };
    melange(aFouiller).sort((a, b) => TOUJOURS.has(b.fouille) - TOUJOURS.has(a.fouille)).slice(0, maximum).forEach(b => fouiller(b, b.fouille));
    B.libres = []; for (let y = 0; y < p; y++) for (let x = 0; x < w; x++) if (vide(x, y) || jeton(x, y) === '[]') B.libres.push(laCase(x, y));
    // une arme cachée : un casier (ou une caisse cadenassée) prend la place d'un petit meuble
    const cacher = () => {
      const l = blocs.filter(b => b.m && CEDENT.has(b.j) && b.l === 1 && b.q === 1 && !b.fen && b.m.fouille === undefined && cote(b.dos) !== 'S' && cote(b.dos) !== 'E' && libreDevant(b, b.dos)); if (!l.length) return false;
      const b = l[Math.floor(tirage() * l.length)], casier = tirage() < .5; b.m.sorte = casier ? 'casier' : 'caisseBois'; fouiller(b, casier ? 'casierArmes' : 'caisseArmes'); return true;
    };
    return { marches, centre: q => { const [c, r] = laCase(...q); return [(c + .5) * 48, (r + .5) * 48]; }, cacher };
  }

  // Un passage entre deux niveaux : a, d'où l'on monte ; b, où l'on arrive. { zone, pied [x, y], vers (la première marche) [x, y] }
  function relier(a, b, monter, descendre, trappe = false) {
    const un = (d, v, [verbe, nom, bref]) => { const x = d.marche[0] - d.pied[0], y = d.marche[1] - d.pied[1], k = 17 / (Math.hypot(x, y) || 1); return conteneur('escalier', (d.pied[0] + x * k) / 48, (d.pied[1] + y * k) / 48, { nom, verbe, bref, zone: d.zone, versZone: v.zone, vers: v.pied.slice(), pied: d.pied.slice(), pente: d.pente, haut: bref === 'MONTER', dedans: true, maison: true }); };
    // on monte la première volée, puis l'on sort du plancher de l'étage : à la même place si c'est la même cage, à l'autre bout si c'est une trappe
    const L = Math.hypot(a.marche[0] - a.pied[0], a.marche[1] - a.pied[1]), k = trappe ? .4 : .35, demi = 22; a.pente = { debut: 24, fond: 24 + k * L, haut: ETAGE_H * k, demi }; b.pente = { debut: 24, fond: trappe ? 58 : L - a.pente.fond, haut: ETAGE_H * (k - 1), demi };
    un(a, b, monter); un(b, a, descendre);
  }

  // plan : le sien, tout dessiné (lieux/dedans.js), avec miroir s'il est retourné ; rien ne s'y fouille.
  function batir({ type, c0, r0, w, h, face, genres = null, enseigne = null, couleur = null, haut = 1, arriere = true, vitres = 'NSEW', plan: donne = null, miroir: retourne = false }) {
    const enX = face === 'N' || face === 'S', W = (enX ? w : h) - 2, P = (enX ? h : w) - 2, tirage = graine(Math.floor(rng() * 4294967296)), rect = [c0, r0, c0 + w, r0 + h];
    const neuf = plus => ({ type, plan: plan.id, rect, face, haut, couleur: B0.couleur, toit: B0.toit, style: B0.style, portes: [], fenetres: [], cloisons: [], passages: [], pieces: [], tapis: [], meubles: [], escaliers: [], fouilles: [], libres: [], enseigne, ...plus });
    const plan = donne || choisir({ type, genres, haut }, W, P, tirage), B0 = { couleur: couleur || unDe(MURS[type]), toit: unDe(TOITS), style: Math.floor(tirage() * 1e6) }, miroir = donne ? retourne : tirage() < .35, sansButin = !!donne || (!enseigne && !BUTIN_MAISONS.actif);
    // ---------- quels niveaux ? ----------
    const monte = [], unSeul = (k, n) => ({ ...(Array.isArray(n) ? n[Math.floor(tirage() * n.length)] : n), rang: k });
    for (let k = 1; k < haut && plan.niveaux[k]; k++) { const o = reserver(w, h); if (!o) break; monte.push({ etage: k, o, niv: unSeul(k, plan.niveaux[k]) }); }
    let cave = null; if (plan.niveaux[-1] && tirage() < PART_CAVE) { const o = reserver(w, h); if (o) cave = { etage: -1, o, niv: unSeul(-1, plan.niveaux[-1]) }; }
    const sans = plan.sans || {}, change = (etages_, caves) => ({ ...(etages_ ? {} : { es: sans.es || '..' }), ...(caves ? {} : { tc: sans.tc || '..' }) });
    const B = neuf(donne ? { dedale: true, fermee: 1e-9 } : {}), maximum = sansButin ? 0 : enseigne ? commerces : FOUILLES.maison, bas = construire(B, tailler(plan, unSeul(0, plan.niveaux[0]), W, P, change(monte.length, cave)), { miroir, porte: W > plan.taille[0] && plan.elargir ? decaler(plan, plan.porte, W) : plan.porte, arriere: !arriere ? null : typeof plan.arriere === 'number' && W > plan.taille[0] && plan.elargir ? decaler(plan, plan.arriere, W) : plan.arriere, portes: plan.portes, vitres, maximum, tirage });
    liste.push(B); let dessous = { zone: 0, ...bas }; const faits = [bas];
    const poserNiveau = ({ etage, o: [a, b], niv }, dernier, arrivee) => {
      const N = neuf({ rect: [a, b, a + w, b + h], etage, parent: B, enseigne: null, zone: zone0 + zones.length }); zones.push({ id: etage < 0 ? 'cave' : 'etage', nom: etage < 0 ? 'LA CAVE' : etage > 1 ? 'LE DEUXIÈME ÉTAGE' : 'L’ÉTAGE', rect: N.rect, noir: etage < 0, maison: true, de: B.rect });
      const n = tailler(plan, niv, W, P, etage < 0 ? {} : change(!dernier, false)); if (arrivee) { n.arrivee = arrivee.haut; n.sens = arrivee.enX ? 'x' : 'y'; }
      const f = construire(N, n, { miroir, vitres: 'NSEW', maximum: sansButin ? 0 : FOUILLES.niveau, tirage }); niveaux.push(N); faits.push(f); return { zone: N.zone, ...f };
    };
    monte.forEach((k, i) => {
      const e = dessous.marches.monte, la = poserNiveau(k, i === monte.length - 1, e);
      relier({ zone: dessous.zone, pied: dessous.centre(e.pied), marche: dessous.centre(e.haut) }, { zone: la.zone, pied: la.centre(e.haut), marche: la.centre(e.pied) }, ['Monter à', i ? 'l’étage du dessus' : 'l’étage', 'MONTER'], ['Descendre', i ? 'à l’étage du dessous' : 'au rez-de-chaussée', 'DESCENDRE']); dessous = la;
    });
    if (cave) {
      const t = bas.marches.trappe, la = poserNiveau(cave, false, null), e = la.marches.monte;
      relier({ zone: la.zone, pied: la.centre(e.pied), marche: la.centre(e.haut) }, { zone: 0, pied: bas.centre(t.pied), marche: bas.centre(t.haut) }, ['Remonter au', 'rez-de-chaussée', 'MONTER'], ['Descendre à', 'la cave', 'DESCENDRE'], true);
    }
    if (!enseigne && !sansButin && tirage() < PART_CASIER) for (const f of faits.slice().reverse()) if (f.cacher()) break;   // le plus loin de la porte : à la cave, sinon à l'étage
    return B;
  }
  const decaler = (plan, k, W) => { const l = [].concat(plan.elargir[0]); for (let n = 0; n < W - plan.taille[0]; n++) if (l[n % l.length] < k) k++; return k; };
  return { batir, liste, niveaux, zones: (rect, id, nom) => [{ id, nom, rect, noir: false }, ...zones], lesZones: zones, lignes: () => (zones.length ? place.r + place.h + 1 : etages[0] + 1) };
}

// Ceux qui sont restés dedans : un bâtiment sur deux n'est pas vide ; certains font le mort. Pas de géant (il ne passerait pas la porte), personne près du départ.
export function habiter(rng, liste, zombies, espece, [x, y], T = 48) {
  for (const m of liste) {
    const { rect } = m.parent || m; if (Math.hypot((rect[0] + rect[2]) / 2 * T - x, (rect[1] + rect[3]) / 2 * T - y) < 12 * T) continue;
    const l = m.libres.filter(([c, r]) => !m.portes.some(p => Math.hypot(p[0] - c, p[1] - r) < 2)), n = rng() < .4 || !l.length ? 0 : 1 + (rng() < .45 ? 1 : 0) + (!m.parent && m.pieces.length > 2 ? 1 : 0);
    for (let i = 0; i < n; i++) { const [c, r] = l[Math.floor(rng() * l.length)], t = espece(); zombies.push({ x: (c + .5) * T, y: (r + .5) * T, type: t === 'brute' ? 'zombie' : t, ang: rng() * Math.PI * 2, gisant: rng() < .4 }); }
  }
}
// Le bâtiment (ou l'étage, ou la cave) où se trouve ce point [unités], ou null.
export function chezQui(map, x, y) {
  if (!map.interieurs) return null; const c = x / map.tile, r = y / map.tile, la = ({ rect: [a, b, d, e] }) => c > a && c < d && r > b && r < e;
  return map.interieurs.find(la) || (map.niveaux && map.niveaux.find(la)) || null;
}
// Un bâtiment sans courant (b.noir, tiré par lieux.js), ses étages compris : il y fait noir à toute heure, comme à la cave.
export const sansLumiere = b => !!b && !!(b.noir || (b.parent && b.parent.noir));
// b est-il enfermé dans un bâtiment d'où a ne le voit pas ? (un mur, une porte ou une vitre entre les deux ; une brèche laisse voir)
export function cloitre(map, a, b) {
  const chez = chezQui(map, b.x, b.y); if (!chez || chez === chezQui(map, a.x, a.y)) return false; if (chez.masse) return true;
  const T = map.tile, n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12);
  for (let i = 1; i < n; i++) { const t = map.grid[Math.floor((a.y + (b.y - a.y) * i / n) / T) * map.cols + Math.floor((a.x + (b.x - a.x) * i / n) / T)]; if (t === CLOISON || t === PORTE || t === VITRE) return true; }
  return false;
}
// Tous les niveaux d'une carte, étages et caves compris.
export const tousNiveaux = map => [...(map.interieurs || []), ...(map.niveaux || [])];
