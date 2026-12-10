import { describe, expect, it } from 'vitest';
import {
  defaultSave,
  MAX_NAME_LENGTH,
  RECORDED_NAME,
  SAVE_KEY,
  SCHEMA_VERSION,
} from '../../../src/save/schema';
import { migrate } from '../../../src/save/migrations';
import { SaveStore, type StorageLike } from '../../../src/save/SaveStore';
import { DEFAULT_WAGON_COLOR, MAX_WAGONS } from '../../../src/train/catalog';

/** Stockage en mémoire qui peut simuler les pannes de `localStorage`. */
class FakeStorage implements StorageLike {
  readonly map = new Map<string, string>();
  failRead = false;
  failWrite = false;
  writes = 0;
  getItem(key: string): string | null {
    if (this.failRead) throw new Error('SecurityError');
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrite) throw new Error('QuotaExceededError');
    this.writes++;
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

/** Minuterie manuelle pour l'écriture différée. */
function manualTimer() {
  let pending: (() => void) | null = null;
  return {
    schedule: (fn: () => void) => {
      pending = fn;
      return () => (pending = null);
    },
    fire: () => {
      const fn = pending;
      pending = null;
      fn?.();
    },
    get pending() {
      return pending !== null;
    },
  };
}

describe('Sauvegarde : lecture défensive et migrations (GDD §14)', () => {
  it('rien en stockage ⇒ état par défaut', () => {
    expect(migrate(null)).toEqual(defaultSave());
    expect(migrate(undefined)).toEqual(defaultSave());
  });

  it('JSON corrompu ou de mauvais type ⇒ état par défaut, jamais d’exception', () => {
    for (const raw of ['{pas du json', '42', '"texte"', '[]', 'null']) {
      const storage = new FakeStorage();
      storage.map.set(SAVE_KEY, raw);
      expect(() => new SaveStore(storage)).not.toThrow();
      expect(new SaveStore(storage).data).toEqual(defaultSave());
    }
  });

  it('un champ invalide prend sa valeur par défaut, les autres sont gardés', () => {
    const data = migrate({
      schemaVersion: SCHEMA_VERSION,
      settings: { playerName: 'Léa', volumes: { master: 'fort', music: 0.3 } },
      train: {
        loco: 'fusée',
        wagons: [
          { kind: 'cattle', color: 'violet' },
          { kind: 'licorne', color: 'sky' },
          { kind: 'tank', color: 'rose' },
          { kind: 'letters', color: 'sun', letter: 'D' },
        ],
      },
      progress: { whistles: -3, stations: 4 },
    });
    const d = defaultSave();
    expect(data.settings.playerName).toBe('Léa');
    expect(data.settings.volumes.master).toBe(d.settings.volumes.master);
    expect(data.settings.volumes.music).toBe(0.3);
    expect(data.train.loco).toBe(d.train.loco);
    // Wagons inconnus écartés, couleur invalide remplacée.
    expect(data.train.wagons).toEqual([
      { kind: 'cattle', color: 'violet' },
      { kind: 'tank', color: DEFAULT_WAGON_COLOR },
      { kind: 'letters', color: 'sun', letter: 'D' },
    ]);
    expect(data.progress.whistles).toBe(0);
    expect(data.progress.stations).toBe(4);
  });

  it('jamais plus de 8 wagons, prénom borné, vide = sans prénom', () => {
    const wagons = Array.from({ length: 12 }, () => ({ kind: 'logs', color: 'tomato' }));
    const data = migrate({
      schemaVersion: SCHEMA_VERSION,
      settings: { playerName: '   ' },
      train: { loco: 'tram', wagons },
    });
    expect(data.train.wagons).toHaveLength(MAX_WAGONS);
    expect(data.train.loco).toBe('tram');
    expect(data.settings.playerName).toBe('');
    expect(migrate({ settings: { playerName: 'x'.repeat(80) } }).settings.playerName).toHaveLength(
      24,
    );
  });

  it('album du prénom : lettres dans l’ordre, doublons gardés (ANNA) ; album 2 sans doublon', () => {
    const save = migrate({
      progress: { nameLetters: ['A', 'N', 'N', 'a', 7, 'A'], alphabet: ['B', 'B', 'Q', 'zz'] },
    });
    expect(save.progress.nameLetters).toEqual(['A', 'N', 'N', 'A']);
    expect(save.progress.alphabet).toEqual(['B', 'Q']);
    const long = migrate({ progress: { nameLetters: Array.from({ length: 60 }, () => 'A') } });
    expect(long.progress.nameLetters).toHaveLength(MAX_NAME_LENGTH * 2);
  });

  it('une sauvegarde sans version (ancienne) est reprise au mieux', () => {
    const data = migrate({ train: { loco: 'diesel', wagons: [] } });
    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(data.train.loco).toBe('diesel');
    expect(data.train.wagons).toEqual([]);
  });

  it('minuteur de session : 15 min par défaut (retour de recette M7)', () => {
    expect(defaultSave().settings.sessionMinutes).toBe(15);
    expect(migrate({}).settings.sessionMinutes).toBe(15);
  });

  it('heure du jour : « toujours la nuit » relue telle quelle, une valeur inconnue revient au cycle', () => {
    const at = (timeMode: unknown) =>
      migrate({ schemaVersion: SCHEMA_VERSION, settings: { timeMode } }).settings.timeMode;
    expect(at('night')).toBe('night');
    expect(at('day')).toBe('day');
    expect(at('dusk')).toBe('cycle');
  });

  it('une ancienne sauvegarde sans minuteur (0, l’ancien défaut) passe à 15 min, une seule fois', () => {
    const old = migrate({ schemaVersion: 1, settings: { sessionMinutes: 0, playerName: 'Léa' } });
    expect(old.settings.sessionMinutes).toBe(15);
    expect(old.settings.playerName).toBe('Léa');
    expect(
      migrate({ schemaVersion: 1, settings: { sessionMinutes: 20 } }).settings.sessionMinutes,
    ).toBe(20);
    // Désactivé par le parent depuis : on ne revient pas dessus.
    expect(
      migrate({ schemaVersion: SCHEMA_VERSION, settings: { sessionMinutes: 0 } }).settings
        .sessionMinutes,
    ).toBe(0);
  });

  it('0.9 : nouvelle partie sans prénom ; une ancienne sauvegarde garde le sien', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(7);
    expect(defaultSave().settings.playerName).toBe('');
    expect(migrate(null).settings.playerName).toBe('');
    expect(migrate({ train: { loco: 'diesel' } }).settings.playerName).toBe('');
    const before = (settings: Record<string, unknown>) =>
      migrate({ schemaVersion: 6, settings }).settings.playerName;
    expect(before({ playerName: 'Léa' })).toBe('Léa');
    expect(before({ playerName: RECORDED_NAME })).toBe(RECORDED_NAME);
    // Avant la 0.9, un prénom absent ou vide valait l'ancien défaut : il le garde.
    expect(before({})).toBe(RECORDED_NAME);
    expect(before({ playerName: '  ' })).toBe(RECORDED_NAME);
    expect(migrate({ settings: { playerName: 7 } }).settings.playerName).toBe(RECORDED_NAME);
    // Depuis, un prénom vidé par le parent reste vide.
    expect(migrate({ schemaVersion: 7, settings: { playerName: '' } }).settings.playerName).toBe('');
  });

  it('0.8 : commandes auto par défaut, tactile ou manette-clavier relues, valeur inconnue → auto', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(6);
    expect(defaultSave().settings.controls).toBe('auto');
    expect(migrate({ schemaVersion: 5, settings: { playerName: 'Léa' } }).settings.controls).toBe(
      'auto',
    );
    const at = (controls: unknown) =>
      migrate({ schemaVersion: SCHEMA_VERSION, settings: { controls } }).settings.controls;
    expect(at('touch')).toBe('touch');
    expect(at('classic')).toBe('classic');
    expect(at('souris')).toBe('auto');
  });

  it('M7 : chapeau du conducteur et voie arc-en-ciel lus prudemment (défaut : rien)', () => {
    expect(migrate({}).look).toEqual({ whistle: 'normal', hat: 'none' });
    expect(migrate({}).settings.rainbowTrack).toBe(false);
    const data = migrate({
      look: { whistle: 'duck', hat: 'crown' },
      settings: { rainbowTrack: true },
    });
    expect(data.look).toEqual({ whistle: 'duck', hat: 'crown' });
    expect(data.settings.rainbowTrack).toBe(true);
    expect(migrate({ look: { hat: 'sombrero' }, settings: { rainbowTrack: 'oui' } })).toMatchObject(
      {
        look: { hat: 'none' },
        settings: { rainbowTrack: false },
      },
    );
  });

  it('0.1.1 : session en cours, verrou et déverrouillage automatique lus prudemment', () => {
    expect(migrate({}).session).toEqual({ state: 'idle' });
    expect(migrate({}).settings.autoUnlock).toBe('never');
    const running = { state: 'running', startedAt: 1_000, endsAt: 601_000 };
    expect(migrate({ session: running }).session).toEqual(running);
    expect(migrate({ session: { state: 'locked', since: 5_000 } }).session).toEqual({
      state: 'locked',
      since: 5_000,
    });
    expect(migrate({ settings: { autoUnlock: 'nextMorning' } }).settings.autoUnlock).toBe(
      'nextMorning',
    );
    const invalid: unknown[] = [
      { state: 'running' },
      { state: 'running', startedAt: 10, endsAt: 5 },
      { state: 'running', startedAt: Number.NaN, endsAt: 5 },
      { state: 'locked', since: 'hier' },
      { state: 'paused' },
      'locked',
      null,
    ];
    for (const session of invalid) expect(migrate({ session }).session).toEqual({ state: 'idle' });
    expect(migrate({ settings: { autoUnlock: 'always' } }).settings.autoUnlock).toBe('never');
  });

  it('0.2 (v3) : une sauvegarde v2 garde tout et reçoit des touches par défaut', () => {
    const v2 = {
      schemaVersion: 2,
      settings: { playerName: 'Léa', sessionMinutes: 0, copilot: 'pad2' },
      progress: { stations: 4 },
    };
    const data = migrate(v2);
    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(data.settings).toMatchObject({ playerName: 'Léa', sessionMinutes: 0, copilot: 'pad2' });
    expect(data.progress.stations).toBe(4);
    expect(data.settings.bindings).toEqual({ keyboard: {}, pads: {} });
    expect(defaultSave().settings.bindings).toEqual({ keyboard: {}, pads: {} });
  });

  it('0.2 (v3) : les touches choisies sont relues, une valeur invalide oubliée', () => {
    const bindings = {
      keyboard: { ACCELERATE: 'KeyW' },
      pads: { '054c:0268': { controls: { ACCELERATE: 'X', WHISTLE: 'A' }, glyphs: 'nintendo' } },
    };
    expect(migrate({ schemaVersion: 3, settings: { bindings } }).settings.bindings).toEqual(
      bindings,
    );
    expect(migrate({ schemaVersion: 3, settings: { bindings: 'oui' } }).settings.bindings).toEqual({
      keyboard: {},
      pads: {},
    });
  });

  it('0.3 (v4) : une sauvegarde v3 reçoit les autocollants déjà mérités, et garde tout', () => {
    const v3 = {
      schemaVersion: 3,
      progress: {
        biomesSeen: ['forest', 'countryside'],
        stations: 2,
        nights: 1,
        unlocked: ['hats'],
      },
    };
    const data = migrate(v3);
    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(data.progress.stickers).toEqual(['countryside', 'forest', 'station', 'night']);
    expect(data.progress).toMatchObject({ stations: 2, nights: 1, unlocked: ['hats'] });
    expect(defaultSave().progress.stickers).toEqual([]);
  });

  it('0.3 (v4) : rien de mérité, aucun autocollant (ni gare ni nuit à zéro)', () => {
    const data = migrate({ schemaVersion: 3, progress: { stations: 0, nights: 0 } });
    expect(data.progress.stickers).toEqual([]);
  });

  it('0.3 (v4) : les autocollants sont relus prudemment (inconnus oubliés, sans doublon)', () => {
    const progress = { stickers: ['cow', 'unicorn', 'cow', 3, 'rain'] };
    expect(migrate({ schemaVersion: 4, progress }).progress.stickers).toEqual(['cow', 'rain']);
    expect(migrate({ schemaVersion: 4, progress: { stickers: 'cow' } }).progress.stickers).toEqual(
      [],
    );
  });

  it('0.6 (v5) : une sauvegarde v4 reçoit les musiques déjà entendues (juke-box), et garde tout', () => {
    const v4 = {
      schemaVersion: 4,
      progress: { biomesSeen: ['sea'], nights: 0, stickers: ['cow'] },
    };
    const data = migrate(v4);
    expect(data.progress.heardMusic).toEqual(['sea_day', 'depot']);
    expect(data.progress.stickers).toEqual(['cow']);
    expect(defaultSave().progress.heardMusic).toEqual([]);
  });

  it('0.6 (v5) : les musiques entendues sont relues prudemment (inconnues oubliées, sans doublon)', () => {
    const progress = { heardMusic: ['depot', 'disco', 'depot', 7, 'sea_night'] };
    expect(migrate({ schemaVersion: 5, progress }).progress.heardMusic).toEqual([
      'depot',
      'sea_night',
    ]);
  });
});

describe('SaveStore : écriture différée et repli', () => {
  it('relit ce qui a été écrit (même loco, mêmes wagons)', () => {
    const storage = new FakeStorage();
    const a = new SaveStore(storage);
    a.update((d) => {
      d.train = { loco: 'express', wagons: [{ kind: 'toys', color: 'orange' }] };
    });
    a.flush();
    const b = new SaveStore(storage);
    expect(b.data.train).toEqual({ loco: 'express', wagons: [{ kind: 'toys', color: 'orange' }] });
  });

  it('regroupe les écritures rapprochées en une seule', () => {
    const storage = new FakeStorage();
    const timer = manualTimer();
    const store = new SaveStore(storage, { schedule: timer.schedule });
    for (let i = 0; i < 5; i++) store.update((d) => void d.progress.whistles++);
    expect(storage.writes).toBe(0);
    expect(timer.pending).toBe(true);
    timer.fire();
    expect(storage.writes).toBe(1);
    expect(JSON.parse(storage.map.get(SAVE_KEY)!).progress.whistles).toBe(5);
  });

  it('flush écrit tout de suite (page masquée) et annule l’écriture différée', () => {
    const storage = new FakeStorage();
    const timer = manualTimer();
    const store = new SaveStore(storage, { schedule: timer.schedule });
    store.update((d) => void (d.settings.playerName = 'Zoé'));
    store.flush();
    expect(storage.writes).toBe(1);
    expect(timer.pending).toBe(false);
    store.flush();
    expect(storage.writes).toBe(1);
  });

  it('stockage indisponible ou plein : le jeu continue en mémoire, sans exception', () => {
    const storage = new FakeStorage();
    storage.failRead = true;
    storage.failWrite = true;
    const store = new SaveStore(storage);
    expect(store.data).toEqual(defaultSave());
    store.update((d) => void (d.train = { loco: 'mountain', wagons: [] }));
    expect(() => store.flush()).not.toThrow();
    expect(store.data.train.loco).toBe('mountain');
    expect(new SaveStore(null).data).toEqual(defaultSave());
  });

  it('les données lues ne peuvent pas être modifiées sans passer par update', () => {
    const store = new SaveStore(new FakeStorage());
    expect(Object.isFrozen(store.data)).toBe(true);
    expect(Object.isFrozen(store.data.train.wagons)).toBe(true);
  });

  it('reset revient à l’état par défaut et l’écrit', () => {
    const storage = new FakeStorage();
    const store = new SaveStore(storage);
    store.update((d) => void (d.progress.stations = 9));
    store.reset();
    expect(store.data).toEqual(defaultSave());
    expect(JSON.parse(storage.map.get(SAVE_KEY)!).progress.stations).toBe(0);
  });
});
