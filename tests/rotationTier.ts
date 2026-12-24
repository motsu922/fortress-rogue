import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { FIXED_DT } from '../src/data/balance';
import { AiController } from '../src/ui/aiController';
import { HERO_LIST, TANKS, type TankId } from '../src/data/tanks';
import { TEAM_EXAMPLES } from '../src/data/synergies';
import { PVP, pvpTune } from '../src/data/pvp';
import { passiveOf } from '../src/data/passives';
import { battleStageScale } from '../src/data/stages';
import { mirroredProps } from '../src/data/props';
import { STAR_MAX, initialStars } from '../src/meta/collection';
import { maxLevelFor } from '../src/meta/progression';

// 1巡は全員が各陣営の各枠を一度ずつ担当。異なる巡では仲間・相手・地形を替える。
const n = HERO_LIST.length;
const stages = ['canyon', 'highland', 'bridge', 'sky'];
interface Fixture { index: number; seed: number; stageId: string; ids: TankId[] }

function rotation(index: number): Fixture {
  const round = Math.floor(index / n), seed = 696000 + index;
  const rng = new Rng(696 + round);
  const deck = [...HERO_LIST];
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { index, seed, stageId: stages[round % stages.length],
    ids: [0, 1, 4, 10, 18, 23].map(offset=>deck[(index + offset) % n].id) };
}

// ゲーム内の編成例同士を対戦させる。同じ顔合わせ、同一人物の重複を避ける。
// 各巡では全組が1度ずつ、同じ地形・シードで左右を入れ替えて戦う。
function fixtures(rounds: number): Fixture[] {
  const teams = TEAM_EXAMPLES.map(t => t.members);
  if (teams.length % 2 || rounds >= teams.length) throw Error('編成と巡数を見直してください');
  const used = teams.map(() => new Set<number>());
  const result: Fixture[] = [];
  const rng = new Rng(698);
  for (let r=0; r<rounds; r++) {
    const order = teams.map((_,i)=>i);
    for (let i=order.length-1; i>0; i--) {
      const j = rng.int(0,i);
      [order[i],order[j]] = [order[j],order[i]];
    }
    const pairs: [number,number][] = [];
    function choose(left:number[]):boolean {
      if (!left.length) return true;
      const [a,...rest] = left;
      for (const b of rest) {
        if (used[a].has(b) || teams[a].some(id=>teams[b].includes(id))) continue;
        pairs.push([a,b]);
        if (choose(rest.filter(k=>k!==b))) return true;
        pairs.pop();
      }
      return false;
    }
    if (!choose(order)) throw Error('重複のない組み合わせがありません');
    for (const [a,b] of pairs) {
      used[a].add(b);
      used[b].add(a);
      const seed = 698000 + result.length/2;
      const slots = (team:number)=>[0,1,2].map(i=>teams[team][(i+r)%3]);
      for (const [x,y] of [[a,b],[b,a]]) result.push({index:result.length, seed,
        stageId:stages[r%stages.length], ids:[...slots(x),...slots(y)]});
    }
  }
  return result;
}

function game({index, seed, stageId, ids}: Fixture) {
  const units = ids.map((id,slot) => {
    const h = TANKS[id];
    const tune = pvpTune(h.id);
    const skillLevels = Object.fromEntries(h.weapons.map((w, i) => [w, i === h.weapons.length - 1 ? 5 : 4]));
    if (passiveOf(h)) skillLevels.passive = 5;
    return { tankId: h.id, name: h.name, team: slot < 3 ? 0 : 1, controller: 'ai' as const,
      difficulty: PVP.defenseAi, level: maxLevelFor(STAR_MAX), stars: STAR_MAX,
      tankLimitBreak: STAR_MAX - initialStars(h.id), skillLevels, noExecute: PVP.noExecute,
      hpMult: tune.hp, firepowerMult: tune.dmg };
  });
  const b = new Battle({seed, stageId, units, mode:'vsAi', atb:true, props: mirroredProps(seed), stageScale: battleStageScale(6,false)});
  const ai = new AiController(b);
  const players = units.map(u => ({ id: u.tankId, name:u.name, turns:0, actions: [] as string[] }));
  let turns = 0;
  for (let i = 0; i < 2500000 && turns < 1000; i++) {
    for (const e of b.drainEvents()) {
      if (e.type === 'turnStart') {
        if (players[e.unitId]) players[e.unitId].turns++;
        turns++;
        ai.begin(e.unitId);
      }
    }
    if (b.phase === 'over') break;
    if (b.phase === 'aiming') {
      const active = b.active, log = b.commandLog.length;
      ai.update(FIXED_DT);
      if (active && players[active.id] && b.commandLog.slice(log).some(c => c.cmd.type === 'fire'))
        players[active.id].actions.push(active.weaponId);
    }
    b.step();
  }
  if (b.phase !== 'over') throw Error('未決着 '+seed);
  const ledger = b.contrib.totals();
  return { index, seed, stageId, turns, result:b.result, players:players.map((p,i) =>
    ({ ...p, damage:b.tanks[i].stats.damageDealt, contribution:ledger.get(i)?.total ?? 0,
      remaining:b.tanks[i].alive ? Math.max(0,b.tanks[i].hp) : 0, maxHp:b.tanks[i].maxHp })) };
}

function run(path: string, rounds: number, workers: number) {
  if (!path || ![rounds,workers].every(x=>Number.isInteger(x) && x>0)) throw Error('出力先、巡数、並列数が必要です');
  const schedule = process.argv.includes('--pairs') ? fixtures(rounds)
    : Array.from({length:n*rounds},(_,i)=>rotation(i));
  if (process.argv.includes('--schedule')) {
    console.log(JSON.stringify(schedule));
    return;
  }
  const done = new Set<number>();
  if (existsSync(path)) for (const line of readFileSync(path,'utf8').split('\n').filter(Boolean)) {
    const {index,seed,stageId,players} = JSON.parse(line) as ReturnType<typeof game>;
    const fixture = schedule[index];
    if (!fixture || seed !== fixture.seed || stageId !== fixture.stageId ||
        players.length !== 6 || players.some((p,i)=>fixture.ids[i]!==p.id || !(p.maxHp>0)))
      throw Error('再開用データと測定条件が一致しません '+index);
    if (done.has(index)) throw Error('重複 '+index);
    done.add(index);
  }
  const jobs = schedule.filter(job=>!done.has(job.index));
  const count = Math.min(jobs.length, workers);
  for (let i=0;i<count;i++) {
    const worker = new Worker(__filename);
    function next() {
      const job = jobs.shift();
      if (job === undefined) void worker.terminate();
      else worker.postMessage(job);
    }
    worker.on('message',(row: ReturnType<typeof game>)=>{
      appendFileSync(path, JSON.stringify(row)+'\n');
      next();
    });
    next();
  }
}
if (isMainThread) run(process.argv[2], Number(process.argv[3] ?? 8), Number(process.argv[4] ?? 8));
else parentPort!.on('message',(job:Fixture)=>parentPort!.postMessage(game(job)));
