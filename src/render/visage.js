// Tête, cou et mains du HÉROS, sculptés en cubes de 2,5 cm (le reste du corps et les ennemis : 5 cm). Une tête de 5 cubes de haut
// n'a pas la place d'un visage lisible ; ici elle en a 12 : yeux, sourcils, nez, bouche, oreilles, mâchoire, et une main a un pouce.
//   sculpter({ look, tenue, couleurMain }) → [{ os: 'Head'…, cubes: Map('x,y,z' → '#rrggbb') }]
//     tenue.tete(p) : coiffe de la tenue (casque, capuche) ; tenue.couvre, tenue.masque : voir look.js ;
//     couleurMain(x, y, z) → '#rrggbb' : gant ou peau, en demi-cubes.
// REPÈRE, en demi-cubes : celui de look.js, multiplié par 2. Tête : x -4…3, y -6 (menton) … 5 (sommet), yeux en y = 0,
// z -6 (nuque) … 1 (visage), nez jusqu'à z = 3. Main gauche (pose en T, paume vers le bas) : x 28 (poignet) … 36, z -6 (petit doigt) … -1 (pouce).
import * as THREE from 'three';

const _a = new THREE.Color(), _b = new THREE.Color();
export const melange = (a, b, t) => '#' + _a.set(a).lerp(_b.set(b), t).getHexString();
const cote = x => Math.abs(x + .5);                 // .5, 1.5, 2.5…

// ---------- crâne ----------
// par hauteur : demi-largeur, avant, arrière
const COUPE = { 5: [3, -1, -5], 4: [4, 0, -6], 3: [4, 1, -6], 2: [4, 1, -6], 1: [4, 1, -6], 0: [4, 1, -6], '-1': [4, 1, -6], '-2': [4, 1, -5], '-3': [4, 1, -4], '-4': [4, 1, -3], '-5': [3, 1, -2], '-6': [2, 1, -1] };
export function crane(x, y, z) {
  const c = COUPE[y]; if (!c) return false;
  const [l, av, ar] = c, a = cote(x);
  return a < l && z <= av && z >= ar && !(a > l - 1 && (z > av - 1 || z < ar + 1));   // coins arrondis
}

function pinceau() {
  const cubes = new Map(), cle = (x, y, z) => `${x},${y},${z}`;
  const p = {
    cubes,
    un(x, y, z, c) { if (c) cubes.set(cle(x, y, z), c); else cubes.delete(cle(x, y, z)); },
    bloc([x0, x1], [y0, y1], [z0, z1], c) { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) p.un(x, y, z, c); },
    // un bloc à gauche (x ≥ 0) et son symétrique
    paire(x0, x1, y, z, c) { p.bloc([x0, x1], y, z, c); p.bloc([-1 - x1, -1 - x0], y, z, c); },
    // recolore les cubes déjà posés ; c : couleur ou (x, y, z, actuelle) → couleur (null : inchangé)
    teindre(c, test) { for (const [k, v] of cubes) { const [x, y, z] = k.split(',').map(Number); if (test && !test(x, y, z)) continue; const n = typeof c === 'function' ? c(x, y, z, v) : c; if (n) cubes.set(k, n); } },
    // enveloppe du crâne, d'épaisseur e, là où test(x, y, z) est vrai
    coque(c, test, e = 1) {
      for (let z = -6 - e; z <= 1 + e; z++) for (let y = -6 - e; y <= 5 + e; y++) for (let x = -4 - e; x <= 3 + e; x++) {
        if (crane(x, y, z) || !test(x, y, z)) continue;
        let pres = false;
        for (let i = -e; i <= e && !pres; i++) for (let j = -e; j <= e && !pres; j++) for (let k = -e; k <= e && !pres; k++) if (Math.abs(i) + Math.abs(j) + Math.abs(k) <= e && crane(x + i, y + j, z + k)) pres = true;
        if (pres) p.un(x, y, z, typeof c === 'function' ? c(x, y, z) : c);
      }
    },
  };
  return p;
}

function visage(p, peau, poil) {
  const ombre = melange(peau, '#5a2a1c', .22), levre = melange(peau, '#8e2f2c', .5);
  for (let z = -6; z <= 1; z++) for (let y = -6; y <= 5; y++) for (let x = -4; x <= 3; x++) if (crane(x, y, z)) p.un(x, y, z, peau);
  p.teindre(ombre, (x, y, z) => y <= -5 && z < 1 || y === -6);                // sous la mâchoire
  p.paire(4, 4, [-2, 1], [-3, -2], peau); p.paire(4, 4, [-1, 0], [-2, -2], ombre);   // oreilles
  p.paire(1, 2, [-1, 0], [1, 1], '#efe9df'); p.paire(1, 1, [-1, 0], [1, 1], '#5b3a22'); p.paire(1, 1, [-1, -1], [1, 1], '#22150d');   // blanc, iris, pupille
  p.paire(1, 2, [2, 2], [1, 1], poil); p.paire(3, 3, [2, 2], [0, 0], poil);     // sourcils, à plat : en relief ils font une ombre sévère
  p.bloc([-1, 0], [-2, -1], [2, 2], peau); p.bloc([-1, 0], [-2, -2], [3, 3], peau); p.paire(1, 1, [-2, -2], [1, 1], ombre);   // arête, bout, ailes du nez
  p.bloc([-2, 1], [-4, -4], [1, 1], levre); p.bloc([-1, 0], [-4, -4], [1, 1], melange(levre, '#3a1010', .35));
  p.bloc([-1, 0], [-5, -5], [2, 2], peau);                                     // menton
}

// ---------- coupes : c = couleur, f = mèches plus foncées ----------
const tempes = (x, y, z) => cote(x) > 4 && z >= -4 && y <= 1;                   // place des oreilles
const chevelure = (x, y, z) => (z >= 1 ? y >= 4 : z >= -1 ? y >= 2 : z >= -4 ? y >= 1 : y >= -2) && !tempes(x, y, z);
const COUPES = {
  court(p, c, f) {
    p.teindre(c, (x, y, z) => crane(x, y, z) && chevelure(x, y, z)); p.coque((x, y, z) => (x + z * 2) % 5 === 0 ? f : c, chevelure);
    p.bloc([-3, 3], [6, 6], [-4, 0], c); p.bloc([-3, 1], [5, 5], [1, 1], c); p.bloc([-4, -1], [4, 4], [2, 2], f); p.bloc([-1, 2], [7, 7], [-3, 0], f);
  },
  rase(p, c, f, peau) { p.teindre(melange(peau, c, .6), (x, y, z) => crane(x, y, z) && (z >= 0 ? y >= 4 : z >= -3 ? y >= 1 : y >= -2)); },
  crete(p, c, f, peau) {
    COUPES.rase(p, c, f, peau);
    p.bloc([-1, 0], [4, 7], [-5, 1], c); p.bloc([-1, 0], [8, 9], [-4, 0], c); p.bloc([-1, 0], [8, 8], [1, 1], f); p.bloc([-1, 0], [-1, 6], [-7, -6], c); p.bloc([-1, 0], [2, 7], [-8, -8], f);
  },
  long(p, c, f) {
    COUPES.court(p, c, f);
    p.paire(4, 4, [-7, 4], [-5, -1], c); p.paire(3, 3, [2, 4], [1, 1], c); p.paire(4, 4, [-8, -1], [-1, -1], f); p.bloc([-4, 3], [-9, 3], [-8, -7], c); p.paire(1, 1, [-10, 2], [-8, -8], f); p.bloc([-3, 2], [-10, -10], [-8, -7], c);
  },
  chignon(p, c, f) {
    p.teindre(c, (x, y, z) => crane(x, y, z) && chevelure(x, y, z)); p.coque((x, y, z) => cote(x) === 1.5 ? f : c, (x, y, z) => chevelure(x, y, z) && z < 1);
    p.bloc([-1, 0], [3, 4], [-8, -8], '#7a2e2a'); p.bloc([-2, 1], [2, 5], [-10, -9], c); p.bloc([-3, 2], [3, 4], [-10, -9], c); p.bloc([-1, 0], [3, 4], [-11, -11], f);
  },
  afro(p, c, f) {
    for (let z = -11; z <= 3; z++) for (let y = -4; y <= 11; y++) for (let x = -9; x <= 8; x++) {
      if (z >= 1 && y <= 3 || z >= -1 && y <= 1 || y < 0 && z > -4 || crane(x, y, z) && !chevelure(x, y, z)) continue;   // visage et oreilles dégagés
      const h = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5, g = h - Math.floor(h);
      if (Math.hypot((x + .5) / 7.4, (y - 3.5) / 7.2, (z + 3.5) / 7) < .95 + .1 * g) p.un(x, y, z, g > .72 ? f : c);
    }
  },
  casquette(p, c, f, peau, cap) {
    const bord = melange(cap, '#000000', .35);
    p.teindre(c, (x, y, z) => crane(x, y, z) && chevelure(x, y, z)); p.coque(c, (x, y, z) => chevelure(x, y, z) && y < 3);
    p.coque(cap, (x, y) => y >= 3); p.bloc([-3, 2], [6, 6], [-5, -1], cap); p.bloc([-1, 0], [7, 7], [-3, -2], bord);
    p.bloc([-4, 3], [3, 3], [2, 4], bord); p.bloc([-3, 2], [3, 3], [5, 5], bord); p.bloc([-3, 2], [4, 5], [1, 1], cap);
  },
};

// ---------- barbes ----------
const machoire = (x, y, z) => crane(x, y, z) && y <= -3 && z >= -3 && !(y === -4 && z === 1 && cote(x) < 2);
const BARBES = {
  none() {},
  trois(p, c, f, peau) { p.teindre(melange(peau, c, .42), (x, y, z) => machoire(x, y, z) || y === -5 && z === 2); },
  moustache(p, c, f) { p.bloc([-2, 1], [-3, -3], [2, 2], c); p.paire(2, 2, [-4, -3], [2, 2], f); },
  bouc(p, c, f) { p.bloc([-2, 1], [-5, -5], [2, 2], c); p.bloc([-1, 0], [-7, -6], [1, 2], c); p.bloc([-1, 0], [-6, -6], [3, 3], f); },
  pleine(p, c, f) {
    p.teindre(c, machoire); BARBES.moustache(p, c, f);
    p.paire(2, 3, [-5, -2], [1, 1], c); p.paire(4, 4, [-4, -2], [-1, 0], c); p.paire(2, 2, [-6, -5], [1, 2], c); p.bloc([-2, 1], [-7, -5], [1, 2], c); p.bloc([-1, 0], [-7, -6], [3, 3], f); p.paire(0, 1, [-5, -5], [2, 2], c);
  },
};

// ---------- mains ----------
function main(couleur) {                              // main gauche : dos en haut, doigts légèrement pliés
  const p = pinceau(), nue = (x, y, z) => couleur(x, y, z), pose = (x, y, z, k = 0) => p.un(x, y, z, k ? melange(nue(x, y, z), '#2a120c', k) : nue(x, y, z));
  const bloc = ([x0, x1], [y0, y1], [z0, z1], k) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) pose(x, y, z, k); };
  bloc([28, 31], [-11, -9], [-6, -3]);                // paume
  [[-3, 35], [-4, 36], [-5, 35], [-6, 34]].forEach(([z, bout], i) => {   // index … petit doigt, un ton sur deux pour les séparer
    bloc([32, bout], [-11, -10], [z, z], i % 2 ? .17 : 0); pose(bout, -12, z, i % 2 ? .17 : .06);
  });
  bloc([29, 31], [-12, -10], [-2, -2]); bloc([31, 33], [-12, -11], [-1, -1], .05);   // pouce
  return p.cubes;
}
const symetrique = cubes => new Map([...cubes].map(([k, c]) => { const [x, y, z] = k.split(',').map(Number); return [`${-1 - x},${y},${z}`, c]; }));

export function sculpter({ look, tenue, couleurMain }) {
  const p = pinceau(), { skin: peau, hairColor: c } = look, f = melange(c, '#000000', .28), sourcil = melange(c, '#1a0f0a', .15);
  visage(p, peau, sourcil);
  COUPES[tenue.couvre && look.hair !== 'long' ? 'rase' : look.hair](p, c, f, peau, tenue.cap);
  if (!tenue.masque) BARBES[look.beard](p, c, f, peau);
  if (tenue.tete) tenue.tete(p);
  const cou = pinceau(), g = main(couleurMain);
  // le haut du cou suit la tête : coupée, elle laisse voir le moignon (limbs.js), posé sur la même couche de cubes
  const nuque = melange(peau, '#5a2a1c', .16); cou.bloc([-3, 2], [-8, -4], [-7, -2], nuque);
  for (let z = -7; z <= -2; z++) for (let x = -3; x <= 2; x++) if (!p.cubes.has(`${x},-3,${z}`)) p.un(x, -3, z, nuque);
  return [{ os: 'Head', cubes: p.cubes }, { os: 'neck_01', cubes: cou.cubes }, { os: 'hand_l', cubes: g }, { os: 'hand_r', cubes: symetrique(g) }];
}
