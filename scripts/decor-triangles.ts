// Triangles de chaque objet du décor d'un biome (ou de tous), et la moyenne pondérée par le
// biome, multipliée par sa densité : ce que pèse son décor (jalon 0.4 E, M1 des Bonbons).
// Les modules de `src/` sont servis par Vite et importés dans la page.
//
//   node --experimental-strip-types scripts/decor-triangles.ts [biome]
import { withDevPage } from './lib/devPage.ts';

type DecorModule = typeof import('../src/models/decor.ts');
type BiomesModule = typeof import('../src/world/biomes.ts');

const only = process.argv[2] ?? null;
/** Chemins servis par Vite (des variables : `tsc` ne cherche pas à les résoudre). */
const urls = { decor: '/src/models/decor.ts', biomes: '/src/world/biomes.ts' };

await withDevPage({ width: 320, height: 200 }, async (page, base) => {
  await page.goto(`${base}/?scene=gallery`);
  const lines = await page.evaluate(
    async ({ wanted, from }) => {
      const decor = (await import(from.decor)) as DecorModule;
      const { BIOME_DEFS } = (await import(from.biomes)) as BiomesModule;
      const out: string[] = [];
      for (const [id, def] of Object.entries(BIOME_DEFS)) {
        if (wanted && id !== wanted) continue;
        let weighted = 0;
        let total = 0;
        const rows = def.decor.map(({ kind, weight }) => {
          const g = decor.createDecorGeometry(kind);
          const t = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
          weighted += t * weight;
          total += weight;
          return `${kind} ${t}`;
        });
        const mean = Math.round(weighted / total);
        out.push(
          `${id}\tmoyenne ${mean}\t× densité ${def.density} = ${Math.round(mean * def.density)}`,
        );
        out.push(`\t${rows.join(' · ')}`);
      }
      return out;
    },
    { wanted: only, from: urls },
  );
  console.log(lines.join('\n'));
});
