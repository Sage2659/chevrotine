// Essais (?pression=1) : ce que le directeur (sim/directeur.js) a en tête, en bas à gauche. La courbe du stress sur deux minutes, colorée par phase, et ce qu'il attend.
//   createPression(parent) → { draw(state) }
import { PIC } from '../sim/directeur.js';

const COULEURS = { montee: '#e0752d', pic: '#e8473b', retombee: '#b98a1c', repit: '#5fae5a' }, NOMS = { montee: 'MONTÉE', pic: 'PIC', retombee: 'RETOMBÉE', repit: 'RÉPIT' }, L = 300, H = 96, DUREE = 240;
export function createPression(parent = document.body) {
  const cv = document.createElement('canvas'); cv.width = L * 2; cv.height = H * 2; cv.style.cssText = `position:fixed;left:12px;top:40%;width:${L}px;height:${H}px;z-index:20;pointer-events:none;background:rgba(8,8,10,.72)`; parent.appendChild(cv); const c = cv.getContext('2d');
  return { draw(state) {
    const d = state.rogue && state.rogue.directeur; cv.style.display = d ? 'block' : 'none'; if (!d) return; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, L, H);
    const l = d.trace.slice(-DUREE), y = s => H - 6 - s * (H - 30); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(0, y(PIC)); c.lineTo(L, y(PIC)); c.stroke();
    for (let i = 1; i < l.length; i++) { c.strokeStyle = COULEURS[l[i].p]; c.beginPath(); c.moveTo((i - 1) * L / DUREE, y(l[i - 1].s)); c.lineTo(i * L / DUREE, y(l[i].s)); c.stroke(); }
    c.font = '700 12px system-ui'; c.fillStyle = COULEURS[d.phase]; c.fillText(`${NOMS[d.phase]} · ${Math.max(0, d.t).toFixed(0)} s`, 8, 16); c.fillStyle = '#d8d4cc'; c.fillText(`${d.menaces} près · ${d.meutes} meutes · ${d.pics} pics`, 130, 16);
  } };
}
