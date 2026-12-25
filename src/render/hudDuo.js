// À deux : un bloc par héros, dans son coin en haut de l'écran, le second en miroir du premier (la disposition des jeux LEGO).
// Portrait cerclé de la couleur du héros, cœurs, endurance, arme en main et ses munitions, grenades, soins, armes portées ; dessous, ce qu'il
// vient de ramasser. Ce qui est commun (chrono, argent, niveau, élan) reste au milieu : hud.js. Le DOM n'est touché que si une valeur change.
//   createDuo(racine) → { montrer(oui), portraits([canvas, canvas]), update(state), fils: [div, div] }
//   enCoeurs(pv) → remplissage de chaque cœur, de 0 à 1.
import { WEAPONS } from '../sim/config.js';
import { RARETES, rareteDe } from '../sim/inventaire.js';
import { ENDURANCE } from '../sim/weapons.js';
import { SPECIALS } from '../sim/elements.js';
import { REANIME_S } from '../sim/coop.js';
import { DUEL } from '../sim/duel.js';
import { COULEURS_DUEL } from './duel.js';
import { barreArmes, enMain, POLICE_TEXTE, POLICE_TITRE } from './hud.js';
import { profilArme } from './weaponModels.js';
import { icone } from './icones.js';

export const COULEUR_J1 = '#ffb347', COULEUR_J2 = '#5fd0ff';   // couleur de chaque héros : son bloc, son viseur et son repère (overlay.js)
export const COEURS = 5, FAIBLE = .3;
const COUP_MS = 260, LARGE = 340, HAUT = 200;        // LARGE, HAUT : la place d'un bloc à l'écran, avec un peu de marge
export const enCoeurs = pv => Array.from({ length: COEURS }, (_, i) => Math.max(0, Math.min(1, Math.ceil(Math.max(0, pv)) * COEURS / 100 - i)));
const COEUR = 'polygon(50% 100%, 0 45%, 0 22%, 15% 4%, 34% 0, 50% 16%, 66% 0, 85% 4%, 100% 22%, 100% 45%)';
const css = () => `
  .duo { position: fixed; z-index: 1; top: 16px; width: 300px; display: none; font-family: ${POLICE_TEXTE}; color: var(--hud-chiffres); text-shadow: 0 1px 0 #000, 0 0 6px rgba(0,0,0,.8); } .duo.vu { display: block; }
  .duo { transition: opacity .2s; } .duo.dessous { opacity: .25; }
  .duo.j1 { left: 20px; --moi: ${COULEUR_J1}; } .duo.j2 { right: 20px; --moi: ${COULEUR_J2}; }
  .duel .duo.j1 { --moi: ${COULEURS_DUEL[0]}; } .duel .duo.j2 { --moi: ${COULEURS_DUEL[1]}; }
  .duel .duo-tete, .duel .duo-vie { display: none; } .duel .duo.coup .duo-mun { color: #ff3b30; }   /* duel : ni portrait ni cœurs */
  .duo-haut, .duo-vie, .duo-arme, .duo-poches, .duo-armes { display: flex; align-items: center; } .duo-haut { gap: 12px; align-items: flex-start; }
  .duo.j2 .duo-haut, .duo.j2 .duo-vie, .duo.j2 .duo-arme, .duo.j2 .duo-poches, .duo.j2 .duo-armes { flex-direction: row-reverse; }
  .duo-tete { position: relative; flex: none; width: 88px; height: 88px; box-sizing: border-box; border: 4px solid var(--moi); border-radius: 50%; background: #1b1716; box-shadow: 0 0 0 2px rgba(0,0,0,.6), 0 3px 8px rgba(0,0,0,.6); }
  .duo-tete canvas { display: block; width: 100%; height: 100%; border-radius: 50%; } .duo-tete b { position: absolute; bottom: -9px; left: 50%; transform: translateX(-50%); padding: 0 7px; border-radius: 9px; background: var(--moi); color: #17120f; font-size: 13px; line-height: 18px; font-weight: 800; text-shadow: none; }
  .duo-infos { flex: 1; min-width: 0; padding-top: 3px; } .duo-vie { gap: 4px; }
  .duo-coeur { position: relative; width: 23px; height: 21px; filter: drop-shadow(0 1px 0 #000) drop-shadow(0 0 2px rgba(0,0,0,.8)); } .duo-coeur::before, .duo-coeur i { content: ''; position: absolute; inset: 0; clip-path: ${COEUR}; background: rgba(20,14,14,.8); }
  .duo-coeur i { background: linear-gradient(#ff6a5c, #c9302c 60%) no-repeat; } .duo.j2 .duo-coeur i { background-position: 100% 0; } .duo.faible .duo-vie { animation: duo-pouls .5s ease-in-out infinite alternate; } @keyframes duo-pouls { to { opacity: .55; } }
  .duo-souffle { height: 5px; margin-top: 6px; border-radius: 2px; background: rgba(0,0,0,.55); box-shadow: 0 0 0 1px rgba(0,0,0,.4); overflow: hidden; width: 131px; } .duo-souffle i { display: block; height: 100%; background: #e8c547; } .duo.j2 .duo-souffle, .duo.j2 .duo-souffle i, .duo.j2 .duo-releve, .duo.j2 .duo-releve i { margin-left: auto; }
  .duo-arme { gap: 9px; height: 30px; margin-top: 6px; } .duo-arme .profil { max-width: 88px; height: 26px; object-fit: contain; image-rendering: pixelated; filter: drop-shadow(0 1px 1px #000); } .duo.j2 .duo-arme .profil { transform: scaleX(-1); }
  .duo-mun { font: normal 27px/30px ${POLICE_TITRE}; white-space: nowrap; } .duo-mun small { font-size: 16px; color: var(--hud-secondaire); } .duo-arme.vide .duo-mun { color: var(--hud-sante-basse); }
  .duo-poches { gap: 12px; height: 24px; margin-top: 10px; font-weight: 800; font-size: 15px; } .duo-poches span { display: flex; align-items: center; gap: 4px; white-space: nowrap; } .duo-poches .aucun { opacity: .4; } .duo-poches .tenue { color: var(--moi); }
  .duo-poches em { font: 700 12px ${POLICE_TEXTE}; color: #9fd8a8; } .duo-armes { gap: 4px; } .duo-armes s { width: 16px; height: 5px; border-radius: 1px; background: rgba(255,255,255,.3); border-bottom: 2px solid transparent; } .duo-armes s.courante { background: var(--moi); }
  .duo-terre { display: none; font-weight: 800; font-size: 17px; line-height: 21px; color: #ff7a3c; } .duo.j2 .duo-terre { text-align: right; } .duo-releve { display: none; height: 7px; width: 131px; margin-top: 7px; border-radius: 2px; background: rgba(0,0,0,.6); overflow: hidden; } .duo-releve i { display: block; height: 100%; background: #7fe07f; }
  .duo.terre .duo-terre, .duo.terre .duo-releve { display: block; } .duo.terre .duo-vie, .duo.terre .duo-souffle { display: none; } .duo.terre .duo-tete canvas { filter: grayscale(1) brightness(.6); } .duo.terre .duo-arme, .duo.terre .duo-poches { opacity: .4; }
  .duo.coup .duo-tete { border-color: #ff3b30; transform: translate(2px, -2px); } .duo.coup .duo-tete canvas { filter: sepia(1) saturate(6) hue-rotate(-40deg); }
  .duo-fil { margin-top: 8px; font-size: 13px; line-height: 18px; font-weight: 600; color: rgba(235,238,243,.9); } .duo.j2 .duo-fil { text-align: right; } .duo-fil div { transition: opacity .5s; } .duo-fil .plein { color: #ffb347; }
  @media (max-width: 900px), (max-height: 480px) { .duo { zoom: .72; } }
`;

export function createDuo(racine) {
  if (!document.getElementById('duo-style')) { const st = document.createElement('style'); st.id = 'duo-style'; st.textContent = css(); document.head.append(st); }
  const el = (cls, parent, tag = 'div') => { const d = document.createElement(tag); if (cls) d.className = cls; parent.appendChild(d); return d; };
  const blocs = [0, 1].map(n => {
    const b = el(`duo j${n + 1}`, racine), haut = el('duo-haut', b), tete = el('duo-tete', haut), infos = el('duo-infos', haut);
    el('', tete, 'b').textContent = `J${n + 1}`;
    const vie = el('duo-vie', infos), coeurs = enCoeurs(100).map(() => el('', el('duo-coeur', vie, 'span'), 'i')), souffle = el('', el('duo-souffle', infos), 'i');
    el('duo-terre', infos).textContent = 'À TERRE'; const releve = el('', el('duo-releve', infos), 'i');
    const arme = el('duo-arme', infos), image = el('', arme, 'span'), mun = el('duo-mun', arme, 'span'), gros = document.createTextNode(''); mun.append(gros); const petit = el('', mun, 'small');
    const poches = el('duo-poches', b), poche = nom => { const s = el('', poches, 'span'); s.append(icone(nom, 21)); return [s, el('', s, 'b')]; }, grenades = poche('grenade'), lame = poche('lame'), soins = poche('soin'), armes = el('duo-armes', poches), etats = el('', poches, 'em');
    return { n, b, tete, vie, coeurs, souffle, releve, arme, image, gros, petit, grenades, lame, soins, armes, etats, fil: el('duo-fil', b), cache: {}, vue: {}, pv: null, coupT: -1e9 };
  });
  const poser = (B, cle, noeud, v, prop = 'textContent') => { if (B.cache[cle] !== v) { B.cache[cle] = v; noeud[prop] = v; } };
  let vu = false;

  function maj(B, state, p) {
    const V = B.vue, D = state.duel; V.duel = D; V.rogue = state.rogue; V.map = state.map; V.arsenal = p.arsenal || state.arsenal; V.player = p;   // la partie vue par lui : son arsenal
    enCoeurs(p.hp).forEach((f, i) => poser(B, 'c' + i, B.coeurs[i].style, `${Math.round(f * 100)}% 100%`, 'backgroundSize'));
    poser(B, 'souffle', B.souffle.style, `${Math.round(Math.max(0, Math.min(1, (p.endurance ?? ENDURANCE.max) / ENDURANCE.max)) * 100)}%`, 'width');
    poser(B, 'releve', B.releve.style, `${Math.round(Math.max(0, Math.min(1, D ? 1 - (p.retourT || 0) / DUEL.retour : (p.releve || 0) / REANIME_S)) * 100)}%`, 'width');   // duel : il revient tout seul
    const t = performance.now(); if (B.pv !== null && p.hp < B.pv) B.coupT = t; B.pv = p.hp;
    poser(B, 'bloc', B.b, `duo j${B.n + 1} vu${p.aTerre ? ' terre' : p.hp < FAIBLE * 100 ? ' faible' : ''}${t - B.coupT < COUP_MS ? ' coup' : ''}${B.dessous ? ' dessous' : ''}`, 'className');
    const m = enMain(V); poser(B, 'gros', B.gros, m.gros, 'data'); poser(B, 'petit', B.petit, m.petit); poser(B, 'vide', B.arme, m.vide ? 'duo-arme vide' : 'duo-arme', 'className');
    if (B.cache.image !== m.image) { B.cache.image = m.image; B.image.replaceChildren(...(m.image ? [profilArme(m.image, 4)] : [])); } poser(B, 'nom', B.arme, m.nom, 'title');
    const S = p.specials && p.specials[0], g = S ? S.n : p.grenades || 0; poser(B, 'gren', B.grenades[1], `${g}${S ? ` ${SPECIALS[S.id].bref}` : ''}`); poser(B, 'grenCl', B.grenades[0], p.grenadeMain ? 'tenue' : g ? '' : 'aucun', 'className');
    poser(B, 'grenVu', B.grenades[0].style, D ? 'none' : '', 'display'); poser(B, 'lameVu', B.lame[0].style, D ? '' : 'none', 'display');   // duel : le couteau, en main ou lancé, à la place des grenades
    if (D) { const la = V.arsenal.couteau.unlocked; poser(B, 'lame', B.lame[1], p.lameSienne && p.lameAutre ? 'COUTEAU ×2' : la ? 'COUTEAU' : state.duel.lames.some(l => l.prop === p.n) ? 'LANCÉ' : 'PRIS'); poser(B, 'lameCl', B.lame[0], la ? '' : 'aucun', 'className'); }
    const s = state.rogue && p.soins ? Object.values(p.soins).reduce((a, b) => a + b, 0) : -1; poser(B, 'soinsVu', B.soins[0].style, s < 0 ? 'none' : '', 'display'); poser(B, 'soins', B.soins[1], String(s)); poser(B, 'soinsCl', B.soins[0], s ? '' : 'aucun', 'className');
    poser(B, 'etats', B.etats, state.rogue ? [p.deguise && 'DÉGUISÉ', p.propreT > 0 && `SANS ODEUR ${Math.ceil(p.propreT)} s`, p.defib > 0 && 'DÉFIBRILLATEUR'].filter(Boolean)[0] || '' : '');
    let cle = m.id; for (const id in V.arsenal) if (V.arsenal[id].unlocked) cle += id + rareteDe(V.arsenal[id]);
    if (B.cache.armes !== cle) {
      B.cache.armes = cle; B.armes.replaceChildren(...(D ? [] : barreArmes(V)).filter(o => !o.prochaine).map(o => {
        const c = document.createElement('s'), q = state.rogue ? rareteDe(V.arsenal[o.id]) : 0; c.title = WEAPONS[o.id].name; if (o.id === m.id) c.className = 'courante'; if (q) c.style.borderBottomColor = RARETES[q].couleur; return c;
      }));
    }
  }
  return {
    fils: blocs.map(B => B.fil),
    montrer(oui) { if (vu === oui) return; vu = oui; for (const B of blocs) { B.pv = null; B.cache.bloc = undefined; if (!oui) B.b.className = `duo j${B.n + 1}`; } },
    portraits(images) { blocs.forEach((B, i) => { const a = B.tete.querySelector('canvas'); if (a) a.remove(); if (images && images[i]) B.tete.prepend(images[i]); }); },
    // ou(p) → [x, y] à l'écran : un héros debout derrière un bloc le rend transparent.
    update(state, ou = null) {
      if (ou) { const L = innerWidth, pts = state.joueurs.map(ou), k = L <= 900 || innerHeight <= 480 ? .72 : 1; for (const B of blocs) B.dessous = pts.some(([x, y]) => (B.n ? L - x : x) < LARGE * k && y < HAUT * k); }
      state.joueurs.forEach((p, i) => maj(blocs[i], state, p));
    },
  };
}
