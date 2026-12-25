// Démarche du héros : de vrais appuis. Chaque pied se pose, reste planté au sol pendant que le corps passe au-dessus, puis se
// relève pour le pas suivant ; les jambes suivent par IK. Le bassin a son propre cap (capBassin), le buste suit la visée
// (aimPose.js) : on court dans un sens et on tire dans un autre. À l'arrêt, il se replace par petits pas.
//
// createDemarche(object3D, osDe, mesures) → { avancer(dt, etat), bassin(), jambes(), pieds } ; mesures : mesurer(scene, clip).
//   avancer(dt, { x, z, cap, dx, dz, marche, accroupi, plie }) : une image ; dx, dz : chemin parcouru ; cap : celui du bassin
//     (rad, dans la simulation) ; plie : de combien il est déjà baissé ; renvoie { baisse, penche, px, pz } : de combien descendre
//     encore le corps, et l'inclinaison du buste (rad) vers (px, pz) ;
//   bassin() : tourne le bassin, avant la pose de visée ; restaurer() : le remet, avant le mixer ; jambes() : après elle.
// Unités : celles du jeu. Repère des pieds : a vers l'avant du bassin, g vers sa gauche.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { orienter, solveTwoBone } from './aimPose.js';

const M = 36;                                      // unités par mètre du personnage (packs.js : scale)
const DEG = Math.PI / 180, TAU = Math.PI * 2;
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const lisse = (x, a, b) => { const t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

// Longueur d'une foulée (deux pas, en m) selon la vitesse (m/s), relevée sur la vidéo de référence : 3 m/s à 1,96 foulée/s,
// 3,9 à 2,01, 5,2 de côté à 2,93, 6 à 1,96, 7 à 2,26 ; accroupi, 2 à 1,53.
const FOULEES = [[0, .8], [2, 1.31], [3, 1.53], [3.9, 1.94], [5.2, 2.25], [6, 3], [7, 3.09]], FOULEE_COTE = 1.77, FOULEE_BAS = 1.31;
// Jambes plus lentes que sur la vidéo (demandé le 24/12) : des foulées LENT fois plus longues, donc une cadence LENT fois plus basse à la même
// vitesse. Le pied reste au sol une part plus courte du cycle, pour ne pas dépasser la portée de la jambe.
export const LENT = 1.25;
export function foulee(vitesse, avant = 1, accroupi = false) {
  const v = vitesse / M; let L = FOULEES[FOULEES.length - 1][1];
  for (let i = 1; i < FOULEES.length; i++) if (v < FOULEES[i][0]) { const [a, la] = FOULEES[i - 1], [b, lb] = FOULEES[i]; L = mix(la, lb, (v - a) / (b - a)); break; }
  const k = lisse(avant, .3, .85), course = lisse(v, 2.4, 5);
  L = accroupi ? Math.min(L, FOULEE_BAS) : mix(Math.min(L, FOULEE_COTE), L, k);
  return {
    L: L * LENT * M,                                      // unités
    appui: accroupi ? .56 : mix(.54, mix(.34, .3, k), course),           // part du cycle où un pied est au sol : sous .5, il court (les deux décollent)
    leve: accroupi ? 4.5 : mix(3.5, mix(6, 10, k), course),              // hauteur du pied au passage
    rebond: accroupi ? -.5 : mix(-.7, 1.7, course),                      // en marchant, il est au plus haut sur sa jambe d'appui ; en courant, au plus bas
    penche: accroupi ? 0 : mix(.03, mix(.07, .1, k), course), course,
  };
}

// Cap voulu du bassin. marche : direction du déplacement, ou null à l'arrêt. Il court droit devant lui tant que la visée reste à
// moins de TORSION de sa route, le buste tourné ; au-delà, le bassin rattrape la visée et ses jambes croisent, ou reculent.
// À l'arrêt il ne pivote que si la visée s'écarte de plus de TORSION, et s'aligne alors.
export const TORSION = 60 * DEG;
const HYST = 6 * DEG, BIAIS = 20 * DEG, TOURNE = 9, ALIGNE = 6 * DEG;
export function capBassin(etat, visee, marche, dt) {
  if (etat.cap === undefined) { etat.cap = visee; etat.devant = true; etat.pivote = false; return visee; }
  let but = etat.cap;
  if (marche !== null) {
    const rel = angle(marche - visee); etat.devant = Math.abs(rel) < TORSION + (etat.devant ? HYST : -HYST); etat.pivote = false;
    but = etat.devant ? marche : visee + BIAIS * Math.sin(2 * rel);
  } else {
    const e = Math.abs(angle(visee - etat.cap)); if (e > TORSION) etat.pivote = true; else if (e < ALIGNE) etat.pivote = false;
    if (etat.pivote) but = visee;
  }
  return etat.cap = angle(etat.cap + angle(but - etat.cap) * (1 - Math.exp(-TOURNE * dt)));
}

// Longueurs des jambes et orientation d'un pied à plat, pointe devant, lues sur la première image du clip d'attente (une fois par modèle).
const lues = new WeakMap();
export function mesurer(scene, clip) {
  if (lues.has(scene)) return lues.get(scene);
  const o = clone(scene), m = new THREE.AnimationMixer(o), v = n => { const b = o.getObjectByName(n); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
  let r = null;
  if (clip && ['thigh', 'calf', 'foot', 'ball'].every(n => o.getObjectByName(n + '_l') && o.getObjectByName(n + '_r')) && o.getObjectByName('pelvis')) {
    m.clipAction(clip).play(); m.update(0); o.updateMatrixWorld(true); r = { hanche: (v('thigh_l').y + v('thigh_r').y) / 2, avant: (v('thigh_l').z + v('thigh_r').z) / 2 };   // avant : où sont ses hanches, devant ou derrière son point au sol
    for (const c of ['l', 'r']) {
      const h = v('thigh_' + c), g = v('calf_' + c), p = v('foot_' + c), b = v('ball_' + c), q = o.getObjectByName('foot_' + c).getWorldQuaternion(new THREE.Quaternion());
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(b.x - p.x, b.z - p.z)));
      r[c] = { long: h.distanceTo(g) + g.distanceTo(p), cheville: p.y, plante: Math.hypot(b.x - p.x, b.z - p.z), plat: q };
    }
    m.stopAllAction(); m.uncacheRoot(o);
  }
  lues.set(scene, r); return r;
}

const ECART = 3.4;                                 // demi-écart des deux pieds en marche
const POUSSE = [1.6, 4], DEPASSE = .45;            // en avant, la foulée pousse derrière lui plus qu'elle ne va chercher devant (en marchant, en courant) ; part de l'élan du pied au-delà de son appui
const REPOS = { l: { a: 5, g: 5.2, cap: 8 * DEG }, r: { a: -5.5, g: -5.4, cap: -32 * DEG } };          // à l'arrêt : pied gauche devant, comme un tireur
const REPOS_BAS = { l: { a: 8, g: 5, cap: 4 * DEG }, r: { a: -8, g: -5, cap: -22 * DEG } };
const GLISSADE = { l: { a: 9, g: 6, y: 0, assiette: 0, cap: 10 * DEG }, r: { a: 27, g: -4, y: 3, assiette: -.75, cap: -8 * DEG }, penche: .5 };
const PAS_S = .24, PAS_LEVE = 3.6, PAS_LOIN = 4.5, PAS_ANGLE = 32 * DEG;   // un pas de replacement : durée, hauteur, écart de position ou d'angle qui le déclenche
const ARRET_S = .12, PORTEE = 20, SAUT = 60;                      // un pied planté ne reste pas plus loin que PORTEE du corps ; au-delà de SAUT dans une image, il a été déplacé d'un coup
const _c = new THREE.Vector3(), _pole = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export function createDemarche(object3D, osDe, mesures) {
  const ech = object3D.scale.x, noms = ['l', 'r'], qBassin = new THREE.Quaternion(); let bassinTourne = false;
  const levee = (c, as) => as > 0 ? mesures[c].plante * ech * Math.sin(as) : 0;   // la cheville monte quand il est sur la pointe
  // Un pied : place dans le monde (x, z), hauteur de la cheville en plus de celle d'un pied à plat (y), cap et assiette (rad, + : pointe
  // en bas) ; pose : planté ; sinon en l'air depuis (a0, g0, cap0) dans le repère du bassin. dy, da : ce qui reste à résorber de la
  // hauteur et de l'assiette quand il change d'état, pour qu'il ne saute pas.
  const pied = () => ({ x: 0, z: 0, y: 0, cap: 0, assiette: 0, pose: true, u: 0, a0: 0, g0: 0, cap0: 0, dy: 0, da: 0 });
  const pieds = { l: pied(), r: pied() };
  let glisse = 0, pret = false, enMarche = false, p = 0, v = 0, baisse = 0, rebond = 0, penche = 0, px = 1, pz = 0, sens = 1, cap = 0, foul = foulee(0), vrille = 0, roulis = 0, vx = 0, vz = 0, mx = 1, mz = 0, immobile = 0, ici = { x: 0, z: 0 };

  const rel = f => { const dx = f.x - ici.x, dz = f.z - ici.z; return [dx * Math.cos(cap) + dz * Math.sin(cap), dx * Math.sin(cap) - dz * Math.cos(cap)]; };
  const poser = (f, a, g) => { f.x = ici.x + a * Math.cos(cap) + g * Math.sin(cap); f.z = ici.z + a * Math.sin(cap) - g * Math.cos(cap); };
  const decoller = f => { const [a, g] = rel(f); f.a0 = a; f.g0 = g; f.cap0 = angle(f.cap - cap); f.pose = false; f.u = 0; };
  function placerTout(repos) { for (const c of noms) { const f = pieds[c]; Object.assign(f, pied()); poser(f, repos[c].a, repos[c].g); f.cap = cap - repos[c].cap; } v = baisse = rebond = penche = 0; enMarche = false; pret = true; }

  // Assiette d'un pied dans le cycle. En avant : talon d'abord, puis la pointe pousse et traîne derrière ; de côté ou à reculons : sur l'avant du pied.
  const PROFIL = {
    solDevant: s => -.22 * (1 - lisse(s, 0, .2)) + .68 * lisse(s, .5, 1), airDevant: u => mix(mix(.68, 1.02, lisse(u, 0, .28)), -.22, lisse(u, .3, .92)),
    solCote: s => .3 * (1 - lisse(s, 0, .25)) + .26 * lisse(s, .65, 1), airCote: u => mix(.26, .3, u),
  };

  return {
    pieds,
    get phase() { return p; },
    get vitesse() { return v; },
    oublier() { pret = false; glisse = 0; },
    avancer(dt, e) {
      const dist = Math.hypot(e.dx, e.dz), repos = e.accroupi || e.plie > 6 ? REPOS_BAS : REPOS;
      cap = e.cap; { const h = mesures.avant * ech; ici = { x: e.x + h * Math.cos(cap), z: e.z + h * Math.sin(cap) }; }   // tout se compte depuis ses hanches, pas depuis son point au sol
      if (!pret || dist > SAUT) placerTout(repos);
      // la glissade (sim/glisse.js) : assis sur ses talons, une jambe tendue devant lui, l'autre repliée, le buste en arrière
      if (e.glisse) {
        glisse += (1 - glisse) * (1 - Math.exp(-26 * dt)); const k = 1 - Math.exp(-30 * dt);
        for (const c of noms) { const f = pieds[c], [a, g] = rel(f), q = GLISSADE[c]; f.pose = false; poser(f, mix(Math.max(-10, a), q.a, k), mix(g, q.g, k)); f.cap = cap + mix(angle(f.cap - cap), -q.cap, k); f.y += (q.y - f.y) * k; f.assiette += (q.assiette - f.assiette) * k; f.dy = f.da = 0; }
        v = dist / Math.max(dt, 1e-3); enMarche = false; baisse *= Math.exp(-20 * dt); vrille *= Math.exp(-20 * dt); roulis *= Math.exp(-20 * dt); px = Math.cos(cap); pz = Math.sin(cap); penche = -GLISSADE.penche * glisse; rebond = 0;
        return { baisse, penche, px, pz };
      }
      if (glisse) { glisse = 0; for (const c of noms) decoller(pieds[c]); }
      // contre un mur, il avance une image sur deux : il garde son pas tant qu'il n'est pas arrêté depuis ARRET_S
      immobile = dist > 1e-4 ? 0 : immobile + dt; const marche = !!e.marche && (enMarche ? immobile < ARRET_S : dist > 1e-4), amorti = 1 - Math.exp(-12 * dt);
      if (dt > 0) v += ((marche ? dist / dt : 0) - v) * (marche ? amorti : 1 - Math.exp(-20 * dt));
      let av = 1, ga = 0;
      if (marche) {
        const k = enMarche ? 1 - Math.exp(-30 * dt) : 1; vx = mix(vx, e.dx, k); vz = mix(vz, e.dz, k); const n = Math.hypot(vx, vz); if (n > 1e-5) { mx = vx / n; mz = vz / n; }
        av = mx * Math.cos(cap) + mz * Math.sin(cap); ga = mx * Math.sin(cap) - mz * Math.cos(cap); if (av * sens < -.2) sens = -sens;
      }
      const devant = lisse(av, .1, .8);

      if (marche) {
        foul = foulee(v, av, e.accroupi);
        if (!enMarche) {                             // il part : du pied déjà en l'air, sinon de celui qui est le plus en arrière
          const air = noms.find(c => !pieds[c].pose); for (const c of noms) if (!pieds[c].pose) decoller(pieds[c]);
          const recul = c => { const [a, g] = rel(pieds[c]); return a * av + g * ga; };
          const k = air || (recul('l') < recul('r') ? 'l' : 'r'); p = foul.appui + (k === 'l' ? 0 : .5) + 1e-6;
        }
        p = (p + dist / foul.L) % 1;
      }
      const L = foul.L, D = foul.appui, force = mix(.65, 1, foul.course), pousse = e.accroupi ? 0 : mix(...POUSSE, foul.course) * devant;
      for (const c of noms) {
        const f = pieds[c], cote = c === 'l' ? 1 : -1, y1 = f.y, as1 = f.assiette; let y = 0, as = 0, change = marche !== enMarche;
        if (marche) {
          const q = (p + (c === 'l' ? 0 : .5)) % 1;
          if (q < D) {                               // au sol : planté
            const s = q / D; as = force * mix(PROFIL.solCote(s), PROFIL.solDevant(s), devant);
            if (!f.pose) f.pose = change = true;
          } else {                                   // en l'air : il quitte le sol et le retrouve à la vitesse du sol, sans glisser
            if (f.pose) decoller(f);
            const u = (q - D) / (1 - D), u2 = u * u, u3 = u2 * u, h01 = 3 * u2 - 2 * u3, t = -L * (1 - D) * (u3 - 2 * u2 + u + (u3 - u2) * DEPASSE), bout = L * D / 2;
            // deux lignes de pas de part et d'autre de la route : de côté, un pied passe devant l'autre
            const ba = -cote * ECART * ga * sens, bg = cote * ECART * Math.max(.25, Math.abs(av));
            poser(f, mix(f.a0, av * bout + ba - pousse, h01) + av * t, mix(f.g0, ga * bout + bg, h01) + ga * t);
            const vers = borne(angle(Math.atan2(ga, av) + (sens < 0 ? Math.PI : 0)), -50 * DEG, 50 * DEG) * .7 + cote * 5 * DEG;
            f.cap = cap - mix(-f.cap0, vers, lisse(u, .1, .9));
            as = force * mix(PROFIL.airCote(u), PROFIL.airDevant(u), devant); y = foul.leve * Math.sin(Math.PI * Math.pow(u, .8));
          }
        } else if (!f.pose) {                        // il s'arrête ou se replace : le pied rejoint sa place
          if (enMarche) decoller(f);
          f.u = Math.min(1, f.u + dt / PAS_S);
          const w = lisse(f.u, 0, 1), r = repos[c]; poser(f, mix(f.a0, r.a, w), mix(f.g0, r.g, w)); f.cap = cap + mix(f.cap0, -r.cap, w);
          y = PAS_LEVE * Math.sin(Math.PI * f.u); as = .3 * Math.sin(Math.PI * f.u) * (1 - f.u);
          if (f.u >= 1) f.pose = true;
        }
        y += levee(c, as);
        if (change) { f.dy = y1 - y; f.da = as1 - as; }
        const k = Math.exp(-22 * dt); f.dy *= k; f.da *= k; f.y = y + f.dy; f.assiette = as + f.da;
        if (f.pose) {                                // jamais plus loin que la jambe
          const [a, g] = rel(f), d = Math.hypot(a, g), max = PORTEE + pousse; if (d > max) poser(f, a * max / d, g * max / d);
        }
      }
      if (!marche && noms.every(c => pieds[c].pose)) {   // un pied à la fois, le plus mal placé d'abord
        let pire = null, max = 1;
        for (const c of noms) { const f = pieds[c], r = repos[c], [a, g] = rel(f), k = Math.max(Math.hypot(a - r.a, g - r.g) / PAS_LOIN, Math.abs(angle(f.cap - cap + r.cap)) / PAS_ANGLE); if (k > max) { max = k; pire = f; } }
        if (pire) decoller(pire);
      }
      enMarche = marche;

      // le corps : au plus bas au milieu de l'appui, au plus haut entre deux ; assez bas pour que les jambes atteignent leurs appuis
      const cycle = Math.cos(2 * TAU * (p - D / 2)), hanche = mesures.hanche * ech - e.plie; let but = !marche ? 0 : e.accroupi ? -2.4 : .6 + foul.course * .8;   // accroupi : un rien plus haut, le genou arrière frôle le sol
      for (const c of noms) if (pieds[c].pose) {
        const [a, g] = rel(pieds[c]), R = mesures[c].long * ech * .985, d = Math.hypot(a, g - (c === 'l' ? 1 : -1) * 3.1);
        but = Math.max(but, hanche - (mesures[c].cheville * ech + pieds[c].y + Math.sqrt(Math.max(9, R * R - d * d))));
      }
      baisse += (but - baisse) * (1 - Math.exp(-24 * dt));
      const bal = marche ? 1 : 0; vrille += (-bal * foul.course * .16 * Math.cos(TAU * p) * av - vrille) * amorti; roulis += (bal * .05 * Math.sin(TAU * p) - roulis) * amorti;
      penche += ((marche ? foul.penche * lisse(v / M, 1, 4.5) * (av < 0 ? .5 : 1) : 0) - penche) * (1 - Math.exp(-9 * dt));
      if (marche) { px = mix(px, mx, amorti); pz = mix(pz, mz, amorti); }
      rebond += ((marche ? foul.rebond * cycle : 0) - rebond) * (1 - Math.exp(-40 * dt));
      return { baisse: baisse + rebond, penche, px, pz };
    },
    // Le bassin accompagne la foulée : la hanche de la jambe qui part avance et descend un peu.
    bassin() {
      const b = osDe('pelvis'); qBassin.copy(b.quaternion); bassinTourne = true;
      object3D.updateMatrixWorld(true); object3D.getWorldQuaternion(_q2);
      b.getWorldQuaternion(_q).premultiply(_q3.setFromAxisAngle(Y, vrille)).premultiply(_q3.setFromAxisAngle(_v.copy(Z).applyQuaternion(_q2), roulis)); orienter(b, _q);
    },
    restaurer() { if (bassinTourne) { osDe('pelvis').quaternion.copy(qBassin); bassinTourne = false; } },
    jambes() {
      object3D.updateMatrixWorld(true); const sol = object3D.position.y;
      for (const c of noms) {
        const f = pieds[c], h = osDe('thigh_' + c), g = osDe('calf_' + c), os = osDe('foot_' + c), rc = Math.PI / 2 - f.cap, rb = Math.PI / 2 - cap, m = rb + angle(rc - rb) * .55;
        if (h.scale.x === 0) continue;               // jambe perdue
        _c.set(f.x, sol + mesures[c].cheville * ech + f.y, f.z);
        solveTwoBone(h, g, os, _c, _pole.set(Math.sin(m), .12 + 1.5 * glisse, Math.cos(m)));   // le genou devant, entre le bassin et la pointe du pied
        orienter(os, _q.setFromAxisAngle(Y, rc).multiply(_q2.setFromAxisAngle(X, f.assiette)).multiply(mesures[c].plat));
      }
    },
  };
}
