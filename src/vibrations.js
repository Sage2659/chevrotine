// Vibrations de la manette (ancien:508), d'après les événements de l'image. Une seule à la fois : la plus forte de l'image.
//   createVibrations(api, utilisee) → { handle(events) } ; api : navigator ; utilisee() : la manette est le dernier appareil utilisé.
import { WEAPONS } from './sim/config.js';

// [moteur lourd, moteur léger, ms]
const TIR = [0, .15, 40], GROS_TIR = [.4, .3, 90], COUP = [.25, .35, 70], AUTRES = { explosion: [.9, .5, 260], execCoup: [.45, .4, 100], playerHurt: [.6, .4, 160], percute: [.5, .4, 110], faucher: [.4, .35, 90] };

export function createVibrations(api, utilisee) {
  return {
    handle(events) {
      let v = null;
      for (const e of events) {
        const w = e.type === 'shot' && WEAPONS[e.weapon], n = w ? (w.pellets > 1 ? GROS_TIR : TIR) : e.type === 'swing' || e.type === 'coupPied' ? e.hits > 0 && COUP : e.type === 'carHit' ? e.melee && COUP : AUTRES[e.type];
        if (n && (!v || n[0] > v[0])) v = n;
      }
      if (!v || !utilisee()) return;
      try {
        for (const g of api.getGamepads()) if (g && g.connected !== false) {
          const a = g.vibrationActuator;
          if (a && a.playEffect) a.playEffect('dual-rumble', { duration: v[2], strongMagnitude: v[0], weakMagnitude: v[1] }).catch(() => {});
          return;
        }
      } catch { /* manette sans vibreur, ou accès refusé */ }
    },
  };
}
