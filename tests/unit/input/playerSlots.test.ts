import { beforeEach, describe, expect, it } from 'vitest';
import { PlayerSlots, type SlotChange } from '../../../src/input/PlayerSlots';

let slots: PlayerSlots;
let changes: SlotChange[];
const record = (c: SlotChange): void => {
  changes.push(c);
};

/** connected : index des manettes branchées ; pressingA : celles qui appuient sur A. */
function tick(connected: number[], pressingA: number[] = []): void {
  slots.update(new Set(connected), (i) => pressingA.includes(i), record);
}

beforeEach(() => {
  slots = new PlayerSlots();
  changes = [];
});

describe('PlayerSlots — attribution des manettes', () => {
  it('aucune manette n’est J1 tant que personne n’appuie sur A', () => {
    tick([0, 1]);
    expect(slots.slotForPad(0)).toBeNull();
    expect(slots.slotForPad(1)).toBeNull();
    expect(changes).toEqual([]);
  });

  it('la première manette qui appuie sur A devient J1', () => {
    tick([0, 1], [1]);
    expect(slots.slotForPad(1)).toBe('P1');
    expect(slots.slotForPad(0)).toBeNull();
    expect(changes).toEqual([{ kind: 'assigned', slot: 'P1', pad: 1 }]);
  });

  it('une fois J1 attribué, une autre manette qui appuie sur A ne le vole pas', () => {
    tick([0, 1], [0]);
    tick([0, 1], [1]);
    expect(slots.slotForPad(0)).toBe('P1');
    expect(slots.slotForPad(1)).toBeNull();
  });

  it('le clavier (pavé compris) est le J1 de secours', () => {
    expect(slots.slotForNumpad()).toBe('P1');
  });

  describe('déconnexion et reconnexion', () => {
    it('signale la perte de la manette J1', () => {
      tick([0], [0]);
      tick([]);
      expect(slots.isP1Lost).toBe(true);
      expect(slots.slotForPad(0)).toBeNull();
      expect(changes.at(-1)).toEqual({ kind: 'lost', slot: 'P1', pad: 0 });
    });

    it('reprend dès que la même manette revient, sans appui', () => {
      tick([0], [0]);
      tick([]);
      tick([0]);
      expect(slots.isP1Lost).toBe(false);
      expect(slots.slotForPad(0)).toBe('P1');
      expect(changes.at(-1)).toEqual({ kind: 'restored', slot: 'P1', pad: 0 });
    });

    it('une action au clavier (J1 de secours) lève l’état « manette perdue »', () => {
      tick([0], [0]);
      tick([]);
      slots.keyboardActivity(record);
      expect(slots.isP1Lost).toBe(false);
      expect(changes.at(-1)).toEqual({ kind: 'restored', slot: 'P1', pad: 0 });
    });

    it('après la reprise au clavier, la manette revenue retrouve J1 sans appui', () => {
      tick([0], [0]);
      tick([]);
      slots.keyboardActivity(record);
      tick([0]);
      expect(slots.slotForPad(0)).toBe('P1');
    });

    it('une action au clavier sans manette perdue ne change rien', () => {
      tick([0], [0]);
      const before = changes.length;
      slots.keyboardActivity(record);
      slots.keyboardActivity(record);
      expect(changes).toHaveLength(before);
    });

    it('une autre manette peut reprendre J1 en appuyant sur A', () => {
      tick([0], [0]);
      tick([]);
      tick([2], [2]);
      expect(slots.isP1Lost).toBe(false);
      expect(slots.slotForPad(2)).toBe('P1');
      expect(changes.at(-1)).toEqual({ kind: 'restored', slot: 'P1', pad: 2 });
    });
  });
});
