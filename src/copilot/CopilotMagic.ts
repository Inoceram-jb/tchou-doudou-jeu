import type { EduSystem } from '../edu/EduSystem';
import type { DayNightCycle } from '../sky/DayNightCycle';
import { RAINBOW, rainbowArch } from '../sky/rainbow';
import { RainbowView } from '../sky/RainbowView';
import { newPose } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import type { Train } from '../train/Train';
import type { WorldEvents } from '../world/WorldEvents';
import type { MagicAction } from './CopilotActions';

/** Ce que la magie du copilote met en scène dans le monde (créés après elle). */
export interface CopilotMagicSource {
  readonly path: TrackPath;
  readonly cycle: DayNightCycle;
  train(): Train;
  edu(): EduSystem;
  events(): WorldEvents;
}

/**
 * Le magicien du monde (GDD §11) : ballon, troupeau, arc-en-ciel, fête, défis d'éveil, heure
 * qui tourne ; chaque action n'est possible que quand elle a sa place.
 */
export class CopilotMagic {
  readonly rainbow = new RainbowView();
  private readonly archPose = newPose();

  constructor(private readonly src: CopilotMagicSource) {}

  /** Le copilote lance cette action ; faux si elle n'a pas sa place maintenant. */
  run(action: MagicAction): boolean {
    if (!this.can(action)) return false;
    const edu = this.src.edu();
    switch (action) {
      case 'COPILOT_BALLOON':
        return this.src.events().startCopilot('balloon');
      case 'COPILOT_HERD':
        return this.src.events().startCopilot('herd');
      case 'COPILOT_RAINBOW':
        return this.startRainbow();
      case 'COPILOT_PARTY':
        edu.party(this.night);
        return true;
      case 'COPILOT_WHERE':
        return edu.request('color');
      case 'COPILOT_COUNT':
        return edu.request('count');
      case 'COPILOT_LETTER':
        return edu.request('balloon');
      case 'COPILOT_TIME':
        return this.src.cycle.fastForward();
    }
  }

  /** L'action du copilote est-elle possible maintenant (icône allumée) ? */
  can(action: MagicAction): boolean {
    const { cycle } = this.src;
    switch (action) {
      case 'COPILOT_BALLOON':
      case 'COPILOT_PARTY':
        return true;
      case 'COPILOT_HERD':
        // La nuit, les vaches dorment.
        return !this.night && !this.src.events().stage.herdActive;
      case 'COPILOT_RAINBOW':
        return !this.rainbow.active;
      case 'COPILOT_WHERE':
        return this.src.edu().canRequest('color');
      case 'COPILOT_COUNT':
        return this.src.edu().canRequest('count');
      case 'COPILOT_LETTER':
        return this.src.edu().canRequest('balloon');
      case 'COPILOT_TIME':
        return cycle.mode === 'cycle' && !cycle.fastForwarding;
    }
  }

  private get night(): boolean {
    return this.src.cycle.nightness > 0.5;
  }

  /**
   * Arc-en-ciel : une arche par-dessus la voie, loin devant le train dans son sens de marche,
   * jamais sur une pièce spéciale (un tunnel la cacherait). Faux s'il y en a déjà un ; la météo
   * s'en sert aussi, après la pluie (addendum 0.3 §5).
   */
  startRainbow(): boolean {
    const train = this.src.train();
    const path = this.src.path;
    const back = train.speedController.speed < -0.1;
    let s = back ? train.tailS - RAINBOW.ahead : train.frontS + RAINBOW.ahead;
    for (let guard = 0; guard < 6; guard++) {
      const i = path.indexAt(s);
      const seg = path.segments[i];
      if (!seg?.feature) break;
      s = back ? path.startOf(i) - 12 : path.startOf(i) + seg.length + 12;
    }
    s = Math.min(path.endS - 5, Math.max(path.startS + 5, s));
    path.sample(s, this.archPose);
    return this.rainbow.start(rainbowArch(this.archPose, path.heightAt(s)));
  }
}
