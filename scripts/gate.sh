#!/usr/bin/env bash
# Porte de qualité (addendum 0.1.1 §A1) : le seul moyen de valider.
#
#   scripts/gate.sh --fast            lint, typecheck, tests unitaires (défaut)
#   scripts/gate.sh --e2e <fichier>   lint, typecheck, puis ce fichier e2e seul
#   scripts/gate.sh --full            lint, typecheck, unitaires, build, bundle, puis chaque e2e
#
# Arrêt à la première erreur, code de sortie ≠ 0 en cas d'échec.
# À l'écran : une ligne par étape, puis le résumé des durées. Log complet : .gate/last.log.
# Les e2e passent fichier par fichier, en séquence, avec un seul worker : d'un seul bloc,
# Playwright a été tué faute de mémoire sur une machine de 16 Go (V0.1).
# Fonctionne sous Git Bash (Windows) et sous Linux. Sous Windows, passer par `npm run gate*`
# (scripts/bash.mjs choisit Git Bash) : le `bash` de PowerShell est celui de WSL.
set -u -o pipefail

cd "$(dirname "$0")/.." || exit 2
GATE_DIR=.gate
LOG=$GATE_DIR/last.log
STEP_LOG=$GATE_DIR/step.log
mkdir -p "$GATE_DIR"
: > "$LOG"
# Sorties sans couleurs (Playwright lit FORCE_COLOR, vitest NO_COLOR) : log lisible, comptes lisibles.
export FORCE_COLOR=0 NO_COLOR=1

# Mémoire libre au départ (Mo) : sous ≈ 6 Go, les e2e risquent d'être tués (V0.1, 0.1.1-A).
free_mb() {
  awk '/^MemAvailable:/ {a = $2} /^MemFree:/ {f = $2} END {print int((a ? a : f) / 1024)}' \
    /proc/meminfo 2>/dev/null || echo 0
}

usage() {
  echo "usage : scripts/gate.sh [--fast | --e2e <fichier> | --full]" >&2
  exit 2
}

mode=${1:---fast}
target=
case "$mode" in
  --fast | --full) [ $# -le 1 ] || usage ;;
  --e2e)
    [ $# -eq 2 ] || usage
    target=$2
    [ -f "$target" ] || { echo "fichier e2e introuvable : $target" >&2; exit 2; }
    ;;
  *) usage ;;
esac

now_ms() { date +%s%3N; }

# 1234 ms -> « 1,2 s » ; 75000 ms -> « 1 min 15 s »
fmt() {
  local ms=$1
  if ((ms >= 60000)); then
    printf '%d min %02d s' $((ms / 60000)) $(((ms % 60000) / 1000))
  else
    printf '%d,%d s' $((ms / 1000)) $(((ms % 1000) / 100))
  fi
}

summary=()
gate_start=$(now_ms)
memory="Mémoire libre au départ : $(free_mb) Mo"
echo "$memory"
if [ "$mode" != --fast ] && (($(free_mb) < 6000)); then
  echo "Attention : moins de 6 Go libres, les e2e risquent d'être tués faute de mémoire."
fi

finish() {
  local code=$1
  local total=$(($(now_ms) - gate_start))
  echo
  echo "── Résumé ($mode) ──"
  printf '%s\n' "${summary[@]}"
  echo "Total : $(fmt "$total")    $memory    Log complet : $LOG"
  if ((code == 0)); then echo "GATE VERTE"; else echo "GATE ROUGE"; fi
  rm -f "$STEP_LOG"
  exit "$code"
}
trap 'echo; summary+=("  interrompu"); finish 130' INT

# Compte de tests lu dans la sortie de l'étape : vitest « Tests  717 passed (717) »,
# Playwright « 5 passed (1.2m) » (la ligne « Test Files  86 passed » de vitest est écartée).
counts() {
  sed -E 's/\x1b\[[0-9;]*m//g' "$STEP_LOG" |
    grep -aE '^ *(Tests +)?[0-9]+ (passed|failed|flaky|skipped)' |
    grep -aoE '[0-9]+ (passed|failed|flaky|skipped)' | paste -sd ',' - | sed 's/,/, /g'
}

# step <nom> <commande…> : lance, chronomètre, journalise ; s'arrête au premier échec.
step() {
  local name=$1
  shift
  local t0 code dt info
  t0=$(now_ms)
  printf '▶ %s … ' "$name"
  echo "===== $name : $* =====" >> "$LOG"
  "$@" > "$STEP_LOG" 2>&1
  code=$?
  cat "$STEP_LOG" >> "$LOG"
  dt=$(($(now_ms) - t0))
  info=$(counts)
  [ -n "$info" ] && info="  ($info)"
  if ((code == 0)); then
    echo "ok, $(fmt "$dt")"
    summary+=("$(printf '  ok     %12s  %s%s' "$(fmt "$dt")" "$name" "$info")")
  else
    echo "ÉCHEC, $(fmt "$dt")"
    summary+=("$(printf '  ÉCHEC  %12s  %s%s' "$(fmt "$dt")" "$name" "$info")")
    echo "── 40 dernières lignes de « $name » ──"
    tail -n 40 "$STEP_LOG"
    finish "$code"
  fi
}

e2e() {
  step "e2e $(basename "$1")" npx playwright test "$1" --workers=1 --reporter=line
}

step lint npx eslint .
step typecheck npx tsc --noEmit --pretty false

case "$mode" in
  --fast)
    step unitaires npx vitest run --passWithNoTests
    ;;
  --e2e)
    e2e "$target"
    ;;
  --full)
    step unitaires npx vitest run --passWithNoTests
    step build npx vite build
    step bundle node scripts/bundle-check.mjs
    for f in tests/e2e/*.spec.ts; do e2e "$f"; done
    ;;
esac

finish 0
