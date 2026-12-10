import { newPose, type Pose2 } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';

export interface VehicleSpec {
  readonly length: number;
  /** Distance entre chaque extrémité du véhicule et son essieu (bogie). */
  readonly bogieInset: number;
}

export interface VehiclePose {
  x: number;
  /** Hauteur de la voie sous le véhicule (moyenne des deux essieux). */
  y: number;
  z: number;
  heading: number;
  /** Tangage (rad) : > 0 quand l'avant monte. */
  pitch: number;
  /** Abscisse du milieu du véhicule sur le chemin. */
  centerS: number;
}

export const newVehiclePose = (): VehiclePose => ({
  x: 0,
  y: 0,
  z: 0,
  heading: 0,
  pitch: 0,
  centerS: 0,
});

/**
 * Convoi (loco + wagons) attelé par décalage d'abscisse curviligne (GDD §8.2) :
 * chaque véhicule pose ses deux essieux sur le chemin, son centre est leur milieu et son
 * cap la direction de l'un à l'autre. La pose ne dépend que de l'abscisse de l'avant,
 * donc la marche arrière repasse exactement par les mêmes poses.
 */
export class Consist {
  readonly frontOffsets: readonly number[];
  readonly totalLength: number;
  private readonly front: Pose2 = newPose();
  private readonly rear: Pose2 = newPose();

  constructor(
    readonly vehicles: readonly VehicleSpec[],
    readonly gap: number,
  ) {
    const offsets: number[] = [];
    let offset = 0;
    for (const v of vehicles) {
      offsets.push(offset);
      offset += v.length + gap;
    }
    this.frontOffsets = offsets;
    this.totalLength = offset - gap;
  }

  computePoses(path: TrackPath, frontS: number, out: VehiclePose[]): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const spec = this.vehicles[i] as VehicleSpec;
      const pose = out[i] as VehiclePose;
      const vehicleFront = frontS - (this.frontOffsets[i] as number);
      const frontBogie = vehicleFront - spec.bogieInset;
      const rearBogie = vehicleFront - spec.length + spec.bogieInset;
      path.sample(frontBogie, this.front);
      path.sample(rearBogie, this.rear);
      const yFront = path.heightAt(frontBogie);
      const yRear = path.heightAt(rearBogie);
      pose.y = (yFront + yRear) / 2;
      pose.pitch = Math.atan2(yFront - yRear, Math.max(1e-6, frontBogie - rearBogie));
      pose.x = (this.front.x + this.rear.x) / 2;
      pose.z = (this.front.z + this.rear.z) / 2;
      pose.heading = Math.atan2(-(this.front.z - this.rear.z), this.front.x - this.rear.x);
      pose.centerS = vehicleFront - spec.length / 2;
    }
  }
}
