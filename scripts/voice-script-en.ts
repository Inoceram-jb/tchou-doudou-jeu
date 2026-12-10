// Répliques anglaises à relire (addendum 1.0 C), en face du français : docs/voice-script-en.md,
// tiré du catalogue (`src/voice/lines/`), à relancer s'il change. Même ordre et mêmes numéros
// que la feuille d'enregistrement (`scripts/lib/voiceOrder.ts`).
//
//   node --experimental-strip-types scripts/voice-script-en.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { VOICE_TEXT } from '../src/voice/voiceLines.ts';
import { recordingOrder } from './lib/voiceOrder.ts';

const OUT = 'docs/voice-script-en.md';

// Le prénom des clips ne sert qu'à l'ordre des lettres ; les textes gardent {prénom}.
const name = /RECORDED_NAME = '([^']+)'/.exec(readFileSync('src/save/constants.ts', 'utf8'))?.[1];
if (!name) throw new Error('prénom introuvable (RECORDED_NAME dans src/save/constants.ts)');

const lines = recordingOrder(name);
const text = (t: string) => t.replaceAll('{name}', '{prénom}').replace(/\|/g, '\\|');
const sections = [...new Set(lines.map((l) => l.block))].map((block) => {
  const rows = lines
    .filter((l) => l.block === block)
    .map(
      (l) =>
        `| ${l.n} | ${text(VOICE_TEXT.en[l.key])} | ${text(VOICE_TEXT.fr[l.key])} | \`${l.key}\` |`,
    );
  return `## ${block}\n\n| n° | Anglais | Français | Clé |\n|---:|---|---|---|\n${rows.join('\n')}`;
});

writeFileSync(
  OUT,
  `# Répliques anglaises

> Tirées du catalogue par \`scripts/voice-script-en.ts\` (ne pas modifier à la main : corriger
> \`src/voice/lines/en.ts\`, puis relancer). Le ton de chaque réplique est celui du français.

${lines.length} répliques. Les clips, quand ils existeront : \`public/audio/voice/en/<clé>.mp3\` ;
d'ici là, la synthèse du navigateur les dit.

${sections.join('\n\n')}
`,
);
console.log(`${OUT} : ${lines.length} répliques`);
