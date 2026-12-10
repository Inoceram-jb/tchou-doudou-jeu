import files from 'virtual:audio-files';
import { sampleName } from './sampleNames';

export type SampleFolder = 'sfx' | 'ambience';

/**
 * Sons enregistrés facultatifs (CC0, déposés dans `public/audio/sfx|ambience/`) :
 * chargés et décodés en arrière-plan dès que l'`AudioContext` existe. Tant qu'un son
 * n'est pas prêt (ou s'il manque), l'appelant joue son repli synthétisé.
 */
export class SampleBank {
  private readonly buffers = new Map<string, AudioBuffer[]>();
  private readonly turn = new Map<string, number>();

  constructor(
    private readonly ctx: BaseAudioContext,
    folder: SampleFolder,
    list: readonly string[] = files[folder],
  ) {
    for (const file of list) {
      const name = sampleName(file);
      if (name) void this.load(folder, file, name);
    }
  }

  has(name: string): boolean {
    return (this.buffers.get(name)?.length ?? 0) > 0;
  }

  /** Prochaine variante du son (à tour de rôle), ou `null` s'il n'est pas disponible. */
  next(name: string): AudioBuffer | null {
    const list = this.buffers.get(name);
    if (!list || list.length === 0) return null;
    const i = (this.turn.get(name) ?? 0) % list.length;
    this.turn.set(name, i + 1);
    return list[i] as AudioBuffer;
  }

  private async load(folder: SampleFolder, file: string, name: string): Promise<void> {
    try {
      const url = `${import.meta.env.BASE_URL}audio/${folder}/${encodeURIComponent(file)}`;
      const response = await fetch(url);
      if (!response.ok) return;
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
      const list = this.buffers.get(name) ?? [];
      list.push(buffer);
      this.buffers.set(name, list);
    } catch {
      // Fichier illisible : le repli synthétisé reste en place (jamais de crash).
    }
  }
}
