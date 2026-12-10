import { describe, expect, it } from 'vitest';
import { CopilotMagic, type CopilotMagicSource } from '../../../src/copilot/CopilotMagic';
import { DayNightCycle, type TimeMode } from '../../../src/sky/DayNightCycle';

function magicAt(mode: TimeMode): CopilotMagic {
  const cycle = new DayNightCycle();
  cycle.mode = mode;
  const unused = (): never => {
    throw new Error('inutile ici');
  };
  const src = { cycle, path: unused, train: unused, edu: unused, events: unused };
  return new CopilotMagic(src as unknown as CopilotMagicSource);
}

describe('Copilote Y : avancer l’heure', () => {
  it('possible quand l’heure tourne, grisé quand elle est figée (jour ou nuit)', () => {
    expect(magicAt('cycle').can('COPILOT_TIME')).toBe(true);
    expect(magicAt('day').can('COPILOT_TIME')).toBe(false);
    expect(magicAt('night').can('COPILOT_TIME')).toBe(false);
  });
});
