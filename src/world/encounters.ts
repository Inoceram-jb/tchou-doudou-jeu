import type { EventType } from '../life/SpontaneousEvents';
import type { Landmark } from '../models/decor';
import type { DayNightCycle } from '../sky/DayNightCycle';
import type { Precipitation } from '../sky/weather';
import type { TrackPath } from '../track/TrackPath';
import type { Train } from '../train/Train';
import type { FeatureKind } from './biomes';

/** Ce que le train rencontre (autocollants, addendum 0.3 §6), au moment où ça commence. */
export type Encounter =
  | { readonly kind: 'feature'; readonly feature: FeatureKind }
  | { readonly kind: 'event'; readonly event: EventType }
  | { readonly kind: 'night' }
  | { readonly kind: 'weather'; readonly weather: Precipitation }
  | { readonly kind: 'rainbow' }
  | { readonly kind: 'landmark'; readonly landmark: Landmark };

/** Ce que voit le train à un pas logique. */
export interface EncounterScene {
  /** Pièce de voie remarquable sous l'avant du train (la gare a sa propre règle). */
  feature: FeatureKind | null;
  night: boolean;
  /** L'averse tombe, et ce qui tombe. */
  precipitation: Precipitation | null;
  rainbow: boolean;
  /** Lieu remarquable du décor en vue de la loco (l'oasis). */
  landmark: Landmark | null;
}

/** Un lieu remarquable est « vu » à moins de cette distance de la loco (m). */
export const LANDMARK_SIGHT = 45;

const calmScene = (): EncounterScene => ({
  feature: null,
  night: false,
  precipitation: null,
  rainbow: false,
  landmark: null,
});

/**
 * Veille des rencontres, logique pure : d'un pas à l'autre, signale ce qui commence (front
 * montant). Un pas logique avance le train d'un demi-mètre au plus : aucune pièce n'est sautée.
 */
export class EncounterWatch {
  private readonly last = calmScene();

  update(now: Readonly<EncounterScene>, emit: (e: Encounter) => void): void {
    const last = this.last;
    if (now.feature && now.feature !== last.feature) {
      emit({ kind: 'feature', feature: now.feature });
    }
    if (now.night && !last.night) emit({ kind: 'night' });
    if (now.precipitation && now.precipitation !== last.precipitation) {
      emit({ kind: 'weather', weather: now.precipitation });
    }
    if (now.rainbow && !last.rainbow) emit({ kind: 'rainbow' });
    if (now.landmark && now.landmark !== last.landmark) {
      emit({ kind: 'landmark', landmark: now.landmark });
    }
    Object.assign(last, now);
  }
}

/** Ce que la veille lit du monde. */
export interface EncounterSource {
  readonly path: TrackPath;
  readonly train: Train;
  readonly cycle: DayNightCycle;
  readonly weather: { readonly precipitation: Precipitation | null };
  /** L'arc-en-ciel (après la pluie ou du copilote) est dans le ciel. */
  readonly rainbowShown: boolean;
  /** Lieu remarquable du décor à moins de `LANDMARK_SIGHT` de la loco, s'il y en a un. */
  landmarkInSight(): Landmark | null;
}

/** La veille branchée sur le monde : une scène relue à chaque pas, sans allocation. */
export class WorldEncounters {
  private readonly watch = new EncounterWatch();
  private readonly scene = calmScene();

  constructor(
    private readonly world: EncounterSource,
    private readonly emit: (e: Encounter) => void,
  ) {}

  fixedUpdate(): void {
    const { world, scene } = this;
    const { path } = world;
    const under = path.segments[path.indexAt(world.train.frontS)]?.feature;
    scene.feature = under === undefined || under === 'station' ? null : under;
    scene.night = world.cycle.nightness > 0.5;
    scene.precipitation = world.weather.precipitation;
    scene.rainbow = world.rainbowShown;
    scene.landmark = world.landmarkInSight();
    this.watch.update(scene, this.emit);
  }
}
