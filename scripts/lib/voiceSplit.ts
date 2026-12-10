// Découpe de la prise de voix (addendum 0.2, jalon V) : la logique pure, sans ffmpeg ni fichiers
// (feuille, noms des fichiers, annulations, répliques rangées). Les répliques elles-mêmes sont
// trouvées dans `voiceFrames.ts` ; `scripts/voice-split.ts` lance ffmpeg.

/** Une réplique de la feuille d'enregistrement (`docs/voix/feuille-enregistrement.md`). */
export interface SheetLine {
  readonly n: number;
  readonly text: string;
  readonly tone: string;
  readonly key: string;
}

/** Un intervalle de la prise (s). */
export interface Span {
  readonly start: number;
  readonly end: number;
}

export type Marked<T extends Span> = T & {
  readonly cancelled: boolean;
  /** Silence jusqu'au segment suivant (s), souffles compris ; absent pour le dernier. */
  readonly gapAfter?: number;
};

const CELL = String.raw`((?:\\\||[^|])*?)`;
const ROW = new RegExp(
  String.raw`^\|\s*(\d+)\s*\|\s*${CELL}\s*\|\s*${CELL}\s*\|\s*\x60([^\x60]+)\x60\s*\|\s*$`,
);
const unescape = (cell: string) => cell.replace(/\\\|/g, '|');

/** Les répliques des tableaux de la feuille, dans l'ordre ; la numérotation doit suivre 1, 2, 3… */
export function parseSheet(md: string): SheetLine[] {
  const out: SheetLine[] = [];
  for (const row of md.split(/\r?\n/)) {
    const m = ROW.exec(row);
    if (!m) continue;
    const n = Number(m[1]);
    if (n !== out.length + 1)
      throw new Error(`feuille : numérotation interrompue (${n} après ${out.length})`);
    out.push({ n, text: unescape(m[2]!), tone: unescape(m[3]!), key: m[4]! });
  }
  return out;
}

/** `prise.wav` commence à la réplique 1, `prise-063.wav` à la 63 ; autre nom : `null`. */
export function takeFirstLine(file: string): number | null {
  const m = /^prise(?:-(\d+))?\.(?:wav|flac)$/i.exec(file);
  if (!m) return null;
  const first = m[1] === undefined ? 1 : Number(m[1]);
  return first >= 1 ? first : null;
}

/** `reprise-017.wav` : la réplique 17 seule, redite ; elle remplace celle de la prise. */
export function retakeLine(file: string): number | null {
  const m = /^reprise-(\d+)\.(?:wav|flac)$/i.exec(file);
  const n = m ? Number(m[1]) : 0;
  return n >= 1 ? n : null;
}

/** Noms de `--only`, sans extension ni casse : `prise-218.wav` et `PRISE-218` se valent. */
const onlyStems = (only: string): string[] =>
  only
    .split(',')
    .map((s) => s.trim().replace(/\.(?:wav|flac)$/i, ''))
    .filter((s) => s !== '');

const stemOf = (file: string): string => file.replace(/\.(?:wav|flac)$/i, '').toLowerCase();

/**
 * `--only prise-218.wav,reprise-017` (0.9 B) : ces fichiers seulement, dans l'ordre du dossier.
 * Sans lui, la découpe relit toutes les prises et referait des clips retouchés à part (Père Noël,
 * 0.8.1). Un nom absent du dossier, ou aucun nom : erreur, rien n'est découpé.
 */
export function onlyFiles(files: readonly string[], only: string): string[] {
  const asked = onlyStems(only).map((s) => s.toLowerCase());
  if (asked.length === 0) throw new Error('--only : aucun nom de prise');
  const missing = asked.filter((a) => !files.some((f) => stemOf(f) === a));
  if (missing.length > 0) throw new Error(`--only : absent du dossier : ${missing.join(', ')}`);
  return files.filter((f) => asked.includes(stemOf(f)));
}

/** Dossier de la page d'écoute de `--only` : à son nom, les autres pages restent. */
export const onlyWorkName = (only: string): string => onlyStems(only).join('+');

/**
 * Protocole de la feuille : après une erreur (ou pour souffler), on se tait 5 s puis on redit la
 * dernière réplique. Un segment suivi d'un silence (souffles compris) d'au moins `cancelAfter` s
 * est donc annulé ; le dernier de la prise ne l'est jamais.
 */
export function markCancelled<T extends Span>(
  spans: readonly T[],
  cancelAfter: number,
): Marked<T>[] {
  return spans.map((s, i) => {
    const next = spans[i + 1];
    if (!next) return { ...s, cancelled: false };
    const gapAfter = next.start - s.end;
    return { ...s, cancelled: gapAfter >= cancelAfter, gapAfter };
  });
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? -Infinity;
};

/** Bruits qui ont une hauteur (un grincement) : bien plus faibles (LUFS) que la voix, médiane des segments. */
export function quietOnes(levels: readonly number[], margin: number): boolean[] {
  const voice = median(levels.filter(Number.isFinite));
  return levels.map((l) => !Number.isFinite(l) || l < voice - margin);
}

/** Seuil de silence (dB) : 12 dB au-dessus du bruit de la pièce (les 3 s du début). */
export function silenceThreshold(noiseDb: number): number {
  return Math.min(-35, Math.max(-65, Math.round(noiseDb + 12)));
}

const level = (s: string) => (s === '-inf' ? -Infinity : Number(s));
const lastMatch = (log: string, re: RegExp): string | undefined =>
  [...log.matchAll(re)].at(-1)?.[1];

/** Volume perçu (LUFS) et crête (dBFS) du résumé de `ebur128=peak=sample`. */
export function parseLoudness(log: string): { integrated: number; peak: number } {
  return {
    integrated: level(lastMatch(log, /I:\s+(-inf|-?[\d.]+) LUFS/g) ?? '-inf'),
    peak: level(lastMatch(log, /Peak:\s+(-inf|-?[\d.]+) dBFS/g) ?? '-inf'),
  };
}

export interface TakeInput<T extends Span = Span> {
  readonly file: string;
  /** Numéro de la première réplique du fichier. */
  readonly first: number;
  readonly segments: readonly Marked<T>[];
}

export interface Pair<T extends Span = Span> {
  /** `null` : segment en trop, sans réplique. */
  readonly line: SheetLine | null;
  readonly segment: Marked<T>;
}

export interface TakeReport<T extends Span = Span> {
  readonly file: string;
  readonly first: number;
  /** Répliques attendues ; `null` pour le dernier fichier, qui peut s'arrêter en route. */
  readonly expected: number | null;
  readonly kept: number;
  /** Assez sûr pour écrire les clips (sinon : écouter la page, corriger, relancer). */
  readonly ok: boolean;
  readonly pairs: readonly Pair<T>[];
  readonly cancelled: readonly Marked<T>[];
}

/**
 * Chaque segment gardé reçoit, dans l'ordre, la réplique suivante. Un fichier suivi d'un autre
 * doit couvrir exactement les répliques jusqu'au suivant ; le dernier, au plus la fin de la feuille.
 */
export function assignTakes<T extends Span>(
  lines: readonly SheetLine[],
  takes: readonly TakeInput<T>[],
): TakeReport<T>[] {
  const sorted = [...takes].sort((a, b) => a.first - b.first);
  return sorted.map((take, i) => {
    const next = sorted[i + 1];
    const capacity = Math.max(0, (next ? next.first - 1 : lines.length) - take.first + 1);
    const kept = take.segments.filter((s) => !s.cancelled);
    return {
      file: take.file,
      first: take.first,
      expected: next ? capacity : null,
      kept: kept.length,
      ok: next ? kept.length === capacity : kept.length <= capacity,
      pairs: kept.map((segment, k) => ({
        segment,
        line: k < capacity ? (lines[take.first - 1 + k] ?? null) : null,
      })),
      cancelled: take.segments.filter((s) => s.cancelled),
    };
  });
}

/** Durée sans rapport avec le texte : signe d'un décalage (≈ 0,075 s par lettre). */
export function durationHint(text: string, seconds: number): 'court' | 'long' | null {
  const letters = text.replace(/[^\p{L}]/gu, '').length;
  const ratio = seconds / (0.3 + letters * 0.075);
  return ratio < 0.4 ? 'court' : ratio > 2.5 ? 'long' : null;
}
