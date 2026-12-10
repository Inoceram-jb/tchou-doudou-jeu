import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  AdditionGate,
  DigitWheel,
  GATE_WAIT_MS,
  gatePadCommand,
  TERM_MAX,
  TERM_MIN,
} from '../../../src/ui/additionGate';

/** Invite sur une horloge manuelle (`env.now`, ms). */
function gate(seed = 7) {
  const env = { now: 1_000_000 };
  return { g: new AdditionGate(createRng(seed), () => env.now), env };
}

const sum = (g: AdditionGate): number => g.question.a + g.question.b;

describe('AdditionGate — l’addition du parent (addendum 0.1.1 §P3)', () => {
  it('deux termes de 10 à 49, bornes atteintes, jamais dépassées', () => {
    const { g } = gate(1);
    const terms = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const { a, b } = g.question;
      terms.add(a).add(b);
      g.submit(a + b);
    }
    expect(Math.min(...terms)).toBe(TERM_MIN);
    expect(Math.max(...terms)).toBe(TERM_MAX);
    expect(TERM_MIN).toBe(10);
    expect(TERM_MAX).toBe(49);
    for (const t of terms) expect(Number.isInteger(t)).toBe(true);
  });

  it('la bonne réponse ouvre, et la fois suivante pose une autre addition', () => {
    const { g } = gate();
    const first = g.question;
    expect(g.submit(sum(g))).toBe('ok');
    expect(g.question).not.toEqual(first);
  });

  it('une erreur garde la même addition ; la bonne réponse remet le compte à zéro', () => {
    const { g } = gate();
    const q = g.question;
    expect(g.submit(sum(g) + 1)).toBe('wrong');
    expect(g.submit(sum(g) - 1)).toBe('wrong');
    expect(g.errors).toBe(2);
    expect(g.question).toBe(q);
    expect(g.submit(sum(g))).toBe('ok');
    expect(g.errors).toBe(0);
  });

  it('3 erreurs : nouvelle addition et 30 s d’attente, pendant lesquelles rien n’ouvre', () => {
    const { g, env } = gate();
    const q = g.question;
    g.submit(0);
    g.submit(0);
    expect(g.waitMs()).toBe(0);
    expect(g.submit(0)).toBe('wait');
    expect(g.question).not.toEqual(q);
    expect(g.waitMs()).toBe(GATE_WAIT_MS);
    expect(GATE_WAIT_MS).toBe(30_000);
    env.now += GATE_WAIT_MS - 1;
    expect(g.submit(sum(g))).toBe('wait');
    expect(g.waitMs()).toBe(1);
    env.now += 1;
    expect(g.waitMs()).toBe(0);
    expect(g.submit(sum(g))).toBe('ok');
  });

  it('l’attente compte à nouveau 3 erreurs, pas une seule', () => {
    const { g, env } = gate();
    for (let i = 0; i < 3; i++) g.submit(0);
    env.now += GATE_WAIT_MS;
    expect(g.submit(0)).toBe('wrong');
    expect(g.submit(0)).toBe('wrong');
    expect(g.submit(0)).toBe('wait');
  });

  it('même graine : mêmes additions (aucun Math.random)', () => {
    expect(gate(42).g.question).toEqual(gate(42).g.question);
  });
});

describe('DigitWheel — la roue de chiffres à la manette', () => {
  it('↑/↓ change le chiffre choisi (de 9 on revient à 0), ←/→ change de position', () => {
    const w = new DigitWheel();
    expect(w.value).toBe(0);
    w.up();
    w.up();
    expect(w.value).toBe(20);
    w.right();
    w.down();
    expect(w.value).toBe(29);
    w.up();
    expect(w.value).toBe(20);
    w.right();
    expect(w.position).toBe(1);
    w.left();
    w.left();
    expect(w.position).toBe(0);
    w.down();
    expect(w.value).toBe(10);
    expect(w.digits).toEqual([1, 0]);
  });

  it('remise à zéro (nouvelle addition)', () => {
    const w = new DigitWheel();
    w.up();
    w.right();
    w.up();
    w.reset();
    expect(w.value).toBe(0);
    expect(w.position).toBe(0);
  });
});

describe('gatePadCommand — la manette dans l’invite', () => {
  it('croix ↑↓ ←→, A pour valider, B pour fermer ; le reste ne fait rien', () => {
    expect(gatePadCommand('LIGHTS_ON')).toBe('up');
    expect(gatePadCommand('LIGHTS_OFF')).toBe('down');
    expect(gatePadCommand('JUNCTION_LEFT')).toBe('left');
    expect(gatePadCommand('JUNCTION_RIGHT')).toBe('right');
    expect(gatePadCommand('ACCELERATE')).toBe('submit');
    expect(gatePadCommand('BRAKE')).toBe('close');
    expect(gatePadCommand('WHISTLE')).toBeNull();
    expect(gatePadCommand('DEPOT')).toBeNull();
  });
});
