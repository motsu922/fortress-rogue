/**
 * 対戦（見下ろし・オート。DECISIONS 751）を測る。全英雄を同じ育ち具合にして、ランダムな編成どうしを戦わせる。
 *   bash tools/balance/duel.sh [試合数]        … 左右の公平さ・決着の秒数・英雄ごとの勝率
 *   node duel.mjs 番号 分割数 試合数 [レベル]
 */
import { readFileSync } from 'node:fs';
import { ScrollBattle } from '../../src/core/scrollBattle';
import { duelStage, duelHero } from '../../src/meta/duel';
import { DUEL } from '../../src/data/duel';
import { PVP } from '../../src/data/pvp';
import { HERO_LIST, type TankId } from '../../src/data/tanks';

const [, , part = '0', parts = '1', games = '400', level = '20'] = process.argv;
// 調整の試し：TUNE に {"hit":0.5,"hpMult":1,"tune":{...}} のファイルを渡すと、その値で測る
if (process.env.TUNE) {
  const o = JSON.parse(readFileSync(process.env.TUNE, 'utf8'));
  if (o.hit) (DUEL as { hit: number }).hit = o.hit;
  if (o.hpMult) PVP.hpMult = o.hpMult;
  if (o.tune) PVP.tune = o.tune;
}
let s = 77 + Number(part) * 7919;
const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const ids = HERO_LIST.map(h => h.id);
const hero = (id: TankId) => duelHero({ tankId: id, level: +level, stars: 3 });
const pick = () => { const a: TankId[] = []; while (a.length < 3) { const id = ids[Math.floor(rnd() * ids.length)]; if (!a.includes(id)) a.push(id); } return a; };
let a: TankId[] = [], b: TankId[] = [];
for (let i = 0; i < +games / +parts; i++) {
  // 左右の公平さも分かるよう、同じ組み合わせを入れ替えて2回戦う
  if (i % 2) [a, b] = [b, a]; else { a = pick(); b = pick(); }
  const seed = Math.floor(rnd() * 1e9);
  const g = new ScrollBattle(true, duelStage(a.map(hero), b.map(hero), seed, '測定'));
  g.input({ kind: 'energy' });
  while (g.state === 'play') { g.step(); g.events.length = g.rival!.events.length = 0; }
  console.log([g.state === 'won' ? 1 : 0, g.time.toFixed(1), a.join(), b.join(), g.heroes.map(h => Math.round(h.damage)).join(), g.rival!.heroes.map(h => Math.round(h.damage)).join()].join('\t'));
}
