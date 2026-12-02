import Phaser from 'phaser';
import { hasPortrait } from '../data/portraits';
import { portraitInBox, showPortraitFull } from './portrait';
import { audio } from '../audio/audio';
import { Rng } from '../core/rng';
import { BANNERS, GACHA } from '../data/gacha';
import type { BannerId } from '../data/gacha';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { TANKS, weaponLabel } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { Effects } from '../effects/effects';
import { pull } from '../meta/gacha';
import type { PullResult } from '../meta/gacha';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { RARITY_COLOR } from './SelectScene';
import { gearIcon } from './gearIcon';
import { effectText, mainRangeText, mainShort } from '../meta/gear';
import { GEAR_KEY, GEAR_MAIN } from '../data/gear';
import { services } from './services';
import { COLORS, NeonButton, drawCard, headerBar, openModal, panel, sectionTitle, sparkles, starRow, textJP, textPX, fadeIn } from './widgets';
import { initialStars } from '../meta/collection';
import type { Modal } from './widgets';
import { WEAPONS } from '../data/weapons';

const RARITY_LABEL: Record<Rarity, string> = { R: 'R', SR: 'SR', SSR: 'SSR' };

/** ガチャ乱数（演出用ではなく抽選用。端末ごとに異なるシード） */
function gachaRng(): Rng {
  let seed = Date.now() >>> 0;
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    seed = a[0];
  } catch {
    /* Date.now で代用 */
  }
  return new Rng(seed);
}

export class GachaScene extends Phaser.Scene {
  // 召喚は英雄だけ（装備品は敵のドロップ）
  private banner: BannerId = 'tank';
  private back: { scene: string; data?: object } = { scene: 'Title' };
  private ui!: Phaser.GameObjects.Container;
  private overlay: Phaser.GameObjects.Container | null = null;
  private fx!: Effects;
  private rng = gachaRng();
  private skip: (() => void) | null = null;

  constructor() {
    super('Gacha');
  }

  /** 召喚の演出（SummonScene）から戻ったとき：結果の一覧を出す */
  private summary: PullResult[] | null = null;

  init(data: { back?: { scene: string; data?: object }; banner?: BannerId; summary?: PullResult[] }) {
    if (data.back) this.back = data.back;
    this.overlay = null;
    this.summary = data.summary ?? null;
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('twilightHighland');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.55);
    veil.fillRect(0, 0, 1280, 720);
    this.fx = new Effects(this, 600);
    this.ui = this.add.container(0, 0);
    this.drawUi();
    if (this.summary) this.showSummary(this.summary);
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    (window as unknown as { __gacha?: GachaScene }).__gacha = this;
  }

  update(_t: number, dms: number) {
    this.fx.update(Math.min(50, dms) / 1000);
  }

  private leave() {
    if (this.overlay) return;
    if (this.modal) {
      this.modal.close();
      return;
    }
    this.scene.start(this.back.scene, this.back.data);
  }

  private drawUi() {
    const u = this.ui;
    u.removeAll(true);
    u.add(headerBar(this, '英雄召喚', '新しい仲間を呼ぶ'));
    u.add(textPX(this, 1256, 6, `${save.coins}`, 18, COLORS.yellow).setOrigin(1, 0));
    u.add(textJP(this, 1256, 34, '所持金貨', 14, COLORS.dim).setOrigin(1, 0));

    // 召喚は英雄だけ（装備は敵を倒すと落とす。DECISIONS 130）
    u.add(textJP(this, 330, 100, BANNERS.tank.name, 30, COLORS.yellow).setOrigin(0, 0.5).setStroke('#1a0e06', 6));
    u.add(textJP(this, 330 + 160, 104, '装備品は、敵を倒すと落とすことがあります', 16, COLORS.dim).setOrigin(0, 0.5));
    u.add(
      new NeonButton(this, 1090, 100, { w: 260, h: 62, label: '提供割合・天井', size: 20, accent: COLORS.dim, onPress: () => this.openRates() }).setName('gacha-rates'),
    );

    const b = this.banner;
    const accent = b === 'pilot' ? COLORS.magenta : COLORS.cyan;
    u.add(panel(this, 24, 140, 1232, 440, accent, 0.9));
    u.add(textJP(this, 56, 160, BANNERS[b].description, 18, COLORS.text));
    u.add(textJP(this, 1224, 160, 'カードをタップで詳細', 16, COLORS.dim).setOrigin(1, 0));

    // SSR ピックアップ（大きなカード。タップで詳細）
    const ssr = b === 'pilot' ? (['artemis', 'crow', 'elena'] as PilotId[]).map((id) => PILOTS[id]) : Object.values(TANKS).filter((t) => t.rarity === 'SSR' && !t.retired && !t.monster).slice(0, 4);
    const sp = Math.min(290, 1160 / ssr.length);
    const cw = Math.min(270, sp - 16);
    ssr.forEach((it, i) => {
      const cx = 640 + (i - (ssr.length - 1) / 2) * sp;
      const top = 196;
      const ch = 300;
      const g = this.add.graphics();
      drawCard(g, cx - cw / 2, top, cw, ch, 'SSR');
      u.add(g);
      sparkles(this, u, cx - cw / 2, top, cw, ch, 0xffe8a8, 3);
      u.add(textPX(this, cx - cw / 2 + 12, top + 10, 'PICK UP', 11, COLORS.yellow));
      const owned = b === 'pilot' ? !!save.pilots[it.id as PilotId] : !!save.tanks[it.id as TankId];
      if (b === 'pilot') u.add(gearIcon(this, cx, top + 112, it.id, 150, 'SSR'));
      else u.add(unitImage(this, cx, top + 196, it.id as TankId, 0, 5 * PORTRAIT_SCALE));
      u.add(textJP(this, cx, top + 210, it.name, 22, RARITY_COLOR.SSR).setOrigin(0.5, 0).setStroke('#1a0e06', 4));
      const sub = b === 'pilot' ? mainRangeText(it.id as PilotId) : TANKS[it.id as TankId].role;
      u.add(textJP(this, cx, top + 244, sub, 16, COLORS.text, { wordWrap: { width: cw - 20, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));
      if (owned) u.add(textJP(this, cx + cw / 2 - 12, top + 8, '入手済み', 15, COLORS.green).setOrigin(1, 0));
      const z = this.add.zone(cx, top + ch / 2, cw, ch).setInteractive({ useHandCursor: true }).setName(`pickup-${i}`);
      z.on('pointerdown', () => this.openItem(b, it.id));
      u.add(z);
    });

    // 天井まで（大きく1行）
    const left = GACHA.pity - save.pity[b];
    u.add(textJP(this, 640, 520, `SSR確定まで あと ${left} 回`, 24, COLORS.yellow).setOrigin(0.5, 0).setStroke('#1a0e06', 5));

    const one = new NeonButton(this, 640 - 170, 628, {
      w: 300,
      h: 80,
      label: '1回 引く',
      sub: `金貨 ${GACHA.costSingle}`,
      size: 26,
      accent,
      onPress: () => this.doPull(1),
    });
    const ten = new NeonButton(this, 640 + 170, 628, {
      w: 300,
      h: 80,
      label: '10連 引く',
      sub: `金貨 ${GACHA.costTen}・SR以上1枠確定`,
      size: 26,
      accent: COLORS.yellow,
      fill: 0x5a4018,
      onPress: () => this.doPull(10),
    });
    one.setEnabled(save.coins >= GACHA.costSingle).setName('pull-1');
    ten.setEnabled(save.coins >= GACHA.costTen).setName('pull-10');
    u.add([one, ten]);
    if (save.coins >= GACHA.costTen) {
      // 10連ボタンをゆっくり光らせる
      const halo = this.add.graphics();
      halo.lineStyle(6, COLORS.yellow, 0.5);
      halo.strokeRoundedRect(640 + 170 - 156, 628 - 46, 312, 92, 12);
      u.addAt(halo, u.getIndex(ten));
      this.tweens.add({ targets: halo, alpha: 0.1, duration: 900, yoyo: true, repeat: -1 });
    }
    if (save.coins < GACHA.costSingle) u.add(textJP(this, 640, 692, '金貨が足りません。冒険で勝つと手に入ります。', 16, COLORS.red).setOrigin(0.5, 0));
    u.add(new NeonButton(this, 120, 640, { w: 190, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.leave() }));
    u.add(
      new NeonButton(this, 1160, 640, {
        w: 190,
        h: 62,
        label: '編成へ',
        size: 22,
        accent: COLORS.cyan,
        onPress: () => this.scene.start('Select', { mode: 'vsAi' }),
      }),
    );
  }

  private modal: Modal | null = null;

  /** 提供割合・天井・重複の説明（大きな文字で） */
  private openRates() {
    if (this.overlay) return;
    audio.select();
    const m = openModal(this, '提供割合と天井', { w: 900, h: 520, onClose: () => (this.modal = null) });
    this.modal = m;
    const { c, x, y } = m;
    const rows: [string, string, number][] = [
      ['SSR', `${(GACHA.rates.SSR * 100).toFixed(0)}%`, RARITY_COLOR.SSR],
      ['SR', `${(GACHA.rates.SR * 100).toFixed(0)}%`, RARITY_COLOR.SR],
      ['R', `${(GACHA.rates.R * 100).toFixed(0)}%`, RARITY_COLOR.R],
    ];
    c.add(sectionTitle(this, x + 50, y + 70, '出る確率', 800));
    rows.forEach(([r, p, col], i) => {
      const g = this.add.graphics();
      drawCard(g, x + 60 + i * 265, y + 116, 245, 84, r as Rarity);
      c.add(g);
      c.add(textPX(this, x + 90 + i * 265, y + 140, r, 18, col));
      c.add(textJP(this, x + 280 + i * 265, y + 136, p, 30, COLORS.text).setOrigin(1, 0));
    });
    c.add(sectionTitle(this, x + 50, y + 230, 'おまけ', 800));
    const lines = [
      '・10連は SR 以上が1枠確定',
      `・${GACHA.pity} 回引くと SSR 確定（天井）。今の召喚はあと ${GACHA.pity - save.pity[this.banner]} 回`,
      this.banner === 'tank' ? '・英雄は R=★3・SR=★4・SSR=★5 で仲間に。同じキャラを融合すると覚醒（★6・赤★まで）' : '・同じ装備が出ると限界突破（最大 +4）。それ以降は金貨に変わる',
    ];
    lines.forEach((l, i) => c.add(textJP(this, x + 60, y + 280 + i * 44, l, 22, COLORS.text)));
  }

  /** ピックアップの詳細 */
  private openItem(b: BannerId, id: string) {
    if (this.overlay) return;
    audio.select();
    const isPilot = b === 'pilot';
    const name = isPilot ? PILOTS[id as PilotId].name : TANKS[id as TankId].name;
    const m = openModal(this, name, { w: 1000, h: 560, onClose: () => (this.modal = null) });
    this.modal = m;
    const { c, x, y } = m;
    const g = this.add.graphics();
    drawCard(g, x + 40, y + 70, 340, 440, 'SSR');
    c.add(g);
    sparkles(this, c, x + 40, y + 70, 340, 440, 0xffe8a8, 5);
    if (isPilot) c.add(gearIcon(this, x + 210, y + 260, id, 240));
    else c.add(unitImage(this, x + 210, y + 420, id as TankId, 0, 6.5 * PORTRAIT_SCALE));
    if (!isPilot) c.add(textPX(this, x + 58, y + 84, 'SSR', 16, RARITY_COLOR.SSR));
    const rx = x + 420;
    if (isPilot) {
      const p = PILOTS[id as PilotId];
      c.add(textJP(this, rx, y + 80, p.title, 20, COLORS.dim));
      const m = GEAR_MAIN[p.id];
      c.add(sectionTitle(this, rx, y + 130, `【${p.skillName}】主効果（1つずつ数値が違う）`, 520));
      c.add(textJP(this, rx, y + 176, `${effectText(m.key, m.min)} 〜 ${effectText(m.key, m.max).replace(GEAR_KEY[m.key].label + ' ', '')}`, 22, COLORS.green, { wordWrap: { width: 520, useAdvancedWrap: true } }));
      c.add(textJP(this, rx, y + 214, `レアリティは強さで決まる：R 追加効果0〜1・SR 1〜2・SSR 2（数値も高い）`, 18, COLORS.text, { wordWrap: { width: 520, useAdvancedWrap: true } }));
      c.add(textJP(this, rx, y + 280, `「${p.quote}」`, 19, COLORS.dim, { wordWrap: { width: 520, useAdvancedWrap: true }, lineSpacing: 4 }));
    } else {
      const t = TANKS[id as TankId];
      c.add(textJP(this, rx, y + 80, t.role, 20, COLORS.dim));
      c.add(textJP(this, rx, y + 120, t.description, 19, COLORS.text, { wordWrap: { width: 520, useAdvancedWrap: true }, lineSpacing: 4 }));
      c.add(sectionTitle(this, rx, y + 260, 'わざ', 520));
      t.weapons.forEach((w, k) => {
        const sig = (t.signature ?? t.weapons[t.weapons.length - 1]) === w;
        c.add(textJP(this, rx + 10, y + 304 + k * 40, `${sig ? '★' : '・'}${weaponLabel(t, w, WEAPONS[w].name)}`, 22, sig ? COLORS.yellow : COLORS.text));
      });
    }
    const owned = isPilot ? !!save.pilots[id as PilotId] : !!save.tanks[id as TankId];
    c.add(textJP(this, rx, y + 470, owned ? '入手済み' : 'まだ持っていない', 22, owned ? COLORS.green : COLORS.dim));
  }

  private doPull(count: 1 | 10) {
    if (this.overlay) return;
    audio.resume();
    const res = pull(save, this.banner, count, this.rng);
    if (!res) return;
    persist();
    // 専用の戦場での召喚演出へ（終わると一覧を持ってここへ戻る）
    this.scene.start('Summon', { results: res, back: { scene: 'Gacha', data: { back: this.back } } });
  }

  /** 結果の一覧（召喚の演出のあと）。カードは押すと一枚絵 */
  private showSummary(results: PullResult[]) {
    const o = this.add.container(0, 0).setDepth(100);
    this.overlay = o;
    o.add(this.add.rectangle(640, 360, 1280, 720, 0x0e0804, 0.88));
    const cards: Phaser.GameObjects.Container[] = [];
    this.ui.each((c: Phaser.GameObjects.GameObject) => c.input && c.disableInteractive());
    this.skip = () => cards.forEach((c) => c.getData('flip')?.());
    const onTap = () => this.skip?.();
    this.input.on('pointerdown', onTap);
    o.once(Phaser.GameObjects.Events.DESTROY, () => this.input.off('pointerdown', onTap));
    this.showCards(results, o, cards);
  }

  // ---------- 演出 ----------
  private showCards(results: PullResult[], o: Phaser.GameObjects.Container, cards: Phaser.GameObjects.Container[]) {
    const single = results.length === 1;
    const cw = single ? 300 : 220;
    const ch = single ? 360 : 250;
    results.forEach((r, i) => {
      const x = single ? 640 : 172 + (i % 5) * 234;
      const y = single ? 330 : 190 + Math.floor(i / 5) * 268;
      const c = this.makeCard(r, cw, ch);
      c.setPosition(x, y).setScale(0, 1);
      o.add(c);
      cards.push(c);
      let flipped = false;
      const flip = () => {
        if (flipped) return;
        flipped = true;
        this.tweens.add({ targets: c, scaleX: 1, duration: 160, ease: 'Back.out' });
        audio.reveal(r.rarity);
        if (r.rarity !== 'R') this.fx.splitBurst(x, y, RARITY_COLOR[r.rarity]);
        if (r.rarity === 'SSR') this.fx.perfect(x, y);
      };
      c.setData('flip', flip);
      this.time.delayedCall(single ? 100 : 140 * i + 80, flip);
    });
    this.time.delayedCall(single ? 500 : 140 * results.length + 400, () => {
      const ok = new NeonButton(this, 640, single ? 640 : 668, {
        w: 260,
        h: 58,
        label: 'OK',
        font: 'px',
        size: 18,
        accent: COLORS.cyan,
        onPress: () => {
          o.destroy(true);
          this.overlay = null;
          this.skip = null;
          this.drawUi();
        },
      });
      ok.setName('gacha-ok');
      o.add(ok);
    });
  }

  private makeCard(r: PullResult, w: number, h: number) {
    const c = this.add.container(0, 0);
    const col = RARITY_COLOR[r.rarity];
    const g = this.add.graphics();
    drawCard(g, -w / 2, -h / 2, w, h, r.rarity, { selected: r.rarity === 'SSR' });
    c.add(g);
    if (r.rarity === 'SSR') sparkles(this, c, -w / 2, -h / 2, w, h, 0xffe8a8, 3);
    const big = w > 250;
    const isPilot = r.banner === 'pilot';
    const name = isPilot ? PILOTS[r.id as PilotId].name : TANKS[r.id as TankId].name;
    // 装備は「何が伸びるか」を出す（種類の名前より役に立つ）
    const sub = isPilot ? GEAR_KEY[GEAR_MAIN[r.id as PilotId].key].label : TANKS[r.id as TankId].epithet ?? TANKS[r.id as TankId].role;
    if (isPilot) c.add(gearIcon(this, 0, -h * 0.2, r.id, big ? 150 : 104, r.rarity));
    else if (hasPortrait(r.id as TankId)) {
      // 一枚絵のあるキャラ（単発・10連とも）：札の上半分に一枚絵（押すと全画面）
      portraitInBox(this, c, r.id as TankId, -w / 2 + 6, -h / 2 + 6, w - 12, h * (big ? 0.52 : 0.5), { focusY: 0.03, onTap: () => showPortraitFull(this, r.id as TankId) });
    } else c.add(unitImage(this, 0, -h * 0.06, r.id as TankId, 0, (big ? 5 : 3) * PORTRAIT_SCALE));
    c.add(textPX(this, -w / 2 + 12, -h / 2 + 10, RARITY_LABEL[r.rarity], big ? 18 : 13, col).setStroke('#1a0e06', 4));
    c.add(textJP(this, 0, h * 0.14, name, big ? 26 : 17, col).setOrigin(0.5, 0));
    if (!isPilot) {
      const sr = starRow(this, 0, h * 0.14 - (big ? 34 : 26), initialStars(r.id as TankId), big ? 22 : 15);
      sr.x = -sr.getBounds().width / 2;
      c.add(sr);
    }
    c.add(textJP(this, 0, h * 0.14 + (big ? 36 : 26), sub, big ? 15 : 12, COLORS.dim).setOrigin(0.5, 0));
    let tag = '';
    let tagCol: number = COLORS.text;
    if (r.isNew) {
      tag = 'NEW!';
      tagCol = COLORS.yellow;
    } else if (r.gear) {
      tag = `${r.owned}個目`;
      tagCol = COLORS.green;
    } else if (r.owned !== undefined) {
      tag = `${r.owned}体目（融合で覚醒）`;
      tagCol = COLORS.green;
    } else if (r.limitBreak !== null) {
      tag = `限界突破 +${r.limitBreak}`;
      tagCol = COLORS.green;
    } else {
      tag = `+${r.refund} 金貨`;
      tagCol = COLORS.cyan;
    }
    const isPx = /^[\x20-\x7e]+$/.test(tag);
    c.add((isPx ? textPX : textJP)(this, 0, h / 2 - (big ? 40 : 30), tag, isPx ? (big ? 16 : 12) : big ? 18 : 14, tagCol).setOrigin(0.5, 0));
    // 装備：この個体の数値（名前の下に主効果・追加効果の数。レアリティは個体の強さ）
    if (r.gear) {
      c.add(textJP(this, 0, h * 0.14 + (big ? 62 : 44), `${mainShort(r.gear)}${r.gear.subs.length ? `  追加${r.gear.subs.length}` : ''}`, big ? 20 : 15, COLORS.green).setOrigin(0.5, 0));
    }
    if (r.pity) c.add(textPX(this, w / 2 - 10, -h / 2 + 12, 'PITY', 9, COLORS.yellow).setOrigin(1, 0));
    return c;
  }
}
