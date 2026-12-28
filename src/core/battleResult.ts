import { withMvp, type PerformanceRow } from './contrib';
import type { ScrollBattle } from './scrollBattle';
import type { ResultUnit } from './types';

/** 結果の画面が参照するものだけを受け渡す */
export interface ResultBattle {
  result: 'victory' | 'defeat';
  tanks: ResultUnit[];
  contrib: { performance(ids: number[]): PerformanceRow[] };
  record(): unknown;
  valley: { seconds: number; goal: number; kills: number; skills: number[]; participation?: number[] };
}

export function valleyResult(g: ScrollBattle): ResultBattle {
  if (!g.stage || g.state === 'play') throw new Error('未決着の戦闘です');
  const { seed, goal, name } = g.stage;
  const valley:ResultBattle['valley'] = { seconds:g.time, goal, kills:g.kills, skills:g.heroes.map(h=>h.skills) };
  // 対戦なら相手の3人も続けて並べる（番号は配列の順）
  const all = [g,...(g.rival ? [g.rival] : [])].flatMap((side,team)=>side.heroes.map(h=>({ side,h,team,id:team*g.heroes.length+h.index })));
  const tanks = all.map(({ side,h,team,id })=>({
    id, defId:h.def.id, team, alive:h.hp>0, hp:h.hp, maxHp:h.maxHp,
    stats:{
      damageDealt:h.damage, damageTaken:h.hurt, links:h.links,
      kills:side.enemies.filter(e=>e.rewardIndex !== undefined && e.killer===h.index).length,
    },
  }));
  const rows = all.map(({ h,id })=>({
    id, dealt:h.damage, prevented:h.prevented, chain:h.chainDamage, healed:h.healed, mvp:false,
  }));
  // 最後の3人を先頭に保つ。交代を往復しても同じ英雄は1行にまとめる。
  if(g.relieved.length) {
    const seconds=g.heroes.map(h=>g.activeTime(h));
    for(const {hero:h,seconds:duration,hp} of g.relieved) {
      let id=tanks.findIndex(t=>t.defId===h.def.id);
      if(id<0) {
        id=tanks.length;
        tanks.push({id,defId:h.def.id,team:0,alive:true,hp,maxHp:h.maxHp,
          stats:{damageDealt:0,damageTaken:0,links:0,kills:0}});
        rows.push({id,dealt:0,prevented:0,chain:0,healed:0,mvp:false});
        seconds.push(0); valley.skills.push(0);
      }
      seconds[id]+=duration; valley.skills[id]+=h.skills;
      const s=tanks[id].stats, row=rows[id];
      s.damageDealt+=h.damage; s.damageTaken+=h.hurt; s.links+=h.links;
      row.dealt+=h.damage; row.prevented+=h.prevented; row.chain+=h.chainDamage; row.healed+=h.healed;
    }
    for(const t of tanks) t.stats.kills=g.enemies.filter(e=>e.rewardIndex!==undefined && e.killerHero===t.defId).length;
    valley.participation=seconds.map(t=>g.time>0?t/g.time:0);
  }
  const replay = g.record();
  const result: ResultBattle['result'] = g.state==='won' ? 'victory' : 'defeat';
  return {
    tanks, result, valley,
    contrib:{ performance: ids=>withMvp(ids.map(id=>({...rows[id]}))) },
    record:()=>({ mode:'valley', seed, name, result, valley, tanks, replay }),
  };
}
