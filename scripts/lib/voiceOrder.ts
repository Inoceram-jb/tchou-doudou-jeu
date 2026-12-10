// Ordre d'enregistrement des répliques (addendum 0.2, VX1) : la feuille d'enregistrement
// (`scripts/voice-sheet.ts`) et la découpe de la prise (jalon V) suivent la même liste.
// Blocs dans l'ordre de priorité de `docs/voice-script.md` ; toute réplique du catalogue qui
// n'y est pas encore rangée finit dans le bloc `CATCH_ALL` (aucune n'est oubliée).
import { VOICE_LINES, lineText, type LineKey } from '../../src/voice/voiceLines.ts';

/** Le bloc où finissent les répliques qui ne sont rangées nulle part. */
const CATCH_ALL = 'Les nouveautés de la 0.3';

export interface RecordingLine {
  /** Numéro dans la prise (1, 2, 3…). */
  readonly n: number;
  readonly key: LineKey;
  /** Ce qu'il faut dire (le prénom en toutes lettres). */
  readonly text: string;
  readonly tone: string;
  readonly block: string;
}

const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'];
const OBJECTS = ['house', 'building', 'farm', 'chalet', 'cabin'];
const ANIMALS = ['sheep', 'cow', 'chicken', 'rabbit', 'deer'];
const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Lettres du prénom, sans accent ni doublon, dans l'ordre (« Chloé » : C H L O E ; « Anna » : A N). */
export function nameLetters(name: string): string[] {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  return [...new Set([...plain].filter((c) => c >= 'A' && c <= 'Z'))];
}

function blocks(name: string): { title: string; keys: string[] }[] {
  const letters = nameLetters(name);
  return [
    {
      title: 'À chaque partie',
      keys: [
        ...COLORS.map((c) => `track_${c}`),
        ...COLORS.map((c) => `color_${c}`),
        ...range(1, 8).map((n) => `wagons_${n}`),
        'trainFull',
        'letsgo',
        ...range(1, 10).map((n) => `n${n}`),
        'milestone10',
      ],
    },
    {
      title: 'Les lettres du prénom',
      keys: [
        ...letters.map((l) => `letter_${l}`),
        ...letters.map((l) => `letter_name_${l}`),
        'albumComplete',
      ],
    },
    {
      title: 'Les gares',
      keys: ['allAboard', ...range(1, 6).map((n) => `passengers_${n}`), 'stationName'],
    },
    {
      title: 'Les défis',
      keys: [
        'howMany',
        ...OBJECTS.flatMap((o) => [
          ...COLORS.map((c) => `whereIs_${o}_${c}`),
          ...COLORS.map((c) => `foundIt_${o}_${c}`),
        ]),
        ...ANIMALS.flatMap((a) => range(2, 5).map((n) => `count_${a}_${n}`)),
      ],
    },
    {
      title: 'Le reste',
      keys: [
        'hello',
        'backForward',
        'cowOnTrack',
        'bravo',
        'bravoName',
        'surprise',
        ...OBJECTS.flatMap((o) => COLORS.map((c) => `${o}_${c}`)),
        'moonGoodnight',
        'sunLaugh',
        'tired',
        'goodnight',
        'almostDone',
        'callAdult',
        ...ALPHABET.filter((l) => !letters.includes(l)).map((l) => `letter_${l}`),
        'alphabetComplete',
      ],
    },
    {
      // Un bloc à part, à la fin : les prises de la 0.2 gardent leurs numéros et leurs fichiers.
      title: CATCH_ALL,
      keys: ['rainStarts', 'snowStarts', 'rainbowAfterRain', 'stickerNew'],
    },
    {
      // Après tout le reste (0.8.1) : les numéros des répliques déjà enregistrées ne bougent
      // pas, et elles se disent dans leur propre fichier (`prise-216.wav`).
      title: 'Le Père Noël (0.8.1)',
      keys: ['santaMerryChristmas', 'santaHoHoHo'],
    },
    {
      // Le jeu démarre sans prénom (0.9) : même raison, sa propre prise (`prise-218.wav`).
      title: 'Sans prénom (0.9)',
      keys: ['goodnightNoName'],
    },
  ];
}

/** Consigne de ton, par famille de répliques (l'agent propose, la voix juge à l'oreille). */
const TONES: readonly [RegExp, string][] = [
  [/^track_/, 'Annonce joyeuse, la couleur bien appuyée.'],
  [/^color_/, 'Un seul mot, net et gai.'],
  [/^wagons_|^passengers_/, 'Gai : on compte avec lui.'],
  [/^trainFull$/, 'Fier et content : le train est plein !'],
  [/^letsgo$/, 'Entraînant, comme un départ.'],
  [/^n\d+$/, 'Net, comme on compte sur ses doigts.'],
  [/^milestone10$|^foundIt_/, 'Triomphant.'],
  [/^letter_name_/, 'Articulé, un sourire sur le prénom.'],
  [/^letter_/, 'Le nom de la lettre, lent et bien articulé.'],
  [/^albumComplete|^alphabetComplete/, 'Très fier, presque une fanfare.'],
  [/^allAboard$/, 'Chef de gare : fort et chantant.'],
  [/^stationName$/, 'Émerveillé : c’est sa gare !'],
  [/^howMany$/, 'Question complice.'],
  [/^whereIs_/, 'Question curieuse, un peu mystérieuse ; « Siffle » invite.'],
  [/^count_/, 'Fier : on vient de compter.'],
  [/^hello/, 'Chaleureux.'],
  [/^backForward$/, 'Doux : une proposition.'],
  [/^cowOnTrack$/, 'Surpris, puis pressant sur « Siffle ! ».'],
  [/^bravo/, 'Fier et chaleureux.'],
  [/^surprise$/, 'Émerveillé.'],
  [/^(house|building|farm|chalet|cabin)_/, 'Gai, comme on montre du doigt.'],
  [/^moonGoodnight$/, 'Doux, un peu chuchoté.'],
  [/^sunLaugh$/, 'Un vrai rire, court et joyeux.'],
  [/^santa/, 'Grosse voix grave du Père Noël, rire du ventre ; de l’écho, comme la Lune.'],
  [/^rainStarts$/, 'Surpris et amusé, sans inquiétude.'],
  [/^snowStarts$|^dolphins$/, 'Émerveillé.'],
  [/^rainbowAfterRain$/, 'Émerveillé, comme une découverte.'],
  [/^stickerNew$/, 'Content et complice, comme un petit cadeau.'],
  [/^tired$/, 'Fatigué et doux, sans tristesse.'],
  [/^goodnight/, 'Tendre, presque une berceuse.'],
  [/^almostDone$/, 'Gai et complice.'],
  [/^callAdult$/, 'Calme et rassurant.'],
];

export function toneOf(key: string): string {
  return TONES.find(([re]) => re.test(key))?.[1] ?? 'Joyeux et chaleureux.';
}

/**
 * Les prises (une par fichier WAV) : `max` répliques au plus, pour que chacune tienne à l'écran
 * (ni clavier ni souris pendant la prise). Des blocs entiers tant qu'ils tiennent ;
 * un bloc trop long est coupé en parts égales, chacune sa prise.
 */
export function takePlan<T extends { readonly block: string }>(
  lines: readonly T[],
  max: number,
): T[][] {
  const blocks: T[][] = [];
  for (const l of lines) {
    const last = blocks.at(-1);
    if (last?.[0]?.block === l.block) last.push(l);
    else blocks.push([l]);
  }
  const takes: T[][] = [];
  let open: T[] = [];
  for (const block of blocks) {
    if (open.length + block.length <= max) {
      open.push(...block);
      continue;
    }
    if (open.length) takes.push(open);
    open = [];
    if (block.length <= max) {
      open = [...block];
      continue;
    }
    const parts = Math.ceil(block.length / max);
    for (let p = 0, at = 0; p < parts; p++) {
      const size = Math.floor(block.length / parts) + (p < block.length % parts ? 1 : 0);
      takes.push(block.slice(at, at + size));
      at += size;
    }
  }
  if (open.length) takes.push(open);
  return takes;
}

/**
 * Toutes les répliques à enregistrer, numérotées dans l'ordre de la prise. Les lettres
 * `letter_name_*` ne sont lues que pour les lettres du prénom (le jeu n'en dit pas d'autres).
 */
export function recordingOrder(name: string): RecordingLine[] {
  const all = Object.keys(VOICE_LINES) as LineKey[];
  const letters = nameLetters(name);
  const plan = blocks(name);
  const listed = new Set(plan.flatMap((b) => b.keys));
  for (const key of all) {
    const otherName = /^letter_name_(.)$/.exec(key);
    if (otherName && !letters.includes(otherName[1] as string)) continue;
    if (!listed.has(key)) plan.find((b) => b.title === CATCH_ALL)!.keys.push(key);
  }
  const out: RecordingLine[] = [];
  for (const block of plan) {
    for (const key of block.keys) {
      if (!(key in VOICE_LINES)) throw new Error(`réplique inconnue du catalogue : ${key}`);
      const k = key as LineKey;
      out.push({
        n: out.length + 1,
        key: k,
        text: lineText(k, { name }),
        tone: toneOf(k),
        block: block.title,
      });
    }
  }
  return out;
}
