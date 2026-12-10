import { describe, expect, it } from 'vitest';
import { AnimalChorus, CALL_COOLDOWN, MAX_CALLS } from '../../../src/audio/AnimalChorus';
import type { AgentKind } from '../../../src/life/agentKinds';

/** Train en (0, 0) cap +X : sa droite est +Z. */
const listener = { x: 0, z: 0, heading: 0 };
const r = (kind: AgentKind, x: number, z: number) => ({ kind, x, z });

describe('Cris d’animaux après le sifflet (GDD §6.2) : un chœur, pas une cacophonie', () => {
  it('un cri par espèce, au plus quelques-uns, échelonnés après le sifflet', () => {
    const chorus = new AnimalChorus();
    const calls = chorus.react(
      [
        r('cow', 10, 5),
        r('cow', 12, 6),
        r('cow', 30, 4),
        r('sheep', 8, -6),
        r('sheep', 9, -7),
        r('bird', 12, 10),
        r('dog', 20, 3),
        r('goat', 25, 0),
      ],
      listener,
      0,
    );
    expect(calls.length).toBe(MAX_CALLS);
    expect(new Set(calls.map((c) => c.sound)).size).toBe(calls.length);
    for (let i = 1; i < calls.length; i++) {
      expect(calls[i]!.delay).toBeGreaterThan(calls[i - 1]!.delay);
    }
    expect(calls[0]!.delay).toBeGreaterThan(0.2);
    // Les plus proches d'abord.
    expect(calls.map((c) => c.sound)).toEqual(['baa', 'moo', 'tweet']);
  });

  it('les espèces silencieuses ne crient pas', () => {
    const chorus = new AnimalChorus();
    expect(chorus.react([r('rabbit', 5, 5), r('deer', 6, 6)], listener, 0)).toEqual([]);
  });

  it('plus fort de près, à droite ou à gauche selon le côté', () => {
    const near = new AnimalChorus().react([r('cow', 4, 8)], listener, 0)[0]!;
    const far = new AnimalChorus().react([r('cow', 30, 25)], listener, 0)[0]!;
    expect(near.gain).toBeGreaterThan(far.gain);
    expect(far.gain).toBeGreaterThan(0);
    expect(near.pan).toBeGreaterThan(0);
    const left = new AnimalChorus().react([r('cow', 4, -8)], listener, 0)[0]!;
    expect(left.pan).toBeLessThan(0);
    expect(Math.abs(left.pan)).toBeLessThanOrEqual(0.8);
  });

  it('sifflets répétés : chaque cri attend son tour (rate limit)', () => {
    const chorus = new AnimalChorus();
    const cows = [r('cow', 10, 5)];
    expect(chorus.react(cows, listener, 0)).toHaveLength(1);
    expect(chorus.react(cows, listener, 0.8)).toHaveLength(0);
    expect(chorus.react(cows, listener, CALL_COOLDOWN + 0.01)).toHaveLength(1);
  });

  it('un cri isolé (vache sur la voie) suit la même règle', () => {
    const chorus = new AnimalChorus();
    expect(chorus.call('moo', 0)).not.toBeNull();
    expect(chorus.call('moo', 0.5)).toBeNull();
    expect(chorus.call('baa', 0.5)).not.toBeNull();
  });

  it('les wagons bétail répondent à la suite : jamais refusés, mais ils comptent pour les autres', () => {
    const chorus = new AnimalChorus();
    expect(chorus.call('moo', 0)).not.toBeNull();
    expect(chorus.answer('moo', 0.55).sound).toBe('moo');
    expect(chorus.answer('moo', 1.1)).toMatchObject({ delay: 0, gain: 1, pan: 0 });
    expect(chorus.call('moo', 1.1 + CALL_COOLDOWN - 0.1)).toBeNull();
  });
});
