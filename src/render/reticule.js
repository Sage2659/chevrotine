// Le viseur des joueurs : sa forme, sa couleur, sa taille (réglées avant un duel : duelEcran.js), et la marque d'un coup qui porte.
//   RETICULE_OPTS [[clé, libellé, [[valeur, libellé], …]], …], RETICULE_DEFAUT, reticuleValide(r) → r complété
//   dessinerReticule(ctx, x, y, r, reglage, { couleur, recharge }) ; r : rayon du cercle ouvert (px) ; couleur : quand le joueur n'en a pas choisi ; recharge : 0 à 1, ou null
//   dessinerTouche(ctx, x, y, r, t, mort)   t : s depuis le coup ; renvoie faux quand c'est fini. Blanche ; rouge et plus grande quand il tue.
export const RETICULE_OPTS = [
  ['forme', 'Viseur', [['cible', 'Cercle et traits'], ['croix', 'Croix'], ['croixPoint', 'Croix et point'], ['point', 'Point'], ['cercle', 'Cercle'], ['te', 'En T'], ['chevron', 'Chevron']]],
  ['couleur', 'Couleur', [['', 'D’origine'], ['#ffffff', 'Blanc'], ['#5dff6b', 'Vert'], ['#ffe14a', 'Jaune'], ['#49e6ff', 'Cyan'], ['#ff5cf0', 'Rose'], ['#ff4a3d', 'Rouge']]],
  ['taille', 'Taille', [['normal', 'Normale'], ['grand', 'Grande'], ['geant', 'Très grande'], ['petit', 'Petite']]],
  ['ouverture', 'Au tir', [['ouvre', 'S’ouvre'], ['fixe', 'Ne bouge pas']]],
];
export const RETICULE_DEFAUT = Object.freeze({ forme: 'cible', couleur: '', taille: 'normal', ouverture: 'ouvre' });
export const reticuleValide = r => Object.fromEntries(RETICULE_OPTS.map(([k, , l]) => [k, r && l.some(o => o[0] === r[k]) ? r[k] : RETICULE_DEFAUT[k]]));
const ECHELLES = { petit: .75, normal: 1, grand: 1.45, geant: 2 }, TAU = Math.PI * 2, HAUT = -Math.PI / 2, ORANGE = '#e8473b', TRAIT = 3.6, BRANCHE = 6;
const DIAGONALES = [[1, 1], [1, -1], [-1, 1], [-1, -1]], CROIX = [[0, 1], [1, 0], [-1, 0], [0, -1]];

function tracer(ctx, forme, x, y, r, k) {
  ctx.beginPath();
  if (forme === 'cible' || forme === 'cercle') ctx.arc(x, y, r, HAUT, HAUT + TAU);
  if (forme === 'cible') { const d = (r - .4) * Math.SQRT1_2, f = d + TRAIT * k * Math.SQRT1_2; for (const [i, j] of DIAGONALES) { ctx.moveTo(x + i * d, y + j * d); ctx.lineTo(x + i * f, y + j * f); } }
  if (forme === 'croix' || forme === 'croixPoint' || forme === 'te') { const d = r - 1.5 * k, f = d + BRANCHE * k; for (const [i, j] of forme === 'te' ? CROIX.slice(0, 3) : CROIX) { ctx.moveTo(x + i * d, y + j * d); ctx.lineTo(x + i * f, y + j * f); } }
  if (forme === 'chevron') { const d = r * .9; ctx.moveTo(x - d, y + d); ctx.lineTo(x, y); ctx.lineTo(x + d, y + d); }
  ctx.stroke();
  if (forme === 'point' || forme === 'croixPoint') { ctx.beginPath(); ctx.arc(x, y, (forme === 'point' ? 1.6 : .7) * k, 0, TAU); ctx.stroke(); }
}
export function dessinerReticule(ctx, x, y, r, reglage = RETICULE_DEFAUT, { couleur = '#f2f6f5', recharge = null } = {}) {
  const k = ECHELLES[reglage.taille] || 1, { forme } = reglage; r *= k;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.6 * Math.sqrt(k); ctx.strokeStyle = 'rgba(8,12,14,.42)'; tracer(ctx, forme, x, y, r, k);
  ctx.lineWidth = 1.5 * Math.sqrt(k); ctx.strokeStyle = recharge === null ? reglage.couleur || couleur : 'rgba(190,196,200,.45)'; tracer(ctx, forme, x, y, r, k);
  if (recharge !== null) { ctx.lineWidth = 2; ctx.strokeStyle = ORANGE; ctx.beginPath(); ctx.arc(x, y, Math.max(r, 5), HAUT, HAUT + TAU * Math.max(0, Math.min(1, recharge))); ctx.stroke(); }
  ctx.restore();
}
const TOUCHE_S = .22, MORT_S = .42;
export function dessinerTouche(ctx, x, y, r, t, mort) {
  const u = t / (mort ? MORT_S : TOUCHE_S); if (u >= 1) return false;
  const ouvre = 1 + (mort ? .9 : .6) * (1 - (1 - u) ** 3), d = (r + 3) * Math.SQRT1_2 * ouvre, f = d + (mort ? 9 : 6.5) * Math.SQRT1_2;
  ctx.save(); ctx.globalAlpha = 1 - u * u; ctx.lineCap = 'round';
  for (const [l, c] of [[mort ? 5.4 : 4.4, 'rgba(8,12,14,.55)'], [mort ? 2.8 : 2.1, mort ? '#ff4a3d' : '#ffffff']]) {
    ctx.lineWidth = l; ctx.strokeStyle = c; ctx.beginPath(); for (const [i, j] of DIAGONALES) { ctx.moveTo(x + i * d, y + j * d); ctx.lineTo(x + i * f, y + j * f); } ctx.stroke();
  }
  ctx.restore(); return true;
}
