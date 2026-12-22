// Mode roguelite : ce qui se fouille et se voit au sol (caisses, établis, corps), et la lampe torche du héros.
//   createConteneurs(scene) → { sync(state), reset() } : lit state.conteneurs (sim/rogue.js), ne le modifie jamais. Un conteneur
//   fouillé s'assombrit. Les maisons, boutiques et voitures n'ont rien à dessiner : ce sont leurs portes et leurs coffres.
//   createLampe(scene) → { sync(state, heros) } : cône de lumière dans la direction visée, allumé par le joueur (touche F).
//   La lumière reste toujours dans la scène (intensité nulle éteinte) : en ajouter ou en retirer recompilerait les shaders.
import * as THREE from 'three';
import { buildWeaponModel, CUBE_ARME } from './weaponModels.js';

// Boîtes : [largeur, hauteur, profondeur, couleur, décalage en z, hauteur du bas, décalage en x] (unités ; 36 = 1 m).
const DROITS = new Set(['chariot', 'casier', 'armoire', 'pharmacie', 'distributeur']);   // parallèles aux murs, face au sud du plan
const FORMES = {
  caisse: [[24, 20, 24, '#a8733c', 0], [25, 3, 25, '#6e4a24', 0]],
  garage: [[46, 26, 20, '#6d7178', 0], [10, 6, 6, '#d2352b', -8], [16, 3, 4, '#c9d0d8', 10]],
  cadavre: [[18, 7, 34, '#3d4652', 0], [11, 10, 11, '#c9a27e', 22], [6, 5, 14, '#2c2f36', -22]],
  palette: [[44, 5, 36, '#8a6238', 0], [38, 20, 15, '#b08a55', -8], [36, 14, 14, '#9a7848', 8]],
  jerrican: [[17, 22, 9, '#b8302a', -7], [6, 4, 5, '#1f1f22', -7], [17, 22, 9, '#a32a25', 5]],
  voisin: [[18, 7, 34, '#6b4b8a', 0], [11, 10, 11, '#d8b08c', 22], [6, 5, 14, '#2c2f36', -22]],
  // hôpital, morgue, métro (downtown.js)
  chariot: [[30, 3, 20, '#9aa3a9', 0], [30, 2, 20, '#c3cacd', 0, 14], [30, 2, 20, '#c3cacd', 0, 27], [2, 30, 20, '#737c83', 0, 2, -14], [2, 30, 20, '#737c83', 0, 2, 14], [9, 6, 8, '#e9e6de', -4, 29, -6], [6, 9, 6, '#3f7f9a', 5, 29, 5], [12, 4, 10, '#c9453a', 0, 16, 4]],
  casier: [[28, 54, 17, '#5f7583', 0], [12, 48, 1, '#6f8796', 9, 3, -7], [12, 48, 1, '#6f8796', 9, 3, 7], [1.6, 5, 1.4, '#25282c', 9.6, 26, -2], [1.6, 5, 1.4, '#25282c', 9.6, 26, 2]],
  armoire: [[32, 52, 16, '#dcd9cf', 0], [14, 40, 1, '#8fa8b0', 8.5, 8, -7.5], [14, 40, 1, '#8fa8b0', 8.5, 8, 7.5], [9, 3, 1, '#c8322b', 9, 49, 0], [3, 9, 1, '#c8322b', 9, 46, 0]],
  pharmacie: [[40, 24, 18, '#dcd9cf', 0], [42, 3, 20, '#5f7a72', 0, 24], [8, 9, 7, '#d8b04a', 0, 27, -10], [7, 6, 7, '#c9453a', 2, 27, 1], [9, 11, 6, '#e8e4d8', -2, 27, 11]],
  distributeur: [[34, 58, 24, '#2f5f8a', 0], [20, 34, 1.4, '#22313a', 12.4, 18, -4], [5, 14, 1.6, '#9aa3a9', 12.4, 26, 12], [22, 7, 1.4, '#25282c', 12.4, 6, -3]],
  munitions: [[40, 16, 24, '#56623c', 0], [41, 3, 25, '#3b4429', 0], [12, 4, 25.5, '#d8c33a', 0]],
};

export function createConteneurs(scene) {
  const g = new THREE.Group(); g.name = 'conteneurs'; scene.add(g);
  const geo = new THREE.BoxGeometry(1, 1, 1), mats = new Map();
  const mat = (couleur, sombre) => {
    const k = couleur + (sombre ? ':s' : '');
    if (!mats.has(k)) { const c = new THREE.Color(couleur); if (sombre) c.multiplyScalar(.45); mats.set(k, new THREE.MeshLambertMaterial({ color: c })); }
    return mats.get(k);
  };
  let liste = null, objets = [], glaciere = null;
  function vider() { for (const o of objets) g.remove(o.groupe); objets = []; liste = null; if (glaciere) g.remove(glaciere.groupe); glaciere = null; }
  function construire(l, retourne) {
    vider(); liste = l;
    const q = l.find(c => c.sorte === 'glaciere');
    if (q) { const groupe = new THREE.Group(), m = buildWeaponModel('glaciere'); m.position.set(-13 * CUBE_ARME, 14 * CUBE_ARME, 0); groupe.add(m); groupe.rotation.y = .5; m.traverse(o => { o.castShadow = true; }); g.add(groupe); glaciere = { c: q, groupe }; }
    for (const c of l) {
      const forme = FORMES[c.sorte]; if (!forme) continue;
      const groupe = new THREE.Group(), boites = [];
      for (const [w, h, d, couleur, z, y = 0, x = 0] of forme) {
        const m = new THREE.Mesh(geo, mat(couleur, false)); m.scale.set(w, h, d); m.position.set(x, y + h / 2, z);
        m.castShadow = true; m.receiveShadow = true; m.userData.couleur = couleur; groupe.add(m); boites.push(m);
      }
      groupe.position.set(c.x, c.z || 0, c.y); groupe.rotation.y = DROITS.has(c.sorte) ? (retourne ? Math.PI / 2 : 0) : (c.id * 2.399) % (Math.PI * 2);
      g.add(groupe); objets.push({ c, groupe, boites, fouille: false });
    }
  }
  return {
    sync(state) {
      if (!state.conteneurs) { if (liste) vider(); return; }
      if (liste !== state.conteneurs) construire(state.conteneurs, !!(state.map.plan && state.map.plan.retourne));
      if (glaciere) { const c = glaciere.c, porte = state.player.porte === c; glaciere.groupe.visible = !porte; glaciere.groupe.position.set(c.x, 0, c.y); }   // par terre ; portée, elle est dans ses mains (actors.js)
      for (const o of objets) if (o.fouille !== o.c.fouille) { o.fouille = o.c.fouille; for (const m of o.boites) m.material = mat(m.userData.couleur, o.fouille); }
    },
    reset: vider,
  };
}

export function createLampe(scene) {
  const l = new THREE.SpotLight(0xfff1d6, 0, 900, .42, .55, 0);
  l.name = 'lampe'; l.castShadow = false;
  scene.add(l, l.target);
  let force = 0;
  return {
    // heros : position et visée du héros (state.player) ; nuit : la lampe éclaire plus fort quand il fait noir.
    sync(state, dt) {
      const p = state.player, allumee = !!(state.rogue && p.lampe && !state.over);
      const nuit = !state.rogue ? 0 : state.rogue.noir ? 1 : Math.max(0, Math.min(1, (state.rogue.heure - 18.5) / 2.5));
      force += ((allumee ? 2.2 + 4 * nuit : 0) - force) * Math.min(1, dt * 12);
      l.intensity = force;
      const c = Math.cos(p.angle), s = Math.sin(p.angle);
      l.position.set(p.x + c * 8, 58 + (p.z0 || 0), p.y + s * 8);
      l.target.position.set(p.x + c * 320, 0, p.y + s * 320);
    },
  };
}
