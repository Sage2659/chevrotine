// Descripteurs de packs de modèles + chargement (indépendant du jeu).
//
// Résumé de l'inspection (3d/assets/packs/INSPECTION.md), pack RÉALISTE (Quaternius, CC0) :
//  - Corps : Superhero_Male_FullBody.gltf — 3 maillages (corps, yeux, cheveux), 14 318 triangles,
//    ≈ 1,82 m, pose en T, 3 matériaux texturés (MI_Superhero_Male, MI_Eyes, MI_Hair_1),
//    0 clip, 65 os (racine `root`). Aucun matériau séparé veste/pantalon : la recoloration
//    par vêtements se fait par zones d'os en couleurs de sommets (outfits.js, `recolor.zones`).
//  - Animations : UAL1_Standard.glb et UAL2_Standard.glb (43 clips chacun), mêmes 65 noms d'os
//    que le corps → aucun retargeting ; les clips se jouent sur la scène clonée du corps.
//    Le jeu charge UAL1_jeu.glb et UAL2_jeu.glb : les seuls clips utilisés (outils/alleger_animations.ps1), 2 Mo au lieu de 16.
//    UAL1 : Idle_Loop, Walk_Loop, Jog_Fwd_Loop, Sprint_Loop, Pistol_Shoot, Punch_Cross, Hit_Chest, Death01…
//    UAL2 : Zombie_Idle_Loop, Zombie_Walk_Fwd_Loop, Zombie_Scratch, Hit_Knockback, Melee_Hook…
//  - Pas de clip de tir au fusil : Pistol_Shoot sert aussi pour le fusil à pompe.
//  - Pack Quaternius « Zombie Apocalypse Kit » : pas encore téléchargé (voir PACKS plus bas).
//
// Échelle : 1 unité Three.js = 1 px de simulation. Le corps mesure ≈ 1,82 m ; `scale` 36 donne
// un héros d'environ 65 unités de haut (≈ 1,6 tuile). `ETYPES[type].scale` (config.js) se
// multiplie à ce `scale` de base côté vue.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const CLIP_KEYS = ['idle', 'walk', 'run', 'shoot', 'attack', 'hit', 'death'];
export const ROLE_KEYS = ['hero', 'zombie', 'runner', 'brute', 'spitter', 'pillard'];
const CLIP_RAMPE = 'crawl';   // clé facultative : zombie au sol (sans elle, la marche est basculée, voir actors.js)

const R = '../../assets/packs/realiste/';
const BODY = R + 'Superhero_Male_FullBody.gltf';
const UAL1 = R + 'UAL1_jeu.glb';
const UAL2 = R + 'UAL2_jeu.glb';
const BASE_SCALE = 36; // héros ≈ 65 unités

const zombieClips = {
  idle: 'Zombie_Idle_Loop', walk: 'Zombie_Walk_Fwd_Loop', run: 'Zombie_Walk_Fwd_Loop',
  shoot: 'Zombie_Scratch', attack: 'Zombie_Scratch', hit: 'Hit_Knockback', death: 'Death01',
  crawl: 'Swim_Fwd_Loop',   // corps à plat, bras qui tirent vers l'arrière
};
// Yeux du rendu voxel : clairs pour les ennemis (lisibles de loin), sombres pour le héros.
const YEUX_ENNEMI = '#d8d23a';

// Recoloration par zones du corps (voir outfits.js) : zone → clé de couleur de la tenue ou hex.
const CHAUSSURES = '#2b2926';
const zonesHaut = (haut, bas, peau = 'peau') => ({
  tete: peau, torse: haut, bras: haut, avantbras: haut, mains: peau,
  bassin: bas, cuisses: bas, mollets: bas, pieds: CHAUSSURES,
});
const CORPS = 'MI_Superhero_Male';
// Pillards : foulard sur le bas du visage, puis coiffe (haut du crâne et arrière de la tête).
const FOULARD = [{ type: 'devant', zones: ['tete'], largeur: 1.2, plafond: .52, couleur: 'foulard' }, { type: 'calotte', zones: ['tete'], couleur: 'coiffe', haut: .34, front: .2, nuque: .62 }];

// Une tenue de plus : zones (par défaut veste et pantalon), motifs, accessoires (outfits.js), lieux où on la croise surtout (cartes ; rien : partout).
const tenue = (outfit, { zones, motifs = [], extras = [], lieux, ...reste } = {}) => ({ outfit, extras, lieux, recolor: { corps: CORPS, zones: { ...zonesHaut('veste', 'pantalon'), ...zones }, motifs }, ...reste });
const CHEVEUX = { type: 'calotte', zones: ['tete'], couleur: 'cheveux', haut: .3, front: .14, nuque: .62 };
const NUS = { avantbras: 'peau' }, JAMBES = { cuisses: 'peau', mollets: 'peau' }, SHORT = { mollets: 'peau' };
const devant = (couleur, largeur, zones = ['torse'], plus = {}) => ({ type: 'devant', zones, largeur, couleur, ...plus });
const tranche = (couleur, de, a, zones = ['torse']) => ({ type: 'tranche', zones, de, a, couleur });
const JUPE = tranche('jupe', .4, 1, ['cuisses']);
const CEINTURE = tranche('ceinture', .74, 1, ['bassin']);
const sang = (part, ...zones) => ({ type: 'taches', zones: zones.length ? zones : ['torse', 'bras'], couleur: '#5a1616', part });

// Pack choisi quand rien n'est enregistré (et pour la mesure) : indépendant de l'ordre des clés.
export const PACK_DEFAUT = 'realiste';

export const PACKS = {
  realiste: {
    label: 'Réaliste',
    roles: {
      hero: {
        url: BODY, animUrls: [UAL1], scale: BASE_SCALE, outfit: 'heroCivil', yeux: '#1b1512',
        // veste ouverte sur le sweat, capuche baissée, cheveux teintés
        recolor: { corps: CORPS, zones: zonesHaut('veste', 'jean'),
                   motifs: [{ type: 'devant', zones: ['torse'], largeur: 0.34, couleur: 'sweat' },
                            { type: 'calotte', zones: ['tete'], couleur: 'cheveux', haut: 0.3, front: 0.14, nuque: 0.62 }],
                   MI_Hair_1: 'cheveux' },
        extras: ['capuche'],
        clips: { idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', shoot: 'Pistol_Shoot',
                 attack: 'Punch_Cross', hit: 'Hit_Chest', death: 'Death01' },
      },
      zombie: {
        url: BODY, animUrls: [UAL2, UAL1], scale: BASE_SCALE, outfit: 'rodeur', yeux: YEUX_ENNEMI,
        recolor: { corps: CORPS, zones: zonesHaut('veste', 'pantalon') }, extras: ['mariniere'],
        clips: { ...zombieClips },
        // autres tenues (varianteDe) : ce qui n'est pas redonné reste celui du rôle
        variantes: [
          { outfit: 'rodeurBleu', extras: [] },                                   // bleu de travail
          { outfit: 'rodeurCostume', extras: [],                                  // costume, chemise et cravate
            recolor: { corps: CORPS, zones: zonesHaut('veste', 'pantalon'),
                       motifs: [{ type: 'devant', zones: ['torse'], largeur: 0.3, couleur: 'chemise' },
                                { type: 'devant', zones: ['torse'], largeur: 0.07, couleur: 'cravate' }] } },
          { outfit: 'rodeurPull', extras: [] },                                   // pull rouge et jean
          { outfit: 'rodeurChasse' },                                             // marinière verte et kaki
          { outfit: 'rodeurPyjama', extras: ['mariniere'],                        // pyjama rayé, pieds nus
            recolor: { corps: CORPS, zones: { ...zonesHaut('veste', 'pantalon'), pieds: 'peau' } } },
          tenue('zPolice', { zones: { avantbras: 'peau' }, motifs: [devant('cravate', .08), CEINTURE, sang(.08)], extras: ['casquette'], lieux: ['suburbs', 'stripmall', 'tripledeckers', 'downtown'] }),
          tenue('zInfirmiere', { zones: { ...NUS, pieds: 'blanc' }, motifs: [CHEVEUX, sang(.14)], extras: ['cheveuxLongs'], lieux: ['downtown'] }),
          tenue('zPatient', { zones: { ...NUS, ...JAMBES, pieds: 'peau' }, motifs: [{ ...CHEVEUX, couleur: 'bandage' }, JUPE, sang(.12, 'torse', 'tete')], extras: ['jupe'], lieux: ['downtown'] }),
          tenue('zFacteur', { zones: { ...NUS, ...SHORT }, motifs: [CEINTURE, sang(.08)], extras: ['casquette', 'sacoche'], lieux: ['suburbs', 'tripledeckers'] }),
          tenue('zChantier', { zones: { bras: 'chemise', avantbras: 'chemise' }, motifs: [tranche('bande', .3, .42), tranche('bande', .66, .78), sang(.06)], extras: ['casqueDur'], lieux: ['stripmall', 'downtown', 'port'] }),
          tenue('zPompier', { motifs: [tranche('bande', .12, .26), tranche('bande', .6, .74), tranche('bande', .3, .5, ['mollets'])], extras: ['casquePompier'], lieux: ['suburbs', 'tripledeckers', 'downtown'] }),
          tenue('zMotard', { motifs: [devant('maillot', .3), { ...CHEVEUX, couleur: 'bandana' }], extras: ['barbe'], lieux: ['stripmall', 'port'] }),
          tenue('zSoldat', { motifs: [{ type: 'taches', zones: ['torse', 'bras', 'avantbras', 'bassin', 'cuisses', 'mollets'], couleur: 'camo', part: .34, grain: .1 }], extras: ['gilet', 'casqueDur'], lieux: ['downtown', 'port'] }),
          tenue('zDocker', { zones: { bassin: 'veste', cuisses: 'veste', mollets: 'veste' }, motifs: [tranche('bande', .44, .58), tranche('bande', .5, .7, ['mollets']), sang(.06)], extras: ['casqueDur'], lieux: ['port'] }),
          tenue('zMamie', { zones: { ...JAMBES }, motifs: [CHEVEUX, devant('chemisier', .24), JUPE], extras: ['jupe', 'chignon'], lieux: ['suburbs', 'tripledeckers'] }),
          tenue('zMarin', { motifs: [tranche('bottes', 0, .8, ['mollets']), sang(.06)], extras: ['chapeau', 'barbe'], lieux: ['port'] }),
          tenue('zEtudiant', { zones: { bras: 'manche', avantbras: 'manche' }, motifs: [CHEVEUX, devant('maillot', .16), sang(.06)], extras: ['sac'], lieux: ['suburbs', 'stripmall', 'tripledeckers', 'downtown'] }),
        ],
      },
      runner: {
        url: BODY, animUrls: [UAL2, UAL1], scale: BASE_SCALE, outfit: 'coureur', yeux: YEUX_ENNEMI,
        recolor: { corps: CORPS, zones: { ...zonesHaut('survetement', 'short'), mollets: 'peau' } },
        extras: ['bandes'],
        clips: { ...zombieClips, run: 'Sprint_Loop' },
        variantes: [{ outfit: 'coureurBleu' }, { outfit: 'coureurVert' },
          tenue('cFootball', { zones: { avantbras: 'peau' }, motifs: [devant('numero', .3, ['torse'], { plancher: .35, plafond: .75 }), sang(.06)], extras: ['casqueFoot', 'epaulieres'], lieux: ['suburbs'] }),
          tenue('cJoggeuse', { zones: { bras: 'peau', avantbras: 'peau', pieds: 'veste' }, motifs: [CHEVEUX, tranche('peau', 0, .3), sang(.06)], extras: ['queue'], lieux: ['suburbs', 'tripledeckers'] }),
          tenue('cLivreur', { motifs: [tranche('bande', .5, .62)], extras: ['casqueVelo', 'sacIso'], lieux: ['stripmall', 'downtown'] }),
          tenue('cBasket', { zones: { bras: 'peau', avantbras: 'peau', ...SHORT, pieds: 'numero' }, motifs: [CHEVEUX, devant('numero', .3, ['torse'], { plancher: .35, plafond: .75 })], lieux: ['tripledeckers', 'downtown'] }),
          tenue('cSecouriste', { motifs: [tranche('bande', .3, .42), tranche('bande', .3, .5, ['mollets']), CHEVEUX, sang(.12)], extras: ['sac'], lieux: ['downtown'] }),
          tenue('cCagoule', { zones: { tete: 'cagoule', mains: 'cagoule' }, motifs: [devant('peau', .8, ['tete'], { plancher: .5, plafond: .74 })], extras: ['sac'], lieux: ['stripmall', 'port'] }),
        ],
      },
      brute: {
        url: BODY, animUrls: [UAL2, UAL1], scale: BASE_SCALE, outfit: 'brute', yeux: YEUX_ENNEMI,
        // bras nus, torse orange sous le gilet (évite la peau qui transperce), poitrine nue devant
        recolor: { corps: CORPS, zones: { ...zonesHaut('peau', 'pantalon'), torse: 'gilet' },
                   motifs: [{ type: 'devant', zones: ['torse'], largeur: 0.32, couleur: 'peau' }] },
        extras: ['gilet'],
        clips: { ...zombieClips, attack: 'Melee_Hook' },
        variantes: [{ outfit: 'bruteJaune' }, { outfit: 'bruteCuir' },
          tenue('gBucheron', { motifs: [{ type: 'rayures', zones: ['torse', 'bras'], couleurs: ['veste', 'carreau'], pas: .2 }], extras: ['barbe', 'casquette'], lieux: ['suburbs', 'port'] }),
          tenue('gVideur', { motifs: [devant('chemise', .22), devant('cravate', .06), sang(.06)], lieux: ['downtown', 'stripmall'] }),
          tenue('gFootball', { zones: { avantbras: 'peau' }, motifs: [devant('numero', .34, ['torse'], { plancher: .35, plafond: .75 }), sang(.08)], extras: ['casqueFoot', 'epaulieres'], lieux: ['suburbs', 'tripledeckers'] }),
          tenue('gGrutier', { zones: { bras: 'peau', avantbras: 'peau' }, motifs: [tranche('bande', .4, .55)], extras: ['casqueDur', 'barbe'], lieux: ['port'] }),
        ],
      },
      spitter: {
        url: BODY, animUrls: [UAL2, UAL1], scale: BASE_SCALE, outfit: 'cracheur', yeux: '#e9ff9a',
        // ventre gonflé dans le modèle lui-même (outfits.js) : agrandir l'os spine_01 agrandirait aussi bras et tête
        ventre: { largeur: 2, avant: .3 },
        // dos moins voûté que les autres zombies : sinon la poitrine et la tête cachent le ventre vu d'en haut
        redresse: { spine_01: .3, spine_02: .15 },
        // manches courtes, pieds nus, tablier de la poitrine à mi-cuisse
        recolor: { corps: CORPS, zones: { ...zonesHaut('haut', 'pantalon'), avantbras: 'peau', pieds: 'peau' },
                   motifs: [{ type: 'devant', zones: ['torse'], largeur: 0.8, plafond: 0.72, couleur: 'tablier' },
                            { type: 'devant', zones: ['bassin'], largeur: 0.85, couleur: 'tablier' },
                            { type: 'devant', zones: ['cuisses'], largeur: 0.8, plancher: 0.45, couleur: 'tablier' }] },
        extras: ['pustules'],
        clips: { ...zombieClips },
        variantes: [{ outfit: 'cracheurBoucher' }, { outfit: 'cracheurBlouse' },
          tenue('sChimique', { zones: { tete: 'veste', mains: 'gant', pieds: 'gant' }, motifs: [devant('visiere', .8, ['tete'], { plancher: .3, plafond: .8 }), { type: 'taches', zones: ['torse', 'bassin'], couleur: 'acide', part: .12 }], extras: ['pustules'] }),
        ],
      },
      // humain armé des triple-deckers (sim/pillards.js) : gilet pare-balles, foulard rouge sur le nez, casque, bonnet ou casquette
      pillard: {
        url: BODY, animUrls: [UAL1], scale: BASE_SCALE, outfit: 'pillard', yeux: '#1b1512',
        recolor: { corps: CORPS, zones: zonesHaut('veste', 'pantalon'), motifs: FOULARD },
        extras: ['gilet'],
        clips: { idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', shoot: 'Pistol_Shoot', attack: 'Punch_Cross', hit: 'Hit_Chest', death: 'Death01' },
        variantes: [{ outfit: 'pillardCuir' }, { outfit: 'pillardTreillis' }, { outfit: 'pillardJean', extras: [] }],
      },
    },
  },
  // Un autre pack peut être ajouté ici sans changer PACK_DEFAUT. Avec des matériaux séparés, son
  // `recolor` est { nomDuMatériau: cléDeCouleur } ; `extraBones` renomme les os d'accroche des
  // extras 'gilet' / 'capuche' (voir outfits.js).
};

// Tables de couleurs (tenues A) : clé de couleur → hex.
export const OUTFITS = {
  heroCivil: { veste: '#4f5a35', sweat: '#c45a24', jean: '#3c5a85', peau: '#f1c27d', cheveux: '#3b2412' },
  // les civils morts (civils.js) : la même tenue, d'autres couleurs
  civilBleu: { veste: '#35506b', sweat: '#c7c2b4', jean: '#3a3a3f', peau: '#f1c27d', cheveux: '#3b2412' },
  civilRouge: { veste: '#7d332d', sweat: '#d8d0bf', jean: '#2f3c55', peau: '#f1c27d', cheveux: '#3b2412' },
  civilBeige: { veste: '#a08a64', sweat: '#4f6b7a', jean: '#5b4b3a', peau: '#f1c27d', cheveux: '#3b2412' },
  civilGris: { veste: '#6a6d72', sweat: '#8a4038', jean: '#3c5a85', peau: '#f1c27d', cheveux: '#3b2412' },
  civilViolet: { veste: '#5f4a70', sweat: '#b0a183', jean: '#26303f', peau: '#f1c27d', cheveux: '#3b2412' },
  civilMoutarde: { veste: '#a8763a', sweat: '#e0d8c4', jean: '#4a5560', peau: '#f1c27d', cheveux: '#3b2412' },
  civilNoir: { veste: '#2b2d31', sweat: '#5f6b45', jean: '#4a5548', peau: '#f1c27d', cheveux: '#3b2412' },
  civilRobe: { veste: '#6b4b8a', sweat: '#e6e2d6', jean: '#cfc6b2', peau: '#f1c27d', cheveux: '#9d9d9d' },
  rodeur: { veste: '#3e5f8a', mariniere: '#e6e2d6', rayure: '#25324f', pantalon: '#4a3f30', peau: '#8fa07a' },
  coureur: { survetement: '#b8322a', bande: '#f0ece4', short: '#2a2d33', peau: '#97a283' },
  brute: { peau: '#a08a80', gilet: '#f07a1a', bande: '#d7dadc', pantalon: '#5a4a33' },
  cracheur: { peau: '#a3ab86', haut: '#a7b08c', pantalon: '#3d4f6b', tablier: '#d6cfb4', acide: '#9be04a' },
  // variantes des ennemis (mêmes clés que la tenue du rôle, plus celles de leurs motifs)
  rodeurBleu: { veste: '#2f4f7f', pantalon: '#2b4470', peau: '#7f9475' },
  rodeurCostume: { veste: '#3a3d44', pantalon: '#33363c', chemise: '#d9d6cc', cravate: '#7a1f2b', peau: '#9aa58c' },
  rodeurPull: { veste: '#8e2b2b', pantalon: '#3a5576', peau: '#86977a' },
  rodeurChasse: { veste: '#5b5a3a', mariniere: '#4b7a3f', rayure: '#1f2b1d', pantalon: '#7b6c4c', peau: '#8a9b78' },
  rodeurPyjama: { veste: '#9fb3c9', mariniere: '#c9d6e3', rayure: '#4e6787', pantalon: '#9fb3c9', peau: '#a2ad92' },
  coureurBleu: { survetement: '#2d5aa8', bande: '#f0ece4', short: '#1d1f24', peau: '#93a081' },
  coureurVert: { survetement: '#2f7a4a', bande: '#e8d34a', short: '#55585e', peau: '#9aa489' },
  bruteJaune: { peau: '#8d9a85', gilet: '#e3d23a', bande: '#cfd4d6', pantalon: '#2c3a55' },
  bruteCuir: { peau: '#b09a8c', gilet: '#2b2522', bande: '#8a8f94', pantalon: '#3a3a3e' },
  cracheurBoucher: { peau: '#a9b08f', haut: '#cfd2c4', pantalon: '#2e2f33', tablier: '#9e3b34', acide: '#9be04a' },
  cracheurBlouse: { peau: '#9fa985', haut: '#4f8f8a', pantalon: '#4a7f7a', tablier: '#8a8f86', acide: '#9be04a' },
  zPolice: { veste: '#2b3a5c', pantalon: '#1f2738', cravate: '#10151f', ceinture: '#14110e', casquette: '#1f2a45', peau: '#8c9c80' },
  zInfirmiere: { veste: '#55b3a8', pantalon: '#4aa297', blanc: '#e4e2da', cheveux: '#c79a4a', peau: '#a3b095' },
  zPatient: { veste: '#b9d2dc', pantalon: '#b9d2dc', jupe: '#b9d2dc', bandage: '#e6e0cf', peau: '#9aa899' },
  zFacteur: { veste: '#8db4d6', pantalon: '#2f4266', ceinture: '#1d1a17', casquette: '#2f4266', sac: '#7d5a36', peau: '#7f7a5c' },
  zChantier: { veste: '#d9dc2e', chemise: '#5a6f88', bande: '#dfe3e6', pantalon: '#3d5679', casque: '#f2a81d', peau: '#94a07f' },
  zPompier: { veste: '#3d382b', pantalon: '#3d382b', bande: '#e2dc3c', casque: '#a8231b', ecusson: '#e8c14a', peau: '#8f9f7e' },
  zMotard: { veste: '#211e1e', pantalon: '#35455f', maillot: '#8e8c85', bandana: '#96211f', barbe: '#4b3728', peau: '#97a07d' },
  zSoldat: { veste: '#686f4c', camo: '#434a32', pantalon: '#686f4c', gilet: '#4a5038', bande: '#5d6446', casque: '#4d5439', peau: '#8a9779' },
  zDocker: { veste: '#d8692b', pantalon: '#d8692b', bande: '#e6e2c8', casque: '#e9e8e2', peau: '#7a7558' },
  zMamie: { veste: '#8f6fa2', chemisier: '#ece4d2', pantalon: '#5f5270', jupe: '#5f5270', cheveux: '#dcd9d2', peau: '#a9b09b' },
  zMarin: { veste: '#e0b62a', pantalon: '#3a4656', bottes: '#20262c', chapeau: '#e0b62a', barbe: '#c9c4b8', peau: '#93a084' },
  zEtudiant: { veste: '#812232', manche: '#ddd6c3', maillot: '#cfcfca', pantalon: '#46608a', sac: '#34546f', cheveux: '#231a15', peau: '#78745a' },
  cFootball: { veste: '#2456b0', numero: '#f0ece2', pantalon: '#dcd8cd', casque: '#e4b52c', grille: '#8d9196', epaule: '#2456b0', peau: '#8f9d7d' },
  cJoggeuse: { veste: '#e6579c', pantalon: '#24262d', cheveux: '#d9b25a', peau: '#a2ae91' },
  cLivreur: { veste: '#2f3338', bande: '#e9e6de', pantalon: '#24272b', casque: '#e9e6de', sac: '#1fae8a', peau: '#8d9b7c' },
  cBasket: { veste: '#e0c23a', numero: '#f3f0e8', pantalon: '#e0c23a', cheveux: '#17130f', peau: '#6f6c52' },
  cSecouriste: { veste: '#cc3a2f', bande: '#eef0ee', pantalon: '#27324a', cheveux: '#4a3322', sac: '#d6402f', peau: '#99a686' },
  cCagoule: { veste: '#34363b', cagoule: '#1b1c1f', pantalon: '#4a4f3e', sac: '#6a5b3c', peau: '#93a07f' },
  gBucheron: { veste: '#a52a24', carreau: '#2a1b1a', pantalon: '#3e5270', barbe: '#5c3a22', casquette: '#5a4a33', peau: '#a08e7c' },
  gVideur: { veste: '#1f2024', pantalon: '#1f2024', chemise: '#e2dfd6', cravate: '#15161a', peau: '#7c6e5a' },
  gFootball: { veste: '#8a1f2a', numero: '#f0ece2', pantalon: '#d9d4c6', casque: '#8a1f2a', grille: '#b9bcc0', epaule: '#8a1f2a', peau: '#98927c' },
  gGrutier: { veste: '#ec7a1c', bande: '#e3e5df', pantalon: '#33425c', casque: '#efede6', barbe: '#8a4a26', peau: '#a38f7f' },
  sChimique: { veste: '#e5cf2c', pantalon: '#e5cf2c', gant: '#2b2e31', visiere: '#33413a', acide: '#9be04a', peau: '#a3ab86' },
  pillard: { veste: '#6b6148', gilet: '#33373a', bande: '#4a4f52', pantalon: '#3d4250', peau: '#d8a47c', foulard: '#b3261e', coiffe: '#4d5a3a' },
  pillardCuir: { veste: '#2b2726', gilet: '#5a4a36', bande: '#6f5d45', pantalon: '#46505e', peau: '#8a5a3c', foulard: '#c02c22', coiffe: '#1f1f22' },
  pillardTreillis: { veste: '#55603f', gilet: '#2f3a2b', bande: '#454f36', pantalon: '#6a6248', peau: '#e6b893', foulard: '#a8231c', coiffe: '#3c4238' },
  pillardJean: { veste: '#7d7f84', pantalon: '#3c5a85', peau: '#c98f66', foulard: '#b3261e', coiffe: '#7a1f1a' },
};

// Descripteur de la variante i d'un rôle (0 : la tenue du rôle lui-même) : les champs donnés par la variante remplacent
// ceux du rôle. Toujours le même objet pour un même (desc, i) : il sert de clé de cache.
const variantesFaites = new WeakMap();
export function descVariante(desc, i = 0) {
  const v = desc.variantes, n = v ? v.length : 0;
  if (!i || !n) return desc;
  if (!variantesFaites.has(desc)) variantesFaites.set(desc, v.map(o => ({ ...desc, ...o, variantes: undefined })));
  return variantesFaites.get(desc)[(i - 1) % n];
}
export const nbVariantes = desc => 1 + (desc && desc.variantes ? desc.variantes.length : 0);
// Le lieu de la partie (identifiant de carte ; actors.js) : les tenues qui y sont chez elles y reviennent plus souvent, celles des autres lieux n'y sont pas.
let lieu = null;
const tirages = new WeakMap(), POIDS = 3, POIDS_LIEU = 5;   // poids d'une tenue de partout, d'une tenue du lieu
export function poserLieu(id) { lieu = id || null; }
function tirageDe(desc) {
  if (!tirages.has(desc)) tirages.set(desc, new Map());
  const T = tirages.get(desc); if (T.has(lieu)) return T.get(lieu);
  const l = [], connu = (desc.variantes || []).some(v => v.lieux && v.lieux.includes(lieu));
  for (let i = 0; i < nbVariantes(desc); i++) { const { lieux: L } = i ? desc.variantes[i - 1] : {}; for (let k = !connu ? 1 : L && !L.includes(lieu) ? 0 : L ? POIDS_LIEU : POIDS; k > 0; k--) l.push(i); }
  T.set(lieu, l); return l;
}
// Variante d'un ennemi d'identifiant id : la même toute sa vie (cadavre et morceaux compris), voisins mélangés.
export function varianteDe(id, desc) {
  const l = tirageDe(desc);
  let x = id >>> 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16;
  return l[(x >>> 0) % l.length];
}

const HEX = /^#[0-9a-f]{6}$/i;
const estObjet = v => !!v && typeof v === 'object' && !Array.isArray(v);

// Erreurs de description (rôle, clip, tenue, couleurs, animations). Ne vérifie pas l'existence
// des fichiers ni des os / matériaux (voir actors.setPack, qui essaie chaque rôle).
export function validatePack(desc) {
  const errs = [];
  if (!desc || typeof desc !== 'object') return ['descripteur absent'];
  if (!desc.label) errs.push('label manquant');
  for (const r of ROLE_KEYS) {
    const base = desc.roles && desc.roles[r];
    if (!base) { errs.push(`rôle manquant : ${r}`); continue; }
    if (base.variantes !== undefined && !(Array.isArray(base.variantes) && base.variantes.every(estObjet))) { errs.push(`${r} : variantes doit être un tableau d'objets`); continue; }
    for (let i = 0; i < nbVariantes(base); i++) errs.push(...erreursRole(i ? `${r} (variante ${i})` : r, descVariante(base, i)));
  }
  return errs;
}

function erreursRole(r, role) {
  const errs = [];
  {
    if (!role.url) errs.push(`${r} : url manquante`);
    if (!(role.scale > 0)) errs.push(`${r} : scale invalide`);
    if (role.animUrls !== undefined && !(Array.isArray(role.animUrls) && role.animUrls.every(u => typeof u === 'string' && u)))
      errs.push(`${r} : animUrls doit être un tableau de chaînes`);
    if (role.extras !== undefined && !(Array.isArray(role.extras) && role.extras.every(e => typeof e === 'string')))
      errs.push(`${r} : extras doit être un tableau de chaînes`);
    const table = OUTFITS[role.outfit];
    if (typeof role.outfit !== 'string' || !table) errs.push(`${r} : tenue inconnue (${role.outfit})`);
    if (!estObjet(role.recolor)) errs.push(`${r} : recolor doit être un objet`);
    else if (table) {
      const couleur = (v, ou) => {
        if (typeof v !== 'string' || !(HEX.test(v) || typeof table[v] === 'string' && HEX.test(table[v])))
          errs.push(`${r} : couleur inconnue « ${v} » (${ou})`);
      };
      for (const [k, v] of Object.entries(role.recolor)) {
        if (k === 'corps') { if (typeof v !== 'string') errs.push(`${r} : recolor.corps doit être un nom de matériau`); }
        else if (k === 'zones') {
          if (!estObjet(v)) errs.push(`${r} : recolor.zones doit être un objet`);
          else for (const [z, c] of Object.entries(v)) couleur(c, `zone ${z}`);
        } else if (k === 'motifs') {
          if (!Array.isArray(v)) errs.push(`${r} : recolor.motifs doit être un tableau`);
          else for (const m of v) for (const c of m && m.couleurs || [m && m.couleur]) couleur(c, 'motif');
        } else couleur(estObjet(v) ? v.couleur : v, `matériau ${k}`);
      }
    }
    for (const c of CLIP_KEYS) {
      if (!role.clips || !role.clips[c]) errs.push(`${r} : clip manquant (${c})`);
    }
  }
  return errs;
}

const fileCache = new Map();   // url absolue → Promise<gltf>
const packCache = new Map();   // id → Promise<LoadedPack>

// Les fichiers binaires (.glb, .bin) sont lus dans leur copie en module, X.glb.js (outils/modeles_en_js.ps1) : une page
// hébergée en lien public ne transmet pas les binaires à ses visiteurs, mais transmet les modules.
export async function octets(abs) {
  const s = atob((await import(abs + '.js')).default), o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o.buffer;
}
// .gltf et son .bin réunis en un .glb en mémoire : en-tête, morceau JSON, morceau binaire
function enGlb(json, bin) {
  const t = new TextEncoder().encode(JSON.stringify(json)), lt = Math.ceil(t.length / 4) * 4, lb = Math.ceil(bin.byteLength / 4) * 4;
  const o = new ArrayBuffer(28 + lt + lb), v = new DataView(o), u = new Uint8Array(o);
  v.setUint32(0, 0x46546C67, true); v.setUint32(4, 2, true); v.setUint32(8, o.byteLength, true);
  v.setUint32(12, lt, true); v.setUint32(16, 0x4E4F534A, true); u.set(t, 20); u.fill(32, 20 + t.length, 20 + lt);
  v.setUint32(20 + lt, lb, true); v.setUint32(24 + lt, 0x004E4942, true); u.set(new Uint8Array(bin), 28 + lt);
  return o;
}
// Aucune texture des modèles n'est affichée (tenues en couleurs de sommets, puis cubes) : elles ne sont pas demandées, 15 Mo de moins.
async function lire(abs) {
  const chargeur = new GLTFLoader(), base = abs.slice(0, abs.lastIndexOf('/') + 1);
  if (!abs.endsWith('.gltf')) return chargeur.parseAsync(await octets(abs), base);
  const r = await fetch(abs); if (!r.ok) throw new Error('HTTP ' + r.status);
  const g = await r.json();
  if (g.buffers.length !== 1 || !g.buffers[0].uri || g.buffers[0].uri.startsWith('data:')) throw new Error('un seul fichier .bin attendu');
  for (const m of g.materials || []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  delete g.textures; delete g.images; delete g.samplers;
  const bin = await octets(new URL(g.buffers[0].uri, abs).href); delete g.buffers[0].uri;
  return chargeur.parseAsync(enGlb(g, bin), base);
}

function loadFile(url) {
  const abs = new URL(url, import.meta.url).href;
  if (!fileCache.has(abs)) {
    const p = lire(abs).catch(e => {
      fileCache.delete(abs);
      const err = new Error(`Chargement impossible du fichier ${url} — ${e && e.message ? e.message : e}`);
      console.error(err.message);
      throw err;
    });
    fileCache.set(abs, p);
  }
  return fileCache.get(abs);
}

// Clips où le dos est redressé (`desc.redresse` = { os: angle en rad }, > 0 : vers l'arrière) : même rotation ajoutée à
// toutes les clés de l'os, autour de l'axe gauche-droite du corps au repos. Copies : les autres rôles gardent les leurs.
function redresser(clip, scene, angles) {
  scene.updateMatrixWorld(true);
  const q = new THREE.Quaternion(), parent = new THREE.Quaternion(), x = new THREE.Vector3(1, 0, 0), c = clip.clone();
  for (const t of c.tracks) {
    const os = THREE.PropertyBinding.parseTrackName(t.name), a = os.propertyName === 'quaternion' && angles[os.nodeName];
    if (!a) continue;
    scene.getObjectByName(os.nodeName).parent.getWorldQuaternion(parent);
    const plus = new THREE.Quaternion().setFromAxisAngle(x, -a).multiply(parent).premultiply(parent.clone().invert());
    for (let i = 0; i < t.values.length; i += 4) q.fromArray(t.values, i).premultiply(plus).toArray(t.values, i);
  }
  return c;
}

// LoadedPack = { id, desc, roles: { [rôle]: { desc, scene, clips: Map<nom, AnimationClip> } } }
export function loadPack(id) {
  if (!packCache.has(id)) {
    const desc = PACKS[id];
    const p = (async () => {
      if (!desc) throw new Error(`Pack inconnu : ${id}`);
      const errs = validatePack(desc);
      if (errs.length) throw new Error(`Pack invalide (${id}) : ${errs.join(' ; ')}`);
      const roles = {};
      for (const r of ROLE_KEYS) {
        const rd = desc.roles[r];
        const body = await loadFile(rd.url);
        const clips = new Map();
        for (const a of body.animations) if (!clips.has(a.name)) clips.set(a.name, a);
        for (const u of rd.animUrls || []) {
          const g = await loadFile(u);
          for (const a of g.animations) if (!clips.has(a.name)) clips.set(a.name, a);
        }
        for (const c of [...CLIP_KEYS, ...(rd.clips[CLIP_RAMPE] ? [CLIP_RAMPE] : [])]) {
          if (!clips.has(rd.clips[c])) {
            const fichiers = [rd.url, ...(rd.animUrls || [])].join(', ');
            throw new Error(`Clip « ${rd.clips[c]} » introuvable pour ${r} (fichiers : ${fichiers})`);
          }
        }
        if (rd.redresse) for (const c of ['idle', 'walk', 'run', 'attack', 'hit']) {
          const nom = rd.clips[c];
          if (!clips.get(nom).redresse) { const k = redresser(clips.get(nom), body.scene, rd.redresse); k.redresse = true; clips.set(nom, k); }
        }
        roles[r] = { desc: rd, scene: body.scene, clips };
      }
      return { id, desc, roles };
    })();
    p.catch(() => packCache.delete(id));
    packCache.set(id, p);
  }
  return packCache.get(id);
}

export function collectClipNames(loadedPack, role) {
  return new Set(loadedPack.roles[role].clips.keys());
}
