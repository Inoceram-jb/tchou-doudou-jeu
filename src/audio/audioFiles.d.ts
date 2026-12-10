/** Fichiers son présents dans `public/audio/*` (plugin `audioFiles` de `vite.config.ts`). */
declare module 'virtual:audio-files' {
  const files: {
    readonly sfx: readonly string[];
    readonly ambience: readonly string[];
    /** `hello.mp3` (français), `en/hello.mp3` (anglais). */
    readonly voice: readonly string[];
    readonly music: readonly string[];
  };
  export default files;
}
