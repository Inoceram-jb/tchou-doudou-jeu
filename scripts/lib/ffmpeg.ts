// Appels à ffmpeg et ffprobe partagés par les scripts audio (voix, bruitages). Il faut ffmpeg dans
// le PATH, ou les variables FFMPEG et FFPROBE.
import { spawnSync } from 'node:child_process';
import { parseLoudness } from './voiceSplit.ts';

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const FFPROBE = process.env.FFPROBE ?? 'ffprobe';

function exec(bin: string, argv: readonly string[]): { stdout: Buffer; stderr: string } {
  const r = spawnSync(bin, argv, { maxBuffer: 1 << 30 });
  if (r.error)
    throw new Error(`${bin} introuvable (${r.error.message}) : installer ffmpeg ou poser ${bin}`);
  const stderr = r.stderr.toString('utf8');
  if (r.status !== 0) throw new Error(`${bin} ${argv.join(' ')}\n${stderr.slice(-1500)}`);
  return { stdout: r.stdout, stderr };
}

export const run = (argv: readonly string[]) => exec(FFMPEG, ['-hide_banner', '-nostdin', ...argv]);
export const ffmpeg = (argv: readonly string[]) => run(argv).stderr;

/** Durée du fichier en secondes. */
export function duration(file: string): number {
  const out = exec(FFPROBE, [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    file,
  ]).stdout.toString('utf8');
  return Number(out.trim());
}

/** Volume perçu d'un extrait court : bouclé sur 3 s au moins (la mesure EBU R128 en a besoin). */
export function loudness(file: string, seconds: number) {
  const loops = Math.max(0, Math.ceil(3 / Math.max(seconds, 0.05)) - 1);
  return parseLoudness(
    ffmpeg([
      '-stream_loop',
      String(loops),
      '-i',
      file,
      '-af',
      'ebur128=peak=sample:framelog=quiet',
      '-f',
      'null',
      '-',
    ]),
  );
}
