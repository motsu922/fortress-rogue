import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { BLESSINGS } from '../data/blessings';
import type { BlessingId } from '../data/blessings';
import { TANKS } from '../data/tanks';
import { aliveMembers, applyBattle, applyRest, applyTreasure, bankedGold, battleFor, buy, canBuy, canChoose, chooseBlessing, EVENTS, kindLabel, leaveShop, newRun, openEvent, openShop, reachable, resolveEvent, shopItemLabel } from '../meta/expedition';
import type { MapNode, NodeKind, RunState } from '../meta/expedition';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { services } from './services';
import type { BattleConfig } from './services';
import { COLORS, GOLD, NeonButton, drawBar, panel, textJP, textPX } from './widgets';

export interface ExpeditionResult {
  nodeId: number;
  win: boolean;
  hp: { member: number; ratio: number }[];
}

const KIND_ICON: Record<NodeKind, string> = { battle: '戦', elite: '強', rest: '休', treasure: '宝', shop: '商', event: '？', boss: '主' };
const KIND_COLOR: Record<NodeKind, number> = { battle: 0xb8a07a, elite: 0xe85a4a, rest: 0x8ad860, treasure: 0xffd870, shop: 0x6ab0ff, event: 0xf2e8f6, boss: 0xd060ff };

/**
 * 遠征の地図：道を選んで進む。戦闘マスは今の戦闘をそのまま使い、HPは持ち越す。
 * 進行（RunState）は保存データに入れておくので、途中でやめても続きから遊べる。
 */
export class ExpeditionScene extends Phaser.Scene {
  private result: ExpeditionResult | null = null;
  constructor() {
    super('Expedition');
  }

  init(data: { result?: ExpeditionResult }) {
    this.result = data?.result ?? null;
  }

  private get run(): RunState {
    return save.run!;
  }
  private set run(r: RunState) {
    save.run = r;
    persist();
  }

  create() {
    services.bg?.setTheme('twilightHighland');
    if (!save.run) {
      const seed = Math.floor(Math.random() * 1e9) >>> 0;
      this.run = newRun(seed, save.team.map((t) => ({ tankId: t.tank, pilotId: t.pilot })), 1 + (save.expeditionsCleared ?? 0));
    }
    if (this.result) {
      const r = this.result;
      this.result = null;
      if (!this.run.visited.includes(r.nodeId)) this.run = applyBattle(this.run, r.nodeId, r.win, r.hp);
    }
    const veil = this.add.graphics();
    veil.fillStyle(0x0e0a16, 0.55);
    veil.fillRect(0, 0, 1280, 720);
    const run = this.run;
    textJP(this, 24, 14, `遠征 ─ 深度 ${run.depth}`, 28, COLORS.yellow).setStroke('#1a0e06', 6);
    textJP(this, 330, 24, run.log, 17, COLORS.text).setName('log');
    textPX(this, 1256, 14, `${run.gold}`, 18, COLORS.yellow).setOrigin(1, 0);
    textJP(this, 1256, 44, '遠征の金貨', 14, COLORS.dim).setOrigin(1, 0);

    this.drawParty();
    this.drawMap();

    new NeonButton(this, 110, 676, { w: 190, h: 54, label: 'タイトルへ', sub: '続きはあとで', size: 20, accent: COLORS.dim, onPress: () => this.scene.start('Title') }).setName('exp-title');
    new NeonButton(this, 320, 676, {
      w: 190,
      h: 54,
      label: '撤退する',
      sub: '金貨の半分を持ち帰る',
      size: 20,
      accent: COLORS.magenta,
      onPress: () => {
        if (this.run.over) return;
        this.run = { ...this.run, over: 'defeat', pending: null, log: '遠征を切り上げて引き返した。' };
        this.scene.restart();
      },
    }).setName('exp-retreat');

    if (run.pending) this.showChoices(run.pending.choices);
    else if (run.shop) this.showShop();
    else if (run.event) this.showEvent();
    else if (run.over) this.showEnd();
    audio.playBgm('title');
  }

  private drawParty() {
    const run = this.run;
    panel(this, 12, 70, 296, 560, COLORS.line, 0.9);
    textJP(this, 28, 80, 'パーティ', 16, COLORS.dim);
    run.party.forEach((m, i) => {
      const y = 108 + i * 104;
      const def = TANKS[m.tankId];
      const img = unitImage(this, 70, y + 88, m.tankId, 0, 1.6 * PORTRAIT_SCALE);
      if (m.hp <= 0) img.setTint(0x403848).setAlpha(0.6);
      textJP(this, 122, y + 18, def.name, 16, m.hp > 0 ? COLORS.text : COLORS.dim);
      const g = this.add.graphics();
      drawBar(g, 122, y + 48, 170, 14, m.hp, m.hp > 0.5 ? COLORS.green : m.hp > 0.2 ? COLORS.yellow : COLORS.red);
      textJP(this, 292, y + 66, m.hp > 0 ? `HP ${Math.round(m.hp * 100)}%` : '戦闘不能', 15, m.hp > 0 ? COLORS.dim : COLORS.red).setOrigin(1, 0);
    });
    textJP(this, 28, 424, `祝福（${run.blessings.length}）`, 16, COLORS.dim);
    const counts = new Map<BlessingId, number>();
    for (const b of run.blessings) counts.set(b, (counts.get(b) ?? 0) + 1);
    [...counts.entries()].slice(0, 9).forEach(([id, n], i) => {
      textJP(this, 30, 450 + i * 21, `・${BLESSINGS[id].name}${n > 1 ? ` ×${n}` : ''}`, 15, COLORS.text);
    });
    if (counts.size === 0) textJP(this, 30, 450, '（戦闘に勝つと選べる）', 15, COLORS.dim);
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
    const g = this.add.graphics();
    // 道
    for (const n of run.nodes) {
      const a = this.nodePos(n);
      for (const id of n.next) {
        const b = this.nodePos(run.nodes[id]);
        const walked = run.visited.includes(n.id) && run.visited.includes(id);
        const next = run.current === n.id && open.has(id);
        g.lineStyle(walked ? 5 : next ? 4 : 2, walked ? GOLD : next ? 0xf2e8f6 : 0x6a5a80, walked || next ? 1 : 0.6);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    // 出発点
    const start = { x: 320, y: 350 };
    for (const n of run.nodes.filter((x) => x.floor === 0)) {
      const b = this.nodePos(n);
      g.lineStyle(run.current === null ? 4 : 2, run.current === null ? 0xf2e8f6 : 0x6a5a80, 0.8);
      g.lineBetween(start.x, start.y, b.x, b.y);
    }
    // マス
    for (const n of run.nodes) {
      const { x, y } = this.nodePos(n);
      const visited = run.visited.includes(n.id);
      const here = run.current === n.id;
      const can = open.has(n.id);
      const r = n.kind === 'boss' ? 44 : 32;
      const c = KIND_COLOR[n.kind];
      const ng = this.add.graphics();
      ng.fillStyle(visited ? 0x2a2236 : 0x211a2e, 1);
      ng.fillCircle(x, y, r);
      ng.lineStyle(here ? 5 : 3, here ? GOLD : c, visited && !here ? 0.45 : 1);
      ng.strokeCircle(x, y, r);
      textJP(this, x, y, KIND_ICON[n.kind], n.kind === 'boss' ? 36 : 28, visited && !here ? COLORS.dim : c).setOrigin(0.5).setStroke('#1a0e06', 4);
      textJP(this, x, y + r + 4, kindLabel(n.kind), 15, COLORS.text).setOrigin(0.5, 0);
      if (can) {
        const ring = this.add.circle(x, y, r + 6).setStrokeStyle(3, 0xf2e8f6, 1);
        this.tweens.add({ targets: ring, scale: 1.18, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
        const z = this.add.zone(x, y, r * 2 + 36, r * 2 + 36).setInteractive({ useHandCursor: true }).setName(`node-${n.id}`);
        z.on('pointerdown', () => this.enter(n));
      }
    }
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
    const members = aliveMembers(run);
    const b = battleFor(run, n.id);
    const config: BattleConfig = {
      mode: 'vsAi',
      team: members.map((i) => ({ tankId: run.party[i].tankId, pilotId: run.party[i].pilotId })),
      allyControl: 'all',
      difficulty: b.difficulty,
      formation: b.formation,
      enemyCount: b.enemyCount,
      stageId: b.stageId,
      seed: b.seed,
      expedition: { nodeId: n.id, members, startHp: members.map((i) => run.party[i].hp), blessings: run.blessings },
    };
    this.scene.start('Battle', { config });
  }

  private showChoices(choices: BlessingId[]) {
    const c = this.add.container(0, 0).setDepth(50);
    const shade = this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6).setInteractive();
    c.add(shade);
    c.add(textJP(this, 640, 150, '祝福を1つ選ぶ', 32, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 6));
    c.add(textJP(this, 640, 196, 'この遠征の間、パーティ全員に効く（重ねて取ると重なる）', 16, COLORS.dim).setOrigin(0.5));
    choices.forEach((id, i) => {
      const b = BLESSINGS[id];
      const x = 640 + (i - 1) * 300;
      const btn = new NeonButton(this, x, 360, {
        w: 270,
        h: 200,
        label: b.name,
        sub: b.text,
        size: 24,
        accent: COLORS.yellow,
        onPress: () => {
          audio.select();
          this.run = chooseBlessing(this.run, id);
          this.scene.restart();
        },
      }).setName(`bless-${i}`);
      c.add(btn);
    });
    c.add(
      new NeonButton(this, 640, 520, {
        w: 220,
        h: 50,
        label: '受け取らない',
        size: 18,
        accent: COLORS.dim,
        onPress: () => {
          this.run = chooseBlessing(this.run, null);
          this.scene.restart();
        },
      }),
    );
  }

  private overlay(title: string, sub: string) {
    const c = this.add.container(0, 0).setDepth(50);
    c.add(this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6).setInteractive());
    c.add(panel(this, 330, 110, 900, 500, COLORS.line, 0.96));
    c.add(textJP(this, 780, 150, title, 32, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 6));
    c.add(textJP(this, 780, 200, sub, 17, COLORS.text, { wordWrap: { width: 820, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));
    return c;
  }

  /** 商人：品を買う（何度でも）→ 立ち去る */
  private showShop() {
    const run = this.run;
    const c = this.overlay('旅の商人', `所持している遠征の金貨：${run.gold}`);
    run.shop!.items.forEach((it, i) => {
      const { name, text } = shopItemLabel(it);
      const x = 470 + (i % 3) * 300;
      const y = 300 + Math.floor(i / 3) * 140;
      const btn = new NeonButton(this, x, y, {
        w: 280,
        h: 120,
        label: it.sold ? `${name}（売り切れ）` : `${name}  ${it.price}金`,
        sub: text,
        size: 19,
        accent: it.kind === 'blessing' ? COLORS.yellow : COLORS.green,
        onPress: () => {
          audio.select();
          this.run = buy(this.run, i);
          this.scene.restart();
        },
      }).setName(`shop-${i}`);
      btn.setEnabled(canBuy(run, i));
      c.add(btn);
    });
    c.add(
      new NeonButton(this, 1070, 560, {
        w: 200,
        h: 54,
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
    const c = this.overlay(ev.title, ev.text);
    ev.choices.forEach((ch, i) => {
      const btn = new NeonButton(this, 780, 360 + i * 110, {
        w: 600,
        h: 90,
        label: ch.label,
        sub: ch.text,
        size: 22,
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

  private showEnd() {
    const run = this.run;
    const win = run.over === 'victory';
    const bank = bankedGold(run);
    const c = this.add.container(0, 0).setDepth(50);
    c.add(this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.65).setInteractive());
    c.add(textJP(this, 640, 210, win ? '遠征 踏破！' : '遠征 終了', 54, win ? COLORS.yellow : COLORS.red).setOrigin(0.5).setStroke('#1a0e06', 8));
    c.add(textJP(this, 640, 290, win ? `深度 ${run.depth} のボスを倒した。次はさらに深い遠征へ。` : 'パーティは引き返した。', 20, COLORS.text).setOrigin(0.5));
    c.add(textJP(this, 640, 340, `持ち帰る金貨  ${bank}${win ? '' : `（遠征の金貨 ${run.gold} の半分）`}`, 22, COLORS.yellow).setOrigin(0.5));
    c.add(
      new NeonButton(this, 640, 440, {
        w: 300,
        h: 64,
        label: win ? '凱旋する' : '帰還する',
        size: 26,
        accent: COLORS.yellow,
        onPress: () => {
          save.coins += bank;
          if (win) save.expeditionsCleared = (save.expeditionsCleared ?? 0) + 1;
          save.run = null;
          persist();
          this.scene.start('Title');
        },
      }).setName('exp-finish'),
    );
  }
}
