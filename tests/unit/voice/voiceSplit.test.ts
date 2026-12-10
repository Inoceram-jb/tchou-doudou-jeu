import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { recordingOrder } from '../../../scripts/lib/voiceOrder';
import { RECORDED_NAME } from '../../../src/save/constants';
import {
  assignTakes,
  durationHint,
  markCancelled,
  onlyFiles,
  onlyWorkName,
  parseLoudness,
  parseSheet,
  quietOnes,
  retakeLine,
  silenceThreshold,
  takeFirstLine,
  type SheetLine,
} from '../../../scripts/lib/voiceSplit';

const SHEET = `
## Bloc 1

| n° | À dire | Ton | Clé |
|---:|---|---|---|
| 1 | La voie rouge ! | Annonce joyeuse. | \`track_red\` |
| 2 | Oui \\| non | Net. | \`yesno\` |
| 3 | Rouge ! | Un seul mot. | \`color_red\` |
`;

const lines = (n: number): SheetLine[] =>
  Array.from({ length: n }, (_, i) => ({
    n: i + 1,
    text: `r${i + 1}`,
    tone: '',
    key: `k${i + 1}`,
  }));
const seg = (start: number, end: number, cancelled = false) => ({ start, end, cancelled });

/** La feuille d'enregistrement (tirée par `scripts/voice-sheet.ts`) : un document non publié. */
const SHEET_PATH = 'docs/voix/feuille-enregistrement.md';
const HAS_SHEET = existsSync(SHEET_PATH);

describe('voice-split (jalon V) : la feuille d’enregistrement', () => {
  it('lit les répliques numérotées des tableaux (barre échappée comprise)', () => {
    expect(parseSheet(SHEET)).toEqual([
      { n: 1, text: 'La voie rouge !', tone: 'Annonce joyeuse.', key: 'track_red' },
      { n: 2, text: 'Oui | non', tone: 'Net.', key: 'yesno' },
      { n: 3, text: 'Rouge !', tone: 'Un seul mot.', key: 'color_red' },
    ]);
  });

  it('refuse une numérotation à trous (la découpe compte dans l’ordre)', () => {
    expect(() => parseSheet(SHEET.replace('| 2 |', '| 4 |'))).toThrow(/numérot/);
  });

  it.skipIf(!HAS_SHEET)('la feuille livrée est à jour avec le catalogue des répliques', () => {
    const sheet = parseSheet(readFileSync(SHEET_PATH, 'utf8'));
    const order = recordingOrder(RECORDED_NAME);
    expect(sheet.map((l) => l.key)).toEqual(order.map((l) => l.key));
    expect(sheet.map((l) => l.text)).toEqual(order.map((l) => l.text));
  });

  it.skipIf(!HAS_SHEET)(
    'chaque prise de la feuille tient dans 60 lignes et son titre nomme son fichier',
    () => {
      const md = readFileSync(SHEET_PATH, 'utf8');
      const sections = md.split(/^(?=## Prise )/m).slice(1);
      expect(sections.length).toBeGreaterThan(1);
      let next = 1;
      for (const s of sections) {
        expect(s.trimEnd().split(/\r?\n/).length).toBeLessThanOrEqual(60);
        const file = /`(prise-\d+\.wav)`/.exec(s)?.[1] ?? '';
        const rows = [...s.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
        expect(takeFirstLine(file)).toBe(next);
        expect(rows[0]).toBe(next);
        next = rows.at(-1)! + 1;
      }
      expect(next - 1).toBe(parseSheet(md).length);
    },
  );

  it('chaque fichier de la prise dit où il commence : prise.wav, prise-063.wav', () => {
    expect(takeFirstLine('prise.wav')).toBe(1);
    expect(takeFirstLine('prise-001.wav')).toBe(1);
    expect(takeFirstLine('Prise-063.WAV')).toBe(63);
    expect(takeFirstLine('prise-12.flac')).toBe(12);
    expect(takeFirstLine('notes.txt')).toBeNull();
    expect(takeFirstLine('prise-0.wav')).toBeNull();
    expect(takeFirstLine('reprise-017.wav')).toBeNull();
  });

  it('une réplique redite à part : reprise-017.wav', () => {
    expect(retakeLine('reprise-017.wav')).toBe(17);
    expect(retakeLine('prise-017.wav')).toBeNull();
    expect(retakeLine('reprise.wav')).toBeNull();
  });
});

describe('voice-split : annulations, bruits et volumes', () => {
  it('un silence de 5 s (seuil réglable) annule ce qui le précède, jamais la fin de la prise', () => {
    const spans = [
      { start: 3, end: 4 },
      { start: 6, end: 7 },
      { start: 12, end: 13 },
      { start: 15, end: 16 },
    ];
    const marked = markCancelled(spans, 4.5);
    expect(marked.map((s) => s.cancelled)).toEqual([false, true, false, false]);
    expect(marked.map((s) => s.gapAfter)).toEqual([2, 5, 2, undefined]);
  });

  it('un souffle ou un bruit bien plus faible que la voix est mis à part', () => {
    expect(quietOnes([-20, -21, -45, -19, -Infinity], 18)).toEqual([
      false,
      false,
      true,
      false,
      true,
    ]);
  });

  it('seuil de silence : 12 dB au-dessus du bruit de la pièce, borné', () => {
    expect(silenceThreshold(-58)).toBe(-46);
    expect(silenceThreshold(-Infinity)).toBe(-65);
    expect(silenceThreshold(-20)).toBe(-35);
  });

  it('lit le volume perçu (ebur128) dans le journal de ffmpeg', () => {
    const summary = `Summary:\n  Integrated loudness:\n    I:         -21.3 LUFS\n    Threshold: -31.4 LUFS\n  Sample peak:\n    Peak:       -4.2 dBFS`;
    expect(parseLoudness(summary)).toEqual({ integrated: -21.3, peak: -4.2 });
    expect(parseLoudness('I: -70.0 LUFS\nPeak: -inf dBFS')).toEqual({
      integrated: -70,
      peak: -Infinity,
    });
  });
});

describe('voice-split : chaque segment à sa réplique', () => {
  it('une prise en un fichier, plus courte que la feuille : les premières répliques', () => {
    const [r] = assignTakes(lines(5), [
      { file: 'prise.wav', first: 1, segments: [seg(1, 2), seg(3, 4, true), seg(9, 10)] },
    ]);
    expect(r).toMatchObject({ ok: true, expected: null, kept: 2 });
    expect(r!.pairs.map((p) => p.line?.key)).toEqual(['k1', 'k2']);
    expect(r!.cancelled).toHaveLength(1);
  });

  it('plusieurs fichiers : chacun doit couvrir jusqu’au suivant, sinon rien n’est sûr', () => {
    const reports = assignTakes(lines(6), [
      { file: 'prise-004.wav', first: 4, segments: [seg(1, 2), seg(3, 4)] },
      { file: 'prise-001.wav', first: 1, segments: [seg(1, 2), seg(3, 4)] },
    ]);
    expect(reports.map((r) => [r.file, r.ok, r.expected])).toEqual([
      ['prise-001.wav', false, 3],
      ['prise-004.wav', true, null],
    ]);
    expect(reports[0]!.pairs.map((p) => p.line?.key)).toEqual(['k1', 'k2']);
    expect(reports[1]!.pairs.map((p) => p.line?.key)).toEqual(['k4', 'k5']);
  });

  it('plus de segments que de répliques : écart, les segments en trop sans réplique', () => {
    const [r] = assignTakes(lines(2), [
      { file: 'prise.wav', first: 1, segments: [seg(1, 2), seg(3, 4), seg(5, 6)] },
    ]);
    expect(r!.ok).toBe(false);
    expect(r!.pairs.map((p) => p.line?.key ?? null)).toEqual(['k1', 'k2', null]);
  });

  it('durée suspecte : un mot dit en 3 s, une longue phrase en 0,3 s', () => {
    expect(durationHint('Rouge !', 0.6)).toBeNull();
    expect(durationHint('Rouge !', 3)).toBe('long');
    expect(durationHint('Où est la maison rouge ? Siffle quand tu la vois !', 0.3)).toBe('court');
    expect(durationHint('Où est la maison rouge ? Siffle quand tu la vois !', 3.2)).toBeNull();
  });
});

describe('--only : découper certaines prises seulement (0.9 B, Père Noël retouché à part)', () => {
  const folder = [
    'prise-001.wav',
    'prise-216.wav',
    'prise-218.wav',
    'reprise-017.wav',
    'notes.txt',
  ];

  it('garde les fichiers nommés, dans l’ordre du dossier ; extension et casse indifférentes', () => {
    expect(onlyFiles(folder, 'prise-218.wav')).toEqual(['prise-218.wav']);
    expect(onlyFiles(folder, ' REPRISE-017 , prise-218')).toEqual([
      'prise-218.wav',
      'reprise-017.wav',
    ]);
  });

  it('un nom absent du dossier, ou aucun nom : erreur, rien n’est découpé', () => {
    expect(() => onlyFiles(folder, 'prise-218.wav,prise-219.wav')).toThrow(/prise-219/);
    expect(() => onlyFiles(folder, ' , ')).toThrow(/--only/);
  });

  it('sa page d’écoute va dans un sous-dossier à son nom (les autres pages restent)', () => {
    expect(onlyWorkName('prise-218.wav')).toBe('prise-218');
    expect(onlyWorkName('reprise-017, prise-218.wav')).toBe('reprise-017+prise-218');
  });
});
