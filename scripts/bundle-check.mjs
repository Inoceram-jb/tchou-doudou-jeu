// Contrôle du bundle (addendum 0.3 §4, 0.5 §3.6) : après `vite build`, quatre fichiers JS
// principaux, chacun sous son seuil : Three.js (`three-*.js`), le jeu (`game-*.js`, chargé par
// `import()` après « Jouer »), les maillages Blender (`models-*.js`, refonte low-poly) et la page
// d'accueil (`index-*.js`, le point d'entrée, sans Three.js). Les autres fichiers
// (workbox-window…) ont le seuil de la page.
//
//   node scripts/bundle-check.mjs [dossier]      (défaut : dist/assets)
//
// Tailles en Ko de 1 000 octets, comme le rapport de Vite. Code de sortie 1 si un fichier dépasse.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Seuils (Ko), mesures du 17 novembre 2026 : Three.js 615, le jeu 387 (433 à la fin de la 0.3).
 * Le jeu passe de 450 à 500 en 0.4 pour trois biomes (addendum 0.4 §1), puis à
 * 530 en 0.8 pour le mode tactile (500,1 au jalon C ; addendum 0.8 §1).
 * La page : 4,3 Ko au jalon 0.5 A (provisoire) ; seuil 30 (validé le 25 novembre 2026),
 * puis 35 en 1.0 pour l'anglais (30,0 au jalon A).
 * Les maillages low-poly Blender (`src/models/meshes/`) ont leur propre fichier (`models-*.js`,
 * ~10–15 Ko par modèle) : le jeu reste léger et les géométries se mettent en cache à part.
 */
const LIMITS_KB = [
  { prefix: 'three-', limit: 650, label: 'Three.js' },
  { prefix: 'game-', limit: 530, label: 'le jeu' },
  { prefix: 'models-', limit: 400, label: 'les maillages Blender' },
  { prefix: 'index-', limit: 35, label: 'la page' },
];
const OTHER_LIMIT_KB = 30;

const dir = process.argv[2] ?? 'dist/assets';
let files;
try {
  files = readdirSync(dir).filter((f) => f.endsWith('.js'));
} catch {
  console.error(`bundle-check : dossier introuvable (${dir}) ; lancer d'abord « npx vite build ».`);
  process.exit(1);
}

let failed = false;
for (const file of files.sort()) {
  const kb = statSync(join(dir, file)).size / 1000;
  const limit = LIMITS_KB.find((l) => file.startsWith(l.prefix))?.limit ?? OTHER_LIMIT_KB;
  const over = kb > limit;
  failed ||= over;
  const size = kb.toFixed(1).padStart(8);
  console.log(`${over ? 'TROP GROS' : 'ok       '} ${size} Ko (seuil ${limit})  ${file}`);
}
for (const { prefix, label } of LIMITS_KB) {
  if (!files.some((f) => f.startsWith(prefix))) {
    console.error(
      `bundle-check : aucun fichier ${prefix}*.js (${label} doit avoir son propre fichier).`,
    );
    failed = true;
  }
}
if (failed) process.exit(1);
