import { PhotoFlash } from '../ui/PhotoFlash';
import { capturePhoto, JPEG_QUALITY } from './PhotoCapture';
import { openPhotoDb } from './photoDb';
import { PhotoStore } from './PhotoStore';

/** Ce dont l'appareil photo a besoin dans le jeu. */
export interface PhotosDeps {
  /** La toile WebGL du jeu. */
  readonly canvas: HTMLCanvasElement;
  /** Dessine le monde tout de suite (la photo est prise juste après, dans la même tâche). */
  render(): void;
  /** Déclic en synthèse. */
  shutter(): void;
  /** La date sur le cadre, dans la langue de la partie. */
  dateText(d: Date): string;
}

/**
 * La photo-souvenir (addendum 0.2 §8) : le copilote prend une photo du monde, encadrée et datée ;
 * flash, déclic et vignette pour l'enfant ; le jeu garde les 12 dernières, que le menu parent
 * montre et télécharge.
 */
export class Photos {
  readonly store = new PhotoStore(openPhotoDb());
  private readonly flash: PhotoFlash;
  private takenValue = 0;

  constructor(
    uiRoot: HTMLElement,
    private readonly d: PhotosDeps,
  ) {
    this.flash = new PhotoFlash(uiRoot);
  }

  /** Photos prises depuis le lancement (e2e). */
  get taken(): number {
    return this.takenValue;
  }

  /** Le copilote appuie : vrai si la photo est prise (la recharge de 3 s part alors). */
  take(): boolean {
    const takenAt = Date.now();
    const date = this.d.dateText(new Date(takenAt));
    const shot = capturePhoto(this.d.canvas, () => this.d.render(), date);
    if (!shot) return false;
    this.takenValue++;
    this.d.shutter();
    this.flash.play(shot);
    shot.toBlob(
      (blob) => {
        if (blob) void this.store.add(blob, takenAt).catch(() => undefined);
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
    return true;
  }

  dispose(): void {
    this.flash.dispose();
  }
}
