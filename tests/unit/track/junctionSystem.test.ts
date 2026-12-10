import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Side } from '../../../src/track/Junction';
import { JunctionSystem, type JunctionNotice } from '../../../src/track/JunctionSystem';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { TrackStreamer } from '../../../src/track/TrackStreamer';

function setup(seed = 8) {
  const path = new TrackPath();
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(createRng(seed).fork('track')),
    junctions: { rng: createRng(seed).fork('junctions') },
  });
  const notices: JunctionNotice[] = [];
  const system = new JunctionSystem(streamer, (n) => notices.push(n));
  return { path, streamer, system, notices };
}

/** Avance le train à 8 m/s ; `onApproach` est appelé une fois par aiguillage en approche. */
function drive(
  ctx: ReturnType<typeof setup>,
  seconds: number,
  onApproach: (id: number) => Side | null = () => null,
): void {
  let front = 30;
  const asked = new Set<number>();
  for (let t = 0; t < seconds; t += 1 / 60) {
    front = Math.min(front + 8 / 60, ctx.path.endS);
    ctx.streamer.update(front, front - 20);
    ctx.system.update(front, 8);
    const last = ctx.notices.at(-1);
    if (last?.type === 'approach' && !asked.has(last.id)) {
      asked.add(last.id);
      const side = onApproach(last.id);
      if (side) ctx.system.select(side);
    }
  }
}

describe('JunctionSystem — les aiguillages dans le jeu', () => {
  it('le train franchit les aiguillages sans jamais s’arrêter au bout de la voie', () => {
    const ctx = setup();
    drive(ctx, 200);
    const passes = ctx.notices.filter((n) => n.type === 'pass');
    expect(passes.length).toBeGreaterThanOrEqual(2);
  });

  it('chaque aiguillage suit le cycle approche → verrou → passage', () => {
    const ctx = setup();
    drive(ctx, 120);
    const first = ctx.notices.filter((n) => n.id === 0).map((n) => n.type);
    expect(first).toEqual(['approach', 'lock', 'pass']);
  });

  it('le choix de l’enfant est appliqué à la voie', () => {
    const ctx = setup(12);
    drive(ctx, 90, () => 'right');
    const lock = ctx.notices.find((n) => n.type === 'lock' && n.id === 0);
    expect(lock).toMatchObject({ side: 'right', announce: false });
    expect(ctx.notices.find((n) => n.type === 'select')).toMatchObject({ side: 'right' });
  });

  it('la dernière direction choisie devient la direction par défaut du suivant', () => {
    const ctx = setup(12);
    drive(ctx, 200, (id) => (id === 0 ? 'right' : null));
    const second = ctx.notices.find((n) => n.type === 'approach' && n.id === 1);
    expect(second).toMatchObject({ side: 'right' });
  });

  it('au tout premier aiguillage, la gauche est choisie par défaut et annoncée', () => {
    const ctx = setup(3);
    drive(ctx, 90);
    expect(ctx.notices.find((n) => n.type === 'lock')).toMatchObject({
      side: 'left',
      announce: true,
    });
  });

  it('fin de session en pleine approche : l’aiguillage disparaît, la bulle se ferme', () => {
    const ctx = setup();
    let front = 30;
    while (ctx.notices.at(-1)?.type !== 'approach') {
      front += 8 / 60;
      ctx.streamer.update(front, front - 20);
      ctx.system.update(front, 8);
    }
    const id = ctx.notices.at(-1)!.id;
    ctx.streamer.terminate(front + 62, 20, createRng(1));
    ctx.system.cancel();
    expect(ctx.notices.at(-1)).toEqual({ type: 'leave', id });
    expect(ctx.system.active).toBeNull();
    // Le train roule jusqu'au bout de la voie sans plus rien annoncer.
    const count = ctx.notices.length;
    for (let t = 0; t < 30; t += 1 / 60) {
      front = Math.min(front + 8 / 60, ctx.path.endS);
      ctx.streamer.update(front, front - 20);
      ctx.system.update(front, 8);
    }
    expect(front).toBe(ctx.path.endS);
    expect(ctx.notices.length).toBe(count);
  });
});
