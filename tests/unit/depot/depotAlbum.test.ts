import { describe, expect, it } from 'vitest';
import type { Action } from '../../../src/input/actions';
import type { TrainConfig } from '../../../src/train/catalog';
import { DepotLogic, type DepotEffect } from '../../../src/depot/DepotLogic';

const start: TrainConfig = { loco: 'diesel', wagons: [{ kind: 'logs', color: 'apple' }] };

function depot() {
  const logic = new DepotLogic(start, () => ['A']);
  const press = (action: Action): DepotEffect[] => logic.handle(action, 'press');
  return { logic, press };
}

describe('Dépôt — album d’autocollants sur Menu (addendum 0.3 §7, décision du 17 nov.)', () => {
  it('Menu l’ouvre sur la page des animaux, à l’étape loco comme à l’étape wagons', () => {
    const atLoco = depot();
    expect(atLoco.press('DEPOT')).toEqual([{ type: 'albumOpened', page: 'friends' }]);
    expect(atLoco.logic.albumPage).toBe('friends');

    const atWagons = depot();
    atWagons.press('ACCELERATE');
    expect(atWagons.press('DEPOT')).toEqual([{ type: 'albumOpened', page: 'friends' }]);
  });

  it('←/→ tournent les pages, en boucle', () => {
    const { logic, press } = depot();
    press('DEPOT');
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'albumTurned', page: 'places' }]);
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'albumTurned', page: 'sky' }]);
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'albumTurned', page: 'trips' }]);
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'albumTurned', page: 'music' }]);
    // Le juke-box est une grille de 4 colonnes : → la traverse, puis repasse aux animaux.
    for (let i = 0; i < 3; i++) press('JUNCTION_RIGHT');
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'albumTurned', page: 'friends' }]);
    expect(press('JUNCTION_LEFT')).toEqual([{ type: 'albumTurned', page: 'music' }]);
    for (let i = 0; i < 3; i++) press('JUNCTION_LEFT');
    expect(press('JUNCTION_LEFT')).toEqual([{ type: 'albumTurned', page: 'trips' }]);
    expect(logic.albumPage).toBe('trips');
  });

  it('B, Y ou Menu le referment, et rien d’autre ne change', () => {
    for (const action of ['BRAKE', 'CAMERA', 'DEPOT'] as const) {
      const { logic, press } = depot();
      press('ACCELERATE');
      press('DEPOT');
      expect(press(action)).toEqual([{ type: 'albumClosed' }]);
      expect(logic.albumPage).toBeNull();
      expect(logic.step).toBe('wagons');
      expect(logic.config).toEqual(start);
    }
  });

  it('album ouvert, les autres boutons ne font rien (ni wagon, ni sifflet, ni couleur)', () => {
    const { logic, press } = depot();
    press('ACCELERATE');
    press('DEPOT');
    for (const action of [
      'ACCELERATE',
      'WHISTLE',
      'LIGHTS_ON',
      'LIGHTS_OFF',
      'LIGHTS_TOGGLE',
    ] as const) {
      expect(press(action)).toEqual([]);
    }
    expect(logic.config).toEqual(start);
    expect(logic.shelfColor).toBe(depot().logic.shelfColor);
  });

  it('refermé, Y repart', () => {
    const { press } = depot();
    press('DEPOT');
    press('BRAKE');
    expect(press('CAMERA')).toEqual([{ type: 'exit', config: start }]);
  });
});

describe('Dépôt — juke-box, dernière page de l’album (addendum 0.6 §5 quinquies)', () => {
  function jukebox(heard: readonly string[]) {
    const logic = new DepotLogic(
      start,
      () => [],
      undefined,
      undefined,
      () => new Set(heard),
    );
    const press = (action: Action): DepotEffect[] => logic.handle(action, 'press');
    press('DEPOT');
    return { logic, press, open: () => press('JUNCTION_LEFT') };
  }

  // Grille de 4 colonnes : campagne (jour, nuit), forêt (jour, nuit) / montagne, ville /
  // désert, mer / Bonbons, dépôt, berceuse.

  it('entrée par ← : colonne de droite, sur la rangée de la première musique entendue', () => {
    const { logic, open } = jukebox(['city_night', 'forest_day']);
    expect(open()).toEqual([{ type: 'albumTurned', page: 'music' }]);
    expect(logic.jukeboxKey).toBe('forest_night');
  });

  it('entrée par → (depuis les voyages) : colonne de gauche', () => {
    const { logic, press } = jukebox(['city_night']);
    for (let i = 0; i < 3; i++) press('JUNCTION_RIGHT');
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'albumTurned', page: 'music' }]);
    expect(logic.jukeboxKey).toBe('mountain_day');
  });

  it('les quatre flèches parcourent la grille ; on ne sort que par le bord gauche ou droit', () => {
    const { logic, press, open } = jukebox(['forest_day']);
    open();
    expect(press('JUNCTION_LEFT')).toEqual([{ type: 'jukeboxMoved', key: 'forest_day' }]);
    expect(press('LIGHTS_OFF')).toEqual([{ type: 'jukeboxMoved', key: 'city_day' }]);
    expect(press('LIGHTS_ON')).toEqual([{ type: 'jukeboxMoved', key: 'forest_day' }]);
    // Bord du haut : rien.
    expect(press('LIGHTS_ON')).toEqual([]);
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'jukeboxMoved', key: 'forest_night' }]);
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'albumTurned', page: 'friends' }]);
    expect(logic.albumPage).toBe('friends');
    // Revenu par la droite : même rangée, colonne de droite ; puis sortie par la gauche.
    press('JUNCTION_LEFT');
    expect(logic.jukeboxKey).toBe('forest_night');
    for (let i = 0; i < 3; i++) press('JUNCTION_LEFT');
    expect(logic.jukeboxKey).toBe('countryside_day');
    expect(press('JUNCTION_LEFT')).toEqual([{ type: 'albumTurned', page: 'trips' }]);
  });

  it('bord du bas : ↓ ne fait rien ; le bouton unique des phares descend en boucle', () => {
    const { logic, press, open } = jukebox(['forest_day']);
    open();
    for (let i = 0; i < 3; i++) press('LIGHTS_OFF');
    expect(logic.jukeboxKey).toBe('lullaby');
    expect(press('LIGHTS_OFF')).toEqual([]);
    expect(press('LIGHTS_TOGGLE')).toEqual([{ type: 'jukeboxMoved', key: 'forest_night' }]);
  });

  it('A joue une musique entendue ; sur une vignette grisée, rien', () => {
    const { logic, press, open } = jukebox(['forest_day']);
    open();
    expect(press('ACCELERATE')).toEqual([]);
    press('JUNCTION_LEFT');
    expect(press('ACCELERATE')).toEqual([{ type: 'jukeboxPlay', key: 'forest_day' }]);
    expect(press('WHISTLE')).toEqual([]);
    expect(logic.jukeboxKey).toBe('forest_day');
  });

  it('aucune musique entendue : on entre sur la rangée du haut, A ne fait rien', () => {
    const { logic, press, open } = jukebox([]);
    open();
    expect(logic.jukeboxKey).toBe('forest_night');
    expect(press('ACCELERATE')).toEqual([]);
  });

  it('les autres pages ignorent toujours ↑/↓ et A ; B referme comme ailleurs', () => {
    const { press, open } = jukebox(['depot']);
    expect(press('LIGHTS_ON')).toEqual([]);
    expect(press('ACCELERATE')).toEqual([]);
    open();
    expect(press('BRAKE')).toEqual([{ type: 'albumClosed' }]);
  });
});
