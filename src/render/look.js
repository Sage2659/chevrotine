// Personnalisation du héros : coupe, couleur des cheveux, barbe, tenue, peau (listes de l'ancien jeu).
//   LOOK_OPTS [[clé, libellé, [[valeur, libellé], …]], …], LOOK_DEFAUT, loadLook(stockage), saveLook(look, stockage) ;
//   applyLook(personnage, pack, look) → maillage : habille un personnage tout juste créé (à la place d'applyOutfit et de
//     voxeliserPersonnage) ; son dispose() rend la géométrie ;
//   look.habits, facultatif et hors du menu : couleurs de la tenue civile (une tenue « civil… » de packs.js : OUTFITS ; civils.js) ;
//   preparerLook(pack, look) → { geometry, liberer() } : construit d'avance et retient. La géométrie est partagée par tous ceux
//     qui portent le même look ; elle est libérée quand le dernier la rend.
// Le corps nu est mis en cubes une seule fois, puis chaque look est peint et bâti cube par cube sur cette grille, en cubes de 5 cm ;
// la tête, le cou et les mains du héros sont sculptés à part en cubes de 2,5 cm (visage.js). Chaque cube suit UN os (cheveux, barbe,
// casque et masque : Head ; gilet, sac : le dos). Animations, coupe des membres (limbs.js) et cadavres marchent donc comme pour les autres.
// REPÈRE des plans ci-dessous, en cubes : x de part et d'autre du milieu (-1 et 0 sont les deux colonnes centrales, x > 0 : gauche du
// personnage) ; y = 0 à hauteur des yeux ; z = 0 à l'avant du visage, vers l'avant. Torse : x -4…3, y -12…-4, z -4…1 ;
// bassin : -16…-13 ; pieds : y -34. Les bras sont à l'horizontale (pose en T).
import * as THREE from 'three';
import { createCharacter } from './characters.js';
import { applyOutfit, zoneOfBone } from './outfits.js';
import { OUTFITS } from './packs.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpter } from './visage.js';
import { grilleCorps, afficherVoxels, maillerVoxels, voxeliserPersonnage } from './voxel.js';

export const CLE_LOOK = 'bunkerRush3dLook';
export const LOOK_OPTS = [
  ['hair', 'Coupe', [['court', 'Courte'], ['rase', 'Rasée'], ['crete', 'Crête'], ['long', 'Longue'], ['chignon', 'Chignon'], ['afro', 'Afro'], ['casquette', 'Casquette']]],
  ['hairColor', 'Cheveux', [['#3b2412', 'Bruns'], ['#141210', 'Noirs'], ['#d9b25a', 'Blonds'], ['#a5461d', 'Roux'], ['#9d9d9d', 'Gris'], ['#3a6fd8', 'Bleus']]],
  ['beard', 'Barbe', [['none', 'Aucune'], ['trois', '3 jours'], ['moustache', 'Moustache'], ['bouc', 'Bouc'], ['pleine', 'Pleine']]],
  ['outfit', 'Tenue', [['civil', 'Civil'], ['tactique', 'Tactique'], ['soldat', 'Soldat'], ['police', 'Police'], ['pompier', 'Pompier'], ['survie', 'Survivaliste'], ['medecin', 'Médecin'], ['nrbc', 'Combinaison NRBC']]],
  ['skin', 'Peau', [['#f1c27d', 'Claire'], ['#ffdbac', 'Très claire'], ['#e0ac69', 'Mate'], ['#c68642', 'Foncée'], ['#8d5524', 'Très foncée']]],
];
export const LOOK_DEFAUT = Object.freeze({ hair: 'court', hairColor: '#3b2412', beard: 'none', outfit: 'civil', skin: '#f1c27d' });

// Un choix inconnu est remplacé par celui du look par défaut.
const valide = l => Object.fromEntries(LOOK_OPTS.map(([cle, , opts]) => [cle, l && opts.some(o => o[0] === l[cle]) ? l[cle] : LOOK_DEFAUT[cle]]));
export function loadLook(stockage) {
  try { return valide(JSON.parse((stockage || globalThis.localStorage).getItem(CLE_LOOK))); } catch { return { ...LOOK_DEFAUT }; }
}
export function saveLook(look, stockage) {
  try { (stockage || globalThis.localStorage).setItem(CLE_LOOK, JSON.stringify(valide(look))); } catch { /* choix gardé pour la session */ }
}

// ---------- grille du corps nu ----------
const AVANT = 5, ARRIERE = 5, DESSUS = 6;           // cubes vides ajoutés pour les cheveux, casques, masque et sac
const corps = new WeakMap();                        // rôle chargé → base, jamais libérée
function base(pack) {
  const lr = pack.roles.hero;
  if (!corps.has(lr)) {
    const c = createCharacter(pack, 'hero', 'look');
    let f; try { f = grilleCorps(c); } finally { c.dispose(); }
    const g = f.grille, n = [g.n[0], g.n[1] + DESSUS, g.n[2] + AVANT + ARRIERE], os = new Int16Array(n[0] * n[1] * n[2]).fill(-1);
    for (let z = 0; z < g.n[2]; z++) for (let y = 0; y < g.n[1]; y++) for (let x = 0; x < n[0]; x++) os[x + n[0] * (y + n[1] * (z + ARRIERE))] = g.os[x + n[0] * (y + g.n[1] * z)];
    if (!f.yeux.length) throw new Error('Personnalisation : yeux introuvables sur le modèle');
    corps.set(lr, {
      n, os, taille: g.taille, min: [g.min[0], g.min[1], g.min[2] - ARRIERE * g.taille], bones: f.bones, inverse: f.inverse,
      zones: f.bones.map(zoneOfBone), yeux: f.yeux.map(o => [o.x, o.y, o.z + ARRIERE]), origine: [n[0] / 2, f.yeux[0].y, f.yeux[0].z + ARRIERE],
    });
  }
  return corps.get(lr);
}

// ---------- outils de peinture ----------
const lineaires = new Map(), _c = new THREE.Color();
const lineaire = hex => { if (!lineaires.has(hex)) lineaires.set(hex, _c.set(hex).toArray()); return lineaires.get(hex); };
const hasard = (x, y, z) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); };
const cote = x => Math.abs(x + .5);                 // distance au milieu du corps : .5, 1.5, 2.5…

function peintre(b) {
  const { n, origine: [X, Y, Z], bones, zones } = b, os = b.os.slice(), rgb = new Float32Array(os.length * 3);
  const id = (x, y, z) => x + X + n[0] * (y + Y + n[1] * (z + Z));
  const ajouts = new Set();                         // cubes posés en plus du corps : gardés même au cou
  const poser = (k, o, couleur) => { os[k] = o; ajouts.add(k); rgb.set(lineaire(couleur), k * 3); };
  // fn(k, x, y, z) pour chaque cube plein des zones demandées
  function chaque(noms, fn) {
    const oui = zones.map(z => noms.includes(z));
    for (let k = 0; k < os.length; k++) if (os[k] >= 0 && oui[os[k]]) fn(k, k % n[0] - X, Math.floor(k / n[0]) % n[1] - Y, Math.floor(k / (n[0] * n[1])) - Z);
  }
  const VERS = { x: [-1, 0, 0], X: [1, 0, 0], y: [0, -1, 0], Y: [0, 1, 0], z: [0, 0, -1], Z: [0, 0, 1] };
  const p = {
    ajouts, couleurEn: (x, y, z) => '#' + _c.fromArray(rgb, id(x, y, z) * 3).getHexString(),
    // couleur : '#rrggbb', ou (x, y, z) → '#rrggbb' (null : inchangé) ; test facultatif
    peindre(noms, couleur, test) {
      chaque(noms.split(' '), (k, x, y, z) => { if (test && !test(x, y, z)) return; const c = typeof couleur === 'function' ? couleur(x, y, z) : couleur; if (c) rgb.set(lineaire(c), k * 3); });
    },
    // un cube de plus devant les cubes des zones, vers chaque direction demandée (Z : devant, z : dos, x X : côtés) ; il suit le même os
    couche(noms, couleur, vers, test) {
      const neufs = [];
      chaque(noms.split(' '), (k, x, y, z) => { if (!test(x, y, z)) return; for (const d of vers) { const v = VERS[d], q = id(x + v[0], y + v[1], z + v[2]); if (os[q] < 0) neufs.push([q, os[k]]); } });
      for (const [q, o] of neufs) poser(q, o, couleur);
    },
    // bloc plein, bornes comprises ; symétrique si x = [-a - 1, a]
    bloc([x0, x1], [y0, y1], [z0, z1], couleur, os) {
      const o = bones.indexOf(os); if (o < 0) throw new Error(`Os inconnu : ${os}`);
      for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) poser(id(x, y, z), o, couleur);
    },
    paire(x0, x1, y, z, couleur, os) { p.bloc([x0, x1], y, z, couleur, os); p.bloc([-1 - x1, -1 - x0], y, z, couleur, os); },   // un bloc et son symétrique
    grille: { n, min: b.min, taille: b.taille, os, rgb },
  };
  return p;
}

// ---------- tenues ----------
const HAUT = 'torse bras avantbras', BAS = 'bassin cuisses mollets', NOIR = '#1c1d20';
const habits = (p, haut, bas, pieds = '#2b2926') => { p.peindre(HAUT, haut); p.peindre(BAS, bas); p.peindre('pieds', pieds); };
const ceinture = (p, c) => p.peindre('torse bassin', c, (x, y) => y === -13);
const bottes = (p, c, y = -28) => p.peindre('mollets pieds', c, (_, h) => h <= y);
// Casque : une coque de deux cubes, bord marqué, nuque couverte, jugulaire. p : pinceau de visage.js, en demi-cubes.
function casque(p, c, bord) {
  p.coque(c, (x, y, z) => y >= 3 || z <= -4 && y >= 0, 2); p.coque(bord, (x, y, z) => y === 2 || z <= -4 && y === -1, 2);
  p.coque(NOIR, (x, y, z) => z === -1 && y < 2 && y > -6); p.bloc([-2, 1], [-7, -7], [-1, -1], NOIR);
}
// Gilet : une épaisseur de plus devant et derrière, bretelles sur les épaules.
function gilet(p, c, bas = -11) {
  p.couche('torse', c, 'zZ', (x, y) => y >= bas && y <= -5 && cote(x) < 3);
  p.peindre('torse', c, (x, y) => y >= bas && y <= -7 && cote(x) >= 3); p.peindre('torse', c, (x, y) => y >= -5 && cote(x) > 1 && cote(x) < 3);
}
// tete(p) : coiffe, sculptée avec la tête (visage.js) ; cap : couleur de la casquette ; couvre : le casque ou la capuche cache la coupe (seuls les cheveux longs dépassent)
export const TENUES = {
  // tenue A : veste ouverte sur un sweat à capuche, jean ; corps du pack repris tel quel, voir original()
  civil: { cap: '#c45a24' },
  // chemise à carreaux, gilet porte-plaques à poches, genouillères
  tactique: {
    cap: '#6b6040', porter(p) {
      const c = '#8e3a32', f = '#5f2420';
      habits(p, (x, y, z) => ((y + 40) % 3 === 0) !== ((cote(x) - .5) % 3 === 0) ? f : c, '#3b3a33', '#5a4a35'); ceinture(p, '#2e2a1e');
      gilet(p, '#7a6a45'); p.couche('torse', '#5f5235', 'Z', (x, y, z) => z >= 1 && y >= -11 && y <= -9 && cote(x) !== 1.5 && cote(x) < 3);
      p.couche('torse', '#4a4029', 'Z', (x, y, z) => z >= 1 && y === -6 && cote(x) < 2);
      p.couche('mollets cuisses', '#2b2a26', 'Z', (x, y) => y >= -25 && y <= -22); p.peindre('mains', '#2f2d28'); bottes(p, '#5a4a35', -30);
    },
  },
  // treillis à taches, casque, brelage
  soldat: {
    cap: '#4a5a2c', couvre: true, tete(p) { casque(p, '#4a5a2c', '#3a4722'); }, porter(p) {
      const taches = ['#5b6b3a', '#5b6b3a', '#3d4a25', '#3d4a25', '#7f7650', '#4a5a30'], camo = (x, y, z) => taches[Math.floor(hasard(x >> 1, y >> 1, z >> 1) * 6)];
      habits(p, camo, camo, '#3a2f22'); bottes(p, '#3a2f22'); ceinture(p, '#2e2a1e');
      p.peindre('torse', '#2e2a1e', (x, y) => cote(x) === 2.5 && y >= -12);
      p.couche('torse bassin', '#4d4a30', 'Z', (x, y) => y <= -12 && y >= -14 && cote(x) > 1 && cote(x) < 4); p.couche('torse', '#4d4a30', 'z', (x, y) => y <= -10 && y >= -13 && cote(x) < 3);
    },
  },
  // chemise bleu nuit, gilet pare-balles à bandes claires, ceinturon
  police: {
    cap: '#15284a', porter(p) {
      habits(p, '#2f568f', '#18202e', NOIR); gilet(p, '#141c2c');
      p.couche('torse', '#dfe6ee', 'z', (x, y) => y === -7 && cote(x) < 3); p.bloc([-3, 2], [-9, -9], [2, 2], '#dfe6ee', 'spine_03'); p.bloc([1, 1], [-7, -7], [2, 2], '#e8c84a', 'spine_03');
      p.peindre('torse', '#dfe6ee', (x, y) => y === -9 && cote(x) >= 3);
      p.peindre('bras', '#dfe6ee', x => cote(x) === 7.5); ceinture(p, NOIR); p.couche('bassin torse', NOIR, 'xX', (x, y) => y <= -13 && y >= -15); bottes(p, NOIR, -30);
    },
  },
  // veste de feu à bandes, casque rouge à cimier et visière
  pompier: {
    cap: '#b3201b', couvre: true, tete(p) {
      const j = '#e8d23a', n = '#22314f';
      casque(p, '#c22a22', '#8f1c17'); p.bloc([-1, 0], [7, 8], [-7, 1], j); p.bloc([-1, 0], [3, 7], [-9, -8], j); p.bloc([-2, 1], [4, 6], [3, 3], j);
      p.bloc([-4, 3], [2, 2], [3, 4], '#8f1c17'); p.bloc([-5, 4], [-7, -2], [-8, -8], n); p.paire(4, 5, [-6, -2], [-7, -5], n);
    }, porter(p) {
      const n = '#22314f', j = '#e8d23a', g = '#cfd6dc';
      habits(p, n, n, NOIR); p.couche('bassin cuisses', n, 'zZxX', (x, y) => y >= -17);
      p.peindre('torse', (x, y) => y === -7 || y === -11 ? j : y === -8 || y === -12 ? g : null);
      p.peindre('avantbras', x => cote(x) === 11.5 ? j : cote(x) === 12.5 ? g : null); p.peindre('mollets', (x, y) => y === -27 ? j : y === -28 ? g : null); p.peindre('bras avantbras', NOIR, x => cote(x) > 13);
      p.peindre('mains', '#3b3128'); bottes(p, NOIR, -30);
      // bouteille d'air dans le dos : corps jaune, bandes et robinet, sangles
      p.bloc([-2, 1], [-11, -4], [-7, -5], j, 'spine_03'); p.bloc([-1, 0], [-11, -4], [-8, -8], j, 'spine_03'); p.paire(1, 1, [-11, -4], [-7, -7], '#c9b42c', 'spine_03');
      p.bloc([-2, 1], [-9, -9], [-7, -5], NOIR, 'spine_03'); p.bloc([-1, 0], [-9, -9], [-8, -8], NOIR, 'spine_03'); p.bloc([-1, 0], [-3, -3], [-7, -6], g, 'spine_03');
      p.peindre('torse', NOIR, (x, y, z) => cote(x) === 2.5 && z >= -3 && y >= -10);
    },
  },
  // blouson de cuir, foulard, sac à dos et couverture roulée
  survie: {
    cap: '#4b5b3b', porter(p) {
      habits(p, '#6b4a2b', '#3a3a30', '#2c2217'); p.peindre('torse', '#b9ab8a', (x, y, z) => cote(x) < 1 && z >= 0 && y > -12); ceinture(p, '#2c2217'); bottes(p, '#2c2217', -29);
      p.peindre('mains', '#4a3a28', x => cote(x) < 16); p.peindre('torse', '#2c2217', (x, y, z) => cote(x) === 2.5 && z >= -3 && y >= -10);
      p.bloc([-3, 2], [-11, -5], [-7, -5], '#3f4a33', 'spine_03'); p.bloc([-2, 1], [-10, -8], [-8, -8], '#56633f', 'spine_03'); p.bloc([-3, 2], [-7, -7], [-7, -5], '#2c3324', 'spine_03');
      p.bloc([-4, 3], [-4, -3], [-7, -6], '#a08a55', 'spine_03'); p.paire(2, 2, [-4, -3], [-7, -6], '#5c4a2e', 'spine_03');
      p.bloc([-3, 2], [-4, -3], [-4, 0], '#9a3b2a', 'neck_01'); p.bloc([-2, 1], [-4, -4], [1, 1], '#9a3b2a', 'neck_01'); p.bloc([-1, 0], [-5, -5], [2, 2], '#7d2d20', 'spine_03');
    },
  },
  // blouse blanche ouverte, tenue de bloc, stéthoscope
  medecin: {
    cap: '#4c86a8', porter(p) {
      const b = '#e6ebee', o = '#cfd8dd', s = '#4c86a8';
      habits(p, b, s, '#dfe3e6'); p.peindre('torse', s, (x, y, z) => cote(x) < 1 && z >= -1); p.peindre('avantbras', o, x => cote(x) > 13); p.peindre('mains', '#7fc4d6');
      p.couche('bassin cuisses', b, 'zZxX', (x, y, z) => y >= -21 && y <= -13 && !(cote(x) < 1 && z >= -1)); p.peindre('bassin', b, (x, y, z) => y >= -13 && !(cote(x) < 1 && z >= -1));
      p.peindre('torse', '#2a2d33', (x, y, z) => z >= -3 && y === -4 && cote(x) < 4); p.couche('torse', '#2a2d33', 'Z', (x, y, z) => z >= -1 && y >= -7 && y <= -5 && cote(x) === 1.5);
      p.couche('torse', '#b9c2c9', 'Z', (x, y, z) => z >= 0 && y === -8 && x === 1); p.couche('torse', '#2f7fbf', 'Z', (x, y, z) => z >= 0 && y === -8 && x === -3);
      // croix verte (la croix rouge est un emblème protégé) : grande dans le dos, petite sur la poitrine
      const v = '#1f9a4c', croix = (x, y) => cote(x) < 1 && y >= -10 && y <= -5 || cote(x) < 3 && y >= -8 && y <= -7;
      p.couche('torse', v, 'z', croix); p.couche('torse', v, 'Z', (x, y, z) => z >= 0 && (x === 2 && y >= -8 && y <= -6 || y === -7 && x >= 1 && x <= 3));
    },
  },
  // combinaison étanche à capuche, masque à cartouche, harnais, bandes réfléchissantes
  nrbc: {
    cap: '#d8c22a', couvre: true, masque: true, tete(p) {
      const j = '#d8c22a', f = '#b8a31f', n = '#26282b';
      p.coque((x, y, z) => (z === 0 ? f : j), (x, y, z) => z <= 0 || y >= 4, 2); p.bloc([-4, 3], [-8, -7], [-6, 0], j); p.bloc([-4, 3], [-8, -3], [-8, -7], j); p.paire(3, 4, [-8, -3], [-7, -1], j);
      p.bloc([-4, 3], [-6, 3], [1, 2], n); p.bloc([-3, 2], [-5, 2], [3, 3], n); p.paire(1, 3, [-1, 1], [3, 3], '#8fd3e8'); p.paire(2, 2, [1, 1], [3, 3], '#e4f7fc');
      p.bloc([-2, 1], [-5, -3], [4, 5], '#6f7a80'); p.bloc([-1, 0], [-5, -3], [6, 6], '#a9b3b8'); p.paire(2, 3, [-5, -4], [4, 4], '#545c62');
    }, porter(p) {
      const j = '#d8c22a', f = '#b8a31f', g = '#c9ccd0', n = '#26282b';
      habits(p, j, '#cbb525', n); p.peindre('torse', g, (x, y) => y === -7 || y === -11); p.peindre('torse', n, (x, y) => cote(x) === 2.5); ceinture(p, n); p.peindre('mains', n); p.peindre('bras avantbras', (x) => cote(x) === 8.5 ? g : cote(x) > 13 ? n : null);
      p.peindre('mollets', (x, y) => y === -26 ? g : null); bottes(p, n, -29);
    },
  },
};

// Assemble le corps (cubes de 5 cm, sans la tête, le cou ni les mains) et les parties fines (2,5 cm) en un seul maillage.
// userData.grille : les cubes de 5 cm, tête et mains d'origine comprises, d'où viennent les moignons (limbs.js) ; userData.fin : parties fines.
function assembler(b, grille, ajouts, look, couleurMain) {
  const remplacee = b.zones.map(z => z === 'tete' || z === 'mains'), demi = b.taille / 2;
  const os = grille.os.map((o, k) => (o >= 0 && remplacee[o] && !ajouts.has(k) ? -1 : o));
  const fin = sculpter({ look, tenue: TENUES[look.outfit], couleurMain }), maillages = [maillerVoxels({ ...grille, os }, b.inverse)];
  for (const { os: nom, cubes } of fin) {
    const pts = [...cubes].map(([k, c]) => [...k.split(',').map(Number), c]), o = b.bones.indexOf(nom);
    if (o < 0) throw new Error(`Os inconnu : ${nom}`);
    const de = [0, 1, 2].map(e => Math.min(...pts.map(q => q[e]))), n = de.map((d, e) => Math.max(...pts.map(q => q[e])) - d + 1), N = n[0] * n[1] * n[2];
    const g = { n, taille: demi, min: de.map((d, e) => b.min[e] + b.origine[e] * b.taille + d * demi), os: new Int16Array(N).fill(-1), rgb: new Float32Array(N * 3) };
    for (const [x, y, z, c] of pts) { const k = x - de[0] + n[0] * (y - de[1] + n[1] * (z - de[2])); g.os[k] = o; g.rgb.set(lineaire(c), k * 3); }
    maillages.push(maillerVoxels(g, b.inverse, { variation: .035 }));
  }
  const geometry = mergeGeometries(maillages); for (const m of maillages) m.dispose();
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();
  geometry.name = 'voxel'; geometry.userData = { grille, yeux: [], fin };
  return geometry;
}
function construire(b, look) {
  const p = peintre(b), t = TENUES[look.outfit], borne = (v, a, z) => Math.max(a, Math.min(z, Math.floor(v / 2)));
  p.peindre('tete mains torse bras avantbras bassin cuisses mollets pieds', look.skin);
  t.porter(p);
  // gant ou peau : couleur du cube de 5 cm le plus proche
  return assembler(b, p.grille, p.ajouts, look, (x, y, z) => p.couleurEn(borne(x, 14, 18), borne(y, -6, -5), borne(z, -3, -2)));
}

// Tenue civile : le corps du pack lui-même (tenue A), cube pour cube ; seules la tête et les mains sont sculptées ici.
function original(pack, b, look) {
  const { desc } = pack.roles.hero, tenue = look.habits || desc.outfit, c = createCharacter(pack, 'hero', tenue);
  try {
    applyOutfit(c, tenue, desc);
    return assembler(b, voxeliserPersonnage(c, { yeux: desc.yeux }).geometry.userData.grille, new Set(), look, () => look.skin);
  } finally { c.dispose(); }
}

// ---------- géométries partagées ----------
const enMemoire = new Map();                        // look → { geometry, tenants }
export const looksEnMemoire = () => enMemoire.size;
export function preparerLook(pack, look) {
  const l = valide(look); if (l.outfit === 'civil' && look && OUTFITS[look.habits]) l.habits = look.habits;
  const b = base(pack), cle = b.inverse.elements.join() + JSON.stringify(l);
  let e = enMemoire.get(cle), rendu = false;
  if (!e) enMemoire.set(cle, e = { geometry: l.outfit === 'civil' ? original(pack, b, l) : construire(b, l), tenants: 0 });
  e.tenants++;
  return {
    geometry: e.geometry,
    liberer() { if (rendu) return; rendu = true; if (!--e.tenants) { e.geometry.dispose(); enMemoire.delete(cle); } },
  };
}

export function applyLook(character, pack, look) {
  if (character.outfitApplied) throw new Error(`Tenue déjà appliquée (${character.outfitApplied}) : créer un nouveau personnage`);
  const l = preparerLook(pack, look), liberer = character.dispose;
  character.outfitApplied = 'look';
  character.dispose = () => { liberer.call(character); l.liberer(); };
  return afficherVoxels(character, l.geometry);
}

// Héros 2 (coopération) : le même visage, mais une autre tenue et d'autres cheveux, pour qu'on les distingue d'un coup d'œil.
export function lookJoueur2(look) {
  const l = { ...LOOK_DEFAUT, ...look };
  return { ...l, outfit: l.outfit === 'tactique' ? 'pompier' : 'tactique', hairColor: l.hairColor === '#d9b25a' ? '#141210' : '#d9b25a' };
}
