// Bâtiments où l'on entre : maisons, mobil-homes, boutiques de quartier. Pur ; le rendu est dans render/interieurs.js.
//   createBatisseur(ch, rng) → { batir(o), liste } ; ch : le chantier (chantier.js)
//   batir({ type, c0, r0, w, h (murs compris), face (côté de la rue), genres ?, enseigne ?, couleur ? }) → le bâtiment, ajouté à liste (map.interieurs) :
//     { type, rect [c0, r0, c1, r1], face, haut (étages montrés dehors), couleur, toit, portes [[c, r, cote]], fenetres [[c, r, cote]], cloisons [[c, r]],
//       pieces [{ genre, rect }], meubles [{ sorte, c, r, l, p, dos (côté du mur), v }], fouilles [conteneurs], libres [[c, r]] (cases où marcher), enseigne }
//   Murs : une case de CLOISON ; fenêtres : GRILLAGE (on tire et on regarde au travers, on n'y passe pas) ; meubles : MOBILIER.
// Un meuble n'est posé que s'il laisse tout le reste de la pièce accessible depuis la porte.
import { COTES, DIR, CARRELAGE, CLOISON, GRILLAGE, MOBILIER } from './chantier.js';
import { tirer } from './inventaire.js';

// Par pièce : [meuble, cases le long du mur, conteneur ou null]. Les premiers sont posés d'abord ; centre : au milieu de la pièce.
export const PIECES = {
  salon: { mur: [['canape', 2, null], ['tele', 1, null], ['bibliotheque', 1, 'placard'], ['buffet', 2, 'placard'], ['fauteuil', 1, null]], centre: ['tableBasse'] },
  cuisine: { mur: [['evier', 2, 'placard'], ['frigo', 1, 'frigo'], ['cuisiniere', 1, null], ['placardHaut', 1, 'placard']], centre: ['table'] },
  chambre: { mur: [['lit', 1, null], ['armoire', 1, 'armoireLinge'], ['commode', 1, 'placard'], ['chevet', 1, null]], centre: [] },
  enfant: { mur: [['litEnfant', 1, null], ['coffreJouets', 1, 'placard'], ['armoire', 1, 'armoireLinge']], centre: [] },
  bains: { mur: [['baignoire', 1, null], ['lavabo', 1, 'pharmacieMurale'], ['wc', 1, null]], centre: [] },
  garage: { mur: [['etabli', 2, 'garage'], ['etagere', 1, 'placard'], ['chaudiere', 1, null]], centre: [] },
  refuge: { mur: [['matelas', 1, null], ['cartons', 1, 'caisse'], ['matelas', 1, null], ['placardHaut', 1, 'placard'], ['bougies', 1, null]], centre: [] },   // des survivants ont tenu ici
  epicerie: { mur: [['comptoir', 2, 'tiroir'], ['vitrineFroide', 2, 'frigo'], ['rayon', 1, 'rayon'], ['rayon', 1, 'rayon'], ['rayon', 1, null]], centre: ['gondole'] },
  pharmacie: { mur: [['comptoir', 2, 'tiroir'], ['armoireSoins', 1, 'armoire'], ['armoireSoins', 1, 'armoire'], ['rayon', 1, 'rayon'], ['rayon', 1, null]], centre: ['gondole'] },
  laverie: { mur: [['machines', 2, null], ['machines', 2, null], ['monnayeur', 1, 'tiroir'], ['chaises', 1, null], ['cartons', 1, 'caisse']], centre: ['bancLinge'] },
  diner: { mur: [['comptoir', 2, 'tiroir'], ['cuisiniere', 1, null], ['frigo', 1, 'frigo'], ['banquette', 1, null], ['banquette', 1, null]], centre: ['table'] },
  armurerie: { mur: [['casier', 1, 'casierArmes'], ['comptoirArmes', 2, 'tiroir'], ['casier', 1, 'casierArmes'], ['ratelier', 2, null], ['caisseMun', 1, 'munitions']], centre: ['cible'] },
  quincaillerie: { mur: [['comptoir', 2, 'tiroir'], ['etabli', 2, 'garage'], ['etagere', 1, 'placard'], ['rayon', 1, 'rayon'], ['etagere', 1, 'placard'], ['rayon', 1, null], ['rayon', 1, null]], centre: ['gondole', 'gondole'] },
  bar: { mur: [['comptoir', 2, 'tiroir'], ['vitrineFroide', 2, 'frigo'], ['rayon', 1, 'rayon'], ['rayon', 1, null], ['banquette', 1, null]], centre: ['table'] },
  banque: { mur: [['comptoir', 2, 'tiroir'], ['comptoir', 2, 'tiroir'], ['bureau', 2, 'bureau'], ['classeurs', 1, 'placard'], ['chaises', 1, null]], centre: ['chaises'] },
  bureaux: { mur: [['bureau', 2, 'bureau'], ['classeurs', 1, 'placard'], ['tableauListe', 1, null], ['bureau', 2, null], ['chaises', 1, null], ['classeurs', 1, null]], centre: [] },
  entrepot: { mur: [['casier', 1, 'casierArmes'], ['etagere', 1, 'placard'], ['cartons', 1, 'caisse'], ['etabli', 2, 'garage'], ['etagere', 1, null], ['cartons', 1, null], ['caisseMun', 1, 'munitions'], ['etagere', 1, 'placard'], ['etagere', 1, null], ['cartons', 1, 'caisse'], ['chaudiere', 1, null]], centre: ['cartons', 'gondole', 'cartons', 'gondole', 'cartons'] },
  sherif: { mur: [['casier', 1, 'casierArmes'], ['bureau', 2, 'bureau'], ['classeurs', 1, 'placard'], ['casier', 1, 'casierArmes'], ['tableauListe', 1, null]], centre: [] },
};
// Les commerces des quartiers 2 à 5 : leurs pièces, la plus grande d'abord.
export const COMMERCE_PIECES = {
  diner: ['diner', 'cuisine'], laverie: ['laverie'], quincaillerie: ['quincaillerie', 'garage'], armurerie: ['armurerie', 'refuge'], drugstore: ['pharmacie', 'bains'], centre: ['refuge', 'cuisine'], superette: ['epicerie', 'garage'],
  alcool: ['bar', 'garage'], epicerie: ['epicerie', 'cuisine'], banque: ['banque', 'bureaux'], cafe: ['diner', 'cuisine'], entrepot: ['entrepot', 'bureaux', 'refuge'],
};
const TOITS = ['#4f4a48', '#5d4a40', '#3f464c', '#6a4438'], MURS = { pavillon: ['#b9b7a8', '#8fa0a3', '#a99a80', '#8c9a84', '#c2b8a2'], bourgeois: ['#d2cdbf', '#7d3f36', '#9aa2a4'], mobilhome: ['#a9b0ac', '#9fb0a0', '#b7a98c'], boutique: ['#8d5a45', '#a48a6c', '#7a6a60', '#6f7a7d'] };
const PART_CASIER = .13;                             // part des maisons qui cachent un casier ou une caisse d'armes

export function createBatisseur(ch, rng, quartier = 1) {
  const { lire, poser, remplir, unDe, conteneur } = ch, liste = [];
  const melange = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

  function batir({ type, c0, r0, w, h, face, genres = null, enseigne = null, couleur = null, haut = 1, arriere = true, vitres = 'NSEW' }) {
    const c1 = c0 + w, r1 = r0 + h, B = { type, rect: [c0, r0, c1, r1], face, haut, couleur: couleur || unDe(MURS[type]), toit: unDe(TOITS), portes: [], fenetres: [], cloisons: [], pieces: [], meubles: [], fouilles: [], libres: [], enseigne };
    remplir(c0, r0, w, h, CLOISON); remplir(c0 + 1, r0 + 1, w - 2, h - 2, CARRELAGE);
    // ---------- pièces : on coupe en deux tant qu'il y a la place ; une case d'ouverture dans chaque cloison ----------
    const ouvertures = [];
    const couper = ([a, b, c, d], n) => {
      const l = c - a, p = d - b, enLong = l >= p, long = Math.max(l, p);
      if (n <= 1 || long < 5) { B.pieces.push({ genre: '', rect: [a, b, c, d] }); return; }
      const libresK = []; for (let i = 2; i <= long - 3; i++) if (!ouvertures.some(([x, y]) => enLong ? x === a + i && (y === b - 1 || y === d) : y === b + i && (x === a - 1 || x === c))) libresK.push(i);   // jamais contre une ouverture
      if (!libresK.length) { B.pieces.push({ genre: '', rect: [a, b, c, d] }); return; }
      const k = libresK[Math.floor(rng() * libresK.length)], q = Math.floor(rng() * Math.min(l, p)), parts = Math.max(1, Math.round((n - 1) * (k > long / 2 ? .6 : .4)));
      for (let i = 0; i < Math.min(l, p); i++) { const x = enLong ? a + k : a + i, y = enLong ? b + i : b + k; if (i === q) { ouvertures.push([x, y]); continue; } poser(x, y, CLOISON); B.cloisons.push([x, y]); }
      if (enLong) { couper([a, b, a + k, d], parts); couper([a + k + 1, b, c, d], n - parts); } else { couper([a, b, c, b + k], parts); couper([a, b + k + 1, c, d], n - parts); }
    };
    couper([c0 + 1, r0 + 1, c1 - 1, r1 - 1], genres ? genres.length : 1);
    // les plus grandes pièces reçoivent les premiers genres
    const parTaille = B.pieces.slice().sort((p, q) => aire(q) - aire(p)); parTaille.forEach((p, i) => { p.genre = genres ? genres[i % genres.length] : 'salon'; });

    // ---------- portes et fenêtres ----------
    const bord = cote => { const l = []; for (let i = 1; i < (cote === 'N' || cote === 'S' ? w : h) - 1; i++) l.push(cote === 'N' ? [c0 + i, r0] : cote === 'S' ? [c0 + i, r1 - 1] : cote === 'W' ? [c0, r0 + i] : [c1 - 1, r0 + i]); return l; };
    const dedans = ([c, r], cote) => lire(c - DIR[cote][0], r - DIR[cote][1]) === CARRELAGE;
    const percer = cote => {
      const l = bord(cote).filter(q => dedans(q, cote) && !ouvertures.some(o => Math.abs(o[0] - q[0]) + Math.abs(o[1] - q[1]) < 2)), m = l.length ? l : bord(cote).filter(q => dedans(q, cote)); if (!m.length) return;
      const q = m[Math.floor(m.length * (.25 + rng() * .5))]; poser(q[0], q[1], CARRELAGE); B.portes.push([q[0], q[1], cote]);
    };
    percer(face); if (arriere) percer({ N: 'S', S: 'N', E: 'W', W: 'E' }[face]);
    for (const cote of COTES) if (vitres.includes(cote)) { let dernier = -9; bord(cote).forEach((q, i) => {
      if (i - dernier < 2 || rng() > (enseigne && cote === face ? .95 : .5) || !dedans(q, cote) || B.portes.some(p => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 2)) return;
      dernier = enseigne && cote === face ? i - 1 : i; poser(q[0], q[1], GRILLAGE); B.fenetres.push([q[0], q[1], cote]);
    }); }

    // ---------- meubles ----------
    const seuils = new Set([...ouvertures, ...B.portes.map(([c, r, k]) => [c - DIR[k][0], r - DIR[k][1]])].map(q => q.join()));
    for (const [c, r] of ouvertures) for (const k of COTES) seuils.add([c + DIR[k][0], r + DIR[k][1]].join());
    const cases = []; for (let r = r0 + 1; r < r1 - 1; r++) for (let c = c0 + 1; c < c1 - 1; c++) if (lire(c, r) === CARRELAGE) cases.push([c, r]);
    const accessible = () => {                       // toutes les cases libres se rejoignent-elles ?
      const l = cases.filter(([c, r]) => lire(c, r) === CARRELAGE), vus = new Set([l[0].join()]), pile = [l[0]];
      while (pile.length) { const [c, r] = pile.pop(); for (const k of COTES) { const n = [c + DIR[k][0], r + DIR[k][1]], s = n.join(); if (!vus.has(s) && lire(...n) === CARRELAGE && n[0] > c0 && n[0] < c1 - 1 && n[1] > r0 && n[1] < r1 - 1) { vus.add(s); pile.push(n); } } }
      return vus.size === l.length;
    };
    function meubler(sorte, c, r, l, p, dos, fouille) {
      for (let j = 0; j < p; j++) for (let i = 0; i < l; i++) if (lire(c + i, r + j) !== CARRELAGE || seuils.has([c + i, r + j].join())) return false;
      const devant = [[c, r], [c + l - 1, r + p - 1]].map(([x, y]) => [x - DIR[dos][0], y - DIR[dos][1]]).find(q => lire(...q) === CARRELAGE); if (fouille && !devant) return false;   // il faut pouvoir s'en approcher
      remplir(c, r, l, p, MOBILIER); if (!accessible()) { remplir(c, r, l, p, CARRELAGE); return false; }
      const m = { sorte, c, r, l, p, dos, v: Math.floor(rng() * 97) }; B.meubles.push(m);
      if (fouille) {
        seuils.add(devant.join());
        const [dx, dy] = DIR[dos], f = conteneur(fouille, c + l / 2 - dx * .55, r + p / 2 - dy * .55, { meuble: true });
        m.fouille = f.id; f.dedans = true; f.dos = dos; f.pied = [(c + l / 2) * 48, (r + p / 2) * 48]; if (fouille === 'casierArmes' || fouille === 'caisseArmes') f.arme = tirer(rng, quartier); B.fouilles.push(f);
      }
      return true;
    }
    const contreMur = ({ rect: [a, b, c, d] }, long) => {
      const l = [];
      for (let i = a; i + long <= c; i++) { if (!fen(i, b - 1, long, 1)) l.push([i, b, long, 1, 'N']); if (!fen(i, d, long, 1)) l.push([i, d - 1, long, 1, 'S']); }
      for (let j = b; j + long <= d; j++) { if (!fen(a - 1, j, 1, long)) l.push([a, j, 1, long, 'W']); if (!fen(c, j, 1, long)) l.push([c - 1, j, 1, long, 'E']); }
      return melange(l).sort((p, q) => ('NW'.includes(q[4]) ? 1 : 0) - ('NW'.includes(p[4]) ? 1 : 0));   // d'abord au fond : la caméra vient du sud-est
    };
    const fen = (c, r, l, p) => { for (let j = 0; j < p; j++) for (let i = 0; i < l; i++) if (lire(c + i, r + j) !== CLOISON) return true; return false; };
    for (const piece of B.pieces) {
      const G = PIECES[piece.genre], [a, b, c, d] = piece.rect, place = (c - a) * (d - b); let pris = 0;
      for (const [sorte, long, fouille] of G.mur) {
        if (pris + long > place * .5) continue;
        for (const [x, y, l, p, dos] of contreMur(piece, long)) if (meubler(sorte, x, y, l, p, dos, fouille)) { pris += long; break; }
      }
      if (c - a >= 4 && d - b >= 4) for (const s of G.centre) for (const [x, y] of melange(cases.filter(([x, y]) => x > a && x < c - 1 && y > b && y < d - 1))) if (meubler(s, x, y, 1, 1, 'N', null)) break;
    }
    // une arme cachée : un casier (ou une caisse cadenassée) dans la pièce la plus éloignée de la porte
    if (!enseigne && rng() < PART_CASIER) {
      const [pc, pr] = B.portes[0], loin = B.pieces.slice().sort((p, q) => Math.hypot(q.rect[0] - pc, q.rect[1] - pr) - Math.hypot(p.rect[0] - pc, p.rect[1] - pr)), s = rng() < .5 ? 'casier' : 'caisseBois';
      chercher: for (const piece of loin) for (const [x, y, l, p, dos] of contreMur(piece, 1)) if (meubler(s, x, y, l, p, dos, s === 'casier' ? 'casierArmes' : 'caisseArmes')) break chercher;
    }
    B.libres = cases.filter(([c, r]) => lire(c, r) === CARRELAGE);
    liste.push(B); return B;
  }
  return { batir, liste };
}
// Ceux qui sont restés dedans : un bâtiment sur deux n'est pas vide ; certains font le mort. Pas de géant (il ne passerait pas la porte), personne près du départ.
export function habiter(rng, liste, zombies, espece, [x, y], T = 48) {
  for (const m of liste) {
    if (Math.hypot((m.rect[0] + m.rect[2]) / 2 * T - x, (m.rect[1] + m.rect[3]) / 2 * T - y) < 12 * T) continue;
    const l = m.libres.filter(([c, r]) => !m.portes.some(p => Math.hypot(p[0] - c, p[1] - r) < 2)), n = rng() < .4 || !l.length ? 0 : 1 + (rng() < .45 ? 1 : 0) + (m.pieces.length > 2 ? 1 : 0);
    for (let i = 0; i < n; i++) { const [c, r] = l[Math.floor(rng() * l.length)], t = espece(); zombies.push({ x: (c + .5) * T, y: (r + .5) * T, type: t === 'brute' ? 'zombie' : t, ang: rng() * Math.PI * 2, gisant: rng() < .4 }); }
  }
}
const aire = ({ rect: [a, b, c, d] }) => (c - a) * (d - b);
// Le bâtiment où se trouve ce point [unités], ou null.
export function chezQui(map, x, y) {
  if (!map.interieurs) return null; const c = x / map.tile, r = y / map.tile;
  return map.interieurs.find(({ rect: [a, b, d, e] }) => c > a && c < d && r > b && r < e) || null;
}
