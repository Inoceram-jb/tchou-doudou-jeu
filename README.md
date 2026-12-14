# Tchou-Doudou

Un petit train en 3D pour les enfants de 4 à 104 ans, dans le navigateur : on conduit un train en bois
dans un monde sans fin (campagne, forêt, montagne, ville, désert, mer, pays des bonbons), on siffle,
on choisit sa voie aux aiguillages, on s'arrête en gare, on croise des animaux et on remplit un album
d'autocollants.

- **Pensé pour les tout-petits** : aucun texte à lire, aucun échec possible, une action par bouton.
- **À la manette** (Xbox ou compatible), **au clavier** ou **au doigt** (tablette, téléphone).
  Une deuxième manette peut servir de copilote à un adulte.
- **Pour les parents** : un menu protégé (`Ctrl+P` au clavier, Vue + Menu 3 secondes à la manette,
  ou le coin en haut à gauche 3 secondes au doigt) règle la durée de la partie, le prénom de
  l'enfant, les touches et l'album photo.
- **Rien ne sort de l'appareil** : aucune analytique, aucun cookie ; la sauvegarde reste dans le
  navigateur.
- Interface et voix **en français ou en anglais**.

## Lancer le jeu

Il faut [Node.js](https://nodejs.org/) 22.

```
npm install
npm run dev
```

Puis ouvrir l'adresse affichée (par défaut `http://localhost:5173/`) : la page d'accueil rappelle
les commandes, et son bouton lance le jeu (ou directement : `http://localhost:5173/?jouer`).

Version de production, installable hors ligne (PWA) :

```
npm run build
npm run preview
```

## Tests

```
npm test                         # tests unitaires (Vitest)
npx playwright install chromium  # une fois, pour les tests de bout en bout
npx playwright test tests/e2e/<fichier>.spec.ts
npm run lint && npm run typecheck
```

La carte du code (dossiers, principes, paramètres de débogage) : [`docs/architecture.md`](docs/architecture.md) ;
les outils de capture et de mesure : [`docs/outils.md`](docs/outils.md).

## Licences

- **Code** : GNU GPL version 3 ou ultérieure (`GPL-3.0-or-later`), voir [`LICENSE`](LICENSE).
  Copyright © 2026 les auteurs de Tchou-Doudou.
- **Contenus réservés** : les voix, les musiques, les bruitages, les images de la page d'accueil et
  les maillages du hibou et de l'avion **ne sont pas sous GPL** ; tous droits réservés. Liste et conditions :
  [`CONTENUS-RESERVES.md`](CONTENUS-RESERVES.md).
- **Tiers** (police, bibliothèques, texture de fumée) : [`CREDITS.md`](CREDITS.md).

## À savoir

- Ce dépôt est une **copie publiée** du projet, mise à jour à chaque version. Les contributions
  (pull requests) ne sont pas attendues.
- Les commentaires du code renvoient parfois à des **documents de conception non publiés**
  (« addendum 0.4 §3 », « GDD », fichiers de `docs/`).
- Le code a été écrit avec l'aide d'agents d'IA ; certains contenus réservés ont été générés par
  des outils d'IA (détail dans `CONTENUS-RESERVES.md`).

---

## In English

Tchou-Doudou is a 3D toy-train game for 3-to-5-year-olds, played in the browser with a gamepad, a
keyboard or a touch screen. The game and its voices are in English or French.

- **Code**: GNU General Public License v3.0 or later (`GPL-3.0-or-later`), see [`LICENSE`](LICENSE).
  Copyright © 2026 the Tchou-Doudou authors.
- **Reserved content** (voices, music, sound effects, home page images, owl and plane meshes): **not** covered
  by the GPL, all rights reserved. See [`CONTENUS-RESERVES.md`](CONTENUS-RESERVES.md) for the list
  and terms.
- Run it with Node.js 22: `npm install`, then `npm run dev`. Code overview (in French):
  [`docs/architecture.md`](docs/architecture.md).
- This repository is a published copy; contributions are not expected.
