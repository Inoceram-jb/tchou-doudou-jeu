import { beforeEach, describe, expect, it } from 'vitest';
import { PlayerSlots, type SlotChange } from '../../../src/input/PlayerSlots';

/**
 * J2, le copilote (GDD §3.4, §11 ; plan M6.1) : manette 2, pavé numérique + souris, ou
 * désactivé.
 */
let slots: PlayerSlots;
let changes: SlotChange[];
const record = (c: SlotChange): void => {
  changes.push(c);
};

/** connected : manettes branchées ; pressing : celles qui touchent un bouton de jeu. */
function tick(connected: number[], pressing: number[] = []): void {
  slots.update(
    new Set(connected),
    (i) => pressing.includes(i),
    record,
    (i) => pressing.includes(i),
  );
}

beforeEach(() => {
  slots = new PlayerSlots();
  changes = [];
});

describe('PlayerSlots — copilote désactivé (par défaut)', () => {
  it('une deuxième manette reste ignorée', () => {
    tick([0, 1], [0]);
    tick([0, 1], [1]);
    expect(slots.copilot).toBe('off');
    expect(slots.slotForPad(1)).toBeNull();
    expect(slots.p2Present).toBe(false);
  });

  it('le clavier (pavé compris) reste le J1 de secours', () => {
    expect(slots.slotForNumpad()).toBe('P1');
  });
});

describe('PlayerSlots — copilote à la manette 2', () => {
  beforeEach(() => slots.setCopilot('pad2'));

  it('la première manette est J1, la deuxième qui touche un bouton devient J2', () => {
    tick([0, 1], [0]);
    expect(slots.slotForPad(0)).toBe('P1');
    expect(slots.slotForPad(1)).toBeNull();
    tick([0, 1], [1]);
    expect(slots.slotForPad(1)).toBe('P2');
    expect(slots.p2Present).toBe(true);
    expect(changes).toEqual([
      { kind: 'assigned', slot: 'P1', pad: 0 },
      { kind: 'assigned', slot: 'P2', pad: 1 },
    ]);
  });

  it('deux manettes qui appuient ensemble : la plus petite est J1, l’autre J2', () => {
    tick([0, 1], [0, 1]);
    expect(slots.slotForPad(0)).toBe('P1');
    expect(slots.slotForPad(1)).toBe('P2');
  });

  it('la manette J1 ne devient jamais J2', () => {
    tick([0], [0]);
    tick([0], [0]);
    expect(slots.slotForPad(0)).toBe('P1');
    expect(slots.p2Present).toBe(false);
  });

  it('tant que J1 n’est pas attribué, personne n’est J2', () => {
    tick([0, 1]);
    expect(slots.p2Present).toBe(false);
  });

  it('le clavier (pavé compris) reste le J1 de secours', () => {
    expect(slots.slotForNumpad()).toBe('P1');
  });

  it('J2 débranché : perdu sans toucher à J1, puis repris à son retour', () => {
    tick([0, 1], [0, 1]);
    changes = [];
    tick([0]);
    expect(slots.slotForPad(1)).toBeNull();
    expect(slots.isP1Lost).toBe(false);
    expect(changes).toEqual([{ kind: 'lost', slot: 'P2', pad: 1 }]);
    tick([0, 1]);
    expect(slots.slotForPad(1)).toBe('P2');
    expect(changes.at(-1)).toEqual({ kind: 'restored', slot: 'P2', pad: 1 });
  });

  it('J1 débranché : la manette de J2 ne lui vole pas la place', () => {
    tick([0, 1], [0, 1]);
    tick([1], [1]);
    expect(slots.isP1Lost).toBe(true);
    expect(slots.slotForPad(1)).toBe('P2');
    tick([0, 1]);
    expect(slots.slotForPad(0)).toBe('P1');
  });

  it('J1 débranché : une troisième manette peut le remplacer', () => {
    tick([0, 1], [0, 1]);
    tick([1, 2]);
    tick([1, 2], [1, 2]);
    expect(slots.slotForPad(2)).toBe('P1');
    expect(slots.slotForPad(1)).toBe('P2');
  });

  it('copilote désactivé ensuite : la manette 2 est libérée', () => {
    tick([0, 1], [0, 1]);
    slots.setCopilot('off');
    expect(slots.slotForPad(1)).toBeNull();
    expect(slots.p2Present).toBe(false);
    tick([0, 1], [1]);
    expect(slots.slotForPad(1)).toBeNull();
  });
});

describe('PlayerSlots — copilote au pavé numérique + souris (un clavier, deux joueurs)', () => {
  beforeEach(() => slots.setCopilot('keyboard'));

  it('le pavé numérique appartient à J2 ; le reste du clavier reste à J1', () => {
    expect(slots.slotForNumpad()).toBe('P2');
    expect(slots.p2Present).toBe(true);
  });

  it('les manettes restent à J1 ; une deuxième manette est ignorée', () => {
    tick([0, 1], [0]);
    tick([0, 1], [1]);
    expect(slots.slotForPad(0)).toBe('P1');
    expect(slots.slotForPad(1)).toBeNull();
  });

  it('manette J1 perdue : le clavier de J1 (flèches…) reprend la main', () => {
    tick([0], [0]);
    tick([]);
    slots.keyboardActivity(record);
    expect(slots.isP1Lost).toBe(false);
  });

  it('retour au copilote désactivé : le pavé revient à J1', () => {
    slots.setCopilot('off');
    expect(slots.slotForNumpad()).toBe('P1');
  });
});
