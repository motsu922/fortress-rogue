/**
 * 対戦モード（ランク戦）：ライバルの冒険者パーティ（英雄3人。AIが操作）を3組から選んで挑む。
 * 勝つとランクポイントとダイヤ、負けるとポイントが減る。DECISIONS 177。
 */
import { modeOpen } from '../meta/modeUnlock';
import Phaser from 'phaser';
import { heroTypeIcon } from './heroType';
import { monetizeProvider } from '../platform/monetize';
import { isNativeApp } from '../platform/native';
import { noteDaily } from '../meta/daily';
import { audio } from '../audio/audio';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { ARENA, arenaHeroMods, arenaOf, arenaOpponents, ensureSeason, gateOpponent, gateReady, nextRank, rankIndex, rankOf, freeArenaReroll, rerollArena, seasonDaysLeft, seasonName, teamStrength } from '../meta/arena';
import { PVP } from '../data/pvp';
import { nameDialog } from './nameDialog';
import { applyDefenseLogs, buildDefense, pickOpponents, playerName, pvpOf } from '../meta/pvp';
import type { PvpOpponent, RemoteDefense } from '../meta/pvp';
import { pvpBackend } from '../net/pvpBackend';
import { starLabel, unitById } from '../meta/collection';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { currencyIcon, walletBar } from './currency';
import type { SelectLaunch } from './SelectScene';
import { menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, openModal, sectionTitle, sparkles, textJP, textPX } from './widgets';
import { rewardRow } from './rewardRow';
import { rankEmblem } from './rankEmblem';
import { loadArenaArt, arenaBg, arenaImage, hasArena } from './arenaLook';
import { loadPortrait } from './portrait';

const TIER_COLOR = [COLORS.green, COLORS.cyan, COLORS.red];

/** 届いたプレイヤーの守り（対戦の画面に入るたびに取り直す。入れ替えでは取り直さない）。DECISIONS 352 */
let remote: { list: RemoteDefense[]; uid: string | null } | null = null;
type NetState = 'off' | 'loading' | 'online' | 'error';

export class ArenaScene extends Phaser.Scene {
  constructor() {
    super('Arena');
  }

  private net: NetState = 'off';
  private cards: Phaser.GameObjects.GameObject[] = [];
  private connecting?: Promise<void>;
  private myName?: Phaser.GameObjects.Text;
  private netText?: Phaser.GameObjects.Text;

  preload() {
    loadArenaArt(this);
  }

  create(data?: { keep?: boolean }) {
    if (!modeOpen(save, '対戦')) { this.scene.start('Title'); return; }
    fadeIn(this);
    // 闘技場の背景と曲（DECISIONS 468）。絵が無ければ今までの夕暮れの背景
    const bg = arenaBg(this) ?? menuBg(this, 'dusk');
    if (!bg) services.bg?.setTheme('sunsetCanyon');
    audio.playBgm('title', 'arena');
    // 対戦の外（ホーム・強化など）へ移ったら、いつものタイトルの曲に戻す
    this.events.once('shutdown', () => {
      this.game.events.once(Phaser.Core.Events.POST_STEP, () => {
        const on = this.game.scene.getScenes(true).map((s) => s.scene.key);
        if (!on.some((k) => k === 'Select' || k === 'Battle' || k === 'Arena')) audio.playTitleBgm();
      });
    });
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, bg && hasArena(this, 'arena_bg') ? 0.3 : 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    // シーズン（月ごと）の切り替え：前のシーズンの報酬を渡す（DECISIONS 192）
    ensureSeason(save);
    persist();
    this.drawHeader();
    new NeonButton(this, 680, 36, {
      w: 210, h: 50, label: 'ランキング', size: 20, accent: COLORS.yellow,
      onPress: () => this.showRanking(),
    }).setName('arena-ranking');
    walletBar(this, 1256, 6, { size: 16 });
    this.drawRank();
    this.netText = textJP(this, 1252, 59, '', 13, COLORS.dim).setOrigin(1, 0).setName('arena-net');
    this.drawOpponents();
    new NeonButton(this, 174, 676, { w: 290, h: 62, label: '戻る', size: 24, accent: COLORS.magenta,
      onPress: () => this.scene.start('Title') }).setName('arena-back');
    new NeonButton(this, 560, 676, { w: 394, h: 62, label: '守り編成', size: 24, accent: COLORS.green,
      onPress: () => this.showDefense() }).setName('arena-defense');
    const cost = () => freeArenaReroll(save) ? '本日1回目は無料' : '広告を見て変更';
    let busy = false;
    const change = new NeonButton(this, 1018, 676, {
      w: 406, h: 62, label: '入れ替え', sub: cost(), subSize: 16, size: 23, accent: COLORS.yellow,
      onPress: async () => {
        if (busy) return;
        busy = true;
        const ad = !freeArenaReroll(save);
        change.setEnabled(false);
        const ok = !ad || await this.watchRerollAd().catch(() => false);
        if (!change.active || !this.sys.isActive()) return;
        if (ok && rerollArena(save, ad)) {
          if (ad) noteDaily(save, 'ad');
          persist();
          audio.select();
          this.drawOpponents();
        } else {
          const t = textJP(this, 640, 355, '広告が完了しなかったため、対戦相手はそのままです', 22, COLORS.text)
            .setOrigin(.5).setStroke('#151026', 8).setDepth(7000);
          this.time.delayedCall(2000, () => t.destroy());
        }
        change.setEnabled(true);
        change.sub!.setText(cost());
        busy = false;
      },
    }).setName('arena-reroll');
    this.time.addEvent({ delay: 1000, loop: true, callback: () => {
      if (!busy && change.sub!.text !== cost()) change.sub!.setText(cost());
    } });
    this.connect(!!data?.keep);
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
    // 前のシーズンの結果を一度だけ知らせる
    const last = arenaOf(save).last;
    if (last) {
      arenaOf(save).last = null;
      persist();
      this.showSeasonEnd(last);
    }
  }

  private async watchRerollAd(): Promise<boolean> {
    const provider = monetizeProvider();
    if (provider) return provider.rewardedAd('arenaReroll');
    if (isNativeApp()) return false;
    // ブラウザでの動作確認用。実機では広告SDKからの完了通知のみを使う。
    return new Promise(resolve => {
      const root = this.add.container(0, 0).setDepth(6500);
      const dim = this.add.rectangle(640, 360, 2560, 1440, 0x050308, .94).setInteractive();
      const label = textJP(this, 640, 300, '広告（テスト）', 32, COLORS.text).setOrigin(.5);
      const close = new NeonButton(this, 640, 430, {
        w: 300, h: 68, label: '途中で閉じる', size: 24, accent: COLORS.yellow,
        onPress: () => { timer.remove(); root.destroy(true); resolve(finished); },
      }).setName('arena-ad-close');
      root.add([dim, label, close]);
      let finished = false;
      const timer = this.time.delayedCall(3000, () => {
        finished = true;
        close.setLabel('相手を入れ替える');
      });
    });
  }

  /** 相手の札3つ（プレイヤーの守りが届いていれば、それを段ごとに。足りない段はAIのライバル） */
  private opponents(): (PvpOpponent & { gate?: number })[] {
    const ai = arenaOpponents(save);
    const list: (PvpOpponent & { gate?: number })[] = remote ? pickOpponents(remote.list, remote.uid, teamStrength(save).power, arenaOf(save).seed, ai) : ai;
    // 昇格戦に挑めるときは、格上の札の代わりに門番（DECISIONS 464）
    const gate = gateReady(save);
    if (gate !== null) list[2] = { ...gateOpponent(save, gate), gate };
    return list;
  }
  private drawOpponents() {
    for (const o of this.cards) o.destroy();
    const before = new Set(this.children.list);
    const list = this.opponents();
    list.forEach((o, i) => this.drawOpponent(o, 490 + i * 300));
    this.preloadVsPortraits(list);
    this.cards = this.children.list.filter((o) => !before.has(o));
    this.showNet();
  }
  private showNet() {
    const off = pvpBackend() && pvpOf(save).optOut ? 'オンライン対戦に参加していません：AIのライバルと対戦' : 'オフライン：AIのライバルと対戦';
    const t = { off, loading: '通信中…', online: 'オンライン：他のプレイヤーの守りと対戦', error: 'つながりません：AIのライバルと対戦' }[this.net];
    this.netText?.setText(t).setColor(this.net === 'online' ? '#7fe8a0' : '#a89cb8');
  }

  /** 通信：自分の守りを置く → 守りの記録を反映 → 相手の守りを集める（DECISIONS 352） */
  private connect(keep: boolean) {
    const be = pvpBackend();
    // 「対戦のデータを消す」のあとは、もう一度参加するまで送らない・集めない（DECISIONS 494）
    if (!be || pvpOf(save).optOut) {
      remote = null;
      this.net = 'off';
      this.showNet();
      return;
    }
    if (keep && remote) {
      this.net = 'online';
      this.showNet();
      return;
    }
    this.net = 'loading';
    this.showNet();
    const st = arenaOf(save);
    this.connecting = (async () => {
      const uid = await be.uid();
      const logs = await be.myLogs(pvpOf(save).logSeen ?? 0, PVP.logKeep);
      const got = applyDefenseLogs(save, logs);
      const d = buildDefense(save);
      if (d) {
        await be.putDefense(d);
        pvpOf(save).sentAt = Date.now();
      }
      persist();
      const list = await be.findDefenses(Math.max(0, st.points - PVP.searchBelow), st.points + PVP.searchAbove, 40);
      return { uid, list, got };
    })().then(
      ({ uid, list, got }) => {
        if (!this.scene.isActive()) return;
        remote = { uid, list };
        this.net = 'online';
        this.drawOpponents();
        if (got.fresh.length) this.showDefenseNews(got.fresh.length, got.delta, got.fresh.filter((l) => !l.attackerWon).length);
      },
      () => {
        if (!this.scene.isActive()) return;
        this.net = 'error';
        this.showNet();
      },
    );
  }

  /** 留守のあいだの守りの結果 */
  private showDefenseNews(n: number, delta: number, held: number) {
    const m = openModal(this, '守りの結果', { w: 640, h: 320 });
    const cx = m.x + m.w / 2;
    m.c.add(textJP(this, cx, m.y + 110, `${n}回 挑まれて、${held}回 守り切りました`, 22, COLORS.text).setOrigin(0.5).setName('defense-news'));
    m.c.add(textJP(this, cx, m.y + 170, `${delta >= 0 ? '+' : ''}${delta}pt`, 36, delta >= 0 ? COLORS.yellow : COLORS.red).setOrigin(0.5).setStroke('#1a0e06', 6));
    m.c.add(textJP(this, cx, m.y + 230, `守り切ると +${PVP.defendWin}pt、破られると ${PVP.defendLose}pt`, 16, COLORS.dim).setOrigin(0.5));
  }

  /** 守りの編成：今の編成がそのまま守りになる。名前の変更と、守りの記録 */
  private showDefense() {
    const m = openModal(this, '守りの編成', { w: 1000, h: 600 });
    const x0 = m.x + 40;
    m.c.add(textJP(this, x0, m.y + 84, '今の編成（3人・装備・スキル）が、そのまま守りになります。他のプレイヤーが挑むと、AIが動かします。', 15, COLORS.dim));
    const name = textJP(this, x0 + 120, m.y + 136, playerName(save), 26, COLORS.yellow).setOrigin(0, 0.5).setName('defense-name');
    m.c.add(textJP(this, x0, m.y + 136, '名前', 18, COLORS.dim).setOrigin(0, 0.5));
    m.c.add(name);
    m.c.add(new NeonButton(this, m.x + m.w - 150, m.y + 136, {
      w: 200, h: 48, label: '名前を変更', size: 18, accent: COLORS.cyan,
      onPress: () => nameDialog(this, () => {
        name.setText(playerName(save));
        this.myName?.setText(playerName(save));
        if (this.net === 'loading') {
          void this.connecting?.then(() => { if (this.scene.isActive()) this.connect(false); });
        } else this.connect(false);
      }),
    }).setName('defense-rename'));
    const d = buildDefense(save);
    if (!d) m.c.add(textJP(this, x0, m.y + 200, '3人の編成を組むと、守りに登録されます', 18, COLORS.red));
    d?.heroes.forEach((h, k) => {
      const hx = x0 + k * 300;
      const hy = m.y + 170;
      const hg = this.add.graphics();
      drawCard(hg, hx, hy, 280, 96, TANKS[h.tankId].rarity);
      m.c.add(hg);
      m.c.add(unitImage(this, hx + 46, hy + 90, h.tankId, 1, 2 * PORTRAIT_SCALE));
      m.c.add(textJP(this, hx + 96, hy + 14, TANKS[h.tankId].name, 18, COLORS.text));
      m.c.add(textJP(this, hx + 96, hy + 44, `Lv${h.level}　${starLabel(h.stars)}`, 16, COLORS.yellow));
      m.c.add(textJP(this, hx + 96, hy + 68, `装備 ${h.gear.length}つ`, 14, COLORS.dim));
    });
    m.c.add(textJP(this, x0, m.y + 300, '守りの記録', 18, COLORS.dim));
    const logs = pvpOf(save).logs ?? [];
    if (!logs.length) m.c.add(textJP(this, x0, m.y + 336, !pvpBackend() ? 'オフラインのため、守りの記録はありません' : pvpOf(save).optOut ? 'オンライン対戦に参加していません' : 'まだ誰にも挑まれていません', 16, COLORS.dim).setName('defense-log-empty'));
    logs.slice(0, 7).forEach((l, i) => {
      const y = m.y + 336 + i * 30;
      const dt = new Date(l.at);
      m.c.add(textJP(this, x0, y, `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`, 15, COLORS.dim));
      m.c.add(textJP(this, x0 + 130, y, l.attackerName, 16, COLORS.text));
      // 同じ相手の2回目以降は数えない（DECISIONS 494）
      const pts = l.pts ?? (l.attackerWon ? PVP.defendLose : PVP.defendWin);
      const label = pts === 0 && l.pts === 0 ? `${l.attackerWon ? '破られた' : '守り切った'}（今日2回目以降）0pt` : l.attackerWon ? `破られた ${pts}pt` : `守り切った +${pts}pt`;
      m.c.add(textJP(this, x0 + 420, y, label, 16, l.attackerWon ? COLORS.red : COLORS.green));
    });
    // 対戦のデータを消す／もう一度参加する（DECISIONS 494）
    if (pvpBackend()) {
      const p = pvpOf(save);
      if (p.optOut) {
        m.c.add(
          new NeonButton(this, m.x + m.w - 170, m.y + m.h - 46, {
            w: 280,
            h: 44,
            label: 'オンライン対戦に参加する',
            size: 16,
            accent: COLORS.green,
            onPress: () => {
              delete p.optOut;
              persist();
              audio.select();
              m.close();
              this.connect(false);
            },
          }).setName('pvp-rejoin'),
        );
      } else {
        m.c.add(
          new NeonButton(this, m.x + m.w - 150, m.y + m.h - 46, {
            w: 240,
            h: 44,
            label: '対戦のデータを消す',
            size: 16,
            accent: COLORS.red,
            onPress: () => {
              m.close();
              this.confirmErase();
            },
          }).setName('pvp-erase'),
        );
      }
    }
  }

  /** 対戦のデータを消す：サーバーの守り・守りの記録・匿名のアカウントを消す。ランクやポイントなど端末の進み具合は残る（DECISIONS 494） */
  private confirmErase() {
    const m = openModal(this, '対戦のデータを消す', { w: 760, h: 380 });
    const cx = m.x + m.w / 2;
    m.c.add(
      textJP(this, cx, m.y + 96, 'サーバーにある、あなたの守りの編成・守りの記録・対戦用のアカウントを消します。\n消したあとは、他のプレイヤーの相手に出なくなり、AIのライバルとだけ戦います。\nランク・ポイント・キャラなど、このスマホの進み具合はそのまま残ります。', 16, COLORS.text, { align: 'center', lineSpacing: 8 }).setOrigin(0.5, 0),
    );
    const msg = textJP(this, cx, m.y + 236, '', 16, COLORS.dim).setOrigin(0.5, 0);
    m.c.add(msg);
    let busy = false;
    m.c.add(
      new NeonButton(this, cx - 140, m.y + m.h - 60, { w: 220, h: 52, label: 'やめる', size: 18, accent: COLORS.cyan, onPress: () => m.close() }),
    );
    m.c.add(
      new NeonButton(this, cx + 140, m.y + m.h - 60, {
        w: 220,
        h: 52,
        label: '消す',
        size: 18,
        accent: COLORS.red,
        onPress: () => {
          const be = pvpBackend();
          if (busy || !be) return;
          busy = true;
          msg.setText('消しています…').setColor('#a89cb8');
          be.erase().then(
            () => {
              const p = pvpOf(save);
              p.optOut = true;
              delete p.sentAt;
              delete p.logSeen;
              delete p.logs;
              delete p.counted;
              persist();
              remote = null;
              if (!this.scene.isActive()) return;
              m.close();
              this.net = 'off';
              this.drawOpponents();
              this.showNet();
            },
            () => {
              busy = false;
              if (!this.scene.isActive()) return;
              msg.setText('つながりませんでした。電波のよい所でもう一度試してください').setColor('#ff8a8a');
            },
          );
        },
      }).setName('pvp-erase-ok'),
    );
  }

  private showSeasonEnd(last: { season: string; rank: number; reward: Record<string, number> }) {
    const r = ARENA.ranks[last.rank];
    const m = openModal(this, `${seasonName(last.season)} 終了`, { w: 760, h: 420 });
    const cx = m.x + m.w / 2;
    m.c.add(textJP(this, cx, m.y + 110, '最高ランク', 20, COLORS.dim).setOrigin(0.5));
    m.c.add(rankEmblem(this, cx - 150, m.y + 156, last.rank, 96));
    m.c.add(textJP(this, cx + 20, m.y + 156, r.name, 40, r.color).setOrigin(0.5).setStroke('#1a0e06', 6).setName('season-rank'));
    m.c.add(textJP(this, cx, m.y + 214, 'シーズンの報酬を受け取りました', 20, COLORS.text).setOrigin(0.5));
    const row = this.add.container(0, 0);
    const w = rewardRow(this, last.reward, 0, 0, 32, row, 20);
    row.setPosition(cx - w / 2, m.y + 266);
    m.c.add(row);
    m.c.add(textJP(this, cx, m.y + 318, `ポイントは半分になって、新しいシーズンが始まります`, 16, COLORS.dim).setOrigin(0.5));
    sparkles(this, m.c, m.x + 60, m.y + 80, m.w - 120, 200, 0xffe8a8, 8);
  }

  /** シーズンの報酬の一覧（ランク到達・シーズン終了） */
  private showSeasonTable() {
    const st = arenaOf(save);
    const best = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
    const m = openModal(this, `${seasonName(st.season ?? '')}の報酬`, { w: 1040, h: 600 });
    const x0 = m.x + 40;
    m.c.add(textJP(this, x0, m.y + 92, 'ランク', 16, COLORS.dim));
    m.c.add(textJP(this, x0 + 190, m.y + 92, '初めて上がったとき', 16, COLORS.dim));
    m.c.add(textJP(this, x0 + 540, m.y + 92, 'シーズン終了（その月の最高ランク）', 16, COLORS.dim));
    ARENA.ranks.forEach((r, k) => {
      const y = m.y + 140 + k * 66;
      const g = this.add.graphics();
      g.fillStyle(k === best ? 0x3a2a10 : 0x140a1c, 0.85).fillRoundedRect(x0 - 12, y - 26, m.w - 56, 56, 10);
      if (k === best) g.lineStyle(2, COLORS.yellow, 0.9).strokeRoundedRect(x0 - 12, y - 26, m.w - 56, 56, 10);
      m.c.add(g);
      m.c.add(rankEmblem(this, x0 + 16, y, k, 48));
      m.c.add(textJP(this, x0 + 46, k === best ? y - 8 : y, r.name, 20, r.color).setOrigin(0, 0.5).setStroke('#1a0e06', 4));
      if (k === best) m.c.add(textJP(this, x0 + 46, y + 15, 'いま', 13, COLORS.yellow).setOrigin(0, 0.5));
      const up = ARENA.rankUpRewards[k];
      if (Object.keys(up).length) {
        const c = this.add.container(0, 0);
        rewardRow(this, up, x0 + 190, y, 26, c, 16);
        if (k <= (st.rankClaim ?? 0)) c.setAlpha(0.4);
        m.c.add(c);
        if (k <= (st.rankClaim ?? 0)) m.c.add(textJP(this, x0 + 470, y, '済', 16, COLORS.green).setOrigin(0.5));
      } else m.c.add(textJP(this, x0 + 190, y, '—', 16, COLORS.dim).setOrigin(0, 0.5));
      const c2 = this.add.container(0, 0);
      rewardRow(this, ARENA.seasonRewards[k], x0 + 540, y, 26, c2, 16);
      m.c.add(c2);
    });
  }

  private showRanking() {
    const m = openModal(this, '対戦ランキング', { w: 760, h: 620 });
    const be = pvpBackend();
    const label = textJP(this, 640, m.y + 90, '読み込み中…', 17, COLORS.dim).setOrigin(.5);
    m.c.add(label);
    m.c.add(textJP(this, 640, m.y + 572, `あなた　${playerName(save)}　${arenaOf(save).points} pt`, 22, COLORS.yellow).setOrigin(.5));
    if (!be || pvpOf(save).optOut) {
      label.setText('オンライン対戦に参加すると表示されます');
      return;
    }
    const ready = this.net === 'loading' ? this.connecting : undefined;
    void Promise.resolve(ready).then(async () => {
      if (!m.c.active || pvpOf(save).optOut) return;
      const [uid, rows] = await Promise.all([be.uid(), be.findDefenses(0, 100000, 10, true)]);
      if (!m.c.active) return;
      label.setText(rows.length ? '公開中の守り編成　上位10人' : '公開中の守り編成はありません');
      let rank = 0;
      rows.forEach((row, i) => {
        if (row.points !== rows[i - 1]?.points) rank = i + 1;
        const y = m.y + 135 + i * 42;
        const color = row.uid === uid ? COLORS.yellow : COLORS.text;
        m.c.add(textJP(this, m.x + 96, y, rank + '位', 20, color).setOrigin(1, .5));
        m.c.add(textJP(this, m.x + 142, y, row.name, 21, color).setOrigin(0, .5).setName('ranking-player'));
        m.c.add(textJP(this, m.x + 678, y, row.points + ' pt', 20, color).setOrigin(1, .5));
      });
    }).catch(() => {
      if (m.c.active) label.setText('通信できませんでした。時間をおいてもう一度お試しください');
    });
  }

  /** 見出し：赤い旗に「闘技場」（絵が無ければ今までの見出し） */
  private drawHeader() {
    if (!hasArena(this, 'arena_banner')) {
      headerBar(this, '闘技場', 'ランク戦');
      return;
    }
    headerBar(this, '');
    arenaImage(this, 'arena_banner', 150, 34, 252, 84);
    textJP(this, 150, 47, '闘技場', 26, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 6).setName('arena-title');
    textJP(this, 292, 18, 'ランク戦', 18, COLORS.text);
  }

  /** 左：今のランク・ポイント・戦績・自分の戦力 */
  private drawRank() {
    const st = arenaOf(save);
    const r = rankOf(st.points);
    const g = this.add.graphics();
    drawCard(g, 24, 76, 300, 560, rankIndex(st.points) >= 3 ? 'SSR' : 'SR');
    // ランクの紋章（DECISIONS 466）。台座の絵があれば、たいまつの台に載せる（DECISIONS 468）
    const plinth = arenaImage(this, 'arena_plinth', 174, 262, 190, 95);
    this.myName = textJP(this, 174, plinth ? 88 : 100, playerName(save), 21, COLORS.yellow).setOrigin(0.5, 0).setName('arena-name');
    if (plinth) rankEmblem(this, 174, 184, rankIndex(st.points), 124).setName('arena-emblem');
    else rankEmblem(this, 174, 202, rankIndex(st.points), 150).setName('arena-emblem');
    if (rankIndex(st.points) >= 4) sparkles(this, this.add.container(0, 0), 104, 118, 140, 140, 0xffffff, 3);
    const ry = plinth ? 312 : 280;
    textJP(this, 174, ry, r.name, plinth ? 28 : 30, r.color).setOrigin(0.5, 0).setStroke('#1a0e06', 6).setName('arena-rank');
    textPX(this, 174, ry + (plinth ? 36 : 46), `${st.points} pt`, plinth ? 22 : 26, COLORS.text).setOrigin(0.5, 0).setName('arena-points');
    const nx = nextRank(st.points);
    const gate = gateReady(save);
    textJP(this, 174, plinth ? 376 : 366, gate !== null ? `昇格戦に勝つと${ARENA.ranks[gate].name}！` : nx ? `${nx.name}まで あと ${nx.need}pt` : '最高ランク！', 16, gate !== null ? COLORS.yellow : COLORS.dim)
      .setOrigin(0.5, 0)
      .setName('arena-next');
    sectionTitle(this, 44, 404, '戦績', 260);
    textJP(this, 54, 444, `${st.wins}勝 ${st.losses}敗`, 22, COLORS.text);
    textJP(this, 54, 478, `最高 ${st.best}pt（${rankOf(st.best).name}）`, 16, COLORS.dim);
    // シーズン：残り日数と、今の最高ランクでもらえる報酬
    sectionTitle(this, 44, 512, `${seasonName(st.season ?? '')}　あと${seasonDaysLeft()}日`, 260);
    const best = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
    textJP(this, 54, 548, `終了時の報酬（${ARENA.ranks[best].name}）`, 14, COLORS.dim);
    const row = this.add.container(0, 0);
    const w = rewardRow(this, ARENA.seasonRewards[best], 0, 0, 22, row, 14);
    row.setPosition(174 - w / 2, 576);
    if (w > 270) row.setScale(270 / w).setX(174 - 135);
    textJP(this, 174, 610, 'シーズン報酬を見る  ›', 17, COLORS.yellow).setOrigin(.5)
      .setPadding(26, 10).setInteractive({ useHandCursor: true }).on('pointerup', () => this.showSeasonTable());
  }

  /** 相手の札：強さの段・名前・英雄3人（Lv・星）・戦力・勝ち負けのポイント・挑む。闘技場の絵があれば鉄の札（昇格戦は金の札）に載せる（DECISIONS 468） */
  private drawOpponent(o: PvpOpponent & { gate?: number }, cx: number) {
    const t = ARENA.tiers[o.tier];
    const gate = o.gate !== undefined ? ARENA.gates[o.gate] : null;
    const x = cx - 140;
    const mid = x + 140;
    const frame = arenaImage(this, gate ? 'arena_card_gate' : 'arena_card', mid, 356, 280, 560);
    // 絵の札は内側が狭いので、文字と英雄の札を少し詰める
    const L = frame
      ? { head: 140, name: 164, nameSize: 20, line: 192, lineSize: 13, heroY: 214, heroStep: 88, heroX: 40, heroW: 200, heroH: 80, unitX: 70, unitScale: 1.6, textX: 104, textMax: 130, pts: 480, gems: 514, btnY: 602, btnW: 200, btnH: 54, headMax: 168, emblemX: 52, emblemY: 152, emblemSize: 30 }
      : { head: 92, name: 124, nameSize: 24, line: 160, lineSize: 14, heroY: 200, heroStep: 108, heroX: 14, heroW: 252, heroH: 98, unitX: 62, unitScale: 2, textX: 112, textMax: 146, pts: 520, gems: 552, btnY: 590, btnW: 240, btnH: 62, headMax: 206, emblemX: 34, emblemY: 104, emblemSize: 44 };
    if (!frame) {
      const g = this.add.graphics();
      drawCard(g, x, 76, 280, 560, o.tier === 2 ? 'SSR' : o.tier === 1 ? 'SR' : 'R');
      if (gate) g.lineStyle(4, COLORS.yellow, 0.95).strokeRoundedRect(x + 2, 78, 276, 556, 16);
    }
    if (gate) sparkles(this, this.add.container(0, 0), x + 20, frame ? 70 : 84, 240, 60, 0xffe8a8, 4);
    const head = gate && o.gate !== undefined ? `昇格戦：${ARENA.ranks[o.gate].name}へ` : o.uid ? `${t.label}・プレイヤー` : t.label;
    // 昇格戦は左に上がる先のランクの紋章（DECISIONS 466）
    if (gate && o.gate !== undefined) rankEmblem(this, x + L.emblemX, L.emblemY, o.gate, L.emblemSize);
    const hx = x + L.emblemX + L.emblemSize / 2 + 4;
    const headText = gate ? textJP(this, hx, L.head, head, frame ? 16 : 18, COLORS.yellow).setOrigin(0, 0) : textJP(this, mid, L.head, head, frame ? 18 : 20, TIER_COLOR[o.tier]).setOrigin(0.5, 0);
    if (gate && headText.width > L.headMax) headText.setScale(L.headMax / headText.width);
    headText.setStroke('#1a0e06', 4).setName(gate ? 'arena-gate' : o.uid ? `arena-player-${o.tier}` : '');
    const nameText = textJP(this, mid, L.name, o.name, L.nameSize, COLORS.text).setOrigin(0.5, 0);
    if (frame && nameText.width > 200) nameText.setScale(200 / nameText.width);
    const me = teamStrength(save).power;
    // 門番は戦力の代わりにひとこと（DECISIONS 464）
    const lineText = gate
      ? textJP(this, mid, L.line, `「${gate.line}」`, L.lineSize, COLORS.yellow).setOrigin(0.5, 0)
      : textJP(this, mid, L.line, `戦力 ${o.power}（自分 ${me}）`, L.lineSize + 1, o.power > me ? COLORS.red : COLORS.dim).setOrigin(0.5, 0);
    if (frame && lineText.width > 204) lineText.setScale(204 / lineText.width);
    o.heroes.forEach((h, k) => {
      const hy = L.heroY + k * L.heroStep;
      const hg = this.add.graphics();
      drawCard(hg, x + L.heroX, hy, L.heroW, L.heroH, TANKS[h.tankId].rarity);
      unitImage(this, x + L.unitX, hy + L.heroH - 6, h.tankId, 1, L.unitScale * PORTRAIT_SCALE).setFlipX(true);
      const d = TANKS[h.tankId];
      heroTypeIcon(this, d.id, x + L.heroX + 16, hy + 16, 26);
      const nm = textJP(this, x + L.textX, hy + (frame ? 8 : 10), d.name, frame ? 16 : 18, COLORS.text);
      if (nm.width > L.textMax) nm.setScale(L.textMax / nm.width);
      textJP(this, x + L.textX, hy + (frame ? 30 : 38), d.role, frame ? 12 : 13, COLORS.dim);
      textJP(this, x + L.textX, hy + (frame ? 50 : 62), `Lv${h.level}　${starLabel(h.stars)}`, frame ? 14 : 16, COLORS.yellow);
    });
    const winGems = (ARENA.gems.base + rankIndex(arenaOf(save).points) * ARENA.gems.perRank) * (gate ? ARENA.gateGemsMult : 1);
    const pts = gate
      ? textJP(this, mid, L.pts, `戦力 ${o.power}・負けても減らない`, frame ? 14 : 15, COLORS.text).setOrigin(0.5, 0)
      : textJP(this, mid, L.pts, `勝ち +${t.win}pt ／ 負け ${t.lose}pt`, frame ? 15 : 16, COLORS.text).setOrigin(0.5, 0);
    if (frame && pts.width > 204) pts.setScale(204 / pts.width);
    currencyIcon(this, mid - 56, L.gems, 'gems', 20);
    textJP(this, mid - 42, L.gems, `勝利で +${winGems}`, 15, 0x7fe8ff).setOrigin(0, 0.5);
    new NeonButton(this, mid, L.btnY, {
      w: L.btnW,
      h: L.btnH,
      label: '挑む',
      size: 26,
      accent: TIER_COLOR[o.tier],
      onPress: () => {
        const launch: SelectLaunch = {
          title: gate ? `昇格戦：${o.name}` : `対戦：${o.name}`,
          sub: gate && o.gate !== undefined ? `勝てば${ARENA.ranks[o.gate].name}に昇格` : `${t.label}・勝ち +${t.win}pt`,
          back: { scene: 'Arena' },
          config: {
            mode: 'vsAi',
            difficulty: o.uid ? PVP.defenseAi : t.difficulty,
            formation: '3',
            enemyCount: 3,
            stageId: 'random',
            enemies: o.heroes.map((h) => ({ tankId: h.tankId, level: h.level, stars: h.stars, gearMods: arenaHeroMods(h), ...(h.skills ? { skillLevels: h.skills } : {}) })),
            arena: { tier: o.tier, name: o.name, ...(o.uid ? { uid: o.uid } : {}), ...(o.gate !== undefined ? { gate: o.gate } : {}) },
            rivals: undefined,
          },
        };
        // VS の幕は編成を済ませて出陣を押したあと、戦闘の直前に出す（DECISIONS 477。vsCurtain.ts）
        this.scene.start('Select', { mode: 'vsAi', launch });
      },
    }).setName(gate ? 'arena-go-gate' : `arena-go-${o.tier}`);
  }

  /** VSの幕で使う立ち絵を前もって読む（自分の編成と、いま並んでいる相手の英雄）。DECISIONS 471 */
  private preloadVsPortraits(list: PvpOpponent[]) {
    const ids = new Set<TankId>(this.myTeamIds());
    for (const o of list) for (const h of o.heroes) ids.add(h.tankId);
    for (const id of ids) loadPortrait(this, id, () => undefined);
  }
  private myTeamIds(): TankId[] {
    return save.team
      .map((s) => unitById(save, s.unit))
      .filter((u): u is NonNullable<typeof u> => !!u)
      .slice(0, 3)
      .map((u) => u.tank);
  }

}
