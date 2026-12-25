// Constantes de jeu : cases, armes, ennemis.
export const TILE = 40;
// Vitesse de tout le jeu, dans tous les modes : déplacements, zombies, coups, horloge. Les armes à feu n'en dépendent pas : cadence, recharge et balles gardent la leur.
export const TEMPO = .8;

// Armes, dans l'ordre des touches 1 à 7 et du score qui les débloque (`unlock`, 0 : dès le départ).
//   rate  s entre deux coups ; dmg  dégâts par balle, plomb ou coup ; kb  recul (game.js : knockbackSpeed) ;
//   start, pickup, max  munitions au déblocage, par caisse, au plus (Infinity : arme sans munitions) ;
//   short  nom dans la barre d'armes ; heavy  gros plombs, qui arrachent.
// Armes à feu : spread  demi-ouverture du tir (rad, avant state.player.dispersion) ; speed  unités/s ; pellets  plombs par tir ;
//   dual  deux canons tour à tour ; mag, reload  cartouches du chargeur et durée de sa recharge (s) ; parCartouche : reload est
//   la durée d'UNE cartouche, glissée une à une (un tir interrompt) ; casse : canons basculés, étuis éjectés à la recharge.
// semi : pistolets, un coup par pression, aussi vite qu'on appuie (rate : l'écart le plus court) ; gâchette tenue, rien de plus (game.js).
// type 'melee' : reach  portée depuis le centre du héros ; arc  ouverture totale du coup, en degrés ; cut  coupe les membres.
export const WEAPON_LIST = [
  { id:'bat',         name:'Batte barbelée',       short:'BATTE',       unlock:0,     type:'melee', rate:.5, dmg:45, reach:58, arc:100, kb:3.4, start:Infinity },
  { id:'pistol',      name:'Pistolet',             short:'PISTOLET',    unlock:0,     rate:.07, semi:true, dmg:24, spread:.03, speed:4200, pellets:1, kb:1, mag:9, reload:1.1, start:Infinity },
  { id:'dual',        name:'Pistolets akimbo',     short:'AKIMBO',      unlock:2000,  rate:.05, semi:true, dmg:22, spread:.05, speed:4200, pellets:1, kb:.9, dual:true, mag:18, reload:1.3, start:240, pickup:180, max:720 },
  { id:'double',      name:'Fusil à double canon', short:'DOUBLE',      unlock:8000,  rate:.18, dmg:40, spread:.26, speed:3600, pellets:10, kb:3, heavy:true, recul:150, mag:2, reload:1.1, casse:true, start:40, pickup:24, max:120 },
  { id:'katana',      name:'Katana',               short:'KATANA',      unlock:18000, type:'melee', rate:.4, dmg:90, reach:66, arc:130, kb:.5, cut:true, start:Infinity },
  { id:'shotgun',     name:'Pompe semi-auto',      short:'POMPE',       unlock:40000, rate:.35, dmg:36, spread:.2,  speed:3800, pellets:8, kb:2.6, heavy:true, recul:95, mag:10, reload:.3, parCartouche:true, start:60, pickup:40, max:160 },
  { id:'autoshotgun', name:'Pompe automatique',    short:'POMPE AUTO',  unlock:80000, rate:.2,  dmg:35, spread:.22, speed:3800, pellets:9, kb:2.2, heavy:true, recul:60, mag:10, reload:.2, parCartouche:true, start:80, pickup:10, max:200 },
  // armes de départ tirées au sort (weapons.js : ARMES_DEPART), jamais gagnées au score
  { id:'pied',        name:'Pied de biche',        short:'PIED DE BICHE', unlock:Infinity, type:'melee', rate:.45, dmg:50, reach:56, arc:95,  kb:3,   start:Infinity },
  { id:'hache',       name:'Hache de pompier',     short:'HACHE',       unlock:Infinity, type:'melee', rate:.62, dmg:85, reach:60, arc:110, kb:2,   cut:true, start:Infinity },
  { id:'barre',       name:'Barre de fer',         short:'BARRE',       unlock:Infinity, type:'melee', rate:.55, dmg:60, reach:64, arc:100, kb:3.8, start:Infinity },
  // mode roguelite : l'arme de secours, silencieuse, qui ne s'use pas ; jamais gagnée dans les autres modes
  { id:'couteau',     name:'Couteau',              short:'COUTEAU',     unlock:Infinity, type:'melee', rate:.32, dmg:24, reach:44, arc:70,  kb:.6,  cut:true, start:Infinity },
];
// Mode duel (duel.js) : les armes du mur qui n'existent pas ailleurs, hors de WEAPON_LIST (ni touches, ni score, ni butin). Les dégâts d'un duel
// sont dans duel.js (DEGATS). portee : unités parcourues par la balle (860 sinon) ; son : le son d'une autre arme ; pompe : on manœuvre après chaque tir.
export const ARMES_DUEL = [
  { id:'m1911',  name:'M1911',            short:'M1911',  unlock:Infinity, rate:.07, semi:true, dmg:50,  spread:.02,  speed:4400, pellets:1, kb:1,   mag:8, reload:1.2, son:'pistol', start:Infinity },
  { id:'deagle', name:'Deagle',           short:'DEAGLE', unlock:Infinity, rate:.12, semi:true, dmg:100, spread:.035, speed:5000, pellets:1, kb:2,   heavy:true, recul:60, mag:7, reload:1.5, son:'double', start:Infinity },
  { id:'spas',   name:'SPAS-12',          short:'SPAS-12', unlock:Infinity, rate:.6, dmg:22,  spread:.17,  speed:3800, pellets:8, kb:2.6, heavy:true, recul:95, mag:6, reload:.42, parCartouche:true, son:'shotgun', start:Infinity },
  { id:'verrou', name:'Fusil à verrou',   short:'VERROU', unlock:Infinity, rate:.95, dmg:100, spread:.008, speed:6500, pellets:1, kb:2,   heavy:true, recul:50, mag:5, reload:2, portee:1300, son:'shotgun', start:Infinity },
  { id:'sniper', name:'Sniper à lunette', short:'SNIPER', unlock:Infinity, rate:1.3, dmg:200, spread:0, speed:8000, pellets:1, kb:3,   heavy:true, recul:80, mag:4, reload:2.4, portee:1700, lunette:true, son:'double', start:Infinity },
];
export const WEAPONS = Object.fromEntries([...WEAPON_LIST, ...ARMES_DUEL].map(w => [w.id, w]));

// Couleurs/tenues : côté rendu. `scale` = échelle du modèle 3D. `arms` : false = ne perd jamais ses bras (cracheur).
export const ETYPES = {
  zombie:  { r:13, speed:68,  hp:70,   dmg:10, score:120,  arms:true,  scale:1 },
  runner:  { r:11, speed:128, hp:45,   dmg:7,  score:170,  arms:true,  scale:0.85 },
  brute:   { r:20, speed:52,  hp:1960, dmg:24, score:1000, arms:true,  scale:1.5 },
  spitter: { r:14, speed:62,  hp:95,   dmg:8,  score:330,  arms:false, scale:1.08 },
  hero:    { r:14, speed:0,   hp:100,  dmg:0,  score:0,    arms:true,  scale:1 },      // le corps et les morceaux d'un héros mort (mortHeros.js)
  pillard: { r:13, speed:118, hp:62,   dmg:8,  score:200,  arms:false, scale:1 },   // humain armé du mode roguelite (pillards.js) ; il ne perd pas ses membres
};

// brute : 0, rien ne la fait reculer (ni balles, ni coups, ni explosions).
export const KB_MASS = { zombie: 1, runner: 1.3, brute: 0, spitter: .9, pillard: .9 };
