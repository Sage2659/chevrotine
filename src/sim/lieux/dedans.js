// Les cartes entièrement en intérieur du mode roguelite : un grand bâtiment, d'un bout à l'autre, fait de pièces qui se suivent. Pur, aléatoire par la graine.
//   DEDANS[id] = un lieu comme les autres (places.js : nom, w, h, e, s, danger, repere, batir (L)), avec dedans : vrai ; il tient lieu de carte à lui seul.
//   dessiner(rng, theme, l, p, e, s) → { g (jetons de plans.js, une ligne par rangée), pieces [[genre, c, r, l, p, nom]], salles [{ c, r, l, p, sorte, nom, travee }], cols (murs entre les travées) }
// Le bâtiment est coupé en travées, de gauche à droite : des couloirs étroits entre deux rangées de petites pièces, trois pièces empilées, une grande salle. Tout communique, par deux chemins au moins presque partout ; un meuble ne bouche jamais un passage.
import { PAVE, SOL } from './atelier.js';
import { GENRES } from './detours.js';

const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1]], OUVRE = 2;        // OUVRE : cases d'un passage sur le grand chemin

// ---------- les meubles d'une salle ----------
// P : { rng, l, p, mur(jeton, x, y, l, p), nord(jetons, pas), sud(…), ilots(jeton, l, p, dx, dy, options) }, x et y dans la salle. Un meuble qui boucherait un passage n'est pas posé.
const MEUBLER = {
  classe(P) { P.nord(['tu:2', 'kl', 'bi', 'pl'], 3); P.mur('bu', P.l - 3, 2, 2, 1); P.ilots('be', 1, 1, 2, 2, { y: 3 }); },
  cantine(P) { P.nord(['dt', 'px:2', 'ev', 'fr', 'dt'], 2); P.ilots('tg', 2, 1, 4, 3, { y: 2, x: 1 }); },
  cuisine(P) { P.nord(['fr', 'gr', 'px:2', 'cu', 'ev', 'fr'], 1); P.ilots('px', 3, 1, 5, 3, { y: 3, x: 1 }); },
  gymnase(P) { P.nord(['ha:3', 'ha:3', 'ce'], 2); P.ilots('ha', 3, 1, 6, 4, { y: 3, x: 2, part: .45 }); P.epars(['ct', 'ma', 'pl'], 3); },
  bureau(P) { P.nord(['kl', 'im', 'kl', 'bi', 'ft'], 2); P.ilots('bu', 2, 1, 4, 3, { y: 2, x: 1 }); },
  hall(P) { P.nord(['pl', 'dt', 'ha:3', 'pl', 'dt'], 3); P.ilots('ha', 3, 1, 6, 4, { y: 3, x: 2, part: .7 }); P.epars(['pl', 'ct'], 2); },
  couloir(P) { P.epars(['ce', 'ft', 'ct', 'pl', 'dt'], 2); },
  vestiaire(P) { P.nord(['ce', 'ce', 'ce', 'lw', 'dc'], 1); P.ilots('ha', 2, 1, 4, 3, { y: 3, x: 1 }); },
  boutique(P) { P.nord(['ra', 'ra', 'vf', 'ra', 'ap'], 1); P.ilots('gd', 1, 2, 3, 4, { y: 2, x: 1 }); P.mur('cs', P.l - 3, P.p - 2, 2, 1); },
  mode(P) { P.nord(['ar', 'ar', 'pm', 'pl'], 2); P.ilots('ps', 1, 1, 3, 2, { y: 2, x: 1 }); P.mur('cs', 1, P.p - 2, 2, 1); },
  arcade(P) { P.nord(['jb', 'dt', 'fl', 'jb'], 2); P.ilots('bd', 3, 2, 5, 4, { y: 2, x: 1 }); },
  resto(P) { P.nord(['gr', 'px:2', 'fr', 'jb'], 2); P.ilots('bt', 2, 1, 4, 3, { y: 2, x: 1 }); },
  chambre(P) { P.nord(['ld:2x2', 'ar', 'cf', 'ld:2x2', 'lw'], 1); P.ilots('fa', 1, 1, 4, 3, { y: 4, x: 1, part: .6 }); },
  salon(P) { P.nord(['bi', 'ch', 'pl', 'pi', 'ho'], 2); P.ilots('cn', 2, 1, 5, 3, { y: 2, x: 1 }); P.epars(['pl', 'gu'], 2); },
  bar(P) { P.nord(['ab:4', 'jb', 'fl'], 1); P.ilots('br', 4, 1, 9, 9, { y: 2, x: 0 }); P.ilots('tg', 2, 1, 4, 3, { y: 4, x: 1 }); },
  dortoir(P) { P.nord(['lf:1x2', '', 'lf:1x2', '', 'as', 'lf:1x2'], 0); P.sud(['lf:1x2', '', '', 'lf:1x2', ''], 0); },
  soins(P) { P.nord(['as', 'ap', 'lw', 'as'], 2); P.ilots('lf', 1, 2, 4, 5, { y: 2, x: 1 }); },
  attente(P) { P.nord(['pl', 'dt', 'ft', 'pl'], 3); P.ilots('ha', 3, 1, 5, 3, { y: 2, x: 1 }); P.mur('cp', P.l - 4, 2, 3, 1); },
  labo(P) { P.nord(['kl', 'as', 'im', 'ap'], 2); P.ilots('px', 3, 1, 5, 3, { y: 2, x: 1 }); },
  stock(P) { P.nord(['em', 'em', 'ct', 'em', 'ct'], 1); P.ilots('rk', 1, 3, 3, 5, { y: 2, x: 1 }); },
  quai(P) { P.nord(['ct', 'em', 'fu:2'], 3); P.ilots('pa', 2, 1, 4, 3, { y: 2, x: 1, part: .8 }); P.epars(['fk:1x2', 'fu', 'ct'], 3); },
  machines(P) { P.nord(['cb', 'ca', 'em', 'cb'], 2); P.ilots('mc', 2, 1, 4, 3, { y: 3, x: 1, part: .85 }); },
  atelier(P) { P.nord(['ek:2', 'el', 'ti', 'pe'], 2); P.ilots('ek', 2, 1, 5, 3, { y: 3, x: 1 }); P.epars(['pu', 'fu'], 2); },
};

// ---------- les thèmes ---------- grandes : [meublage, genre (sol et murs), nom] ; petites : pour les rangées ; couloir : genre du sol
export const THEMES = {
  lycee: { couloir: 'centre', entree: ['hall', 'centre', 'L’entrée'], grandes: [['cantine', 'superette', 'La cantine'], ['gymnase', 'refuge', 'Le gymnase'], ['bureau', 'bureaux', 'La bibliothèque']], petites: [['classe', 'enfant', 'La classe'], ['classe', 'bureaux', 'La salle d’anglais'], ['labo', 'pharmacie', 'Le laboratoire'], ['vestiaire', 'bains', 'Les vestiaires'], ['bureau', 'bureaux', 'La salle des profs'], ['cuisine', 'cuisine_pro', 'Les cuisines'], ['stock', 'reserve', 'La réserve'], ['soins', 'pharmacie', 'L’infirmerie']] },
  galerie: { couloir: 'banque', entree: ['hall', 'banque', 'L’atrium'], grandes: [['resto', 'diner', 'Les restaurants'], ['arcade', 'bar', 'La salle de jeux'], ['boutique', 'superette', 'Le supermarché']], petites: [['mode', 'centre', 'Le prêt-à-porter'], ['boutique', 'epicerie', 'L’épicerie'], ['boutique', 'pharmacie', 'La pharmacie'], ['stock', 'reserve', 'La réserve'], ['mode', 'salon', 'Les chaussures'], ['atelier', 'quincaillerie', 'La quincaillerie'], ['bureau', 'bureaux', 'Le bureau du gérant'], ['vestiaire', 'bains', 'Les vestiaires']] },
  hotel: { couloir: 'salon', entree: ['salon', 'banque', 'La réception'], grandes: [['bar', 'bar', 'Le bar'], ['cantine', 'salon', 'La salle à manger'], ['salon', 'salon', 'Le grand salon']], petites: [['chambre', 'chambre', 'La chambre'], ['chambre', 'chambre', 'La suite'], ['chambre', 'enfant', 'La chambre bleue'], ['machines', 'laverie', 'La buanderie'], ['cuisine', 'cuisine_pro', 'Les cuisines'], ['stock', 'reserve', 'La lingerie'], ['vestiaire', 'bains', 'Les bains']] },
  hopital: { couloir: 'pharmacie', entree: ['attente', 'pharmacie', 'Les urgences'], grandes: [['dortoir', 'pharmacie', 'La grande salle'], ['cantine', 'centre', 'La cafétéria'], ['attente', 'centre', 'La salle d’attente']], petites: [['soins', 'pharmacie', 'La salle de soins'], ['labo', 'cuisine_pro', 'Le laboratoire'], ['bureau', 'bureaux', 'Les archives'], ['dortoir', 'pharmacie', 'La chambre commune'], ['stock', 'reserve', 'La pharmacie centrale'], ['vestiaire', 'bains', 'Les douches'], ['cuisine', 'cuisine_pro', 'Les cuisines']] },
  usine: { couloir: 'garage', entree: ['quai', 'entrepot', 'La réception des marchandises'], grandes: [['stock', 'entrepot', 'Les rayonnages'], ['machines', 'garage', 'La salle des machines'], ['quai', 'entrepot', 'Le quai de chargement']], petites: [['atelier', 'garage', 'L’atelier'], ['bureau', 'bureaux', 'Les bureaux'], ['vestiaire', 'bains', 'Les vestiaires'], ['stock', 'reserve', 'La chambre froide'], ['cantine', 'superette', 'Le réfectoire'], ['machines', 'garage', 'La chaufferie'], ['quai', 'entrepot', 'Les palettes']] },
};

// Les travées, de l'entrée à la sortie : 'bouts' (le vestibule, une petite pièce de chaque côté), 'couloir' (deux cases de large, des pièces de part et d'autre), 'trois' (trois pièces
// l'une au-dessus de l'autre), 'traverse' (un couloir en travers) ; une seule 'grande' salle par bâtiment, deux au plus. Rien n'a plus de neuf cases de large, hors le couloir : on se bat de près.
const LARGEUR = { bouts: [6, 7], couloir: [12, 15], trois: [5, 7], traverse: [2, 2], grande: [8, 9] };
export function dessiner(rng, theme, l, p, e, s) {
  const Q = THEMES[theme], g = Array.from({ length: p }, () => Array(l).fill('..')), alea = (a, b) => a + Math.floor(rng() * (b - a + 1)), pioche = liste => { let r = []; return () => { if (!r.length) r = liste.map(v => [rng(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]); return r.pop(); }; };
  const grande = pioche(Q.grandes), petite = pioche(Q.petites), salles = [], cols = [], MI = p >> 1;
  // ---------- les travées ----------
  const sortes = ['bouts'], large = [alea(...LARGEUR.bouts)], fin = alea(...LARGEUR.bouts); let reste = l - large[0] - fin - 2, grandes = 0;   // reste : ce qu'il y a entre les deux bouts, murs compris
  while (reste >= 6) {
    const avant = sortes[sortes.length - 1], bon = [['couloir', 5], ['trois', 3], ['traverse', 4], ['grande', 3]].filter(([k]) => k !== avant && LARGEUR[k][0] + 1 <= reste && !(k === 'grande' && (grandes > 1 || sortes.length < 3)) && !(k === 'traverse' && (sortes.length < 2 || reste < 9)));
    if (!bon.length) break; let d = rng() * bon.reduce((a, b) => a + b[1], 0), k = bon[0][0]; for (const [n, v] of bon) { if ((d -= v) < 0) { k = n; break; } }
    const w = Math.min(reste - 1, alea(...LARGEUR[k])); if (k === 'grande') grandes++; sortes.push(k); large.push(w); reste -= w + 1;
  }
  for (let i = 1; reste > 0; i = i % (sortes.length - 1) + 1) if (sortes[i] !== 'traverse' || sortes.length < 3) { large[i]++; reste--; }   // ce qui reste, réparti
  sortes.push('bouts'); large.push(fin);
  let x = 0; large.forEach((w, i) => {
    const salle = (c, r, a, b, [sorte, genre, nom], axe = false) => salles.push({ c, r, l: a, p: b, sorte, genre, nom, travee: i, axe }), cloison = (c, r, a, b) => { for (let j = r; j < r + b; j++) for (let k = c; k < c + a; k++) g[j][k] = '##'; };
    if (i) { cloison(x - 1, 0, 1, p); cols.push(x - 1); }
    const couloir = ['couloir', Q.couloir, 'Le couloir'], k = sortes[i];
    if (k === 'grande') salle(x, 0, w, p, grande(), true);
    else if (k === 'traverse') salle(x, 0, w, p, couloir, true);
    else if (k === 'couloir') {
      const a = MI - 2 + alea(-2, 2), b = a + 3; cloison(x, a, w, 1); cloison(x, b, w, 1); salle(x, a + 1, w, 2, couloir, true);
      for (const [r, h] of [[0, a], [b + 1, p - b - 1]]) { const m = x + (w >> 1) + alea(-1, 1); cloison(m, r, 1, h); salle(x, r, m - x, h, petite()); salle(m + 1, r, x + w - m - 1, h, petite()); }
    } else {
      const j = k === 'trois' ? alea(-1, 1) : 0, a = MI - alea(3, 4) + j, b = MI + alea(2, 3) + j; cloison(x, a, w, 1); cloison(x, b, w, 1); salle(x, 0, w, a, petite()); salle(x, a + 1, w, b - a - 1, k === 'trois' ? petite() : i ? ['stock', 'reserve', 'La sortie de service'] : Q.entree, true); salle(x, b + 1, w, p - b - 1, petite());
    }
    x += w + 1;
  });
  // ---------- les passages ---------- deux cases sur le chemin qui traverse le bâtiment, une seule pour entrer dans une pièce
  const ouvert = new Set(), pres = new Set(), K = (c, r) => r * l + c, liens = salles.map(() => new Set());
  const percer = (c, r, enX, n) => { for (let k = 0; k < n; k++) { const a = enX ? c : c + k, b = enX ? r + k : r; g[b][a] = '[]'; ouvert.add(K(a, b)); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 3) pres.add(K(a + i, b + j)); } };
  // deux salles de part et d'autre d'un mur d'une case : [colonne ou rangée du mur, début, fin, vertical]
  const mitoyen = (a, b) => { const v = (u, w) => [Math.max(u[0], w[0]), Math.min(u[1], w[1])]; if (a.c + a.l + 1 === b.c) { const [d, f] = v([a.r, a.r + a.p], [b.r, b.r + b.p]); return f - d >= 2 ? [a.c + a.l, d, f, true] : null; } if (a.r + a.p + 1 === b.r) { const [d, f] = v([a.c, a.c + a.l], [b.c, b.c + b.l]); return f - d >= 2 ? [a.r + a.p, d, f, false] : null; } return null; };
  const relier = (i, j, m, n = 1) => { const [mur, d, f, v] = m, b = f - d >= n + 2 ? 1 : 0, k = alea(d + b, f - n - b); percer(v ? mur : k, v ? k : mur, v, n); liens[i].add(j); liens[j].add(i); };
  const paires = []; for (let i = 0; i < salles.length; i++) for (let j = 0; j < salles.length; j++) { const m = i !== j && mitoyen(salles[i], salles[j]); if (m) paires.push([i, j, m]); }
  for (const [i, j, m] of paires) { const a = salles[i], b = salles[j], axe = a.axe && b.axe; if (axe) relier(i, j, m, OUVRE); else if (rng() < (a.axe || b.axe ? .8 : .5)) relier(i, j, m); }
  for (;;) {                                          // tout doit communiquer
    const vu = new Set([0]), file = [0]; while (file.length) for (const n of liens[file.pop()]) if (!vu.has(n)) { vu.add(n); file.push(n); }
    if (vu.size === salles.length) break; const q = paires.find(([i, j]) => vu.has(i) !== vu.has(j)); if (!q) break; relier(...q);
  }
  for (const [c, r] of [[0, e], [l - 1, s]]) for (let j = -3; j <= 3; j++) for (let i = -4; i <= 4; i++) pres.add(K(c + i, r + j));
  // ---------- les meubles ----------
  const libre = () => { let n = 0; for (const q of g) for (const t of q) if (t === '..' || t === '[]') n++; return n; };
  const atteints = () => { const vu = new Uint8Array(l * p), f = [K(0, e)]; vu[f[0]] = 1; for (let i = 0; i < f.length; i++) { const c = f[i] % l, r = Math.floor(f[i] / l); for (const [a, b] of VOISINS) { const C = c + a, R = r + b; if (C < 0 || R < 0 || C >= l || R >= p || vu[K(C, R)] || (g[R][C] !== '..' && g[R][C] !== '[]')) continue; vu[K(C, R)] = 1; f.push(K(C, R)); } } return f.length; };
  let maj = 0;
  for (const q of salles) {
    const poser = (jeton, c, r, a = 1, b = 1) => {
      const C = q.c + c, R = q.r + r; if (c < 0 || r < 0 || c + a > q.l || r + b > q.p) return false; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) if (g[R + j][C + i] !== '..' || pres.has(K(C + i, R + j))) return false;
      const t = maj++ % 2 ? jeton.toUpperCase() : jeton, colle = (i, j) => (g[j] && g[j][i]) === t; let u = t; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) if (colle(C + i + 1, R + j) || colle(C + i - 1, R + j) || colle(C + i, R + j + 1) || colle(C + i, R + j - 1)) u = t === jeton ? jeton.toUpperCase() : jeton;
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) g[R + j][C + i] = u; if (atteints() === libre()) return true;
      for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) g[R + j][C + i] = '..'; return false;
    };
    const lire = t => { const [j, d = '1'] = t.split(':'), [a, b = 1] = d.split('x').map(Number); return [j, a, b]; }, rang = (liste, pas, part, sud) => { let c = alea(0, 1), i = alea(0, liste.length - 1); while (c < q.l) { const t = liste[i++ % liste.length]; if (!t) { c++; continue; } const [j, a, b] = lire(t); if (rng() < part) poser(j, c, sud ? q.p - b : 0, a, b); c += a + pas; } };
    MEUBLER[q.sorte]({ rng, l: q.l, p: q.p, mur: poser, nord: (liste, pas, part = .85) => rang(liste, pas, part, false), sud: (liste, pas, part = .85) => rang(liste, pas, part, true),
      ilots: (j, a, b, dx, dy, { x: x0 = 1, y: y0 = 2, part = .9 } = {}) => { for (let r = y0; r + b < q.p; r += dy) for (let c = x0; c + a < q.l; c += dx) if (rng() < part) poser(j, c, r, a, b); },
      epars: (liste, n) => { for (let i = 0; i < n; i++) { const [j, a, b] = lire(liste[alea(0, liste.length - 1)]); poser(j, alea(1, q.l - 2), alea(2, q.p - 2), a, b); } } });
  }
  return { g, pieces: salles.map(q => [q.genre, q.c, q.r, q.l, q.p, q.nom]), salles, cols, sortes };
}

// ---------- le bâtiment dans sa carte ----------
const COUR = 4;                                       // cases dehors, devant chaque entrée
function interieur({ nom, theme, enseigne, repere, couleur, l = 54, p = 18, danger = 2, sol = PAVE }) {
  const w = l + 2 + COUR * 2, h = p + 4, e = 2 + (p >> 1);
  return { nom, w, h, e, s: e, danger, repere, dedans: true, batir(L) {
    L.sol(sol, 0, 0, w, h); L.bord('muret', { e, s: e }); const v = p >> 1, D = dessiner(L.rng, theme, l, p, v, v), b = L.grand({ c: COUR, r: 1, l: l + 2, p: p + 2, plan: { id: theme, taille: [l, p], pour: [], porte: null, arriere: null, portes: [['W', v - 1], ['W', v], ['E', v - 1], ['E', v]], niveaux: { 0: { g: D.g, pieces: D.pieces } } }, enseigne, couleur });
    L.arbres([[1, 2], [w - 2, 2], [1, h - 3], [w - 2, h - 3]]); L.lampe(1, e - 4); L.lampe(w - 2, e + 4);
    // de quoi tenir, jamais dans les meubles : quelques munitions en chemin, et deux pièces de butin parmi celles qu'on peut ne pas ouvrir, l'une avant le milieu, l'autre après
    const pris = [], place = (q, bord = 1) => { for (let n = 0; n < 60; n++) { const c = q.c + bord + Math.floor(L.rng() * Math.max(1, q.l - 2 * bord)), r = q.r + bord + Math.floor(L.rng() * Math.max(1, q.p - 2 * bord)), bon = [[0, 0], ...VOISINS].every(([i, j]) => D.g[r + j] && D.g[r + j][c + i] === '..') && !pris.some(([a, d]) => Math.abs(a - c) + Math.abs(d - r) < 3); if (bon) { pris.push([c, r]); return [COUR + 1 + c, 2 + r]; } } return null; };
    const S = D.salles, n = Math.max(...S.map(q => q.travee)), poser = (f, q, plus) => { const o = place(q); if (o) f(...o, plus); }, dedans = { dedans: true };
    S.forEach((q, i) => { if (q.sorte === 'couloir') return; if (i % 3 === 0 || q.p === p) poser(L.munitions, q, dedans); if (q.travee && L.si(.35)) poser((c, r) => L.baril(c, r), q); });
    const genres = L.melange(['armes', L.unDe(['soins', 'reserve', 'planque'])]); [q => q.travee <= n / 2, q => q.travee > n / 2].forEach((ici, k) => { const l = L.melange(S.map((q, i) => i).filter(i => !S[i].axe && ici(S[i]))), G = GENRES[genres[k]]; for (const i of l) if (L.garnir(b, G.lot(L), b.pieces[i].rect, G.nom)) break; });
    return b;
  } };
}
export const DEDANS = {
  lycee: interieur({ nom: 'Le lycée', theme: 'lycee', enseigne: ['HIGH SCHOOL', '#2c4a63'], repere: 'Le gymnase', couleur: '#8d5a45', sol: PAVE }),
  galerie: interieur({ nom: 'La galerie marchande', theme: 'galerie', enseigne: ['SHOPPING MALL', '#7a2230'], repere: 'L’atrium', couleur: '#a48a6c', l: 56 }),
  hotel: interieur({ nom: 'Le grand hôtel', theme: 'hotel', enseigne: ['GRAND HOTEL', '#5a3a22'], repere: 'Le bar', couleur: '#7d3f36', l: 50 }),
  hopital: interieur({ nom: 'L’hôpital', theme: 'hopital', enseigne: ['CITY HOSPITAL', '#a33a2c'], repere: 'Les urgences', couleur: '#9aa2a4', l: 56, danger: 3 }),
  usine: interieur({ nom: 'La conserverie', theme: 'usine', enseigne: ['HARBOR CANNERY', '#33291f'], repere: 'La salle des machines', couleur: '#6f7a7d', l: 56, p: 20, sol: SOL }),
};
