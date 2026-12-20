import { audio } from '../audio/audio';
import { haptic } from '../platform/haptics';
import { aimTick, tickEnabled } from './aimFine';
import { settings } from './settings';

/** 戦闘と設定の試し操作で共通。音を間引いた直後でも5°の振動を取りこぼさないよう、別々に計る。 */
export class AimFeedbackPlayer {
  private lastSound = -Infinity;
  private lastVibration = -Infinity;

  constructor(private angle: number) {}

  move(angle: number, now: number) {
    const tick = aimTick(this.angle, angle);
    this.angle = angle;
    if (!tick) return;
    if (tickEnabled(settings.fineVibration, tick) && now - this.lastVibration >= 55) {
      this.lastVibration = now;
      haptic(tick);
    }
    if (tickEnabled(settings.fineSound, tick) && now - this.lastSound >= 55) {
      this.lastSound = now;
      audio.fx('click', tick === 'light' ? 0.23 : 0.12);
    }
  }
}
