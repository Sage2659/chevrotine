// Mode roguelite : ce qui se fouille et se voit au sol (caisses, établis, corps), et la lampe torche du héros.
//   createConteneurs(scene) → { sync(state), reset() } : lit state.conteneurs (sim/rogue.js), ne le modifie jamais. Un conteneur
//   fouillé s'assombrit. Les maisons, boutiques et voitures n'ont rien à dessiner : ce sont leurs portes et leurs coffres.
//   createLampe(scene) → { sync(state, heros) } : cône de lumière dans la direction visée, allumé par le joueur (touche F).
//   La lumière reste toujours dans la scène (intensité nulle éteinte) : en ajouter ou en retirer recompilerait les shaders.
import * as THREE from 'three';

// Boîtes : [largeur, hauteur, profondeur, couleur, décalage en z] (unités ; 36 = 1 m).
const FORMES = {
  caisse: [[24, 20, 24, '#a8733c', 0], [25, 3, 25, '#6e4a24', 0]],
  garage: [[46, 26, 20, '#6d7178', 0], [10, 6, 6, '#d2352b', -8], [16, 3, 4, '#c9d0d8', 10]],
  cadavre: [[18, 7, 34, '#3d4652', 0], [11, 10, 11, '#c9a27e', 22], [6, 5, 14, '#2c2f36', -22]],
  palette: [[44, 5, 36, '#8a6238', 0], [38, 20, 15, '#b08a55', -8], [36, 14, 14, '#9a7848', 8]],
  jerrican: [[17, 22, 9, '#b8302a', -7], [6, 4, 5, '#1f1f22', -7], [17, 22, 9, '#a32a25', 5]],
  voisin: [[18, 7, 34, '#6b4b8a', 0], [11, 10, 11, '#d8b08c', 22], [6, 5, 14, '#2c2f36', -22]],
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
  let liste = null, objets = [];
  function vider() { for (const o of objets) g.remove(o.groupe); objets = []; liste = null; }
  function construire(l) {
    vider(); liste = l;
    for (const c of l) {
      const forme = FORMES[c.sorte]; if (!forme) continue;
      const groupe = new THREE.Group(), boites = [];
      for (const [w, h, d, couleur, z] of forme) {
        const m = new THREE.Mesh(geo, mat(couleur, false)); m.scale.set(w, h, d); m.position.set(0, h / 2, z);
        m.castShadow = true; m.receiveShadow = true; m.userData.couleur = couleur; groupe.add(m); boites.push(m);
      }
      groupe.position.set(c.x, c.z || 0, c.y); groupe.rotation.y = (c.id * 2.399) % (Math.PI * 2);
      g.add(groupe); objets.push({ c, groupe, boites, fouille: false });
    }
  }
  return {
    sync(state) {
      if (!state.conteneurs) { if (liste) vider(); return; }
      if (liste !== state.conteneurs) construire(state.conteneurs);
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
