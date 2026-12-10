import { newPose, type Segment } from '../track/segments';
import { numberLine } from '../voice/voiceLines';
import type { EduOutputs, EduWorld } from './eduPorts';
import type { EduStage } from './EduStage';
import { Milestones, type Milestone } from './Milestones';

/** Borne : à gauche de la voie. */
const MILESTONE_SIDE = 2.9;

/**
 * Bornes 1 → 10 (GDD §10) le long de la voie : la logique est dans `Milestones` (pure) ;
 * ici, leur image, le rebond du panneau et la voix au passage, le feu d'artifice au 10.
 */
export class MilestoneMarkers {
  private readonly milestones: Milestones;
  private readonly keys = new Map<Milestone, number>();
  private count = 0;
  private readonly pose = newPose();

  constructor(
    private readonly world: EduWorld,
    private readonly out: EduOutputs,
    private readonly stage: EduStage,
    startS: number,
  ) {
    this.milestones = new Milestones(startS + 60);
  }

  /** Segment ajouté au chemin suivi, à l'abscisse `start`. */
  addSegment(seg: Segment, start: number): void {
    for (const m of this.milestones.addSegment(seg, start)) this.add(m);
  }

  /** Bornes derrière `startS` (début du chemin conservé) : retirées. */
  prune(startS: number): void {
    this.drop(this.milestones.prune(startS));
  }

  /** Voie coupée en `s` (fin de session) : plus de borne au-delà, ni sur les `clear` m suivants. */
  cut(s: number, clear: number): void {
    this.drop(this.milestones.cutAfter(s));
    this.milestones.block(s, s + clear);
  }

  private drop(removed: readonly Milestone[]): void {
    for (const m of removed) {
      const key = this.keys.get(m);
      if (key !== undefined) this.stage.removeMilestone(key);
      this.keys.delete(m);
    }
  }

  /** Pas de borne sur [a, b] (autour d'un aiguillage). */
  block(a: number, b: number): void {
    this.milestones.block(a, b);
  }

  /** Bornes passées par l'avant du train : annoncées. */
  pass(front: number): void {
    for (const m of this.milestones.passed(front)) this.announce(m);
  }

  private add(m: Milestone): void {
    const path = this.world.path;
    path.sample(m.s, this.pose);
    const h = this.pose.heading;
    const x = this.pose.x - Math.sin(h) * MILESTONE_SIDE;
    const z = this.pose.z - Math.cos(h) * MILESTONE_SIDE;
    const key = this.count++;
    this.keys.set(m, key);
    this.stage.addMilestone(key, m.n, x, this.world.ground(x, z), z, h);
  }

  private announce(m: Milestone): void {
    const key = this.keys.get(m);
    // Le panneau rebondit à chaque annonce, même si la voix, occupée, saute le chiffre.
    if (key !== undefined) this.stage.bounceMilestone(key);
    if (m.n === 10) {
      this.out.say('milestone10');
      this.out.sound('firework');
      if (key !== undefined) {
        const path = this.world.path;
        path.sample(m.s + 25, this.pose);
        const y = path.heightAt(m.s + 25);
        this.stage.fireworks(
          this.world.origin.toRenderX(this.pose.x),
          y,
          this.world.origin.toRenderZ(this.pose.z),
        );
      }
      return;
    }
    const line = numberLine(m.n);
    if (line) this.out.say(line, 'low');
  }
}
