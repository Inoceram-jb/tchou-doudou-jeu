import { describe, expect, it } from 'vitest';
import { DepotLogic } from '../../../src/depot/DepotLogic';
import { MAX_WAGONS, type TrainConfig } from '../../../src/train/catalog';

const start: TrainConfig = { loco: 'diesel', wagons: [{ kind: 'logs', color: 'apple' }] };

function depot(
  config: TrainConfig = start,
  letters: readonly string[] = [],
  heard: readonly string[] = [],
) {
  return new DepotLogic(
    config,
    () => letters,
    () => false,
    { whistle: 'normal', hat: 'none' },
    () => new Set(heard),
  );
}

/** Le dépôt à l'étape wagons (la loco montrée choisie). */
function atWagons(config: TrainConfig = start, letters: readonly string[] = []) {
  const logic = depot(config, letters);
  logic.handle('ACCELERATE', 'press');
  return logic;
}

describe('Dépôt au doigt — la plaque (addendum 0.8 C, maquette validée)', () => {
  it('une loco de côté touchée vient devant ; celle de devant touchée est choisie', () => {
    const logic = depot();
    expect(logic.touch({ type: 'loco', loco: 'express' })).toEqual([
      { type: 'locoShown', loco: 'express' },
    ]);
    expect(logic.shownLoco).toBe('express');
    expect(logic.touch({ type: 'loco', loco: 'express' })).toEqual([
      { type: 'locoChosen', loco: 'express' },
    ]);
    expect(logic.step).toBe('wagons');
  });

  it('une loco surprise pas encore débloquée ne vient pas devant', () => {
    expect(depot().touch({ type: 'loco', loco: 'star' })).toEqual([]);
  });

  it('glisser la plaque : le doigt vers la gauche amène la loco de droite (comme →)', () => {
    const swiped = depot();
    const pressed = depot();
    expect(swiped.touch({ type: 'swipe', dir: -1 })).toEqual(
      pressed.handle('JUNCTION_RIGHT', 'press'),
    );
    expect(swiped.touch({ type: 'swipe', dir: 1 })).toEqual(
      pressed.handle('JUNCTION_LEFT', 'press'),
    );
  });

  it('à l’étape wagons, ni loco touchée ni plaque glissée ne font rien', () => {
    const logic = atWagons();
    expect(logic.touch({ type: 'loco', loco: 'steam' })).toEqual([]);
    expect(logic.touch({ type: 'swipe', dir: 1 })).toEqual([]);
  });
});

describe('Dépôt au doigt — l’étagère et le train', () => {
  it('un wagon de l’étagère touché s’accroche tout de suite, avec sa couleur', () => {
    const logic = atWagons();
    const slot = logic.shelf.findIndex((s) => s.kind === 'cattle');
    const color = logic.shelf[slot]!.color;
    expect(logic.touch({ type: 'shelf', slot })).toEqual([
      { type: 'wagonAttached', wagon: { kind: 'cattle', color }, count: 2 },
      { type: 'shelfMoved', kind: 'cattle' },
    ]);
    expect(logic.shelfSlot).toBe(slot);
    expect(logic.config.wagons.at(-1)).toEqual({ kind: 'cattle', color });
  });

  it('train plein : le wagon touché ne s’accroche pas, le train gigote', () => {
    const full = { kind: 'logs', color: 'apple' } as const;
    const logic = atWagons({
      loco: 'diesel',
      wagons: Array.from({ length: MAX_WAGONS }, () => full),
    });
    expect(logic.touch({ type: 'shelf', slot: 0 })).toEqual([{ type: 'trainFull' }]);
  });

  it('wagon-lettres au doigt : chaque wagon accroché prend la lettre trouvée suivante', () => {
    const logic = atWagons({ loco: 'diesel', wagons: [] }, ['D', 'A', 'N']);
    const slot = logic.shelf.findIndex((s) => s.kind === 'letters');
    const letters = [1, 2, 3, 4].map(() => {
      logic.touch({ type: 'shelf', slot });
      return logic.config.wagons.at(-1)?.letter;
    });
    expect(letters).toEqual(['D', 'A', 'N', 'D']);
    expect(logic.shelfLetter).toBe('A');
  });

  it('à la manette, A garde la lettre proposée (rien ne change)', () => {
    const logic = atWagons({ loco: 'diesel', wagons: [] }, ['D', 'A', 'N']);
    while (logic.shelfKind !== 'letters') logic.handle('JUNCTION_RIGHT', 'press');
    logic.handle('ACCELERATE', 'press');
    logic.handle('ACCELERATE', 'press');
    expect(logic.config.wagons.map((w) => w.letter)).toEqual(['D', 'D']);
  });

  it('le dernier wagon touché se décroche ; les autres ne font rien', () => {
    const logic = atWagons({
      loco: 'diesel',
      wagons: [
        { kind: 'logs', color: 'apple' },
        { kind: 'cars', color: 'sky' },
      ],
    });
    expect(logic.touch({ type: 'train', vehicle: 1 })).toEqual([]);
    expect(logic.touch({ type: 'train', vehicle: 0 })).toEqual([]);
    expect(logic.touch({ type: 'train', vehicle: 2 })).toEqual([
      { type: 'wagonRemoved', count: 1 },
    ]);
    expect(logic.config.wagons).toEqual([{ kind: 'logs', color: 'apple' }]);
  });

  it('sans wagon, la loco touchée ramène à la plaque (comme B)', () => {
    const logic = atWagons({ loco: 'diesel', wagons: [] });
    expect(logic.touch({ type: 'train', vehicle: 0 })).toEqual([
      { type: 'backToLoco', loco: 'diesel' },
    ]);
    expect(logic.step).toBe('loco');
  });
});

describe('Dépôt au doigt — les pots de peinture (le dernier wagon)', () => {
  it('le pot touché repeint le dernier wagon', () => {
    const logic = atWagons();
    expect(logic.paintable).toBe('apple');
    expect(logic.touch({ type: 'paint', color: 'tomato' })).toEqual([
      { type: 'wagonPainted', color: 'tomato' },
    ]);
    expect(logic.config.wagons).toEqual([{ kind: 'logs', color: 'tomato' }]);
    expect(logic.paintable).toBe('tomato');
  });

  it('rien à peindre : à l’étape loco, sans wagon, wagon arc-en-ciel, album ouvert', () => {
    expect(depot().paintable).toBeNull();
    const empty = atWagons({ loco: 'diesel', wagons: [] });
    expect(empty.paintable).toBeNull();
    expect(empty.touch({ type: 'paint', color: 'sky' })).toEqual([]);
    const rainbow = atWagons({ loco: 'diesel', wagons: [{ kind: 'rainbow', color: 'sun' }] });
    expect(rainbow.paintable).toBeNull();
    expect(rainbow.touch({ type: 'paint', color: 'sky' })).toEqual([]);
    const album = atWagons();
    album.handle('DEPOT', 'press');
    expect(album.paintable).toBeNull();
    expect(album.touch({ type: 'paint', color: 'sky' })).toEqual([]);
  });
});

describe('Dépôt au doigt — la rangée des lettres (0.9 D1, maquette validée)', () => {
  const lettered = (letter: string): TrainConfig => ({
    loco: 'diesel',
    wagons: [
      { kind: 'logs', color: 'apple' },
      { kind: 'letters', color: 'sky', letter },
    ],
  });

  it('dernier wagon à lettres : la rangée montre les lettres trouvées, la sienne entourée', () => {
    expect(atWagons(lettered('A'), ['D', 'A', 'N']).letterRow).toEqual({
      letters: ['D', 'A', 'N'],
      current: 'A',
    });
  });

  it('la lettre touchée va sur le dernier wagon', () => {
    const logic = atWagons(lettered('A'), ['D', 'A', 'N']);
    expect(logic.touch({ type: 'letter', letter: 'N' })).toEqual([
      { type: 'wagonLettered', letter: 'N' },
    ]);
    expect(logic.config.wagons).toEqual([
      { kind: 'logs', color: 'apple' },
      { kind: 'letters', color: 'sky', letter: 'N' },
    ]);
    expect(logic.letterRow?.current).toBe('N');
  });

  it('une lettre pas encore trouvée ne s’écrit pas', () => {
    const logic = atWagons(lettered('A'), ['D', 'A', 'N']);
    expect(logic.touch({ type: 'letter', letter: 'Z' })).toEqual([]);
    expect(logic.config.wagons.at(-1)?.letter).toBe('A');
  });

  it('pas de rangée : dernier wagon sans lettres, aucune lettre trouvée, étape loco, album', () => {
    const cases = [
      atWagons(start, ['D', 'A', 'N']),
      atWagons(lettered('A'), []),
      depot(lettered('A'), ['D', 'A', 'N']),
    ];
    const album = atWagons(lettered('A'), ['D', 'A', 'N']);
    album.handle('DEPOT', 'press');
    for (const logic of [...cases, album]) {
      expect(logic.letterRow).toBeNull();
      expect(logic.touch({ type: 'letter', letter: 'D' })).toEqual([]);
    }
  });
});

describe('Dépôt au doigt — l’album et le juke-box', () => {
  it('album fermé : un onglet, une vignette ou un toucher hors de la page ne font rien', () => {
    const logic = depot();
    expect(logic.touch({ type: 'page', page: 'sky' })).toEqual([]);
    expect(logic.touch({ type: 'tile', key: 'depot' })).toEqual([]);
    expect(logic.touch({ type: 'close' })).toEqual([]);
  });

  it('album ouvert : la plaque, l’étagère, le train et les pots ne répondent plus', () => {
    const logic = atWagons();
    logic.handle('DEPOT', 'press');
    expect(logic.touch({ type: 'shelf', slot: 0 })).toEqual([]);
    expect(logic.touch({ type: 'train', vehicle: 1 })).toEqual([]);
    expect(logic.config.wagons).toHaveLength(1);
  });

  it('un onglet touché ouvre sa page ; glisser tourne les pages ; hors de la page, il se ferme', () => {
    const logic = depot();
    logic.handle('DEPOT', 'press');
    expect(logic.touch({ type: 'page', page: 'trips' })).toEqual([
      { type: 'albumTurned', page: 'trips' },
    ]);
    expect(logic.touch({ type: 'page', page: 'trips' })).toEqual([]);
    expect(logic.touch({ type: 'swipe', dir: -1 })).toEqual([
      { type: 'albumTurned', page: 'music' },
    ]);
    expect(logic.touch({ type: 'swipe', dir: 1 })).toEqual([
      { type: 'albumTurned', page: 'trips' },
    ]);
    expect(logic.touch({ type: 'close' })).toEqual([{ type: 'albumClosed' }]);
    expect(logic.albumPage).toBeNull();
  });

  it('juke-box : glisser change de page même au milieu de la grille', () => {
    const logic = depot(start, [], ['forest_day']);
    logic.handle('DEPOT', 'press');
    logic.touch({ type: 'page', page: 'music' });
    expect(logic.jukeboxKey).not.toBeNull();
    expect(logic.touch({ type: 'swipe', dir: -1 })).toEqual([
      { type: 'albumTurned', page: 'friends' },
    ]);
  });

  it('juke-box : une vignette entendue touchée est désignée et jouée ; une silhouette, rien', () => {
    const logic = depot(start, [], ['forest_day']);
    logic.handle('DEPOT', 'press');
    logic.touch({ type: 'page', page: 'music' });
    expect(logic.touch({ type: 'tile', key: 'forest_day' })).toEqual([
      { type: 'jukeboxMoved', key: 'forest_day' },
      { type: 'jukeboxPlay', key: 'forest_day' },
    ]);
    expect(logic.jukeboxKey).toBe('forest_day');
    expect(logic.touch({ type: 'tile', key: 'forest_day' })).toEqual([
      { type: 'jukeboxPlay', key: 'forest_day' },
    ]);
    expect(logic.touch({ type: 'tile', key: 'city_night' })).toEqual([]);
    expect(logic.jukeboxKey).toBe('forest_day');
  });
});
