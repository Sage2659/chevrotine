// dt d'une image en secondes, borné à [0, 0,05] (onglet masqué, timestamp rAF antérieur à `last`).
export function frameDt(now, last, max = 0.05) {
  const dt = (now - last) / 1000;
  return Number.isFinite(dt) ? Math.max(0, Math.min(max, dt)) : 0;
}
