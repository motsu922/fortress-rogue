import { ExpeditionScene } from './ui/ExpeditionScene';
import { installPowerSave } from './ui/power';
import { StoryScene } from './ui/StoryScene';
import { ArenaScene } from './ui/ArenaScene';
import { ShopScene } from './ui/ShopScene';
import { DailyScene } from './ui/DailyScene';
import { EventScene } from './ui/EventScene';
import { EventHubScene } from './ui/EventHubScene';
import { DailyEventScene } from './ui/DailyEventScene';
import Phaser from 'phaser';
import { PixelBackground } from './background/pixelBackground';
import { BootScene } from './ui/BootScene';
import { GachaScene } from './ui/GachaScene';
import { SummonScene } from './ui/SummonScene';
import { ResultScene } from './ui/ResultScene';
import { SelectScene } from './ui/SelectScene';
import { SettingsScene } from './ui/SettingsScene';
import { TrainingScene } from './ui/TrainingScene';
import { TitleScene } from './ui/TitleScene';
import { MailScene, NewsScene } from './ui/InboxScene';
import { LOGICAL_H, LOGICAL_W, services } from './ui/services';
import { fitPage, watchLayout } from './ui/portraitLayout';
import { settings } from './ui/settings';
import { installLifecycle } from './platform/lifecycle';
import { installCrashGuard } from './ui/crashGuard';

export async function startGame(): Promise<void> {
  // 通常ビルドはフォントを同梱。VITE_GOOGLE_FONTS=1 のビルドは Google Fonts を利用（ファイル数削減）
  if (!import.meta.env.VITE_GOOGLE_FONTS) {
    await import('@fontsource/dotgothic16');
  }
  // ポップなダメージ数字の丸い太字（数字だけなので latin だけ。DECISIONS 489）
  await import('@fontsource/mochiy-pop-one/latin-400.css');
  // ピクセルフォントの読み込みを待ってからテキストを生成する
  try {
    await Promise.race([
      Promise.all([document.fonts.load('16px "DotGothic16"', 'あA'), document.fonts.load('40px "Mochiy Pop One"', '0123456789+')]),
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
    width: window.innerHeight>=window.innerWidth ? 880 : LOGICAL_W,
    height: LOGICAL_H,
    transparent: true,
    pixelArt: true,
    // 縦持ちでは画面幅に合わせて描画バッファを抑える。
    scale: { mode: Phaser.Scale.EXPAND, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 3 },
    // Phaser の音（使っていない）を作らない。作ると音の箱（AudioContext）が2つになり、
    // iPhone で音が 1/50 秒ごとに途切れて「ブー」と聞こえる原因になる（DECISIONS 455）。音は src/audio/audio.ts の1つだけ
    audio: { noAudio: true },
    scene: [BootScene, TitleScene, TrainingScene, SelectScene, ResultScene, SettingsScene, GachaScene, SummonScene, ExpeditionScene, StoryScene, ArenaScene, ShopScene, DailyScene, EventScene, EventHubScene, DailyEventScene, NewsScene, MailScene],
  });
  (window as unknown as { __game: Phaser.Game }).__game = game;
  // 1コマのエラーで画面が固まらないように（DECISIONS 492）
  installCrashGuard(game);
  game.events.once(Phaser.Core.Events.READY, () => {
    for (const s of game.scene.scenes) {
      s.events.on(Phaser.Scenes.Events.CREATE, () => watchLayout(s));
      if (s.sys.isActive()) watchLayout(s);
    }
  });
  game.scale.on(Phaser.Scale.Events.RESIZE, () => game.scene.getScenes(true).forEach(fitPage));
  installLifecycle();
  installPowerSave(game);
}

