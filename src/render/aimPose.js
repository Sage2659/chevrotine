// Pose de visée du héros : buste, tête, bras et arme, calculés APRÈS mixer.update.
//
// Le clip du haut du corps donne une base ; ce module place ensuite l'arme là où POSES la veut (repère du
// personnage : +Z = visée, +X = sa gauche, unités de jeu, héros debout) et amène les mains dessus. L'arme est
// donc exactement dans l'axe de visée, à l'arrêt comme en course, quel que soit le balancement du clip.
// Batte et katana : une garde (arme dressée devant le corps), et le coup, un grand mouvement à plat autour du héros.
//
// solveTwoBone(upper, lower, hand, targetWorld, pole?) : IK à deux os. Amène `hand` sur la cible, ou au plus
//  près si elle est hors de portée. pole : direction (monde) où va le coude ; sinon le pli actuel est gardé.
//  L'orientation de `hand` n'est pas imposée. Les matrices monde doivent être à jour ; elles le restent.
// createAimPose(object3D, clipVisee) → { attach, apply, restore }, ou null si le squelette n'a pas les
//  os voulus. restore() est à appeler AVANT mixer.update : le mixer ne réécrit pas un os dont la valeur de
//  clip n'a pas changé, il garderait nos corrections d'une image à l'autre.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
const _p = new THREE.Vector3(), _e = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qp = new THREE.Quaternion();
const lieu = (o, out) => out.setFromMatrixPosition(o.matrixWorld);

// Donne à un os une orientation monde, puis met à jour ses matrices et celles de ses descendants.
function orienter(os, qMonde) {
  os.parent.getWorldQuaternion(_qp).invert();
  os.quaternion.copy(_qp.multiply(qMonde)).normalize();
  os.updateWorldMatrix(false, true);
}
// Tourne un os (monde) pour amener la direction `de` sur `vers` (normalisées).
function tourner(os, de, vers) {
  _q.setFromUnitVectors(de, vers);
  orienter(os, _q.multiply(os.getWorldQuaternion(_q2)));
}

export function solveTwoBone(upper, lower, hand, cible, pole = null) {
  lieu(upper, _a); lieu(lower, _b); lieu(hand, _c);
  const la = _a.distanceTo(_b), lb = _b.distanceTo(_c);
  _n.copy(cible).sub(_a);
  const brut = _n.length();
  if (!(la > 1e-9 && lb > 1e-9) || !Number.isFinite(brut)) return;
  if (brut > 1e-6) _n.divideScalar(brut);
  else { _n.copy(_c).sub(_a); if (_n.lengthSq() < 1e-12) _n.copy(_b).sub(_a); _n.normalize(); }
  const marge = (la + lb) * 1e-4, d = Math.min(la + lb - marge, Math.max(Math.abs(la - lb) + marge, brut));
  // côté du coude : pole, sinon pli actuel, sinon une perpendiculaire quelconque
  if (pole) _p.copy(pole).normalize(); else _p.copy(_b).sub(_a).divideScalar(la);
  _p.addScaledVector(_n, -_p.dot(_n));
  if (_p.lengthSq() < 1e-8) {
    _p.set(0, -1, 0).addScaledVector(_n, _n.y);
    if (_p.lengthSq() < 1e-4) _p.set(1, 0, 0).addScaledVector(_n, -_n.x);
  }
  _p.normalize();
  const cos = Math.min(1, Math.max(-1, (la * la + d * d - lb * lb) / (2 * la * d))), sin = Math.sqrt(1 - cos * cos);
  _e.copy(_a).addScaledVector(_n, cos * la).addScaledVector(_p, sin * la);        // coude voulu
  _w.copy(_a).addScaledVector(_n, d);                                             // main voulue (à portée)
  tourner(upper, _u.copy(_b).sub(_a).normalize(), _e.sub(_a).normalize());
  lieu(lower, _b); lieu(hand, _c);
  tourner(lower, _u.copy(_c).sub(_b).normalize(), _w.sub(_b).normalize());
}

// Prise par rapport au poignet, mains orientées comme dans le clip de visée (unités de jeu). Une main en cubes
// est une moufle ouverte : l'arme est tenue au bout des doigts et un peu au-dessus, sinon la main la cache.
export const PAUME = { r: new THREE.Vector3(.2, 2.6, 5), l: new THREE.Vector3(-1.5, 2.8, 4.6) };

// main : place du creux de la main droite ; gauche : idem pour la 2e arme ; buste : rotation du buste en
// degrés (négatif = épaule gauche en avant, comme un tireur à l'épaule). garde : arme de mêlée au repos,
// [montée, écart vers la gauche] en degrés ; coup : hauteur des mains, leur distance à l'axe du corps, montée de l'arme.
const FUSIL = { main: [-5.5, 46.5, 8.5], buste: -34 };
const COUP = { y: 43, rayon: 13, montee: 4 };
const INCLINE = .55, HAUT_DIAG = 11, UPPERCUT = 2.3;               // coup en diagonale : plan penché (rad), mains de +HAUT_DIAG à −HAUT_DIAG unités
// élan du coup vertical, à l'apogée : arme basculée dans le dos (rad), mains montées de DOS_HAUT, ramenées à DOS_Z (devant/derrière, unités)
const DOS_BASCULE = 1.5, DOS_HAUT = 9, DOS_Z = 2;
// Changement d'arme (geste.range 0 → 1) : la main droite range l'arme à l'étui de la hanche (pistolets), sinon dans le dos,
// au-dessus de l'épaule ; la gauche fait de même pour le 2e pistolet. Unités du personnage, comme POSES.
const ETUI = [-11, 31, 1], DOS = [-7, 60, -9], A_ETUI = 1.4, A_DOS = -2.5;
export const AU_DOS = id => id !== 'pistol' && id !== 'dual';
const _rg = new THREE.Vector3();
const DEUX_MAINS = 7;                               // coup vertical : la main gauche, à tant d'unités au-dessus de la droite sur le manche
const POSES = {
  pistol: { main: [-2, 50, 15.5], buste: 0 },
  dual: { main: [-6, 50, 19], gauche: [6, 50, 19], buste: 0 },                 // bras tendus devant, à hauteur d'épaule
  double: FUSIL, shotgun: FUSIL, autoshotgun: FUSIL,
  bat: { main: [-3.2, 43, 8.8], buste: -14, garde: [58, 24] },
  katana: { main: [-2.4, 40, 9.8], buste: -10, garde: [38, 16] },
  pied: { main: [-3.2, 43, 8.8], buste: -12, garde: [52, 22] },
  hache: { main: [-3.2, 42, 8.8], buste: -16, garde: [60, 26] },
  barre: { main: [-3.2, 43, 8.8], buste: -14, garde: [56, 24] },
  glaciere: { main: [-11.7, 37, 12.5], buste: 0 },                              // portée devant lui, à deux mains
  propane: { main: [-10, 37, 12.5], buste: 0 }, barriere: { main: [-11.2, 39, 12], buste: 0 },   // port
  couteau: { main: [-6, 41, 12], gauche: [7, 40, 9], buste: -12, garde: [16, 14] },   // lame devant, l'autre main en garde
};
// Recharge du double canon, selon l'avancement (0 à 1) : canons ouverts de ouvre[0] à ouvre[1], refermés de ferme[0] à ferme[1] ;
// la main gauche passe à la ceinture puis à la culasse.
const OUVERTURE = 38 * Math.PI / 180, CEINTURE = [6.5, 33, 7], CULASSE = [-3.5, 47, 13];
const REFERENCE = [0, 46, -2];                     // spine_03 dans le clip de visée, debout : point d'ancrage
const RAD = Math.PI / 180;
const SUIVI = .3;                                  // part du balancement des hanches gardée par le buste
// Repos (geste.repos 0 → 1, armes à feu) : il ne met pas en joue. Arme baissée de REPOS_BAISSE (rad), mains plus bas
// (REPOS_BAS), ramenées vers lui (REPOS_RECUL) et vers l'axe du corps (REPOS_AXE : part de l'écart gardée en moins).
const REPOS_BAISSE = .85, REPOS_BAS = 9, REPOS_RECUL = 6, REPOS_AXE = .35;
const RECUL_MAX = 2.6, CABRE = 4 * Math.PI / 180;  // unités, radians (la visée reste à moins de 5°)
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const lisse = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const CORRIGES = ['spine_01', 'Head', 'upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l'];

// Orientations d'os dans le repère du personnage à la première image d'un clip (sans jouer le clip).
function orientations(object3D, clip, os) {
  const pistes = new Map(), out = {}, l = new THREE.Quaternion();
  for (const t of clip.tracks) if (t.name.endsWith('.quaternion')) pistes.set(t.name.slice(0, -11), t.values);
  for (const nom of ['spine_01', 'spine_03', 'Head', 'hand_r', 'hand_l']) {
    const q = out[nom] = new THREE.Quaternion();
    for (let o = os[nom]; o && o !== object3D; o = o.parent) {
      const v = pistes.get(o.name);
      q.premultiply(v ? l.fromArray(v) : l.copy(o.quaternion));
    }
  }
  return out;
}

const COURBE = .5, _vx = new THREE.Vector3();        // rad : buste penché de l'accroupi
export function createAimPose(object3D, clip) {
  const os = {};
  for (const n of [...CORRIGES, 'spine_03']) if (!(os[n] = object3D.getObjectByName(n))) return null;
  const ref = orientations(object3D, clip, os), corriges = CORRIGES.map(n => os[n]);
  const avant = corriges.map(() => new THREE.Quaternion());
  let modifie = false;
  const qPerso = new THREE.Quaternion(), qArme = new THREE.Quaternion(), qBuste = new THREE.Quaternion(), q = new THREE.Quaternion(), qDos = new THREE.Quaternion(), qDosInv = new THREE.Quaternion();
  const qGarde = new THREE.Quaternion(), main = new THREE.Vector3(), ancre = new THREE.Vector3(), prise = new THREE.Vector3(), poignet = new THREE.Vector3(), pole = new THREE.Vector3();

  // Point donné depuis les pieds du personnage (execPose.js), dans le monde.
  const depuisLesPieds = (p, taille, out) => out.set(p[0], p[1], p[2]).multiplyScalar(taille).applyQuaternion(qPerso).add(object3D.position);
  // Main sur `prise` (monde) : poignet par IK, puis main orientée comme dans le clip de visée.
  function saisir(cote, taille) {
    poignet.copy(PAUME[cote]).multiplyScalar(taille).applyQuaternion(qArme);
    poignet.subVectors(prise, poignet);
    pole.set(cote === 'r' ? -.7 : .6, -1, -.3).applyQuaternion(qPerso);
    solveTwoBone(os['upperarm_' + cote], os['lowerarm_' + cote], os['hand_' + cote], poignet, pole);
    orienter(os['hand_' + cote], q.copy(qArme).multiply(ref['hand_' + cote]));
  }

  return {
    // Accroche un modèle à un os ('hand_r', 'hand_l', 'spine_03') pour qu'il soit d'aplomb dans la pose de
    // référence. decalage : unités de jeu, repère du personnage ; echelle : unités par mètre.
    attach(model, nomOs, decalage, echelle) {
      const inv = ref[nomOs].clone().invert();
      model.quaternion.copy(inv);
      model.position.copy(decalage).applyQuaternion(inv).divideScalar(echelle);
      model.scale.setScalar(1 / echelle);
      os[nomOs].add(model);
    },
    // geste : { recul : 0 à 1 (tir) ; recharge : avancement de 0 à 1, ou −1 ; coup : 0 (en garde) à 1 (l'arme fait son
    // mouvement) ; cap : où elle en est autour du héros, en radians, + = à sa gauche ; sens : ±1 }. taille : 1 = héros.
    apply(id, arme, geste, taille = 1) {
      const pose = POSES[id];
      if (!pose) return;
      const { recul, coup, cap, sens, incline = 0, avance = 0 } = geste, r = geste.recharge, ouvert = r < 0 ? 0 : lisse(r, .04, .2) - lisse(r, .82, .95);
      if (arme.userData.bascule) arme.userData.bascule.rotation.x = ouvert * OUVERTURE;
      corriges.forEach((o, i) => avant[i].copy(o.quaternion)); modifie = true;
      object3D.updateWorldMatrix(true, true);
      object3D.getWorldQuaternion(qPerso);
      if (geste.vrille) qPerso.premultiply(q.setFromAxisAngle(Y, geste.vrille));   // jambes en retard sur la visée : le buste et l'arme, eux, y sont
      // buste : balancement des hanches réduit, puis tourné selon l'arme ; la tête regarde la cible
      os.spine_01.getWorldQuaternion(qBuste).premultiply(q.copy(qPerso).invert());
      const ex = geste.exec, xw = ex ? ex.w : 0;        // exécution en cours (execPose.js)
      const buste = pose.buste * Math.PI / 180;
      q.copy(ref.spine_01).slerp(qBuste, SUIVI).premultiply(qBuste.setFromAxisAngle(Y, buste + (cap * .55 - buste) * coup));
      orienter(os.spine_01, q.premultiply(qPerso));
      if (geste.courbe && !xw) { os.spine_01.getWorldQuaternion(q); orienter(os.spine_01, q.premultiply(_q2.setFromAxisAngle(_vx.set(1, 0, 0).applyQuaternion(qPerso), COURBE * geste.courbe))); }   // accroupi : le buste penché, la tête droite
      if (xw) {
        _q2.copy(qPerso).multiply(q.setFromAxisAngle(X, ex.penche)).multiply(q.setFromAxisAngle(Y, ex.buste * Math.PI / 180)).multiply(ref.spine_01);
        os.spine_01.getWorldQuaternion(q); orienter(os.spine_01, q.slerp(_q2, xw));
      }
      orienter(os.Head, q.copy(qPerso).multiply(qDos.setFromAxisAngle(X, xw ? ex.penche * xw * .7 : 0)).multiply(ref.Head));
      lieu(os.spine_03, ancre);
      const placer = (x, y, z, out = prise) => out
        .set(x - REFERENCE[0], y - REFERENCE[1], z - REFERENCE[2] - recul * RECUL_MAX)
        .multiplyScalar(taille).applyQuaternion(qPerso).add(ancre);
      if (pose.garde) {
        // garde → coup : l'arme se couche, le tranchant (−Y) devant, et tourne autour du héros ; les mains suivent de plus près
        qGarde.setFromAxisAngle(Y, pose.garde[1] * Math.PI / 180).multiply(q.setFromAxisAngle(X, -pose.garde[0] * Math.PI / 180));
        qArme.setFromAxisAngle(Y, cap).multiply(q.setFromAxisAngle(X, -COUP.montee * Math.PI / 180)).multiply(q.setFromAxisAngle(Z, sens * Math.PI / 2));
        if (incline) qArme.premultiply(q.setFromAxisAngle(Z, -sens * INCLINE * (incline < 0 ? -UPPERCUT : incline === 2 ? UPPERCUT : 1)));   // 2 : vertical, de haut en bas   // diagonale : plan penché, haut au départ ; uppercut : presque vertical, bas au départ
        qArme.copy(qGarde.slerp(qArme, coup)).premultiply(qPerso);
        const m = pose.main, a = cap * .6, dos = (geste.derriere || 0) * coup;
        // élan du coup vertical : les mains montent au-dessus de la tête et l'arme bascule dans le dos
        if (dos) qArme.premultiply(q.copy(qPerso).multiply(qDos.setFromAxisAngle(X, -DOS_BASCULE * dos)).multiply(qDosInv.copy(qPerso).invert()));
        placer(m[0] + (Math.sin(a) * COUP.rayon - m[0]) * coup * (1 - dos),
          m[1] + (COUP.y + (incline === 2 ? 1.8 : incline * (incline < 0 ? 1.6 : 1)) * (1 - 2 * avance) * HAUT_DIAG - m[1]) * coup + DOS_HAUT * dos,
          m[2] + (Math.cos(a) * COUP.rayon - m[2]) * coup + (DOS_Z - m[2] - (Math.cos(a) * COUP.rayon - m[2]) * coup) * dos);
      } else {
        // canons ouverts : l'arme s'abaisse et la crosse descend, la culasse se présente à la main gauche
        const rp = geste.repos || 0;
        qArme.copy(qPerso).multiply(q.setFromAxisAngle(X, -recul * CABRE - ouvert * .3 + rp * REPOS_BAISSE));
        placer(pose.main[0] * (1 - REPOS_AXE * rp), pose.main[1] - ouvert * 5 - rp * REPOS_BAS, pose.main[2] + ouvert * 1.5 - rp * REPOS_RECUL);
      }
      const kc = xw || pose.garde ? 0 : geste.crosse || 0;   // coup de crosse : canon vers le ciel et en arrière, les mains lancées en avant
      if (kc > 0) {
        const long = arme.userData.grip2; placer(pose.main[0] + (long ? 4 : 1) * kc, pose.main[1] + (long ? 3 : 6) * kc, pose.main[2] + (long ? 13 : 9) * kc);
        qArme.slerp(_q2.copy(qPerso).multiply(q.setFromAxisAngle(Y, long ? .5 : .2)).multiply(q.setFromAxisAngle(X, long ? -2.15 : -1.5)), kc);
      }
      const rg = geste.range || 0, dos = AU_DOS(id);
      const ranger = (ou, k) => { if (k > 0) { placer(...ou, _rg); prise.lerp(_rg, k); } };
      if (rg > 0) { ranger(dos ? DOS : ETUI, rg); qArme.slerp(_q2.copy(qPerso).multiply(q.setFromAxisAngle(X, dos ? A_DOS : A_ETUI)), rg); }
      if (xw) {
        prise.lerp(depuisLesPieds(ex.main, taille, _rg), xw);
        _q2.copy(qPerso).multiply(q.setFromAxisAngle(Y, ex.arme[0] * RAD)).multiply(q.setFromAxisAngle(X, -ex.arme[1] * RAD)).multiply(q.setFromAxisAngle(Z, ex.arme[2] * RAD));
        qArme.slerp(_q2, xw);
      }
      saisir('r', taille);
      const g2 = rg > .3 ? null : arme.userData.grip2;   // en rangeant, la main gauche lâche
      if (g2) {
        g2.updateWorldMatrix(true, false); lieu(g2, prise);
        if (ouvert > 0) {
          prise.lerp(placer(...CEINTURE, main), lisse(r, .14, .34)).lerp(placer(...CULASSE, main), lisse(r, .42, .62));
          g2.updateWorldMatrix(true, false); prise.lerp(lieu(g2, main), lisse(r, .72, .86));
        }
        if (xw && ex.gauche) { prise.lerp(depuisLesPieds(ex.gauche, taille, _rg), xw); qArme.copy(qPerso); }   // elle lâche l'arme pour tenir la victime
        saisir('l', taille);
      } else if (pose.gauche) { const rp = pose.garde ? 0 : geste.repos || 0, [gx, gy, gz] = pose.gauche; placer(gx * (1 - REPOS_AXE * rp), gy - rp * REPOS_BAS, gz - rp * REPOS_RECUL); ranger([-ETUI[0], ETUI[1], ETUI[2]], rg); if (xw && ex.gauche) { prise.lerp(depuisLesPieds(ex.gauche, taille, _rg), xw); qArme.copy(qPerso); } saisir('l', taille); }
      else if (xw > .5 && ex.gauche) { prise.copy(depuisLesPieds(ex.gauche, taille, _rg)); saisir('l', taille); }   // arme tenue par ses deux bouts
      else if (incline === 2 && pose.garde && coup > .05) {   // coup vertical : la main gauche saisit le manche au-dessus de la droite
        prise.addScaledVector(main.set(0, 0, 1).applyQuaternion(qArme), DEUX_MAINS * taille); saisir('l', taille);
      }
    },
    restore() {
      if (!modifie) return;
      corriges.forEach((o, i) => o.quaternion.copy(avant[i])); modifie = false;
    },
  };
}
