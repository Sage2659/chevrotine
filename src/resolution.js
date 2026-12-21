// Résolution adaptative (ancien:2690) : toutes les 2 s de jeu, au-dessus de 22 ms par image en moyenne on dessine moins de pixels
// (−10 %, jusqu'à 60 %). Si la baisse n'a rien fait gagner (c'est le processeur qui limite), elle est annulée et n'est plus tentée
// pendant une minute, au lieu de rendre l'image floue pour rien.
// Remontée : la durée mesurée va d'un rafraîchissement de l'écran à l'autre, elle ne descend donc jamais sous 16,7 ms à 60 Hz
// (l'ancien jeu attendait 13 ms : il ne remontait jamais). Ici, trois fenêtres fluides de suite suffisent pour essayer un cran de
// plus : 60 images/s, ou la cadence de l'écran s'il est plus lent. L'essai est annulé s'il fait perdre cette fluidité, et le
// suivant attend deux fois plus longtemps (20 s, 40 s… 10 min) ; de même si le jeu rame moins de 30 s après une remontée.
//   createResolution(appliquer(echelle)) → { mesurer(ms) } ; ms : temps écoulé depuis l'image précédente, en jeu seulement.
const FENETRE = 2000, LENT = 22, FLUIDE = 17.5, PAS = .1, MINI = .6, REPIT = 60000, DELAI = 20000, DELAI_MAX = 600000, TENUE = 30000;

export function createResolution(appliquer) {
  // avant : ms par image avant la dernière baisse ; attente : ms avant de pouvoir remonter ; depuis : ms depuis la dernière remontée
  let echelle = 1, duree = 0, images = 0, bonnes = 0, avant = 0, repit = 0, ecran = Infinity, essai = false, attente = 0, delai = DELAI, depuis = Infinity;
  const changer = pas => { echelle = Math.round((echelle + pas) * 10) / 10; bonnes = 0; appliquer(echelle); };
  const echec = () => { attente = delai; delai = Math.min(DELAI_MAX, delai * 2); depuis = Infinity; };
  return {
    mesurer(ms) {
      if (ms > 250) return;                         // retour d'onglet masqué, chargement
      duree += ms; images++; repit -= ms; attente -= ms; depuis += ms;
      if (duree < FENETRE) return;
      const moy = duree / images, gain = avant - moy, evaluer = avant > 0, enEssai = essai;
      duree = images = avant = 0; essai = false; ecran = Math.min(ecran, moy);
      const fluide = moy <= Math.max(FLUIDE, Math.min(LENT, ecran * 1.05));
      if (enEssai && !fluide) { echec(); changer(-PAS); }
      else if (evaluer && gain < Math.max(.5, moy * .03)) { repit = REPIT; changer(PAS); }
      else if (moy > LENT && echelle > MINI && repit <= 0) { if (depuis < TENUE) echec(); avant = moy; changer(-PAS); }
      else if (fluide && echelle < 1 && attente <= 0) { if (++bonnes >= 3) { changer(PAS); essai = true; depuis = 0; } }
      else bonnes = 0;
      if (depuis > 2 * TENUE && depuis < Infinity) delai = DELAI;   // la dernière remontée a tenu une minute
    },
  };
}
