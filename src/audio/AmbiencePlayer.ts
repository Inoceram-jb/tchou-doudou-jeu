import { AMBIENCE_LAYERS, type AmbienceLayer, type AmbienceMix } from './ambience';
import type { SampleBank } from './SampleBank';
import { GUST, INTERMITTENT, nextSwell, type SwellShape } from './swells';

/** `setTargetAtTime` : constante de temps 1,3 s ⇒ fondu enchaîné ≈ 4 s (GDD §6.4). */
const FADE_TAU = 1.3;
const SILENT = 0.01;
/** Ne reprogramme le volume d'une couche que s'il a bougé (pas d'automation à chaque image). */
const LEVEL_STEP = 0.01;
const NOISE_SECONDS = 6;

/** Couches faites d'évènements ponctuels (le reste est un bruit filtré continu). */
const SCHEDULED: ReadonlySet<AmbienceLayer> = new Set([
  'birds',
  'bells',
  'chimes',
  'crickets',
  'gulls',
]);
/**
 * Couches en bouffées espacées (retour de recette M4 : un souffle continu fatigue à la
 * longue) : le bruit filtré monte, tient, retombe, puis reste presque muet quelques secondes.
 */
const GUSTY: ReadonlySet<AmbienceLayer> = new Set(['leaves']);
/** Couches dont le fichier se joue par intermittence (0.6 D : cloches « agaçantes à la longue »). */
const INTERMITTENT_FILES: ReadonlySet<AmbienceLayer> = new Set(['bells']);
/** Gammes : carillons pentatoniques (do, ré, mi, sol, la). */
const CHIMES = [1047, 1175, 1319, 1568, 1760];

interface Layer {
  readonly gain: GainNode;
  target: number;
  /** Fichier CC0 en boucle (sinon synthèse). */
  sample: boolean;
  sources: AudioScheduledSourceNode[];
  /** Prochain évènement (temps du contexte), couches ponctuelles ou en bouffées. */
  next: number;
  /** Volume qui va et vient (couches `GUSTY` synthétisées, fichiers `INTERMITTENT_FILES`). */
  swell: { readonly param: AudioParam; readonly shape: SwellShape } | null;
}

/**
 * Ambiances par biome et par heure (GDD §17.2) : une couche par son (`ambience.ts`), au
 * volume donné par le mélange courant, en fondu. Un fichier `public/audio/ambience/<couche>`
 * remplace la synthèse dès qu'il est décodé. Hasard déterministe (pas de `Math.random`).
 */
export class AmbiencePlayer {
  private readonly layers = new Map<AmbienceLayer, Layer>();
  private noiseBuffer: AudioBuffer | null = null;
  private seed = 0x9e3779b9;

  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
    private readonly samples: SampleBank,
  ) {}

  update(mix: AmbienceMix): void {
    const now = this.ctx.currentTime;
    for (const name of AMBIENCE_LAYERS) {
      const level = mix[name];
      let layer = this.layers.get(name);
      if (!layer) {
        if (level < SILENT) continue;
        layer = this.create(name);
      }
      if (Math.abs(level - layer.target) >= LEVEL_STEP || (level === 0 && layer.target !== 0)) {
        layer.target = level;
        layer.gain.gain.setTargetAtTime(level, now, FADE_TAU);
      }
      if (!layer.sample && this.samples.has(name)) this.useSample(name, layer);
      if (!layer.sample && SCHEDULED.has(name) && level >= SILENT && now >= layer.next) {
        layer.next = now + this.play(name, layer.gain, now + 0.05);
      }
      if (layer.swell && level >= SILENT && now >= layer.next) {
        layer.next = now + this.swell(layer.swell.param, layer.swell.shape, now + 0.05);
      }
    }
  }

  dispose(): void {
    for (const layer of this.layers.values()) this.stop(layer);
    this.layers.clear();
  }

  private create(name: AmbienceLayer): Layer {
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.out);
    const layer: Layer = { gain, target: 0, sample: false, sources: [], next: 0, swell: null };
    this.layers.set(name, layer);
    if (this.samples.has(name)) this.useSample(name, layer);
    else if (GUSTY.has(name)) {
      layer.sources = this.continuous(name, this.swellInput(layer, GUST));
    } else if (!SCHEDULED.has(name)) layer.sources = this.continuous(name, gain);
    return layer;
  }

  /** Gain qui va et vient, sous celui du fondu de la couche ; la première montée part aussitôt. */
  private swellInput(layer: Layer, shape: SwellShape): AudioNode {
    const swell = this.ctx.createGain();
    swell.gain.value = shape.floor;
    swell.connect(layer.gain);
    layer.swell = { param: swell.gain, shape };
    layer.next = 0;
    return swell;
  }

  private useSample(name: AmbienceLayer, layer: Layer): void {
    const buffer = this.samples.next(name);
    if (!buffer) return;
    this.stop(layer);
    layer.swell = null;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(INTERMITTENT_FILES.has(name) ? this.swellInput(layer, INTERMITTENT) : layer.gain);
    src.start();
    layer.sources = [src];
    layer.sample = true;
  }

  private stop(layer: Layer): void {
    for (const s of layer.sources) {
      try {
        s.stop();
      } catch {
        // Déjà arrêtée.
      }
      s.disconnect();
    }
    layer.sources = [];
  }

  // ——— Couches continues : bruit filtré, modulé lentement ———————————————————

  private continuous(name: AmbienceLayer, out: AudioNode): AudioScheduledSourceNode[] {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise();
    src.loop = true;
    const sources: AudioScheduledSourceNode[] = [src];
    const lfo = (freq: number, depth: number, param: AudioParam): void => {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = depth;
      osc.connect(g).connect(param);
      osc.start();
      sources.push(osc);
    };
    const chain = (filters: [BiquadFilterType, number, number][], level: number): GainNode => {
      let node: AudioNode = src;
      for (const [type, freq, q] of filters) {
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        node = node.connect(f);
      }
      const amp = ctx.createGain();
      amp.gain.value = level;
      node.connect(amp).connect(out);
      return amp;
    };
    switch (name) {
      case 'wind': {
        const amp = chain([['lowpass', 420, 0.8]], 0.45);
        lfo(0.11, 0.18, amp.gain);
        break;
      }
      case 'leaves': {
        // Bruissement grave et doux (avant : 2,2 à 7 kHz, un souffle aigu qui fatiguait).
        const amp = chain(
          [
            ['highpass', 300, 0.6],
            ['lowpass', 1300, 0.6],
          ],
          0.3,
        );
        // Feuilles qui frémissent pendant la bouffée.
        lfo(2.7, 0.05, amp.gain);
        break;
      }
      case 'stream': {
        // Eau qui coule (grave) et petits glouglous, sans sifflement aigu.
        chain(
          [
            ['bandpass', 650, 0.8],
            ['lowpass', 1600, 0.7],
          ],
          0.2,
        );
        const babble = chain([['bandpass', 1400, 4]], 0.05);
        lfo(3.3, 0.035, babble.gain);
        break;
      }
      case 'city': {
        chain([['lowpass', 200, 0.7]], 0.55);
        const hum = chain([['bandpass', 480, 1]], 0.05);
        lfo(0.05, 0.03, hum.gain);
        break;
      }
      case 'rain': {
        // Pluie douce (addendum 0.3 §4) : un voile de gouttes, et un fond plus grave sur le sol.
        const drops = chain(
          [
            ['highpass', 1100, 0.5],
            ['lowpass', 5200, 0.5],
          ],
          0.2,
        );
        lfo(0.17, 0.04, drops.gain);
        chain([['bandpass', 520, 0.7]], 0.1);
        break;
      }
      case 'waves': {
        // Ressac (addendum 0.4, jalon C) : un grondement doux qui monte et retombe toutes les 7 s,
        // et l'écume qui le suit.
        const swell = chain([['lowpass', 520, 0.7]], 0.26);
        lfo(0.14, 0.22, swell.gain);
        const foam = chain(
          [
            ['bandpass', 1100, 0.6],
            ['lowpass', 2400, 0.5],
          ],
          0.06,
        );
        lfo(0.14, 0.055, foam.gain);
        break;
      }
      default:
        break;
    }
    src.start(0, this.rand() * NOISE_SECONDS);
    return sources;
  }

  // ——— Couches ponctuelles : oiseaux, cloches, carillons, grillons ————————————

  /** Joue un évènement de la couche à `t` ; renvoie le délai avant le suivant (s). */
  private play(name: AmbienceLayer, out: AudioNode, t: number): number {
    switch (name) {
      case 'birds': {
        const pan = this.range(-0.7, 0.7);
        const base = this.range(2200, 3800);
        const up = this.rand() < 0.5;
        const n = 2 + Math.floor(this.rand() * 4);
        for (let i = 0; i < n; i++) {
          const f = base * this.range(0.9, 1.1);
          this.blip(
            out,
            t + i * this.range(0.09, 0.14),
            'sine',
            f,
            up ? f * 1.4 : f * 0.7,
            0.08,
            0.1,
            pan,
          );
        }
        return this.range(0.7, 2.6);
      }
      case 'bells': {
        const pan = this.range(-0.6, 0.6);
        const f = this.range(520, 700);
        const n = 1 + Math.floor(this.rand() * 3);
        for (let i = 0; i < n; i++) {
          const ti = t + i * this.range(0.35, 0.6);
          for (const [k, g] of [
            [1, 0.05],
            [2.1, 0.025],
            [3.9, 0.012],
          ] as const) {
            this.blip(out, ti, 'sine', f * k, f * k, 0.9, g, pan);
          }
        }
        return this.range(2.5, 7);
      }
      case 'chimes': {
        const pan = this.range(-0.5, 0.5);
        const n = 1 + Math.floor(this.rand() * 3);
        for (let i = 0; i < n; i++) {
          const f = CHIMES[Math.floor(this.rand() * CHIMES.length)] as number;
          const ti = t + i * this.range(0.15, 0.4);
          this.blip(out, ti, 'sine', f, f, 2.4, 0.07, pan);
          this.blip(out, ti, 'sine', f * 2.76, f * 2.76, 0.8, 0.015, pan);
        }
        return this.range(2, 6);
      }
      case 'crickets': {
        const pan = this.rand() < 0.5 ? -0.5 : 0.5;
        const f = this.range(4300, 4800);
        for (let i = 0; i < 3; i++) this.blip(out, t + i * 0.045, 'sine', f, f, 0.02, 0.07, pan);
        return this.range(0.45, 1.2);
      }
      case 'gulls': {
        // Mouettes au loin (addendum 0.4, jalon D) : deux à quatre « kiaou » qui retombent.
        const pan = this.range(-0.8, 0.8);
        const f = this.range(1100, 1500);
        const n = 2 + Math.floor(this.rand() * 3);
        for (let i = 0; i < n; i++) {
          const ti = t + i * this.range(0.3, 0.42);
          this.blip(out, ti, 'triangle', f * 1.15, f * 0.72, 0.28, 0.05, pan);
          this.blip(out, ti, 'sine', f * 2.3, f * 1.5, 0.2, 0.012, pan);
        }
        return this.range(3, 9);
      }
      default:
        return 1;
    }
  }

  /**
   * Une montée sur `param` à partir de `t` (`nextSwell`) : montée lente, palier, retombée vers
   * le filet, puis un silence relatif. Renvoie le délai avant la suivante (s).
   */
  private swell(param: AudioParam, shape: SwellShape, t: number): number {
    const s = nextSwell(shape, () => this.rand());
    param.cancelScheduledValues(t);
    param.setValueAtTime(shape.floor, t);
    param.linearRampToValueAtTime(s.peak, t + s.rise);
    param.setValueAtTime(s.peak, t + s.rise + s.hold);
    param.linearRampToValueAtTime(shape.floor, t + s.rise + s.hold + s.fall);
    return s.wait;
  }

  /** Note brève (glissando de `f0` à `f1`), décroissance exponentielle, panoramique. */
  private blip(
    out: AudioNode,
    t: number,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    gain: number,
    pan: number,
  ): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.01, dur / 3));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    osc.connect(env).connect(panner).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(): AudioBuffer {
    if (!this.noiseBuffer) {
      const len = this.ctx.sampleRate * NOISE_SECONDS;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = this.rand() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  private range(a: number, b: number): number {
    return a + (b - a) * this.rand();
  }
}
