/**
 * ストーリーモード：章を選び、ステージ（6つずつ）を順に攻略する。ステージを押すと詳しい中身（敵・★の条件・報酬）→
 * 会話 → 編成 → 戦闘。勝つと戦闘の後の会話が流れて、ここへ戻る。DECISIONS 176。
 */
import Phaser from 'phaser';
import { menuDock, menuIconKey } from './menuDock';
import { audio } from '../audio/audio';
import { REWARDS } from '../data/gacha';
import { PART_NAME, STORY, STORY_PARTS, STORY_REWARD, chapterOf, partOf, storyStage } from '../data/story';
import type { StoryChapter, StoryStage } from '../data/story';
import { TANKS } from '../data/tanks';
import { persist, save } from '../meta/store';
import { tutBegin, tutDue, tutFinish, tutGiftText, tutState } from '../meta/tutorial';
import { guideCard } from './guide';
import { Rng } from '../core/rng';
import { nextStoryStage, storyStars, storyUnlocked } from '../meta/story';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { currencyIcon, walletBar } from './currency';
import { playDialogue } from './dialogue';
import { shardIcon, storyBackdrop } from './storyArt';
import type { SelectLaunch } from './SelectScene';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, openModal, sectionTitle, sparkles, textJP, textPX } from './widgets';
import type { Modal } from './widgets';

const DIFF_LABEL = { easy: 'やさしい', normal: 'ふつう', hard: 'むずかしい' } as const;

export class StoryScene extends Phaser.Scene {
  private chapter = 1;
  private modal: Modal | null = null;
  private after: { stageId: string; win: boolean } | null = null;

  constructor() {
    super('Story');
  }

  init(data: { chapter?: number; after?: { stageId: string; win: boolean } }) {
    this.after = data.after ?? null;
    const focus = this.after?.stageId ?? nextStoryStage(save);
    this.chapter = data.chapter ?? chapterOf(focus)?.id ?? 1;
    this.modal = null;
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('twilightHighland');
    const ch = STORY.find((c) => c.id === this.chapter) ?? STORY[0];
    // 章の扉絵を背景に（読み込むまでは今までの背景）
    if (ch.art) storyBackdrop(this, ch.art);
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.5);
    veil.fillRect(-640, -360, 2560, 1440);
    headerBar(this, 'ストーリー', ch.subtitle);
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });
    this.drawTabs(ch);
    this.drawStages(ch);
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    const total = STORY.reduce((a, c) => a + c.stages.length * 3, 0);
    const got = STORY.reduce((a, c) => a + c.stages.reduce((b, s) => b + storyStars(save, s.id), 0), 0);
    const starT = textJP(this, 1250, 676, `集めた★ ${got} / ${total}`, 20, COLORS.yellow).setOrigin(1, 0.5);
    // 紋章のかけら：章のボスを倒すごとに1つ
    const plate = this.add.graphics();
    plate.fillStyle(0x140a1c, 0.82).fillRoundedRect(296, 650, 330, 52, 10).fillRoundedRect(1060, 650, 206, 52, 10);
    plate.lineStyle(2, 0xd8b060, 0.5).strokeRoundedRect(296, 650, 330, 52, 10).strokeRoundedRect(1060, 650, 206, 52, 10);
    this.children.bringToTop(starT);
    // 今の部の章だけ数える（第一部は紋章のかけら、第二部は影の紋章の一片）
    const partChapters = STORY.filter((c) => partOf(c) === partOf(ch));
    const shards = partChapters.filter((c) => c.stages.some((s) => s.boss && storyStars(save, s.id) > 0)).length;
    partChapters.forEach((_, k) => shardIcon(this, 330 + k * 44, 676, 40, k >= shards));
    const shardName = PART_NAME[partOf(ch)]?.shard ?? '紋章のかけら';
    textJP(this, 330 + partChapters.length * 44, 676, `${shardName} ${shards} / ${partChapters.length}`, shardName.length > 6 ? 16 : 18, COLORS.yellow).setOrigin(0, 0.5).setStroke('#1a0e06', 4);
    this.input.keyboard?.on('keydown-ESC', () => (this.modal ? this.closeModal() : this.scene.start('Title')));
    // 戦闘から戻った：勝ったら戦闘の後の会話
    const after = this.after;
    this.after = null;
    if (after?.win) {
      const st = storyStage(after.stageId);
      if (st) playDialogue(this, st.after, () => this.scene.restart({ chapter: this.chapter }));
    } else this.gachaTutorial();
    (window as unknown as { __story?: StoryScene }).__story = this;
  }

  /** はじめての案内の最後：召喚（1-5 をクリアした後、1-6 の前。DECISIONS 260） */
  private gachaTutorial() {
    if (!tutDue(save, 'gacha')) return;
    const first = tutState(save, 'gacha') === 0;
    guideCard(this, {
      title: 'はじめての案内：召喚',
      text: 'ボスの前に、新しい仲間を呼んでみよう。\n「召喚」はダイヤで英雄を呼ぶところ。SR・SSR の英雄はとても強い！',
      gift: first ? tutGiftText('gacha') : undefined,
      ok: '召喚へ',
      skip: () => {
        tutFinish(save, 'gacha');
        persist();
      },
      onOk: () => {
        tutBegin(save, 'gacha', new Rng(Date.now()));
        persist();
        this.scene.start('Gacha', { back: { scene: 'Story', data: { chapter: this.chapter } } });
      },
    });
  }

  private chapterOpen(c: StoryChapter): boolean {
    return storyUnlocked(save, c.stages[0].id);
  }

  /** 章のタブ（今の部の3章）と、部を切りかえるボタン */
  private drawTabs(cur: StoryChapter) {
    const part = partOf(cur);
    const multi = STORY_PARTS.length > 1;
    if (multi) {
      const next = STORY_PARTS[(STORY_PARTS.indexOf(part) + 1) % STORY_PARTS.length];
      const first = STORY.find((c) => partOf(c) === next)!;
      const open = this.chapterOpen(first);
      const pb = new NeonButton(this, 1176, 102, {
        w: 150,
        h: 56,
        label: `${PART_NAME[next]?.title ?? `第${next}部`}へ`,
        sub: open ? undefined : '未解放',
        size: 18,
        accent: 0xd060ff,
        onPress: () => open && this.scene.restart({ chapter: first.id }),
      }).setName(`part-${next}`);
      pb.setEnabled(open);
    }
    STORY.filter((c) => partOf(c) === part).forEach((c, i) => {
      const open = this.chapterOpen(c);
      const b = new NeonButton(this, multi ? 196 + i * 356 : 230 + i * 410, 102, {
        w: multi ? 342 : 390,
        h: 56,
        label: open ? c.title : `${c.title.split(' ')[0]}（未解放）`,
        size: 20,
        accent: open ? COLORS.yellow : COLORS.dim,
        onPress: () => {
          if (!open || c.id === this.chapter) return;
          this.scene.restart({ chapter: c.id });
        },
      }).setName(`chapter-${c.id}`);
      b.setSelected(c.id === this.chapter);
      b.setEnabled(open);
    });
  }

  /** ステージの札：2段×3列。道でつなぐ */
  private drawStages(ch: StoryChapter) {
    const g = this.add.graphics();
    const pos = (i: number) => ({ x: 70 + (i % 3) * 390, y: 160 + Math.floor(i / 3) * 236 });
    // 道（前のステージから）
    g.lineStyle(6, 0xd8b060, 0.35);
    ch.stages.forEach((_, i) => {
      if (i === 0) return;
      const a = pos(i - 1);
      const b = pos(i);
      g.lineBetween(a.x + 175, a.y + 100, b.x + 175, b.y + 100);
    });
    const next = nextStoryStage(save);
    ch.stages.forEach((s, i) => {
      const p = pos(i);
      const open = storyUnlocked(save, s.id);
      const stars = storyStars(save, s.id);
      const cg = this.add.graphics();
      drawCard(cg, p.x, p.y, 350, 200, s.boss ? 'SSR' : stars ? 'SR' : 'plain', { selected: s.id === next && open, dim: !open });
      if (s.boss && open) sparkles(this, this.add.container(0, 0), p.x, p.y, 350, 200, 0xffe8a8, 3);
      textPX(this, p.x + 18, p.y + 14, s.id, 22, open ? COLORS.yellow : COLORS.dim).setStroke('#1a0e06', 4);
      textJP(this, p.x + 18, p.y + 50, s.name, 24, open ? COLORS.text : COLORS.dim);
      if (s.boss) {
        textJP(this, p.x + 332, p.y + 14, 'BOSS', 18, COLORS.red).setOrigin(1, 0).setStroke('#1a0e06', 4);
        shardIcon(this, p.x + 306, p.y + 150, 54, !stars);
      }
      // 敵の顔ぶれ（小さく）
      s.enemies.slice(0, 4).forEach((e, k) => {
        const big = !!TANKS[e.id]?.boss;
        unitImage(this, p.x + 60 + k * 74, p.y + 176, e.id, 1, (big ? 0.9 : 1.6) * PORTRAIT_SCALE).setFlipX(true).setAlpha(open ? 1 : 0.35);
      });
      // ★
      for (let k = 0; k < 3; k++) textJP(this, p.x + 260 + k * 30, p.y + 56, '★', 26, k < stars ? COLORS.yellow : 0x4a4058).setOrigin(0.5, 0).setStroke('#1a0e06', 3);
      if (!open) textJP(this, p.x + 175, p.y + 110, '前のステージをクリアで解放', 18, COLORS.dim).setOrigin(0.5);
      else if (!stars) textJP(this, p.x + 332, p.y + 100, `初回 ダイヤ${s.boss ? STORY_REWARD.firstClearBoss : STORY_REWARD.firstClear}`, 15, 0x7fe8ff).setOrigin(1, 0.5);
      const z = this.add.zone(p.x + 175, p.y + 100, 350, 200).setInteractive({ useHandCursor: open }).setName(`stage-${s.id}`);
      z.on('pointerdown', () => {
        if (!open) return;
        audio.select();
        this.openStage(s);
      });
    });
  }

  private closeModal() {
    this.modal?.root.destroy(true);
    this.modal = null;
  }

  /** ステージの詳しい中身：敵・難しさ・★の条件・報酬。「会話を見る」「出陣」 */
  openStage(s: StoryStage) {
    this.closeModal();
    const m = openModal(this, `${s.id} ${s.name}`, { w: 1000, h: 600, onClose: () => (this.modal = null) });
    this.modal = m;
    const { c, x, y } = m;
    const stars = storyStars(save, s.id);
    c.add(sectionTitle(this, x + 40, y + 76, `敵（難しさ：${DIFF_LABEL[s.difficulty]}）`, 440));
    const eg = this.add.graphics();
    drawCard(eg, x + 40, y + 118, 440, 200, 'plain');
    c.add(eg);
    s.enemies.forEach((e, k) => {
      const d = TANKS[e.id];
      const ex = x + 100 + k * 104;
      c.add(unitImage(this, ex, y + 270, e.id, 1, (d.boss ? 1.4 : 2.6) * PORTRAIT_SCALE).setFlipX(true));
      const label = d.monster ? d.name : `${d.name}`;
      const t = textJP(this, ex, y + 290, label, 14, d.monster ? COLORS.text : COLORS.yellow).setOrigin(0.5, 0);
      if (t.width > 100) t.setScale(100 / t.width);
      c.add(t);
      if (!d.monster) c.add(textJP(this, ex, y + 132, `Lv${e.level ?? 1}`, 14, COLORS.yellow).setOrigin(0.5, 0));
    });
    // ★の条件
    c.add(sectionTitle(this, x + 520, y + 76, '★の条件', 440));
    const conds = ['勝利する', '仲間が誰も倒れずに勝つ', `${s.turnGoal}ターン以内に勝つ`];
    conds.forEach((t, k) => {
      c.add(textJP(this, x + 540, y + 122 + k * 40, '★', 26, k < stars ? COLORS.yellow : 0x4a4058).setStroke('#1a0e06', 3));
      c.add(textJP(this, x + 580, y + 126 + k * 40, t, 20, COLORS.text));
    });
    // 報酬
    c.add(sectionTitle(this, x + 520, y + 250, '報酬', 440));
    const first = s.boss ? STORY_REWARD.firstClearBoss : STORY_REWARD.firstClear;
    const rows: [string, string, boolean][] = [
      ['初めてのクリア', `ダイヤ ${first}`, stars > 0],
      ['初めての★3', `ダイヤ ${STORY_REWARD.threeStars}`, stars >= 3],
      ['毎回', `金貨 約${Math.round(REWARDS.victory * 1.5)}〜・素材`, false],
    ];
    rows.forEach(([k, v, done], i) => {
      const ry = y + 296 + i * 36;
      c.add(currencyIcon(this, x + 552, ry + 12, i < 2 ? 'gems' : 'coins', 22));
      c.add(textJP(this, x + 574, ry, k, 18, done ? COLORS.dim : COLORS.text));
      c.add(textJP(this, x + 960, ry, done ? '受け取り済み' : v, 18, done ? COLORS.dim : i < 2 ? 0x7fe8ff : COLORS.yellow).setOrigin(1, 0));
    });
    if (stars > 0) {
      c.add(
        new NeonButton(this, x + 200, y + 520, {
          w: 260,
          h: 62,
          label: '会話を見る',
          size: 20,
          accent: COLORS.dim,
          onPress: () => {
            this.closeModal();
            playDialogue(this, [...s.before, ...s.after], () => undefined);
          },
        }).setName('story-replay'),
      );
    }
    c.add(
      new NeonButton(this, x + 680, y + 520, {
        w: 360,
        h: 70,
        label: '出陣',
        icon: menuIconKey('gate'),
        sub: stars > 0 ? 'もう一度挑む' : '会話のあと、編成へ',
        size: 28,
        accent: COLORS.red,
        onPress: () => this.go(s),
      }).setName('story-go'),
    );
  }

  /** 戦闘の前の会話 → 編成（出陣先はこのステージ） */
  private go(s: StoryStage) {
    this.closeModal();
    const toSelect = () => {
      const launch: SelectLaunch = {
        title: `ストーリー ${s.id}`,
        sub: s.name,
        back: { scene: 'Story', data: { chapter: this.chapter } },
        config: {
          mode: 'vsAi',
          difficulty: s.difficulty,
          formation: s.boss && TANKS[s.enemies[0].id]?.boss ? 'boss' : '3',
          enemyCount: s.enemies.length,
          stageId: s.stageId,
          enemies: s.enemies.map((e) => ({ tankId: e.id, level: e.level, stars: e.stars })),
          story: { stageId: s.id },
          rivals: undefined,
        },
      };
      this.scene.start('Select', { mode: 'vsAi', launch });
    };
    // 初めて挑むときだけ会話（2回目からは「会話を見る」で）
    if (storyStars(save, s.id) === 0) playDialogue(this, s.before, toSelect);
    else toSelect();
  }
}
