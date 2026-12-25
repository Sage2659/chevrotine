// Les deux commerces de l'abri (abri.js) : l'armurier répare et améliore, le marchand vend. Pur.
//   offres(state, sorte) → [{ cle, groupe, nom, detail, prix, ok, reste }] ; sorte : 'etabli' (l'armurier) ou 'marchand' ;
//     ok : le héros a de quoi payer et de la place ; refus : pourquoi non ; reste : exemplaires en rayon (marchand)
//   acheter(state, sorte, cle) → l'offre achetée, ou null ; événement 'achat' { x, y, sorte, cle, prix }
//   garnir(state) : le rayon du marchand, tiré une fois par abri
// Prix réglés pour 150 à 250 $ par quartier : ce que rapportent 20 à 35 fouilles, sur 160 lieux possibles (un quartier contient
// environ 1 100 $, mais les seuls gestes de fouille y prennent toute la journée) : à chaque abri, une ou deux choses à choisir.
import { ETYPES, WEAPONS } from './config.js';
import { GRENADES_MAX } from './grenades.js';
import { donner, SOINS } from './rogue.js';
import { capacite, portee, reserve } from './inventaire.js';
import { aReparer, devis, MIN_CASSEE, prixCoup, reparer } from './abri.js';
import { AMELIORATIONS, ameliorations, ameliorer, prixDe, reglee, usureMax } from './ameliorations.js';

const LASER = [90, 150], LASER_MAX = LASER.length;   // visée laser : pour toutes les armes à feu, comme dans les autres modes
// Le rayon : prix d'un lot, lots en stock, ce que contient un lot.
const RAYON = {
  pansement: { nom: 'Pansement', prix: 8, stock: 3, objet: { k: 'pansement', n: 1 } },
  bandage: { nom: 'Bandage', prix: 20, stock: 2, objet: { k: 'bandage', n: 1 } },
  trousse: { nom: 'Trousse de soins', prix: 55, stock: 1, objet: { k: 'trousse', n: 1 } },
  cartouches: { nom: '12 cartouches', prix: 14, stock: 4, objet: { k: 'cartouches', n: 12 } },
  balles: { nom: '6 balles', prix: 10, stock: 4, objet: { k: 'balles', n: 6 } },
  grenade: { nom: 'Grenade', prix: 30, stock: 2, objet: { k: 'grenade', n: 1 } },
};
// Arme du jour : une seule, parmi celles que le héros n'a pas (une arme cassée se répare à côté) ; de : premier abri où on la trouve.
const ARMES = { bat: { prix: 60, de: 1 }, pied: { prix: 70, de: 1 }, barre: { prix: 70, de: 1 }, pistol: { prix: 60, de: 1 }, hache: { prix: 100, de: 2 }, katana: { prix: 190, de: 3 } };
const BALLES_VENDUES = 12;

export function garnir(state) {
  const r = state.rogue, choix = Object.keys(ARMES).filter(id => !state.arsenal[id].unlocked && !state.arsenal[id].cassee && r.quartier >= ARMES[id].de);
  r.rayon = Object.fromEntries(Object.entries(RAYON).map(([k, o]) => [k, o.stock]));
  r.armeDuJour = choix.length ? choix[Math.min(choix.length - 1, Math.floor(state.rng() * choix.length))] : null;
}

const pc = x => `${Math.round(x * 100)} %`;
const coups = (id, st) => { const n = Math.ceil(ETYPES.zombie.hp / reglee(WEAPONS[id], st).dmg), mot = WEAPONS[id].type === 'melee' ? 'coup' : 'balle'; return `${n} ${mot}${n > 1 ? 's' : ''}`; };
// Ce que le niveau suivant change, en clair : avant → après.
function effet(state, id, k) {
  const w = WEAPONS[id], st = state.arsenal[id], apres = { ...st, plus: { ...st.plus, [k]: (st.plus && st.plus[k] || 0) + 1 } }, a = reglee(w, st), b = reglee(w, apres);
  if (k === 'degats') return `${a.dmg} → ${b.dmg} · un zombie en ${coups(id, apres)} au lieu de ${parseInt(coups(id, st))}`;
  if (k === 'solidite') return `Tient ${usureMax(id, st)} → ${usureMax(id, apres)} coups`;
  if (k === 'recharge') return `Recharge ${a.reload.toFixed(1).replace('.', ',')} → ${b.reload.toFixed(1).replace('.', ',')} s`;
  return `Chargeur ${a.mag} → ${b.mag} balles`;
}

export function offres(state, sorte) {
  const p = state.player, d = p.dollars || 0, out = [];
  const offre = (cle, groupe, nom, detail, prix, plus = {}) => {
    const o = { cle, groupe, nom, detail, prix, ok: true, refus: '', ...plus };
    if (o.ok && prix > d) { o.ok = false; o.refus = `Il manque ${prix - d} $`; }
    out.push(o);
  };
  if (sorte === 'marchand') {
    if (!state.rogue.rayon) garnir(state);
    const { rayon, armeDuJour } = state.rogue;
    for (const k in RAYON) {
      const o = RAYON[k], reste = rayon[k];
      if (k === 'balles' && !portee(state, 'poing')) continue;
      const plein = k === 'grenade' ? (p.grenades || 0) >= GRENADES_MAX : k === 'cartouches' && reserve(state, 'epaule').ammo >= capacite(portee(state, 'epaule') || 'double');
      const detail = SOINS[k] ? `+${SOINS[k].gain} santé · vous en avez ${p.soins[k]}` : k === 'grenade' ? `Vous en avez ${p.grenades || 0} sur ${GRENADES_MAX}` : k === 'balles' ? `Arme de poing · vous en avez ${reserve(state, 'poing').ammo}` : `Arme d’épaule · vous en avez ${reserve(state, 'epaule').ammo}`;
      offre('rayon:' + k, 'En rayon', o.nom, detail, o.prix, { reste, ...(!reste ? { ok: false, refus: 'Épuisé' } : plein ? { ok: false, refus: 'Sac plein' } : {}) });
    }
    if (armeDuJour) offre('arme:' + armeDuJour, 'Arme du jour', WEAPONS[armeDuJour].name, armeDuJour === 'pistol' ? `Avec ${BALLES_VENDUES} balles · bruyant` : `Neuve · un zombie en ${coups(armeDuJour, state.arsenal[armeDuJour])}`, ARMES[armeDuJour].prix, { reste: 1 });
    return out;
  }
  // l'armurier : l'arme en main d'abord, puis la plus abîmée
  const enMain = r => (r.id === p.weapon ? 0 : 1);
  for (const r of aReparer(state).sort((a, b) => enMain(a) - enMain(b) || a.usure / a.max - b.usure / b.max)) {
    const { coups: n, prix } = devis(state, r), etat = r.cassee ? 'Cassée' : `État ${pc(r.usure / r.max)}`;
    if (!n) offre('reparer:' + r.id, 'Réparer', WEAPONS[r.id].name, etat, Math.ceil((r.cassee ? MIN_CASSEE : 1) * prixCoup(r)));
    else offre('reparer:' + r.id, 'Réparer', WEAPONS[r.id].name, prix < r.cout ? `${etat} → ${pc((r.usure + n) / r.max)} · à neuf : ${r.cout} $` : `${etat} → 100 %`, prix);
  }
  const armes = Object.keys(state.arsenal).filter(id => state.arsenal[id].unlocked).sort((a, b) => enMain({ id: a }) - enMain({ id: b }));
  for (const id of armes) for (const k of ameliorations(id)) {
    const n = state.arsenal[id].plus && state.arsenal[id].plus[k] || 0, a = AMELIORATIONS[k], prix = prixDe(id, k); if (n >= prix.length) continue;
    offre(`plus:${id}:${k}`, WEAPONS[id].name, a.nom + (prix.length > 1 ? ' ' + 'I'.repeat(n + 1) : ''), effet(state, id, k), prix[n]);
  }
  const l = state.laser.niveau;
  if (l < LASER_MAX) offre('laser', 'Armes à feu', l ? 'Visée laser II' : 'Visée laser', l ? 'Trait plus long, tirs plus serrés' : 'Montre où part le tir, et le resserre', LASER[l]);
  return out;
}

export function acheter(state, sorte, cle) {
  const o = offres(state, sorte).find(x => x.cle === cle), p = state.player; if (!o || !o.ok) return null;
  const [genre, id, k] = cle.split(':');
  if (genre === 'reparer') reparer(state, id);       // il encaisse lui-même
  else {
    p.dollars -= o.prix;
    if (genre === 'rayon') { state.rogue.rayon[id]--; donner(state, { ...RAYON[id].objet, achete: true }); }
    else if (genre === 'arme') { state.rogue.armeDuJour = null; donner(state, { k: 'arme', id, n: id === 'pistol' ? BALLES_VENDUES : 1, echange: true }); }
    else if (genre === 'plus') ameliorer(state, id, k);
    else { state.laser.niveau++; state.laser.actif = true; }
  }
  state.events.push({ type: 'achat', x: p.x, y: p.y, sorte, cle, prix: o.prix });
  return o;
}
