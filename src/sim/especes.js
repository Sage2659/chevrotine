// Quel zombie met-on là ? Parts des types par carte du mode roguelite [marcheur, coureur, cracheur, géant], un peu plus durs à chaque
// quartier. Pur : tirage par rng. Les géants sont rares et comptés : GEANTS au plus sur une carte.
//   createEspeces(rng, carte, quartier) → tirer() → type ; renfortType(rng, carte, niveau) : ceux de l'essaim, plus mêlés à chaque niveau.
const PARTS = {
  suburbs: [80, 13, 6, 1], stripmall: [70, 16, 10, 4], tripledeckers: [70, 18, 8, 4], downtown: [64, 20, 11, 5], port: [60, 20, 12, 8],
};
const GEANTS = { suburbs: 1, stripmall: 2, tripledeckers: 2, downtown: 3, port: 4 };
const TYPES = ['zombie', 'runner', 'spitter', 'brute'];
function piocher(rng, parts) { let x = rng() * parts.reduce((a, b) => a + b, 0); for (let i = 0; i < 4; i++) if ((x -= parts[i]) < 0) return TYPES[i]; return 'zombie'; }
export function createEspeces(rng, carte, quartier = 1) {
  const p = PARTS[carte].slice(), max = GEANTS[carte]; let geants = 0;
  p[1] += quartier * 1.5; p[2] += quartier;
  return () => { const t = piocher(rng, geants < max ? p : [p[0], p[1], p[2], 0]); if (t === 'brute') geants++; return t; };
}
export function renfortType(rng, carte, niveau = 1) {
  const p = (PARTS[carte] || PARTS.suburbs).slice(); p[1] *= 1.6 + .3 * niveau; p[2] *= 1 + .1 * niveau; p[3] = niveau < 3 ? 0 : p[3] * .25 * niveau;
  return piocher(rng, p);
}
