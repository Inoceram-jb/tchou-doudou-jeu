import { LetterAlbum } from '../edu/LetterAlbum';
import type { Locale } from '../i18n/locale';
import type { BindingsSettings } from '../input/bindingSettings';
import type { StickerId } from '../stickers/catalog';
import type { TrainConfig, WagonConfig } from '../train/catalog';
import type { BiomeId } from '../world/biomeIds';
import type {
  AutoUnlock,
  ControlsSetting,
  CopilotDevice,
  DriverLook,
  SaveData,
  SessionMinutes,
  SessionRecord,
  TimeMode,
  Volumes,
} from './schema';
import { requestPersistence, type Persistence, type PersistentStorage } from './persistence';
import type { SaveStore } from './SaveStore';

/** Réglages imposés par l'URL (recette), jusqu'au premier changement dans le menu parent. */
export interface SaveOverrides {
  /** `?name=` */
  readonly name: string | null;
  /** `?copilot=` */
  readonly copilot: CopilotDevice | null;
  /** `?controls=` (jamais sauvegardé) */
  readonly controls: ControlsSetting | null;
  /** `?lang=` (jamais sauvegardé) */
  readonly locale: Locale | null;
  /** `?unlock=rainbowTrack` (ou `all`) : la voie arc-en-ciel est voulue. */
  readonly rainbowTrack: boolean;
  /** `?wagons=` : les wagons du train pour la partie (jamais sauvegardés). */
  readonly wagons: readonly WagonConfig[] | null;
  /** `?letters=` : les lettres du wagon-lettres au dépôt (ni l'album, ni la sauvegarde). */
  readonly letters: readonly string[] | null;
}

/**
 * La partie et sa sauvegarde : toute écriture passe par ici (réglages, progression, train),
 * avec le prénom, l'album de lettres et le copilote du moment (l'URL peut les imposer).
 */
export class SaveSync {
  private nameOverride: string | null;
  private copilotOverride: CopilotDevice | null;
  private controlsOverride: ControlsSetting | null;
  private localeOverride: Locale | null;
  private persistenceValue: Persistence = 'pending';
  private rainbowChoiceValue: boolean;
  /** Train de la partie quand `?wagons=` l'impose : il remplace la sauvegarde sans l'écrire. */
  private trainOverride: TrainConfig | null;
  private albumValue: LetterAlbum;
  private lastBiome: BiomeId | null = null;

  constructor(
    private readonly store: SaveStore,
    private readonly overrides: SaveOverrides,
  ) {
    this.nameOverride = overrides.name;
    this.copilotOverride = overrides.copilot;
    this.controlsOverride = overrides.controls;
    this.localeOverride = overrides.locale;
    this.rainbowChoiceValue = store.data.settings.rainbowTrack || overrides.rainbowTrack;
    this.trainOverride = overrides.wagons && {
      loco: store.data.train.loco,
      wagons: overrides.wagons,
    };
    this.albumValue = this.makeAlbum();
  }

  /** Le train de la partie : la sauvegarde, ou celui de `?wagons=`. */
  get train(): TrainConfig {
    return this.trainOverride ?? this.store.data.train;
  }

  /** Lettres offertes au wagon-lettres : celles de l'album, ou celles de `?letters=`. */
  get depotLetters(): readonly string[] {
    return this.overrides.letters ?? this.albumValue.collected();
  }

  get data(): Readonly<SaveData> {
    return this.store.data;
  }

  /** Albums de lettres (GDD §10.2), recalculés quand le prénom change. */
  get album(): LetterAlbum {
    return this.albumValue;
  }

  /** Prénom de l'enfant (jamais codé en dur : menu parent, vide par défaut). */
  get playerName(): string {
    return this.nameOverride ?? this.store.data.settings.playerName;
  }

  /** Périphérique du copilote : `?copilot=` (recette), sinon le menu parent. */
  get copilotDevice(): CopilotDevice {
    return this.copilotOverride ?? this.store.data.settings.copilot;
  }

  /** La sauvegarde est-elle à l'abri du ménage du navigateur (addendum 0.8 §1) ? */
  get persistence(): Persistence {
    return this.persistenceValue;
  }

  /** Au lancement : demande au navigateur de garder la sauvegarde. */
  async protect(storage: PersistentStorage | undefined): Promise<void> {
    this.persistenceValue = await requestPersistence(storage);
  }

  /** Commandes (addendum 0.8) : `?controls=` pour la partie, sinon le menu parent. */
  get controls(): ControlsSetting {
    return this.controlsOverride ?? this.store.data.settings.controls;
  }

  /** Langue choisie (addendum 1.0) : `?lang=` pour la partie, sinon le menu parent ; `null` : auto. */
  get locale(): Locale | null {
    return this.localeOverride ?? this.store.data.settings.locale;
  }

  /** Voie arc-en-ciel voulue (menu parent ; mise en route au déblocage et avec `?unlock=`). */
  get rainbowChoice(): boolean {
    return this.rainbowChoiceValue;
  }

  /** Nouveau prénom (menu parent) : sauvegardé, puis l'album est recalculé. */
  setPlayerName(name: string): void {
    this.store.update((d) => {
      d.settings.playerName = name;
    });
    this.nameOverride = null;
    this.albumValue = this.makeAlbum();
  }

  /** Ballon-lettre attrapé : l'album est sauvegardé. */
  saveLetters(): void {
    const saved = this.albumValue.save();
    this.store.update((d) => {
      d.progress.nameLetters = saved.nameLetters;
      d.progress.alphabet = saved.alphabet;
    });
  }

  /** Menu parent : commandes (auto, au doigt, manette et clavier) ; prime sur `?controls=`. */
  setControls(setting: ControlsSetting): void {
    this.store.update((d) => {
      d.settings.controls = setting;
    });
    this.controlsOverride = null;
  }

  /** Menu parent : langue (`null` : celle du navigateur) ; prime sur `?lang=`. */
  setLocale(locale: Locale | null): void {
    this.store.update((d) => {
      d.settings.locale = locale;
    });
    this.localeOverride = null;
  }

  /** Menu parent : nouveau périphérique du copilote. */
  setCopilot(device: CopilotDevice): void {
    this.store.update((d) => {
      d.settings.copilot = device;
    });
    this.copilotOverride = null;
  }

  /** Menu parent : voie arc-en-ciel (une fois débloquée). */
  setRainbowTrack(on: boolean): void {
    this.rainbowChoiceValue = on;
    this.store.update((d) => {
      d.settings.rainbowTrack = on;
    });
  }

  setVolume(key: keyof Volumes, value: number): void {
    this.store.update((d) => {
      d.settings.volumes[key] = value;
    });
  }

  setSessionMinutes(minutes: SessionMinutes): void {
    this.store.update((d) => {
      d.settings.sessionMinutes = minutes;
    });
  }

  setTimeMode(mode: TimeMode): void {
    this.store.update((d) => {
      d.settings.timeMode = mode;
    });
  }

  /** Menu parent : touches de J1 (addendum 0.2 §7). */
  setBindings(bindings: BindingsSettings): void {
    this.store.update((d) => {
      d.settings.bindings = bindings;
    });
  }

  setAutoUnlock(mode: AutoUnlock): void {
    this.store.update((d) => {
      d.settings.autoUnlock = mode;
    });
  }

  /** Session commencée, verrouillée ou libérée : écrite tout de suite (F5, PWA fermée). */
  setSession(record: SessionRecord): void {
    this.store.update((d) => {
      d.session = record;
    });
    this.store.flush();
  }

  /** Surprises débloquées ; la voie arc-en-ciel se met en route à son déblocage. */
  persistUnlocked(ids: readonly string[]): void {
    this.store.update((d) => {
      d.progress.unlocked.push(...ids);
      // Le parent peut l'enlever ensuite dans le menu.
      if (ids.includes('rainbowTrack')) d.settings.rainbowTrack = true;
      if (ids.includes('rainbowTrack')) this.rainbowChoiceValue = true;
    });
  }

  /** Autocollants gagnés (addendum 0.3 §6) : gardés pour toujours, chacun une fois. */
  persistStickers(ids: readonly StickerId[]): void {
    this.store.update((d) => {
      for (const id of ids) if (!d.progress.stickers.includes(id)) d.progress.stickers.push(id);
    });
  }

  /** Le train sorti du hangar (sous `?wagons=`, gardé pour la partie seulement). */
  saveTrain(config: TrainConfig): void {
    if (this.trainOverride) {
      this.trainOverride = config;
      return;
    }
    this.store.update((d) => {
      d.train = { loco: config.loco, wagons: config.wagons.map((w) => ({ ...w })) };
    });
  }

  /** Sifflet et chapeau choisis au dépôt. */
  saveLook(look: DriverLook): void {
    this.store.update((d) => {
      d.look = { ...look };
    });
  }

  /** Coups de sifflet cumulés (50 : le sifflet canard, GDD §12). */
  countWhistle(): void {
    this.store.update((d) => {
      d.progress.whistles++;
    });
  }

  countStation(): void {
    this.store.update((d) => {
      d.progress.stations++;
    });
  }

  /** Une nuit entière vécue (surprise, GDD §12). */
  countNight(): void {
    this.store.update((d) => {
      d.progress.nights++;
    });
  }

  /** Musique entendue 30 s (juke-box) : chacune n'est notée qu'une fois. */
  musicHeard(key: string): void {
    if (this.store.data.progress.heardMusic.includes(key)) return;
    this.store.update((d) => {
      d.progress.heardMusic.push(key);
    });
  }

  /** Biome sous la loco : chacun n'est noté qu'une fois. */
  biomeEntered(biome: BiomeId): void {
    if (biome === this.lastBiome) return;
    this.lastBiome = biome;
    if (this.store.data.progress.biomesSeen.includes(biome)) return;
    this.store.update((d) => {
      d.progress.biomesSeen.push(biome);
    });
  }

  flush(): void {
    this.store.flush();
  }

  reset(): void {
    this.store.reset();
  }

  private makeAlbum(): LetterAlbum {
    const p = this.store.data.progress;
    return new LetterAlbum(this.playerName, p.nameLetters, p.alphabet);
  }
}
