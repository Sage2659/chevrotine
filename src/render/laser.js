// Visée laser : un trait rouge fin du bout du canon au premier obstacle, et un point lumineux sur ce que l'on voit de lui.
//   createLaser(scene) → { update(state, heros, visible), reset() }
//     update : une fois par image, après l'animation du héros ; heros : personnage qui tient l'arme (muzzleWorld(out, rang)) ou null
//     (capsules de secours) ; visible : faux dans un menu. Lit l'état, ne le modifie jamais ; rien n'est créé après la création.
//   obstacle(state, x, y, ux, uy, max, out) → out { d, touche, haut, mur, ennemi, voiture } : premier obstacle d'une balle partie de (x, y) dans la
//     direction (ux, uy), à d unités ; touche : faux si rien ne l'arrête avant max ; haut : hauteur où le montrer s'il est plus bas que
//     le canon, Infinity sinon ; mur : arrêté par un mur ou un bâtiment ; ennemi (ou null), voiture (rang, ou -1) : ce qui l'arrête.
//     Balles et trait s'arrêtent sur un cercle plus large que le corps, ou au bord de la case d'une voiture : `surLeCorps` pose
//     ensuite le point sur le corps ou la tôle.
//   createChoixLaser(stockage) → { lire(), retenir(actif) } : allumé ou éteint, gardé d'une partie à l'autre ; sans stockage, il
//     vaut pour la session.
// Le trait suit la ligne de tir (player.angle, à la hauteur du canon) et la rejoint comme les traînées de balles (projectiles.js).
// En ville, il finit sur la façade que l'on voit : elle avance ou recule un peu par rapport aux cases qui arrêtent les balles.
// Pistolets akimbo : un trait par canon, chacun sur la ligne de ses balles ; un seul sauterait d'une main à l'autre à chaque tir.
import * as THREE from 'three';
import { ETYPES, WEAPONS } from '../sim/config.js';
import { isWall } from '../sim/arena.js';
import { arrete } from '../sim/couvert.js';
import { BARREL_R } from '../sim/game.js';
import { carAtXY } from '../sim/cars.js';
import { ECART_DUAL, laserAllume, PORTEES_LASER } from '../sim/weapons.js';
import { incarner } from '../sim/coop.js';
import { hauteurBati } from './buildingMesh.js';
import { HAUT_DEFAUT, RACCORD } from './projectiles.js';

export const CLE_LASER = 'bunkerRush3dLaser';
export function createChoixLaser(stockage) {
  let actif = true;
  try { actif = (stockage || globalThis.localStorage).getItem(CLE_LASER) !== '0'; } catch { /* allumé */ }
  return {
    lire: () => actif,
    retenir(oui) {
      if (oui === actif) return;
      actif = oui;
      try { (stockage || globalThis.localStorage).setItem(CLE_LASER, oui ? '1' : '0'); } catch { /* choix de la session */ }
    },
  };
}

const PAS = 4;                                      // unités entre deux points testés contre les murs ; affiné ensuite
const HAUT_RAMPANT = 13, HAUT_BARIL = 22, HAUT_VOITURE = 24;
// Corps dessiné, à l'échelle 1, relevé sur les personnages : poitrine, demi-largeur sûre, avancée du point vers le tireur. Les zombies
// marchent penchés : leur poitrine est devant leur axe (PENCHE) ; un rampant traîne son corps derrière lui.
const HAUT_CORPS = 42, DEMI_CORPS = 5, AVANT_CORPS = 3, PENCHE = { zombie: 8, runner: 8, spitter: 3, brute: 3, pillard: 1 }, PENCHE_RAMPANT = -5;
// Distance à laquelle la ligne entre dans le cercle de rayon r autour de o ; Infinity si elle passe à côté ou s'il est derrière.
function entree(o, r, x, y, ux, uy) {
  const dx = o.x - x, dy = o.y - y, t = dx * ux + dy * uy, e2 = r * r - (dx * uy - dy * ux) ** 2, e = e2 > 0 ? Math.sqrt(e2) : -1;
  return e < 0 || t + e <= 0 ? Infinity : Math.max(0, t - e);
}
const _balle = { x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, toit: 0 };
export function obstacle(state, x, y, ux, uy, max, out) {
  const { map, player: p } = state, haut0 = p && p.toit || 0;
  // triple-deckers : la ligne passe par-dessus les obstacles bas et le toit où il est, comme ses balles (couvert.js)
  const mur_ = map.toits ? (a, b) => { _balle.x = a; _balle.y = b; _balle.ox = x; _balle.oy = y; _balle.vx = ux; _balle.vy = uy; _balle.toit = haut0; return arrete(state, _balle); } : (a, b) => isWall(map, a, b);
  let d = max, haut = Infinity, mur = false, ennemi = null, voiture = -1;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i], t = e.dead ? Infinity : entree(e, e.r + 2, x, y, ux, uy);        // mêmes rayons que les balles (game.js)
    if (t < d) { d = t; ennemi = e; haut = (e.crawl ? HAUT_RAMPANT : HAUT_CORPS * ETYPES[e.type].scale) + (e.z0 || 0); }
  }
  for (let i = 0; i < state.barrels.length; i++) {
    const b = state.barrels[i], t = b.exploded || b.fuse >= 0 ? Infinity : entree(b, BARREL_R, x, y, ux, uy);
    if (t < d) { d = t; ennemi = null; haut = HAUT_BARIL; }
  }
  for (let t = 0; t < d; t += PAS) {
    if (!mur_(x + ux * t, y + uy * t)) continue;
    voiture = carAtXY(state.map, x + ux * t, y + uy * t); ennemi = null; mur = voiture < 0; haut = mur ? Infinity : HAUT_VOITURE;
    let a = Math.max(0, t - PAS); for (let i = 0; i < 6; i++) { const m = (a + t) / 2; if (mur_(x + ux * m, y + uy * m)) t = m; else a = m; }
    d = a; break;
  }
  out.d = d; out.touche = d < max; out.haut = haut; out.mur = mur; out.ennemi = ennemi; out.voiture = voiture;
  return out;
}
// Déplace la fin du trait sur ce que l'on voit de l'ennemi ou de la voiture : out.d change, out.cote est l'écart de côté (le long de -uy, ux).
function surLeCorps(state, x, y, ux, uy, out) {
  const e = out.ennemi;
  out.cote = 0;
  if (e) {
    const s = ETYPES[e.type].scale, m = DEMI_CORPS * s, k = (e.crawl ? PENCHE_RAMPANT : PENCHE[e.type]) * s;
    const dx = e.x + Math.cos(e.ang) * k - x, dy = e.y + Math.sin(e.ang) * k - y, l = dy * ux - dx * uy;
    out.d = Math.max(0, dx * ux + dy * uy - AVANT_CORPS * s); out.cote = l - Math.max(-m, Math.min(m, l));
  } else if (out.voiture >= 0) {                    // boîte orientée de la voiture, dans son repère (visee.js)
    const c = state.cars[out.voiture], C = Math.cos(c.ang), S = Math.sin(c.ang), L = c.L / 2, W = c.Wd / 2;
    const px = (x - c.x) * C + (y - c.y) * S, py = (y - c.y) * C - (x - c.x) * S, vx = ux * C + uy * S, vy = uy * C - ux * S;
    const ax = (-Math.sign(vx) * L - px) / vx, ay = (-Math.sign(vy) * W - py) / vy;    // entrée par chaque paire de côtés ; NaN ou ±Infinity : parallèle
    const t = Math.max(Math.abs(vx) > 1e-6 ? ax : -Infinity, Math.abs(vy) > 1e-6 ? ay : -Infinity), qx = px + vx * t, qy = py + vy * t;
    if (t >= 0 && Math.abs(qx) <= L + 1e-6 && Math.abs(qy) <= W + 1e-6) { out.d = t; return; }
    const ex = px + vx * out.d, ey = py + vy * out.d, gx = Math.max(-L, Math.min(L, ex)) - ex, gy = Math.max(-W, Math.min(W, ey)) - ey;   // la ligne passe à côté : le point le plus proche
    out.d += gx * vx + gy * vy; out.cote = gy * vx - gx * vy;
  }
}
// Ville : ramène out à ce que l'on voit. h : hauteur du canon.
function facade(map, x, y, ux, uy, h, out) {
  const fin = out.d + (out.mur ? map.tile : 0);
  for (let t = 0; t < fin; t += PAS) if (hauteurBati(map, x + ux * t, y + uy * t) > h) { out.d = Math.max(0, t - PAS / 2); out.touche = true; out.haut = Infinity; out.ennemi = null; out.voiture = -1; return; }
  if (out.mur) out.haut = Math.max(HAUT_RAMPANT, hauteurBati(map, x + ux * (out.d + 6), y + uy * (out.d + 6)) - 4);   // muret, plus bas que le canon
}

const FIN = 1, FIN_HALO = 3, POINT = 3, LUEUR = 18, COURT = 3;   // unités : épaisseurs, point, sa lueur, trait trop court pour être montré
const VERS_CAMERA = [Math.sqrt(3 / 8), .5, Math.sqrt(3 / 8)], DEVANT = 30;   // point et lueur sont avancés vers la caméra : le corps touché ne les cache pas (2800 pas de profondeur par unité, view.js)
const ROUGE = 0xff2020;

// Barre de longueur 1 le long de +X, opacité donnée en trois points ; le bout libre s'efface, celui qui touche reste vif.
function barre(depart, milieu, bout) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1).translate(.5, 0, 0), p = g.attributes.position, c = new Float32Array(p.count * 4).fill(1);
  for (let i = 0; i < p.count; i++) c[i * 4 + 3] = p.getX(i) < .25 ? depart : p.getX(i) < .75 ? milieu : bout;
  return g.setAttribute('color', new THREE.BufferAttribute(c, 4));
}
function lueur() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export function createLaser(scene) {
  const arrete = barre(.85, .85, .95), libre = barre(.85, .7, 0);
  const mat = plus => new THREE.MeshBasicMaterial({ color: ROUGE, vertexColors: true, transparent: true, depthWrite: false, ...plus });
  const matTrait = mat({}), matHalo = mat({ opacity: .22, blending: THREE.AdditiveBlending });
  const matPoint = new THREE.MeshBasicMaterial({ color: 0xff8a80, polygonOffset: true, polygonOffsetUnits: -DEVANT * 2800 }), matLueur = new THREE.SpriteMaterial({ map: lueur(), color: ROUGE, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const cube = new THREE.BoxGeometry(POINT, POINT, POINT);
  const objet = (o, nom, ordre) => { o.name = nom; o.visible = false; o.frustumCulled = false; o.renderOrder = ordre; scene.add(o); return o; };
  const traits = [0, 1, 2, 3].map(() => {            // deux par héros : une par main
    const l = objet(new THREE.Sprite(matLueur), 'laser:lueur', 2); l.scale.set(LUEUR, LUEUR, 1);
    return { t: objet(new THREE.Mesh(arrete, matTrait), 'laser', 1), h: objet(new THREE.Mesh(arrete, matHalo), 'laser:halo', 1), p: objet(new THREE.Mesh(cube, matPoint), 'laser:point', 0), l };
  });
  const _b = new THREE.Vector3(), _o = { d: 0, touche: false, haut: 0, mur: false, ennemi: null, voiture: -1, cote: 0 };
  const cacher = T => { T.t.visible = T.h.visible = T.p.visible = T.l.visible = false; };

  // rang : 0 main droite, 1 main gauche ; cote : écart de la ligne de tir à l'axe du héros, vers sa droite.
  function tracer(T, state, heros, rang, cote) {
    const p = state.player, ux = Math.cos(p.angle), uy = Math.sin(p.angle), x = p.x - uy * cote, y = p.y + ux * cote;
    if (!heros || !heros.muzzleWorld(_b, rang)) _b.set(x + ux * 22, HAUT_DEFAUT + (p.z0 || 0), y + uy * 22);
    const canon = (_b.x - x) * ux + (_b.z - y) * uy, ecart = (_b.z - y) * ux - (_b.x - x) * uy;   // du héros au canon : devant, de côté
    obstacle(state, x, y, ux, uy, Math.max(0, canon) + PORTEES_LASER[state.laser.niveau], _o);
    if (state.map.id === 'city') facade(state.map, x, y, ux, uy, _b.y, _o);
    surLeCorps(state, x, y, ux, uy, _o);
    const L = _o.d - canon; if (L < COURT) { cacher(T); return; }                                  // obstacle contre le canon
    const f = _o.cote + ecart * Math.max(0, 1 - L / RACCORD), bx = x + ux * _o.d - uy * f, by = y + uy * _o.d + ux * f, h = Math.min(_b.y, _o.haut);
    const plat = Math.hypot(bx - _b.x, by - _b.z), cap = -Math.atan2(by - _b.z, bx - _b.x), pente = Math.atan2(h - _b.y, plat), long = Math.hypot(plat, h - _b.y);
    for (let i = 0; i < 2; i++) {
      const m = i ? T.h : T.t, e = i ? FIN_HALO : FIN;
      m.geometry = _o.touche ? arrete : libre; m.position.copy(_b); m.rotation.set(0, cap, pente); m.scale.set(long, e, e); m.visible = true;
    }
    T.p.visible = T.l.visible = _o.touche;
    if (_o.touche) { T.p.position.set(bx, h, by); T.p.rotation.y = cap; T.l.position.set(bx + VERS_CAMERA[0] * DEVANT, h + VERS_CAMERA[1] * DEVANT, by + VERS_CAMERA[2] * DEVANT); }
  }

  return {
    // heros2 : le personnage du héros 2 (coop).
    update(state, heros, visible, heros2 = null) {
      const J = state.joueurs || [state.player], lui = state.player; if (J.length < 2) { cacher(traits[2]); cacher(traits[3]); }
      for (const p of J) {
        if (J.length > 1) incarner(state, p); const k = J.length > 1 ? p.n * 2 : 0, perso = k ? heros2 : heros;
        const oui = visible && !p.aTerre && laserAllume(state) && !p.porte, deux = oui && !!WEAPONS[p.weapon].dual;
        if (oui) tracer(traits[k], state, perso, 0, deux ? ECART_DUAL : 0); else cacher(traits[k]);
        if (deux) tracer(traits[k + 1], state, perso, 1, -ECART_DUAL); else cacher(traits[k + 1]);
      }
      if (J.length > 1) incarner(state, lui);
    },
    reset() { traits.forEach(cacher); },
  };
}
