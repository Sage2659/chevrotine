// Effets visuels : lit les événements de la simulation (jamais modifiés) dans l'image où ils
// sont produits, AVANT que la boucle ne vide state.events.
//  - traînées de balles : un InstancedMesh (barres fines additives, vives à l'avant) reconstruit depuis state.bullets : le trajet
//    de chaque balle pendant l'image, donné par projectiles.js (il sort du canon et finit au point touché) ;
//  - flash de bouche : petit sprite + lumière ponctuelle 60 ms, au bout du canon (`bouche`) ;
//  - batte et katana : l'arc balayé, une bande claire à la hauteur des mains, un maillage par arme de mêlée ;
//  - crachats acides (state.eshots) : cubes vert vif et halo ; sang vert pour le cracheur (gouttes et taches teintées) ;
//  - étincelles, éclats, fumée, ennemis en feu : cubes de particles.js ;
//  - sang : gouttes en cubes qui sortent derrière l'ennemi, dans le sens du coup (`gicler`), bornées par ennemi et par image ; chacune
//    laisse une trace plate là où elle tombe (MAX_TRACES, les plus anciennes remplacées), la plus grosse une flaque ;
//  - voitures (state.cars, là où cityProps.js les dessine) : fumée sous la moitié des points de vie, feu pendant la mèche et sur l'épave ;
//  - explosion : billboard animé (rayon ≥ 115 : expl_big 46 images + 2 × expl_small 30 images ; sinon un
//    seul expl_small), étincelles et débris en cubes, lumière orange 0,3 s, secousse caméra ;
//  - décalques au sol (sang, brûlure) : 200 au plus en tout, les plus anciens remplacés.
// PERFORMANCE : tout est réservé à la création (sprites, lumières, instances) et réutilisé ;
// le nombre de lumières reste constant (intensité 0 au repos) pour éviter toute recompilation
// de shaders ; aucune allocation dans handle()/update().
import * as THREE from 'three';
import { WEAPONS, ETYPES } from '../sim/config.js';
import { isWall } from '../sim/arena.js';
import { createParticles } from './particles.js';
import { voxelGroup, materiauVoxel, VOXEL_U } from './voxel.js';
import { percer } from './occlusion.js';
import { HAUT_DEFAUT } from './projectiles.js';
import { BALAYAGE_S, DEPART_S } from './characters.js';
import { CAR_COLORS } from '../sim/city.js';
import { poseVoitures } from './cityProps.js';
import { centre } from '../sim/coop.js';

export const MAX_DECALS = 500;
const MAX_TRACES = 1000;
const MAX_TRAINEES = 160, FIN_BALLE = 1.5, FIN_PLOMB = .82;   // unités : épaisseur des traînées
const ARC_S = 0.3, ARC_PAS = 40, HAUT_ARC = 42, ARC_DEDANS = 24;   // coup de mêlée : durée, tranches de l'arc, hauteur, rayon intérieur
const FEU_PAR_S = 45;                         // flammes/s d'un ennemi en feu
const FLASH_S = 0.06, EXPL_LUM_S = 0.3, EXPL_BIG_S = 1.6, EXPL_SMALL_S = 1.1;
const N_BIG = 12, N_SMALL = 28, N_FLASH = 8;   // dix voitures en chaîne, sans couper une animation
const HAUT_SANG = 34; // impact au torse
const HAUT_SANG_SOL = 12, HAUT_BOUCHE = 50, HAUT_BOUCHE_SOL = 14;   // rampant touché ; crachat (debout, au sol)
const MAX_CRACHATS = 48;
const C = hex => new THREE.Color(hex);
const ECLAIR = C(0xffd27a), TRAIT = C(0xffe9a0), TRAIT_PLOMB = C(0xe6c987), ETINCELLE = C(0xffc060);
const SANG = C(0xd8161a), SANG_BRUTE = C(0xc01018), SANG_VERT = C(0x7ccc22), SEC = .5;   // SEC : une fois au sol, plus sombre
const ACIDE = C(0x9be04a), ACIDE_SOL = C(0x4f7d1c);
// Couleurs du sang par type d'ennemi (ancien:444-447) : en vol, au sol.
const sangDe = t => (t === 'spitter' ? SANG_VERT : t === 'brute' ? SANG_BRUTE : SANG);
const AU_SOL = new Map([SANG, SANG_BRUTE, SANG_VERT].map(c => [c, c.clone().multiplyScalar(SEC)])), solDe = t => AU_SOL.get(sangDe(t));
// Gerbe d'un coup, par cause : [gouttes, vitesse mini, maxi, montée]. En mêlée, peu : le sang cacherait le coup.
const GERBES = { bullet: [18, 130, 340, 95], heavy: [22, 150, 400, 115], melee: [9, 90, 230, 90], blade: [20, 120, 300, 120], explosion: [9, 90, 260, 150] };
const MAX_GOUTTES = 150, MAX_GOUTTES_MELEE = 78, MAX_PAR_ENNEMI = 36, OUVERTURE_SANG = .34;   // par image, par ennemi et par image ; rad de part et d'autre
const GROSSE = 3.6;                                // taille d'une goutte qui laisse une flaque
// Trou de balle dans un mur : quelques gros pixels, noir au milieu, éclats clairs autour.
function impactMur() {
  const M = ['..o....', '.oxxo..', 'oxXXxo.', '.xXXXx.', '.oxXxo.', '..oxo..', '....o..'], cv = document.createElement('canvas'); cv.width = cv.height = 7;
  const c = cv.getContext('2d'); M.forEach((l, y) => [...l].forEach((v, x) => { if (v !== '.') { c.fillStyle = { o: '#a9a49a', x: '#3a3632', X: '#0d0c0b' }[v]; c.fillRect(x, y, 1, 1); } }));
  const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const MAX_ETINCELLES = 56;                          // par image, sur les murs
const GRIS = C(0x9a9a98), SUIE = C(0x2c2a28);
const DEBRIS = [C(0x2a2724), C(0x5a544c), C(0x7d8186)], METAL = [C(0x9aa0ad), C(0x626b77), C(0xf2c230)];
const TOLES = new Map(CAR_COLORS.map(h => [h, [C(0x1d1d1d), C(h), C(0x2f2d2b)]])), TOLE = [C(0x1d1d1d), C(0x4a4e54)];   // débris de voiture
// direction monde (x, hauteur, y) vers la caméra : azimut 45°, élévation 30° (voir view.js)
const VERS_CAMERA = [Math.cos(Math.PI / 6) / Math.SQRT2, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6) / Math.SQRT2];
const SHEETS = {
  big: { url: 'expl_big.png', n: 46, cols: 8, rows: 6 },
  small: { url: 'expl_small.png', n: 30, cols: 8, rows: 4 },
};

// ---------- parties pures (testées) ----------
// Éclat du tir selon l'arme (n'importe quel id, inconnu = arme légère) : [intensité de la lumière, taille du sprite].
const ECLAT_DOUBLE = [5.5, 44], ECLAT_PLOMBS = [4, 34], ECLAT_LEGER = [2.5, 24];   // constantes : aucune allocation par tir
export function eclatTir(weaponId) {
  const w = WEAPONS[weaponId];
  if (w && w.pellets > 1) return w.casse ? ECLAT_DOUBLE : ECLAT_PLOMBS;
  return ECLAT_LEGER;
}

// Secousse de la caméra à chaque tir (px) : plus forte avec les fusils, retenue quand ils tirent en rafale.
export function secousseTir(weaponId) {
  const w = WEAPONS[weaponId];
  if (!w || !(w.pellets > 1)) return 2;
  return w.casse ? 7 : w.rate < .3 ? 3.5 : 5;
}

// Image `frame` d'une planche cols×rows → [offsetX, offsetY, repeatX, repeatY] (texture flipY : ligne 0 en haut).
export function frameUV(frame, cols, rows, out = [0, 0, 0, 0]) {
  const c = frame % cols, r = Math.floor(frame / cols);
  out[0] = c / cols; out[1] = 1 - (r + 1) / rows; out[2] = 1 / cols; out[3] = 1 / rows;
  return out;
}
// Image à afficher au temps t d'une animation de durée life en n images.
export function frameAt(t, life, n) { return Math.max(0, Math.min(n - 1, Math.floor(t / life * n))); }

// File circulaire de taille fixe : add() renvoie l'indice de case utilisé ; une fois pleine,
// la case réutilisée est celle du plus ancien élément.
export function createRing(max) {
  const items = new Array(max).fill(null);
  let next = 0, size = 0;
  return {
    add(v) { const i = next; items[i] = v; next = (next + 1) % max; if (size < max) size++; return i; },
    get size() { return size; },
    clear() { items.fill(null); next = 0; size = 0; },
    oldest() { return size < max ? items[0] : items[next]; },
    items,
  };
}

// ---------- textures ----------
function texParams(t) {
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  return texParams(new THREE.CanvasTexture(cv));
}
const lueur = () => canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(.35, 'rgba(255,200,80,.8)'); gr.addColorStop(1, 'rgba(255,140,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
// tache de sang : gros pâté irrégulier + gouttelettes (alpha), teinte appliquée par le matériau
const tacheSang = () => canvasTex(128, 128, (g, w) => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#fff';
  for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w / 2 + (rnd() - .5) * 34, w / 2 + (rnd() - .5) * 34, 10 + rnd() * 16, 0, 7); g.fill(); }
  for (let i = 0; i < 16; i++) { const a = rnd() * 7, d = 30 + rnd() * 28; g.beginPath(); g.arc(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d, 2 + rnd() * 4, 0, 7); g.fill(); }
});
const brulure = () => canvasTex(128, 128, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(10,8,6,.95)'); gr.addColorStop(.5, 'rgba(20,16,12,.75)'); gr.addColorStop(1, 'rgba(25,20,15,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});

export function createFx(scene, opts = {}) {
  const base = opts.base || './assets/fx/';
  const sheetTex = { big: null, small: null };
  const parPlanche = { big: null, small: null };   // sprites de chaque planche, pour toujours
  const loader = new THREE.ImageLoader();
  for (const k of Object.keys(SHEETS)) {
    loader.load(base + SHEETS[k].url,
      img => { sheetTex[k] = texParams(new THREE.Texture(img)); sheetTex[k].needsUpdate = true; habiller(k); },
      undefined,
      () => console.warn(`Effets : planche ${SHEETS[k].url} non chargée — effet ignoré.`));
  }

  // --- sprites animés (explosions) : réservés, chacun avec sa copie de texture (même image GPU)
  function pool(n, additif) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending });
      const s = new THREE.Sprite(mat);
      s.visible = false; s.frustumCulled = false; s.renderOrder = 2;
      scene.add(s);
      list.push({ s, mat, tex: null, sheet: null, t: 0, life: 0, delay: 0, flip: false, actif: false });
    }
    return list;
  }
  // Planche chargée : chaque sprite reçoit sa copie une fois pour toutes, rien n'est créé en cours de partie.
  function habiller(k) {
    for (const p of parPlanche[k]) { p.sheet = SHEETS[k]; p.tex = sheetTex[k].clone(); p.mat.map = p.tex; p.mat.needsUpdate = true; }
  }
  const bigs = parPlanche.big = pool(N_BIG, false), smalls = parPlanche.small = pool(N_SMALL, false), flashs = pool(N_FLASH, true);
  const texLueur = lueur();
  for (const f of flashs) f.mat.map = texLueur;
  const suivant = { big: 0, small: 0 };
  let iFlash = 0;

  // Lance l'animation `sheet` sur le sprite suivant de sa planche (le plus ancien) ; ignorée si non chargée.
  function lancer(sheet, x, h, y, size, life, delay, flip) {
    const list = parPlanche[sheet];
    const p = list[suivant[sheet] = (suivant[sheet] + 1) % list.length], d = size / 2;
    if (!p.tex) return;
    p.t = 0; p.life = life; p.delay = delay; p.flip = flip; p.actif = true;
    // avancé vers la caméra d'une demi-hauteur : même place à l'écran (vue orthographique), mais le
    // bas du billboard ne s'enfonce plus dans le sol
    p.s.position.set(x + VERS_CAMERA[0] * d, h + VERS_CAMERA[1] * d, y + VERS_CAMERA[2] * d);
    p.s.scale.set(size, size, 1);
    p.s.visible = false;
  }
  const _uv = [0, 0, 0, 0];
  function animer(list, dt) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.actif) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt;
      if (p.t >= p.life) { p.actif = false; p.s.visible = false; continue; }
      const S = p.sheet;
      frameUV(frameAt(p.t, p.life, S.n), S.cols, S.rows, _uv);
      if (p.flip) { p.tex.offset.set(_uv[0] + _uv[2], _uv[1]); p.tex.repeat.set(-_uv[2], _uv[3]); }
      else { p.tex.offset.set(_uv[0], _uv[1]); p.tex.repeat.set(_uv[2], _uv[3]); }
      p.mat.opacity = Math.min(1, (1 - p.t / p.life) * 6);
      p.s.visible = true;
    }
  }

  // --- lumières : 1 pour les tirs, 2 pour les explosions ; toujours présentes
  function lumiere(color) {
    const l = new THREE.PointLight(color, 0, 1, 0);
    l.castShadow = false; scene.add(l);
    return { l, t: 0, life: 1, max: 0 };
  }
  const lumTir = lumiere(0xffd27a), lumExpl = [lumiere(0xff8a2a), lumiere(0xff8a2a)];
  let iLum = 0;
  function allumer(L, x, h, y, intensite, portee, life) {
    L.l.position.set(x, h, y); L.l.distance = portee; L.max = intensite; L.l.intensity = intensite; L.t = 0; L.life = life;
  }
  function eteindre(L, dt) {
    if (L.l.intensity <= 0) return;
    L.t += dt;
    L.l.intensity = L.t >= L.life ? 0 : L.max * (1 - L.t / L.life);
  }

  // --- arcs de mêlée : l'anneau que l'arme touche vraiment (portée, ouverture), dévoilé derrière elle puis effacé. Dessiné pour un
  // coup de droite à gauche, visée vers +X ; l'autre sens est son miroir. Un seul par arme : un coup finit avant le suivant.
  // Dessiné en dernier et sans test de profondeur : ni le sang ni les ennemis de devant ne le cachent.
  const INCLINE_ARC = .5;                           // rad : coup en diagonale, de haut en bas
  function arcDe(w) {
    const demi = w.arc * Math.PI / 360, pos = [], col = [], index = [], teinte = w.cut ? [.82, .93, 1] : [1, .93, .8];
    const cercles = [[ARC_DEDANS, 0], [w.reach * .72, .16], [w.reach * .94, .62], [w.reach, 0]];   // rayon, opacité
    for (let i = 0; i <= ARC_PAS; i++) for (const [r, a] of cercles) {
      const ang = demi * (1 - 2 * i / ARC_PAS); pos.push(Math.cos(ang) * r, 0, Math.sin(ang) * r); col.push(...teinte, a);
    }
    for (let i = 0; i < ARC_PAS; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; index.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setIndex(index);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    m.name = 'arc:' + w.id; m.visible = false; m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
    return { m, t: ARC_S };
  }
  const arcs = {};
  for (const id in WEAPONS) if (WEAPONS[id].type === 'melee') arcs[id] = arcDe(WEAPONS[id]);
  // Traînée : quand l'arme est connue (suivreArme, à chaque image), le coup laisse le ruban balayé par l'arme elle-même, du
  // tiers du manche au bout, sur ses TRAINEE_VIE dernières s ; sinon (sans modèles), l'arc dessiné ci-dessus.
  const TRAINEE_N = 32, TRAINEE_VIE = .16, MANCHE = .3;
  const trPos = new Float32Array(TRAINEE_N * 6), trCol = new Float32Array(TRAINEE_N * 8), trIndex = [];
  for (let i = 0; i < TRAINEE_N - 1; i++) { const a = i * 2; trIndex.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const trGeo = new THREE.BufferGeometry(); trGeo.setIndex(trIndex);
  trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3)); trGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 4));
  const trainee = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
  trainee.name = 'arc:trainee'; trainee.visible = false; trainee.frustumCulled = false; trainee.renderOrder = 5; scene.add(trainee);
  const echantillons = [], armeVue = { base: new THREE.Vector3(), bout: new THREE.Vector3(), image: false };
  let trActif = 0, trTeinte = [1, .93, .8];
  function animerTrainee(dt) {
    for (const s of echantillons) s.age += dt;
    while (echantillons.length && echantillons[0].age > TRAINEE_VIE) echantillons.shift();
    if (trActif > 0 && armeVue.image) {
      trActif -= dt;
      const s = echantillons.length >= TRAINEE_N ? echantillons.shift() : { b: new THREE.Vector3(), h: new THREE.Vector3(), age: 0 };
      s.age = 0; s.h.copy(armeVue.bout); s.b.copy(armeVue.base).lerp(armeVue.bout, MANCHE); echantillons.push(s);
    }
    armeVue.image = false;
    const n = echantillons.length;
    trainee.visible = n >= 2;
    if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const s = echantillons[i], f = Math.max(0, 1 - s.age / TRAINEE_VIE) * (i / (n - 1)) ** .5;
      s.b.toArray(trPos, i * 6); s.h.toArray(trPos, i * 6 + 3);
      trCol.set([...trTeinte, 0, ...trTeinte, .75 * f], i * 8);
    }
    trGeo.setDrawRange(0, (n - 1) * 6); trGeo.attributes.position.needsUpdate = trGeo.attributes.color.needsUpdate = true;
  }

  function lancerArc(e) {
    if (armeVue.connue) {                             // l'arme réelle trace le coup
      echantillons.length = 0; trActif = DEPART_S + BALAYAGE_S + .04; trTeinte = WEAPONS[e.weapon] && WEAPONS[e.weapon].cut ? [.82, .93, 1] : [1, .93, .8];
      return;
    }
    const A = arcs[e.weapon]; if (!A) return;
    A.t = 0; A.m.position.set(e.x, HAUT_ARC + (e.z0 || 0), e.y); A.m.scale.z = e.side < 0 ? -1 : 1;
    A.m.rotation.order = 'YXZ'; A.m.rotation.set((e.incline > 0 ? INCLINE_ARC : e.incline < 0 ? -INCLINE_ARC * 2.2 : 0) * (e.side < 0 ? -1 : 1), -e.ang, 0);   // diagonale : l'anneau penche
  }
  function animerArcs(dt) {
    for (const id in arcs) {
      const A = arcs[id]; if (A.t >= ARC_S) continue;
      A.t += dt;
      const x = 1 - Math.min(1, Math.max(0, (A.t - DEPART_S) / BALAYAGE_S)), front = Math.ceil(ARC_PAS * (1 - x * x)), queue = Math.floor(ARC_PAS * Math.max(0, A.t / ARC_S - .3) / .7);
      A.m.visible = A.t < ARC_S && front > queue;
      A.m.geometry.setDrawRange(queue * 18, (front - queue) * 18); A.m.material.opacity = Math.min(1, (1 - A.t / ARC_S) * 1.8);
    }
  }

  let carte = null;                                // celle de l'état reçu par update()
  const dansUnMur = (x, y) => !!carte && isWall(carte, x, y);
  const parts = createParticles(scene, { tombe: (x, y, vx, vy, taille, r, v, b) => tracer(x, y, vx, vy, taille, r, v, b), plein: dansUnMur });

  // --- crachats acides : un paquet de cubes vifs et un halo additif par crachat, plus des gouttes
  const formeCrachat = voxelGroup([{ x: -3, y: -2, z: -2, w: 6, h: 4, d: 4, couleur: '#9be04a' }, { x: -2, y: -3, z: -2, w: 4, h: 6, d: 4, couleur: '#9be04a' },
    { x: -2, y: -2, z: -3, w: 4, h: 4, d: 6, couleur: '#9be04a' }, { x: 0, y: 0, z: -1, w: 3, h: 3, d: 2, couleur: '#d8ff8a' }].map(b => { const o = { couleur: b.couleur }; for (const k of ['x', 'y', 'z', 'w', 'h', 'd']) o[k] = b[k] * VOXEL_U; return o; }));
  const instances = (geo, mat, ordre) => { const m = new THREE.InstancedMesh(geo, mat, MAX_CRACHATS); m.count = 0; m.frustumCulled = false; m.renderOrder = ordre; m.name = 'crachats'; scene.add(m); return m; };
  const crachats = instances(formeCrachat, new THREE.MeshBasicMaterial({ vertexColors: true }), 0);
  const halos = instances(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texLueur, color: 0x86d83a, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }), 2);
  const _face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...VERS_CAMERA));
  function dessinerCrachats(liste, dt, zh = 0) {     // zh : hauteur du héros sur un tas
    const n = liste ? Math.min(liste.length, MAX_CRACHATS) : 0;
    for (let i = 0; i < n; i++) {
      const s = liste[i], h0 = (s.bas ? HAUT_BOUCHE_SOL : HAUT_BOUCHE) + (s.z0 || 0), h = h0 + ((s.bas ? HAUT_BOUCHE_SOL : 32) + zh - h0) * Math.min(1, s.trav / 280);   // de la bouche au torse
      _p.set(s.x, h, s.y); _q.setFromAxisAngle(_y, -Math.atan2(s.vy, s.vx)); _s.setScalar(.75 + .1 * Math.sin(s.trav * .12));
      crachats.setMatrixAt(i, _m.compose(_p, _q, _s));
      _s.setScalar(34); halos.setMatrixAt(i, _m.compose(_p, _face, _s));
      if (dt > 0 && alea() < dt * 30) parts.emettre('debris', s.x, h, s.y, s.vx * .25 + entre(-20, 20), 0, s.vy * .25 + entre(-20, 20), .6, entre(1.8, 3), ACIDE);
    }
    for (const m of [crachats, halos]) { m.count = n; if (n) m.instanceMatrix.needsUpdate = true; }
  }

  // --- traînées : barres fines additives, une instance par balle ; l'arrière s'éteint, l'avant est le plus vif
  const barre = new THREE.BoxGeometry(1, 1, 1), ton = barre.attributes.position;
  barre.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ton.count * 3).map((_, i) => (ton.getX(i / 3 | 0) > 0 ? 1 : .18)), 3));
  const trainees = new THREE.InstancedMesh(barre, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_TRAINEES);
  trainees.name = 'traînées';
  trainees.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TRAINEES * 3), 3);
  trainees.count = 0; trainees.frustumCulled = false; trainees.renderOrder = 1;
  scene.add(trainees);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _q2 = new THREE.Quaternion();

  // --- traces de gouttes : petits pavés plats, allongés dans le sens de la goutte ; posés, ils ne coûtent plus rien
  const traces = new THREE.InstancedMesh(voxelGroup([{ x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, couleur: '#ffffff' }], 1).translate(-.5, -.5, -.5), materiauVoxel(), MAX_TRACES);
  traces.name = 'traces'; traces.count = 0; traces.frustumCulled = false; traces.receiveShadow = true;
  traces.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TRACES * 3), 3); scene.add(traces);
  let iTrace = 0;
  const _teinte = new THREE.Color();
  function tracer(x, y, vx, vy, taille, r, v, b) {
    const i = iTrace; iTrace = (iTrace + 1) % MAX_TRACES; traces.count = Math.max(traces.count, i + 1);
    _teinte.setRGB(r * SEC, v * SEC, b * SEC);
    _p.set(x, .35 + (i % 50) * .008, y); _q.setFromAxisAngle(_y, -Math.atan2(vy, vx)); _s.set(taille * (1.2 + Math.hypot(vx, vy) / 260), .5, taille * 1.05);
    traces.setMatrixAt(i, _m.compose(_p, _q, _s)); traces.setColorAt(i, _teinte); traces.instanceMatrix.needsUpdate = traces.instanceColor.needsUpdate = true;
    neTrace[i] = horloge; finiTrace[i] = 0; _teinte.toArray(baseTrace, i * 3);
    if (taille > GROSSE) decal(decSang, x, y, taille * 5.8, alea() * 6.28, _teinte);
  }

  // --- décalques au sol : 2 InstancedMesh (sang, brûlure) de MAX_DECALS instances, une case par
  // décalque de la file : une case utilisée par l'un est à l'échelle 0 dans l'autre.
  function couche(tex, couleur, ordre) {
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: couleur, transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(geo, mat, MAX_DECALS);
    m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = ordre;
    _m.makeScale(0, 0, 0);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DECALS * 3).fill(1), 3);
    for (let i = 0; i < MAX_DECALS; i++) m.setMatrixAt(i, _m);
    scene.add(m);
    return m;
  }
  const decSang = couche(tacheSang(), 0xffffff, 0), decBrul = couche(brulure(), 0xffffff, 0); decSang.name = 'sang:sol';
  // Le sang vieillit : il fonce (jusqu'à × (1 − FONCE)) en VIEUX_S s de jeu. Né à horloge, teinte de départ gardée.
  const VIEUX_S = 45, FONCE = .5, VIEILLIR_S = .4;
  const neDecal = new Float32Array(MAX_DECALS).fill(-1), finiDecal = new Uint8Array(MAX_DECALS), tailleDecal = new Float32Array(MAX_DECALS);
  const posDecal = new Float32Array(MAX_DECALS * 2), baseDecal = new Float32Array(MAX_DECALS * 3);
  const neTrace = new Float32Array(MAX_TRACES).fill(-1), finiTrace = new Uint8Array(MAX_TRACES), baseTrace = new Float32Array(MAX_TRACES * 3);
  let horloge = 0, vieillirT = 0;
  function vieillir() {
    for (const [ne, fini, base, m] of [[neDecal, finiDecal, baseDecal, decSang], [neTrace, finiTrace, baseTrace, traces]]) {
      let change = false;
      for (let i = 0; i < ne.length; i++) {
        if (ne[i] < 0 || fini[i]) continue;
        const k = Math.min(1, (horloge - ne[i]) / VIEUX_S), f = 1 - FONCE * k * (2 - k);   // vite au début, puis lentement
        _vieux.setRGB(base[i * 3] * f, base[i * 3 + 1] * f, base[i * 3 + 2] * f); m.setColorAt(i, _vieux); change = true;
        if (k >= 1) fini[i] = 1;
      }
      if (change) m.instanceColor.needsUpdate = true;
    }
  }
  const _vieux = new THREE.Color();

  // Pas sanglants : le héros qui marche dans une flaque (décalque de FLAQUE au moins, pas trop sèche) laisse PAS_SANG empreintes,
  // une par FOULEE, gauche et droite, de plus en plus petites ; elles vieillissent comme le reste.
  const PAS_SANG = 15, FOULEE = 17, FLAQUE = 28, FLAQUE_SECHE_S = 120, ECART_PIED = 3.5;
  let pasRestants = 0, foulee = 0, pied = 1, pasX = null, pasY = 0; const teintePas = new THREE.Color();
  function marcher(p) {
    if (pasX === null) { pasX = p.x; pasY = p.y; return; }
    const dx = p.x - pasX, dy = p.y - pasY, d = Math.hypot(dx, dy);
    if (d < .5) return;
    if (d > 60) { pasX = p.x; pasY = p.y; return; }          // téléporté (nouvelle partie)
    for (let i = 0; i < MAX_DECALS; i++) {
      if (neDecal[i] < 0 || tailleDecal[i] < FLAQUE || horloge - neDecal[i] > FLAQUE_SECHE_S) continue;
      if (Math.hypot(p.x - posDecal[i * 2], p.y - posDecal[i * 2 + 1]) < tailleDecal[i] * .32) { pasRestants = PAS_SANG; decSang.getColorAt(i, teintePas); break; }
    }
    foulee += d; pasX = p.x; pasY = p.y;
    if (foulee < FOULEE) return;
    foulee = 0;
    if (pasRestants <= 0) return;
    const h = Math.atan2(dy, dx), k = pasRestants / PAS_SANG; pied = -pied;
    decal(decSang, p.x - Math.sin(h) * ECART_PIED * pied, p.y + Math.cos(h) * ECART_PIED * pied, 3.5 + 2.5 * k, -h, _teinte.copy(teintePas), 1.8);
    pasRestants--;
  }

  // Jets de sang : un zombie touché par balle saigne parfois par saccades de sa blessure (JET_BLESSURE) ; décapité, le cou gicle
  // (JET_COU). Le sang tombe et tache le sol là où il marche (traces). Clé : id de l'ennemi.
  // Gorge tranchée (exécution au couteau) : JET_GORGE, devant lui, par saccades.
  const JET_BLESSURE = { chance: .45, duree: [2.5, 5], debit: 34 }, JET_COU = { duree: 8, debit: 80 }, JET_GORGE = { duree: 4, debit: 420 };
  const jets = new Map();
  // Jets collés au corps affiché : ancre(id, os, out) place out sur l'os de ce zombie (main.js : actors) ; faux sans modèle.
  let ancre = () => false;
  const _os = new THREE.Vector3();
  // os de la blessure selon la hauteur touchée (non mise à l'échelle) : poitrine, ventre, bassin
  const osBlessure = h => h >= 40 ? 'spine_03' : h >= 28 ? 'spine_01' : 'pelvis';
  // Éclats de chair du géant : quelques cubes qui sautent de l'endroit touché.
  const CHAIR_GEANT = [new THREE.Color('#c23a2e'), new THREE.Color('#d64c3c'), new THREE.Color('#b03026')];   // chair à vif
  function ecailler(e) {
    const h = HAUT_SANG * 1.5 + (e.z0 || 0) + entre(-14, 16), a0 = (e.ang ?? 0) + Math.PI;
    for (let i = 0, n = 3 + Math.floor(alea() * 4); i < n; i++) {
      const a = a0 + entre(-1, 1), v = entre(40, 120);
      parts.emettre('sang', e.x + Math.cos(a) * 10, h, e.y + Math.sin(a) * 10, Math.cos(a) * v, entre(60, 150), Math.sin(a) * v, 9, entre(2.2, 3.6), CHAIR_GEANT[i % 3]);
    }
  }
  function saigner(state, dt) {
    if (!jets.size || !state.enemies) return;
    const vus = new Set();
    for (const e of state.enemies) {
      const j = jets.get(e.id); if (!j) continue;
      vus.add(e.id);
      if (e.dead || (j.t -= dt) <= 0) { jets.delete(e.id); continue; }
      if (j.rel === null) j.rel = j.a - (e.ang || 0);
      const t = ETYPES[e.type], sc = t ? t.scale : 1, pouls = Math.max(0, Math.sin(horloge * (j.cou ? 7 : 10) + j.ph)) ** 2;
      let n = (j.gorge ? JET_GORGE.debit : j.cou ? JET_COU.debit : JET_BLESSURE.debit) * pouls * Math.min(1, j.t / 1.5) * dt;
      for (; n > 0; n--) {
        if (n < 1 && alea() > n) break;
        const coul = sangDe(e.type);
        if (j.gorge) {
          const a = (e.ang || 0) + entre(-.3, .3), v = entre(50, 150);
          let x = e.x, h = 52 * sc + (e.z0 || 0), y = e.y; if (ancre(e.id, 'neck_01', _os)) { x = _os.x; h = _os.y; y = _os.z; }
          parts.emettre('sang', x + Math.cos(a) * 5, h, y + Math.sin(a) * 5, Math.cos(a) * v, entre(10, 70), Math.sin(a) * v, 9, entre(1.3, 2.6), coul);
        } else if (j.cou) {
          let x = e.x, h = (e.crawl ? HAUT_SANG_SOL : 56 * sc) + (e.z0 || 0), y = e.y;
          if (ancre(e.id, 'neck_01', _os)) { x = _os.x; h = _os.y; y = _os.z; }   // du cou tel qu'on le voit
          parts.emettre('sang', x + entre(-1, 1), h, y + entre(-1, 1), entre(-35, 35), entre(90, 160), entre(-35, 35), 9, entre(1.3, 2.4), coul);
        } else {
          const a = (e.ang || 0) + j.rel + entre(-.25, .25), v = entre(35, 85);
          let x = e.x, y = e.y, h = (e.crawl ? HAUT_SANG_SOL : j.h * sc) + (e.z0 || 0), r = (t ? t.r : 13) * .6;
          if (ancre(e.id, e.crawl ? 'spine_02' : osBlessure(j.h), _os)) { x = _os.x; h = _os.y; y = _os.z; r = (t ? t.r : 13) * .3 * sc; }   // de la plaie, sur le corps affiché
          parts.emettre('sang', x + Math.cos(a) * r, h, y + Math.sin(a) * r, Math.cos(a) * v, entre(25, 75), Math.sin(a) * v, 9, entre(1.1, 2), coul);
        }
      }
    }
    for (const id of jets.keys()) if (!vus.has(id)) jets.delete(id);
  }
  const ring = createRing(MAX_DECALS);
  let hauteur = 0; // léger décalage vertical croissant : les plus récents par-dessus
  // etire : longueur / largeur (empreinte de pas : allongée dans le sens de `ang`, voir tracer)
  function decal(couchePleine, x, y, taille, ang, teinte = solDe(), etire = 1) {
    const i = ring.add(couchePleine === decSang ? 1 : 2);
    hauteur = (hauteur + 0.002) % 0.4;
    _p.set(x, 0.3 + hauteur, y); _q.setFromAxisAngle(_y, ang); _s.set(taille * etire, 1, taille);
    _m.compose(_p, _q, _s); couchePleine.setMatrixAt(i, _m);
    if (couchePleine === decSang) {
      decSang.setColorAt(i, teinte); decSang.instanceColor.needsUpdate = true;
      neDecal[i] = horloge; finiDecal[i] = 0; tailleDecal[i] = taille; posDecal[i * 2] = x; posDecal[i * 2 + 1] = y; teinte.toArray(baseDecal, i * 3);
    } else neDecal[i] = -1;
    const autre = couchePleine === decSang ? decBrul : decSang;
    _m.makeScale(0, 0, 0); autre.setMatrixAt(i, _m);
    decSang.instanceMatrix.needsUpdate = true; decBrul.instanceMatrix.needsUpdate = true;
  }

  // Sang sur les murs : une balle qui traverse un zombie adossé à un mur y projette son sang, sur la face que touche la
  // trajectoire, à la hauteur de l'impact. Plaques debout, MAX_MURS au plus (les plus anciennes sont reprises).
  const MAX_MURS = 180, PORTEE_MUR = 110, GOUTTES_MUR = 3;   // gouttes : petites plaques autour de la grande
  const murMat = new THREE.MeshStandardMaterial({ map: tacheSang(), color: 0xffffff, transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const murs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), murMat, MAX_MURS);
  murs.name = 'sang:murs'; murs.frustumCulled = false; murs.renderOrder = 1;
  murs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MURS * 3).fill(1), 3);
  _m.makeScale(0, 0, 0); for (let i = 0; i < MAX_MURS; i++) murs.setMatrixAt(i, _m);
  scene.add(murs);
  let murSuivant = 0, nMurs = 0;
  const _n = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
  function sangAuMur(e) {
    if (!carte || !['bullet', 'heavy', 'melee', 'blade'].includes(e.cause)) return;
    const c = Math.cos(e.ang), s = Math.sin(e.ang), T = carte.tile, t = ETYPES[e.etype];
    let px = e.x, py = e.y;
    for (let d = 2; d <= PORTEE_MUR; d += 2) {
      const x = e.x + c * d, y = e.y + s * d;
      if (!isWall(carte, x, y)) { px = x; py = y; continue; }
      const colChange = Math.floor(x / T) !== Math.floor(px / T), surX = colChange && (Math.floor(y / T) === Math.floor(py / T) || Math.abs(c) > Math.abs(s));
      let wx, wy;
      if (surX) { wx = (c > 0 ? Math.floor(x / T) * T : (Math.floor(x / T) + 1) * T) - Math.sign(c) * .6; wy = py + (wx - px) * s / (c || 1e-6); _n.set(-Math.sign(c), 0, 0); }
      else { wy = (s > 0 ? Math.floor(y / T) * T : (Math.floor(y / T) + 1) * T) - Math.sign(s) * .6; wx = px + (wy - py) * c / (s || 1e-6); _n.set(0, 0, -Math.sign(s)); }
      const loin = d / PORTEE_MUR, taille = (e.cause === 'heavy' ? 48 : 34) * (1.15 - .5 * loin) * entre(.8, 1.2);
      const h = (e.crawl ? HAUT_SANG_SOL : HAUT_SANG * (t ? t.scale : 1)) + (e.z0 || 0) + entre(-5, 7) - loin * 8;   // plus bas plus loin : la gerbe retombe
      _p.set(wx, Math.max(taille * .3, h), wy); _q.setFromUnitVectors(_z, _n).multiply(_q2.setFromAxisAngle(_z, alea() * 6.28)); _s.set(taille, taille * entre(.8, 1.3), 1);
      const poser = () => { _m.compose(_p, _q, _s); murs.setMatrixAt(murSuivant, _m); murs.setColorAt(murSuivant, sangDe(e.etype)); murSuivant = (murSuivant + 1) % MAX_MURS; nMurs = Math.min(MAX_MURS, nMurs + 1); };
      poser();
      const cx = _p.x, cy = _p.y, cz = _p.z, lat = _n.x ? 'z' : 'x';            // le long du mur : z si la face regarde en x
      for (let i = 0; i < GOUTTES_MUR; i++) {
        const g = taille * entre(.15, .35); _p.set(cx, Math.max(g * .5, cy + entre(-.7, .5) * taille), cz); _p[lat] += entre(-.8, .8) * taille;
        _q.setFromUnitVectors(_z, _n).multiply(_q2.setFromAxisAngle(_z, alea() * 6.28)); _s.set(g, g * entre(.8, 1.6), 1); poser();
      }
      murs.instanceMatrix.needsUpdate = true; murs.instanceColor.needsUpdate = true;
      return;
    }
  }

  // Impacts de balles : un trou dans la face du mur touché, à la hauteur du tir. MAX_TROUS au plus, les plus anciens sont repris ; un mur qui
  // cède emporte les siens. Le contreplaqué du duel est percé pour de bon (scierieMesh.js) : pas de marque dessus.
  const MAX_TROUS = 500, PAS_TROU = .4, LOIN_TROU = 14, BRIS_R = 46;
  const trouMat = percer(new THREE.MeshLambertMaterial({ map: impactMur(), alphaTest: .5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const trous = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), trouMat, MAX_TROUS), placeTrou = new Float32Array(MAX_TROUS * 2).fill(1e9);
  trous.name = 'impacts'; trous.frustumCulled = false; trous.count = 0; scene.add(trous);
  let trouSuivant = 0;
  function marquer(e, haut) {
    if (!carte || e.bois) return;
    const c = Math.cos(e.ang) * PAS_TROU, s = Math.sin(e.ang) * PAS_TROU; let x = e.x, y = e.y, d = 0;
    while (d < LOIN_TROU && !isWall(carte, x + c, y + s)) { x += c; y += s; d += PAS_TROU; }
    if (d >= LOIN_TROU) return;
    const mx = isWall(carte, x + c, y), my = isWall(carte, x, y + s), surX = mx === my ? Math.abs(c) > Math.abs(s) : mx;
    if (surX) _n.set(-Math.sign(c), 0, 0); else _n.set(0, 0, -Math.sign(s));
    const w = WEAPONS[e.arme], t = (w && w.pellets > 1 ? 4.6 : w && w.heavy ? 9 : 6.4) * entre(.85, 1.15);
    _p.set(x + _n.x * .1, Math.max(6, haut + entre(-5, 5)), y + _n.z * .1); _q.setFromUnitVectors(_z, _n).multiply(_q2.setFromAxisAngle(_z, Math.floor(alea() * 4) * Math.PI / 2)); _s.set(t, t, 1);
    trous.setMatrixAt(trouSuivant, _m.compose(_p, _q, _s)); placeTrou[trouSuivant * 2] = x; placeTrou[trouSuivant * 2 + 1] = y;
    trouSuivant = (trouSuivant + 1) % MAX_TROUS; trous.count = Math.max(trous.count, trouSuivant || MAX_TROUS); trous.instanceMatrix.needsUpdate = true;
  }
  function oterTrous(x, y) {
    for (let i = 0; i < trous.count; i++) if (Math.abs(placeTrou[i * 2] - x) < BRIS_R && Math.abs(placeTrou[i * 2 + 1] - y) < BRIS_R) { placeTrou[i * 2] = 1e9; trous.setMatrixAt(i, _m.makeScale(0, 0, 0)); trous.instanceMatrix.needsUpdate = true; }
  }

  let secousse = 0, secT = 0, rnd = 12345, secoue = false;
  const chocs = [], CHOC_S = .42, CHOC_GEANT = 8;   // géant tué : la secousse vient quand son corps touche le sol (temps du monde)
  const _camSauve = new THREE.Vector3();
  const alea = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  const secouer = px => { if (px > secousse) secousse = px; };
  const entre = (a, b) => a + alea() * (b - a);

  // n cubes projetés dans toutes les directions (ou autour de `ang`, à ± ouverture)
  function gerbe(lot, x, h, y, n, vMin, vMax, montee, vie, taille, couleur, ang = 0, ouverture = Math.PI) {
    for (let i = 0; i < n; i++) {
      const a = ang + entre(-ouverture, ouverture), v = entre(vMin, vMax);
      parts.emettre(lot, x, h, y, Math.cos(a) * v, entre(.25, 1) * montee, Math.sin(a) * v, vie * entre(.6, 1.1), taille * entre(.7, 1.3),
        Array.isArray(couleur) ? couleur[i % couleur.length] : couleur);
    }
  }
  // Gouttes d'un coup : elles sortent derrière l'ennemi et partent dans le sens du coup. part : réduction quand l'image compte beaucoup
  // de coups ; un ennemi déjà touché dans l'image (plombs) en perd moins à chaque fois. La première goutte d'un ennemi est la grosse.
  const touches = new Int32Array(48), pertes = new Uint8Array(48);
  let nTouches = 0, gouttes = 0, etincelles = 0, melee = false;
  function gicler(e, part) {
    const G = GERBES[e.cause] || GERBES.bullet, montee = G[3], t = ETYPES[e.etype], r = t ? t.r : 13, taille = t ? t.scale : 1;
    let k = 0; while (k < nTouches && touches[k] !== e.id) k++;
    const deja = k < nTouches ? pertes[k] : 0, max = e.cause === 'melee' || e.cause === 'blade' ? MAX_GOUTTES_MELEE : MAX_GOUTTES;   // place pour les autres coups de l'image
    const n = Math.min(Math.max(2, Math.round(G[0] * part * (deja ? .5 : 1))), MAX_PAR_ENNEMI - deja, max - gouttes);
    if (n <= 0) return;
    if (k === nTouches && k < touches.length) { touches[k] = e.id; pertes[k] = 0; nTouches++; }
    if (k < nTouches) pertes[k] += n;
    gouttes += n;
    const c = Math.cos(e.ang), s = Math.sin(e.ang), h = (e.crawl ? HAUT_SANG_SOL : HAUT_SANG * taille) + (e.z0 || 0), couleur = sangDe(e.etype);
    for (let i = 0; i < n; i++) {
      const grosse = !deja && !i, a = e.ang + entre(-OUVERTURE_SANG, OUVERTURE_SANG) * (grosse ? .3 : 1), v = grosse ? (G[1] + G[2]) / 2.6 : entre(G[1], G[2]), cote = entre(-4, 4), d = r * .8 + entre(0, 12);
      let x = e.x + c * d - s * cote, y = e.y + s * d + c * cote; if (dansUnMur(x, y)) { x = e.x; y = e.y; }   // ennemi adossé à un mur
      parts.emettre('sang', x, h + entre(-5, 6), y, Math.cos(a) * v, entre(.15, 1) * montee, Math.sin(a) * v, 9, grosse ? entre(4, 4.6) : 1.6 + 2.3 * alea() * alea(), couleur);
    }
  }
  // Gouttes d'un membre coupé, d'une tête ou d'un corps éclaté : dans toutes les directions, avec ce que les coups de l'image ont laissé.
  function eclabousser(x, h, y, n, vMin, vMax, montee, taille, couleur, ang, ouverture) {
    n = Math.min(n, (melee ? MAX_GOUTTES_MELEE : MAX_GOUTTES + MAX_PAR_ENNEMI) - gouttes);
    if (n > 0) { gouttes += n; gerbe('sang', x, h, y, n, vMin, vMax, montee, 9, taille, couleur, ang, ouverture); }
  }
  // Coup d'une exécution : longue giclée dans le sens du coup, traînées et flaque au sol, petite secousse.
  function execution(e) {
    const teinte = sangDe(e.etype), sol = solDe(e.etype), h = (e.sol ? 8 : 54) + (e.z0 || 0), cote = e.cote ? .9 : 0, a = e.ang + cote;
    eclabousser(e.x, h, e.y, e.final ? 34 : 22, 70, 330, e.sol ? 120 : 80, 2.8, teinte, a, e.sol ? 1.1 : .32);
    if (e.sol) eclabousser(e.x, h, e.y, 12, 30, 160, 170, 2.4, teinte);
    for (let i = 0; i < 4; i++) {                   // traînées : de plus en plus fines en s'éloignant
      const b = a + entre(-.28, .28), d = 16 + i * 17 + entre(-5, 5);
      if (dansUnMur(e.x + Math.cos(b) * d, e.y + Math.sin(b) * d)) break;
      decal(decSang, e.x + Math.cos(b) * d, e.y + Math.sin(b) * d, (e.final ? 21 : 15) - i * 3, -b, sol, 2.6);
    }
    decal(decSang, e.x, e.y, e.final ? 52 : 30, alea() * 6.28, sol);
    if (e.gicle) jets.set(e.id, { t: JET_GORGE.duree, rel: 0, ph: 0, gorge: true });
    secouer(e.final ? 9 : 5);
  }
  // Balle sur un mur : étincelles et parfois un éclat, qui reviennent vers le tireur.
  function ricocher(e, h) {
    if (etincelles >= MAX_ETINCELLES) return;
    etincelles += 4; gerbe('feu', e.x, h, e.y, 4, 60, 210, 90, .2, 2.2, ETINCELLE, e.ang + Math.PI, 1);
    if (alea() < .4) gerbe('debris', e.x, h, e.y, 1, 30, 80, 70, 1.2, 2, GRIS, e.ang + Math.PI, .8);
  }
  function flash(x, h, y, taille) {
    iFlash = (iFlash + 1) % N_FLASH;
    const f = flashs[iFlash];
    f.s.position.set(x, h, y); f.s.scale.set(taille, taille, 1);
    f.t = 0; f.life = FLASH_S; f.actif = true; f.s.visible = true; f.mat.opacity = 1;
  }
  // Tir du héros : lumière et flash au bout du canon ; sans canon connu, devant le point de départ.
  function tir(e, bouche, intensite, taille, couleur) {
    if (Array.isArray(bouche)) bouche = bouche[e.j || 0];   // à deux : le canon du héros qui a tiré
    const c = Math.cos(e.ang), s = Math.sin(e.ang);
    const x = bouche ? bouche.x : e.x + c * 4, h = bouche ? bouche.y : HAUT_DEFAUT, y = bouche ? bouche.z : e.y + s * 4;
    lumTir.l.color.copy(couleur);
    allumer(lumTir, x + c * 6, h + 6, y + s * 6, intensite, 170, FLASH_S);
    if (taille) flash(x + c * 3, h, y + s * 3, taille);
  }

  // Corps trop ancien : une trace sombre au sol, des hanches à la tête.
  function aplatir(e) {
    const t = ETYPES[e.etype] ? ETYPES[e.etype].scale : 1, teinte = e.burnt ? SUIE : solDe(e.etype);
    for (let i = 0; i < 3; i++) decal(decSang, e.x + (e.x2 - e.x) * i / 2, e.y + (e.y2 - e.y) * i / 2, (i ? 26 : 44) * t, alea() * 6.28, teinte);
  }

  // Trajet de la balle pendant l'image, écrit dans _trait ; false : rien à montrer.
  const _trait = { x0: 0, y0: 0, x1: 0, y1: 0, h: 0 };
  const trajet = (b, proj, dt) => {
    if (proj) return proj.trait(b, _trait);
    _trait.x1 = b.x; _trait.y1 = b.y; _trait.x0 = b.x - b.vx * dt; _trait.y0 = b.y - b.vy * dt; _trait.h = HAUT_DEFAUT; return true;
  };
  function brulerEnnemi(e, dt) {
    const z0 = e.z0 || 0, H = z0 + (e.crawl ? 20 : e.type === 'brute' ? 88 : 56);
    for (let n = Math.floor(FEU_PAR_S * dt + alea()); n > 0; n--)
      parts.emettre('feu', e.x + entre(-1, 1) * e.r * .8, entre(z0 + 8, H), e.y + entre(-1, 1) * e.r * .8, entre(-10, 10), entre(35, 80), entre(-10, 10), entre(.25, .5), entre(4, 8), null);
    if (alea() < dt * 6) parts.emettre('fumee', e.x, H + 6, e.y, entre(-8, 8), entre(25, 45), entre(-8, 8), entre(.7, 1.1), entre(5, 8), SUIE);
  }

  // Feu de camp de l'abri (roguelite) : flammes serrées, quelques étincelles, un peu de fumée.
  function feuDeCamp(f, dt) {
    for (let n = Math.floor(70 * dt + alea()); n > 0; n--) { const a = alea() * Math.PI * 2, r = alea() * 9; parts.emettre('feu', f.x + Math.cos(a) * r, entre(8, 16), f.y + Math.sin(a) * r, entre(-5, 5), entre(35, 75), entre(-5, 5), entre(.3, .6), entre(4, 8.5) * (1 - r / 18), null); }
    if (alea() < dt * 5) parts.emettre('feu', f.x, 24, f.y, entre(-14, 14), entre(70, 120), entre(-14, 14), entre(.6, 1), 2, null);
    if (alea() < dt * 3) parts.emettre('fumee', f.x, 44, f.y, entre(-6, 6), entre(28, 45), entre(-6, 6), entre(1, 1.6), entre(2, 4), SUIE);
  }

  // Feux du décor (sim/chaos.js) : braseros, citerne, épaves qui fument encore. Rien hors de l'écran, sauf les hautes fumées.
  function feuxDuDecor(state, dt) {
    const p = centre(state);
    for (const f of state.map.feux) {
      const dx = f.x - p.x, dy = f.y - p.y; if (Math.abs(dx - dy) * Math.SQRT1_2 > state.vueL / 2 + 100 || Math.abs(dx + dy) * Math.SQRT1_2 / 2 > state.vueH / 2 + 220) continue;
      const large = f.f > 1 ? 34 : f.f > .6 ? 15 : 7;
      for (let n = Math.floor(f.f * 46 * dt + alea()); n > 0; n--) parts.emettre('feu', f.x + entre(-large, large), entre(f.h - 4, f.h + 6), f.y + entre(-large, large) * .6, entre(-6, 6), entre(35, 80), entre(-6, 6), entre(.35, .7), entre(4, 9) * (f.f > 1 ? 1.4 : 1), null);
      if (f.f && alea() < dt * 3) parts.emettre('feu', f.x, f.h + 10, f.y, entre(-18, 18), entre(70, 130), entre(-18, 18), entre(.7, 1.2), 2, null);
      if (alea() < dt * (f.f > 1 ? 9 : f.f > .6 || !f.f ? 4 : 1.6)) parts.emettre('fumee', f.x + entre(-6, 6), f.h + 22, f.y, entre(4, 16), entre(46, 78), entre(-4, 8), entre(2, 3.2), entre(6, 11) * (f.f > 1 ? 1.7 : 1), SUIE);
    }
  }

  // Feu au sol (sim/flammes.js).
  function flamber(f, dt) {
    const k = Math.min(1, f.t / .8);
    for (let n = Math.floor(f.r * 2.1 * k * dt + alea()); n > 0; n--) { const a = alea() * 6.283, r = Math.sqrt(alea()) * f.r * k; parts.emettre('feu', f.x + Math.cos(a) * r, entre(2, 9), f.y + Math.sin(a) * r, entre(-6, 6), entre(35, 85), entre(-6, 6), entre(.3, .65), entre(5, 10), null); }
    if (alea() < dt * 3) parts.emettre('fumee', f.x + entre(-f.r, f.r) * .5, 34, f.y, entre(4, 14), entre(40, 70), entre(-4, 8), entre(1.4, 2.4), entre(8, 14), SUIE);
  }
  // Quelque chose casse (sim/casse.js) : poussière et miettes de sa matière.
  const ECLAIR = C(0x9fd4ff), PLUME = C(0xdfe3e4), MIETTES = { bois: C(0x7a5c3c), verre: C(0xa9c0c6), feuille: C(0x56622e), metal: C(0x7d8287), sable: C(0xb3a274), pierre: C(0x9a9384), carton: C(0x8f7048) }, POUDRE = { pierre: 16, sable: 9, bois: 3, carton: 2, feuille: 2, verre: 0, metal: 1 };
  const POUSSIERE = C(0xb3aa98);
  function brisure(e) {
    const c = MIETTES[e.matiere] || GRIS; gerbe('debris', e.x, 26, e.y, e.matiere === 'verre' ? 12 : 7, 30, 130, 120, .9, e.matiere === 'verre' ? 1.8 : 2.6, c);
    if (e.matiere === 'pierre') { gerbe('debris', e.x, 40, e.y, 26, 30, 170, 160, 1.1, 1.3, c); gerbe('fumee', e.x, 48, e.y, 14, 20, 90, 20, 1.9, 19, POUSSIERE); secouer(5); }
    const n = POUDRE[e.matiere] || 0; if (n) gerbe('fumee', e.x, 22, e.y, n, 10, 60, 34, 1.5, n > 8 ? 15 : 8, e.matiere === 'pierre' ? GRIS : c);
  }

  // Débits d'après ancien:737-745, plus fournis : les cubes sont plus petits que les anciens ronds. Rien hors de l'écran.
  function brulerVoitures(state, dt) {
    const l = state.cars, p = centre(state), poses = poseVoitures(state.map);
    for (let i = 0; i < l.length; i++) {
      const v = l[i];
      if (v.wreck ? !(v.burnT > 0) : v.hp >= v.max * .5) continue;
      const q = poses[i], dx = q.x - p.x, dy = q.y - p.y;
      if (Math.abs(dx - dy) * Math.SQRT1_2 > state.vueL / 2 + 120 || Math.abs(dx + dy) * Math.SQRT1_2 / 2 > state.vueH / 2 + 160) continue;
      const ca = Math.cos(q.ang), sa = Math.sin(q.ang), meche = v.fuse >= 0;
      // avant : du capot ; mèche et épave : toute la voiture
      const feu = v.wreck ? (v.burnT > 3 ? 55 : 18) : meche ? 80 : v.hp < v.max * .25 ? 22 : 0, fumee = v.wreck ? 7 : meche ? 18 : 6;
      for (let n = Math.floor(feu * dt + alea()); n > 0; n--) {
        const a = (v.wreck || (meche && alea() < .4) ? entre(-.42, .42) : entre(.22, .44)) * q.L, b = entre(-15, 15);
        parts.emettre('feu', q.x + ca * a - sa * b, entre(20, 32), q.y + sa * a + ca * b, entre(-10, 10), entre(35, 85), entre(-10, 10), entre(.35, .65), entre(5, 9.5), null);
      }
      for (let n = Math.floor(fumee * dt + alea()); n > 0; n--) {
        const a = (v.wreck ? entre(-.3, .3) : entre(.15, .4)) * q.L, b = entre(-10, 10);
        parts.emettre('fumee', q.x + ca * a - sa * b, 34, q.y + sa * a + ca * b, entre(-10, 10), entre(45, 75), entre(-10, 10), entre(1.4, 2.1), entre(11, 18), v.wreck || meche ? SUIE : GRIS);
      }
    }
  }

  const api = {
    // ancre(id, nomOs, out) → vrai si out a reçu la position de cet os du zombie affiché (coordonnées de la scène)
    ancrer(f) { ancre = f || (() => false); },
    // Consomme les événements de l'image (sans les modifier). bouche : bout du canon du héros
    // (THREE.Vector3, character.muzzleWorld après actors.sync) ou null. partTir : part de la secousse des tirs (à deux, presque rien).
    handle(events, bouche = null, partTir = 1) {
      nTouches = gouttes = etincelles = 0; melee = false;
      let prevues = 0;
      for (let k = 0; k < events.length; k++) {
        const e = events[k];
        if (e.type === 'hit') prevues += (GERBES[e.cause] || GERBES.bullet)[0]; else if (e.type === 'swing' || e.type === 'coupPied') melee = true;
      }
      const part = Math.min(1, MAX_GOUTTES / Math.max(1, prevues));
      for (let k = 0; k < events.length; k++) {
        const e = events[k];
        if (e.type === 'shot') {
          const ec = eclatTir(e.weapon);
          tir(e, bouche, ec[0], ec[1], ECLAIR); secouer(secousseTir(e.weapon) * partTir);
        } else if (e.type === 'tirPillard') {           // même éclair, sans secousse : ce n'est pas le héros qui tire
          const c = Math.cos(e.ang), s = Math.sin(e.ang), h = 44 + (e.z0 || 0); lumTir.l.color.copy(ECLAIR); allumer(lumTir, e.x + c * 8, h + 6, e.y + s * 8, eclatTir(e.weapon)[0] * .7, 150, FLASH_S); flash(e.x + c * 5, h, e.y + s * 5, eclatTir(e.weapon)[1]);
        } else if (e.type === 'swing') { lancerArc(e); if (e.hits > 0) secouer(WEAPONS[e.weapon].cut ? 4.5 : 7);
        } else if (e.type === 'jetTouche') secouer(e.weapon === 'couteau' ? 3 : 7);
        else if (e.type === 'percute') {                // un corps projeté heurte un mur ou un autre zombie (sim/chocs.js)
          const f = e.force; secouer(e.quoi === 'mur' ? 5 + 6 * f : 4); eclabousser(e.x, 42, e.y, Math.round(4 + 8 * f), 20, 130, 130, 2.8, sangDe('zombie'), e.ang + Math.PI, 1.2); if (e.quoi === 'mur') { gerbe('fumee', e.x, 26, e.y, 6, 20, 80, 30, .7, 7, GRIS); decal(decSang, e.x, e.y, 30 + 26 * f, alea() * 6.28, solDe('zombie')); }
        }
        else if (e.type === 'horde') secouer(6 + 2 * Math.min(5, e.niveau));   // le sol tremble sous la déferlante
        else if (e.type === 'glisse') gerbe('fumee', e.x, 5, e.y, 7, 20, 90, 26, .7, 8, GRIS, e.ang + Math.PI, .5);
        else if (e.type === 'faucher') { secouer(6); gerbe('fumee', e.x, 8, e.y, 4, 20, 80, 30, .6, 6, GRIS); }
        else if (e.type === 'coupPied') { if (e.hits > 0) secouer(6);
        } else if (e.type === 'impact') { const b = Array.isArray(bouche) ? bouche[0] : bouche; const h = e.h || (b ? b.y : HAUT_DEFAUT); if (e.bois) gerbe('debris', e.x, h, e.y, 4, 30, 130, 80, .8, 1.8, MIETTES.bois, e.ang + Math.PI, .9); else { ricocher(e, h); marquer(e, h); } }
        else if (e.type === 'contre') { gerbe('feu', e.x, 46, e.y, e.lames ? 12 : 22, 90, 340, 200, .35, 2.6, ETINCELLE); flash(e.x, 46, e.y, e.lames ? 22 : 34); allumer(lumTir, e.x, 50, e.y, 5, 150, FLASH_S); secouer(e.lames ? 3 : 7); }
        else if (e.type === 'mortHeros') { if (e.eclate) { decal(decSang, e.x, e.y, 100, alea() * 6.28); eclabousser(e.x, 34, e.y, 20, 50, 230, 250, 3.2, SANG); } else if (e.cause !== 'griffe') eclabousser(e.x, 44, e.y, 10, 60, 260, 120, 2.8, SANG, e.ang, .5); }
        else if (e.type === 'hit') {
          gicler(e, part); sangAuMur(e);
          if (e.etype === 'brute') ecailler(e);   // le géant se défait voxel par voxel
          if ((e.cause === 'bullet' || e.cause === 'heavy') && !jets.has(e.id) && alea() < JET_BLESSURE.chance)
            jets.set(e.id, { t: entre(...JET_BLESSURE.duree), h: HAUT_SANG + entre(-8, 10), a: e.ang + Math.PI + entre(-.7, .7), rel: null, ph: alea() * 6, cou: false });
        } else if (e.type === 'death') {
          const teinte = sangDe(e.etype), sol = solDe(e.etype);
          if (e.etype === 'brute' && !e.eclate) chocs.push(CHOC_S);
          decal(decSang, e.x, e.y, 46 + alea() * 18, alea() * 6.28, sol);
          if (e.eclate) { decal(decSang, e.x + entre(-14, 14), e.y + entre(-14, 14), 100, alea() * 6.28, sol); eclabousser(e.x, 30 + (e.z0 || 0), e.y, 16, 50, 220, 240, 3.2, teinte); }
          else if (e.headless) eclabousser(e.x, (e.crawl ? HAUT_SANG_SOL : 56) + (e.z0 || 0), e.y, 8, 20, 90, 150, 2.6, teinte, e.ang, 1.2);
        } else if (e.type === 'execCoup') execution(e);   // roguelite (sim/executions.js)
        else if (e.type === 'hitCadavre') {             // coup vertical sur un cadavre (ragdoll.js : frapperCadavre)
          eclabousser(e.x, HAUT_SANG_SOL, e.y, 8, 30, 140, 160, 2.8, sangDe(e.etype)); decal(decSang, e.x, e.y, 34, alea() * 6.28, solDe(e.etype)); secouer(3);
        } else if (e.type === 'eclatCadavre') {
          const teinte = sangDe(e.etype), sol = solDe(e.etype);
          decal(decSang, e.x, e.y, 90, alea() * 6.28, sol); decal(decSang, e.x + entre(-16, 16), e.y + entre(-16, 16), 70, alea() * 6.28, sol);
          eclabousser(e.x, HAUT_SANG_SOL, e.y, 16, 50, 220, 240, 3.2, teinte); secouer(5);
        } else if (e.type === 'dismember') {
          const teinte = sangDe(e.etype), h = (e.crawl ? HAUT_SANG_SOL : e.part === 'head' ? 56 : e.part === 'arm' ? 40 : 18) + (e.z0 || 0);
          eclabousser(e.x, h, e.y, 8, 40, 160, 120, 2.8, teinte);
          decal(decSang, e.x, e.y, e.part === 'arm' ? 34 : 44, alea() * 6.28, solDe(e.etype));
          if (e.part === 'head') jets.set(e.id, { t: JET_COU.duree, rel: 0, ph: alea() * 6, cou: true });
        } else if (e.type === 'gibBounce') decal(decSang, e.x, e.y, 12 + alea() * 6, alea() * 6.28, solDe(e.etype));
        else if (e.type === 'corpseSettle') decal(decSang, e.x, e.y, 30, alea() * 6.28, solDe(e.etype));
        else if (e.type === 'corpseFlatten') aplatir(e);
        else if (e.type === 'goutte') parts.emettre('sang', e.x + entre(-3, 3), 3 + e.z, e.y + entre(-3, 3), 0, 0, 0, 2.5, entre(1.6, 2.6), sangDe(e.etype));
        else if (e.type === 'spit') gerbe('debris', e.x, (e.crawl ? HAUT_BOUCHE_SOL : HAUT_BOUCHE) + (e.z0 || 0), e.y, 5, 60, 160, 60, .7, 2.4, ACIDE, e.ang, .35);
        else if (e.type === 'acideEclat') {        // cracheur éclaté : gerbe d'acide qui blesse les zombies autour (game.js)
          gerbe('debris', e.x, HAUT_SANG + (e.z0 || 0), e.y, 26, 80, 260, 160, 1.2, 3.2, ACIDE);
          decal(decSang, e.x, e.y, e.radius * .9, alea() * 6.28, ACIDE_SOL);
        } else if (e.type === 'spitHit') {
          gerbe('debris', e.x, (e.bas ? HAUT_BOUCHE_SOL : HAUT_SANG) + (e.z0 || 0), e.y, 10, 30, 110, 110, 1.3, 2.8, ACIDE);
          decal(decSang, e.x, e.y, 32, alea() * 6.28, ACIDE_SOL);
        } else if (e.type === 'explosion') {
          const r = e.radius || 125, grosse = r >= 115;
          lancer(grosse ? 'big' : 'small', e.x, r * .55, e.y, r * 2.5, grosse ? EXPL_BIG_S : EXPL_SMALL_S, 0, !grosse && alea() < .5);
          for (let j = 0; grosse && j < 2; j++) {
            const a = alea() * 6.28, d = (.25 + alea() * .2) * r;
            lancer('small', e.x + Math.cos(a) * d, r * .3, e.y + Math.sin(a) * d, r * 1.3, EXPL_SMALL_S, .05 + alea() * .13, alea() < .5);
          }
          iLum = (iLum + 1) % lumExpl.length;
          allumer(lumExpl[iLum], e.x, 70, e.y, 9, r * 3.2, EXPL_LUM_S);
          decal(decBrul, e.x, e.y, r * 1.1, alea() * 6.28);
          gerbe('feu', e.x, 14, e.y, 18, 150, 420, 260, .5, 3.6, ETINCELLE);
          gerbe('debris', e.x, 6, e.y, 14, 60, 230, 300, 2.2, 4, DEBRIS);
          secouer(13);
        } else if (e.type === 'carHit') { gerbe('feu', e.x, 26, e.y, 5, 40, 150, 90, .22, 2.6, ETINCELLE); gerbe('debris', e.x, 26, e.y, 2, 30, 90, 90, .8, 1.8, METAL); }
        else if (e.type === 'bris') { brisure(e); oterTrous(e.x, e.y); }
        // éléments des cartes (sim/elements.js)
        else if (e.type === 'choc' && !e.ballon) { gerbe('fumee', e.x, 6, e.y, e.doux ? 5 : 12, 20, 70, 24, .8, e.doux ? 6 : 10, GRIS); if (!e.doux) secouer(4); }
        else if (e.type === 'fracas') { gerbe('fumee', e.x, 8, e.y, 26, 50, 190, 50, 1.5, 18, GRIS); gerbe('debris', e.x, 8, e.y, 22, 60, 260, 240, 2, 4, METAL); secouer(14); }
        else if (e.type === 'foudre') { gerbe('feu', e.x, 34, e.y, 34, 120, 380, 240, .5, 3, ECLAIR); secouer(8); }
        else if (e.type === 'boites') gerbe('debris', e.x, 16, e.y, 12, 40, 140, 150, 1.6, 3.2, METAL);
        else if (e.type === 'pigeons') gerbe('debris', e.x, 44, e.y, 16, 20, 80, 90, 2.2, 2.2, PLUME);
        else if (e.type === 'fuite') gerbe('fumee', e.x, 22, e.y, 10, 30, 110, 50, .9, 7, PLUME);
        else if (e.type === 'cogne') gerbe('fumee', e.x, 30, e.y, 2, 10, 30, 10, .5, 4, GRIS);
        else if (e.type === 'porteCoup' && e.matiere === 'pierre') { gerbe('debris', e.x, 44, e.y, 8, 30, 120, 90, .8, 1.3, MIETTES.pierre); gerbe('fumee', e.x, 42, e.y, 6, 10, 50, 24, 1.1, 10, POUSSIERE); }
        else if (e.type === 'porteCoup') gerbe('debris', e.x, 40, e.y, 4, 30, 90, 60, .7, 2, MIETTES[e.matiere] || GRIS);
        else if (e.type === 'carExplode') { gerbe('debris', e.x, 24, e.y, 26, 80, 320, 400, 3, 6.5, TOLES.get(e.color) || TOLE); gerbe('fumee', e.x, 20, e.y, 10, 20, 90, 90, 1.8, 15, SUIE); }
        else if (e.type === 'corpsTouche') { eclabousser(e.x, 44, e.y, 16, 70, 280, 130, 2.8, SANG, e.ang, .45); decal(decSang, e.x + Math.cos(e.ang) * 24, e.y + Math.sin(e.ang) * 24, 46, alea() * 6.28); secouer(3); }   // duel : un mort encore debout
        else if (e.type === 'playerHurt') { gerbe('sang', e.x, HAUT_SANG + (e.z0 || 0), e.y, 4, 30, 110, 100, 3, 2.4, SANG); secouer(6);
          if (e.mort) { gerbe('sang', e.x, HAUT_SANG + (e.z0 || 0), e.y, 40, 40, 260, 260, 3, 3, SANG); decal(decSang, e.x, e.y, 90, alea() * 6.28); } }
      }
    },

    // Avance les animations. state (facultatif) : balles, crachats, ennemis et voitures en feu ;
    // projectiles (facultatif, projectiles.js) : où les dessiner. dt : temps du monde ; dtReel : la caméra tremble en temps réel,
    // sinon une secousse deviendrait un balancement au ralenti.
    update(dt, state = null, projectiles = null, dtReel = dt) {
      animer(bigs, dt); animer(smalls, dt); animerArcs(dt); animerTrainee(dt);
      for (let i = 0; i < N_FLASH; i++) {
        const f = flashs[i];
        if (!f.actif) continue;
        f.t += dt;
        if (f.t >= f.life) { f.actif = false; f.s.visible = false; } else f.mat.opacity = 1 - f.t / f.life;
      }
      eteindre(lumTir, dt); eteindre(lumExpl[0], dt); eteindre(lumExpl[1], dt);
      dessinerCrachats(state && state.eshots, dt, state && state.player ? state.player.z0 || 0 : 0);
      let n = 0;
      if (state) {
        carte = state.map || null;
        const bs = state.bullets;
        for (let i = 0; i < bs.length; i++) {
          const b = bs[i], t = _trait;
          if (n >= MAX_TRAINEES || !trajet(b, projectiles, dt)) continue;
          const dx = t.x1 - t.x0, dy = t.y1 - t.y0, L = Math.hypot(dx, dy), e = b.heavy ? FIN_PLOMB : FIN_BALLE;
          if (L < 1) continue;
          _p.set((t.x0 + t.x1) / 2, t.h, (t.y0 + t.y1) / 2);
          _q.setFromAxisAngle(_y, -Math.atan2(dy, dx));
          _s.set(L, e, e);
          _m.compose(_p, _q, _s); trainees.setColorAt(n, b.heavy ? TRAIT_PLOMB : TRAIT); trainees.setMatrixAt(n++, _m);
        }
        const es = state.enemies;
        if (es && dt > 0) for (let i = 0; i < es.length; i++) if (es[i].burn > 0) brulerEnnemi(es[i], dt);
        if (state.cars && dt > 0) brulerVoitures(state, dt);
        if (state.rogue && state.rogue.abri && dt > 0) feuDeCamp(state.map.feu, dt);
        if (state.map && state.map.feux && dt > 0) feuxDuDecor(state, dt);
        if (state.flammes && dt > 0) for (const f of state.flammes) flamber(f, dt);
      }
      trainees.count = n;
      if (n) { trainees.instanceMatrix.needsUpdate = true; trainees.instanceColor.needsUpdate = true; }
      parts.update(dt);
      if (dt > 0) {
        horloge += dt;
        if (state) { saigner(state, dt); if (state.player && !state.over) marcher(state.player); }
        if ((vieillirT += dt) >= VIEILLIR_S) { vieillirT = 0; vieillir(); }
      }
      for (let i = chocs.length - 1; i >= 0; i--) if ((chocs[i] -= dt) <= 0) { chocs.splice(i, 1); secouer(CHOC_GEANT); }   // un géant touche le sol
      if (secousse > 0) { secT += dtReel; secousse = Math.max(0, secousse - dtReel * 40); }
    },

    // Secousse : décale la caméra (px écran) juste pour le rendu. Appeler applyShake après le
    // suivi et resetShake après le rendu : la visée (screenToGround) ne voit jamais la secousse.
    applyShake(camera) {
      if (secousse <= 0) return false;
      _camSauve.copy(camera.position); secoue = true;
      camera.translateX(Math.sin(secT * 61) * secousse);
      camera.translateY(Math.cos(secT * 47) * secousse * .7);
      camera.updateMatrixWorld(true);
      return true;
    },
    resetShake(camera) {
      if (!secoue) return;
      secoue = false;
      camera.position.copy(_camSauve);
      camera.updateMatrixWorld(true);
    },

    // Nouvelle partie : plus aucun sprite, décalque, lumière, traînée ni secousse (rien n'est recréé).
    // Arme de mêlée en main, à chaque image (main.js) : base (main) et bout, dans le monde. La traînée des coups les suit.
    suivreArme(base, bout) { armeVue.base.copy(base); armeVue.bout.copy(bout); armeVue.image = armeVue.connue = true; },
    reset() {
      _m.makeScale(0, 0, 0); for (let i = 0; i < MAX_MURS; i++) murs.setMatrixAt(i, _m); murs.instanceMatrix.needsUpdate = true; murSuivant = nMurs = 0; trous.count = trouSuivant = 0; placeTrou.fill(1e9);
      echantillons.length = 0; trActif = 0; trainee.visible = false;
      for (const l of [bigs, smalls, flashs]) for (const p of l) { p.actif = false; p.s.visible = false; p.delay = 0; }
      for (const L of [lumTir, ...lumExpl]) { L.l.intensity = 0; L.max = 0; }
      _m.makeScale(0, 0, 0);
      for (let i = 0; i < MAX_DECALS; i++) { decSang.setMatrixAt(i, _m); decBrul.setMatrixAt(i, _m); }
      decSang.instanceMatrix.needsUpdate = true; decBrul.instanceMatrix.needsUpdate = true;
      ring.clear(); hauteur = 0; iTrace = traces.count = 0;
      neDecal.fill(-1); neTrace.fill(-1); jets.clear(); pasRestants = 0; foulee = 0; pasX = null;
      for (const id in arcs) { arcs[id].t = ARC_S; arcs[id].m.visible = false; }
      trainees.count = 0; dessinerCrachats(null, 0); parts.reset();
      secousse = 0; secT = 0; chocs.length = 0;
    },

    // Diagnostic / tests
    stats() {
      let x = 0;
      for (const l of [bigs, smalls]) for (const p of l) if (p.actif) x++;
      return { sang: parts.count('sang'), traces: traces.count, explosions: x, decals: ring.size, trainees: trainees.count, lumieres: 3, secousse,
        crachats: crachats.count, arcs: Object.values(arcs).filter(A => A.m.visible).length,
        debris: parts.count('debris'), feu: parts.count('feu'), fumee: parts.count('fumee') };
    },
    loaded() { return !!(sheetTex.big && sheetTex.small); },
  };
  return api;
}
