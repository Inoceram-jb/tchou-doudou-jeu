import type { Train } from '../train/Train';

/** Abscisse du milieu du véhicule `vehicle` du train (0 = la loco), ou `null` s'il n'existe pas. */
export function vehicleCenterS(train: Train, vehicle: number): number | null {
  const spec = train.consist.vehicles[vehicle];
  if (!spec) return null;
  return train.frontS - (train.consist.frontOffsets[vehicle] ?? 0) - spec.length / 2;
}
