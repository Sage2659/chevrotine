// Personnages animés : clone d'un modèle chargé, un AnimationMixer par personnage.
// Géométries et matériaux restent partagés avec le modèle en cache : on ne les libère pas ici.
// ATTENTION (Tâche 7) : les matériaux sont PARTAGÉS avec le modèle ; cloner les matériaux
// par personnage avant toute recoloration, sinon tous les personnages changent de couleur.
// Chaque clone possède en revanche son propre Skeleton (boneTexture GPU), libéré dans dispose().
//
// Haut du corps séparé : setUpperClip(nom) joue un clip sur spine_01 et ses descendants seulement ; le clip
// de play() ne garde alors que le reste (bassin, jambes). Moitiés de clip calculées une fois par rôle.
// Arme : holdWeapon(id), puis setAiming(true) pour la pose de visée (aimPose.js). Ordre d'une image, dans
// update(dt) : mixer → visée et IK → posture (setPosture, setElan) → coupe des membres (apresPose, posée par limbs.js).
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { buildWeaponModel } from './weaponModels.js';
import { createAimPose, PAUME, solveTwoBone } from './aimPose.js';
// Rampant (setRampe) : les bras font le crawl par-dessus le clip, l'un après l'autre : la main passe en l'air loin devant la tête,
// se plante, puis tire le corps jusqu'à l'épaule. RAMPE_CYCLE s par cycle à la vitesse 1 ; part du cycle en l'air ; portée
// devant l'épaule, de PRES à LOIN fois la longueur du bras ; hauteur de la main au plus haut (part du bras), au-dessus du sol.
const RAMPE_CYCLE = 1.333, RAMPE_AIR = .4, RAMPE_PRES = .15, RAMPE_LOIN = .95, RAMPE_HAUT = .3, MAIN_SOL = 7;
const _f = new THREE.Vector3(), _ep = new THREE.Vector3(), _co = new THREE.Vector3(), _ma = new THREE.Vector3(), _cible = new THREE.Vector3();

export const CLIP_VISEE = 'Pistol_Aim_Neutral';
const RACINE_HAUT = 'spine_01';
const RETOUR_RECUL = 11;                           // 1/s
const VITESSE_POSTURE = 10;                        // 1/s
// Coup de mêlée : l'arme se lance sur le côté en DEPART_S, balaie ensuite l'arc en BALAYAGE_S, reste au bout, puis revient en RETOUR_S.
export const DEPART_S = .03, BALAYAGE_S = .15, RETOUR_S = .24, RANGE_S = .2;   // RANGE_S : ranger l'arme, puis sortir l'autre
const lisse01 = u => u * u * (3 - 2 * u);
const REPOS_VITESSE = 12;                          // /s : passage repos ↔ visée
const PLIE_VITESSE = 18;                           // /s : plier ou tendre les genoux
// Pas chassé : un cycle (un pas de côté et l'autre pied qui rejoint) tous les CHASSE_CYCLE unités ; écart des jambes (rad),
// genou levé (rad), descente du corps jambes écartées (unités de jeu).
export const CHASSE_CYCLE = 58, CHASSE_ECART = .7, CHASSE_GENOU = .45, CHASSE_BAISSE = 3, CHASSE_SAUT = 4.5;   // CHASSE_SAUT : rebond quand les pieds se rejoignent (unités)
const DEPASSE = 28 * Math.PI / 180;                // le mouvement déborde largement l'arc touché, des deux côtés : un geste ample

// Réaction à une balle (setReaction) : rotations ajoutées à des os après le mixer, dans le repère du personnage (X : sa gauche,
// Y : vers le haut, Z : vers l'avant ; angle positif autour de X = penché en avant). Monte en REAC_MONTEE s, retombe en REAC_S.
export const REAC_S = .5;
const REAC_MONTEE = .06, AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
export const REACTIONS = {
  tete: [['spine_03', AX, -.18], ['neck_01', AX, -.35], ['Head', AX, -.6]],                            // tête rejetée en arrière
  torse: [['spine_01', AX, .22], ['spine_02', AX, .25], ['spine_03', AX, .22], ['Head', AX, .15]],     // plié en deux
  epauleG: [['spine_02', AY, .22], ['spine_03', AY, .42], ['spine_03', AZ, -.12], ['clavicle_l', AY, .35], ['Head', AY, -.25]],   // épaule gauche repoussée
  epauleD: [['spine_02', AY, -.22], ['spine_03', AY, -.42], ['spine_03', AZ, .12], ['clavicle_r', AY, -.35], ['Head', AY, .25]],
  jambes: [['spine_01', AX, .3], ['thigh_l', AX, .55], ['calf_l', AX, -1], ['thigh_r', AX, .2], ['calf_r', AX, -.35]],          // genou qui plie
  // exécutions (sim/executions.js) : cambré, la tête tirée en arrière, les mains qui cherchent la gorge ; tête enfoncée, bras qui pendent
  saisi: [['spine_01', AX, -.12], ['spine_03', AX, -.2], ['Head', AX, -.75], ['upperarm_l', AX, -.9], ['lowerarm_l', AX, -1.3], ['upperarm_r', AX, -.7], ['lowerarm_r', AX, -1.4]],
  // il arme son coup (sim/game.js : ARMER_S) : cambré, les deux bras levés au-dessus de la tête
  arme: [['spine_01', AX, -.14], ['spine_03', AX, -.22], ['Head', AX, .12]],
  crane: [['spine_01', AX, .16], ['spine_03', AX, .2], ['neck_01', AX, .3], ['Head', AX, .45], ['thigh_l', AX, -.35], ['calf_l', AX, .7], ['thigh_r', AX, -.35], ['calf_r', AX, .7]],
};
const REAC_BAISSE = { jambes: 5, crane: 2 };                 // unités de jeu : le corps descend
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qd = new THREE.Quaternion(), _qPerso = new THREE.Quaternion(), _ax = new THREE.Vector3();

// Moitiés haute et basse d'un clip : rôle chargé → { haut: Set de noms d'os, clips: Map }.
const moities = new WeakMap();
function moitie(lr, clip, haute) {
  let m = moities.get(lr);
  if (!m) {
    m = { haut: new Set(), clips: new Map() };
    const racine = lr.scene.getObjectByName(RACINE_HAUT);
    if (racine) racine.traverse(o => m.haut.add(o.name));
    moities.set(lr, m);
  }
  const cle = clip.name + (haute ? '|haut' : '|bas');
  if (!m.clips.has(cle)) {
    m.clips.set(cle, new THREE.AnimationClip(cle, clip.duration,
      clip.tracks.filter(t => m.haut.has(THREE.PropertyBinding.parseTrackName(t.name).nodeName) === haute)));
  }
  return m.clips.get(cle);
}

const PAS_FURTIF = 62, FRONT = [0, 5.4, 1];           // unités : longueur d'un cycle de marche accroupie ; la frontale, depuis l'os de la tête
export function createCharacter(loadedPack, role, outfit) {
  const lr = loadedPack.roles[role];
  if (!lr) throw new Error(`Rôle inconnu : ${role}`);
  const body = clone(lr.scene);
  const object3D = new THREE.Group();
  object3D.add(body);
  object3D.scale.setScalar(lr.desc.scale);
  const mixer = new THREE.AnimationMixer(body);
  let current = null, clipCourant = null;          // action de déplacement et son clip complet
  let haut = null, clipHaut = null;                // action du haut du corps et son clip complet
  let speed = 1;
  let armeId = null, modeles = [], tireur = null;  // modèles accrochés ; tireur : celui du dernier tir
  let pose, vise = false;                          // pose : undefined = pas encore créée, null = impossible
  const geste = { recul: 0, recharge: -1, coup: 0, cap: 0, sens: 1, incline: 0, avance: 0, vrille: 0, repos: 0 };
  let reposVoulu = 0;                              // 1 : arme à feu baissée (il ne vise pas), atteint en ~0,2 s   // voir aimPose.js
  let coupT = Infinity, coupDemi = 0, coupTenu = 0, armeT = Infinity, armeD = 1, armeFrappe = false;   // armeFrappe : l'élan a déjà porté l'arme au sol   // coup en cours : s depuis le départ, demi-arc (rad), s avant le retour en garde
  // posture du corps entier : bascule vers l'avant (rad), hauteur et avance (unités de jeu) ; élan : la même chose, d'un coup
  const base = body.position.clone(), post = { bascule: 0, haut: 0, avance: 0 }, but = { bascule: 0, haut: 0, avance: 0 }, elan = { bascule: 0, avance: 0 };
  let reac = null, reacF = 0;                      // réaction en cours { zone, t } ; reacF : son intensité à cette image, 0 à 1
  const osReac = new Map();
  const osDe = nom => { if (!osReac.has(nom)) osReac.set(nom, body.getObjectByName(nom) || null); return osReac.get(nom); };
  let rampe = -1;                                  // phase du crawl (0 à 1), −1 : debout
  const chasse = { s: 1, w: 0, p: 0 };             // pas chassé : côté (+1 : vers sa gauche), poids 0 à 1, phase 0 à 1
  // Pas chassé, par-dessus un clip immobile : les jambes s'écartent (celle du côté du pas part, genou levé) puis se rassemblent
  // (l'autre la rejoint, genou levé à son tour) ; le corps descend un peu jambes écartées.
  function tournerOs(nom, axe, angle) {
    const os = osDe(nom);
    if (!os || !os.parent || !angle) return;
    os.getWorldQuaternion(_q);
    _qd.setFromAxisAngle(_ax.copy(axe).applyQuaternion(_qPerso), angle);
    os.parent.getWorldQuaternion(_qp);
    os.quaternion.copy(_qp.invert().multiply(_q.premultiply(_qd)));
    os.updateMatrixWorld(true);
  }
  function appliquerChasse() {
    const { s, w, p } = chasse, u = p * Math.PI * 2, sin = Math.sin(u);
    const ecart = CHASSE_ECART * (.5 - .5 * Math.cos(u)) * w;      // 0 : rassemblées, 1 à mi-cycle : écartées
    const leveA = Math.max(0, sin) * w, leveB = Math.max(0, -sin) * w;  // A : la jambe du côté du pas, qui part ; B : l'autre, qui suit
    const A = s > 0 ? 'l' : 'r', B = s > 0 ? 'r' : 'l';
    object3D.updateMatrixWorld(true);
    object3D.getWorldQuaternion(_qPerso);
    // autour de l'avant (Z) : + amène le pied vers sa gauche ; autour de X : − lève le genou devant, + replie le mollet
    tournerOs('thigh_' + A, AZ, s * ecart * .55); tournerOs('thigh_' + B, AZ, -s * ecart * .45);
    tournerOs('thigh_' + A, AX, -CHASSE_GENOU * leveA); tournerOs('calf_' + A, AX, 2 * CHASSE_GENOU * leveA);
    tournerOs('thigh_' + B, AX, -CHASSE_GENOU * leveB); tournerOs('calf_' + B, AX, 2 * CHASSE_GENOU * leveB);
    tournerOs('foot_' + A, AZ, -s * ecart * .5); tournerOs('foot_' + B, AZ, s * ecart * .4);   // pieds à plat
  }
  // Genoux pliés (setPlie) : les cuisses avancent, les mollets reviennent, les pieds restent à plat sous lui.
  let plieVoulu = 0, plie = 0, longJambe = 0;
  // Accroupi (setAccroupi) : un pied devant l'autre, le buste penché ; en marchant, de longs pas souples. w : poids, p : phase du pas, v : il avance.
  const furtif = { oui: false, w: 0, p: 0, v: 0 };
  // La frontale suit la tête, d'aplomb avec elle : la tête regarde toujours devant (aimPose.js), sa hauteur est celle de l'os.
  let frontale = null, verre = null;
  const _fp = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fs = new THREE.Vector3();
  function poserFrontale() {
    const tete = osDe('Head'); tete.updateWorldMatrix(true, false); tete.matrixWorld.decompose(_fp, _fq, _fs); object3D.getWorldQuaternion(_qp);
    if (geste.vrille) _qp.premultiply(_qd.setFromAxisAngle(_ax.set(0, 1, 0), geste.vrille));
    frontale.quaternion.copy(_fq.invert().multiply(_qp)); frontale.scale.setScalar(1 / _fs.x);
    frontale.position.set(...FRONT).applyQuaternion(_qp).add(_fp); tete.worldToLocal(frontale.position);
  }
  function appliquerPlie() {
    object3D.updateMatrixWorld(true); object3D.getWorldQuaternion(_qPerso);
    if (!longJambe) {
      const [h, g, p] = ['thigh_l', 'calf_l', 'foot_l'].map(osDe); if (!h || !g || !p) { plie = plieVoulu = 0; return; }
      longJambe = h.getWorldPosition(_ep).distanceTo(g.getWorldPosition(_co)) + _co.distanceTo(p.getWorldPosition(_ma));
    }
    const a = Math.acos(Math.max(.2, 1 - plie / longJambe));
    for (const [c, s] of [['l', 1], ['r', -1]]) {
      const u = furtif.p * Math.PI * 2, leve = Math.max(0, Math.cos(u) * s) * furtif.v * furtif.w, t = a + furtif.w * (Math.sin(u) * s * .46 * furtif.v + s * .3 * (1 - .65 * furtif.v)) + leve * .35;   // t : cuisse vers l'avant ; b : mollet vers l'arrière
      const b = Math.acos(Math.max(-.2, Math.min(1, 2 * Math.cos(a) - Math.cos(t) - leve * .3)));
      tournerOs('thigh_' + c, AX, -t); tournerOs('calf_' + c, AX, t + b); tournerOs('foot_' + c, AX, -b + leve * .5 + (s < 0 ? .35 * furtif.w * (1 - furtif.v) : 0));
    }

  }
  // Coup de pied (setPied) : le genou droit monte, la jambe se détend devant lui, revient. pied : avancement de 0 à 1, −1 : aucun.
  let pied = -1;
  function appliquerPied() {
    const w = lisse01(Math.min(1, pied / .22, (1 - pied) / .34)), tendu = lisse01(Math.min(1, Math.max(0, (pied - .16) / .17)));
    object3D.updateMatrixWorld(true); object3D.getWorldQuaternion(_qPerso);
    if (geste.vrille) _qPerso.premultiply(_qd.setFromAxisAngle(_ax.set(0, 1, 0), geste.vrille));   // vers la visée
    tournerOs('thigh_r', AX, -1.8 * w); tournerOs('calf_r', AX, (1.8 - 1.65 * tendu) * w); tournerOs('foot_r', AX, .35 * w);
  }
  // Coup de crosse (setCrosse) : l'arme se dresse, la crosse part devant lui (aimPose.js) ; avancement de 0 à 1, −1 : aucun.
  let crosse = -1;
  function appliquerRampe() {
    object3D.updateMatrixWorld(true);
    _f.set(0, 0, 1).applyQuaternion(object3D.quaternion); _f.y = 0; _f.normalize();
    for (const [c, decale] of [['l', 0], ['r', .5]]) {
      const haut = osDe('upperarm_' + c), bas = osDe('lowerarm_' + c), main = osDe('hand_' + c);
      if (!haut || !bas || !main || haut.scale.x === 0) continue;   // bras perdu
      haut.getWorldPosition(_ep); bas.getWorldPosition(_co); main.getWorldPosition(_ma);
      const L = _ep.distanceTo(_co) + _co.distanceTo(_ma), p = (rampe + decale) % 1;
      let d, h;
      if (p < RAMPE_AIR) { const u = p / RAMPE_AIR; d = RAMPE_PRES + (RAMPE_LOIN - RAMPE_PRES) * u; h = Math.sin(u * Math.PI) * RAMPE_HAUT; }
      else { const u = (p - RAMPE_AIR) / (1 - RAMPE_AIR); d = RAMPE_LOIN - (RAMPE_LOIN - RAMPE_PRES) * u; h = 0; }
      _cible.copy(_ep).addScaledVector(_f, d * L); _cible.y = object3D.position.y + MAIN_SOL + h * L;
      solveTwoBone(haut, bas, main, _cible);
      haut.updateMatrixWorld(true);
    }
  }
  function appliquerReaction() {
    const t = reac.t, f = t < REAC_MONTEE ? t / REAC_MONTEE : 1 - (t - REAC_MONTEE) / (REAC_S - REAC_MONTEE);
    if (t > REAC_MONTEE && f <= 0) { reac = null; reacF = 0; return; }
    reacF = f * f * (3 - 2 * f);
    object3D.updateMatrixWorld(true);
    object3D.getWorldQuaternion(_qPerso);
    for (const [nom, axe, angle] of REACTIONS[reac.zone] || []) {
      const os = osDe(nom);
      if (!os || !os.parent) continue;
      os.getWorldQuaternion(_q);
      _qd.setFromAxisAngle(_ax.copy(axe).applyQuaternion(_qPerso), angle * reacF);
      os.parent.getWorldQuaternion(_qp);
      os.quaternion.copy(_qp.invert().multiply(_q.premultiply(_qd)));
      os.updateMatrixWorld(true);
    }
    if (reac.zone === 'arme') leverBras(reacF);
  }
  // Les deux mains au-dessus de la tête, un peu en avant, la droite plus haut ; où que le clip les ait mises.
  function leverBras(w) {
    _f.set(0, 0, 1).applyQuaternion(_qPerso);
    for (const [c, haute] of [['l', .72], ['r', .88]]) {
      const haut = osDe('upperarm_' + c), bas = osDe('lowerarm_' + c), main = osDe('hand_' + c);
      if (!haut || !bas || !main || haut.scale.x === 0) continue;
      haut.getWorldPosition(_ep); bas.getWorldPosition(_co); main.getWorldPosition(_ma);
      const L = _ep.distanceTo(_co) + _co.distanceTo(_ma);
      _cible.copy(_ep).addScaledVector(_f, .38 * L); _cible.y += haute * L; _cible.lerp(_ma, 1 - w);
      solveTwoBone(haut, bas, main, _cible); haut.updateMatrixWorld(true);
    }
  }

  // Clé de description (« run ») ou nom de clip (« Pistol_Shoot »).
  const trouver = nom => lr.clips.get(lr.desc.clips[nom]) || lr.clips.get(nom);
  function clipOuErreur(nom) {
    const clip = trouver(nom);
    if (!clip) throw new Error(`Animation inconnue : ${nom} (${role})`);
    return clip;
  }
  // Avant tout changement d'action : le mixer mémorise l'état des os qu'il prend en charge et le réapplique plus
  // tard. Il doit voir la pose du clip, pas nos corrections de visée (rétablies au prochain update).
  const retirerVisee = () => { if (pose) pose.restore(); };
  // Le haut du corps garde sa cadence quelle que soit celle des pas ; à l'arrêt (0), rien à compenser.
  const cadenceHaut = () => speed ? 1 / Math.abs(speed) : 1;
  function lancer(action, precedente, loop, fade) {
    // un clip en boucle qui s'efface encore (marche → arrêt → marche) repart où il en était : pas de pose qui saute au début du pas
    const reprise = loop && action.isRunning() && action.getEffectiveWeight() > 0 ? action.time : null;
    action.reset();
    if (reprise !== null) action.time = reprise;
    action.setEffectiveWeight(1); // reset() ne restaure pas le poids (action déjà fondue à 0)
    action.setEffectiveTimeScale(1);   // reset() non plus ne rétablit pas le sens de lecture
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    action.enabled = true;
    if (precedente && precedente !== action) {
      if (fade > 0) action.crossFadeFrom(precedente, fade, false); else precedente.stop();
    }
    action.play();
  }
  // Passe le déplacement du clip complet à sa moitié basse, ou l'inverse, sans changer de phase.
  function permuter(basse, fade) {
    if (!current) return;
    const avant = current, t = avant.time;
    current = mixer.clipAction(basse ? moitie(lr, clipCourant, false) : clipCourant);
    if (current === avant) return;
    lancer(current, avant, avant.loop === THREE.LoopRepeat, fade);
    current.time = t;
  }
  function poseVisee() {
    if (pose === undefined) { const c = trouver(CLIP_VISEE); pose = c ? createAimPose(object3D, c) : null; }
    return pose;
  }

  let rangeVers, rangeT = 0;
  function monter(id) { perso._ancienHold(id); }
  // geste.range : 0 en main → 1 rangée ; à mi-chemin, l'arme change (sortie de la nouvelle, au même endroit)
  function changer(dt) {
    if (rangeVers === undefined) return;
    rangeT += dt;
    if (rangeT >= RANGE_S && rangeVers !== null) { const id = rangeVers; rangeVers = null; monter(id); geste.range = 1; }
    const u = rangeT < RANGE_S ? rangeT / RANGE_S : Math.max(0, 2 - rangeT / RANGE_S);
    geste.range = u * u * (3 - 2 * u);
    if (rangeT >= 2 * RANGE_S) { rangeVers = undefined; geste.range = 0; }
  }
  const perso = {
    object3D,
    outfit,
    role,
    apresPose: null,                               // appelée en dernier dans update() : coupe des membres (limbs.js)
    play(anim, { loop = true, fade = 0.15 } = {}) {
      const clip = clipOuErreur(anim);
      const next = mixer.clipAction(haut ? moitie(lr, clip, false) : clip);
      if (next === current && next.isRunning()) return;
      retirerVisee();
      lancer(next, current, loop, fade);
      current = next; clipCourant = clip;
    },
    // Clip du haut du corps (null : le clip de play() reprend tout le corps). Redemander le clip en boucle
    // déjà actif ne fait rien ; un clip joué une fois (loop: false) repart du début et garde sa dernière image.
    setUpperClip(nom, { loop = true, fade = 0.12 } = {}) {
      if (nom === null) {
        if (!haut) return;
        retirerVisee();
        if (fade > 0) haut.fadeOut(fade); else haut.stop();
        haut = clipHaut = null;
        permuter(false, fade);
        return;
      }
      const clip = clipOuErreur(nom);
      if (clip === clipHaut && loop && haut.isRunning()) return;
      const next = mixer.clipAction(moitie(lr, clip, true)), premier = !haut;
      retirerVisee();
      lancer(next, haut, loop, fade);
      if (premier && current && fade > 0) next.fadeIn(fade);
      next.setEffectiveTimeScale(cadenceHaut());
      haut = next; clipHaut = clip;
      if (premier) permuter(true, fade);
    },
    // Vrai quand aucun clip du haut n'est en cours (absent, ou joué une fois et terminé).
    isUpperFree() { return !haut || (haut.loop === THREE.LoopOnce && !haut.isRunning()); },
    // Vrai si le rôle possède ce clip (clé de description ou nom).
    hasClip(nom) { return !!trouver(nom); },
    // Vrai quand le clip courant est joué une seule fois et arrivé à son terme.
    isFinished() { return !!current && current.loop === THREE.LoopOnce && !current.isRunning(); },
    // Vitesse de lecture. Négative : le clip de play() est lu à l'envers. L'horloge du mixer, elle, avance toujours : les
    // fondus sont planifiés dessus, à rebours ils ne se termineraient jamais. À redonner après play(), qui repart à l'endroit.
    setSpeed(mult) {
      speed = mult; mixer.timeScale = Math.abs(mult);
      if (current) current.setEffectiveTimeScale(mult < 0 ? -1 : 1);
      if (haut) haut.setEffectiveTimeScale(cadenceHaut());
    },
    getSpeed() { return speed; },
    // Poids affiché d'un clip, sur tout le corps ou sur une moitié.
    getWeight(anim) {
      const clip = trouver(anim);
      if (!clip) return 0;
      let w = 0;
      for (const c of [clip, moitie(lr, clip, true), moitie(lr, clip, false)]) {
        const a = mixer.existingAction(c);
        if (a && a.isScheduled()) w = Math.max(w, a.getEffectiveWeight());
      }
      return w;
    },

    // Met une arme en main (null : aucune). Sans effet si elle y est déjà ; rien n'est affiché si le
    // squelette n'a pas de mains (faux packs des tests).
    // En visée, un changement passe par un geste : l'arme tenue part à l'étui ou dans le dos (RANGE_S), la nouvelle en sort.
    holdWeapon(id, geste_ = false) {
      id = id || null;
      if (rangeVers !== undefined) {                 // déjà en train de ranger : la dernière demande l'emporte
        if (id === armeId && rangeT < RANGE_S) { rangeT = 2 * RANGE_S - rangeT; rangeVers = null; } else if (rangeT < RANGE_S) rangeVers = id;
        return;
      }
      if (id === armeId) return;
      if (geste_ && vise && armeId && id && modeles.length) { rangeVers = id; rangeT = 0; return; }
      monter(id);
    },
    _ancienHold(id) {
      const arme = id && buildWeaponModel(id);      // id inconnu : erreur avant tout changement
      for (const m of modeles) m.removeFromParent();
      modeles = []; tireur = null; armeId = id; coupT = Infinity; geste.coup = 0; geste.recharge = -1;
      if (!arme || !poseVisee()) return;
      const accrocher = (m, os, decalage) => { pose.attach(m, os, decalage, lr.desc.scale); modeles.push(m); };
      accrocher(arme, 'hand_r', PAUME.r);
      if (id === 'dual') accrocher(buildWeaponModel(id), 'hand_l', PAUME.l);
      tireur = arme;
    },
    // Pose de visée (buste, tête, bras, arme dans l'axe de object3D) après chaque mixer.update.
    // Exécution (execPose.js) : pose imposée au buste, aux bras et à l'arme, avec son poids ; null : aucune.
    setExec(p) { geste.exec = p; },
    // Accroupi, ou un genou plié : le bassin descend de `u` unités de jeu.
    // Démarche furtive : dist, chemin parcouru à cette image (négatif : à reculons).
    setAccroupi(oui, dist = 0, dt = 0) { furtif.oui = !!oui; if (dt > 0) furtif.v += ((dist ? 1 : 0) - furtif.v) * Math.min(1, dt * 9); furtif.p = (furtif.p + dist / PAS_FURTIF + 1) % 1; },
    // Lampe frontale sur la tête : true allumée, false éteinte, null : aucune.
    setFrontale(etat) {
      if (etat === null) { if (frontale) frontale.visible = false; return; }
      if (!frontale) {
        if (!lr.clips.size || !osDe('Head')) return; frontale = new THREE.Group();
        const geo = new THREE.BoxGeometry(1, 1, 1), piece = (w, h, d, y, z, m) => { const o = new THREE.Mesh(geo, m); o.scale.set(w, h, d); o.position.set(0, y, z); frontale.add(o); return o; };
        piece(9.6, 1.5, 10.6, 0, 0, new THREE.MeshLambertMaterial({ color: '#23262b' })); piece(3.6, 3, 2.2, .2, 6, new THREE.MeshLambertMaterial({ color: '#3a3e44' })); verre = piece(2.4, 2, .8, .2, 7.2, new THREE.MeshBasicMaterial({ color: '#40444a' }));
        osDe('Head').add(frontale);
      }
      frontale.visible = true; if (verre.userData.etat !== etat) { verre.userData.etat = etat; verre.material.color.set(etat ? '#fff3cf' : '#40444a'); }
    },
    setPlie(u) { plieVoulu = u; },
    // Coup de pied : avancement de 0 à 1 ; −1 : aucun.
    setPied(u) { pied = u; },
    setCrosse(u) { crosse = u; },
    setRepos(oui) { reposVoulu = oui ? 1 : 0; },
    setAiming(oui) { vise = !!oui; if (!vise) { geste.recul = geste.coup = geste.derriere = 0; armeFrappe = false; armeT = Infinity; geste.recharge = -1; coupT = Infinity; } },
    // Tir : l'arme recule et se cabre, puis revient. En tir continu elle reste en arrière, sans repartir de
    // zéro. gauche : le coup part de la main gauche (pistolets akimbo) ; muzzleWorld suit.
    kick(force = 1, gauche = false) {
      geste.recul = Math.max(geste.recul, Math.min(1, force));
      if (armeId === 'dual' && modeles.length) tireur = modeles[gauche ? 1 : 0];
    },
    // Coup de mêlée : sens 1, de la droite du héros vers sa gauche ; −1, l'inverse. arc : ouverture totale (rad). tenue : s avant
    // que l'arme revienne en garde ; un nouveau coup avant ce temps repart d'où elle est restée.
    // Élan du coup vertical : l'arme part d'en bas et monte au-dessus de la tête en `duree` s ; swing(…, 2) l'abat ensuite.
    armer(arc, duree) { armeT = 0; armeD = duree; armeFrappe = true; coupDemi = arc / 2 + DEPASSE; coupT = Infinity; geste.sens = 1; geste.incline = 2; },
    swing(sens, arc, tenue, incline = 0) { armeT = Infinity; geste.derriere = 0; geste.sens = sens; geste.incline = incline; coupT = armeFrappe ? DEPART_S + BALAYAGE_S : 0; armeFrappe = false; /* après l'élan, l'arme est déjà au sol : elle y reste */ coupDemi = arc / 2 + DEPASSE; coupTenu = Math.max(tenue, DEPART_S + BALAYAGE_S); },
    // Avancement de la recharge, de 0 à 1 ; −1 : aucune.
    setReload(avancement) { geste.recharge = avancement; },
    // Le corps se tourne moins vite que la visée : vrille (rad, autour de la verticale) à ajouter pour le buste, les bras et l'arme.
    setVrille(v) { geste.vrille = v; },
    // Bout du canon (monde), copié dans `out` ; null si aucune arme n'est en main. Sans rang : celui du dernier tir ; sinon 0,
    // main droite, ou 1, main gauche (pistolets akimbo).
    // Arme en main (la première) : creux de la main et bout de l'arme dans le monde ; false sans arme.
    armeWorld(base, bout) {
      const a = modeles[0]; if (!a) return false;
      a.updateWorldMatrix(true, true); base.setFromMatrixPosition(a.matrixWorld); bout.setFromMatrixPosition(a.userData.muzzle.matrixWorld);
      return true;
    },
    muzzleWorld(out, rang) {
      const arme = rang === undefined ? tireur : modeles[rang];
      if (!arme) return null;
      const m = arme.userData.muzzle;
      m.updateWorldMatrix(true, false);
      return out.setFromMatrixPosition(m.matrixWorld);
    },

    // Posture à atteindre (en ,3 s environ), par exemple à plat ventre ; tout à 0 : debout.
    setPosture(bascule, haut, avance) { but.bascule = bascule; but.haut = haut; but.avance = avance; },
    // Posture prise tout de suite, sans transition (se relever image par image).
    poserPosture(bascule, haut, avance) { but.bascule = post.bascule = bascule; but.haut = post.haut = haut; but.avance = post.avance = avance; },
    // Ajout immédiat à la posture (coup de tête, bond) : à redonner à chaque image, 0 pour finir.
    setElan(bascule, avance) { elan.bascule = bascule; elan.avance = avance; },
    // Réaction à une balle : zone de REACTIONS, t s depuis l'impact (0 : nouveau coup) ; null : aucune.
    setReaction(zone, t = 0) { reac = zone && REACTIONS[zone] ? { zone, t } : null; if (!reac) reacF = 0; },
    reaction() { return reac ? reac.zone : null; },

    // Fin des animations : squelette rendu à sa pose de repos, posture oubliée. La pose est ensuite donnée os par os
    // (ragdollPose.js) ; ne plus appeler update().
    lacher() {
      retirerVisee(); mixer.stopAllAction();
      current = clipCourant = haut = clipHaut = null; vise = false;
      for (const c in but) but[c] = post[c] = 0;
      elan.bascule = elan.avance = 0; reac = null; reacF = 0; rampe = -1;
      body.rotation.x = 0; body.position.copy(base);
    },
    update(dt) {
      if (pose) pose.restore();
      mixer.update(dt);
      changer(dt);
      geste.repos += (reposVoulu - geste.repos) * Math.min(1, dt * REPOS_VITESSE);
      if (vise && modeles.length) {
        if (armeT < armeD) {
          // élan du coup vertical, calé sur le saut : la montée (bras et arme du bas jusqu'au-dessus de la tête, dans le dos)
          // finit à l'apogée ; la descente accélère et touche le sol avec les pieds (fin de l'élan).
          armeT += dt; const u = Math.min(1, armeT / armeD);
          if (u < .5) { const s = lisse01(u / .5); geste.cap = coupDemi * (1 - 2 * s); geste.avance = 1 - s; geste.derriere = s; }
          else { const d = (u - .5) / .5, s = d * d; geste.cap = coupDemi * (2 * s - 1); geste.avance = s; geste.derriere = 1 - lisse01(Math.min(1, d * 1.5)); }
          geste.coup = Math.min(1, geste.coup + dt / .1);
          if (armeT >= armeD) { geste.cap = coupDemi; geste.avance = 1; geste.derriere = 0; }
        } else if (coupT < Infinity) {
          coupT += dt;
          const x = Math.min(1, Math.max(0, (coupT - DEPART_S) / BALAYAGE_S));
          geste.cap = geste.sens * coupDemi * (1 - 2 * (1 - x) * (1 - x));   // part vite, ralentit au bout
          geste.avance = 1 - (1 - x) * (1 - x);
          const depart = Math.min(1, coupT / DEPART_S), retour = Math.min(1, Math.max(0, (coupT - coupTenu) / RETOUR_S));
          geste.coup = retour > 0 ? 1 - retour * retour * (3 - 2 * retour) : Math.max(geste.coup, depart);
          if (retour >= 1) coupT = Infinity;
        }
        geste.crosse = crosse < 0 ? 0 : crosse < .3 ? lisse01(crosse / .3) : 1 - lisse01((crosse - .45) / .55); geste.crosseA = crosse < 0 ? 0 : crosse / .3;
        pose.apply(armeId, modeles[0], geste, object3D.scale.x / lr.desc.scale);
        geste.recul *= Math.exp(-RETOUR_RECUL * dt);
      }
      const k = 1 - Math.exp(-VITESSE_POSTURE * dt);
      for (const c in but) post[c] += (but[c] - post[c]) * k;
      body.rotation.x = post.bascule + elan.bascule;
      if (reac) appliquerReaction();
      furtif.w += ((furtif.oui ? 1 : 0) - furtif.w) * Math.min(1, dt * PLIE_VITESSE); if (furtif.w < .01 && !furtif.oui) furtif.w = 0; geste.courbe = furtif.w;
      plie += (plieVoulu - plie) * Math.min(1, dt * PLIE_VITESSE); if (plie < .05 && !plieVoulu) plie = 0;
      const baisse = reac ? (REAC_BAISSE[reac.zone] || 0) * reacF : 0;
      // pas chassé : il descend jambes écartées, puis rebondit quand le pied qui suit rejoint l'autre (les deux décollent un instant)
      const u = chasse.p * Math.PI * 2, pas = chasse.w > 0 ? chasse.w * (CHASSE_BAISSE * (.5 - .5 * Math.cos(u)) - CHASSE_SAUT * Math.max(0, -Math.sin(u)) ** 2) : 0;
      body.position.set(base.x, base.y + (post.haut - baisse - pas - plie + furtif.w * furtif.v * 1.6 * Math.abs(Math.cos(furtif.p * Math.PI * 2))) / lr.desc.scale, base.z + (post.avance + elan.avance) / lr.desc.scale);
      if (rampe >= 0) { rampe = (rampe + dt * Math.abs(speed) / RAMPE_CYCLE) % 1; appliquerRampe(); }
      if (plie > 0) appliquerPlie();
      if (chasse.w > 0) appliquerChasse();
      if (pied >= 0) appliquerPied();
      if (frontale && frontale.visible) poserFrontale();
      if (perso.apresPose) perso.apresPose();
    },
    // Crawl des bras par-dessus le clip (rampants) ; false : bras laissés au clip.
    setRampe(oui) { rampe = oui ? Math.max(0, rampe) : -1; },
    // Pas chassé : côté (+1 vers sa gauche, −1 vers sa droite), poids (0 : aucun, 1 : plein), distance parcourue cette image.
    setChasse(cote, poids, dist = 0) { chasse.s = cote < 0 ? -1 : 1; chasse.w = poids; if (poids > 0) chasse.p = (chasse.p + dist / CHASSE_CYCLE) % 1; else chasse.p = 0; },
    chasse() { return { ...chasse }; },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(body);
      for (const m of modeles) m.removeFromParent();   // géométries et matériau partagés : jamais libérés
      body.traverse(o => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
      object3D.removeFromParent();
    },
  };
  return perso;
}
