// Les cartes d'une partie roguelite, dans l'ordre, et ce qu'on y fait. Pur : lu par le HUD, la carte et le calque.
//   carteDe(quartier) → id de la carte ; etape(state) → { texte, cible { x, y } | null, repere, sue } : ce qu'il faut faire maintenant ;
//     sue : on sait où c'est, la carte le montre sans l'avoir vu ; MISSIONS[id] : textes du pick-up et de l'objectif accompli.
import { prochain, zoneEn } from './zones.js';
import { CHAUFFE_S } from './siege.js';

export const PARCOURS = ['suburbs', 'stripmall', 'tripledeckers', 'downtown', 'port'];
export const carteDe = quartier => PARCOURS[(Math.max(1, quartier) - 1) % PARCOURS.length];
export const GENEREES = [...new Set(PARCOURS)];      // cartes refaites à chaque chargement

export const MISSIONS = {
  suburbs: {
    conseil: 'le bruit les attire', manque: 'Les clés manquent :', refus: 'Il faut les clés du pick-up', partir: 'Forcer le barrage avec', sortie: 'PICK-UP · SORTIE',
    trouve: 'Les clés du pick-up', annonce: ['LES CLÉS DU PICK-UP', 'Rejoignez le pick-up au barrage'],
  },
  stripmall: {
    conseil: 'gare aux alarmes', manque: 'Réservoir vide :', refus: 'Le réservoir est vide', partir: 'Faire le plein et partir avec', sortie: 'PICK-UP',
    trouve: 'Un jerrican plein', annonce: ['DE L’ESSENCE', 'Ramenez le jerrican au pick-up'],
  },
  tripledeckers: {
    conseil: 'les pillards sont armés, mettez-vous à couvert', manque: 'Réservoir vide :', refus: 'Le réservoir est vide', partir: 'Faire le plein et partir avec', sortie: 'PICK-UP',
    trouve: 'L’essence des pillards', annonce: ['L’ESSENCE EST À VOUS', 'Ramenez-la au pick-up'],
  },
  downtown: {
    conseil: 'la lampe réveille les dormeurs', manque: 'Il manque les médicaments :', refus: 'Rapportez d’abord la glacière', partir: 'Charger la glacière et partir avec', sortie: 'PICK-UP',
    trouve: 'La glacière', annonce: ['LES MÉDICAMENTS', 'Les deux mains prises : un coup de pied, ou la fuite'],
  },
  port: {
    conseil: 'barricades, propane, voitures : fermez les passages', manque: '', refus: '', partir: '', sortie: 'FERRY',
    trouve: '', annonce: ['LES MOTEURS SONT CHAUDS', 'À bord ! Larguez les amarres'],
  },
};
export const missionDe = state => MISSIONS[state.map.id] || MISSIONS.suburbs;

export function etape(state) {
  const r = state.rogue, { map } = state, q = map.issue;
  if (q) return { texte: q.pickup ? 'Partez avec le pick-up blindé' : 'Trouvez la sortie', cible: map.sortie, repere: q.pickup ? 'PICK-UP BLINDÉ' : 'SORTIE', sue: !!r.essaim || !!(r.base && r.base.radio > 1) };   // la horde est là, ou le poste de radio de la base l'a repérée
  if (r.abri) return { texte: 'Dépensez, reposez-vous, puis repartez', cible: null, repere: '' };
  if (map.id === 'stripmall') {
    if (r.cles) return { texte: 'Ramenez le jerrican au pick-up', cible: null, repere: '' };
    if (r.courant) return { texte: 'Prenez un jerrican dans la réserve', cible: map.essence, repere: 'JERRICAN', sue: true };
    return { texte: 'Rallumez le groupe électrogène', cible: map.objectif, repere: 'GROUPE ÉLECTROGÈNE' };
  }
  if (map.id === 'tripledeckers') return r.cles ? { texte: 'Ramenez l’essence au pick-up', cible: null, repere: '' } : { texte: 'Volez l’essence dans le camp des pillards', cible: map.objectif, repere: 'CAMP DES PILLARDS', sue: true };
  if (map.id === 'port') {
    const s = r.siege;
    if (s.etat === 'pret') return { texte: 'Montez à bord et larguez les amarres', cible: map.sortie, repere: 'FERRY', sue: true };
    if (s.etat === 'chauffe') { const t = Math.ceil(CHAUFFE_S - s.chauffe); return { texte: s.loin ? 'Revenez près du ferry' : `Tenez encore ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, cible: map.sortie, repere: 'FERRY', sue: true }; }
    return { texte: 'Préparez la défense, puis démarrez le ferry', cible: map.objectif, repere: 'FERRY', sue: true };
  }
  if (map.id === 'downtown') {
    const p = state.player, z = zoneEn(map, p.x, p.y), g = r.glaciere;
    // la cible, ou l'escalier qui y mène quand elle est dans une autre zone
    const aller = (texte, cible, repere) => { const c = prochain(state, z, zoneEn(map, cible.x, cible.y), state.player, cible); return { texte, cible: c || cible, repere: c ? `${c.verbe} ${c.nom}`.toUpperCase() : repere, sue: true }; };
    if (!r.trouvee) return aller('Trouvez les médicaments, au 3e étage de l’hôpital', map.objectif, 'MÉDICAMENTS');
    return p.porte || r.cles ? { ...aller('Ramenez la glacière au pick-up', map.sortie, ''), sue: !!z } : aller('Reprenez la glacière', g, 'GLACIÈRE');
  }
  return r.cles ? { texte: 'Rejoignez le pick-up au barrage', cible: null, repere: '' } : { texte: 'Trouvez les clés du pick-up', cible: map.objectif, repere: 'CLÉS' };
}
