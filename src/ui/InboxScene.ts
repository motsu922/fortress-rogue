import { portraitBackdrop, portraitPage, inboxPage, portraitNotice, revealPortraitDetail } from './portraitLayout';
/**
 * お知らせとメール（DECISIONS 267）。左に一覧、右に選んだものの中身。
 * お知らせは開くと既読。メールはプレゼントを受け取れる（まとめて受け取りも）。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import type { NewsDef } from '../data/inbox';
import { claimMail, isRead, markRead, newsList } from '../meta/inbox';
import { persist, save } from '../meta/store';
import { walletBar } from './currency';
import { menuDock } from './menuDock';
import { mailboxId, rememberLetters } from '../net/mailbox';
import { enabledOps } from '../net/ops';
import { InboxTimeout, waitForInbox } from './opsInbox';
import type { Letter } from '../net/mail';
import { todayKey } from '../meta/shop';
import { hasGift, mailDone, mailItems, type MailItem } from '../meta/mailView';
import { wrapJP } from './wrapJP';
import { rewardRow, rewardText } from './rewardRow';
import { loadMenuBg, menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, textJP } from './widgets';

type Back = { scene: string; data?: object };
const LIST = { x: 36, y: 76, w: 470, rowH: 70, max: 7 };
const VIEW = { x: 526, y: 76, w: 724, h: 560 };
const TAG_COLOR: Record<string, number> = {
  お知らせ: 0x4a8ad8,
  新キャラ: 0xd8a030,
  調整: 0x3a9a6a,
  イベント: 0xd84a6a,
};

abstract class InboxBase<T extends { id: string; date: string; title: string; body: string }> extends Phaser.Scene {
  protected back: Back = { scene: 'Title' };
  protected sel = '';
  private rendered: Phaser.GameObjects.GameObject[] = [];
  protected select(id: string) {
    this.scene.restart({ back: this.back, sel: id });
  }

  init(data: { back?: Back; sel?: string }) {
    if (data?.back) this.back = data.back;
    this.sel = data?.sel ?? '';
    if(this.sel) revealPortraitDetail(this);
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
    portraitBackdrop(this);
    this.rendered = [];
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    this.redraw();
  }

  protected redraw() {
    for (const object of this.rendered) if (object.scene) object.destroy();
    const previous = new Set(this.children.list);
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
    else
      textJP(this, VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h / 2, 'まだ何も届いていません', 22, COLORS.dim).setOrigin(0.5);
    new NeonButton(this, 110, 676, {
      w: 180,
      h: 62,
      label: '戻る',
      size: 24,
      accent: COLORS.magenta,
      onPress: () => this.leave(),
    }).setName('inbox-back');
    this.extraButtons();
    const button=(key:string)=>!!this.children.getByName(key);
    portraitPage(this,inboxPage(this.scene.key==='Mail',list.length,button('body-next'),button('mail-claim'),button('mail-refresh')));
    this.rendered = this.children.list.filter((o) => !previous.has(o));
  }

  private leave() {
    this.scene.start(this.back.scene, this.back.data);
  }

  private drawList(list: T[]) {
    const limit = list.length > LIST.max ? LIST.max - 1 : LIST.max;
    const page = Math.floor(
      Math.max(
        0,
        list.findIndex((x) => x.id === this.sel),
      ) / limit,
    );
    if (list.length > limit) {
      this.pages(270, 592, page, Math.ceil(list.length / limit), 'list', (p) => this.select(list[p * limit].id));
    }
    list.slice(page * limit, (page + 1) * limit).forEach((it, i) => {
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
      const hit = this.add
        .zone(LIST.x + LIST.w / 2, y + LIST.rowH / 2, LIST.w, LIST.rowH)
        .setInteractive({ useHandCursor: true })
        .setName(`inbox-row-${i}`);
      hit.on('pointerup', () => {
        if (on) return;
        audio.select();
        this.select(it.id);
      });
    });
  }

  protected pages(x: number, y: number, page: number, count: number, key: string, change: (n: number) => void) {
    const indicator = textJP(this, x, y, '', 19, COLORS.text).setOrigin(0.5);
    const buttons = [-1, 1].map((dir) =>
      new NeonButton(this, x + dir * 126, y, {
        w: 128,
        h: 46,
        label: dir < 0 ? '前へ' : '次へ',
        size: 19,
        accent: COLORS.cyan,
        onPress: () => {
          page += dir;
          refresh();
          change(page);
        },
      }).setName(key + (dir < 0 ? '-prev' : '-next')),
    );
    function refresh() {
      indicator.setText(page + 1 + ' / ' + count);
      buttons[0].setEnabled(page > 0);
      buttons[1].setEnabled(page + 1 < count);
    }
    refresh();
  }

  /** 一覧の行の札（日付の右） */
  protected rowTag(_it: T, _x: number, _y: number): void {}

  /** 中身：題名・日付・本文。本文の下端の y を返す */
  protected detailText(it: T, head: string, paginate = false) {
    const x = VIEW.x + 32;
    const tall=this.scale.height>=this.scale.width;
    const from=textJP(this, x, VIEW.y + (tall?15:24), head, tall?23:16, COLORS.dim);
    if(from.width>VIEW.w-64) from.setScale((VIEW.w-64)/from.width);
    const t = textJP(this, x, VIEW.y + 50, it.title, tall?34:28, COLORS.yellow).setStroke('#140a1c', 6);
    if (t.width > VIEW.w - 64) t.setScale((VIEW.w - 64) / t.width);
    const g = this.add.graphics();
    g.lineStyle(1.5, 0x8a7050, 0.8).lineBetween(x, VIEW.y + 96, VIEW.x + VIEW.w - 32, VIEW.y + 96);
    if (!paginate && !tall) {
      textJP(this, x, VIEW.y + 112, it.body, 20, COLORS.text, { wordWrap: { width: VIEW.w - 64 }, lineSpacing: 8 });
      return;
    }
    const body = textJP(this, x, VIEW.y + 112, 'あ', tall?30:20, COLORS.text, { lineSpacing: 5 }).setName('mail-body');
    const perPage = Math.max(1, Math.floor(200 / (body.height + 5)));
    const lines = wrapJP(it.body, VIEW.w - 92, (s) => body.context.measureText(s).width);
    const count = Math.ceil(lines.length / perPage);
    const show = (n: number) => {
      body.setText(lines.slice(n * perPage, (n + 1) * perPage).join('\n'));
      body.setScale(Math.min(1, (VIEW.w - 64) / Math.max(1, body.width)));
    };
    if (count > 1) this.pages(888, VIEW.y + 337, 0, count, 'body', show);
    show(0);
  }

  protected toast(text: string) {
    if(portraitNotice(this,text,COLORS.yellow)) return;
    const t = textJP(this, 640, 360, text, 30, COLORS.yellow, { align: 'center' })
      .setOrigin(0.5)
      .setStroke('#140a1c', 8)
      .setDepth(7000);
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

export class MailScene extends InboxBase<MailItem> {
  private letters: Letter[] = [];
  private uid = '';
  private state: 'loading' | 'guest' | 'ready' | 'error' = 'loading';
  private epoch = 0;
  private chosen = false;
  private busy = false;

  constructor() {
    super('Mail');
  }
  init(data: { back?: Back; sel?: string }) {
    super.init(data);
    this.epoch++;
    this.chosen = !!data?.sel;

    this.busy = false;
    this.uid = '';
    this.letters = [];
    this.state = 'loading';
  }
  create() {
    super.create();
    this.events.once('shutdown', () => {
      this.epoch++;
    });
    if (enabledOps) void this.loadMail();
  }
  private async loadMail() {
    const epoch = this.epoch;
    this.state = 'loading';
    try {
      const api = await waitForInbox(import('../net/mail'), 'メールの準備');
      const uid = await waitForInbox(mailboxId(), 'メールの確認');
      if (epoch !== this.epoch) return;
      if (!uid) {
        this.state = 'guest';
        this.redraw();
        return;
      }
      const letters = await waitForInbox(api.inbox(uid), 'メールの読み込み');
      if (epoch !== this.epoch) return;
      this.uid = uid;
      this.letters = letters;
      rememberLetters(letters);
      this.state = 'ready';
      if (!this.chosen) this.sel = '';
      this.redraw();
    } catch (err) {
      if (epoch !== this.epoch) return;
      this.state = 'error';
      this.redraw();
      const code = (err as { code?: string })?.code;
      this.toast(
        err instanceof InboxTimeout
          ? err.message.replace('。通信', '。\n通信')
          : '運営メールを読み込めませんでした\n' + (code ?? '通信を確認して再読み込みしてください'),
      );
    }
  }
  protected select(id: string) {
    this.chosen = true;
    this.sel = id;
    this.redraw();
    revealPortraitDetail(this);
  }
  protected items() {
    return mailItems(
      save,
      this.letters.map((l) => ({ ...l, at: l.at.toMillis(), expiry: l.expiry.toMillis() })),
      todayKey(),
    );
  }
  protected title(): [string, string] {
    return ['メール', '運営からのお便り・プレゼント'];
  }
  protected fresh(it: MailItem) {
    return !mailDone(save, it);
  }
  protected onOpen(it: MailItem) {
    if (!hasGift(it) && !isRead(save, it.id)) {
      markRead(save, it.id);
      persist();
    }
  }
  protected rowTag(it: MailItem, x: number, y: number) {
    const got = mailDone(save, it);
    const tag = got
      ? hasGift(it)
        ? '受け取り済み'
        : '既読'
      : it.until
        ? it.until.slice(5).replace('-', '/') + 'まで'
        : '';
    textJP(this, x, y, tag, 14, got ? COLORS.dim : 0xff9a80);
  }
  protected drawDetail(it: MailItem) {
    const when = it.date.replace(/-/g, '/') + (it.time ? ' ' + it.time : '');
    this.detailText(it, when + '　差出人：' + it.from, true);
    const x = VIEW.x + 32;
    if (!hasGift(it)) {
      textJP(this, x, VIEW.y + 440, '掲載期限　' + it.until?.replace(/-/g, '/'), 18, COLORS.dim);
      return;
    }
    const y = VIEW.y + 372;
    const g = this.add.graphics();
    g.fillStyle(0x241a34, 0.95).fillRoundedRect(x, y, VIEW.w - 64, 86, 12);
    g.lineStyle(2, 0xffd84d, 0.8).strokeRoundedRect(x, y, VIEW.w - 64, 86, 12);
    textJP(this, x + 20, y + 9, 'プレゼント', 16, COLORS.yellow);
    rewardRow(this, it.gift, x + 20, y + 54, 36, undefined, 20);
    const got = mailDone(save, it);
    const b = new NeonButton(this, 888, VIEW.y + 505, {
      w: 340,
      h: 64,
      label: got ? '受け取り済み' : '受け取る',
      sub: !got && it.until ? it.until.replace(/-/g, '/') + ' まで' : undefined,
      size: 24,
      accent: COLORS.yellow,
      onPress: () => void this.receive([it]),
    }).setName('mail-claim');
    b.setEnabled(!got && !this.busy);
  }
  protected extraButtons() {
    if (enabledOps && this.state !== 'guest') {
      const loading = this.state === 'loading';
      const refresh = new NeonButton(this, 356, 676, {
        w: 238,
        h: 58,
        label: loading ? '更新中…' : this.state === 'error' ? '再読み込み' : '更新',
        size: 21,
        accent: COLORS.cyan,
        onPress: () => {
          this.state = 'loading';
          this.chosen = false;
          this.redraw();
          void this.loadMail();
        },
      }).setName('mail-refresh');
      refresh.setEnabled(!loading && !this.busy);
    }
    const pending = this.items().filter((m) => hasGift(m) && this.fresh(m));
    const all = new NeonButton(this, 1110, 676, {
      w: 280,
      h: 62,
      label: this.busy ? '受け取り中…' : 'まとめて受け取る',
      sub: pending.length ? pending.length + '通' : 'すべて受け取り済み',
      size: 22,
      accent: COLORS.yellow,
      onPress: () => void this.receive(pending),
    }).setName('mail-all');
    all.setEnabled(pending.length > 0 && !this.busy);
  }
  private async receive(items: MailItem[]) {
    if (this.busy) return;
    const epoch = this.epoch;
    this.busy = true;
    this.chosen = true;
    const received: MailItem[] = [];
    this.redraw();
    try {
      for (const item of items) {
        if (epoch !== this.epoch || mailDone(save, item)) continue;
        if (item.deliveryId) {
          const letter = this.letters.find((l) => l.id === item.deliveryId);
          if (!letter || !this.uid) throw Error();
          await (await import('../net/mail')).claim(this.uid, letter);
          if (!mailDone(save, item)) throw Error();
        } else {
          if (!claimMail(save, item.id)) continue;
          persist();
        }
        received.push(item);
      }
      if (epoch !== this.epoch) return;
      if (received.length) {
        audio.fx('reward');
        this.toast(
          received.length === 1
            ? '受け取りました\n' + rewardText(received[0].gift)
            : received.length + '通のプレゼントを受け取りました',
        );
      }
    } catch {
      if (epoch === this.epoch)
        this.toast(
          (received.length ? received.length + '通を受け取りました\n' : '') + '残りは更新してからお試しください',
        );
    } finally {
      if (epoch === this.epoch) {
        this.busy = false;
        this.redraw();
      }
    }
  }
}
