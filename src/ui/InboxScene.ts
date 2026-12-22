/**
 * お知らせとメール（DECISIONS 267）。左に一覧、右に選んだものの中身。
 * お知らせは開くと既読。メールはプレゼントを受け取れる（まとめて受け取りも）。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import type { MailDef, NewsDef } from '../data/inbox';
import { claimAllMail, claimMail, isClaimed, isRead, mailList, markRead, newsList } from '../meta/inbox';
import { persist, save } from '../meta/store';
import { walletBar } from './currency';
import { menuDock } from './menuDock';
import { enabledOps } from '../net/ops';
import { openOps } from './opsInbox';
import { rewardRow, rewardText } from './rewardRow';
import { loadMenuBg, menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, textJP } from './widgets';

type Back = { scene: string; data?: object };
const LIST = { x: 36, y: 76, w: 470, rowH: 70, max: 7 };
const VIEW = { x: 526, y: 76, w: 724, h: 560 };
const TAG_COLOR: Record<string, number> = { お知らせ: 0x4a8ad8, 新キャラ: 0xd8a030, 調整: 0x3a9a6a, イベント: 0xd84a6a };

abstract class InboxBase<T extends { id: string; date: string; title: string; body: string }> extends Phaser.Scene {
  protected back: Back = { scene: 'Title' };
  protected sel = '';

  init(data: { back?: Back; sel?: string }) {
    if (data?.back) this.back = data.back;
    this.sel = data?.sel ?? '';
  }

  protected abstract items(): T[];
  protected abstract title(): [string, string];
  /** 一覧の行で「まだ」の印を出すか */
  protected abstract fresh(it: T): boolean;
  protected abstract drawDetail(it: T): void;
  protected onOpen(_it: T): void {}
  protected extraButtons(): void {}

  preload() {
    loadMenuBg(this, 'guild');
  }

  create() {
    fadeIn(this);
    if (!menuBg(this, 'guild')) services.bg?.setTheme('twilightHighland');
    this.add.graphics().fillStyle(0x140a1c, 0.45).fillRect(-640, -360, 2560, 1440);
    const [t, sub] = this.title();
    headerBar(this, t, sub);
    walletBar(this, 1256, 6, { size: 18 });
    menuDock(this);
    const list = this.items();
    if (!list.some((x) => x.id === this.sel)) this.sel = list[0]?.id ?? '';
    const cur = list.find((x) => x.id === this.sel);
    if (cur) this.onOpen(cur);
    this.drawList(list);
    const g = this.add.graphics();
    drawCard(g, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 'plain');
    if (cur) this.drawDetail(cur);
    else textJP(this, VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h / 2, 'まだ何も届いていません', 22, COLORS.dim).setOrigin(0.5);
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.leave() }).setName('inbox-back');
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    this.extraButtons();
  }

  private leave() {
    this.scene.start(this.back.scene, this.back.data);
  }

  private drawList(list: T[]) {
    list.slice(0, LIST.max).forEach((it, i) => {
      const y = LIST.y + i * (LIST.rowH + 8);
      const on = it.id === this.sel;
      const g = this.add.graphics();
      g.fillStyle(on ? 0x3a2a10 : 0x1c1426, 0.92).fillRoundedRect(LIST.x, y, LIST.w, LIST.rowH, 10);
      g.lineStyle(on ? 3 : 2, on ? COLORS.yellow : 0x4a3a60, 1).strokeRoundedRect(LIST.x, y, LIST.w, LIST.rowH, 10);
      const isNew = this.fresh(it);
      if (isNew) {
        g.fillStyle(0xe8303a, 1).fillCircle(LIST.x + 18, y + LIST.rowH / 2, 6);
      }
      textJP(this, LIST.x + 34, y + 10, it.date.replace(/-/g, '/'), 14, COLORS.dim);
      this.rowTag(it, LIST.x + 140, y + 10);
      const tt = textJP(this, LIST.x + 34, y + 34, it.title, 20, isNew ? COLORS.text : COLORS.dim);
      if (tt.width > LIST.w - 50) tt.setScale((LIST.w - 50) / tt.width);
      const hit = this.add.zone(LIST.x + LIST.w / 2, y + LIST.rowH / 2, LIST.w, LIST.rowH).setInteractive({ useHandCursor: true }).setName(`inbox-row-${i}`);
      hit.on('pointerup', () => {
        if (on) return;
        audio.select();
        this.scene.restart({ back: this.back, sel: it.id });
      });
    });
  }

  /** 一覧の行の札（日付の右） */
  protected rowTag(_it: T, _x: number, _y: number): void {}

  /** 中身：題名・日付・本文。本文の下端の y を返す */
  protected detailText(it: T, head: string): number {
    const x = VIEW.x + 32;
    textJP(this, x, VIEW.y + 24, head, 16, COLORS.dim);
    const t = textJP(this, x, VIEW.y + 50, it.title, 28, COLORS.yellow).setStroke('#140a1c', 6);
    if (t.width > VIEW.w - 64) t.setScale((VIEW.w - 64) / t.width);
    const g = this.add.graphics();
    g.lineStyle(1.5, 0x8a7050, 0.8).lineBetween(x, VIEW.y + 96, VIEW.x + VIEW.w - 32, VIEW.y + 96);
    const body = textJP(this, x, VIEW.y + 112, it.body, 20, COLORS.text, { wordWrap: { width: VIEW.w - 64 }, lineSpacing: 8 });
    return VIEW.y + 112 + body.height;
  }

  protected toast(text: string) {
    const t = textJP(this, 640, 360, text, 30, COLORS.yellow, { align: 'center' }).setOrigin(0.5).setStroke('#140a1c', 8).setDepth(7000);
    this.tweens.add({ targets: t, y: 320, alpha: 0, delay: 800, duration: 500, onComplete: () => t.destroy() });
  }
}

export class NewsScene extends InboxBase<NewsDef> {
  constructor() {
    super('News');
  }
  protected items() {
    return newsList();
  }
  protected title(): [string, string] {
    return ['お知らせ', '新しいキャラ・調整・イベントのお知らせ'];
  }
  protected fresh(it: NewsDef) {
    return !isRead(save, it.id) && it.id !== this.sel;
  }
  protected onOpen(it: NewsDef) {
    if (!isRead(save, it.id)) {
      markRead(save, it.id);
      persist();
    }
  }
  protected rowTag(it: NewsDef, x: number, y: number) {
    const t = textJP(this, x + 8, y, it.tag, 13, 0xffffff);
    const g = this.add.graphics();
    g.fillStyle(TAG_COLOR[it.tag] ?? 0x4a8ad8, 1).fillRoundedRect(x, y - 2, t.width + 16, 20, 6);
    t.setDepth(1);
  }
  protected drawDetail(it: NewsDef) {
    this.detailText(it, `${it.date.replace(/-/g, '/')}　${it.tag}`);
  }
}

export class MailScene extends InboxBase<MailDef> {
  constructor() {
    super('Mail');
  }
  protected items() {
    return mailList(save);
  }
  protected title(): [string, string] {
    return ['メール', 'ゲーム内プレゼント'];
  }
  protected fresh(it: MailDef) {
    return !isClaimed(save, it.id);
  }
  protected rowTag(it: MailDef, x: number, y: number) {
    textJP(this, x, y, isClaimed(save, it.id) ? '受け取り済み' : it.until ? `${it.until.slice(5).replace('-', '/')}まで` : '', 14, isClaimed(save, it.id) ? COLORS.dim : 0xff9a80);
  }
  protected drawDetail(it: MailDef) {
    const bottom = this.detailText(it, `${it.date.replace(/-/g, '/')}　差出人：${it.from}`);
    const x = VIEW.x + 32;
    const y = Math.max(bottom + 24, VIEW.y + 300);
    const g = this.add.graphics();
    g.fillStyle(0x241a34, 0.95).fillRoundedRect(x, y, VIEW.w - 64, 92, 12);
    g.lineStyle(2, 0xffd84d, 0.8).strokeRoundedRect(x, y, VIEW.w - 64, 92, 12);
    textJP(this, x + 20, y + 12, 'プレゼント', 16, COLORS.yellow);
    rewardRow(this, it.gift, x + 20, y + 58, 36, undefined, 20);
    const got = isClaimed(save, it.id);
    const b = new NeonButton(this, VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h - 60, {
      w: 320,
      h: 64,
      label: got ? '受け取り済み' : '受け取る',
      sub: !got && it.until ? `${it.until.replace(/-/g, '/')} まで` : undefined,
      size: 24,
      accent: COLORS.yellow,
      onPress: () => {
        const r = claimMail(save, it.id);
        if (r) this.done(rewardText(r));
      },
    }).setName('mail-claim');
    b.setEnabled(!got);
  }
  protected extraButtons() {
    if (enabledOps) {
      new NeonButton(this, 371, 676, {
        w: 268, h: 62, label: '運営メール', sub: '受信箱を開く・登録する', size: 23, subSize: 15, accent: COLORS.cyan,
        onPress: () => openOps(this, 'mail'),
      }).setName('mail-ops');
    }
    const n = mailList(save).filter((m) => !isClaimed(save, m.id)).length;
    const b = new NeonButton(this, 1110, 676, {
      w: 280,
      h: 62,
      label: 'まとめて受け取る',
      sub: n ? `${n}通` : 'すべて受け取り済み',
      size: 22,
      accent: COLORS.yellow,
      onPress: () => {
        const r = claimAllMail(save);
        if (Object.keys(r).length) this.done(rewardText(r));
      },
    }).setName('mail-all');
    b.setEnabled(n > 0);
  }
  private done(text: string) {
    audio.fx('reward');
    persist();
    this.toast(`受け取りました\n${text}`);
    this.time.delayedCall(650, () => this.scene.restart({ back: this.back, sel: this.sel }));
  }
}
