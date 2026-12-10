import { ambienceMix, newAmbienceMix, type AmbienceMix } from '../audio/ambience';
import type { TrackPath } from '../track/TrackPath';
import { biomeWeightsAt, dominantBiome, newBiomeWeights } from './biomeBlend';
import type { BiomeId } from './biomeIds';

/** Les biomes le long de la voie et sous la loco (fondu entre deux segments). */
export class BiomeTracker {
  /** Biomes mêlés sous la loco. */
  readonly weights = newBiomeWeights();
  private readonly ambienceLevels = newAmbienceMix();

  constructor(private readonly path: TrackPath) {}

  /** Biome du segment à l'abscisse `s` du chemin. */
  at(s: number): BiomeId {
    const i = this.path.indexAt(s);
    return this.path.segments[i]?.biome ?? 'countryside';
  }

  /** La loco est à l'abscisse `s` : poids des biomes sous elle. */
  update(s: number): void {
    const i = this.path.indexAt(s);
    const seg = this.path.segments[i];
    if (seg) biomeWeightsAt(seg, s - this.path.startOf(i), this.weights);
  }

  /** Biome dominant sous la loco (musique, debug). */
  get dominant(): BiomeId {
    return dominantBiome(this.weights);
  }

  /** Ambiance sonore sous la loco : biomes mêlés, jour ou nuit (GDD §17.2). */
  ambience(nightness: number): AmbienceMix {
    return ambienceMix(this.weights, nightness, this.ambienceLevels);
  }
}
