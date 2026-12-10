import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };
const AUDIO_ROOT = fileURLToPath(new URL('./public/audio/', import.meta.url));
const AUDIO_DIRS = ['sfx', 'ambience', 'voice', 'music'] as const;
const AUDIO_EXT = /\.(mp3|ogg|m4a|wav)$/i;

/**
 * Module virtuel `virtual:audio-files` : la liste des fichiers son présents dans
 * `public/audio/{sfx,ambience,voice,music}`. Un fichier déposé là, le jeu le joue ; sinon
 * repli synthétisé, sans jamais demander un fichier absent (pas de 404 en console).
 * En dev, ajouter ou retirer un fichier recharge la page.
 */
function audioFiles(): Plugin {
  const id = 'virtual:audio-files';
  const resolved = `\0${id}`;
  const list = (): Record<string, string[]> =>
    Object.fromEntries(
      AUDIO_DIRS.map((dir) => {
        try {
          return [
            dir,
            // La voix a un sous-dossier par langue (`voice/en/`, addendum 1.0).
            (dir === 'voice'
              ? readdirSync(AUDIO_ROOT + dir, { recursive: true, encoding: 'utf8' })
              : readdirSync(AUDIO_ROOT + dir)
            )
              .map((f) => f.replaceAll('\\', '/'))
              .filter((f) => AUDIO_EXT.test(f))
              .sort(),
          ];
        } catch {
          return [dir, []];
        }
      }),
    );
  return {
    name: 'tchou-audio-files',
    resolveId: (source) => (source === id ? resolved : null),
    load: (moduleId) =>
      moduleId === resolved ? `export default ${JSON.stringify(list())};` : null,
    configureServer(server) {
      server.watcher.add(AUDIO_ROOT);
      const changed = (file: string): void => {
        if (!file.startsWith(AUDIO_ROOT) || !AUDIO_EXT.test(file)) return;
        const mod = server.moduleGraph.getModuleById(resolved);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', changed);
      server.watcher.on('unlink', changed);
    },
  };
}

/**
 * PWA (GDD §13 M7) : installable depuis Chrome, jouable hors ligne. Le précache ne prend que
 * ce que le jeu utilise : le code, les polices, les icônes, le sprite de fumée et les sons
 * (musique, voix, effets). Tous les modèles sont procéduraux (`src/models/`).
 * Pistes de musique ≤ 4,4 Mo : plafond relevé à 6 Mo par fichier.
 */
const pwa = VitePWA({
  registerType: 'autoUpdate',
  // Addendum 0.5 §3.3 : enregistré au lancement du jeu seulement (`registerSW`, `src/game.ts`).
  injectRegister: null,
  includeAssets: [],
  manifest: {
    name: 'Tchou-Doudou',
    short_name: 'Tchou-Doudou',
    description:
      'Le petit train en bois : un jeu 3D tout doux pour les petits, à la manette ou au doigt.',
    lang: 'fr',
    // L'application installée ouvre le jeu, pas la page d'accueil (addendum 0.5 §3.2).
    start_url: '/?jouer',
    scope: '.',
    display: 'fullscreen',
    orientation: 'landscape',
    background_color: '#A8DCF7',
    theme_color: '#46A758',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: 'icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
  workbox: {
    globPatterns: [
      '**/*.{js,css,html,woff,woff2}',
      'icons/*.png',
      'textures/kenney-smoke-particles/PNG/White puff/whitePuff00.png',
      'audio/**/*.{mp3,ogg,m4a,wav}',
      'stickers/*.webp',
    ],
    // Polices : le woff2 suffit (Chrome, Edge) ; pas de sous-ensemble hébreu.
    globIgnores: ['**/*.woff', '**/*hebrew*'],
    maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
    navigateFallback: 'index.html',
    cleanupOutdatedCaches: true,
  },
});

export default defineConfig({
  plugins: [audioFiles(), pwa],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    // Addendum 0.3 §4 : Three.js dans son propre fichier (`three-*.js`), le jeu dans `index-*.js`.
    // Mesures du 17 novembre 2026 : Three.js 615 Ko (154 Ko gzip), le jeu 387 Ko (129 Ko gzip).
    // Les seuils (jeu 450 Ko, Three.js 650 Ko) sont dans `scripts/bundle-check.mjs`, qui en fait
    // une erreur de la gate complète ; l'alerte de Vite ne sert plus que de filet.
    // Vite 8 (Rolldown) : `codeSplitting` remplace `manualChunks`, déprécié.
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'models', test: /src[\\/]models[\\/]meshes[\\/]/ },
            // La liste des sons grossit à chaque clip (addendum 1.0 D) : hors du seuil du jeu.
            { name: 'sounds', test: /virtual:audio-files/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node', // logique pure ; passer à jsdom par fichier si besoin (// @vitest-environment jsdom)
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
