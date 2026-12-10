import type { Rng } from '../core/Rng';
import { CityFireworks, type FireworkSpot } from '../sky/cityFireworks';
import type { BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';

/** Ce que les surprises changent dans le monde, et ce qu'elles y lisent. */
export interface WorldSurprisesHost {
  /** Nuit noire. */
  night(): boolean;
  /** Biome dominant sous la loco. */
  biome(): BiomeId;
  /** Le spectacle commence : ses bouquets (fête de l'éveil). */
  fireworks(spots: readonly FireworkSpot[]): void;
  /** Voie arc-en-ciel posée, branches comprises. */
  rainbowTrack(on: boolean): void;
  /** Biomes rares proposables aux prochains aiguillages. */
  rareBiomes(ids: readonly BiomeId[]): void;
}

/**
 * Surprises dans le monde (GDD §12), redonnées chaque seconde par `Surprises.apply` : feux
 * d'artifice la nuit là où le biome en tire, voie arc-en-ciel, biomes rares débloqués
 * (addendum 0.4 §4).
 */
export class WorldSurprises {
  private cityFireworksOn = false;
  private readonly show: CityFireworks;
  private readonly spots: FireworkSpot[] = [];

  constructor(
    rng: Rng,
    private readonly host: WorldSurprisesHost,
  ) {
    this.show = new CityFireworks(rng);
  }

  /** Surprise « première nuit » : feux d'artifice spontanés la nuit (en ville). */
  setCityFireworks(on: boolean): void {
    this.cityFireworksOn = on;
  }

  /** Surprise : voie arc-en-ciel (option du menu parent). */
  setRainbowTrack(on: boolean): void {
    this.host.rainbowTrack(on);
  }

  /** Biomes rares proposables (les débloqués) ; un biome nouveau l'est à coup sûr. */
  setRareBiomes(ids: readonly BiomeId[]): void {
    this.host.rareBiomes(ids);
  }

  fixedUpdate(dt: number): void {
    const { host } = this;
    const on = this.cityFireworksOn && host.night() && BIOME_DEFS[host.biome()].fireworks;
    if (this.show.update(dt, on, this.spots)) host.fireworks(this.spots);
  }

  stats(): { cityFireworks: number } {
    return { cityFireworks: this.cityFireworksOn ? 1 : 0 };
  }
}
