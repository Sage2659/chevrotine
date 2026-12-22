// Mode mesure (?bench=1) : vague figée, 30 zombies qui tournent autour du joueur, 40 cadavres
// posés ; 2 s de mise en route (chargement des shaders) puis 10 s de mesure.
// Trois durées par image, chacune en moyenne et 95e centile :
//   processeur : personnages + effets + ordres de dessin, sans attendre la carte graphique ;
//   carte graphique : minuterie du pilote (chronoGpu.js), si le navigateur la donne ;
//   total : du début à la fin du travail de la carte graphique (lecture d'un pixel). C'est lui qu'on compare à 16,7 ms.
// Le processeur et la carte graphique travaillent en partie en même temps : le total n'est pas leur somme, et l'un ou l'autre
// sous 16,7 ms ne prouve pas que le jeu tient 60 images/s. Le total, qui les met bout à bout, le majore. Sans &combat=1, la
// simulation n'est pas comprise. Un autre onglet qui dessine gonfle le total : le fermer avant de mesurer.
// Résultat affiché et écrit dans la console :
//   bench: moyenne X ms, p95 Y ms, N images, style S, qualité Q
//   total X / Y ms · processeur … / … ms · carte graphique … / … ms (moyenne / p95)
// &combat=1 : la vraie simulation, comprise dans le total et donnée à part. 30 ennemis qui ne meurent pas attaquent un héros qui ne
//   meurt pas non plus, vise l'un après l'autre et tire sans arrêt à la pompe automatique, laser de niveau 3 ; 40 cadavres, 200 douilles.
//   &ralenti=1 en plus : tout se passe pendant un ralenti qui ne finit pas.
// Deux boucles : requestAnimationFrame (par défaut) ou manuelle (&manuel=1) qui enchaîne les
// images sans attendre l'écran (utile si la page est masquée et que rAF ne tourne pas).
import { ETYPES, WEAPONS } from '../sim/config.js';
import { stepGame } from '../sim/game.js';
import { LENT_S } from '../sim/ralenti.js';
import { clearRagdolls, groundAt, spawnRagdoll, updateRagdolls } from '../sim/ragdoll.js';

export const BENCH_ZOMBIES = 30, BENCH_CADAVRES = 40;

// Moyenne et 95e centile (méthode du rang supérieur) d'une liste de durées.
export function stats(samples) {
  const n = samples.length;
  if (!n) return { mean: 0, p95: 0, n: 0 };
  let s = 0; for (const v of samples) s += v;
  const tri = Float64Array.from(samples).sort();
  return { mean: s / n, p95: tri[Math.min(n - 1, Math.ceil(n * 0.95) - 1)], n };
}

// Prépare l'état : plus de vagues, 30 ennemis (15 zombies dont 3 rampants, 6 coureurs dont 2 rampants, 4 brutes,
// 5 cracheurs), 40 cadavres.
export function setupBench(state) {
  let g = 99; const rnd = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const p = state.player;
  state.inBreak = true; state.breakT = Infinity; state.toSpawn = 0;
  state.enemies.length = 0; clearRagdolls(state); state.bullets.length = 0; state.events.length = 0;
  state.benchFx = null;
  for (let i = 0; i < BENCH_ZOMBIES; i++) {
    const type = i < 15 ? 'zombie' : i < 21 ? 'runner' : i < 25 ? 'brute' : 'spitter', T = ETYPES[type];
    const crawl = i < 21 && i % 4 === 3, vite = type === 'runner';   // i = 3, 7, 11, 15, 19
    state.enemies.push({
      id: state.nextId++, type, x: p.x, y: p.y, r: T.r, hp: T.hp, max: T.hp, speed: T.speed,
      ang: 0, atkCd: 1, kvx: 0, kvy: 0, stagger: 0, dead: false, deathT: 0, anim: crawl ? 'crawl' : vite ? 'run' : 'walk', atkAnim: 0,
      armL: T.arms, armR: T.arms, legL: !crawl, legR: !(crawl && i % 8 === 3), headless: false, crawl, burn: 0, z0: 0,
      bench: { R: 90 + (i % 6) * 28 + rnd() * 10, a0: i / BENCH_ZOMBIES * Math.PI * 2 * 3, sp: crawl ? 28 : vite ? 160 : type === 'brute' ? 50 : 60 },
    });
  }
  for (let i = 0; i < BENCH_CADAVRES; i++) {
    const type = i % 7 === 0 ? 'brute' : i % 3 === 0 ? 'runner' : 'zombie', a = rnd() * Math.PI * 2, d = 70 + rnd() * 260;
    spawnRagdoll(state, { id: state.nextId++, type, x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * .6, ang: rnd() * 6.28, hitAng: rnd() * 6.28, r: ETYPES[type].r }, 'bullet');
  }
  for (let i = 0; i < 360; i++) updateRagdolls(state, 1 / 60);   // tombés et figés, en tas là où ils se touchent
  state.events.length = 0;
}

// Effets synthétiques du bench (événements au format de la simulation) :
export const BENCH_TIR_S = 0.2, BENCH_EXPL_S = 1.5;

// Place les ennemis sur leurs cercles au temps t (le joueur reste immobile et vise), et produit
// des effets : un tir toutes les 0,2 s (pistolet / fusil à pompe 8 plombs en alternance, balles
// visibles, impacts avec sang), une explosion de baril toutes les 1,5 s (+ 4 morts : taches),
// et dès la 1re image 200 taches au sol (file de décalques pleine pendant toute la mesure).
export function driveBench(state, dt) {
  state.time += dt;
  const p = state.player, t = state.time;
  p.moving = false;
  for (const e of state.enemies) {
    const b = e.bench, w = b.sp / b.R, a = b.a0 + w * t;
    e.x = p.x + Math.cos(a) * b.R; e.y = p.y + Math.sin(a) * b.R;
    e.ang = a + Math.PI / 2; e.z0 = groundAt(state, e.x, e.y);
  }
  const f = state.benchFx || (state.benchFx = { g: 7, tTir: 0, tExpl: 0.5, n: 0, plein: false });
  const rnd = () => (f.g = (f.g * 16807) % 2147483647) / 2147483647, ev = state.events;
  if (!f.plein) {
    f.plein = true;
    for (let i = 0; i < 200; i++) {
      const a = rnd() * 6.283, d = 40 + rnd() * 380;
      ev.push({ type: 'death', x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * .7, id: -1, etype: 'zombie', cause: 'bullet' });
    }
  }
  // balles en vol (compactage sur place)
  let k = 0;
  for (const b of state.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; if (b.life > 0) state.bullets[k++] = b; }
  state.bullets.length = k;
  f.tTir -= dt;
  if (f.tTir <= 0 && state.enemies.length) {
    f.tTir += BENCH_TIR_S; f.n++;
    const c = state.enemies[(f.n * 7) % state.enemies.length], dx = c.x - p.x, dy = c.y - p.y, dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx), pompe = f.n % 2 === 0, w = pompe ? WEAPONS.shotgun : WEAPONS.pistol, plombs = w.pellets;
    p.angle = ang;
    const sx = p.x + Math.cos(ang) * 22, sy = p.y + Math.sin(ang) * 22;
    for (let i = 0; i < plombs; i++) {
      const a = ang + (rnd() * 2 - 1) * w.spread;
      state.bullets.push({ x: sx, y: sy, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, dmg: w.dmg, kb: w.kb, life: Math.max(.05, (dist - 22) / w.speed) });
    }
    ev.push({ type: 'shot', x: sx, y: sy, weapon: w.id, ang });
    for (let i = 0; i < (pompe ? 4 : 1); i++) ev.push({ type: 'hit', x: c.x, y: c.y, id: c.id, etype: c.type, crawl: c.crawl, dmg: w.dmg, cause: pompe ? 'heavy' : 'bullet', ang });
  }
  f.tExpl -= dt;
  if (f.tExpl <= 0) {
    f.tExpl += BENCH_EXPL_S;
    const a = rnd() * 6.283, d = 120 + rnd() * 140, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * .7;
    ev.push({ type: 'explosion', x, y, radius: 125 });
    for (let i = 0; i < 4; i++) ev.push({ type: 'death', x: x + (rnd() - .5) * 120, y: y + (rnd() - .5) * 120, id: -1, etype: 'zombie', cause: 'explosion' });
  }
}

// Mode combat : une image de vraie simulation. Les 30 ennemis vont droit au héros ; ils se bousculent, reculent et reviennent.
export const BENCH_DOUILLES = 200;
const CMD = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, fire: true, weaponIndex: null };
export function setupCombat(state) {
  setupBench(state);
  const p = state.player, a = state.arsenal.autoshotgun;
  for (const e of state.enemies) { e.hp = e.max = 1e9; e.shootCd = 1; e.perduT = 0; const b = e.bench; e.x = p.x + Math.cos(b.a0) * b.R; e.y = p.y + Math.sin(b.a0) * b.R; }
  state.chien = null;   // il mangerait les rampants de la mesure
  a.unlocked = true; p.weapon = 'autoshotgun'; state.laser.niveau = 3; state.laser.actif = true; state.pickupT = Infinity; state.benchTirs = 0;
  // 200 douilles : autant de tirs, tout autour, que le rendu lit à la première image
  for (let i = 0; i < BENCH_DOUILLES; i++) state.events.push({ type: 'shot', x: p.x + Math.cos(i) * (30 + i), y: p.y + Math.sin(i) * (30 + i), ang: i, weapon: 'autoshotgun' });
}
export function driveCombat(state, dt, ralenti = false) {
  const p = state.player, n = state.enemies.length, e = n ? state.enemies[Math.floor(state.time * 2.5) % n] : p;
  p.hp = 100; state.arsenal.autoshotgun.ammo = WEAPONS.autoshotgun.max; CMD.aimX = e.x; CMD.aimY = e.y;
  if (ralenti) state.ralentiT = LENT_S / 4;         // toujours en plein ralenti
  stepGame(state, CMD, dt);
  if (state.arsenal.autoshotgun.ammo < WEAPONS.autoshotgun.max) state.benchTirs++;
}

// opts : { state, frame(dt) (synchro + rendu), gpuSync(), chrono (chronoGpu.js, facultatif), manuel, combat, ralenti, info: () => ({style, qualite}), afficher(msg) }
export function runBench(opts) {
  const { state, frame, gpuSync, manuel, afficher, chrono, combat, ralenti } = opts;
  const echauffement = opts.warmup ?? 2, duree = opts.duration ?? 10;
  (combat ? setupCombat : setupBench)(state);
  const samples = [], cpu = [], sim = [], gpu = [], intervalles = [];
  let t = 0, dernier = null;
  afficher('Mesure en cours… (2 s de mise en route puis 10 s)');

  function uneImage(dt) {
    t += dt;
    const garder = t > echauffement, s0 = performance.now();
    if (combat) driveCombat(state, dt, ralenti); else driveBench(state, dt);
    const pas = combat ? performance.now() - s0 : 0;
    if (chrono) { chrono.relever(gpu); chrono.debut(); }
    const t0 = performance.now();
    frame(dt);
    const t1 = performance.now();
    if (chrono) chrono.fin(garder);
    gpuSync();
    if (garder) { samples.push(performance.now() - t0 + pas); cpu.push(t1 - t0); if (combat) sim.push(pas); }
    return t >= echauffement + duree;
  }
  async function conclure() {
    // les derniers résultats de la carte graphique arrivent après la dernière image
    for (let i = 0; chrono && chrono.attente() && i < 20; i++) { gpuSync(); await new Promise(r => setTimeout(r, 10)); chrono.relever(gpu); }
    const s = stats(samples), c = stats(cpu), g = gpu.length ? stats(gpu) : null, i = opts.info(), it = stats(intervalles);
    const ligne = `bench: moyenne ${s.mean.toFixed(2)} ms, p95 ${s.p95.toFixed(2)} ms, ${s.n} images, style ${i.style}, qualité ${i.qualite}`;
    const paire = x => `${x.mean.toFixed(2)} / ${x.p95.toFixed(2)} ms`;
    const detail = `total ${paire(s)} · processeur ${paire(c)} · carte graphique ${g ? paire(g) : 'non mesurable ici'}${combat ? ` · simulation ${paire(stats(sim))}` : ''} (moyenne / p95)`;
    const extra = manuel ? 'boucle manuelle' : `boucle rAF, intervalle moyen ${it.mean.toFixed(2)} ms (${(1000 / (it.mean || 1)).toFixed(0)} i/s)`;
    console.log(`${ligne} — ${extra}, ${i.largeur}×${i.hauteur} px CSS, pixelRatio ${i.pixelRatio}\n${detail}`);
    afficher(`${ligne}\n${detail}\n${extra}`);
    return { ...s, cpu: c, gpu: g, sim: combat ? stats(sim) : null, vivants: state.enemies.length, cadavres: state.corpses.length, tirs: state.benchTirs || 0, intervalle: it.mean, ...i, manuel: !!manuel };
  }

  return new Promise((resolve, reject) => {
    const echec = e => { afficher(`Mesure interrompue : ${e.message}`); console.error(e); reject(e); };
    if (manuel) {
      // Boucle manuelle : temps réel mesuré, cédée au navigateur entre deux images (MessageChannel,
      // non bridé dans un onglet masqué contrairement à setTimeout).
      const canal = new MessageChannel();
      let precedent = performance.now();
      canal.port1.onmessage = () => {
        try {
          const now = performance.now(), dt = Math.min(0.05, Math.max(1 / 240, (now - precedent) / 1000));
          precedent = now;
          if (uneImage(dt)) { canal.port1.close(); resolve(conclure()); } else canal.port2.postMessage(0);
        } catch (e) { echec(e); }
      };
      canal.port2.postMessage(0);
    } else {
      const boucle = now => {
        try {
          if (dernier !== null) { const d = now - dernier; if (t > echauffement) intervalles.push(d); }
          const dt = dernier === null ? 1 / 60 : Math.min(0.05, (now - dernier) / 1000);
          dernier = now;
          if (uneImage(dt)) resolve(conclure()); else requestAnimationFrame(boucle);
        } catch (e) { echec(e); }
      };
      requestAnimationFrame(boucle);
    }
  });
}
