// Sons du mode roguelite (suburbs) : quels fichiers, quel son pour quel événement, quels sons tenus. Aucun WebAudio ici :
// audio.js les charge à la première image d'une partie roguelite et les joue. Origine des fichiers : assets/CREDITS.md.
import { PAR_METRE } from './sim/furtif.js';

// Même forme que ENREGISTREMENTS (audio.js) : [fichiers, niveau, durée gardée (s)].
// Niveaux réglés en mesurant la sortie en jeu : les dangers (alerte, horde, nuit) couvrent toujours les bruits du héros.
export const SONS_SUBURBS = {
  intrigue: [['suburbs/intrigue.mp3'], .12, 1.5],
  nerveux: [['suburbs/nerveux.mp3'], .14, 4],
  depart: [['suburbs/depart.mp3'], .22, 6.5],   // les autres noms : sonsFx.js
};
// Sons tenus : joués en boucle tant que la situation dure. [fichier, niveau, longueur de la boucle (s), volume (1 par
// défaut ; pour un son à pics forts, que calerSon plafonne quel que soit son niveau)].
export const TENUS = {
  tiroir: ['suburbs/tiroir.mp3', .12, 5, .55], sac: ['suburbs/sac.mp3', .1, 4],   // bandage, alarme, fond de nuit : sonsFx.js
};
const PORTEE = { intrigue: 22, alerte: 45, alarme: 70, tir: 60, arme: 30 };   // m : au-delà, on n'entend plus
const ALARME_MIN = .12;                             // l'alarme reste audible de partout : elle attire les zombies
const PORTIERE_S = .7;                              // s : on ouvre la portière, puis on fouille

const distance = (p, o) => Math.hypot(o.x - p.x, o.y - p.y) / PAR_METRE;
export const attenuation = (d, portee) => Math.max(0, 1 - d / portee) ** 1.5;

// Sons brefs des événements de l'image : [[nom, volume 0…1]]. Plusieurs zombies alertés ensemble : un seul cri, le plus proche.
export function sonsBrefs(events, state) {
  const out = new Map(), p = state.player, ajouter = (nom, v = 1) => { if (v > .03 && v > (out.get(nom) || 0)) out.set(nom, v); };
  for (const e of events) switch (e.type) {
    case 'tirPillard': ajouter(e.weapon, attenuation(distance(p, e), PORTEE.tir) * .8); break;   // leurs armes : les sons du héros, selon la distance
    case 'alerte': case 'intrigue': if (e.humain) { if (e.type === 'alerte') ajouter('refermer', attenuation(distance(p, e), PORTEE.arme)); break; }   // un humain arme son fusil, il ne grogne pas
      ajouter(e.type, attenuation(distance(p, e), PORTEE[e.type])); break;
    case 'meute': ajouter('nerveux', .8); break;   // directeur.js : on les entend avant de les voir
    case 'nerveux': case 'horde': case 'nuit': case 'casse': case 'lampe': ajouter(e.type); break;
    case 'objectif': ajouter(state.map.id === 'suburbs' ? 'cles' : state.map.id === 'downtown' ? 'refermer' : state.map.id === 'port' ? 'depart' : 'portiere'); break;
    case 'prise': case 'pose': ajouter('refermer', .7); break;
    // port (sim/siege.js)
    case 'siege': ajouter('depart'); break;
    case 'assaut': ajouter('horde'); break;
    case 'barricadeCoup': ajouter('barricadeCoup', attenuation(distance(p, e), PORTEE.arme) * .7); break;
    case 'barricadeCasse': ajouter('barricadeCasse', Math.max(.3, attenuation(distance(p, e), PORTEE.arme))); break;
    // casse.js
    case 'bris': ajouter({ verre: 'vitre', pierre: 'pierre', metal: 'tole' }[e.matiere] || 'casse', Math.max(.15, attenuation(distance(p, e), PORTEE.arme)) * ({ carton: .35, feuille: .35, bois: .7 }[e.matiere] || 1)); break;
    // elements.js
    case 'choc': ajouter(e.ballon ? 'corps' : 'choc', attenuation(distance(p, e), PORTEE.arme) * (e.doux ? .35 : .9)); break;
    case 'fracas': ajouter('boom', Math.max(.25, attenuation(distance(p, e), PORTEE.tir)) * .8); ajouter('debris', attenuation(distance(p, e), PORTEE.tir)); break;
    case 'aboie': ajouter('aboie', attenuation(distance(p, e), PORTEE.arme)); break;
    case 'foudre': ajouter('foudre', 1); break;
    case 'boites': ajouter('tole', Math.max(.2, attenuation(distance(p, e), PORTEE.arme))); ajouter('douille', 1); break;
    case 'pigeons': ajouter('pigeons', attenuation(distance(p, e), PORTEE.arme)); break;
    case 'ding': ajouter('option'); break;
    case 'cogne': ajouter('barricadeCoup', attenuation(distance(p, e), PORTEE.intrigue) * .6); break;
    case 'fuite': ajouter('gaz', Math.max(.4, attenuation(distance(p, e), PORTEE.arme))); break;
    case 'porteCoup': ajouter('barricadeCoup', attenuation(distance(p, e), PORTEE.arme) * .6); break;
    case 'pousse': ajouter('pied', .5); break;
    case 'passage': ajouter('pasEscalier'); break;
    case 'reveil': ajouter(e.gisant ? 'alerte' : 'intrigue', attenuation(distance(p, e), PORTEE.intrigue)); break;
    case 'coupPied': ajouter('bat', .7); if (e.hits) ajouter(e.crosse ? 'crosse' : 'coupPied'); break;        // le même souffle qu'un coup dans le vide
    case 'jet': ajouter('lancerArme'); break;
    // chocs.js, progres.js, tombe.js
    case 'percute': ajouter(e.quoi === 'mur' ? 'choc' : 'corps', attenuation(distance(p, e), PORTEE.arme) * (.45 + .55 * e.force)); if (e.quoi === 'mur') ajouter('corps', .6); break;
    case 'niveau': ajouter('unlock', .9); break;
    case 'prime': ajouter('refermer', .8); break;
    case 'elanPlein': ajouter('option', 1); break;
    // glisse.js, nettoyage.js : des sons déjà là
    case 'glisse': ajouter('bat', 1); break;
    case 'faucher': ajouter('coupPied'); break;
    case 'concentration': if (e.debut) ajouter('ralenti', .8); break;
    case 'zone': ajouter(e.fin ? 'unlock' : 'option', 1); break;
    case 'tombePrise': ajouter('pickup'); break;
    case 'jetMur': ajouter('armeMetal', attenuation(distance(p, e), PORTEE.arme) * (e.weapon === 'couteau' ? .35 : .8)); break;
    case 'jetSol': ajouter('douille', attenuation(distance(p, e), PORTEE.arme)); break;
    case 'porteFerme': ajouter('porteClaque', attenuation(distance(p, e), PORTEE.arme) * .8); break;
    case 'sortie': ajouter('depart', .5); break;
    case 'courant': ajouter('depart', Math.max(.4, attenuation(distance(p, e), PORTEE.alarme))); break;   // un moteur qui part
    case 'jetTouche': ajouter('armePlantee', attenuation(distance(p, e), PORTEE.arme)); break;
    case 'victoire': ajouter('victoire'); break;
    case 'depart': ajouter('depart'); break;
    case 'essouffle': ajouter('souffle'); break;
    case 'achat': ajouter('pickup'); break;             // son déjà dans le jeu (audio.js)
    case 'boutique': ajouter('option'); break;
    case 'fouille': if (e.sorte === 'porte') ajouter('porteOuvre'); else if (e.sorte === 'cadavre' || e.sorte === 'voisin' || e.sorte === 'pillard') ajouter('sacOuvre'); else if (e.sorte === 'maison') ajouter('tiroirOuvre'); else if (e.sorte === 'voiture' || e.sorte === 'police' || e.sorte === 'pickup') ajouter('portiere'); break;
    case 'cadenas': ajouter('cadenas'); break;
    case 'casier': break;
    case 'soin': if (e.k === 'nourriture') ajouter('manger'); break;
  }
  return [...out];
}

// Sons tenus à cette image : [[nom, volume 0…1]].
export function sonsTenus(state) {
  const r = state.rogue, p = state.player, out = [];
  if (!r || state.over) return out;
  if (r.fouille) {
    const { c, t } = r.fouille;
    if (c.sorte === 'cadavre' || c.sorte === 'voisin' || c.sorte === 'pillard') out.push(['sac', 1]);
    else if (c.sorte === 'chien') out.push(['bandage', 1]);
    else if (!['ferry', 'propane', 'barriere'].includes(c.sorte) && c.sorte !== 'pickup' && c.sorte !== 'feu' && c.sorte !== 'porte' && c.sorte !== 'echelle' && c.sorte !== 'escalier' && c.sorte !== 'glaciere' && (c.sorte !== 'voiture' && c.sorte !== 'police' || t > PORTIERE_S)) out.push(['tiroir', 1]);
  }
  if (p.soin && p.soin.k !== 'nourriture') out.push(['bandage', 1]);
  const sonnent = r.alarmes.filter(a => !a.moteur);    // plusieurs alarmes : une seule boucle, la plus proche
  if (sonnent.length) out.push(['alarme', Math.max(ALARME_MIN, ...sonnent.map(a => attenuation(distance(p, a), PORTEE.alarme)))]);
  if ((r.nuit || r.abri) && !r.zone) out.push(['grillons', 1]);
  return out;
}

// Boucle sans couture : les `longueur` premières secondes (après le silence de tête), dont le début se fond avec la suite.
export function boucler(ctx, tampon, debut, longueur, fondu = .4) {
  const sr = tampon.sampleRate, k0 = Math.floor(debut * sr), d = tampon.getChannelData(0), reste = d.length - k0;
  const F = Math.min(Math.floor(fondu * sr), Math.floor(reste / 3)), L = Math.min(Math.floor(longueur * sr), reste - F);
  const b = ctx.createBuffer(1, L, sr), o = b.getChannelData(0);
  for (let i = 0; i < L; i++) o[i] = d[k0 + i];
  for (let i = 0; i < F; i++) { const w = i / F; o[i] = d[k0 + i] * Math.sqrt(w) + d[k0 + L + i] * Math.sqrt(1 - w); }
  return b;
}
