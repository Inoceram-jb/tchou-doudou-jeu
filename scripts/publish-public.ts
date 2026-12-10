// Copie publique (0.9 C, docs/publication.md) : les fichiers du dernier commit (HEAD) que publie
// la liste blanche vont dans une copie locale du dépôt public, après recherche des motifs interdits
// (textes, binaires, .blend décompressés). Un motif hors de ses fichiers permis : rien n'est copié.
// La liste (docs/publication-liste.txt) reste dans l'atelier : elle nomme ce qu'on cherche.
// Rapport : .gate/publish-public.md, fichiers : .gate/publish-public-fichiers.txt. gitleaks (variable
// GITLEAKS, sinon cherché dans le PATH) relit la copie. L'outil ne fait ni commit ni push.
//
//   npm run publish:public [-- --dry-run] [--out ../tchou-doudou-jeu] [--list docs/publication-liste.txt]
//
// --dry-run : le rapport seulement. Relancer donne la même copie (ce que la liste ne publie plus
// est retiré du dossier cible ; ni son .git ni ce que le .gitignore ignore ne sont touchés).
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import {
  parseList,
  scanFile,
  selectFiles,
  targetProblem,
  treeDiff,
  type Hit,
} from './lib/publishPublic.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return (i >= 0 ? args[i + 1] : undefined) ?? fallback;
};
const dryRun = args.includes('--dry-run');
const atelier = resolve('.');
const out = resolve(option('out', '../tchou-doudou-jeu'));
const list = parseList(readFileSync(option('list', 'docs/publication-liste.txt'), 'utf8'));

const git = (...a: string[]): string =>
  execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
const sha1 = (bytes: Uint8Array): string => createHash('sha1').update(bytes).digest('hex');

/** Contenu des fichiers à HEAD, par `git cat-file --batch` (un seul processus). */
function headBlobs(paths: readonly string[]): Map<string, Buffer> {
  const ids = new Map<string, string>();
  for (const entry of git('ls-tree', '-r', '-z', 'HEAD').split('\0').filter(Boolean)) {
    const [meta, path] = entry.split('\t') as [string, string];
    ids.set(path, meta.split(' ')[2]!);
  }
  const wanted = paths.map((p) => ids.get(p)!);
  const raw = execFileSync('git', ['cat-file', '--batch'], {
    input: wanted.join('\n') + '\n',
    maxBuffer: 1 << 30,
  });
  const blobs = new Map<string, Buffer>();
  let at = 0;
  for (const path of paths) {
    const eol = raw.indexOf(10, at);
    const size = Number(raw.toString('latin1', at, eol).split(' ')[2]);
    blobs.set(path, raw.subarray(eol + 1, eol + 1 + size));
    at = eol + 1 + size + 1;
  }
  return blobs;
}

/**
 * Les entrées d'un dossier de la cible que la copie gère : ni son .git, ni ce que le .gitignore
 * publié ignore (node_modules, dist, .env.local… d'un essai dans la copie restent intacts).
 */
function managedEntries(
  dir: string,
  prefix: string,
): { name: string; rel: string; dir: boolean }[] {
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((e) => !(prefix === '' && e.name === '.git'))
    .map((e) => ({ name: e.name, rel: prefix + e.name, dir: e.isDirectory() }));
  if (entries.length === 0) return entries;
  const asked = entries.map((e) => (e.dir ? `${e.rel}/` : e.rel));
  const check = spawnSync('git', ['check-ignore', '--no-index', '--stdin'], {
    input: asked.join('\n') + '\n',
    encoding: 'utf8',
  });
  const ignored = new Set(check.stdout.split('\n').filter(Boolean));
  return entries.filter((_, i) => !ignored.has(asked[i]!));
}

/** Les fichiers gérés du dossier cible, chemin → empreinte. */
function targetFiles(dir: string, prefix = ''): Map<string, string> {
  const found = new Map<string, string>();
  if (!existsSync(dir)) return found;
  for (const e of managedEntries(dir, prefix)) {
    if (e.dir) targetFiles(join(dir, e.name), `${e.rel}/`).forEach((h, p) => found.set(p, h));
    else found.set(e.rel, sha1(readFileSync(join(dir, e.name))));
  }
  return found;
}

/** Retire les dossiers gérés devenus vides. */
function pruneEmpty(dir: string, prefix = ''): void {
  for (const e of managedEntries(dir, prefix)) {
    if (e.dir) pruneEmpty(join(dir, e.name), `${e.rel}/`);
  }
  if (prefix !== '' && readdirSync(dir).length === 0) rmdirSync(dir);
}

function gitleaks(): string {
  const exe = process.env.GITLEAKS ?? 'gitleaks';
  const run = spawnSync(exe, ['dir', out, '--redact', '--no-banner'], { encoding: 'utf8' });
  if (run.error) return `non lancé (${exe} introuvable) : \`gitleaks dir ${out} --redact\``;
  const lines = stripVTControlCharacters(`${run.stdout}${run.stderr}`)
    .trim()
    .split('\n')
    .slice(-3)
    .join(' / ');
  return run.status === 0
    ? `aucune fuite (${lines})`
    : `**à lire** (code ${run.status}) : ${lines}`;
}

const kib = (n: number): string => `${(n / 1024).toFixed(0)} Ko`;
const hitLine = (h: Hit): string =>
  `- \`${h.path}\` ${h.binary ? `octet ${h.at}` : `l. ${h.at}`} : ${h.rule} — « ${h.excerpt} »`;

// 1. Choix et lecture (HEAD : on publie un commit, jamais la copie de travail).
const tracked = git('ls-tree', '-r', '-z', '--name-only', 'HEAD').split('\0').filter(Boolean);
const { files, unmatched } = selectFiles(tracked, list);
const blobs = headBlobs(files);
const uncommitted = git('diff', '--name-only', '-z', 'HEAD')
  .split('\0')
  .filter((p) => p && selectFiles([p], list).files.length > 0);

// 2. Motifs interdits, empreintes, écart avec la copie précédente.
const hits = files.flatMap((p) => scanFile(p, blobs.get(p)!, list.rules));
const blocking = hits.filter((h) => !h.allowed);
const next = new Map(files.map((p) => [p, sha1(blobs.get(p)!)]));
const before = targetFiles(out);
const diff = treeDiff(before, next);
const pkgPath = join(out, 'package.json');
const pkgName = existsSync(pkgPath)
  ? ((JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: string }).name ?? null)
  : null;
const problem = targetProblem(atelier, out, [...before.keys()], pkgName);

// 3. Copie (si rien ne bloque).
const copy = !dryRun && blocking.length === 0 && problem === null;
if (copy) {
  for (const p of [...diff.added, ...diff.changed]) {
    mkdirSync(dirname(join(out, p)), { recursive: true });
    writeFileSync(join(out, p), blobs.get(p)!);
  }
  for (const p of diff.removed) rmSync(join(out, p));
  pruneEmpty(out);
}

// 4. Rapport.
const sizes = files.map((p) => [p, blobs.get(p)!.length] as const);
const folders = new Map<string, [number, number]>();
for (const [p, size] of sizes) {
  const top = p.includes('/') ? `${p.split('/')[0]}/` : '(racine)';
  const [n, s] = folders.get(top) ?? [0, 0];
  folders.set(top, [n + 1, s + size]);
}
const allowedByRule = new Map<string, Set<string>>();
for (const h of hits.filter((x) => x.allowed)) {
  allowedByRule.set(h.rule, (allowedByRule.get(h.rule) ?? new Set()).add(h.path));
}
const total = sizes.reduce((s, [, n]) => s + n, 0);
const verdict =
  blocking.length > 0
    ? `**Bloqué** : ${blocking.length} motif(s) interdit(s), rien n'est copié.`
    : problem !== null
      ? `**Bloqué** : ${problem}.`
      : dryRun
        ? 'Rien d’interdit. Essai (`--dry-run`) : rien n’est copié.'
        : `Rien d’interdit. Copie faite dans \`${out}\`.`;
const report = [
  `# Copie publique : relevé du ${new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}`,
  '',
  `Commit \`${git('rev-parse', '--short', 'HEAD').trim()}\` (branche \`${git('branch', '--show-current').trim()}\`), liste \`${option('list', 'docs/publication-liste.txt')}\`.`,
  '',
  verdict,
  '',
  '## Motifs interdits',
  ...(blocking.length > 0 ? blocking.map(hitLine) : ['- aucun hors des fichiers permis']),
  ...[...allowedByRule].map(([rule, paths]) => `- permis : ${rule} dans ${[...paths].join(', ')}`),
  '',
  '## Fichiers',
  `${files.length} fichiers, ${kib(total)} (liste complète : \`.gate/publish-public-fichiers.txt\`).`,
  '',
  '| Dossier | Fichiers | Taille |',
  '|---|---|---|',
  ...[...folders].map(([f, [n, s]]) => `| \`${f}\` | ${n} | ${kib(s)} |`),
  '',
  `Les plus lourds : ${[...sizes]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([p, s]) => `\`${p}\` (${kib(s)})`)
    .join(', ')}.`,
  ...(unmatched.length > 0
    ? ['', `Entrées de la liste sans fichier : ${unmatched.join(', ')}.`]
    : []),
  ...(uncommitted.length > 0
    ? ['', `Non commités, donc publiés dans leur version de HEAD : ${uncommitted.join(', ')}.`]
    : []),
  '',
  '## Écart avec la copie précédente',
  `${diff.added.length} ajouté(s), ${diff.changed.length} changé(s), ${diff.removed.length} retiré(s).`,
  ...(diff.added.length + diff.changed.length + diff.removed.length <= 60
    ? [
        ...diff.added.map((p) => `- ajouté : \`${p}\``),
        ...diff.changed.map((p) => `- changé : \`${p}\``),
        ...diff.removed.map((p) => `- retiré : \`${p}\``),
      ]
    : []),
  '',
  '## gitleaks',
  copy ? gitleaks() : 'non lancé : aucune copie.',
  '',
];
mkdirSync('.gate', { recursive: true });
writeFileSync('.gate/publish-public.md', report.join('\n'));
writeFileSync(
  '.gate/publish-public-fichiers.txt',
  sizes.map(([p, s]) => `${p}\t${s}`).join('\n') + '\n',
);
console.log(report.slice(0, 6 + Math.min(blocking.length, 30) + 2).join('\n'));
console.log('Rapport : .gate/publish-public.md');
process.exitCode = blocking.length > 0 || problem !== null ? 1 : 0;
