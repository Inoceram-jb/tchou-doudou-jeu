import type { FireworkSpot } from '../sky/cityFireworks';
import { newPose } from '../track/segments';
import type { EduOutputs, EduWorld } from './eduPorts';
import type { EduStage } from './EduStage';

/** Fête du copilote (GDD §11) : un bouquet ou une gerbe de confettis, devant le train. */
interface Burst {
  in: number;
  readonly ahead: number;
  readonly side: number;
  readonly height: number;
  readonly firework: boolean;
}
/** La nuit : trois bouquets, assez bas pour rester dans l'image de la poursuite. */
const NIGHT_PARTY: readonly Omit<Burst, 'in'>[] = [0, 1, 2].map((k) => ({
  ahead: 45 + k * 14,
  side: (k - 1) * 12,
  height: 9 + k * 1.5,
  firework: true,
}));
/** Le jour : trois gerbes de confettis juste devant la loco. */
const DAY_PARTY: readonly Omit<Burst, 'in'>[] = [
  { ahead: 14, side: -5, height: 5, firework: false },
  { ahead: 20, side: 5, height: 6, firework: false },
  { ahead: 27, side: 0, height: 8, firework: false },
];

/** Bouquets et gerbes échelonnés devant le train : fête du copilote, feux de la ville. */
export class EduParty {
  private readonly bursts: Burst[] = [];
  private readonly pose = newPose();

  constructor(
    private readonly world: EduWorld,
    private readonly out: EduOutputs,
    private readonly stage: EduStage,
  ) {}

  /** Feux d'artifice de la ville (surprise) : bouquets loin devant, échelonnés. */
  fireworks(spots: readonly FireworkSpot[]): void {
    spots.forEach((s, k) =>
      this.bursts.push({ ...s, firework: true, in: k * 0.55 + (k % 2) * 0.15 }),
    );
    this.out.sound('firework');
  }

  /** Fête du copilote : feux d'artifice la nuit, confettis le jour, devant le train. */
  party(night: boolean): void {
    const list = night ? NIGHT_PARTY : DAY_PARTY;
    list.forEach((b, k) => this.bursts.push({ ...b, in: k * (night ? 0.45 : 0.25) }));
    this.out.sound(night ? 'firework' : 'cheer');
  }

  /** Gerbes en attente (échelonnées). Devant le sens de marche du train. */
  update(dt: number): void {
    if (this.bursts.length === 0) return;
    const train = this.world.train();
    const path = this.world.path;
    const back = train.speedController.speed < -0.1;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i] as Burst;
      b.in -= dt;
      if (b.in > 0) continue;
      this.bursts.splice(i, 1);
      const s = back ? train.tailS - b.ahead : train.frontS + b.ahead;
      const at = Math.min(path.endS, Math.max(path.startS, s));
      path.sample(at, this.pose);
      const h = this.pose.heading;
      const x = this.world.origin.toRenderX(this.pose.x - Math.sin(h) * b.side);
      const z = this.world.origin.toRenderZ(this.pose.z - Math.cos(h) * b.side);
      const y = path.heightAt(at) + b.height;
      if (b.firework) this.stage.confetti.firework(x, y, z, 110, 7);
      else this.stage.confetti.burst(x, y, z, 150, 7);
    }
  }
}
