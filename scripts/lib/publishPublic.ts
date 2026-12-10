// Logique pure de scripts/publish-public.ts (0.9 C, docs/publication.md) : la liste blanche et
// les motifs interdits, le choix des fichiers, la recherche des motifs (texte, binaires, .blend
// compressés), l'écart avec la copie précédente et la garde du dossier cible.
import { zstdDecompressSync } from 'node:zlib';

/** Un motif interdit : partout (binaires compris) ou dans les textes seulement. */
export interface Rule {
  /** Le motif tel qu'écrit dans la liste (`/motif/i`), pour le rapport. */
  source: string;
  pattern: RegExp;
  textOnly: boolean;
  /** Fichiers (ou dossiers, terminés par « / ») où le motif est permis. */
  allowed: string[];
}

export interface PublishList {
  include: string[];
  exclude: string[];
  rules: Rule[];
}

const SECTIONS = {
  '[publier]': 'include',
  '[exclure]': 'exclude',
  '[interdits]': 'rules',
} as const;
type Section = (typeof SECTIONS)[keyof typeof SECTIONS];

/** Fin du motif `/…/` : saute les caractères échappés et les classes `[…]`. */
function literalEnd(line: string): number {
  let inClass = false;
  for (let i = 1; i < line.length; i++) {
    const c = line[i];
    if (c === '\\') i++;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) return i;
  }
  return -1;
}

/** Une ligne de la section [interdits] : `/motif/drapeaux [texte] [permis: a b/]`. */
function parseRule(line: string, n: number): Rule {
  const end = line.startsWith('/') ? literalEnd(line) : -1;
  if (end < 0) throw new Error(`liste, ligne ${n} : motif attendu entre deux « / »`);
  const flags = /^[a-z]*/.exec(line.slice(end + 1))![0];
  const source = line.slice(0, end + 1 + flags.length);
  const words = line.slice(source.length).trim().split(/\s+/).filter(Boolean);
  const textOnly = words[0] === 'texte';
  const rest = textOnly ? words.slice(1) : words;
  if (rest.length > 0 && rest[0] !== 'permis:') {
    throw new Error(`liste, ligne ${n} : « ${rest[0]} » inattendu (texte, permis:)`);
  }
  const pattern = new RegExp(line.slice(1, end), flags.replace('g', ''));
  return { source, pattern, textOnly, allowed: rest.slice(1) };
}

/** Lit la liste (commentaires `#`, lignes vides ignorés) ; une erreur nomme la ligne. */
export function parseList(text: string): PublishList {
  const list: PublishList = { include: [], exclude: [], rules: [] };
  let section: Section | null = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const n = i + 1;
    if (line === '' || line.startsWith('#')) return;
    if (line.startsWith('[')) {
      if (!(line in SECTIONS)) throw new Error(`liste, ligne ${n} : section inconnue ${line}`);
      section = SECTIONS[line as keyof typeof SECTIONS];
    } else if (section === null) {
      throw new Error(`liste, ligne ${n} : hors section ([publier], [exclure], [interdits])`);
    } else if (section === 'rules') {
      list.rules.push(parseRule(line, n));
    } else {
      list[section].push(line);
    }
  });
  return list;
}

/** Un chemin pris par une entrée : fichier exact, ou dossier terminé par « / ». */
const covers = (entry: string, path: string): boolean =>
  entry.endsWith('/') ? path.startsWith(entry) : path === entry;

/** Les fichiers suivis par git que la liste publie (triés), et les entrées qui n'en prennent aucun. */
export function selectFiles(
  tracked: readonly string[],
  list: PublishList,
): { files: string[]; unmatched: string[] } {
  const files = tracked
    .filter(
      (p) => list.include.some((e) => covers(e, p)) && !list.exclude.some((e) => covers(e, p)),
    )
    .sort();
  const unmatched = list.include.filter((e) => !files.some((p) => covers(e, p)));
  return { files, unmatched };
}

/** Un motif trouvé : ligne (texte) ou position de l'octet (binaire). */
export interface Hit {
  path: string;
  rule: string;
  at: number;
  binary: boolean;
  excerpt: string;
  allowed: boolean;
}

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

/** Un .blend enregistré compressé (zstd) est décompressé ; tout autre contenu est rendu tel quel. */
export function unpackBlend(bytes: Uint8Array): Uint8Array {
  if (!ZSTD_MAGIC.every((b, i) => bytes[i] === b)) return bytes;
  return new Uint8Array(zstdDecompressSync(bytes));
}

/** Binaire, à la façon de git : un octet nul dans les 8 000 premiers. */
const isBinary = (bytes: Uint8Array): boolean => bytes.subarray(0, 8000).includes(0);

/** Les caractères lisibles autour d'une position, pour le rapport. */
function excerpt(text: string, index: number): string {
  return text
    .slice(Math.max(0, index - 30), index + 60)
    .replace(/[^\x20-\x7e -ɏ]/g, '·')
    .trim();
}

function scanText(path: string, text: string, rules: readonly Rule[]): Hit[] {
  const hits: Hit[] = [];
  text.split('\n').forEach((line, i) => {
    for (const rule of rules) {
      const m = rule.pattern.exec(line);
      if (!m) continue;
      const allowed = rule.allowed.some((e) => covers(e, path));
      hits.push({
        path,
        rule: rule.source,
        at: i + 1,
        binary: false,
        excerpt: excerpt(line, m.index),
        allowed,
      });
    }
  });
  return hits;
}

/** Un binaire lu en latin-1 et en UTF-16 (les deux alignements) ; un relevé par motif. */
function scanBinary(path: string, bytes: Uint8Array, rules: readonly Rule[]): Hit[] {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // [texte, octets par caractère, décalage du premier octet]
  const views: [string, number, number][] = [
    [buf.toString('latin1'), 1, 0],
    [buf.toString('utf16le'), 2, 0],
    [buf.subarray(1).toString('utf16le'), 2, 1],
  ];
  const hits: Hit[] = [];
  for (const rule of rules.filter((r) => !r.textOnly)) {
    for (const [text, width, offset] of views) {
      const m = rule.pattern.exec(text);
      if (!m) continue;
      const at = offset + m.index * width;
      const allowed = rule.allowed.some((e) => covers(e, path));
      hits.push({
        path,
        rule: rule.source,
        at,
        binary: true,
        excerpt: excerpt(text, m.index),
        allowed,
      });
      break;
    }
  }
  return hits;
}

/** Les motifs interdits d'un fichier publié (les .blend compressés sont lus décompressés). */
export function scanFile(path: string, bytes: Uint8Array, rules: readonly Rule[]): Hit[] {
  const data = path.endsWith('.blend') ? unpackBlend(bytes) : bytes;
  return isBinary(data)
    ? scanBinary(path, data, rules)
    : scanText(path, new TextDecoder().decode(data), rules);
}

/** Écart entre la copie précédente et la nouvelle (chemin → empreinte), listes triées. */
export function treeDiff(
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
): { added: string[]; changed: string[]; removed: string[] } {
  const added = [...after.keys()].filter((p) => !before.has(p)).sort();
  const changed = [...after.keys()]
    .filter((p) => before.has(p) && before.get(p) !== after.get(p))
    .sort();
  const removed = [...before.keys()].filter((p) => !after.has(p)).sort();
  return { added, changed, removed };
}

/** Nom du paquet publié : un dossier cible qui le porte est une copie précédente. */
export const PACKAGE_NAME = 'tchou-doudou';

/**
 * Le dossier cible convient-il ? Hors de l'atelier, et vide ou déjà une copie (son `package.json`
 * porte le nom du jeu) : la copie efface ce que la liste ne publie plus. Raison du refus, ou `null`.
 */
export function targetProblem(
  atelier: string,
  target: string,
  existing: readonly string[],
  packageName: string | null,
): string | null {
  const norm = (p: string): string => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const a = norm(atelier);
  const t = norm(target);
  if (t === a || t.startsWith(`${a}/`)) return `le dossier cible est dans l'atelier : ${target}`;
  if (existing.length > 0 && packageName !== PACKAGE_NAME) {
    return `le dossier cible n'est ni vide ni une copie précédente du jeu : ${target}`;
  }
  return null;
}
