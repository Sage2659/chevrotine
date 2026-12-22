// Downtown : ce qu'on voit de ses douze éléments (sim/elements/downtown.js).
import { TILE_VILLE as T } from '../../sim/city.js';
import { meubler } from '../mobilier.js';
import { ACIER, ACIER_2, CREME, JAUNE, KAKI, NOIR, NOIR_2, ROUGE, SANG, VERT } from './outils.js';

const BLANC = '#dcd9cf', POLICE = '#22384f';
export const downtown = {
  verrous(K, e, map) {
    const enX = !map.plan.retourne, l = e.salles.map(s => { const n = s.cases.length, x = s.cases.reduce((a, q) => a + q[0] + .5, 0) / n * T, y = s.cases.reduce((a, q) => a + q[1] + .5, 0) / n * T, o = K.pivot(x, 0, y, K.monde), W = n * T; if (!enX) o.rotation.y = Math.PI / 2; K.lot([[0, 52, 0, W, 5, 14, ACIER_2]], o); const led = K.lueur([[0, 53, 7.4, 13, 3, 1, '#ffffff'], [0, 53, -7.4, 13, 3, 1, '#ffffff']], o);
      const v = [-1, 1].map(s2 => { const p = K.pivot(s2 * W / 4, 0, 0, o); K.lot([[0, 1, 0, W / 2 - 1, 10, 5, ACIER], [0, 11, 0, W / 2 - 1, 38, 2, '#6f93a0'], [0, 48, 0, W / 2 - 1, 4, 5, ACIER], [-s2 * (W / 4 - 3), 1, 0, 4, 50, 5, ACIER], [0, 26, 0, W / 2 - 4, 3, 3, ROUGE]], p); return [p, s2 * W / 4]; }); return { v, led, W }; });
    let k = 0; return (state, dt) => { k = e.ouvert ? Math.min(1, k + (dt || 1) * 2) : 0; for (const q of l) { q.led.material.color.set(e.ouvert ? '#6dff7a' : '#ff3a2a'); for (const [p, x] of q.v) { p.position.x = x * (1 + k * .92); p.scale.x = 1 - k * .7; } } };
  },
  disjoncteur(K, e) {
    K.adosser(15); K.lot([[0, 0, 0, 32, 56, 12, '#59675f'], [0, 56, 0, 34, 3, 14, NOIR_2], [0, 8, 6.2, 26, 42, 1, '#6d7c73'], [0, 34, 7, 15, 11, 1.4, JAUNE]]); K.texte([['DANGER', 1]], JAUNE, NOIR, 0, 39.5, 8, 14, 9); const m = K.pivot(0, 22, 7); K.lot([[0, -2, 2, 3, 13, 3, ROUGE], [0, 9, 3, 8, 4, 4, ROUGE]], m); const l = K.lueur([[-8, 12, 7, 4, 4, 1, '#ffffff'], [8, 12, 7, 4, 4, 1, '#ffffff']]);
    return () => { m.rotation.z = e.mis ? 0 : 2.4; l.material.color.set(e.mis ? '#6dff7a' : '#ff3a2a'); };
  },
  ascenseur(K, e, map) {
    const d = map.plan.retourne ? [e.v, 0] : [0, e.v], l = e.portes.map(([x, y], i) => { const o = K.pivot(x, 0, y, K.monde); o.rotation.y = K.face(d); K.lot([[0, 0, 14.4, 92, 56, 1.4, NOIR], [-46, 0, 15, 6, 60, 4, ACIER], [46, 0, 15, 6, 60, 4, ACIER], [0, 56, 15, 98, 6, 4, ACIER], [54, 24, 15, 7, 11, 2, ACIER_2]], o); K.texte([[i ? '3' : '1', 1]], NOIR, '#ffb45a', 0, 59, 17.6, 12, 6, o).material.emissiveIntensity = .9; const b = K.lueur([[54, 28, 16.2, 3, 3, 1, '#ffffff'], [0, 62, 15, 26, 3, 3, '#ffffff']], o), v = [-1, 1].map(s => { const p = K.pivot(s * 21.5, 0, 16, o); K.lot([[0, 0, 0, 42, 56, 2, '#aab2b6'], [-s * 20, 0, .4, 1.4, 56, 2, ACIER_2], [0, 0, .4, 40, 9, 2, ACIER_2]], p); return [p, s]; }); return { b, v }; });
    let k = 0; return (state, dt) => { k += ((e.ouvreT > 0 ? 1 : 0) - k) * Math.min(1, dt * 5); for (const q of l) { q.b.material.color.set(state.rogue.secours ? '#6dff7a' : '#4a1512'); for (const [p, s] of q.v) { p.position.x = s * (21.5 + k * 19); p.scale.x = 1 - k * .85; } } };
  },
  rame(K, e, map) {
    const m = map.plan.meubles.find(q => q.mobile), tr = map.plan.retourne; if (!m) return; const B = [], x = (m.c + m.l / 2) * T, z = (m.r + m.p / 2) * T; meubler(B, m, true); K.lot(B.map(([a, y, b, w, h, d, k]) => { const p = [a + w / 2 - x, b + d / 2 - z]; return tr ? [p[1], y, p[0], d, h, w, k] : [p[0], y, p[1], w, h, d, k]; }));
    const s = map.plan.miroir ? -1 : 1, bout = s * (m.l * T / 2 + .8), P = (a, y, b, w, h, d) => (tr ? [b, y, a, d, h, w, '#ffffff'] : [a, y, b, w, h, d, '#ffffff']), phares = K.lueur([P(bout, 14, -40, 1.6, 7, 11), P(bout, 14, 40, 1.6, 7, 11)]), h = K.halo(170, '#ffe9b0', .5); h.position[tr ? 'z' : 'x'] = bout + s * 110;
    return (state, dt, t) => { const on = e.marche !== undefined && e.marche < 1; phares.material.color.set(e.marche !== undefined ? '#fff2c8' : '#3a3833'); h.visible = on; K.g.position.y = on ? Math.abs(Math.sin(t * 30)) * .8 : 0; };
  },
  tiroir(K, e) {
    K.g.rotation.y = K.face(e.dir); const o = K.pivot(0, 0, -14.4); K.lot([[0, 22, 1.4, 36, 15, 2.4, '#aab2b6'], [0, 28, 3, 13, 2.6, 2.4, NOIR_2]], o); const fond = K.lot([[0, 22, -18, 32, 2, 36, ACIER], [0, 24, -18, 24, 8, 34, e.cogne ? BLANC : '#2b3036'], [0, 32, -20, 18, 3, 26, e.cogne ? BLANC : '#23272c'], [6, 24, -8, 9, 8.6, 11, e.cogne ? SANG : '#2b3036']], o);
    return (state, dt, t) => { o.visible = e.ouvert || e.cogne; fond.visible = !!e.ouvert; if (e.coupT > 1.4 && !e.ouvert) o.position.z = -14.4 + Math.abs(Math.sin(t * 46)) * 3; else o.position.z = -14.4 + (e.ouvert ? (1 - (1 - e.t) ** 2) * 34 : 0); };
  },
  brancardRoulant(K, e) {
    const B = [[0, 24, 0, 58, 5, 23, '#c9d3d6'], [0, 21, 0, 60, 3, 24, ACIER_2], [21, 29, 0, 14, 5, 19, '#ffffff'], [-10, 29, 0, 30, 1.6, 23.6, '#7f9fae'], [-4, 30, 4, 13, 1, 10, SANG]]; for (const x of [-22, 22]) for (const z of [-9, 9]) B.push([x, 4, z, 2.4, 18, 2.4, ACIER], [x, 0, z, 5, 5, 3, NOIR]); for (const z of [-12, 12]) B.push([-4, 33, z, 34, 2, 1.6, ACIER], [-20, 25, z, 1.6, 9, 1.6, ACIER], [12, 25, z, 1.6, 9, 1.6, ACIER]); K.lot(B); return () => { K.g.rotation.y = K.cap(e.ang); };
  },
  defib(K, e) {
    const v = e.vers || [0, -1]; K.g.position.x += v[0] * 31; K.g.position.z += v[1] * 31; K.g.rotation.y = K.face([-v[0], -v[1]]); K.lot([[0, 22, 1, 24, 24, 4, '#e8e4d8'], [0, 22, 3, 24, 3, 3, ROUGE], [0, 43, 3, 24, 3, 3, ROUGE]]); const o = K.lot([[0, 26, 5, 17, 15, 6, VERT], [0, 32, 8.4, 9, 3, 1, '#ffffff'], [0, 29, 8.4, 3, 9, 1, '#ffffff']]); K.texte([['AED', 1]], '#e8e4d8', '#b0342a', 0, 51, 3, 20, 9); return () => { o.visible = !e.pris; };
  },
  oxygene(K, e) {
    const o = K.pivot(0, 0, 0); K.rond(6, 32, VERT, 0, 16, 0, o); K.rond(4.4, 5, '#dfe4e2', 0, 34, 0, o); K.lot([[0, 36, 0, 5, 5, 5, ACIER], [3, 38, 0, 7, 2.4, 2.4, NOIR], [0, 18, 6, 5, 8, .6, '#ffffff']], o); o.rotation.order = 'YXZ';
    return (state, dt, t) => { o.visible = !e.fini; if (!e.perce) return; o.rotation.z = -Math.PI / 2; o.rotation.y = K.cap(e.ang) + (e.roule ? Math.sin(t * 40) * .16 : 0); o.position.y = e.roule ? 7 + Math.abs(Math.sin(t * 21)) * 5 : 6; };
  },
  radio(K, e) {
    K.lot([[0, 0, 0, 44, 3, 26, KAKI], [-19, 3, 0, 3, 20, 22, NOIR_2], [19, 3, 0, 3, 20, 22, NOIR_2], [0, 23, 0, 46, 3, 28, KAKI], [-6, 26, -2, 24, 15, 14, '#4d5a3a'], [-12, 29, 5.4, 8, 8, 1, NOIR], [0, 30, 5.4, 7, 6, 1, CREME], [6, 41, -6, 1.6, 44, 1.6, NOIR], [15, 26, 4, 8, 5, 12, NOIR]]); const led = K.lueur([[-2, 37, 5.6, 3, 2, 1, '#ffffff']]);
    const h = K.pivot(0, 0, 0, K.monde), ombre = K.halo(130, '#000000', .38, K.monde, true), feu = K.halo(105, '#eaf4ff', .5, K.monde), rotor = K.pivot(0, 50, 0, h), queue = K.pivot(-122, 30, 6, h);
    K.lot([[14, 8, 0, 78, 34, 40, POLICE], [46, 12, 0, 26, 24, 34, '#7f9fae'], [8, 42, 0, 46, 8, 26, POLICE], [-60, 24, 0, 96, 12, 13, POLICE], [-112, 24, 0, 12, 32, 5, POLICE], [-60, 29, 6.8, 80, 3, .8, JAUNE], [14, 20, 20.4, 60, 7, .8, JAUNE], [8, 0, -18, 74, 3, 4, NOIR], [8, 0, 18, 74, 3, 4, NOIR], [-8, 3, 16, 3, 8, 3, NOIR], [26, 3, 16, 3, 8, 3, NOIR], [-8, 3, -16, 3, 8, 3, NOIR], [26, 3, -16, 3, 8, 3, NOIR], [0, 46, 0, 7, 8, 7, NOIR]], h); K.texte([['SHERIFF 6', 1]], POLICE, '#ffffff', 12, 14, 20.6, 46, 9, h); K.lot([[0, 3, 0, 232, 2, 9, NOIR], [0, 3, 0, 9, 2, 232, NOIR]], rotor); K.lot([[0, -15, 0, 3, 30, 2, NOIR]], queue); let xa = null, ya = null, ang = 0;
    return (state, dt, t) => {
      const on = !!e.vol && e.vol.t >= 0 && e.hx !== undefined; led.material.color.set(e.vol ? '#6dff7a' : '#ff8a34'); h.visible = ombre.visible = feu.visible = on; if (!on) { xa = null; return; } if (xa !== null && Math.hypot(e.hx - xa, e.hy - ya) > .2) ang = Math.atan2(e.hy - ya, e.hx - xa); xa = e.hx; ya = e.hy;
      h.position.set(e.hx, 250 + Math.sin(t * 1.3) * 5, e.hy); h.rotation.set(0, K.cap(ang), -.1); h.rotation.order = 'YXZ'; rotor.rotation.y = t * 31; queue.rotation.z = t * 40; ombre.position.set(e.hx + 30, 1.1, e.hy + 30); feu.position.set(e.hx + Math.cos(t * .8) * 90, 1.9, e.hy + Math.sin(t * 1.1) * 90);
    };
  },
  douche(K, e) {
    const B = [[0, 0, 0, 90, 2.4, 90, '#6d757c']]; for (const [x, z] of [[-42, -42], [42, -42], [-42, 42], [42, 42]]) B.push([x, 0, z, 5, 70, 5, JAUNE]); for (const z of [-42, 42]) B.push([0, 68, z, 90, 5, 5, JAUNE]); for (const x of [-42, 0, 42]) B.push([x, 68, 0, 5, 5, 86, JAUNE]); B.push([-42, 30, 0, 2, 34, 78, '#8fa8b0'], [0, 2.4, 0, 60, .8, 60, NOIR_2]); K.lot(B); K.texte([['DECON', 1]], JAUNE, NOIR, 0, 71, 45, 60, 11);
    const l = Array.from({ length: 40 }, (_, i) => [(i * 37 % 78) - 39, 0, (i * 53 % 78) - 39]), eau = K.lueur(l.map(([x, , z], i) => [x, i * 1.7, z, 1.6, 9, 1.6, i % 3 ? '#bfe0ee' : '#eef8fc'])), sol = K.halo(80, '#1c2a30', .4, K.g, true); sol.position.y = 3.4; return (state, dt, t) => { const on = e.t > 0; eau.visible = on; sol.visible = e.t !== undefined; eau.position.y = -(t * 160 % 14); };
  },
  fumigenes(K, e) { K.lot([[0, 0, 0, 38, 15, 24, POLICE], [0, 15, 0, 34, .8, 20, NOIR], [0, 8, -14, 40, 15, 3, POLICE]]); K.texte([['POLICE', 1]], POLICE, '#ffffff', 0, 8, 12.3, 28, 8); const o = K.lot(Array.from({ length: 6 }, (_, i) => [-10 + i % 3 * 10, 13, i > 2 ? 5 : -5, 6, 9, 6, i % 2 ? '#8f979e' : KAKI])); return () => { o.visible = !e.pris; }; },
  coffres(K, e) {
    K.adosser(11); K.lot([[0, 0, -2, 42, 50, 24, '#4c545a'], [0, 50, -2, 44, 3, 26, NOIR_2], [0, 4, 10.2, 34, 42, .6, '#0d0e10'], [0, 12, 8, 26, 5, 5, '#5f8a4a'], [0, 26, 8, 22, 5, 5, '#c9a13e']]); const p = K.pivot(-18, 4, 11.5); K.lot([[18, 0, 0, 36, 43, 4, '#6d777e'], [18, 13, 2.4, 14, 14, 2, ACIER], [18, 18.5, 4, 20, 3, 2, NOIR_2], [18, 10, 4, 3, 20, 2, NOIR_2]], p); const d = K.pivot(8, 24, 22); K.lot([[0, 0, 0, 7, 8, 15, JAUNE], [0, -9, 4, 5, 10, 5, NOIR], [0, 2.6, -9, 2.4, 2.4, 8, ACIER]], d); const et = K.lueur([[0, 2, -12, 4, 4, 4, '#ffd27a']], d);
    return (state, dt, t) => { const on = e.t > 0 && !e.ouvert; d.visible = on; d.position.x = 8 + (on ? Math.sin(t * 70) * .7 : 0); et.visible = on && t * 23 % 1 < .6; p.rotation.y += ((e.ouvert ? -1.9 : 0) - p.rotation.y) * Math.min(1, (dt || 1) * 3); };
  },
  hautParleur(K, e) {
    K.lot([[0, 0, 0, 22, 6, 22, NOIR_2], [0, 6, 0, 6, 88, 6, ACIER_2], [0, 24, 5, 14, 18, 7, POLICE]]); for (let i = 0; i < 4; i++) { const o = K.pivot(0, 88, 0); o.rotation.y = i * Math.PI / 2; K.lot([[0, 0, 8, 6, 6, 8, ACIER], [0, -2, 14, 11, 10, 5, ACIER], [0, -5, 19, 17, 16, 5, '#c3c9cc'], [0, -3, 21.6, 12, 12, 1, NOIR]], o); } const l = K.lueur([[0, 35, 8.8, 5, 4, 1, '#ffffff']]), h = K.halo(1, '#ffd27a', .3); return (state, dt, t) => { const on = e.t > 0; l.material.color.set(on ? (t % .6 < .3 ? '#ffd84a' : '#6a5012') : '#4fae5a'); h.visible = on && e.sonne; if (h.visible) { const k = t * .9 % 1; h.scale.set(30 + k * 200, 1, 30 + k * 200); h.material.opacity = .3 * (1 - k); } };
  },
};
