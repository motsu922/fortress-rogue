import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { tierMates, tierSetup, TIER_GAMES } from './tierBattle';
import { partyTierScore } from './tierScore';
import type { PartyResult } from './tierScore';

interface Result extends PartyResult { id: TankId; k: number; pair?: TankId[] }

const out = process.argv[2];
const paths = process.argv.slice(3);
if (!out || !paths.length) throw Error('保存先と測定ファイルを指定してください');
const results = new Map<string, Result>();
const key = (id: string, k: number, pair: boolean) => [id, k, Number(pair)].join('/');
for (const path of paths) {
  // 再測定は後のファイルを優先。勝敗や点数で結果を選ばない。
  const seen = new Set<string>();
  for (const line of readFileSync(path, 'utf8').trim().split('\n')) {
    const row: Result = JSON.parse(line);
    const { id, k, pair, win, hp, turns, share } = row;
    const code = key(id, k, !!pair);
    if (seen.has(code) || typeof win !== 'boolean' || !Number.isInteger(k) || !Number.isInteger(turns) ||
        !(turns > 0 && hp >= 0 && hp <= 1 && share >= 0 && share <= 1.000001)) throw Error('測定値の不備 ' + code);
    seen.add(code);
    results.set(code, row);
  }
}
// 前の測定の共通21戦の点数のみ比較する。総合は配点が異なるため直接引き算しない。
const previous = new Map<string, { score: number; wins: number; tier: string }>();
const baseline = join(out, 'tier-75.csv');
if (existsSync(baseline)) {
  for (const line of readFileSync(baseline, 'utf8').trim().split(/\r?\n/).slice(1)) {
    const data = line.slice(1, -1).split('","');
    previous.set(data[data.length - 1], { score: Number(data[4]), wins: Number(data[5]), tier: data[1] });
  }
}
const wins = (data: Result[]) => data.filter(r => r.win).length;
const fmt = (x: number) => x.toFixed(1);
const raw = ['対象ID,編成,条件番号,シード,地形,味方1,味方2,敵,勝利,残HP率,手番,貢献率'];
const rows = HERO_LIST.map(hero => {
  const pair = tierMates(hero.id);
  const base: Result[] = [], chosen: Result[] = [];
  for (let k = 0; k < TIER_GAMES; k++) {
    for (const usePair of k % 3 === 0 ? [false, true] : [false]) {
      const code = key(hero.id, k, usePair);
      const r = results.get(code);
      if (!r || (usePair && r.pair?.join() !== pair.join())) throw Error('不足または編成違い ' + code);
      const { units, seed, stage } = tierSetup(hero.id, k, r.pair);
      (usePair ? chosen : base).push(r);
      raw.push([hero.id, usePair ? '得意' : '共通', k, seed, stage, units[1].tankId, units[2].tankId, units.slice(3).map(u => u.tankId).join('+'), Number(r.win), r.hp, r.turns, r.share].join(','));
    }
  }
  // 比較条件を1つずつ除く。得意編成でも実施した条件は両側から除外する。
  const scores = base.map(({ k }) => partyTierScore(base.filter(r => r.k !== k), chosen.filter(r => r.k !== k)).score);
  return { hero, prior: previous.get(hero.id), low: Math.min(...scores), high: Math.max(...scores), common: wins(base), story: wins(base.filter(r => r.k < 12)), versus: wins(base.filter(r => r.k >= 12)),
    special: wins(chosen), control: wins(base.filter(r => r.k % 3 === 0)), mates: pair.map(id => TANKS[id].name).join('＋'),
    ...partyTierScore(base, chosen) };
}).sort((a,b) => b.score - a.score);
if (results.size !== raw.length - 1) throw Error('測定件数が一致しません');
const count = rows.filter(r => r.hero.rarity === 'SSR' && r.score >= 60).length;
const csv = ['順位,Tier,英雄,レア,総合,共通21戦,得意7戦,貢献点,平均貢献率%,物語12勝数,対戦9勝数,共通21勝数,比較用7勝数,得意7勝数,得意編成の味方,ID,前回共通点,前回共通勝数,1条件除外の最低点,1条件除外の最高点'];
const lines = ['# アーチクロニクル　連携追加後のティア表', '',
  '開発版のAI戦。' + rows.length + '人を各28戦、計' + results.size.toLocaleString('ja-JP') + '戦で比較した。**SSRは' + rows.filter(r => r.hero.rarity === 'SSR').length + '人中' + count + '人がA以上**。', '',
  '## ティア早見表', ''];
for (const tier of ['SS', 'S', 'A', 'B', 'C', 'D']) {
  const names = rows.filter(r => r.tier === tier).map(r => r.hero.name + ' ' + fmt(r.score));
  if (names.length) lines.push('**' + tier + '**　' + names.join('、'), '');
}
lines.push('## 編成別の勝ち数', '',
  '共通は3組を交代した21戦。比較と得意は味方だけを替えた同条件の7戦で、比較の7戦は共通21戦に含まれる。勝ち数はチーム全体の成績。', '',
  '| 順位 | Tier | 英雄 | レア | 総合 | 共通 | 比較 | 得意 | 得意編成の味方 |',
  '|---:|:---:|---|:---:|---:|---:|---:|---:|---|');
rows.forEach((r, i) => {
  const top = [i + 1, r.tier, r.hero.name, r.hero.rarity, fmt(r.score)];
  lines.push('| ' + [...top, r.common + '/21', r.control + '/7', r.special + '/7', r.mates].join(' | ') + ' |');
  csv.push([...top, fmt(r.base), fmt(r.pair), fmt(r.contribution), fmt(r.share * 100), r.story, r.versus, r.common, r.control, r.special, r.mates, r.hero.id, r.prior?.score, r.prior?.wins, fmt(r.low), fmt(r.high)].join(','));
});
const focus = rows.filter(r => r.hero.rarity === 'SSR' && r.prior && !['SS','S','A'].includes(r.prior.tier));
if (focus.length) {
  lines.push('', '## 前回A未満だったSSRの変化', '',
    '前回と同じ配点の共通21戦で比較した。敵側の調整も含む。右端は共通条件を1つずつ除いたときの今回の総合点の幅。得意編成にもある条件は両方から除いた。', '',
    '| 英雄 | 前回の共通点 | 今回の共通点 | 勝数の変化 | 今回の総合 | 1条件を除いた総合 |',
    '|---|---:|---:|---:|---:|---:|');
  for (const r of focus) lines.push('| ' + [r.hero.name, fmt(r.prior!.score), fmt(r.base), r.prior!.wins + ' → ' + r.common,
    fmt(r.score), fmt(r.low) + '〜' + fmt(r.high)].join(' | ') + ' |');
}
const sensitive = rows.filter(r => r.hero.rarity === 'SSR' && r.score >= 60 && r.low < 60);
if (sensitive.length) lines.push('', '1条件を除くとAを下回ることがあるSSRは' + sensitive.map(r => r.hero.name).join('、') + '。');
lines.push('', '## 採点と注意点', '',
  '- 全員Lv41・赤★6・全技Lv5・装備と閃きなし。行動ゲージ制。仲間と対戦相手は強いAIで、物語の敵は各ステージの設定を使った。',
  '- 共通は物語5-1〜6-6の12戦と対戦9戦。前回と同じくアルト＋ルミナ、ミント＋エルド、カイエン＋リーフェを交代し、本人が含まれるとボルカに交代する。',
  '- 得意編成は編成例のうち、共通の比較枠と仲間が異なる最初の1組。物語の5-1、5-4、6-1、6-4と対戦3組の各1戦。共通のアルト＋ルミナ枠と敵、地形、乱数の初期値をそろえた。最強編成を探した結果ではない。',
  '- 共通50%＋得意30%＋貢献20%。共通と得意はそれぞれ前回と同じ勝率60点、勝ったときの残HP20点、勝つまでの速さ20点。平均5手番以下で速さは満点、15手番以上で0点。',
  '- 貢献は戦闘結果の集計を使用。攻撃、回復、守り、妨害、味方への強化・追加手番を含む。28戦で味方全体に占める本人の割合を平均し、1から残りの割合の3乗を引いて100倍。3人が均等なら約70点。1人に集中するほど加点が緩やかになる。',
  '- SSは75点、Sは64点、Aは60点、Bは53点、Cは46点以上。表示前の点で判定し、レア度による補正はしない。前回の順位制とは基準が異なる。',
  '- 得意編成は1勝で勝率が約14ポイント動く。対戦相手にも強化したセラフィナが含まれる。組み合わせによる差には仲間自身の強さや配置も影響する。手動操作や装備込みの強さは未測定。',
  '', '## 再測定', '', 'リポジトリのルートで実行する。仕様や数値を変えたら新しい測定ファイル名を使う。途中で止まった場合は同じコマンドを再実行すると残りから再開する。', '',
  '    npx rolldown tests/teamTier.ts --platform node --format esm --file dist/measure.mjs',
  '    node dist/measure.mjs dist/matches.jsonl 4',
  '    npx rolldown tests/teamTierReport.ts --platform node --format esm --file dist/report.mjs',
  '    node dist/report.mjs docs/balance dist/matches.jsonl');
mkdirSync(out, { recursive: true });
for (const [name, data] of [['party-tier.csv', csv], ['party-battles.csv', raw], ['party-tier.md', lines]] as const) {
  writeFileSync(join(out, name), (name.endsWith('.csv') ? '\ufeff' : '') + data.join('\n') + '\n');
}
console.log(lines.slice(0, 18).join('\n'));
