import { afterEach, describe, expect, it, vi } from 'vitest';
import { GamepadSource } from '../../../src/input/GamepadSource';

const DS3 = 'PS3 GamePad (Vendor: 054c Product: 0268)';
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';

function pad(id: string, mapping: string, pressed: number[]) {
  return {
    id,
    mapping,
    connected: true,
    buttons: Array.from({ length: 19 }, (_, i) => ({ pressed: pressed.includes(i) })),
    axes: [0, 0, 0, -1, 0, 0],
  };
}

function plug(...pads: (ReturnType<typeof pad> | null)[]): void {
  vi.stubGlobal('navigator', { getGamepads: () => pads });
}

describe('GamepadSource : chaque manette lue selon son profil', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('la DualShock 3 (non standard) : ✕, le bouton du bas, se lit A', () => {
    const source = new GamepadSource();
    plug(pad(DS3, '', [14]));
    source.poll();
    expect([...source.down(0)]).toEqual(['A']);
    expect(source.family(0)).toBe('playstation');
  });

  it("une autre manette branchée au même indice prend son propre profil", () => {
    const source = new GamepadSource();
    plug(pad(DS3, '', []));
    source.poll();
    plug(pad(XBOX, 'standard', [0]));
    source.poll();
    expect([...source.down(0)]).toEqual(['A']);
    expect(source.family(0)).toBe('xbox');
  });

  it("la même manette garde son lecteur d'une image à l'autre (hystérésis du stick)", () => {
    const source = new GamepadSource();
    const stick = (x: number) => ({ ...pad(XBOX, 'standard', []), axes: [x, 0, 0, 0] });
    plug(stick(0.7));
    source.poll();
    plug(stick(0.45)); // Sous le seuil d'appui (0,6), au-dessus du relâché (0,4).
    source.poll();
    expect([...source.down(0)]).toEqual(['STICK_RIGHT']);
  });

  it('sans manette à cet indice : rien d’enfoncé, pas de famille', () => {
    const source = new GamepadSource();
    plug(null, pad(XBOX, 'standard', []));
    source.poll();
    expect([...source.down(0)]).toEqual([]);
    expect(source.family(0)).toBeNull();
    expect(source.family(1)).toBe('xbox');
  });
});
