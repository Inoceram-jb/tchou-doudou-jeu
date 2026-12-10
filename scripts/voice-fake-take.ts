// Prise factice pour essayer `voice-split` sans enregistrer (Windows seulement : voix « Hortense » de SAPI).
//
//   node --experimental-strip-types scripts/voice-fake-take.ts --out <dossier> [--from 1] [--to 12]
//     [--error 5] [--breath 8] [--breaths] [--breath-amp 0.004] [--rest 6] [--clicks]
//     [--name prise-001.wav]
//
// Écrit <dossier>/<name> en suivant le protocole de la feuille : 3 s de silence, puis les
// répliques de --from à --to séparées de 2 s. --error n : un faux départ avant la réplique n,
// suivi de 6 s de silence avec un souffle au milieu (il doit être annulé) ; --breath n : un
// souffle dans les 2 s après la réplique n (il doit être écarté) ; --breaths : un souffle dans
// chaque pause, une fois au milieu, une fois collé à la réplique suivante (--breath-amp : son
// amplitude ; 0,03 ≈ 20 dB sous la voix) ; --rest n : une pause de 12 s pour souffler après la
// réplique n, puis la même redite (la première est annulée) ; --clicks : le clic de souris du
// départ et de l'arrêt. Un léger bruit de pièce (≈ −66 dB) couvre toute la prise.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseSheet } from './lib/voiceSplit.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback?: string): string => {
  const i = args.indexOf(`--${name}`);
  const value = i >= 0 ? args[i + 1] : fallback;
  if (value === undefined) throw new Error(`--${name} manque`);
  return value;
};
const OUT = resolve(option('out'));
const FROM = Number(option('from', '1'));
const TO = Number(option('to', '12'));
const ERROR = Number(option('error', '0'));
const BREATH = Number(option('breath', '0'));
const BREATHS = args.includes('--breaths');
const BREATH_AMP = Number(option('breath-amp', '0.004'));
const REST = Number(option('rest', '0'));
const CLICKS = args.includes('--clicks');
const NAME = option('name', `prise-${String(FROM).padStart(3, '0')}.wav`);
const TMP = join(OUT, '.fake');

function run(exe: string, argv: readonly string[]): void {
  const r = spawnSync(exe, argv, { encoding: 'utf8' });
  if (r.error || r.status !== 0)
    throw new Error(`${exe} : ${r.error?.message ?? r.stderr.slice(-1500)}`);
}
const ffmpeg = (argv: readonly string[]) =>
  run('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...argv]);
const PCM = ['-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le'];

const lines = parseSheet(readFileSync('docs/voix/feuille-enregistrement.md', 'utf8')).filter(
  (l) => l.n >= FROM && l.n <= TO,
);
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

// 1. Chaque texte en WAV (SAPI, Windows PowerShell 5.1 : System.Speech y est toujours).
const speech: [string, string][] = lines.map((l) => [join(TMP, `say-${l.n}.wav`), l.text]);
if (ERROR)
  speech.push([
    join(TMP, 'error.wav'),
    `${lines.find((l) => l.n === ERROR)!.text.split(' ')[0]}… euh`,
  ]);
writeFileSync(join(TMP, 'say.tsv'), speech.map(([p, t]) => `${p}\t${t}`).join('\n'), 'utf8');
writeFileSync(
  join(TMP, 'say.ps1'),
  `Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('Microsoft Hortense Desktop')
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
foreach ($row in Get-Content -Encoding UTF8 '${join(TMP, 'say.tsv')}') {
  $p = $row.Split([char]9); $s.SetOutputToWaveFile($p[0], $fmt); $s.Speak($p[1])
}
$s.SetOutputToNull()
`,
  'utf8',
);
run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(TMP, 'say.ps1')]);

// 2. Silences, souffle et clic, au même format.
const silences = new Map<number, string>();
const silence = (s: number) => {
  const known = silences.get(s);
  if (known) return known;
  const f = join(TMP, `silence-${s}.wav`);
  ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', String(s), ...PCM, f]);
  silences.set(s, f);
  return f;
};
const noise = (file: string, source: string, fades: string) => {
  const f = join(TMP, file);
  ffmpeg(['-f', 'lavfi', '-i', `anoisesrc=r=44100:${source}`, '-af', fades, ...PCM, f]);
  return f;
};
const breath = noise(
  'breath.wav',
  `c=pink:a=${BREATH_AMP}:d=0.4`,
  'afade=t=in:d=0.15,afade=t=out:st=0.25:d=0.15',
);
const click = noise('click.wav', 'c=white:a=0.5:d=0.02', 'afade=t=out:d=0.02');
const say = (n: number) => join(TMP, `say-${n}.wav`);
const parts: string[] = CLICKS ? [silence(0.3), click, silence(2.7)] : [silence(3)];
lines.forEach((l, i) => {
  if (l.n === ERROR) parts.push(join(TMP, 'error.wav'), silence(3), breath, silence(3));
  parts.push(say(l.n));
  if (l.n === REST) parts.push(silence(4), breath, silence(4), breath, silence(3), say(l.n));
  // Le souffle tombe dans les 2 s qui suivent la réplique (et dans les 6 s du faux départ) ;
  // avec --breaths, une fois sur deux, collé à la réplique suivante.
  if (l.n === BREATH || (BREATHS && i % 2 === 0)) parts.push(silence(0.8), breath, silence(0.8));
  else if (BREATHS) parts.push(silence(1.6), breath, silence(0.03));
  else parts.push(silence(2));
});
if (CLICKS) parts.push(click, silence(0.1));

// 3. Bout à bout, plus le bruit de la pièce.
const list = join(TMP, 'list.txt');
writeFileSync(list, parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
const joined = join(TMP, 'joined.wav');
ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, ...PCM, joined]);
ffmpeg([
  '-i',
  joined,
  '-f',
  'lavfi',
  '-i',
  'anoisesrc=r=44100:c=white:a=0.0005',
  '-filter_complex',
  '[0][1]amix=inputs=2:duration=first:normalize=0',
  ...PCM,
  join(OUT, NAME),
]);
rmSync(TMP, { recursive: true, force: true });
console.log(
  `${join(OUT, NAME)} : répliques ${FROM} à ${TO}${ERROR ? `, faux départ avant ${ERROR}` : ''}` +
    `${BREATH ? `, souffle après ${BREATH}` : ''}${BREATHS ? ', souffles partout' : ''}` +
    `${REST ? `, pause après ${REST} (redite)` : ''}${CLICKS ? ', clics' : ''}`,
);
