// Ce qui bouge dans un duel (sim/duel.js), en plus des héros : couteaux lancés, armes laissées par les morts,
// place allumée devant l'arme du mur que le joueur peut prendre. Contre l'ordinateur, l'adversaire ne se montre que si le joueur peut le voir (state.duel.vuT).
//   createDuelRendu(scene) → { sync(state, dt, adversaire), reset() } ; adversaire : l'Object3D du héros 2, ou null. Lit l'état, ne le modifie jamais.
import * as THREE from 'three';
import { buildWeaponModel } from './weaponModels.js';

export const COULEURS_DUEL = ['#5fb8ff', '#ff6a55'];
export function createDuelRendu(scene) {
  const g = new THREE.Group(); g.name = 'duel'; g.visible = false; scene.add(g);
  const plat = (geo, couleur, opacity) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; g.add(m); return m; };
  const petit = new THREE.RingGeometry(9, 11.5, 20), carre = new THREE.PlaneGeometry(33, 33);
  const marques = [0, 1, 2, 3, 4, 5].map(() => plat(petit, '#ffffff', .9)), place = [plat(carre, '#ffd24a', .35), plat(carre, '#ffd24a', .35)];
  const lames = [0, 1, 2, 3, 4, 5].map(() => { const p = new THREE.Group(), m = buildWeaponModel('couteau'); m.scale.setScalar(1.5); p.add(m); p.visible = false; p.userData.lame = m; g.add(p); return p; });
  const laissees = [0, 1].map(() => { const o = new THREE.Group(); o.visible = false; g.add(o); return { o, modeles: {}, rond: plat(petit, '#ffd24a', .8) }; });   // une arme par joueur mort
  let t = 0;
  return {
    sync(state, dt, autre = null) {
      const D = state.duel; g.visible = !!D; if (!D) return; t += dt;
      const seul = D.bot && !state.over, montre = n => !n || !seul || D.vuT > 0; if (autre) autre.visible = montre(1) && !state.joueurs[1].corps;
      state.joueurs.forEach((p, n) => {
        const la = !p.aTerre && !state.over && montre(n), s = p.stand && la && (!n || !D.bot) ? p.place : null;
        place[n].visible = !!s; if (s) { place[n].position.set(s.x, 1, s.y - 1); place[n].material.opacity = .28 + .14 * Math.sin(t * 6); }
      });
      laissees.forEach((l, n) => {
        const a = D.armes[n], vu = !!a && (a.t > 3 || Math.sin(t * 16) > -.3); l.o.visible = l.rond.visible = vu; if (!a) return;   // elle clignote avant de disparaître
        if (!l.modeles[a.id]) { const m = l.modeles[a.id] = buildWeaponModel(a.id); m.rotation.set(0, 0, Math.PI / 2); m.scale.setScalar(1.3); l.o.add(m); }
        for (const id in l.modeles) l.modeles[id].visible = id === a.id;
        l.o.position.set(a.x, 8, a.y); l.o.rotation.y = 1.1 + n * 2; l.rond.position.set(a.x, 1.3, a.y); l.rond.scale.setScalar(1.5 + .15 * Math.sin(t * 7));
      });
      for (let i = 0; i < lames.length; i++) {
        const l = D.lames[i], o = lames[i], m = marques[i]; o.visible = !!l; m.visible = !!l && l.pose; if (!l) continue;
        o.position.set(l.x, l.pose && !l.mur ? 3 : l.z, l.y); o.rotation.set(0, Math.PI / 2 - l.ang, 0);
        o.userData.lame.rotation.set(l.pose ? (l.mur ? .15 : 1.1) : l.t * 26, 0, 0);
        if (m.visible) { m.material.color.set(COULEURS_DUEL[l.prop]); m.position.set(l.x, 1.3, l.y); m.scale.setScalar(1 + .15 * Math.sin(t * 7)); }
      }
    },
    reset() { g.visible = false; },
  };
}
