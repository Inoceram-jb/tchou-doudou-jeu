import type { LocoId } from '../train/catalog';
import type { AmbienceMix } from './ambience';
import { AmbiencePlayer } from './AmbiencePlayer';
import { canResume, playThroughSilentSwitch } from './audioSession';
import type { AnimalCall } from './AnimalChorus';
import { ANIMAL_SYNTHS } from './animalSynths';
import { carHorn } from './carHorns';
import { spraySound } from './spraySound';
import type { HornVoice } from '../wagons/WagonEvents';
import { crossingDing, EDU_SYNTHS, type EduSynth } from './eduSounds';
import { couplingClack, duckCall, WHISTLES } from './locoSounds';
import type { WhistleVariant } from '../save/schema';
import type { MixLevels } from './music';
import { MusicPlayer } from './MusicPlayer';
import { SampleBank } from './SampleBank';
import { SLEIGH_BELLS_SAMPLE, sleighBells } from './sleighBells';
import { fadingSample, playBuffer } from './samplePlayback';
import {
  BOING_SAMPLE,
  RAIL_SAMPLE,
  SHUTTER_SAMPLE,
  TAC_SAMPLE,
  railHits,
  tacHits,
  whistleSample,
  type Hit,
} from './soundFiles';
import { boing, clacks, click, shutter, type SoundHandle } from './synths';

/** Gain du coup le plus fort en synthèse : « ta-dam » des rails, « tac » d'attelage. */
/** Les gestes qui peuvent débloquer le son (souris et clavier à l'appui, doigt au lever). */
const GESTURES = ['pointerdown', 'keydown', 'pointerup', 'touchend'] as const;
const RAIL_GAIN = 0.15;
const TAC_GAIN = 0.07;

/** Volume de sortie plafonné pour protéger les oreilles d'enfant (GDD §17.2). */
const OUTPUT_CAP = 0.8;
/** Lissage des changements de volume (s) : curseurs, musique baissée sous la voix. */
const LEVEL_SMOOTHING = 0.12;

/** Fichier d'une piste de musique (`public/audio/music/<clé>.mp3`). */
export type MusicUrl = (key: string) => string;

export type AudioState = 'none' | 'suspended' | 'running';

/** Où jouer les voix enregistrées (`ClipVoice`). */
export interface VoiceOutput {
  readonly ctx: BaseAudioContext;
  readonly out: AudioNode;
}

/**
 * Un seul `AudioContext` pour tout le jeu, créé seulement après une activation utilisateur
 * (clic ou touche) pour respecter la politique d'autoplay sans avertissement console.
 * Chaîne : bus effets, ambiances et musique → maître → compresseur → limiteur → gain plafonné
 * → sortie. Cris et ambiances : fichiers CC0 facultatifs, sinon synthèse. Volumes du menu
 * parent et musique baissée sous la voix : `setMix`.
 * Un appui manette ne compte pas comme activation : tant qu'il n'y en a pas eu, le jeu
 * tourne en silence et le HUD propose au parent d'activer le son.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private masterBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private music: MusicPlayer | null = null;
  private musicKey: string | null = null;
  private levels: MixLevels | null = null;
  private whistle: SoundHandle | null = null;
  private samples: SampleBank | null = null;
  private ambience: AmbiencePlayer | null = null;
  private voiceOut: VoiceOutput | null = null;
  /** Petite variation de hauteur d'un cri à l'autre (hasard déterministe). */
  private seed = 0x51ed270b;

  private readonly onGesture = (): void => this.unlock();

  constructor(
    private readonly musicUrl: MusicUrl,
    private readonly target: Window = window,
  ) {
    // Un doigt ne compte comme geste qu'au lever (addendum 0.8 §5) : iOS débloque le son là.
    for (const type of GESTURES) target.addEventListener(type, this.onGesture, { capture: true });
  }

  get state(): AudioState {
    if (!this.ctx) return 'none';
    return this.ctx.state === 'running' ? 'running' : 'suspended';
  }

  /**
   * Sortie des voix enregistrées, ou `null` tant que le contexte ne tourne pas. Directement vers
   * la sortie, hors compresseur et limiteur, comme du temps de leur `<audio>` : leur niveau a été
   * réglé à l'oreille ainsi (`CLIP_VOICE_LEVEL`).
   */
  voiceOutput(): VoiceOutput | null {
    return this.ctx?.state === 'running' ? this.voiceOut : null;
  }

  /** Crée / relance le contexte. Sans activation utilisateur préalable, ne fait rien. */
  unlock(): void {
    const activated = navigator.userActivation?.hasBeenActive ?? true;
    if (!activated) return;
    if (!this.ctx) this.build();
    if (this.ctx && canResume(this.ctx.state)) void this.ctx.resume();
  }

  /**
   * Sifflet propre à la loco (GDD §8.1), ou le canard (surprise) : fichier `sfx/whistle-<loco>`
   * (ou `whistle-duck`) s'il est là, lu à la hauteur `pitch`, sinon synthèse.
   */
  playWhistle(loco: LocoId, pitch: number, variant: WhistleVariant = 'normal'): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    // Pas d'empilement : le nouveau sifflet remplace le précédent.
    this.whistle?.stop();
    const buffer = this.samples?.next(whistleSample(loco, variant)) ?? null;
    if (buffer) {
      this.whistle = fadingSample(ctx, out, buffer, pitch);
      return;
    }
    const synth = variant === 'duck' ? duckCall : WHISTLES[loco];
    this.whistle = synth(ctx, out, pitch);
  }

  /** Petit « clic » d'interrupteur (phares). */
  playClick(): void {
    const out = this.output();
    if (out && this.ctx) click(this.ctx, out);
  }

  /** Déclic de la photo-souvenir : fichier `sfx/shutter` s'il est là, sinon synthèse. */
  playShutter(): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const buffer = this.samples?.next(SHUTTER_SAMPLE) ?? null;
    if (buffer) playBuffer(ctx, out, buffer, ctx.currentTime + 0.005);
    else shutter(ctx, out);
  }

  /** « Clac » d'un wagon attaché au dépôt. */
  playClack(): void {
    const out = this.output();
    if (out && this.ctx) couplingClack(this.ctx, out);
  }

  /** Démarrage : un « tac » par attelage (fichier `sfx/tac` s'il est là, sinon synthèse). */
  playCouplingTacs(couplings: number): void {
    this.strikeHits(TAC_SAMPLE, tacHits(couplings), 0.02, TAC_GAIN);
  }

  /** Cri d'animal (GDD §6.2, §17.2) : fichier CC0 s'il est là, sinon synthèse. */
  playAnimal(call: AnimalCall): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const t = ctx.currentTime + 0.01 + call.delay;
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    const pitch = 0.94 + 0.12 * (this.seed / 0x100000000);
    const panner = ctx.createStereoPanner();
    panner.pan.value = call.pan;
    const gain = ctx.createGain();
    gain.gain.value = call.gain;
    gain.connect(panner).connect(out);
    const buffer = this.samples?.next(call.sound) ?? null;
    if (buffer) playBuffer(ctx, gain, buffer, t, pitch);
    else ANIMAL_SYNTHS[call.sound](ctx, gain, t, pitch);
  }

  /**
   * Son de l'éveil (ballon, fête, gare, feu d'artifice…) : fichier CC0 `sfx/<nom>` s'il est
   * là, sinon synthèse. `wave` : le « coucou » des passagers (même son que les passants).
   */
  playEdu(name: EduSynth | 'wave'): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const t = ctx.currentTime + 0.01;
    const sound = name === 'wave' ? 'hello' : name;
    const buffer = this.samples?.next(sound) ?? null;
    if (buffer) {
      playBuffer(ctx, out, buffer, t);
    } else if (name === 'wave') {
      ANIMAL_SYNTHS.hello(ctx, out, t, 1);
    } else {
      EDU_SYNTHS[name](ctx, out, t);
    }
  }

  /**
   * Un coup de la cloche du passage à niveau, à ce niveau (0 à 1) : fichier CC0 `sfx/crossing`
   * s'il est là, sinon synthèse.
   */
  playCrossingBell(level: number): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const t = ctx.currentTime + 0.01;
    const buffer = this.samples?.next('crossing') ?? null;
    if (buffer) {
      playBuffer(ctx, out, buffer, t, 1, level);
      return;
    }
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(out);
    crossingDing(ctx, gain, t);
  }

  /**
   * Klaxon de petites voitures (addendum 0.3 §8) : fichier CC0 `sfx/carhorn` (celles qui
   * attendent) ou `sfx/wagonhorn` (celles du wagon) s'il est là, sinon synthèse. Il ne coupe
   * jamais le sifflet.
   */
  playHorn(voice: HornVoice): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const buffer = this.samples?.next(voice === 'crossing' ? 'carhorn' : 'wagonhorn') ?? null;
    if (buffer) playBuffer(ctx, out, buffer, ctx.currentTime + 0.01);
    else carHorn(ctx, out, voice);
  }

  /**
   * « Pschhh » du jet de la citerne (addendum 0.3 §9) : fichier CC0 `sfx/spray` s'il est là,
   * sinon synthèse douce, le temps du jet.
   */
  playSpray(seconds: number): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const buffer = this.samples?.next('spray') ?? null;
    if (buffer) playBuffer(ctx, out, buffer, ctx.currentTime + 0.01);
    else spraySound(ctx, out, seconds);
  }

  /** Grelots du traîneau du Père Noël (0.8.1) : fichier `sfx/sleighbells` s'il est là, sinon synthèse. */
  playSleighBells(): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const t = ctx.currentTime + 0.01;
    const buffer = this.samples?.next(SLEIGH_BELLS_SAMPLE) ?? null;
    if (buffer) playBuffer(ctx, out, buffer, t);
    else sleighBells(ctx, out, t);
  }

  /** Volumes des bus (menu parent, voix par-dessus la musique), appliqués en douceur. */
  setMix(levels: MixLevels): void {
    this.levels = levels;
    this.applyLevels(false);
  }

  /** Piste de musique voulue (`null` = silence), jouée dès que le son est actif. */
  setMusic(key: string | null): void {
    this.musicKey = key;
  }

  /** À chaque image : musique (fondus, relance avant la fin). */
  update(): void {
    if (this.ctx?.state !== 'running' || !this.music) return;
    this.music.play(this.musicKey);
    this.music.update();
  }

  /** Ambiance du moment (niveaux par couche) ; tout à zéro = silence en fondu. */
  updateAmbience(mix: AmbienceMix): void {
    if (this.ctx?.state === 'running') this.ambience?.update(mix);
  }

  /** « Ta-dam » des rails : deux chocs (fichier `sfx/rail` s'il est là, sinon synthèse). */
  playTaDam(strength: number, gap: number): void {
    this.strikeHits(RAIL_SAMPLE, railHits(strength, gap), 0.005, RAIL_GAIN);
  }

  /** « Boing » d'un objet touché ou du heurtoir : fichiers `sfx/boing` (ceux de l'ourson), sinon synthèse. */
  playBoing(): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx) return;
    const buffer = this.samples?.next(BOING_SAMPLE) ?? null;
    if (buffer) playBuffer(ctx, out, buffer, ctx.currentTime + 0.01);
    else boing(ctx, out);
  }

  dispose(): void {
    for (const type of GESTURES) {
      this.target.removeEventListener(type, this.onGesture, { capture: true });
    }
    this.ambience?.dispose();
    this.ambience = null;
    this.music?.dispose();
    this.music = null;
    void this.ctx?.close();
    this.ctx = null;
  }

  private output(): AudioNode | null {
    return this.ctx && this.ctx.state === 'running' ? this.sfxBus : null;
  }

  /**
   * Coups programmés : un fichier par coup (variantes à tour de rôle, hauteur = vitesse de
   * lecture), sinon des claquements synthétisés, `synthGain` pour le plus fort.
   */
  private strikeHits(name: string, hits: readonly Hit[], delay: number, synthGain: number): void {
    const out = this.output();
    const ctx = this.ctx;
    if (!out || !ctx || hits.length === 0) return;
    const t0 = ctx.currentTime + delay;
    if (!this.samples?.has(name)) {
      clacks(ctx, out, t0, synthGain, hits);
      return;
    }
    for (const h of hits) {
      const buffer = this.samples.next(name);
      if (buffer) playBuffer(ctx, out, buffer, t0 + h.at, h.pitch, h.level);
    }
  }

  private build(): void {
    playThroughSilentSwitch(navigator);
    const ctx = new AudioContext();
    const sfx = ctx.createGain();
    const master = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 6;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.2;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.05;
    const cap = ctx.createGain();
    cap.gain.value = OUTPUT_CAP;
    sfx.connect(master).connect(compressor).connect(limiter).connect(cap).connect(ctx.destination);
    const ambience = ctx.createGain();
    ambience.connect(master);
    const music = ctx.createGain();
    music.gain.value = 0;
    music.connect(master);
    this.ctx = ctx;
    this.sfxBus = sfx;
    this.masterBus = master;
    this.ambienceBus = ambience;
    this.musicBus = music;
    this.voiceOut = { ctx, out: ctx.destination };
    this.applyLevels(true);
    this.samples = new SampleBank(ctx, 'sfx');
    this.ambience = new AmbiencePlayer(ctx, ambience, new SampleBank(ctx, 'ambience'));
    this.music = new MusicPlayer(ctx, music, this.musicUrl);
  }

  private applyLevels(immediate: boolean): void {
    const ctx = this.ctx;
    const l = this.levels;
    if (!ctx || !l) return;
    const set = (node: GainNode | null, v: number): void => {
      if (!node) return;
      if (immediate) node.gain.value = v;
      else node.gain.setTargetAtTime(v, ctx.currentTime, LEVEL_SMOOTHING);
    };
    set(this.masterBus, l.master);
    set(this.sfxBus, l.sfx);
    set(this.ambienceBus, l.ambience);
    set(this.musicBus, l.music);
  }
}
