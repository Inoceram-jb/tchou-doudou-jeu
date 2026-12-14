# Architecture de Tchou-Doudou

Jeu web 3D (Three.js, TypeScript strict, Vite) pour les enfants de 4 à 104 ans, jouable à la manette,
au clavier et au doigt. Interface et voix en français ou en anglais (`src/i18n/`). Le code fait foi ; cette page en donne la
carte. Outils de capture et de mesure : [`outils.md`](outils.md).

## Commandes

```
npm run dev          # serveur de développement (Vite)
npm run build        # tsc --noEmit && vite build ; npm run preview pour le servir (PWA)
npm test             # tests unitaires (Vitest, logique pure, sans WebGL)
npx vitest run tests/unit/<dossier>/<fichier>.test.ts    # un fichier
npm run lint | format | typecheck                         # ESLint, Prettier, tsc
npm run gate:fast    # lint, typecheck, unitaires (scripts/gate.sh, Bash ; journal : .gate/last.log)
npm run gate:e2e tests/e2e/<fichier>.spec.ts             # la même chose, puis ce fichier e2e
npm run gate:full    # tout, e2e fichier par fichier (≈ 30 min)
npm run visual:check # référence visuelle (tests/visual/golden/)
```

## Tests

- **Unitaires** (`tests/unit/`, Vitest) : toute la logique pure (génération de la voie, entrées,
  crans de vitesse, comptage, déblocages, sauvegarde…).
- **De bout en bout** (`tests/e2e/*.spec.ts`, Playwright, serveur de dev lancé seul) : ils lisent
  l'état du jeu par `window.__tchou` (`src/debug/testHook.ts`) ; manette simulée par
  `installFakePad` (`tests/e2e/support.ts`). Sans GPU, le rendu tourne à quelques images par
  seconde : `?quality=0`, attente en temps simulé (`waitSim`), jamais de `waitForTimeout`.
- **Référence visuelle** (`tests/visual/`) : captures comparées à `tests/visual/golden/`.

## Paramètres d'URL (débogage)

`?debug` (panneau affiché ; touche **²** pour l'afficher ou le masquer), `?seed=<uint32>`,
`?timescale=<0.1..32>`, `?autodrive` (`=station` : arrêt aux gares), `?biome=countryside|forest|mountain|city|desert|sea|candy`,
`?nodepot`, `?time=<0..600>` (480 = nuit), `?event=cowOnTrack|balloon|herd|plane|convoy|shootingStar|dolphins|santa`,
`?weather=rain|snow|sprinkles|clear`, `?quality=0..4`, `?edu=balloon|count|color`, `?name=<prénom>`,
`?copilot=pad2|keyboard|off`, `?controls=touch|classic`, `?unlock=all|<id>,…`, `?stickers=all|<id>,…`,
`?wagons=cattle,cars…`, `?letters=all|A,B…` (wagon-lettres), `?session=<5..3600>` (durée de la partie, en s), `?off=beam,halo,aa`.
En développement seulement : `?hour=<0..24>`, `?view=chase|dioramaLeft|diorama|cab|sky|cinematic`,
`?freeze=1` (`&advance=<s>`), `?scene=gallery|sounds|padprobe|stickers`, `?home=1`.

Menu parent : **Ctrl+P**, Vue + Menu 3 s à la manette, ou le coin en haut à gauche 3 s au doigt,
puis une addition. Sans paramètre du jeu ni `?jouer`, l'adresse ouvre la page d'accueil
(`src/site/`, sans Three.js) ; `src/main.ts` aiguille.

## Les dossiers de `src/`

- `core/` : `Game` (racine de composition, écrans `depot` et `world`, boucle à pas fixe de
  60 Hz), `InputRouting`, `PlayerControls`, `EventBus` et `events`, `Rng`, `Pool`, `Renderer` ;
  `session/` : machine d'états de la partie, horloge, fin douce, contrôle parental.
- `input/` : manette, clavier, souris, doigt → `PlayerSlots` (J1, J2) → `InputMapper` → actions ;
  correspondances en données (`bindings`), réglables par le parent.
- `track/` : génération de la voie (`TrackGenerator`, `PieceCatalog`), `TrackPath` (chemin
  linéaire en abscisse curviligne), aiguillages (`Junction`, `JunctionSystem`), maillages.
- `train/` : vitesse (`SpeedController`, `SpeedGovernor`), `Consist`, `Train`, `TrainView`.
- `world/` : `World` (coordonne, origine flottante), biomes déclaratifs (`biomeDefs/`, un fichier
  par biome), terrain, mer et port, décor, gares, horizon, rencontres, wagons.
- `camera/` : quatre vues et leurs transitions. `depot/` : la remise (choix de la loco et des
  wagons, album). `sky/` : jour et nuit, phares, arc-en-ciel, feux d'artifice, averses, nuages.
- `life/` : animaux et passants, événements spontanés (`life/events/`, un fichier par
  événement). `edu/` : moments d'éveil (lettres, couleurs, comptage), album des lettres.
- `copilot/` : le copilote (deuxième manette, souris ou doigt). `photo/`, `stickers/`,
  `unlocks/` : photos-souvenirs, album d'autocollants, surprises.
- `audio/` : `AudioManager` (un seul `AudioContext`, limiteur), synthèse, fichiers, musique,
  ambiances ; `voice/` : `VoiceService` (clips enregistrés, synthèse vocale en repli).
- `ui/` : HUD et menu parent ; `models/` : modèles procéduraux (style jouet en bois) et maillages
  low-poly (`models/meshes/`, sources dans `assets/blender/`) ; `save/` : sauvegarde versionnée ;
  `debug/` : panneau, paramètres, crochet de test, qualité adaptative.
- **500 lignes de code au plus par fichier de `src/`** (ESLint `max-lines`).

## Principes

- **Événements** : les systèmes communiquent par un `EventBus` typé, pas par références croisées ;
  chacun expose `update(dt)` et `dispose()`. Flux : `action` → `InputRouting.onAction` →
  `SessionStateMachine.route` (menu parent, dépôt, conduite, copilote…).
- **Logique pure séparée du rendu** : testable sans WebGL ; logique à pas fixe de 60 Hz, rendu
  dans `requestAnimationFrame`.
- **Entrées par actions** (`ACCELERATE`, `WHISTLE`…), limitées en cadence ; une action, un bouton.
- **Monde déterministe** : tout tirage passe par un générateur seedé (`mulberry32`), un sous-flux
  par usage (`rng.fork('track')`…) ; `Math.random()` est interdit (même graine, même voie : testé).
  Un nouvel usage du hasard prend un nouveau sous-flux, pour ne pas décaler les autres.
- **Origine flottante** tous les ~1 000 m : la logique reste en coordonnées absolues, le rendu
  soustrait l'origine et les vues se recalent sur `onOriginShift`.
- **Biomes déclaratifs** (`BiomeDefinition`) : un biome, c'est une définition et des modèles.
- **Voix** : `VoiceService.say(clé, paramètres)` → clip `public/audio/voice/<clé>.mp3` (anglais : `voice/en/`), sinon
  synthèse vocale (fr-FR). Le prénom de l'enfant n'est jamais écrit en dur ; vide par défaut.
- **Sauvegarde** : `localStorage`, JSON versionné avec migrations, tout en `try/catch`.
- **Performance** : moins de 250 appels de dessin, décor instancié, réserves d'objets, aucune
  allocation dans la boucle chaude, `pixelRatio` ≤ 1,5.

## Garde-fous

- **Repère** : θ = `rotation.y` de Three ; direction (cos θ, −sin θ) dans (x, z) ; θ croissant =
  virage à gauche. Progression le long de +X, modèles tournés vers +X.
- **Voie** : dérive de ±15° et cap dans ±70° de la dérive, donc x strictement croissant : la voie
  ne se recroise jamais (testé).
- **Rendu** : `frustumCulled = false` sur un `BatchedMesh` ; une lumière reste dans la scène à 0
  plutôt que d'être retirée (pas de recompilation des shaders) ; `camera.near` reste 0,1 (cabine).
- **Audio** : l'`AudioContext` n'est créé qu'après une activation de la page par l'utilisateur
  (un appui de manette ne compte pas).
- **Paquets** : seuils de taille dans `scripts/bundle-check.mjs` (Three.js, le jeu, les maillages,
  la page d'accueil).
- **Page et jeu** : un paramètre ajouté à `src/debug/params.ts` l'est aussi à `GAME_PARAM_KEYS`
  (`src/site/launch.ts`, testé).

## Contenus

Modèles en code (`src/models/`) ; maillages low-poly faits dans Blender (`assets/blender/`) et
cuits en base64 (`scripts/bake-b64.mjs`). Sons : `public/audio/` ; un fichier `<nom>.mp3`
remplace la synthèse du même nom, sans code. Voix, musiques, bruitages et images de la page
d'accueil sont des **contenus réservés** : [`CONTENUS-RESERVES.md`](../CONTENUS-RESERVES.md) ;
tiers : [`CREDITS.md`](../CREDITS.md). Le service worker (`vite-plugin-pwa`) n'existe que dans le
build.
