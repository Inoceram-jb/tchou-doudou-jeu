import type { Rng } from '../core/Rng';
import type { DayNightCycle } from '../sky/DayNightCycle';
import { newPose } from '../track/segments';
import { TRACK_TOP_Y } from '../track/trackMesh';
import type { TrackPath } from '../track/TrackPath';
import type { Train } from '../train/Train';
import {
  canWater,
  featureBetween,
  flowerSpot,
  newFlowerSpot,
  SPRAY_FLIGHT,
  SprayRun,
} from '../wagons/tank';
import type { BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';
import { vehicleCenterS } from './wagonPose';
import type { WorldScenery } from './WorldScenery';

/** Ce que la citerne lit du monde, et ce qu'elle y fait pousser. */
export interface WagonTankHost {
  readonly path: TrackPath;
  readonly scenery: Pick<WorldScenery, 'flowers' | 'lollipops' | 'spray' | 'flowerGround'>;
  readonly cycle: Pick<DayNightCycle, 'phase'>;
  train(): Train;
  /** Biome sous l'avant du train. */
  biome(): BiomeId;
  /** Il pleut ou il neige. */
  pouring(): boolean;
  /** Le « pschhh » d'un jet (18 novembre 2026). */
  spray(seconds: number): void;
}

/** Les buses, sur les flancs de la citerne : hauteur au-dessus du rail, écart à l'axe (m). */
const NOZZLE = { y: 1.5, side: 0.72 } as const;
/** Vitesse des gouttes vers l'extérieur et vers le haut, et leur dispersion (m/s). */
const DROP = { out: 3.2, up: 1.2, spread: 0.4 } as const;
/** Elles disparaissent un peu sous le rail (m). */
const DROP_FLOOR = 0.2;
/** Un jet ne commence pas devant une pièce spéciale : son trajet, plus cette marge (m). */
const LOOK_MARGIN = 6;
/** La demi-longueur d'un wagon (m) : la citerne entière doit être hors pièce spéciale. */
const HALF_WAGON = 2.5;
const SIDES = [1, -1] as const;

interface Jet {
  readonly vehicle: number;
  readonly run: SprayRun;
  lastS: number;
}

/**
 * Les jets de la citerne dans le monde (addendum 0.3 §9) : une goutte de chaque flanc à chaque
 * pas, et une rangée de fleurs là où elles tombent, tous les quelques mètres. Un jet s'arrête
 * dès que la citerne ne peut plus arroser (pièce spéciale, ville, pluie, crépuscule, arrêt).
 * Les règles sont dans `wagons/tank` ; tirages des fleurs et des gouttes dans leurs sous-flux.
 */
export class WagonTank {
  private readonly jets: Jet[] = [];
  private readonly at = newPose();
  private readonly spot = newFlowerSpot();

  constructor(
    private readonly host: WagonTankHost,
    private readonly flowerRng: Rng,
    private readonly dropRng: Rng,
  ) {}

  /** La citerne `vehicle` peut-elle commencer un jet de `seconds` ? */
  canStart(vehicle: number, seconds: number): boolean {
    const train = this.host.train();
    const s = vehicleCenterS(train, vehicle);
    if (s === null) return false;
    const speed = train.speedController.speed;
    return this.fine(s, speed, speed * seconds + Math.sign(speed) * LOOK_MARGIN);
  }

  /** Un jet commence : son « pschhh », puis gouttes et fleurs à chaque pas. */
  start(vehicle: number, seconds: number): void {
    const s = vehicleCenterS(this.host.train(), vehicle);
    if (s === null) return;
    this.jets.push({ vehicle, run: new SprayRun(seconds), lastS: s });
    this.host.spray(seconds);
  }

  /** Train recomposé, calme : les jets en cours s'arrêtent (les fleurs restent). */
  stop(): void {
    this.jets.length = 0;
  }

  fixedUpdate(dt: number): void {
    if (this.jets.length === 0) return;
    const train = this.host.train();
    const speed = train.speedController.speed;
    let kept = 0;
    for (const jet of this.jets) {
      const s = vehicleCenterS(train, jet.vehicle);
      if (s === null || !this.fine(s, speed, speed * SPRAY_FLIGHT)) continue;
      const rows = jet.run.step(dt, s - jet.lastS);
      jet.lastS = s;
      this.emit(s, speed);
      for (let r = 0; r < rows; r++) this.plant(s + speed * SPRAY_FLIGHT);
      if (!jet.run.done) this.jets[kept++] = jet;
    }
    this.jets.length = kept;
  }

  /** `canWater` pour la citerne en `s`, qui va encore parcourir `ahead` (m, signé). */
  private fine(s: number, speed: number, ahead: number): boolean {
    const { path, cycle } = this.host;
    const from = s - HALF_WAGON + Math.min(0, ahead);
    const to = s + HALF_WAGON + Math.max(0, ahead);
    return canWater({
      feature: featureBetween(path, from, to),
      biome: this.host.biome(),
      pouring: this.host.pouring(),
      day: cycle.phase === 'day',
      speed,
    });
  }

  /** Une goutte de chaque flanc, lancée vers l'extérieur avec la vitesse du train. */
  private emit(s: number, speed: number): void {
    const { path } = this.host;
    const p = path.sample(s, this.at);
    const y = path.heightAt(s) + TRACK_TOP_Y;
    const c = Math.cos(p.heading);
    const sn = Math.sin(p.heading);
    const r = this.dropRng;
    for (const side of SIDES) {
      // Gauche (−sin θ, −cos θ), du côté du flanc.
      const lx = -sn * side;
      const lz = -c * side;
      const out = DROP.out + r.range(-DROP.spread, DROP.spread);
      const forward = speed + r.range(-DROP.spread, DROP.spread);
      this.host.scenery.spray.emit(
        p.x + lx * NOZZLE.side,
        y + NOZZLE.y,
        p.z + lz * NOZZLE.side,
        c * forward + lx * out,
        DROP.up + r.range(-DROP.spread, DROP.spread),
        -sn * forward + lz * out,
        y - DROP_FLOOR,
      );
    }
  }

  /**
   * Une rangée en `s` : une fleur de chaque côté, là où les gouttes tombent (en Bonbons, une
   * petite sucette).
   */
  private plant(s: number): void {
    const { scenery } = this.host;
    const view =
      BIOME_DEFS[this.host.biome()].sprouts === 'lollipops' ? scenery.lollipops : scenery.flowers;
    const at = this.host.path.sample(s, this.at);
    for (const side of SIDES) {
      const spot = flowerSpot(at, side, this.flowerRng, this.spot);
      const y = scenery.flowerGround(spot.x, spot.z);
      if (y !== null) view.plant(spot.x, y, spot.z, spot.color, spot.turn, SPRAY_FLIGHT);
    }
  }
}
