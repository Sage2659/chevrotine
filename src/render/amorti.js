// Mouvement adouci : une valeur rejoint son but en partant et en arrivant en douceur (ressort amorti juste ce qu'il faut : jamais de dépassement). Pur.
//   createAmorti() → { vers(but, dt, temps) → la valeur, poser(v) (saut), valeur() } ; temps : s environ pour rejoindre un but fixe.
// Solution exacte : le trajet est le même quel que soit le nombre d'images par seconde.
export function createAmorti(v = 0) {
  let x = v, vite = 0;
  return {
    vers(but, dt, temps) {
      const w = 2 / temps, d = x - but, a = (vite + w * d) * dt, e = Math.exp(-w * dt);
      x = but + (d + a) * e; vite = (vite - w * a) * e; return x;
    },
    poser(n) { x = n; vite = 0; }, valeur: () => x,
  };
}
