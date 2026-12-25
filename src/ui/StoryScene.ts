/**
 * ストーリーモード：章を選び、ステージ（6つずつ）を順に攻略する。ステージを押すと詳しい中身（敵・★の条件・報酬）→
 * 会話 → 編成 → 戦闘。勝つと戦闘の後の会話が流れて、ここへ戻る。DECISIONS 176。
 */
import Phaser from 'phaser';
import { loadChapterBoss } from '../rendering/chapterBoss';
import { bossAimMode, bossArt, BOSS_ARTS } from '../data/bossArts';
import { menuDock, menuIconKey, uiIconOr } from './menuDock';
import { RATE_COLOR, fitScale, rateSegments, rowWidth, shortPct } from './infoVisual';
import { hasPortrait } from '../data/portraits';
import { portraitInBox, showPortraitFull } from './portrait';
import { storyKeyIcon } from './storyKeyArt';
import { audio } from '../audio/audio';
import { REWARDS } from '../data/gacha';
import { valleyGoal } from '../meta/valleyStory';
import { storyTurnGoal } from '../data/swarm';
import { storyGearRates } from '../meta/drops';
import { PART_NAME, STORY, STORY_PARTS, STORY_REWARD, chapterOf, partOf, storyStage } from '../data/story';
import type { StoryChapter, StoryStage } from '../data/story';
import { TANKS } from '../data/tanks';
import { persist, save } from '../meta/store';
import { tutBegin, tutDue, tutFinish, tutGiftText, tutState } from '../meta/tutorial';
import { guideCard } from './guide';
import { Rng } from '../core/rng';
import { nextStoryStage, storyOpenChapter, storyStars, storyUnlocked } from '../meta/story';
import { settings } from './settings';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { currencyIcon, walletBar } from './currency';
import { playDialogue } from './dialogue';
import { loadStageFrames, shardIcon, storyBackdrop } from './storyArt';
import type { SelectLaunch } from './SelectScene';
import { services } from './services';
import { COLORS, GOLD, NeonButton, diamond, drawCard, drawRibbon, fadeIn, headerBar, openModal, sectionTitle, sparkles, textJP, textPX } from './widgets';
import { stageThumb } from './stageThumb';
import { parchmentKey } from './parchment';
import { FRAME_WINDOW, windowRect } from './frameWindow';
import { getStage } from '../data/stages';
import { STORY_KEYS, storyBattle, type StoryKey } from '../data/storyDesign';
import type { Modal } from './widgets';

const DIFF_LABEL = { easy: 'やさしい', normal: 'ふつう', hard: 'むずかしい' } as const;
/** 地図の紙の上の見出し：濃い墨色の太字 */
function inkTitle(parts: Phaser.GameObjects.GameObject[]) {
  for (const o of parts) if (o instanceof Phaser.GameObjects.Text) o.setFontStyle('bold').setFontSize(22).setStroke('#f3e2b8', 5);
  return parts;
}
const DIFF_INDEX = { easy: 0, normal: 1, hard: 2 } as const;
const DIFF_COLOR = { easy: 0x8ad860, normal: 0xffd870, hard: 0xff6a5a } as const;

/** 5つの角の星（中心 x, y・外の半径 r）。filled は光る金、でなければ暗い空き */
function drawStar(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, filled: boolean, outline = true) {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr));
  }
  if (filled) {
    g.fillStyle(0xffe8a0, 0.25);
    g.fillCircle(x, y, r * 1.2);
  }
  g.fillStyle(color, 1);
  g.fillPoints(pts, true);
  if (!outline) return;
  g.lineStyle(1.5, filled ? 0x6a4410 : 0x241c30, 1);
  g.strokePoints(pts, true);
}

/** ハート（中心 x, y・半径の目安 r）。上に淡い光 */
function drawHeart(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number) {
  g.fillStyle(color, 1);
  g.fillCircle(x - r * 0.5, y - r * 0.25, r * 0.55);
  g.fillCircle(x + r * 0.5, y - r * 0.25, r * 0.55);
  g.fillTriangle(x - r * 1.02, y - r * 0.05, x + r * 1.02, y - r * 0.05, x, y + r * 0.95);
  g.fillStyle(0xffffff, 0.45).fillCircle(x - r * 0.55, y - r * 0.4, r * 0.18);
}

/** 錠前（中心 x, y） */
function drawLock(g: Phaser.GameObjects.Graphics, x: number, y: number) {
  g.lineStyle(6, 0x8a7ca0, 1);
  g.beginPath();
  g.arc(x, y - 8, 13, Math.PI, 0, false);
  g.strokePath();
  g.fillStyle(0x6a5a80, 1).fillRoundedRect(x - 20, y - 8, 40, 32, 5);
  g.lineStyle(2, 0xb8a8d0, 1).strokeRoundedRect(x - 20, y - 8, 40, 32, 5);
  g.fillStyle(0x1a1226, 1).fillCircle(x, y + 4, 5).fillRect(x - 2, y + 4, 4, 10);
}

export class StoryScene extends Phaser.Scene {
  private chapter = 1;
  private modal: Modal | null = null;
  private after: { stageId: string; win: boolean; first?: boolean } | null = null;

  constructor() {
    super('Story');
  }

  init(data: { chapter?: number; after?: { stageId: string; win: boolean; first?: boolean } }) {
    // 戦闘の後の会話は、そのステージをクリアしているときだけ（リセット前の古いデータで流さない。DECISIONS 498）
    this.after = data.after && (!data.after.win || storyStars(save, data.after.stageId) > 0) ? data.after : null;
    const focus = this.after?.stageId ?? nextStoryStage(save);
    // まだ解放されていない章は開かない（リセット後に前の章のまま動けなくなっていた。DECISIONS 498）
    this.chapter = storyOpenChapter(save, data.chapter ?? chapterOf(focus)?.id);
    this.modal = null;
  }

  preload() {
    const stage = this.chapter + '-6';
    if (storyUnlocked(save, stage)) loadChapterBoss(this, stage);
    loadStageFrames(this, true);
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('twilightHighland');
    const ch = STORY.find((c) => c.id === this.chapter) ?? STORY[0];
    // 章の扉絵を背景に（読み込むまでは今までの背景）
    if (ch.art) storyBackdrop(this, ch.art);
    const veil = this.add.graphics();
    veil.fillStyle(0x0e1129, 0.6);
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
    if (after?.win && !(settings.skipRepeat && after.first === false)) {
      const st = storyStage(after.stageId);
      if (st) playDialogue(this, st.after, () => this.scene.restart({ chapter: this.chapter }), st.id);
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
        plate: 'ui_chapter_tab',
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

  /** ステージの札：2段×3列。戦場の絵を敷き、金の点線の道でつなぐ（DECISIONS 295） */
  private drawStages(ch: StoryChapter) {
    const W = 350;
    const H = 200;
    const g = this.add.graphics();
    const pos = (i: number) => ({ x: 70 + (i % 3) * 390, y: 160 + Math.floor(i / 3) * 236 });
    // 道（前のステージから）：金の点線と、札の間の小さな菱形
    ch.stages.forEach((s, i) => {
      if (i === 0) return;
      const a = pos(i - 1);
      const b = pos(i);
      const done = storyStars(save, ch.stages[i - 1].id) > 0;
      const ay = a.y + H / 2;
      // 札の裏へ隠れる点は描かない。折り返しは2段の間の道を通る。
      g.lineStyle(2, done ? GOLD : 0x948aad, done ? 0.9 : 0.52);
      if (a.y === b.y) {
        g.lineBetween(a.x + W, ay, b.x, ay);
        g.fillStyle(done ? GOLD : 0x5a4a6e, 1);
        diamond(g, a.x + W + 20, ay, 7);
        g.fillStyle(done ? 0xfff0c0 : 0x2a2038, 1);
        diamond(g, a.x + W + 20, ay, 3);
      } else {
        const my = (a.y + H + b.y) / 2;
        g.beginPath().moveTo(a.x + W / 2, a.y + H).lineTo(a.x + W / 2, my)
          .lineTo(b.x + W / 2, my).lineTo(b.x + W / 2, b.y).strokePath();
      }
      void s;
    });
    const next = nextStoryStage(save);
    ch.stages.forEach((s, i) => {
      const p = pos(i);
      const open = storyUnlocked(save, s.id);
      const stars = storyStars(save, s.id);
      const isNext = s.id === next && open;
      const tier = s.boss ? 'SSR' : stars ? 'SR' : 'plain';
      const edge = s.boss ? 0xffd84d : stars ? 0xd77bff : 0x7a6496;
      const frameKey = s.boss ? 'ui_stage_frame_boss' : 'ui_stage_frame';
      const framed = this.textures.exists(frameKey);
      // 絵の枠があれば、戦場の絵は枠の窓の中だけ（はみ出さない）
      const I = framed ? windowRect(p.x - 7, p.y - 7, W + 14, H + 14, FRAME_WINDOW[frameKey]) : { x: p.x + 5, y: p.y + 5, w: W - 10, h: H - 10 };
      if (!framed) drawCard(this.add.graphics(), p.x, p.y, W, H, tier, { selected: isNext, dim: !open });
      // 戦場の絵（遠景＋中景）
      stageThumb(this, s.stageId, I.x, I.y, I.w, I.h, { alpha: open ? 1 : 0.66, focusY: 0.7 });
      const ov = this.add.graphics();
      // 上と下を暗く（字と敵を読みやすく）
      ov.fillGradientStyle(0x090e24, 0x090e24, 0x090e24, 0x090e24, 0.88, 0.88, 0, 0).fillRect(I.x, I.y, I.w, 84);
      ov.fillGradientStyle(0x090e24, 0x090e24, 0x090e24, 0x090e24, 0, 0, 0.56, 0.56).fillRect(I.x, I.y + I.h - 67, I.w, 67);
      if (!open) ov.fillStyle(0x101431, 0.46).fillRect(I.x, I.y, I.w, I.h);
      if (s.boss) {
        ov.fillStyle(0x801020, open ? 0.16 : 0.08);
        ov.fillRect(I.x, I.y, I.w, I.h);
      }
      // 縁（飾り絵があれば絵の枠。DECISIONS 296）
      if (framed) {
        this.add.image(p.x + W / 2, p.y + H / 2, frameKey).setDisplaySize(W + 14, H + 14).setTint(open ? 0xffffff : 0x8a7ca0);
      } else {
        ov.lineStyle(isNext ? 4 : 3, isNext ? GOLD : edge, open ? 1 : 0.5);
        ov.strokeRoundedRect(p.x + 1, p.y + 1, W - 2, H - 2, 9);
        ov.lineStyle(1, 0xfff0c0, open ? 0.35 : 0.15);
        ov.strokeRoundedRect(p.x + 6, p.y + 6, W - 12, H - 12, 6);
        ov.fillStyle(isNext ? GOLD : edge, open ? 1 : 0.5);
        for (const [cx, cy] of [[p.x + 6, p.y + 6], [p.x + W - 6, p.y + 6], [p.x + 6, p.y + H - 6], [p.x + W - 6, p.y + H - 6]]) diamond(ov, cx, cy, 5);
      }
      // 次に挑むステージ：脈打つ金の光
      if (isNext && framed) {
        // 枠の形のまま明るく光らせる（四角い光が枠からはみ出さないように）
        const glow = this.add.image(p.x + W / 2, p.y + H / 2, frameKey).setDisplaySize(W + 14, H + 14).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: glow, alpha: { from: 0, to: 0.7 }, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      } else if (isNext) {
        const glow = this.add.graphics();
        glow.lineStyle(8, GOLD, 0.6);
        glow.strokeRoundedRect(p.x - 4, p.y - 4, W + 8, H + 8, 13);
        this.tweens.add({ targets: glow, alpha: { from: 0.25, to: 1 }, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      if (s.boss && open) sparkles(this, this.add.container(0, 0), p.x, p.y, W, H, 0xffe8a8, 3);
      // 番号の紋章（左上）と名前
      if (this.textures.exists('ui_stage_medallion')) {
        this.add.image(p.x + 38, p.y + 36, 'ui_stage_medallion').setDisplaySize(64, 74).setTint(open ? 0xffffff : 0x8a7ca0);
      } else {
        const mg = this.add.graphics();
        mg.fillStyle(0x000000, 0.4).fillCircle(p.x + 36, p.y + 38, 27);
        mg.fillStyle(s.boss ? 0x5a1018 : 0x2a1c3e, 1).fillCircle(p.x + 35, p.y + 35, 26);
        mg.lineStyle(3, open ? GOLD : 0x5a4a6e, 1).strokeCircle(p.x + 35, p.y + 35, 26);
        mg.lineStyle(1, 0xfff0c0, open ? 0.5 : 0.2).strokeCircle(p.x + 35, p.y + 35, 21);
      }
      textPX(this, p.x + 38, p.y + 38, s.id, 16, open ? COLORS.yellow : COLORS.dim).setOrigin(0.5).setStroke('#1a0e06', 4);
      // ボスの枠は上の真ん中に髑髏があるので、名前を少し下げる
      const ny = s.boss && this.textures.exists('ui_stage_frame_boss') ? 47 : 20;
      const nm = textJP(this, p.x + 76, p.y + ny, s.name, 23, open ? COLORS.text : COLORS.dim).setStroke('#1a0e06', 5).setShadow(0, 2, '#000000', 4, false, true);
      if (nm.width > (s.boss ? 170 : 250)) nm.setScale((s.boss ? 170 : 250) / nm.width);
      const sub = textJP(this, p.x + 78, p.y + ny + 29, `${DIFF_LABEL[s.difficulty]}・${getStage(s.stageId).name}`, 16, open ? DIFF_COLOR[s.difficulty] : COLORS.dim).setStroke('#1a0e06', 4);
      if (sub.width > (s.boss ? 170 : 250)) sub.setScale((s.boss ? 170 : 250) / sub.width);
      if (s.boss) {
        const rb = this.add.graphics();
        drawRibbon(rb, p.x + W - 66, p.y + 34, 72, 28, 0xff4a5a);
        rb.setAlpha(open ? 1 : 0.5);
        textPX(this, p.x + W - 66, p.y + 34, 'BOSS', 15, 0xffd0d0).setOrigin(0.5).setStroke('#3a0610', 4).setAlpha(open ? 1 : 0.5);
        if (open) shardIcon(this, p.x + W - 46, p.y + 92, 50, !stars);
      }
      if (!open) {
        // 鍵と解放条件を下の帯に集め、名前と戦場の絵を見せる。
        const lock = this.add.graphics();
        lock.fillStyle(0x0c1024, 0.86).fillRoundedRect(p.x + 57, p.y + 116, 236, 40, 8);
        lock.lineStyle(1, 0xada2cd, 0.54).strokeRoundedRect(p.x + 57, p.y + 116, 236, 40, 8);
        if (this.textures.exists('ui_padlock')) this.add.image(p.x + 82, p.y + 136, 'ui_padlock').setDisplaySize(27, 35);
        else drawLock(lock, p.x + 82, p.y + 136);
        const prior = ch.stages[i - 1];
        textJP(this, p.x + 191, p.y + 136, prior ? prior.id + ' クリアで解放' : '前の章で解放', 18, COLORS.text).setOrigin(0.5);
      } else {
        // 敵の顔ぶれ：解放後だけ絵を読み込む。
        const sg = this.add.graphics();
        s.enemies.slice(0, 4).forEach((e, k) => {
          const big = !!TANKS[e.id]?.boss;
          const ex = p.x + 50 + k * 70;
          const fy = Math.min(p.y + 178, I.y + I.h - 6);
          sg.fillStyle(0x000000, 0.45).fillEllipse(ex, fy, big ? 70 : 44, 9);
          const icon = unitImage(this, ex, fy, e.id, 1, (big ? 1.2 : 2.2) * PORTRAIT_SCALE, s.id).setFlipX(true);
          if (bossArt(s.id, e.id)) icon.setScale(64 / icon.height);
        });
        if (s.enemies.length > 4) textPX(this, p.x + 52 + 4 * 66 - 20, p.y + 170, `+${s.enemies.length - 4}`, 14, COLORS.text).setStroke('#1a0e06', 4);
        // ★の台（右下）
        const pg = this.add.graphics();
        pg.fillStyle(0x0c0614, 0.8).fillRoundedRect(p.x + W - 118, p.y + H - 46, 106, 34, 17);
        pg.lineStyle(1.5, stars ? GOLD : 0x5a4a6e, 0.9).strokeRoundedRect(p.x + W - 118, p.y + H - 46, 106, 34, 17);
        for (let k = 0; k < 3; k++) drawStar(pg, p.x + W - 89 + k * 30, p.y + H - 29, 11, k < stars ? COLORS.yellow : 0x3e3450, k < stars);
        if (stars) {
          // クリアの印（右上の名前の下）
          const st = this.add.container(p.x + W - (s.boss ? 110 : 62), p.y + (s.boss ? 96 : 98)).setAngle(-8);
          const col = stars >= 3 ? COLORS.yellow : COLORS.green;
          if (this.textures.exists('ui_stamp_clear')) {
            st.add(this.add.image(0, 0, 'ui_stamp_clear').setDisplaySize(112, 35).setTint(stars >= 3 ? 0xffe060 : 0xffffff));
          } else {
            const sgc = this.add.graphics();
            sgc.lineStyle(2.5, col, 0.95).strokeRoundedRect(-40, -14, 80, 28, 6);
            sgc.lineStyle(1, col, 0.6).strokeRoundedRect(-36, -10, 72, 20, 4);
            st.add(sgc);
          }
          st.add(textPX(this, 0, 0, stars >= 3 ? 'PERFECT' : 'CLEAR', stars >= 3 ? 13 : 15, col).setOrigin(0.5).setStroke('#0a0610', 4));
        } else {
          // 初回の報酬
          const n = s.boss ? STORY_REWARD.firstClearBoss : STORY_REWARD.firstClear;
          const rg = this.add.graphics();
          rg.fillStyle(0x0c0614, 0.78).fillRoundedRect(p.x + W - 150, p.y + H - 86, 138, 30, 15);
          rg.lineStyle(1.5, 0x7fe8ff, 0.7).strokeRoundedRect(p.x + W - 150, p.y + H - 86, 138, 30, 15);
          textJP(this, p.x + W - 140, p.y + H - 71, '初回', 16, 0x7fe8ff).setOrigin(0, 0.5);
          currencyIcon(this, p.x + W - 88, p.y + H - 71, 'gems', 20);
          textPX(this, p.x + W - 74, p.y + H - 71, `${n}`, 15, 0xd8f8ff).setOrigin(0, 0.5).setStroke('#0a0610', 3);
        }
      }
      if (isNext) {
        // 「次へ」の札（上で弾む）
        const art = this.textures.exists('ui_next_marker');
        const tag = this.add.container(p.x + W - 54, p.y + 9);
        if (art) {
          tag.add([this.add.image(0, 0, 'ui_next_marker').setDisplaySize(100, 54), textJP(this, 0, -6, '次へ', 17, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 4)]);
        } else {
          const tg = this.add.graphics();
          tg.fillStyle(0x5a3a10, 1).fillRoundedRect(-42, -15, 84, 26, 8);
          tg.lineStyle(2, GOLD, 1).strokeRoundedRect(-42, -15, 84, 26, 8);
          tg.fillStyle(GOLD, 1).fillTriangle(-8, 11, 8, 11, 0, 20);
          tag.add([tg, textJP(this, 0, -2, '次へ', 15, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 3)]);
        }
        this.tweens.add({ targets: tag, y: tag.y - 6, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      const z = this.add.zone(p.x + W / 2, p.y + H / 2, W, H).setInteractive({ useHandCursor: open }).setName(`stage-${s.id}`);
      z.on('pointerdown', () => {
        if (!open) return;
        audio.select();
        this.openStage(s);
      });
      if (open) {
        z.on('pointerover', () => this.tweens.add({ targets: ov, alpha: 0.75, duration: 120 }));
        z.on('pointerout', () => this.tweens.add({ targets: ov, alpha: 1, duration: 120 }));
      }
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
    // 下地：古びた地図の紙（DECISIONS 297）。題名の札・閉じるボタンより下に敷く
    // 四角い窓の枠は描かず、ちぎれた紙だけを見せる（紙の縁の外は後ろの暗い幕が透ける）
    (c.list[0] as Phaser.GameObjects.Graphics).setVisible(false);
    const paper = this.add.image(x + m.w / 2, y + m.h / 2, parchmentKey(this, m.w + 20, m.h + 16)).setDisplaySize(m.w + 20, m.h + 16);
    c.addAt(paper, 1);
    const INK = 0x4a2a10;
    const stars = storyStars(save, s.id);
    // 敵：戦場の絵の上に立たせる
    c.add(inkTitle(sectionTitle(this, x + 40, y + 76, '敵', 440, INK)));
    const dc = DIFF_COLOR[s.difficulty];
    const badgeKey = `ui_difficulty_${DIFF_INDEX[s.difficulty]}`;
    if (this.textures.exists(badgeKey)) {
      c.add([this.add.image(x + 412, y + 84, badgeKey).setDisplaySize(140, 90), textJP(this, x + 412, y + 88, DIFF_LABEL[s.difficulty], 17, 0xffffff).setOrigin(0.5).setStroke('#0a0610', 5)]);
    } else {
      const badge = this.add.graphics();
      badge.fillStyle(dc, 0.22).fillRoundedRect(x + 356, y + 70, 128, 38, 19);
      badge.fillStyle(0x1a1020, 0.85).fillRoundedRect(x + 360, y + 74, 120, 30, 15);
      c.add([badge, textJP(this, x + 420, y + 89, DIFF_LABEL[s.difficulty], 16, dc).setOrigin(0.5).setStroke('#0a0610', 3)]);
    }
    const PX = x + 40;
    const PY = y + 118;
    const PW = 440;
    const PH = 236;
    const framed = this.textures.exists('ui_scene_window');
    const FR = { x: PX - 10, y: PY - 10, w: PW + 20, h: PH + 20 };
    const I = framed ? windowRect(FR.x, FR.y, FR.w, FR.h, FRAME_WINDOW.ui_scene_window) : { x: PX + 5, y: PY + 5, w: PW - 10, h: PH - 10 };
    if (!framed) {
      const eg = this.add.graphics();
      drawCard(eg, PX, PY, PW, PH, s.boss ? 'SSR' : 'plain');
      c.add(eg);
    }
    c.add(stageThumb(this, s.stageId, I.x, I.y, I.w, I.h, { focusY: 0.8 }));
    const ov = this.add.graphics();
    for (let k = 0; k < 6; k++) {
      ov.fillStyle(0x0c0614, 0.05 * (6 - k));
      ov.fillRect(I.x, I.y + I.h - (k + 1) * 8, I.w, 8);
    }
    c.add(ov);
    if (framed) c.add(this.add.image(PX + PW / 2, PY + PH / 2, 'ui_scene_window').setDisplaySize(PW + 20, PH + 20));
    else {
      // 枠線の代わりに上の縁を淡く光らせる
      ov.fillStyle(s.boss ? 0xffd84d : 0x7a6496, 0.18).fillRect(I.x, I.y, I.w, 10);
    }
    const gap = Math.min(104, (PW - (s.boss ? 110 : 60)) / Math.max(1, s.enemies.length - 1));
    const x0 = PX + PW / 2 - (gap * (s.enemies.length - 1)) / 2;
    // 額縁の絵には石の台があるので、敵はその上に立つ
    const foot = framed ? FR.y + FR.h * 0.775 : PY + PH - 44;
    const nameY = framed ? FR.y + FR.h * 0.815 : foot + 20;
    s.enemies.forEach((e, k) => {
      const d = TANKS[e.id];
      const ex = x0 + k * gap;
      const sh = this.add.graphics();
      sh.fillStyle(0x000000, 0.5).fillEllipse(ex, foot, d.boss ? 110 : 64, 12);
      c.add(sh);
      const icon = unitImage(this, ex, foot, e.id, 1, (d.boss ? 1.8 : 3.4) * PORTRAIT_SCALE, s.id).setFlipX(true);
      if (bossArt(s.id, e.id)) icon.setScale(Math.min(gap + 8, foot - I.y - 34) / icon.height);
      else if (d.boss && icon.displayHeight > 92) icon.setScale(92 / icon.height);
      c.add(icon);
      // 名前の札
      const t = textJP(this, ex, nameY, bossArt(s.id, e.id)?.title ?? d.name, 16, d.monster ? COLORS.text : COLORS.yellow).setOrigin(0.5).setStroke('#0a0610', 3);
      if (t.width > gap - 14) t.setScale((gap - 14) / t.width);
      const pill = this.add.graphics();
      const pw = Math.min(gap - 6, t.displayWidth + 20);
      // 枠線は引かず、ボス＝赤・魔物＝紫・冒険者＝金の色を下地に混ぜる
      pill.fillStyle(0x0c0614, 0.82).fillRoundedRect(ex - pw / 2, nameY - 12, pw, 24, 12);
      pill.fillStyle(d.boss ? 0xff6a7a : d.monster ? 0x7a6496 : GOLD, 0.3).fillRoundedRect(ex - pw / 2, nameY - 12, pw, 24, 12);
      c.add([pill, t]);
      if (!d.monster) {
        const lv = this.add.graphics();
        lv.fillStyle(0x5a3e12, 0.95).fillRoundedRect(ex - 28, I.y + 7, 56, 24, 8);
        const lvT = textPX(this, ex, I.y + 19, `Lv${e.level ?? 1}`, 15, COLORS.yellow).setOrigin(0.5);
        if (lvT.width > 52) lvT.setScale(52 / lvT.width);
        c.add([lv, lvT]);
      }
      if (d.boss) c.add(textPX(this, ex, I.y + 20, 'BOSS', 16, 0xff6a7a).setOrigin(0.5).setStroke('#3a0610', 4));
    });
    // 戦場の名前と敵の数：文字の代わりに地図・剣のアイコンと数（DECISIONS 681）
    const IB = PY + PH + 12;
    const mid = IB + 20;
    c.add(this.add.graphics().fillStyle(0x3a2412, 0.85).fillRoundedRect(PX, IB, PW, 40, 10));
    c.add(uiIconOr(this, 'map', PX + 24, mid, 30));
    const foes = textPX(this, PX + PW - 14, mid, `×${s.enemies.length}`, 18, 0xffc0b0).setOrigin(1, 0.5).setStroke('#0a0610', 4).setName('story-foes');
    const foeIcon = uiIconOr(this, 'swords', foes.x - foes.width - 18, mid, 28);
    if (foeIcon instanceof Phaser.GameObjects.Image) foeIcon.setTint(0xff9a86);
    c.add([foes, foeIcon]);
    const fieldName = textJP(this, PX + 46, mid, getStage(s.stageId).name, 18, COLORS.text).setOrigin(0, 0.5);
    const nameMax = foeIcon.x - 22 - (PX + 46);
    if (fieldName.width > nameMax) fieldName.setScale(nameMax / fieldName.width);
    c.add(fieldName);
    const goal = storyTurnGoal(s.id, s.turnGoal, s.enemies);
    // 攻略のかぎ（DECISIONS 426）：かぎのアイコンの札・向いている仲間の顔・（初回は）ボスの大技・ひとこと1行
    const art = BOSS_ARTS[s.id];
    const dz = s.design;
    if (dz && (dz.keys.length || dz.hint)) {
      const KY = IB + 46;
      const box = this.add.graphics();
      c.add(box);
      const ROW = 36;
      // かぎの札と仲間の顔を1列に並べ、入りきらなければ顔は次の列へ
      const chips: { key?: StoryKey; icon: string; label: string }[] = dz.keys.length ? dz.keys.map((k) => ({ key: k, icon: '', label: STORY_KEYS[k].name })) : [{ icon: 'flag', label: '基本の練習' }];
      const keyRow = this.add.container(PX + 10, KY + 6 + ROW / 2);
      let kx = 0;
      const chipG = this.add.graphics();
      keyRow.add(chipG);
      for (const ch of chips) {
        const lt = textJP(this, 0, 0, ch.label, 16, dz.must ? 0xffc89a : COLORS.yellow).setOrigin(0, 0.5);
        const w = 34 + lt.width + 12;
        chipG.fillStyle(dz.must ? 0x5a2410 : 0x4a3012, 0.95).fillRoundedRect(kx, -16, w, 32, 16);
        // 編成画面と同じかぎの絵（storyKeyArt）を使う
        keyRow.add([ch.key ? storyKeyIcon(this, kx + 18, 0, ch.key, 26) : uiIconOr(this, ch.icon, kx + 18, 0, 26), lt.setPosition(kx + 34, 0)]);
        kx += w + 6;
      }
      if (dz.must) {
        // 「必須」：赤い札（枠線は引かない）
        const mt = textJP(this, 0, 0, '必須', 16, 0xffffff).setOrigin(0.5);
        chipG.fillStyle(0xc83a2a, 1).fillRoundedRect(kx, -14, mt.width + 16, 28, 14);
        keyRow.add(mt.setPosition(kx + (mt.width + 16) / 2, 0));
        kx += mt.width + 16 + 6;
      }
      const keyW = Math.max(0, kx - 6);
      const fits = [...new Set(dz.keys.flatMap((k) => STORY_KEYS[k].heroes))].filter((id) => save.units.some((u) => u.tank === id)).slice(0, 4);
      const FACE = 36;
      const faceW = fits.length ? 30 + rowWidth(fits.map(() => FACE), 6) : 0;
      const inner = PW - 20;
      const oneRow = !fits.length || keyW + 14 + faceW <= inner;
      keyRow.setScale(fitScale(keyW, inner));
      c.add(keyRow);
      let ry = KY + 6 + ROW + 6;
      if (fits.length) {
        const fy = oneRow ? KY + 6 + ROW / 2 : ry + ROW / 2;
        const fx = oneRow ? PX + PW - 10 - faceW : PX + 10;
        // 「仲間」の印（人のアイコン）＋顔。押すと一枚絵を大きく
        c.add(uiIconOr(this, 'party', fx + 13, fy, 26));
        fits.forEach((id, i) => {
          const hx = fx + 30 + i * (FACE + 6);
          const fg = this.add.graphics();
          fg.fillStyle(0x0c0614, 0.85).fillRoundedRect(hx, fy - FACE / 2, FACE, FACE, 8);
          fg.fillStyle(TANKS[id].rarity === 'SSR' ? 0xffd84d : TANKS[id].rarity === 'SR' ? 0xd77bff : 0x6ab0ff, 0.28).fillRoundedRect(hx, fy - FACE / 2, FACE, FACE, 8);
          c.add(fg);
          if (hasPortrait(id)) portraitInBox(this, c, id, hx + 2, fy - FACE / 2 + 2, FACE - 4, FACE - 4, { focusY: 0, zoom: 2.2, onTap: () => showPortraitFull(this, id) }).setName(`story-fit-${id}`);
          else {
            const u = unitImage(this, hx + FACE / 2, fy + FACE / 2 - 2, id, 0, 1);
            u.setScale((FACE - 6) / Math.max(1, u.height));
            c.add(u);
          }
        });
        if (!oneRow) ry += ROW + 6;
      }
      // 初めての時だけ：ボスの大技（名前・狙い方の札・「一撃で½」）
      if (stars === 0 && art) {
        const bg = this.add.graphics();
        bg.fillStyle(0x4a1010, 0.92).fillRoundedRect(PX + 10, ry, PW - 20, 30, 15);
        bg.fillStyle(0xff5a4a, 1).fillCircle(PX + 26, ry + 15, 11);
        c.add(bg);
        c.add(textPX(this, PX + 26, ry + 15, '!', 14, 0xffffff).setOrigin(0.5));
        const an = textJP(this, PX + 44, ry + 15, art.name, 16, 0xffc0b0).setOrigin(0, 0.5);
        const mode = textJP(this, 0, ry + 15, bossAimMode(s.id), 16, 0xffffff).setOrigin(0.5);
        const half = textJP(this, PX + PW - 20, ry + 15, '一撃で½', 16, COLORS.yellow).setOrigin(1, 0.5);
        const hit = uiIconOr(this, 'swords', half.x - half.width - 16, ry + 15, 22);
        const nameMaxW = hit.x - 16 - (mode.width + 16) - 8 - (PX + 44);
        if (an.width > nameMaxW) an.setScale(nameMaxW / an.width);
        const mx = PX + 44 + an.displayWidth + 8;
        bg.fillStyle(0x8a2018, 1).fillRoundedRect(mx, ry + 4, mode.width + 16, 22, 11);
        mode.setX(mx + (mode.width + 16) / 2);
        c.add([an, mode, hit, half]);
        ry += 30 + 6;
      }
      // ひとこと（最大2行。左の列の下に収まらなければ縮める）
      const hint = art?.hint || dz.hint;
      let bottom = ry;
      if (hint) {
        const ht = textJP(this, PX + 14, ry, hint, 16, COLORS.text, { wordWrap: { width: PW - 28 }, maxLines: 2 }).setOrigin(0, 0);
        const room = y + 584 - ry;
        if (ht.height > room) ht.setScale(room / ht.height);
        c.add(ht);
        bottom = ry + ht.displayHeight;
      }
      box.fillStyle(dz.must ? 0x3a160c : 0x2a1a0c, 0.82).fillRoundedRect(PX, KY, PW, Math.min(y + 590, bottom + 6) - KY, 10);
    }
    // ★の条件：一つずつ台に載せる（取った★は金色）。文の代わりにアイコン（DECISIONS 681）
    c.add(inkTitle(sectionTitle(this, x + 520, y + 76, `★の条件（${stars} / 3）`, 440, INK)));
    for (let k = 0; k < 3; k++) {
      const got = k < stars;
      const ry = y + 118 + k * 46;
      const cy = ry + 19;
      const rg = this.add.graphics();
      // 取った★の台は金の光（枠線ではなく、ひと回り大きい淡い面）
      if (got) rg.fillStyle(GOLD, 0.22).fillRoundedRect(x + 516, ry - 3, 448, 44, 13);
      rg.fillStyle(got ? 0x5a3e12 : 0x2e1c0e, got ? 0.92 : 0.8).fillRoundedRect(x + 520, ry, 440, 38, 10);
      drawStar(rg, x + 546, cy, 13, got ? COLORS.yellow : 0x3e3450, got, false);
      c.add(rg);
      const tc = got ? COLORS.yellow : COLORS.text;
      if (k === 0) {
        // 勝つ：トロフィー
        c.add(this.textures.exists(menuIconKey('trophy')) ? this.add.image(x + 586, cy, menuIconKey('trophy')).setDisplaySize(30, 30) : uiIconOr(this, 'flag', x + 586, cy, 30));
        c.add(textJP(this, x + 610, cy, '勝つ', 20, tc).setOrigin(0, 0.5));
      } else if (k === 1) {
        // だれも倒れない：ハート3つ（3人とも元気）
        for (let h = 0; h < 3; h++) drawHeart(rg, x + 580 + h * 22, cy, 9, 0xff5a6a);
        c.add(textJP(this, x + 650, cy, 'だれも倒れない', 20, tc).setOrigin(0, 0.5));
      } else {
        // 目標のターン：砂時計＋大きな数
        c.add(uiIconOr(this, 'hourglass', x + 586, cy, 30));
        const n = textPX(this, x + 608, cy, `${goal}`, 20, got ? COLORS.yellow : 0xffe8b0).setOrigin(0, 0.5).setStroke('#0a0610', 4).setName('story-goal');
        c.add([n, textJP(this, n.x + n.width + 6, cy, 'ターン以内　／　見下ろし '+valleyGoal(s.turnGoal)+'秒以内', 16, tc).setOrigin(0, 0.5)]);
      }
      if (got) {
        // 達成：緑の丸にチェック
        const ck = this.add.graphics();
        ck.fillStyle(COLORS.green, 0.25).fillCircle(x + 936, cy, 15);
        ck.fillStyle(COLORS.green, 1).fillCircle(x + 936, cy, 11);
        ck.lineStyle(3.5, 0x0a2a10, 1).beginPath();
        ck.moveTo(x + 930, cy).lineTo(x + 935, cy + 5).lineTo(x + 943, cy - 5).strokePath();
        c.add(ck);
      }
    }
    // 報酬：大きなアイコンの札を3枚
    c.add(inkTitle(sectionTitle(this, x + 520, y + 262, '報酬', 440, INK)));
    const first = s.boss ? STORY_REWARD.firstClearBoss : STORY_REWARD.firstClear;
    const tiles: { label: string; icon: 'gems' | 'coins'; value: string; done: boolean }[] = [
      { label: '初めてのクリア', icon: 'gems', value: `${first}`, done: stars > 0 },
      { label: '初めての★3', icon: 'gems', value: `${STORY_REWARD.threeStars}`, done: stars >= 3 },
      { label: '毎回（素材も）', icon: 'coins', value: `約${Math.round(REWARDS.victory * 1.5)}〜`, done: false },
    ];
    tiles.forEach((r, k) => {
      const tx = x + 520 + k * 150;
      const ty = y + 304;
      const tg = this.add.graphics();
      if (this.textures.exists('ui_reward_tile')) c.add(this.add.image(tx + 70, ty + 66, 'ui_reward_tile').setDisplaySize(140, 140).setAlpha(r.done ? 0.5 : 1));
      else drawCard(tg, tx, ty, 140, 132, r.done ? 'plain' : r.icon === 'gems' ? 'R' : 'SSR', { dim: r.done });
      tg.fillStyle(r.icon === 'gems' ? 0x7fe8ff : 0xffd870, r.done ? 0.04 : 0.12).fillCircle(tx + 70, ty + 46, 30);
      c.add(tg);
      const ic = currencyIcon(this, tx + 70, ty + 46, r.icon, 44);
      if (r.done) ic.setAlpha(0.4);
      c.add(ic);
      c.add(textPX(this, tx + 70, ty + 84, r.value, 20, r.done ? COLORS.dim : r.icon === 'gems' ? 0xd8f8ff : COLORS.yellow).setOrigin(0.5).setStroke('#0a0610', 4));
      const lt = textJP(this, tx + 70, ty + 108, r.label, 16, r.done ? COLORS.dim : COLORS.text).setOrigin(0.5);
      if (lt.width > 118) lt.setScale(118 / lt.width);
      c.add(lt);
      if (r.done) {
        const st = this.add.container(tx + 70, ty + 56).setAngle(-14);
        const sg = this.add.graphics();
        sg.fillStyle(0x0a0610, 0.6).fillRoundedRect(-52, -17, 104, 34, 6);
        if (this.textures.exists('ui_stamp_clear')) st.add([sg, this.add.image(0, 0, 'ui_stamp_clear').setDisplaySize(124, 39)]);
        else st.add(sg.fillStyle(COLORS.green, 0.18).fillRoundedRect(-52, -17, 104, 34, 6));
        st.add(textJP(this, 0, 0, '受取済', 18, COLORS.green).setOrigin(0.5).setStroke('#0a0610', 4));
        c.add(st);
      }
    });
    // 通常の装備の落ちる割合：色の帯（R 青・SR 紫・SSR 金）と短い数
    const rates = storyGearRates(s.id);
    if (rates) {
      const RY = y + 461;
      const rb = this.add.graphics();
      rb.fillStyle(0x40260e, 0.9).fillRoundedRect(x + 520, y + 445, 440, 32, 9);
      c.add(rb);
      c.add(uiIconOr(this, 'armor', x + 538, RY, 24));
      const BX = x + 556;
      const BW = 170;
      rb.fillStyle(0x140c1c, 1).fillRoundedRect(BX - 2, RY - 9, BW + 4, 18, 9);
      const segs = rateSegments(rates, BW);
      for (const sg of segs) {
        rb.fillStyle(RATE_COLOR[sg.rarity], 1).fillRect(BX + sg.x, RY - 7, sg.w, 14);
        rb.fillStyle(0xffffff, 0.22).fillRect(BX + sg.x, RY - 7, sg.w, 5);
      }
      const lab = this.add.container(BX + BW + 12, RY).setName('story-gear-rates');
      let lx = 0;
      for (const sg of segs) {
        const t = textJP(this, lx, 0, `${sg.rarity} ${shortPct(sg.p)}`, 16, RATE_COLOR[sg.rarity]).setOrigin(0, 0.5).setStroke('#0a0610', 3);
        lab.add(t);
        lx += t.width + 10;
      }
      lab.setScale(fitScale(lx - 10, x + 952 - lab.x));
      c.add(lab);
    }
    // 2回目からは出陣の右に「会話を見る」（左の列をかぎの札に使う）
    if (stars > 0) {
      c.add(
        new NeonButton(this, x + 885, y + 520, {
          w: 150,
          h: 62,
          label: '会話を見る',
          size: 18,
          accent: COLORS.dim,
          onPress: () => {
            this.closeModal();
            playDialogue(this, [...s.before, ...s.after], () => undefined, s.id);
          },
        }).setName('story-replay'),
      );
    }
    c.add(
      new NeonButton(this, stars > 0 ? x + 650 : x + 680, y + 520, {
        w: stars > 0 ? 300 : 360,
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
          // ステージの作り（DECISIONS 426）：敵の並び・足す地形・風（ボス戦は巣で戦う）
          ...storyLaunch(s),
          story: { stageId: s.id },
          rivals: undefined,
        },
      };
      this.scene.start('Select', { mode: 'vsAi', launch });
    };
    // 初めて挑むときだけ会話（2回目からは「会話を見る」で）
    if (storyStars(save, s.id) === 0) playDialogue(this, s.before, toSelect, s.id);
    else toSelect();
  }
}

/** ストーリーのステージの敵・地形・風（DECISIONS 426） */
function storyLaunch(s: StoryStage) {
  const bossStage = !!(s.boss && TANKS[s.enemies[0].id]?.boss);
  const sb = storyBattle(s.id, bossStage ? 'lair' : s.stageId, s.enemies);
  if (!sb) return { enemies: s.enemies.map((e) => ({ tankId: e.id, level: e.level, stars: e.stars })) };
  return { enemies: sb.foes, field: sb.field, ...(sb.wind !== undefined ? { wind: sb.wind } : {}) };
}
