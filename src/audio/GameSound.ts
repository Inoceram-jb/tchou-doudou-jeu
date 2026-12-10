import type { GameBus } from '../core/events';
import type { Volumes } from '../save/schema';
import type { VehiclePose } from '../train/Consist';
import type { Train } from '../train/Train';
import type { BiomeId } from '../world/biomeIds';
import { AnimalChorus } from './AnimalChorus';
import type { AudioManager } from './AudioManager';
import { MusicListening } from './jukebox';
import { mixLevels, MusicDirector, type MusicWish } from './music';
import { MUSIC_TRACKS } from './musicFiles';
import { RailRhythm } from './RailRhythm';

/** Une voix dont le volume suit le mixage (synthèse vocale, répliques enregistrées). */
interface VoiceVolume {
  volume: number;
}

/**
 * Le son du jeu autour de l'`AudioManager` : musique du moment et mixage, rythme des rails et
 * tacs d'attelage, cris des animaux (sifflet, clic du copilote).
 */
export class GameSound {
  /** Musique : piste du moment (biome, heure, dépôt), mixage selon les volumes et la voix. */
  private readonly director = new MusicDirector(MUSIC_TRACKS);
  private readonly wish: {
    scene: MusicWish['scene'];
    biome: BiomeId;
    night: boolean;
    jukebox: string | null;
  } = { scene: 'depot', biome: 'countryside', night: false, jukebox: null };
  private trackValue: string | null = null;
  /** Musiques entendues 30 s (juke-box) ; `onHeard` note chaque nouvelle. */
  private listening = new MusicListening([]);
  private onHeard: (key: string) => void = () => undefined;
  /** Piste choisie au juke-box du dépôt, ou `null`. */
  jukebox: string | null = null;
  private mixVolumes: Volumes | null = null;
  private mixDucked = false;
  private readonly rhythm = new RailRhythm();
  private readonly chorus = new AnimalChorus();

  constructor(
    private readonly audio: AudioManager,
    private readonly voices: readonly VoiceVolume[],
    /** Horloge des sons (s) : temps réel, pour la limite de répétition des cris. */
    private readonly clock: () => number,
  ) {}

  /** Piste jouée en ce moment (e2e). */
  get track(): string | null {
    return this.trackValue;
  }

  /** Musiques déjà entendues (sauvegarde), et où noter celles qui le deviennent. */
  listenMusic(heard: readonly string[], onHeard: (key: string) => void): void {
    this.listening = new MusicListening(heard);
    this.onHeard = onHeard;
  }

  /** Musiques entendues 30 s : celles que le juke-box propose. */
  get heardMusic(): ReadonlySet<string> {
    return this.listening.heard;
  }

  /** Les cris des animaux : réactions au sifflet, clic du copilote sur un animal. */
  listen(bus: GameBus, locoPose: () => VehiclePose): (() => void)[] {
    return [
      bus.on('agentsReacted', ({ reactions }) => {
        const calls = this.chorus.react(reactions, locoPose(), this.clock());
        for (const call of calls) this.audio.playAnimal(call);
      }),
      bus.on('animalSound', ({ sound, wagon }) => {
        const now = this.clock();
        const call = wagon ? this.chorus.answer(sound, now) : this.chorus.call(sound, now);
        if (call) this.audio.playAnimal(call);
      }),
      bus.on('horn', ({ voice }) => this.audio.playHorn(voice)),
      bus.on('spray', ({ seconds }) => this.audio.playSpray(seconds)),
    ];
  }

  /** Après un pas logique : un léger « tac » entre wagons au démarrage (GDD §8.2), ta-dam. */
  trainStep(wasStopped: boolean, train: Train, wagons: number): void {
    if (wasStopped && train.speedController.speed !== 0) this.audio.playCouplingTacs(wagons);
    this.rhythm.update(train.frontS, train.speedController.speed, (strength, gap) =>
      this.audio.playTaDam(strength, gap),
    );
  }

  /** Musique du moment et mixage (volumes du menu parent, musique baissée sous la voix). */
  update(
    dt: number,
    scene: MusicWish['scene'],
    biome: BiomeId,
    night: boolean,
    volumes: Volumes,
    ducked: boolean,
  ): void {
    const wish = this.wish;
    wish.scene = scene;
    wish.biome = biome;
    wish.night = night;
    wish.jukebox = this.jukebox;
    this.trackValue = this.director.update(dt, wish);
    const heard = this.listening.update(dt, this.trackValue);
    if (heard) this.onHeard(heard);
    this.audio.setMusic(this.trackValue);
    this.audio.update();
    if (volumes === this.mixVolumes && ducked === this.mixDucked) return;
    this.mixVolumes = volumes;
    this.mixDucked = ducked;
    const levels = mixLevels(volumes, ducked);
    this.audio.setMix(levels);
    for (const voice of this.voices) voice.volume = levels.voice;
  }
}
