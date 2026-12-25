// Ce qui bouge dans un duel (sim/duel.js), en plus des héros : couteaux lancés, anneaux au sol (bleu : joueur 1, rouge : l'adversaire), protection du retour,
// place allumée devant l'arme du mur que le joueur peut prendre. Contre l'ordinateur, l'adversaire ne se montre que si le joueur peut le voir (state.duel.vuT).
//   createDuelRendu(scene) → { sync(state, dt, adversaire), reset() } ; adversaire : l'Object3D du héros 2, ou null. Lit l'état, ne le modifie jamais.
import * as THREE from 'three';
import { buildWeaponModel } from './weaponModels.js';

export const COULEURS_DUEL = ['#5fb8ff', '#ff6a55'];
export function createDuelRendu(scene) {
  const g = new THREE.Group(); g.name = 'duel'; g.visible = false; scene.add(g);
  const plat = (geo, couleur, opacity) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; g.add(m); return m; };
  const anneau = new THREE.RingGeometry(15, 18, 28), large = new THREE.RingGeometry(19, 27, 28), petit = new THREE.RingGeometry(9, 11.5, 20), carre = new THREE.PlaneGeometry(33, 33);
  const pieds = COULEURS_DUEL.map(c => plat(anneau, c, .75)), bulles = COULEURS_DUEL.map(c => plat(large, c, .5)), marques = COULEURS_DUEL.map(c => plat(petit, c, .9)), place = [plat(carre, '#ffd24a', .35), plat(carre, '#ffd24a', .35)];
  const lames = [0, 1].map(() => { const p = new THREE.Group(), m = buildWeaponModel('couteau'); m.scale.setScalar(1.5); p.add(m); p.visible = false; p.userData.lame = m; g.add(p); return p; });
  let t = 0;
  return {
    sync(state, dt, autre = null) {
      const D = state.duel; g.visible = !!D; if (!D) return; t += dt;
      const seul = D.bot && !state.over, montre = n => !n || !seul || D.vuT > 0; if (autre) autre.visible = montre(1);
      state.joueurs.forEach((p, n) => {
        const la = !p.aTerre && !state.over && montre(n), b = bulles[n], s = p.stand && la && (!n || !D.bot) ? state.map.stands.find(q => q.id === p.stand) : null;
        pieds[n].visible = la; pieds[n].position.set(p.x, 1.2, p.y);
        b.visible = la && p.protegeT > 0; b.position.set(p.x, 1.4, p.y); b.scale.setScalar(1 + .12 * Math.sin(t * 14));
        place[n].visible = !!s; if (s) { place[n].position.set(s.x, 1, s.y - 1); place[n].material.opacity = .28 + .14 * Math.sin(t * 6); }
      });
      for (let i = 0; i < 2; i++) {
        const l = D.lames[i], o = lames[i], m = marques[i]; o.visible = !!l; m.visible = !!l && l.pose && (!l.n || !D.bot); if (!l) continue;
        o.position.set(l.x, l.pose && !l.mur ? 3 : l.z, l.y); o.rotation.set(0, Math.PI / 2 - l.ang, 0);
        o.userData.lame.rotation.set(l.pose ? (l.mur ? .15 : 1.1) : l.t * 26, 0, 0);
        if (m.visible) { m.material.color.set(COULEURS_DUEL[l.n]); m.position.set(l.x, 1.3, l.y); m.scale.setScalar(1 + .15 * Math.sin(t * 7)); }
      }
    },
    reset() { g.visible = false; },
  };
}
