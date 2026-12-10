// Hook PreToolUse de Claude Code (.claude/settings.json, outils Bash et PowerShell) : refuse une
// commande qui modifie une source par le shell (règle de CLAUDE.md ; logique : lib/shellEdit).
// Lit l'appel en JSON sur l'entrée ; en cas de refus, écrit la décision en JSON. Ne bloque
// jamais sur une erreur à lui : une entrée illisible laisse passer la commande.
import { shellEditVerdict } from '../lib/shellEdit.ts';

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  try {
    const call = JSON.parse(input) as { tool_name?: string; tool_input?: { command?: string } };
    const reason = shellEditVerdict(call.tool_name ?? '', call.tool_input?.command ?? '');
    if (reason) {
      const hookSpecificOutput = {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      };
      process.stdout.write(JSON.stringify({ hookSpecificOutput }));
    }
  } catch {
    // Entrée illisible : on laisse passer.
  }
});
