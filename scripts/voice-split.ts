// Découpe de la prise de voix (addendum 0.2, jalon V) : répliques trouvées trame par trame (niveau
// et voix : les souffles et les clics n'en sont pas, `lib/voiceFrames.ts`), rangées dans l'ordre
// de la feuille d'enregistrement, coupe à 50 ms, −16 LUFS, mono 44,1 kHz, MP3, dans
// public/audio/voice/<clé>.mp3 ; rapport des écarts et page d'écoute.
//
//   npm run voice:split [-- --dry] [--force] [--in docs/voix/prises] [--out public/audio/voice]
//     [--work docs/voix/ecoute] [--gap 1.2] [--cancel 4.5] [--threshold -48]
//     [--only prise-218.wav[,reprise-017.wav]]
//
// Sans --only, toutes les prises du dossier sont relues : des clips retouchés à part depuis (le
// Père Noël, 0.8.1) seraient refaits. Avec, ces fichiers seulement, et la page d'écoute dans
// docs/voix/ecoute/<nom> (les autres pages restent).
//
// Fichiers lus dans --in : prise.wav ou prise-<n°>.wav (une prise qui commence à la réplique n°),
// reprise-<n°>.wav (une seule réplique, redite : elle remplace celle de la prise). Un fichier de
// prise dont le nombre de segments ne colle pas n'écrit rien (sauf --force) : écouter la page.
// --dry : la page seulement, rien dans public/. Il faut ffmpeg (ou la variable FFMPEG).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ffmpeg, loudness, run } from './lib/ffmpeg.ts';
import {
  findLines,
  frameLevels,
  roomLevel,
  voicedFrames,
  type LineOptions,
} from './lib/voiceFrames.ts';
import { writeListeningPage, type PageClip, type PageTake } from './lib/voicePage.ts';
import {
  assignTakes,
  markCancelled,
  onlyFiles,
  onlyWorkName,
  parseSheet,
  quietOnes,
  retakeLine,
  silenceThreshold,
  takeFirstLine,
  type SheetLine,
  type Span,
  type TakeInput,
  type TakeReport,
} from './lib/voiceSplit.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1]! : fallback;
};
const IN = option('in', 'docs/voix/prises');
const OUT = option('out', 'public/audio/voice');
/** `--only` : ces prises seulement (sans valeur : erreur avant d'effacer quoi que ce soit). */
const ONLY = args.includes('--only') ? option('only', '') : null;
const ECOUTE = 'docs/voix/ecoute';
const WORK = option('work', ONLY === null ? ECOUTE : join(ECOUTE, onlyWorkName(ONLY)));
const SHEET = option('sheet', 'docs/voix/feuille-enregistrement.md');
/** Silence minimal entre deux répliques (s) : la feuille en demande 2. */
const GAP = Number(option('gap', '1.2'));
/** Silence qui annule ce qui le précède (s) : la feuille en demande 5. */
const CANCEL = Number(option('cancel', '4.5'));
const THRESHOLD = args.includes('--threshold') ? Number(option('threshold', '')) : null;
const DRY = args.includes('--dry');
const FORCE = args.includes('--force');

const TARGET_LUFS = -16;
const MARGIN = 0.05;
/** Une réplique plus faible que la voix de tant de LU est un bruit (un grincement, voisé). */
const QUIET_LU = 18;
/** Analyse à 16 kHz : assez pour la voix et les « s », quatre fois moins de calcul qu'à 44,1. */
const RATE = 16000;
/** Réglages de `findLines` (`lib/voiceFrames.ts`), en secondes. */
const LINE: Omit<LineOptions, 'silenceDb' | 'gap'> = {
  attach: 0.3,
  touch: 0.03,
  maxBurst: 0.15,
  maxOnset: 0.2,
  maxCoda: 0.5,
  minVoiced: 0.05,
  minSpeech: 0.15,
};
/** −1 dBFS : le limiteur rattrape les crêtes après la mise à −16 LUFS. */
const PEAK_LIMIT = 0.891;
/**
 * Rotateur de phase (passe-tout, comme à la radio) : une voix d'homme lancée fort (« Quatre ! »)
 * a des crêtes dissymétriques, 18 dB au-dessus de son volume ; le limiteur rabotait alors le volume
 * avec elles (−19 LUFS au lieu de −16). Même son, crêtes plus basses de 1,4 à 4,4 dB.
 */
const PHASE_ROTATOR = [120, 200, 350, 600].map((f) => `allpass=f=${f}:t=q:w=0.7`).join(',');

/** La prise en échantillons mono 16 kHz, passe-haut 80 Hz (le grondement n'est pas une voix). */
function decode(path: string): Float32Array {
  const raw = run([
    '-i',
    path,
    '-ac',
    '1',
    '-ar',
    String(RATE),
    '-af',
    'highpass=f=80',
    '-f',
    'f32le',
    '-',
  ]).stdout;
  const bytes = raw.byteLength - (raw.byteLength % 4);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + bytes));
}

interface Clip extends Span {
  readonly id: string;
  readonly wav: string;
  readonly lufs: number;
}

const TMP = join(WORK, 'tmp');
const CLIPS = join(WORK, 'clips');

/** Un extrait de la prise en WAV mono 44,1 kHz (marges, fondus de 10 ms) ; rend sa durée. */
function extract(path: string, total: number, span: Span, margin: number, wav: string): number {
  const from = Math.max(0, span.start - margin);
  const length = Math.min(total, span.end + margin) - from;
  const fades = `afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, length - 0.01).toFixed(3)}:d=0.01`;
  ffmpeg([
    '-y',
    '-ss',
    from.toFixed(3),
    '-t',
    length.toFixed(3),
    '-i',
    path,
    '-ac',
    '1',
    '-ar',
    '44100',
    '-af',
    `highpass=f=80,${fades}`,
    '-c:a',
    'pcm_f32le',
    wav,
  ]);
  return length;
}

const pad = (n: number) => String(n).padStart(3, '0');

/** Découpe un fichier en répliques et en bruits, chacun en WAV (marges de 50 ms, fondus de 10 ms). */
function cutTake(file: string): { clips: Clip[]; noise: Clip[]; threshold: number } {
  const path = join(IN, file);
  const samples = decode(path);
  const total = samples.length / RATE;
  const levels = frameLevels(samples, RATE);
  const threshold = THRESHOLD ?? silenceThreshold(roomLevel(levels));
  const voiced = voicedFrames(samples, RATE, levels, threshold);
  const found = findLines(levels, voiced, { ...LINE, silenceDb: threshold, gap: GAP });
  const stem = basename(file).replace(/\.[^.]+$/, '');
  const cut = (span: Span, id: string, measure: boolean): Clip => {
    const wav = join(TMP, `${id}.wav`);
    const seconds = extract(path, total, span, MARGIN, wav);
    return { ...span, id, wav, lufs: measure ? loudness(wav, seconds).integrated : -Infinity };
  };
  const all = found.lines.map((s, i) => cut(s, `${stem}-${pad(i + 1)}`, true));
  const quiet = quietOnes(
    all.map((c) => c.lufs),
    QUIET_LU,
  );
  const noises = found.noises.map((s, i) => cut(s, `${stem}-bruit-${pad(i + 1)}`, false));
  return {
    clips: all.filter((_, i) => !quiet[i]),
    noise: [...all.filter((_, i) => quiet[i]), ...noises].sort((a, b) => a.start - b.start),
    threshold,
  };
}

/**
 * MP3 du clip : à −16 LUFS (bruits : tels quels), crêtes à −1 dBFS. Le limiteur rabote les crêtes
 * et le volume avec : deux passes de plus rattrapent l'écart. Rend le volume obtenu.
 */
function encode(clip: Clip, gain: boolean): PageClip {
  const mp3 = join(CLIPS, `${clip.id}.mp3`);
  const seconds = clip.end - clip.start;
  let db = gain && Number.isFinite(clip.lufs) ? TARGET_LUFS - clip.lufs : 0;
  let lufs = -Infinity;
  for (let pass = 0; pass < 3; pass++) {
    ffmpeg([
      '-y',
      '-i',
      clip.wav,
      '-af',
      `${PHASE_ROTATOR},volume=${db.toFixed(2)}dB,alimiter=limit=${PEAK_LIMIT}:level=0:latency=1`,
      '-ar',
      '44100',
      '-ac',
      '1',
      '-c:a',
      'libmp3lame',
      '-q:a',
      '4',
      mp3,
    ]);
    lufs = loudness(mp3, seconds).integrated;
    if (!gain || !Number.isFinite(lufs) || Math.abs(lufs - TARGET_LUFS) <= 0.5) break;
    db += TARGET_LUFS - lufs;
  }
  return { id: clip.id, file: `clips/${clip.id}.mp3`, seconds, lufs };
}

function main(): void {
  const lines = parseSheet(readFileSync(SHEET, 'utf8'));
  if (!existsSync(IN))
    throw new Error(`aucun dossier ${IN} : y déposer prise-001.wav (feuille, §8 du protocole)`);
  const all = readdirSync(IN).sort();
  const files = ONLY === null ? all : onlyFiles(all, ONLY);
  const takes = files.filter((f) => takeFirstLine(f) !== null);
  const retakes = files.filter((f) => retakeLine(f) !== null);
  if (takes.length + retakes.length === 0)
    throw new Error(`aucune prise-*.wav ni reprise-*.wav dans ${IN}`);
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  mkdirSync(CLIPS, { recursive: true });
  if (!DRY) mkdirSync(OUT, { recursive: true });

  const cut = new Map<string, ReturnType<typeof cutTake>>();
  const inputs = (names: readonly string[], first: (f: string) => number): TakeInput<Clip>[] =>
    names.map((file) => {
      console.log(`… ${file}`);
      const c = cutTake(file);
      cut.set(file, c);
      return { file, first: first(file), segments: markCancelled(c.clips, CANCEL) };
    });
  const reports: TakeReport<Clip>[] = [
    ...assignTakes(
      lines,
      inputs(takes, (f) => takeFirstLine(f)!),
    ),
    // Une reprise : une réplique, bornée à elle seule.
    ...inputs(retakes, (f) => retakeLine(f)!).flatMap((t) =>
      assignTakes(lines.slice(0, t.first), [t]),
    ),
  ];

  const written = new Map<string, string>();
  const pages: PageTake[] = reports.map((r) => {
    const { noise, threshold } = cut.get(r.file)!;
    const write = !DRY && (r.ok || FORCE);
    const pairs = r.pairs.map((p) => {
      const clip = encode(p.segment, true);
      let note: string | null = null;
      if (p.line && write) {
        const dest = join(OUT, `${p.line.key}.mp3`);
        if (written.has(p.line.key)) note = `remplace la version de ${written.get(p.line.key)}`;
        else if (existsSync(dest)) note = 'remplace le fichier déjà là';
        copyFileSync(join(WORK, clip.file), dest);
        written.set(p.line.key, r.file);
      }
      return { line: p.line, clip, note };
    });
    return {
      report: r,
      written: write,
      threshold,
      pairs,
      cancelled: r.cancelled.map((c) => ({
        ...encode(c, true),
        note: `puis ${(c.gapAfter ?? 0).toFixed(1).replace('.', ',')} s de silence`,
      })),
      noise: noise.map((c) => encode(c, false)),
    };
  });
  rmSync(TMP, { recursive: true, force: true });
  writeListeningPage(join(WORK, 'index.html'), pages, lines.length);
  printReport(pages, lines);
}

function printReport(pages: readonly PageTake[], lines: readonly SheetLine[]): void {
  console.log('');
  for (const p of pages) {
    const r = p.report;
    const named = p.pairs.filter((x) => x.line);
    const range = named.length
      ? `n° ${named[0]!.line!.n} à ${named.at(-1)!.line!.n}`
      : 'aucune réplique';
    const expected = r.expected === null ? '' : ` sur ${r.expected} attendues`;
    const status = r.ok
      ? 'OK'
      : `ÉCART${FORCE ? ' (écrit quand même : --force)' : ' : rien n’est écrit'}`;
    console.log(
      `${r.file} : ${r.kept} segments${expected}, ${range} ; ${r.cancelled.length} annulés, ` +
        `${p.noise.length} bruits ; seuil ${p.threshold} dB — ${status}`,
    );
  }
  const done = new Set(
    pages
      .filter((p) => p.written)
      .flatMap((p) => p.pairs.flatMap((x) => (x.line ? [x.line.key] : []))),
  );
  console.log(
    `\n${done.size} / ${lines.length} répliques ${DRY ? 'prêtes (--dry : rien écrit)' : `dans ${OUT}`}.`,
  );
  console.log(`Page d'écoute : ${join(WORK, 'index.html')}`);
}

try {
  main();
} catch (e) {
  console.error(`voice-split : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
