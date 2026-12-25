// Carte affichée : données de simulation et décor. Une seule à la fois ; en changer libère tout le décor de la précédente.
//   createMonde(view) → { charger(id, neuve, quartier) → Promise (vrai si la carte a changé), liberer(), id, map, ville }
//   ville : décor de la ville à mettre à jour à chaque image (cityMesh.js), null dans l'arène.
//   neuve : recharger même si c'est déjà la carte affichée (suburbs : une nouvelle carte à chaque partie).
// Les données de Bressuire (180 Ko, lues une fois, jamais modifiées par une partie) restent en mémoire ; le décor, non.
// Les cartes du mode roguelite (sim/suburbs.js, sim/stripmall.js) sont générées à chaque chargement, avec une nouvelle graine (?graine=n : imposée).
// quartier : rang dans la partie roguelite (avec ?graine=n, la graine n + quartier - 1). L'abri (sim/abri.js) est toujours le même.
import { buildArena } from './sim/arena.js';
import { buildScierie } from './sim/scierie.js';
import { buildShoothouse } from './sim/shoothouse.js';
import { buildGarage } from './sim/garage.js';
import { buildMotel } from './sim/motel.js';
import { buildTriage } from './sim/triage.js';
import { buildCity } from './sim/city.js';
import { buildSuburbs } from './sim/suburbs.js';
import { buildStripmall } from './sim/stripmall.js';
import { buildTripledeckers } from './sim/tripledeckers.js';
import { buildDowntown } from './sim/downtown.js';
import { buildPort } from './sim/port.js';
import { buildAbri } from './sim/abri.js';
import { semerChaos } from './sim/chaos.js';
import { semerElements } from './sim/elements.js';
import { buildArenaMesh, libererArene } from './render/arenaMesh.js';
import { createScierieMesh } from './render/scierieMesh.js';
import { createShoothouseMesh } from './render/shoothouseMesh.js';
import { DECORS_DUEL } from './render/duelDecors.js';
import { createCityMesh } from './render/cityMesh.js';
import { eclairerArene } from './render/lights.js';
import { CONSTRUIRE } from './sim/lieux.js';

// Largeur d'un nom de rue, pour la simulation qui n'a pas de DOM.
function mesureur() {
  const c = document.createElement('canvas').getContext('2d');
  return (texte, px) => { c.font = `700 ${px}px "Segoe UI",system-ui,sans-serif`; return c.measureText(texte).width; };
}
export const DUELS = { duel: buildScierie, stand: buildShoothouse, garage: buildGarage, motel: buildMotel, triage: buildTriage };   // les cartes du duel
const cartes = {};
function graineVoulue() {
  const g = parseInt(new URLSearchParams(location.search).get('graine'), 10);
  return Number.isFinite(g) ? g : Math.floor(Math.random() * 2 ** 31);
}
// Les cartes par lieux (sim/lieux.js) ; ?anciens=1 : les anciennes villes, gardées pour comparer.
const GENERATEURS = new URLSearchParams(location.search).get('anciens') ? { suburbs: buildSuburbs, stripmall: buildStripmall, tripledeckers: buildTripledeckers, downtown: buildDowntown, port: buildPort } : CONSTRUIRE;
async function lireCarte(id, quartier) {
  if (GENERATEURS[id]) { const g = graineVoulue() + quartier - 1; return semerElements(semerChaos(GENERATEURS[id](g, mesureur(), quartier), g, quartier), g, quartier); }
  if (id === 'abri') return buildAbri();
  if (!cartes[id]) cartes[id] = id === 'city' ? buildCity((await import('../assets/maps/bressuire.js')).default, mesureur()) : DUELS[id] ? DUELS[id]() : buildArena();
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
    charger(voulu, neuve = false, quartier = 1) {
      const travail = async () => {
        if (id === voulu && !neuve) return false;
        const m = await lireCarte(voulu, quartier);          // un échec de lecture laisse la carte actuelle en place
        api.liberer();
        const { scene } = view, avant = new Set(scene.children);
        try {
          if (m.mode === 'duel') { const v = voulu === 'stand' ? createShoothouseMesh(scene, m, view) : createScierieMesh(scene, m, view, DECORS_DUEL[voulu]); ville = v; oter = () => v.dispose(); }
          else if (voulu !== 'arena') { const v = createCityMesh(scene, m, view); ville = v; oter = () => v.dispose(); }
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
