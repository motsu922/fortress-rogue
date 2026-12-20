import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DUOS } from '../src/data/duos';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { pairHint, partnersOf, partyHints } from '../src/meta/synergy';
import { DUO_GAMES, duoMates, tierSetup } from './tierBattle';

// 固有連携の発動を観察する別枠。通常の順位計算には混ぜない。
interface Row { id: TankId; k: number; pair: TankId[]; win: boolean; duos: string[]; turns: number }
const [out, path] = process.argv.slice(2);
if (!out || !path) throw Error('保存先と固有連携の測定結果を指定してください');
const name = (id: TankId) => TANKS[id].name;
const rows = new Map<string, Row>();
for (const line of readFileSync(path, 'utf8').trim().split(/\r?\n/)) {
  const r: Row = JSON.parse(line);
  const key = r.id + '/' + r.k;
  if (rows.has(key) || !DUO_GAMES.includes(r.k) || typeof r.win !== 'boolean' || !Array.isArray(r.duos)
    || r.pair.join() !== duoMates(r.id).join()) throw Error('重複または条件違い ' + key);
  rows.set(key, r);
}
if (rows.size !== HERO_LIST.length * DUO_GAMES.length) throw Error('試合数が一致しません');
const raw = ['対象ID,味方1,味方2,条件番号,シード,地形,敵,勝利,手番,味方の発動順'];
const table = ['| 英雄 | 相手 | 固有 | 固有連携の相手 | 別測定の味方 | 勝数 | 本人の連携が発動した試合 |',
  '|---|---:|---:|---|---|---:|---:|'];
const count = new Map<string, { eligible: number; active: number; times: number }>();
for (const { id } of HERO_LIST) {
  const partners = partnersOf(id);
  const special = partners.filter(p => p.unique);
  const pair = duoMates(id);
  const titles = partyHints([id, ...pair]).filter(h => h.unique).map(h => h.title);
  let wins = 0, active = 0;
  for (const k of DUO_GAMES) {
    const row = rows.get(id + '/' + k);
    if (!row || row.duos.some(t => !titles.includes(t))) throw Error('試合または発動の不一致 ' + id + '/' + k);
    const { seed, stage, units } = tierSetup(id, k, pair);
    raw.push([id, ...pair, k, seed, stage, units.slice(3).map(u => u.tankId).join('+'), Number(row.win), row.turns, row.duos.join('→')].join(','));
    wins += Number(row.win);
    active += Number(row.duos.some(t => special.some(p => p.title === t)));
    for (const title of titles) {
      const rec = count.get(title) ?? { eligible: 0, active: 0, times: 0 };
      rec.eligible++;
      rec.active += Number(row.duos.includes(title));
      rec.times += row.duos.filter(t => t === title).length;
      count.set(title, rec);
    }
  }
  table.push('| ' + [name(id), partners.length, special.length, special.map(p => name(p.id)).join('・'), pair.map(name).join('＋'),
    wins + '/' + DUO_GAMES.length, active + '/' + DUO_GAMES.length].join(' | ') + ' |');
}
if (count.size !== DUOS.length) throw Error('試していない組があります');
const active = [...count.values()].filter(r => r.active).length;
const all = [...rows.values()];
// 初回の別技を入れる前の記録を保持し、勝敗・手番・発動名以外は全項目一致を確認する。
const before = readFileSync(join(out, 'duo-battles.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(s => s.split(','));
if (before.length !== all.length || before.some((r, i) => r.slice(0, 7).join(',') !== raw[i + 1].split(',').slice(0, 7).join(','))) {
  throw Error('前回と条件が異なります');
}
const former = before.map(r => r[9] ? r[9].split('→') : []);
const previous = new Set(former.flat());
const gains = DUOS.filter(d => !previous.has(d.title) && count.get(d.title)!.active > 0);
const md = ['# オート戦闘の固有連携　改善前後の比較', '',
  '英雄' + HERO_LIST.length + '人の連携相手と、固有連携' + DUOS.length + '組の発動条件をまとめた。相手は同じ人を1回だけ数え、全員に使える弾の連鎖は除外。', '',
  '通常の[ティア測定](party-tier.md)では使わない組も含めて、別枠のAI対戦を' + all.length + '戦実施。味方の固有連携が発動したのは' + all.filter(r => r.duos.length).length + '戦、発動した組は' + active + '組。', '',
  '[改善前](duos.md)と同じ味方・相手・ステージ・シードで測定。ティア表の1,092戦は今回のオート調整前の結果。', '',
  '| 指標 | 改善前 | 改善後 |', '|---|---:|---:|',
  '| 1回以上発動した組 | ' + previous.size + ' | ' + active + ' |',
  '| 味方の連携が発動した試合 | ' + former.filter(a => a.length).length + ' | ' + all.filter(r => r.duos.length).length + ' |',
  '| 合計発動回数 | ' + former.flat().length + ' | ' + all.flatMap(r => r.duos).length + ' |',
  '| 勝数 | ' + before.filter(r => r[7] === '1').length + ' | ' + all.filter(r => r.win).length + ' |', '',
  '前回発動しなかった' + (DUOS.length - previous.size) + '組のうち、今回発動したのは' + gains.length + '組。', '',
  '## 英雄ごとの相手', '',
  '別測定では、本人の技から始まる連携を優先して2人を選び、空きは本人が支援を受ける組を登録順に採用した。通常の対戦3編成と各1戦ずつ。発動欄は本人が支援した場合と受けた場合の両方を数えた。', '',
  ...table, '', '## 各連携の効果', '',
  '発動試合は、味方に2人がそろった試合のうち、効果が出た試合の数。同じ手番の二度撃ちでは1回まで。HP満タン、相棒が倒れた、先に強い盾を張った、AIが技を選ばなかったといった場合は発動しない。3戦のみの組もあり、対戦の勝数や発動頻度は参考値。', '',
  '| 名前 | 発動条件と効果 | 前回 | 今回 | 今回の発動回数 |', '|---|---|---:|---:|---:|'];
for (const d of DUOS) {
  const r = count.get(d.title)!;
  const hint = pairHint(d.from, d.to)!;
  const text = hint.text + (d.effect === 'haste' ? '（最大' + d.value + '短縮）' : '');
  md.push('| ' + [d.title, text + (hint.openingText ? '。' + hint.openingText : ''), former.filter(a => a.includes(d.title)).length + '/' + r.eligible, r.active + '/' + r.eligible, r.times].join(' | ') + ' |');
}
md.push('', '## 再測定', '', '    npx rolldown tests/teamTier.ts --platform node --format esm --file dist/measure.mjs',
  '    node dist/measure.mjs dist/duos.jsonl 4 --duos',
  '    npx rolldown tests/duoTierReport.ts --platform node --format esm --file dist/duos.mjs',
  '    node dist/duos.mjs docs/balance/after-77 dist/duos.jsonl');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'auto-duos.md'), md.join('\n') + '\n');
writeFileSync(join(out, 'auto-battles.csv'), '\ufeff' + raw.join('\n') + '\n');
console.log(md[4]);
