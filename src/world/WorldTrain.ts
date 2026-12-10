import type { Scene } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { RollingStock } from '../models/RollingStock';
import type { ToyMaterials } from '../models/toyMaterials';
import {
  createWheelGeometry,
  MAX_LOCO_LENGTH,
  WAGON_LENGTH,
  type VehicleModel,
} from '../models/vehicles';
import type { HatId } from '../save/schema';
import type { TrackPath } from '../track/TrackPath';
import { MAX_WAGONS, type TrainConfig } from '../train/catalog';
import { Consist, newVehiclePose, type VehiclePose } from '../train/Consist';
import { SoftStop } from '../train/SoftStop';
import { placeRecomposedFront, Train } from '../train/Train';
import { TrainView } from '../train/TrainView';

/** Écart entre deux véhicules attelés (m). */
const COUPLING_GAP = 0.6;
/** Le plus long train possible : la loco la plus longue et 8 wagons. */
const MAX_TRAIN_LENGTH = MAX_LOCO_LENGTH + MAX_WAGONS * (WAGON_LENGTH + COUPLING_GAP);
/** Départ assez loin pour qu'un train de 8 wagons tienne derrière la loco. */
export const START_S = MAX_TRAIN_LENGTH + 30;

/**
 * Le train sur la voie : composition (loco et wagons), logique (`Train`), vue, poses des
 * véhicules, chapeau du conducteur, arrêt doux quand la manette de J1 se débranche.
 */
export class WorldTrain {
  private trainValue: Train;
  private viewValue: TrainView;
  private configValue: TrainConfig;
  private posesValue: VehiclePose[];
  private hat: HatId = 'none';
  private readonly stock: RollingStock;
  private readonly ownsStock: boolean;
  private readonly wheelGeometry = createWheelGeometry();
  private readonly softStop = new SoftStop();
  private readonly listener: { onBufferStop: () => void };

  constructor(
    private readonly path: TrackPath,
    private readonly scene: Scene,
    private readonly origin: FloatingOrigin,
    /** Carrosseries, et ballons des wagons de jouets (teints par la couleur d'instance). */
    private readonly wood: Pick<ToyMaterials, 'paintedWood' | 'dressedWood'>,
    config: TrainConfig,
    onBufferStop: () => void,
    /** Cache de modèles partagé avec le dépôt (sinon le monde a le sien). */
    stock?: RollingStock,
  ) {
    this.stock = stock ?? new RollingStock();
    this.ownsStock = !stock;
    this.listener = { onBufferStop };
    this.configValue = config;
    const models = this.stock.models(config);
    const consist = new Consist(models, COUPLING_GAP);
    this.posesValue = models.map(newVehiclePose);
    this.viewValue = this.createView(models, config);
    this.trainValue = new Train(path, consist, START_S, this.listener);
  }

  get train(): Train {
    return this.trainValue;
  }

  get view(): TrainView {
    return this.viewValue;
  }

  /** Composition actuelle du train (loco et wagons). */
  get config(): TrainConfig {
    return this.configValue;
  }

  /** Poses des véhicules, loco en tête (coordonnées absolues). */
  get poses(): VehiclePose[] {
    return this.posesValue;
  }

  get locoPose(): VehiclePose {
    return this.posesValue[0] as VehiclePose;
  }

  /** Chapeau du conducteur (surprise) : le conducteur se penche à la fenêtre avec. */
  setHat(hat: HatId): void {
    this.hat = hat;
    this.viewValue.setHat(hat);
  }

  /** Train recomposé au dépôt : nouveau convoi à la même place (à l'arrêt) ; renvoie son avant. */
  recompose(config: TrainConfig): number {
    this.configValue = config;
    const models = this.stock.models(config);
    const consist = new Consist(models, COUPLING_GAP);
    const front = placeRecomposedFront(
      this.trainValue.frontS,
      consist.totalLength,
      this.path.startS,
      this.path.endS,
    );
    this.trainValue = new Train(this.path, consist, front, this.listener);
    this.posesValue = models.map(newVehiclePose);
    // Seule la vue du train change (roues et modèles sont partagés) : le reste du monde
    // (ciel, agents, événements, halos, phare, tableau de bord) reste en place.
    this.scene.remove(this.viewValue.group);
    this.viewValue.dispose();
    this.viewValue = this.createView(models, config);
    this.viewValue.setHat(this.hat);
    this.scene.add(this.viewValue.group);
    this.trainValue.consist.computePoses(this.path, front, this.posesValue);
    return front;
  }

  /** Manette de J1 débranchée : le train s'arrête en douceur (et repart quand elle revient). */
  setControllerLost(lost: boolean): void {
    if (lost) this.softStop.engage(Math.abs(this.trainValue.speedController.speed));
    else this.softStop.release();
  }

  /** Pas logique : arrêt doux, puis le train avance. */
  fixedUpdate(dt: number): void {
    const train = this.trainValue;
    this.softStop.update(dt);
    if (this.softStop.engaged) train.governor.set('manette', this.softStop.limits);
    else train.governor.clear('manette');
    train.update(dt);
  }

  dispose(): void {
    this.viewValue.dispose();
    if (this.ownsStock) this.stock.dispose();
    this.wheelGeometry.dispose();
  }

  private createView(models: readonly VehicleModel[], config: TrainConfig): TrainView {
    return new TrainView(
      models,
      [undefined, ...config.wagons.map((w) => w.letter)],
      this.wheelGeometry,
      this.wood.paintedWood,
      this.origin,
      this.wood.dressedWood,
    );
  }
}
