// Le berger allemand, en cubes : corps fauve à selle noire, tête, oreilles dressées, quatre pattes et queue articulées.
// sync(state, dt) le place d'après state.chien (sim/chien.js) et l'anime : trot selon la distance parcourue, queue qui remue,
// coup de tête quand il mord. Ne modifie jamais l'état.
import * as THREE from 'three';
import { voxelGroup, materiauVoxel } from './voxel.js';
import { groundAt } from '../sim/ragdoll.js';

const FAUVE = '#b47a3a', FAUVE_CLAIR = '#c9975a', NOIR = '#26201b', TRUFFE = '#121010', LANGUE = '#c4505a';
const b = (x, y, z, w, h, d, couleur) => ({ x, y, z, w, h, d, couleur });

// Pièces en unités de jeu, avant du chien vers +Z ; chaque pièce tourne autour de son pivot.
const PIECES = {
  corps: { pivot: [0, 0, 0], boites: [
    b(-5, 10, -14, 10, 10, 26, FAUVE), b(-5.4, 16, -11, 10.8, 5, 19, NOIR),      // tronc, selle noire
    b(-5, 8, 8, 10, 12, 8, FAUVE_CLAIR), b(-3.6, 16, 12, 7.2, 10, 6, FAUVE),     // poitrail, cou
  ] },
  tete: { pivot: [0, 24, 16], boites: [
    b(-4, -3, -2, 8, 8, 9, FAUVE), b(-4, 3, -2, 8, 2, 6, NOIR),                  // crâne
    b(-2.5, -3, 6, 5, 4, 6, FAUVE_CLAIR), b(-2.5, 0, 6, 5, 1.8, 6, NOIR), b(-1.5, -1, 11, 3, 2.5, 2, TRUFFE),   // museau, truffe
    b(-1.2, -4.5, 7, 2.4, 1.5, 3, LANGUE),
    b(-4, 5, -1, 2.6, 6, 3, NOIR), b(1.4, 5, -1, 2.6, 6, 3, NOIR),              // oreilles
  ] },
  queue: { pivot: [0, 18, -14], boites: [b(-1.4, -1.4, -14, 2.8, 2.8, 14, NOIR), b(-1.4, -1.4, -16, 2.8, 2.8, 2.5, FAUVE)] },
};
const PATTE = [b(-1.7, -12, -1.7, 3.4, 12, 3.4, FAUVE), b(-1.8, -12, -1.8, 3.6, 2.4, 4.6, FAUVE_CLAIR)];
const PATTES = [[-3.2, 11, 10, 0], [3.2, 11, 10, Math.PI], [-3.2, 12, -11, Math.PI], [3.2, 12, -11, 0]];   // x, y, z, phase

export function createChienRendu(scene) {
  const racine = new THREE.Group(), mat = materiauVoxel();
  racine.name = 'chien';
  const piece = (boites, pivot) => {
    const g = new THREE.Group(), m = new THREE.Mesh(voxelGroup(boites), mat);
    m.castShadow = m.receiveShadow = true; g.add(m); g.position.set(...pivot); racine.add(g); return g;
  };
  const corps = piece(PIECES.corps.boites, PIECES.corps.pivot);
  const tete = piece(PIECES.tete.boites, PIECES.tete.pivot);
  const queue = piece(PIECES.queue.boites, PIECES.queue.pivot);
  const pattes = PATTES.map(([x, y, z, phase]) => ({ g: piece(PATTE, [x, y, z]), phase }));
  queue.rotation.x = .55;
  racine.visible = false;
  scene.add(racine);
  let t = 0, cap = 0, mord = 0, vu = false, vx = 0, vy = 0, allure = 0;   // allure : 0 arrêté → 1 au trot, lissée sur sa vraie vitesse
  const TROT = 70, LISSE_ALLURE = 7;

  return {
    objet: racine,
    sync(state, dt = 1 / 60) {
      const c = state.chien;
      racine.visible = !!c;
      if (!c) return;
      t += dt;
      const voulu = Math.PI / 2 - c.ang;
      if (!vu) { cap = voulu; vu = true; vx = c.x; vy = c.y; allure = 0; }
      const v = dt > 0 ? Math.hypot(c.x - vx, c.y - vy) / dt : 0; vx = c.x; vy = c.y;
      allure += (Math.min(1, v / TROT) - allure) * Math.min(1, dt * LISSE_ALLURE);
      cap += Math.atan2(Math.sin(voulu - cap), Math.cos(voulu - cap)) * Math.min(1, dt * 14);
      racine.position.set(c.x, groundAt(state, c.x, c.y), c.y);
      racine.rotation.y = cap;
      if (c.blesse) {                                // port : couché devant son conteneur, il attend
        racine.position.y -= 9; for (const p of pattes) p.g.rotation.x = p.g.position.z > 0 ? -1.35 : 1.35;
        corps.position.y = Math.sin(t * 2.2) * .5; tete.position.y = PIECES.tete.pivot[1] - 4; tete.rotation.x = .3 + Math.sin(t * .8) * .08; queue.rotation.y = 0; queue.rotation.x = -.15; return;
      }
      const court = allure > .35, ph = c.pas * .16;   // les pattes suivent le chemin parcouru, leur ampleur la vitesse
      for (const p of pattes) p.g.rotation.x = Math.sin(ph + p.phase) * .75 * allure;
      corps.position.y = Math.abs(Math.sin(ph)) * 1.6 * allure + Math.sin(t * 3) * .3 * (1 - allure);
      mord = c.anim === 'attack' ? mord + dt : 0;   // il secoue la tête en mangeant
      tete.rotation.x = c.anim === 'attack' ? .35 + Math.sin(mord * 22) * .35 : court ? -.1 : Math.sin(t * 1.3) * .08;
      tete.position.y = PIECES.tete.pivot[1] + corps.position.y;
      queue.rotation.y = Math.sin(t * (court ? 14 : 8)) * (court ? .25 : .5);
      queue.rotation.x = court ? .25 : .55;
    },
    reset() { vu = false; racine.visible = false; },
  };
}
