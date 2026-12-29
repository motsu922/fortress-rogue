import { portraitBackdrop, portraitPage, header, band, grid, portraitNotice } from './portraitLayout';
/**
 * 日替わりの収集イベント（DECISIONS 470）：今日のイベントの3段（初級・中級・上級）を選んで挑む。土日は5つのポスターから選ぶ。
 * 入場は1日 DAILY_EVENT.perDay 回（段・種類で共通。戦闘が始まったときに1回使う）。広告1回で +1 回（1日 adPerDay 回まで）。
 */
import { modeOpen } from '../meta/modeUnlock';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { DAILY_EVENT, DAILY_EVENTS, DAILY_EVENT_TIERS } from '../data/dailyEvents';
import type { DailyEventKind } from '../data/dailyEvents';
import { MOBS } from '../data/swarm';
import type { MobKind } from '../data/swarm';
import { TANKS } from '../data/tanks';
import { noteDaily } from '../meta/daily';
import { addDailyEventAd, dailyEventAdLeft, dailyEventEnemies, dailyEventKinds, dailyEventLeft } from '../meta/dailyEvents';
import { persist, save } from '../meta/store';
import { monetizeProvider } from '../platform/monetize';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { walletBar } from './currency';
import { eventPoster, loadPoster } from './eventPoster';
import { menuDock } from './menuDock';
import { rewardRow } from './rewardRow';
import type { SelectLaunch } from './SelectScene';
import { coverScreen, services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, textJP, textPX } from './widgets';

const TIER_COLOR = [COLORS.green, COLORS.cyan, COLORS.red];
const TIER_CARD = ['R', 'SR', 'SSR'] as const;

export class DailyEventScene extends Phaser.Scene {
  private kind: DailyEventKind | null = null;
  private busy = false;

  constructor() {
    super('DailyEvent');
  }

  init(data: { kind?: DailyEventKind }) {
    const today = dailyEventKinds();
    // 今日開いていない種類（日をまたいで戻ってきた等）は今日のものに
    this.kind = data?.kind && today.includes(data.kind) ? data.kind : today.length === 1 ? today[0] : null;
    this.busy = false;
  }

  create() {
    if (!modeOpen(save, 'イベント')) { this.scene.start('Title'); return; }
    fadeIn(this);
    services.bg?.setTheme('twilightHighland');
    const kinds = dailyEventKinds();
    const weekend = kinds.length > 1;
    const ev = this.kind ? DAILY_EVENTS[this.kind] : null;
    // 背景：ポスターの絵を画面いっぱいに、暗くして
    const bgBox = this.add.container(0, 0).setDepth(-500);
    loadPoster(this, ev ? ev.poster : 'daily_weekend', (key) => {
      if (!bgBox.active) return;
      const img = this.add.image(640, 360, key).setAlpha(0);
      coverScreen(this, img);
      bgBox.add(img);
      this.tweens.add({ targets: img, alpha: 1, duration: 260 });
    });
    const veil = this.add.graphics().setDepth(-400);
    veil.fillStyle(0x10081a, ev ? 0.62 : 0.7);
    veil.fillRect(-640, -360, 2560, 1440);

    portraitBackdrop(this, 'events/'+(ev?.poster??'daily_weekend')+'.webp');
    const left = dailyEventLeft(save);
    headerBar(this, 'イベント', `今日の収集イベント・今日あと${left}回`);
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });

    if (ev) this.drawEvent(ev.kind, weekend);
    else this.drawChooser(kinds);

    const back = () => (ev && weekend ? this.scene.restart({}) : this.scene.start('EventHub'));
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: back }).setName('daily-back');
    this.drawCount();
    this.input.keyboard?.on('keydown-ESC', back);
  }

  /** 土日：5つのポスターから選ぶ */
  private drawChooser(kinds: DailyEventKind[]) {
    textJP(this, 640, 84, `週末は${kinds.length}つ全部の扉が開いています。今日の回数はどれに使っても同じです`, 19, COLORS.text).setOrigin(0.5, 0).setStroke('#1a0e06', 4);
    portraitPage(this,[...header,band(61,126,165,1115),...grid(25,131,410,242,3,6),band(629,720,406,1265),band(629,720,0,219,.38)]);
    const W = 380;
    const H = 214;
    // 6つ（宝晶の大発生を足した。DECISIONS 478）なら 3つずつ2段
    const pos = kinds.length > 5
      ? [[230, 252], [640, 252], [1050, 252], [230, 494], [640, 494], [1050, 494]]
      : [[230, 252], [640, 252], [1050, 252], [435, 494], [845, 494]];
    kinds.forEach((k, i) => {
      const ev = DAILY_EVENTS[k];
      const [x, y] = pos[i];
      eventPoster(this, x, y, W, H, {
        poster: ev.poster,
        title: ev.name,
        sub: `${ev.loot}が集まる`,
        color: ev.color,
        onPress: () => this.scene.restart({ kind: k }),
      }).setName(`daily-pick-${k}`);
    });
  }

  /** 1つのイベント：上に説明、下に3段 */
  private drawEvent(kind: DailyEventKind, weekend: boolean) {
    const ev = DAILY_EVENTS[kind];
    const g = this.add.graphics();
    drawCard(g, 40, 70, 1200, 118, 'SR');
    textJP(this, 70, 86, ev.name, 36, COLORS.yellow).setStroke('#1a0e06', 6).setName('daily-name');
    textJP(this, 72, 140, ev.sub, 18, COLORS.text);
    textJP(this, 1210, 92, weekend ? `週末：${dailyEventKinds().length}つから選べる` : '曜日ごとに入れ替わり', 16, COLORS.dim).setOrigin(1, 0);
    textJP(this, 1210, 132, `集まるもの：${ev.loot}`, 20, COLORS.text).setOrigin(1, 0).setStroke('#1a0e06', 4);
    DAILY_EVENT_TIERS.forEach((_, i) => this.drawTier(kind, i, 40 + i * 408));
  }

  private drawTier(kind: DailyEventKind, i: number, x: number) {
    const ev = DAILY_EVENTS[kind];
    const t = DAILY_EVENT_TIERS[i];
    const enemies = dailyEventEnemies(kind, i);
    const left = dailyEventLeft(save);
    const g = this.add.graphics();
    const w = 384;
    drawCard(g, x, 204, w, 400, TIER_CARD[i]);
    const mid = x + w / 2;
    textJP(this, mid, 218, t.label, 30, TIER_COLOR[i]).setOrigin(0.5, 0).setStroke('#1a0e06', 6);
    const mobs = enemies.filter((e) => e.splitFrom === undefined && !MOBS[e.mob].treasure).length;
    const mimics = enemies.filter((e) => e.mob === 'mimic').length;
    const rares = enemies.filter((e) => MOBS[e.mob].rare).length;
    textJP(this, mid, 258, `目安 Lv${t.level}〜　魔物 ${mobs}体・${DAILY_EVENT.waves}つの波${mimics ? `　宝箱 ${mimics}` : ''}${rares ? `　レア ${rares}` : ''}`, 15, COLORS.dim).setOrigin(0.5, 0);
    // 出てくる魔物（種類ごとに1体。宝箱は最後）
    const kinds: MobKind[] = [];
    for (const e of enemies) if (e.splitFrom === undefined && !kinds.includes(e.mob)) kinds.push(e.mob);
    kinds.sort((a, b) => Number(!!MOBS[b].rare) - Number(!!MOBS[a].rare) || Number(a === 'mimic') - Number(b === 'mimic'));
    const shown = kinds.slice(0, 5);
    const n = shown.length;
    const step = Math.min(90, (w - 40) / Math.max(1, n));
    shown.forEach((m, k) => {
      const look = MOBS[m].look;
      const ex = mid + (k - (n - 1) / 2) * step;
      if (TANKS[look]) unitImage(this, ex, 392, look, 1, 1.6 * PORTRAIT_SCALE).setFlipX(true);
      const nm = textJP(this, ex, 400 + (k % 2 ? 16 : 0), MOBS[m].name, 13, m === 'mimic' || MOBS[m].rare ? COLORS.yellow : COLORS.text).setOrigin(0.5, 0).setStroke('#1a0e06', 3);
      if (nm.width > step + 10) nm.setScale((step + 10) / nm.width);
    });
    // 全部倒したときの報酬（負けても倒した割合だけ）
    textJP(this, mid, 446, '全部倒すと', 15, COLORS.dim).setOrigin(0.5, 0);
    const row = this.add.container(0, 0);
    const rw = rewardRow(this, ev.reward[i], 0, 0, 28, row, 17);
    row.setPosition(mid - Math.min(rw, w - 30) / 2, 486);
    if (rw > w - 30) row.setScale((w - 30) / rw);
    if (ev.mimics) textJP(this, mid, 508, '＋ 宝箱から SR 以上の装備', 15, COLORS.yellow).setOrigin(0.5, 0);
    if (rares) textJP(this, mid, 508, `＋ レア敵1体ごとに経験の書${ev.kingFrom !== undefined && i >= ev.kingFrom ? '（晶王竜も出る）' : ''}`, 15, COLORS.yellow).setOrigin(0.5, 0);
    new NeonButton(this, mid, 562, {
      w: 280,
      h: 62,
      label: left > 0 ? '挑む' : '今日は終わり',
      sub: left > 0 ? `1回使用・残り ${left} 回` : undefined,
      subSize: 15,
      size: 26,
      accent: TIER_COLOR[i],
      onPress: () => {
        if (dailyEventLeft(save) <= 0) return;
        audio.resume();
        audio.select();
        const launch: SelectLaunch = {
          title: `イベント：${ev.name}`,
          sub: `${t.label}・負けても倒した分だけ持ち帰れる`,
          back: { scene: 'DailyEvent', data: { kind } },
          config: {
            difficulty: t.difficulty,
            enemyCount: enemies.length,
            enemies: enemies.map((e) => ({ tankId: e.tankId, mob: e.mob, splitFrom: e.splitFrom })),
            dailyEvent: { kind, tier: i },
          },
        };
        this.scene.start('Select', { launch });
      },
    })
      .setEnabled(left > 0)
      .setName(`daily-go-${i}`);
  }

  /** 下：今日の回数と、広告で回数を足すボタン */
  private drawCount() {
    const left = dailyEventLeft(save);
    const adLeft = dailyEventAdLeft(save);
    textJP(this, 640, 676, `今日あと ${left} 回（1日${DAILY_EVENT.perDay}回・毎日0時に戻る）`, 18, left > 0 ? COLORS.text : COLORS.dim).setOrigin(0.5).setStroke('#1a0e06', 4).setName('daily-left');
    if (adLeft > 0) {
      new NeonButton(this, 1110, 676, {
        w: 300,
        h: 62,
        label: '広告を見て +1回',
        sub: `今日あと${adLeft}回まで`,
        subSize: 14,
        size: 22,
        accent: 0xff9a40,
        onPress: () => this.watchAd(),
      }).setName('daily-ad');
    } else textJP(this, 1250, 676, '広告で足せる分は使い切りました', 15, COLORS.dim).setOrigin(1, 0.5);
  }

  private watchAd() {
    if (this.busy || dailyEventAdLeft(save) <= 0) return;
    this.busy = true;
    audio.select();
    const done = (ok: boolean) => {
      this.busy = false;
      if (!this.sys.isActive()) return;
      if (ok && addDailyEventAd(save)) {
        noteDaily(save, 'ad');
        persist();
        this.toast('入場の回数が 1 回ふえました', COLORS.green);
        this.time.delayedCall(800, () => this.scene.restart({ kind: this.kind ?? undefined }));
      } else this.toast('最後まで見ると受け取れます', COLORS.dim);
    };
    const p = monetizeProvider();
    if (p) void p.rewardedAd('dailyEvent').then(done, () => done(false));
    else this.fakeAd(done);
  }

  private toast(text: string, color: number) {
    if(portraitNotice(this,text,color)) return;
    const t = textJP(this, 640, 360, text, 30, color, { align: 'center' }).setOrigin(0.5).setStroke('#140a1c', 8).setDepth(7000);
    this.tweens.add({ targets: t, y: 320, alpha: 0, delay: 900, duration: 500, onComplete: () => t.destroy() });
  }

  /** テスト用の広告：数秒数えて終わる。途中で閉じると受け取れない（ショップと同じ） */
  private fakeAd(done: (ok: boolean) => void) {
    const root = this.add.container(0, 0).setDepth(6500).setName('daily-fake-ad');
    portraitPage(this,[band(78,644,195,1085)],root);
    const dim = this.add.rectangle(640, 360, 2560, 1440, 0x050308, 0.94).setInteractive();
    const box = this.add.graphics();
    box.fillStyle(0x1c1426, 1).fillRoundedRect(240, 140, 800, 440, 16).lineStyle(3, 0xff9a40, 1).strokeRoundedRect(240, 140, 800, 440, 16);
    const t = textJP(this, 640, 300, '広告（テスト）', 40, COLORS.text).setOrigin(0.5);
    const sub = textJP(this, 640, 360, '本物の広告に差し替えるまでの仮の画面です', 20, COLORS.dim).setOrigin(0.5);
    let n = 3;
    const cd = textPX(this, 640, 440, `${n}`, 48, 0xff9a40).setOrigin(0.5);
    root.add([dim, box, t, sub, cd]);
    const close = new NeonButton(this, 990, 180, { w: 72, h: 52, label: '×', size: 26, accent: COLORS.dim, onPress: () => finish(n <= 0) }).setName('daily-ad-close');
    root.add(close);
    const timer = this.time.addEvent({
      delay: 1000,
      repeat: 2,
      callback: () => {
        n--;
        cd.setText(n > 0 ? `${n}` : '報酬を受け取れます');
        if (n <= 0) cd.setFontSize(28);
      },
    });
    const finish = (ok: boolean) => {
      timer.remove();
      root.destroy(true);
      done(ok);
    };
  }
}
