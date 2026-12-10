import type { WagonKind } from '../../train/catalog';
import { PALETTE, type BaseColor } from '../palette';
import {
  createCarWagon,
  createCattleWagon,
  createLogWagon,
  createTankWagon,
  createToyWagon,
} from './freightWagons';
import type { VehicleModel } from './parts';
import {
  createCaboose,
  createLetterWagon,
  createPassengerWagon,
  createRainbowWagon,
} from './passengerWagons';

// ——— Wagons (GDD §8.2) —————————————————————————————————————————————————————

export function createWagon(kind: WagonKind, color: BaseColor): VehicleModel {
  const hex = PALETTE[color];
  switch (kind) {
    case 'passenger':
      return createPassengerWagon(hex);
    case 'cattle':
      return createCattleWagon(hex);
    case 'logs':
      return createLogWagon(hex);
    case 'tank':
      return createTankWagon(hex);
    case 'cars':
      return createCarWagon(color);
    case 'toys':
      return createToyWagon(hex);
    case 'letters':
      return createLetterWagon(hex);
    case 'caboose':
      return createCaboose(hex);
    case 'rainbow':
      return createRainbowWagon();
  }
}
