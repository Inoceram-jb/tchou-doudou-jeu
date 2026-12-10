import { Vector3, type PerspectiveCamera } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { OffPart } from '../debug/params';
import type { Rng } from '../core/Rng';
import { fireflyStrength, fireflyWeight } from '../life/fireflies';
import { FireflyView } from '../life/FireflyView';
import { setNightGlow } from '../models/toyMaterials';
import type { DayNightCycle } from '../sky/DayNightCycle';
import { HaloView } from '../sky/HaloView';
import type { Headlights } from '../sky/Headlights';
import { HEADLIGHT_MOUNT, HeadlightView } from '../sky/HeadlightView';
import { SkyView } from '../sky/SkyView';
import type { VehiclePose } from '../train/Consist';
import type { TrainView } from '../train/TrainView';
import { blendOf, type BiomeWeights } from './biomeBlend';
import type { BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';
import type { DecorView } from './DecorView';

const SUN_GLOW = (id: BiomeId): number => BIOME_DEFS[id].sunGlow;
const SUN_SHADES = (id: BiomeId): number => BIOME_DEFS[id].sunShades ?? 0;

/** Ce que la nuit lit du monde (la vue du train change à chaque recomposition). */
export interface NightSource {
  readonly camera: PerspectiveCamera;
  readonly origin: FloatingOrigin;
  readonly cycle: DayNightCycle;
  readonly headlights: Headlights;
  readonly decorView: DecorView;
  /** Biomes mêlés sous la loco (les lucioles vivent en forêt). */
  readonly weights: BiomeWeights;
  /** Hauteur du sol (fonction stable : aucune allocation par image). */
  readonly ground: (x: number, z: number) => number;
  trainView(): TrainView;
  locoPose(): VehiclePose;
}

/**
 * La nuit (GDD §6.4) : lune et étoiles, fenêtres et ampoules allumées, halos des lampadaires,
 * lucioles de la forêt, phare de la loco (automatique ou forcé par l'enfant).
 */
export class NightLights {
  readonly sky = new SkyView();
  readonly halos = new HaloView();
  readonly headlight = new HeadlightView();
  readonly fireflies: FireflyView;
  private haloVersion = -1;
  private readonly lampXyz: number[] = [];
  private readonly tmp = new Vector3();

  constructor(
    rng: Rng,
    private readonly src: NightSource,
  ) {
    this.fireflies = new FireflyView(rng.fork('fireflies'));
  }

  update(dt: number): void {
    const { src } = this;
    const sky = src.cycle.lastSky;
    this.sky.glow = blendOf(src.weights, SUN_GLOW);
    this.sky.shadesWeight = blendOf(src.weights, SUN_SHADES);
    this.sky.update(src.camera, sky, dt);
    setNightGlow(sky.windows);
    if (src.decorView.lampVersion !== this.haloVersion) {
      this.haloVersion = src.decorView.lampVersion;
      src.decorView.lampPositions(this.lampXyz);
      this.halos.setPositions(this.lampXyz);
    }
    this.halos.setStrength(sky.windows);
    src.headlights.update(src.cycle.lightsOn);
    const loco = src.locoPose();
    this.fireflies.update(
      dt,
      fireflyStrength(fireflyWeight(src.weights), src.cycle.nightness),
      loco.x,
      loco.z,
      src.origin,
      src.ground,
    );
    const view = src.trainView();
    const nose = view.locoPoint(
      view.locoLength / 2 + HEADLIGHT_MOUNT.ahead,
      HEADLIGHT_MOUNT.height,
      0,
      this.tmp,
    );
    this.headlight.group.position.copy(nose);
    this.headlight.group.rotation.set(0, loco.heading, loco.pitch, 'YZX');
    this.headlight.update(src.headlights.on, src.headlights.bulbShown, dt);
  }

  /** Floating origin : les halos se recalent au prochain `update`. */
  onOriginShift(): void {
    this.haloVersion = -1;
  }

  /**
   * Débogage (`?off=`, addendum 0.8.1 A5) : sans le faisceau du phare, ou sans les halos (celui
   * du phare et ceux des lampadaires), tous en mélange additif. Après l'ajout à la scène.
   */
  switchOff(parts: readonly OffPart[]): void {
    if (parts.includes('beam')) this.headlight.switchOff('beam');
    if (!parts.includes('halo')) return;
    this.headlight.switchOff('halo');
    this.halos.points.removeFromParent();
  }

  dispose(): void {
    this.sky.dispose();
    this.halos.dispose();
    this.headlight.dispose();
    this.fireflies.dispose();
  }
}
