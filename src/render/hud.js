// Affichage tête haute (DOM), d'après la maquette outils/maquette-hud.html : sans panneaux ni minicarte, posé sur le jeu avec une
// ombre. Haut gauche : santé (barre fine), rue en ville. Haut centre : vague et zombies restants. Haut droite : score, record,
// combo quand il compte. Bas centre : arme en main et ses munitions en gros, les autres armes en petits traits (cases à toucher au
// téléphone), grenades. Titres et chiffres en Pixelta, textes en Rubik. Aussi : visée laser, vignettage sombre permanent, bords encore assombris au ralenti, voile
// rouge, compteur d'images (F3), mention des sources de la carte en ville. Le DOM n'est touché que lorsqu'une valeur change.
// À deux : un bloc par héros dans les coins du haut (hudDuo.js) ; ici, seulement ce qui leur est commun, au milieu en haut.
// Viseur, bannières et repères : overlay.js. Le bas de l'écran (18 px) est réservé à la mention de la carte.
import { WEAPONS, WEAPON_LIST } from '../sim/config.js';
import { EMPLACEMENTS, RARETES, mainsNues, portee, rareteDe } from '../sim/inventaire.js';
import { COMBO_WINDOW, comboMult } from '../sim/score.js';
import { findStreet } from '../sim/city.js';
import { LENT } from '../sim/ralenti.js';
import { ENDURANCE } from '../sim/weapons.js';
import { AVANT_NUIT_S, resteS, texteHeure } from '../sim/rogue.js';
import { RANGS } from '../sim/morceaux.js';
import { poids } from '../sim/base.js';
import { etape } from '../sim/missions.js';
import { usureMax } from '../sim/ameliorations.js';
import { SPECIALS } from '../sim/elements.js';
import { BONUS, xpPour } from '../sim/progres.js';
import { FIGURES } from '../sim/nettoyage.js';
import { icone } from './icones.js';
import { createRecords } from '../records.js';
import { createDuo } from './hudDuo.js';

// Mention exigée par les licences des données : toujours lisible en ville, au-dessus des écrans de pause et de fin.
export const ATTRIBUTION = 'Carte © contributeurs OpenStreetMap · bâtiments IGN BD TOPO';
const RUE_S = .4;                                    // s entre deux recherches du nom de la rue
const PIXELTA = new URL('../../assets/polices/Pixelta.ttf', import.meta.url).href, RUBIK = new URL('../../assets/polices/Rubik.ttf', import.meta.url).href;
// Pixelta : titres et chiffres. Rubik (graisses 300 à 900 dans un seul fichier) : textes.
export const POLICE_TITRE = 'Pixelta,"Segoe UI",monospace', POLICE_TEXTE = 'Rubik,"Segoe UI",system-ui,sans-serif';
// Réglages choisis dans outils/maquette-couleurs.html : thème « Sang », vignettage 68 %, taille 98 %, barre de santé épaisse, arme en
// bas à droite. Les bannières (overlay.js) prennent aussi l'accent.
export const THEME = {
  accent: '#e8473b', chiffres: '#f4ece4', secondaire: '#d9b9b4', sante: '#c9302c', santeBasse: '#ff7a3c', combo: '#ff9a6b', record: '#e8b4ac',
  vignette: .68, taille: .98, santeH: 18,
};
const STYLE = `
  :root { --hud-accent: ${THEME.accent}; --hud-chiffres: ${THEME.chiffres}; --hud-secondaire: ${THEME.secondaire}; --hud-sante: ${THEME.sante};
    --hud-sante-basse: ${THEME.santeBasse}; --hud-combo: ${THEME.combo}; --hud-record: ${THEME.record}; }
  @font-face { font-family: Pixelta; src: url(${PIXELTA}) format('truetype'); font-display: swap; }
  @font-face { font-family: Rubik; src: url(${RUBIK}) format('truetype'); font-weight: 300 900; font-display: swap; }
  .hud-bloc, .hud-arme, .hud-laser { font-family: ${POLICE_TEXTE}; color: var(--hud-chiffres); text-shadow: 0 1px 0 #000, 0 0 6px rgba(0,0,0,.8); }
  .hud-bloc, .hud-arme { position: fixed; z-index: 1; zoom: ${THEME.taille}; }
  .hud-titre { font-family: ${POLICE_TITRE}; font-weight: normal; letter-spacing: 1px; }
  .hud-sante { left: 22px; top: 20px; width: 220px; }
  .hud-ligne { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 15px; }
  .hud-coeur { flex: none; width: 16px; height: 14px; background: var(--hud-sante-basse); clip-path: polygon(50% 100%, 0 35%, 15% 5%, 35% 0, 50% 18%, 65% 0, 85% 5%, 100% 35%); filter: drop-shadow(0 1px 0 #000); }
  .hud-jauge { position: relative; flex: 1; height: ${THEME.santeH}px; background: rgba(0,0,0,.55); border-radius: 2px; box-shadow: 0 0 0 2px rgba(0,0,0,.35); overflow: hidden; }
  .hud-jauge > i { position: absolute; inset: 0 auto 0 0; background: var(--hud-sante); box-shadow: inset 0 -4px 0 rgba(0,0,0,.2); transition: width .15s; }
  .hud-endurance { margin-top: 5px; padding-left: 24px; } .hud-endurance .hud-jauge { height: 6px; } .hud-endurance .hud-jauge > i { background: #e8c547; transition: width .08s; }
  .hud-endurance.vide .hud-jauge > i { background: #8a7a3a; }
  .hud-focus { display: none; margin-top: 4px; padding-left: 24px; } .hud-focus.vu { display: flex; } .hud-focus .hud-jauge { height: 5px; } .hud-focus .hud-jauge > i, .hud-sante.faible .hud-focus .hud-jauge > i { background: #58b9e8; transition: width .08s; } .hud-focus.lent .hud-jauge > i, .hud-sante.faible .hud-focus.lent .hud-jauge > i { background: #c9efff; }
  .hud-figures { display: none; font: 800 13px/1.35 ${POLICE_TEXTE}; letter-spacing: 0; color: #f4ece4; } .hud-combo.elan .hud-figures { display: block; } .hud-figures:empty { display: none !important; }
  .hud-reste { display: none; margin-top: 2px; font-size: 12px; font-weight: 700; color: #c9e6a0; } .hud-reste:not(:empty) { display: block; }
  .hud-xp { display: none; margin-top: 5px; gap: 7px; font-size: 12px; font-weight: 800; color: #ffd24a; white-space: nowrap; } .hud-xp.vu { display: flex; } .hud-xp .hud-jauge { height: 5px; align-self: center; background: rgba(255,210,74,.22); } .hud-xp .hud-jauge > i, .hud-sante.faible .hud-xp .hud-jauge > i { background: #ffd24a; }
  .hud-bonus { display: flex; flex-wrap: wrap; gap: 3px 5px; margin-top: 6px; } .hud-bonus:empty { display: none; } .hud-bonus span { position: relative; width: 20px; height: 20px; } .hud-bonus canvas { width: 20px; height: 20px; image-rendering: pixelated; } .hud-bonus b { position: absolute; right: -3px; bottom: -4px; font-size: 11px; }
  .hud-combo.elan { font-family: ${POLICE_TITRE}; font-weight: normal; font-size: 17px; letter-spacing: 1px; } .hud-combo.elan > i { width: 130px; height: 7px; } .hud-combo.elan.plein { color: #ffd24a; } .hud-combo.elan.plein i i { background: #ffd24a; animation: hud-elan .35s steps(2) infinite; } @keyframes hud-elan { 50% { filter: brightness(1.5); } }
  .hud-sante.faible .hud-jauge > i { background: var(--hud-sante-basse); } .hud-sante.faible .hud-pv { color: var(--hud-sante-basse); }
  .hud-pv { min-width: 26px; text-align: right; }
  .hud-duo .hud-sante, .hud-duo .hud-arme, .hud-duo .hud-laser { display: none !important; }
  .hud-duo .hud-score .hud-titre { color: var(--hud-chiffres); } .hud-duo .hud-score { position: static; zoom: 1; margin-top: 4px; text-align: center; } .hud-duo .hud-combo i { margin-left: auto; margin-right: auto; } .hud-duo .hud-combo i i { margin: 0; }
  .hud-duo .hud-vague .hud-xp, .hud-duo .hud-vague .hud-focus { width: 170px; margin-left: auto; margin-right: auto; padding: 0; } .hud-duo .hud-vague .hud-xp span { display: inline-block; margin: 0; } .hud-duo .hud-xp > span:first-child { color: #ffd24a; font-size: 12px; } .hud-duo .hud-bonus { justify-content: center; }
  .hud-rue { display: none; margin-top: 7px; font-size: 13px; font-weight: 600; color: var(--hud-secondaire); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .duel .hud-vague, .duel .hud-score, .duel .hud-grenades, .duel .hud-armes, .duel .hud-coeur { display: none !important; } .duel .hud-endurance { padding-left: 0; }
  .hud-vague { left: 50%; top: 12px; transform: translateX(-50%); text-align: center; white-space: nowrap; }
  .hud-vague .hud-titre { font-size: 21px; line-height: 22px; color: var(--hud-accent); }
  .hud-chrono { display: none; margin-top: 5px; font-family: ${POLICE_TITRE}; font-size: 34px; line-height: 36px; letter-spacing: 1px; color: #fff; text-shadow: 0 2px 0 #000, 0 0 10px rgba(0,0,0,.75); } .hud-chrono.vu { display: block; }
  .hud-chrono.presse { color: #ffb347; } .hud-chrono.urgent, .hud-vague.essaim .hud-chrono { color: #ff5a4a; animation: hud-horde .6s steps(2) infinite; } .hud-vague.essaim .hud-chrono { font-size: 24px; line-height: 28px; } @keyframes hud-horde { 50% { color: #ffb0a0; } }
  .hud-fil { position: fixed; left: 22px; bottom: 22px; z-index: 1; font-family: ${POLICE_TEXTE}; font-size: 13px; line-height: 19px; font-weight: 600; color: rgba(235,238,243,.88); text-shadow: 0 1px 2px #000, 0 0 4px rgba(0,0,0,.8); pointer-events: none; } .hud-fil div { transition: opacity .5s; } .hud-fil .plein { color: #ffb347; }
  body.tactile .hud-fil { bottom: 306px; left: 14px; font-size: 11px; line-height: 15px; } @media (max-height: 480px) { body.tactile .hud-fil { bottom: 246px; } }
  .hud-vague span { display: block; font-size: 13px; font-weight: 600; color: var(--hud-secondaire); margin-top: 2px; }
  .hud-score { right: 22px; top: 12px; text-align: right; }
  .hud-score .hud-titre { font-size: 21px; line-height: 22px; }
  .hud-record { font-size: 12px; font-weight: 600; color: var(--hud-record); }
  .hud-temps { display: none; font-size: 12px; font-weight: 600; color: #7fd4e8; white-space: nowrap; }
  .hud-combo { display: none; margin-top: 6px; font-weight: 800; font-size: 15px; color: var(--hud-combo); }
  .hud-combo i { display: block; margin: 3px 0 0 auto; width: 90px; height: 3px; background: rgba(0,0,0,.5); }
  .hud-combo i i { margin: 0; height: 100%; background: var(--hud-combo); }
  .hud-son { display: none; margin-top: 6px; font-size: 12px; font-weight: 700; color: #ffb0a8; }
  .hud-arme { right: 22px; bottom: 22px; display: flex; align-items: flex-end; gap: 22px; }   /* en bas à droite */
  .hud-courante { text-align: right; }
  .hud-nom { margin-bottom: 7px; font-size: 13px; font-weight: 700; color: var(--hud-accent); letter-spacing: .5px; white-space: nowrap; }
  .hud-mun { font-size: 40px; line-height: 38px; white-space: nowrap; } .hud-mun small { font-size: 22px; color: var(--hud-secondaire); }
  .hud-courante.vide .hud-mun { color: var(--hud-sante-basse); }
  .hud-armes { display: flex; justify-content: flex-end; gap: 5px; margin-top: 6px; }
  .hud-case { display: none; width: 22px; height: 6px; border-radius: 1px; background: rgba(255,255,255,.28); }
  .hud-case { box-sizing: border-box; border-bottom: 2px solid var(--rang, transparent); } .hud-case.vue { display: block; } .hud-case.courante { background: var(--hud-accent); } .hud-case.prochaine { background: rgba(255,255,255,.08); }
  .hud-case.vide:not(.courante) { background: rgba(232,71,59,.45); }
  .hud-grenades { display: flex; align-items: center; gap: 6px; padding-bottom: 14px; font-weight: 800; font-size: 18px; }
  .hud-grenades.aucune { opacity: .45; } .hud-grenades.en-main { color: var(--hud-accent); }
  .hud-etats { padding-bottom: 14px; font-weight: 800; font-size: 13px; color: #9fd8a8; }
  .hud-soins { display: none; padding-bottom: 14px; font-weight: 800; font-size: 15px; color: #9be39b; white-space: nowrap; }
  .hud-soins.vu { display: block; } .hud-soins.aucun { opacity: .45; }
  /* Écran étroit (téléphone tenu droit, petite fenêtre) : la vague passe sous la santé, à gauche ; au centre, elle couvrait la santé et le score. */
  @media (max-width: 720px) {
    .hud-vague { left: 22px; top: 58px; transform: none; text-align: left; } .hud-ville .hud-vague { top: 82px; } :has(> .hud-sante .hud-xp.vu) > .hud-vague { top: 90px; }
    .hud-vague .hud-titre, .hud-score .hud-titre { font-size: 18px; line-height: 19px; } .hud-sante { width: min(220px, 48vw); }
    .hud-duo > .hud-vague { left: 50% !important; top: 122px !important; transform: translateX(-50%) !important; text-align: center !important; }   /* à deux : sous les blocs des héros */
  }
  .hud-g { width: 14px; height: 17px; border-radius: 6px 6px 7px 7px; background: radial-gradient(circle at 35% 35%, #8fa36a, #4b5a33); box-shadow: 0 -3px 0 -1px #c8c8c8; }
  .hud-laser { position: fixed; z-index: 1; left: 50%; bottom: 104px; transform: translateX(-50%); font-size: 12px; font-weight: 700; color: #ff8d84; white-space: nowrap; display: none; }
  .hud-laser::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: #ff2a2a; box-shadow: 0 0 6px 1px #ff2a2a; vertical-align: 1px; }
  .hud-laser.eteint { color: #a6acb8; } .hud-laser.eteint::before { background: #555b68; box-shadow: none; }
  .hud-mention { position: fixed; z-index: 4; right: 12px; bottom: 3px; display: none; font: 600 11px/14px ${POLICE_TEXTE}; color: rgba(225,229,236,.85); text-shadow: 0 0 3px #000, 0 1px 2px #000; }
  #hud-ips { position: fixed; right: 12px; bottom: 90px; font: 13px monospace; color: #cfe; background: rgba(0,0,0,.55); padding: 4px 8px; border-radius: 4px; display: none; }
  #hud-vignette { position: fixed; inset: 0; pointer-events: none; opacity: ${THEME.vignette}; background: radial-gradient(ellipse 72% 68% at center, transparent 42%, rgba(0,0,0,.53) 78%, #000 100%); }
  #hud-vignette.lent { box-shadow: inset 0 0 180px 30px rgba(52,120,170,.42); }
  #hud-vignette.maudit { box-shadow: inset 0 0 220px 40px rgba(122,30,150,.5); }
  #hud-bords { position: fixed; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at center, transparent 48%, rgba(0,0,0,.22) 100%); box-shadow: inset 0 0 150px 60px rgba(0,0,0,.32); transition: opacity .12s; }
  #hud-voile { position: fixed; inset: 0; pointer-events: none; opacity: 0; box-shadow: inset 0 0 140px 40px rgba(170,0,0,.85); transition: opacity .25s; }
  #hud-voile.faible { animation: hud-pouls 1.05s ease-in-out infinite alternate; }
  @keyframes hud-pouls { from { opacity: .22; } to { opacity: .5; } }
`;

const FIL = { lignes: 5, duree: 5000 }, MUETS = new Set(['Rien', 'Vide']);   // fil des ramassages : lignes, ms
const PORTE_TITRE = { glaciere: 'GLACIÈRE', propane: 'PROPANE', barriere: 'BARRICADE' };
const nombre = v => Math.round(v).toLocaleString('fr-FR');
// Touche de sélection directe de la i-ème arme (ancien:437).
export const toucheArme = i => String(i + 1);

// Bloc « vague » : [titre, détail, chrono (roguelite)].
export function texteVague(state) {
  if (state.duel) return ['', ''];                  // duelHud.js
  if (state.rogue) {                                // roguelite : la carte et son objectif, ou la horde
    const r = state.rogue;
    if (r.abri) return [state.map.nom, etape(state).texte];
    const minutes = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    if (r.rang) return [state.map.nom || 'SUBURBS', `${state.map.morceau.entier ? '' : `${state.map.morceau.nom} · ${r.rang}/${RANGS}`}${r.essaim ? '' : `${state.map.morceau.entier ? '' : ' · '}${r.special === 'maudit' ? 'le temps file' : 'avant la horde'}`}`, r.essaim ? `HORDE · ${state.enemies.reduce((n, e) => n + (e.horde ? 1 : 0), 0)}` : minutes(Math.ceil(resteS(state)))];   // troisième : le chrono, en grand sous le titre
    if (r.siege && r.siege.etat !== 'calme') return ['LE SIÈGE', etape(state).texte];   // port
    return [state.map.nom || 'SUBURBS', etape(state).texte];
  }
  const titre = state.wave ? `VAGUE ${state.wave}` : 'PRÉPAREZ-VOUS';
  if (state.inBreak) return [titre, Number.isFinite(state.breakT) ? `Prochaine vague dans ${Math.max(0, Math.ceil(state.breakT))} s` : ''];
  const n = state.enemies.length + state.toSpawn;
  return [titre, n > 1 ? `${n} zombies restants` : `${n} zombie restant`];
}

// Cases de la barre d'armes : armes débloquées, puis la prochaine à débloquer avec son score.
export function barreArmes(state) {
  const out = [];
  if (state.rogue) { Object.keys(EMPLACEMENTS).forEach((e, i) => { const id = portee(state, e); if (id) out.push({ id, nom: WEAPONS[id].short, touche: toucheArme(i), prochaine: false, score: 0 }); }); return out; }   // roguelite : un emplacement par touche
  let prochaine = false;
  WEAPON_LIST.forEach((w, i) => {
    const libre = state.arsenal[w.id].unlocked;
    if (!libre && (prochaine || w.unlock === Infinity || state.arsenal[w.id].horsJeu)) return;
    if (!libre) prochaine = true;
    out.push({ id: w.id, nom: w.short, touche: toucheArme(i), prochaine: !libre, score: w.unlock });
  });
  return out;
}

// Munitions de l'arme en main : [gros, petit] ; mêlée qui s'use : son état ; arme à chargeur : cartouches prêtes / réserve, ou ↻ réserve pendant la recharge.
export function texteMunitions(w, a, duel = null) {
  if (duel && w.mag) return [a.reloadT > 0 && !w.parCartouche ? '↻' : String(a.mag), ` / ${w.mag}`];   // duel : réserve sans fin, seul le chargeur compte
  if (w.type === 'melee') return ['MÊLÉE', a.usure === undefined ? '' : ` ${Math.ceil(a.usure / usureMax(w.id, a) * 100)} %`];   // roguelite : état de l'arme trouvée
  if (a.ammo === Infinity) return ['∞', ''];
  if (!w.mag) return [String(a.ammo), ''];
  const reste = a.ammo === Infinity ? '' : ` / ${a.ammo - a.mag}`;
  return a.reloadT > 0 && !w.parCartouche ? ['↻', a.ammo === Infinity ? '' : ` ${a.ammo}`] : [String(a.mag), reste];
}

// Deux héros joués chacun par un humain (pas l'ordinateur, dans un duel).
const deuxHumains = state => !!state.joueurs && state.joueurs.length > 1 && !(state.duel && state.duel.bot);
// Ce qu'il a en main : { id, image (profilArme, '' : rien à montrer), nom, gros, petit (munitions), vide, rarete }. state : la partie, ou { rogue, arsenal, player } pour l'un des deux héros.
export function enMain(state) {
  const p = state.player, id = p.weapon, w = WEAPONS[id], a = state.arsenal[id];
  const porte = p.porte ? p.porte.sorte : '';        // roguelite : ce qu'il porte à la place de l'arme (sim/porter.js)
  const nues = !porte && mainsNues(state);           // couteau lancé, rien d'autre (sim/jets.js)
  const g = !porte && p.grenadeMain, spe = g && p.specials && p.specials[0];   // grenade prise en main (sim/grenades.js)
  const [gros, petit] = porte ? [PORTE_TITRE[porte], ''] : g ? [`×${spe ? spe.n : p.grenades}`, ''] : nues ? ['PIEDS', ''] : texteMunitions(w, a, state.duel);
  return {
    id: porte || g || nues ? '' : id, image: porte || nues ? '' : g ? 'grenade' : id, gros, petit, grenade: !!g, rarete: !porte && !g ? rareteDe(a) : 0,
    nom: porte ? 'LES MAINS PRISES' : g ? (spe ? SPECIALS[spe.id].nom.toUpperCase() : 'GRENADE') : nues ? 'MAINS NUES' : w.name.toUpperCase(),
    vide: !(porte || g || nues || a.ammo > 0 && !(a.usure <= usureMax(id, a) * .2)),
  };
}

// opts.records : meilleurs scores (records.js), lus seulement. manette() : la manette est le dernier appareil utilisé.
// montrer(oui) : caché derrière le menu principal. reset() : nouvelle partie.
export function createHud(root, opts = {}) {
  const st = document.createElement('style'); st.textContent = STYLE; document.head.appendChild(st);
  if (document.fonts && document.fonts.load) for (const f of [`20px ${POLICE_TITRE}`, `700 20px ${POLICE_TEXTE}`]) document.fonts.load(f).catch(() => {});   // prête avant la première bannière (overlay.js)
  root.textContent = '';
  root.style.whiteSpace = 'normal';
  const el = (cls, parent = root, tag = 'div') => { const d = document.createElement(tag); if (cls) d.className = cls; parent.appendChild(d); return d; };
  const texte = (t, parent, tag, cls = '') => { const d = el(cls, parent, tag); d.textContent = t; return d; };

  const sante = el('hud-bloc hud-sante'), ligne = el('hud-ligne', sante);
  el('hud-coeur', ligne, 'span').setAttribute('aria-label', 'Santé');
  const jauge = el('', el('hud-jauge', ligne, 'span'), 'i'), pv = texte('', ligne, 'b', 'hud-pv');
  const ligneEnd = el('hud-ligne hud-endurance', sante), jaugeEnd = el('', el('hud-jauge', ligneEnd, 'span'), 'i');   // endurance : sous la santé
  const ligneFocus = el('hud-ligne hud-focus', sante), jaugeFocus = el('', el('hud-jauge', ligneFocus, 'span'), 'i');   // roguelite : de quoi ralentir le temps (sim/nettoyage.js)
  const ligneXp = el('hud-xp', sante), niveau = texte('', ligneXp, 'span'), jaugeXp = el('', el('hud-jauge', ligneXp, 'span'), 'i'), rangBonus = el('hud-bonus', sante);   // roguelite : niveau, expérience, bonus pris
  const rue = el('hud-rue', sante), mention = el('hud-mention'); mention.textContent = ATTRIBUTION;

  const vague = el('hud-bloc hud-vague'), vagueTitre = texte('', vague, 'b', 'hud-titre'), chrono = texte('', vague, 'div', 'hud-chrono'), vagueDetail = texte('', vague, 'span'), vagueReste = texte('', vague, 'div', 'hud-reste'), fil = el('hud-fil');
  const blocScore = el('hud-bloc hud-score'), score = texte('', blocScore, 'div', 'hud-titre'), recordEl = el('hud-record', blocScore), tempsEl = el('hud-temps', blocScore);
  const combo = el('hud-combo', blocScore), comboTexte = texte('', combo, 'b'), comboJauge = el('', el('', combo, 'i'), 'i'), figures = el('hud-figures', combo);
  const son = el('hud-son', blocScore); son.textContent = 'SON COUPÉ (M)'; son.style.display = 'none';
  const laser = el('hud-laser');
  const arme = el('hud-arme'), courante = el('hud-courante', arme), nomArme = el('hud-nom', courante), mun = el('hud-mun hud-titre', courante);
  const munGros = document.createTextNode(''), munPetit = el('', mun, 'small'); mun.insertBefore(munGros, munPetit);
  const barre = el('hud-armes', courante);
  const cases = new Map(WEAPON_LIST.map(w => [w.id, el('hud-case', barre, 's')]));
  const grenades = el('hud-grenades', arme); el('hud-g', grenades, 'span'); const nbGrenades = texte('', grenades, 'b');
  const etats = el('hud-etats', arme); etats.style.display = 'none';   // roguelite : déguisé, sans odeur… (elements.js)
  const soins = el('hud-soins', arme);              // roguelite : soins portés (H, croix gauche)

  const ips = document.createElement('div'); ips.id = 'hud-ips'; document.body.appendChild(ips);
  const vignette = document.createElement('div'); vignette.id = 'hud-vignette'; document.body.appendChild(vignette);   // bords sombres, toujours là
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

  // Menu développeur : temps passé sur la carte, heure, nuit à venir ou tombée, temps de toute la partie. Avec ou sans la montre.
  const minutes = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function majTemps(state) {
    const r = opts.temps && opts.temps() ? state.rogue : null; poser('tempsVu', tempsEl.style, r ? 'block' : 'none', 'display'); if (!r) return;
    const reste = AVANT_NUIT_S - r.t;
    poser('temps', tempsEl, `${r.abri ? 'ABRI' : 'NIVEAU'} ${minutes(r.t)}${r.abri ? '' : ` · ${texteHeure(r.heure)} · nuit ${reste > 0 ? `dans ${minutes(Math.ceil(reste))}` : `depuis ${minutes(-reste)}`}`} · partie ${minutes((r.duree || 0) + r.t)}`);
  }
  const records = opts.records || createRecords();
  function majRecord(state) {
    if (state.rogue) { poser('recordR', recordEl, [poids(state.player.sac) ? `SAC ${poids(state.player.sac)}/${state.player.sacMax}` : '', state.rogue.montre ? `MONTRE · ${texteHeure(state.rogue.heure)}` : ''].filter(Boolean).join(' · ')); cache.record = undefined; return; }
    const r = Math.max(records.lire(state.map.id), state.score);
    if (change('record', r)) recordEl.textContent = `Record ${nombre(r)}`;
  }

  // Nom de la rue : le dernier trouvé reste affiché entre deux rues.
  let rueT = -1;
  function majRue(state) {
    const ville = state.map.id === 'city';
    if (change('ville', ville)) root.classList.toggle('hud-ville', ville);   // écran étroit : place du nom de la rue sous la santé
    poser('rueVue', rue.style, ville ? 'block' : 'none', 'display'); poser('mention', mention.style, ville ? 'block' : 'none', 'display');
    if (!ville || (rueT >= 0 && state.time >= rueT && state.time - rueT < RUE_S)) return;
    rueT = state.time;
    poser('rue', rue, findStreet(state.map, state.player.x, state.player.y) || cache.rue || state.map.name);
  }

  // Roguelite : le niveau et l'élan (à la place du combo).
  function majProgres(state) {
    const q = state.rogue && state.rogue.progres; poser('xpVu', ligneXp, q ? 'hud-xp vu' : 'hud-xp', 'className'); if (change('maudit', !!q && state.rogue.special === 'maudit')) vignette.classList.toggle('maudit', !!q && state.rogue.special === 'maudit');
    if (change('bonus', q ? JSON.stringify(q.bonus) : '')) { rangBonus.textContent = ''; for (const id in q ? q.bonus : {}) { const s = el('', rangBonus, 'span'); s.title = `${BONUS[id].nom} : ${BONUS[id].texte}`; s.append(icone(BONUS[id].icone, 20)); if (q.bonus[id] > 1) texte(String(q.bonus[id]), s, 'b'); } }
    const s = q && !state.rogue.abri && state.rogue.style, r = state.rogue;
    poser('focusVu', ligneFocus, s ? `hud-ligne hud-focus vu${s.lent ? ' lent' : ''}` : 'hud-ligne hud-focus', 'className'); if (change('lent', !!(s && s.lent))) vignette.classList.toggle('lent', !!(s && s.lent));
    if (s) poser('focus', jaugeFocus.style, `${Math.round(s.jauge * 100)}%`, 'width'); poser('reste', vagueReste, s && r.aTuer ? (r.tues >= r.aTuer ? 'Tout est nettoyé' : `Nettoyés ${r.tues} / ${r.aTuer}`) : '');
    if (!q) return;
    poser('niveau', niveau, `NIV. ${q.niveau}`); poser('xp', jaugeXp.style, `${Math.round(Math.min(1, q.xp / xpPour(q.niveau)) * 100)}%`, 'width');
  }
  function majCombo(state) {
    const q = state.rogue && state.rogue.progres;
    poser('elanCl', combo, q ? `hud-combo elan${q.elan >= .99 ? ' plein' : ''}` : 'hud-combo', 'className');
    if (q) {
      poser('comboVu', combo.style, q.elan > 0 ? 'block' : 'none', 'display'); cache.combo = undefined; if (!(q.elan > 0)) return;
      const s = state.rogue.style; poser('elanTexte', comboTexte, s && s.mult > 1 ? `ÉLAN ×${s.mult}` : 'ÉLAN'); poser('figures', figures, s ? s.montre.map(o => FIGURES[o.nom]).join(' · ') : ''); if (change('comboT', Math.round(q.elan * 100))) comboJauge.style.width = `${Math.round(q.elan * 100)}%`; return;
    }
    cache.elanTexte = undefined; poser('figures', figures, ''); const c = state.combo;
    poser('comboVu', combo.style, c >= 2 ? 'block' : 'none', 'display');
    if (c < 2) return;
    const m = comboMult(c);
    if (change('combo', c)) comboTexte.textContent = m > 1 ? `COMBO ${c} ×${m}` : `COMBO ${c}`;
    const reste = Math.max(0, Math.min(1, 1 - (state.time - state.comboT) / COMBO_WINDOW));
    if (change('comboT', Math.round(reste * 100))) comboJauge.style.width = `${Math.round(reste * 100)}%`;
  }

  // Traits des armes : en main (orange), gagnées, vides (rouge pâle), prochaine (très pâle) ; leur nom en infobulle.
  function majArmes(state) {
    let n = '';
    for (const w of WEAPON_LIST) if (state.arsenal[w.id].unlocked) n += w.id + rareteDe(state.arsenal[w.id]);
    if (change('nbArmes', n)) {
      const visibles = new Map(barreArmes(state).map(o => [o.id, o]));
      for (const [id, c] of cases) {
        const o = visibles.get(id);
        c.classList.toggle('vue', !!o); c.classList.toggle('prochaine', !!o && o.prochaine);
        const q = state.rogue && o ? rareteDe(state.arsenal[id]) : 0; c.style.setProperty('--rang', q ? RARETES[q].couleur : 'transparent');   // liseré de la rareté
        c.title = o ? (o.prochaine ? `${WEAPONS[id].name} : ${nombre(o.score)} pts` : `${o.touche} · ${WEAPONS[id].name}`) : '';
      }
    }
    for (const w of WEAPON_LIST) {
      const a = state.arsenal[w.id];
      if (a.unlocked && change('vide' + w.id, a.ammo > 0)) cases.get(w.id).classList.toggle('vide', !(a.ammo > 0));
    }
    const m = enMain(state);
    if (change('arme', `${m.id}|${m.nom}|${m.rarete}`)) {
      grenades.classList.toggle('en-main', m.grenade); nomArme.style.color = m.rarete ? RARETES[m.rarete].couleur : '';
      for (const c of cases.values()) c.classList.remove('courante');
      if (cases.has(m.id)) cases.get(m.id).classList.add('courante');   // les armes du duel n'ont pas de case
      nomArme.textContent = m.nom;
    }
    if (change('mun', m.gros + '|' + m.petit)) { munGros.data = m.gros; munPetit.textContent = m.petit; }
    poser('munVide', courante, m.vide ? 'hud-courante vide' : 'hud-courante', 'className');
  }

  // À deux : les blocs des héros prennent les coins ; l'argent, le niveau, l'élan et la rue, qu'ils partagent, passent au milieu sous le chrono.
  let duo = null, tetes = null;                      // créé à la première partie à deux ; tetes : les portraits, reçus avant
  function majDuo(state, ou) {
    const oui = deuxHumains(state);
    if (oui && !duo) { duo = createDuo(root); duo.portraits(tetes); for (const noeud of duo.fils) fils.push({ noeud, lignes: [] }); }
    if (duo && change('duo', oui)) {
      root.classList.toggle('hud-duo', oui); duo.montrer(oui); viderFils();
      if (oui) vague.append(ligneXp, rangBonus, ligneFocus, blocScore, rue); else { sante.append(ligneFocus, ligneXp, rangBonus, rue); vague.after(blocScore); }
    }
    if (oui) duo.update(state, ou);
    return oui;
  }
  function majSoins(state) {
    const s = state.rogue && state.player.soins;
    poser('soinsVu', soins, !s ? 'hud-soins' : Object.values(s).some(n => n > 0) ? 'hud-soins vu' : 'hud-soins vu aucun', 'className');
    if (s) poser('soins', soins, `SOINS ${s.pansement + s.nourriture + s.bandage + s.trousse}`);
    if (s) poser('soinsTitre', soins, `Pansements ${s.pansement} · nourriture ${s.nourriture} · bandages ${s.bandage} · trousses ${s.trousse} (H)`, 'title');
  }
  function majGrenades(state) {
    const p = state.player, S = p.specials && p.specials[0], n = S ? S.n : p.grenades || 0, nom = S ? ` ${SPECIALS[S.id].bref}` : '';   // ce qui partira au prochain lancer
    if (change('grenades', nom + n)) { nbGrenades.textContent = `×${n}${nom}`; grenades.classList.toggle('aucune', !n); }
    const e = !state.rogue ? '' : [p.deguise && 'DÉGUISÉ', p.defib > 0 && 'DÉFIBRILLATEUR', p.propreT > 0 && `SANS ODEUR ${Math.ceil(p.propreT)} s`, state.rogue.talkieT > 0 && `TALKIE ${Math.ceil(state.rogue.talkieT)} s`].filter(Boolean).join(' · ');
    poser('etats', etats, e); poser('etatsVu', etats.style, e ? 'block' : 'none', 'display');
  }

  function majLaser(state) {
    const { niveau, actif } = state.laser, pad = !!opts.manette && opts.manette(), vu = niveau > 0 && WEAPONS[state.player.weapon].type !== 'melee' && !state.player.porte && !state.player.grenadeMain;
    poser('laserVu', laser.style, vu ? 'block' : 'none', 'display');
    if (!change('laser', niveau * 4 + actif * 2 + pad)) return;
    laser.textContent = actif ? `LASER · NIVEAU ${niveau}` : `LASER ÉTEINT (${pad ? 'CROIX →' : 'L'})`; laser.classList.toggle('eteint', !actif);
  }

  // Roguelite : ce qu'il vient de ramasser, en bas à gauche (à deux : sous le bloc de celui qui a ramassé) ; la même chose reprise aussitôt s'additionne.
  const fils = [{ noeud: fil, lignes: [] }];         // puis celui de chaque héros ; lignes : { n, texte, nb, t }
  function viderFils() { for (const f of fils) { f.lignes.length = 0; f.noeud.textContent = ''; } }
  function noter(t, { noeud: fil, lignes }) {
    const m = /^\+(\d+) (.+)$/.exec(t), nom = m ? m[2] : t, d = lignes[lignes.length - 1], cle = nom.replace(/s$/, '');
    if (d && d.cle === cle) { d.t = performance.now(); if (m) { d.nb += +m[1]; if (nom.length > d.nom.length) d.nom = nom; d.n.textContent = `+${d.nb} ${d.nom}`; } return; }
    const n = texte(t, fil, 'div'); if (t === 'Sac à dos plein') n.className = 'plein'; lignes.push({ n, cle, nom, nb: m ? +m[1] : 0, t: performance.now() }); if (lignes.length > FIL.lignes) lignes.shift().n.remove();
  }
  function majFil({ lignes }) {
    const t = performance.now(); while (lignes.length && t - lignes[0].t > FIL.duree) lignes.shift().n.remove();
    for (const [i, l] of lignes.entries()) { const o = t - l.t > FIL.duree - 600 ? 0 : 1 - (lignes.length - 1 - i) * .15; if (l.o !== o) l.n.style.opacity = l.o = o; }
  }

  return {
    // Événements de l'image : les ramassages (roguelite).
    handle(events, state) { if (state.rogue) for (const e of events) if (e.type === 'pickup') for (const t of e.textes) if (t && !MUETS.has(t)) noter(t, fils[cache.duo ? 1 + (e.j || 0) : 0]); },
    portraits(images) { tetes = images; if (duo) duo.portraits(images); },     // à deux : les têtes des héros (portraits.js)
    setStyle(t) { styleTexte = t; },
    montrer(oui) { root.style.display = voile.style.display = bords.style.display = vignette.style.display = oui ? '' : 'none'; },
    rue: () => (rue.style.display === 'none' ? '' : rue.textContent),
    setMuted(oui) { son.style.display = oui ? 'block' : 'none'; },
    reset() { viderFils(); dernierPv = null; voileT = -1e9; rueT = -1; cache.rue = undefined; },
    // fps : images/s mesurées ; ms : coût moyen synchronisation + rendu (facultatif) ; ou(p) : où est ce héros à l'écran, [x, y] (à deux)
    update(state, fps = 0, ms = null, ou = null) {
      const p = state.player, r = Math.max(0, Math.min(1, p.hp / 100)); if (change('duel', !!state.duel)) root.classList.toggle('duel', !!state.duel);
      poser('pv', pv, Math.max(0, Math.ceil(p.hp)));
      poser('jauge', jauge.style, `${Math.round(r * 100)}%`, 'width');
      const en = Math.max(0, Math.min(1, (p.endurance ?? ENDURANCE.max) / ENDURANCE.max));
      poser('endurance', jaugeEnd.style, `${Math.round(en * 100)}%`, 'width');
      poser('enduranceVide', ligneEnd, en < ENDURANCE.coup / ENDURANCE.max ? 'hud-ligne hud-endurance vide' : 'hud-ligne hud-endurance', 'className');
      poser('faibleSante', sante, r < .3 ? 'hud-bloc hud-sante faible' : 'hud-bloc hud-sante', 'className');
      const [titre, detail, reste] = texteVague(state), rs = state.rogue && !state.rogue.essaim && reste ? resteS(state) : Infinity;
      poser('chrono', chrono, reste || ''); poser('chronoCl', chrono, `hud-chrono${reste ? ' vu' : ''}${rs < 30 ? ' urgent' : rs < 90 ? ' presse' : ''}`, 'className'); for (const f of fils) if (f.lignes.length) majFil(f);
      poser('vague', vagueTitre, titre); poser('detail', vagueDetail, detail); if (change('essaim', !!(state.rogue && state.rogue.essaim))) vague.classList.toggle('essaim', !!(state.rogue && state.rogue.essaim));
      const sc = state.rogue ? `${state.player.dollars || 0} $` : nombre(state.score);   // roguelite : les dollars
      if (change('score', sc)) score.textContent = sc;
      majSoins(state);
      majProgres(state); majRue(state); majRecord(state); majTemps(state); majCombo(state); majArmes(state); majGrenades(state); majLaser(state); const aDeux = majDuo(state, ou);
      poser('bords', bords.style, String(Math.round((1 - (state.echelleRalenti ?? state.echelleTemps)) / (1 - LENT) * 10) / 10), 'opacity');
      if (dernierPv !== null && p.hp < dernierPv) voileT = performance.now();
      dernierPv = p.hp;
      const touche = !aDeux && performance.now() - voileT < 180;   // à deux, c'est le portrait du blessé qui rougit, pas tout l'écran
      poser('voile', voile.style, touche ? '1' : '0', 'opacity');
      poser('faible', voile, !touche && !aDeux && !state.over && p.hp < 35 ? 'faible' : '', 'className');
      if (montrerIps) poser('ips', ips, `${Math.round(fps)} i/s${ms !== null ? ` · ${ms.toFixed(1)} ms` : ''} · ${styleTexte}`);
    },
  };
}
