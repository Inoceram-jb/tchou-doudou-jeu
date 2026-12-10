# Contenus réservés

Le code de Tchou-Doudou est sous GNU GPL v3 ou ultérieure ([`LICENSE`](LICENSE)). **Les fichiers
ci-dessous ne le sont pas** : tous droits réservés, dans toute la mesure permise par la loi
applicable.

| Fichiers | Contenu | Origine |
|---|---|---|
| `public/audio/voice/` (hors `en/`) | Voix du jeu | Enregistrées par une personne réelle, l'un des auteurs. |
| `public/audio/voice/en/` | Voix anglaises | Générées par l'API de fal.ai avec Eleven v4 et Gemini 3.8 Flash TTS (le rire du Soleil : la voix française). |
| `public/audio/music/` | Musiques | Générées avec Lyria 3.5 (Google, dans l'appli Gemini) ; filigrane SynthID. |
| `public/audio/sfx/`, `public/audio/ambience/` | Bruitages, cris d'animaux, ambiances | Générés par l'API de fal.ai avec ElevenLabs Sound Effects (V2, V3), Mirelo SFX 2.0 et Sonilo SFX v1.1. |
| `public/site/` | Images de la page d'accueil | Générées avec Antigravity (Google), et pour les moutons avec Grok Imagine 2.0 par l'API de fal.ai ; puis retouchées. |
| `src/models/meshes/owl.ts` | Maillage du hibou | Généré avec Meshy T2 par l'API de fal.ai, puis retouché dans Blender. |
| `public/stickers/owl.webp` | Autocollant du hibou | Rendu du maillage ci-dessus. |
| `src/models/meshes/plane.ts` | Maillage de l'avion et de son hélice | Généré avec Meshy T2.5 par l'API de fal.ai, puis retouché dans Blender. |
| `public/stickers/plane.webp` | Autocollant de l'avion | Rendu du maillage ci-dessus. |

## Ce qui est permis

- Faire tourner **ce jeu**, tel quel, à titre privé et non commercial.
- Copier ces fichiers **avec le dépôt**, sans les modifier (par exemple en le dupliquant sur
  GitHub).

Tout le reste est interdit sans accord écrit : réutiliser ces fichiers dans un autre projet, les
diffuser à part, les modifier, les vendre, s'en servir pour entraîner ou régler un modèle d'IA, et,
pour les voix, s'en servir pour imiter ou cloner la voix. Les contenus générés restent aussi soumis
aux conditions des outils qui les ont produits.

## Un projet dérivé

Pour diffuser une version modifiée du jeu, retirez ou remplacez ces fichiers. Le jeu fonctionne
sans eux : les voix passent par la synthèse vocale du navigateur, les bruitages et les ambiances
par la synthèse en code, et la musique se tait. Seuls le hibou et l'avion sont indispensables à la
compilation : remplacez `src/models/meshes/owl.ts` et `src/models/meshes/plane.ts` par des maillages
de votre cru, au même format.

---

## In English: reserved content

The Tchou-Doudou code is licensed under the GNU GPL v3 or later. **The files listed in the table
above are not**: all rights reserved, to the fullest extent permitted by applicable law. They are
voice recordings of a real person, music generated with Google's Lyria 3.5, sound effects generated
through fal.ai (ElevenLabs, Mirelo, Sonilo), home page images generated with Google's Antigravity
and Grok Imagine, an owl mesh generated with Meshy T2 and a plane mesh generated with Meshy T2.5
(with their stickers).

You may run **this game** as is, privately and non-commercially, and copy these files together with
the repository, unmodified (for example by forking it on GitHub). Any other use requires written
permission: reusing them in another project, distributing them separately, modifying or selling
them, using them to train or fine-tune AI models, or imitating or cloning the voice. Generated
content also remains subject to the terms of the tools that produced it.

To distribute a modified version of the game, remove or replace these files: the game falls back
to the browser's speech synthesis, synthesized sound effects and silence. Only the owl and plane
meshes are needed to build: replace `src/models/meshes/owl.ts` and `src/models/meshes/plane.ts` with
your own meshes in the same format.
