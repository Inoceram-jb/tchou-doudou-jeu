import { describe, expect, it } from 'vitest';
import { REMINDER_IDLE_MS, remindersVisible } from '../../../src/ui/reminder';

describe('Rappel des boutons (GDD §9)', () => {
  it('visible tant que l’enfant n’a encore rien fait', () => {
    expect(remindersVisible(5_000, null)).toBe(true);
  });

  it('s’estompe quand l’enfant joue', () => {
    expect(remindersVisible(10_000, 9_000)).toBe(false);
  });

  it('réapparaît après 20 s d’inactivité', () => {
    expect(REMINDER_IDLE_MS).toBe(20_000);
    expect(remindersVisible(30_000, 10_000)).toBe(true);
    expect(remindersVisible(29_999, 10_000)).toBe(false);
  });
});
