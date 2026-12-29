import { portraitBackdrop, portraitPage, grid, band } from './portraitLayout';
import Phaser from 'phaser';
import { heroTypeOf } from '../data/heroTypes';
import { growthBurst } from './growthFx';
import { powerSaveOn } from './settings';
import { partyTabs } from './partyTabs';
import { heroTypeIcon } from './heroType';
import { TRAINING } from '../data/training';
import { TANKS } from '../data/tanks';
import { unitById } from '../meta/collection';
import type { HeroUnit } from '../meta/collection';
import { insightText } from '../meta/gear';
import type { GearOpt } from '../meta/gear';
import { maxLevel, unitLevel, xpForLevel } from '../meta/progression';
import { save, persist } from '../meta/store';
import { campaigns, liveOps } from '../net/ops';
import { decideInsight, setTraining, traineeOf, trainingNotice, trainingSlots, trainingTimeLeft } from '../meta/training';
import { syncTraining } from '../platform/trainingClock';
import { insightEye } from '../rendering/insightEye';
import { requestSheets } from '../rendering/sheetLoader';
import { menuHero, PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { pauseCoveredBackdrop } from './menuBg';
import { powerSaveMaxOn } from './settings';
import { COLORS, NeonButton, drawBar, drawFrame, fadeIn, openModal, textJP } from './widgets';
import type { Modal } from './widgets';

const BLUE = 0x86edff;
const PAGE = 12;
const duration = (ms: number) => {
  const m = Math.ceil(ms / 60000);
  return (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60 ? m % 60 + '分' : '');
};

/** ホームまたは編成から開く放置訓練。画面を離れても訓練・閃きの保留は続く。 */
export class TrainingScene extends Phaser.Scene {
  private board!: Phaser.GameObjects.Container;
  private modal?: Modal;
  private last = '';

  constructor() { super('Training'); }

  preload() {
    for (const key of ['training_yard', 'insight']) {
      if (!this.textures.exists(key)) this.load.image(key, 'ui/' + key + '.webp');
    }
    requestSheets(this, (save.training?.slots ?? []).flatMap(uid => {
      const u = uid && unitById(save, uid);
      return u ? [u.tank] : [];
    }), undefined, true);
  }

  create(data: { back?: object }) {
    this.modal = undefined;
    fadeIn(this);
    if (this.textures.exists('training_yard')) {
      const bg = this.add.image(640, 360, 'training_yard').setDepth(-1);
      bg.setScale(Math.max(this.scale.width / bg.width, this.scale.height / bg.height));
      pauseCoveredBackdrop(this);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.textures.remove('training_yard'));
    }
    portraitBackdrop(this, 'ui/training_yard.webp');
    partyTabs(this, 'Training', () => this.scene.start('Select', data?.back ?? { edit: true }));
    textJP(this, 1242, 28, '訓練中も出撃できます', 20, COLORS.yellow).setOrigin(1, 0.5);
    const footer = this.add.graphics();
    footer.fillStyle(0x101023, 0.92).fillRect(-640, 630, 2560, 480);
    footer.lineStyle(2, 0xffd98a).lineBetween(-640, 630, 1920, 630);
    this.add.image(272, 674, 'insight').setDisplaySize(78, 52);
    textJP(this, 328, 655, '最大レベルで訓練を続けると、まれに「閃き」が発動！', 22, COLORS.yellow).setOrigin(0, 0.5);
    textJP(this, 328, 689, '装備の追加効果を1つ習得。次からは残す効果を選べます。', 19, COLORS.text).setOrigin(0, 0.5);
    new NeonButton(this, 116, 675, {
      w: 184, h: 62, label: '戻る', size: 24, accent: COLORS.magenta,
      onPress: () => this.scene.start('Title'),
    }).setName('training-back');
    new NeonButton(this, 1146, 675, {
      w: 210, h: 62, label: '閃きとは？', size: 23, accent: BLUE, onPress: () => this.explain(),
    }).setName('training-help');
    this.board = this.add.container(0, 0);
    syncTraining();
    this.drawBoard();
    const fresh = save.training?.heroes.find(h => h.pending || h.fresh);
    if (fresh) this.compare(fresh.uid);
    this.time.addEvent({ delay: 2000, loop: true, callback: () => {
      if (this.modal) return;
      syncTraining();
      if (this.last !== this.signature()) this.drawBoard();
    }});
  }

  private signature() {
    return JSON.stringify([Math.floor(Date.now() / 60000), trainingNotice(save), save.training?.slots.map(id => { const u = id && unitById(save, id); return u && unitLevel(u); })]);
  }

  private label(c: Phaser.GameObjects.Container, x: number, y: number, s: string, size: number, color = COLORS.text, width = 350) {
    const t = textJP(this, x, y, s, size, color).setOrigin(0.5);
    if (t.width > width) t.setScale(width / t.width);
    c.add(t);
    return t;
  }

  private drawBoard() {
    const c = this.board;
    c.removeAll(true);
    this.last = this.signature();
    const notice = save.training?.heroes.find(h => h.pending || h.fresh);
    if (notice) {
      c.add(new NeonButton(this, 640, 109, {
        w: 448, h: 68, label: '新しい閃きを確認　×' + trainingNotice(save), size: 23, accent: BLUE,
        fill: 0x104860, onPress: () => this.compare(notice.uid),
      }).setName('training-notice'));
    }
    TRAINING.unlock.forEach((stage, i) => {
      const x = 224 + 416 * i;
      const locked = i >= trainingSlots(save);
      const uid = save.training?.slots[i];
      const u = uid ? unitById(save, uid) : undefined;
      const h = traineeOf(save, u?.uid);
      const g = this.add.graphics();
      c.add(g);
      const tint = locked ? 0xcac4ba : h?.insight ? 0x59efff : 0xffde87;
      g.fillStyle(0x281624, 0.35).fillEllipse(x, 367, 260, 48);
      g.fillStyle(0x271936, 0.68).fillEllipse(x, 360, 252, 48);
      g.lineStyle(3, tint).strokeEllipse(x, 360, 252, 48);
      g.lineStyle(1, tint, 0.92).strokeEllipse(x, 360, 228, 37);
      if (!u || !h) {
        if (locked) {
          g.fillStyle(0x151628, 0.78).fillCircle(x, 296, 46);
          g.lineStyle(7, tint).strokeRoundedRect(x - 16, 269, 32, 38, 14);
          g.fillStyle(tint).fillRoundedRect(x - 25, 288, 50, 34, 6);
          g.fillStyle(0x312542).fillCircle(x, 302, 5).fillRect(x - 2, 302, 4, 11);
        } else {
          c.add(new NeonButton(this, x, 300, {
            w: 114, h: 110, simple:true, label:'＋', size:66, fill:0x193d36, accent:COLORS.green, onPress:()=>this.choose(i),
          }).setName('training-add-' + i));
        }
        g.fillStyle(0x10172b,.82).fillRoundedRect(x-166,400,332,58,18);
        this.label(c, x, 429, locked ? 'ストーリー ' + stage + ' クリアで解放' : '英雄を選ぶ', 22);
        return;
      }
      drawFrame(g,x-190,393,380,218,.85,0x171c38);
      let pulse: (() => void) | undefined;
      const actor = menuHero(this, x, 362, u.tank, 6.2, powerSaveMaxOn() ? false : () => pulse?.());
      c.add(actor);
      if (!powerSaveMaxOn()) {
        const role = heroTypeOf(u.tank);
        const fx = this.add.graphics().setPosition(x + 55, 287).setAlpha(0);
        if (role === 'guard') {
          fx.lineStyle(5,BLUE).fillStyle(0x42bffa,.35).beginPath().moveTo(-33,-36).lineTo(33,-36).lineTo(27,8).lineTo(0,36).lineTo(-27,8).closePath().fillPath().strokePath();
        } else if (role === 'attack') {
          fx.lineStyle(7,0xffefb0).beginPath().arc(-18,0,64,-1.4,.8).strokePath();
          fx.lineStyle(2,0xfff9df).beginPath().arc(-18,0,76,-1,.5).strokePath();
        } else {
          fx.lineStyle(3,role==='support'?0x76ffb9:0xe3a4ff).strokeCircle(0,0,34).strokeCircle(0,0,27);
          fx.lineBetween(0,-24,0,24).lineBetween(-24,0,24,0);
        }
        c.add(fx);
        let alternate = false;
        pulse = () => {
          alternate = !alternate;
          if (powerSaveOn() && !alternate) return;
          if (!this.modal && fx.active) this.tweens.add({targets:fx,alpha:{from:1,to:0},scale:{from:.55,to:1.3},duration:440});
        };
      }
      heroTypeIcon(this, u.tank, x - 96, 206, 48, c);
      insightEye(actor, u.tank, h.insight?.q);
      const lv = unitLevel(u), cap = maxLevel(u), full = lv >= cap;
      const next = xpForLevel(lv + 1), cur = xpForLevel(lv);
      this.label(c, x, 425, TANKS[u.tank].name + '　Lv' + lv + ' / ' + cap, 25, COLORS.yellow).setName('training-level-' + i);
      drawBar(g, x - 128, 372, 256, 13, full ? 1 : (u.xp - cur) / (next - cur), full ? BLUE : COLORS.green);
      this.label(c, x, 485, h.pending ? '新しい閃きがあります' : full ? '最大レベル　閃きを待っています' :
        'Lv' + (lv + 1) + ' まで あと ' + duration(trainingTimeLeft(u, h, lv + 1) / liveOps().xp) + (liveOps().xp !== 1 ? '（目安）' : ''), 20, full ? BLUE : COLORS.text);
      if (h.insight) this.label(c, x, 517, '閃き　' + insightText(h.insight), 18, BLUE);
      else if (!full) this.label(c, x, 517, 'Lv' + cap + ' まで あと ' + duration(trainingTimeLeft(u, h) / liveOps().xp), 18, COLORS.dim);
      c.add(new NeonButton(this, x - 95, 567, {
        w: 148, h: 58, label: '外す', size: 20, accent: COLORS.dim, onPress: () => this.change(i, null),
      }).setName('training-remove-' + i));
      c.add(new NeonButton(this, x + 80, 567, {
        w: 180, h: 58, label: h.pending || h.fresh ? '閃きを見る' : '交代', size: 21, accent: BLUE,
        onPress: () => h.pending || h.fresh ? this.compare(u.uid) : this.choose(i),
      }).setName('training-swap-' + i));
    });
  }

  private change(i: number, uid: string | null) {
    if (!setTraining(save, i, uid, Date.now(), crypto.getRandomValues(new Uint32Array(1))[0], campaigns())) return;
    persist();
    if (this.modal) this.modal.close();
    else this.drawBoard();
  }

  private dialog(title: string, w: number, h: number, instant = false) {
    this.modal?.root.destroy(true);
    this.modal = openModal(this, title, { w, h, instant, onClose: () => {
      this.modal = undefined;
      syncTraining();
      this.drawBoard();
    }});
    return this.modal.c;
  }

  private choose(slot: number, page = 0, instant = false) {
    const pages = Math.ceil(save.units.length / PAGE);
    const c = this.dialog('訓練する英雄を選択', 1210, 638, instant);
    portraitPage(this,[band(78,122,309,971),...grid(60,122,290,148,4,Math.min(PAGE,save.units.length-page*PAGE)),...(pages>1?[band(568,664,315,965)]:[])],this.modal!.root);
    this.label(c, 640, 100, '訓練枠 ' + (slot + 1) + '　　交代しても経験値と閃きは残ります', 20, COLORS.dim, 800);
    save.units.slice(page * PAGE, (page + 1) * PAGE).forEach((u, j) => {
      const x = 205 + (j % 4) * 290, y = 196 + Math.floor(j / 4) * 148;
      const busy = save.training?.slots.includes(u.uid);
      const h = traineeOf(save, u.uid);
      const b = new NeonButton(this, x, y, {
        w: 274, h: 134, label: '', accent: busy ? COLORS.dim : h?.insight ? BLUE : COLORS.yellow,
        fill: 0x222140, onPress: () => this.change(slot, u.uid),
      }).setName('training-pick-' + u.tank);
      c.add(b);
      b.setEnabled(!busy);
      const img = unitImage(this, -80, 45, u.tank, 0, 3.1 * PORTRAIT_SCALE);
      b.add(img);
      heroTypeIcon(this, u.tank, -110, -40, 36, b);
      insightEye(img, u.tank, h?.insight?.q);
      this.label(b, 46, -28, TANKS[u.tank].name, 21, COLORS.text, 160);
      this.label(b, 46, 4, 'Lv' + unitLevel(u) + ' / ' + maxLevel(u), 20, COLORS.yellow);
      this.label(b, 46, 34, busy ? '訓練中' : h?.insight ? '閃き習得済み' : '選択する', 17, busy ? COLORS.dim : BLUE);
    });
    if (pages <= 1) return;
    this.label(c, 640, 613, (page + 1) + ' / ' + pages, 24);
    for (const dir of [-1, 1]) c.add(new NeonButton(this, 640 + 200 * dir, 613, {
      w: 190, h: 64, label: dir < 0 ? '◀ 前へ' : '次へ ▶', size: 22, accent: COLORS.cyan,
      onPress: () => this.choose(slot, (page + dir + pages) % pages, true),
    }).setName(dir < 0 ? 'training-prev' : 'training-next'));
  }

  private preview(c: Phaser.GameObjects.Container, x: number, u: HeroUnit, o: GearOpt) {
    const halo = this.add.graphics();
    c.add(halo);
    const color = o.q >= 0.85 ? 0xffcc58 : BLUE;
    for (let r = 128; r > 0; r -= 8) halo.fillStyle(color, 0.012 + o.q * 0.008).fillCircle(x, 300, r);
    halo.lineStyle(1, color, 0.36).strokeCircle(x, 300, 108).strokeCircle(x, 300, 101);
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16;
      halo.fillStyle(color, i % 4 ? 0.48 : 0.95).fillCircle(x + 105 * Math.cos(a), 300 + 105 * Math.sin(a), i % 4 ? 1 : 3);
    }
    halo.fillStyle(0x100c21, 0.65).fillEllipse(x, 396, 126, 17);
    const img = menuHero(this, x, 396, u.tank, 6.5);
    c.add(img);
    insightEye(img, u.tank, o.q);
    if (!powerSaveMaxOn()) {
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * Math.PI / 4;
        const sparkle = this.add.star(x, 300, 4, 2, 4 + o.q * 6, color).setAlpha(0);
        c.add(sparkle);
        this.tweens.add({ targets: sparkle, x: x + 134 * Math.cos(a), y: 300 + 104 * Math.sin(a),
          duration: 650, ease: 'Quad.out', alpha: { from: 1, to: 0 }, delay: 180 + (i % 3) * 50 });
      }
    }
    this.label(c, x, 436, insightText(o), 26, COLORS.yellow, 435);
    const g = this.add.graphics();
    c.add(g);
    drawBar(g, x - 126, 472, 252, 10, o.q, BLUE);
    this.label(c, x, 506, '輝き ' + Math.round(o.q * 100) + '％', 18, BLUE);
  }

  private compare(uid: string) {
    const u = unitById(save, uid), h = traineeOf(save, uid);
    if (!u || !h?.insight) return;
    const choice = !!h.pending;
    const c = this.dialog(TANKS[u.tank].name + (choice ? 'の新たな閃き' : 'が閃いた！'), 1020, 610);
    this.label(c, 640, 121, choice ? '選ぶまで今の効果が続き、次の抽選はお休みです' : '新しい効果を習得しました', 20, COLORS.dim, 700);
    this.preview(c, choice ? 400 : 640, u, h.insight);
    growthBurst(this,c,choice ? 880 : 640,300,true);
    if (h.pending) {
      this.preview(c, 880, u, h.pending);
      this.label(c, 400, 162, '現在', 20, COLORS.text);
      this.label(c, 880, 162, '新しい候補', 20, BLUE);
      for (const replace of [false, true]) c.add(new NeonButton(this, replace ? 880 : 400, 584, {
        w: 330, h: 72, label: replace ? '新しい効果に替える' : '今の効果を残す', size: 22,
        accent: replace ? BLUE : COLORS.yellow, onPress: () => {
          if (decideInsight(save, uid, replace, Date.now(), campaigns())) persist();
          this.modal?.close();
        },
      }).setName(replace ? 'insight-replace' : 'insight-keep'));
    } else {
      const emblem = this.add.image(640, 166, 'insight').setDisplaySize(90, 60);
      c.add(emblem);
      this.tweens.add({ targets: emblem, alpha: 0.6, duration: 840, ease: 'Sine.inOut', yoyo: true, repeat: 1 });
      c.add(new NeonButton(this, 640, 584, {
        w: 336, h: 70, label: '確認', size: 23, accent: BLUE, onPress: () => {
          delete h.fresh;
          persist();
          this.modal?.close();
        },
      }).setName('insight-ok'));
    }
  }

  private explain() {
    const c = this.dialog('訓練と閃き', 970, 510);
    c.add(this.add.image(640, 221, 'insight').setDisplaySize(156, 104));
    const lines = [
      '英雄を置くと自動で成長。覚醒後は Lv30 を超えて上限まで育ちます。',
      '最大レベルの訓練中は、1時間ごとに ' + (TRAINING.chance * 100 * liveOps().insight) + '％ の確率で閃きます。',
      '効果と数値はランダム。同じ効果なら高い数値ほど片目が強く光ります。',
      '効果は英雄本人に残り、装備と合わせて上限まで有効です。',
      '次の閃きではどちらかを選べます。閉じても候補は消えません。',
    ];
    lines.forEach((s, i) => this.label(c, 640, 304 + i * 55, s, 23, i === 1 ? COLORS.yellow : COLORS.text, 896));
  }
}
