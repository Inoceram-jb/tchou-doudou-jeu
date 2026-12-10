import { zstdCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  parseList,
  scanFile,
  selectFiles,
  targetProblem,
  treeDiff,
  unpackBlend,
} from '../../../scripts/lib/publishPublic.ts';

// Motifs neutres : ce fichier est publié, il ne doit contenir aucun des vrais motifs interdits.
const LIST = `# Liste de test
[publier]
src/
README.md
docs/architecture.md

[exclure]
src/secret/

[interdits]
/zorglub/i
/\\bQX\\b/ texte
/Bas[i]le/ texte permis: src/save/constants.ts src/voice/
/a\\/b/
`;

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const list = parseList(LIST);

describe('publishPublic : la liste', () => {
  it('lit les sections, les dossiers et les motifs (syntaxe des expressions de JavaScript)', () => {
    expect(list.include).toEqual(['src/', 'README.md', 'docs/architecture.md']);
    expect(list.exclude).toEqual(['src/secret/']);
    expect(list.rules.map((r) => [r.source, r.textOnly, r.allowed])).toEqual([
      ['/zorglub/i', false, []],
      ['/\\bQX\\b/', true, []],
      ['/Bas[i]le/', true, ['src/save/constants.ts', 'src/voice/']],
      ['/a\\/b/', false, []],
    ]);
    expect(list.rules[0]!.pattern.test('D:\\ZORGLUB')).toBe(true);
    expect(list.rules[3]!.pattern.test('a/b')).toBe(true);
  });

  it('refuse une ligne hors section, une section inconnue, un motif mal fermé (n° de ligne)', () => {
    expect(() => parseList('src/')).toThrow(/ligne 1/);
    expect(() => parseList('[publier]\n[autre]')).toThrow(/ligne 2.*autre/);
    expect(() => parseList('[interdits]\n/abc')).toThrow(/ligne 2/);
    expect(() => parseList('[interdits]\n/a/ mot')).toThrow(/ligne 2.*mot/);
  });
});

describe('publishPublic : les fichiers choisis', () => {
  it('garde les fichiers suivis de la liste, sans les exclus, et signale une entrée vide', () => {
    const tracked = ['src/a.ts', 'src/secret/b.ts', 'srcx/c.ts', 'README.md', 'CLAUDE.md'];
    expect(selectFiles(tracked, list)).toEqual({
      files: ['README.md', 'src/a.ts'],
      unmatched: ['docs/architecture.md'],
    });
  });
});

describe('publishPublic : les motifs interdits', () => {
  it('trouve un motif dans un texte, avec la ligne et un extrait', () => {
    const hits = scanFile(
      'src/a.ts',
      bytes('const a = 1;\n// réglé par QX, à l’oreille\n'),
      list.rules,
    );
    expect(hits).toEqual([
      expect.objectContaining({ rule: '/\\bQX\\b/', at: 2, binary: false, allowed: false }),
    ]);
    expect(hits[0]!.excerpt).toContain('réglé par QX');
  });

  it('permet un motif dans les fichiers et dossiers nommés', () => {
    const name = bytes('Basile');
    expect(scanFile('src/save/constants.ts', name, list.rules)[0]!.allowed).toBe(true);
    expect(scanFile('src/voice/x.ts', name, list.rules)[0]!.allowed).toBe(true);
    expect(scanFile('src/saveX.ts', name, list.rules)[0]!.allowed).toBe(false);
  });

  it('cherche dans un binaire les motifs « partout » seulement, en latin-1 et en UTF-16', () => {
    const latin = new Uint8Array([0, 1, ...bytes('D:\\x\\zorglub\\y'), 0, 0x51, 0x58, 0]);
    const latinHits = scanFile('a.png', latin, list.rules);
    expect(latinHits.map((h) => [h.rule, h.binary, h.at])).toEqual([['/zorglub/i', true, 7]]);
    const wide = new Uint8Array([0, 0, 0, ...new Uint8Array(Buffer.from('/zorglub/', 'utf16le'))]);
    expect(scanFile('a.bin', wide, list.rules).map((h) => h.rule)).toEqual(['/zorglub/i']);
  });

  it('ne signale rien dans un fichier propre', () => {
    expect(scanFile('src/a.ts', bytes('const qx = 1; // QXL'), list.rules)).toEqual([]);
  });

  it('décompresse un .blend (zstd) avant d’y chercher, laisse les autres octets tels quels', () => {
    const blend = new Uint8Array(zstdCompressSync(Buffer.from('BLENDER17-01\0D:\\zorglub')));
    expect(new TextDecoder().decode(unpackBlend(blend)).startsWith('BLENDER')).toBe(true);
    expect(scanFile('a.blend', blend, list.rules).map((h) => h.rule)).toEqual(['/zorglub/i']);
    const plain = bytes('BLENDER-v300');
    expect(unpackBlend(plain)).toBe(plain);
  });
});

describe('publishPublic : la copie', () => {
  it('compare la copie précédente et la nouvelle : ajoutés, changés, retirés', () => {
    const before = new Map([
      ['a', '1'],
      ['b', '2'],
      ['c', '3'],
    ]);
    const after = new Map([
      ['a', '1'],
      ['b', '9'],
      ['d', '4'],
    ]);
    expect(treeDiff(before, after)).toEqual({ added: ['d'], changed: ['b'], removed: ['c'] });
  });

  it('refuse un dossier cible dans l’atelier, ou plein d’autre chose', () => {
    const atelier = 'C:/w/atelier';
    expect(targetProblem(atelier, 'C:/w/atelier/out', [], null)).toMatch(/atelier/);
    expect(targetProblem(atelier, 'C:/w/atelier', [], null)).toMatch(/atelier/);
    expect(targetProblem(atelier, 'C:/w/public', ['notes.txt'], null)).toMatch(/vide/);
    expect(targetProblem(atelier, 'C:/w/public', ['x'], 'autre')).not.toBeNull();
    expect(targetProblem(atelier, 'C:/w/public', [], null)).toBeNull();
    expect(targetProblem(atelier, 'C:/w/atelier-public', ['x'], 'tchou-doudou')).toBeNull();
  });
});
