// Outils de dessin des éléments de carte (render/elements.js). Un élément : un groupe posé en (e.x, e.z, e.y), fait de lots de boîtes.
//   creerKit(racine, scene) → { pour (e, map) → K, retirer () }
//   K : { g (le groupe), monde (repère de la carte), lot, lueur, pivot, texte, halo, rond, murer, adosser, face, cap }
//   Boîtes : [x, y, z, l, h, p, couleur] ; (x, z) : le milieu, y : le dessous. L'avant d'un modèle est +Z, sauf pour ce qui roule : +X.
import * as THREE from 'three';
import { TILE_VILLE as T } from '../../sim/city.js';
import { isSolid } from '../../sim/arena.js';
import { percer } from '../occlusion.js';
import { chezQui } from '../../sim/interieurs.js';
import { ecrire } from '../decor.js';

export const NOIR = '#25282c', NOIR_2 = '#3a3e44', ACIER = '#8f979e', ACIER_2 = '#6d757c', BOIS = '#a5814f', BOIS_2 = '#7a5834', CREME = '#e2dac8', ROUGE = '#b0342a', JAUNE = '#d2a62b', SANG = '#5a1512', VERT = '#3f7a55', KAKI = '#59683f';
const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), rond = new THREE.CylinderGeometry(1, 1, 1, 12), plat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const mat = new THREE.MeshLambertMaterial(); mat.userData.grain = true; percer(mat);
const vif = percer(new THREE.MeshBasicMaterial());
const _m = new THREE.Matrix4(), _c = new THREE.Color();
let texHalo = null;
function halo() {
  if (texHalo) return texHalo; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), q = c.createRadialGradient(64, 64, 2, 64, 64, 64);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.7, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); return (texHalo = new THREE.CanvasTexture(cv));
}
export const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
export const cap = ang => -ang, face = ([dx, dy]) => Math.atan2(dx, dy);   // l'avant +X suit cet angle ; l'avant +Z regarde par là

export function creerKit(racine, scene) {
  const propres = [], voiles = [];                   // matières à libérer ; ce qui est posé dans une maison, à cacher quand elle n'est plus qu'une dalle
  function lot(boites, dans, matiere, ombre) {
    const m = new THREE.InstancedMesh(cube, matiere, boites.length);
    boites.forEach(([x, y, z, w, h, d, couleur], i) => { m.setMatrixAt(i, _m.makeScale(w, h, d).setPosition(x, y, z)); m.setColorAt(i, _c.set(couleur)); });
    m.castShadow = ombre; m.receiveShadow = ombre; m.computeBoundingSphere(); dans.add(m); return m;
  }
  return {
    pour(e, map) {
      const g = new THREE.Group(); g.position.set(e.x, e.z || 0, e.y); racine.add(g);
      const K = {
        g, monde: racine, scene, map, face, cap,
        lot: (boites, dans = g) => lot(boites, dans, mat, true),
        // ce qui brille : sa couleur se change par material.color
        lueur(boites, dans = g) { const m = vif.clone(); percer(m); propres.push(m); return lot(boites, dans, m, false); },
        pivot(x, y, z, dans = g) { const o = new THREE.Group(), chez = dans === racine && chezQui(map, x, z); o.position.set(x, y, z); if (chez) { const v = new THREE.Group(); racine.add(v); voiles.push({ v, chez }); dans = v; } dans.add(o); return o; },
        texte: (lignes, fond, encre, x, y, z, l, h, dans = g) => ecrire(dans, lignes, fond, encre, x, y, z, l, h),
        // rond au sol : lumière (additive) ou tache (opaque)
        halo(r, couleur, opacite, dans = g, tache = false) {
          const m = new THREE.MeshBasicMaterial({ map: halo(), color: couleur, transparent: true, opacity: opacite, depthWrite: false, blending: tache ? THREE.NormalBlending : THREE.AdditiveBlending }); propres.push(m);
          const o = new THREE.Mesh(plat, m); o.scale.set(r, 1, r); o.position.y = tache ? 1.1 : 1.8; o.renderOrder = tache ? 1 : 2; dans.add(o); return o;
        },
        // cylindre couché (axe z) ou debout
        rond(r, h, couleur, x, y, z, dans = g, couche = false) { const m = percer(new THREE.MeshLambertMaterial({ color: couleur, flatShading: true })); propres.push(m); const o = new THREE.Mesh(rond, m); o.scale.set(r, h, r); o.position.set(x, y, z); if (couche) o.rotation.x = Math.PI / 2; o.castShadow = o.receiveShadow = true; dans.add(o); return o; },
        // contre la façade du côté k (elements/outils.js : contreMur) : le mur est à z = 0, on regarde vers +Z. Il s'efface avec elle.
        murer(k) {
          const [dx, dy] = DIRS[k], recul = k === 'N' || k === 'W' ? 27.8 : 5.8; g.position.x -= dx * recul; g.position.z -= dy * recul; g.rotation.y = face([dx, dy]);
          if (k === 'S' || k === 'E') K.b = (map.interieurs || []).find(({ rect: [a, b, c, d] }) => { const x = (e.x - dx * 24) / T, y = (e.y - dy * 24) / T; return x > a && x < c && y > b && y < d; }) || null; return K.b;
        },
        // dans une case libre, contre le mur d'à côté, loin du milieu où il marche
        adosser(d = 13) {
          const c = Math.floor(e.x / T), r = Math.floor(e.y / T), v = [[0, -1], [-1, 0], [0, 1], [1, 0]].find(([a, b]) => isSolid(map, (r + b) * map.cols + c + a)) || [0, -1];
          g.position.x += v[0] * d; g.position.z += v[1] * d; g.rotation.y = face([-v[0], -v[1]]); return v;
        },
        geste: (act = null) => map.conteneurs.find(c => c.sorte === 'element' && c.el === e.id && (act === null || c.act === act)),
      };
      return K;
    },
    voiler() { for (const q of voiles) q.v.visible = !q.chez.masse; },
    retirer() { voiles.length = 0; racine.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.geometry !== rond && o.geometry !== plat && o.geometry !== cube && o.material.map && o.material.map !== texHalo) { o.geometry.dispose(); o.material.map.dispose(); o.material.dispose(); } }); for (const m of propres) m.dispose(); propres.length = 0; racine.clear(); },
  };
}

// Un personnage en cubes, debout, qui regarde vers +Z. → { corps, tete, bras [g, d], jambes [g, d] } : des pivots.
export function figure(K, { peau = '#c79a78', haut = '#7a7468', bas = '#3f4650', cheveux = '#3a2a1e', chaussures = '#22201e', ombre = '#5f5a50' } = {}, dans = K.g) {
  const racine = K.pivot(0, 0, 0, dans), corps = K.pivot(0, 27, 0, racine), tete = K.pivot(0, 22, 0, corps);
  K.lot([[0, 0, 0, 15, 12, 9, haut], [0, 11, 0, 17, 10, 10, haut], [0, 0, 0, 15.4, 2.4, 9.6, NOIR], [0, 4, 4.8, 9, 12, .6, ombre]], corps);
  K.lot([[0, -1, 0, 5, 3, 5, peau], [0, 1, 0, 10, 10, 10, peau], [0, 9, -.6, 11, 4, 11, cheveux], [0, 4, -5, 11, 7, 1.6, cheveux], [-2.4, 5, 5.1, 1.8, 1.8, .6, '#1a1614'], [2.4, 5, 5.1, 1.8, 1.8, .6, '#1a1614']], tete);
  const bras = [-1, 1].map(s => { const o = K.pivot(s * 11, 19, 0, corps); K.lot([[0, -11, 0, 5, 12, 6, haut], [0, -20, 0, 4.4, 10, 5, peau]], o); return o; });
  const jambes = [-1, 1].map(s => { const o = K.pivot(s * 4, 27, 0, racine); K.lot([[0, -25, 0, 6.4, 25, 7, bas], [0, -27, 1.4, 6.8, 4, 10, chaussures]], o); return o; });
  return { racine, corps, tete, bras, jambes };
}

// Ouvertures clouées de l'extérieur : portes et fenêtres d'une maison, tant qu'elles tiennent. croix : une croix rouge en travers des portes.
export function clouer(K, e, map, croix) {
  const b = map.interieurs[e.b], l = [];
  for (const [i, [c, r, k]] of [...e.portes, ...e.fenetres].entries()) {
    const po = i < e.portes.length, [dx, dy] = DIRS[k], d = k === 'N' || k === 'W' ? 2 : 24, o = K.pivot((c + .5) * T + dx * d, 0, (r + .5) * T + dy * d, K.monde); o.rotation.y = face([dx, dy]);
    (po ? [10, 34, 60] : [38, 52, 66]).forEach((y, j) => { const q = K.pivot((j % 2 ? 2 : -2), y, 3 + j * .4, o); q.rotation.z = [.05, -.07, .03][j]; K.lot([[0, 0, 0, 54, 7.5, 2.6, j % 2 ? BOIS_2 : BOIS], [-22, 3, 1.4, 1.6, 1.6, .8, ACIER], [22, 3, 1.4, 1.6, 1.6, .8, ACIER]], q); });
    if (croix && po) for (const s of [1, -1]) { const q = K.pivot(0, 44, 7 + s * .5, o); q.rotation.z = s * .86; K.lot([[0, -4, 0, 74, 8, 1.6, '#c0261c']], q); }
    l.push({ o, k: r * map.cols + c, dos: k === 'N' || k === 'W', t: po ? 23 : 24 });
  }
  return state => { for (const q of l) q.o.visible = state.map.grid[q.k] === q.t && (q.dos || b.ferme === undefined || b.ferme > .5); };
}
