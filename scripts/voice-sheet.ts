// Feuille d'enregistrement de la voix (addendum 0.2, VX1), tirée du catalogue des
// répliques : à relancer si le catalogue change. La découpe de la prise (jalon V) suit le même
// ordre (`scripts/lib/voiceOrder.ts`). Une section par prise, qui tient à l'écran.
//
//   node --experimental-strip-types scripts/voice-sheet.ts [prénom]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { recordingOrder, takePlan, type RecordingLine } from './lib/voiceOrder.ts';

const OUT = 'docs/voix/feuille-enregistrement.md';
/** Durée d'une réplique dite, plus les 2 s de silence qui la suivent (estimation, s). */
const SECONDS_PER_LINE = 4;
/**
 * Répliques par prise, au plus : la section (titres et tableau compris) tient dans les 60 lignes
 * d'un écran de portable, même si quelques lignes du tableau passent à la ligne.
 */
const TAKE_MAX = 35;

// Le prénom des clips est dans la sauvegarde (une seule source) ; on le lit dans le texte, comme
// avant (les sources du jeu ne se chargent pas toutes sous Node : imports sans extension).
const constants = readFileSync('src/save/constants.ts', 'utf8');
const name = process.argv[2] ?? /RECORDED_NAME = '([^']+)'/.exec(constants)?.[1];
if (!name) throw new Error('prénom introuvable (RECORDED_NAME dans src/save/constants.ts)');

const lines = recordingOrder(name);
const blocks = [...new Set(lines.map((l) => l.block))];
const takes = takePlan(lines, TAKE_MAX);
const minutes = (n: number) => Math.max(1, Math.round((n * SECONDS_PER_LINE) / 60));
const cell = (text: string) => text.replace(/\|/g, '\\|');
const fileOf = (take: readonly RecordingLine[]) =>
  `prise-${String(take[0]!.n).padStart(3, '0')}.wav`;
/** Les prises des trois premiers blocs : on les entend à chaque partie. */
const firstTakes = takes.filter((t) => t.every((l) => blocks.indexOf(l.block) < 3));
const firstLines = firstTakes.flat().length;
const firstNames =
  firstTakes.length === 1
    ? 'La prise 1'
    : `Les prises 1 ${firstTakes.length === 2 ? 'et' : 'à'} ${firstTakes.length}`;

const table = (rows: readonly RecordingLine[]) =>
  [
    '| n° | À dire | Ton | Clé |',
    '|---:|---|---|---|',
    ...rows.map((l) => `| ${l.n} | ${cell(l.text)} | ${cell(l.tone)} | \`${l.key}\` |`),
  ].join('\n');

/** Un bloc coupé sur plusieurs prises : « (2/3) » après son titre. */
function blockTitle(block: string, rows: readonly RecordingLine[]): string {
  const parts = takes.filter((t) => t.some((l) => l.block === block));
  const part = parts.findIndex((t) => t.includes(rows[0]!)) + 1;
  const of = parts.length > 1 ? ` (${part}/${parts.length})` : '';
  return `### Bloc ${blocks.indexOf(block) + 1} — ${block}${of}`;
}

const section = (take: readonly RecordingLine[], i: number) => {
  const here = blocks.filter((b) => take.some((l) => l.block === b));
  return [
    `## Prise ${i + 1} sur ${takes.length} — \`${fileOf(take)}\` (n° ${take[0]!.n} à ${take.at(-1)!.n}, ≈ ${minutes(take.length)} min)`,
    ...here.map((b) => {
      const rows = take.filter((l) => l.block === b);
      return `${blockTitle(b, rows)}\n\n${table(rows)}`;
    }),
  ].join('\n\n');
};

const sheet = `# Feuille d'enregistrement — la voix du jeu (VX1)

> Tirée du catalogue des répliques par \`scripts/voice-sheet.ts\` (ne pas modifier à la main).
> La découpe de la prise (jalon V) suit exactement cet ordre et ces numéros.

**${lines.length} répliques** en ${takes.length} prises de ${TAKE_MAX} au plus, dans l'ordre de
priorité de \`docs/voice-script.md\`, ≈ ${minutes(lines.length)} min en tout. ${firstNames}
(${firstLines} répliques, ≈ ${minutes(firstLines)} min) suffisent pour commencer : on les entend
à chaque partie.

## Protocole

1. Audacity, **mono, 44,1 kHz** ; micro à 20 cm environ ; pièce calme, sans écho ; téléphone
   en silencieux.
2. **Une prise par section** (« Prise 1 sur ${takes.length} »…) : elle tient à l'écran. Pendant la
   prise, ni clavier ni souris (le micro les entend) : afficher la section, puis lancer
   l'enregistrement.
3. Au début : **3 s de silence**, les mains posées (le clic de départ y passe ; le bruit de la
   pièce sert de repère à la découpe).
4. Les répliques **dans l'ordre**, avec **2 s de silence** entre deux (compter « un, deux » dans
   sa tête). Dire seulement le texte « À dire » : ni le numéro, ni la clé.
5. **Respirer** normalement dans les silences. Les souffles s'entendent, mais la découpe les
   reconnaît (ils n'ont pas de voix) et les retire, même juste avant une réplique. Ils
   s'entendent moins par le nez, ou la tête un peu tournée du micro.
6. **Une erreur, un bruit (toux, porte), ou besoin de souffler ?** Se taire **5 s ou plus**,
   aussi longtemps qu'il faut, puis **redire la dernière réplique** : un silence de 5 s annule
   ce qui le précède. À l'inverse, entre deux répliques justes, pas plus de 4 s.
7. À la fin : 2 s de silence, puis arrêter (le clic d'arrêt est écarté). Exporter en WAV (sans
   compression) dans \`docs/voix/prises/\`, sous le nom du titre (\`${fileOf(takes[1] ?? takes[0]!)}\`).
   Souffler, puis afficher la section suivante.
8. **Une prise arrêtée en route** : finir sur une réplique juste, exporter, puis reprendre dans
   un nouveau fichier qui porte le numéro de la suivante (\`prise-047.wav\`).
9. Le prénom se dit tel qu'il est écrit (« ${name} ») : le jeu ne prend ces clips que si le
   prénom réglé dans le menu parent est celui-là (\`docs/voice-script.md\`).
10. Le ton : joyeux, chaleureux, un peu plus lent qu'à l'ordinaire ; la colonne « Ton » précise
    chaque réplique (ce sont des propositions : la voix juste, c'est la vôtre).
11. \`npm run voice:split\` découpe les prises, les égalise, range chaque réplique dans
    \`public/audio/voice/\` et fait une page pour tout réécouter (\`docs/voix/ecoute/index.html\`).
12. **Une réplique à refaire**, après écoute : l'enregistrer seule, 3 s de silence avant, dans
    \`reprise-<n°>.wav\` (\`reprise-017.wav\`) ; elle remplace celle de la prise.

${takes.map(section).join('\n\n')}
`;

mkdirSync('docs/voix', { recursive: true });
writeFileSync(OUT, sheet);
console.log(`${OUT} : ${lines.length} répliques, ${takes.length} prises`);
