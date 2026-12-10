/** Extensions audio acceptées dans `public/audio/*`. */
export const AUDIO_FILE = /^([^.][^/]*?)(?:[-_]\d+)?\.(?:mp3|ogg|m4a|wav)$/i;

/**
 * Nom du son porté par un fichier : `moo.mp3`, `moo-2.ogg` → `moo` (plusieurs variantes
 * d'un même cri jouent à tour de rôle) ; `null` pour tout autre fichier.
 */
export function sampleName(file: string): string | null {
  const m = AUDIO_FILE.exec(file);
  return m ? (m[1] as string).toLowerCase() : null;
}
