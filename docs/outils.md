# Outils de capture et de mesure (`scripts/`)

Les commandes courantes sont dans `docs/architecture.md` ; le détail ici. Tous écrivent dans `captures/<date>/` (ignoré par git), sauf mention.

## Captures

```
npm run capture -- --scene "seed=7&biome=forest&hour=9&view=chase&freeze=1&advance=20"   # une scène figée
npm run capture -- --site --size 1280x720 [--touch] [--save <fichier.json>]   # page d'accueil (0.5) ;
#   --touch : écran tactile sans survol (téléphone, tablette : l'avertissement s'affiche)
#   --full : toute la page (ATTENTION : la capture pleine page perd l'émulation tactile) ;
#   --sky day|night : de jour ou de nuit, quelle que soit l'heure
#   --no-hud (avec --scene) : le monde seul, sans HUD ni prénom (image provisoire de la page)
#   --css "<règles>" (répétable) : CSS ajouté avant la capture, pour un fond de maquette (0.8 C :
#   --css ".hud-buttons, .menu-reminder { visibility: hidden !important; }")
#   --size 1920x1080 (captures à recadrer), --out <nom>, --now <ms> (heure figée), --save <fichier.json>
#   (sauvegarde posée avant le chargement : scripts/scenes/README.md), --zoom <data-testid> (gros plan
#   d'un élément du HUD), --hud-class <classe> (état du HUD difficile à provoquer)
#   --click moon|sun : clic du copilote sur l'astre puis capture de sa réaction ; scène NON figée,
#   avec copilot=keyboard&timescale=0.1 (le clin d'œil dure 0,9 s, le rire 1,4 s)
#   --surprise : capture quand la carte d'une surprise est à l'écran (avec unlock=<id>, scène NON
#   figée : la carte de candyLand sur la voie, 0.4 E)
#   --press <touche> (répétable) : appuis de J1 avant la capture, scène NON figée ; --hud-class est
#   alors posée après et tenue (icône d'une vue : --press KeyC --hud-class show-camera --zoom hud-camera)
#   --wait-for <sélecteur> : après les appuis, attendre que l'élément soit visible (2 min au plus) ;
#   butoir : --scene "nodepot&seed=7" --press ArrowDown --wait-for ".hud-button-a.hint"
#   --pad xbox|playstation|nintendo|generic (répétable) : manette simulée qui devient J1 (X), la 2e
#   copilote (LB, avec copilot=pad2) ; scène NON figée ; sans --pad, le HUD est au clavier
#   (symboles d'une famille : --pad playstation --hud-class show-reminders --zoom hud-buttons)
#   --bindings : menu parent ouvert sur le panneau des touches (avec --size 1100x900 ; touches
#   changées : --save scripts/scenes/bindings-swapped.json)
#   --photo : le copilote prend une photo (pavé 9 ; scène NON figée avec copilot=keyboard) :
#   <nom>-vignette.png (la vignette en vol) et <nom>-photo.jpg (le JPEG encadré, tel qu'on le
#   télécharge) ; --album : menu parent ouvert sur « Photos… » (avec --size 1100x900)
scripts/recette-captures.sh r "wagons=cattle,cars,tank,toys"   # relecture M1 : 6 vues × 4 biomes × jour, nuit,
#   averse (72 captures, 12 planches r-planche-<biome>-<condition>.png, ≈ 15 min)
npm run capture:gallery                                 # locos et wagons, 4 angles + face, planche index.html
npm run capture:gallery -- --hat topHat --out v3-apres  # locos avec conducteur (?hat=topHat|cap|crown)
npm run capture:gallery -- --items umbrella --out b-parapluies   # seulement les modèles dont le nom commence
#   ainsi (umbrella-pedestrian, umbrella-child : le piéton et l'enfant sous leur parapluie, 0.3)
node --experimental-strip-types scripts/find-moments.ts [seed] [requête]   # instants : aiguillage, gare, 1re borne, 1er passage à niveau
node --experimental-strip-types scripts/find-stat.ts "<requête>" <compteur> [valeur]   # instant où state().<compteur> atteint la valeur (ex. wagonCars) ; sticker:<id> : instant où l'autocollant est gagné (lieu remarquable en vue)
node --experimental-strip-types scripts/watch-stats.ts "<requête>" <c1,c2,…> [until=60] [every=2]   # relevé des compteurs toutes les `every` s simulées (ex. dolphinLeaps,dolphinsAground)
node --experimental-strip-types scripts/rarity-sessions.ts [1,2,3] [minutes=15] [requête]   # rareté dans le vrai jeu (0.4 R) : biome proposé à chaque aiguillage, biomes parcourus, surprises ; ≈ 1 min par session ; `unlock=candyLand` pour Bonbons
```

## Images

```
node scripts/png-crop.mjs <png> <x,y,l,h> --out <zoom.png> [--scale 4]          # gros plan
node scripts/png-sheet.mjs --cols 2 [--shrink 2] --out <planche.png> <a.png> …   # planche avant | après
node scripts/png-diff.mjs <avant.png> <après.png> [--out diff.png]               # où deux captures diffèrent
npm run visual:check      # référence visuelle (tests/visual/golden/) ; visual:update sur décision explicite
npm run horizon:check     # rayures de l'horizon (60 zooms)
npm run stickers [-- --only cow,rain]   # autocollants (0.3) : public/stickers/<id>.webp + planche
npm run webp -- <entrée.png> <sortie.webp> [--width 1600] [--quality 0.8]   # WebP par Chromium (0.5)
npm run maquette -- <maquette.html> [--only <préfixe>]   # maquette HTML → captures/<date>/maquette-<vue>.png (0.8) ;
#   la page déclare ses vues (window.MAQUETTE_SHOTS : name, query, width, height), rendues en tactile émulé ;
#   balise viewport obligatoire (sinon le téléphone est mis en page à 980 px puis réduit)
node scripts/bake-b64.mjs src/models/meshes/<id>.ts <export.b64> [NOM_MESH_B64]   # maillage Blender exporté → constante *_MESH_B64 (0.7) ; nommée si le module en a plusieurs (avion et hélice, 0.9 D2)
"<blender.exe>" -b --factory-startup --python scripts/blend-clean.py -- assets/blender/<id>.blend …
#   avant publication : chemins de la machine retirés des .blend (sortie du rendu, sélecteur de fichiers)
```

Vue d'un animal sous un autre angle, dans le rendu du jeu : `npm run stickers -- --only <id> --toward 1,0.12,0`
(face ; `0,0.08,1` côté ; écrit `captures/<date>/<id>-vue.webp`, sans toucher à l'autocollant).
Un animal en scène, de près : `?biome=forest&autodrive&nodepot&edu=count&freeze=1&advance=8` en
`--size 1920x1080`, puis `png-crop` (les lapins et cerfs à compter se posent près de la voie).

Autocollants : le studio de pose (`?scene=stickers`, dev ; `src/debug/stickerPoses.ts`) photographie
les vrais modèles du jeu sur fond transparent, puis `stickerCut.ts` les recadre et ajoute le bord blanc
découpé (scènes de ciel sur pastille). Un modèle change : relancer pour ses autocollants (`--only`).
Un dessin déposé à la main sous le même nom remplace l'image, sans code (ne plus relancer pour lui).
Notification en jeu : animation CSS de 2 s, trop courte pour `npm run capture` en rendu logiciel ;
la relancer dans la page juste avant le cliché (`StickerToast.show` : retirer puis remettre `show`).

## Mesures et documents

```
npm run publish:public [-- --dry-run] [--out ../tchou-doudou-jeu]   # copie publique depuis HEAD (0.9) :
#   liste blanche et motifs interdits de docs/publication-liste.txt (non publiée) ; un motif hors de ses
#   fichiers permis bloque la copie ; rapport .gate/publish-public.md ; gitleaks (GITLEAKS ou PATH)
node --experimental-strip-types scripts/draw-calls.ts ["seed=7&nodepot&hour=12" …]   # draw calls, triangles
node --experimental-strip-types scripts/decor-triangles.ts [biome]   # triangles de chaque objet du décor, moyenne × densité par biome
node --experimental-strip-types scripts/voice-sheet.ts [prénom]   # docs/voix/feuille-enregistrement.md
node --experimental-strip-types scripts/voice-script-en.ts   # docs/voice-script-en.md (répliques anglaises à relire)
node scripts/make-icons.mjs   # icônes de la PWA et de l’écran d’accueil d’iOS (public/icons/)
```

## Appareils tactiles (0.8)

```
npm run capture -- --scene "seed=7&nodepot&quality=0&hour=10&freeze=1&advance=8" --touch --size 1180x820
#   le jeu en émulation tactile (hasTouch + isMobile : le mode tactile se met tout seul) ;
#   tailles : iPad 1180x820, iPhone 844x390, Motorola 654x265 (Chrome, zoom 133 %, barre d'adresse)
npx vite --host --port 5180   # serveur de dev ouvert au réseau : iPad et iPhone en Wi-Fi
#   (http://<IP du PC>:5180/?jouer&debug ; en http : ni service worker, ni installation, ni storage.persist)
npm run android -- setup      # Motorola en USB : redirections (5180, DevTools 9222), écran éveillé, paysage
npm run android -- suite      # campagne, ville, nuit, averse : i/s (rAF), niveau, draw calls, son ; captures
#   de l'écran réel (adb screencap) dans captures/<date>/android-<nom>.png
npm run android -- measure --scene "biome=city&time=480" --label ville-nuit   # une scène
npm run android -- soak --minutes 10   # i/s, niveau et température de la batterie toutes les 30 s
npm run android -- check      # vrais touchers sur le téléphone : gros A, sifflet, son, levier (🐆 touché,
#   glissé jusqu'à l'arrêt), dépôt à l'arrêt, coin 3 s → addition ; écran réel : android-levier.png
npm run android -- screen --port 4173   # page déjà ouverte (ici le jeu installé) : écran en px CSS et
#   hauteur réelle des commandes au doigt en cm (densité : dumpsys display) ; Motorola installé :
#   722×325 à ×3,3, cran 1 cm, sifflet 1,8 cm (3 décembre)
npm run android -- restore    # veille et rotation d'origine (à faire en fin de session)
# Installé sur le Motorola (vrai plein écran : le serveur de dev n'a pas de service worker, Chrome n'y
# fait qu'un raccourci avec une barre de titre) : npm run build, npx vite preview --host --port 4173
# (sans --host, Windows n'écoute que sur [::1] : la redirection USB, en 127.0.0.1, ne trouve rien),
# adb reverse tcp:4173 tcp:4173, puis localhost:4173/?jouer → ⋮ → « Installer l'application ».
# Jamais sur le port du serveur de dev : le service worker y resterait et servirait l'ancien build.
```

Pièges : `?debug` coûte environ 6 % d'images sur le Motorola (l'overlay) ; l'outil mesure sans.
L'écran du Motorola passe seul de 60 à 90 Hz : à 90 Hz, le jeu tombe à 45 i/s (une image sur deux)
et la qualité adaptative, qui ne remonte jamais, descend au plus bas ; noter la fréquence
(`adb shell dumpsys SurfaceFlinger | grep vsyncRate`) avec chaque mesure. Playwright (`connectOverCDP`) se bloque sur le Chrome du
téléphone (il s'attache à tous les onglets) : l'outil a son client CDP, limité à l'onglet du jeu ;
Chrome Android refuse `/json/new`, l'onglet s'ouvre par un intent adb.

## Hook de Claude Code

`.claude/settings.json` (non publié) lance `scripts/hooks/no-shell-edit.ts` avant chaque commande Bash ou PowerShell de l'agent : il refuse `sed -i`, `perl -i`, `node -e` ou `python -c` qui écrivent, `python -`, les redirections `>`/`>>`/`tee` et `Set-Content` (et ses cousins) vers un fichier de code (`.ts`, `.js`, `.json`, `.css`, `.html`, `.sh`…), hors du brouillon. Règles et cas couverts : `scripts/lib/shellEdit.ts`, `tests/unit/scripts/shellEdit.test.ts`. Pour le revoir ou le couper : `/hooks`.

## Voix enregistrée (jalon V)

```
npm run voice:split [-- --dry] [--force] [--only prise-218.wav[,reprise-017.wav]]
#   docs/voix/prises/*.wav → public/audio/voice/<clé>.mp3
#   + page d'écoute docs/voix/ecoute/index.html ; réglages : --gap 1.2 (silence entre deux répliques),
#   --cancel 4.5 (silence qui annule), --threshold -48 (seuil de silence, dB ; sinon bruit du début + 12)
#   Fichiers : prise.wav ou prise-<n°>.wav (commence à la réplique n°), reprise-<n°>.wav (une seule,
#   remplace). Un fichier de prise dont le compte ne colle pas n'écrit rien (--force : quand même).
#   ⚠ Sans --only : relit TOUTES les prises et efface docs/voix/ecoute/ ; les clips du Père Noël
#   (queue de 0,8 s retouchée à part, 0.8.1) seraient refaits. Une prise nouvelle : --only <fichier>
#   (ces fichiers seulement ; page d'écoute dans docs/voix/ecoute/<nom>, les autres pages restent).
node --experimental-strip-types scripts/voice-fake-take.ts --out <dossier> [--from 1] [--to 12] \
  [--error 5] [--breath 8] [--breaths] [--breath-amp 0.15] [--rest 6] [--clicks] [--name prise-001.wav]
#   prise factice (SAPI, Windows) : faux départ, souffle(s) (0,15 ≈ 20 dB sous la voix), pause redite, clics
```

Chaîne (`scripts/lib/voiceFrames.ts`) : prise décodée en 16 kHz, passe-haut 80 Hz ; trames de 10 ms, niveau et voix (pic d'autocorrélation entre 80 et 400 Hz) ; seuil de silence : médiane des 2,5 premières secondes + 12 dB (le clic de départ ne la fausse pas). Une réplique a au moins 50 ms de voix ; souffles, clics et bruits de bouche comptent comme du silence ; un bruit bref (≤ 0,15 s) à moins de 0,3 s de la voix lui appartient, de proche en proche (le « te » de « verte » après sa tenue ; un souffle arrête la recherche) ; après la voix, un bruit qui la touche (≤ 30 ms) lui appartient même long (« teu ») ; une réplique commence 0,2 s au plus avant sa voix (inspiration collée) et finit 0,5 s au plus après (« Quatre », « Neuf »). Puis bruits voisés écartés (18 LU sous la voix), coupe à 50 ms, −16 LUFS mesurés en boucle sur 3 s (EBU R128 ; `loudnorm` passe en mode dynamique sous 3 s), rotateur de phase (4 passe-tout, de 120 à 600 Hz : crêtes dissymétriques de la voix d'homme, 1,4 à 4,4 dB de gagnés), limiteur à −1 dBFS, deux passes de rattrapage, MP3 mono 44,1 kHz VBR (`-q:a 4`). Prise réelle (16 novembre 2026, casque-micro, 9 prises et 7 reprises) : 198 répliques sans écart, de −17,1 à −15,9 LUFS, en 1 min 13. Essai sur 2 prises factices (15 novembre 2026 : souffle dans chaque pause, collé une fois sur deux, à 20 dB sous la voix ; clics ; pause redite ; faux départs) : 54 répliques justes, 3 annulées, 65 bruits écartés, en 25 s. La feuille : sections de 35 répliques au plus (`TAKE_MAX` de `voice-sheet.ts`).

## Bruitages générés (0.6)

```
npm run sfx:generate -- [--only moo,gulls] [--skip gulls] [--variants 2] [--model el3,el2,mirelo,sonilo] [--dry-run]
#   prompts docs/audio/sfx-prompts.json → docs/audio/candidats/<son>/<son>[-<voix>]-<modèle>-<n>.mp3 + manifest.json
#   (journal : modèle, date, prompt, voix, requête fal, graine si le modèle en rend une) ; clé FAL_KEY de .env.local
#   un son peut avoir plusieurs prompts (champ voice : grave, moyen, aigu…) ; --only prend toutes ses voix
npm run sfx:page -- [--only …] [--since 2026-11-30T09:00] [--out docs/audio/ecoute/passe2]
#   page d'écoute docs/audio/ecoute/index.html : modèles à l'aveugle (lettres, ordre propre à chaque son),
#   voix affichée, copies à −20 LUFS, vote par extrait gardé dans le navigateur (par fichier), « Exporter » (Markdown)
npm run sfx:install -- [--only moo,rail] [--dry-run]
#   docs/audio/sfx-choix.json (par son : candidats retenus dans l'ordre de jeu, crête facultative ; `from` : candidats d'un autre son)
#   → public/audio/sfx|ambience/<son>.mp3, <son>-2.mp3… ; mono 44,1 kHz MP3 96 kb/s, silence rogné (pas
#   des boucles), crête −3 dBFS (sfx) ou −12 (ambiances) à ±1 dB près ; anciens fichiers du son retirés
```

Pièges : une copie d'écoute à −20 LUFS remonte le souffle d'un choc très faible (`tac`) qu'on n'entend plus en jeu à sa crête ; Chrome décode un MP3 bouclé sans trou au raccord (vérifié, 0.6 D).

Modèles (`MODELS` de `scripts/lib/falSfx.ts`) : `el3` ElevenLabs SFX V3 et `el2` V2 (0,002 $/s, boucle sans couture ; V2 : 22 s au plus, retiré par fal le 1er février 2027), `mirelo` Mirelo SFX 2.0 (0,01 $/s, `avoid` → `negative_prompt`, graine), `sonilo` Sonilo v1.1 (0,0018 $/s). Sorties : V3, V2, Sonilo en stéréo 44,1 kHz ; Mirelo en mono 48 kHz.

Comparer avec une version antérieure (draw calls, référence visuelle) : un worktree de cette version, avec `node_modules` en jonction (`mklink /J`) ; **retirer la jonction (`rmdir`) avant `git worktree remove`**, sinon la suppression la traverse. Les polices n'y sont pas servies (hors de la liste de Vite) : le texte du HUD diffère.
