import { audio } from '../audio/audio';
import { SUMMON_FILMS } from '../data/summon';
import type { Rarity } from '../data/tanks';

/**
 * 戦闘背景と透過キャンバスの間で1本だけ再生する。毎コマのWebGL転送を避け、
 * スキップとタップはいつものPhaserに任せる。終了はシーンのupdateだけで判定する。
 */
export class SummonMovie {
  private readonly video = document.createElement('video');
  private stalled = 0;
  private lastTime = 0;
  private cue = 0;
  private failed = false;

  constructor(private tier: Rarity) {
    const v = this.video;
    v.id = 'summon-movie';
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.disablePictureInPicture = true;
    v.setAttribute('aria-hidden', 'true');
    v.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:0';
    v.src = SUMMON_FILMS[tier].src;
    document.body.appendChild(v);
    void v.play().catch(() => { this.failed = true; });
  }

  update(ms: number): 'waiting' | 'playing' | 'ended' | 'fallback' {
    const v = this.video;
    if (v.ended) return 'ended';
    this.stalled = v.currentTime > this.lastTime ? 0 : this.stalled + ms;
    this.lastTime = v.currentTime;
    // 自動再生制限・読込失敗・復帰後に止まったままの時も結果を見られる。
    if (this.failed || v.error || this.stalled > 1800) return 'fallback';
    if (!v.currentTime || v.readyState < 2) return 'waiting';
    const t = v.currentTime / v.duration;
    if (this.cue === 0) {
      audio.charge(35);
      this.cue++;
    }
    if (this.cue === 1 && t >= 0.39) {
      audio.charge(null);
      audio.drop(SUMMON_FILMS[this.tier].tone);
      this.cue++;
    }
    if (this.cue === 2 && t >= 0.72) {
      audio.charge(80);
      this.cue++;
    }
    if (this.cue === 3 && t >= 0.91) {
      audio.charge(null);
      this.cue++;
    }
    return 'playing';
  }

  destroy() {
    audio.charge(null);
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    this.video.remove();
  }
}
