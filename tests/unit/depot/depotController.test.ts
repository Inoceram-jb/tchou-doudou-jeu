import { describe, expect, it } from 'vitest';
import {
  DepotController,
  type DepotOutputs,
  type DepotView,
} from '../../../src/depot/DepotController';
import type { Action } from '../../../src/input/actions';
import type { BaseColor } from '../../../src/models/palette';
import { LOCO_IDS, type LocoId, type TrainConfig } from '../../../src/train/catalog';
import type { LineKey } from '../../../src/voice/voiceLines';
import type { DepotTouch, ShelfItem } from '../../../src/depot/DepotLogic';
import { COLOR_LINE } from '../../../src/voice/voiceLines';
import type { DriverLook, HatId, WhistleVariant } from '../../../src/save/schema';
import type { AlbumPageId } from '../../../src/stickers/catalog';

/** Vue factice : enregistre les appels, « arrive » tout de suite, sortie au bout de 1 s. */
class FakeView implements DepotView {
  calls: string[] = [];
  /** Ce que le prochain toucher du monde trouve sous le doigt. */
  under: DepotTouch | null = null;
  pick() {
    return this.under;
  }
  pointOf(t: DepotTouch) {
    if (t.type === 'shelf') return { x: t.slot / 10, y: -0.8 };
    return t.type === 'train' ? { x: -0.5, y: t.vehicle / 10 } : null;
  }
  setShelfReserve() {}
  shelf: { selected: number; colors: readonly BaseColor[]; letter: string | null } | null = null;
  train: TrainConfig | null = null;
  hat: HatId | null = null;
  private exitTime = -1;
  setHat(hat: HatId) {
    this.hat = hat;
  }
  open(i: number) {
    this.calls.push(`open:${i}`);
  }
  showLoco(i: number, onArrive: () => void) {
    this.calls.push(`loco:${i}`);
    onArrive();
  }
  showTrainStep(c: TrainConfig) {
    this.calls.push('trainStep');
    this.train = c;
  }
  showLocoStep(i: number) {
    this.calls.push(`locoStep:${i}`);
  }
  updateTrain(c: TrainConfig, onArrive?: () => void) {
    this.train = c;
    onArrive?.();
  }
  wiggle() {
    this.calls.push('wiggle');
  }
  setShelf(selected: number, items: readonly ShelfItem[], letter: string | null) {
    this.shelf = { selected, colors: items.map((s) => s.color), letter };
  }
  startExit() {
    this.exitTime = 0;
  }
  get exitDone() {
    return this.exitTime >= 1;
  }
  update(dt: number) {
    if (this.exitTime >= 0) this.exitTime += dt;
  }
}

function setup(
  config: TrainConfig = { loco: 'steam', wagons: [] },
  letters: string[] = [],
  unlocked: string[] = [],
  heard: string[] = [],
) {
  const view = new FakeView();
  const out = {
    said: [] as LineKey[],
    whistles: [] as LocoId[],
    variants: [] as WhistleVariant[],
    looks: [] as DriverLook[],
    clacks: 0,
    pops: 0,
    counts: [] as number[],
    albums: [] as (AlbumPageId | null)[],
    selected: [] as (string | null)[],
    played: [] as (string | null)[],
    done: null as TrainConfig | null,
  };
  // Sifflet et chapeau sauvegardés : ce que le dépôt a enregistré en dernier.
  let saved: DriverLook = { whistle: 'normal', hat: 'none' };
  const outputs: DepotOutputs = {
    say: (k) => out.said.push(k),
    whistle: (l, v) => {
      out.whistles.push(l);
      out.variants.push(v);
    },
    look: (look) => {
      saved = look;
      out.looks.push(look);
    },
    clack: () => out.clacks++,
    pop: () => out.pops++,
    showCount: (n) => out.counts.push(n),
    album: (page) => out.albums.push(page),
    jukeboxSelect: (key) => out.selected.push(key),
    jukeboxPlay: (key) => out.played.push(key),
    done: (c) => (out.done = c),
  };
  const depot = new DepotController(
    view,
    outputs,
    () => letters,
    (id) => unlocked.includes(id),
    () => saved,
    () => new Set(heard),
  );
  depot.open(config);
  const press = (a: Action) => depot.handle(a, 'press');
  return { depot, view, out, press };
}

describe('DepotController — ce que l’enfant voit et entend (GDD §8.3)', () => {
  it('s’ouvre sur la loco actuelle, à l’étape loco', () => {
    const { depot, view } = setup({ loco: 'tram', wagons: [] });
    expect(depot.isOpen).toBe(true);
    expect(view.calls).toEqual([`open:${LOCO_IDS.indexOf('tram')}`]);
  });

  it('←/→ : la plaque tourne et la loco siffle en arrivant', () => {
    const { view, out, press } = setup();
    press('JUNCTION_RIGHT');
    expect(view.calls.at(-1)).toBe('loco:1');
    expect(out.whistles).toEqual(['diesel']);
  });

  it('A : étape wagons, avec l’étagère', () => {
    const { view, press } = setup();
    press('ACCELERATE');
    expect(view.calls.at(-1)).toBe('trainStep');
    expect(view.shelf?.selected).toBe(0);
    expect(view.shelf?.colors).toHaveLength(8);
  });

  it('↑/↓ : la couleur change sur l’étagère et la voix la dit', () => {
    const { view, out, press } = setup();
    press('ACCELERATE');
    press('LIGHTS_ON');
    expect(out.said.at(-1)).toMatch(/^color_/);
    expect(view.shelf?.colors[0]).not.toBe('tomato');
  });

  it('A : le wagon glisse, « clac », la voix compte et un grand chiffre s’affiche', () => {
    const { view, out, press } = setup();
    press('ACCELERATE');
    press('ACCELERATE');
    press('ACCELERATE');
    expect(view.train?.wagons).toHaveLength(2);
    expect(out.clacks).toBe(2);
    expect(out.said.slice(-1)).toEqual(['wagons_2']);
    expect(out.counts).toEqual([1, 2]);
  });

  it('au-delà de 8 : le train gigote et la voix dit qu’il est plein', () => {
    const { view, out, press } = setup();
    press('ACCELERATE');
    for (let i = 0; i < 9; i++) press('ACCELERATE');
    expect(out.counts).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(view.calls).toContain('wiggle');
    expect(out.said.at(-1)).toBe('trainFull');
  });

  it('B retire le dernier wagon (le nombre reste affiché), puis revient aux locos', () => {
    const { view, out, press } = setup({ loco: 'steam', wagons: [{ kind: 'logs', color: 'sky' }] });
    press('ACCELERATE');
    press('BRAKE');
    expect(out.pops).toBe(1);
    expect(view.train?.wagons).toEqual([]);
    press('BRAKE');
    expect(view.calls.at(-1)).toBe('locoStep:0');
  });

  it('wagon-lettres : la lettre change sur l’étagère et la voix la dit', () => {
    const { view, out, press } = setup({ loco: 'steam', wagons: [] }, ['D', 'A']);
    press('ACCELERATE');
    for (let i = 0; i < 6; i++) press('JUNCTION_RIGHT');
    press('LIGHTS_ON');
    expect(view.shelf?.letter).toBe('A');
    expect(out.said.at(-1)).toBe('letter_A');
  });

  it('Y : « En route ! », le train sort, puis le dépôt se ferme avec le train composé', () => {
    const { depot, out, press } = setup();
    press('ACCELERATE');
    press('ACCELERATE');
    press('CAMERA');
    expect(out.said.at(-1)).toBe('letsgo');
    expect(depot.isOpen).toBe(true);
    // Pendant la sortie, les boutons ne font plus rien.
    expect(press('ACCELERATE')).toBe(true);
    depot.update(0.5);
    expect(out.done).toBeNull();
    depot.update(0.6);
    expect(out.done).toEqual({ loco: 'steam', wagons: [{ kind: 'passenger', color: 'tomato' }] });
    expect(depot.isOpen).toBe(false);
  });

  it('fermé, il ne consomme aucune action', () => {
    const { depot, press } = setup();
    press('CAMERA');
    depot.update(2);
    expect(depot.handle('ACCELERATE', 'press')).toBe(false);
  });
});

describe('DepotController — album d’autocollants (addendum 0.3 §7)', () => {
  it('Menu l’ouvre (pop), ←/→ tournent la page (clac), B le referme', () => {
    const { depot, out, press } = setup();
    press('DEPOT');
    expect(out.albums.at(-1)).toBe('friends');
    expect(out.pops).toBe(1);
    expect(depot.debugState.album).toBe(0);
    press('JUNCTION_RIGHT');
    expect(out.albums.at(-1)).toBe('places');
    expect(out.clacks).toBe(1);
    expect(depot.debugState.album).toBe(1);
    press('BRAKE');
    expect(out.albums.at(-1)).toBeNull();
    expect(depot.debugState.album).toBe(-1);
    expect(out.said).toEqual([]);
  });

  it('à la réouverture du dépôt, l’album est fermé', () => {
    const { depot, out, press } = setup();
    press('DEPOT');
    depot.open({ loco: 'steam', wagons: [] });
    expect(out.albums.at(-1)).toBeNull();
    expect(depot.debugState.album).toBe(-1);
  });
});

describe('DepotController — juke-box (addendum 0.6 §5 quinquies)', () => {
  it('dernière page : la musique désignée se voit, ↑/↓ la changent (tac), A la joue', () => {
    const { depot, out, press } = setup(undefined, [], [], ['forest_day', 'sea_night']);
    press('DEPOT');
    press('JUNCTION_LEFT');
    expect(out.albums.at(-1)).toBe('music');
    expect(depot.debugState.album).toBe(4);
    expect(out.selected.at(-1)).toBe('forest_night');
    const pops = out.pops;
    press('LIGHTS_OFF');
    press('LIGHTS_OFF');
    expect(out.selected.at(-1)).toBe('sea_night');
    expect(out.pops).toBe(pops + 2);
    press('ACCELERATE');
    expect(out.played.at(-1)).toBe('sea_night');
  });

  it('album refermé ou dépôt rouvert : le juke-box se tait', () => {
    const { depot, out, press } = setup(undefined, [], [], ['depot']);
    // Entrée par la droite, sur la berceuse (pas entendue) : ← désigne le dépôt.
    press('DEPOT');
    press('JUNCTION_LEFT');
    press('JUNCTION_LEFT');
    press('ACCELERATE');
    expect(out.played.at(-1)).toBe('depot');
    press('BRAKE');
    expect(out.played.at(-1)).toBeNull();
    press('DEPOT');
    press('JUNCTION_LEFT');
    press('JUNCTION_LEFT');
    press('ACCELERATE');
    expect(out.played.at(-1)).toBe('depot');
    depot.open({ loco: 'steam', wagons: [] });
    expect(out.played.at(-1)).toBeNull();
  });
});

describe('DepotController — sifflet canard et chapeau du conducteur (surprises)', () => {
  it('le chapeau choisi se voit sur la loco et est gardé', () => {
    const { view, out, press } = setup(undefined, [], ['hats']);
    expect(view.hat).toBe('none');
    press('LIGHTS_ON');
    expect(view.hat).toBe('topHat');
    expect(out.looks.at(-1)).toEqual({ whistle: 'normal', hat: 'topHat' });
    expect(out.pops).toBe(1);
  });

  it('le canard : X siffle en canard et le choix est gardé', () => {
    const { out, press } = setup(undefined, [], ['duckWhistle']);
    press('WHISTLE');
    expect(out.variants).toEqual(['duck']);
    expect(out.looks.at(-1)).toEqual({ whistle: 'duck', hat: 'none' });
  });
});

describe('DepotController — au doigt (addendum 0.8 C)', () => {
  const tap = { kind: 'tap', click: { x: 0, y: 0, pixelX: 0.01, pixelY: 0.01 } } as const;

  it('la loco de devant touchée est choisie : vaut Avancer (la session commence)', () => {
    const { depot, view } = setup();
    view.under = { type: 'loco', loco: 'steam' };
    expect(depot.touch(tap)).toBe(true);
    expect(view.calls.at(-1)).toBe('trainStep');
    view.under = null;
    expect(depot.touch(tap)).toBe(false);
  });

  it('un glissé tourne la plaque ; la loco siffle en arrivant (ne vaut pas Avancer)', () => {
    const { depot, view, out } = setup();
    expect(depot.touch({ kind: 'swipe', dir: -1 })).toBe(false);
    expect(view.calls.at(-1)).toBe('loco:1');
    expect(out.whistles).toEqual(['diesel']);
  });

  it('un wagon touché : clac, chiffre, voix ; la main d’aide ne revient plus', () => {
    const { depot, view, out, press } = setup();
    press('ACCELERATE');
    expect(depot.shelfShown).toBe(true);
    expect(depot.shelfHand(2)).toEqual({ x: 0.2, y: -0.8 });
    expect(depot.shelfUsed).toBe(false);
    view.under = { type: 'shelf', slot: 1 };
    expect(depot.touch(tap)).toBe(true);
    expect(depot.shelfUsed).toBe(true);
    expect(out.clacks).toBe(1);
    expect(out.counts).toEqual([1]);
    expect(view.train?.wagons).toHaveLength(1);
  });

  it('un pot touché repeint le dernier wagon, la voix dit la couleur', () => {
    const { depot, view, out, press } = setup({ loco: 'steam', wagons: [{ kind: 'cars', color: 'sky' }] });
    press('ACCELERATE');
    expect(depot.paintable).toBe('sky');
    expect(depot.touch({ kind: 'pick', key: 'paint:tomato' })).toBe(false);
    expect(view.train?.wagons).toEqual([{ kind: 'cars', color: 'tomato' }]);
    expect(out.said.at(-1)).toBe(COLOR_LINE.tomato);
    expect(depot.touch({ kind: 'pick', key: 'paint:nope' })).toBe(false);
  });

  it('une lettre de la rangée touchée va sur le dernier wagon, la voix dit la lettre', () => {
    const wagon = { kind: 'letters', color: 'sky', letter: 'D' } as const;
    const { depot, view, out, press } = setup({ loco: 'steam', wagons: [wagon] }, ['D', 'A']);
    press('ACCELERATE');
    expect(depot.letterRow).toEqual({ letters: ['D', 'A'], current: 'D' });
    expect(depot.touch({ kind: 'pick', key: 'letter:A' })).toBe(false);
    expect(view.train?.wagons).toEqual([{ ...wagon, letter: 'A' }]);
    expect(out.said.at(-1)).toBe('letter_A');
  });

  it('pendant la sortie, plus rien ne répond au doigt ; l’étagère et les pots se cachent', () => {
    const wagon = { kind: 'letters', color: 'sky', letter: 'D' } as const;
    const { depot, view, press } = setup({ loco: 'steam', wagons: [wagon] }, ['D']);
    press('ACCELERATE');
    press('CAMERA');
    expect(depot.paintable).toBeNull();
    expect(depot.letterRow).toBeNull();
    expect(depot.shelfShown).toBe(false);
    expect(depot.shelfHand(0)).toBeNull();
    view.under = { type: 'shelf', slot: 0 };
    expect(depot.touch(tap)).toBe(false);
  });

  it('album au doigt : un onglet ouvre sa page, hors de la page il se ferme', () => {
    const { depot, out, press } = setup();
    press('DEPOT');
    depot.touch({ kind: 'pick', key: 'page:sky' });
    expect(out.albums.at(-1)).toBe('sky');
    depot.touch({ kind: 'pick', key: 'close' });
    expect(out.albums.at(-1)).toBeNull();
  });
});
