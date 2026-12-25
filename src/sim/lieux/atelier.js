// De quoi bâtir un lieu (places.js) ou un passage (passages.js) sans se soucier d'où il tombe : ses cases vont de 0 à w − 1 et de 0 à h − 1, et
// l'atelier les pose dans la carte, retournées de gauche à droite (mx) ou de haut en bas (my) si l'assembleur (lieux.js) le veut. Pur.
//   creerAtelier({ ch, B, rng, plan, quartier, carte, barils, zombies, toits, dessous, gros }) → ouvrir({ ox, oy, w, h, mx, my, id }) → L
//   plan.objets [{ sorte, c, r, l, p, vers, … }] : ce que dessine render/lieux.js, dans le repère du plan ; plan.grilles, palissades, sacs [[c, r]] ;
//   plan.piles : les conteneurs du port ; plan.lieux : les lieux et leurs points utiles (pour elements/lieux.js) ; plan.butins : les pièces de butin (L.garnir).
//   Ce qui traîne dehors est rare (EPARS) : le butin est dans des pièces à lui, à l'écart du chemin (detours.js).
import { T, ARBRE, CARRELAGE, DIR, EAU, GRILLAGE, HAIE, HERBE, MARITIME, MOBILIER, MUR, PALISSADE, PAVE, RAYON, RIDEAU, ROUTE, SAC, SOL, TROTTOIR, VIDE } from '../chantier.js';
import { COMMERCE_PIECES } from '../interieurs.js';
import { tirer } from '../inventaire.js';
import { GROS } from '../chaos.js';

export { ARBRE, CARRELAGE, EAU, GRILLAGE, HAIE, HERBE, MARITIME, MOBILIER, MUR, PALISSADE, PAVE, RAYON, ROUTE, SAC, SOL, T, TROTTOIR, VIDE };
export const NIVEAU = 80, Z_TOIT = 132, H_BRIQUE = 10;
export const EPARS = { caisse: .3, soin: .4, arme: .3, munitions: .6, voiture: .1 };   // part des caisses posées dans les lieux qui y sont vraiment ; des voitures dont le coffre s'ouvre
const MIROIR_X = { E: 'W', W: 'E', N: 'N', S: 'S' }, MIROIR_Y = { N: 'S', S: 'N', E: 'E', W: 'W' };
const TEINTES = ['#a5402f', '#2f5d7c', '#c9862b', '#4b7a5a', '#8a8f94', '#6d4a7a', '#b5552f', '#3c6e8f'];
const BRIQUES = ['#8e4a3a', '#7d3f33', '#9a5744', '#86503f'], BARDAGES = ['#a9a08a', '#8b9a94', '#b5a27c', '#94877a', '#a7b0ae'];
const LIBRES = [ROUTE, PAVE, HERBE, SOL, TROTTOIR];
// Les enseignes : [nom, couleur du bandeau]
const ENSEIGNES = {
  epicerie: [['GROCERY', '#2f6b47'], ['FRESH FOODS', '#2f6b47']], superette: [['CORNER MARKET', '#2f6b47'], ['MINI MART', '#a33a2c']], bar: [['THE RUSTY NAIL', '#5a3a22'], ['BAR & GRILL', '#7a2230']], alcool: [['LIQUORS', '#7a2230']],
  drugstore: [['PHARMACY', '#2c6a5a'], ['DRUGS', '#a33a2c']], laverie: [['LAUNDROMAT', '#2c5a7a'], ['COIN WASH', '#2c5a7a']], diner: [['DINER', '#a33a2c'], ['ALL DAY DINER', '#7a2230']], armurerie: [['GUNS · AMMO', '#4a3a2a']],
  quincaillerie: [['HARDWARE', '#b5552f']], cafe: [['COFFEE HOUSE', '#5a3a22'], ['DONUTS', '#b5552f']], banque: [['SAVINGS BANK', '#2f3f55']], centre: [['COMMUNITY CENTER', '#2c4a63']], entrepot: [['HARBOR STORAGE', '#33291f'], ['BAY FREIGHT', '#33291f']],
};

export function creerAtelier(o) {
  const { ch, B, rng, plan, quartier, carte, barils, zombies, toits, dessous, gros, marques, roads, souterrain } = o, { lire, poser, remplir, conteneur, alea, unDe, buildings } = ch;
  return function ouvrir({ ox, oy, w, h, mx = false, my = false, id = '' }) {
    const X = (c, l = 1) => (mx ? ox + w - c - l : ox + c), Y = (r, p = 1) => (my ? oy + h - r - p : oy + r);
    const cote = k => { if (mx) k = MIROIR_X[k]; return my ? MIROIR_Y[k] : k; }, en = (c, r) => lire(X(c), Y(r));
    const tour = (c, r, l, p, f) => { for (let b = 0; b < p; b++) for (let a = 0; a < l; a++) f(X(c + a), Y(r + b), a, b); };
    const chacun = (c, r, l, p, t, liste) => tour(c, r, l, p, (a, b) => { if (!LIBRES.includes(lire(a, b))) return; poser(a, b, t); if (liste) liste.push([a, b]); });
    const noter = q => { q.lieu = id; q.p = q.p || {}; q.cases = q.cases || []; plan.notes.push(q); return q; };
    const libreDe = b => { const l = b.libres.filter(([c, r]) => !b.portes.some(d => Math.abs(d[0] - c) + Math.abs(d[1] - r) < 3) && !plan.notes.some(n => Object.values(n.p).some(k => Math.floor(k[0]) === c && Math.floor(k[1]) === r))); return l.length ? unDe(l) : b.libres[0]; };
    const L = {
      id, w, h, rng, alea, unDe, quartier, carte, X, Y, cote, en, si: p => rng() < p,
      sol: (t, c, r, l = 1, p = 1) => remplir(X(c, l), Y(r, p), l, p, t),
      // un point en cases (à virgule) du lieu, dans la carte
      point: (c, r) => [mx ? ox + w - c : ox + c, my ? oy + h - r : oy + r],
      // ce qui ferme : haie, grillage, palissade, sacs, muret
      haie: (c, r, l = 1, p = 1) => chacun(c, r, l, p, HAIE), grille: (c, r, l = 1, p = 1) => chacun(c, r, l, p, GRILLAGE, plan.grilles), palissade: (c, r, l = 1, p = 1) => chacun(c, r, l, p, PALISSADE, plan.palissades),
      sacs: (c, r, l = 1, p = 1) => chacun(c, r, l, p, SAC, plan.sacs), muret: (c, r, l = 1, p = 1) => chacun(c, r, l, p, MUR),
      // le tour du lieu, percé là où l'on entre et sort, et des brèches [côté, début, longueur] par où viendra la horde
      bord(sorte, { e, s, h: H = h, large = 5, breches = [] }) {
        L.breches = breches; const f = L[sorte], ouvert = (k, i) => breches.some(([b, d, n]) => b === k && i >= d && i < d + n), d = large >> 1;
        for (let c = 0; c < w; c++) { if (!ouvert('N', c)) f(c, 0); if (!ouvert('S', c)) f(c, H - 1); }
        for (let r = 1; r < H - 1; r++) { if (Math.abs(r - e) > d && !ouvert('W', r)) f(0, r); if (Math.abs(r - s) > d && !ouvert('E', r)) f(w - 1, r); }
      },
      arbre: (c, r) => { if (LIBRES.includes(en(c, r))) ch.arbre(X(c), Y(r)); },
      arbres(l) { for (const [c, r] of l) L.arbre(c, r); },
      lampe: (c, r) => { const [x, y] = L.point(c + .5, r + .5); if (LIBRES.includes(en(c, r))) ch.lamps.push({ x: x * T, y: y * T }); },
      // Voiture sur (c, r) et la case d'à côté : à droite, ou dessous si debout. Renvoie son rang, −1 si la place manque.
      voiture(c, r, debout = false, plus = {}) {
        const [x, y] = debout ? L.point(c + .5, r + 1) : L.point(c + 1, r + .5), n = ch.voiture(x, y, !debout, rng() < .5 ? 1 : -1, plus.couleur, plus.fouille ?? rng() < EPARS.voiture, plus.modele); if (n < 0) return n;
        const q = ch.cars[n].coffre; if (plus.alarme) { ch.cars[n].antivol = true; if (q !== undefined) { ch.conteneurs[q].antivol = true; ch.conteneurs[q].alarme = 0; } } if (plus.police) plan.police.push(n); return n;
      },
      conteneur: (sorte, c, r, plus = {}) => { const [x, y] = L.point(c + .5, r + .5); return conteneur(sorte, x, y, plus); },
      caisse: (c, r) => (rng() < EPARS.caisse ? L.conteneur('caisse', c, r) : null), soin: (c, r, plus) => (rng() < EPARS.soin ? L.conteneur('caisse', c, r, { nom: 'la trousse de secours', butin: [{ k: 'bandage', n: 1 }, { k: 'pansement', n: alea(1, 2) }], ...plus }) : null),
      munitions: (c, r, plus) => (rng() < EPARS.munitions ? L.conteneur('munitions', c, r, plus) : null), arme: (c, r, mieux = 0, plus = {}) => (rng() < EPARS.arme ? L.conteneur('caisseArmes', c, r, { arme: L.tirer(mieux), ...plus }) : null), tirer: mieux => tirer(rng, quartier + mieux),
      // le coffre d'un lieu : mieux garni, toujours un peu à l'écart
      coffre: (c, r) => L.conteneur('caisseArmes', c, r, { arme: L.tirer(2) }),
      // Une pièce de butin : le lot [[sorte, plus]] posé par terre dans ce bâtiment, bien en vue, au plus loin de sa porte ; pièce : seulement dans ce rectangle.
      garnir(b, lot, dans = b.rect, nom = b.nom) {
        const d = b.portes[0] || [b.rect[0], b.rect[1]], loin = (q, o) => Math.max(Math.abs(q[0] - o[0]), Math.abs(q[1] - o[1])), l = L.melange(b.libres.filter(([c, r]) => c >= dans[0] && r >= dans[1] && c < dans[2] && r < dans[3] && lire(c, r) === CARRELAGE && !b.portes.some(o => loin(o, [c, r]) < 2) && !b.passages.some(o => loin(o, [c, r]) < 2))).sort((u, v) => loin(v, d) - loin(u, d)), pris = [];
        for (const ecart of [2, 1]) for (const q of l) if (pris.length < lot.length && !pris.some(o => loin(o, q) < ecart)) pris.push(q);
        pris.forEach(([c, r], i) => conteneur(lot[i][0], c + .5, r + .5, { ...lot[i][1], dedans: true })); if (pris.length) plan.butins.push({ nom, rect: dans.slice(), n: pris.length }); return pris.length;
      },
      baril: (c, r) => { const [x, y] = L.point(c + .5, r + .5); barils.push([x * T, y * T]); },
      // un zombie qui a sa place : il ne compte pas dans ceux qu'on sème
      zombie: (c, r, type = 'zombie', plus = {}) => { const [x, y] = L.point(c + .5, r + .5); zombies.push({ x: x * T, y: y * T, type, ang: rng() * Math.PI * 2, fixe: true, ...plus }); },
      // un pillard à son poste (pillards.js), tourné vers l'entrée ; ronde : jusqu'où il va et revient
      pillard: (c, r, arme = 'pistol', ronde = null) => { const p = L.point(c + .5, r + .5).map(v => v * T); zombies.push({ x: p[0], y: p[1], type: 'pillard', ang: mx ? 0 : Math.PI, arme, ronde: ronde && [p.slice(), L.point(ronde[0] + .5, ronde[1] + .5).map(v => v * T)], toit: 0, fixe: true }); },
      camp: carte === 'tripledeckers' && id.endsWith(':barrage'),
      dormeur: (c, r) => L.zombie(c, r, 'zombie', { gisant: true }), mort: (c, r) => L.zombie(c, r, 'zombie', { mort: true }),
      // Une chose à dessiner (render/lieux.js). plein : le type de ses cases (0 : on marche dessus) ; vers : d'où on la regarde.
      objet(sorte, c, r, l = 1, p = 1, { plein = MOBILIER, vers = 'S', ...plus } = {}) {
        if (plein) tour(c, r, l, p, (a, b) => { const k = lire(a, b); if (plein !== EAU) dessous.push([a, b, LIBRES.includes(k) ? k : SOL]); poser(a, b, plein); });
        const q = { sorte, c: X(c, l), r: Y(r, p), l, p, vers: cote(vers), n: Math.floor(rng() * 1e6), ...plus }; plan.objets.push(q); return q;
      },
      // Gros débris du chaos (sim/chaos.js), posés exprès : quart de tour q, 0 : couché de gauche à droite.
      gros(sorte, c, r, q = 0) {
        const [a, b, haut] = GROS[sorte], l = q & 1 ? b : a, p = q & 1 ? a : b; let bon = true; tour(c, r, l, p, (x, y) => { if (!LIBRES.includes(lire(x, y))) bon = false; }); if (!bon) return null;
        tour(c, r, l, p, (x, y) => { dessous.push([x, y, lire(x, y)]); poser(x, y, haut ? RAYON : MOBILIER); });
        const d = { sorte, c: X(c, l), r: Y(r, p), lc: l, pr: p, q: q & 1 ? (my ? 4 - q : q) : mx ? 2 - q : q, n: Math.floor(rng() * 1e6), l: a, p: b }; gros.push(d); return d;
      },
      // Pile de n conteneurs du port, l × p cases.
      pile: (c, r, l, p, n = 1) => { const q = { c: X(c, l), r: Y(r, p), l, p, n, teintes: Array.from({ length: n }, () => unDe(TEINTES)) }; remplir(q.c, q.r, l, p, MARITIME); plan.piles.push(q); return q; },
      // ---------- bâtiments ----------
      batir({ c, r, l, p, face = 'S', ...plus }) { return B.batir({ c0: X(c, l), r0: Y(r, p), w: l, h: p, face: cote(face), ...plus }); },
      // Un bâtiment qui fait toute la carte (dedans.js) : son plan est déjà dessiné, l'entrée à gauche du lieu, la sortie à droite.
      grand: ({ c, r, l, p, ...plus }) => B.batir({ c0: X(c, l), r0: Y(r, p), w: l, h: p, face: cote('S'), type: 'boutique', haut: 2, miroir: my ? !mx : mx, ...plus }),
      melange: liste => { const q = liste.slice(); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } return q; },
      // Une maison du coin : bardage à étages dans les triple-deckers et le centre, pavillon ailleurs.
      maison(c, r, l, p, face = 'S', plus = {}) {
        const ville = carte === 'tripledeckers' || carte === 'downtown' || carte === 'port', beau = !ville && l * p > 60 && rng() < .5;
        return L.batir({ c, r, l, p, face, type: beau ? 'bourgeois' : 'pavillon', haut: ville ? (rng() < .7 ? 3 : 1) : beau ? 2 : 1, genres: unDe([['salon', 'cuisine'], ['cuisine', 'chambre'], ['salon', 'chambre', 'bains'], ['chambre', 'garage']]), couleur: ville ? unDe(BARDAGES) : null, ...plus });
      },
      boutique(sorte, c, r, l, p, face = 'S', plus = {}) {
        const m = L.batir({ c, r, l, p, face, type: 'boutique', genres: COMMERCE_PIECES[sorte] || [sorte], enseigne: unDe(ENSEIGNES[sorte] || [[sorte.toUpperCase(), '#33291f']]), couleur: carte === 'suburbs' ? null : unDe(BRIQUES), ...plus }); m.lieu = sorte; return m;
      },
      // Une porte de plus dans ce bâtiment, du côté k, au plus près de la colonne (ou rangée) i du lieu ; la case derrière doit être libre.
      porte(b, k, i) {
        const v = cote(k), [dx, dy] = DIR[v], [c0, r0, c1, r1] = b.rect, enX = dy !== 0, vise = enX ? X(i) : Y(i), l = [];
        for (let j = (enX ? c0 : r0) + 1; j < (enX ? c1 : r1) - 1; j++) {
          const c = enX ? j : dx < 0 ? c0 : c1 - 1, q = enX ? (dy < 0 ? r0 : r1 - 1) : j; if (lire(c - dx, q - dy) !== CARRELAGE || !LIBRES.includes(lire(c + dx, q + dy)) || b.portes.some(o => Math.abs(o[0] - c) + Math.abs(o[1] - q) < 2)) continue; l.push([Math.abs(j - vise), c, q]);
        }
        if (!l.length) return null; l.sort((a, z) => a[0] - z[0]); const [, c, q] = l[0]; b.fenetres = b.fenetres.filter(o => o[0] !== c || o[1] !== q); poser(c, q, CARRELAGE); const d = [c, q, v]; b.portes.push(d); return d;
      },
      // Immeuble de brique, fermé, dont on gagne le toit par un escalier de secours (tripledeckers.js, couvert.js).
      immeuble(c, r, l, p, butin = true) {
        const a = X(c, l), b = Y(r, p), n = ch.batiment(a, b, l, p, H_BRIQUE, 6), mur = unDe(BRIQUES); Object.assign(buildings[n - 1], { mur, toit: '#5c5a57', face: 'S' });
        const t = { id: toits.length + 1, z: Z_TOIT, rect: [a, b, a + l, b + p], blocs: [], echelles: [] }, e = a + l - 2, bas = [(e + .5) * T, (b + p + .45) * T], haut = [(e + .5) * T, (b + p - .55) * T]; toits.push(t); t.echelles.push({ pied: bas, haut });
        conteneur('echelle', bas[0] / T, bas[1] / T, { toit: 0, vers: haut.slice(), versToit: t.id }); conteneur('echelle', haut[0] / T, haut[1] / T, { toit: t.id, z: Z_TOIT, vers: bas.slice(), versToit: 0 });
        for (const [x, y] of [[a + 1, b + 1], [a + l - 3, b + 2]]) t.blocs.push([x, y]); plan.objets.push({ sorte: 'immeuble', c: a, r: b, l, p, vers: 'S', n: 0, echelle: e, blocs: t.blocs.map(q => q.slice()) });
        if (butin) { const q = conteneur('caisse', a + 1.6, b + p - 2.4); q.toit = t.id; q.z = Z_TOIT; q.butin.push({ k: 'cartouches', n: alea(3, 5) }); } return t;
      },
      // Ce qui vit dans le lieu (elements/lieux.js) : p { nom: [c, r] } des points, en cases ; cases [[c, r]] ; b : un bâtiment. L'assembleur les retourne avec la carte.
      note(nom, c, r, { vise = null, c1, r1, ...plus } = {}) { const p = { ici: L.point(c + .5, r + .5) }; if (vise) p.vise = L.point(vise[0], vise[1]); if (c1 !== undefined) p.bout = L.point(c1 + .5, r1 + .5); return noter({ nom, p, ...plus }); },
      // Mur fissuré entre deux boutiques qui se touchent : une rangée où l'on tient des deux côtés, la plus proche de r.
      fissure(a, b, r) {
        const [g, d] = a.rect[0] < b.rect[0] ? [a, b] : [b, a], c = d.rect[0], y0 = Y(r), l = []; for (let y = g.rect[1] + 1; y < g.rect[3] - 1; y++) if (lire(c - 2, y) === CARRELAGE && lire(c + 1, y) === CARRELAGE) l.push(y);
        if (!l.length) return null; const y = l.sort((u, v) => Math.abs(u - y0) - Math.abs(v - y0))[0]; return noter({ nom: 'fissure', p: { ici: [c, y + .5] }, cases: [[c - 1, y], [c, y]], murs: [g, d] });
      },
      // Fermé à clé : la porte d'un bâtiment (b), des cases d'une grille (cases [c, r, l, p]) ou un véhicule (point). La clé est dans un bâtiment (dans) ou sur quelqu'un (garde).
      serrure({ nom, b = null, cases = null, point = null, cle, dans = null, garde = null, indice, coffre = false, armes = false }) {
        const p = {}, l = [];
        if (b) { const d = b.portes.shift(); poser(d[0], d[1], RIDEAU); l.push([d[0], d[1]]); p.ici = [d[0] + .5 + DIR[d[2]][0] * .75, d[1] + .5 + DIR[d[2]][1] * .75]; }
        if (cases) tour(cases[0], cases[1], cases[2], cases[3], (x, y) => { poser(x, y, RIDEAU); l.push([x, y]); }); if (point) p.ici = L.point(point[0] + .5, point[1] + .5);
        if (coffre) { const q = libreDe(b); if (q) { p.coffre = [q[0] + .5, q[1] + .5]; conteneur('caisseArmes', ...p.coffre, { arme: tirer(rng, quartier + 2), dedans: true }); } }
        if (dans) { const q = libreDe(dans); p.cle = q ? [q[0] + .5, q[1] + .5] : [dans.portes[0][0] + .5, dans.portes[0][1] + .5]; } if (garde) { p.cle = L.point(garde[0] + .5, garde[1] + .5); zombies.push({ x: p.cle[0] * T, y: p.cle[1] * T, type: 'zombie', ang: 0, fixe: true }); }
        return noter({ nom: 'serrure', quoi: nom, cle, indice, p, cases: l, garde: !!garde, armes, arme: armes ? [tirer(rng, quartier + 2), tirer(rng, quartier + 1)] : null });
      },
      // Un conteneur que la grue déplace : de (c, r) à vers ; ou : le poste de commande.
      levier({ nom, c, r, l, p, ou, vers }) { const q = []; tour(c, r, l, p, (x, y) => { dessous.push([x, y, lire(x, y)]); poser(x, y, MARITIME); q.push([x, y]); }); return noter({ nom: 'levier', quoi: nom, cases: q, teinte: unDe(TEINTES), p: { ici: L.point(ou[0] + .5, ou[1] + .5), de: L.point(c + l / 2, r + p / 2), a: L.point(vers[0] + l / 2, vers[1] + p / 2) }, l, q: p }); },
      // Rayonnages d'entrepôt [c, r, 1, p], qu'on renverse les uns sur les autres
      etageres(l) { return noter({ nom: 'etageres', p: { ici: L.point(l[0][0], l[0][1]) }, files: l.map(([c, r, n, p]) => { const q = []; tour(c, r, n, p, (x, y) => { dessous.push([x, y, lire(x, y)]); poser(x, y, RAYON); q.push([x, y]); }); return q; }) }); },
      chien: (c, r) => { if (plan.chien) return; const [x, y] = L.point(c + .5, r + .5); plan.chien = [x, y]; conteneur('chien', x, y); },
      // Deux bouches de métro reliées par un quai sous la carte (zones.js, marches.js)
      metro(a, b) { souterrain(L, a, b); },
      ligne: (c, r, n, debout) => { const [x, y] = debout ? L.point(c, r + n / 2) : L.point(c + n / 2, r); marques.push({ x: x * T, y: y * T, ux: debout ? 0 : 1, uy: debout ? 1 : 0, l: n, w: .05, raies: false }); },
      route: (c0, r0, c1, r1, demi) => { const q = [L.point(c0, r0), L.point(c1, r1)]; roads.push({ cls: 3, pts: q, demi, demiT: demi + 1, nom: '' }); },
    };
    return L;
  };
}
