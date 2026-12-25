// Membres coupés : os réduits à zéro sur le personnage, moignons, et morceaux tombés au sol.
//  - applyMissing(character, flags) : flags = { armL, armR, legL, legR (false = perdu), headless (true = perdue) }.
//    L'os coupé (coude, genou, tête) et sa descendance sont réduits à zéro après chaque image d'animation, tant que
//    le membre manque ; un membre rendu retrouve l'échelle qu'avait son os. Moignon : une couche de cubes rouges
//    accrochée à l'os parent, à la place des premiers cubes disparus. Peut être rappelée à
//    chaque image : ne fait rien si les pertes n'ont pas changé ;
//  - cribler(character, cote) : la jambe 'L' ou 'R' criblée de balles, trous sombres et sang, de la cuisse au pied ; null : intacte.
//    Peut être rappelée à chaque image. Duel : une jambe n'y est jamais arrachée ;
//  - lossesOf(o) : flags d'un ennemi ou d'un cadavre de la simulation (un cracheur a armL = armR = false sans avoir
//    perdu ses bras). Objet réutilisé : à lire tout de suite ;
//  - limbGeometry(loadedPack, role, part) : morceau rigide (part : PARTIES), en MÈTRES comme le modèle, centré sur
//    l'origine, couché dans sa position de repos ; à afficher avec materiauVoxel(), à l'échelle desc.scale ×
//    ETYPES[type].scale. Les cubes viennent de la grille du personnage (geometry.userData.grille). En cache,
//    jamais libérée ; null si le rôle n'a pas de rendu voxel ou pas l'os ;
//  - createGibs(scene) : dessine state.gibs, un InstancedMesh par type et par partie, réservés par prepare(pack).
import * as THREE from 'three';
import { createCharacter } from './characters.js';
import { applyOutfit, attachToBone } from './outfits.js';
import { descVariante, nbVariantes, varianteDe } from './packs.js';
import { voxeliserPersonnage, maillerVoxels, voxelGroup, materiauVoxel, VOXEL_U } from './voxel.js';
import { ETYPES } from '../sim/config.js';
import { MAX_GIBS } from '../sim/gibs.js';

export const ROUGE_COUPE = '#8c1010';
// Coupes : os réduit à zéro et os qui porte le moignon.
const COUPES = {
  armL: { os: 'lowerarm_l', parent: 'upperarm_l' }, armR: { os: 'lowerarm_r', parent: 'upperarm_r' },
  legL: { os: 'calf_l', parent: 'thigh_l' }, legR: { os: 'calf_r', parent: 'thigh_r' },
  head: { os: 'Head', parent: 'neck_01' },
};
const NOMS = Object.keys(COUPES);
export const PARTIES = [...NOMS, 'torso'];
const TRONC = /^(spine|clavicle|neck|pelvis)/i;
// Position de repos : jambe et torse sur le dos, tête sur la joue ; les bras sont déjà à l'horizontale.
const COUCHER = { legL: ['X', -Math.PI / 2], legR: ['X', -Math.PI / 2], torso: ['X', -Math.PI / 2], head: ['Z', Math.PI / 2] };
const perdu = (flags, part) => (part === 'head' ? flags.headless === true : flags[part] === false);

const _pertes = { armL: true, armR: true, legL: true, legR: true, headless: false };
export function lossesOf(o) {
  const bras = !o.type || !!(ETYPES[o.type] && ETYPES[o.type].arms);   // sans type : un héros vivant
  _pertes.armL = !(bras && o.armL === false); _pertes.armR = !(bras && o.armR === false);
  _pertes.legL = o.legL !== false; _pertes.legR = o.legR !== false; _pertes.headless = o.headless === true;
  return _pertes;
}

// Cubes d'une partie : Uint8Array sur la grille. Les os des doigts et orteils sont déjà ramenés à main et pied (voxel.js).
function selection(grille, bones, part) {
  const pris = new Set();
  if (part === 'torso') bones.forEach((b, i) => { if (TRONC.test(b.name)) pris.add(i); });
  else {
    const racine = bones.find(b => b.name === COUPES[part].os), dedans = new Set();
    if (racine) racine.traverse(o => dedans.add(o.name));
    bones.forEach((b, i) => { if (dedans.has(b.name)) pris.add(i); });
  }
  return Uint8Array.from(grille.os, o => (o >= 0 && pris.has(o) ? 1 : 0));
}
// Appelle fn(cube, voisin) pour chaque face commune entre la partie et le reste du corps.
function contacts(grille, sel, fn) {
  const { n, os } = grille, pas = [1, n[0], n[0] * n[1]];
  for (let k = 0; k < sel.length; k++) {
    if (!sel[k]) continue;
    const c = [k % n[0], Math.floor(k / n[0]) % n[1], Math.floor(k / pas[2])];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (c[a] + s < 0 || c[a] + s >= n[a]) continue;
      const v = k + s * pas[a];
      if (!sel[v] && os[v] >= 0) fn(k, v);
    }
  }
}
function mailler(grille, garde, rouges, matrice) {
  const c = new THREE.Color(ROUGE_COUPE).toArray(), rgb = grille.rgb.slice();
  for (const k of rouges) rgb.set(c, k * 3);
  return maillerVoxels({ ...grille, os: Int16Array.from(garde, g => (g ? 0 : -1)), rgb }, matrice, { skin: false });
}

// ---------- moignons ----------
const moignons = new WeakMap();                    // géométrie voxel → { part: géométrie du moignon ou null }
function geometrieMoignon(voxel, bones, part) {
  let m = moignons.get(voxel);
  if (!m) moignons.set(voxel, m = {});
  if (m[part] === undefined) {
    const g = voxel.userData.grille, sel = selection(g, bones, part), couche = new Uint8Array(sel.length), parent = bones.findIndex(b => b.name === COUPES[part].parent);
    let n = 0;
    contacts(g, sel, (k, v) => { if (g.os[v] === parent && !couche[k]) { couche[k] = 1; n++; } });
    m[part] = n ? mailler(g, couche, couche.reduce((l, x, k) => { if (x) l.push(k); return l; }, []), new THREE.Matrix4()) : null;
  }
  return m[part];
}

const etats = new WeakMap();                       // personnage → { part: { os, echelle, moignon, coupe } }
export function applyMissing(character, flags) {
  let etat = etats.get(character);
  if (!etat) {
    if (!NOMS.some(p => perdu(flags, p))) return;  // cas courant : rien à préparer
    etat = {};
    for (const p of NOMS) etat[p] = { os: character.object3D.getObjectByName(COUPES[p].os) || null, echelle: new THREE.Vector3(1, 1, 1), moignon: undefined, coupe: false };
    etats.set(character, etat);
  } else if (NOMS.every(p => etat[p].coupe === (!!etat[p].os && perdu(flags, p)))) return;   // apresPose garde la coupe
  let coupes = 0;
  for (const p of NOMS) {
    const e = etat[p], x = !!e.os && perdu(flags, p);
    if (x && !e.coupe) {
      e.echelle.copy(e.os.scale);
      if (e.moignon === undefined) {
        const voxel = character.object3D.getObjectByName('voxel'), geo = voxel && geometrieMoignon(voxel.geometry, voxel.skeleton.bones, p);
        e.moignon = null;
        if (geo) {
          e.moignon = new THREE.Mesh(geo, materiauVoxel());
          e.moignon.name = 'moignon'; e.moignon.castShadow = e.moignon.receiveShadow = true;
          attachToBone(voxel, COUPES[p].parent, e.moignon);
        }
      }
    } else if (!x && e.coupe) e.os.scale.copy(e.echelle);
    e.coupe = x;
    if (e.moignon) e.moignon.visible = x;
    if (x) coupes++;
  }
  // l'animation ne réécrit un os que si sa valeur change : le zéro est donc redonné, et l'échelle rendue, ici
  character.apresPose = coupes ? () => { for (const p of NOMS) if (etat[p].coupe) etat[p].os.scale.setScalar(0); } : null;
  if (coupes) character.apresPose();
}

// ---------- jambe criblée ----------
const PLAIES = ['#5e0a0a', '#8c1010', '#a51a16'], TROU = '#1c0505', EPAISSEUR = .1;   // la couche de sang dépasse d'un dixième de cube
const plaies = new WeakMap();                      // géométrie voxel → { L, R : [[os, géométrie], …] }
const hasard = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
function geometriesPlaies(voxel, bones, cote) {
  let m = plaies.get(voxel); if (!m) plaies.set(voxel, m = {}); if (m[cote]) return m[cote];
  const g = voxel.userData.grille, { n, os } = g, liste = [];
  for (const nom of ['thigh_', 'calf_']) {
    const parent = nom + cote.toLowerCase(), o = bones.findIndex(b => b.name === parent), cubes = []; if (o < 0) continue;
    for (let k = 0; k < os.length; k++) if (os[k] === o) cubes.push(k);
    if (!cubes.length) continue;
    const xyz = k => [k % n[0], Math.floor(k / n[0]) % n[1], Math.floor(k / (n[0] * n[1]))], centres = Array.from({ length: 9 }, (_, i) => xyz(cubes[Math.floor(hasard(i + 1, o) * cubes.length)]));
    const garde = new Uint8Array(os.length), rgb = g.rgb.slice(); let pris = 0;
    for (const k of cubes) {
      const p = xyz(k), d = Math.min(...centres.map(c => Math.hypot(...c.map((v, a) => v - p[a])))); if (d > .5 && hasard(k, o) > (d < 1.8 ? .75 : .2)) continue;
      garde[k] = 1; pris++; rgb.set(new THREE.Color(d < .5 ? TROU : PLAIES[Math.floor(hasard(o, k) * 3)]).toArray(), k * 3);
    }
    if (!pris) continue;
    const geo = mailler({ ...g, rgb }, garde, [], new THREE.Matrix4()), P = geo.attributes.position, N = geo.attributes.normal, e = g.taille * EPAISSEUR;
    for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + N.getX(i) * e, P.getY(i) + N.getY(i) * e, P.getZ(i) + N.getZ(i) * e);
    geo.name = 'plaies:' + parent; liste.push([parent, geo]);
  }
  return m[cote] = liste;
}
const cribles = new WeakMap();                     // personnage → { L: [maillages], R, cote }
export function cribler(character, cote) {
  let c = cribles.get(character); if (!c) { if (!cote) return; cribles.set(character, c = { cote: null }); }
  if (c.cote === (cote || null)) return;
  if (cote && !c[cote]) {
    const voxel = character.object3D.getObjectByName('voxel'); if (!voxel) return;
    c[cote] = geometriesPlaies(voxel.geometry, voxel.skeleton.bones, cote).map(([os, geo]) => { const m = new THREE.Mesh(geo, materiauVoxel()); m.name = 'plaies'; m.receiveShadow = true; attachToBone(voxel, os, m); return m; });
  }
  c.cote = cote || null; for (const k of ['L', 'R']) for (const m of c[k] || []) m.visible = k === cote;
}

// ---------- morceaux ----------
const morceaux = new WeakMap();                    // rôle chargé → [variante] → { voxel, bones, parts }
function modeleVoxel(lp, role, variante = 0) {
  const lr = lp.roles[role];
  if (!lr) throw new Error(`Rôle inconnu : ${role}`);
  if (!morceaux.has(lr)) morceaux.set(lr, []);
  const liste = morceaux.get(lr);
  if (!liste[variante]) {
    const m = { voxel: null, bones: null, parts: {} }, d = descVariante(lr.desc, variante);
    if (d.outfit) {                                // même habillage qu'en jeu : la géométrie voxel est déjà en cache
      const c = createCharacter(lp, role, d.outfit);
      try { applyOutfit(c, d.outfit, d); const v = voxeliserPersonnage(c, { yeux: d.yeux }); m.voxel = v.geometry; m.bones = v.skeleton.bones; }
      finally { c.dispose(); }
    }
    liste[variante] = m;
  }
  return liste[variante];
}
function geoPartie(voxel, bones, part, nom) {
  const g = voxel.userData.grille, sel = selection(g, bones, part), rouges = new Set();
  contacts(g, sel, k => rouges.add(k));
  if (!sel.includes(1)) return null;
  const r = new THREE.Matrix4(), [axe, a] = COUCHER[part] || [null, 0];
  if (axe) r['makeRotation' + axe](a);
  const geo = mailler(g, sel, rouges, r), c = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z); geo.computeBoundingBox(); geo.computeBoundingSphere(); geo.name = 'morceau:' + nom;
  return geo;
}
export function limbGeometry(loadedPack, role, part, variante = 0) {
  if (!PARTIES.includes(part)) throw new Error(`Partie inconnue : ${part}`);
  const m = modeleVoxel(loadedPack, role, variante);
  if (!m.voxel) return null;
  if (m.parts[part] === undefined) m.parts[part] = geoPartie(m.voxel, m.bones, part, `${role}:${variante}:${part}`);
  return m.parts[part];
}

const partieDe = b => (b.kind === 'arm' || b.kind === 'leg' ? b.kind + (b.side || 'L') : b.kind);
// La simulation fait partir tous les morceaux du sol (z = 6), comme l'ancien jeu où un personnage mesurait la moitié :
// l'image les fait partir de leur place sur le corps, et cette hauteur s'efface en CHUTE s.
const HAUTEUR = { head: 56, torso: 36, chunk: 30, armL: 38, armR: 38, legL: 8, legR: 8 }, CHUTE = .5;
const CULBUTE = .05;                               // rad par unité de hauteur : à plat quand il touche le sol
let chair = null;

export function createGibs(scene) {
  const lots = new Map(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), BLANC = new THREE.Color(1, 1, 1), BRULE = new THREE.Color(.22, .2, .18);
  if (!chair) {
    const u = VOXEL_U;
    chair = voxelGroup([{ x: 0, y: 0, z: 0, w: 3 * u, h: 2 * u, d: 2 * u, couleur: '#7d1212' }, { x: 2 * u, y: 0, z: u, w: u, h: u, d: 2 * u, couleur: ROUGE_COUPE }, { x: 0, y: u, z: 0, w: u, h: u, d: u, couleur: '#b33a3a' }], u);
    const c = chair.boundingBox.getCenter(new THREE.Vector3()); chair.translate(-c.x, -c.y, -c.z); chair.computeBoundingBox();
  }
  function lot(cle, geometrie, echelle) {
    const m = new THREE.InstancedMesh(geometrie, materiauVoxel(), MAX_GIBS);
    m.name = 'morceaux:' + cle; m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = m.receiveShadow = true;
    // toujours une couleur par exemplaire : même programme que les objets posés, rien à compiler en jeu
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GIBS * 3).fill(1), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m); lots.set(cle, { m, echelle, demi: geometrie.boundingBox.max.y * echelle });
  }
  let desc = {};                                   // type → descripteur de rôle du pack préparé (variantes)
  function vider() { for (const L of lots.values()) { L.m.removeFromParent(); L.m.dispose(); } lots.clear(); }

  return {
    // Prépare tous les morceaux et moignons d'un pack (au chargement) ; remplace ceux du pack précédent.
    prepare(lp) {
      const neufs = [];
      desc = {};
      for (const type in ETYPES) {
        if (type === 'hero') continue;                // selon la tenue du joueur : heros()
        const lr = lp.roles[type];
        if (!lr) continue;
        desc[type] = lr.desc;
        for (let k = 0; k < nbVariantes(lr.desc); k++) {
          const v = modeleVoxel(lp, type, k);
          if (!v.voxel) continue;
          for (const p of NOMS) geometrieMoignon(v.voxel, v.bones, p);
          for (const p of PARTIES) { const g = limbGeometry(lp, type, p, k); if (g) neufs.push([`${type}:${k}:${p}`, g, lr.desc.scale * ETYPES[type].scale]); }
        }
      }
      vider(); lot('chunk', chair, 1);
      for (const n of neufs) lot(...n);
    },
    // Morceaux des héros, à leur tenue : geometries (look.js : preparerLook) du héros 1, puis du 2. Remplace ceux de la tenue d'avant.
    heros(lp, geometries) {
      for (const [cle, L] of lots) if (cle.startsWith('hero:')) { L.m.removeFromParent(); L.m.dispose(); L.m.geometry.dispose(); lots.delete(cle); }
      const lr = lp.roles.hero, m = modeleVoxel(lp, 'hero'); if (!m.bones) return;
      geometries.forEach((g, j) => {
        for (const p of NOMS) geometrieMoignon(g, m.bones, p);
        for (const p of PARTIES) { const q = geoPartie(g, m.bones, p, `hero:${j}:${p}`); if (q) lot(`hero:${j}:${p}`, q, lr.desc.scale); }
      });
    },
    sync(state) {
      for (const L of lots.values()) L.m.count = 0;
      const gibs = state.gibs;
      if (gibs && lots.size) for (let i = 0; i < gibs.length; i++) {
        const b = gibs[i], part = partieDe(b), k = desc[b.etype] && b.src !== undefined ? varianteDe(b.src, desc[b.etype]) : b.etype === 'hero' ? b.src : 0;
        const L = lots.get(`${b.etype}:${k}:${part}`) || lots.get('chunk'), T = ETYPES[b.etype];
        const h = b.z + Math.max(0, 1 - b.age / CHUTE) * HAUTEUR[part] * (T ? T.scale : 1);
        _q.setFromAxisAngle(Y, -b.ang); _t.setFromAxisAngle(X, h * CULBUTE * (b.id % 2 ? 1 : -1)); _q.multiply(_t);
        _m.compose(_p.set(b.x, h + L.demi, b.y), _q, _s.setScalar(L.echelle));
        L.m.setColorAt(L.m.count, b.burnt ? BRULE : BLANC); L.m.setMatrixAt(L.m.count++, _m);
      }
      for (const L of lots.values()) {
        L.m.visible = L.m.count > 0;
        if (L.m.visible) { L.m.instanceMatrix.needsUpdate = true; L.m.instanceColor.needsUpdate = true; }
      }
    },
    total() { let n = 0; for (const L of lots.values()) n += L.m.count; return n; },
    reset() { for (const L of lots.values()) { L.m.count = 0; L.m.visible = false; } },
    dispose: vider,
  };
}
