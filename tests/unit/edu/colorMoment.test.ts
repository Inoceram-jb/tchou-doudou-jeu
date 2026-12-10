import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { createRng } from '../../../src/core/Rng';
import { HOUSE_KIND } from '../../../src/edu/challengeTarget';
import { ColorMoment } from '../../../src/edu/ColorMoment';
import type { EduOutputs, EduWorld } from '../../../src/edu/eduPorts';
import type { EduStage } from '../../../src/edu/EduStage';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import type { Train } from '../../../src/train/Train';
import { DecorView } from '../../../src/world/DecorView';

/** Voie droite à plat, décor réel (sans WebGL), le reste en doublures. */
function setup() {
  const gen = new TrackGenerator(createRng(1));
  const path = new TrackPath();
  for (let i = 0; i < 40; i++) {
    path.append(gen.next({ force: { piece: 'STRAIGHT_16', kind: 'line', length: 16 } }));
  }
  const decor = new DecorView(new MeshStandardMaterial(), new FloatingOrigin());
  const train = { frontS: 10 };
  const said: string[] = [];
  const world = {
    decor,
    path,
    crowd: new AgentCrowd(() => 0),
    train: () => train as unknown as Train,
    ground: () => 0,
    buildable: () => true,
  } as unknown as EduWorld;
  const out = {
    say: (key: string | readonly string[]) => said.push(...(Array.isArray(key) ? key : [key])),
    sound: () => {},
  } as unknown as EduOutputs;
  const stage = { confettiAt: () => {} } as unknown as EduStage;
  const moment = new ColorMoment(world, out, stage, createRng(5));
  const houses = () => [...decor.instances()].filter((d) => d.kind === HOUSE_KIND);
  const drive = (to: number) => {
    while (train.frontS < to) {
      train.frontS += 2;
      moment.update(1 / 60, train.frontS);
    }
  };
  return { path, decor, train, said, moment, houses, drive };
}

describe('Défi « Où est… ? » : la maison neuve, de son apparition à son départ', () => {
  it('pose une maison repeinte, la nomme, fait la fête au passage, puis la retire loin derrière', () => {
    const t = setup();
    expect(t.houses()).toEqual([]);
    expect(t.moment.start()).toBe(true);
    const target = t.moment.target!;
    expect(target.name).toBe('house');
    // Une maison neuve dans le décor, repeinte de la couleur demandée par la voix.
    const [house] = t.houses();
    expect(house?.id).toBe(target.id);
    expect(t.decor.repaintedColor(target.id)).toBe(target.color);
    expect(t.said).toContain(`whereIs_house_${voiceColor(target.color)}`);
    // Passé devant sans siffler : la fête quand même.
    const s = house!.x;
    t.drive(s + 20);
    expect(t.said).toContain(`foundIt_house_${voiceColor(target.color)}`);
    // Le défi se range, mais la maison reste là tant qu'on peut encore la voir.
    t.drive(s + 70);
    expect(t.moment.active).toBe(false);
    expect(t.houses()).toHaveLength(1);
    t.drive(s + 160);
    expect(t.houses()).toEqual([]);
  });

  it('la voie coupée avant la maison (fin de session) : la maison s’en va', () => {
    const t = setup();
    expect(t.moment.start()).toBe(true);
    t.path.truncate(8);
    t.moment.update(1 / 60, t.train.frontS);
    expect(t.houses()).toEqual([]);
    expect(t.moment.active).toBe(false);
  });
});

function voiceColor(color: string): string {
  return {
    tomato: 'red',
    sky: 'blue',
    sun: 'yellow',
    apple: 'green',
    orange: 'orange',
    violet: 'purple',
  }[color] as string;
}
