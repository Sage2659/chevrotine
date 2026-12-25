// Les plans des bâtiments où l'on entre, dessinés à la main, une case (2 m) par jeton de deux lettres. Pur : sim/interieurs.js les pose.
//   PLANS : [{ id, taille [largeur, profondeur] (cases, sans les murs), pour (types ou genres de commerce), porte (colonne, au sud : la rue),
//     arriere (colonne au nord, [cote, rang] ailleurs, ou null), niveaux { 0, 1, 2, -1 } → un niveau ou plusieurs au choix, elargir (colonnes à doubler
//     quand le bâtiment est plus large), sans { jeton: remplaçant } quand il n'y a pas d'étage (es) ou de cave (tc) }]
//   Un niveau : { g: lignes, pieces [[genre, c, r, l, p]] (la première qui contient la case), tapis [[c, r, l, p, sorte]], dos { jeton: côté } }
// Jetons : ..  libre   ##  cloison   []  passage dans une cloison ; les autres : JETONS. Des jetons identiques qui se touchent font un seul meuble.
// es : l'escalier qui monte, tr : la trémie de celui qui vient d'en bas (une case de moins : la dernière marche est le palier), tc : la trappe de
// la cave ; dans une cave, es remonte sous la trappe. Chaque niveau garde l'escalier là où celui du dessous arrive.

// jeton → [meuble (render/meubles.js), conteneur à fouiller ou null, haut : on n'ouvre pas de fenêtre derrière]
export const JETONS = {
  // séjour
  cn: ['canape', null], fa: ['fauteuil', null], tb: ['tableBasse', null], tv: ['tele', null], bi: ['bibliotheque', 'placard', 1], bf: ['buffet', 'placard'], pi: ['piano', null, 1], ch: ['cheminee', null, 1],
  ho: ['horloge', null, 1], pl: ['plante', null], gu: ['gueridon', null], pm: ['porteManteau', null, 1],
  // cuisine
  fr: ['frigo', 'frigo', 1], ev: ['evier', 'placard'], pt: ['planTravail', 'placard'], cu: ['cuisiniere', null, 1], kc: ['kitchenette', 'placard', 1], gm: ['gardeManger', 'placard', 1], tp: ['petiteTable', null], tg: ['table', null],
  // chambres
  ld: ['litDouble', null], ls: ['lit', null], lf: ['litFer', null], ar: ['armoire', 'armoireLinge', 1], co: ['commode', 'placard'], cf: ['coiffeuse', 'placard', 1], cv: ['chevet', null], ml: ['malle', 'placard'], cx: ['couture', null],
  le: ['litEnfant', null], sp: ['litsSuperposes', null, 1], bc: ['berceau', null], cj: ['coffreJouets', 'placard'], be: ['bureauEnfant', null], ej: ['etagereJouets', 'placard', 1],
  // bains
  bg: ['baignoire', null], dc: ['douche', null, 1], lw: ['lavaboWc', 'pharmacieMurale', 1], pn: ['panierLinge', null],
  // cave, garage, refuge
  ca: ['chaudiere', null, 1], cb: ['ballonEau', null, 1], lm: ['laveLinge', null], bl: ['bacLaver', null], em: ['etagere', 'placard', 1], ek: ['etabli', 'garage', 1], vl: ['velo', null], cg: ['congelateur', 'frigo'], ct: ['cartons', 'caisse'],
  pu: ['pneus', null], td: ['tondeuse', null], ma: ['matelas', null], rc: ['rechaud', null], bo: ['bougies', null],
  // boutiques
  cs: ['comptoir', 'tiroir'], ra: ['rayon', 'rayon', 1], gd: ['gondole', null], vf: ['vitrineFroide', 'frigo', 1], bq: ['bacFroid', 'frigo'], cl: ['cageots', 'rayon'], ps: ['presentoir', null],
  cd: ['comptoirDiner', 'tiroir'], gr: ['grill', null, 1], px: ['planInox', 'placard', 1], bt: ['banquette', null], jb: ['jukebox', null, 1],
  ap: ['apothicaire', 'armoire', 1], as: ['armoireSoins', 'armoire', 1], cp: ['comptoirSoins', 'tiroir'], ha: ['chaises', null], sx: ['chaises', null],
  mc: ['machines', null], sc: ['sechoirs', null, 1], tl: ['bancLinge', null], ci: ['chariotLinge', null], mo: ['monnayeur', 'tiroir', 1], dt: ['distributeur', 'distributeur', 1],
  ti: ['tiroirs', 'placard', 1], pe: ['peintures', 'rayon', 1], el: ['echelles', null, 1], cr: ['cordages', null, 1], vr: ['vrac', null],
  br: ['comptoirBar', 'tiroir'], ab: ['arriereBar', 'rayon', 1], bd: ['billard', null], fl: ['flechettes', null, 1],
  ce: ['casier', 'casierArmes', 1], cz: ['comptoirArmes', 'tiroir'], rt: ['ratelier', null, 1], cm: ['caisseMun', 'munitions'], cq: ['cible', null, 1],
  bu: ['bureau', 'bureau'], kl: ['classeurs', 'placard', 1], tu: ['tableauListe', null, 1], ba: ['barreaux', null], lc: ['couchette', null], wc: ['wc', null], ft: ['fontaine', null], im: ['imprimante', null],
  gq: ['guichet', 'tiroir'], ff: ['coffreFort', null, 1],
  rk: ['racks', 'caisse', 1], pa: ['palettes', 'caisse'], fu: ['futs', null], fk: ['chariotElevateur', null],
};
// Ce qui peut céder sa place à un casier ou à une caisse d'armes, dans une maison.
export const CEDENT = new Set(['ct', 'em', 'ml', 'pu', 'pl', 'gu', 'co', 'cg', 'fa', 'bi', 'cj', 'cx', 'ej', 'pn']);

const L = s => s.trim().split('\n').map(l => l.trim().split(/\s+/));
const N = (g, pieces, plus = {}) => ({ g: L(g), pieces, ...plus });

// ---------- caves et étages communs à plusieurs plans ----------
const CAVE_5A = [
  N(`ca cb lm es em
     .. .. .. es em
     .. .. .. .. ct
     ma .. .. .. ek
     ma rc cg .. ek`, [['cave', 0, 0, 5, 5]], { tapis: [[.1, 2.9, 1.1, 2, 'natte']] }),
  N(`bl lm cb es ca
     .. .. .. es ml
     vl .. .. .. ..
     vl .. .. .. em
     ek ek ct .. em`, [['cave', 0, 0, 5, 5]]),
];
const ETAGE_5A = [
  N(`cx pl ## lw bg
     .. .. [] .. bg
     .. .. ## ## ##
     tr .. .. ld ld
     ml .. ar ld ld`, [['bains', 3, 0, 2, 2], ['chambre', 2, 3, 3, 2], ['palier', 0, 0, 2, 5]], { tapis: [[2.15, 2.8, 1.5, 1.5, 'laine']] }),
  N(`sp ej ## lw dc
     sp .. [] .. pn
     .. .. ## ## ##
     tr .. .. .. be
     cj .. ls ls bi`, [['bains', 3, 0, 2, 2], ['enfant', 0, 0, 2, 2], ['enfant', 0, 2, 5, 3]], { tapis: [[1.2, 2.9, 2.2, 1.2, 'jeu']] }),
];

export const PLANS = [
  // ---------- maisons de 5 × 5 (colonial, cape) ----------
  { id: 'escalier-ouest', taille: [5, 5], pour: ['pavillon', 'bourgeois'], porte: 1, arriere: 4, sans: { es: 'bf', tc: 'pt' }, niveaux: {
    0: N(`fr cu ev tc ..
          .. .. .. .. ..
          es .. cn cn bi
          es .. .. tb fa
          .. .. .. tv pl`, [['cuisine', 0, 0, 5, 2], ['salon', 0, 2, 5, 3]], { tapis: [[1.9, 2.75, 2.2, 1.8, 'persan'], [.15, 4.2, .9, .6, 'paillasson']] }),
    1: ETAGE_5A, '-1': CAVE_5A } },
  { id: 'cheminee', taille: [5, 5], pour: ['pavillon', 'bourgeois'], porte: 2, arriere: 0, sans: { es: 'bf', tc: 'gu' }, niveaux: {
    0: N(`.. es es ch ch
          .. .. .. .. ..
          ev .. fa tb tv
          cu .. .. .. tc
          fr .. .. cn cn`, [['cuisine', 0, 1, 2, 4], ['salon', 0, 0, 5, 5]], { tapis: [[2.3, 1.3, 2.4, 2.4, 'persan']], dos: { fa: 'W', cn: 'S', tb: 'S' } }),
    1: N(`bi tr .. .. ar
          ld ld .. .. co
          ld ld .. .. cf
          ## ## [] ## ##
          bg bg .. .. lw`, [['bains', 0, 4, 5, 1], ['chambre', 0, 0, 5, 3]], { tapis: [[1.6, 1, 1.5, 1.7, 'laine'], [2.1, 4.15, .9, .6, 'bain']], dos: { ld: 'W', lw: 'E', bg: 'S' } }),
    '-1': N(`em em ca cb bl
             .. .. .. .. lm
             vl .. .. .. ..
             vl .. .. es es
             ct .. ek ek cg`, [['cave', 0, 0, 5, 5]], { dos: { ek: 'S', vl: 'W' } }) } },
  { id: 'salle-a-manger', taille: [5, 5], pour: ['pavillon', 'bourgeois'], porte: 2, arriere: ['W', 1], sans: { es: 'gm', tc: 'pt' }, niveaux: {
    0: N(`fr ev cu tc es
          .. .. .. .. es
          bf tg tg .. ..
          cn .. .. .. fa
          cn tb .. .. tv`, [['cuisine', 0, 0, 5, 3], ['salon', 0, 3, 5, 2]], { tapis: [[.8, 3.05, 2.6, 1.8, 'persan']], dos: { tb: 'W', tv: 'E', fa: 'E' } }),
    1: N(`ar ld ld .. ..
          ml ld ld .. tr
          co .. .. .. ..
          ## ## [] ## ##
          cj be .. le le`, [['enfant', 0, 4, 5, 1], ['chambre', 0, 0, 5, 3]], { tapis: [[.9, 1.7, 2.2, .9, 'laine'], [1.9, 4.1, 1, .8, 'jeu']], dos: { le: 'E', be: 'S' } }),
    '-1': CAVE_5A } },
  { id: 'refuge', taille: [5, 5], pour: ['refuge'], porte: 1, arriere: 3, sans: { es: 'cn' }, niveaux: {
    0: N(`fr ev cu .. em
          .. .. .. .. ct
          es .. rc .. ma
          es .. .. .. ma
          .. .. bo .. gm`, [['cuisine', 0, 0, 5, 2], ['refuge', 0, 2, 5, 3]], { tapis: [[2.8, 1.9, 1.3, 2, 'natte']], dos: { rc: 'N', bo: 'S', cn: 'W' } }),
    1: ETAGE_5A } },
  { id: 'plain-pied', taille: [5, 5], pour: ['pavillon', 'bourgeois', 'chambre'], bas: true, porte: 2, arriere: null, niveaux: {
    0: N(`ld ld ar ## lw
          ld ld .. [] ..
          ## ## [] ## ##
          fr .. .. cn cn
          kc .. .. .. tv`, [['bains', 4, 0, 1, 2], ['chambre', 0, 0, 3, 2], ['cuisine', 0, 3, 2, 2], ['salon', 2, 3, 3, 2]], { tapis: [[2.6, 3.4, 1.8, 1.3, 'persan'], [4.05, 1.05, .9, .7, 'bain']], dos: { cn: 'N', tv: 'S', ld: 'N' } }) } },
  { id: 'enfants', taille: [5, 5], pour: ['pavillon', 'bourgeois', 'enfant'], bas: true, porte: 2, arriere: 3, niveaux: {
    0: N(`cj .. ## .. ev
          sp .. [] .. cu
          sp .. ## .. fr
          ## ## ## .. cn
          tv .. .. .. cn`, [['enfant', 0, 0, 2, 3], ['cuisine', 3, 0, 2, 3], ['salon', 0, 3, 5, 2]], { tapis: [[.95, .3, 1, 2, 'jeu'], [2.6, 3.1, 1.6, 1.8, 'persan']], dos: { sp: 'W', cn: 'E', tv: 'W', ev: 'E' } }) } },
  { id: 'bricoleur', taille: [5, 5], pour: ['garage'], porte: 1, arriere: 1, niveaux: {
    0: N(`fr .. ## em em
          cu .. ## .. ek
          ev .. [] .. ek
          cn .. ## .. pu
          cn .. ## .. td`, [['garage', 3, 0, 2, 5], ['cuisine', 0, 0, 2, 3], ['salon', 0, 3, 2, 2]], { tapis: [[.9, 3.1, 1, 1.7, 'persan']], dos: { cn: 'W' } }) } },

  // ---------- 5 × 4 (ranch) ----------
  { id: 'ranch', taille: [5, 4], pour: ['pavillon'], porte: 2, arriere: 3, niveaux: {
    0: N(`fr cu ev .. tp
          .. .. .. .. ..
          cn .. .. .. fa
          cn tb .. .. tv`, [['cuisine', 0, 0, 5, 2], ['salon', 0, 2, 5, 2]], { tapis: [[.8, 2.05, 2.6, 1.85, 'persan']], dos: { tb: 'W', tv: 'E', fa: 'E' } }) } },
  { id: 'ranch-chambre', taille: [5, 4], pour: ['pavillon', 'chambre'], porte: 3, arriere: null, niveaux: {
    0: N(`ld ld ## fr ev
          ld ld ## .. cu
          ar .. [] .. cn
          co .. ## .. cn`, [['chambre', 0, 0, 2, 4], ['cuisine', 3, 0, 2, 2], ['salon', 3, 2, 2, 2]], { tapis: [[.95, 2.05, 1, 1.8, 'laine'], [3.05, 2.2, 1.1, 1.7, 'persan']], dos: { ld: 'N', cn: 'E', ev: 'N' } }) } },
  { id: 'ranch-refuge', taille: [5, 4], pour: ['refuge', 'garage'], porte: 2, arriere: 2, niveaux: {
    0: N(`em em .. .. ek
          .. .. .. .. ek
          ma .. rc .. fr
          ma bo .. .. kc`, [['garage', 0, 0, 5, 2], ['refuge', 0, 2, 5, 2]], { tapis: [[.1, 1.95, 1.3, 2, 'natte']], dos: { bo: 'S' } }) } },

  // ---------- étroites : 2 cases de large ----------
  { id: 'etroite', taille: [2, 5], pour: ['pavillon', 'bourgeois'], porte: 1, arriere: 1, sans: { es: 'cn' }, niveaux: {
    0: N(`fr ..
          kc ..
          es ..
          es ..
          .. ..`, [['cuisine', 0, 0, 2, 2], ['salon', 0, 2, 2, 3]], { tapis: [[1.05, 2.1, .8, 2.6, 'couloir']] }),
    1: N(`ls ..
          ls ..
          .. ..
          tr ..
          ar ..`, [['chambre', 0, 0, 2, 5]], { tapis: [[1, .4, .8, 1.8, 'laine']] }) } },
  { id: 'etroite-salon', taille: [2, 5], pour: ['pavillon', 'bourgeois'], bas: true, porte: 1, arriere: 1, niveaux: { 0: N(`bi ..
          cn ..
          cn ..
          tp ..
          kc ..`, [['salon', 0, 0, 2, 3], ['cuisine', 0, 3, 2, 2]], { tapis: [[.8, 1, 1.1, 1.9, 'persan']] }) } },
  { id: 'etroite-refuge', taille: [2, 5], pour: ['refuge'], porte: 1, arriere: 1, niveaux: { 0: N(`em ..
          ma ..
          ma ..
          rc ..
          ct ..`, [['refuge', 0, 0, 2, 5]], { tapis: [[.1, 1, 1.2, 2, 'natte']] }) } },
  { id: 'cabane', taille: [2, 4], pour: ['pavillon'], porte: 1, arriere: 1, niveaux: { 0: [N(`fr ..
          kc ..
          cn ..
          cn ..`, [['cuisine', 0, 0, 2, 2], ['salon', 0, 2, 2, 2]], { tapis: [[.8, 2, 1.1, 1.9, 'persan']] }), N(`ar ..
          ls ..
          ls ..
          kc ..`, [['chambre', 0, 0, 2, 3], ['cuisine', 0, 3, 2, 1]], { tapis: [[.9, 1, .9, 1.8, 'laine']], dos: { ls: 'W' } })] } },
  { id: 'cabane-refuge', taille: [2, 4], pour: ['refuge'], porte: 1, arriere: 1, niveaux: { 0: N(`ct ..
          ma ..
          ma ..
          rc ..`, [['refuge', 0, 0, 2, 4]], { tapis: [[.1, 1, 1.2, 2, 'natte']] }) } },
  { id: 'caravane', taille: [2, 3], pour: ['mobilhome'], porte: 1, arriere: null, niveaux: { 0: [N(`kc ..
          ls ..
          ls ..`, [['caravane', 0, 0, 2, 3]], { tapis: [[.95, 1, .8, 1.7, 'laine']], dos: { ls: 'S' } }), N(`fr ..
          cn ..
          cn ..`, [['caravane', 0, 0, 2, 3]], { tapis: [[.85, 1, 1, 1.8, 'persan']] }), N(`ma ..
          ma ..
          rc ..`, [['refuge', 0, 0, 2, 3]], { tapis: [[.1, 0, 1.2, 2, 'natte']] })] } },

  // ---------- mobil-homes ----------
  { id: 'mobil-4', taille: [4, 3], pour: ['mobilhome'], porte: 2, arriere: null, niveaux: { 0: [N(`kc fr .. ls
          .. .. .. ls
          cn cn .. ar`, [['caravane', 0, 0, 4, 3]], { tapis: [[.2, 1.2, 1.7, 1.2, 'persan']], dos: { cn: 'S' } }), N(`ma ma .. em
          .. .. .. ct
          rc bo .. fr`, [['refuge', 0, 0, 4, 3]], { tapis: [[0, .05, 2, 1.1, 'natte']] })] } },
  { id: 'mobil-5', taille: [5, 3], pour: ['mobilhome'], porte: 2, arriere: null, niveaux: { 0: [N(`fr kc .. ar ls
          .. .. .. .. ls
          cn cn .. .. tv`, [['caravane', 0, 0, 5, 3]], { tapis: [[.2, 1.2, 1.9, 1.2, 'persan']], dos: { cn: 'S', tv: 'E' } }), N(`ct em .. ma ma
          .. .. .. .. rc
          kc fr .. .. bo`, [['refuge', 0, 0, 5, 3]], { tapis: [[3, .05, 2, 1.1, 'natte']] })] } },
  { id: 'mobil-5-chambre', taille: [5, 3], pour: ['mobilhome'], porte: 1, arriere: null, niveaux: { 0: N(`kc fr ## ld ld
          cn .. ## ld ld
          cn .. [] .. ar`, [['chambre', 3, 0, 2, 3], ['caravane', 0, 0, 3, 3]], { tapis: [[.85, 1.1, 1, 1.7, 'persan']], dos: { ld: 'N' } }) } },
  { id: 'mobil-7', taille: [7, 3], pour: ['mobilhome'], porte: 2, arriere: null, niveaux: { 0: N(`fr kc tv ## ld ld ar
          .. .. .. ## ld ld co
          cn cn .. [] .. .. ..`, [['chambre', 4, 0, 3, 3], ['caravane', 0, 0, 4, 3]], { tapis: [[.2, 1.1, 2.4, 1.3, 'persan'], [4.1, 1.9, 1.8, .9, 'laine']], dos: { cn: 'S', ld: 'N', co: 'E' } }) } },
  { id: 'mobil-7-refuge', taille: [7, 3], pour: ['mobilhome'], porte: 3, arriere: null, niveaux: { 0: N(`em ma ma .. fr kc gm
          em .. .. .. .. .. ..
          ct rc .. .. cn cn tv`, [['refuge', 0, 0, 3, 3], ['caravane', 3, 0, 4, 3]], { tapis: [[1, .05, 2, 1.1, 'natte'], [4, 1.1, 2, 1.3, 'persan']], dos: { cn: 'S', tv: 'E' } }) } },

  // ---------- 9 × 5 ----------
  { id: 'longue', taille: [9, 5], pour: ['pavillon'], porte: 2, arriere: 4, sans: { tc: 'pt' }, niveaux: {
    0: N(`fr cu ev tc .. ## bg bg lw
          .. .. .. .. .. [] .. .. ..
          .. tg tg .. .. ## ## ## ##
          cn .. .. .. .. [] .. ld ld
          cn tb .. .. tv ## ar ld ld`, [['bains', 6, 0, 3, 2], ['chambre', 6, 3, 3, 2], ['cuisine', 0, 0, 5, 3], ['salon', 0, 3, 5, 2]], { tapis: [[.8, 3.05, 3, 1.85, 'persan'], [6.1, .95, 1.2, .8, 'bain'], [6.05, 3.1, 1.2, .9, 'laine']], dos: { ld: 'E', tb: 'W', tv: 'E', cn: 'W' } }),
    '-1': N(`ca cb bl es em ## ek ek em
             .. .. .. es em ## .. .. em
             .. .. .. .. .. [] .. .. ..
             cg .. .. .. .. ## .. .. ma
             vl vl .. ct pu ## rc bo ma`, [['refuge', 6, 0, 3, 5], ['cave', 0, 0, 6, 5]], { tapis: [[7.7, 2.9, 1.2, 2, 'natte']], dos: { vl: 'S' } }) } },
  { id: 'longue-enfants', taille: [9, 5], pour: ['pavillon', 'enfant'], porte: 6, arriere: 7, niveaux: {
    0: N(`sp ej cj ## fr cu ev .. gm
          sp .. .. [] .. .. .. .. ..
          ## ## ## ## .. tg tg .. ..
          ld ld .. [] .. .. .. .. cn
          ld ld ar ## tv .. .. tb cn`, [['enfant', 0, 0, 3, 2], ['chambre', 0, 3, 3, 2], ['cuisine', 4, 0, 5, 3], ['salon', 4, 3, 5, 2]], { tapis: [[1, .95, 1.6, .9, 'jeu'], [5.4, 3.05, 2.9, 1.85, 'persan'], [1.6, 3, 1.2, .9, 'laine']], dos: { ld: 'W', tb: 'E', tv: 'W', cn: 'E' } }) } },

  // ---------- le beau quartier : 12 ou 13 × 5 ----------
  { id: 'manoir', taille: [12, 5], pour: ['bourgeois'], porte: 6, arriere: ['E', 1], sans: { tc: 'gm', es: 'bi' }, elargir: { 0: 8, 1: 8, '-1': 9 }, niveaux: {
    0: N(`bi ch ch ho ## es es es .. fr ev cu
          .. .. .. .. ## .. .. .. .. .. .. ..
          fa tb .. .. [] .. .. .. .. tg tg ..
          .. .. .. .. ## pm .. .. .. .. .. ..
          tv cn cn pl ## gu .. .. bf bf gm tc`, [['salon', 0, 0, 5, 5], ['entree', 5, 0, 3, 5], ['cuisine', 8, 0, 4, 5]], { tapis: [[.7, 1.2, 2.7, 2.7, 'persan'], [6.05, 1.3, .9, 3.6, 'couloir']], dos: { cn: 'S', tb: 'S', fa: 'W', tv: 'W', bf: 'S', pm: 'W' } }),
    1: N(`ld ld cf ar ## .. tr tr bi ## bg bg
          ld ld .. .. [] .. .. .. .. [] .. lw
          .. .. .. co ## .. .. .. .. ## ## ##
          ml .. .. .. ## .. .. .. .. [] .. le
          fa gu .. bi ## cx .. .. ej ## cj le`, [['chambre', 0, 0, 4, 5], ['bains', 10, 0, 2, 2], ['enfant', 10, 3, 2, 2], ['palier', 4, 0, 6, 5]], { tapis: [[1.5, .9, 1.4, 1.6, 'persan'], [5.1, 1.9, 3.7, 1.1, 'couloir'], [10.05, 3.05, .9, .9, 'jeu']], dos: { ld: 'W', lw: 'E', le: 'E', fa: 'S', co: 'E' } }),
    '-1': N(`ca cb .. em em ## bl lm lm .. ek ek
             .. .. .. .. .. ## .. .. .. .. .. ..
             cg .. .. .. .. [] .. .. .. .. .. ..
             ct .. .. .. .. ## .. .. .. .. .. es
             ct vl vl .. pu ## ma ma rc .. em es`, [['refuge', 6, 3, 4, 2], ['cave', 0, 0, 12, 5]], { tapis: [[6, 3.9, 2, 1.1, 'natte']] }) } },
  { id: 'manoir-garage', taille: [12, 5], pour: ['bourgeois', 'garage'], porte: 7, arriere: 8, sans: { es: 'bf' }, elargir: { 0: 9, 1: 10 }, niveaux: {
    0: N(`ek ek em ## fr ev pt cu .. tv ch ch
          .. .. .. ## .. .. .. .. .. .. .. ..
          .. .. .. [] .. tg tg .. ## .. tb fa
          .. .. pu ## .. .. .. .. ## .. .. ..
          td vl vl ## es es .. .. pm .. cn cn`, [['garage', 0, 0, 3, 5], ['cuisine', 4, 0, 4, 5], ['salon', 8, 0, 4, 5]], { tapis: [[9.4, 1.3, 2.4, 2.8, 'persan']], dos: { cn: 'S', tb: 'S', fa: 'E', vl: 'S', pm: 'S' } }),
    1: N(`ld ld cf ## bg bg .. lw ## sp ej cj
          ld ld .. ## .. .. .. .. ## sp .. ..
          .. .. .. ## ## [] ## ## ## .. .. be
          .. .. .. [] .. .. .. .. [] .. .. ..
          co ml ar ## .. tr pl bi ## bc .. fa`, [['chambre', 0, 0, 3, 5], ['bains', 4, 0, 4, 2], ['enfant', 9, 0, 3, 5], ['palier', 3, 2, 6, 3]], { tapis: [[.4, 1.8, 1.5, 1.5, 'persan'], [4.1, 3.1, 3.7, .8, 'couloir'], [5.1, .95, 1.2, .8, 'bain'], [9.6, 2, 1.4, 1.5, 'jeu']], dos: { ld: 'W', co: 'S', be: 'E', fa: 'E' } }) } },

  // ---------- triple-deckers : 3 × 5, un logement par étage ----------
  { id: 'logement', taille: [3, 5], pour: ['pavillon'], porte: 1, arriere: 2, sans: { es: 'bf' }, niveaux: {
    0: N(`kc fr ..
          .. .. ..
          es .. cn
          es .. cn
          .. .. tv`, [['cuisine', 0, 0, 3, 2], ['salon', 0, 2, 3, 3]], { tapis: [[1.05, 2.1, 1.1, 1.8, 'persan']], dos: { cn: 'E', tv: 'S' } }),
    1: N(`ls .. es
          ls .. es
          .. .. ..
          tr .. co
          ar .. cx`, [['chambre', 0, 0, 3, 5]], { tapis: [[1, .3, .9, 2.4, 'laine']] }),
    2: [N(`ma .. ..
          ma .. tr
          .. .. ct
          em .. gm
          rc .. bo`, [['refuge', 0, 0, 3, 5]], { tapis: [[.1, 0, 1.2, 2, 'natte']] }), N(`kc .. ..
          .. .. tr
          lf .. cx
          lf .. ml
          bi .. ar`, [['chambre', 0, 0, 3, 5]], { tapis: [[1, 1.9, .9, 2, 'persan']], dos: { lf: 'W' } })] } },
  { id: 'logement-ouvert', taille: [3, 5], pour: ['pavillon'], bas: true, porte: 1, arriere: 2, niveaux: { 0: N(`ev cu ..
          fr .. ..
          .. .. cn
          tv .. cn
          bi .. pl`, [['cuisine', 0, 0, 3, 2], ['salon', 0, 2, 3, 3]], { tapis: [[.8, 2.1, 1.4, 1.8, 'persan']], dos: { cn: 'E', tv: 'W' } }) } },
  { id: 'logement-refuge', taille: [3, 5], pour: ['refuge'], porte: 1, arriere: 2, niveaux: { 0: N(`ev cu ..
          fr .. ..
          em .. ma
          ct .. ma
          bo .. rc`, [['cuisine', 0, 0, 3, 2], ['refuge', 0, 2, 3, 3]], { tapis: [[1.8, 2, 1.2, 2, 'natte']] }) } },
  { id: 'logement-chambre', taille: [3, 5], pour: ['chambre'], porte: 1, arriere: 2, niveaux: { 0: N(`lw dc ..
          .. .. ..
          ## [] ##
          ar .. lf
          co .. lf`, [['bains', 0, 0, 3, 2], ['chambre', 0, 2, 3, 3]], { tapis: [[.9, 3.1, 1.1, 1.8, 'persan']], dos: { lf: 'E' } }) } },

  // ---------- downtown : 3 × 4 ----------
  { id: 'studio-salon', taille: [3, 4], pour: ['salon', 'bourgeois'], porte: 0, arriere: 2, niveaux: { 0: N(`kc tv ..
          .. .. ..
          .. .. fa
          .. cn cn`, [['salon', 0, 0, 3, 4]], { tapis: [[.8, 1, 1.9, 1.9, 'persan']], dos: { cn: 'S', fa: 'E' } }) } },
  { id: 'studio-cuisine', taille: [3, 4], pour: ['cuisine'], porte: 1, arriere: 2, niveaux: { 0: N(`ev cu ..
          fr .. ..
          .. .. tp
          gm .. ..`, [['cuisine', 0, 0, 3, 4]], {}) } },
  { id: 'studio-chambre', taille: [3, 4], pour: ['chambre'], porte: 1, arriere: 2, niveaux: { 0: N(`ld ld ..
          ld ld ..
          .. .. ..
          co .. ar`, [['chambre', 0, 0, 3, 4]], { tapis: [[.6, 1.7, 1.6, 1.1, 'persan']], dos: { ld: 'N' } }) } },
  { id: 'studio-refuge', taille: [3, 4], pour: ['refuge'], porte: 1, arriere: 2, niveaux: { 0: N(`ma em ..
          ma .. ..
          .. .. ct
          rc .. bo`, [['refuge', 0, 0, 3, 4]], { tapis: [[.1, 0, 1.2, 2, 'natte']] }) } },

  // ---------- boutiques de 5 × 5 ----------
  { id: 'epicerie-5', taille: [5, 5], pour: ['epicerie'], porte: 2, arriere: 4, niveaux: { 0: N(`vf vf vf ra ..
          .. .. .. .. ..
          ra .. gd .. cl
          ra .. gd .. cl
          cs .. .. .. bq`, [['epicerie', 0, 0, 5, 5]], { dos: { cs: 'W', gd: 'N' } }) } },
  { id: 'pharmacie-5', taille: [5, 5], pour: ['pharmacie'], porte: 2, arriere: 4, niveaux: { 0: N(`ap ap ap .. ..
          .. .. .. .. ..
          cp cp cp .. ra
          .. .. .. .. ra
          ha ha .. .. ps`, [['pharmacie', 0, 0, 5, 5]], { tapis: [[2.1, 4.2, .9, .7, 'paillasson']], dos: { cp: 'N', ha: 'S' } }) } },
  { id: 'laverie-5', taille: [5, 5], pour: ['laverie'], porte: 2, arriere: 4, niveaux: { 0: N(`mc mc mc mo ..
          .. .. .. .. ..
          sc .. tl tl ..
          sc .. .. .. ci
          sx .. .. .. pl`, [['laverie', 0, 0, 5, 5]], { dos: { sx: 'W' } }) } },
  { id: 'diner-5', taille: [5, 5], pour: ['diner'], porte: 2, arriere: 4, niveaux: { 0: N(`gr gr px .. ..
          .. .. .. .. jb
          cd cd cd .. bt
          .. .. .. .. bt
          bt bt .. .. pl`, [['cuisine_pro', 0, 0, 3, 2], ['diner', 0, 0, 5, 5]], { dos: { cd: 'N', bt: 'S' } }) } },

  // ---------- downtown : boutiques de 7 × 4 ----------
  { id: 'epicerie-7', taille: [7, 4], pour: ['epicerie'], porte: 3, arriere: 5, niveaux: { 0: N(`vf vf vf ra ra .. gm
          .. .. .. .. .. .. ..
          ra .. gd gd .. cl cl
          cs .. .. .. .. .. ps`, [['epicerie', 0, 0, 7, 4]], { dos: { cs: 'W', cl: 'S' } }) } },
  { id: 'pharmacie-7', taille: [7, 4], pour: ['pharmacie'], porte: 3, arriere: 4, niveaux: { 0: N(`ap ap ap as .. ## lw
          .. .. .. .. .. [] ..
          cp cp cp .. .. ## em
          ha ha .. .. ra ra ra`, [['bains', 6, 0, 1, 3], ['pharmacie', 0, 0, 7, 4]], { dos: { cp: 'N', ha: 'S' } }) } },
  { id: 'diner-7', taille: [7, 4], pour: ['diner'], porte: 3, arriere: 4, niveaux: { 0: N(`gr gr px ev .. pl jb
          .. .. .. .. .. .. ..
          cd cd cd cd .. .. ..
          bt bt .. .. .. bt bt`, [['cuisine_pro', 0, 0, 4, 2], ['diner', 0, 0, 7, 4]], { dos: { cd: 'N', bt: 'S' } }) } },
  { id: 'banque-7', taille: [7, 4], pour: ['banque'], porte: 3, arriere: 3, niveaux: { 0: N(`ff ff kl .. ## bu bu
          .. .. .. .. [] .. ..
          gq gq gq .. ## kl im
          sx .. .. .. .. pl fa`, [['bureaux', 5, 0, 2, 3], ['banque', 0, 0, 7, 4]], { tapis: [[2.6, 2.2, 1.6, 1.7, 'couloir']], dos: { gq: 'N', sx: 'W', kl: 'N', fa: 'E' } }) } },

  // ---------- boutiques de 8 × 5 ----------
  { id: 'bar', taille: [8, 5], pour: ['bar'], porte: 3, arriere: 7, niveaux: { 0: N(`ab ab ab .. fl ## em ..
          .. .. .. .. .. [] .. ..
          br br br .. .. ## fu ct
          .. .. .. .. bd bd ## ##
          bt bt .. .. .. bt bt jb`, [['reserve', 6, 0, 2, 3], ['bar', 0, 0, 8, 5]], { dos: { br: 'N', bt: 'S', ct: 'S', jb: 'E' } }) } },
  { id: 'centre', taille: [8, 5], pour: ['centre'], porte: 2, arriere: 3, niveaux: { 0: N(`ev cu fr .. ## lf .. lf
          .. .. .. .. ## lf .. lf
          tg tg .. .. [] .. .. ..
          .. .. .. .. ## ma .. as
          sx sx .. .. ## ma .. ct`, [['cuisine', 0, 0, 4, 5], ['refuge', 5, 0, 3, 5]], { tapis: [[5, 3, 1.1, 2, 'natte']], dos: { sx: 'S', ma: 'W' } }) } },
  { id: 'superette', taille: [8, 5], pour: ['superette', 'epicerie'], porte: 3, arriere: 7, niveaux: { 0: N(`vf vf vf .. ra ## em ..
          .. .. .. .. .. [] .. ..
          ra .. gd gd .. ## pa pa
          ra .. .. .. .. ## ## ##
          cs .. .. .. ps cl cl bq`, [['reserve', 6, 0, 2, 3], ['epicerie', 0, 0, 8, 5]], { dos: { cs: 'W', pa: 'S', cl: 'S', ps: 'S' } }) } },
  { id: 'armurerie-8', taille: [8, 5], pour: ['armurerie'], porte: 3, arriere: 4, niveaux: { 0: N(`rt rt ra cm .. ## ek ek
          .. .. .. .. .. [] .. ..
          cz cz cz .. ce ## .. CE
          .. .. .. .. .. ## .. ma
          cq .. .. .. ra ## bo ma`, [['refuge', 6, 0, 2, 5], ['armurerie', 0, 0, 6, 5]], { tapis: [[1.2, 3.2, 2.2, 1.4, 'persan']], dos: { cz: 'N' } }) } },

  // ---------- le shérif : 11 × 5 ----------
  { id: 'sherif', taille: [11, 5], pour: ['sherif'], porte: 5, arriere: 2, niveaux: { 0: N(`kl kl .. tu ce CE ## lc lc ## em
          .. .. .. .. .. .. ## wc .. ## ma
          .. .. .. .. .. .. .. ba .. ## ma
          bu bu .. BU BU .. .. .. .. [] ..
          sx .. .. .. ft .. .. KL im ## rc`, [['cellule', 7, 0, 2, 2], ['refuge', 10, 0, 1, 5], ['sherif', 0, 0, 10, 5]], { dos: { bu: 'S', sx: 'S', ba: 'N', lc: 'N', wc: 'W' } }) } },

  // ---------- strip mall ----------
  { id: 'armurerie-8x7', taille: [8, 7], pour: ['armurerie'], porte: 3, arriere: 3, niveaux: { 0: N(`rt rt rt .. ra ## ek ek
          .. .. .. .. .. [] .. ..
          cz cz cz .. ce ## .. CE
          .. .. .. .. .. ## .. ma
          ra .. gd .. cq ## bo ma
          ra .. gd .. .. ## ## ##
          cm .. .. .. .. sx sx pl`, [['refuge', 6, 0, 2, 5], ['armurerie', 0, 0, 8, 7]], { dos: { cz: 'N', sx: 'S' } }) } },
  { id: 'pharmacie-7x7', taille: [7, 7], pour: ['pharmacie'], porte: 3, arriere: 4, niveaux: { 0: N(`ap ap ap as .. ## lw
          .. .. .. .. .. [] ..
          cp cp cp .. .. ## em
          .. .. .. .. .. ## ##
          ra .. gd .. GD .. RA
          ra .. gd .. GD .. RA
          ha ha .. .. .. .. ps`, [['bains', 6, 0, 1, 3], ['pharmacie', 0, 0, 7, 7]], { tapis: [[3.05, 6.2, .9, .7, 'paillasson']], dos: { cp: 'N', ha: 'S', ps: 'S' } }) } },
  { id: 'laverie-7x7', taille: [7, 7], pour: ['laverie'], porte: 3, arriere: 6, niveaux: { 0: N(`mc mc mc mc mc mo ..
          .. .. .. .. .. .. ..
          sc .. .. .. .. .. ci
          sc .. tl tl .. .. ..
          sc .. .. .. .. .. sx
          ra .. TL TL .. .. sx
          bl .. .. .. .. .. dt`, [['laverie', 0, 0, 7, 7]], { dos: { sx: 'E', bl: 'W', dt: 'E' } }) } },
  { id: 'diner-11', taille: [11, 7], pour: ['diner'], porte: 5, arriere: 10, niveaux: { 0: N(`fr ev gr gr px px .. ## em ct ..
          .. .. .. .. .. .. .. [] .. .. ..
          cd cd cd cd cd .. .. ## ## ## ##
          .. .. .. .. .. .. .. .. .. .. jb
          .. tg tg .. .. .. .. TG TG .. ..
          .. .. .. .. .. .. .. .. .. .. ..
          bt bt .. BT BT .. .. bt bt .. pl`, [['cuisine_pro', 0, 0, 7, 2], ['reserve', 8, 0, 3, 2], ['diner', 0, 0, 11, 7]], { dos: { cd: 'N', bt: 'S' } }) } },
  { id: 'quincaillerie', taille: [11, 7], pour: ['quincaillerie'], porte: 5, arriere: 10, niveaux: { 0: N(`ti ti ek ek pe .. ## em em ct ..
          .. .. .. .. .. .. [] .. .. .. ..
          cs cs .. .. .. .. ## pa pa .. el
          .. .. .. .. .. .. ## ## ## ## ##
          ra .. vr vr .. gd gd .. cr .. PE
          ra .. .. .. .. .. .. .. .. .. PE
          EL .. ps ps .. .. .. PS PS .. td`, [['reserve', 7, 0, 4, 3], ['quincaillerie', 0, 0, 11, 7]], { dos: { cs: 'N', pa: 'S', ps: 'S' } }) } },

  // ---------- port : entrepôts de 15 à 20 × 7 ----------
  { id: 'entrepot', taille: [15, 7], pour: ['entrepot'], porte: 5, arriere: 3, elargir: { 0: [8, 1, 5, 8, 3] }, niveaux: { 0: N(`rk rk rk .. RK RK RK .. .. ## bu bu .. kl tu
          .. .. .. .. .. .. .. .. .. ## .. .. .. .. ..
          rk rk rk .. RK RK RK .. .. [] .. .. .. .. im
          .. .. .. .. .. .. .. .. .. ## ## ## ## ## ##
          pa pa .. fk fk .. PA PA .. ## ma ma .. ce ce
          .. .. .. .. .. .. .. .. .. [] .. .. .. .. cm
          fu fu .. .. .. .. .. ek ek ## rc ct .. em sx`, [['bureaux', 10, 0, 5, 3], ['refuge', 10, 4, 5, 3], ['entrepot', 0, 0, 15, 7]], { tapis: [[10, 4, 2, 1.1, 'natte']], dos: { ma: 'N', sx: 'S', pa: 'N', rk: 'N' } }) } },
  // ---------- lieux (sim/lieux) : l'école, le motel, l'hôpital de campagne, l'église, la cabine du drive-in, la baraque du chantier ----------
  { id: 'ecole', taille: [23, 6], pour: ['ecole'], porte: 3, arriere: 1, niveaux: { 0: N(`kl .. tu tu .. .. em ## ej .. TU TU .. .. bi ## cm .. tu tu .. .. ce
          .. .. .. bu .. .. .. ## .. .. .. BU .. .. .. ## .. .. .. bu .. .. ..
          be .. be .. be .. .. ## be .. be .. be .. .. ## be .. be .. be .. im
          .. .. .. .. .. .. .. [] .. .. .. .. .. .. .. [] .. .. .. .. .. .. ..
          be .. be .. be .. .. ## be .. be .. be .. .. ## be .. be .. be .. ct
          .. .. .. .. .. .. .. ## .. .. .. .. .. .. .. ## .. .. .. .. .. .. ..`, [['enfant', 0, 0, 7, 6], ['bureaux', 8, 0, 7, 6], ['enfant', 16, 0, 7, 6]], { dos: { be: 'N', bu: 'N', im: 'E', ct: 'E' } }) } },
  { id: 'traversee', taille: [5, 5], pour: ['traversee'], porte: 2, arriere: 2, niveaux: { 0: [N(`fr kc .. bi pl
          .. .. .. .. ..
          cn .. .. tg tg
          cn .. .. .. ..
          tv .. .. ct em`, [['cuisine', 0, 0, 2, 2], ['salon', 0, 0, 5, 5]], { tapis: [[2.1, .3, .8, 4.4, 'persan']], dos: { cn: 'W', tg: 'E', tv: 'W' } }), N(`ev cu .. ar co
          .. .. .. .. ..
          bf .. .. .. ls
          .. .. .. .. ls
          fa tb .. .. cv`, [['chambre', 3, 0, 2, 5], ['salon', 0, 0, 3, 5]], { dos: { bf: 'W', fa: 'W', ls: 'E' } })] } },
  { id: 'chambre-motel', taille: [3, 4], pour: ['chambreMotel'], porte: 1, arriere: null, niveaux: { 0: [N(`ld ld ar
          ld ld ..
          .. .. ..
          tv .. lw`, [['chambre', 0, 0, 3, 4]], { tapis: [[.8, 2.05, 1.6, .9, 'laine']], dos: { ld: 'N', tv: 'W', lw: 'E' } }), N(`co ld ld
          .. ld ld
          .. .. ..
          lw .. tv`, [['chambre', 0, 0, 3, 4]], { dos: { ld: 'N', tv: 'E', lw: 'W' } })] } },
  { id: 'couloir-hopital', taille: [11, 5], pour: ['couloirHopital'], porte: 2, arriere: 9, niveaux: { 0: N(`lf .. as .. lf ## lf .. AS .. ap
          lf .. .. .. lf ## lf .. .. .. ..
          .. .. .. .. .. [] .. .. .. .. ..
          ha .. .. .. cp ## kl .. .. .. lf
          ha .. .. .. cp ## bu bu .. .. lf`, [['pharmacie', 0, 0, 5, 5], ['pharmacie', 6, 0, 5, 5]], { dos: { ha: 'W', cp: 'E', bu: 'S' } }) } },
  { id: 'eglise', taille: [8, 6], pour: ['eglise'], porte: 3, arriere: 1, niveaux: { 0: N(`pi .. bo tg tg BO .. ml
          .. .. .. .. .. .. .. ..
          bt bt bt .. .. BT BT BT
          .. .. .. .. .. .. .. ..
          bt bt bt .. .. BT BT BT
          .. .. .. .. .. .. .. ..`, [['centre', 0, 0, 8, 6]], { tapis: [[3.1, 1.1, 1.8, 4.8, 'persan']], dos: { bt: 'S', pi: 'N', ml: 'N' } }) } },
  { id: 'cabine', taille: [6, 4], pour: ['cabine'], porte: 3, arriere: 1, niveaux: { 0: N(`kl .. im tv tv em
          .. .. .. .. .. ..
          bu bu .. .. ct ..
          .. .. .. .. .. ..`, [['bureaux', 0, 0, 6, 4]], { dos: { bu: 'N', tv: 'N' } }) } },
  { id: 'baraque', taille: [5, 3], pour: ['baraque'], porte: 2, arriere: 2, niveaux: { 0: N(`bu bu .. kl ce
          .. .. .. .. ..
          em .. .. .. ek`, [['bureaux', 0, 0, 5, 3]], { dos: { bu: 'N', em: 'W', ek: 'E' } }) } },
];
