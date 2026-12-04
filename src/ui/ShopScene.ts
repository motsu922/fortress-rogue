/**
 * ショップ（DECISIONS 182）：日替わり（広告で品ぞろえアップ）・強化パック（ダイヤ）・ダイヤ（広告・購入）。
 * 広告と購入は platform/monetize の差し込み口を通す。差し込まれていなければテスト用の仮の画面（本物のお金は動かない）。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { MATERIALS } from '../data/materials';
import type { MaterialId } from '../data/materials';
import { PILOTS } from '../data/pilots';
import { AD_GEMS, DAILY, FIRST_BUY_MULT, GEM_PRODUCTS, PACKS } from '../data/shop';
import type { ShopBag } from '../data/shop';
import { mainRangeText, mainText } from '../meta/gear';
import { buyDaily, buyPack, claimAdGems, dailyLineup, grantGemProduct, packLeft, shopOf, todayKey, upgradeDaily } from '../meta/shop';
import { persist, save } from '../meta/store';
import { monetizeProvider } from '../platform/monetize';
import { currencyIcon, walletBar } from './currency';
import { gearIcon } from './gearIcon';
import { materialIcon } from './materialIcon';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, openModal, textJP, textPX } from './widgets';

type Tab = 'daily' | 'packs' | 'gems';
const TABS: [Tab, string][] = [
  ['daily', '日替わりショップ'],
  ['packs', '強化パック'],
  ['gems', 'ダイヤ'],
];
const RARITY_TIER = { R: 'plain', SR: 'SR', SSR: 'SSR' } as const;

export class ShopScene extends Phaser.Scene {
  private tab: Tab = 'daily';
  private back: { scene: string; data?: object } = { scene: 'Title' };
  private busy = false;
  private day = todayKey();

  constructor() {
    super('Shop');
  }

  init(data: { tab?: Tab; back?: { scene: string; data?: object } }) {
    this.tab = data.tab ?? this.tab ?? 'daily';
    if (data.back) this.back = data.back;
    this.busy = false;
    this.day = todayKey();
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('twilightHighland');
    const veil = this.add.graphics();
    veil.fillStyle(0x140a1c, 0.6).fillRect(0, 0, 1280, 720);
    headerBar(this, 'ショップ', '毎日0時に回数と品ぞろえが新しくなる');
    walletBar(this, 1256, 6, { size: 18 });
    TABS.forEach(([id, label], i) => {
      const b = new NeonButton(this, 230 + i * 410, 102, { w: 390, h: 56, label, size: 22, accent: COLORS.yellow, onPress: () => id !== this.tab && this.go(id) }).setName(`shop-tab-${id}`);
      b.setSelected(id === this.tab);
    });
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start(this.back.scene, this.back.data) }).setName('shop-back');
    this.input.keyboard?.on('keydown-ESC', () => !this.busy && this.scene.start(this.back.scene, this.back.data));
    if (this.tab === 'daily') this.drawDaily();
    else if (this.tab === 'packs') this.drawPacks();
    else this.drawGems();
    (window as unknown as { __shop?: ShopScene }).__shop = this;
  }

  private go(tab: Tab) {
    audio.select();
    this.scene.restart({ tab });
  }

  private refresh() {
    persist();
    this.scene.restart({ tab: this.tab });
  }

  private toast(text: string, color: number = COLORS.yellow) {
    const t = textJP(this, 640, 360, text, 30, color, { align: 'center' }).setOrigin(0.5).setStroke('#140a1c', 8).setDepth(7000);
    this.tweens.add({ targets: t, y: 320, alpha: 0, delay: 900, duration: 500, onComplete: () => t.destroy() });
  }

  /** 品物の中身を「アイコン＋名前×数」で横に並べる */
  private bagRow(bag: ShopBag, x: number, y: number, size = 40) {
    let cx = x;
    for (const [k, n] of Object.entries(bag)) {
      if (!n) continue;
      if (k === 'coins' || k === 'gems') this.add.existing(currencyIcon(this, cx + size / 2, y, k, size));
      else materialIcon(this, cx + size / 2, y, k as MaterialId, size);
      const t = textJP(this, cx + size + 6, y, `×${n}`, 20, COLORS.text).setOrigin(0, 0.5);
      cx += size + 12 + t.width + 14;
    }
  }

  // ── 日替わり ──
  private drawDaily() {
    const s = shopOf(save, this.day);
    const items = dailyLineup(this.day, s.grade);
    items.forEach((it, i) => {
      const x = 70 + (i % 3) * 390;
      const y = 150 + Math.floor(i / 3) * 236;
      const bought = s.bought.includes(it.slot);
      const g = this.add.graphics();
      const tier = it.kind === 'gear' ? RARITY_TIER[it.rarity] : it.currency === 'gems' ? 'SR' : 'plain';
      drawCard(g, x, y, 350, 214, tier, { dim: bought });
      if (it.kind === 'gear') {
        this.add.existing(gearIcon(this, x + 70, y + 84, it.pilot, 92, it.rarity));
        textJP(this, x + 132, y + 22, PILOTS[it.pilot].name, 22, COLORS.text);
        textPX(this, x + 132, y + 56, it.rarity, 18, it.rarity === 'SSR' ? COLORS.yellow : it.rarity === 'SR' ? 0xd77bff : 0x8ac8ff);
        textJP(this, x + 132, y + 84, `主効果 ${mainRangeText(it.pilot)}`, 15, COLORS.dim, { wordWrap: { width: 200 } });
      } else {
        this.add.existing(materialIcon(this, x + 70, y + 84, it.id, 88));
        textJP(this, x + 132, y + 22, MATERIALS[it.id].name, 22, COLORS.text);
        textPX(this, x + 132, y + 56, `×${it.n}`, 24, COLORS.yellow);
        textJP(this, x + 132, y + 92, MATERIALS[it.id].desc, 15, COLORS.dim, { wordWrap: { width: 200 } });
        if (it.currency === 'gems') textJP(this, x + 334, y + 14, '特売', 16, 0x2a1606).setOrigin(1, 0).setBackgroundColor('#ffd84d').setPadding(6, 2, 6, 2);
      }
      const b = new NeonButton(this, x + 175, y + 174, {
        w: 300,
        h: 54,
        label: bought ? '購入済み' : `${it.price}`,
        size: 22,
        accent: it.currency === 'gems' ? 0x7fe8ff : COLORS.yellow,
        onPress: () => this.buyDaily(it.slot),
      }).setName(`shop-daily-${it.slot}`);
      if (!bought) b.add(currencyIcon(this, -60 - String(it.price).length * 7, 0, it.currency, 28));
      const afford = (it.currency === 'gems' ? save.gems : save.coins) >= it.price;
      b.setEnabled(!bought && afford);
    });
    // 品ぞろえのランク（広告で上げる）
    const plate = this.add.graphics();
    plate.fillStyle(0x140a1c, 0.85).fillRoundedRect(250, 648, 430, 56, 10);
    plate.lineStyle(2, 0xd8b060, 0.6).strokeRoundedRect(250, 648, 430, 56, 10);
    textJP(this, 270, 676, `品ぞろえ：${DAILY.gradeName[s.grade]}`, 22, COLORS.yellow).setOrigin(0, 0.5);
    for (let k = 0; k <= DAILY.maxGrade; k++) textJP(this, 520 + k * 34, 676, '★', 28, k <= s.grade ? COLORS.yellow : 0x4a4058).setOrigin(0.5).setStroke('#140a1c', 3);
    const left = DAILY.maxGrade - s.grade;
    const up = new NeonButton(this, 970, 676, {
      w: 520,
      h: 62,
      label: left ? '広告を見て品ぞろえをアップ' : '今日の品ぞろえは最高ランク',
      sub: left ? `数が増えて安くなり、装備のレアリティも上がる（あと${left}回）` : '明日また新しい品物が並ぶ',
      size: 20,
      accent: 0xff9a40,
      onPress: () => this.watchAd('daily', () => upgradeDaily(save, this.day) && this.toast('品ぞろえがアップ！')),
    }).setName('shop-upgrade');
    up.setEnabled(left > 0);
  }

  private buyDaily(slot: number) {
    if (this.busy) return;
    const r = buyDaily(save, this.day, slot);
    if (!r.ok) return;
    audio.select();
    this.toast(r.gear ? `${PILOTS[r.gear.id].name}を手に入れた！\n${mainText(r.gear)}` : '購入しました');
    this.time.delayedCall(700, () => this.refresh());
    persist();
  }

  // ── 強化パック ──
  private drawPacks() {
    PACKS.forEach((p, i) => {
      const x = 70 + (i % 3) * 390;
      const y = 150 + Math.floor(i / 3) * 236;
      const left = packLeft(save, this.day, p.id);
      const g = this.add.graphics();
      drawCard(g, x, y, 350, 214, p.price >= 350 ? 'SSR' : p.price >= 200 ? 'SR' : 'plain', { dim: left <= 0 });
      textJP(this, x + 20, y + 16, p.name, 24, COLORS.text);
      textJP(this, x + 20, y + 50, p.desc, 16, COLORS.dim);
      textJP(this, x + 330, y + 18, `今日あと${left}回`, 15, left ? COLORS.text : COLORS.dim).setOrigin(1, 0);
      this.bagRow(p.items, x + 20, y + 106, 40);
      const b = new NeonButton(this, x + 175, y + 174, { w: 300, h: 54, label: left ? `${p.price}` : '今日は売り切れ', size: 22, accent: 0x7fe8ff, onPress: () => this.buyPack(p.id) }).setName(`shop-pack-${p.id}`);
      if (left) b.add(currencyIcon(this, -60 - String(p.price).length * 7, 0, 'gems', 28));
      b.setEnabled(left > 0 && save.gems >= p.price);
    });
  }

  private buyPack(id: string) {
    if (this.busy || !buyPack(save, this.day, id)) return;
    audio.select();
    this.toast('購入しました');
    this.time.delayedCall(600, () => this.refresh());
    persist();
  }

  // ── ダイヤ（広告・購入） ──
  private drawGems() {
    const s = shopOf(save, this.day);
    const left = AD_GEMS.perDay - s.adGems;
    const g = this.add.graphics();
    drawCard(g, 70, 150, 350, 450, 'SR', { dim: left <= 0 });
    textJP(this, 245, 178, '広告を見てダイヤ', 26, COLORS.text).setOrigin(0.5, 0);
    this.add.existing(currencyIcon(this, 245, 300, 'gems', 120));
    textPX(this, 245, 380, `+${AD_GEMS.amount}`, 40, 0x7fe8ff).setOrigin(0.5, 0);
    textJP(this, 245, 440, `今日あと ${left} / ${AD_GEMS.perDay} 回`, 20, left ? COLORS.text : COLORS.dim).setOrigin(0.5, 0);
    const ad = new NeonButton(this, 245, 540, { w: 300, h: 64, label: left ? '広告を見る' : '今日はおしまい', size: 24, accent: 0xff9a40, onPress: () => this.watchAd('gems', () => { const n = claimAdGems(save, this.day); if (n) this.toast(`ダイヤ +${n}`, 0x7fe8ff); }) }).setName('shop-ad');
    ad.setEnabled(left > 0);
    GEM_PRODUCTS.forEach((p, i) => {
      const x = 450 + (i % 2) * 400;
      const y = 150 + Math.floor(i / 2) * 236;
      const first = !s.firstBuy.includes(p.id);
      const cg = this.add.graphics();
      drawCard(cg, x, y, 380, 214, i >= 2 ? 'SSR' : i === 1 ? 'SR' : 'plain');
      this.add.existing(currencyIcon(this, x + 64, y + 92, 'gems', 80 + i * 8));
      textJP(this, x + 130, y + 20, p.name, 22, COLORS.text);
      const total = p.gems * (first ? FIRST_BUY_MULT : 1) + p.bonus;
      textPX(this, x + 130, y + 58, `${total}`, 34, 0x7fe8ff);
      const note = [first ? `はじめては${FIRST_BUY_MULT}倍！` : '', p.bonus ? `おまけ+${p.bonus}` : ''].filter(Boolean).join('　');
      if (note) textJP(this, x + 130, y + 104, note, 16, first ? COLORS.yellow : COLORS.text);
      if (first) textJP(this, x + 364, y + 14, `${FIRST_BUY_MULT}倍`, 16, 0x2a1606).setOrigin(1, 0).setBackgroundColor('#ffd84d').setPadding(6, 2, 6, 2);
      new NeonButton(this, x + 190, y + 174, { w: 320, h: 54, label: `¥${p.yen.toLocaleString('ja-JP')}`, size: 24, accent: COLORS.yellow, onPress: () => this.purchase(p.id) }).setName(`shop-buy-${p.id}`);
    });
    if (!monetizeProvider()) textJP(this, 1250, 636, 'テスト版：購入しても実際の支払いは発生しません', 15, COLORS.dim).setOrigin(1, 0.5);
  }

  // ── 広告・購入（差し込み口があればそちら、無ければテストの仮の画面） ──
  private watchAd(placement: string, reward: () => void) {
    if (this.busy) return;
    this.busy = true;
    audio.select();
    const done = (ok: boolean) => {
      this.busy = false;
      if (!this.sys.isActive()) return;
      if (ok) {
        reward();
        this.time.delayedCall(700, () => this.refresh());
        persist();
      } else this.toast('最後まで見ると受け取れます', COLORS.dim);
    };
    const p = monetizeProvider();
    if (p) void p.rewardedAd(placement).then(done, () => done(false));
    else this.fakeAd(done);
  }

  /** テスト用の広告：数秒数えて終わる。途中で閉じると受け取れない */
  private fakeAd(done: (ok: boolean) => void) {
    const root = this.add.container(0, 0).setDepth(6500).setName('shop-fake-ad');
    const dim = this.add.rectangle(640, 360, 1280, 720, 0x050308, 0.94).setInteractive();
    const box = this.add.graphics();
    box.fillStyle(0x1c1426, 1).fillRoundedRect(240, 140, 800, 440, 16).lineStyle(3, 0xff9a40, 1).strokeRoundedRect(240, 140, 800, 440, 16);
    const t = textJP(this, 640, 300, '広告（テスト）', 40, COLORS.text).setOrigin(0.5);
    const sub = textJP(this, 640, 360, '本物の広告に差し替えるまでの仮の画面です', 20, COLORS.dim).setOrigin(0.5);
    let n = 3;
    const cd = textPX(this, 640, 440, `${n}`, 48, 0xff9a40).setOrigin(0.5);
    root.add([dim, box, t, sub, cd]);
    const close = new NeonButton(this, 990, 180, { w: 72, h: 52, label: '×', size: 26, accent: COLORS.dim, onPress: () => finish(n <= 0) }).setName('shop-ad-close');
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

  private purchase(productId: string) {
    if (this.busy) return;
    const p = GEM_PRODUCTS.find((q) => q.id === productId);
    if (!p) return;
    this.busy = true;
    audio.select();
    const done = (ok: boolean) => {
      this.busy = false;
      if (!ok || !this.sys.isActive()) return;
      const n = grantGemProduct(save, this.day, productId);
      persist();
      this.toast(`ダイヤ +${n}`, 0x7fe8ff);
      this.time.delayedCall(700, () => this.refresh());
    };
    const prov = monetizeProvider();
    if (prov) {
      void prov.purchase(productId).then(done, () => done(false));
      return;
    }
    // テスト購入：確認だけ（本物のお金は動かない）
    const m = openModal(this, '購入の確認（テスト）', { w: 640, h: 380, onClose: () => (this.busy = false) });
    const { c, x, y } = m;
    c.add(textJP(this, x + 320, y + 110, p.name, 28, COLORS.text).setOrigin(0.5));
    c.add(textJP(this, x + 320, y + 160, `¥${p.yen.toLocaleString('ja-JP')}`, 26, COLORS.yellow).setOrigin(0.5));
    c.add(textJP(this, x + 320, y + 210, 'テスト版のため、実際の支払いは発生しません', 18, COLORS.dim).setOrigin(0.5));
    c.add(new NeonButton(this, x + 180, y + 300, { w: 220, h: 60, label: 'やめる', size: 22, accent: COLORS.dim, onPress: () => { m.root.destroy(true); this.busy = false; } }).setName('shop-cancel'));
    c.add(new NeonButton(this, x + 460, y + 300, { w: 220, h: 60, label: '購入する', size: 22, accent: COLORS.yellow, onPress: () => { m.root.destroy(true); done(true); } }).setName('shop-confirm'));
  }
}
