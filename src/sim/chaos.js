// Le chaos d'une carte du mode roguelite : épaves, barrages de fortune, feux, ordures, corps, herbes folles et taches, semés après coup sur une
// carte finie (monde.js), avec leur propre suite de tirages. Pur : ni DOM ni Math.random.
//   semerChaos(map, seed, quartier) → map, complétée :
//     decors    [{ sorte, x, y [u], q (quarts de tour) ou ang, n (numéro, pour varier), l, p [cases] (les gros) }] : render/chaos.js
//     dessous   Map case → type d'avant : le sol peint sous les gros objets (groundPainter.js)
//     feux      [{ x, y, h, f (force) }] : flammes, fumée et lueur
//     taches    [{ x, y, r [cases], sorte, n }] : sang, huile, brûlé, boue (groundPainter.js)
//     sale      force de la crasse du sol, 0 à 1
//     conteneurs + les appâts sonores (sorte 'leurre'), zombies + les morts du décor (vrais ou non), sauf sur la carte 1 qui a les siens.
// Un gros objet n'est posé que si toutes les cases autour de lui sont libres : on peut donc toujours le contourner, aucun chemin ne se ferme.
import { graine, SORTES, ROUTE, PAVE, HERBE, TROTTOIR, SOL, CARRELAGE, RAYON, MOBILIER } from './chantier.js';
import { chezQui } from './interieurs.js';
import { createEspeces } from './especes.js';

const DUR = [ROUTE, PAVE, TROTTOIR, SOL], MOU = [HERBE], TOUT = [...DUR, ...MOU];
// Gros objets : [longueur, largeur en cases, haut (arrête balles et regard), sols]
export const GROS = {
  busScolaire: [5, 2, true, TOUT], busVille: [6, 2, true, DUR], demenageur: [4, 2, true, TOUT], semi: [7, 2, true, DUR], citerne: [6, 2, true, DUR], helico: [5, 3, true, TOUT],
  ambulance: [3, 2, true, DUR], brulee: [2, 1, false, TOUT], retournee: [2, 1, false, TOUT], poteau: [5, 1, false, TOUT], tronc: [4, 1, false, MOU], meubles: [2, 1, false, TOUT], tente: [2, 2, false, TOUT],
  brasero: [1, 1, false, TOUT], canape: [2, 1, false, TOUT], toilettes: [1, 1, true, TOUT], caddies: [2, 1, false, DUR], panneau: [3, 1, false, TOUT], beton: [2, 1, false, DUR], projecteur: [1, 1, false, DUR],
  palettes: [1, 1, false, DUR], bobine: [1, 1, false, DUR], barque: [3, 1, false, DUR], fleche: [7, 1, false, DUR], piscineGonflable: [2, 2, false, MOU], balancoire: [2, 1, false, MOU], barbecue: [1, 1, false, [...MOU, PAVE]], triage: [2, 1, false, DUR],
};
// Petits objets, qu'on traverse : [poids] ; la lettre dit où : r chaussée, t trottoir ou pavé, h herbe
const PETITS = {
  papiers: 'rth', sac: 'rth', cartons: 'rth', valise: 'rth', chariot: 'rt', cone: 'r', pneu: 'rth', velo: 'th', jouet: 'th', chaise: 'th', televiseur: 'th', matelas: 'th', planches: 'rth', gravats: 'rt', bouteilles: 'rt',
  douilles: 'rt', vetements: 'rth', croix: 'h', housse: 'rth', herbes: 'th', touffe: 'h', branche: 'rth', barriere: 'rt', nain: 'h', palette: 'rt', filet: 'rt', poisson: 'rt', perfusion: 'rt', brancard: 'rt', masque: 'rt', poubelle: 'th', tole: 'rth',
};
// Par carte : gros [sorte, nombre…], petits { sorte : poids }, densité (part des cases), appât { sorte porteuse, nom, cri }, morts, taches
const CARTES = {
  suburbs: {
    gros: [['busScolaire', 1], ['demenageur', 2], ['poteau', 6], ['brulee', 9], ['retournee', 4], ['meubles', 14], ['tronc', 9], ['canape', 8], ['tente', 3], ['brasero', 6], ['balancoire', 7], ['piscineGonflable', 5], ['barbecue', 8], ['toilettes', 1], ['beton', 3]],
    petits: { papiers: 9, sac: 11, cartons: 7, valise: 6, pneu: 3, velo: 4, jouet: 7, chaise: 5, televiseur: 3, matelas: 3, planches: 6, bouteilles: 3, vetements: 5, croix: 4, housse: 3, herbes: 12, touffe: 34, branche: 9, nain: 2, poubelle: 7, cone: 2, douilles: 2, gravats: 3 },
    densite: .075, appat: { sur: 'busScolaire', nom: 'le klaxon du bus', cri: 'POUEEET !' }, morts: 0, sale: .75,
  },
  stripmall: {
    gros: [['citerne', 1], ['semi', 1], ['caddies', 9], ['brulee', 9], ['retournee', 4], ['tente', 7], ['meubles', 7], ['toilettes', 3], ['panneau', 3], ['brasero', 6], ['beton', 7], ['poteau', 3], ['palettes', 6]],
    petits: { papiers: 14, sac: 10, cartons: 14, chariot: 11, cone: 6, pneu: 4, valise: 4, bouteilles: 5, vetements: 5, housse: 3, herbes: 9, touffe: 12, barriere: 5, palette: 4, planches: 3, gravats: 4, douilles: 3, televiseur: 4, tole: 3 },
    densite: .07, appat: { sur: 'semi', nom: 'la corne du camion', cri: 'TUUUUT !' }, morts: 16, sale: .8,
  },
  tripledeckers: {
    gros: [['meubles', 16], ['brulee', 9], ['retournee', 3], ['canape', 10], ['brasero', 10], ['poteau', 6], ['projecteur', 5], ['beton', 6], ['tronc', 3], ['tente', 3], ['palettes', 6], ['demenageur', 1]],
    petits: { papiers: 10, sac: 14, cartons: 9, matelas: 5, chaise: 6, televiseur: 4, planches: 9, bouteilles: 8, douilles: 9, vetements: 6, housse: 3, herbes: 9, touffe: 10, gravats: 8, barriere: 4, pneu: 6, velo: 3, poubelle: 6, palette: 3, croix: 2 },
    densite: .085, appat: { sur: 'canape', nom: 'la chaîne hi-fi', cri: 'BOUM BOUM BOUM' }, morts: 14, sale: .9,
  },
  downtown: {
    gros: [['helico', 1], ['busVille', 2], ['ambulance', 4], ['brulee', 9], ['retournee', 3], ['tente', 7], ['beton', 12], ['triage', 8], ['projecteur', 5], ['brasero', 5], ['poteau', 3], ['meubles', 5], ['toilettes', 2]],
    petits: { papiers: 16, sac: 9, housse: 10, perfusion: 5, brancard: 5, masque: 6, valise: 8, vetements: 6, gravats: 10, barriere: 7, cone: 5, douilles: 7, bouteilles: 3, herbes: 6, touffe: 5, cartons: 6, velo: 2, tole: 3 },
    densite: .085, appat: { sur: 'ambulance', nom: 'la sirène de l’ambulance', cri: 'PIN-PON !' }, morts: 16, sale: .85,
  },
  port: {
    gros: [['fleche', 1], ['semi', 2], ['palettes', 14], ['bobine', 9], ['barque', 4], ['brulee', 6], ['retournee', 2], ['brasero', 8], ['beton', 5], ['tente', 4], ['meubles', 3], ['projecteur', 4]],
    petits: { papiers: 7, sac: 7, cartons: 8, palette: 9, filet: 8, poisson: 5, planches: 9, tole: 9, valise: 9, vetements: 6, housse: 5, douilles: 7, pneu: 6, gravats: 6, cone: 3, barriere: 4, herbes: 5, bouteilles: 4 },
    densite: .07, appat: { sur: 'semi', nom: 'la corne du camion', cri: 'TUUUUT !' }, morts: 14, sale: .9,
  },
};
export const CHAOS = CARTES;
const FLAMMES = { brasero: [30, .5], citerne: [40, 1.6] };   // hauteur [u], force ; une épave brûlée sur trois fume encore

export function semerChaos(map, seed = 1, quartier = 1) {
  const C = CARTES[map.id]; if (!C) return map;
  const rng = graine((seed ^ 0x5bd1e995) >>> 0), { cols, rows, grid, tile: T } = map, D = map.decors || (map.decors = []);
  const dessous = map.dessous = map.dessous || new Map(), feux = map.feux = [], taches = map.taches = [], bas = map.zones ? map.zones[0].rect : [0, 0, cols, rows]; map.sale = C.sale;
  const lire = (c, r) => (c < bas[0] || r < bas[1] || c >= bas[2] || r >= bas[3] ? -1 : grid[r * cols + c]), libre = t => TOUT.includes(t), unDe = l => l[Math.floor(rng() * l.length)];
  const alea = (a, b) => a + rng() * (b - a);
  // dedans : là où l'on vit ou ce qui a déjà son décor
  const boites = [...(map.interieurs || []).map(b => b.rect), map.magasin, map.ferry].filter(Boolean), dedans = (c, r) => boites.some(([a, b, d, e]) => c >= a - .01 && c < d && r >= b && r < e);
  const loin = (x, y, l, d) => l.every(o => Math.hypot(o[0] * T - x, o[1] * T - y) > d * T), pts = l => l.filter(Boolean).map(o => (Array.isArray(o) ? [o[0] / T, o[1] / T] : [o.x / T, o.y / T]));
  const coeurs = pts([map.start, map.objectif, map.sortie, map.essence, map.ralliement, map.chien, ...(map.passages || [])]), buts = pts([...map.conteneurs, ...map.barrels.map(b => b)]), pieds = pts([...map.conteneurs.filter(c => c.pied && c.sorte !== 'placard').map(c => c.pied)]);
  const portes = (map.interieurs || []).flatMap(b => b.portes.map(p => [p[0] + .5, p[1] + .5]));
  const rondes = map.zombies.filter(z => z.ronde).map(z => z.ronde.map(p => [p[0] / T, p[1] / T])), occupe = new Set();
  const surRonde = (c, r) => rondes.some(([[a, b], [d, e]]) => { const l = (d - a) ** 2 + (e - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((c - a) * (d - a) + (r - b) * (e - b)) / l)); return Math.hypot(a + (d - a) * t - c, b + (e - b) * t - r) < 1.5; });
  const noms = map.labels || [], surNom = (c, r) => noms.some(l => Math.abs(l.tx - c) < 3 && Math.abs(l.ty - r) < 1.2);

  // ---------- les gros ----------
  const candidats = []; for (let r = bas[1] + 2; r < bas[3] - 2; r++) for (let c = bas[0] + 2; c < bas[2] - 2; c++) if (libre(grid[r * cols + c]) && !dedans(c, r)) candidats.push([c, r]);
  const marge = map.start;
  function tenter(sorte) {
    const [L, P, haut, sols] = GROS[sorte];
    for (let t = 0; t < 60; t++) {
      const [c, r] = unDe(candidats), q = Math.floor(rng() * 4), l = q & 1 ? P : L, p = q & 1 ? L : P, x = (c + l / 2) * T, y = (r + p / 2) * T; let bon = true;
      for (let b = r - 1; b <= r + p && bon; b++) for (let a = c - 1; a <= c + l && bon; a++) {
        const k = lire(a, b), coeur = a >= c && a < c + l && b >= r && b < r + p;
        if (!libre(k) || occupe.has(b * cols + a) || dedans(a, b) || (coeur && !sols.includes(k))) bon = false;
        else if (coeur && (!loin((a + .5) * T, (b + .5) * T, buts, 1.5) || !loin((a + .5) * T, (b + .5) * T, pieds, 2.5) || !loin((a + .5) * T, (b + .5) * T, portes, 2.2) || surRonde(a + .5, b + .5))) bon = false;
      }
      if (!bon || !loin(x, y, coeurs, 4 + L / 2) || Math.hypot(x - marge[0], y - marge[1]) < (5 + L / 2) * T || map.zombies.some(z => Math.abs(z.x - x) < (l / 2 + .5) * T && Math.abs(z.y - y) < (p / 2 + .5) * T)) continue;
      for (let b = r; b < r + p; b++) for (let a = c; a < c + l; a++) { const k = b * cols + a; dessous.set(k, grid[k]); grid[k] = haut ? RAYON : MOBILIER; occupe.add(k); }
      const d = { sorte, x, y, q, n: Math.floor(rng() * 1e6), l: L, p: P }; D.push(d); return d;
    }
    return null;
  }
  let porteur = null;
  for (const [sorte, n] of C.gros) for (let i = 0; i < n; i++) {
    const d = tenter(sorte); if (!d) break; if (sorte === C.appat.sur && !porteur) porteur = d;
    const f = FLAMMES[sorte], x = d.x / T, y = d.y / T;
    if (f) feux.push({ x: d.x, y: d.y, h: f[0], f: f[1] }); else if (sorte === 'brulee' && rng() < .4) feux.push({ x: d.x, y: d.y, h: 26, f: rng() < .5 ? .7 : 0 });
    if (['brulee', 'citerne', 'helico', 'brasero'].includes(sorte)) taches.push({ x, y, r: d.l * .62 + .5, sorte: 'brule', n: d.n }); else if (['retournee', 'busScolaire', 'busVille', 'semi', 'ambulance'].includes(sorte)) taches.push({ x: x + alea(-1, 1), y: y + alea(-1, 1), r: 1.1 + d.l * .15, sorte: 'huile', n: d.n });
    if (['tente', 'triage', 'ambulance'].includes(sorte)) taches.push({ x: x + alea(-1.5, 1.5), y: y + alea(-1.5, 1.5), r: alea(.5, 1), sorte: 'sang', n: d.n });
  }
  // l'appât : de quoi faire du bruit ailleurs, une fois ; au bout de l'objet qui le porte, là où l'on peut se tenir
  if (porteur) {
    const { x, y, q, l } = porteur, e = (l / 2 + .25) * T, [a, b] = q & 1 ? [0, e] : [e, 0], s = SORTES.leurre;
    map.conteneurs.push({ id: map.conteneurs.length, x: x + a, y: y + b, sorte: 'leurre', nom: C.appat.nom, cri: C.appat.cri, duree: s.duree, bruit: s.bruit, alarme: 0, butin: [], sur: porteur.sorte });
  }

  // ---------- les petits ----------
  const listes = { r: [], t: [], h: [] };
  for (const [nom, poids] of Object.entries(C.petits)) for (const o of PETITS[nom]) for (let i = 0; i < poids; i++) listes[o].push(nom);
  const murs = (c, r) => { let n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!libre(lire(c + a, r + b))) n++; return n; };
  for (const [c, r] of candidats) {
    const k = r * cols + c, t = grid[k]; if (!libre(t) || occupe.has(k)) continue;
    const h = t === HERBE ? 'h' : t === ROUTE ? 'r' : 't', serre = murs(c, r), tas = Math.sin(c * .37 + seed % 97) * Math.sin(r * .31 + seed % 89);   // les ordures s'amassent contre les murs, et par quartiers
    if (rng() > C.densite * (h === 'h' ? 1.9 : 1) * (serre ? 1.9 : .8) * (1 + tas * .7)) continue;
    const x = (c + alea(.2, .8)) * T, y = (r + alea(.2, .8)) * T, sorte = unDe(listes[h]);
    if ((sorte === 'papiers' || sorte === 'vetements') && surNom(c, r)) continue;
    D.push({ sorte, x, y, ang: rng() * Math.PI * 2, n: Math.floor(rng() * 1e6) });
    if (serre && rng() < .4) D.push({ sorte: unDe(listes[h]), x: x + alea(-14, 14), y: y + alea(-14, 14), ang: rng() * Math.PI * 2, n: Math.floor(rng() * 1e6) });
    if (sorte === 'housse') taches.push({ x: x / T, y: y / T, r: .6, sorte: 'sang', n: c * 31 + r });
  }
  // dans le grand magasin : papiers et cartons entre les rayons
  if (map.magasin) { const [a, b, d, e] = map.magasin; for (let r = b; r < e; r++) for (let c = a; c < d; c++) if (grid[r * cols + c] === CARRELAGE && rng() < .09) D.push({ sorte: unDe(map.id === 'downtown' ? ['papiers', 'masque', 'vetements', 'perfusion'] : ['papiers', 'cartons', 'cartons', 'bouteilles', 'vetements']), x: (c + alea(.25, .75)) * T, y: (r + alea(.25, .75)) * T, ang: rng() * 6.28, n: Math.floor(rng() * 1e6) }); }

  // ---------- le sol ----------
  for (let i = 0; i < candidats.length / 70; i++) {
    const [c, r] = unDe(candidats), k = lire(c, r), s = rng(); if (k === HERBE) { if (s < .45) taches.push({ x: c + .5, y: r + .5, r: alea(.6, 1.8), sorte: 'boue', n: i }); else if (s < .6) taches.push({ x: c + .5, y: r + .5, r: alea(.4, .8), sorte: 'sang', n: i }); }
    else taches.push({ x: c + .5, y: r + .5, r: s < .3 ? alea(.4, 1.1) : alea(.6, 1.7), sorte: s < .34 ? 'sang' : s < .62 ? 'huile' : s < .75 ? 'brule' : 'trou', n: i });
  }

  // ---------- les morts du décor : un sur trois se relève ----------
  const espece = createEspeces(rng, map.id, quartier);
  for (let i = 0, t = 0; i < C.morts && t < C.morts * 30; t++) {
    const [c, r] = unDe(candidats), x = (c + .5) * T, y = (r + .5) * T; if (!libre(grid[r * cols + c]) || Math.hypot(x - map.start[0], y - map.start[1]) < 6 * T || !loin(x, y, buts, 1.2) || (map.camp && surRonde(c + .5, r + .5))) continue;
    map.zombies.push({ x, y, type: espece(), ang: rng() * Math.PI * 2, [rng() < .62 ? 'mort' : 'gisant']: true }); i++;
  }
  return map;
}
