import { ExpeditionScene } from './ui/ExpeditionScene';
import { StoryScene } from './ui/StoryScene';
import { ArenaScene } from './ui/ArenaScene';
import { ShopScene } from './ui/ShopScene';
import { DailyScene } from './ui/DailyScene';
import { EventScene } from './ui/EventScene';
import { CollectionScene } from './ui/CollectionScene';
import Phaser from 'phaser';
import { PixelBackground } from './background/pixelBackground';
import { installSideFrame } from './ui/sideFrame';
import { BattleScene } from './ui/BattleScene';
import { BootScene } from './ui/BootScene';
import { GachaScene } from './ui/GachaScene';
import { SummonScene } from './ui/SummonScene';
import { HudScene } from './ui/HudScene';
import { ResultScene } from './ui/ResultScene';
import { SelectScene } from './ui/SelectScene';
import { SettingsScene } from './ui/SettingsScene';
import { TitleScene } from './ui/TitleScene';
import { LOGICAL_H, LOGICAL_W, services } from './ui/services';
import { settings } from './ui/settings';
import { installLifecycle } from './platform/lifecycle';

export async function startGame(): Promise<void> {
  // 通常ビルドはフォントを同梱。VITE_GOOGLE_FONTS=1 のビルドは Google Fonts を利用（ファイル数削減）
  if (!import.meta.env.VITE_GOOGLE_FONTS) {
    await import('@fontsource/dotgothic16');
  }
  // ピクセルフォントの読み込みを待ってからテキストを生成する
  try {
    await Promise.race([
      document.fonts.load('16px "DotGothic16"', 'あA'),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* フォールバックフォントで続行 */
  }
  const bgCanvas = document.getElementById('bg') as HTMLCanvasElement;
  try {
    const bg = new PixelBackground(bgCanvas);
    bg.setQuality(settings.quality);
    bg.start();
    services.bg = bg;
  } catch (e) {
    console.warn('background unavailable', e);
  }
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: LOGICAL_W,
    height: LOGICAL_H,
    transparent: true,
    pixelArt: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 3 },
    scene: [BootScene, TitleScene, SelectScene, BattleScene, HudScene, ResultScene, SettingsScene, GachaScene, SummonScene, ExpeditionScene, StoryScene, ArenaScene, ShopScene, DailyScene, EventScene, CollectionScene],
  });
  (window as unknown as { __game: Phaser.Game }).__game = game;
  installSideFrame(game);
  installLifecycle();
}

