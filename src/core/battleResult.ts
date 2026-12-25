import type { Battle } from './battle';
import { withMvp, type ContribLedger } from './contrib';
import type { ScrollBattle } from './scrollBattle';
import type { TankState } from './types';

/** 結果で参照するものだけを受け渡す。従来は Battle を直接渡せる。 */
export interface ResultBattle {
  result: Battle['result'];
  tanks: Pick<TankState,'id'|'team'|'defId'|'hp'|'maxHp'|'alive'|'stats'|'mob'|'fled'|'dormant'|'splitParent'>[];
  turn: number;
  contrib: Pick<ContribLedger, 'performance'>;
  record(): unknown;
  placements?: Battle['placements'];
  scores?: Battle['scores'];
  setup?: Pick<Battle['setup'],'conquest'>;
  valley?: { seconds: number; goal: number; kills: number; skills: number[] };
}

export function valleyResult(g: ScrollBattle): ResultBattle {
  if (!g.stage || g.state === 'play') throw new Error('未決着の戦闘です');
  const { seed, goal, name } = g.stage;
  const valley = { seconds:g.time, goal, kills:g.kills, skills:g.heroes.map(h=>h.skills) };
  const tanks = g.heroes.map(h=>({
    id:h.index, defId:h.def.id, team:0, alive:h.hp>0, hp:h.hp, maxHp:h.maxHp,
    stats:{
      damageDealt:h.damage, damageTaken:h.hurt, shots:0, hits:0, perfectHits:0, terrainDestroyed:0, links:h.links,
      kills:g.enemies.filter(e=>e.rewardIndex !== undefined && e.killer===h.index).length,
    },
  }));
  const rows = g.heroes.map(h=>({
    id:h.index, dealt:h.damage, prevented:h.prevented, chain:h.chainDamage, healed:h.healed, mvp:false,
  }));
  const replay = g.record();
  const result = g.state==='won' ? 'victory' : 'defeat';
  return {
    tanks, result, valley, turn:0,
    contrib:{ performance: ids=>withMvp(ids.map(id=>({...rows[id]}))) },
    record:()=>({ mode:'valley', seed, name, result, valley, tanks, replay }),
  };
}
