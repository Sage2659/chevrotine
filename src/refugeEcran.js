// L'écran de la base : la maison en coupe (render/baseDessin.js), une case par pièce, et le panneau de la pièce choisie. Un écran du menu (menu.js).
//   createRefugeEcran(refuge, { tactile, surSon(nom) }) → { n (la section), ouvrir(), tick(dt), bouger(dir) (flèches, croix), retour() → vrai s'il l'a traité,
//     agir(bouton, clavier) → 'partir' | 'quitter' | null, foyer() } ; le menu garde le clavier, la manette et la souris.
import { MATERIAUX, NIVEAU_MAX, PIECES, PRODUITS, TALENTS, cout, nomMateriau, production, refus, refusTalent } from './sim/base.js';
import { MAISON, dessinerBase, icone, planBase } from './render/baseDessin.js';

const IMAGE_S = 1 / 20;                              // le dessin avance à 20 images par seconde
const CSS = `
  .r-refuge { background: #0b0f1e; overflow: hidden !important; } .r-fond { position: absolute; left: 0; top: 0; image-rendering: pixelated; }
  .r-icone { width: 1.35em; height: 1.35em; image-rendering: pixelated; vertical-align: -.3em; }
  .r-tete { position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center; gap: .5em 1.4em; padding: .7em 1.2em 1.4em; background: linear-gradient(180deg, rgba(8,6,8,.85), transparent); pointer-events: none; }
  .r-tete h2 { margin: 0; font: 2.4em/1 Pixelta, monospace; letter-spacing: .05em; color: var(--accent); white-space: nowrap; } .r-stock { display: flex; flex-wrap: wrap; gap: .3em 1.1em; font-weight: 700; } .r-stock span { white-space: nowrap; } .r-stock small { font-size: .8em; font-weight: 500; color: var(--doux); }
  .r-piece { position: absolute; padding: 0; border: 0; background: none; cursor: pointer; text-align: left; overflow: visible; box-shadow: inset 0 0 0 1px transparent; }
  .r-piece span { position: absolute; left: 0; top: 0; padding: .1em .45em; font-size: .74em; font-weight: 700; line-height: 1.35; background: rgba(12,9,9,.74); white-space: nowrap; } .r-piece i { font-style: normal; letter-spacing: .05em; color: #e6b84a; margin-left: .4em; }
  .r-piece em { position: absolute; right: .25em; top: .25em; padding: .05em .5em; border-radius: 1em; font-style: normal; font-weight: 800; font-size: .84em; color: #14210f; background: var(--vert); }
  .r-piece.vide span { color: var(--doux); } .r-piece.peut span::after { content: ' ▲'; color: var(--vert); }
  .r-piece:hover { box-shadow: inset 0 0 0 2px rgba(244,236,228,.4); } .r-piece.choisi { box-shadow: inset 0 0 0 2px var(--accent); } .r-piece:focus { outline: 0; box-shadow: inset 0 0 0 3px #fff; }
  .r-cote { position: absolute; right: 0; top: 0; bottom: 0; width: clamp(280px, 31%, 34em); box-sizing: border-box; display: flex; flex-direction: column; gap: .8em; padding: 1.2em 1.4em; background: linear-gradient(180deg, rgba(26,20,20,.95), rgba(14,12,13,.97)); box-shadow: 0 0 0 1px var(--trait), 0 0 3em rgba(0,0,0,.6); }
  .r-detail { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: rgba(244,236,228,.3) transparent; margin: 0 -.5em; padding: .2em .5em; touch-action: pan-y; }
  .r-detail h3 { margin: 0; font: 2em/1.05 Pixelta, monospace; letter-spacing: .04em; } .r-detail h3 i { font-style: normal; font-size: .7em; color: #e6b84a; margin-left: .4em; white-space: nowrap; }
  .r-detail h4 { margin: 1.1em 0 .3em; font-size: .78em; text-transform: uppercase; letter-spacing: .1em; color: var(--doux); } .r-detail .m-bouton { width: 100%; box-sizing: border-box; margin-top: .6em; white-space: normal; }
  .r-role { color: var(--doux); } .r-note { min-height: 1.35em; color: var(--vert); font-weight: 600; } .r-note.refus { color: #ffb9a8; } .r-note:empty { display: none; }
  .r-cout { display: flex; flex-wrap: wrap; gap: .3em 1.1em; font-weight: 700; } .r-cout .non { color: #ff9d8c; } .r-cout small { font-weight: 500; color: var(--doux); }
  .r-barre { height: .5em; margin: .5em 0 .3em; border-radius: .3em; overflow: hidden; background: rgba(244,236,228,.12); } .r-barre i { display: block; height: 100%; background: var(--vert); }
  .r-cote .non { opacity: .6; } .r-talent { display: grid; grid-template-columns: 1fr auto; gap: 0 1em; text-align: left; justify-content: stretch; } .r-talent small { display: block; font-weight: 500; letter-spacing: 0; color: var(--doux); } .r-talent.acquis { box-shadow: inset 0 0 0 1px rgba(127,209,127,.5); opacity: 1; } .r-talent.acquis b { color: var(--vert); }
  .r-bas { flex: none; border-top: 1px solid var(--trait); padding-top: .8em; } .r-bas h4 { margin: 0 0 .3em; font-size: .78em; text-transform: uppercase; letter-spacing: .1em; color: var(--doux); } .r-bas .m-rangee { margin-top: .7em; } .r-depart { font-weight: 600; } .r-depart .r-icone { margin-right: .25em; } .r-depart span { margin-right: .9em; } .r-depart .puce { white-space: nowrap; } .r-bas .m-bouton { padding-left: .4em; padding-right: .4em; flex: 1 1 auto; }
  @media (max-height: 520px) { .r-depart { font-size: .9em; line-height: 1.25; } }
  .r-refuge .m-bouton { min-height: 44px; } .r-refuge.droit .r-cote { top: auto; left: 0; width: auto; height: 50%; } .r-refuge.droit .r-tete { flex-wrap: wrap; }
  .doigt .r-tete { padding: .5em 1em 1em; } .doigt .r-tete h2 { font-size: 1.9em; } .doigt .r-cote { padding: .8em 1em; gap: .5em; } .doigt .r-bas { padding-top: .5em; } .doigt .r-bas .m-rangee { margin-top: .5em; } .doigt .r-detail h3 { font-size: 1.7em; } .doigt .r-detail h4 { margin-top: .7em; }
`;
const pips = n => '●'.repeat(n) + '○'.repeat(NIVEAU_MAX - n);
const duree = s => (s < 90 ? 'une minute' : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`);
const pluriel = (n, nom) => `${n} ${nom}${n > 1 ? 's' : ''}`;

export function createRefugeEcran(refuge, { tactile = false, surSon = () => {} } = {}) {
  if (!document.getElementById('refuge-style')) { const s = document.createElement('style'); s.id = 'refuge-style'; s.textContent = CSS; document.head.append(s); }
  const el = (balise, classe = '', ...enfants) => { const n = document.createElement(balise); if (classe) n.className = classe; if (balise === 'button') n.type = 'button'; n.append(...enfants); return n; };
  const bouton = (action, texte, { classe = '', cle = action, non = false } = {}) => { const n = el('button', 'm-bouton' + classe + (non ? ' non' : ''), ...[].concat(texte)); n.dataset.action = action; n.dataset.r = cle; if (non) n.setAttribute('aria-disabled', 'true'); return n; };
  const fond = el('canvas', 'r-fond'), ctx = fond.getContext('2d'), stock = el('div', 'r-stock'), tete = el('div', 'r-tete', el('h2', '', 'LA BASE'), stock);
  const detail = el('div', 'r-detail'), bas = el('div', 'r-bas'), cote = el('div', 'r-cote', detail, bas), cases = {};
  const n = el('section', 'r-refuge', fond, tete); n.dataset.ecran = 'base';
  for (const id in PIECES) { const c = cases[id] = el('button', 'r-piece'); c.dataset.action = 'piece'; c.dataset.r = 'piece:' + id; c.dataset.piece = id; n.append(c); }
  n.append(cote);
  let choix = 'dortoir', b = null, plan = null, pix = 0, t = 0, attente = 0, relire = 0, signature = '', mesure = '', note = ['', false];

  // ---------- place : la maison dans ce que le panneau laisse libre ----------
  function placer() {
    const l = n.clientWidth, h = n.clientHeight; if (!l || !h) return false;
    n.classList.toggle('droit', l < h);
    const p = cote.getBoundingClientRect(), o = n.getBoundingClientRect(), droit = l < h, m = [l, h, Math.round(p.width), Math.round(p.height), tete.offsetHeight].join();
    if (m === mesure) return true; mesure = m;
    const haut = tete.offsetHeight * .8, zl = droit ? l : l - p.width, zh = (droit ? p.top - o.top : h) - haut, dpr = globalThis.devicePixelRatio || 1;
    pix = Math.max(1, Math.floor(Math.min(zl / MAISON.l, zh / MAISON.h) * dpr)) / dpr;   // un pixel du dessin : un nombre entier de pixels d'écran
    fond.width = Math.ceil(l / pix); fond.height = Math.ceil(h / pix); fond.style.width = fond.width * pix + 'px'; fond.style.height = fond.height * pix + 'px';
    plan = planBase(fond.width, fond.height, { x: 0, y: haut / pix, l: zl / pix, h: zh / pix - (droit ? 0 : Math.max(0, Math.floor((zh / pix - MAISON.h) * .3))) });
    for (const id in cases) { const [x, y, w, k] = plan.pieces[id]; Object.assign(cases[id].style, { left: x * pix + 'px', top: y * pix + 'px', width: w * pix + 'px', height: k * pix + 'px' }); }
    return true;
  }

  // ---------- contenu ----------
  const puce = (k, texte, sous = '', classe = '') => el('span', classe, icone(k), ' ' + texte, ...(sous ? [el('small', '', ' ' + sous)] : []));
  function remplir() {
    b = refuge.lire();
    const p = PIECES[choix], q = b.pieces[choix], prod = production(b, choix), non = refus(b, choix, refuge.chien());
    const s = JSON.stringify([choix, b.stock, b.reserve, b.survivants, b.talents, b.points, note, Object.keys(PIECES).map(id => [b.pieces[id].n, (production(b, id) || {}).n]), prod && [duree(prod.reste), Math.round(prod.part * 50)]]);
    if (s === signature) return; signature = s;
    const garde = n.contains(document.activeElement) ? document.activeElement.dataset.r : null;
    stock.replaceChildren(...Object.keys(MATERIAUX).map(k => puce(k, String(b.stock[k]), tactile ? '' : nomMateriau(k, 2))));
    for (const id in cases) {
      const c = cases[id], v = b.pieces[id].n, pr = production(b, id), peut = !refus(b, id, refuge.chien());
      c.className = 'r-piece' + (v ? '' : ' vide') + (peut ? ' peut' : '') + (id === choix ? ' choisi' : '');
      c.replaceChildren(el('span', '', PIECES[id].nom, ...(v ? [el('i', '', pips(v))] : [])), ...(pr && pr.n ? [el('em', '', '+' + pr.n)] : []));
      c.setAttribute('aria-label', `${PIECES[id].nom}, ${v ? 'niveau ' + v : 'à construire'}`);
    }
    const d = [el('h3', '', p.nom, el('i', '', pips(q.n))), el('p', 'r-role', p.role + '.')];
    if (note[0]) { const m = el('p', 'r-note' + (note[1] ? ' refus' : ''), note[0]); m.setAttribute('role', 'status'); d.push(m); }
    if (q.n && choix !== 'entrainement') d.push(el('h4', '', 'Aujourd’hui'), ...(choix === 'armurerie' ? p.effets.slice(0, q.n) : [p.effets[q.n - 1]]).map(x => el('p', '', x + '.')));
    if (prod) {
      const jauge = el('i'); jauge.style.width = Math.round(prod.part * 100) + '%'; const nom = PRODUITS[p.produit.k].nom;
      d.push(el('div', 'r-barre', jauge), el('p', 'r-role', prod.n >= prod.max ? `${pluriel(prod.n, nom)} : c’est plein, récoltez.` : `${prod.n} sur ${prod.max} · la suite dans ${duree(prod.reste)}`));
      if (prod.n) d.push(bouton('recolter', `RÉCOLTER ${pluriel(prod.n, nom).toUpperCase()}`));
      const la = b.survivants.find(x => x.piece === choix), libre = b.survivants.find(x => !x.piece) || b.survivants[0];
      if (la) d.push(bouton('affecter', `${la.nom.toUpperCase()} TRAVAILLE ICI · RETIRER`)); else if (libre) d.push(bouton('affecter', `METTRE ${libre.nom.toUpperCase()} AU TRAVAIL · MOITIÉ PLUS VITE`));
    }
    if (choix === 'dortoir' && q.n) d.push(el('h4', '', 'Survivants'), ...(b.survivants.length ? b.survivants.map(x => el('p', '', `${x.nom} · ${x.piece ? PIECES[x.piece].nom.toLowerCase() : 'se repose'}`)) : []), ...(b.survivants.length < q.n ? [el('p', 'r-role', 'Un lit est libre : allez jusqu’au deuxième abri, quelqu’un vous suivra.')] : []));
    const talents = [];
    if (choix === 'entrainement' && q.n) {
      talents.push(el('h4', '', `Talents · ${pluriel(b.points, 'point')}`));
      for (const k in TALENTS) { const x = TALENTS[k], r = refusTalent(b, k), a = b.talents[k]; talents.push(bouton('talent', [el('span', '', x.nom, el('small', '', x.texte)), el('b', '', a ? 'ACQUIS' : r.startsWith('Salle') ? r : pluriel(x.prix, 'point'))], { classe: ' r-talent' + (a ? ' acquis' : ''), cle: 'talent:' + k, non: !!r })); }
      talents.push(el('p', 'r-role', 'Un point par quartier traversé, trois pour une victoire.'));
    }
    const c = cout(b, choix);
    if (c) d.push(el('h4', '', q.n ? `Niveau ${q.n + 1}` : 'À construire'), el('p', '', p.effets[q.n] + '.'), el('div', 'r-cout', ...Object.entries(c).map(([k, v]) => puce(k, String(v), `${nomMateriau(k, v)} · ${b.stock[k]} en réserve`, b.stock[k] < v ? 'non' : ''))),
      bouton('batir', q.n ? 'AMÉLIORER' : 'CONSTRUIRE', { classe: ' fort', non: !!non }), ...(p.chien && !refuge.chien() ? [el('p', 'r-role', non + '.')] : []));
    const haut = detail.dataset.piece === choix ? detail.scrollTop : 0; detail.dataset.piece = choix; detail.replaceChildren(...d, ...talents); detail.scrollTop = haut;
    // au prochain départ
    const part = Object.keys(PRODUITS).filter(k => b.reserve[k]).map(k => { const m = Math.min(PRODUITS[k].emporte, b.reserve[k]); return puce(k, pluriel(m, PRODUITS[k].nom), b.reserve[k] > m ? `sur ${b.reserve[k]}` : '', 'puce'); });
    const armes = ['barre de fer', 'pistolet', 'fusil à pompe'].slice(0, b.pieces.armurerie.n), pretes = Object.keys(PIECES).reduce((x, id) => x + ((production(b, id) || {}).n || 0), 0);
    if (armes.length) part.push(el('span', '', '+ ' + armes.join(', '))); if (b.pieces.radio.n) part.push(el('span', '', '+ montre'));
    bas.replaceChildren(el('h4', '', 'Au prochain départ'), el('p', 'r-depart', ...(part.length ? part : [el('span', 'r-role', 'Rien de plus que le fusil et le couteau.')])),
      el('div', 'm-rangee', bouton('partir', 'PARTIR', { classe: ' fort' }), ...(pretes ? [bouton('toutRecolter', `RÉCOLTER (${pretes})`)] : []), bouton('quitterBase', 'MENU')));
    if (garde) { const f = n.querySelector(`[data-r="${garde}"]`) || cases[choix]; f.focus({ preventScroll: true }); }
  }
  const dire = (texte, non = false) => { note = [texte, non]; };
  function choisir(id) { if (id === choix) return; choix = id; dire(''); remplir(); surSon('option'); }

  // ---------- se déplacer : l'élément le plus proche dans la direction ----------
  function bouger(dir) {
    const f = document.activeElement, tous = [...n.querySelectorAll('button')];
    if (!tous.includes(f)) { cases[choix].focus({ preventScroll: true }); return; }
    const a = f.getBoundingClientRect(), dansPanneau = cote.contains(f), v = dir === 'haut' || dir === 'bas', pas = dir === 'bas' || dir === 'droite' ? 1 : -1;
    const mieux = liste => {
      let m = null, dm = Infinity;
      for (const c of liste) {
        if (c === f) continue; const q = c.getBoundingClientRect();
        const d = v ? (pas > 0 ? q.top - a.bottom : a.top - q.bottom) : (pas > 0 ? q.left - a.right : a.left - q.right); if (d < -6) continue;
        const cote_ = v ? Math.max(0, Math.max(q.left, a.left) - Math.min(q.right, a.right)) : Math.max(0, Math.max(q.top, a.top) - Math.min(q.bottom, a.bottom));
        const centre = v ? Math.abs(q.left + q.width / 2 - a.left - a.width / 2) : Math.abs(q.top + q.height / 2 - a.top - a.height / 2);
        const s = Math.max(0, d) + cote_ * 3 + centre * .1; if (s < dm) { dm = s; m = c; }
      }
      return m;
    };
    let c = mieux(tous.filter(x => cote.contains(x) === dansPanneau));
    if (!c && dansPanneau && dir === (n.classList.contains('droit') ? 'haut' : 'gauche')) c = cases[choix];
    if (!c && !dansPanneau && dir === (n.classList.contains('droit') ? 'bas' : 'droite')) c = versPanneau();
    if (!c) return;
    c.focus({ preventScroll: true }); if (cote.contains(c)) c.scrollIntoView({ block: 'nearest' }); else choisir(c.dataset.piece);
  }
  const versPanneau = () => detail.querySelector('.m-bouton:not(.non)') || bas.querySelector('.fort');

  return {
    n, foyer: () => cases[choix],
    ouvrir() { note = ['', false]; signature = mesure = ''; attente = 0; relire = 0; const v = refuge.lire(); if (!Object.values(v.pieces).some(q => q.n)) dire('Personne ne vous attendait. Cette maison est à vous : relevez-la pièce par pièce.'); remplir(); this.tick(0); },
    tick(dt) {
      t += dt; relire -= dt; if (relire <= 0) { relire = 1; remplir(); }
      attente -= dt; if (attente > 0 || !placer()) return; attente = IMAGE_S;
      const d = new Date(); dessinerBase(ctx, fond.width, fond.height, plan, b, t, d.getHours() + d.getMinutes() / 60, refuge.chien());
    },
    bouger,
    retour() { if (!cote.contains(document.activeElement)) return false; cases[choix].focus({ preventScroll: true }); return true; },
    agir(q, clavier) {
      const a = q.dataset.action, nom = PIECES[choix].nom;
      if (a === 'partir') return 'partir'; if (a === 'quitterBase') return 'quitter';
      if (a === 'piece') { const deja = q.dataset.piece === choix; choisir(q.dataset.piece); if (clavier && deja) { const c = versPanneau(); if (c) { c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest' }); } } return null; }
      if (a === 'batir') {
        const non = refus(refuge.lire(), choix, refuge.chien());
        if (refuge.batir(choix)) { const v = refuge.lire().pieces[choix].n; dire(v > 1 ? `${nom} : niveau ${v}.` : `${nom} : c’est construit.`); surSon('batir'); } else { dire(non + '.', true); surSon('refus'); }
      } else if (a === 'recolter' || a === 'toutRecolter') { const v = refuge.recolter(a === 'recolter' ? choix : undefined); if (v) { dire('C’est rangé, prêt pour le prochain départ.'); surSon('recolte'); } }
      else if (a === 'affecter') { const avant = refuge.lire().survivants.some(x => x.piece === choix), v = refuge.affecter(choix); if (v) { dire(avant ? `${v} se repose.` : `${v} se met au travail.`); surSon('option'); } }
      else if (a === 'talent') { const k = q.dataset.r.slice(7), non = refusTalent(refuge.lire(), k); if (refuge.apprendre(k)) { dire(`${TALENTS[k].nom} : acquis.`); surSon('batir'); } else { dire(`${TALENTS[k].nom} : ${non.toLowerCase()}.`, true); surSon('refus'); } }
      else return null;
      remplir(); return null;
    },
  };
}
