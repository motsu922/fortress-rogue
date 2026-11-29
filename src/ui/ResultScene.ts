import { battleXp, giveXp } from '../meta/progression';
import { TANKS } from '../data/tanks';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { PLAYER_TEAM } from '../core/battle';
import type { Battle } from '../core/battle';
import { battleReward } from '../meta/rewards';
import { persist, save } from '../meta/store';
import type { BattleConfig } from './services';
import { COLORS, NeonButton, css, panel, textJP, textPX } from './widgets';

export class ResultScene extends Phaser.Scene {
  private data0!: { config: BattleConfig; battle: Battle; durationMs: number };
  constructor() {
    super('Result');
  }
  init(data: { config: BattleConfig; battle: Battle; durationMs: number }) {
    this.data0 = data;
  }
  create() {
    const { battle, config, durationMs } = this.data0;
    const win = battle.result === 'victory';
    const me = battle.tanks.find((t) => t.team === PLAYER_TEAM)!;
    const color = win ? COLORS.cyan : COLORS.red;
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.6);
    veil.fillRect(0, 0, 1280, 720);
    panel(this, 290, 40, 700, 640, color, 0.92);
    const title = textJP(this, 640, 100, win ? '勝利!' : '敗北…', 64, color).setOrigin(0.5).setStroke('#1a0e06', 10);
    title.setShadow(0, 0, css(color), 20, true, true);
    textJP(this, 640, 152, win ? '勝利 ─ 敵を討ち果たした' : '敗北 ─ パーティが全滅した', 22, COLORS.text).setOrigin(0.5);
    // チーム全体の戦績を合算
    const team = battle.tanks.filter((t) => t.team === PLAYER_TEAM);
    const s = team.reduce(
      (acc, t) => {
        for (const k of Object.keys(acc) as (keyof typeof acc)[]) acc[k] += t.stats[k];
        return acc;
      },
      { ...me.stats, damageDealt: 0, damageTaken: 0, shots: 0, hits: 0, perfectHits: 0, terrainDestroyed: 0, kills: 0 },
    );
    const acc = s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;
    const sec = Math.round(durationMs / 1000);
    // 報酬（AI対戦のみ・自動観戦モードは対象外）
    const auto = typeof location !== 'undefined' && new URLSearchParams(location.search).get('auto') === '1';
    const exp = config.expedition;
    // 経験値（練習モード・自動観戦は除く）。戦闘に出た仲間全員に、勝敗と本人の撃破数で
    const xpLines: string[] = [];
    if (config.mode === 'vsAi' && !auto) {
      for (const t of team) {
        const amount = battleXp(win, t.stats.kills);
        const up = giveXp(save, t.defId, amount);
        if (up) xpLines.push(`${TANKS[t.defId].name} Lv${up.to}`);
      }
      persist();
    }
    const reward = config.mode === 'vsAi' && !auto && !exp ? battleReward(win, config.difficulty, config.enemyCount, s) : 0;
    if (reward > 0) {
      save.coins += reward;
      if (win) save.battlesWon++;
      persist();
    }
    const rows: [string, string][] = [
      ['与ダメージ', `${s.damageDealt}`],
      ['命中率', `${acc}%  (${s.hits}/${s.shots})`],
      ['精密命中回数', `${s.perfectHits}`],
      ['壊した地形', `${s.terrainDestroyed}`],
      ['討伐数', `${s.kills}`],
      ['戦闘時間', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}  (${battle.turn} ターン)`],
    ];
    rows.push(['経験値', config.mode === 'vsAi' && !auto ? `+${battleXp(win, 0)}〜${xpLines.length ? `  レベルアップ！ ${xpLines.join('・')}` : ''}` : '-']);
    rows.push(['獲得金貨', exp ? '遠征の地図で受け取る' : reward > 0 ? `+${reward}  (所持 ${save.coins})` : config.mode === 'practice' ? '練習モードは報酬なし' : '-']);
    rows.forEach(([k, v], i) => {
      const y = 182 + i * 40;
      textJP(this, 370, y, k, 22, COLORS.dim);
      textPX(this, 910, y + 4, v, 16, COLORS.text).setOrigin(1, 0);
      const g = this.add.graphics();
      g.lineStyle(1, COLORS.line, 1);
      g.lineBetween(370, y + 32, 910, y + 32);
    });
    if (exp) {
      // 遠征：残りHPを持って地図へ戻る（出撃した仲間の順＝戦闘の味方の順）
      const hp = team.map((t, i) => ({ member: exp.members[i], ratio: t.alive ? t.hp / t.maxHp : 0 }));
      const back = () => this.scene.start('Expedition', { result: { nodeId: exp.nodeId, win, hp } });
      new NeonButton(this, 640, 560, { w: 380, h: 72, label: win ? '遠征の地図へ' : '遠征の結果へ', sub: 'EXPEDITION', size: 28, accent: COLORS.yellow, onPress: back }).setName('to-expedition');
      this.input.keyboard?.on('keydown-ENTER', back);
      audio.playBgm('title');
      (window as unknown as { __result?: unknown }).__result = { result: battle.result, stats: s, turns: battle.turn, reward: 0, record: battle.record() };
      return;
    }
    new NeonButton(this, 640, 525, { w: 360, h: 64, label: 'リトライ', sub: 'RETRY', size: 26, accent: COLORS.yellow, onPress: () => this.scene.start('Battle', { config: { ...config, seed: undefined } }) }).setName('retry');
    new NeonButton(this, 420, 615, { w: 220, h: 56, label: '編成へ', size: 20, onPress: () => this.scene.start('Select', { config }) });
    new NeonButton(this, 640, 615, { w: 200, h: 56, label: 'ガチャ', size: 20, accent: 0xffd84d, onPress: () => this.scene.start('Gacha', { back: { scene: 'Title' } }) }).setName('to-gacha');
    new NeonButton(this, 860, 615, { w: 220, h: 56, label: 'タイトルへ', size: 20, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    audio.playBgm('title');
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Battle', { config: { ...config, seed: undefined } }));
    (window as unknown as { __result?: unknown }).__result = { result: battle.result, stats: s, turns: battle.turn, reward, record: battle.record() };
  }
}
