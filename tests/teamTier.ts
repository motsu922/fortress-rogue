// 実行方法は docs/balance/party-tier.md を参照。1戦単位で中断後に再開できる。
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { HERO_LIST } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { DUO_GAMES, duoMates, tierBattle, tierMates, tierSetup, TIER_GAMES } from './tierBattle';

interface Job { id: TankId; k: number; pair?: TankId[] }
const key = (j: Job) => [j.id, j.k, ...(j.pair ?? [])].join('/');
if (isMainThread) {
  const output = process.argv[2];
  if (!output) throw Error('測定ファイルを指定してください');
  const seen = new Set(existsSync(output) ? readFileSync(output, 'utf8').split('\n').filter(Boolean).map(s => key(JSON.parse(s))) : []);
  const jobs: Job[] = [];
  const priority = ['clock_tinker', 'abyss_knight', 'marionetta', 'anemone', 'seraph_knight', 'olga'];
  const order = (id: string) => priority.includes(id) ? priority.indexOf(id) : 7;
  const heroes = HERO_LIST.slice().sort((a,b) => order(a.id) - order(b.id) || Number(b.rarity === 'SSR') - Number(a.rarity === 'SSR'));
  for (const { id } of heroes) {
    if (process.argv.includes('--duos')) {
      const pair = duoMates(id);
      for (const k of DUO_GAMES) jobs.push({ id, k, pair });
      continue;
    }
    const pair = tierMates(id);
    for (let k = 0; k < TIER_GAMES; k++) {
      if (k % 3 === 0) jobs.push({ id, k, pair });
      jobs.push({ id, k });
    }
  }
  // 数値を変えた英雄が自軍・敵軍のどちらにいても、その試合を再測定する。
  const changed = new Set(process.env.TIER_CHANGED?.split(',').filter(Boolean));
  const queue = jobs.filter(j => !seen.has(key(j)) && (!changed.size ||
    tierSetup(j.id, j.k, j.pair).units.some(u => changed.has(u.tankId))));
  const count = Math.min(queue.length, Number(process.argv[3] ?? 4));
  console.log('残り', queue.length, '並列数', count);
  for (let n = 0; n < count; n++) {
    const w = new Worker(new URL(import.meta.url));
    const next = () => {
      const job = queue.shift();
      if (job) w.postMessage(job);
      else void w.terminate();
    };
    w.on('message', row => {
      appendFileSync(output, JSON.stringify(row) + '\n');
      next();
    });
    next();
  }
} else {
  parentPort!.on('message', (job: Job) => {
    const { win, hp, turns, share, links, debuffs, healed, mine, duos } = tierBattle(job.id, job.k, job.pair);
    parentPort!.postMessage({ ...job, win, hp, turns, share, links, debuffs, healed, mine, duos });
  });
}
