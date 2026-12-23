// Triple-deckers : ce qu'on voit de leurs éléments (sim/elements/tripledeckers.js). Les panneaux de basket viennent de render/tripledeckers.js.
import { corpsCivil } from '../civils.js';
import { ACIER, ACIER_2, BOIS, BOIS_2, CREME, JAUNE, KAKI, NOIR, NOIR_2, ROUGE, clouer, figure } from './outils.js';

const TISSUS = ['#d8d2c2', '#7f93a3', '#a0563f', '#c9b98a', '#6b7a5a', '#b7c4c9'];
export const tripledeckers = {
  maisonPleine(K, e, map) {
    const maj = clouer(K, e, map, false), [c, r, k] = e.portes[0], v = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[k], d = k === 'N' || k === 'W' ? 3 : 25, o = K.pivot((c + .5) * 48 + v[0] * d, 0, (r + .5) * 48 + v[1] * d, K.monde); o.rotation.y = K.face(v); K.lot([[0, 40, 7, 40, 21, 1.6, '#b5ad98']], o); K.texte([['DEAD', 1], ['INSIDE', 1]], '#b5ad98', '#8a1f18', 0, 50.5, 8.2, 38, 19, o); const b = map.interieurs[e.b];
    return (state, dt, t) => { maj(state); o.visible = state.map.grid[r * state.map.cols + c] === 23 && (k === 'N' || k === 'W' || !(b.ferme < .5)); o.rotation.z = e.t > 0 ? Math.sin(t * 50) * .05 * (1.2 - e.t / 6) : 0; };
  },
  passerelle(K, e) {
    const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], l = Math.hypot(dx, dy) + 30; K.g.position.y = e.z; K.g.rotation.y = K.cap(Math.atan2(dy, dx)); const B = []; for (const z of [-9, 0, 9]) B.push([0, 0, z, l, 3, 8.4, z ? BOIS : BOIS_2]); for (let x = -l / 2 + 12; x < l / 2; x += 26) B.push([x, -3, 0, 5, 3, 30, BOIS_2]);
    for (const z of [-16, 16]) { for (const x of [-l / 2 + 8, l / 2 - 8]) B.push([x, 0, z, 3.4, 28, 3.4, BOIS_2]); B.push([0, 24, z, l - 14, 1.6, 1.6, '#b3a274'], [0, 12, z, l - 14, 1.2, 1.2, '#b3a274']); } K.lot(B);
  },
  boites(K, e) {
    const dx = e.x1 - e.x0, dy = e.y1 - e.y0, l = Math.hypot(dx, dy), n = Math.max(4, Math.round(l / 15)); K.g.rotation.y = K.cap(Math.atan2(dy, dx)); const fil = K.pivot(0, 0, 0), can = i => ['#a9b0b5', '#b0342a', '#8f979e', '#c9a13e'][i % 4];
    const B = [[-l / 2 + 2, 0, 0, 3, 24, 3, BOIS_2], [l / 2 - 2, 0, 0, 3, 24, 3, BOIS_2]]; K.lot(B); K.lot([[0, 17, 0, l, 1, 1, '#d8dde0'], ...Array.from({ length: n }, (_, i) => [-l / 2 + (i + .7) * l / (n + .4), 9, 0, 5, 7, 5, can(i)]), ...Array.from({ length: n }, (_, i) => [-l / 2 + (i + .7) * l / (n + .4), 16, 0, 1, 2, 1, ACIER])], fil);
    const tas = K.lot([[-l / 2 + 8, 0, 6, 15, 1.4, 12, '#b9b2a0'], ...Array.from({ length: n }, (_, i) => [-l / 2 + 4 + i % 3 * 6, i > 2 ? 6 : 1, 4 + (i % 2) * 6, 5, 6, 5, can(i)])]), eparses = K.lot(Array.from({ length: n + 2 }, (_, i) => [-l / 2 + (i + .5) * l / (n + 2), 0, Math.sin(i * 7.3) * 20, 7, 5, 5, can(i)])), drapeau = K.lueur([[0, 18, 0, 4, 4, 1, '#ff5a3a']], fil);
    return (state, dt, t) => { fil.visible = e.etat === 'tendu' || e.etat === 'piege'; tas.visible = e.etat === 'decroche'; eparses.visible = e.etat === 'tombe'; drapeau.visible = e.etat === 'piege'; fil.position.y = e.etat === 'piege' ? -8 : 0; fil.rotation.x = Math.sin(t * 1.6 + e.n) * .05; };
  },
  prisonnier(K, e) {
    const f = figure(K, { haut: '#a8763a', bas: '#4a5560', cheveux: '#5b3a22' }), corde = K.lot([[0, 6, 0, 17.6, 3, 12.6, '#b3a274'], [0, 13, 0, 19, 3, 12.6, '#b3a274']], f.corps), poteau = K.pivot(0, 0, 0); K.lot([[0, 0, -11, 7, 46, 7, BOIS_2]], poteau); poteau.rotation.y = Math.PI / 2 - e.ang; const px = e.x, py = e.y; let ang = e.ang;
    const corps = corpsCivil('prisonnier'); corps.visible = false; K.g.add(corps);   // mort : un corps comme les autres
    return (state, dt, t) => {
      K.g.visible = !e.parti; if (e.parti) return; poteau.position.set(px - e.x, 0, py - e.y); corde.visible = !e.libre; ang += Math.atan2(Math.sin(e.ang - ang), Math.cos(e.ang - ang)) * Math.min(1, dt * 10); const R = f.racine, a = e.anim, [bg, bd] = f.bras, [jg, jd] = f.jambes; R.rotation.set(0, Math.PI / 2 - ang, 0); R.position.set(0, 0, 0); f.corps.rotation.x = 0; f.tete.rotation.x = 0; bg.rotation.set(0, 0, 0); bd.rotation.set(0, 0, 0);
      if (a === 'assis') { R.position.y = -21; jg.rotation.x = jd.rotation.x = -1.5; bg.rotation.x = bd.rotation.x = .7; f.tete.rotation.x = .35 + Math.sin(t * 1.4) * .1; return; }
      if (a === 'mort') { R.visible = false; corps.visible = true; corps.rotation.y = -Math.PI / 2 - ang; return; }
      const m = a === 'marche' || (a === 'accroupi' && e.pas !== e.pas0) ? Math.sin(e.pas * .13) * .8 : 0; e.pas0 = e.pas; jg.rotation.x = m; jd.rotation.x = -m; bg.rotation.x = -m * .8; bd.rotation.x = m * .8; if (a === 'accroupi') { R.position.y = -9; f.corps.rotation.x = .5; jg.rotation.x = -.8 + m * .5; jd.rotation.x = .5 - m * .5; } else f.corps.position.y = 27 + Math.sin(t * 2) * .3;
    };
  },
  cocktails(K) {
    K.adosser(12); const o = K.pivot(0, 0, 0), B = [[0, 0, 0, 34, 14, 22, BOIS_2], [0, 14, 0, 30, 1, 18, NOIR]]; K.lot([[0, 0, 0, 34, 10, 22, BOIS_2], [0, 10, 0, 32, 1, 20, NOIR]]); for (let i = 0; i < 6; i++) { const x = -11 + i % 3 * 11, z = i > 2 ? 5 : -5; B.push([x, 14, z, 5, 11, 5, ['#4f7a4a', '#7a4f2a', '#8fa3a6'][i % 3]], [x, 25, z, 2.4, 4, 2.4, '#4f7a4a'], [x + .6, 28, z, 3, 6, 2, CREME]); } K.lot(B, o); const c = K.geste(); return state => { o.visible = !state.conteneurs[c.id].fouille; };
  },
  projecteur(K, e) {
    K.lot([[0, 0, 0, 30, 4, 30, NOIR_2], [0, 4, 0, 5, 66, 5, ACIER_2], [-10, 0, 0, 3, 34, 3, ACIER_2], [10, 0, 0, 3, 34, 3, ACIER_2]]); const h = K.pivot(0, 72, 0); K.lot([[0, -7, 0, 11, 17, 24, NOIR], [-7, -4, 0, 5, 11, 15, NOIR_2]], h); const v = K.lueur([[6, -5, 0, 1.4, 13, 20, '#ffffff']], h), rond = K.halo(66, '#fff0bd', .55, K.monde), trait = K.halo(1, '#fff0bd', .16, K.monde);
    return state => { h.rotation.y = K.cap(e.ang || e.base); h.rotation.z = -.3; v.material.color.set(e.allume ? '#fff6d8' : '#2a2a28'); rond.visible = trait.visible = !!e.allume; if (!e.allume) return; const j = state.player.eclaire > 0 ? 1.25 : 1; rond.position.set(e.lx, 1.8, e.ly); rond.material.opacity = .5 * j; rond.material.color.set(j > 1 ? '#ffb08a' : '#fff0bd'); trait.position.set((e.x + e.lx) / 2, 2, (e.y + e.ly) / 2); trait.rotation.y = K.cap(e.ang); trait.scale.set(110, 1, 26); };
  },
  groupeCamp(K, e) {
    const c = K.pivot(0, 0, 0); K.lot([[0, 6, 0, 42, 24, 26, '#d9a62b'], [0, 30, 0, 44, 3, 28, NOIR_2], [-12, 10, 13, 13, 13, 1, NOIR], [10, 12, 13, 12, 9, 1, ACIER_2], [16, 33, -6, 4, 13, 4, NOIR], [-17, 0, 0, 4, 8, 30, NOIR_2], [17, 0, 0, 4, 8, 30, NOIR_2]], c); K.lot([[4, 0, 22, 3, 1.6, 20, '#111214'], [12, 0, 32, 20, 1.6, 3, '#111214']]); const bout = K.lot([[24, 0, 32, 9, 1.6, 3, '#111214']]), l = K.lueur([[12, 24, 13.4, 3, 3, 1, '#ffffff']], c); return (state, dt, t) => { const on = !e.coupe; bout.visible = on; c.position.y = on ? Math.abs(Math.sin(t * 34)) * .9 : 0; l.material.color.set(on ? '#6dff7a' : '#3a1512'); };
  },
  tenue(K, e) {
    K.g.rotation.y = e.ang; K.lot([[0, 0, 0, 40, 3, 15, '#4a5560'], [-19, 0, 8, 17, 3, 7, '#4a5560'], [6, 0, 0, 12, 3.4, 10, '#c79a78'], [28, 0, 0, 10, 8, 10, '#c79a78'], [-6, 0, -14, 9, 2, 14, '#5a1512']]); const v = K.lot([[8, 3, 2, 26, 4, 28, KAKI], [10, 5, -14, 12, 3, 18, KAKI], [10, 5, 18, 12, 3, 16, '#4d5a3a'], [20, 6, 2, 5, 3, 26, '#3a4228'], [2, 7, 8, 6, 1, 6, ROUGE], [8, 7, -6, 20, 1, 3, NOIR]]); return () => { v.visible = !e.prise; };
  },
  frigoToit(K, e) {
    const o = K.pivot(0, 0, 0, K.monde); K.lot([[0, 0, 0, 30, 58, 26, '#d6d2c4'], [0, 36, 13.2, 30, 1.6, .6, ACIER_2], [11, 40, 14, 2, 12, 2, ACIER], [11, 18, 14, 2, 14, 2, ACIER], [0, 58, 0, 26, 2, 22, '#b9b5a8'], [-6, 44, 13.4, 9, 7, .6, JAUNE]], o); const dx = e.pied[0] - e.x, dy = e.pied[1] - e.y, a = Math.atan2(dy, dx), D = Math.hypot(dx, dy); o.rotation.order = 'YXZ'; o.rotation.y = Math.PI / 2 - a;
    return () => { const t = e.tombe ? e.t : 0, k = Math.min(1, t); o.position.set(e.x + dx * k * .92, Math.max(9, e.z * (1 - k * k) + Math.sin(k * Math.PI) * 12), e.y + dy * k * .92); if (!e.tombe) o.position.y = e.z; o.rotation.x = k * (D > 0 ? 5.1 : 0); };
  },
  pigeonnier(K, e) {
    const B = [[0, 0, 0, 5, 26, 5, BOIS_2], [0, 26, 0, 40, 22, 30, '#8a8f86'], [0, 48, 0, 46, 5, 36, '#6b3d31'], [0, 53, 0, 32, 5, 26, '#6b3d31'], [0, 24, 18, 42, 2, 8, BOIS]]; for (const x of [-12, 0, 12]) for (const y of [29, 38]) B.push([x, y, 15.2, 7, 7, 1, '#14110e']); for (const [x, z] of [[-14, -10], [14, -10], [-14, 10], [14, 10]]) B.push([x, 0, z, 3, 26, 3, BOIS_2]); K.lot(B);
    const l = Array.from({ length: 10 }, (_, i) => { const o = K.pivot(0, 0, 0), c = ['#8f98a0', '#b9bfc4', '#6f7880', '#e6e4dc'][i % 4], a = K.pivot(0, 2, 0, o), b = K.pivot(0, 2, 0, o); K.lot([[0, 0, 0, 4, 4, 8, c], [0, 3, 4, 3, 4, 3, '#4d5a5c'], [0, 1, -6, 3, 1.4, 5, NOIR_2]], o); K.lot([[-4, 0, 0, 8, 1, 5, c]], a); K.lot([[4, 0, 0, 8, 1, 5, c]], b); return { o, a, b, x: -18 + i % 5 * 9, y: i < 5 ? 26 : 58, z: i < 5 ? 19 : (i % 3 - 1) * 9, ang: i * .628 + e.n % 6 }; });
    return (state, dt, t) => { const v = e.vol; for (const [i, q] of l.entries()) { const on = v !== undefined; q.o.visible = !(v > 7); if (!q.o.visible) continue; const d = on ? v * (95 + i * 9) : 0; q.o.position.set(q.x + Math.cos(q.ang) * d, q.y + (on ? Math.min(v, 5) * (62 + i * 5) : Math.max(0, Math.sin(t * 3 + i * 2) - .9) * 14), q.z + Math.sin(q.ang) * d); q.o.rotation.y = on ? Math.PI / 2 - q.ang : i * 1.3; const f = on ? Math.sin(t * 34 + i) * 1 : 1.35; q.a.rotation.z = f; q.b.rotation.z = -f; } };
  },
  linge(K, e) {
    const dx = e.x1 - e.x0, dy = e.y1 - e.y0, l = Math.hypot(dx, dy); K.g.rotation.y = K.cap(Math.atan2(dy, dx)); K.lot([[-l / 2 + 2, 0, 0, 4, 74, 4, BOIS_2], [l / 2 - 2, 0, 0, 4, 74, 4, BOIS_2], [-l / 2 + 2, 70, 0, 4, 3, 22, BOIS_2], [l / 2 - 2, 70, 0, 4, 3, 22, BOIS_2], [0, 70, 0, l, 1, 1, CREME]]);
    const draps = [-.29, .02, .32].map((u, i) => { const o = K.pivot(u * l, 70, 0), k = TISSUS[(e.n + i * 2) % 6], h = 44 + (e.n + i * 5) % 12; K.lot([[0, -h, 0, l * .27, h, 1.4, k], [0, -h, .3, l * .27, 5, 1.4, ACIER], [-9, -3, 0, 2, 4, 3, JAUNE], [9, -3, 0, 2, 4, 3, JAUNE]], o); return o; }); return (state, dt, t) => draps.forEach((o, i) => { o.rotation.x = Math.sin(t * 1.5 + i + e.n) * .1 + Math.sin(t * 3.7 + i * 2) * .04; });
  },
  basket(K, e) {
    const o = K.lot([[0, 0, 0, 9, 13, 9, '#d8742a'], [0, 2, 0, 13, 9, 9, '#d8742a'], [0, 2, 0, 9, 9, 13, '#d8742a'], [0, 6, 0, 13.4, 1.2, 13.4, NOIR]]); return () => { o.visible = !e.pris; };
  },
};
