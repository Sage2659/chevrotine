// Carte affichée : données de simulation et décor. Une seule à la fois ; en changer libère tout le décor de la précédente.
//   createMonde(view) → { charger(id) → Promise (vrai si la carte a changé), liberer(), id, map, ville }
//   ville : décor de Bressuire à mettre à jour à chaque image (cityMesh.js), null dans l'arène.
// Les données de la ville (180 Ko, lues une fois, jamais modifiées par une partie) restent en mémoire ; le décor, non.
import { buildArena } from './sim/arena.js';
import { buildCity } from './sim/city.js';
import { buildArenaMesh, libererArene } from './render/arenaMesh.js';
import { createCityMesh } from './render/cityMesh.js';
import { eclairerArene } from './render/lights.js';

// Largeur d'un nom de rue, pour la simulation qui n'a pas de DOM.
function mesureur() {
  const c = document.createElement('canvas').getContext('2d');
  return (texte, px) => { c.font = `700 ${px}px "Segoe UI",system-ui,sans-serif`; return c.measureText(texte).width; };
}
const cartes = {};
async function lireCarte(id) {
  if (!cartes[id]) cartes[id] = id === 'city' ? buildCity((await import('../assets/maps/bressuire.js')).default, mesureur()) : buildArena();
  return cartes[id];
}

function liberer(o) {
  if (o.geometry) o.geometry.dispose();
  for (const m of [o.material].flat()) if (m) { for (const t of [m.map, m.alphaMap]) if (t) t.dispose(); m.dispose(); }
  if (o.isLight || o.isInstancedMesh) o.dispose();
}

export function createMonde(view) {
  let id = null, map = null, ville = null, oter = null, file = Promise.resolve();
  const api = {
    get id() { return id; }, get map() { return map; }, get ville() { return ville; },
    liberer() { if (oter) oter(); id = map = ville = oter = null; },
    // Demandes traitées l'une après l'autre. En cas d'échec, plus aucune carte n'est chargée si l'ancienne était déjà partie.
    charger(voulu) {
      const travail = async () => {
        if (id === voulu) return false;
        const m = await lireCarte(voulu);          // un échec de lecture laisse la carte actuelle en place
        api.liberer();
        const { scene } = view, avant = new Set(scene.children);
        try {
          if (voulu === 'city') { const v = createCityMesh(scene, m, view); ville = v; oter = () => v.dispose(); }
          else {
            const g = buildArenaMesh(m), l = eclairerArene(scene, m, view.quality); scene.add(g);
            oter = () => { libererArene(g); l.dispose(); };
          }
        } catch (e) {                              // construction interrompue : rien ne doit rester dans la scène
          for (const o of scene.children.filter(c => !avant.has(c))) { scene.remove(o); o.traverse(liberer); }
          throw e;
        }
        id = voulu; map = m;
        return true;
      };
      const p = file.then(travail);
      file = p.catch(() => {});
      return p;
    },
  };
  return api;
}
