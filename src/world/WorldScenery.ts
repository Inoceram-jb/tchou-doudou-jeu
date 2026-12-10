import type { MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { CrossingBell } from '../audio/CrossingBell';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import type { DayNightCycle } from '../sky/DayNightCycle';
import { newPose } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import { TrackView } from '../track/TrackView';
import type { VehiclePose } from '../train/Consist';
import type { BiomeWeights } from './biomeBlend';
import { FEATURES } from './biomes';
import { toyMaterials } from '../models/toyMaterials';
import { createLollipopSprout } from '../models/wagonProps';
import { BufferStopView } from './BufferStopView';
import { CrossingCarsView } from './CrossingCarsView';
import { decorAllowed } from './chunkDecor';
import { DecorView } from './DecorView';
import { Environment } from './Environment';
import { FeatureView } from './FeatureView';
import { FlowerView } from './FlowerView';
import { SprayView } from './SprayView';
import { TerrainField } from './terrain';
import { TerrainView } from './TerrainView';
import { ToyBalloonsView } from './ToyBalloonsView';
import { TrackIndex } from './TrackIndex';

/** Une fleur de la citerne ne pousse pas si près d'une autre voie (m) : celle du train est à 2,6 m. */
const FLOWER_TRACK_CLEARANCE = 1.8;
const FLOWER_RADIUS = 0.4;

/**
 * Le décor fixe du monde : lumière, brouillard et ciel (`Environment`), relief (sous-flux
 * `world`), voie posée, décor, pièces spéciales et leur cloche, butoir du début de la voie.
 */
export class WorldScenery {
  /** Index spatial de la voie et des branches (le relief et le décor s'y appuient). */
  readonly index = new TrackIndex();
  readonly environment: Environment;
  readonly field: TerrainField;
  readonly terrainView: TerrainView;
  readonly trackView: TrackView;
  readonly decorView: DecorView;
  readonly featureView: FeatureView;
  /** Les voitures qui attendent aux passages à niveau (addendum 0.3 §8), posées avec la pièce. */
  readonly crossingCars: CrossingCarsView;
  /** Les fleurs et le jet de la citerne, les ballons du wagon de jouets (addendum 0.3 §9). */
  readonly flowers: FlowerView;
  /** Ce que la citerne fait pousser en Bonbons (addendum 0.4, jalon E). */
  readonly lollipops: FlowerView;
  readonly spray: SprayView;
  readonly toyBalloons: ToyBalloonsView;
  readonly bufferView: BufferStopView;
  private readonly crossingBell = new CrossingBell();
  private bellCount = 0;
  private readonly startPose = newPose();

  constructor(rng: Rng, scene: Scene, wood: MeshStandardMaterial, origin: FloatingOrigin) {
    this.environment = new Environment(scene);
    this.field = new TerrainField(rng.fork('world'), this.index);
    this.terrainView = new TerrainView(this.field, origin);
    this.trackView = new TrackView(wood, origin);
    this.decorView = new DecorView(wood, origin);
    const { dressedWood } = toyMaterials();
    this.crossingCars = new CrossingCarsView(rng.fork('crossingCars'), origin, dressedWood);
    this.flowers = new FlowerView(origin, dressedWood);
    this.lollipops = new FlowerView(origin, dressedWood, createLollipopSprout());
    this.spray = new SprayView(origin, wood);
    this.toyBalloons = new ToyBalloonsView(origin, dressedWood);
    scene.add(
      this.crossingCars.mesh,
      this.flowers.mesh,
      this.lollipops.mesh,
      this.spray.mesh,
      this.toyBalloons.mesh,
    );
    this.featureView = new FeatureView(wood, origin, this.crossingCars);
    this.bufferView = new BufferStopView(wood, origin);
  }

  /** Lumière et brouillard suivent la loco (biomes mêlés, heure) ; le butoir reste en place. */
  follow(
    dt: number,
    loco: VehiclePose,
    origin: FloatingOrigin,
    camera: PerspectiveCamera,
    weights: BiomeWeights,
    cycle: DayNightCycle,
    path: TrackPath,
  ): void {
    this.environment.follow(
      origin.toRenderX(loco.x),
      loco.y,
      origin.toRenderZ(loco.z),
      camera.position.x,
      camera.position.z,
      weights,
      dt,
      cycle,
    );
    path.sample(path.startS, this.startPose);
    this.bufferView.update(dt, this.startPose, path.heightAt(path.startS));
  }

  /**
   * Pièces spéciales (barrières, ponts, tunnels…) et cloche du passage à niveau fermé ; renvoie
   * le niveau du coup de cloche de cette image (0 : aucun).
   */
  updateFeatures(
    dt: number,
    frontS: number,
    tailS: number,
    reversing: boolean,
    cameraPosition: Vector3,
    speed: number,
  ): number {
    this.featureView.update(dt, frontS, tailS, reversing, cameraPosition);
    this.crossingCars.update(dt);
    this.flowers.update(dt);
    this.lollipops.update(dt);
    this.spray.update(dt);
    this.toyBalloons.update(dt);
    const bell = this.crossingBell.update(dt, this.featureView.closedCrossingDistance, speed);
    if (bell > 0) this.bellCount++;
    return bell;
  }

  /** Un bâtiment de ce rayon peut-il se poser en (x, z) ? Même règle que le décor des chunks. */
  buildable(x: number, z: number, radius: number): boolean {
    return decorAllowed(this.field, this.index, x, z, radius);
  }

  /**
   * Une fleur de la citerne peut-elle pousser en (x, z) : loin de toute autre voie, hors des
   * routes, rivières et esplanades de gare ? Sa hauteur au sol, sinon `null`.
   */
  flowerGround(x: number, z: number): number | null {
    if (this.index.nearest(x, z, FLOWER_TRACK_CLEARANCE)) return null;
    const { field } = this;
    if (!field.clearOfCourses(x, z, FLOWER_RADIUS)) return null;
    if (!field.clearOfStations(x, z, FLOWER_RADIUS)) return null;
    return field.surfaceHeightAt(x, z);
  }

  /** Qualité adaptative (plan M4.6) : densité du décor de remplissage, ombre du soleil. */
  setQuality(decor: number, shadows: boolean): void {
    this.decorView.setDensity(decor);
    this.environment.setShadows(shadows);
  }

  onOriginShift(): void {
    this.terrainView.onOriginShift();
    this.trackView.onOriginShift();
    this.decorView.onOriginShift();
    this.featureView.onOriginShift();
    this.crossingCars.onOriginShift();
    this.flowers.onOriginShift();
    this.lollipops.onOriginShift();
  }

  /** Debug et e2e : ce que le décor a de vivant, et la prochaine pièce spéciale. */
  stats(frontS: number): Record<string, number> {
    const next = this.featureView.nextAhead(frontS);
    return {
      trackBatches: this.trackView.liveBatches,
      decorInstances: this.decorView.instanceCount,
      features: this.featureView.liveCount,
      rainbowTrack: this.trackView.rainbowOn ? 1 : 0,
      crossingBells: this.bellCount,
      crossingCars: this.crossingCars.count,
      flowers: this.flowers.count,
      lollipopSprouts: this.lollipops.count,
      sprayDrops: this.spray.count,
      toyBalloons: this.toyBalloons.count,
      nextFeatureS: next?.startS ?? -1,
      nextFeatureKind:
        next?.feature && next.feature !== 'station' ? FEATURES.indexOf(next.feature) : -1,
      chunks: this.terrainView.chunkCount,
      indexedSegments: this.index.segmentCount,
    };
  }

  dispose(): void {
    this.terrainView.dispose();
    this.trackView.dispose();
    this.decorView.dispose();
    this.featureView.dispose();
    this.crossingCars.dispose();
    this.flowers.dispose();
    this.lollipops.dispose();
    this.spray.dispose();
    this.toyBalloons.dispose();
    this.bufferView.dispose();
    this.environment.dispose();
  }
}
