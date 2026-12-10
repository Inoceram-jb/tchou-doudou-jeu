import type { Rng } from '../core/Rng';

/**
 * Météo (addendum 0.3 §4), logique pure et seedée (sous-flux `weather`) : des averses rares et
 * courtes, le jour seulement, pluie ou neige selon le biome. Jamais d'orage ni de tonnerre.
 * Clair → le ciel se couvre → averse → éclaircie → clair. Durées en secondes passées sur la voie.
 */
export const WEATHER = {
  /**
   * Jamais d'averse dans les 2 premières minutes ; la première est tirée avant 6 min : le premier
   * jour ne dure que 340 s, tirée plus tard elle attendait presque toujours le lendemain matin.
   */
  firstAfter: 120,
  firstBefore: 360,
  /** Entre deux averses : 6 à 10 min. */
  interval: [360, 600],
  /** Une averse dure 60 à 90 s. */
  shower: [60, 90],
  clouding: 10,
  clearing: 10,
  /** Rien ne s'y prête (gare, tunnel, moment d'éveil…) : nouvel essai dans ce délai. */
  retry: 5,
  /**
   * Pas assez de jour : nouvel essai dans un délai tiré, pour que l'averse d'après la nuit ne
   * tombe pas toujours à la seconde où le jour se lève.
   */
  daylightRetry: [5, 60],
  /** Les gouttes arrivent et s'en vont en quelques secondes. */
  fallRamp: 4,
  /**
   * Le biome change pendant l'averse (de la pluie à la neige, aux vermicelles…) : ce qui tombe
   * s'efface en ce temps (s), puis l'autre vient en autant.
   */
  kindFade: 2,
  /** `?weather=rain|snow|sprinkles` : averse ce délai après le départ. */
  forcedDelay: 3,
} as const;

/** Jour qu'il faut devant soi pour qu'une averse et ses transitions finissent avant le crépuscule. */
export const SHOWER_DAYLIGHT = WEATHER.clouding + WEATHER.shower[1] + WEATHER.clearing;

export const WEATHER_PHASES = ['clear', 'clouding', 'shower', 'clearing'] as const;
export type WeatherPhase = (typeof WEATHER_PHASES)[number];
/** Ce qui tombe : la pluie, la neige, les vermicelles colorés des Bonbons (addendum 0.4). */
export type Precipitation = 'rain' | 'snow' | 'sprinkles';
/** Ce qui tombe dans un biome pendant une averse (`BiomeDefinition.precipitation`). */
export type BiomePrecipitation = Precipitation | 'none';
/** Au-delà de ce poids, ce qui domine sous la loco l'emporte (neige, vermicelles, pas d'averse). */
const DOMINANT = 0.5;
/** Les gouttes, les flocons ou les vermicelles commencent ; l'averse finit d'elle-même. */
export type WeatherEvent = `${Precipitation}Starts` | `${Precipitation}Clears`;

export interface WeatherContext {
  /** Secondes de jour avant le crépuscule (`DayNightCycle.daylightLeft`) ; 0 hors du jour. */
  readonly daylightLeft: number;
  /** Le train est en gare ou dans un tunnel. */
  readonly sheltered: boolean;
  /** Moment d'éveil, événement en scène, cinématique de surprise. */
  readonly busy: boolean;
  /** Part du mélange de biomes sous la loco où il neige (`precipitation: 'snow'`, 0 à 1). */
  readonly snow: number;
  /** Part du mélange où tombent des vermicelles (`precipitation: 'sprinkles'`, Bonbons). */
  readonly sprinkles: number;
  /** Part du mélange où il ne pleut jamais (`precipitation: 'none'`, le désert). */
  readonly dry: number;
}

/** Ce qui tombe là où passe le train : ce qui domine, la pluie sinon. */
function dominantKind(ctx: WeatherContext): Precipitation {
  if (ctx.snow > DOMINANT) return 'snow';
  return ctx.sprinkles > DOMINANT ? 'sprinkles' : 'rain';
}

/** Ce que la météo fait dire et apparaître dans le monde. */
export interface WeatherStage {
  /**
   * Réplique de priorité basse (« Oh, il pleut ! », « Il neige ! », « Des vermicelles ! »,
   * « Oh, un arc-en-ciel ! »).
   */
  say(key: `${Precipitation}Starts` | 'rainbowAfterRain'): void;
  /** Pose l'arc-en-ciel devant le train ; faux s'il y en a déjà un (celui du copilote). */
  rainbow(): boolean;
}

/** Après la pluie (addendum 0.3 §5), et après les vermicelles (0.4) : l'arc-en-ciel. */
const RAINBOW_AFTER: ReadonlySet<WeatherEvent> = new Set(['rainClears', 'sprinklesClears']);
const isStart = (e: WeatherEvent): e is `${Precipitation}Starts` => e.endsWith('Starts');

/**
 * Met en scène ce que `Weather.update` vient d'annoncer : la réplique des premières gouttes,
 * des premiers flocons ou des premiers vermicelles ; après la pluie et les vermicelles,
 * l'arc-en-ciel, jamais doublé, et sa réplique. Rien après la neige ni après une éclaircie
 * provoquée (elle n'annonce rien).
 */
export function stageWeather(event: WeatherEvent | null, stage: WeatherStage): void {
  if (event === null) return;
  if (isStart(event)) stage.say(event);
  else if (RAINBOW_AFTER.has(event) && stage.rainbow()) stage.say('rainbowAfterRain');
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Weather {
  /** Averses commencées depuis le début (debug, e2e). */
  showers = 0;
  private phaseValue: WeatherPhase = 'clear';
  /** Temps clair : secondes avant le prochain essai. */
  private timer: number;
  /** Secondes passées dans la phase en cours, et sa durée. */
  private elapsed = 0;
  private duration = 0;
  private coverValue = 0;
  private fallValue = 0;
  /** Couverture et gouttes au début de l'éclaircie (elle part de là, sans à-coup). */
  private coverFrom = 0;
  private fallFrom = 0;
  /** Ce qui tombe, et sa part visible (0 au moment où une nature cède la place à une autre). */
  private kindValue: Precipitation = 'rain';
  private presence = 1;
  private enabled = true;
  private forced: { kind: Precipitation; in: number } | null = null;
  /** Averse forcée : pluie ou neige quel que soit le biome, jusqu'au retour du ciel clair. */
  private override: Precipitation | null = null;

  constructor(private readonly rng: Rng) {
    this.timer = rng.range(WEATHER.firstAfter, WEATHER.firstBefore);
  }

  get phase(): WeatherPhase {
    return this.phaseValue;
  }

  /** Ciel couvert, de 0 (clair) à 1. */
  get cover(): number {
    return this.coverValue;
  }

  /** L'averse : ce qui tombe, de 0 (rien) à 1, quelle qu'en soit la nature. */
  get fall(): number {
    return this.fallValue;
  }

  /** Ce qui tombe en ce moment. */
  get kind(): Precipitation {
    return this.kindValue;
  }

  /** Ce qu'on voit tomber de `kind`, de 0 à 1 (rien pendant un changement de nature). */
  get shown(): number {
    return this.fallValue * this.presence;
  }

  /** Debug (`?weather=rain|snow|sprinkles`) : une averse dans `delay` secondes, quoi qu'il se passe. */
  force(kind: Precipitation, delay: number = WEATHER.forcedDelay): void {
    this.forced = { kind, in: delay };
  }

  /** Debug (`?weather=clear`) : jamais de météo. */
  disable(): void {
    this.enabled = false;
  }

  /** Fin de session, retour au dépôt : l'éclaircie tout de suite (et rien à annoncer). */
  stop(): void {
    if (this.phaseValue === 'clouding' || this.phaseValue === 'shower') this.clearUp();
  }

  /** Un pas de temps sur la voie ; renvoie ce qui vient d'arriver, s'il y a lieu. */
  update(dt: number, ctx: WeatherContext): WeatherEvent | null {
    this.followKind(dt, this.override ?? dominantKind(ctx));
    switch (this.phaseValue) {
      case 'clear':
        this.waitForShower(dt, ctx);
        return null;
      case 'clouding':
        return this.cloudOver(dt, ctx);
      case 'shower':
        return this.pour(dt, ctx);
      case 'clearing':
        this.brighten(dt);
        return null;
    }
  }

  /**
   * Ce qui tombe suit le biome : par temps clair, tout de suite ; pendant l'averse, l'ancienne
   * nature s'efface, puis la nouvelle vient (jamais deux à la fois : on change de particule
   * sans le voir).
   */
  private followKind(dt: number, wanted: Precipitation): void {
    if (this.phaseValue === 'clear') {
      this.kindValue = wanted;
      this.presence = 1;
      return;
    }
    const step = dt / WEATHER.kindFade;
    if (wanted === this.kindValue) {
      this.presence = Math.min(1, this.presence + step);
      return;
    }
    this.presence -= step;
    if (this.presence > 0) return;
    this.presence = 0;
    this.kindValue = wanted;
  }

  private waitForShower(dt: number, ctx: WeatherContext): void {
    if (this.forced) {
      this.forced.in -= dt;
      if (this.forced.in > 0) return;
      this.override = this.forced.kind;
      // Rien ne tombe encore : la nature forcée vaut tout de suite (pas de fondu depuis le biome).
      this.kindValue = this.forced.kind;
      this.presence = 1;
      this.forced = null;
      this.enter('clouding', WEATHER.clouding);
      return;
    }
    if (!this.enabled) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    if (ctx.daylightLeft < SHOWER_DAYLIGHT) this.timer = this.rng.range(...WEATHER.daylightRetry);
    else if (ctx.sheltered || ctx.busy || ctx.dry > DOMINANT) this.timer = WEATHER.retry;
    else this.enter('clouding', WEATHER.clouding);
  }

  /** La nuit tombe, ou le train entre dans un biome sans averse : éclaircie, sans annonce. */
  private mustClear(ctx: WeatherContext): boolean {
    return ctx.daylightLeft <= 0 || ctx.dry > DOMINANT;
  }

  private cloudOver(dt: number, ctx: WeatherContext): WeatherEvent | null {
    if (this.mustClear(ctx)) {
      this.clearUp();
      return null;
    }
    this.elapsed += dt;
    this.coverValue = smooth(clamp01(this.elapsed / this.duration));
    if (this.elapsed < this.duration) return null;
    this.enter('shower', this.rng.range(...WEATHER.shower));
    this.showers++;
    return `${this.kind}Starts`;
  }

  private pour(dt: number, ctx: WeatherContext): WeatherEvent | null {
    if (this.mustClear(ctx)) {
      this.clearUp();
      return null;
    }
    this.elapsed += dt;
    const left = this.duration - this.elapsed;
    this.coverValue = 1;
    this.fallValue = clamp01(Math.min(this.elapsed, left) / WEATHER.fallRamp);
    if (left > 0) return null;
    this.clearUp();
    return `${this.kind}Clears`;
  }

  private brighten(dt: number): void {
    this.elapsed += dt;
    this.coverValue = this.coverFrom * (1 - smooth(clamp01(this.elapsed / this.duration)));
    this.fallValue = this.fallFrom * (1 - clamp01(this.elapsed / WEATHER.fallRamp));
    if (this.elapsed < this.duration) return;
    this.enter('clear', 0);
    this.coverValue = 0;
    this.fallValue = 0;
    this.override = null;
    this.timer = this.rng.range(...WEATHER.interval);
  }

  private clearUp(): void {
    this.coverFrom = this.coverValue;
    this.fallFrom = this.fallValue;
    this.enter('clearing', WEATHER.clearing);
  }

  private enter(phase: WeatherPhase, duration: number): void {
    this.phaseValue = phase;
    this.elapsed = 0;
    this.duration = duration;
  }
}
