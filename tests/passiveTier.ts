import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { HERO_LIST, TANKS, type TankId } from '../src/data/tanks';
import { PVP, pvpTune } from '../src/data/pvp';
import { passiveOf } from '../src/data/passives';
import { battleStageScale } from '../src/data/stages';
import { mirroredProps } from '../src/data/props';
import { STAR_MAX, initialStars } from '../src/meta/collection';
import { maxLevelFor } from '../src/meta/progression';
import { play, tierMates } from './tierBattle';
import { partyTierScore } from './tierScore';
import type { UnitSetup } from '../src/core/types';

// 手順は docs/balance/build-125/README.md。ゲームと同じ対戦補正で、本人のパッシブだけを替える。
const ids = HERO_LIST.map(h => h.id);
const stages = ['canyon', 'highland', 'bridge', 'sky'];
const common: TankId[][] = [
  ['guardian', 'vulcan'], ['storm', 'twilight_priest'],
  ['crimson_sword', 'elf_archer'], ['phantom', 'clock_tinker'],
];

function build(tankId: TankId, team: number, passive: number): UnitSetup {
  const t = TANKS[tankId], tune = pvpTune(tankId);
  // SSRでも割り振れる範囲に固定（4・4・5とパッシブ5で14ポイント）。
  const skillLevels = Object.fromEntries(t.weapons.map((w, i) => [w, i === t.weapons.length - 1 ? 5 : 4]));
  if (passiveOf(t)) skillLevels.passive = passive;
  return {
    tankId, team, name: t.name, controller: 'ai', difficulty: PVP.defenseAi,
    level: maxLevelFor(STAR_MAX), stars: STAR_MAX, tankLimitBreak: STAR_MAX - initialStars(tankId),
    skillLevels, noExecute: PVP.noExecute, hpMult: tune.hp, firepowerMult: tune.dmg,
  };
}

type Job = { id: TankId; k: number; lv: number };
const key = (j: Job) => [j.id, j.k, j.lv].join('/');

function match({ id, k, lv }: Job) {
  // 32〜47は0〜15と同一の対戦相手・地形・シード。味方だけを編成例に替える。
  const i = k % 32, seed = 125000 + i, stage = stages[i % 4];
  const pair = k >= 32 ? tierMates(id) : common[(i + Math.floor(i / 4)) % 4].map(t => t === id ? 'powder_alchemist' : t);
  const rivals = [0, 1, 2].map(n => ids[(i * 11 + n * 17 + 4) % ids.length]);
  const units = [build(id, 0, lv), ...pair.map(t => build(t, 0, 1)), ...rivals.map(t => build(t, 1, 1))];
  const result = play(units, seed, stage, { props: mirroredProps(seed), stageScale: battleStageScale(6, false) });
  return { id, k, lv, seed, stage, pair, rivals, ...result };
}
type Row = ReturnType<typeof match>;

function run(path: string, workers: number) {
  if (!path || !Number.isInteger(workers) || workers < 1) throw Error('出力先と並列数を指定してください');
  const done = new Map<string, Row>();
  if (existsSync(path)) {
    for (const line of readFileSync(path, 'utf8').split('\n').filter(Boolean)) {
      const row: Row = JSON.parse(line);
      if (done.has(key(row))) throw Error('重複 ' + key(row));
      done.set(key(row), row);
    }
  }
  const jobs: Job[] = [];
  const manifest = HERO_LIST.map(d => ({
    id: d.id, name: d.name, rarity: d.rarity, passive: passiveOf(d, 5), weapons: d.weapons, mates: tierMates(d.id),
  }));
  for (let i = 0; i < 16; i++) {
    for (const k of [i, i + 32, i + 16]) for (const h of manifest) for (const lv of h.passive ? [1, 5] : [1]) {
      const j = { id: h.id, k, lv };
      if (!done.has(key(j))) jobs.push(j);
    }
  }
  function report() {
    const result = manifest.map(h => {
      const measure = (lv: number) => {
        const rows = Array.from({ length: 48 }, (_, k) => done.get(key({ id: h.id, k, lv: h.passive ? lv : 1 }))!);
        if (rows.some(r => !r)) throw Error('測定不足 ' + h.id);
        const wins = (a: Row[]) => a.filter(r => r.win).length;
        return {
          ...partyTierScore(rows.slice(0, 32), rows.slice(32)), wins: wins(rows),
          baseWins: wins(rows.slice(0, 32)), matched: wins(rows.slice(0, 16)), pairWins: wins(rows.slice(32)),
          outcomes: rows.map(r => Number(r.win)),
        };
      };
      return { ...h, low: measure(1), high: measure(5) };
    }).sort((a, b) => b.high.score - a.high.score);
    writeFileSync(path + '.report', JSON.stringify(result));
  }
  if (!jobs.length) return report();
  let remaining = jobs.length;
  const count = Math.min(workers, remaining);
  for (let i = 0; i < count; i++) {
    const worker = new Worker(__filename);
    const next = () => {
      const job = jobs.shift();
      if (job) worker.postMessage(job);
      else void worker.terminate();
    };
    worker.on('message', (row: Row) => {
      appendFileSync(path, JSON.stringify(row) + '\n');
      done.set(key(row), row);
      if (--remaining === 0) report();
      next();
    });
    next();
  }
}

if (isMainThread) run(process.argv[2], Number(process.argv[3] ?? 6));
else parentPort!.on('message', (job: Job) => parentPort!.postMessage(match(job)));
