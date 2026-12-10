import type { AnimalSound } from '../life/agentKinds';

/**
 * Cris d'animaux synthétisés (repli quand aucun fichier CC0 n'est déposé dans
 * `public/audio/sfx/`), dessinés pour être drôles et doux, jamais effrayants.
 * Chaque fonction programme ses nœuds à `t0` et les laisse se libérer.
 * `pitch` ≈ 1 (légère variation d'un cri à l'autre).
 */
export type AnimalSynth = (
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  pitch: number,
) => void;

interface Note {
  /** Forme d'onde. */
  readonly type: OscillatorType;
  /** Fréquences (Hz) réparties sur la durée. */
  readonly freqs: readonly number[];
  readonly dur: number;
  readonly gain: number;
  readonly attack?: number;
  /** Filtre passe-bande (formant) : fréquence et Q. */
  readonly formant?: readonly [number, number];
  /** Passe-bas final (adoucit les ondes riches). */
  readonly lowpass?: number;
  /** Trémolo (bêlement) : fréquence (Hz) et profondeur (0 à 1). */
  readonly tremolo?: readonly [number, number];
}

function note(ctx: BaseAudioContext, out: AudioNode, t0: number, pitch: number, n: Note): void {
  const osc = ctx.createOscillator();
  osc.type = n.type;
  const curve = new Float32Array(n.freqs.map((f) => f * pitch));
  if (curve.length === 1) osc.frequency.setValueAtTime(curve[0] as number, t0);
  else osc.frequency.setValueCurveAtTime(curve, t0, n.dur);
  let node: AudioNode = osc;
  if (n.formant) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = n.formant[0] * pitch;
    bp.Q.value = n.formant[1];
    bp.gain.value = 12;
    node = node.connect(bp);
  }
  if (n.lowpass) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = n.lowpass;
    node = node.connect(lp);
  }
  const env = ctx.createGain();
  const attack = n.attack ?? 0.02;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(n.gain, t0 + attack);
  env.gain.setValueAtTime(n.gain, t0 + Math.max(attack, n.dur * 0.7));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
  node = node.connect(env);
  if (n.tremolo) {
    const trem = ctx.createGain();
    trem.gain.value = 1 - n.tremolo[1] / 2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = n.tremolo[0];
    const depth = ctx.createGain();
    depth.gain.value = n.tremolo[1] / 2;
    lfo.connect(depth).connect(trem.gain);
    lfo.start(t0);
    lfo.stop(t0 + n.dur + 0.05);
    node = node.connect(trem);
  }
  node.connect(out);
  osc.start(t0);
  osc.stop(t0 + n.dur + 0.05);
}

/** Petit bruit filtré (souffle d'un aboiement). */
function puff(ctx: BaseAudioContext, out: AudioNode, t0: number, dur: number, freq: number) {
  const len = Math.ceil(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x2545f491;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = (seed / 0x80000000 - 1) * (1 - i / len);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = 1.2;
  const g = ctx.createGain();
  g.gain.value = 0.25;
  src.connect(bp).connect(g).connect(out);
  src.start(t0);
}

export const ANIMAL_SYNTHS: Readonly<Record<AnimalSound, AnimalSynth>> = {
  /** « Meuuuh » : grave, la bouche s'ouvre puis se referme. */
  moo: (ctx, out, t0, p) =>
    note(ctx, out, t0, p, {
      type: 'sawtooth',
      freqs: [118, 132, 128, 112, 96],
      dur: 1.15,
      gain: 0.2,
      attack: 0.18,
      formant: [520, 2.5],
      lowpass: 900,
    }),
  /** « Bêêê » : chevrotant. */
  baa: (ctx, out, t0, p) =>
    note(ctx, out, t0, p, {
      type: 'sawtooth',
      freqs: [390, 410, 380, 350],
      dur: 0.7,
      gain: 0.18,
      attack: 0.04,
      formant: [1150, 3],
      lowpass: 2600,
      tremolo: [17, 0.7],
    }),
  /** Chèvre : bêlement plus aigu et plus rapide. */
  bleat: (ctx, out, t0, p) =>
    note(ctx, out, t0, p, {
      type: 'sawtooth',
      freqs: [540, 580, 520],
      dur: 0.55,
      gain: 0.16,
      attack: 0.03,
      formant: [1500, 3],
      lowpass: 3200,
      tremolo: [22, 0.75],
    }),
  /** « Cot cot codêêt » : trois petits gloussements puis un plus long. */
  cluck: (ctx, out, t0, p) => {
    for (let i = 0; i < 3; i++) {
      note(ctx, out, t0 + i * 0.13, p, {
        type: 'square',
        freqs: [720, 480],
        dur: 0.07,
        gain: 0.1,
        attack: 0.005,
        formant: [1100, 4],
        lowpass: 2500,
      });
    }
    note(ctx, out, t0 + 0.42, p, {
      type: 'square',
      freqs: [600, 820, 700],
      dur: 0.28,
      gain: 0.1,
      attack: 0.01,
      formant: [1200, 4],
      lowpass: 2600,
    });
  },
  /** Cui-cui : petits glissandos aigus. */
  tweet: (ctx, out, t0, p) => {
    for (let i = 0; i < 3; i++) {
      note(ctx, out, t0 + i * 0.11, p, {
        type: 'sine',
        freqs: [2800, 4200, 3600],
        dur: 0.08,
        gain: 0.16,
        attack: 0.005,
      });
    }
  },
  /** « Ouaf ouaf » : deux aboiements ronds. */
  woof: (ctx, out, t0, p) => {
    for (let i = 0; i < 2; i++) {
      const t = t0 + i * 0.28;
      note(ctx, out, t, p, {
        type: 'sawtooth',
        freqs: [260, 300, 180],
        dur: 0.16,
        gain: 0.17,
        attack: 0.008,
        formant: [700, 2],
        lowpass: 1300,
      });
      puff(ctx, out, t, 0.08, 900);
    }
  },
  /** « Youpi ! » des enfants : deux voix qui montent. */
  yay: (ctx, out, t0, p) => {
    for (const [f, d] of [
      [520, 0],
      [660, 0.06],
    ] as const) {
      note(ctx, out, t0 + d, p, {
        type: 'triangle',
        freqs: [f, f * 1.25, f * 1.5, f * 1.4],
        dur: 0.6,
        gain: 0.14,
        attack: 0.04,
        formant: [1600, 2],
        tremolo: [7, 0.2],
      });
    }
  },
  /** « Cou-cou ! » des passants (tierce descendante). */
  hello: (ctx, out, t0, p) => {
    note(ctx, out, t0, p, { type: 'triangle', freqs: [784], dur: 0.2, gain: 0.16 });
    note(ctx, out, t0 + 0.26, p, { type: 'triangle', freqs: [659], dur: 0.3, gain: 0.16 });
  },
  /** La marmotte siffle en retour : deux sifflements secs. */
  marmot: (ctx, out, t0, p) => {
    for (let i = 0; i < 2; i++) {
      note(ctx, out, t0 + i * 0.35, p, {
        type: 'sine',
        freqs: [2700, 2900, 2500],
        dur: 0.22,
        gain: 0.14,
        attack: 0.01,
      });
    }
  },
  /** Le chameau blatère : un grognement grave et gargouillant, plus drôle que fâché. */
  grumble: (ctx, out, t0, p) =>
    note(ctx, out, t0, p, {
      type: 'sawtooth',
      freqs: [150, 172, 160, 132, 118],
      dur: 0.95,
      gain: 0.17,
      attack: 0.08,
      formant: [640, 2.2],
      lowpass: 1100,
      tremolo: [12, 0.55],
    }),
  /** Le fennec jappe : deux petits cris aigus. */
  yip: (ctx, out, t0, p) => {
    for (let i = 0; i < 2; i++) {
      note(ctx, out, t0 + i * 0.2, p, {
        type: 'triangle',
        freqs: [900, 1250, 980],
        dur: 0.12,
        gain: 0.14,
        attack: 0.008,
        formant: [1700, 2.5],
        lowpass: 4000,
      });
    }
  },
  /**
   * Le bateau répond « pouet-pouet » (addendum 0.4, jalon D) : les deux tons du klaxon du
   * diesel, plus brefs, chacun en accord de deux dents de scie adoucies.
   */
  toot: (ctx, out, t0, p) => {
    for (const [at, dur, chord] of [
      [0, 0.26, [311, 370]],
      [0.34, 0.4, [262, 311]],
    ] as const) {
      for (const f of chord) {
        note(ctx, out, t0 + at, p, {
          type: 'sawtooth',
          freqs: [f * 0.97, f, f],
          dur,
          gain: 0.07,
          attack: 0.03,
          lowpass: 1600,
        });
      }
    }
  },
  /** La mouette crie « kiaou-kiaou » : deux appels aigus qui retombent, nasillards. */
  gull: (ctx, out, t0, p) => {
    for (let i = 0; i < 2; i++) {
      note(ctx, out, t0 + i * 0.36, p, {
        type: 'sawtooth',
        freqs: [1180, 1420, 1250, 880],
        dur: 0.3,
        gain: 0.09,
        attack: 0.015,
        formant: [1800, 3],
        lowpass: 3200,
      });
    }
  },
  /** Les dauphins pépient « hi-hi-hi » : trois sifflements qui montent, sur quelques clics. */
  dolphin: (ctx, out, t0, p) => {
    for (let i = 0; i < 3; i++) {
      note(ctx, out, t0 + i * 0.17, p, {
        type: 'sine',
        freqs: [1900, 2700, 2300],
        dur: 0.14,
        gain: 0.09,
        attack: 0.01,
      });
    }
    for (let i = 0; i < 5; i++) {
      note(ctx, out, t0 + 0.55 + i * 0.05, p, {
        type: 'square',
        freqs: [3200],
        dur: 0.015,
        gain: 0.03,
        attack: 0.003,
        lowpass: 5000,
      });
    }
  },
  /** L'ourson en gomme rebondit « boing » : un glissando qui monte, vibre et retombe. */
  boing: (ctx, out, t0, p) =>
    note(ctx, out, t0, p, {
      type: 'sine',
      freqs: [180, 420, 560, 520, 300],
      dur: 0.45,
      gain: 0.16,
      attack: 0.01,
      tremolo: [22, 0.35],
    }),
  /** « Hou-hou » du hibou. */
  hoot: (ctx, out, t0, p) => {
    note(ctx, out, t0, p, {
      type: 'sine',
      freqs: [400, 390],
      dur: 0.3,
      gain: 0.2,
      attack: 0.06,
    });
    note(ctx, out, t0 + 0.42, p, {
      type: 'sine',
      freqs: [410, 380, 360],
      dur: 0.55,
      gain: 0.2,
      attack: 0.08,
    });
  },
};
