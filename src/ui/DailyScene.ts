import { portraitBackdrop, portraitNotice, portraitPage, portraitOffset, header, band, bottom } from './portraitLayout';
/**
 * ミッション（DECISIONS 184）：左にログインボーナス（7日でひと回り）、右に今日のミッション。
 */
import Phaser from 'phaser';
import { menuDock } from './menuDock';
import { audio } from '../audio/audio';
import { LOGIN_REWARDS, MISSIONS, MISSION_ALL_BONUS } from '../data/daily';
import type { MaterialId } from '../data/materials';
import type { ShopBag } from '../data/shop';
import { allBonusStatus, claimAllBonus, claimLogin, claimMission, dailyOf, loginToday, missionProgress, missionStatus } from '../meta/daily';
import { todayKey } from '../meta/shop';
import { persist, save } from '../meta/store';
import { currencyIcon, walletBar } from './currency';
import { materialIcon } from './materialIcon';
import { loadMenuBg, menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, textJP } from './widgets';

export class DailyScene extends Phaser.Scene {
  private back: { scene: string; data?: object } = { scene: 'Title' };
  private day = todayKey();

  constructor() {
    super('Daily');
  }

  init(data: { offset?: number; back?: { scene: string; data?: object } }) {
    portraitOffset(this,data?.offset??0);
    if (data?.back) this.back = data.back;
    this.day = todayKey();
  }

  preload() {
    loadMenuBg(this, 'guild');
  }

  create() {
    fadeIn(this);
    if (!menuBg(this, 'guild')) services.bg?.setTheme('twilightHighland');
    this.add.graphics().fillStyle(0x140a1c, 0.45).fillRect(-640, -360, 2560, 1440);
    portraitBackdrop(this);
    headerBar(this, 'ミッション', '毎日0時に新しくなる');
    menuDock(this);
    walletBar(this, 1256, 6, { size: 18 });
    dailyOf(save, this.day);
    this.drawLogin();
    this.drawMissions();
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start(this.back.scene, this.back.data) }).setName('daily-back');
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(this.back.scene, this.back.data));
  }

  /** ごほうびのアイコン（いちばん目立つ1つ）と数 */
  private rewardIcon(bag: ShopBag, x: number, y: number, size: number): number {
    const [k, n] = Object.entries(bag).find(([, v]) => !!v) as [string, number];
    if (k === 'coins' || k === 'gems') this.add.existing(currencyIcon(this, x, y, k, size));
    else materialIcon(this, x, y, k as MaterialId, size);
    return n;
  }

  /** ごほうびを横に並べる（アイコン＋×数）。右端の x を返す */
  private bagRow(bag: ShopBag, x: number, y: number, size: number): number {
    let cx = x;
    for (const [k, n] of Object.entries(bag)) {
      if (!n) continue;
      if (k === 'coins' || k === 'gems') this.add.existing(currencyIcon(this, cx + size / 2, y, k, size));
      else materialIcon(this, cx + size / 2, y, k as MaterialId, size);
      const t = textJP(this, cx + size + 4, y, `×${n}`, 18, COLORS.text).setOrigin(0, 0.5);
      cx += size + 8 + t.width + 12;
    }
    return cx;
  }

  private toast(text: string) {
    if(portraitNotice(this,text,COLORS.yellow)) return;
    const t = textJP(this, 640, 360, text, 30, COLORS.yellow, { align: 'center' }).setOrigin(0.5).setStroke('#140a1c', 8).setDepth(7000);
    this.tweens.add({ targets: t, y: 320, alpha: 0, delay: 800, duration: 500, onComplete: () => t.destroy() });
  }

  private done(text: string) {
    audio.fx('reward');
    persist();
    this.toast(text);
    this.time.delayedCall(650, () => this.scene.restart({offset:portraitOffset(this)}));
  }

  private bagText(bag: ShopBag): string {
    return Object.entries(bag).filter(([, n]) => n).map(([k, n]) => `${k === 'gems' ? 'ダイヤ' : k === 'coins' ? '金貨' : ''}${k === 'gems' || k === 'coins' ? ` +${n}` : `×${n}`}`).filter((s) => !s.startsWith('×')).join('　') || '受け取りました';
  }

  // ── ログインボーナス ──
  private drawLogin() {
    const g = this.add.graphics();
    drawCard(g, 36, 76, 500, 560, 'SR');
    textJP(this, 286, 98, 'ログインボーナス', 26, COLORS.yellow).setOrigin(0.5, 0);
    const d = dailyOf(save, this.day);
    const t = loginToday(save, this.day);
    textJP(this, 286, 136, `通算 ${d.loginDays} 日　・　7日でひと回り`, 16, COLORS.dim).setOrigin(0.5, 0);
    const cycleStart = d.loginDays - (t.ready ? 0 : 1) - t.index; // このひと回りの1日目の通算日数
    LOGIN_REWARDS.forEach((bag, i) => {
      const big = i === 6;
      const col = i % 4;
      const row = Math.floor(i / 4);
      const w = big ? 220 : 104;
      const x = big ? 302 : 60 + col * 116 + (row ? 0 : 0);
      const y = 170 + row * 164;
      const got = cycleStart + i < d.loginDays;
      const today = i === t.index && t.ready;
      const cg = this.add.graphics();
      drawCard(cg, x, y, w, 150, big ? 'SSR' : today ? 'SR' : 'plain', { dim: got, selected: today });
      textJP(this, x + w / 2, y + 10, `${i + 1}日目`, 16, today ? COLORS.yellow : COLORS.text).setOrigin(0.5, 0);
      if (big) {
        this.bagRow(bag, x + 18, y + 84, 40);
      } else {
        const n = this.rewardIcon(bag, x + w / 2, y + 74, 52);
        textJP(this, x + w / 2, y + 112, `×${n}${Object.values(bag).filter(Boolean).length > 1 ? '＋' : ''}`, 17, COLORS.text).setOrigin(0.5, 0);
      }
      if (got) textJP(this, x + w / 2, y + 75, '✓', 54, COLORS.cyan).setOrigin(0.5).setStroke('#140a1c', 6);
    });
    const b = new NeonButton(this, 286, 576, {
      w: 400,
      h: 64,
      label: t.ready ? `${t.index + 1}日目を受け取る` : '今日のぶんは受け取り済み',
      sub: t.ready ? undefined : '明日また来てね',
      size: 24,
      accent: COLORS.yellow,
      onPress: () => {
        const r = claimLogin(save, this.day);
        if (r) this.done(`${r.index + 1}日目のごほうび！\n${this.bagText(r.reward)}`);
      },
    }).setName('daily-login');
    b.setEnabled(t.ready);
  }

  // ── 今日のミッション ──
  private drawMissions() {
    const g = this.add.graphics();
    const tall=this.scale.height>=this.scale.width;
    const last=tall?152+MISSIONS.length*114:552;
    const width=tall?430:650, height=tall?106:58, buttonX=tall?920:1140;
    if(tall) portraitPage(this,[...header,band(63,641,26,546,.95),band(63,last+114,550,1040),bottom(band(640,720,6,215,.46))]);
    drawCard(g, 560, 76, width+40, tall?last+28:560, 'plain');
    textJP(this, tall?795:905, 98, '今日のミッション', 26, COLORS.yellow).setOrigin(0.5, 0);
    MISSIONS.forEach((m, i) => {
      const y = 146 + i * (tall?114:66);
      const st = missionStatus(save, m, this.day);
      const p = missionProgress(save, m, this.day);
      const rg = this.add.graphics();
      rg.fillStyle(st === 'ready' ? 0x3a2a10 : 0x1c1426, st === 'claimed' ? 0.5 : 0.9).fillRoundedRect(580, y, width, height, 10);
      rg.lineStyle(2, st === 'ready' ? COLORS.yellow : 0x4a3a60, st === 'claimed' ? 0.4 : 1).strokeRoundedRect(580, y, width, height, 10);
      textJP(this, 600, y + 8, m.name, tall?20:19, st === 'claimed' ? COLORS.dim : COLORS.text);
      // 進み具合
      const bw = tall?158:200;
      rg.fillStyle(0x0c0812, 1).fillRoundedRect(600, y + 38, bw, 10, 5);
      rg.fillStyle(st === 'doing' ? 0x7fe8ff : COLORS.yellow, 1).fillRoundedRect(600, y + 38, Math.max(10, (bw * p) / m.need), 10, 5);
      textJP(this, tall?770:812, y + 43, `${p} / ${m.need}`, 15, COLORS.dim).setOrigin(0, 0.5);
      this.bagRow(m.reward, tall?600:880, y + (tall?78:29), 34);
      const b = new NeonButton(this, buttonX, y + height/2, {
        w: 150,
        h: tall?66:46,
        label: st === 'claimed' ? '受け取り済み' : st === 'ready' ? '受け取る' : '挑戦中',
        size: 18,
        accent: COLORS.yellow,
        onPress: () => {
          const r = claimMission(save, m.id, this.day);
          if (r) this.done(this.bagText(r));
        },
      }).setName(`daily-m-${m.id}`);
      b.setEnabled(st === 'ready');
    });
    // 全部達成のごほうび
    const st = allBonusStatus(save, this.day);
    const y = last;
    const bg = this.add.graphics();
    bg.fillStyle(st === 'ready' ? 0x3a2a10 : 0x241a34, 0.95).fillRoundedRect(580, y, width, tall?96:66, 12);
    bg.lineStyle(2, 0xffd84d, st === 'claimed' ? 0.35 : 0.9).strokeRoundedRect(580, y, width, tall?96:66, 12);
    textJP(this, 600, y + (tall?24:33), '全部受け取ると', 19, COLORS.yellow).setOrigin(0, 0.5);
    this.bagRow(MISSION_ALL_BONUS, tall?600:760, y + (tall?66:33), 40);
    const b = new NeonButton(this, buttonX, y + (tall?48:33), {
      w: 150,
      h: tall?66:50,
      label: st === 'claimed' ? '受け取り済み' : st === 'ready' ? '受け取る' : 'あと少し',
      size: 18,
      accent: COLORS.yellow,
      onPress: () => {
        const r = claimAllBonus(save, this.day);
        if (r) this.done(`全部達成！\n${this.bagText(r)}`);
      },
    }).setName('daily-all');
    b.setEnabled(st === 'ready');
  }
}
