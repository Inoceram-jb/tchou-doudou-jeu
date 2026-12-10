import { Vector3 } from 'three';
import type { Rng } from '../core/Rng';
import { BASE_COLORS, type BaseColor } from '../models/palette';
import { newPose } from '../track/segments';
import { letterLine, letterNameLine, type LineKey } from '../voice/voiceLines';
import type { EduOutputs, EduWorld } from './eduPorts';
import type { EduStage } from './EduStage';
import type { LetterAlbum } from './LetterAlbum';
import { spotAhead } from './spotAhead';

/** Ballon-lettre : à … m devant le train, à … m au-dessus de la voie. */
const BALLOON_AHEAD = 140;
const BALLOON_MIN_AHEAD = 70;
const BALLOON_ALTITUDE = 4;

/**
 * Ballon-lettre (GDD §10) : il flotte au-dessus de la voie, le train l'éclate en passant
 * dessous ; la lettre vole jusqu'à l'album.
 */
export class BalloonMoment {
  private balloon: { s: number; letter: string } | null = null;
  private readonly pose = newPose();
  private readonly tmp = new Vector3();

  constructor(
    private readonly world: EduWorld,
    private readonly out: EduOutputs,
    private readonly stage: EduStage,
    private readonly rng: Rng,
    private readonly album: () => LetterAlbum,
  ) {}

  get active(): boolean {
    return this.balloon !== null;
  }

  /** Abscisse du ballon en cours, -1 sinon. */
  get s(): number {
    return this.balloon?.s ?? -1;
  }

  start(): boolean {
    const path = this.world.path;
    const s = spotAhead(path, this.world.train().frontS, BALLOON_AHEAD, BALLOON_MIN_AHEAD);
    if (s === null) return false;
    const album = this.album();
    const next = album.next();
    const letter =
      next?.letter ?? this.rng.pick(album.nameSlots.length > 0 ? album.nameSlots : ['A']);
    path.sample(s, this.pose);
    const color = BASE_COLORS[this.rng.int(0, BASE_COLORS.length - 1)] as BaseColor;
    this.stage.showBalloon(
      letter,
      color,
      this.pose.x,
      path.heightAt(s) + BALLOON_ALTITUDE,
      this.pose.z,
    );
    this.balloon = { s, letter };
    return true;
  }

  update(front: number): void {
    const b = this.balloon;
    if (!b || front < b.s - 1) return;
    this.balloon = null;
    const center = this.stage.popBalloon();
    this.out.sound('pop');
    const collected = this.album().collect(b.letter);
    let sx = 0.5;
    let sy = 0.3;
    if (center) {
      const p = this.tmp.set(center.x, center.y, center.z).project(this.world.camera);
      sx = Math.min(1, Math.max(0, (p.x + 1) / 2));
      sy = Math.min(1, Math.max(0, (1 - p.y) / 2));
    }
    this.out.letterCollected(b.letter, collected, sx, sy);
    const letter = letterLine(b.letter);
    const keys: LineKey[] = letter ? [letter] : [];
    if (collected?.album === 'name') {
      const named = letterNameLine(b.letter);
      if (named) keys.push(named);
      if (collected.completed) keys.push('albumComplete');
    } else if (collected?.completed) keys.push('alphabetComplete');
    if (keys.length > 0) this.out.say(keys, 'direct');
  }
}
