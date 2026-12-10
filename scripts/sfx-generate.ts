// Génère des bruitages candidats sur fal.ai (addendum 0.6 §3), triés ensuite à l'oreille.
//
//   npm run sfx:generate -- [--only moo,baa] [--skip gulls] [--variants 4] [--model el3,el2,mirelo,sonilo]
//     [--prompts docs/audio/sfx-prompts.json] [--out docs/audio/candidats] [--dry-run]
//
// --model : un ou plusieurs modèles (nom court ou identifiant fal, `MODELS` de lib/falSfx.ts ;
// défaut el3). La clé vient de .env.local (FAL_KEY=…), jamais de la ligne de commande.
// --dry-run : affiche le coût estimé, sans appel. Chaque fichier est téléchargé tout de suite (le
// CDN de fal ne le garde que 7 jours) et noté dans <out>/manifest.json (modèle, date, prompt,
// paramètres, URL, requête, graine quand le modèle en rend une).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  candidatePath,
  DEFAULT_MODEL,
  estimateCost,
  findModel,
  parsePrompts,
  selectPrompts,
  type SfxModel,
  type SfxPrompt,
} from './lib/falSfx.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return (i >= 0 ? args[i + 1] : undefined) ?? fallback;
};
const dryRun = args.includes('--dry-run');
const models = option('model', DEFAULT_MODEL.slug).split(',').filter(Boolean).map(findModel);
const outDir = option('out', 'docs/audio/candidats');
const only = option('only', '').split(',').filter(Boolean);
const skip = option('skip', '').split(',').filter(Boolean);
const variantsOpt = option('variants', '');
const variants = variantsOpt ? Number(variantsOpt) : undefined;

const prompts = selectPrompts(
  parsePrompts(readFileSync(option('prompts', 'docs/audio/sfx-prompts.json'), 'utf8')),
  only,
  skip,
);
const count = prompts.reduce((n, p) => n + (variants ?? p.variants), 0);
let total = 0;
for (const m of models) {
  const cost = estimateCost(m, prompts, variants);
  total += cost;
  console.log(
    `${m.label} : ${prompts.length} son(s), ${count} génération(s), ≈ ${cost.toFixed(3)} $`,
  );
}
if (models.length > 1) console.log(`Total : ≈ ${total.toFixed(3)} $`);
if (dryRun) process.exit(0);

try {
  process.loadEnvFile('.env.local');
} catch {
  /* la variable peut venir de l'environnement */
}
const key = process.env.FAL_KEY;
if (!key) {
  console.error('FAL_KEY manquante : la mettre dans .env.local (voir .env.example).');
  process.exit(1);
}

interface ManifestEntry {
  file: string;
  name: string;
  voice?: string;
  model: string;
  date: string;
  request: object;
  fr: string;
  url: string;
  requestId: string | null;
  seed?: number | null;
}
const manifestPath = `${outDir}/manifest.json`;
const manifest: ManifestEntry[] = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestEntry[])
  : [];
const nextIndex = (p: SfxPrompt, model: SfxModel): number => {
  let n = 1;
  while (existsSync(candidatePath(outDir, p, model, n))) n++;
  return n;
};

async function generate(model: SfxModel, p: SfxPrompt): Promise<void> {
  const body = model.body(p);
  const res = await fetch(`https://fal.run/${model.endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const hint = res.status === 401 || res.status === 403 ? ' (IP changée ou clé expirée ?)' : '';
    console.error(`${model.slug} ${p.name} : HTTP ${res.status}${hint} ${await res.text()}`);
    process.exit(1);
  }
  const data: unknown = await res.json();
  const url = model.audioUrl(data);
  if (!url) {
    console.error(`${model.slug} ${p.name} : réponse sans audio : ${JSON.stringify(data)}`);
    process.exit(1);
  }
  const file = candidatePath(outDir, p, model, nextIndex(p, model));
  mkdirSync(dirname(file), { recursive: true });
  const audio = await fetch(url);
  writeFileSync(file, Buffer.from(await audio.arrayBuffer()));
  manifest.push({
    file,
    name: p.name,
    ...(p.voice ? { voice: p.voice } : {}),
    model: model.endpoint,
    date: new Date().toISOString(),
    request: body,
    fr: p.fr,
    url,
    requestId: res.headers.get('x-fal-request-id'),
    seed: model.seed(data),
  });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`  ${file}`);
}

for (const model of models) {
  for (const p of prompts) {
    for (let v = 0; v < (variants ?? p.variants); v++) await generate(model, p);
  }
}
