import type { Rng } from '../core/Rng';
import { newPose } from '../track/segments';
import { countLine, howManyLine, numberLine, type CountAnimal } from '../voice/voiceLines';
import { CountChallenge, countAnimalFor, type CountEvent } from './challenges';
import type { EduOutputs, EduWorld } from './eduPorts';
import type { EduStage } from './EduStage';
import { spotAhead } from './spotAhead';

/** Défi « Combien ? » : le groupe, devant et sur le côté. */
const COUNT_AHEAD = 85;
const COUNT_SIDE = 13;
const COUNT_SPACING = 3.2;

interface LiveCount {
  readonly challenge: CountChallenge;
  readonly animal: CountAnimal;
  readonly keys: string[];
  readonly spots: { x: number; y: number; z: number; heading: number }[];
  readonly endS: number;
  ended: boolean;
}

/**
 * Défi « Combien ? » (GDD §10) : 2 à 5 animaux apparaissent un par un au bord de la voie,
 * chacun avec son chiffre ; la logique est dans `CountChallenge` (pure).
 */
export class CountMoment {
  private count: LiveCount | null = null;
  private readonly pose = newPose();

  /** `moment` : numéro du moment d'éveil en cours (clés et graines des animaux). */
  constructor(
    private readonly world: EduWorld,
    private readonly out: EduOutputs,
    private readonly stage: EduStage,
    private readonly rng: Rng,
    private readonly moment: () => number,
  ) {}

  get active(): boolean {
    return this.count !== null;
  }

  start(): boolean {
    const animal = countAnimalFor(this.world.biome(), this.rng);
    if (!animal || this.world.night()) return false;
    const n = this.rng.int(2, 5);
    const span = (n - 1) * COUNT_SPACING;
    const path = this.world.path;
    const first = spotAhead(path, this.world.train().frontS, COUNT_AHEAD - span / 2, 50, span);
    if (first === null) return false;
    const s = first + span / 2;
    const side = this.rng.chance(0.5) ? 1 : -1;
    const spots: { x: number; y: number; z: number; heading: number }[] = [];
    for (let i = 0; i < n; i++) {
      const si = s + (i - (n - 1) / 2) * COUNT_SPACING;
      path.sample(si, this.pose);
      const h = this.pose.heading;
      const lateral = side * (COUNT_SIDE + (i % 2) * 1.2);
      const x = this.pose.x - Math.sin(h) * lateral;
      const z = this.pose.z - Math.cos(h) * lateral;
      // Tourné vers la voie (sa face vers le train).
      spots.push({
        x,
        y: this.world.ground(x, z),
        z,
        heading: h + (side > 0 ? -Math.PI / 2 : Math.PI / 2),
      });
    }
    this.count = {
      challenge: new CountChallenge(animal, n),
      animal,
      keys: [],
      spots,
      endS: s + n * COUNT_SPACING + 70,
      ended: false,
    };
    return true;
  }

  update(dt: number, front: number): void {
    const c = this.count;
    if (!c) return;
    if (!c.ended) for (const e of c.challenge.update(dt)) this.onCount(c, e);
    if (c.ended && front > c.endS) this.clear();
  }

  /** Les animaux s'en vont, les chiffres s'effacent. */
  clear(): void {
    if (!this.count) return;
    for (const key of this.count.keys) this.world.crowd.remove(key);
    this.stage.clearNumbers();
    this.count = null;
  }

  private onCount(c: LiveCount, e: CountEvent): void {
    switch (e.type) {
      case 'ask':
        this.out.say(howManyLine(), 'direct');
        break;
      case 'appear': {
        const spot = c.spots[e.n - 1];
        if (!spot) break;
        const moment = this.moment();
        const key = `count:${moment}:${e.n}`;
        this.world.crowd.add(key, [
          {
            kind: c.animal,
            x: spot.x,
            z: spot.z,
            seed: 4000 + moment * 10 + e.n,
            heading: spot.heading,
          },
        ]);
        c.keys.push(key);
        this.stage.addNumber(e.n, spot.x, spot.y + 3.2, spot.z);
        this.out.sound('ding');
        const line = numberLine(e.n);
        if (line) this.out.say(line, 'direct');
        break;
      }
      case 'result': {
        const line = countLine(c.animal, e.n);
        this.out.sound('cheer');
        if (line) this.out.say(line, 'direct');
        break;
      }
      case 'end':
        c.ended = true;
        this.stage.clearNumbers();
        break;
    }
  }
}
