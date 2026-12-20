import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { tierBattle, TIER_GAMES } from './tierBattle';
import { tierScore } from './tierScore';

/**
 * 育て切った前提のキャラ評価（tier 表の元）。BALANCE=1 のときのみ実行。
 *   BALANCE=1 BALANCE_SHARD=0/4 BALANCE_OUT=out.txt npx vitest run tests/balance_tier.sim.test.ts
 * 各キャラを 赤★6（★12）・最大レベル・わざ全部 Lv5（装備なし）にし、育て切った味方を3組で交代。行動ゲージ制。
 *   ・終盤のストーリー（5章・6章の 12 ステージ。敵は決められた Lv・星）
 *   ・育て切ったライバル3人（3組）との対戦 各3戦
 * 勝率・本人の与ダメ・勝ったときの残りHP に加えて、チーム全体の与ダメ・被ダメ・回復、
 * 本人がかけた状態異常の数、本人の連鎖を味方が使った数、勝つまでの手数を出す（デバフ・連鎖・強化の効き目を含めて比べるため）。
 * 列: id rarity name base 物語勝 物語数 対戦勝 対戦数 本人与ダメ 勝時残HP チーム与ダメ 被ダメ 回復 状態異常 連鎖 勝ちまでの手数 総合
 * 総合（tierScore。DECISIONS 291）が tier の点：勝率・勝ったときの残りHP・決着の速さ。チーム与ダメは早く勝つほど低く出るので参考
 */
const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('tier (fully raised)', () => {
  it('simulate', () => {
    const [si, sn] = (process.env.BALANCE_SHARD ?? '0/1').split('/').map(Number);
    const only = process.env.BALANCE_ONLY?.split(',');
    const chars = HERO_LIST
      .filter((t) => !only || only.includes(t.id))
      .filter((_, i) => i % sn === si);
    const lines: string[] = [];
    const skillLines: string[] = [];
    for (const c of chars) {
      const sk: Record<string, { uses: number; dmg: number; status: number; heal: number }> = {};
      let sw = 0, sn2 = 0, pw = 0, pn = 0, dmg = 0, hpw = 0, wins = 0;
      let team = 0, taken = 0, healed = 0, debuffs = 0, links = 0, winTurns = 0;
      const add = (r: ReturnType<typeof tierBattle>) => {
        for (const [k, v] of Object.entries(r.skills)) {
          const t = (sk[k] ??= { uses: 0, dmg: 0, status: 0, heal: 0 });
          t.uses += v.uses; t.dmg += v.dmg; t.status += v.status; t.heal += v.heal;
        }
        dmg += r.mine; team += r.team; taken += r.taken; healed += r.healed; debuffs += r.debuffs; links += r.links;
        if (r.win) { wins++; hpw += r.hp; winTurns += r.turns; }
      };
      for (let k = 0; k < TIER_GAMES; k++) {
        const result = tierBattle(c.id, k);
        add(result);
        if (k < 12) { sn2++; if (result.win) sw++; }
        else { pn++; if (result.win) pw++; }
      }
      const n = sn2 + pn;
      const line = [c.id, c.rarity, c.name, c.base ?? c.id, sw, sn2, pw, pn, Math.round(dmg / n), wins ? (hpw / wins).toFixed(3) : '0',
        Math.round(team / n), Math.round(taken / n), Math.round(healed / n), (debuffs / n).toFixed(1), (links / n).toFixed(1), wins ? (winTurns / wins).toFixed(1) : '0',
        tierScore(wins / n, wins ? hpw / wins : 0, wins ? winTurns / wins : 0).toFixed(1)].join('\t');
      lines.push(line);
      console.log(line);
      // 1人ずつ書き足す（長い測定が途中で止まっても、そこまでの結果が残る）
      if (process.env.BALANCE_OUT) appendFileSync(process.env.BALANCE_OUT + '.partial', line + '\n');
      // わざごと：id わざ 使った回数(1戦あたり) 1回の与ダメ 1回の状態異常 1回の回復 本人の与ダメに占める割合
      for (const [k, v] of Object.entries(sk)) {
        const u = Math.max(1, v.uses);
        skillLines.push([c.id, k, (v.uses / n).toFixed(2), Math.round(v.dmg / u), (v.status / u).toFixed(2), Math.round(v.heal / u), dmg ? (v.dmg / dmg).toFixed(2) : '0'].join('\t'));
      }
    }
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, lines.join('\n') + '\n');
    if (process.env.BALANCE_SKILL_OUT) writeFileSync(process.env.BALANCE_SKILL_OUT, skillLines.join('\n') + '\n');
  }, 14_400_000);
});
