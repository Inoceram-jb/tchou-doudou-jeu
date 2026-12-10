import { newPose } from '../track/segments';
import { TRACK_TOP_Y } from '../track/trackMesh';
import type { TrackPath } from '../track/TrackPath';
import type { Train } from '../train/Train';
import type { TrainView } from '../train/TrainView';
import { StationOnce, type StationNews, type WagonStations } from '../wagons/toys';
import type { WagonEvents } from '../wagons/WagonEvents';
import { vehicleCenterS } from './wagonPose';
import type { WorldScenery } from './WorldScenery';

/** Ce que le wagon de jouets lit du monde, et ce qu'il y lâche. */
export interface WagonToysHost {
  readonly path: TrackPath;
  readonly scenery: Pick<WorldScenery, 'toyBalloons'>;
  train(): Train;
  /** La vue du train (les ballons posés sur les wagons), recréée à chaque recomposition. */
  trainView(): Pick<TrainView, 'popBalloons'>;
  /** Les gares : leurs nouvelles du dernier pas, la joie de leurs voyageurs. */
  stations(): WagonStations;
}

/**
 * Le wagon de jouets dans le monde (addendum 0.3 §9) : à l'arrêt en gare, ses ballons
 * s'envolent vers le quai et les voyageurs sautent de joie ; gare passée sans s'arrêter, un seul
 * ballon s'échappe. Une fois par gare. Ce sont les ballons du wagon qui partent, de leur place :
 * il ne les a plus, puis ils regonflent (19 novembre 2026).
 */
export class WagonToys {
  private readonly once = new StationOnce();
  /** La gare de la dernière scène : son quai (joie), son côté (dérive des ballons). */
  private platform: StationNews | null = null;
  private readonly at = newPose();

  constructor(private readonly host: WagonToysHost) {}

  /** Les nouvelles des gares : arrêt ou passage, la scène des jouets part une fois par gare. */
  watch(events: WagonEvents): void {
    for (const news of this.host.stations().news) {
      if (!events.ready('toys') || !this.once.first(news)) continue;
      this.platform = news;
      events.trigger(news.type === 'stop' ? 'toys' : 'toysPass', news.seg.index);
    }
  }

  /** Les voyageurs du quai sautent de joie. */
  cheer(): void {
    if (this.platform) this.host.stations().cheer(this.platform.seg);
  }

  /** Jusqu'à `count` ballons du wagon `vehicle` s'envolent de leur place, vers le quai. */
  release(vehicle: number, count: number): void {
    const { path, scenery } = this.host;
    const train = this.host.train();
    const s = vehicleCenterS(train, vehicle);
    if (s === null) return;
    const p = path.sample(s, this.at);
    const y = path.heightAt(s) + TRACK_TOP_Y;
    const c = Math.cos(p.heading);
    const sn = Math.sin(p.heading);
    const side = this.platform?.side ?? 1;
    const speed = train.speedController.speed;
    for (const slot of this.host.trainView().popBalloons(vehicle, count)) {
      // Avant (cos θ, −sin θ), gauche (−sin θ, −cos θ) ; le +Z du wagon est sa droite.
      const x = p.x + c * slot.x + sn * slot.z;
      const z = p.z - sn * slot.x + c * slot.z;
      scenery.toyBalloons.release(x, y + slot.y, z, p.heading, side, speed, slot.color);
    }
  }
}
