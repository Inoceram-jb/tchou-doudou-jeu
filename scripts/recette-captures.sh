#!/usr/bin/env bash
# Relecture M1 d'un jalon de recette (addendums 0.3 et 0.4 §11) : toutes les vues × biomes × jour, nuit
# et averse, figées, puis une planche par biome et par condition (6 vues, 3 colonnes).
#
#   scripts/recette-captures.sh [préfixe] [paramètres d'URL en plus]
#   scripts/recette-captures.sh r "wagons=cattle,cars,tank,toys"
#   RECETTE_BIOMES=desert scripts/recette-captures.sh b
#
# Sorties : captures/<date>/<préfixe>-<biome>-<condition>-<vue>.png et
# <préfixe>-planche-<biome>-<condition>.png. Une capture prend une douzaine de secondes.
set -u
cd "$(dirname "$0")/.."

prefix="${1:-r}"
extra="${2:-}"
day="$(date +%Y-%m-%d)"
dir="captures/$day"
# Biomes relus : tous par défaut ; RECETTE_BIOMES="desert" pour un seul (jalon de biome, 0.4).
read -r -a biomes <<< "${RECETTE_BIOMES:-countryside forest mountain city desert sea candy}"
views=(chase dioramaLeft diorama cab sky cinematic)
declare -A conditions=(
  [jour]="hour=10"
  [nuit]="hour=23"
  [averse]="hour=11"
)
# Ce qui tombe pendant l'averse forcée (elle passe avant le biome) : la pluie, sauf en Bonbons.
declare -A shower=([candy]=sprinkles)
failed=0

for biome in "${biomes[@]}"; do
  for cond in jour nuit averse; do
    shots=()
    for view in "${views[@]}"; do
      name="$prefix-$biome-$cond-$view"
      scene="seed=7&biome=$biome&nodepot&autodrive&quality=0&${conditions[$cond]}&view=$view&freeze=1&advance=20"
      [ "$cond" = averse ] && scene="$scene&weather=${shower[$biome]:-rain}"
      [ -n "$extra" ] && scene="$scene&$extra"
      if npm run --silent capture -- --scene "$scene" --out "$name" >/dev/null 2>&1; then
        shots+=("$dir/$name.png")
      else
        echo "échec : $name" >&2
        failed=$((failed + 1))
      fi
    done
    if [ "${#shots[@]}" -gt 0 ]; then
      node scripts/png-sheet.mjs --cols 3 --shrink 2 \
        --out "$dir/$prefix-planche-$biome-$cond.png" "${shots[@]}" >/dev/null
      echo "$dir/$prefix-planche-$biome-$cond.png"
    fi
  done
done

echo "captures en échec : $failed"
[ "$failed" -eq 0 ]
