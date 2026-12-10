// Règle de CLAUDE.md (façon de travailler) : les sources se modifient avec Edit/Write seulement,
// ni `sed -i`, ni `node -e`, ni `python -`, ni redirection vers un fichier de code. Le hook
// PreToolUse (`scripts/hooks/no-shell-edit.ts`) refuse ces commandes ; ici, la logique pure.
// Écarts passés : fiches 0.2-B, 0.2-D, 0.3-A, 0.3-D, 0.3-E.

const EXT = '(?:ts|tsx|mts|cts|js|mjs|cjs|json|css|html|sh)';
const CODE_PATH = new RegExp(`[^\\s'"\`;&|<>()=,]+\\.${EXT}\\b`, 'g');
/** Le brouillon et les dossiers temporaires ne sont pas des sources. */
const TEMP = /(?:^|[\\/])(?:Temp|tmp|scratchpad)(?:[\\/]|$)|\$env:TEMP/i;
const JS_WRITE = /writeFile|appendFile|createWriteStream|renameSync|copyFile|rmSync|unlink/;
const PY_WRITE = /open\([^)]*['"][wa]|\.write\(|write_text/;
const PS_WRITE = /\b(?:Set-Content|Add-Content|Out-File|WriteAllText|WriteAllLines|WriteAllBytes)\b/i;

const REASON =
  'Interdit par CLAUDE.md (façon de travailler) : les sources se modifient avec Edit ou Write, ' +
  'jamais par le shell (sed -i, perl -i, node -e, python -, redirection > ou tee, Set-Content). ' +
  'Script réutilisable : dans scripts/, commité.';

/** Les fichiers de code nommés dans la commande, hors du brouillon. */
function codeTargets(text: string): string[] {
  return (text.match(CODE_PATH) ?? []).filter((p) => !TEMP.test(p));
}

/** Retire le corps des heredocs (messages de commit, scripts lus sur l'entrée). */
function stripHeredocs(command: string): string {
  const out: string[] = [];
  let delimiter: string | null = null;
  for (const line of command.split('\n')) {
    if (delimiter !== null) {
      if (line.trim() === delimiter) delimiter = null;
      continue;
    }
    out.push(line);
    const m = /<<-?\s*(['"]?)(\w+)\1/.exec(line);
    if (m) delimiter = m[2] ?? null;
  }
  return out.join('\n');
}

/**
 * Retire les chaînes entre guillemets qui contiennent une espace (messages, motifs de grep) ;
 * garde, sans guillemets, celles d'un seul mot (un chemin, une expression sed).
 */
function stripQuotes(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c !== "'" && c !== '"') {
      out += c;
      i++;
      continue;
    }
    let j = i + 1;
    while (j < text.length && text[j] !== c) j += c === '"' && text[j] === '\\' ? 2 : 1;
    const inner = text.slice(i + 1, j);
    out += /\s/.test(inner) ? ' ' : inner;
    i = j + 1;
  }
  return out;
}

/** Une commande du shell refusée ? La segmente aux `;`, `&`, `|`, parenthèses. */
function segmentEdits(bare: string, full: string): boolean {
  for (const segment of bare.split(/[;&|\n()]+/)) {
    const tokens = segment.trim().split(/\s+/);
    const name = (tokens[0] ?? '').split(/[\\/]/).pop()!.replace(/\.exe$/i, '');
    const args = tokens.slice(1);
    if (name === 'sed' || name === 'perl') {
      if (args.some((t) => /^-[A-Za-z]*i/.test(t) || t === '--in-place')) {
        if (codeTargets(full).length > 0) return true;
      }
    } else if (name === 'node') {
      if (args.some((t) => t === '-e' || t === '--eval') && JS_WRITE.test(full)) return true;
    } else if (/^(?:python3?|py)$/.test(name)) {
      if (args[0] === '-') return true;
      if (args.includes('-c') && PY_WRITE.test(full)) return true;
    } else if (name === 'tee') {
      if (codeTargets(args.join(' ')).length > 0) return true;
    }
  }
  return false;
}

/** Une redirection `>` ou `>>` vers un fichier de code (pas `2>&1`). */
function redirectsToCode(bare: string): boolean {
  for (const m of bare.matchAll(/(?<![0-9&])>>?\s*([^\s;&|<>()]+)/g)) {
    if (codeTargets(m[1] ?? '').length > 0) return true;
  }
  return false;
}

/** Raison du refus si la commande modifie une source par le shell, sinon `null`. */
export function shellEditVerdict(tool: string, command: string): string | null {
  const full = stripHeredocs(command);
  const bare = stripQuotes(full);
  if (tool === 'PowerShell' && PS_WRITE.test(bare) && codeTargets(full).length > 0) return REASON;
  if (redirectsToCode(bare)) return REASON;
  if (tool === 'Bash' && segmentEdits(bare, full)) return REASON;
  return null;
}
