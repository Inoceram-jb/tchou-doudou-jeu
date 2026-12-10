// Installe les bruitages choisis à l'oreille (addendum 0.6, jalon D) : chaque candidat retenu dans
// docs/audio/sfx-choix.json devient public/audio/sfx|ambience/<son>.mp3 (puis <son>-2.mp3…,
// joués à tour de rôle), au format du §2 : mono, 44,1 kHz, silence retiré au début et à la fin
// (sauf les boucles), crête à −8 dBFS (bruitages) ou −12 dBFS (ambiances), ou celle du choix.
// Les anciens fichiers du son sont retirés d'abord : relancer donne le même résultat. Il faut ffmpeg.
//
//   npm run sfx:install -- [--only moo,rail] [--dry-run]
//     [--choices docs/audio/sfx-choix.json] [--prompts docs/audio/sfx-prompts.json]
//     [--in docs/audio/candidats] [--out public/audio]
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { parsePrompts } from './lib/falSfx.ts';
import { duration, ffmpeg } from './lib/ffmpeg.ts';
import {
  filterChain,
  installPlan,
  parseChoices,
  parseMaxVolume,
  staleFiles,
} from './lib/sfxInstall.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return (i >= 0 ? args[i + 1] : undefined) ?? fallback;
};
const dryRun = args.includes('--dry-run');
const only = option('only', '').split(',').filter(Boolean);
const outDir = option('out', 'public/audio');

const choices = parseChoices(readFileSync(option('choices', 'docs/audio/sfx-choix.json'), 'utf8'));
const prompts = parsePrompts(
  readFileSync(option('prompts', 'docs/audio/sfx-prompts.json'), 'utf8'),
);
const plan = installPlan(choices, prompts, option('in', 'docs/audio/candidats'), outDir).filter(
  (s) => only.length === 0 || only.includes(s.name),
);

if (dryRun) {
  for (const s of plan) console.log(`${s.from} → ${s.to} (crête ${s.peak} dBFS)`);
  process.exit(0);
}

const cleaned = new Set<string>();
let bytes = 0;
for (const s of plan) {
  const folder = s.to.slice(0, s.to.lastIndexOf('/'));
  if (!cleaned.has(s.name)) {
    mkdirSync(folder, { recursive: true });
    for (const f of staleFiles(readdirSync(folder), s.name)) rmSync(`${folder}/${f}`);
    cleaned.add(s.name);
  }
  const max = parseMaxVolume(
    ffmpeg(['-i', s.from, '-ac', '1', '-af', 'volumedetect', '-f', 'null', '-']),
  );
  const gain = Number.isFinite(max) ? s.peak - max : 0;
  ffmpeg([
    '-y',
    '-i',
    s.from,
    '-ac',
    '1',
    '-ar',
    '44100',
    '-af',
    filterChain(s.loop, gain),
    '-c:a',
    'libmp3lame',
    '-b:a',
    '96k',
    s.to,
  ]);
  const size = statSync(s.to).size;
  bytes += size;
  console.log(
    `${s.to} : ${duration(s.to).toFixed(2)} s, ${(size / 1024).toFixed(0)} Ko, gain ${gain.toFixed(1)} dB`,
  );
}
console.log(`${plan.length} fichier(s), ${(bytes / 1024 / 1024).toFixed(2)} Mo`);
