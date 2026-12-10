import { SphereGeometry } from 'three';
import { PALETTE } from '../palette';
import { PartsBuilder } from '../PartsBuilder';
import { box, chassis, face, sideWheels, type VehicleModel } from './parts';

/** Nez du train rapide : un ellipsoïde bleu (centre et demi-axes, repère local). */
export const EXPRESS_NOSE = { center: [1.3, 1.32, 0], radii: [1.3, 0.74, 0.72] } as const;
/** Le sourire est avancé d'autant : au ras du visage, il restait noyé dans le nez bombé. */
export const EXPRESS_MOUTH_AHEAD = 0.07;
/** Sa caisse blanche (centre et dimensions). */
export const EXPRESS_BODY = { center: [-0.65, 1.5, 0], size: [3.6, 1.5, 1.45] } as const;
/** Sa verrière (pare-brise) : un ellipsoïde sombre qui dépasse du dessus du nez. */
export const WINDSHIELD = { center: [1.2, 1.95, 0], radii: [0.75, 0.3, 0.56] } as const;

/** Train rapide bleu et blanc : nez aérodynamique, bande bleue, longue vitre. */
export function createExpressLocomotive(): VehicleModel {
  const L = 5.2;
  const b = new PartsBuilder();
  chassis(b, L, PALETTE.charcoal);
  b.add(box(...EXPRESS_BODY.size, 0.28), PALETTE.white, { position: EXPRESS_BODY.center });
  b.add(new SphereGeometry(1, 22, 14), PALETTE.sky, {
    position: EXPRESS_NOSE.center,
    scale: EXPRESS_NOSE.radii,
  });
  b.add(box(3.62, 0.26, 1.48, 0.06, 1), PALETTE.sky, { position: [-0.65, 1.15, 0] });
  b.add(box(3.1, 0.42, 1.47, 0.08, 1), PALETTE.window, { position: [-0.7, 1.82, 0] }, { glow: 1 });
  // Pare-brise : une verrière bombée posée sur le dessus du nez, contre la cabine (une vitre
  // plate inclinée restait noyée dans le nez, seuls ses coins dépassaient : addendum 0.1.1, B2).
  b.add(
    new SphereGeometry(1, 18, 12),
    PALETTE.window,
    { position: WINDSHIELD.center, scale: WINDSHIELD.radii },
    { glow: 1 },
  );
  b.add(box(3.4, 0.14, 1.3, 0.06, 1), PALETTE.sky, { position: [-0.65, 2.28, 0] });
  face(b, 2.5, 1.3, 0.24, EXPRESS_MOUTH_AHEAD);
  return {
    geometry: b.build(),
    length: L,
    bogieInset: 0.9,
    wheels: sideWheels([1.8, 0.8, -1.1, -2.1]),
    driverAt: [1.0, 1.98, -0.86],
    eyes: { x: 2.5, y: 1.42, spread: 0.24, skin: PALETTE.sky },
  };
}
