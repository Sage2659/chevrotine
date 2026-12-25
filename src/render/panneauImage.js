// Essai d'éclairage : petit panneau pour allumer et éteindre chaque effet en jouant (touche F4 : le cacher ; F2 : avant / après).
import { EFFETS } from './image.js';
import { CIEL } from './lights.js';

export function createPanneauImage(image) {
  const d = document.createElement('div'); d.id = 'panneau-image';
  d.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:50;padding:10px 12px;border-radius:8px;background:rgba(14,12,14,.86);color:#f4ece4;font:600 12.5px/1.9 Rubik,system-ui,sans-serif;user-select:none;pointer-events:auto;cursor:default';
  const ligne = (texte, coche, faire) => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = coche; i.tabIndex = -1; l.style.cssText = 'display:flex;gap:8px;align-items:center;cursor:pointer'; i.addEventListener('change', () => { faire(i.checked); i.blur(); }); l.append(i, texte); d.append(l); return i; };
  for (const e of ['mousedown', 'pointerdown', 'click']) d.addEventListener(e, q => q.stopPropagation());
  let bas = true; const tout = ligne('Nouvelle image (F2 : avant / après)', true, v => { image.actif = v; CIEL.actif = v; CIEL.rasant = v && bas; });
  for (const k in EFFETS) ligne(EFFETS[k], image.reglages[k] > 0, v => { image.reglages[k] = v ? 1 : 0; });
  ligne('Soleil bas, ombres longues', true, v => { bas = v; CIEL.rasant = v && CIEL.actif; });
  document.body.append(d);
  addEventListener('keydown', e => { if (e.code === 'F4') { e.preventDefault(); d.style.display = d.style.display === 'none' ? '' : 'none'; } if (e.code === 'F2') { e.preventDefault(); tout.click(); } });
  return d;
}
