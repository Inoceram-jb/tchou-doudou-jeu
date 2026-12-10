import { Group, MeshStandardMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { ConvoyEvent } from '../../../src/life/events/ConvoyEvent';
import { StageKit } from '../../../src/life/events/StageKit';
import { TrackPath } from '../../../src/track/TrackPath';
import { newVehiclePose } from '../../../src/train/Consist';
import { crossingTrack } from '../world/crossingTrack';

describe('Cortège au passage à niveau (GDD §6.3)', () => {
  it('dit quel passage il occupe (les voitures qui attendent s’effacent), puis le libère', () => {
    const { seg, road } = crossingTrack(0, 12);
    const kit = new StageKit(
      new Group(),
      new MeshStandardMaterial(),
      {
        origin: new FloatingOrigin(),
        path: new TrackPath(),
        camera: new PerspectiveCamera(),
        loco: () => newVehiclePose(),
        ground: () => 0,
        isWater: () => false,
        crowd: new AgentCrowd(() => 0),
        crossingAhead: () => ({ startS: seg.startS, length: seg.length, road }),
        seaBridgeAhead: () => null,
        featureAt: () => false,
        biome: () => 'city',
      },
      { say: () => undefined, animal: () => undefined, seen: () => undefined, bells: () => undefined },
    );
    const convoy = new ConvoyEvent(kit);
    expect(convoy.crossing).toBeNull();
    expect(convoy.start()).toBe(true);
    expect(convoy.crossing).toBe(12);
    // Le train est passé : les voitures traversent, puis s'en vont.
    for (let t = 0; t < 30; t += 0.1) convoy.update(0.1, seg.startS + 40);
    expect(convoy.active).toBe(false);
    expect(convoy.crossing).toBeNull();
    convoy.dispose();
  });
});
