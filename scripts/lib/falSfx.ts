// Logique pure de scripts/sfx-generate.ts (addendum 0.6 §3) : prompts, modèles de bruitages de
// fal.ai (corps de requête, lecture de la réponse, prix), coût estimé, chemins des candidats.

const MAX_TEXT = 450;
const MAX_DURATION = 30;

export interface SfxPrompt {
  /** Nom du son dans le jeu (`public/audio/sfx/<name>.mp3`). */
  name: string;
  /**
   * Voix, quand un son a plusieurs prompts (cris : `grave`, `moyen`, `aigu`) ; les élus de
   * chaque voix deviennent des variantes jouées à tour de rôle (`moo.mp3`, `moo-2.mp3`…).
   */
  voice?: string;
  /** Prompt envoyé au modèle (anglais). */
  text: string;
  /** Le même en français, pour la page d'écoute. */
  fr: string;
  /** Durée en secondes (0,5 à 30) ; null : le modèle la choisit. */
  duration: number | null;
  /** Boucle sans couture (ambiances ; ElevenLabs seulement). */
  loop: boolean;
  variants: number;
  /** 0 à 1 (défaut 0,3) : plus haut, moins de variété (ElevenLabs). */
  influence?: number;
  /** Sons à tenir à l'écart (Mirelo : `negative_prompt`). */
  avoid?: string;
  /** Le jeu le rejoue toutes les `repeat` secondes (cloche du passage à niveau) : la page aussi. */
  repeat?: number;
}

type Json = Record<string, unknown>;

export interface SfxModel {
  /** Identifiant fal (`POST https://fal.run/<endpoint>`). */
  readonly endpoint: string;
  /** Nom court, dans les noms de fichiers et sur la ligne de commande. */
  readonly slug: string;
  readonly label: string;
  /** Prix affiché par fal (30 novembre 2026), par seconde générée. */
  readonly pricePerSecond: number;
  readonly maxDuration: number;
  /** Sait faire une boucle sans couture. */
  readonly loops: boolean;
  body(p: SfxPrompt): Json;
  audioUrl(data: unknown): string | null;
  seed(data: unknown): number | null;
}

const field = (data: unknown, key: string): unknown =>
  typeof data === 'object' && data !== null ? (data as Json)[key] : undefined;
const urlOf = (audio: unknown): string | null => {
  const url = field(audio, 'url');
  return typeof url === 'string' ? url : null;
};

function elevenLabs(endpoint: string, slug: string, label: string, maxDuration: number): SfxModel {
  return {
    endpoint,
    slug,
    label,
    pricePerSecond: 0.002,
    maxDuration,
    loops: true,
    body: (p) => {
      const body: Json = {
        text: p.text,
        loop: p.loop,
        prompt_influence: p.influence ?? 0.3,
        output_format: 'mp3_44100_128',
      };
      if (p.duration !== null) body.duration_seconds = Math.min(p.duration, maxDuration);
      return body;
    },
    audioUrl: (data) => urlOf(field(data, 'audio')),
    seed: () => null,
  };
}

export const MODELS: readonly SfxModel[] = [
  elevenLabs('elevenlabs/sound-effects/v3', 'el3', 'ElevenLabs SFX V3', 30),
  elevenLabs('fal-ai/elevenlabs/sound-effects/v2', 'el2', 'ElevenLabs SFX V2', 22),
  {
    endpoint: 'mirelo-ai/sfx2.0/text-to-audio',
    slug: 'mirelo',
    label: 'Mirelo SFX 2.0',
    pricePerSecond: 0.01,
    maxDuration: MAX_DURATION,
    loops: false,
    body: (p) => {
      const body: Json = { prompt: p.text };
      if (p.duration !== null) body.duration = p.duration;
      body.num_samples = 1;
      body.upload_audio_format = 'mp3';
      if (p.avoid) body.negative_prompt = p.avoid;
      return body;
    },
    audioUrl: (data) => {
      const audio = field(data, 'audio');
      return Array.isArray(audio) ? urlOf(audio[0]) : null;
    },
    seed: (data) => {
      const seeds = field(data, 'seeds');
      return Array.isArray(seeds) && typeof seeds[0] === 'number' ? seeds[0] : null;
    },
  },
  {
    endpoint: 'sonilo/v1.1/text-to-sound-effects',
    slug: 'sonilo',
    label: 'Sonilo SFX v1.1',
    pricePerSecond: 0.0018,
    maxDuration: MAX_DURATION,
    loops: false,
    body: (p) => {
      const body: Json = { prompt: p.text };
      if (p.duration !== null) body.duration = p.duration;
      body.audio_format = 'mp3';
      return body;
    },
    audioUrl: (data) => urlOf(field(data, 'audio')),
    seed: () => null,
  },
];
export const DEFAULT_MODEL = MODELS[0]!;

/** Un modèle par son nom court ou son identifiant fal. */
export function findModel(key: string): SfxModel {
  const model = MODELS.find((m) => m.slug === key || m.endpoint === key);
  if (!model) throw new Error(`modèle inconnu : ${key} (${MODELS.map((m) => m.slug).join(', ')})`);
  return model;
}

/** Coût en dollars ; `variants` remplace celui de chaque prompt. */
export function estimateCost(
  model: SfxModel,
  prompts: readonly SfxPrompt[],
  variants?: number,
): number {
  let seconds = 0;
  for (const p of prompts) {
    seconds += Math.min(p.duration ?? MAX_DURATION, model.maxDuration) * (variants ?? p.variants);
  }
  return seconds * model.pricePerSecond;
}

/** `moo`, ou `moo-aigu` pour une voix. */
export function promptKey(p: Pick<SfxPrompt, 'name' | 'voice'>): string {
  return p.voice ? `${p.name}-${p.voice}` : p.name;
}

export function candidatePath(
  dir: string,
  p: Pick<SfxPrompt, 'name' | 'voice'>,
  model: SfxModel,
  n: number,
): string {
  return `${dir}/${p.name}/${promptKey(p)}-${model.slug}-${n}.mp3`;
}

/** Prompts des sons `only` (tous si vide, chacun avec toutes ses voix), moins ceux de `skip`. */
export function selectPrompts(
  all: readonly SfxPrompt[],
  only: readonly string[],
  skip: readonly string[] = [],
): SfxPrompt[] {
  for (const name of [...only, ...skip]) {
    if (!all.some((p) => p.name === name))
      throw new Error(`son inconnu dans les prompts : ${name}`);
  }
  const chosen =
    only.length === 0 ? [...all] : only.flatMap((n) => all.filter((p) => p.name === n));
  return chosen.filter((p) => !skip.includes(p.name));
}

export function parsePrompts(json: string): SfxPrompt[] {
  const data = JSON.parse(json) as { sounds?: SfxPrompt[] };
  const sounds = data.sounds ?? [];
  const keys = new Set<string>();
  for (const p of sounds) {
    if (keys.has(promptKey(p))) throw new Error(`${promptKey(p)} : deux prompts pour la même voix`);
    keys.add(promptKey(p));
    if (!p.name || !p.text) throw new Error(`prompt sans nom ou sans texte : ${JSON.stringify(p)}`);
    if (p.text.length > MAX_TEXT)
      throw new Error(`${p.name} : prompt de plus de ${MAX_TEXT} caractères`);
    if (p.duration !== null && (p.duration < 0.5 || p.duration > MAX_DURATION)) {
      throw new Error(`${p.name} : durée hors de 0,5 à 30 s`);
    }
  }
  return sounds;
}
