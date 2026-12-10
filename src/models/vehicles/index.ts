/**
 * Véhicules procéduraux, style jouet en bois (GDD §8) : une loco par fichier, les wagons par
 * famille, les pièces partagées dans `parts`. Ce module en est la façade.
 */
export {
  createWheelGeometry,
  MAX_LOCO_LENGTH,
  WAGON_LENGTH,
  WHEEL_RADIUS,
  WHEEL_Y,
  type BalloonSlot,
  type EyeSpot,
  type LetterPanel,
  type StripePanel,
  type VehicleModel,
  type WheelSlot,
} from './parts';
export { createLocomotive, LOCO_LOOK, type LocoLook } from './locomotives';
export { createSteamLocomotive } from './steam';
export { createLogWagon, createTankWagon, TOY_WAGON_BALLOONS } from './freightWagons';
export { createPassengerWagon } from './passengerWagons';
export { createWagon } from './wagons';
