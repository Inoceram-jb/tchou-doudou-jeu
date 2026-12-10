// Voix anglaise (addendum 1.0 D) : installe les essais retenus à l'écoute, d'après le résultat copié
// de la page de `voice-generate.ts` et enregistré dans un fichier texte :
//
//   essai 1 : 2-13, 15
//   essai 2 : 14
//   refaire : 196-197
//
//   node --experimental-strip-types scripts/voice-install.ts <résultat.txt> [--dry-run]
//
// docs/voix/en/clips/<clé>-<essai>.mp3 → public/audio/voice/en/<clé>.mp3. Rien n'est copié si
// le résultat se contredit ou nomme un essai absent.
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { recordingOrder } from './lib/voiceOrder.ts';

const CLIPS = 'docs/voix/en/clips';
const INSTALLED = 'public/audio/voice/en';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) throw new Error('usage : voice-install.ts <résultat.txt> [--dry-run]');
const name = /RECORDED_NAME = '([^']+)'/.exec(readFileSync('src/save/constants.ts', 'utf8'))?.[1];
if (!name) throw new Error('prénom introuvable (RECORDED_NAME dans src/save/constants.ts)');
const lines = recordingOrder(name);

const takes = new Map<number, string>();
const errors: string[] = [];
for (const row of readFileSync(file, 'utf8').split(/\r?\n/)) {
  const match = /^essai (\d+) : ([\d, -]+)$/.exec(row.trim());
  if (!match) continue;
  for (const range of (match[2] as string).split(',')) {
    const [from, to = from] = range.trim().split('-').map(Number) as [number, number?];
    for (let n = from; n <= to; n++) {
      if (takes.has(n)) errors.push(`${n} : deux essais choisis`);
      takes.set(n, match[1] as string);
    }
  }
}

const copies = [...takes].map(([n, take]) => {
  const key = lines.find((l) => l.n === n)?.key;
  const from = join(CLIPS, `${key}-${take}.mp3`);
  if (!key || !existsSync(from)) errors.push(`${n} : essai ${take} absent`);
  return { key, from, to: join(INSTALLED, `${key}.mp3`) };
});
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
const dry = args.includes('--dry-run');
if (!dry) for (const { from, to } of copies) copyFileSync(from, to);
const installing = new Set(copies.map((c) => c.key));
const missing = lines.filter(
  (l) => !installing.has(l.key) && !existsSync(join(INSTALLED, `${l.key}.mp3`)),
);
console.log(`${copies.length} clips ${dry ? 'à installer' : 'installés'}`);
console.log(`Sans clip : ${missing.map((l) => `${l.n} ${l.key}`).join(', ') || 'aucune'}`);
