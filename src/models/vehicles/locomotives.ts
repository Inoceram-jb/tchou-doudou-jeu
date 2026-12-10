import type { LocoId } from '../../train/catalog';
import type { BaseColor } from '../palette';
import { createDieselLocomotive } from './diesel';
import { createExpressLocomotive } from './express';
import { createMountainLocomotive } from './mountain';
import type { VehicleModel } from './parts';
import { createStarLocomotive } from './star';
import { createSteamLocomotive } from './steam';
import { createTram } from './tram';

// ——— Locomotives (GDD §8.1) ———————————————————————————————————————————————

export interface LocoLook {
  /** Couleur principale (GDD §8.1), aussi utilisée par le dépôt. */
  readonly color: BaseColor;
  /** D'où part le petit nuage du sifflet (dôme, gyrophare, cloche…), en repère local. */
  readonly whistleAt: readonly [number, number, number];
  /** Pointe avant d'où part la traînée de vent (train rapide, vitesse 3). */
  readonly windFrom?: readonly [number, number, number];
  /** Arrière d'où part la traînée d'étoiles scintillantes (loco Étoile). */
  readonly sparklesFrom?: readonly [number, number, number];
  /**
   * Vue cabine : place des yeux du conducteur [x, hauteur au-dessus du dessus de la voie],
   * au-dessus de la chaudière ou du capot (sinon il remplit la vue), sous le toit et devant
   * les vitres (boîtes opaques).
   */
  readonly cab: readonly [number, number];
}

export const LOCO_LOOK: Readonly<Record<LocoId, LocoLook>> = {
  steam: { color: 'tomato', whistleAt: [0.55, 2.3, 0], cab: [-0.9, 2.12] },
  diesel: { color: 'sun', whistleAt: [-1.55, 2.95, 0], cab: [-0.78, 2.1] },
  express: {
    color: 'sky',
    whistleAt: [-0.6, 2.4, 0],
    windFrom: [2.4, 1.4, 0],
    cab: [1.2, 2.22],
  },
  tram: { color: 'apple', whistleAt: [1.85, 3.1, 0], cab: [2.28, 2.15] },
  mountain: { color: 'orange', whistleAt: [0.25, 2.0, 0], cab: [-0.4, 2.2] },
  star: {
    color: 'violet',
    whistleAt: [1.5, 2.95, 0],
    sparklesFrom: [-2.1, 2.2, 0],
    cab: [-0.9, 2.12],
  },
};

export function createLocomotive(id: LocoId): VehicleModel {
  switch (id) {
    case 'steam':
      return createSteamLocomotive();
    case 'diesel':
      return createDieselLocomotive();
    case 'express':
      return createExpressLocomotive();
    case 'tram':
      return createTram();
    case 'mountain':
      return createMountainLocomotive();
    case 'star':
      return createStarLocomotive();
  }
}
