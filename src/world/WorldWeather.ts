import type { PerspectiveCamera } from 'three';
import { weatherAmbience, type AmbienceMix } from '../audio/ambience';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import type { DayNightCycle } from '../sky/DayNightCycle';
import type { SkyView } from '../sky/SkyView';
import {
  stageWeather,
  Weather,
  WEATHER_PHASES,
  type Precipitation,
  type WeatherStage,
} from '../sky/weather';
import { WeatherView } from '../sky/WeatherView';
import type { TrackFeature } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import type { Train } from '../train/Train';
import { blendOf, type BiomeWeights } from './biomeBlend';
import type { BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';
import type { Environment } from './Environment';

const SNOWY = (id: BiomeId): number => (BIOME_DEFS[id].precipitation === 'snow' ? 1 : 0);
const SPRINKLY = (id: BiomeId): number => (BIOME_DEFS[id].precipitation === 'sprinkles' ? 1 : 0);
const DRY = (id: BiomeId): number => (BIOME_DEFS[id].precipitation === 'none' ? 1 : 0);

interface WeatherShares {
  snow: number;
  sprinkles: number;
  dry: number;
}

/**
 * Ce que la météo lit des biomes mêlés sous la loco (`BiomeDefinition.precipitation`) : la part
 * de neige, celle des vermicelles, et la part où il ne pleut jamais (le désert). `out` évite une
 * allocation par pas.
 */
export function weatherShares(
  w: BiomeWeights,
  out: WeatherShares = { snow: 0, sprinkles: 0, dry: 0 },
): WeatherShares {
  out.snow = blendOf(w, SNOWY);
  out.sprinkles = blendOf(w, SPRINKLY);
  out.dry = blendOf(w, DRY);
  return out;
}

/** Le bruit de l'averse (couche `rain` de l'ambiance) : les vermicelles crépitent doucement. */
const PATTER: Readonly<Record<Precipitation, number>> = { rain: 1, snow: 0, sprinkles: 0.4 };

/** Ce que la météo lit du monde, et ce qu'elle y change (répliques, arc-en-ciel : `WeatherStage`). */
export interface WeatherHost extends WeatherStage {
  readonly path: TrackPath;
  readonly cycle: DayNightCycle;
  readonly camera: PerspectiveCamera;
  readonly origin: FloatingOrigin;
  /** Biomes mêlés sous la loco (ce qui tombe : `BiomeDefinition.precipitation`). */
  readonly weights: BiomeWeights;
  /** Le ciel se couvre, le Soleil souriant s'efface. */
  readonly environment: Environment;
  readonly sky: SkyView;
  train(): Train;
  /** Moment d'éveil, gare, événement en scène, cinématique de surprise : pas d'averse qui commence. */
  busy(): boolean;
}

/**
 * La météo dans le monde (addendum 0.3 §4) : le calendrier des averses (sous-flux `weather`),
 * les gouttes et les flocons (sous-flux `weatherView`), le ciel couvert, la couche de pluie de
 * l'ambiance ; après la pluie (§5), l'arc-en-ciel. Tout arrive seul : l'enfant n'a rien à faire.
 */
export class WorldWeather {
  readonly view: WeatherView;
  private readonly weather: Weather;
  private readonly ctx = {
    daylightLeft: 0,
    sheltered: false,
    busy: false,
    snow: 0,
    sprinkles: 0,
    dry: 0,
  };

  constructor(
    rng: Rng,
    private readonly host: WeatherHost,
  ) {
    this.weather = new Weather(rng.fork('weather'));
    this.view = new WeatherView(rng.fork('weatherView'));
  }

  /** Debug (`?weather=rain|snow`) : une averse 3 s après le départ. */
  force(kind: Precipitation): void {
    this.weather.force(kind);
  }

  /** Debug (`?weather=clear`) : jamais de météo. */
  disable(): void {
    this.weather.disable();
  }

  /** Fin de session, retour au dépôt : l'éclaircie tout de suite. */
  stop(): void {
    this.weather.stop();
  }

  /** Qualité adaptative : moins de gouttes quand le décor s'allège. */
  setDensity(density: number): void {
    this.view.setDensity(density);
  }

  /** Pas logique (temps passé sur la voie). */
  fixedUpdate(dt: number): void {
    const { host, ctx } = this;
    const under = this.featureAt(host.train().frontS);
    ctx.daylightLeft = host.cycle.daylightLeft;
    ctx.sheltered = under === 'station' || under === 'tunnel';
    ctx.busy = host.busy();
    weatherShares(host.weights, ctx);
    stageWeather(this.weather.update(dt, ctx), host);
  }

  /** L'averse tombe : les piétons et les enfants ouvrent leur parapluie (addendum 0.3 §5). */
  get pouring(): boolean {
    return this.weather.phase === 'shower';
  }

  /** Ce qui tombe pendant l'averse, rien sinon (autocollants « pluie » et « neige »). */
  get precipitation(): Precipitation | null {
    return this.pouring ? this.weather.kind : null;
  }

  /** Image : ciel couvert, Soleil voilé, gouttes autour de la caméra (rien sous un tunnel). */
  render(dt: number): void {
    const { host, weather } = this;
    host.environment.cover = weather.cover;
    host.sky.veil = weather.cover;
    const train = host.train();
    const tunnel =
      this.featureAt(train.frontS) === 'tunnel' || this.featureAt(train.tailS) === 'tunnel';
    this.view.update(dt, weather.shown, weather.kind, tunnel, host.camera, host.origin);
  }

  /** La météo par-dessus l'ambiance des biomes : pluie, oiseaux qui baissent. */
  ambience(mix: AmbienceMix): AmbienceMix {
    const { weather } = this;
    return weatherAmbience(mix, weather.shown * PATTER[weather.kind], weather.cover);
  }

  /** Ce qu'on voit tomber de cette nature (0 à 1). */
  private shownOf(kind: Precipitation): number {
    return this.weather.kind === kind ? this.weather.shown : 0;
  }

  /**
   * Debug et e2e : phase (0 clair, 1 se couvre, 2 averse, 3 éclaircie), pluie, neige,
   * vermicelles.
   */
  stats(): Record<string, number> {
    const { weather } = this;
    return {
      weather: WEATHER_PHASES.indexOf(weather.phase),
      weatherCover: weather.cover,
      rain: this.shownOf('rain'),
      snow: this.shownOf('snow'),
      sprinkles: this.shownOf('sprinkles'),
      showers: weather.showers,
      precipitation: this.view.liveCount,
    };
  }

  dispose(): void {
    this.view.dispose();
  }

  private featureAt(s: number): TrackFeature | undefined {
    const { path } = this.host;
    return path.segments[path.indexAt(s)]?.feature;
  }
}
