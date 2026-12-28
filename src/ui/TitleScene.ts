import Phaser from 'phaser';
import { adventureConfig, openAdventureDialog } from './adventure';
import { launchValley } from './valleyLaunch';
import { releaseSheets } from '../rendering/sheetLoader';
import { nameDialog } from './nameDialog';
import { prepareInbox } from '../net/mailbox';
import { syncTraining } from '../platform/trainingClock';
import { audio } from '../audio/audio';
import { save } from '../meta/store';
import { MENU_BG_IDS, menuBgKey } from './menuBg';
import { releaseArenaArt } from './arenaLook';
import { posterKey } from './eventPoster';
import { SHARD_KEY } from './storyArt';
import { todayDailyPoster } from './EventHubScene';
import { isNativeApp } from '../platform/native';

/** 保存済みの戻り先 Title はそのまま。画面を挟まず、次の冒険か中断した戦場を開く。 */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  preload() {
    releaseArenaArt(this);
    for (const id of MENU_BG_IDS) {
      if (id !== 'day' && this.textures.exists(menuBgKey(id))) this.textures.remove(menuBgKey(id));
    }
    const party = new Set<string>(save.team.map(s => s.tank));
    releaseSheets(this.textures, party);
    for (const key of ['astral_176', 'astral_96', 'banner_clash', 'banner_victory']) {
      if (this.textures.exists(key)) this.textures.remove(key);
    }
    // 前の画面を閉じた時点で、後から読み直せる大きな絵だけを登録の古い順に整理する。
    const keys = this.textures.getTextureKeys();
    const today = posterKey(todayDailyPoster().poster);
    const trim = (prefix: string, keep: number) => {
      const loaded = keys.filter(k => k.startsWith(prefix) && k !== SHARD_KEY && k !== today);
      for (const key of loaded.slice(0, -keep)) this.textures.remove(key);
    };
    trim('portrait_', 6);
    trim('story_', 2);
    trim('poster_', 2);
    trim('thumb_', 8);
  }

  create() {
    syncTraining();
    prepareInbox(true);
    if (openAdventureDialog(this, () => this.tryValley())) return;
    const enter = () => {
      if (isNativeApp()) audio.resume();
      void launchValley(this, adventureConfig());
    };
    if (!save.pvp?.nickname && (isNativeApp() || new URLSearchParams(location.search).has('nameSetup'))) {
      nameDialog(this, enter, true);
    } else this.time.delayedCall(0, enter);
  }

  private async tryValley() {
    this.game.pause();
    audio.resume();
    audio.stopBgm();
    try {
      const { playValley } = await import('../scroll/trial');
      await playValley(undefined,'冒険へ');
    } catch (error) {
      console.error(error);
    } finally {
      this.game.resume();
    }
  }
}
