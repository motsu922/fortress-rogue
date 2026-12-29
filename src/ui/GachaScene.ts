import { readingPanel } from './readingPanel';
import { portraitBackdrop, portraitPage, grid, band, bottom, summonPage } from './portraitLayout';
import { passiveOf } from '../data/passives';
import { modeOpen } from '../meta/modeUnlock';
import Phaser from 'phaser';
import { heroTypeIcon } from './heroType';
import { weaponIcon } from '../data/icons';
import { menuDock } from './menuDock';
import { Guide, guideCard } from './guide';
import { tutFinish, tutState } from '../meta/tutorial';
import { hasPortrait } from '../data/portraits';
import { portraitInBox, showPortraitFull } from './portrait';
import { audio } from '../audio/audio';
import { Rng } from '../core/rng';
import { FEATURED, GACHA } from '../data/gacha';
import { LINK_BY_ID, LINK_TIER_NAME, linkNoteText } from '../data/links';
import { speedOf } from '../data/turns';
import type { BannerId } from '../data/gacha';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { HERO_LIST, TANKS, weaponDescription, weaponLabel } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { Effects } from '../effects/effects';
import { pull, pullCost, pullWithTicket, setPickup } from '../meta/gacha';
import type { PullResult } from '../meta/gacha';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { RARITY_COLOR } from './SelectScene';
import type { SelectEntry } from './SelectScene';
import { fusionCost } from '../meta/progression';
import { gearIcon } from './gearIcon';
import { effectText, mainShort, gearLv } from '../meta/gear';
import { GEAR_KEY, GEAR_MAIN } from '../data/gear';
import { loadMenuBg, menuBg } from './menuBg';
import { services } from './services';
import { confirmGems } from './gemConfirm';
import { COLORS, NeonButton, drawCard, headerBar, openModal, sectionTitle, sparkles, starRow, textJP, textPX, fadeIn, linkIconRow, zoomArea } from './widgets';
import { atkValue, valleyStats, statSkillText } from './skillInfo';
import { makeValleyHero } from '../data/valleyKit';
import { RED_STAR_SKILL } from '../data/skillLevels';
import { evoName, evolutionPlan, evolutionText, signatureOf } from '../data/evolutions';
import { AWAKEN_ATK, AWAKEN_HP } from '../combat/loadout';
import { walletBar } from './currency';
import { soulIcon } from './soulIcon';
import { inTeam, STAR_MAX, initialStars, soulCount, starLabel } from '../meta/collection';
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
  private drawing = false;
  private skip: (() => void) | null = null;

  constructor() {
    super('Gacha');
  }

  /** 召喚の演出（SummonScene）から戻ったとき：結果の一覧を出す */
  private summary: PullResult[] | null = null;

  /** はじめての案内の召喚を終えて戻ってきた（DECISIONS 260） */
  private tutDone = false;

  init(data: { back?: { scene: string; data?: object }; banner?: BannerId; summary?: PullResult[]; tutDone?: boolean }) {
    this.back = data.back ?? { scene: 'Title' };
    this.drawing = false;
    this.tutDone = !!data.tutDone;
    this.overlay = null;
    this.modal = null;
    this.skip = null;
    this.summary = data.summary ?? null;
  }

  preload() {
    loadMenuBg(this, 'guild');
  }

  create() {
    if (!modeOpen(save, '召喚')) { this.scene.start('Title'); return; }
    audio.preloadSfx('summon_alert');
    fadeIn(this);
    if (!menuBg(this, 'guild')) services.bg?.setTheme('twilightHighland');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.4);
    veil.fillRect(-640, -360, 2560, 1440);
    portraitBackdrop(this);
    this.fx = new Effects(this, 600);
    this.ui = this.add.container(0, 0);
    this.drawUi();
    if (this.summary) this.showSummary(this.summary);
    this.startTutorial();
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    (window as unknown as { __gacha?: GachaScene }).__gacha = this;
  }

  /** はじめての案内：1回引いてみる（ストーリー 1-5 の後。DECISIONS 260） */
  private startTutorial() {
    if (this.tutDone) {
      this.tutDone = false;
      guideCard(this, {
        title: 'はじめての案内：おわり',
        text: '召喚で呼んだ仲間は「編成」で戦いに出せます。\nダイヤは、ストーリーの初クリア・★3・遠征・毎日のミッションで集まります。\nこれで案内はおしまい。1章のボスに挑もう！',
        onOk: () => undefined,
      });
      return;
    }
    if (this.summary || tutState(save, 'gacha') !== 1) return;
    new Guide(this, {
      title: 'はじめての案内：召喚',
      steps: [{ text: '「1回 引く」を押して、新しい仲間を呼ぼう', target: 'pull-1' }],
      done: () => tutState(save, 'gacha') >= 2,
      onDone: () => undefined,
      onSkip: () => {
        tutFinish(save, 'gacha');
        persist();
      },
    });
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

  private toSelect(hero?: SelectEntry['hero']) {
    const data: SelectEntry = this.back.scene === 'Select' ? this.back.data ?? {} : { edit: true };
    this.scene.start('Select', { ...data, hero });
  }

  private drawUi() {
    const u = this.ui;
    u.removeAll(true);
    u.add(headerBar(this, '英雄召喚', '新しい仲間を呼ぶ'));
    u.add(walletBar(this, 1256, 6, { kinds: ['gems'] }));
    u.add(menuDock(this));
    if(this.scale.width>this.scale.height) u.add(textJP(this, 1256, 34, '所持ダイヤ', 16, COLORS.dim).setOrigin(1, 0));

    // 召喚は英雄だけ（装備は敵を倒すと落とす。DECISIONS 130）
    u.add(
      new NeonButton(this, 1090, 100, { w: 260, h: 62, simple: true, label: '提供割合・天井', size: 20, accent: COLORS.dim, onPress: () => this.openRates() }).setName('gacha-rates'),
    );

    const b = this.banner;
    const accent = b === 'pilot' ? COLORS.magenta : COLORS.cyan;
    // 天井まで（見出しの行に）
    const left = GACHA.pity - save.pity[b];
    const pity = this.add.graphics();
    pity.fillStyle(0x100e29, 0.9).fillRoundedRect(30, 70, 480, 58, 9);
    pity.fillStyle(0x514259, 1).fillRoundedRect(47, 112, 446, 7, 3);
    const progress = 446 * Phaser.Math.Clamp(save.pity[b] / GACHA.pity, 0, 1);
    if (progress) pity.fillGradientStyle(0xffac56, 0xffe799, 0xe36740, 0xe6a73d).fillRect(47, 112, progress, 7);
    for (let j = 1; j < 6; j++) pity.fillStyle(0x100e29, 0.8).fillRect(47 + j * 446 / 6, 112, 2, 7);
    u.add(pity);
    u.add(textJP(this, 46, 91, `SSR確定まで あと ${left} 回`, 22, COLORS.yellow).setOrigin(0, 0.5));
    u.add(textJP(this, 310, 92, '目玉の3体は SSR の半分', 16, COLORS.dim).setOrigin(0, 0.5));
    // 自分で選ぶピックアップ（DECISIONS 329）：選んだキャラと同じレアリティが出たら半分の確率でそのキャラ
    const pk = save.pickup ? TANKS[save.pickup] : null;
    u.add(
      new NeonButton(this, 680, 98, {
        w: 300,
        h: 56,
        simple: true, label: pk ? `ピックアップ：${pk.name}` : 'ピックアップを選ぶ',
        sub: pk ? `${pk.rarity} が出たら ${Math.round(GACHA.pickupShare * 100)}% でこのキャラ` : '好きなキャラを出やすく',
        size: pk && pk.name.length > 6 ? 17 : 20,
        accent: pk ? RARITY_COLOR[pk.rarity] : COLORS.green,
        onPress: () => this.openPickup(),
      }).setName('gacha-pickup'),
    );

    // 目玉キャラ3体：立ち絵と性能を大きく（タップで詳細）
    FEATURED.forEach((id, i) => this.drawFeatured(u, id, 228 + i * 412, i));

    // SSR確定召喚券があるときは、ボタンを詰めて券のボタンを出す（DECISIONS 421）
    const tickets = save.ssrTickets ?? 0;
    portraitPage(this,summonPage(tickets,save.gems < pullCost(1)));
    const bw = tickets ? 260 : 300;
    const oneX = tickets ? 425 : 640 - 170;
    const tenX = tickets ? 705 : 640 + 170;

    const one = new NeonButton(this, oneX, 652, {
      w: bw,
      h: 80,
      label: '1回 引く', tapHaptic: false, commitOnUp: true,
      sub: GACHA.freePulls ? '無料（テスト）' : `ダイヤ ${GACHA.costSingle}`,
      size: 26,
      accent,
      onPress: () => confirmGems(this,'英雄召喚　1回',pullCost(1),()=>this.doPull(1)),
    });
    const ten = new NeonButton(this, tenX, 652, {
      w: bw,
      h: 80,
      label: '10連 引く', tapHaptic: false, commitOnUp: true,
      sub: GACHA.freePulls ? '無料（テスト）・SR以上1枠確定' : save.gems >= pullCost(10)
        ? `ダイヤ ${save.gems} → ${save.gems - pullCost(10)}・SR以上確定`
        : `ダイヤ ${GACHA.costTen}・SR以上確定`,
      size: 26,
      accent: COLORS.yellow,
      fill: 0x5a4018,
      onPress: () => confirmGems(this,'英雄召喚　10連',pullCost(10),()=>this.doPull(10)),
    });
    one.setEnabled(save.gems >= pullCost(1)).setName('pull-1');
    ten.setEnabled(save.gems >= pullCost(10)).setName('pull-10');
    u.add([one, ten]);
    if (save.gems >= pullCost(10)) {
      // 10連ボタンをゆっくり光らせる
      const halo = this.add.graphics();
      halo.lineStyle(6, COLORS.yellow, 0.5);
      halo.strokeRoundedRect(tenX - bw / 2 - 6, 652 - 46, bw + 12, 92, 12);
      u.addAt(halo, u.getIndex(ten));
      this.tweens.add({ targets: halo, alpha: 0.1, duration: 900, yoyo: true, repeat: -1 });
    }
    if (save.gems < pullCost(1)) u.add(textJP(this, 640, 700, 'ダイヤが足りません。遠征を踏破すると多く手に入ります。', 16, COLORS.red).setOrigin(0.5, 0));
    u.add(new NeonButton(this, 120, 652, { w: 190, h: 62, simple: true, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.leave() }).setName('gacha-back'));
    if (tickets) {
      const tk = new NeonButton(this, 975, 652, {
        w: 230,
        h: 80,
        label: 'SSR確定召喚', tapHaptic: false, commitOnUp: true,
        sub: `確定券 ${tickets}枚`,
        size: 22,
        accent: RARITY_COLOR.SSR,
        fill: 0x5a1830,
        onPress: () => this.doTicketPull(),
      }).setName('pull-ticket');
      u.add(tk);
    }
    u.add(
      new NeonButton(this, tickets ? 1180 : 1160, 652, {
        w: tickets ? 150 : 190,
        h: 62,
        simple: true, label: '編成へ',
        size: 22,
        accent: COLORS.cyan,
        onPress: () => this.toSelect(),
      }).setName('gacha-select'),
    );
  }

  /** 目玉キャラ1体の大きな札：上に立ち絵、下に名前・性能・固有スキル・連鎖 */
  private drawFeatured(u: Phaser.GameObjects.Container, id: TankId, cx: number, i: number) {
    const t = TANKS[id];
    const cw = 396;
    const top = 136;
    const ch = 466;
    const x0 = cx - cw / 2;
    const g = this.add.graphics();
    drawCard(g, x0, top, cw, ch, 'SSR');
    u.add(g);
    // 立ち絵の透明な所に色違いの星図を敷く。1枚の小さな絵を使い回す。
    const skyKey = 'featured-star-chart';
    if (!this.textures.exists(skyKey)) {
      const cv = document.createElement('canvas');
      cv.width = 388;
      cv.height = 262;
      const ctx = cv.getContext('2d')!;
      const sky = ctx.createRadialGradient(194, 142, 10, 194, 142, 215);
      sky.addColorStop(0, '#fffdeb');
      sky.addColorStop(0.57, '#9baacf');
      sky.addColorStop(1, '#202441');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 388, 262);
      ctx.translate(194, 145);
      ctx.strokeStyle = 'rgba(255,255,255,0.54)';
      for (const radius of [108, 118, 123, 160]) {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffface';
      for (let j = 0; j < 48; j++) {
        ctx.fillRect(-1, 109, 2, j % 4 ? 3 : 8);
        if (j % 4 === 0) {
          ctx.beginPath();
          ctx.moveTo(0, 124);
          ctx.lineTo(9, 133);
          ctx.lineTo(0, 155);
          ctx.lineTo(-9, 133);
          ctx.closePath();
          ctx.stroke();
        }
        ctx.rotate(Math.PI / 24);
      }
      this.textures.addCanvas(skyKey, cv);
    }
    const ph = ch - 84;
    u.add(this.add.image(cx, top + 4 + ph / 2, skyKey).setDisplaySize(cw - 8, ph).setTint([0x70bcff, 0xf798d8, 0xbd9bff][i % 3]));
    // 立ち絵（押すと全画面）。絵の無いキャラはドット絵を大きく
    if (hasPortrait(id)) portraitInBox(this, u, id, x0 + 4, top + 4, cw - 8, ph, { focusY: 0.03, onTap: () => showPortraitFull(this, id) }).setName(`featured-art-${i}`);
    else u.add(unitImage(this, cx, top + ph - 10, id, 0, 5 * PORTRAIT_SCALE));
    // 立ち絵の下を暗くして文字を読みやすく
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x0c0814, 0x0c0814, 0x0c0814, 0x0c0814, 0, 0, 0.92, 0.92);
    shade.fillRect(x0 + 4, top + ph - 70, cw - 8, 70);
    shade.fillStyle(0x151329, 1).fillRect(x0 + 4, top + ph, cw - 8, ch - ph - 5);
    shade.lineStyle(2, 0xf4c979).lineBetween(x0 + 6, top + ph, x0 + cw - 6, top + ph);
    u.add(shade);
    // 自分で指定するピックアップと区別する
    u.add(textPX(this, x0 + cw - 12, top + 14, 'SSR', 18, RARITY_COLOR.SSR).setOrigin(1, 0).setStroke('#1a0e06', 5));
    if (save.tanks[id]) u.add(textJP(this, x0 + cw - 12, top + 40, `魂 ${soulCount(save, id)}個`, 16, COLORS.green).setOrigin(1, 0).setStroke('#1a0e06', 4));
    heroTypeIcon(this, id, x0 + 31, top + 30, 44, u);
    // 名前（立ち絵の下端に重ねる）
    if (t.epithet) u.add(textJP(this, x0 + 16, top + ph - 62, t.epithet, 16, COLORS.text).setStroke('#1a0e06', 4));
    u.add(textJP(this, x0 + 16, top + ph - 40, t.name, 30, RARITY_COLOR.SSR).setStroke('#1a0e06', 6));
    u.add(textJP(this, x0 + cw - 14, top + ph - 30, t.role, 16, COLORS.text).setOrigin(1, 0).setStroke('#1a0e06', 4));
    // 長い紹介文は詳細画面で読む。
    // 押すだけの固有スキルがあればそれ、無ければ★のわざ（名前だけ）
    const sig = t.weapons.find((wid) => WEAPONS[wid].instant) ?? (t.signature && t.weapons.includes(t.signature) ? t.signature : t.weapons[t.weapons.length - 1]);
    u.add(textJP(this, x0 + 24, top + ch - 51, `★ ${weaponLabel(t, sig, WEAPONS[sig].name)}`, 18, COLORS.yellow));
    u.add(textJP(this, x0 + cw - 24, top + ch - 51, '詳しく ▶', 19, COLORS.cyan).setOrigin(1, 0));
    // 札の下端を押すと詳細（立ち絵は全画面）
    const z = this.add.zone(cx, top + ph + (ch - ph) / 2, cw, ch - ph).setInteractive({ useHandCursor: true }).setName(`pickup-${i}`);
    z.on('pointerdown', () => this.openItem('tank', id));
    u.add(z);
  }

  private modal: Modal | null = null;

  /** ピックアップのキャラを選ぶ（手に入る英雄から1人。もう一度押すと外す。DECISIONS 329） */
  private openPickup() {
    if (this.overlay || this.modal) return;
    audio.select();
    const m = openModal(this, 'ピックアップを選ぶ', { w: 1180, h: 660, onClose: () => (this.modal = null) });
    this.modal = m;
    const { c, x, y } = m;
    c.add(textJP(this, x + 40, y + 76, `選んだキャラと同じレアリティが出たら、${Math.round(GACHA.pickupShare * 100)}% の確率でそのキャラになります（SSR の目玉の抽選より先）。`, 17, COLORS.text));
    const order: Rarity[] = ['SSR', 'SR', 'R'];
    const list = [...HERO_LIST].sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity));
    // 立ち絵つきの札を並べる（11列×4段）。絵の無いキャラはドット絵
    const COLS = 11;
    const tw = 96;
    const th = 118;
    const ah = 84;
    portraitPage(this,[band(87,135,64,1216),...grid(88,135,100,124,11,list.length,6),band(631,683,69,1190)],m.root);
    list.forEach((t, i) => {
      const tx = x + 40 + (i % COLS) * (tw + 4);
      const ty = y + 108 + Math.floor(i / COLS) * (th + 6);
      const on = save.pickup === t.id;
      const col = RARITY_COLOR[t.rarity];
      const g = this.add.graphics();
      g.fillStyle(on ? 0x5a4018 : 0x1a1426, 1).fillRoundedRect(tx, ty, tw, th, 8);
      c.add(g);
      if (hasPortrait(t.id)) portraitInBox(this, c, t.id, tx + 3, ty + 3, tw - 6, ah, { focusY: 0.03, zoom: 1.15 });
      else c.add(unitImage(this, tx + tw / 2, ty + ah - 2, t.id, 0, 1.7 * PORTRAIT_SCALE));
      const shade = this.add.graphics();
      shade.fillGradientStyle(0x0c0814, 0x0c0814, 0x0c0814, 0x0c0814, 0, 0, 0.9, 0.9);
      shade.fillRect(tx + 3, ty + ah - 22, tw - 6, 22);
      c.add(shade);
      const nm = textJP(this, tx + tw / 2, ty + ah + 4, t.name, 16, col).setOrigin(0.5, 0).setStroke('#0a0610', 4);
      if (nm.width > tw - 6) nm.setScale((tw - 6) / nm.width);
      c.add(nm);
      if (t.epithet) {
        const ep = textJP(this, tx + tw / 2, ty + ah - 3, t.epithet, 16, COLORS.text).setOrigin(0.5, 1).setStroke('#0a0610', 3);
        if (ep.width > tw - 8) ep.setScale((tw - 8) / ep.width);
        c.add(ep);
      }
      heroTypeIcon(this, t.id, tx + 17, ty + 17, 28, c);
      c.add(textPX(this, tx + 6, ty + 31, t.rarity, 13, col).setStroke('#0a0610', 4));
      const frame = this.add.graphics();
      frame.lineStyle(on ? 4 : 2, on ? COLORS.yellow : col, on ? 1 : 0.8).strokeRoundedRect(tx, ty, tw, th, 8);
      c.add(frame);
      if (on) c.add(textJP(this, tx + tw - 5, ty + 5, '選択中', 16, COLORS.yellow).setOrigin(1, 0).setStroke('#0a0610', 4));
      const hit = this.add
        .rectangle(tx + tw / 2, ty + th / 2, tw, th, 0x000000, 0)
        .setInteractive({ useHandCursor: true })
        .setName(`pickup-${t.id}`)
        .on('pointerover', () => frame.setAlpha(0.6))
        .on('pointerout', () => frame.setAlpha(1))
        .on('pointerdown', () => {
          audio.select();
          setPickup(save, on ? null : t.id);
          persist();
          m.close();
          this.drawUi();
        });
      c.add(hit);
    });
    if (save.pickup) c.add(textJP(this, x + 40, y + 618, '選択中のキャラをもう一度押すと、ピックアップを外します。', 16, COLORS.dim));
  }

  /** 提供割合・天井・重複の説明（大きな文字で） */
  private openRates() {
    if (this.overlay) return;
    audio.select();
    const rows: [string, string, number][] = [
      ['SSR', `${(GACHA.rates.SSR * 100).toFixed(0)}%`, RARITY_COLOR.SSR],
      ['SR', `${(GACHA.rates.SR * 100).toFixed(0)}%`, RARITY_COLOR.SR],
      ['R', `${(GACHA.rates.R * 100).toFixed(0)}%`, RARITY_COLOR.R],
    ];
    const lines = [
      '・10連は SR 以上が1枠確定',
      `・SSR が出たら ${Math.round(GACHA.featuredShare * 100)}% で目玉の3体（${FEATURED.map((f) => TANKS[f].name).join('・')}）のどれか`,
      save.pickup ? `・ピックアップ：${TANKS[save.pickup].name}（${TANKS[save.pickup].rarity} が出たら ${Math.round(GACHA.pickupShare * 100)}% でこのキャラ）` : '・ピックアップ：画面上の「ピックアップを選ぶ」で好きなキャラを1人選ぶと、同じレアリティの半分がそのキャラに',
      `・${GACHA.pity} 回引くと SSR 確定（天井）。今の召喚はあと ${GACHA.pity - save.pity[this.banner]} 回`,
      this.banner === 'tank' ? '・初回は英雄、2回目からはその英雄の魂1個。魂は覚醒に使います。赤★6の再召喚は設定で自動的に欠片にできます。' : '・同じ装備が出ると限界突破（最大 +4）。それ以降は金貨に変わる',
    ];
    if(this.scale.height>=this.scale.width) return readingPanel(this,'提供割合と天井',[
      ['出る確率',rows.map(([r,p])=>r+'　'+p).join('　　')],['おまけ',lines.join('\n\n')],
    ]);
    const m = openModal(this, '提供割合と天井', { w: 900, h: 580, onClose: () => (this.modal = null) });
    this.modal = m;
    const { c, x, y } = m;
    c.add(sectionTitle(this, x + 50, y + 70, '出る確率', 800));
    rows.forEach(([r, p, col], i) => {
      const g = this.add.graphics();
      drawCard(g, x + 60 + i * 265, y + 116, 245, 84, r as Rarity);
      c.add(g);
      c.add(textPX(this, x + 90 + i * 265, y + 140, r, 18, col));
      c.add(textJP(this, x + 280 + i * 265, y + 136, p, 30, COLORS.text).setOrigin(1, 0));
    });
    c.add(sectionTitle(this, x + 50, y + 230, 'おまけ', 800));
    lines.forEach((l, i) => c.add(textJP(this, x + 60, y + 280 + i * 44, l, 22, COLORS.text)));
  }

  /** ピックアップの詳細 */
  private openItem(b: BannerId, id: string) {
    if (this.overlay) return;
    audio.select();
    const isPilot = b === 'pilot';
    if (!isPilot) return this.openHeroInfo(id as TankId);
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
      heroTypeIcon(this, t.id, x + 72, y + 127, 44, c);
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

  /** 英雄の詳細（DECISIONS 420）：左に全身絵とステータス、右は「わざ」「パッシブ・連鎖」「覚醒」のタブ */
  private openHeroInfo(id: TankId, tab: 'skills' | 'trait' | 'awaken' = 'skills') {
    const t = TANKS[id];
    this.modal?.root.destroy(true);
    const m = openModal(this, t.epithet ? `${t.epithet} ${t.name}` : t.name, { w: 1240, h: 680, instant: !!this.modal, onClose: () => (this.modal = null) });
    this.modal = m;
    const { c, x, y } = m;
    // 左：全身絵（押すと全画面）。絵が無ければドット絵
    const lx = x + 30;
    portraitPage(this,[band(72,689,38,425,.61),band(72,689,425,1250)],m.root);
    const aw = 360;
    const ah = 372;
    const g = this.add.graphics();
    drawCard(g, lx, y + 58, aw, ah, t.rarity, hasPortrait(id) ? {} : { pedestal: { x: lx + aw / 2, y: y + 58 + ah - 30, w: 180 } });
    c.add(g);
    if (hasPortrait(id)) {
      portraitInBox(this, c, id, lx + 3, y + 61, aw - 6, ah - 6, { focusY: 0.03, onTap: () => showPortraitFull(this, id) }).setName('hero-info-art');
      c.add(unitImage(this, lx + aw - 50, y + 58 + ah - 12, id, 0, 2.6 * PORTRAIT_SCALE));
      c.add(textJP(this, lx + 8, y + 58 + ah - 8, '押すと拡大', 16, COLORS.text).setOrigin(0, 1).setStroke('#1a0e06', 4));
    } else c.add(unitImage(this, lx + aw / 2, y + 58 + ah - 30, id, 0, 6 * PORTRAIT_SCALE));
    if (t.rarity === 'SSR') sparkles(this, c, lx, y + 58, aw, ah, 0xffe8a8, 4);
    c.add(textPX(this, lx + 59, y + 76, t.rarity, 18, RARITY_COLOR[t.rarity]).setStroke('#1a0e06', 5));
    c.add(textJP(this, lx + aw - 12, y + 70, t.role, 17, COLORS.text).setOrigin(1, 0).setStroke('#1a0e06', 4));
    heroTypeIcon(this, id, lx + 31, y + 86, 42, c);
    c.add(starRow(this, lx + 12, y + 112, initialStars(id), 20));
    // ステータス（召喚画面の札と同じ数字）
    const stats: [string, string][] = [
      ['HP', `${t.maxHp}`],
      ['攻撃', `${atkValue(t.firepower)}`],
      ['防御', `${t.defense ?? 0}`],
      ['移動', `${t.moveRange}`],
      ['素早さ', `${speedOf(t)}`],
    ];
    const sw = aw / stats.length;
    stats.forEach(([k, v], n) => {
      const bx = lx + n * sw;
      const bg = this.add.graphics();
      bg.fillStyle(0x000000, 0.4).fillRoundedRect(bx + 2, y + 440, sw - 4, 58, 6);
      c.add(bg);
      c.add(textJP(this, bx + sw / 2, y + 442, k, 16, COLORS.dim).setOrigin(0.5, 0));
      c.add(textJP(this, bx + sw / 2, y + 464, v, 22, COLORS.text).setOrigin(0.5, 0).setName(`hero-info-stat-${n}`));
    });
    c.add(textJP(this, lx, y + 512, t.description, 15, COLORS.text, { wordWrap: { width: aw, useAdvancedWrap: true }, lineSpacing: 3 }).setMaxLines(5));
    const owned = !!save.tanks[id];
    c.add(textJP(this, lx + aw, y + 650, owned ? '入手済み' : 'まだ持っていない', 17, owned ? COLORS.green : COLORS.dim).setOrigin(1, 1));
    // 右：タブ
    const rx = x + 420;
    const rw = 790;
    const passive = passiveOf(t);
    const tabs: ['skills' | 'trait' | 'awaken', string][] = [
      ['skills', 'わざ'],
      ['trait', passive ? 'パッシブ・コンボ' : 'コンボ'],
      ['awaken', '覚醒'],
    ];
    tabs.forEach(([k, label], n) => {
      const b = new NeonButton(this, rx + 110 + n * 230, y + 84, { w: 210, h: 48, label, size: 20, accent: COLORS.yellow, onPress: () => k !== tab && (audio.select(), this.openHeroInfo(id, k)) }).setName(`hero-info-tab-${k}`);
      b.setSelected(k === tab);
      c.add(b);
    });
    const top = y + 126;
    const bottom = y + 660;
    if (tab === 'skills') {
      // わざ：説明と数値（スキルLv1・入手したときの星）
      const stars = initialStars(id);
      const preview = makeValleyHero(t,{},stars);
      const sig = signatureOf(t);
      const rowH = Math.min(178, (bottom - top) / t.weapons.length);
      t.weapons.forEach((wid, n) => {
        const w = preview.kit!.moves[t.weapons.indexOf(wid)].w;
        const ry = top + n * rowH;
        const bg = this.add.graphics();
        bg.fillStyle(0x000000, 0.3).fillRoundedRect(rx, ry + 4, rw, rowH - 10, 8);
        c.add(bg);
        const isSig = sig === wid;
        const icon = weaponIcon(t, wid);
        const inset = icon && this.textures.exists(icon) ? 104 : 0;
        if (inset && icon) c.add(this.add.image(rx + 58, ry + rowH / 2, icon).setDisplaySize(90, 90).setName(`hero-info-icon-${n}`));
        c.add(textJP(this, rx + inset + 14, ry + 12, `${isSig ? '★ ' : ''}${weaponLabel(t, wid, WEAPONS[wid].name)}`, 21, isSig ? COLORS.yellow : COLORS.text).setName(`hero-info-skill-${n}`));
        if (w.instant) c.add(textJP(this, rx + rw - 14, ry + 14, '押すだけで発動', 16, COLORS.cyan).setOrigin(1, 0));
        const lines = Math.max(1, Math.floor((rowH - 84) / 20));
        c.add(textJP(this, rx + inset + 14, ry + 42, (statSkillText(t.statSkill, wid) ? `${statSkillText(t.statSkill, wid)}\n` : '') + weaponDescription(t, w), 15, COLORS.text, { wordWrap: { width: rw - inset - 28, useAdvancedWrap: true }, lineSpacing: 2 }).setMaxLines(lines));
        const st = valleyStats(preview,t.weapons.indexOf(wid)).join('　');
        c.add(textJP(this, rx + inset + 14, ry + rowH - 34, st, 16, COLORS.green, { wordWrap: { width: rw - inset - 28, useAdvancedWrap: true } }).setMaxLines(1));
      });
      // 全部はタップで大きく読める
      zoomArea(this, c, rx, top, rw, bottom - top, () => ({
        title: `${t.name}のわざ`,
        body: t.weapons
          .map((wid) => {
            const w = preview.kit!.moves[t.weapons.indexOf(wid)].w;
            return `${sig === wid ? '★' : '・'}${weaponLabel(t, wid, WEAPONS[wid].name)}\n${statSkillText(t.statSkill, wid) ? `${statSkillText(t.statSkill, wid)}\n` : ''}${weaponDescription(t, w)}\n${valleyStats(preview,t.weapons.indexOf(wid)).join('　')}`;
          })
          .join('\n\n'),
      }), 'zoom-hero-info-skills');
    } else if (tab === 'trait') {
      if (passive) {
        c.add(sectionTitle(this, rx, top + 10, passive.title, rw, COLORS.yellow));
        c.add(textJP(this, rx + 10, top + 52, passive.text, 19, COLORS.text, { wordWrap: { width: rw - 20, useAdvancedWrap: true }, lineSpacing: 4 }).setName('hero-info-trait'));
      }
      const l = LINK_BY_ID[id];
      const ly = top + (passive ? 170 : 10);
      if (l) {
        const tier = l.awaken ? 'SSR' : l.look ? 'SR' : 'R';
        c.add(sectionTitle(this, rx, ly, `コンボ・${LINK_TIER_NAME[tier]}【${l.name}】`, rw, 0xc0a0ff));
        const row = linkIconRow(this, rx + 10, ly + 66, l, 44, { tags: true });
        c.add(row);
        c.add(textJP(this, rx + 10, ly + 116, linkNoteText(l), 17, COLORS.text, { wordWrap: { width: rw - 20, useAdvancedWrap: true }, lineSpacing: 4 }).setName('hero-info-link'));
      } else {
        c.add(sectionTitle(this, rx, ly, 'コンボ', rw, 0xc0a0ff));
        c.add(textJP(this, rx + 10, ly + 50, 'このキャラにはコンボ効果が無い', 17, COLORS.dim));
      }
    } else {
      const s0 = initialStars(id);
      c.add(sectionTitle(this, rx, top + 10, '覚醒', rw, COLORS.yellow));
      const sr = starRow(this, rx + 10, top + 52, s0, 22);
      c.add(sr);
      c.add(textJP(this, rx + 10 + sr.getBounds().width + 14, top + 50, `入手したときは${starLabel(s0)}。最大は${starLabel(STAR_MAX)}`, 17, COLORS.text));
      c.add(textJP(this, rx + 10, top + 84, `覚醒1回ごとに HP +${Math.round(AWAKEN_HP * 100)}%・攻撃力 +${Math.round(AWAKEN_ATK * 100)}%・スキルポイント +1。同じ英雄の魂を使う${t.rarity === 'SSR' ? '（SSRは覚醒石でも代えられる）' : ''}`, 16, COLORS.dim, { wordWrap: { width: rw - 20, useAdvancedWrap: true } }));
      c.add(sectionTitle(this, rx, top + 150, '赤星で強くなる', rw, 0xff8a7a));
      let ey = top + 190;
      const plan = evolutionPlan(t);
      for (const r of RED_STAR_SKILL) {
        const evo = plan.filter((p) => p.red === r.red);
        const lines = [`★わざの性能 ×${r.mult.toFixed(2)}`, ...evo.map((p) => `${evoName(weaponLabel(t, p.weapon, WEAPONS[p.weapon].name), p.tier)}に進化：${evolutionText(p.weapon, p.tier, plan.some((q) => q.weapon === p.weapon && q.red < p.red),t.id)}`)];
        c.add(textPX(this, rx + 10, ey, `赤★${r.red}`, 18, 0xff8a7a));
        const tx = textJP(this, rx + 90, ey - 2, lines.join('\n'), 16, COLORS.text, { wordWrap: { width: rw - 100, useAdvancedWrap: true }, lineSpacing: 3 }).setName(`hero-info-red-${r.red}`);
        c.add(tx);
        ey += Math.max(30, tx.height) + 14;
      }
      // 赤星で増えない段の進化（あれば）
      for (const p of plan.filter((q) => !RED_STAR_SKILL.some((r) => r.red === q.red))) {
        const tx = textJP(this, rx + 10, ey, `赤★${p.red} ${evoName(weaponLabel(t, p.weapon, WEAPONS[p.weapon].name), p.tier)}に進化：${evolutionText(p.weapon, p.tier,false,t.id)}`, 16, COLORS.text, { wordWrap: { width: rw - 20, useAdvancedWrap: true } });
        c.add(tx);
        ey += tx.height + 10;
      }
      zoomArea(this, c, rx, top + 140, rw, Math.min(bottom, ey) - (top + 140), () => ({
        title: `${t.name}の赤星`,
        body: RED_STAR_SKILL.map((r) => [`赤★${r.red}：★わざの性能 ×${r.mult.toFixed(2)}`, ...plan.filter((p) => p.red === r.red).map((p) => `　${evoName(weaponLabel(t, p.weapon, WEAPONS[p.weapon].name), p.tier)}に進化：${evolutionText(p.weapon, p.tier, plan.some((q) => q.weapon === p.weapon && q.red < p.red),t.id)}`)].join('\n')).join('\n\n'),
      }), 'zoom-hero-info-awaken');
    }
  }

  /** SSR確定召喚券で1回（DECISIONS 421） */
  private doTicketPull() {
    if (this.overlay || this.drawing) return;
    audio.resume();
    const r = pullWithTicket(save, this.rng);
    if (!r) return;
    this.drawing = true;
    persist();
    this.scene.start('Summon', { results: [r], back: { scene: 'Gacha', data: { back: this.back } } });
  }

  private doPull(count: 1 | 10) {
    if (this.overlay || this.drawing) return;
    audio.resume();
    const res = pull(save, this.banner, count, this.rng);
    if (!res) return;
    this.drawing = true;
    const tut = tutState(save, 'gacha') === 1;
    if (tut) tutFinish(save, 'gacha');
    persist();
    // 抽選と保存を済ませてから、祭壇と当選した札を表示する。
    this.scene.start('Summon', { results: res, back: { scene: 'Gacha', data: { back: this.back, ...(tut ? { tutDone: true } : {}) } } });
  }

  /** 結果の一覧（召喚の演出のあと）。カードを押すと操作する英雄が替わる */
  private showSummary(results: PullResult[]) {
    const o = this.add.container(0, 0).setDepth(100);
    this.overlay = o;
    o.add(this.add.rectangle(640, 360, 2560, 1440, 0x0e0804, 0.88).setInteractive());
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
    portraitPage(this,[...(single?[band(105,550,455,825,.75)]:[band(0,55,322,958),...grid(55,56,234,268,5,results.length,2)]),band(597,714,35,756),bottom(band(597,714,756,1245,.72))],o);
    const cw = single ? 300 : 220;
    const ch = single ? 360 : 250;
    if (!single) o.add(textJP(this, 640, 30, '英雄の札をタップして編成・強化・覚醒へ', 21, COLORS.yellow).setOrigin(0.5));
    results.forEach((r, i) => {
      const x = single ? 640 : 172 + (i % 5) * 234;
      const y = single ? 330 : 190 + Math.floor(i / 5) * 268;
      const c = this.makeCard(r, cw, ch).setName('summary-' + i).setData('resultId', r.id);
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
      const focus = this.add.graphics();
      const actions = this.add.container();
      o.add([focus, actions]);
      const choose = (index: number) => {
        const r = results[index];
        const u = save.units.find(unit => unit.tank === r.id);
        if (r.banner !== 'tank' || !u) return;
        const card = cards[index];
        focus.clear().lineStyle(4, 0xffed97).strokeRoundedRect(card.x - cw / 2 - 4, card.y - ch / 2 - 4, cw + 8, ch + 8, 13);
        actions.removeAll(true);
        const title = textJP(this, 60, 652, TANKS[u.tank].name, 24, RARITY_COLOR[r.rarity]).setOrigin(0, 0.5).setName('chosen-hero');
        if (title.width > 240) title.setScale(240 / title.width);
        actions.add(title);
        const owned = inTeam(save, u.uid) >= 0;
        const max = u.stars >= STAR_MAX;
        const souls = soulCount(save, u.tank);
        const go = (action: NonNullable<SelectEntry['hero']>['action']) => this.toSelect({ uid: u.uid, action });
        actions.add(new NeonButton(this, 419, 652, {
          w: 206, h: 72, size: 22, label: owned ? '編成中' : '編成する', accent: COLORS.cyan,
          commitOnUp: true, onPress: () => go('team'),
        }).setName('pull-team').setEnabled(!owned));
        actions.add(new NeonButton(this, 644, 652, {
          w: 206, h: 72, size: 22, label: 'キャラ強化', accent: COLORS.green,
          commitOnUp: true, onPress: () => go('grow'),
        }).setName('pull-grow'));
        actions.add(new NeonButton(this, 876, 652, {
          w: 222, h: 72, size: 22, label: max ? '覚醒は最大' : '覚醒へ', accent: COLORS.yellow,
          sub: max ? `魂 ${souls}個` : `魂 ${souls} / ${fusionCost(u)}個`, subSize: 17,
          commitOnUp: true, onPress: () => go('fusion'),
        }).setName('pull-fusion').setEnabled(!max));
      };
      // 全員を見せてから選択を出す。抽選前や演出中にレア度や新規加入を知らせない。
      const first = results.findIndex(r => r.isNew);
      choose(first < 0 ? 0 : first);
      cards.forEach((card, i) => {
        o.add(this.add.zone(card.x, card.y, cw, ch).setInteractive({ useHandCursor: true })
          .setName(`pick-result-${i}`).on('pointerup', (p: Phaser.Input.Pointer) => {
            if (!p.wasCanceled && p.getDistance() < 18) choose(i);
          }));
      });
      const ok = new NeonButton(this, 1124, 652, {
        w: 200,
        h: 72, commitOnUp: true,
        label: 'OK', tapHaptic: false,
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
      // 一覧の札は下の操作対象を選ぶ。一枚絵はキャラ強化から拡大できる。
      portraitInBox(this, c, r.id as TankId, -w / 2 + 6, -h / 2 + 6, w - 12, h * (big ? 0.52 : 0.5), { focusY: 0.03 });
    } else c.add(unitImage(this, 0, -h * 0.06, r.id as TankId, 0, (big ? 5 : 3) * PORTRAIT_SCALE));
    c.add(textPX(this, -w / 2 + (isPilot ? 12 : big ? 72 : 47), -h / 2 + (isPilot ? 10 : big ? 25 : 15), RARITY_LABEL[r.rarity], big ? 18 : 13, col).setStroke('#1a0e06', 4));
    c.add(textJP(this, 0, h * 0.14, name, big ? 26 : 17, col).setOrigin(0.5, 0));
    if (!isPilot) {
      heroTypeIcon(this, r.id as TankId, -w / 2 + (big ? 38 : 26), -h / 2 + (big ? 38 : 26), big ? 54 : 34, c);
      const sr = starRow(this, 0, h * 0.14 - (big ? 34 : 26), initialStars(r.id as TankId), big ? 22 : 15);
      sr.x = -sr.getBounds().width / 2;
      c.add(sr);
    }
    const subT = textJP(this, 0, h * 0.14 + (big ? 36 : 26), sub, big || !r.gear ? 16 : 15, COLORS.dim).setOrigin(0.5, 0);
    if (subT.width > w - 22) subT.setScale((w - 22) / subT.width);
    c.add(subT);
    let tag = '';
    let tagCol: number = COLORS.text;
    if (r.isNew) {
      tag = 'NEW!';
      tagCol = COLORS.yellow;
    } else if (r.orbShards) {
      tag = `魂 → オーブの欠片 +${r.orbShards}`;
      tagCol = COLORS.cyan;
    } else if (r.gear) {
      tag = `${r.owned}個目`;
      tagCol = COLORS.green;
    } else if (r.soulTotal !== undefined) {
      tag = `魂 +1　所持 ${r.soulTotal}個`;
      tagCol = COLORS.cyan;
      c.add(soulIcon(this, w / 2 - (big ? 40 : 26), -h / 2 + (big ? 56 : 38), big ? 62 : 40));
    } else if (r.limitBreak !== null) {
      tag = `限界突破 +${r.limitBreak}`;
      tagCol = COLORS.green;
    } else {
      tag = `+${r.refund} 金貨`;
      tagCol = COLORS.cyan;
    }
    const isPx = /^[\x20-\x7e]+$/.test(tag);
    const result = (isPx ? textPX : textJP)(this, 0, h / 2 - (big ? 40 : 30), tag, isPx ? (big ? 16 : 12) : big ? 20 : 16, tagCol).setOrigin(0.5, 0);
    if (result.width > w - 22) result.setScale((w - 22) / result.width, 1);
    c.add(result.setName('pull-reward'));
    // 装備：この個体の数値（名前の下に主効果・追加効果の数。レアリティは個体の強さ）
    if (r.gear) {
      c.add(textJP(this, 0, h * 0.14 + (big ? 62 : 44), `Lv${gearLv(r.gear)}  ${mainShort(r.gear)}  ＋${r.gear.opts.length}`, big ? 20 : 15, COLORS.green).setOrigin(0.5, 0));
    }
    if (r.pity) c.add(textPX(this, w / 2 - 10, -h / 2 + 12, 'PITY', 12, COLORS.yellow).setOrigin(1, 0));
    return c;
  }
}
