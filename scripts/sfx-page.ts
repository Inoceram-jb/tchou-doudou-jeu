// Page d'écoute des bruitages candidats (addendum 0.6, jalons B et D) : candidats du journal de
// sfx:generate, modèles à l'aveugle, voix affichées, au même volume perçu (lib/sfxTrial.ts).
// Il faut ffmpeg.
//
//   npm run sfx:page -- [--only moo,gulls] [--since 2026-11-30T09:00]
//     [--prompts docs/audio/sfx-prompts.json] [--in docs/audio/candidats] [--out docs/audio/ecoute]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parsePrompts, selectPrompts } from './lib/falSfx.ts';
import { duration, ffmpeg, loudness } from './lib/ffmpeg.ts';
import {
  groupTrial,
  LISTEN_LUFS,
  repeatFilter,
  trialPage,
  type TrialEntry,
  type TrialPageSound,
} from './lib/sfxTrial.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return (i >= 0 ? args[i + 1] : undefined) ?? fallback;
};
const inDir = option('in', 'docs/audio/candidats');
const outDir = option('out', 'docs/audio/ecoute');
const since = option('since', '') || undefined;
const prompts = selectPrompts(
  parsePrompts(readFileSync(option('prompts', 'docs/audio/sfx-prompts.json'), 'utf8')),
  option('only', '').split(',').filter(Boolean),
);

/** Copie à `LISTEN_LUFS`, crêtes rabotées à −1 dBFS (format d'origine gardé). */
function listeningCopy(file: string, copy: string, lufs: number, repeat?: number): void {
  mkdirSync(dirname(copy), { recursive: true });
  const db = Number.isFinite(lufs) ? LISTEN_LUFS - lufs : 0;
  const level = `volume=${db.toFixed(2)}dB,alimiter=limit=0.891:level=0:latency=1`;
  // Un son que le jeu répète (`repeat`, s) s'écoute répété 4 fois, comme en jeu.
  const filter = repeat
    ? ['-filter_complex', `${repeatFilter(repeat, 4)},${level}`]
    : ['-af', level];
  ffmpeg(['-y', '-i', file, ...filter, '-c:a', 'libmp3lame', '-q:a', '2', copy]);
}

const entries = JSON.parse(readFileSync(join(inDir, 'manifest.json'), 'utf8')) as TrialEntry[];
const sounds: TrialPageSound[] = groupTrial(entries, prompts, since).map((s) => {
  const p = prompts.find((q) => q.name === s.name)!;
  const voiceFr = (voice?: string) =>
    prompts.find((q) => q.name === s.name && q.voice === voice)?.fr;
  return {
    name: s.name,
    fr: p.voice ? 'Plusieurs voix : leur prompt s’affiche en survolant la voix.' : p.fr,
    loop: p.loop,
    models: s.models.map((m) => ({
      model: m.model,
      files: m.files.map(({ file, voice }) => {
        const seconds = duration(file);
        const lufs = loudness(file, seconds).integrated;
        const copy = join(outDir, 'clips', s.name, basename(file));
        listeningCopy(file, copy, lufs, p.repeat);
        const src = relative(outDir, copy).replaceAll('\\', '/');
        return { src, seconds, lufs, voice, fr: voiceFr(voice) };
      }),
    })),
  };
});

mkdirSync(outDir, { recursive: true });
const page = join(outDir, 'index.html');
writeFileSync(page, trialPage(sounds));
const clips = sounds.reduce((n, s) => n + s.models.reduce((k, m) => k + m.files.length, 0), 0);
console.log(`${sounds.length} son(s), ${clips} extrait(s) : ${resolve(page)}`);
