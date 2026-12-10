import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/core/EventBus';

interface TestEvents {
  whistle: { x: number };
  stop: { station: string };
}

describe('EventBus typé', () => {
  it('délivre la charge utile aux abonnés du bon type seulement', () => {
    const bus = new EventBus<TestEvents>();
    const onWhistle = vi.fn();
    const onStop = vi.fn();
    bus.on('whistle', onWhistle);
    bus.on('stop', onStop);
    bus.emit('whistle', { x: 3 });
    expect(onWhistle).toHaveBeenCalledWith({ x: 3 });
    expect(onStop).not.toHaveBeenCalled();
  });

  it('on() renvoie une fonction de désabonnement', () => {
    const bus = new EventBus<TestEvents>();
    const handler = vi.fn();
    const off = bus.on('whistle', handler);
    off();
    bus.emit('whistle', { x: 1 });
    expect(handler).not.toHaveBeenCalled();
  });

  it('un abonné qui se désabonne pendant emit ne perturbe pas les autres', () => {
    const bus = new EventBus<TestEvents>();
    const calls: string[] = [];
    const offA = bus.on('whistle', () => {
      calls.push('a');
      offA();
    });
    bus.on('whistle', () => calls.push('b'));
    bus.emit('whistle', { x: 0 });
    bus.emit('whistle', { x: 0 });
    expect(calls).toEqual(['a', 'b', 'b']);
  });

  it('une erreur dans un abonné ne bloque pas les suivants (jamais de crash)', () => {
    const bus = new EventBus<TestEvents>();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const after = vi.fn();
    bus.on('whistle', () => {
      throw new Error('boum');
    });
    bus.on('whistle', after);
    expect(() => bus.emit('whistle', { x: 0 })).not.toThrow();
    expect(after).toHaveBeenCalled();
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
  });

  it('clear() retire tous les abonnés', () => {
    const bus = new EventBus<TestEvents>();
    const handler = vi.fn();
    bus.on('stop', handler);
    bus.clear();
    bus.emit('stop', { station: 'D' });
    expect(handler).not.toHaveBeenCalled();
  });
});
