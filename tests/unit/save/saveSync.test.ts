import { describe, expect, it } from 'vitest';
import { SaveStore } from '../../../src/save/SaveStore';
import { SaveSync, type SaveOverrides } from '../../../src/save/SaveSync';
import type { TrainConfig } from '../../../src/train/catalog';

const none: SaveOverrides = {
  name: null,
  copilot: null,
  controls: null,
  locale: null,
  rainbowTrack: false,
  wagons: null,
  letters: null,
};

/** Sauvegarde en mémoire, sans écriture différée. */
function sync(overrides: Partial<SaveOverrides> = {}): SaveSync {
  const store = new SaveStore(null, { schedule: () => () => undefined });
  return new SaveSync(store, { ...none, ...overrides });
}

describe('SaveSync — la partie et sa sauvegarde', () => {
  it('prénom : `?name=` prime jusqu’au premier changement dans le menu parent', () => {
    const s = sync({ name: 'Zoé' });
    expect(s.playerName).toBe('Zoé');
    expect(s.album.nameSlots).toEqual(['Z', 'O', 'E']);
    s.setPlayerName('Léo');
    expect(s.playerName).toBe('Léo');
    expect(s.data.settings.playerName).toBe('Léo');
    expect(s.album.nameSlots).toEqual(['L', 'E', 'O']);
  });

  it('lettres attrapées : l’album est sauvegardé', () => {
    const s = sync({ name: 'Léo' });
    s.album.collect('L');
    expect(s.data.progress.nameLetters).toEqual([]);
    s.saveLetters();
    expect(s.data.progress.nameLetters).toEqual(['L']);
  });

  it('langue : `?lang=` prime sans être écrite, jusqu’au choix du menu parent', () => {
    const s = sync({ locale: 'en' });
    expect(s.locale).toBe('en');
    expect(s.data.settings.locale).toBeNull();
    s.setLocale('fr');
    expect(s.locale).toBe('fr');
    expect(s.data.settings.locale).toBe('fr');
    s.setLocale(null);
    expect(s.locale).toBeNull();
  });

  it('`?letters=` : offertes au dépôt, sans remplir l’album', () => {
    const s = sync({ letters: ['A', 'B'] });
    expect(s.depotLetters).toEqual(['A', 'B']);
    expect(s.album.collected()).toEqual([]);
    const plain = sync({ name: 'Léo' });
    plain.album.collect('L');
    expect(plain.depotLetters).toEqual(['L']);
  });

  it('copilote : `?copilot=` prime jusqu’au premier changement dans le menu parent', () => {
    const s = sync({ copilot: 'keyboard' });
    expect(s.copilotDevice).toBe('keyboard');
    s.setCopilot('pad2');
    expect(s.copilotDevice).toBe('pad2');
    expect(s.data.settings.copilot).toBe('pad2');
  });

  it('commandes : `?controls=` prime sur la sauvegarde, sans l’écrire (0.8)', () => {
    expect(sync().controls).toBe('auto');
    const s = sync({ controls: 'touch' });
    expect(s.controls).toBe('touch');
    expect(s.data.settings.controls).toBe('auto');
  });

  it('commandes : le menu parent les sauvegarde, et son choix prime sur `?controls=` (0.8 C)', () => {
    const s = sync({ controls: 'touch' });
    s.setControls('classic');
    expect(s.controls).toBe('classic');
    expect(s.data.settings.controls).toBe('classic');
  });

  it('stockage protégé : demandé au lancement, son état gardé pour le menu parent (0.8)', async () => {
    const s = sync();
    expect(s.persistence).toBe('pending');
    await s.protect({ persisted: async () => false, persist: async () => true });
    expect(s.persistence).toBe('persisted');
  });

  it('voie arc-en-ciel : choix du menu, `?unlock=` ou déblocage', () => {
    expect(sync().rainbowChoice).toBe(false);
    expect(sync({ rainbowTrack: true }).rainbowChoice).toBe(true);
    const s = sync();
    s.persistUnlocked(['hats', 'rainbowTrack']);
    expect(s.data.progress.unlocked).toEqual(['hats', 'rainbowTrack']);
    expect(s.data.settings.rainbowTrack).toBe(true);
    expect(s.rainbowChoice).toBe(true);
    s.setRainbowTrack(false);
    expect(s.rainbowChoice).toBe(false);
    expect(s.data.settings.rainbowTrack).toBe(false);
  });

  it('un autre déblocage ne touche pas à la voie arc-en-ciel', () => {
    const s = sync();
    s.persistUnlocked(['hats']);
    expect(s.rainbowChoice).toBe(false);
    expect(s.data.settings.rainbowTrack).toBe(false);
  });

  it('autocollants gagnés : ajoutés dans l’ordre, jamais en double', () => {
    const s = sync();
    s.persistStickers(['cow', 'rain']);
    s.persistStickers(['rain', 'owl']);
    expect(s.data.progress.stickers).toEqual(['cow', 'rain', 'owl']);
  });

  it('musiques entendues (juke-box) : chacune notée une fois', () => {
    const s = sync();
    s.musicHeard('depot');
    s.musicHeard('forest_day');
    s.musicHeard('depot');
    expect(s.data.progress.heardMusic).toEqual(['depot', 'forest_day']);
  });

  it('biomes traversés : chacun noté une fois', () => {
    const s = sync();
    s.biomeEntered('countryside');
    s.biomeEntered('countryside');
    s.biomeEntered('forest');
    s.biomeEntered('countryside');
    expect(s.data.progress.biomesSeen).toEqual(['countryside', 'forest']);
  });

  it('compteurs de progression : sifflets, gares, nuits', () => {
    const s = sync();
    s.countWhistle();
    s.countWhistle();
    s.countStation();
    s.countNight();
    const p = s.data.progress;
    expect([p.whistles, p.stations, p.nights]).toEqual([2, 1, 1]);
  });

  it('train et tenue du conducteur : copiés à la sauvegarde', () => {
    const s = sync();
    const config: TrainConfig = {
      loco: 'diesel',
      wagons: [
        { kind: 'cattle', color: 'sky' },
        { kind: 'letters', color: 'sun', letter: 'L' },
      ],
    };
    s.saveTrain(config);
    expect(s.data.train).toEqual(config);
    expect(s.data.train.wagons[0]).not.toBe(config.wagons[0]);
    s.saveLook({ whistle: 'duck', hat: 'none' });
    expect(s.data.look).toEqual({ whistle: 'duck', hat: 'none' });
  });

  it('`?wagons=` : la composition vaut pour la partie, la sauvegarde ne change pas', () => {
    const saved = sync().data.train;
    const s = sync({ wagons: [{ kind: 'cars', color: 'sky' }] });
    expect(s.train).toEqual({ loco: saved.loco, wagons: [{ kind: 'cars', color: 'sky' }] });
    // Recomposé au dépôt : gardé pour la partie, jamais écrit.
    const depot: TrainConfig = { loco: 'tram', wagons: [{ kind: 'cattle', color: 'sun' }] };
    s.saveTrain(depot);
    expect(s.train).toEqual(depot);
    expect(s.data.train).toEqual(saved);
    // Sans surcharge, `train` est la sauvegarde.
    const plain = sync();
    plain.saveTrain(depot);
    expect(plain.train).toEqual(depot);
  });

  it('réglages du menu parent', () => {
    const s = sync();
    s.setVolume('music', 0.2);
    s.setSessionMinutes(20);
    s.setTimeMode('day');
    expect(s.data.settings.volumes.music).toBe(0.2);
    expect(s.data.settings.sessionMinutes).toBe(20);
    expect(s.data.settings.timeMode).toBe('day');
    s.setAutoUnlock('nextMorning');
    expect(s.data.settings.autoUnlock).toBe('nextMorning');
  });

  it('session et verrou : écrits tout de suite (un F5 juste après les retrouve)', () => {
    const written = new Map<string, string>();
    const storage = {
      getItem: (k: string) => written.get(k) ?? null,
      setItem: (k: string, v: string) => void written.set(k, v),
      removeItem: (k: string) => void written.delete(k),
    };
    // L'écriture différée ne se déclenche jamais : seule l'écriture immédiate compte.
    const store = new SaveStore(storage, { schedule: () => () => undefined });
    const s = new SaveSync(store, none);
    s.setSession({ state: 'running', startedAt: 0, endsAt: 600_000 });
    expect(new SaveStore(storage).data.session).toEqual({
      state: 'running',
      startedAt: 0,
      endsAt: 600_000,
    });
    s.setSession({ state: 'locked', since: 600_000 });
    expect(new SaveStore(storage).data.session).toEqual({ state: 'locked', since: 600_000 });
  });
});
