import { describe, expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import { evolutionPlan, evolutionText } from '../src/data/evolutions';
import { passiveOf } from '../src/data/passives';
import { SWIPE_COOLDOWN } from '../src/data/scroll';
import { HERO_LIST, TANKS, weaponDescription, type TankId } from '../src/data/tanks';
import { energyOf } from '../src/data/valleyEnergy';
import { makeValleyHero } from '../src/data/valleyKit';
import { newSave } from '../src/meta/collection';
import { duelHero } from '../src/meta/duel';
import { makeValleyStage } from '../src/meta/valleyStory';
import { valleyStats } from '../src/ui/skillInfo';

function hero(id:TankId, lv=5, stars=1, passive=lv) {
  const levels=Object.fromEntries(TANKS[id].weapons.map(w=>[w,lv]));
  return makeValleyHero(effectiveTankDef(id,undefined,0,0,undefined,passive),{...levels,passive},stars);
}
function run(id:TankId, lv=5, stars=1, mates:TankId[]=['vulcan','medic']) {
  const stage=makeValleyStage(newSave(),'1-1',150);
  stage.party=[hero(id,lv,stars),...mates.map(t=>hero(t,1))];
  stage.terrain={walls:[],hills:[]};
  const g=new ScrollBattle(true,stage);
  g.input({kind:'energy'});g.input({kind:'skillAuto',on:false});
  const [h,mate]=g.heroes, [e,other]=g.enemies;
  for(const a of g.heroes) {
    a.def.speed=0; a.x=400+a.index*20; a.depth=0;
    a.hp=Math.floor(a.maxHp*.45); a.cooldown=60; a.recover=60;
  }
  for(const [i,t] of g.enemies.entries()){
    t.stats={...t.stats,speed:0,power:0,armor:undefined};
    Object.assign(t,{hp:100000,maxHp:100000,awake:true,depth:0,x:i===0?470:1000+i*100,z:0,air:0,tell:50});
  }
  const advance=(sec:number)=>{
    for(let step=0;step<Math.round(sec/FIXED_DT);step++) g.step();
  };
  const use=(slot:number,time=1.6)=>{
    g.energy=10;
    const ally=g.powers.picks(h,slot)==='mate';
    expect(g.powers.cast(h,slot,ally?mate:e,ally?undefined:e)).toBe(true);
    advance(time);
  };
  return {g,h,mate,e,other,advance,use,kit:h.def.kit!};
}

describe('現役英雄の育成と見下ろしの共有エネルギー戦',()=>{
  it('進化3段階の前後でLv5特典が別の特典に変わらず、育成説明に旧操作が残らない',()=>{
    const old=/フック|予測線|手番|ターン|クールダウン|ジャンプ|初手から|掘る/;
    for(const d of HERO_LIST){
      const labels=(stars:number)=>{
        const h=hero(d.id,5,stars), k=h.kit!;
        return [...k.moves,...(k.form?[k.form]:[])].map((m,i)=>{
          const label=m.w.mastery!.label;
          expect(label,d.id).not.toMatch(old);
          if(i<k.moves.length){
            expect(weaponDescription(d,m.w),d.id).not.toMatch(old);
            expect(valleyStats(h,i).join(' '),d.id).not.toMatch(/NaN|undefined|フック|ターン|手番/);
          }
          return label;
        });
      };
      const base=labels(1);
      for(const p of evolutionPlan(d)){
        expect(labels(6+p.red),d.id).toEqual(base);
        expect(evolutionText(p.weapon,p.tier,false,d.id),d.id).not.toMatch(old);
      }
      expect(passiveOf(d,5)?.text??'',d.id).not.toMatch(old);
    }
  });

  it('全英雄の赤★2・4・6は名前以外の戦闘定義も変える',()=>{
    for(const d of HERO_LIST) for(const p of evolutionPlan(d)){
      const weaponAt=(stars:number)=>{
        const w=hero(d.id,5,stars).kit!.moves[d.weapons.indexOf(p.weapon)].w;
        return {...w,name:'',description:'',mastery:undefined};
      };
      expect(weaponAt(6+p.red),d.id+'/'+p.weapon).not.toEqual(weaponAt(5+p.red));
    }
  });

  it('ロッテの決闘の持続、グレイヴの貫通上限、サクヤが傷を探す範囲も進化する',()=>{
    const duel=(stars:number)=>{
      const {h,use}=run('phantom_mirage',1,stars);
      use(1);
      return h.fx.duel!.time;
    };
    expect(duel(12)-duel(11)).toBeCloseTo(1.8);
    const pierce=(stars:number)=>{
      const {g,h,kit}=run('iron_gunner',1,stars);
      return g.links.flight(h,h,100,0,kit.moves[0]).pierce;
    };
    expect(pierce(8)-pierce(7)).toBe(2);
    const purge=(stars:number)=>{
      const {h,mate,use}=run('sakura_miko',1,stars);
      mate.x=h.x+185; mate.fx.hurtAt=0;
      use(2);
      return mate.fx.hurtAt;
    };
    expect(purge(11)).toBe(0);
    expect(purge(12)).toBeLessThan(0);
  });

  it('ザカールの竜は弱体を残し、冥府の門の赤★6は兵を強くする',()=>{
    const {use,e}=run('zakar');
    use(2,2); // 次の召喚兵の攻撃で消費される前に確認する
    expect(e.vuln).toBe(.25);
    const soldier=(stars:number)=>{
      const {g,use}=run('zakar',1,stars);
      use(1);
      const pet=g.powers.pets.at(-1)!;
      return {time:pet.time,damage:pet.damage};
    };
    expect(soldier(12).time).toBeGreaterThan(soldier(11).time);
    expect(soldier(12).damage).toBeGreaterThan(soldier(11).damage);
  });

  it.each(['twilight_priest','olga'] as const)('%s の赤★6は強化・盾・回復を同時に適用する',id=>{
    const {mate,use}=run(id,1,12);
    const hp=mate.hp;
    use(2);
    expect(mate.fx.boost).toBeGreaterThan(1);
    expect(mate.fx.actions).toBe(2);
    expect(mate.fx.barrier).toBeGreaterThan(0);
    expect(mate.hp).toBeGreaterThan(hp);
  });

  it.each(['glen','setsuna'] as const)('%s の赤★6の大技は防御低下も与える',id=>{
    const {g,h,kit}=run(id,5,12);
    g.powers.terrain(h,kit.moves[1],h,0);
    let weak=false;
    g.energy=10;
    expect(g.powers.cast(h,2,g.enemies[0],g.enemies[0])).toBe(true);
    for(let i=0;i<3/FIXED_DT;i++){
      g.step();
      weak ||= g.enemies.some(e=>e.vuln>0);
    }
    expect(weak).toBe(true);
  });

  it('アストレアは星門が開いている間だけ流星群を強化する',()=>{
    const rain=(gate:boolean)=>{
      const {g,h,use}=run('star_princess',1,12);
      if(gate) use(1);
      const before=h.damage;
      use(2,2.5);
      expect(g.powers.fields.some(z=>z.kind==='gate')).toBe(gate);
      return h.damage-before;
    };
    expect(rain(true)).toBeGreaterThan(rain(false)*1.25);
  });

  it('イグニスの赤★6は強化中に放った弾でHPを吸収する',()=>{
    const absorb=(stars:number)=>{
      const {h,use,advance}=run('life_mage',1,stars);
      use(1);
      h.cooldown=h.recover=0;
      advance(1.4);
      expect(h.damage).toBeGreaterThan(0);
      return h.healed/h.damage;
    };
    expect(absorb(11)).toBeCloseTo(.12,2);
    expect(absorb(12)).toBeCloseTo(.37,2);
  });

  it('サクヤの結界、マグナの大磁石、ルミナの隕石にも進化の効果が乗る',()=>{
    const field=run('sakura_miko',1,10);
    field.use(1);
    expect(field.mate.fx.barrier).toBeGreaterThan(0);
    const magnet=run('magnet_tinker',1,12);
    magnet.use(1);
    expect(magnet.e.fx.root).toBeGreaterThan(0);
    const meteor=run('vulcan',1,12);
    meteor.use(2);
    expect(meteor.g.powers.fields.some(z=>z.kind==='fire')).toBe(true);
    expect(meteor.e.slow).toBeGreaterThan(0);
  });

  it('マグナは1人に重なる印を消費し、2人以上のときだけ追加の倍率を得る',()=>{
    const crush=(first:number,second:number)=>{
      const {h,e,other,use}=run('magnet_tinker',1,8);
      e.fx.magnet=first;
      other.x=e.x+10;
      other.fx.magnet=second;
      use(2);
      expect(e.fx.magnet+other.fx.magnet).toBe(0);
      return h.damage;
    };
    expect(crush(2,0)).toBeGreaterThan(crush(1,0));
    expect(crush(1,1)).toBeGreaterThan(crush(2,0));
    expect(crush(4,4)).toBe(crush(2,2));
  });

  it('テオの改造薬は直進弾以外の技もLvで強化し、同じ技の再使用には残らない',()=>{
    const modified=(lv:number,stars:number)=>{
      const {g,mate,e,use,advance}=run('vulcan_titan',lv,stars);
      use(1);
      const fire=()=>{
        g.energy=10;
        expect(g.powers.cast(mate,2,e,e)).toBe(true);
        advance(1.5);
      };
      fire();
      const buff=mate.fx.tuned!;
      expect(buff.move.w.id).toBe('meteor');
      fire();
      expect(mate.fx.tuned).toBeUndefined();
      return buff;
    };
    const base=modified(1,1);
    expect(base.hits).toBe(3);
    expect(modified(4,1).mult).toBeGreaterThan(base.mult);
    expect(modified(5,12).hits).toBe(4);
  });

  it('2つ目の開幕特典も＋2。上限超過は技が成立してから補充する',()=>{
    const {g}=run('firework_maker');
    expect(g.energy).toBe(8);
    const stage=makeValleyStage(newSave(),'1-1',151);
    stage.party=[hero('shino'),hero('firework_maker'),hero('storm_dragoon')];
    const battle=new ScrollBattle(true,stage);
    battle.input({kind:'energy'});battle.input({kind:'energy'});
    expect(battle.energy).toBe(10);
    const stock=battle.openingStock;
    expect(stock).toBeGreaterThanOrEqual(6);
    const h=battle.heroes[0];
    expect(battle.powers.cast(h,1,battle.enemies[0])).toBe(true);
    expect(battle.openingStock).toBe(stock);
    battle.powers.release(h);
    expect(battle.energy).toBe(10);
    expect(battle.openingStock).toBe(stock-2);
  });

  it.each(['phantom','cat_blades','star_princess','seraph_knight','baldo','drax_hunter'] as const)('%s はLv5で消費が1軽くなる',id=>{
    const i=id==='star_princess'?1:2;
    for(const star of [1,12]) {
      const cost=(lv:number)=>energyOf(id,hero(id,lv,star).kit!.moves[i]).cost;
      expect(cost(5)).toBe(cost(4)-1);
    }
  });

  it.each(['vulcan','frost_witch','star_princess','olga'] as const)('%s の通常魔法弾は発射後に動いた敵へ追尾し、Lvで補正範囲が伸びる',id=>{
    const correction=(lv:number)=>{
      const {g,h,e,advance}=run(id,lv);
      e.x=700;h.cooldown=0;h.recover=0;
      advance(.05);
      const s=g.impacts.find(t=>t.owner===0)!;
      expect(s.tracking?.target).toBe(e);
      const origin=s.x;
      e.x=origin+220;
      advance(.05);
      expect(s.x).toBe(s.orb!.to.x);
      return s.x-origin;
    };
    expect(correction(5)).toBeGreaterThan(correction(1)+20);
  });

  it('シノはスワイプで短縮され、対戦相手にも速度が反映される',()=>{
    for(const lv of [1,5]){
      const {g,h}=run('shino',lv);
      g.input({kind:'evade',index:0,x:1,depth:0});
      expect(h.dash).toBeCloseTo(SWIPE_COOLDOWN*(lv===1 ? .5 : .25));
      expect(duelHero({tankId:'shino',skillLevels:{passive:lv}}).speed).toBe(lv===1?1:1.1);
    }
  });

  it.each(['storm','vulcan','flower_fairy'] as const)('%s のLv5の効果半径は弾頭と弾道の合計に効く',id=>{
    const radius=(lv:number)=>{
      const {g,h,advance}=run(id,lv);
      h.cooldown=h.recover=0;
      advance(.05);
      const shot=g.impacts.find(t=>t.owner===0)!;
      const pad=id==='storm'?h.def.kit!.unit.shotHitPad??0:0;
      return shot.flight!.head.blastRadius-pad;
    };
    expect(radius(5)/radius(4)).toBeCloseTo(1.2,2);
  });

  it('ミントの矢はLv2から着弾半径が伸びる',()=>{
    const radius=(lv:number)=>{
      const {g,h,advance}=run('storm',lv);
      h.cooldown=h.recover=0;advance(.05);
      return g.impacts.find(t=>t.owner===0)!.flight!.head.blastRadius;
    };
    expect(radius(2)).toBeGreaterThan(radius(1));
    expect(radius(5)).toBeGreaterThan(radius(4));
  });

  it.each(['guardian','crimson_sword','dragonblood','abyss_knight','seraph_knight','cat_blades','drax_hunter','baldo','glen'] as const)('%s のLv5通常攻撃は範囲の端の敵にも当たる',id=>{
    const edge=(lv:number)=>{
      const {h,g,e,other,advance,kit}=run(id,lv);
      if(id==='glen') g.powers.terrain(h,kit.moves[1],h,0);
      other.x=h.x+20; other.depth=other.stats.radius+43;
      other.z=37-other.stats.radius;
      g.powers.basic(h,e);
      if(id==='cat_blades') advance(.4);
      return other.hp<other.maxHp;
    };
    expect([edge(4),edge(5)]).toEqual([false,true]);
  });

  it.each(['phantom','shino','setsuna'] as const)('%s はLv5で斬り抜け先が1体分遠くなる',id=>{
    const end=(lv:number)=>{
      const {g,h,e,kit}=run(id,lv);
      if(id==='setsuna') g.powers.terrain(h,kit.moves[1],h,0);
      g.powers.basic(h,e);
      return h.x;
    };
    expect(end(5)-end(4)).toBe(42);
  });

  it.each(['medic','dragonblood','baldo'] as const)('%s は赤★6で元の攻撃・防御と追加の回復が両立する',id=>{
    const {g,h,mate,e,use}=run(id,5,12);
    expect(g.powers.picks(h,2)).toBe('foe');
    const before=mate.hp;
    use(2);
    expect(mate.hp).toBeGreaterThan(before);
    if(id==='medic') {
      expect(e.hp).toBeLessThan(e.maxHp);
      expect(e.vuln).toBeGreaterThan(0);
    } else {
      expect(g.powers.fields.some(t=>t.kind==='wall')).toBe(true);
      expect(mate.fx.barrier).toBeGreaterThan(0);
      if(id==='dragonblood') expect(h.fx.brace).toBeGreaterThan(0);
    }
  });

  it.each(['medic','twilight_priest','flower_fairy'] as const)('%s の赤★4回復は盾も与える',id=>{
    const {mate,use}=run(id,1,10);
    use(1);
    expect(mate.fx.barrier).toBeGreaterThan(0);
  });
});
