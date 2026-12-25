// Duel : ce que les coups font au corps. Pur, hasard par state.rng.
//   Seule la chevrotine (chevrotine(arme)) arrache quelque chose, à un vivant comme à un mort ; les autres armes laissent le corps entier.
//   Une blessure, selon l'endroit touché (membre) : un bras perdu → plus d'arme à deux mains, il ressort le petit pistolet ; une jambe n'est jamais arrachée :
//   criblée (p.jambe : 'L' ou 'R'), il boite, ralenti, et ne glisse plus.
//   Un coup mortel sur BAROUD.part : le baroud d'honneur (p.agonie { t, par, arme, ang, dos }). Tombé sur le ventre ou sur le dos (dos), il se traîne à peine, sans rien pouvoir faire ; l'autre vient l'achever
//   (executions.js), ou un tir de plus, ou il se vide de son sang. Tout est rendu à son retour (entier).
//   allure(p) → part de sa vitesse ; deuxMains(id) ; cause(arme) → ce que ça fait à un corps (gibs.js)
import { entierDeNouveau, perdreBras } from './mortHeros.js';
import { WEAPONS } from './config.js';

export const BAROUD = { part: 1 / 6.5, duree: 8, vite: .16, portee: 64 };
export const BOITE = .62, BOITEMENT = 9;            // part de sa vitesse ; rad/s de son pas inégal
const DEUX_MAINS = new Set(['double', 'spas', 'verrou', 'sniper', 'katana']);
export const deuxMains = id => DEUX_MAINS.has(id);
export const CAUSES = { pistol: 'bullet', m1911: 'bullet', couteau: 'blade', lame: 'blade', katana: 'blade' };
export const chevrotine = arme => !!WEAPONS[arme] && WEAPONS[arme].pellets > 1;
export const cause = arme => (arme ? CAUSES[arme] || 'heavy' : 'explosion');
// Chances [de perdre le bras touché, d'avoir une jambe criblée], par coup de feu reçu (toute une cartouche compte pour un).
const PERTES = { pistol: [0, .05], m1911: [0, .06], double: [.45, .3], spas: [.4, .28], deagle: [0, .15], verrou: [0, .15], sniper: [0, .15] };
const COTE = .4;                                     // part du rayon : plus loin de l'axe du corps, c'est un bras

export function entier(p) { entierDeNouveau(p); p.agonie = null; p.jambe = null; p.allure = 1; p.voleeVue = 0; }
export function allure(p, t = 0) { return p.agonie ? BAROUD.vite : p.jambe ? BOITE * (1 - .28 * Math.sin(t * BOITEMENT)) : 1; }
export const manchot = p => p.armL === false || p.armR === false;

// (x, y) : où la balle est entrée ; volee : la cartouche. Renvoie 'arm', 'leg' ou null.
export function membre(state, p, arme, x, y, volee = 0) {
  const P = PERTES[arme]; if (!P || x === undefined || volee && p.voleeVue === volee) return null; p.voleeVue = volee;
  const lat = (-(x - p.x) * Math.sin(p.angle) + (y - p.y) * Math.cos(p.angle)) / p.r, cote = lat > 0 ? 'R' : 'L', h = state.rng();
  if (Math.abs(lat) > COTE && !manchot(p) && h < P[0]) { perdreBras(state, p, cote); return 'arm'; }
  if (h > 1 - P[1] && !p.jambe) { p.jambe = cote; p.glisse = null; return 'leg'; }
  return null;
}
export function tomberEnBaroud(state, p, par, arme, ang) {
  p.agonie = { t: BAROUD.duree, par: par ? par.n : 1 - p.n, arme, ang, dos: state.rng() < .5 }; p.crawl = true; p.hp = 1; p.piedT = -1; p.glisse = null; p.accroupi = false; p.stand = null;
  if (cause(arme) === 'heavy' && !p.jambe) p.jambe = state.rng() < .5 ? 'L' : 'R';
  p.angle = (ang ?? p.angle) + Math.PI;                // tombé face à celui qui l'a eu
  state.events.push({ type: 'baroud', x: p.x, y: p.y, n: p.n, ang });
}
// Celui qu'il peut achever : à terre, tout près.
export function aAchever(state, p) {
  const q = state.joueurs[1 - p.n]; return q.agonie && !q.aTerre && !q.enExec && !p.agonie && !p.exec && Math.hypot(q.x - p.x, q.y - p.y) < BAROUD.portee ? q : null;
}
export const armeCoup = p => (WEAPONS[p.weapon] ? p.weapon : 'pistol');
