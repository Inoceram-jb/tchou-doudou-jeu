# Crédits

Code : GNU GPL v3 ou ultérieure ([`LICENSE`](LICENSE)). Voix, musiques, bruitages, images de la
page d'accueil, maillages du hibou et de l'avion : **contenus réservés** ([`CONTENUS-RESERVES.md`](CONTENUS-RESERVES.md)).
Règle du projet : un fichier de tiers n'entre que sous CC0, CC-BY, MIT ou OFL, et il est crédité
ici. Aucune marque (ni personnage, ni compagnie de chemin de fer, ni fabricant de jouets).

Les renvois à `docs/` désignent les documents de travail du projet, non publiés.

## Tiers

| Quoi | Où | Licence |
|---|---|---|
| Texture de fumée, Kenney « Smoke Particles » (seul `whitePuff00.png` est gardé) | `public/textures/kenney-smoke-particles/` | CC0 (https://kenney.nl) |
| Polices Fredoka et Baloo 2 (`@fontsource/fredoka`, `@fontsource/baloo-2`) | dépendances npm | SIL OFL 1.1 |
| Three.js, simplex-noise (dans le jeu) ; Workbox (`vite-plugin-pwa`, service worker) | dépendances npm | MIT |
| Outils de développement (Vite, Vitest, Playwright, ESLint…) | dépendances npm | voir chaque paquet |

Aucune analytique, aucun cookie.

## Fait en code (GPL)

- Locomotives, wagons, conducteur et chapeaux, dépôt, remise, gares, décor : **modèles procéduraux**
  (`src/models/`). Animaux et éléments de décor modélisés dans Blender (sources : `assets/blender/`),
  intégrés en données (`src/models/meshes/`), sauf le hibou et l'avion (réservés, ci-dessous).
- Autocollants (`public/stickers/`) : photographies des modèles du jeu (`npm run stickers`), sauf
  ceux du hibou et de l'avion. Icônes de la PWA : dessinées en SVG par `scripts/make-icons.mjs`.
- Sons synthétisés en WebAudio (`src/audio/`) : cloche du tram, « clac » d'attelage, clic des phares,
  jet de la citerne, sons de l'éveil (sauf le feu d'artifice), l'oiseau et 9 ambiances sur 11 ; ils
  servent aussi de repli quand un fichier manque.

## Contenus réservés : origine

- **Voix** (`public/audio/voice/`) : enregistrées par l'un des auteurs (`docs/voice-script.md`) ;
  repli sur la synthèse vocale du navigateur.
- **Voix anglaises** (`public/audio/voice/en/`) : générées en décembre 2026 par l'API de **fal.ai**
  (compte payant) avec **Eleven v4** (`elevenlabs/tts/eleven-v4`) et, pour la Lune, **Gemini 3.8
  Flash TTS** (`google/gemini-3.8-flash-tts`) ; textes et tons dans `scripts/voice-casting.ts` et
  `scripts/voice-generate.ts`. Le rire du Soleil est celui de la voix française.
- **Musiques** (`public/audio/music/`, 16 pistes) : générées avec **Lyria 3.5** (Google, dans l'appli
  Gemini, offre payante Google AI Pro, active pour toutes les générations, résiliée depuis), titres dans `public/audio/music/music_titles.txt`, prompts dans
  `docs/archive/v0.1/music-prompts.md` et `docs/audio/prompts.md`. Relevé (26 novembre 2026) :
  Google ne revendique pas la propriété des contenus générés ; chaque piste porte le filigrane
  SynthID ; pas de texte officiel propre à Lyria sur la redistribution.
- **Bruitages et ambiances** (`public/audio/sfx/`, `public/audio/ambience/`, 32 sons) : générés par
  l'API de **fal.ai** (compte payant) avec **ElevenLabs Sound Effects V3** (`elevenlabs/sound-effects/v3`,
  badge « Commercial use » sur fal), et quelques extraits de **Mirelo SFX 2.0**, **Sonilo SFX v1.1**
  et **ElevenLabs Sound Effects V2** ; grelots du traîneau (`sfx/sleighbells.mp3`) : ElevenLabs V3.
  Prompts : `docs/audio/sfx-prompts.json` ; choix : `docs/audio/sfx-choix.json` ; journal de
  chaque génération (modèle, date, prompt, graine) : `docs/audio/candidats/manifest.json` (local,
  non suivi) ; mise au format :
  `npm run sfx:install` (ffmpeg). CGU de fal (relues le 9 décembre 2026, version du 8 septembre
  2026) : aucun droit revendiqué sur les résultats, aucune clause sur une activité génératrice de
  revenus ni sur les dons (l'ancienne réserve n'y figure plus) ; les conditions propres à chaque
  modèle s'appliquent, et chacun des modèles cités porte le badge « Commercial use » sur fal ;
  interdit : entraîner une IA avec les résultats.
- **Images de la page d'accueil** (`public/site/`) : `decor-jour`, `train`, `vache`, `ballon-rouge`
  et `ballon-jaune` générées avec **Antigravity** (Google, `image-generator`) ; `decor-nuit` et
  `ballon-bleu` dérivées en canvas ; chiffres et lettres rendus en WebGL sur la police Fredoka ;
  détourage par `npm run cutout`. Moutons (`mouton-1`, `mouton-2`) : générés par l'API de
  **fal.ai** avec **Grok Imagine 2.0** (`xai/grok-imagine-image/v2.0/edit`) d'après l'autocollant
  du mouton. Journaux : `docs/site/calques/prompts-utilises.md`, `docs/planches-0.7.md`.
- **Maillage du hibou** (`src/models/meshes/owl.ts`, et l'autocollant `public/stickers/owl.webp`) :
  généré par l'API de **fal.ai** avec **Meshy T2** (`meshy/t2/image-to-3d`, badge « Commercial use »
  sur fal) d'après une planche elle-même générée par fal, puis retouché dans Blender. Journal :
  `docs/planches-0.7.md`. Mêmes conditions et même réserve que les bruitages.
- **Maillage de l'avion** (`src/models/meshes/plane.ts`, corps et hélice, et l'autocollant
  `public/stickers/plane.webp`) : généré par l'API de **fal.ai** avec **Meshy T2.5**
  (`meshy/t2.5/image-to-3d`, badge « Commercial use » sur fal, relevé le 9 décembre 2026) d'après une
  planche générée avec **Nano Banana 3** dans le bac à sable de fal, puis retouché dans Blender.
  Journal : `docs/planches-0.9.md`. Mêmes conditions et même réserve que le hibou.
