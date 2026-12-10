// Logique pure de scripts/sfx-install.ts (addendum 0.6 §3, jalon D) : les candidats choisis à l'oreille
// (docs/audio/sfx-choix.json) deviennent les fichiers du jeu, au format du §2.
import { sampleName } from '../../src/audio/sampleNames.ts';
import type { SfxPrompt } from './falSfx.ts';

/**
 * Crête visée (dBFS) : bruitages −8 (§2 disait −3 ; « un peu fort » en jeu, 0.6 D),
 * ambiances −12 (le jeu les garde sous la voix).
 */
const SFX_PEAK = -8;
const LOOP_PEAK = -12;
/** Sous ce niveau, un début ou une fin d'extrait compte comme du silence. */
const SILENCE = '-50dB';

/** Par son : les candidats retenus (noms sans `.mp3`), dans l'ordre de jeu ; crête facultative. */
export interface SfxChoice {
  readonly files: readonly string[];
  readonly peak?: number;
  /** Son dont on reprend le prompt et les candidats (une partie des boings de l'ourson…). */
  readonly from?: string;
  /** Pourquoi ce choix ou cette crête (ignoré par le script). */
  readonly note?: string;
}

export interface InstallStep {
  readonly name: string;
  readonly from: string;
  readonly to: string;
  readonly loop: boolean;
  readonly peak: number;
}

export function parseChoices(json: string): Record<string, SfxChoice> {
  return JSON.parse(json) as Record<string, SfxChoice>;
}

export function installPlan(
  choices: Readonly<Record<string, SfxChoice>>,
  prompts: readonly SfxPrompt[],
  candidates: string,
  publicDir: string,
): InstallStep[] {
  return Object.entries(choices).flatMap(([name, choice]) => {
    const source = choice.from ?? name;
    const prompt = prompts.find((p) => p.name === source);
    if (!prompt) throw new Error(`${name} : aucun prompt de ce nom`);
    if (choice.files.length === 0) throw new Error(`${name} : aucun candidat retenu`);
    if (choice.peak !== undefined && choice.peak > 0)
      throw new Error(`${name} : crête au-dessus de 0 dBFS`);
    const folder = prompt.loop ? 'ambience' : 'sfx';
    const peak = choice.peak ?? (prompt.loop ? LOOP_PEAK : SFX_PEAK);
    return choice.files.map((file, i) => ({
      name,
      from: `${candidates}/${source}/${file}.mp3`,
      to: `${publicDir}/${folder}/${name}${i === 0 ? '' : `-${i + 1}`}.mp3`,
      loop: prompt.loop,
      peak,
    }));
  });
}

/** Filtres ffmpeg : silence retiré au début et à la fin (jamais d'une boucle : son raccord), gain. */
export function filterChain(loop: boolean, gainDb: number): string {
  const volume = `volume=${gainDb.toFixed(2)}dB`;
  if (loop) return volume;
  const trim = `silenceremove=start_periods=1:start_threshold=${SILENCE}`;
  return `${trim},areverse,${trim},areverse,${volume}`;
}

/** Fichiers déjà installés pour ce son (variantes comprises), à remplacer. */
export function staleFiles(existing: readonly string[], name: string): string[] {
  return existing.filter((f) => sampleName(f) === name);
}

/** Crête mesurée par le filtre `volumedetect` de ffmpeg (dB). */
export function parseMaxVolume(stderr: string): number {
  const m = /max_volume:\s*(-?[\d.]+|-inf) dB/.exec(stderr);
  if (!m) throw new Error('volumedetect : max_volume introuvable');
  return m[1] === '-inf' ? Number.NEGATIVE_INFINITY : Number(m[1]);
}
