import type { Action, ActionEvent, DeviceId, Slot } from './actions';
import {
  RATE_LIMIT_MS,
  REPEAT_MS,
  type Binding,
  type BindingSet,
  type HoldChord,
} from './bindings';
import { RateLimiter } from './RateLimiter';

/** État d'un appareil à un pas logique : contrôles enfoncés + joueur auquel il appartient. */
export interface DeviceFrame {
  readonly device: DeviceId;
  /** `null` : appareil non attribué (ses entrées sont ignorées). */
  readonly slot: Slot | null;
  readonly bindings: BindingSet;
  readonly down: ReadonlySet<string>;
}

interface DeviceState {
  active: Set<Action>;
  previous: Set<Action>;
  lastRepeatMs: Map<Action, number>;
  chordStartMs: Map<HoldChord, number>;
  chordFired: Set<HoldChord>;
  /** Appuis brefs en cours (`onRelease`) : `true` si gâché (son `unlessDown` enfoncé). */
  taps: Map<Binding, boolean>;
}

type Send = (action: Action, phase: ActionEvent['phase']) => void;

export interface InputMapperConfig {
  readonly repeatMs: Partial<Record<Action, number>>;
  readonly rateLimitMs: Partial<Record<Action, number>>;
}

/**
 * Transforme les contrôles enfoncés en `ActionEvent` : front montant (`press`),
 * répétition des boutons maintenus (`repeat`), accords maintenus (View + Menu 3 s),
 * puis rate-limit par joueur. Logique pure : le temps est fourni par l'appelant.
 */
export class InputMapper {
  private readonly devices = new Map<DeviceId, DeviceState>();
  private readonly limiters = new Map<Slot, RateLimiter<Action>>();

  constructor(
    private readonly config: InputMapperConfig = {
      repeatMs: REPEAT_MS,
      rateLimitMs: RATE_LIMIT_MS,
    },
  ) {}

  update(nowMs: number, frames: readonly DeviceFrame[], emit: (event: ActionEvent) => void): void {
    for (const frame of frames) {
      if (frame.slot === null) {
        // Non attribué : on oublie son état, pour que l'appui qui l'attribuera soit un front montant.
        this.devices.delete(frame.device);
        continue;
      }
      this.updateDevice(nowMs, frame, frame.slot, emit);
    }
  }

  /** À appeler quand un appareil disparaît (déconnexion). */
  forget(device: DeviceId): void {
    this.devices.delete(device);
  }

  private updateDevice(
    nowMs: number,
    frame: DeviceFrame,
    slot: Slot,
    emit: (event: ActionEvent) => void,
  ): void {
    const state = this.stateOf(frame.device);
    const limiter = this.limiterOf(slot);
    const send: Send = (action, phase) => {
      if (limiter.tryConsume(action, nowMs)) {
        emit({ action, phase, slot, device: frame.device, timeMs: nowMs });
      }
    };

    state.active.clear();
    for (const b of frame.bindings.bindings) {
      if (b.onRelease) {
        this.updateTap(b, frame, state, send);
        continue;
      }
      if (!frame.down.has(b.control)) continue;
      if (b.unlessDown !== undefined && frame.down.has(b.unlessDown)) continue;
      state.active.add(b.action);
    }

    for (const action of state.active) {
      if (!state.previous.has(action)) {
        state.lastRepeatMs.set(action, nowMs);
        send(action, 'press');
        continue;
      }
      const repeat = this.config.repeatMs[action];
      const last = state.lastRepeatMs.get(action);
      if (repeat !== undefined && last !== undefined && nowMs - last >= repeat) {
        state.lastRepeatMs.set(action, last + repeat);
        send(action, 'repeat');
      }
    }

    for (const chord of frame.bindings.chords) this.updateChord(nowMs, chord, frame, state, send);

    const swap = state.previous;
    state.previous = state.active;
    state.active = swap;
  }

  /** Appui bref : part au relâchement, sauf si son `unlessDown` a été enfoncé entre-temps. */
  private updateTap(b: Binding, frame: DeviceFrame, state: DeviceState, send: Send): void {
    if (frame.down.has(b.control)) {
      const spoiled = b.unlessDown !== undefined && frame.down.has(b.unlessDown);
      state.taps.set(b, (state.taps.get(b) ?? false) || spoiled);
    } else if (state.taps.has(b)) {
      if (state.taps.get(b) === false) send(b.action, 'press');
      state.taps.delete(b);
    }
  }

  private updateChord(
    nowMs: number,
    chord: HoldChord,
    frame: DeviceFrame,
    state: DeviceState,
    send: Send,
  ): void {
    const held = chord.controls.every((c) => frame.down.has(c));
    if (!held) {
      state.chordStartMs.delete(chord);
      state.chordFired.delete(chord);
      return;
    }
    const start = state.chordStartMs.get(chord);
    if (start === undefined) {
      state.chordStartMs.set(chord, nowMs);
    } else if (!state.chordFired.has(chord) && nowMs - start >= chord.holdMs) {
      state.chordFired.add(chord);
      send(chord.action, 'press');
    }
  }

  private stateOf(device: DeviceId): DeviceState {
    let state = this.devices.get(device);
    if (!state) {
      state = {
        active: new Set(),
        previous: new Set(),
        lastRepeatMs: new Map(),
        chordStartMs: new Map(),
        chordFired: new Set(),
        taps: new Map(),
      };
      this.devices.set(device, state);
    }
    return state;
  }

  private limiterOf(slot: Slot): RateLimiter<Action> {
    let limiter = this.limiters.get(slot);
    if (!limiter) {
      limiter = new RateLimiter<Action>(this.config.rateLimitMs);
      this.limiters.set(slot, limiter);
    }
    return limiter;
  }
}
