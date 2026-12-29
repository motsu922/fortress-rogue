import { portraitBackdrop, portraitPage, band, grid } from './portraitLayout';
import { passiveOf } from '../data/passives';
import { modeOpen } from '../meta/modeUnlock';
import Phaser from 'phaser';
import { heroTypeIcon } from './heroType';
import { menuDock, uiIconOr } from './menuDock';
import { NODE_UI_ICON } from './infoVisual';
import { CURRENCY_COLOR, currencyIcon } from './currency';
import { audio } from '../audio/audio';
import { BLESSINGS } from '../data/blessings';
import type { BlessingId } from '../data/blessings';
import { RELICS } from '../data/relics';
import type { RelicId } from '../data/relics';
import { TANKS } from '../data/tanks';
import { playExpeditionValley } from './expeditionValley';
import { applyBattleResult, applyRest, applyTreasure, bankedGems, bankedGold, clearBonus, battleFor, buy, canBuy, canChoose, canHoldRelic, chooseBlessing, chooseRelic, EVENTS, kindLabel, leaveShop, newRun, openEvent, openShop, reachable, resolveEvent, shopItemLabel } from '../meta/expedition';
import type { MapNode, NodeKind, RunState } from '../meta/expedition';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { loadMenuBg, menuBg } from './menuBg';
import { services } from './services';
import { COLORS, GOLD, NeonButton, diamond, drawBar, drawCard, headerBar, openModal, panel, sectionTitle, textJP, textPX, fadeIn } from './widgets';
import type { Modal } from './widgets';
import { PILOTS } from '../data/pilots';
import { slotGearBonuses, slotGearMods } from '../meta/collection';
import { bonusSummary } from '../meta/gear';
import { eventArt, framedArt, hasNodeIcon, loadExpeditionIcons, modalBackdrop, nodeArt, nodeIcon, relicIcon } from './expeditionArt';
import { loadStageFrames } from './storyArt';
import { parchmentKey } from './parchment';
import { CHEST_COLOR, CHEST_NAME, CHEST_TIERS, EXPEDITION_REWARDS } from '../data/expeditionRewards';
import type { ChestContents } from '../data/expeditionRewards';
import { chestGearLv, chestOdds, featuredLegend, freshRewardState, grantClearReward, legendOdds, nextRewardState, rollClearReward } from '../meta/expeditionRewards';
import type { ClearReward } from '../meta/expeditionRewards';
import { todayKey } from '../meta/shop';
import type { ShopBag } from '../data/shop';
import { gearIcon } from './gearIcon';
import { rewardRow } from './rewardRow';

export interface ExpeditionResult {
  nodeId: number;
  win: boolean;
  hp: { member: number; ratio: number }[];
}

const KIND_TEXT: Record<NodeKind, string> = {
  battle: '魔物の群れと戦う。勝つと金貨と、祝福を1つ選べる。HPは次の戦闘へ持ち越す。',
  elite: '強い魔物（4体）と戦う。手ごわいが、金貨が多く、秘宝を1つ選べる。',
  rest: '焚き火で休む。全員のHPが回復し、倒れた仲間も立ち上がる。',
  treasure: '宝箱を開ける。金貨と、秘宝を1つ選べる。',
  shop: '旅の商人。遠征の金貨で回復薬・復活の薬・祝福・秘宝を買える。',
  event: '何かが起きる。選んだ答えで、良いことも悪いことも起きる。',
  boss: '深度の主（大型ボス）との決戦。倒せば遠征は踏破。',
};
const KIND_COLOR: Record<NodeKind, number> = { battle: 0xb8a07a, elite: 0xe85a4a, rest: 0x8ad860, treasure: 0xffd870, shop: 0x6ab0ff, event: 0xf2e8f6, boss: 0xd060ff };

/**
 * 遠征の地図：道を選んで進む。戦闘マスは今の戦闘をそのまま使い、HPは持ち越す。
 * 進行（RunState）は保存データに入れておくので、途中でやめても続きから遊べる。
 */
export class ExpeditionScene extends Phaser.Scene {
  private result: ExpeditionResult | null = null;
  private modal: Modal | null = null;
  constructor() {
    super('Expedition');
  }

  preload() {
    loadMenuBg(this, 'camp');
    loadStageFrames(this, false);
    loadExpeditionIcons(this);
  }

  init(data: { result?: ExpeditionResult }) {
    this.result = data?.result ?? null;
    this.modal = null;
    // Phaser は data なしで start / restart すると前回の data を使い回す。前の遠征の戦闘結果が
    // 新しい遠征に入って「進めないマス」で止まらないよう、受け取ったら消す（DECISIONS 467）
    this.sys.settings.data = {};
  }

  private get run(): RunState {
    return save.run!;
  }
  private set run(r: RunState) {
    save.run = r;
    persist();
  }

  create() {
    if (!modeOpen(save, '遠征')) { this.scene.start('Title'); return; }
    fadeIn(this);
    if (!menuBg(this, 'camp')) services.bg?.setTheme('twilightHighland');
    if (!save.run) {
      const seed = Math.floor(Math.random() * 1e9) >>> 0;
      this.run = newRun(seed, save.team.map((t) => ({ tankId: t.tank, pilotId: t.pilot, unitUid: t.unit, gearMods: slotGearMods(save, t) })), 1 + (save.expeditionsCleared ?? 0));
    }
    if (this.result) {
      const r = this.result;
      this.result = null;
      this.run = applyBattleResult(this.run, r);
    }
    const veil = this.add.graphics();
    veil.fillStyle(0x0e0a16, 0.35);
    veil.fillRect(-640, -360, 2560, 1440);
    const run = this.run;
    portraitBackdrop(this, 'ui/menu_bg_camp.webp');
    headerBar(this, `遠征 ─ 深度 ${run.depth}`);
    menuDock(this);
    // 遠征の金貨：金貨のアイコン＋数（DECISIONS 681）
    const goldT = textPX(this, 1256, 6, `${run.gold}`, 18, COLORS.yellow).setOrigin(1, 0).setName('exp-gold');
    currencyIcon(this, goldT.x - goldT.width - 16, 6 + goldT.height / 2, 'coins', 26);
    textJP(this, 1256, 34, '遠征の金貨', 16, COLORS.dim).setOrigin(1, 0);
    if (!run.over) this.drawFeaturedBadge();
    // 直前の知らせ（地図の上の巻物）
    const lg = this.add.graphics();
    const logWidth = run.over ? 930 : 580;
    drawCard(lg, 330, 70, logWidth, 50, 'plain');
    const log = textJP(this, 330 + logWidth / 2, 95, run.log, 19, COLORS.text).setOrigin(0.5).setName('log');
    if (log.width > logWidth - 24) log.setScale((logWidth - 24) / log.width, 1);

    this.drawParty();
    this.drawMap();

    new NeonButton(this, 112, 676, { w: 196, h: 62, label: '冒険へ', sub: '続きはあとで', size: 20, accent: COLORS.dim, onPress: () => this.scene.start('Title') }).setName('exp-title');
    new NeonButton(this, 322, 676, {
      w: 196,
      h: 62,
      label: '撤退する',
      sub: '金貨の半分・ダイヤ少し',
      size: 20,
      accent: COLORS.magenta,
      commitOnUp: true,
      onPress: () => this.confirmRetreat(),
    }).setName('exp-retreat');

    if (run.relicPick) this.showRelicChoices(run.relicPick.choices, !!run.relicPick.bought);
    else if (run.pending) this.showChoices(run.pending.choices);
    else if (run.shop) this.showShop();
    else if (run.event) this.showEvent();
    else if (run.over) this.showEnd();
    else if (run.current === null && !run.briefed) this.showDeparture();
    audio.playTitleBgm();
  }

  private confirmRetreat() {
    if (this.run.over || this.modal) return;
    const m = this.modal = openModal(this, '遠征を切り上げますか？', {
      w: 750, h: 346, onClose: () => (this.modal = null),
    });
    m.c.add(textJP(this, 640, 298, `持ち帰る報酬　金貨 ${bankedGold(this.run)}　ダイヤ ${bankedGems(this.run)}`, 25, COLORS.yellow).setOrigin(0.5));
    m.c.add(textJP(this, 640, 363, 'この遠征と連続踏破が終了します。\nあとで続けるには「タイトルへ」を選んでください。', 20, COLORS.text, { align: 'center', lineSpacing: 6 }).setOrigin(0.5));
    m.c.add(new NeonButton(this, 477, 462, { w: 288, h: 70, label: '地図に戻る', size: 23,
      onPress: () => m.close() }).setName('retreat-cancel'));
    m.c.add(new NeonButton(this, 803, 462, { w: 288, h: 70, label: '撤退して帰還', size: 23, accent: COLORS.magenta, commitOnUp: true,
      onPress: () => {
        this.run = { ...this.run, over: 'defeat', pending: null, log: '遠征を切り上げて引き返した。' };
        this.scene.restart();
      } }).setName('retreat-confirm'));
  }

  private drawParty() {
    const run = this.run;
    panel(this, 12, 70, 300, 570, COLORS.line, 0.9);
    textJP(this, 30, 84, 'パーティ（タップで詳細）', 16, COLORS.dim);
    run.party.forEach((m, i) => {
      const y = 112 + i * 128;
      const def = TANKS[m.tankId];
      const g = this.add.graphics();
      drawCard(g, 24, y, 276, 118, m.hp > 0 ? def.rarity : 'plain', { dim: m.hp <= 0, pedestal: { x: 74, y: y + 108, w: 80 } });
      const img = unitImage(this, 74, y + 108, m.tankId, 0, 2 * PORTRAIT_SCALE);
      if (m.hp <= 0) img.setTint(0x403848).setAlpha(0.6);
      heroTypeIcon(this, def.id, 46, y + 23, 34);
      textJP(this, 126, y + 14, def.name, 19, m.hp > 0 ? COLORS.text : COLORS.dim);
      const bar = this.add.graphics();
      drawBar(bar, 126, y + 50, 160, 18, m.hp, m.hp > 0.5 ? COLORS.green : m.hp > 0.2 ? COLORS.yellow : COLORS.red);
      textJP(this, 286, y + 76, m.hp > 0 ? `HP ${Math.round(m.hp * 100)}%` : '戦闘不能', 18, m.hp > 0 ? COLORS.text : COLORS.red).setOrigin(1, 0);
      // 秘宝（DECISIONS 463）
      (m.relics ?? []).forEach((id, k) => {
        const ic = relicIcon(this, 142 + k * 34, y + 100, id, 32);
        if (m.hp <= 0 && ic instanceof Phaser.GameObjects.Image) ic.setTint(0x605870);
      });
      this.add.zone(162, y + 59, 276, 118).setInteractive({ useHandCursor: true }).setName(`member-${i}`).on('pointerdown', () => this.openMember(i));
    });
    // 祝福：数だけ出し、タップで一覧
    const n = run.blessings.length;
    new NeonButton(this, 162, 566, {
      w: 276,
      h: 74,
      label: `祝福 ${n}個`,
      sub: n ? 'タップで一覧' : '戦闘に勝つと選べる',
      size: 24,
      accent: COLORS.yellow,
      onPress: () => this.openBlessings(),
    }).setName('exp-blessings');
  }

  private openMember(i: number) {
    audio.select();
    const m = this.run.party[i];
    const def = TANKS[m.tankId];
    const relics = m.relics ?? [];
    this.modal = openModal(this, def.name, { w: 900, h: relics.length ? 480 + 40 + relics.length * 52 : 480, onClose: () => (this.modal = null) });
    const { c, x, y } = this.modal;
    const g = this.add.graphics();
    drawCard(g, x + 40, y + 70, 300, 360, def.rarity, { pedestal: { x: x + 190, y: y + 400, w: 180 } });
    c.add(g);
    c.add(unitImage(this, x + 190, y + 400, m.tankId, 0, 5.5 * PORTRAIT_SCALE));
    const rx = x + 380;
    heroTypeIcon(this, def.id, x + 74, y + 104, 48, c);
    c.add(textJP(this, rx, y + 76, def.role, 20, COLORS.dim));
    const bar = this.add.graphics();
    drawBar(bar, rx, y + 130, 460, 30, m.hp, m.hp > 0.5 ? COLORS.green : m.hp > 0.2 ? COLORS.yellow : COLORS.red);
    c.add(bar);
    c.add(textJP(this, rx, y + 170, m.hp > 0 ? `HP ${Math.round(m.hp * 100)}%（最大 ${def.maxHp}）` : '戦闘不能（休息か復活の薬で立ち上がる）', 22, m.hp > 0 ? COLORS.text : COLORS.red));
    c.add(sectionTitle(this, rx, y + 230, '装備（武器・防具・装飾品の合計）', 460));
    // 今の装備（編成の枠で付け替えた物がそのまま次の戦闘に出る。DECISIONS 308）
    const slot = m.unitUid ? save.team.find((t) => t.unit === m.unitUid) : undefined;
    const p = m.pilotId ? PILOTS[m.pilotId] : null;
    const eff = slot ? bonusSummary(slotGearBonuses(save, slot)) : p ? [p.skillText] : [];
    c.add(textJP(this, rx + 10, y + 276, eff.length ? eff.join('・') : 'なし', 17, eff.length ? COLORS.green : COLORS.dim, { wordWrap: { width: 450, useAdvancedWrap: true } }));
    const hero = save.units.find(u => u.uid === m.unitUid) ?? save.units.find(u => u.tank === m.tankId);
    const passive = passiveOf(def, hero?.skills.passive);
    if (passive) {
      c.add(sectionTitle(this, rx, y + 340, passive.title, 460));
      c.add(textJP(this, rx + 10, y + 384, passive.text, 18, COLORS.text, { wordWrap: { width: 450, useAdvancedWrap: true } }));
    }
    if (relics.length) {
      c.add(sectionTitle(this, x + 40, y + 470, '秘宝', 820));
      relics.forEach((id, k) => {
        c.add(relicIcon(this, x + 72, y + 524 + k * 52, id, 46));
        c.add(textJP(this, x + 104, y + 512 + k * 52, `${RELICS[id].name}：${RELICS[id].text}`, 18, 0xd8a0ff, { wordWrap: { width: 750, useAdvancedWrap: true } }));
      });
    }
  }

  private openBlessings() {
    const run = this.run;
    this.modal = openModal(this, `祝福（${run.blessings.length}）`, { w: 1000, h: 600, onClose: () => (this.modal = null) });
    const { c, x, y } = this.modal;
    const counts = new Map<BlessingId, number>();
    for (const b of run.blessings) counts.set(b, (counts.get(b) ?? 0) + 1);
    if (counts.size === 0) {
      c.add(textJP(this, 640, y + 280, 'まだ祝福はない。\n戦闘に勝つか宝箱を開けると、3つから1つ選べる。', 24, COLORS.dim, { align: 'center' }).setOrigin(0.5));
      return;
    }
    [...counts.entries()].slice(0, 12).forEach(([id, n], i) => {
      const bx = x + 40 + (i % 2) * 470;
      const by = y + 70 + Math.floor(i / 2) * 84;
      const g = this.add.graphics();
      drawCard(g, bx, by, 450, 74, 'SR');
      c.add(g);
      c.add(textJP(this, bx + 16, by + 8, `${BLESSINGS[id].name}${n > 1 ? `  ×${n}` : ''}`, 21, COLORS.yellow));
      c.add(textJP(this, bx + 16, by + 40, BLESSINGS[id].text, 16, COLORS.text));
    });
  }

  private nodePos(n: MapNode) {
    const floors = Math.max(...this.run.nodes.map((x) => x.floor));
    const sameFloor = this.run.nodes.filter((x) => x.floor === n.floor).length;
    const x = 380 + (n.floor * (1210 - 380)) / floors;
    const y = 350 + (n.lane - (sameFloor - 1) / 2) * 150;
    return { x, y };
  }

  private drawMap() {
    const run = this.run;
    const open = new Set(reachable(run));
    const art = hasNodeIcon(this, 'battle');
    // 古い地図の紙を敷く（DECISIONS 469）
    if (art) {
      const mw = 944;
      const mh = 506;
      this.add.image(326 + mw / 2, 126 + mh / 2, parchmentKey(this, mw, mh)).setDisplaySize(mw, mh);
    }
    const g = this.add.graphics();
    // 道（紙の上では墨色、歩いた道は金、次に進める道は赤い墨）
    const INK = { walked: GOLD, next: art ? 0xa8281a : 0xf2e8f6, rest: art ? 0x6a4a28 : 0x6a5a80 };
    const road = (a: { x: number; y: number }, b: { x: number; y: number }, walked: boolean, next: boolean) => {
      const w = walked ? 5 : next ? 4 : 2;
      if (art && (walked || next)) {
        g.lineStyle(w + 3, 0x2a1808, 0.55);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
      g.lineStyle(w, walked ? INK.walked : next ? INK.next : INK.rest, walked || next ? 1 : art ? 0.55 : 0.6);
      g.lineBetween(a.x, a.y, b.x, b.y);
    };
    for (const n of run.nodes) {
      const a = this.nodePos(n);
      for (const id of n.next) {
        const b = this.nodePos(run.nodes[id]);
        road(a, b, run.visited.includes(n.id) && run.visited.includes(id), run.current === n.id && open.has(id));
      }
    }
    // 出発点
    const start = { x: 320, y: 350 };
    if (art) {
      g.fillStyle(0x2a1808, 0.8).fillCircle(start.x + 22, start.y, 9);
      g.fillStyle(GOLD, 1).fillCircle(start.x + 22, start.y, 6);
      start.x += 22;
    }
    for (const n of run.nodes.filter((x) => x.floor === 0)) road(start, this.nodePos(n), false, run.current === null);
    // マス
    for (const n of run.nodes) {
      const { x, y } = this.nodePos(n);
      const visited = run.visited.includes(n.id);
      const here = run.current === n.id;
      const can = open.has(n.id);
      const r = n.kind === 'boss' ? 44 : 32;
      const c = KIND_COLOR[n.kind];
      const ng = this.add.graphics();
      if (art) {
        // マスの種類の絵。済んだマスは色を落とす
        ng.fillStyle(0x2a1808, 0.35).fillCircle(x + 3, y + 5, r + 2);
        const size = n.kind === 'boss' ? r * 2.6 : r * 2.25;
        const ic = nodeIcon(this, x, y, n.kind, size)!;
        if (visited && !here) ic.setTint(0x8a7a6a).setAlpha(0.7);
        if (here) {
          ng.lineStyle(5, GOLD, 1).strokeCircle(x, y, r + 7);
          ng.fillStyle(GOLD, 1);
          diamond(ng, x, y - r - 18, 8);
        }
        textJP(this, x, y + r + 8, kindLabel(n.kind), 16, visited && !here ? 0x6a5a48 : 0x2a1808)
          .setOrigin(0.5, 0)
          .setFontStyle('bold')
          .setStroke('#f3e2b8', 4);
      } else {
        // 光の輪・宝石のような丸（上が明るい）
        if (can || n.kind === 'boss') {
          ng.fillStyle(c, 0.16);
          ng.fillCircle(x, y, r + 12);
        }
        ng.fillStyle(0x000000, 0.45);
        ng.fillCircle(x + 2, y + 4, r);
        ng.fillStyle(visited ? 0x241e30 : 0x2a2040, 1);
        ng.fillCircle(x, y, r);
        ng.fillStyle(c, visited && !here ? 0.06 : 0.18);
        ng.fillCircle(x, y - r * 0.2, r * 0.8);
        ng.fillStyle(0xffffff, 0.1);
        ng.fillEllipse(x, y - r * 0.5, r * 1.1, r * 0.5);
        // 枠線の代わりに、種類の色の淡い光を下に敷く（色分けはそのまま）
        ng.fillStyle(here ? GOLD : c, visited && !here ? 0.12 : 0.3);
        ng.fillCircle(x, y, r + 5);
        ng.fillStyle(visited ? 0x241e30 : 0x2a2040, 1);
        ng.fillCircle(x, y, r - 1);
        ng.fillStyle(c, visited && !here ? 0.06 : 0.2);
        ng.fillCircle(x, y - r * 0.2, r * 0.75);
        if (here) {
          ng.fillStyle(GOLD, 1);
          diamond(ng, x, y - r - 12, 7);
        }
        // 漢字1文字の代わりにアイコン（DECISIONS 681）
        const ic = uiIconOr(this, NODE_UI_ICON[n.kind], x, y, n.kind === 'boss' ? 60 : 44);
        if (visited && !here) ic.setAlpha(0.5);
        textJP(this, x, y + r + 6, kindLabel(n.kind), 16, COLORS.text).setOrigin(0.5, 0).setStroke('#1a0e06', 3);
      }
      if (can) {
        const rr = art ? r + 9 : r + 6;
        if (art) this.add.circle(x, y, rr).setStrokeStyle(6, 0x2a1808, 0.45);
        const ring = this.add.circle(x, y, rr).setStrokeStyle(3, art ? 0xfff4c8 : 0xf2e8f6, 1);
        this.tweens.add({ targets: ring, scale: 1.18, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
        const z = this.add.zone(x, y, r * 2 + 36, r * 2 + 36).setInteractive({ useHandCursor: true }).setName(`node-${n.id}`);
        z.on('pointerdown', () => this.openNode(n));
      }
    }
  }

  /** マスの説明を出し、「進む」で入る */
  private openNode(n: MapNode) {
    if (this.modal) return;
    audio.resume();
    audio.select();
    const art = hasNodeIcon(this, n.kind);
    this.modal = art
      ? openModal(this, kindLabel(n.kind), { w: 960, h: 470, onClose: () => (this.modal = null) })
      : openModal(this, kindLabel(n.kind), { w: 820, h: 440, onClose: () => (this.modal = null) });
    const { c, x, y } = this.modal;
    const col = KIND_COLOR[n.kind];
    // マスの絵 → 説明・敵情報 → 決定。ボタンだけ独立させて押せる幅を確保。
    portraitPage(this,art?[
      band(y+55,y+377,x+12,x+510),band(y+54,y+340,x+510,x+950),
      band(y+355,y+448,x+563,x+885,.73),
    ]:[
      band(y+85,y+298,x+24,x+236,.48),band(y+50,y+317,x+240,x+810),
      band(y+322,y+418,477,803,.73),
    ],this.modal.root);
    // 文の左端・幅
    let tx = x + 250;
    let tw = 530;
    if (art) {
      // マスの一枚絵を飾り絵の枠に入れ、左下に種類のアイコン（DECISIONS 469）
      framedArt(this, c, nodeArt(n.kind, n.id, this.run.depth), x + 34, y + 74, 460, 259, n.kind === 'boss');
      c.add(nodeIcon(this, x + 74, y + 318, n.kind, n.kind === 'boss' ? 104 : 92)!);
      tx = x + 524;
      tw = 400;
    } else {
      const g = this.add.graphics();
      g.fillStyle(col, 0.18);
      g.fillCircle(x + 130, y + 190, 84);
      g.fillStyle(col, 0.3);
      g.fillCircle(x + 130, y + 190, 66);
      c.add(g);
      c.add(uiIconOr(this, NODE_UI_ICON[n.kind], x + 130, y + 190, 100));
    }
    c.add(textJP(this, tx, y + 90, KIND_TEXT[n.kind], 22, COLORS.text, { wordWrap: { width: tw, useAdvancedWrap: true }, lineSpacing: 6 }));
    if (n.kind === 'battle' || n.kind === 'elite' || n.kind === 'boss') {
      const b = battleFor(this.run, n.id);
      const diff = { easy: 'やさしい', normal: 'ふつう', hard: 'むずかしい' }[b.difficulty];
      c.add(textJP(this, tx, y + (art ? 250 : 230), `敵 ${n.kind === 'boss' ? '大型ボス＋手下2体' : b.rivals.length ? `ライバル冒険者${b.rivals.length}人＋魔物${b.enemyCount - b.rivals.length}体` : `${b.enemyCount}体`}・${diff}`, 22, COLORS.yellow, { wordWrap: { width: tw, useAdvancedWrap: true } }));
    }
    c.add(
      new NeonButton(this, art ? x + 724 : 640, art ? y + 400 : y + 370, {
        w: 300,
        h: 70,
        label: '進む',
        size: 28,
        accent: col,
        onPress: () => {
          this.modal?.root.destroy(true);
          this.modal = null;
          this.enter(n);
        },
      }).setName('node-go'),
    );
  }

  private enter(n: MapNode) {
    audio.resume();
    audio.select();
    const run = this.run;
    if (n.kind === 'rest') {
      this.run = applyRest(run, n.id);
      this.scene.restart();
      return;
    }
    if (n.kind === 'treasure') {
      this.run = applyTreasure(run, n.id);
      this.scene.restart();
      return;
    }
    if (n.kind === 'shop') {
      this.run = openShop(run, n.id);
      this.scene.restart();
      return;
    }
    if (n.kind === 'event') {
      this.run = openEvent(run, n.id);
      this.scene.restart();
      return;
    }
    // 戦闘は見下ろし戦闘。終わったらその画面で次の分かれ道を選んで続ける（DECISIONS 716）
    void playExpeditionValley(this, n.id);
  }

  private showChoices(choices: BlessingId[]) {
    const { c,root } = openModal(this, '祝福を1つ選ぶ', { w: 1060, h: 560, closable: false });
    portraitPage(this,[band(96,171,300,980),...grid(190,198,300,312,3,choices.length),band(511,610,485,795,.66)],root);
    c.add(textJP(this, 640, 128, 'この遠征の間、パーティ全員に効く（重ねて取ると重なる）', 20, COLORS.dim).setOrigin(0.5));
    choices.forEach((id, i) => {
      const b = BLESSINGS[id];
      const x = 640 + (i - 1) * 300;
      const g = this.add.graphics();
      drawCard(g, x - 135, 220, 270, 280, 'SSR');
      c.add(g);
      const gem = this.add.graphics();
      gem.fillStyle(COLORS.yellow, 1);
      diamond(gem, x, 262, 18);
      gem.fillStyle(0xffffff, 0.7);
      diamond(gem, x - 4, 256, 6);
      c.add(gem);
      c.add(textJP(this, x, 300, b.name, 26, COLORS.yellow).setOrigin(0.5, 0).setStroke('#1a0e06', 5));
      c.add(textJP(this, x, 350, b.text, 19, COLORS.text, { wordWrap: { width: 240, useAdvancedWrap: true }, align: 'center', lineSpacing: 4 }).setOrigin(0.5, 0));
      const z = this.add.zone(x, 360, 270, 280).setInteractive({ useHandCursor: true }).setName(`bless-${i}`);
      z.on('pointerdown', () => {
        audio.select();
        this.run = chooseBlessing(this.run, id);
        this.scene.restart();
      });
      c.add(z);
    });
    c.add(
      new NeonButton(this, 640, 560, {
        w: 240,
        h: 56,
        label: '受け取らない',
        size: 20,
        accent: COLORS.dim,
        onPress: () => {
          this.run = chooseBlessing(this.run, null);
          this.scene.restart();
        },
      }),
    );
  }

  /** 秘宝：3つから1つ選ぶ → 持たせる仲間を選ぶ（商人で買った物は仲間を選ぶところから。DECISIONS 463） */
  private showRelicChoices(choices: RelicId[], bought: boolean, picked: RelicId | null = null) {
    const id = picked ?? (choices.length === 1 && bought ? choices[0] : null);
    if (!id) {
      const m = openModal(this, '秘宝を1つ選ぶ', { w: 1060, h: 560, closable: false });
      const c = m.c;
      portraitPage(this,[band(100,185,198,1082),...grid(640-choices.length*150,186,300,324,3,choices.length),band(512,610,460,820,.62)],m.root);
      modalBackdrop(this, m, 'ev_relic_altar', 0.5);
      c.add(textJP(this, 640, 128, '仲間の1人に持たせると、遠征の間その仲間の戦い方が変わる（1人2つまで）', 20, COLORS.dim).setOrigin(0.5));
      choices.forEach((rid, i) => {
        const r = RELICS[rid];
        const x = 640 + (i - (choices.length - 1) / 2) * 300;
        const g = this.add.graphics();
        drawCard(g, x - 135, 200, 270, 300, 'SSR');
        c.add(g);
        c.add(relicIcon(this, x, 266, rid, 104));
        c.add(textJP(this, x, 322, r.name, 26, 0xd8a0ff).setOrigin(0.5, 0).setStroke('#1a0e06', 5));
        c.add(textJP(this, x, 366, r.text, 19, COLORS.text, { wordWrap: { width: 240, useAdvancedWrap: true }, align: 'center', lineSpacing: 4 }).setOrigin(0.5, 0));
        const z = this.add.zone(x, 350, 270, 300).setInteractive({ useHandCursor: true }).setName(`relic-${i}`);
        z.on('pointerdown', () => {
          audio.select();
          m.root.destroy();
          this.showRelicChoices(choices, bought, rid);
        });
        c.add(z);
      });
      c.add(
        new NeonButton(this, 640, 560, {
          w: 240,
          h: 56,
          label: '受け取らない',
          size: 20,
          accent: COLORS.dim,
          onPress: () => {
            this.run = chooseRelic(this.run, null);
            this.scene.restart();
          },
        }).setName('relic-skip'),
      );
      return;
    }
    const r = RELICS[id];
    const m = openModal(this, `${r.name}を誰に持たせる？`, { w: 1060, h: 560, closable: false });
    const c = m.c;
    const count=this.run.party.length;
    portraitPage(this,[band(82,166,127,1123),...grid(640-count*160,166,320,336,3,count),
      ...(!bought||choices.length>1?[band(515,605,505,775,.58)]:[])],m.root);
    c.add(relicIcon(this, 180, 126, id, 76));
    c.add(textJP(this, 660, 128, r.text, 20, COLORS.text, { wordWrap: { width: 840, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5));
    const run = this.run;
    run.party.forEach((pm, i) => {
      const def = TANKS[pm.tankId];
      const x = 640 + (i - (run.party.length - 1) / 2) * 320;
      const ok = canHoldRelic(run, i, id);
      const held = (pm.relics ?? []).map((h) => RELICS[h].name);
      const full = held.length >= 2;
      const g = this.add.graphics();
      drawCard(g, x - 145, 170, 290, 200, ok ? def.rarity : 'plain', { dim: !ok, pedestal: { x, y: 350, w: 100 } });
      c.add(g);
      heroTypeIcon(this, def.id, x - 115, 200, 40, c);
      const img = unitImage(this, x, 350, pm.tankId, 0, 3 * PORTRAIT_SCALE);
      if (!ok || pm.hp <= 0) img.setTint(0x605870);
      c.add(img);
      const btn = new NeonButton(this, x, 440, {
        w: 290,
        h: 100,
        label: ok ? `${def.name}に持たせる` : def.name,
        sub: ok ? (held.length ? `持っている：${held.join('・')}` : '秘宝なし') : full ? 'もう2つ持っている' : 'この仲間には効かない',
        size: 21,
        accent: ok ? 0xb070ff : COLORS.dim,
        onPress: () => {
          audio.select();
          this.run = chooseRelic(this.run, id, i);
          this.scene.restart();
        },
      }).setName(`relic-holder-${i}`);
      btn.setEnabled(ok);
      c.add(btn);
    });
    if (!bought || choices.length > 1)
      c.add(
        new NeonButton(this, 640, 560, {
          w: 240,
          h: 56,
          label: bought ? '戻る' : '選び直す',
          size: 20,
          accent: COLORS.dim,
          onPress: () => {
            m.root.destroy();
            this.showRelicChoices(choices, bought);
          },
        }).setName('relic-back'),
      );
  }

  private overlay(title: string, sub: string, art?: Parameters<typeof modalBackdrop>[2]) {
    const m = openModal(this, title, { w: 1000, h: 600, closable: false });
    const { c, y } = m;
    if(art==='ev_merchant') portraitPage(this,[band(98,186,360,920),...grid(175,195,310,150,3,6),band(522,650,395,885,.75)],m.root);
    if (art) modalBackdrop(this, m, art, 0.38);
    c.add(textJP(this, 640, y + 60, sub, 21, COLORS.text, { wordWrap: { width: 900, useAdvancedWrap: true }, align: 'center', lineSpacing: 4 }).setOrigin(0.5, 0));
    return c;
  }

  /** 商人：品を買う（何度でも）→ 立ち去る */
  private showShop() {
    const run = this.run;
    const c = this.overlay('旅の商人', `所持している遠征の金貨：${run.gold}`, 'ev_merchant');
    run.shop!.items.forEach((it, i) => {
      const { name, text } = shopItemLabel(it);
      const x = 640 + ((i % 3) - 1) * 310;
      const y = 270 + Math.floor(i / 3) * 150;
      const btn = new NeonButton(this, x, y, {
        w: 290,
        h: 130,
        label: it.sold ? `${name}（売り切れ）` : `${name}  ${it.price}金`,
        sub: text,
        size: 21,
        accent: it.kind === 'relic' ? 0xb070ff : it.kind === 'blessing' ? COLORS.yellow : COLORS.green,
        onPress: () => {
          audio.select();
          this.run = buy(this.run, i);
          this.scene.restart();
        },
      }).setName(`shop-${i}`);
      btn.setEnabled(canBuy(run, i));
      c.add(btn);
      if (it.kind === 'relic') {
        const ic = relicIcon(this, x - 132, y - 60, it.relic!, 50);
        if (it.sold && ic instanceof Phaser.GameObjects.Image) ic.setAlpha(0.4);
        c.add(ic);
      }
    });
    c.add(
      new NeonButton(this, 640, 590, {
        w: 260,
        h: 62,
        label: '立ち去る',
        size: 20,
        accent: COLORS.dim,
        onPress: () => {
          this.run = leaveShop(this.run);
          this.scene.restart();
        },
      }).setName('shop-leave'),
    );
  }

  /** 出来事：文章と選択肢 */
  private showEvent() {
    const run = this.run;
    const ev = EVENTS[run.event!.id];
    const c = this.overlay(ev.title, ev.text, eventArt(run.event!.id));
    ev.choices.forEach((ch, i) => {
      const btn = new NeonButton(this, 640, 330 + i * 116, {
        w: 800,
        h: 100,
        label: ch.label,
        sub: ch.text,
        size: 24,
        accent: i === 0 ? COLORS.yellow : COLORS.dim,
        onPress: () => {
          audio.select();
          this.run = resolveEvent(this.run, i);
          this.scene.restart();
        },
      }).setName(`event-${i}`);
      btn.setEnabled(canChoose(run, i));
      c.add(btn);
    });
  }

  /** 遠征の報酬の記録（連続踏破・伝説の装備の天井・今日の初踏破。DECISIONS 473） */
  private get rewardState() {
    return save.expeditionRewards ?? freshRewardState();
  }

  /** 地図の上の小さな札：今回の目玉の伝説の装備と、当たる確率 */
  private drawFeaturedBadge() {
    const id = featuredLegend(this.run.seed);
    const lo = legendOdds(this.rewardState);
    const g = this.add.graphics();
    g.fillStyle(0xff7a40, 0.3);
    g.fillRoundedRect(918, 68, 344, 54, 12);
    g.fillStyle(0x2a1208, 0.95);
    g.fillRoundedRect(921, 71, 338, 48, 10);
    gearIcon(this, 946, 95, id, 42, 'SSR');
    textJP(this, 972, 72, `目玉：${PILOTS[id].name}`, 17, 0xffb070);
    textJP(this, 972, 94, lo.guaranteed ? '踏破で必ず手に入る！' : `踏破で ${pct(lo.chance)}`, 16, COLORS.yellow);
    this.add.zone(1090, 95, 340, 50).setInteractive({ useHandCursor: true }).setName('exp-featured').on('pointerdown', () => {
      if (!this.modal) this.showDeparture(true);
    });
  }

  /** 出発前（地図の札をタップしたときも）：今回の目玉・宝箱の確率・連続踏破・今日の初踏破 */
  private showDeparture(peek = false) {
    const run = this.run;
    const st = this.rewardState;
    const id = featuredLegend(run.seed);
    const def = PILOTS[id];
    const lo = legendOdds(st);
    const L = EXPEDITION_REWARDS.legend;
    const m = openModal(this, peek ? `今回の目玉 ─ 深度 ${run.depth}` : `出発前 ─ 深度 ${run.depth}`, { w: 1180, h: 640, closable: peek, onClose: () => (this.modal = null) });
    portraitPage(this,[band(80,573,60,472,.65),band(80,573,472,1216),...(peek?[]:[band(573,671,62,839)])],m.root);
    this.modal = m;
    const { c, x, y } = m;
    // 左：目玉の伝説の装備
    const lg = this.add.graphics();
    lg.fillStyle(0xff7a40, 0.28);
    lg.fillRoundedRect(x + 26, y + 46, 388, 478, 17);
    lg.fillStyle(0x2a1208, 0.95);
    lg.fillRoundedRect(x + 30, y + 50, 380, 470, 14);
    c.add(lg);
    c.add(textJP(this, x + 220, y + 78, '今回の目玉', 22, 0xffb070).setOrigin(0.5));
    const icon = gearIcon(this, x + 220, y + 190, id, 170, 'SSR');
    c.add(icon);
    this.tweens.add({ targets: icon, scale: 1.06, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.add(textJP(this, x + 220, y + 296, `伝説の装備「${def.name}」`, 22, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 5));
    c.add(textJP(this, x + 220, y + 330, `【${def.skillName}】${def.skillText}`, 16, COLORS.text, { wordWrap: { width: 340, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));
    c.add(textJP(this, x + 220, y + 430, lo.guaranteed ? '次の踏破で必ず手に入る！' : `踏破で ${pct(lo.chance)}`, lo.guaranteed ? 26 : 32, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 6).setName('exp-legend-chance'));
    c.add(textJP(this, x + 220, y + 476, lo.guaranteed ? `外れが${L.pity}回続いたので確定` : `外れが${L.pity}回続くと次は確定（いま ${st.legendMiss}回）`, 16, COLORS.dim).setOrigin(0.5));
    // 右：踏破の宝箱の確率と中身
    const rx = x + 440;
    c.add(sectionTitle(this, rx, y + 62, '踏破の宝箱（1つ開ける）', 700));
    const odds = chestOdds(run.depth, st.streak);
    [...CHEST_TIERS].reverse().forEach((t, i) => {
      const ry = y + 122 + i * 74;
      const rg = this.add.graphics();
      rg.fillStyle(0x1a1426, 0.85);
      rg.fillRoundedRect(rx, ry - 30, 700, 62, 8);
      drawChest(rg, rx + 34, ry, 46, CHEST_COLOR[t]);
      c.add(rg);
      c.add(textJP(this, rx + 66, ry - 12, CHEST_NAME[t], 18, CHEST_COLOR[t]).setOrigin(0, 0.5));
      c.add(textJP(this, rx + 66, ry + 13, pct(odds[t]), 20, COLORS.text).setOrigin(0, 0.5).setName(`exp-odds-${t}`));
      this.contentsRow(c, EXPEDITION_REWARDS.chest.contents[t], rx + 170, ry, run.depth);
    });
    // 連続踏破と今日の初踏破
    const C = EXPEDITION_REWARDS.chest;
    const s = Math.min(C.streakMax, st.streak);
    const fy = y + 432;
    c.add(textJP(this, rx, fy, `連続踏破 ${st.streak}回`, 20, COLORS.yellow).setName('exp-streak'));
    c.add(textJP(this, rx + 180, fy + 3, s > 0 ? `金 +${pct(C.perStreak.gold * s)}・虹 +${pct(C.perStreak.rainbow * s)}（${C.streakMax}連まで伸びる。倒れるか撤退すると0）` : `踏破を続けるたびに金と虹が出やすくなる（${C.streakMax}連まで。倒れるか撤退すると0）`, 16, COLORS.text, { wordWrap: { width: 520, useAdvancedWrap: true } }));
    const first = st.firstClearDay !== todayKey();
    const F = EXPEDITION_REWARDS.firstClearToday;
    c.add(textJP(this, rx, fy + 52, '今日の初踏破', 20, first ? COLORS.yellow : COLORS.dim));
    c.add(textJP(this, rx + 180, fy + 55, first ? `ダイヤ +${F.gems}・宝箱は${CHEST_NAME[F.minTier]}以上` : '今日は受け取り済み（明日またもらえる）', 16, first ? COLORS.text : COLORS.dim).setName('exp-first'));
    if (peek) return;
    c.add(
      new NeonButton(this, 640, y + 590, {
        w: 320,
        h: 66,
        label: '出発する',
        size: 26,
        accent: COLORS.yellow,
        onPress: () => {
          audio.select();
          this.run = { ...this.run, briefed: true };
          this.scene.restart();
        },
      }).setName('exp-depart'),
    );
    c.add(new NeonButton(this, x + 130, y + 590, { w: 200, h: 56, label: '冒険へ', size: 20, accent: COLORS.dim, onPress: () => this.scene.start('Title') }));
  }

  /** 宝箱の中身を1行で（金貨・ダイヤ・素材のアイコンと、装備のレアリティ・数） */
  private contentsRow(c: Phaser.GameObjects.Container, ct: ChestContents, x: number, y: number, depth: number, size = 24) {
    const bag: ShopBag = { coins: ct.coins, ...(ct.gems ? { gems: ct.gems } : {}), ...ct.materials };
    const w = rewardRow(this, bag, x, y, size, c, 16);
    c.add(textJP(this, x + w, y, `${ct.gear.rarity}装備×${ct.gear.count}（Lv${chestGearLv(depth, ct.gear.lvAdd)}）`, 16, ct.gear.rarity === 'SSR' ? 0xffb020 : 0xc070ff).setOrigin(0, 0.5));
  }

  private showEnd() {
    const run = this.run;
    const win = run.over === 'victory';
    const bank = bankedGold(run);
    const gems = bankedGems(run);
    const st = this.rewardState;
    const day = todayKey();
    const reward: ClearReward | null = win ? rollClearReward(run.seed, run.depth, st, day) : null;
    const m = openModal(this, win ? '遠征 踏破！' : '遠征 終了', { w: 1000, h: win ? 660 : 480, closable: false });
    const { c, x, y } = m;
    modalBackdrop(this, m, win ? 'ev_ending' : 'ch7', 0.42);
    c.add(textJP(this, 640, y + 70, win ? '★ 踏破 ★' : '帰還', 48, win ? COLORS.yellow : COLORS.red).setOrigin(0.5).setStroke('#1a0e06', 8));
    c.add(textJP(this, 640, y + 128, win ? `深度 ${run.depth} のボスを倒した。次はさらに深い遠征へ。` : 'パーティは引き返した。', 21, COLORS.text).setOrigin(0.5));
    // 金貨（強化に使う）は遠征で集めた分、ダイヤ（召喚に使う）は踏破の報酬（倒れたら進んだ分だけ少し）
    const cy = y + 176;
    c.add(currencyIcon(this, 400, cy, 'coins', 30));
    c.add(textJP(this, 424, cy, `金貨 +${bank}`, 24, COLORS.yellow).setOrigin(0, 0.5));
    c.add(textJP(this, 424, cy + 28, win ? '遠征で集めた金貨すべて' : '遠征で集めた金貨の半分', 16, COLORS.dim).setOrigin(0, 0.5));
    c.add(currencyIcon(this, 680, cy, 'gems', 30));
    c.add(textJP(this, 704, cy, `ダイヤ +${gems}`, 24, CURRENCY_COLOR.gems).setOrigin(0, 0.5).setName('exp-gems'));
    c.add(textJP(this, 704, cy + 28, win ? `踏破の報酬（深度${run.depth}）` : `進んだ階の分（踏破なら ${clearBonus(run.depth)}）`, 16, COLORS.dim).setOrigin(0, 0.5));
    if (reward) this.drawClearReward(c, x, y, reward);
    else if (st.streak > 0) c.add(textJP(this, 640, y + 262, `連続踏破（${st.streak}回）が途切れた。次の踏破からまた数え直し。`, 17, COLORS.red).setOrigin(0.5));
    c.add(
      new NeonButton(this, 640, y + (win ? 610 : 400), {
        w: 320,
        h: 66,
        label: win ? '凱旋する' : '帰還する',
        size: 26,
        accent: COLORS.yellow,
        onPress: () => {
          save.coins += bank;
          save.gems += gems;
          if (reward) grantClearReward(save, run.seed, run.depth, reward);
          save.expeditionRewards = nextRewardState(st, win, reward, day);
          if (win) save.expeditionsCleared = (save.expeditionsCleared ?? 0) + 1;
          save.run = null;
          persist();
          this.scene.start('Title');
        },
      }).setName('exp-finish'),
    );
  }

  /** 踏破の報酬：宝箱が開く・中身・目玉の伝説の装備が出たか・連続踏破 */
  private drawClearReward(c: Phaser.GameObjects.Container, x: number, y: number, r: ClearReward) {
    const st = this.rewardState;
    const run = this.run;
    const top = y + 236;
    const pg = this.add.graphics();
    pg.fillStyle(0x140e1e, 0.88);
    pg.fillRoundedRect(x + 40, top, 920, 128, 12);
    pg.lineStyle(2, CHEST_COLOR[r.tier], 1);
    pg.strokeRoundedRect(x + 40, top, 920, 128, 12);
    c.add(pg);
    const chest = this.add.graphics();
    drawChest(chest, 0, 0, 84, CHEST_COLOR[r.tier]);
    chest.setPosition(x + 110, top + 66).setScale(0.2);
    c.add(chest);
    this.tweens.add({ targets: chest, scale: 1, duration: 420, ease: 'Back.easeOut' });
    if (r.tier === 'gold' || r.tier === 'rainbow') this.tweens.add({ targets: chest, angle: { from: -6, to: 6 }, duration: 120, yoyo: true, repeat: 4, delay: 420 });
    c.add(textJP(this, x + 180, top + 30, `${CHEST_NAME[r.tier]}！`, 26, CHEST_COLOR[r.tier]).setOrigin(0, 0.5).setStroke('#1a0e06', 5).setName('exp-chest'));
    if (r.firstClearGems) c.add(textJP(this, x + 950, top + 30, `今日の初踏破 ダイヤ +${r.firstClearGems}`, 16, CURRENCY_COLOR.gems).setOrigin(1, 0.5));
    this.contentsRow(c, r.contents, x + 180, top + 86, run.depth, 28);
    // 目玉の伝説の装備
    const ly = top + 160;
    if (r.legend) {
      const lg = this.add.graphics();
      lg.fillStyle(0x3a1408, 0.95);
      lg.fillRoundedRect(x + 40, ly, 920, 120, 12);
      lg.lineStyle(3, 0xff7a40, 1);
      lg.strokeRoundedRect(x + 40, ly, 920, 120, 12);
      c.add(lg);
      const ic = gearIcon(this, x + 110, ly + 60, r.legend, 96, 'SSR');
      c.add(ic);
      ic.setScale(0);
      this.tweens.add({ targets: ic, scale: 1, duration: 520, delay: 600, ease: 'Back.easeOut' });
      c.add(textJP(this, x + 180, ly + 36, r.pity ? '★ 目玉の伝説の装備（天井で確定）★' : '★ 大当たり！ 目玉の伝説の装備 ★', 24, 0xffb070).setOrigin(0, 0.5).setStroke('#1a0e06', 5).setName('exp-legend'));
      c.add(textJP(this, x + 180, ly + 82, `「${PILOTS[r.legend].name}」【${PILOTS[r.legend].skillName}】${PILOTS[r.legend].skillText}`, 16, COLORS.text, { wordWrap: { width: 760, useAdvancedWrap: true } }).setOrigin(0, 0.5));
    } else {
      const L = EXPEDITION_REWARDS.legend;
      const miss = st.legendMiss + 1;
      c.add(gearIcon(this, x + 110, ly + 40, featuredLegend(run.seed), 64, 'SSR').setAlpha(0.5));
      c.add(textJP(this, x + 160, ly + 26, `目玉の「${PILOTS[featuredLegend(run.seed)].name}」は出なかった…`, 19, COLORS.dim).setOrigin(0, 0.5).setName('exp-legend-miss'));
      c.add(textJP(this, x + 160, ly + 56, miss >= L.pity ? '次の踏破で必ず手に入る！' : `あと ${L.pity - miss}回外れると、その次の踏破で確定`, 17, COLORS.yellow).setOrigin(0, 0.5));
    }
    c.add(textJP(this, 640, ly + 150, `連続踏破 ${st.streak + 1}回！ 次の宝箱は金・虹が出やすくなる`, 18, COLORS.yellow).setOrigin(0.5).setName('exp-streak-next'));
  }
}

/** 確率を % で（小数は1桁まで） */
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

/** 宝箱の絵（コードで描く。中心 x, y・幅 w・色） */
function drawChest(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, color: number) {
  const h = w * 0.72;
  const left = x - w / 2;
  const top = y - h / 2;
  g.fillStyle(0x1a0e06, 1);
  g.fillRoundedRect(left - 2, top - 2, w + 4, h + 4, w * 0.12);
  g.fillStyle(0x6a3c1c, 1);
  g.fillRoundedRect(left, top + h * 0.38, w, h * 0.62, w * 0.08);
  g.fillStyle(0x8a5228, 1);
  g.fillRoundedRect(left, top, w, h * 0.42, { tl: w * 0.18, tr: w * 0.18, bl: 0, br: 0 });
  g.fillStyle(color, 1);
  g.fillRect(left, top + h * 0.36, w, h * 0.1);
  g.fillRect(left + w * 0.12, top, w * 0.1, h);
  g.fillRect(left + w * 0.78, top, w * 0.1, h);
  g.fillRoundedRect(x - w * 0.09, top + h * 0.3, w * 0.18, h * 0.24, 3);
  g.fillStyle(0x1a0e06, 1);
  g.fillRect(x - w * 0.02, top + h * 0.38, w * 0.04, h * 0.1);
}
