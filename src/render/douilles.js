// Douilles éjectées : une par tir de pistolet (laiton) ou de pompe (rouge), les étuis vides du double canon d'un coup, à la
// recharge. Elles partent à droite de l'arme, rebondissent sur le sol, les corps et les murs, puis restent au sol : MAX_DOUILLES en
// tout, la plus ancienne remplacée. Posée, une douille ne coûte plus rien ; seules celles qui sont sur un corps sont revues,
// quelques-unes par image, pour retomber quand il s'en va.
// Lit state (événements, relief, carte), ne le modifie jamais. Tout avance avec le dt reçu ; rien n'est créé après la création.
//   createDouilles(scene, { surSol }) → { update(state, dt), reset(), dispose(), stats() }
//   update : à chaque image, AVANT que state.events soit vidé ; surSol(genre) : premier choc d'une douille (son).
import * as THREE from 'three';
import { WEAPONS } from '../sim/config.js';
import { isWall } from '../sim/arena.js';
import { groundAt } from '../sim/ragdoll.js';
import { voxelGroup, materiauVoxel } from './voxel.js';
import { CUBE_ARME } from './weaponModels.js';

export const MAX_DOUILLES = 200;
const G = 620, REBOND = .42, FROTTE = .55, ARRET = 38;   // unités/s² ; parts gardées à chaque choc ; vitesse verticale où elle se pose
const MARCHE = 4;                                   // unités : un relief plus haut l'arrête comme un mur
const REVUES = 4;                                   // cases revues par image
const HAUT = 44, LAITON = '#e6b23c', ROUGE = '#d2352b';
// Par genre : longueur et épaisseur en cubes d'arme, culot (cubes de laiton au bout), distance de l'éjection devant le héros.
// chargeur : le chargeur vide des pistolets, qui tombe à la recharge (teinte : une seule couleur).
const GENRES = [{ nom: 'laiton', L: 4, e: 2, culot: 4, avant: 34 }, { nom: 'rouge', L: 6, e: 3, culot: 2, avant: 30 }, { nom: 'chargeur', L: 7, e: 3, culot: 0, avant: 14, teinte: '#2a2c30' }];
const CHARGEUR = 2;
const DEPART = 22;                                  // l'événement `shot` est à cette distance devant le héros (weapons.js : BOUCHE)

export function createDouilles(scene, { surSol = null } = {}) {
  const U = CUBE_ARME;
  const lots = GENRES.map(({ nom, L, e, culot, teinte }) => {
    const boite = (x, w, couleur) => ({ x: (x - L / 2) * U, y: 0, z: 0, w: w * U, h: e * U, d: e * U, couleur });
    const geo = voxelGroup(teinte ? [boite(0, L, teinte)] : L > culot ? [boite(0, culot, LAITON), boite(culot, L - culot, ROUGE)] : [boite(0, L, LAITON)], U).translate(0, -e * U / 2, -e * U / 2);
    const m = new THREE.InstancedMesh(geo, materiauVoxel(), MAX_DOUILLES);
    m.name = 'douilles:' + nom; m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.instanceMatrix.array.fill(0);
    scene.add(m);
    return m;
  });
  const demi = GENRES.map(g => g.e * U / 2);
  // par case : x, h, y, vx, vh, vy, cap, roulis, vitesse de cap, vitesse de roulis ; appui : hauteur du sol dessous
  const N = 10, d = new Float32Array(MAX_DOUILLES * N), appui = new Float32Array(MAX_DOUILLES);
  const genre = new Uint8Array(MAX_DOUILLES), mobile = new Uint8Array(MAX_DOUILLES), sonnee = new Uint8Array(MAX_DOUILLES);
  let suivante = 0, total = 0, mobiles = 0, revue = 0, graine = 4711;
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647, entre = (a, b) => a + alea() * (b - a);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

  function effacer(i) {
    const m = lots[genre[i]]; m.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); m.instanceMatrix.needsUpdate = true;
    if (mobile[i]) mobiles--;
  }
  // (x, y) : dans l'axe du tir ; avant : distance de là à la fenêtre d'éjection.
  // lache : il tombe de la main (chargeur), presque sans élan.
  function ejecter(state, x, y, ang, type, avant, lache = false) {
    const i = suivante, o = i * N, c = Math.cos(ang), s = Math.sin(ang), p = state.player; suivante = (suivante + 1) % MAX_DOUILLES;
    effacer(i); total = Math.max(total, i + 1);
    let px = x + c * avant - s * 5, py = y + s * avant + c * 5;           // droite du héros : (−s, c)
    if (isWall(state.map, px, py)) { px = p.x; py = p.y; }                // arme enfoncée dans un mur
    const cote = lache ? entre(5, 20) : entre(75, 125), axe = lache ? entre(-8, 8) : entre(-28, 18);
    d[o] = px; d[o + 1] = HAUT + (p.z0 || 0) + entre(-1, 1); d[o + 2] = py;
    d[o + 3] = -s * cote + c * axe; d[o + 4] = lache ? entre(0, 30) : entre(100, 160); d[o + 5] = c * cote + s * axe;
    d[o + 6] = -ang; d[o + 7] = 0; d[o + 8] = entre(-9, 9); d[o + 9] = entre(10, 22);
    genre[i] = type; mobile[i] = 1; sonnee[i] = 0; appui[i] = 0; mobiles++;
  }
  function lire(state) {
    for (let k = 0; k < state.events.length; k++) {
      const e = state.events[k];
      if (e.type === 'shot') {
        const w = WEAPONS[e.weapon]; if (!w || w.casse) continue;           // le double canon garde ses étuis jusqu'à la recharge
        const t = w.pellets > 1 ? 1 : 0; ejecter(state, e.x, e.y, e.ang, t, GENRES[t].avant - DEPART);
      } else if (e.type === 'recharge' && e.etape === 'ejecte') {
        const w = WEAPONS[e.weapon];
        if (w && w.casse) for (let n = 0; n < e.n; n++) ejecter(state, e.x, e.y, e.ang, 1, 24);   // canons basculés : les étuis vides
        else if (w && w.mag && !w.parCartouche) for (let n = 0; n < (w.dual ? 2 : 1); n++) ejecter(state, e.x, e.y, e.ang, CHARGEUR, GENRES[CHARGEUR].avant, true);   // le chargeur vide tombe
      }
    }
  }

  function bouger(state, i, dt) {
    const o = i * N, { map } = state, e = demi[genre[i]];
    d[o + 4] -= G * dt; d[o + 1] += d[o + 4] * dt; d[o + 6] += d[o + 8] * dt; d[o + 7] += d[o + 9] * dt;
    const nx = d[o] + d[o + 3] * dt, ny = d[o + 2] + d[o + 5] * dt, bas = d[o + 1] - e;
    if (isWall(map, nx, d[o + 2]) || groundAt(state, nx, d[o + 2]) - bas > MARCHE) d[o + 3] *= -.4; else d[o] = nx;
    if (isWall(map, d[o], ny) || groundAt(state, d[o], ny) - bas > MARCHE) d[o + 5] *= -.4; else d[o + 2] = ny;
    const sol = groundAt(state, d[o], d[o + 2]);
    if (bas > sol || d[o + 4] > 0) return;
    d[o + 1] = sol + e; appui[i] = sol;
    if (!sonnee[i]) { sonnee[i] = 1; if (surSol) surSol(GENRES[genre[i]].nom); }
    d[o + 4] *= -REBOND; d[o + 3] *= FROTTE; d[o + 5] *= FROTTE; d[o + 8] *= .5; d[o + 9] *= .6;
    if (d[o + 4] >= ARRET) return;
    d[o + 3] = d[o + 4] = d[o + 5] = 0; d[o + 7] = Math.round(d[o + 7] / Math.PI) * Math.PI;   // posée, à plat
    mobile[i] = 0; mobiles--;
  }
  function placer(i) {
    const o = i * N, m = lots[genre[i]];
    _p.set(d[o], d[o + 1], d[o + 2]); _e.set(0, d[o + 6], d[o + 7]); _q.setFromEuler(_e);
    m.setMatrixAt(i, _m.compose(_p, _q, _s)); m.instanceMatrix.needsUpdate = true;
  }
  // Le corps qui portait la douille est parti : elle retombe.
  function revoir(state) {
    for (let k = 0; k < REVUES && k < total; k++) {
      const i = revue = (revue + 1) % total;
      if (!mobile[i] && appui[i] > 1 && groundAt(state, d[i * N], d[i * N + 2]) < appui[i] - 1) { mobile[i] = 1; mobiles++; }
    }
  }

  return {
    update(state, dt) {
      lire(state);
      for (const m of lots) m.count = total;
      if (dt > 0) revoir(state);
      if (mobiles) for (let i = 0; i < total; i++) if (mobile[i]) { if (dt > 0) bouger(state, i, dt); placer(i); }
    },
    reset() {
      suivante = total = mobiles = revue = 0; mobile.fill(0); appui.fill(0);
      for (const m of lots) { m.count = 0; m.instanceMatrix.array.fill(0); m.instanceMatrix.needsUpdate = true; }
    },
    dispose() { for (const m of lots) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } },   // matériau partagé : jamais libéré
    stats: () => ({ total, mobiles }),
  };
}
