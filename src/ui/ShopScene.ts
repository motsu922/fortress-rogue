import { portraitBackdrop, portraitPage, band, shopPage, portraitNotice, portraitOffset } from './portraitLayout';
/**
 * ショップ（DECISIONS 182）：日替わり（広告で品ぞろえアップ）・強化パック（ダイヤ）・ダイヤ（広告・購入）。
 * 広告と購入は platform/monetize の差し込み口を通す。差し込まれていなければテスト用の仮の画面（本物のお金は動かない）。
 */
import Phaser from 'phaser';
import { menuDock } from './menuDock';
import { audio } from '../audio/audio';
import { MATERIALS } from '../data/materials';
import type { MaterialId } from '../data/materials';
import { PILOTS } from '../data/pilots';
import { AD_GEMS, DAILY, FIRST_BUY_MULT, GEM_PRODUCTS, PACKS, STARTER_PACK, storeItem } from '../data/shop';

const RARITY_COLOR_SSR = 0xffd84d;
import type { ShopBag } from '../data/shop';
import { baseText, gearLv, gearRarity, mainRangeText, mainText, optText } from '../meta/gear';
import { buyDaily, buyPack, claimAdGems, dailyLineup, grantGemProduct, packLeft, paidGems, shopOf, starterAvailable, todayKey, upgradeDaily } from '../meta/shop';
import { persist, save } from '../meta/store';
import { noteDaily } from '../meta/daily';
import { monetizeProvider } from '../platform/monetize';
import { MONETIZE } from '../data/monetizeConfig';
import { isNativeApp } from '../platform/native';
import { grantPurchase, onGemsGranted } from './purchases';
import { openLegal } from './legal';
import { drawSpendMeter, lockIcon, overLimit, spendGate } from './spendLimitUi';
import { currencyIcon, walletBar } from './currency';
import { gearIcon } from './gearIcon';
import { materialIcon, orbIcon } from './materialIcon';
import type { OrbItemId } from './materialIcon';
import { ORB } from '../data/orb';
import { makeAwaken, makeOrbs, makeReforge, orbOf } from '../meta/orb';
import { coverScreen, services } from './services';
import { confirmGems } from './gemConfirm';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, openModal, textJP, textPX } from './widgets';

type Tab = 'daily' | 'packs' | 'gems' | 'orb';
const TABS: [Tab, string][] = [
  ['daily', '日替わりショップ'],
  ['packs', '強化パック'],
  ['gems', 'ダイヤ'],
  ['orb', 'オーブ'],
];
const RARITY_TIER = { R: 'plain', SR: 'SR', SSR: 'SSR' } as const;
/** ストアの値段（その国の通貨）。一度取れたら使い回す。取れなければ data/shop の円で出す */
let storePrices: Record<string, string> | null = null;

/** ショップの絵（docs/ART_PROMPTS_SHOP.md、tools/shop/convert_shop.py）。無くても動く */
const ICON_KEYS = ['gems_1', 'gems_2', 'gems_3', 'gems_4', 'ad', 'pack', 'coins'] as const;
type ShopIcon = (typeof ICON_KEYS)[number];
const iconKey = (id: ShopIcon) => `shop_${id}`;
const BG_KEY = 'shop_bg';
const KEEPER_KEY = 'shop_keeper';
const BUY_LINES = ['まいどあり！\nまた来てね♪', 'お目が高い！\nそれ、いい品だよ。', 'ありがとう！\n大事に使ってね。'];
const KEEPER_LINES = [
  'いらっしゃい！\n今日の品ぞろえはこちら。',
  'お目が高いねえ。\nどれも掘り出し物だよ！',
  '広告を見てくれたら\nとっておきを出しちゃう♪',
  'ダイヤはいつでも\n大歓迎だよ！',
];

export class ShopScene extends Phaser.Scene {
  private tab: Tab = 'daily';
  private back: { scene: string; data?: object } = { scene: 'Title' };
  private busy = false;
  private day = todayKey();
  /** 前の操作への店主のひとこと（買ったあとなど） */
  private say?: string;
  private keeper?: Phaser.GameObjects.Image;
  private bubble?: Phaser.GameObjects.Container;

  constructor() {
    super('Shop');
  }

  init(data: { offset?: number; tab?: Tab; back?: { scene: string; data?: object }; say?: string }) {
    portraitOffset(this,data.offset??0);
    this.tab = data.tab ?? this.tab ?? 'daily';
    this.say = data.say;
    if (data.back) this.back = data.back;
    this.busy = false;
    this.day = todayKey();
  }

  preload() {
    const add = (key: string, url: string) => !this.textures.exists(key) && this.load.image(key, url);
    add(BG_KEY, 'shop/bg.webp');
    add(KEEPER_KEY, 'shop/keeper.webp');
    for (const id of ICON_KEYS) add(iconKey(id), `sprites/shop/${id}.png`);
    this.load.once('complete', () => {
      for (const k of [BG_KEY, KEEPER_KEY, ...ICON_KEYS.map(iconKey)]) if (this.textures.exists(k)) this.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
    });
  }

  /** ショップの絵のアイコン（中心 x, y・大きさ size）。絵が無ければダイヤ・金貨のアイコンで代える */
  private icon(id: ShopIcon, x: number, y: number, size: number): Phaser.GameObjects.GameObject {
    if (this.textures.exists(iconKey(id))) return this.add.image(x, y, iconKey(id)).setDisplaySize(size, size);
    return this.add.existing(currencyIcon(this, x, y, id === 'coins' ? 'coins' : 'gems', size * 0.8));
  }

  create() {
    fadeIn(this);
    portraitPage(this,shopPage(this.tab));
    services.bg?.setTheme('twilightHighland');
    if (this.textures.exists(BG_KEY)) coverScreen(this, this.add.image(640, 360, BG_KEY));
    const veil = this.add.graphics();
    veil.fillStyle(0x140a1c, this.textures.exists(BG_KEY) ? 0.5 : 0.6).fillRect(-640, -360, 2560, 1440);
    portraitBackdrop(this, 'shop/bg.webp');
    headerBar(this, 'ショップ', '毎日0時に回数と品ぞろえが新しくなる');
    menuDock(this);
    walletBar(this, 1256, 6, { size: 18 });
    TABS.forEach(([id, label], i) => {
      const b = new NeonButton(this, 175 + i * 310, 102, { w: 290, h: 56, label, size: 22, accent: COLORS.yellow, onPress: () => id !== this.tab && this.go(id) }).setName(`shop-tab-${id}`);
      b.setSelected(id === this.tab);
    });
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start(this.back.scene, this.back.data) }).setName('shop-back');
    this.input.keyboard?.on('keydown-ESC', () => !this.busy && this.scene.start(this.back.scene, this.back.data));
    if (this.tab === 'daily') this.drawDaily();
    else if (this.tab === 'packs') this.drawPacks();
    else if (this.tab === 'orb') this.drawOrb();
    else this.drawGems();
    // 本物の購入：受け取ったら演出（受け取りと保存は purchases.ts が先に済ませている）
    const off = onGemsGranted((id, n) => {
      if (!this.sys.isActive()) return;
      this.toast(id === STARTER_PACK.id ? `スターターパックを受け取りました\nダイヤ +${n}・SSR確定召喚券 +${STARTER_PACK.ssrTickets}` : `ダイヤ +${n}`, 0x7fe8ff);
      this.gemBurst(n);
      this.time.delayedCall(1300, () => this.refresh());
    });
    this.events.once('shutdown', off);
    const prov = monetizeProvider();
    if (prov?.prices && !storePrices) {
      void prov.prices().then((p) => {
        if (!Object.keys(p).length) return;
        storePrices = p;
        if (this.sys.isActive() && this.tab === 'gems' && !this.busy) this.refresh();
      });
    }
    (window as unknown as { __shop?: ShopScene }).__shop = this;
  }

  private go(tab: Tab) {
    audio.select();
    this.scene.restart({ tab });
  }

  private refresh(say?: string) {
    persist();
    this.scene.restart({ tab: this.tab, say, offset:portraitOffset(this) });
  }

  private toast(text: string, color: number = COLORS.yellow) {
    if(portraitNotice(this,text,color)) return;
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
    this.drawKeeper(this.say ?? KEEPER_LINES[Number(this.day.replace(/\D/g, '')) % KEEPER_LINES.length], !!this.say);
    items.forEach((it, i) => {
      const x = 36 + (i % 3) * 316;
      const y = 150 + Math.floor(i / 3) * 236;
      const bought = s.bought.includes(it.slot);
      const g = this.add.graphics();
      const tier = it.kind === 'gear' ? RARITY_TIER[it.rarity] : it.currency === 'gems' ? 'SR' : 'plain';
      drawCard(g, x, y, 300, 214, tier, { dim: bought });
      if (it.kind === 'gear') {
        this.add.existing(gearIcon(this, x + 58, y + 82, it.pilot, 84, it.rarity));
        textJP(this, x + 110, y + 20, PILOTS[it.pilot].name, 21, COLORS.text, { wordWrap: { width: 180 } });
        textPX(this, x + 110, y + 54, it.rarity, 18, it.rarity === 'SSR' ? COLORS.yellow : it.rarity === 'SR' ? 0xd77bff : 0x8ac8ff);
        textJP(this, x + 110, y + 82, `主効果 ${mainRangeText(it.pilot)}`, 14, COLORS.dim, { wordWrap: { width: 176 } });
      } else {
        this.add.existing(materialIcon(this, x + 58, y + 82, it.id, 80));
        textJP(this, x + 110, y + 20, MATERIALS[it.id].name, 21, COLORS.text);
        textPX(this, x + 110, y + 54, `×${it.n}`, 24, COLORS.yellow);
        textJP(this, x + 110, y + 90, MATERIALS[it.id].desc, 14, COLORS.dim, { wordWrap: { width: 176 } });
        if (it.currency === 'gems') textJP(this, x + 286, y + 12, '特売', 16, 0x2a1606).setOrigin(1, 0).setBackgroundColor('#ffd84d').setPadding(6, 2, 6, 2);
      }
      const b = new NeonButton(this, x + 150, y + 174, {
        w: 260,
        h: 54,
        label: bought ? '購入済み' : `${it.price}`,
        size: 22,
        accent: it.currency === 'gems' ? 0x7fe8ff : COLORS.yellow,
        onPress: () => it.currency === 'gems'
          ? confirmGems(this, it.kind === 'gear' ? PILOTS[it.pilot].name : MATERIALS[it.id].name + ' ×' + it.n, it.price, () => this.buyDaily(it.slot))
          : this.buyDaily(it.slot),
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
      onPress: () => this.watchAd('daily', () => upgradeDaily(save, this.day) && this.toast('品ぞろえがアップ！'), '特別に、とっておきを\n出しちゃうね！'),
    }).setName('shop-upgrade');
    if (left) up.add(this.icon('ad', -226, 0, 52));
    up.setEnabled(left > 0);
  }

  /** 店主（右側に立つ）と吹き出し */
  private drawKeeper(line: string, react = false) {
    this.keeper = undefined;
    if (this.textures.exists(KEEPER_KEY)) {
      const k = this.add.image(1128, react ? 720 : 724, KEEPER_KEY).setOrigin(0.5, 1).setDisplaySize(366, 488);
      this.keeper = k;
      if (!react) {
        k.setAlpha(0);
        this.tweens.add({ targets: k, alpha: 1, y: 720, duration: 280, ease: 'Sine.Out' });
      }
    }
    const b = this.add.container(1125, 177);
    const g = this.add.graphics();
    g.fillStyle(0xfff6e4, 0.96).fillRoundedRect(-135, -37, 270, 74, 14);
    g.fillTriangle(-15, 35, 9, 35, -7, 55);
    g.lineStyle(2, 0xd8b060, 1).strokeRoundedRect(-135, -37, 270, 74, 14);
    b.add([g, textJP(this, 0, 0, line, 17, 0x2a1606, { align: 'center' }).setOrigin(0.5).setName('keeper-line')]);
    this.bubble = b;
    if(this.scale.height>=this.scale.width){
      // 商品と干渉しない専用の段。リアクションは元の座標のまま動かす。
      if(this.keeper) this.add.container(145,-266,[this.keeper]).setScale(.32);
      b.setPosition(706,-133);
    }
  }

  /** 店主がひとこと言って、ぴょんと跳ねる（日替わりのタブのとき） */
  private keeperSay(line: string) {
    const t = this.bubble?.getByName('keeper-line') as Phaser.GameObjects.Text | undefined;
    if (!t || !this.bubble) return;
    t.setText(line);
    this.bubble.setScale(0.6);
    this.tweens.add({ targets: this.bubble, scale: 1, duration: 260, ease: 'Back.Out' });
    if (this.keeper) this.tweens.add({ targets: this.keeper, y: 698, duration: 140, yoyo: true, repeat: 1, ease: 'Sine.Out' });
  }

  /** ダイヤが画面の真ん中から右上の所持数へ飛んでいく */
  private gemBurst(amount: number) {
    const n = Math.min(20, 5 + Math.floor(amount / 60));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = 60 + (i % 3) * 30;
      const ic = this.add.existing(currencyIcon(this, 640, 400, 'gems', 34)).setDepth(6900).setScale(0.3);
      this.tweens.chain({
        targets: ic,
        tweens: [
          { x: 640 + Math.cos(a) * r, y: 400 + Math.sin(a) * r, scale: 1.1, duration: 260, ease: 'Back.Out' },
          { x: 1110, y: 22, scale: 0.5, duration: 420, delay: 120 + i * 30, ease: 'Cubic.In', onComplete: () => ic.destroy() },
        ],
      });
    }
    this.time.delayedCall(700, () => audio.select());
  }

  private buyDaily(slot: number) {
    if (this.busy) return;
    const r = buyDaily(save, this.day, slot);
    if (!r.ok) return;
    audio.select();
    this.toast(r.gear ? `${PILOTS[r.gear.id].name}（Lv${gearLv(r.gear)}）を手に入れた！\n${[baseText(r.gear), mainText(r.gear)].filter(Boolean).join('・')}\n${r.gear.opts.map((o) => optText(r.gear!, o)).join('・')}` : '購入しました');
    const line = r.gear && gearRarity(r.gear) === 'SSR' ? 'わぁ、極上品だ！\nいい買い物したね！' : BUY_LINES[(save.shop?.bought.length ?? 0) % BUY_LINES.length];
    this.keeperSay(line);
    this.time.delayedCall(900, () => this.refresh(line));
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
      this.icon(p.id === 'pack_coins' ? 'coins' : 'pack', x + 60, y + 108, 84);
      this.bagRow(p.items, x + 112, y + 108, 34);
      const b = new NeonButton(this, x + 175, y + 174, { w: 300, h: 54, label: left ? `${p.price}` : '今日は売り切れ', size: 22, accent: 0x7fe8ff, onPress: () => confirmGems(this,p.name,p.price,()=>this.buyPack(p.id)) }).setName(`shop-pack-${p.id}`);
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

  // ── オーブ（育て切ったキャラの欠片から作る。DECISIONS 419） ──
  private drawOrb() {
    const o = orbOf(save);
    const cards: { id: OrbItemId; name: string; have: string; desc: string; label: string; ok: boolean; act: () => boolean; done: string }[] = [
      {
        id: 'orb',
        name: 'オーブ',
        have: `欠片 ${o.shards} / ${ORB.shardsPerOrb}　オーブ ${o.orbs}`,
        desc: `オーブの欠片${ORB.shardsPerOrb}個でオーブ1つ`,
        label: '欠片をオーブにする',
        ok: o.shards >= ORB.shardsPerOrb,
        act: () => makeOrbs(save) > 0,
        done: 'オーブを作りました',
      },
      {
        id: 'awaken_stone',
        name: '覚醒石',
        have: `持っている数 ${o.awaken}`,
        desc: `オーブ${ORB.orbsPerAwaken}つで1つ。SSRの覚醒で\n同じ英雄の魂1個の代わりになる`,
        label: `オーブ${ORB.orbsPerAwaken}つで作る`,
        ok: o.orbs >= ORB.orbsPerAwaken,
        act: () => makeAwaken(save),
        done: '覚醒石を作りました',
      },
      {
        id: 'reforge_stone',
        name: '錬成石',
        have: `持っている数 ${o.reforge}`,
        desc: `オーブ1つで${ORB.reforgePerOrb}つ。装備の数値を引き直す（${ORB.reforgeCost.values}つ）\nオプションごと引き直す（${ORB.reforgeCost.options}つ）`,
        label: `オーブ1つで${ORB.reforgePerOrb}つ作る`,
        ok: o.orbs >= 1,
        act: () => makeReforge(save),
        done: '錬成石を作りました',
      },
    ];
    cards.forEach((it, i) => {
      const x = 70 + i * 390;
      const y = 150;
      const g = this.add.graphics();
      drawCard(g, x, y, 350, 330, it.id === 'awaken_stone' ? 'SSR' : 'SR', { dim: !it.ok });
      textJP(this, x + 175, y + 16, it.name, 26, COLORS.text).setOrigin(0.5, 0);
      orbIcon(this, x + 175, y + 116, it.id, 96);
      textJP(this, x + 175, y + 176, it.have, 18, COLORS.yellow).setOrigin(0.5, 0);
      textJP(this, x + 175, y + 206, it.desc, 15, COLORS.dim, { align: 'center', lineSpacing: 2 }).setOrigin(0.5, 0);
      const b = new NeonButton(this, x + 175, y + 290, { w: 300, h: 54, label: it.label, size: 20, accent: 0x7fe8ff, onPress: () => {
        if (this.busy || !it.act()) return;
        audio.select();
        persist();
        this.toast(it.done, 0x7fe8ff);
        this.time.delayedCall(600, () => this.refresh());
      } }).setName(`shop-orb-${it.id}`);
      b.setEnabled(it.ok);
    });
    const g = this.add.graphics();
    g.fillStyle(0x140a1c, 0.75).fillRoundedRect(70, 500, 1130, 130, 12);
    const per = (['R', 'SR', 'SSR'] as const).map((r) => `${r} ${ORB.shards[r]}個`).join('・');
    textJP(this, 96, 516, 'オーブの欠片の手に入れ方', 20, COLORS.yellow);
    textJP(
      this,
      96,
      548,
      `赤★6の英雄を再召喚すると、魂を自動でオーブの欠片に変えます（${per}）。\n覚醒石はキャラの覚醒画面、錬成石は装備の詳細で使います。変えるかどうかは設定で切り替えられます。`,
      16,
      COLORS.text,
      { lineSpacing: 6, wordWrap: { width: 1080, useAdvancedWrap: true } },
    );
  }

  // ── ダイヤ（広告・購入） ──
  private drawGems() {
    const s = shopOf(save, this.day);
    const left = AD_GEMS.perDay - s.adGems;
    // 広告でダイヤ（上）とスターターパック（下。買ったら「購入済み」。DECISIONS 421）
    const g = this.add.graphics();
    drawCard(g, 70, 150, 350, 214, 'SR', { dim: left <= 0 });
    textJP(this, 245, 166, '広告を見てダイヤ', 22, COLORS.text).setOrigin(0.5, 0);
    this.icon('ad', 136, 246, 92);
    const plus = textPX(this, 300, 214, `+${AD_GEMS.amount}`, 32, 0x7fe8ff).setOrigin(0.5, 0);
    this.add.existing(currencyIcon(this, 300 - plus.width / 2 - 20, 232, 'gems', 28));
    textJP(this, 290, 262, `今日あと ${left} / ${AD_GEMS.perDay} 回`, 17, left ? COLORS.text : COLORS.dim).setOrigin(0.5, 0);
    const ad = new NeonButton(this, 245, 324, { w: 300, h: 54, label: left ? '広告を見る' : '今日はおしまい', size: 22, accent: 0xff9a40, onPress: () => this.watchAd('gems', () => { const n = claimAdGems(save, this.day); if (n) { this.toast(`ダイヤ +${n}`, 0x7fe8ff); this.gemBurst(n); } }) }).setName('shop-ad');
    ad.setEnabled(left > 0);
    const sp = STARTER_PACK;
    const can = starterAvailable(save);
    const sg = this.add.graphics();
    drawCard(sg, 70, 386, 350, 214, 'SSR', { dim: !can });
    textJP(this, 90, 400, sp.name, 22, COLORS.text);
    textJP(this, 404, 402, '1回だけ', 15, 0x2a1606).setOrigin(1, 0).setBackgroundColor('#ffd84d').setPadding(6, 2, 6, 2);
    this.add.existing(currencyIcon(this, 104, 450, 'gems', 30));
    textPX(this, 124, 450, `${sp.gems}`, 26, 0x7fe8ff).setOrigin(0, 0.5);
    textJP(this, 230, 450, `＋SSR確定召喚券 ${sp.ssrTickets}`, 16, RARITY_COLOR_SSR).setOrigin(0, 0.5);
    textJP(this, 90, 476, '英雄の書3・経験の書（中）6\n強化石20・金貨5000', 15, COLORS.text, { lineSpacing: 2 });
    const sb = new NeonButton(this, 245, 560, { w: 300, h: 54, label: can ? storePrices?.[sp.id] ?? `¥${sp.yen}` : '購入済み', size: 24, accent: COLORS.yellow, onPress: () => this.purchase(sp.id) }).setName('shop-buy-starter');
    sb.setEnabled(can);
    if (can && overLimit(this.day, sp.yen)) lockIcon(this, 120, 556, 30);
    GEM_PRODUCTS.forEach((p, i) => {
      const x = 450 + (i % 2) * 400;
      const y = 150 + Math.floor(i / 2) * 236;
      const first = !s.firstBuy.includes(p.id);
      const cg = this.add.graphics();
      drawCard(cg, x, y, 380, 214, i >= 2 ? 'SSR' : i === 1 ? 'SR' : 'plain');
      this.icon(ICON_KEYS[i] as ShopIcon, x + 66, y + 90, 116);
      textJP(this, x + 130, y + 20, p.name, 22, COLORS.text);
      const total = p.gems * (first ? FIRST_BUY_MULT : 1) + p.bonus;
      textPX(this, x + 130, y + 58, `${total}`, 34, 0x7fe8ff);
      const note = [first ? `はじめては${FIRST_BUY_MULT}倍！` : '', p.bonus ? `おまけ+${p.bonus}` : ''].filter(Boolean).join('　');
      if (note) textJP(this, x + 130, y + 104, note, 16, first ? COLORS.yellow : COLORS.text);
      if (first) textJP(this, x + 364, y + 14, `${FIRST_BUY_MULT}倍`, 16, 0x2a1606).setOrigin(1, 0).setBackgroundColor('#ffd84d').setPadding(6, 2, 6, 2);
      new NeonButton(this, x + 190, y + 174, { w: 320, h: 54, label: storePrices?.[p.id] ?? `¥${p.yen.toLocaleString('ja-JP')}`, size: 24, accent: COLORS.yellow, onPress: () => this.purchase(p.id) }).setName(`shop-buy-${p.id}`);
      // 今月のこりより高い品には鍵（押すと「今月はここまで」。DECISIONS 478）
      if (overLimit(this.day, p.yen)) lockIcon(this, x + 60, y + 170, 30).setName(`shop-lock-${p.id}`);
    });
    // 年齢ごとの月の課金上限：今月のこり（びんとメーター。上限のある年齢だけ）
    drawSpendMeter(this, this.day, 450, 608, 380);
    if (!(MONETIZE.enabled && isNativeApp()) && !monetizeProvider()?.purchase) textJP(this, 1250, 636, 'テスト版：購入しても実際の支払いは発生しません', 15, COLORS.dim).setOrigin(1, 0.5);
    // 有償・無償の内訳と、法律で決まった表示（資金決済法・特定商取引法。DECISIONS 299）
    const paid = paidGems(save);
    textJP(this, 245, 620, `有償 ${paid.toLocaleString('ja-JP')} ／ 無償 ${(save.gems - paid).toLocaleString('ja-JP')}`, 17, COLORS.dim).setOrigin(0.5).setName('shop-paid');
    new NeonButton(this, 680, 676, { w: 300, h: 46, label: '特定商取引法に基づく表記', size: 16, accent: COLORS.dim, onPress: () => openLegal(this, 'tokushoho') }).setName('shop-legal-tokushoho');
    new NeonButton(this, 1000, 676, { w: 300, h: 46, label: '資金決済法に基づく表示', size: 16, accent: COLORS.dim, onPress: () => openLegal(this, 'shikin') }).setName('shop-legal-shikin');
  }

  // ── 広告・購入（差し込み口があればそちら、無ければテストの仮の画面） ──
  private watchAd(placement: string, reward: () => void, say?: string) {
    if (this.busy) return;
    this.busy = true;
    audio.select();
    const done = (ok: boolean) => {
      this.busy = false;
      if (!this.sys.isActive()) return;
      if (ok) {
        noteDaily(save, 'ad');
        reward();
        if (say) this.keeperSay(say);
        this.time.delayedCall(placement === 'gems' ? 1300 : 900, () => this.refresh(say));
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
    portraitPage(this,[band(78,644,195,1085)],root);
    const dim = this.add.rectangle(640, 360, 2560, 1440, 0x050308, 0.94).setInteractive();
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
    const p = storeItem(productId);
    if (!p) return;
    this.busy = true;
    audio.select();
    // 年齢ごとの月の課金上限：年齢（はじめてだけ）→ 今月のこり → 未成年ならおうちの人の確認（DECISIONS 478）
    const hadAge = !!save.shop?.birth;
    spendGate(this, this.day, p.yen, (ok) => {
      if (!ok) {
        this.busy = false;
        // 年齢を決めてからやめたときは、今月のこりのメーターと鍵を出し直す
        if (!hadAge && save.shop?.birth && this.sys.isActive()) this.refresh();
        return;
      }
      this.buyNow(productId);
    });
  }

  private buyNow(productId: string) {
    const p = storeItem(productId);
    if (!p) return;
    const prov = monetizeProvider();
    if (prov?.purchase) {
      // 受け取りは grantPurchase（保存してからストアの取引を終える）。演出は onGemsGranted で
      void prov.purchase(productId, grantPurchase).then(
        () => (this.busy = false),
        () => (this.busy = false),
      );
      return;
    }
    // ストア初期化中・接続失敗時に仮購入でダイヤを付与しない。
    if (MONETIZE.enabled && isNativeApp()) {
      this.busy = false;
      this.toast('ストアに接続できません。少し待ってからお試しください。', 0xffdd88);
      return;
    }
    const done = (ok: boolean) => {
      this.busy = false;
      if (!ok || !this.sys.isActive()) return;
      const n = grantGemProduct(save, this.day, productId);
      persist();
      this.toast(productId === STARTER_PACK.id ? `スターターパックを受け取りました\nダイヤ +${n}・SSR確定召喚券 +${STARTER_PACK.ssrTickets}` : `ダイヤ +${n}`, 0x7fe8ff);
      this.gemBurst(n);
      this.time.delayedCall(1300, () => this.refresh());
    };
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
