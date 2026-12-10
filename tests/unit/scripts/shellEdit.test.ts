import { describe, expect, it } from 'vitest';
import { shellEditVerdict } from '../../../scripts/lib/shellEdit';

const bash = (command: string): string | null => shellEditVerdict('Bash', command);
const ps = (command: string): string | null => shellEditVerdict('PowerShell', command);

describe('Hook « sources par Edit/Write seulement » (CLAUDE.md, façon de travailler)', () => {
  it('refuse sed -i (et ses variantes) sur un fichier de code', () => {
    expect(bash("sed -i 's/a/b/' src/world/World.ts")).toMatch(/Edit/);
    expect(bash('sed -Ei -e "s/a/b/" tests/e2e/depot.spec.ts')).not.toBeNull();
    expect(bash("sed --in-place 's/a/b/' scripts/gate.sh")).not.toBeNull();
    expect(bash("cd /c/p && sed -i.bak 's/a/b/' src/a.tsx")).not.toBeNull();
    // Le cas du jalon E : le fichier passe par une variable.
    expect(bash("f=tests/unit/a.test.ts && sed -i -e '34s/x/y/' $f")).not.toBeNull();
    expect(bash("perl -pi -e 's/a/b/' src/a.ts")).not.toBeNull();
  });

  it('refuse node -e et python qui écrivent, et python lu sur l’entrée', () => {
    expect(bash(`node -e "require('fs').writeFileSync('src/a.ts', '')"`)).not.toBeNull();
    expect(bash("python - <<'EOF'\nprint(1)\nEOF")).not.toBeNull();
    expect(bash(`python3 -c "open('src/a.ts','w').write('')"`)).not.toBeNull();
  });

  it('refuse les redirections et tee vers un fichier de code', () => {
    expect(bash("cat >> src/a.ts <<'EOF'\nexport {};\nEOF")).not.toBeNull();
    expect(bash('echo x > "tests/unit/a.test.ts"')).not.toBeNull();
    expect(bash('printf x | tee -a src/b.ts')).not.toBeNull();
  });

  it('PowerShell : refuse Set-Content, Out-File, Add-Content, WriteAllText sur un fichier de code', () => {
    expect(ps("(Get-Content src/a.ts) -replace 'a','b' | Set-Content src/a.ts")).not.toBeNull();
    expect(ps("'x' | Out-File -Encoding utf8 tests/a.test.ts")).not.toBeNull();
    expect(ps("[IO.File]::WriteAllText('src/a.ts', 'x')")).not.toBeNull();
  });

  it('laisse passer la lecture, les commandes du projet, les messages de commit et le brouillon', () => {
    for (const ok of [
      'sed -n 40,110p src/audio/AnimalChorus.ts',
      "grep -n 'sed -i' docs/sessions/0.3-D.md",
      'npm run gate:e2e tests/e2e/wagons.spec.ts 2>&1 | tail -8',
      'cat src/a.ts > /dev/null',
      `git commit -qam "fix: plus de sed -i sur src/a.ts ; node -e writeFileSync"`,
      "git commit -F - <<'EOF'\nsed -i 's/a/b/' src/a.ts\nEOF",
      'node --version',
      "node -p \"require('./package.json').version\"",
      "sed -i 's/a/b/' docs/notes.md",
      'echo x > /c/Users/me/AppData/Local/Temp/claude/scratchpad/a.ts',
      'npx vitest run tests/unit/wagons 2>&1 | grep -E "×|Tests"',
    ]) {
      expect(bash(ok), ok).toBeNull();
    }
    expect(ps('Get-Content src/a.ts | Select-Object -First 5')).toBeNull();
    expect(ps("Set-Content $env:TEMP\\claude\\x.ts 'x'")).toBeNull();
  });
});
