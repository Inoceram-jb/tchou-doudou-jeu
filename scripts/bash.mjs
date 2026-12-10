// Lance un script bash avec Git Bash sous Windows, avec `bash` ailleurs (Linux, macOS).
//
//   node scripts/bash.mjs scripts/gate.sh --full
//
// Sous PowerShell ou cmd (donc sous `npm run`), `bash` désigne C:\Windows\System32\bash.exe,
// c'est-à-dire WSL : son Node (Linux, v18) ne peut pas utiliser les node_modules installés
// sous Windows (vitest : « node:util does not provide an export named styleText », 0.1.1-A).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// `git --exec-path` : <racine de Git>/mingw64/libexec/git-core ; le bash est <racine>/bin/bash.exe
// (celui-là met /usr/bin dans le PATH : awk, sed, grep).
function gitBash() {
  try {
    const execPath = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();
    const bash = join(execPath, '..', '..', '..', 'bin', 'bash.exe');
    return existsSync(bash) ? bash : null;
  } catch {
    return null;
  }
}

const bash = process.platform === 'win32' ? gitBash() : 'bash';
if (!bash) {
  console.error('Git Bash introuvable (git --exec-path) : installer Git pour Windows.');
  process.exit(2);
}
// Ctrl+C atteint aussi bash (même console) : on attend son résumé et son code de sortie.
process.on('SIGINT', () => {});
const { status, error } = spawnSync(bash, process.argv.slice(2), { stdio: 'inherit' });
if (error) {
  console.error(`${bash} : ${error.message}`);
  process.exit(2);
}
process.exit(status ?? 130);
