# Sauvegardes de scène (`npm run capture -- --save …`)

Posées dans `localStorage` avant le chargement ; les champs absents prennent leur valeur par
défaut. Les heures sont absolues : à utiliser avec `--now 1800000000000`.

| Fichier | Ce qu'on voit |
|---|---|
| `timer-half.json` | session de 10 min à mi-parcours : le disque est à moitié plein |
| `timer-2min.json` | 2 minutes avant la fin : le disque à 20 %, il pulse (figé sur la capture) |
| `locked.json` | jeu verrouillé après la session : la remise du soir, la grande personne |
| `hat.json` | le conducteur à la fenêtre de la loco, en haut-de-forme (sans heure figée) |
| `alphabet.json` | prénom complet (Amélie) et 7 lettres de l'alphabet : l'album sur 3 rangées (levier au doigt dessous, 0.8 B) |
| `bindings-swapped.json` | touches changées par le parent : manette Xbox X avance, A siffle, RB change de vue ; W avance au clavier |
| `bindings-nintendo-ab.json` | manette USB (0079:0011, symboles Nintendo) : avancer et freiner échangés (`--pad nintendo`) |

Sans `--save`, le minuteur (15 min par défaut) attend le premier A : le disque est plein.

```
npm run capture -- --scene "seed=7&nodepot&hour=10&freeze=1&advance=1" --out timer-full --zoom session-disc
npm run capture -- --scene "seed=7&nodepot&hour=10&freeze=1&advance=1" --now 1800000000000 --save scripts/scenes/timer-half.json --out timer-half --zoom session-disc
npm run capture -- --scene "seed=7&nodepot&hour=10&freeze=1&advance=1" --now 1800000000000 --save scripts/scenes/timer-2min.json --out timer-2min --zoom session-disc
npm run capture -- --scene "seed=7&freeze=1&advance=4" --save scripts/scenes/locked.json --out locked --zoom session-adult
```
