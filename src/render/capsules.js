// SECOURS : capsules colorées pour le héros, les ennemis et les cadavres, affichées tant que le
// pack de modèles n'est pas chargé ou s'il n'a pas pu l'être (message à l'écran, le jeu continue).
import * as THREE from 'three';

const COUL = { joueur: 0xc45a24, zombie: 0x8fa07a, runner: 0xb8322a, brute: 0xf07a1a, spitter: 0x9be04a, pillard: 0xb3261e };
const HAUT = { zombie: 46, runner: 40, brute: 70, spitter: 50, pillard: 46 };

export function createCapsules(scene) {
  const geo = new THREE.CapsuleGeometry(1, 1.2, 4, 10);
  const mats = new Map();
  const mat = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: .7 })); return mats.get(c); };
  const capsule = (couleur, r, haut) => {
    const m = new THREE.Mesh(geo, mat(couleur));
    m.scale.set(r, haut / 3.2, r); m.castShadow = true; m.position.y = haut / 2; return m;
  };
  let joueur = null;
  const vivants = new Map(), cadavres = [];

  return {
    sync(state) {
      const p = state.player;
      if (!joueur) { joueur = capsule(COUL.joueur, 14, 46); scene.add(joueur); }
      joueur.position.set(p.x, 23 + (p.z0 || 0), p.y); joueur.rotation.y = -p.angle;
      for (const e of state.enemies) {
        let m = vivants.get(e.id);
        if (!m) { m = capsule(COUL[e.type], e.r, HAUT[e.type]); vivants.set(e.id, m); scene.add(m); }
        const h = HAUT[e.type] * (e.crawl ? .35 : 1);
        m.scale.y = h / 3.2; m.position.set(e.x, h / 2 + (e.z0 || 0), e.y); m.rotation.y = -e.ang; m.userData.vu = state.time;
      }
      for (const [id, m] of vivants) if (m.userData.vu !== state.time) { m.removeFromParent(); vivants.delete(id); }
      while (cadavres.length > state.corpses.length) cadavres.pop().removeFromParent();
      state.corpses.forEach((c, i) => {
        let m = cadavres[i];
        if (!m) { m = capsule(0x555a50, 1, 1); cadavres[i] = m; scene.add(m); }
        m.scale.set(c.r, c.r * .5, c.r * 1.8); m.position.set(c.x, c.pts ? c.pts[2].z : c.r * .5, c.y); m.rotation.y = -c.ang;
      });
    },
    // retire toutes les capsules (le pack est chargé)
    clear() {
      if (joueur) joueur.removeFromParent();
      joueur = null;
      for (const m of vivants.values()) m.removeFromParent();
      vivants.clear();
      while (cadavres.length) cadavres.pop().removeFromParent();
    },
  };
}
