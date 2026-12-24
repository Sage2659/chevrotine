// Les suburbs : première carte du mode roguelite, un quartier pavillonnaire de la côte Est, assemblé par blocs à partir
// d'une graine (docs/game-design/chevrotine-roguelite.md, section 4). Pur : ni DOM ni Math.random ; la même graine
// redonne la même carte.
//
// Une grille de NX × NY blocs de BLOC × BLOC cases (2 m la case), entourée d'une marge de MARGE cases (rivière, bois et
// grillage). Chaque bloc a des ouvertures au milieu de ses bords : rue (chaussée de 4 cases entre deux trottoirs, cases 9
// à 14 du bord) ou sentier (cases 11 et 12, un trou dans le grillage). Deux blocs voisins sont reliés si leurs ouvertures
// se répondent ; sinon une haie les sépare.
//
// La carte a le format de Bressuire (city.js) : le rendu de la ville l'affiche tel quel. En plus :
//   mode 'roguelite', seed, nom
// Trois districts se partagent la carte (DISTRICTS) : pavillons, beau quartier, mobil-homes ; un bloc est la petite rue commerçante. Une maison sur
// deux ou trois est ouverte : on y entre (interieurs.js) ; les autres sont barricadées.
//   blocs      [{ k, bx, by, ox, oy (case du coin haut gauche), ouv { N, E, S, W : 'rue' | 'sentier' | null }, role, lieu, district }]
//              role : 'depart' | 'objectif' | 'sortie' | 'rare' | '' ; lieu : clé de LIEUX (bloc rare)
//   zombies    [{ x, y [u], type, ang, gisant (fait le mort), mort (vrai cadavre) }] : placés au départ, calmes
//   interieurs les bâtiments où l'on entre (interieurs.js)
//   conteneurs [{ id, x, y [u], sorte, nom, duree [s], bruit [m], alarme (chance 0…1), butin [{ k, n, id }], voiture (rang) }]
//   objectif   { x, y [u] } (le corps du voisin, qui a les clés) ; sortie { x, y [u] } (le pick-up, devant le barrage)
//   pickup     rang du pick-up dans cars ; barrage : rangs des voitures du barrage
import { T, COTES, DIR, SOL, BATI, ROUTE, PAVE, HERBE, EAU, MUR, TROTTOIR, BOIS, HAIE, CARRELAGE, COULEURS, COULEUR_PICKUP, graine, chantier } from './chantier.js';
import { createBatisseur, habiter } from './interieurs.js';
import { createEspeces } from './especes.js';
import { tirer } from './inventaire.js';
export { graine, COULEUR_PICKUP };

export const BLOC = 24, NX = 5, NY = 4, MARGE = 3;
const NIVEAUX = 120;                                 // lignes de la grille gardées sous la carte pour les étages et les caves ; celles qui ne servent pas sont rendues
const MI = BLOC / 2, F = BLOC - 1;                    // milieu, dernière case
const R0 = 9, R1 = 14;                               // bande de la rue (trottoirs compris), cases du bloc
const C0 = 10, C1 = 13;                               // chaussée
const S0 = 11, S1 = 12;                               // sentier

export const RUES_H = ['Maple Street', 'Elm Street', 'Linden Street', 'Chestnut Street'];
export const RUES_V = ['Oak Avenue', 'Birch Avenue', 'Willow Avenue', 'Cedar Avenue', 'Hawthorn Avenue'];
const IMPASSES = ['Juniper Court', 'Laurel Court', 'Aspen Court', 'Holly Court', 'Spruce Court', 'Sumac Court'];
export const LIEUX = { commerces: 'MAIN STREET', gunshop: 'GUN SHOP', sherif: 'SHERIFF' };
export const DISTRICTS = {
  pavillons: { nom: 'les pavillons', haies: .25 },
  bourgeois: { nom: 'le beau quartier', haies: .7 },
  mobilhomes: { nom: 'le parc de mobil-homes', haies: 0 },
};
// Une maison, murs compris [le long de la rue, en profondeur] : la plus grande qui tient dans sa parcelle ; on entre dans toutes.
const TAILLES = { mobilhome: [[7, 5], [6, 5], [4, 5]], bourgeois: [[7, 7], [5, 7], [5, 6]], colonial: [[7, 7], [5, 7], [5, 6]], cape: [[7, 7], [5, 7], [5, 6], [4, 6]], ranch: [[7, 6], [5, 6], [4, 6]] };
// Les boutiques de la rue commerçante : [pièces, enseigne, couleur de l'enseigne].
const BOUTIQUES = [['epicerie', 'BAYVIEW DELI', '#2f5a45'], ['pharmacie', 'COLE DRUGS', '#8a2f2a'], ['laverie', 'WASH-N-DRY', '#2f5877'], ['diner', 'ROSIE’S DINER', '#a8522a'], ['epicerie', 'LIQUORS', '#6d2430']];

// ---------- squelette ----------
// Arbre couvrant tiré au hasard depuis le départ (de longs couloirs), deux boucles en plus. Départ et sortie sur deux
// bords opposés ; l'objectif au bloc le plus loin des deux ; les lieux rares d'abord dans les culs-de-sac.
export function squelette(rng) {
  const n = NX * NY, id = (x, y) => y * NX + x;
  const voisins = k => {
    const x = k % NX, y = Math.floor(k / NX), out = [];
    for (const c of COTES) { const X = x + DIR[c][0], Y = y + DIR[c][1]; if (X >= 0 && Y >= 0 && X < NX && Y < NY) out.push([c, id(X, Y)]); }
    return out;
  };
  const cle = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`), liens = new Map();
  const gauche = rng() < .5;
  const depart = id(gauche ? 0 : NX - 1, Math.floor(rng() * NY)), sortie = id(gauche ? NX - 1 : 0, Math.floor(rng() * NY));
  const vu = new Uint8Array(n), pile = [depart]; vu[depart] = 1;
  while (pile.length) {
    const k = pile[pile.length - 1], libres = voisins(k).filter(([, v]) => !vu[v]);
    if (!libres.length) { pile.pop(); continue; }
    const v = libres[Math.floor(rng() * libres.length)][1];
    vu[v] = 1; liens.set(cle(k, v), 'rue'); pile.push(v);
  }
  for (let t = 0, mis = 0; t < 80 && mis < 2; t++) {
    const k = Math.floor(rng() * n), vs = voisins(k), v = vs[Math.floor(rng() * vs.length)][1];
    if (!liens.has(cle(k, v))) { liens.set(cle(k, v), 'rue'); mis++; }
  }
  const distances = s => {
    const d = new Array(n).fill(Infinity), file = [s]; d[s] = 0;
    while (file.length) { const k = file.shift(); for (const [, v] of voisins(k)) if (liens.has(cle(k, v)) && d[v] === Infinity) { d[v] = d[k] + 1; file.push(v); } }
    return d;
  };
  const dD = distances(depart), dS = distances(sortie);
  let objectif = -1, mieux = -1;
  for (let k = 0; k < n; k++) {
    if (k === depart || k === sortie) continue;
    const s = Math.min(dD[k], dS[k]) * 10 + dD[k] + rng();
    if (s > mieux) { mieux = s; objectif = k; }
  }
  // un lien sur quatre environ devient un sentier, jamais autour du départ ni de la sortie
  for (const c of [...liens.keys()].sort()) {
    const [a, b] = c.split('|').map(Number);
    if (a === depart || b === depart || a === sortie || b === sortie) continue;
    if (rng() < .28) liens.set(c, 'sentier');
  }
  const degre = k => voisins(k).filter(([, v]) => liens.has(cle(k, v))).length;
  const autres = [];
  for (let k = 0; k < n; k++) if (k !== depart && k !== sortie && k !== objectif) autres.push([degre(k) + rng() * .9, k]);
  autres.sort((a, b) => a[0] - b[0]);
  const lieux = ['commerces', 'gunshop', 'sherif'];
  const rares = new Map(lieux.map((l, i) => [autres[i][1], l]));
  const ouvertures = k => {
    const o = { N: null, E: null, S: null, W: null };
    for (const [c, v] of voisins(k)) o[c] = liens.get(cle(k, v)) || null;
    return o;
  };
  return { depart, sortie, objectif, rares, ouvertures, coteSortie: gauche ? 'E' : 'W', liens, dD };
}

// ---------- carte ----------
// measureText(texte, taille) → largeur en px (le rendu la fournit ; sans elle, une estimation).
// quartier : rang dans la partie ; à partir du deuxième, plus de groupes de zombies et plus de coureurs.
export function buildSuburbs(seed = 1, measureText = (t, px) => t.length * px * .62, quartier = 1) {
  const rng = graine(seed), sq = squelette(rng);
  const cols = NX * BLOC + 2 * MARGE, rows = NY * BLOC + 2 * MARGE;   // dessous, dans la grille : les étages et les caves (interieurs.js)
  const { grid, bid, carAt, bHgt, bNat, buildings, trees, lamps, cars, labels, conteneurs, lire, poser, remplir, alea, unDe, arbre, batiment, voiture, conteneur, ch } = (ch => ({ ...ch, ch }))(chantier(rng, cols, rows + NIVEAUX, measureText));
  const B = createBatisseur(ch, rng, quartier, { etages: [rows, rows + NIVEAUX] }), interieurs = B.liste, decors = [];
  // les districts : deux colonnes chacun aux bouts, une au milieu
  const partage = [['pavillons', 'bourgeois', 'mobilhomes'], ['mobilhomes', 'pavillons', 'bourgeois'], ['bourgeois', 'pavillons', 'mobilhomes'], ['pavillons', 'mobilhomes', 'bourgeois']][Math.floor(rng() * 4)];
  const streetSegs = [], roads = [], zombies = [], blocs = [];

  // ---------- bords de la carte ----------
  const coteRiviere = rng() < .5 ? 'N' : 'S';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = Math.min(c, r, cols - 1 - c, rows - 1 - r);
    if (d >= MARGE) continue;
    const cote = d === r ? 'N' : d === rows - 1 - r ? 'S' : d === c ? 'W' : 'E';
    if (d === 0) poser(c, r, MUR);
    else if (cote === coteRiviere) poser(c, r, EAU);
    else if (d === MARGE - 1) poser(c, r, HAIE);
    else poser(c, r, BOIS);
  }
  for (let r = 1; r < rows - 1; r += 3) for (let c = 1; c < cols - 1; c += 3) if (lire(c, r) === BOIS && rng() < .6) arbre(c, r);

  // ---------- blocs ----------
  for (let k = 0; k < NX * NY; k++) {
    const bx = k % NX, by = Math.floor(k / NX), ox = MARGE + bx * BLOC, oy = MARGE + by * BLOC, ouv = sq.ouvertures(k);
    if (k === sq.sortie) ouv[sq.coteSortie] = 'rue';   // la bretelle, vers le barrage
    const role = k === sq.depart ? 'depart' : k === sq.sortie ? 'sortie' : k === sq.objectif ? 'objectif' : sq.rares.has(k) ? 'rare' : '';
    blocs.push({ k, bx, by, ox, oy, ouv, role, lieu: sq.rares.get(k) || null, district: partage[bx < 2 ? 0 : bx < 3 ? 1 : 2] });
  }
  const L = (b, c, r) => [b.ox + c, b.oy + r];        // case du bloc → case de la carte
  const enL = (b, c, r, t) => poser(b.ox + c, b.oy + r, t);
  const lireL = (b, c, r) => lire(b.ox + c, b.oy + r);

  // haies entre blocs voisins (côtés E et S de chaque bloc), sauf aux ouvertures ; un trou de une ou deux cases toutes les quatre ou cinq
  const trous = new Map(), troue = (k, i) => { let q = trous.get(k); if (!q) { trous.set(k, q = new Set()); const g = graine((seed ^ (k + 1) * 7349) >>> 0); for (let j = 1 + Math.floor(g() * 3); j < BLOC - 1; j += 4 + Math.floor(g() * 3)) { q.add(j); if (g() < .6) q.add(j + 1); } } return q.has(i); };
  for (const b of blocs) {
    for (const cote of ['E', 'S']) {
      const voisin = cote === 'E' ? b.bx < NX - 1 : b.by < NY - 1;
      if (!voisin) continue;
      const o = b.ouv[cote], [a, z] = o === 'rue' ? [R0, R1] : o === 'sentier' ? [S0, S1] : [99, -1];
      for (let i = 0; i < BLOC; i++) {
        if (i >= a && i <= z || troue(b.k * 2 + (cote === 'E' ? 0 : 1), i)) continue;
        if (cote === 'E') enL(b, BLOC - 1, i, HAIE); else enL(b, i, BLOC - 1, HAIE);
      }
    }
  }

  // Bande allant du bord `cote` jusqu'au carré central (exclu), de lo à hi en travers.
  const bande = (b, cote, lo, hi, t) => {
    for (let i = lo; i <= hi; i++) for (let j = 0; j < R0; j++) {
      const [c, r] = cote === 'N' ? [i, j] : cote === 'S' ? [i, BLOC - 1 - j] : cote === 'W' ? [j, i] : [BLOC - 1 - j, i];
      enL(b, c, r, t);
    }
  };
  for (const b of blocs) {
    const rues = COTES.filter(c => b.ouv[c] === 'rue'), sentiers = COTES.filter(c => b.ouv[c] === 'sentier');
    b.rues = rues;
    if (rues.length) {
      remplir(b.ox + R0, b.oy + R0, R1 - R0 + 1, R1 - R0 + 1, TROTTOIR);
      for (const c of rues) bande(b, c, R0, R1, TROTTOIR);
      remplir(b.ox + C0, b.oy + C0, C1 - C0 + 1, C1 - C0 + 1, ROUTE);
      for (const c of rues) bande(b, c, C0, C1, ROUTE);
      if (rues.length === 1) {                       // cul-de-sac : la place pour faire demi-tour
        for (let r = 6; r < 18; r++) for (let c = 6; c < 18; c++) {
          const d = Math.hypot(c + .5 - MI, r + .5 - MI);
          if (d <= 4) enL(b, c, r, ROUTE); else if (d <= 5 && lireL(b, c, r) !== ROUTE) enL(b, c, r, TROTTOIR);
        }
      }
    }
    for (const c of sentiers) {
      for (let i = S0; i <= S1; i++) for (let j = 0; j <= MI; j++) {
        const [x, y] = c === 'N' ? [i, j] : c === 'S' ? [i, BLOC - 1 - j] : c === 'W' ? [j, i] : [BLOC - 1 - j, i];
        const t = lireL(b, x, y);
        if (t === TROTTOIR || t === ROUTE) break;
        enL(b, x, y, PAVE);
      }
    }
    // rues : tronçons, noms, lampadaires, voitures garées
    for (const c of rues) {
      const [dx, dy] = DIR[c], cx = b.ox + MI, cy = b.oy + MI, ex = cx + dx * MI, ey = cy + dy * MI;
      const nom = rues.length === 1 ? IMPASSES[b.k % IMPASSES.length] : c === 'N' || c === 'S' ? RUES_V[b.bx] : RUES_H[b.by];
      streetSegs.push([cx, cy, ex, ey, nom]);
      roads.push({ cls: 3, pts: [[cx, cy], [ex, ey]], demi: 2, demiT: 3, nom });
      const cote = (b.k + COTES.indexOf(c)) % 2 ? R0 : R1;   // trottoir du lampadaire
      const [lc, lr] = c === 'N' ? [cote, 4] : c === 'S' ? [cote, F - 4] : c === 'W' ? [4, cote] : [F - 4, cote];
      lamps.push({ x: (b.ox + lc + .5) * T, y: (b.oy + lr + .5) * T });
      if (rng() < .7 && !(b.role === 'sortie' && c === sq.coteSortie)) {
        const voie = rng() < .5 ? C0 : C1, pos = 2 + rng() * 4.5, v = c === 'N' || c === 'S';
        const along = c === 'N' || c === 'W' ? pos + 1 : BLOC - 1 - pos;
        if (v) voiture(b.ox + voie + .5, b.oy + along, false, rng() < .5 ? 1 : -1);
        else voiture(b.ox + along, b.oy + voie + .5, true, rng() < .5 ? 1 : -1);
      }
    }
  }

  // la sortie : la bretelle traverse la marge jusqu'au barrage de la Garde nationale ; le pick-up attend devant
  const bs = blocs[sq.sortie], est = sq.coteSortie === 'E';
  const marge0 = est ? cols - MARGE : 1, ligne = bs.oy;
  for (let c = marge0; c < marge0 + MARGE - 1; c++) for (let i = R0; i <= R1; i++) poser(c, ligne + i, i >= C0 && i <= C1 ? ROUTE : TROTTOIR);
  const colBarrage = est ? cols - 2 : 1;
  poser(colBarrage, ligne + R0, MUR); poser(colBarrage, ligne + R1, MUR);
  const barrage = [voiture(colBarrage + .5, ligne + C0 + 1, false, 1, '#1f2a3a', false), voiture(colBarrage + .5, ligne + C1, false, -1, '#d9d9d9', false)];
  const xPick = est ? bs.ox + BLOC - 5 : bs.ox + 5, yPick = ligne + MI - .5;
  const pickup = voiture(xPick, yPick, true, est ? 1 : -1, COULEUR_PICKUP, false);
  const sortie = conteneur('pickup', xPick, yPick);
  sortie.butin = [];
  { const seg = [est ? bs.ox + BLOC : bs.ox, ligne + MI, est ? cols - 1 : 1, ligne + MI, RUES_H[bs.by]];
    streetSegs.push(seg); roads.push({ cls: 3, pts: [[seg[0], seg[1]], [seg[2], seg[3]]], demi: 2, demiT: 3, nom: seg[4] }); }

  // ---------- parcelles ----------
  // Sous-zones du bloc : 3 × 3 (coins 9 × 9, bords 6 × 9, centre 6 × 6). Les bords ouverts d'une rue et le centre
  // (s'il y a une rue) sont la chaussée ; les autres reçoivent une maison, un jardin ou un lieu rare.
  const SPANS = [[0, 9], [9, 6], [15, 9]];
  const COTE_ZONE = { '1,0': 'N', '2,1': 'E', '1,2': 'S', '0,1': 'W' };
  const maisons = [];
  for (const b of blocs) {
    const routeZone = (i, j) => {
      if (i === 1 && j === 1) return b.rues.length > 0;
      const c = COTE_ZONE[`${i},${j}`];
      return !!c && b.ouv[c] === 'rue';
    };
    const zones = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      if (routeZone(i, j)) continue;
      const c = COTE_ZONE[`${i},${j}`], jardin = (c && b.ouv[c] === 'sentier') || (i === 1 && j === 1);
      const faces = [];
      for (const d of COTES) { const I = i + DIR[d][0], J = j + DIR[d][1]; if (I >= 0 && J >= 0 && I < 3 && J < 3 && routeZone(I, J)) faces.push(d); }
      zones.push({ i, j, x: SPANS[i][0], y: SPANS[j][0], w: SPANS[i][1], h: SPANS[j][1], jardin, face: faces.length ? unDe(faces) : null });
    }
    // toute la bande d'un bord fermé, face au centre : les commerces, un lieu rare, une grande maison ou trois mobil-homes
    const fermes = melanger(COTES.filter(c => !b.ouv[c])), prendreBande = c => { for (let z = zones.length - 1; z >= 0; z--) { const q = zones[z]; if ((c === 'N' && q.j === 0) || (c === 'S' && q.j === 2) || (c === 'W' && q.i === 0) || (c === 'E' && q.i === 2)) zones.splice(z, 1); } };
    if (b.lieu) {
      const c = fermes.shift();
      if (c) { prendreBande(c); if (b.lieu === 'commerces') commerces(b, c); else lieuRare(b, c); }
      else {
        const l = zones.filter(z => z.face).sort((p, q) => (p.i === 1 || p.j === 1 ? 1 : 0) - (q.i === 1 || q.j === 1 ? 1 : 0));
        for (const q of l.slice(0, b.lieu === 'commerces' ? 3 : 1)) { zones.splice(zones.indexOf(q), 1); boutique(b, q); }
      }
    } else for (const c of fermes.splice(0, 2)) if (rng() < (b.district === 'pavillons' ? .5 : .85) && b.role !== 'sortie' && occupable(b, c)) { prendreBande(c); if (b.district === 'mobilhomes') mobilhomes(b, c); else manoir(b, c); }
    for (const q of zones) {
      if (q.jardin || !q.face) jardin(b, q);
      else { const m = maison(b, q); if (m) maisons.push(m); else jardin(b, q); }
    }
  }

  function melanger(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
  // Bande de bord 24 × 9 du bloc, vue depuis la rue : (u le long de la bande, v depuis le fond) → case du bloc ; rect(u, v, long, prof) → [c, r, l, p].
  function repere(cote) {
    const long = cote === 'N' || cote === 'S', auFond = cote === 'N' || cote === 'W';
    return { long, face: { N: 'S', S: 'N', W: 'E', E: 'W' }[cote], rect: (u, v, l, p) => { const w = auFond ? v : F - v - p; return long ? [u, w, l, p] : [w, u, p, l]; } };
  }
  function occupable(b, cote) { const { rect } = repere(cote), [c, r, l, p] = rect(1, 1, 21, 7); return libre(b, c, r, l, p); }
  function allee(b, [c, r, l, p], t = PAVE) { for (let y = r; y < r + p; y++) for (let x = c; x < c + l; x++) if (lireL(b, x, y) === HERBE) enL(b, x, y, t); }
  function commerces(b, cote) {
    const { rect, face, long } = repere(cote), l = melanger(BOUTIQUES.slice()).slice(0, 3);
    let u = 1; for (const [genre, enseigne, teinte] of l) {
      const w = 7, [c, r, L, P] = rect(u, 1, w, 7);
      const m = B.batir({ type: 'boutique', c0: b.ox + c, r0: b.oy + r, w: L, h: P, face, genres: [genre], enseigne: [enseigne, teinte], arriere: rng() < .6 }); m.bloc = b.k; u += w;
    }
    allee(b, rect(0, 8, F, 1), TROTTOIR);
  }
  function lieuRare(b, cote) {
    const { rect, face, long } = repere(cote), sherif = b.lieu === 'sherif', large = sherif ? 13 : 10, [c, r, l, p] = rect(3, 1, large, 7);
    const m = B.batir({ type: 'boutique', c0: b.ox + c, r0: b.oy + r, w: l, h: p, face, genres: sherif ? ['sherif', 'refuge', 'bains'] : ['armurerie', 'refuge'], enseigne: sherif ? ['SHERIFF', '#25405c'] : ['GUNS · AMMO', '#7a2a22'], couleur: sherif ? '#8b8f8c' : null }); m.bloc = b.k; m.lieu = b.lieu;
    allee(b, rect(0, 8, F, 1)); allee(b, rect(3 + large, 2, 6, 6));
    const v = rect(3 + large + 2, 4, 1, 2); voiture(b.ox + v[0] + v[2] / 2 , b.oy + v[1] + v[3] / 2, !long, 1, sherif ? '#e8e8e4' : undefined, true, sherif ? 'berline' : null);
  }
  // Dans un coin : une seule boutique.
  function boutique(b, q) {
    const l = q.face === 'N' || q.face === 'S', w = Math.min(q.w - 1, 8), h = Math.min(q.h - 1, 7), [genre, enseigne, teinte] = b.lieu === 'commerces' ? BOUTIQUES[(b.nb = (b.nb || 0) + 1) % BOUTIQUES.length] : b.lieu === 'sherif' ? ['sherif', 'SHERIFF', '#25405c'] : ['armurerie', 'GUNS · AMMO', '#7a2a22'];
    const L_ = l ? w : h, P_ = l ? h : w, x = q.face === 'W' ? q.x + q.w - 1 - L_ + (q.i === 2 ? 0 : 1) : q.x + (q.face === 'E' ? 0 : Math.floor((q.w - L_) / 2)), y = q.face === 'N' ? q.y + q.h - 1 - P_ + (q.j === 2 ? 0 : 1) : q.y + (q.face === 'S' ? 0 : Math.floor((q.h - P_) / 2));
    if (!libre(b, x, y, L_, P_)) { jardin(b, q); return; }
    const m = B.batir({ type: 'boutique', c0: b.ox + x, r0: b.oy + y, w: L_, h: P_, face: q.face, genres: [genre], enseigne: [enseigne, teinte] }); m.bloc = b.k; if (b.lieu !== 'commerces') m.lieu = b.lieu;
  }
  // Le beau quartier : une grande maison à étage, cinq pièces, son jardin et sa piscine.
  function manoir(b, cote) {
    const { rect, face } = repere(cote), beau = b.district === 'bourgeois', large = beau ? 14 + alea(0, 1) : 11, u = rng() < .5 ? 1 : F - 1 - large, [c, r, l, p] = rect(u, 1, large, 7);
    const m = B.batir({ type: beau ? 'bourgeois' : 'pavillon', c0: b.ox + c, r0: b.oy + r, w: l, h: p, face, haut: beau ? 2 : 1, genres: beau ? ['salon', 'cuisine', 'chambre', 'garage', 'enfant', 'bains'] : ['salon', 'cuisine', 'chambre', 'bains'] }); m.bloc = b.k; maisons.push(foyer(b, m));
    const pr = m.portes[0], [dx, dy] = DIR[pr[2]]; for (let i = 1; i < 6; i++) { const x = pr[0] + dx * i, y = pr[1] + dy * i; if (lire(x, y) !== HERBE) break; poser(x, y, PAVE); }
    const j = rect(u === 1 ? large + 3 : 2, 2, 5, 4); if (libre(b, ...j)) decors.push({ sorte: beau ? 'piscine' : 'trampoline', c: b.ox + j[0], r: b.oy + j[1], l: j[2], p: j[3] });
  }
  function mobilhomes(b, cote) {
    const { rect, face } = repere(cote), n = 2 + (rng() < .5 ? 1 : 0), pas = n === 3 ? 7 : 11, w = n === 3 ? 6 : 9;
    allee(b, rect(0, 7, F, 2), SOL);
    for (let i = 0; i < n; i++) {
      const [c, r, l, p] = rect(1 + i * pas, 1, w, 5);
      const m = B.batir({ type: 'mobilhome', c0: b.ox + c, r0: b.oy + r, w: l, h: p, face, genres: n === 3 ? ['refuge'] : ['salon', 'refuge'], arriere: false }); m.bloc = b.k; maisons.push(foyer(b, m));
    }
  }
  // Une maison où l'on entre, au format des autres (parcelle, porte).
  function foyer(b, m) { const [c, r, k] = m.portes[0], [dx, dy] = DIR[k]; return { b, m, face: k, porte: { x: (c + .5 + dx * .95) * T, y: (r + .5 + dy * .95) * T } }; }
  // Trop petite pour y entrer : on fouille son entrée.
  function fermee(b, c, r, w, h, haut, face) {
    const id = batiment(b.ox + c, b.oy + r, w, h, haut, 0), [dx, dy] = DIR[face]; buildings[id - 1].face = face; conteneur('appart', b.ox + c + w / 2 + dx * (w / 2 + .45), b.oy + r + h / 2 + dy * (h / 2 + .45), { nom: 'la maison' });
    return { b, id, face, porte: { x: (b.ox + c + w / 2 + dx * (w / 2 + .45)) * T, y: (b.oy + r + h / 2 + dy * (h / 2 + .45)) * T } };
  }

  function jardin(b, q) {
    for (let t = 0; t < 2; t++) {
      const c = q.x + 1 + Math.floor(rng() * (q.w - 2)), r = q.y + 1 + Math.floor(rng() * (q.h - 2));
      if (lireL(b, c, r) === HERBE && voisinsHerbe(b, c, r)) arbre(...L(b, c, r));
    }
  }
  function voisinsHerbe(b, c, r) {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const t = lireL(b, c + dc, r + dr); if (t !== HERBE && t !== HAIE && t !== BOIS) return false; }
    return true;
  }
  // Rectangle entièrement en herbe ?
  function libre(b, c0, r0, w, h) { for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (lireL(b, c, r) !== HERBE) return false; return true; }

  // Maison d'une parcelle : au fond, face à la rue ; allée sur un côté (parfois une voiture), arbre devant ou derrière.
  function maison(b, q) {
    const vertical = q.face === 'N' || q.face === 'S';
    const ix = q.x + (q.i === 0 ? 1 : 0), iy = q.y + (q.j === 0 ? 1 : 0), iw = q.w - 1, ih = q.h - 1;   // une case d'herbe contre la haie
    const type = b.district === 'mobilhomes' ? 'mobilhome' : unDe(b.district === 'bourgeois' ? ['bourgeois', 'colonial'] : ['colonial', 'cape', 'ranch', 'cape']);
    for (const [long, prof] of TAILLES[type]) { const m = batirMaison(b, q, type, long, prof, true, vertical, ix, iy, iw, ih); if (m) return m; }
    return batirMaison(b, q, type, ...{ mobilhome: [6, 3], bourgeois: [6, 5], colonial: [6, 5], cape: [5, 4], ranch: [6, 4] }[type], false, vertical, ix, iy, iw, ih);
  }
  function batirMaison(b, q, type, long, prof, ouverte, vertical, ix, iy, iw, ih) {
    const haut = { mobilhome: 3.2, bourgeois: 10.5, colonial: 8.5, cape: 6.5, ranch: 4.5 }[type], alleeAvant = rng() < .5, W = vertical ? Math.min(long, iw - 1) : prof, H = vertical ? prof : Math.min(long, ih - 1);
    let hx, hy, ax, ay, aw, ah;
    if (vertical) { hx = alleeAvant ? ix + iw - W : ix; hy = q.face === 'N' ? iy + ih - H : iy; ax = alleeAvant ? ix : ix + iw - 1; aw = 1; ay = q.face === 'N' ? q.y : hy; ah = q.face === 'N' ? hy + H - q.y : q.y + q.h - hy; }
    else { hy = alleeAvant ? iy + ih - H : iy; hx = q.face === 'W' ? ix + iw - W : ix; ay = alleeAvant ? iy : iy + ih - 1; ah = 1; ax = q.face === 'W' ? q.x : hx; aw = q.face === 'W' ? hx + W - q.x : q.x + q.w - hx; }
    if (ouverte && (vertical ? W : H) < long || !libre(b, hx, hy, W, H)) return null;
    let m;
    if (ouverte) {
      const genres = type === 'mobilhome' ? ['salon', 'refuge'] : b.role === 'depart' ? ['salon', 'garage', 'cuisine'] : unDe([['salon', 'cuisine', 'chambre'], ['salon', 'chambre', 'bains'], ['cuisine', 'salon', 'enfant'], ['refuge', 'cuisine', 'garage']]);
      const n = Math.min(genres.length, Math.max(1, Math.round((W - 2) * (H - 2) / 9)));
      const k = B.batir({ type: type === 'mobilhome' ? type : type === 'bourgeois' ? type : 'pavillon', c0: b.ox + hx, r0: b.oy + hy, w: W, h: H, face: q.face, haut: haut > 8 ? 2 : 1, genres: genres.slice(0, n) }); k.bloc = b.k; m = foyer(b, k);
      const [px, py, cote] = k.portes[0], [dx, dy] = DIR[cote]; for (let i = 1; i < 8; i++) { const x = px + dx * i, y = py + dy * i; if (lire(x, y) !== HERBE) break; poser(x, y, PAVE); }
    } else m = fermee(b, hx, hy, W, H, haut, q.face);
    for (let r = ay; r < ay + ah; r++) for (let c = ax; c < ax + aw; c++) if (lireL(b, c, r) === HERBE) enL(b, c, r, PAVE);
    m.allee = [b.ox + ax + aw / 2, b.oy + ay + ah / 2];
    if (rng() < .6) {
      if (vertical) { const r = q.face === 'N' ? q.y + 1 : q.y + q.h - 2; voiture(b.ox + ax + .5, b.oy + r, false, q.face === 'N' ? 1 : -1); }
      else { const c = q.face === 'W' ? q.x + 1 : q.x + q.w - 2; voiture(b.ox + c, b.oy + ay + .5, true, q.face === 'W' ? 1 : -1); }
    }
    // la pelouse, devant : un arbre, une haie basse dans le beau quartier
    const devant = []; for (let r = q.y; r < q.y + q.h; r++) for (let c = q.x; c < q.x + q.w; c++) if (lireL(b, c, r) === HERBE) devant.push([c, r]);
    if (devant.length && rng() < .6) { const [c, r] = unDe(devant); if (!devantPorte(b, m, c, r)) arbre(...L(b, c, r)); }
    return m;
  }
  function devantPorte(b, m, c, r) { return Math.hypot((b.ox + c + .5) * T - m.porte.x, (b.oy + r + .5) * T - m.porte.y) < 2.2 * T; }

  // noms des rues : au milieu des tronçons
  for (const s of streetSegs) {
    const [x0, y0, x1, y1, nom] = s, len = Math.hypot(x1 - x0, y1 - y0), name = nom.toUpperCase(), fs = Math.round(T * .6);
    const tw = (measureText(name, fs) + name.length * 3) / T;
    if (len < tw * .8) continue;
    let ang = Math.atan2(y1 - y0, x1 - x0); if (ang > Math.PI / 2) ang -= Math.PI; if (ang <= -Math.PI / 2) ang += Math.PI;
    const x = (x0 + x1) / 2 + .02, y = (y0 + y1) / 2 + .02;   // .02 : jamais pile sur une limite de case
    if (labels.some(l => Math.hypot(l.tx - x, l.ty - y) < 8)) continue;
    labels.push({ tx: x, ty: y, x: x * T, y: y * T, ang, name, fs, w: tw * T });
  }

  // ---------- peuplement ----------
  const bd = blocs[sq.depart], start = [(bd.ox + MI) * T, (bd.oy + MI) * T];
  // l'arme contondante : l'établi d'un garage, au départ ou à côté
  const proches = maisons.filter(m => m.b.k === sq.depart);
  const garage = (proches.length ? proches : maisons.slice().sort((a, b) => dist(a.porte) - dist(b.porte)))[0];
  function dist(o) { return Math.hypot(o.x - start[0], o.y - start[1]); }
  // l'établi est dans un garage où l'on entre ; à défaut, dehors, dans l'allée
  if (!conteneurs.some(o => o.sorte === 'garage' && dist(o) < BLOC * T)) { if (garage && garage.allee) conteneur('garage', ...garage.allee); else conteneur('garage', bd.ox + MI + .5, bd.oy + MI - 1.5); }
  // les clés : le corps du voisin, chez lui si l'on peut y entrer, sinon devant sa porte
  const bo = blocs[sq.objectif], chez = maisons.filter(m => m.b.k === sq.objectif), chezLui = chez.filter(m => m.m);
  let voisin;
  if (chezLui.length) { const m = unDe(chezLui), [c, r] = unDe(m.m.libres.filter(([c, r]) => Math.hypot(c - m.m.portes[0][0], r - m.m.portes[0][1]) > 2)); voisin = conteneur('voisin', c + .5, r + .5); voisin.dedans = true; }
  else if (chez.length) { const m = unDe(chez), [dx, dy] = DIR[m.face]; voisin = conteneur('voisin', m.porte.x / T + dx * .9, m.porte.y / T + dy * .9); }
  else voisin = conteneur('voisin', bo.ox + MI + .5, bo.oy + MI + .5);
  // des habitants morts : un sur trois chez lui, les autres dans la rue ou leur jardin
  const loin = blocs.filter(b => b.role !== 'depart');
  for (let i = 0; i < 12; i++) {
    const chezSoi = i % 3 === 0 && interieurs.length ? unDe(interieurs) : null;
    if (chezSoi) { const [c, r] = unDe(chezSoi.libres); if (!conteneurs.some(o => Math.hypot(o.x / T - c - .5, o.y / T - r - .5) < .9)) conteneur('cadavre', c + .5, r + .5).dedans = true; continue; }
    const b = unDe(loin);
    for (let t = 0; t < 30; t++) {
      const c = 1 + Math.floor(rng() * (BLOC - 2)), r = 1 + Math.floor(rng() * (BLOC - 2)), ty = lireL(b, c, r);
      if (ty === HERBE || ty === PAVE || ty === TROTTOIR || ty === ROUTE) { conteneur('cadavre', b.ox + c + .5, b.oy + r + .5); break; }
    }
  }
  // deux caisses cadenassées, dans un jardin
  for (let i = 0; i < 2; i++) { const b = unDe(loin); for (let t = 0; t < 40; t++) { const c = 1 + Math.floor(rng() * (BLOC - 3)), r = 1 + Math.floor(rng() * (BLOC - 3)); if (lireL(b, c, r) === HERBE && voisinsHerbe(b, c, r)) { conteneur('caisseArmes', b.ox + c + .5, b.oy + r + .5).arme = tirer(rng, quartier); break; } } }
  // la montre : rare, dans un coffre ou un placard loin du départ
  if (rng() < .8) {
    const l = conteneurs.filter(o => (o.sorte === 'voiture' || o.meuble) && !o.arme && dist(o) > 20 * T);
    if (l.length) unDe(l).butin.push({ k: 'montre', n: 1 });
  }
  // zombies : isolés ou en petits groupes, jamais près du départ ; plus nombreux autour de l'objectif et des lieux rares
  const marchable = t => t === HERBE || t === ROUTE || t === TROTTOIR || t === PAVE || t === SOL;
  const espece = createEspeces(rng, 'suburbs', quartier);
  for (const b of blocs) {
    if (b.role === 'depart') continue;
    const groupes = alea(1, 3) + (b.role === 'objectif' || b.role === 'rare' ? 1 : 0) + (quartier > 1 && rng() < (quartier - 1) * .3 ? 1 : 0);
    for (let g = 0; g < groupes; g++) {
      const taille = rng() < .7 ? 1 : rng() < .83 ? 2 : 3;
      for (let t = 0; t < 30; t++) {
        const c = 1 + Math.floor(rng() * (BLOC - 2)), r = 1 + Math.floor(rng() * (BLOC - 2));
        if (!marchable(lireL(b, c, r))) continue;
        const x = (b.ox + c + .5) * T, y = (b.oy + r + .5) * T;
        if (Math.hypot(x - start[0], y - start[1]) < 16 * T) continue;
        for (let z = 0; z < taille; z++) {
          const zx = x + (z ? (rng() - .5) * 1.6 * T : 0), zy = y + (z ? (rng() - .5) * 1.6 * T : 0);
          if (!marchable(lire(Math.floor(zx / T), Math.floor(zy / T)))) continue;
          zombies.push({ x: zx, y: zy, type: espece(), ang: rng() * Math.PI * 2 });
        }
        break;
      }
    }
  }

  // dans les maisons : une sur deux n'est pas vide ; un habitant debout, ou étendu, qui attend
  for (const m of interieurs) {
    if (dist({ x: (m.rect[0] + m.rect[2]) / 2 * T, y: (m.rect[1] + m.rect[3]) / 2 * T }) < 12 * T) continue;
    const n = rng() < .5 ? 0 : 1 + (rng() < .35 ? 1 : 0) + (m.lieu ? 1 : 0), l = m.libres.filter(([c, r]) => !m.portes.some(p => Math.hypot(p[0] - c, p[1] - r) < 2)); if (!l.length) continue;
    for (let i = 0; i < n; i++) { const [c, r] = unDe(l), t = espece(); zombies.push({ x: (c + .5) * T, y: (r + .5) * T, type: t === 'brute' ? 'zombie' : t, ang: rng() * Math.PI * 2, gisant: rng() < .4 }); }
  }
  // des corps de zombies dans les rues ; un sur trois n'est pas mort
  for (let i = 0; i < 20; i++) {
    const b = unDe(blocs); for (let t = 0; t < 20; t++) {
      const c = 1 + Math.floor(rng() * (BLOC - 2)), r = 1 + Math.floor(rng() * (BLOC - 2)); if (!marchable(lireL(b, c, r))) continue;
      const x = (b.ox + c + .5) * T, y = (b.oy + r + .5) * T, vrai = rng() < .66 || b.role === 'depart'; if (Math.hypot(x - start[0], y - start[1]) < 5 * T) continue;
      zombies.push({ x, y, type: rng() < .85 ? 'zombie' : 'runner', ang: rng() * Math.PI * 2, [vrai ? 'mort' : 'gisant']: true }); break;
    }
  }

  habiter(rng, B.niveaux, zombies, espece, start);
  const lignes = B.lignes(), garder = l => l.slice(0, cols * lignes);
  return {
    id: 'suburbs', name: 'Suburbs', nom: 'LES SUBURBS', mode: 'roguelite', seed, cols, rows: lignes, tile: T, spawnMode: 'roam', fieldMax: 75,
    start, spawns: [], barrels: [],
    grid: garder(grid), bid: garder(bid), bHgt, bNat, buildings, trees, lamps, cars, carAt: garder(carAt), labels, streetSegs, centerLines: [], roads,
    blocs, zombies, conteneurs, interieurs, niveaux: B.niveaux, zones: B.zones([0, 0, cols, rows], 'rue', 'LES SUBURBS'), decors, objectif: { x: voisin.x, y: voisin.y }, sortie: { x: sortie.x, y: sortie.y }, pickup, barrage, coteRiviere,
  };
}
