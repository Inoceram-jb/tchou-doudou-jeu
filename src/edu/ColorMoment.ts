import type { Rng } from '../core/Rng';
import type { BaseColor } from '../models/palette';
import { foundItLine, whereIsLine } from '../voice/voiceLines';
import { ColorChallenge } from './challenges';
import {
  challengeColor,
  challengeHouseSpot,
  HOUSE_CLEARING,
  HOUSE_KIND,
  type HouseSpot,
} from './challengeTarget';
import type { EduOutputs, EduWorld } from './eduPorts';
import type { EduStage } from './EduStage';

/** Le défi se range quand le train a dépassé la maison de … m. */
const END_AFTER = 60;
/** La maison s'en va quand le train l'a dépassée de … m : loin derrière, hors de vue. */
const REMOVE_AFTER = 150;
/** À l'approche, la maison sautille toutes les … s. */
const PULSE_SECONDS = 1.6;
/** Les confettis partent au-dessus du toit (m au-dessus du pied de la maison). */
const CONFETTI_HEIGHT = 6;

/** Une maison posée par le défi, encore debout. */
interface PlacedHouse extends HouseSpot {
  readonly id: number;
  /** Son lot dans le décor (`DecorView`). */
  readonly key: string;
}

/**
 * Défi « Où est… ? » (GDD §10, retour de test sur B1) : une maison neuve se pose tout près de la
 * voie, devant, d'une couleur franche ; le décor qui la serre de trop près s'efface. La voix dit
 * « Où est la maison rouge ? ». Un coup de sifflet devant elle, ou la fête quand même au
 * passage. La logique est dans `ColorChallenge` et `challengeTarget`.
 */
export class ColorMoment {
  private color: {
    challenge: ColorChallenge;
    color: BaseColor;
    house: PlacedHouse;
    pulse: number;
  } | null = null;
  /** Maisons encore debout (le défi rangé, elles restent jusqu'à être hors de vue). */
  private readonly houses: PlacedHouse[] = [];
  private serial = 0;

  constructor(
    private readonly world: EduWorld,
    private readonly out: EduOutputs,
    private readonly stage: EduStage,
    private readonly rng: Rng,
  ) {}

  get active(): boolean {
    return this.color !== null;
  }

  /** Maison cherchée (debug et e2e) : son nom vocal, sa couleur, son instance du décor. */
  get target(): { id: number; name: 'house'; color: BaseColor } | null {
    const c = this.color;
    return c ? { id: c.house.id, name: 'house', color: c.color } : null;
  }

  /** Faux s'il n'y a pas de place pour la maison devant (le directeur passe à autre chose). */
  start(): boolean {
    const { path, decor } = this.world;
    const spot = challengeHouseSpot({
      path,
      front: this.world.train().frontS,
      rng: this.rng,
      ground: (x, z) => this.world.ground(x, z),
      buildable: (x, z, r) => this.world.buildable(x, z, r),
      agents: [...this.world.crowd.agents()].map((a) => a.agent.pose),
    });
    if (!spot) return false;
    const key = `edu:house:${this.serial++}`;
    const item = { ...spot, kind: HOUSE_KIND, scale: 1, tint: 0 };
    const id = decor.addBatch(key, [item], HOUSE_CLEARING)[0];
    if (id === undefined) {
      decor.removeBatch(key);
      return false;
    }
    const house: PlacedHouse = { ...spot, id, key };
    this.houses.push(house);
    const color = challengeColor(house, decor.instances(), this.rng);
    decor.repaint(id, color);
    // Elle surgit d'un « boing ».
    decor.poke(id, 'boing');
    const challenge = new ColorChallenge(spot.s, color);
    challenge.start();
    this.color = { challenge, color, house, pulse: PULSE_SECONDS };
    this.out.say(whereIsLine('house', color), 'direct');
    return true;
  }

  /** Coup de sifflet : le défi est-il gagné ? */
  whistle(): void {
    const c = this.color;
    if (!c) return;
    const e = c.challenge.whistle(this.world.train().frontS);
    if (!e) return;
    this.celebrate(c.house, true);
    this.out.sound('cheer');
    this.out.say(['bravoName', foundItLine('house', c.color)], 'direct');
  }

  update(dt: number, front: number): void {
    this.removeBehind(front);
    const c = this.color;
    if (!c) return;
    const e = c.challenge.update(front);
    if (c.challenge.pulsing) {
      c.pulse -= dt;
      if (c.pulse <= 0) {
        c.pulse = PULSE_SECONDS;
        this.world.decor.poke(c.house.id, 'boing');
      }
    }
    if (e) {
      // Pas sifflé : la fête quand même, au passage.
      this.celebrate(c.house, false);
      this.out.sound('ding');
      this.out.say(foundItLine('house', c.color), 'direct');
    }
    if (c.challenge.done && front > c.house.s + END_AFTER) this.color = null;
  }

  /**
   * Retire les maisons loin derrière, et celles que la voie n'atteint plus (coupée devant à la
   * fin de session) : le défi en cours s'arrête alors sans un mot.
   */
  private removeBehind(front: number): void {
    const end = this.world.path.endS;
    for (let i = this.houses.length - 1; i >= 0; i--) {
      const h = this.houses[i] as PlacedHouse;
      if (front <= h.s + REMOVE_AFTER && h.s <= end) continue;
      this.world.decor.removeBatch(h.key);
      this.houses.splice(i, 1);
      if (this.color?.house === h) this.color = null;
    }
  }

  /** La maison sautille sous une pluie de confettis. */
  private celebrate(h: PlacedHouse, big: boolean): void {
    this.world.decor.poke(h.id, 'boing');
    this.stage.confettiAt(h.x, h.y + CONFETTI_HEIGHT, h.z, big);
  }
}
