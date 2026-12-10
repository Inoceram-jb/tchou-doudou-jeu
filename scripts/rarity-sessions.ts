// Rareté des biomes dans le vrai jeu (addendum 0.4 §11, jalon R) : des sessions simulées
// (autodrive, timescale 32, sauvegarde neuve), et le biome proposé à chaque aiguillage, c'est-à-dire
// celui de la branche qui change de biome. Sans appui, le train garde la dernière branche
// choisie (la gauche au départ), la nouvelle une fois sur deux environ, comme dans les tests
// Monte-Carlo (`tests/unit/track/seaJunctions.test.ts`).
//
//   node --experimental-strip-types scripts/rarity-sessions.ts [graines=1,2,3] [minutes=15] [requête]
//   ex. : rarity-sessions.ts 1,2,3 15 unlock=candyLand   (Bonbons ouvert, coup sûr compris)
import { withDevPage } from './lib/devPage.ts';
import { BIOMES, type BiomeId } from '../src/world/biomeIds.ts';

interface Junction {
  readonly left: number;
  readonly right: number;
  /** Côté pris : −1 gauche, 1 droite. */
  readonly side: number;
}

const seeds = (process.argv[2] ?? '1,2,3').split(',').map(Number);
const minutes = Number(process.argv[3] ?? 15);
const extra = process.argv[4] ? `&${process.argv[4]}` : '';
const RARE: readonly BiomeId[] = ['desert', 'sea', 'candy'];

/**
 * Une session : les aiguillages résolus, dans l'ordre (relevés à chaque image). Un aiguillage
 * est résolu au verrouillage (`lastChoice` posé), avant que la pointe soit passée : on le relève
 * quand l'aiguillage en attente change, pas quand `junctionsPassed` avance.
 */
async function session(seed: number): Promise<{ junctions: Junction[]; unlocked: string[] }> {
  return withDevPage({ width: 480, height: 270 }, async (page, base) => {
    const query = `seed=${seed}&nodepot&autodrive&timescale=32&session=3600${extra}`;
    await page.goto(`${base}/?debug&quality=0&${query}`);
    await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
    page.setDefaultTimeout(600_000);
    const junctions = await page.evaluate(
      (until) =>
        new Promise<Junction[]>((done) => {
          const resolved: Junction[] = [];
          let pending: { s: number; left: number; right: number } | null = null;
          const look = (): void => {
            const s = window.__tchou!.state();
            const at = s.pendingJunctionS ?? -1;
            if (pending && at !== pending.s) {
              resolved.push({ left: pending.left, right: pending.right, side: s.lastChoice ?? 0 });
              pending = null;
            }
            if (at >= 0 && !pending) {
              pending = { s: at, left: s.pendingLeftBiome ?? -1, right: s.pendingRightBiome ?? -1 };
            }
            if ((s.simSeconds ?? 0) >= until) done(resolved);
            else requestAnimationFrame(look);
          };
          look();
        }),
      minutes * 60,
    );
    return { junctions, unlocked: await page.evaluate(() => window.__tchou!.unlocked()) };
  });
}

const totals = new Map<BiomeId, number>(RARE.map((id) => [id, 0]));
let junctionCount = 0;
for (const seed of seeds) {
  const { junctions, unlocked } = await session(seed);
  junctionCount += junctions.length;
  let current: BiomeId = 'countryside';
  const offers: BiomeId[] = [];
  const driven: BiomeId[] = [current];
  for (const j of junctions) {
    const left = BIOMES[j.left] as BiomeId;
    const right = BIOMES[j.right] as BiomeId;
    offers.push(left !== current ? left : right);
    current = j.side < 0 ? left : right;
    driven.push(current);
  }
  const rare = RARE.map((id) => `${id} ${offers.filter((o) => o === id).length}`).join(', ');
  console.log(`graine ${seed} : ${junctions.length} aiguillages en ${minutes} min ; ${rare}`);
  console.log(`  proposés : ${offers.join(' ')}`);
  console.log(`  parcourus : ${driven.join(' ')}`);
  console.log(`  débloqués : ${unlocked.join(', ') || '—'}`);
  for (const id of RARE)
    totals.set(id, (totals.get(id) ?? 0) + offers.filter((o) => o === id).length);
}
const mean = RARE.map((id) => `${id} ${((totals.get(id) ?? 0) / seeds.length).toFixed(2)}`);
console.log(`moyenne par session : ${mean.join(', ')}`);
// L'autodrive roule toujours au cran 3 : plus d'aiguillages que les ≈ 14 d'une vraie session.
const per14 = RARE.map(
  (id) => `${id} ${(((totals.get(id) ?? 0) * 14) / junctionCount).toFixed(2)}`,
);
console.log(`pour 14 aiguillages : ${per14.join(', ')}`);
