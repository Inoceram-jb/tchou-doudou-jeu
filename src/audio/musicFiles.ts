import files from 'virtual:audio-files';

const MUSIC_FILE = /^([^.]+)\.(?:mp3|ogg|m4a|wav)$/i;

/** Pistes présentes dans `public/audio/music/` (clé = nom du fichier sans extension). */
const URLS = new Map<string, string>();
for (const file of files.music) {
  const key = MUSIC_FILE.exec(file)?.[1];
  if (key) URLS.set(key, `${import.meta.env.BASE_URL}audio/music/${encodeURIComponent(file)}`);
}

export const MUSIC_TRACKS: ReadonlySet<string> = new Set(URLS.keys());

/** Adresse d'une piste présente (`MUSIC_TRACKS`). */
export const musicUrl = (key: string): string => URLS.get(key) ?? '';
