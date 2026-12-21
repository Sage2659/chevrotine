// Affichage tête haute (DOM) : santé, vague, score et record, combo, barre d'armes, visée laser, bords assombris au ralenti,
// compteur d'images (F3). En ville : nom de la rue et mention des sources de la carte. Le DOM n'est touché
// que lorsqu'une valeur affichée change. Viseur, bannières et minicarte : overlay.js. Le bas de l'écran (18 px) est réservé à la mention de la carte.
import { WEAPONS, WEAPON_LIST } from '../sim/config.js';
import { COMBO_WINDOW, comboMult } from '../sim/score.js';
import { findStreet } from '../sim/city.js';
import { LENT } from '../sim/ralenti.js';
import { createRecords } from '../records.js';

// Mention exigée par les licences des données : toujours lisible en ville, au-dessus des écrans de pause et de fin.
export const ATTRIBUTION = 'Carte © contributeurs OpenStreetMap · bâtiments IGN BD TOPO';
const RUE_S = .4;                                    // s entre deux recherches du nom de la rue
const STYLE = `
  .hud-pan, .hud-armes, .hud-arme { z-index: 1; }
  .hud-pan { position: fixed; box-sizing: border-box; background: rgba(12,13,16,.72); border-radius: 8px; padding: 6px 12px; font: 600 13px "Segoe UI",system-ui,sans-serif; color: #c3c8d2; text-shadow: none; }
  .hud-pan b { font-weight: 800; color: #fff; }
  .hud-sante { left: 14px; top: 14px; width: 250px; height: 50px; }
  .hud-tete { display: flex; justify-content: space-between; align-items: baseline; line-height: 18px; }
  .hud-tete span { font-weight: 700; font-size: 12px; }
  .hud-jauge { height: 14px; margin-top: 4px; background: #2a2c33; border-radius: 5px; overflow: hidden; }
  .hud-jauge > i { display: block; height: 100%; border-radius: 5px; transition: width .15s; }
  .hud-rue { left: 14px; top: 70px; max-width: 250px; height: 28px; padding: 0 12px; line-height: 28px; display: none; color: #e9ecf2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hud-rue::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 8px; border-radius: 50%; background: #ffb347; vertical-align: 1px; }
  .hud-mention { position: fixed; z-index: 4; right: 12px; bottom: 3px; display: none; font: 600 11px/14px "Segoe UI",system-ui,sans-serif; color: rgba(225,229,236,.85); text-shadow: 0 0 3px #000, 0 1px 2px #000; }
  .hud-vague { left: 50%; top: 14px; width: 220px; height: 50px; margin-left: -110px; text-align: center; line-height: 16px; }
  .hud-vague b { display: block; font-size: 21px; line-height: 23px; color: #ffb347; }
  .hud-score { right: 14px; top: 52px; width: 220px; height: 50px; }
  .hud-score .hud-tete b { font-size: 23px; line-height: 23px; }
  .hud-record { text-align: right; color: #7fd17f; line-height: 16px; }
  .hud-combo { right: 14px; top: 108px; width: 220px; height: 42px; display: none; text-align: right; }
  .hud-combo b { font-size: 19px; line-height: 22px; }
  .hud-combo div { height: 5px; background: #2a2c33; margin-top: 3px; }
  .hud-combo i { display: block; height: 100%; background: #ffd24a; }
  .hud-son { right: 14px; top: 156px; display: none; }
  .hud-armes { position: fixed; left: 14px; right: 14px; bottom: 20px; display: flex; justify-content: center; gap: 4px; font: 800 10px/11px "Segoe UI",system-ui,sans-serif; text-shadow: none; }
  .hud-case { position: relative; box-sizing: border-box; flex: 0 1 88px; min-width: 0; height: 60px; border-radius: 8px; border: 2px solid transparent; background: rgba(12,13,16,.82); color: #e9ecf2; display: none; flex-direction: column; align-items: center; justify-content: flex-end; padding: 0 0 5px; text-align: center; }
  .hud-case.vue { display: flex; } .hud-case.courante { border-color: #ff9f2e; background: rgba(92,58,20,.82); }
  .hud-case.vide { color: #7a808c; } .hud-case.prochaine { color: #969ca9; font-weight: 700; }
  .hud-case u { position: absolute; left: 5px; top: 2px; text-decoration: none; color: #9aa0ad; font-weight: 700; }
  .hud-case span { flex: 1; display: flex; align-items: center; padding-top: 11px; letter-spacing: -.1px; }
  .hud-case b { font-size: 15px; line-height: 17px; color: #ffd27a; white-space: nowrap; } .hud-case.vide b { color: #e8473b; } .hud-case.prochaine b { font-size: 11px; color: #b9bfcc; white-space: nowrap; }
  .hud-arme { position: fixed; left: 0; right: 0; bottom: 84px; text-align: center; font: 800 14px "Segoe UI",system-ui,sans-serif; color: #ffb347; text-shadow: 0 1px 3px #000, 0 0 6px #000; }
  .hud-laser { position: fixed; z-index: 1; left: 50%; bottom: 106px; transform: translateX(-50%); padding: 2px 10px; border-radius: 6px; background: rgba(12,13,16,.72); font: 700 11px/16px "Segoe UI",system-ui,sans-serif; color: #ff9d94; white-space: nowrap; display: none; }
  .hud-laser::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: #ff2a2a; box-shadow: 0 0 6px 1px #ff2a2a; vertical-align: 1px; }
  .hud-laser.eteint { color: #a6acb8; } .hud-laser.eteint::before { background: #555b68; box-shadow: none; }
  #hud-ips { position: fixed; right: 12px; bottom: 90px; font: 13px monospace; color: #cfe; background: rgba(0,0,0,.55); padding: 4px 8px; border-radius: 4px; display: none; }
  #hud-bords { position: fixed; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at center, transparent 48%, rgba(0,0,0,.22) 100%); box-shadow: inset 0 0 150px 60px rgba(0,0,0,.32); transition: opacity .12s; }
  #hud-voile { position: fixed; inset: 0; pointer-events: none; opacity: 0; box-shadow: inset 0 0 140px 40px rgba(170,0,0,.85); transition: opacity .25s; }
  #hud-voile.faible { animation: hud-pouls 1.05s ease-in-out infinite alternate; }
  @keyframes hud-pouls { from { opacity: .22; } to { opacity: .5; } }
`;

const nombre = v => Math.round(v).toLocaleString('fr-FR');
// Touche de sélection directe de la i-ème arme (ancien:437).
export const toucheArme = i => String(i + 1);

// Bloc « vague » : [titre, détail].
export function texteVague(state) {
  const titre = state.wave ? `VAGUE ${state.wave}` : 'PRÉPAREZ-VOUS';
  if (state.inBreak) return [titre, Number.isFinite(state.breakT) ? `Prochaine vague dans ${Math.max(0, Math.ceil(state.breakT))} s` : ''];
  const n = state.enemies.length + state.toSpawn;
  return [titre, n > 1 ? `${n} ennemis restants` : `${n} ennemi restant`];
}

// Cases de la barre d'armes : armes débloquées, puis la prochaine à débloquer avec son score.
export function barreArmes(state) {
  const out = [];
  let prochaine = false;
  WEAPON_LIST.forEach((w, i) => {
    const libre = state.arsenal[w.id].unlocked;
    if (!libre && prochaine) return;
    if (!libre) prochaine = true;
    out.push({ id: w.id, nom: w.short, touche: toucheArme(i), prochaine: !libre, score: w.unlock });
  });
  return out;
}

// opts.records : meilleurs scores (records.js), lus seulement. manette() : la manette est le dernier appareil utilisé.
// montrer(oui) : caché derrière le menu principal. reset() : nouvelle partie.
export function createHud(root, opts = {}) {
  const st = document.createElement('style'); st.textContent = STYLE; document.head.appendChild(st);
  root.textContent = '';
  root.style.whiteSpace = 'normal';
  const el = (cls, parent = root, tag = 'div') => { const d = document.createElement(tag); if (cls) d.className = cls; parent.appendChild(d); return d; };
  const texte = (t, parent, tag) => { const d = el('', parent, tag); d.textContent = t; return d; };

  const sante = el('hud-pan hud-sante'), santeT = el('hud-tete', sante); texte('SANTÉ', santeT, 'span');
  const pv = texte('', santeT, 'b'), jauge = el('', el('hud-jauge', sante), 'i');
  const rue = el('hud-pan hud-rue'), mention = el('hud-mention'); mention.textContent = ATTRIBUTION;
  const vague = el('hud-pan hud-vague'), vagueTitre = texte('', vague, 'b'), vagueDetail = texte('', vague, 'span');
  const blocScore = el('hud-pan hud-score'), scoreT = el('hud-tete', blocScore); texte('SCORE', scoreT, 'span');
  const score = texte('', scoreT, 'b'), recordEl = el('hud-record', blocScore);
  const combo = el('hud-pan hud-combo'), comboTexte = texte('', combo, 'b'), comboJauge = el('', el('', combo), 'i');
  const son = el('hud-pan hud-son'); son.textContent = 'SON COUPÉ (M)'; son.style.display = 'none';
  const laser = el('hud-laser'), nomArme = el('hud-arme'), barre = el('hud-armes');
  const cases = new Map(WEAPON_LIST.map((w, i) => {
    const n = el('hud-case', barre); texte(toucheArme(i), n, 'u');
    return [w.id, { n, nom: texte('', n, 'span'), val: texte('', n, 'b') }];
  }));

  const ips = document.createElement('div'); ips.id = 'hud-ips'; document.body.appendChild(ips);
  const bords = document.createElement('div'); bords.id = 'hud-bords'; document.body.appendChild(bords);   // avant le voile rouge : dessous
  const voile = document.createElement('div'); voile.id = 'hud-voile'; document.body.appendChild(voile);

  // Écrit seulement si la valeur a changé ; `val` évite aussi de remettre en forme un nombre inchangé.
  const cache = {};
  const change = (cle, val) => { if (cache[cle] === val) return false; cache[cle] = val; return true; };
  const poser = (cle, noeud, v, prop = 'textContent') => { if (change(cle, v)) noeud[prop] = v; };
  let montrerIps = false, dernierPv = null, voileT = -1e9, styleTexte = '';
  addEventListener('keydown', e => {
    if (e.code === 'F3') { e.preventDefault(); montrerIps = !montrerIps; ips.style.display = montrerIps ? 'block' : 'none'; }
  });

  const records = opts.records || createRecords();
  function majRecord(state) {
    const r = Math.max(records.lire(state.map.id), state.score);
    if (change('record', r)) recordEl.textContent = `Record ${nombre(r)}`;
  }

  // Nom de la rue : le dernier trouvé reste affiché entre deux rues.
  let rueT = -1;
  function majRue(state) {
    const ville = state.map.id === 'city';
    poser('rueVue', rue.style, ville ? 'block' : 'none', 'display'); poser('mention', mention.style, ville ? 'block' : 'none', 'display');
    if (!ville || (rueT >= 0 && state.time >= rueT && state.time - rueT < RUE_S)) return;
    rueT = state.time;
    poser('rue', rue, findStreet(state.map, state.player.x, state.player.y) || cache.rue || state.map.name);
  }

  function majCombo(state) {
    const c = state.combo;
    poser('comboVu', combo.style, c >= 2 ? 'block' : 'none', 'display');
    if (c < 2) return;
    const m = comboMult(c);
    if (change('combo', c)) { comboTexte.textContent = `COMBO ${c}  ×${m}`; comboTexte.style.color = m > 1 ? '#ffd24a' : '#fff'; }
    const reste = Math.max(0, Math.min(1, 1 - (state.time - state.comboT) / COMBO_WINDOW));
    if (change('comboT', Math.round(reste * 100))) comboJauge.style.width = `${Math.round(reste * 100)}%`;
  }

  function majArmes(state) {
    let n = 0;
    for (const w of WEAPON_LIST) if (state.arsenal[w.id].unlocked) n++;
    if (change('nbArmes', n)) {
      const visibles = new Map(barreArmes(state).map(o => [o.id, o]));
      for (const [id, c] of cases) {
        const o = visibles.get(id);
        c.n.classList.toggle('vue', !!o); c.n.classList.toggle('prochaine', !!o && o.prochaine);
        c.nom.textContent = o ? (o.prochaine ? 'PROCHAINE' : o.nom) : '';
        c.val.textContent = o && o.prochaine ? `${nombre(o.score)} pts` : '';
        cache['mun' + id] = undefined;
      }
    }
    // arme à chargeur : cartouches prêtes / réserve, ou « ↻ réserve » pendant la recharge
    for (const w of WEAPON_LIST) {
      const a = state.arsenal[w.id], recharge = a.reloadT > 0;
      if (!a.unlocked || !change('mun' + w.id, w.mag ? a.ammo * 16 + a.mag * 2 + recharge : a.ammo)) continue;
      const c = cases.get(w.id);
      c.val.textContent = w.type === 'melee' ? 'MÊLÉE' : a.ammo === Infinity ? '∞' : !w.mag ? a.ammo : recharge ? `↻ ${a.ammo}` : `${a.mag} / ${a.ammo - a.mag}`;
      c.n.classList.toggle('vide', !(a.ammo > 0));
    }
    const id = state.player.weapon, avant = cache.arme;
    if (change('arme', id)) {
      if (avant) cases.get(avant).n.classList.remove('courante');
      cases.get(id).n.classList.add('courante');
      nomArme.textContent = WEAPONS[id].name.toUpperCase();
    }
  }

  function majLaser(state) {
    const { niveau, actif } = state.laser, pad = !!opts.manette && opts.manette(), vu = niveau > 0 && WEAPONS[state.player.weapon].type !== 'melee';
    poser('laserVu', laser.style, vu ? 'block' : 'none', 'display');
    if (!change('laser', niveau * 4 + actif * 2 + pad)) return;
    laser.textContent = actif ? `VISÉE LASER · NIVEAU ${niveau}` : `VISÉE LASER ÉTEINTE (${pad ? 'CLIC STICK DROIT' : 'L'})`; laser.classList.toggle('eteint', !actif);
  }

  return {
    setStyle(t) { styleTexte = t; },
    montrer(oui) { root.style.display = voile.style.display = bords.style.display = oui ? '' : 'none'; },
    rue: () => (rue.style.display === 'none' ? '' : rue.textContent),
    setMuted(oui) { son.style.display = oui ? 'block' : 'none'; },
    reset() { dernierPv = null; voileT = -1e9; rueT = -1; cache.rue = undefined; },
    // fps : images/s mesurées ; ms : coût moyen synchronisation + rendu (facultatif)
    update(state, fps = 0, ms = null) {
      const p = state.player, r = Math.max(0, Math.min(1, p.hp / 100));
      poser('pv', pv, Math.max(0, Math.ceil(p.hp)));
      poser('jauge', jauge.style, `${Math.round(r * 100)}%`, 'width');
      poser('coul', jauge.style, r > .5 ? '#5fd35f' : r > .25 ? '#f0b43a' : '#e8473b', 'background');
      const [titre, detail] = texteVague(state);
      poser('vague', vagueTitre, titre); poser('detail', vagueDetail, detail);
      if (change('score', state.score)) score.textContent = nombre(state.score);
      majRue(state); majRecord(state); majCombo(state); majArmes(state); majLaser(state);
      poser('bords', bords.style, String(Math.round((1 - state.echelleTemps) / (1 - LENT) * 10) / 10), 'opacity');
      if (dernierPv !== null && p.hp < dernierPv) voileT = performance.now();
      dernierPv = p.hp;
      const touche = performance.now() - voileT < 180;
      poser('voile', voile.style, touche ? '1' : '0', 'opacity');
      poser('faible', voile, !touche && !state.over && p.hp < 35 ? 'faible' : '', 'className');
      if (montrerIps) poser('ips', ips, `${Math.round(fps)} i/s${ms !== null ? ` · ${ms.toFixed(1)} ms` : ''} · ${styleTexte}`);
    },
  };
}
