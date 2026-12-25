// Portraits des deux héros pour leurs blocs (hudDuo.js) : leur vraie tête, avec le look choisi, prise une fois au chargement par le moteur de rendu du jeu.
//   createPortraits(renderer) → { prendre(pack, look) → [canvas, canvas] } ; refaits seulement si le look a changé.
import * as THREE from 'three';
import { createStudio } from './studio.js';
import { lookJoueur2 } from './look.js';

const VU = 27, CENTRE = 27.5, PX = 176, FONDS = ['#5a4028', '#24465a'];   // unités visibles, hauteur du centre du visage au-dessus du point visé, côté de l'image, fond de chacun
export function createPortraits(renderer) {
  let cle = null, images = null;
  return {
    prendre(pack, look) {
      const k = JSON.stringify(look); if (images && cle === k) return images;
      const toile = renderer.domElement, L = toile.width, H = toile.height, cote = Math.min(L, H);
      images = [look, lookJoueur2(look)].map((l, i) => {
        const studio = createStudio(renderer), cv = document.createElement('canvas'), c = cv.getContext('2d'), vu = VU * H / cote; cv.width = cv.height = PX;
        studio.scene.background = new THREE.Color(FONDS[i]);
        try { studio.montrer(pack, l); studio.image(0, L, H, { part: .5, partH: .5 + CENTRE / vu, vu }); } finally { studio.fermer(); }
        if (i) { c.translate(PX, 0); c.scale(-1, 1); }             // le héros 2 regarde vers le milieu de l'écran, comme le premier
        c.drawImage(toile, (L - cote) / 2, (H - cote) / 2, cote, cote, 0, 0, PX, PX); return cv;
      });
      cle = k; return images;
    },
  };
}
