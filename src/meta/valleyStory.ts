import { effectiveTankDef } from '../combat/loadout';
import { applyLevel, redStarSkillMult, SKILL_STEP } from '../core/battle';
import type { Difficulty } from '../core/types';
import type { ScrollBattle } from '../core/scrollBattle';
import { dropLevel, legendChance, rollDrop, type GearDrop } from './drops';
import { BOSS_ARTS } from '../data/bossArts';
import { weaponIcon } from '../data/icons';
import { FIELD_FOES, FOES, type BasicKind, type Foe, type Spawn, type ValleyHero, type ValleySkill, type ValleyStage, type ValleyLand, type ValleyBackdrop } from '../data/scroll';
import { storyStage } from '../data/story';
import { TANKS, type TankId } from '../data/tanks';
import { slotGearMods, unitById, type SaveData, type TeamSlot } from './collection';
import { awakening, skillLevelOf, unitLevel } from './progression';

// 既存の技をリアルタイム戦闘用にまとめる。配列順・編成位置には依存しない。
const kits: Partial<Record<TankId, [BasicKind, ValleySkill]>> = {
  guardian:['slash','shield'], storm:['arrow','fan'], vulcan:['orb','meteor'], vulcan_titan:['orb','rally'],
  phantom_mirage:['arrow','fan'], phantom:['slash','cut'], medic:['orb','heal'], crimson_sword:['slash','burst'],
  dragonblood:['slash','shield'], abyss_knight:['slash','drain'], seraph_knight:['slash','heal'],
  elf_archer:['arrow','shield'], shadow_hunter:['arrow','fan'], storm_dragoon:['arrow','burst'],
  frost_witch:['orb','frost'], star_princess:['orb','meteor'], smoke_alchemist:['orb','drain'],
  anemone:['orb','shield'], iron_gunner:['arrow','fan'], cat_blades:['slash','cut'], sakura_miko:['orb','heal'],
  twilight_priest:['orb','heal'], flower_fairy:['orb','drain'], powder_alchemist:['orb','meteor'],
  quick_gunner:['arrow','fan'], harmonia:['orb','rally'], marionetta:['orb','burst'], life_mage:['orb','drain'],
  magnet_tinker:['orb','burst'], firework_maker:['orb','meteor'], flag_captain:['arrow','rally'],
  gambler:['arrow','fan'], porter:['orb','rally'], clock_tinker:['orb','rally'], zakar:['orb','meteor'],
  drax_hunter:['arrow','shield'], baldo:['slash','shield'], olga:['orb','rally'], shino:['slash','cut'],
  glen:['orb','burst'], setsuna:['orb','frost'],
};
export const VALLEY_ART = {
  cut:['一閃','iai',6,'#ff6485'], fan:['連射','wind_arrow',7,'#60efbc'],
  meteor:['隕石','meteor',8,'#c998ff'], shield:['守護','guard',8,'#73cfff'],
  heal:['全体回復','repair',9,'#80ffa5'], frost:['凍結','frozen_ground',8,'#8ceaff'],
  burst:['衝撃波','thunder',7,'#ff9c52'], rally:['鼓舞','rally',9,'#ffd262'],
  drain:['吸収','holy',8,'#ea99ff'],
} as const;

export function valleyHero(save: SaveData, slot: TeamSlot): ValleyHero {
  const id = slot.tank;
  const unit = unitById(save,slot.unit) ?? save.units.find(u=>u.tank===id);
  const level = unit ? unitLevel(unit) : 1;
  const gear = slotGearMods(save,slot);
  const def = applyLevel(effectiveTankDef(id,slot.pilot ?? undefined,unit ? awakening(unit) : 0,0,
    gear,unit?.skills.passive),level);
  const [basic,art] = kits[id] ?? ['arrow','fan'];
  const [skill,fallback,cd,color] = VALLEY_ART[art];
  const [first,second,last] = def.weapons;
  const main = art === 'heal' && def.weapons.includes('repair') ? 'repair' : last ?? second ?? first;
  const mult = (w: typeof first) => 1 + SKILL_STEP * (unit ? skillLevelOf(unit,w)-1 : 0);
  const other = main === second ? last : second;
  const support = art === 'heal' || art === 'rally' || art === 'shield';
  const atk = def.firepower * redStarSkillMult(unit?.stars ?? 0);
  const melee = basic==='slash', spell = basic==='orb';
  return {
    id,base:def.base,name:def.name,level,basic,art,skill,cd,color,
    speed:gear?.moveRangeMult ?? 1, gear:def.gearFx,
    icon:weaponIcon(def,main)?.replace(/^icon_/,'') ?? fallback,
    hp:def.maxHp, armor:def.armor, power:(melee ? 47 : spell ? 49 : 40)*atk*mult(first),
    reach:melee ? 124 : spell ? 406 : 475, interval:(melee ? .45 : spell ? .81 : .56)*def.delayMult,
    skillScale:atk*mult(main)*(other ? 1+.5*(mult(other)-1) : 1)*(support ? def.supportMult ?? 1 : 1),
  };
}

// 足元と遠景の組み合わせを面ごとに選ぶ。各章の決戦にはボスの住処を使う。
const LOCATIONS: Record<string,ValleyBackdrop> = {
  canyon:'sunsetCanyon', bridge:'desertRuins', fortress:'twilightHighland', lair:'monsterLair',
  sky:'skyRuins', highland:'snowField',
};
const ARENAS: Record<number,ValleyBackdrop> = {
  1:'sunsetCanyon', 2:'graveyard', 3:'twilightHighland', 4:'skyRuins', 5:'desertRuins', 6:'twilightHighland',
  7:'monsterLair', 8:'graveyard', 9:'graveyard', 10:'volcano', 11:'volcano', 12:'monsterLair',
};
const LANDS: Record<ValleyBackdrop,ValleyLand> = {
  dayMeadow:'meadow', sunsetCanyon:'autumn', desertRuins:'autumn', snowField:'ice', skyRuins:'ice',
  twilightHighland:'ruins', graveyard:'ruins', monsterLair:'ash', volcano:'ash',
};

const TINT: Record<string,string> = {
  meadow:'#ffdf8c09', riverside:'#309dc91c', hills:'#bca62f20', canyon:'#df552535',
  highland:'#acd9fd24', bridge:'#58b3ba26', sky:'#9681db33', terraces:'#65bc6b1d',
  fortress:'#27346146', lair:'#57173e56',
};

export function valleyDrops(g: ScrollBattle, stageId: string, difficulty: Difficulty, rate = 1) {
  const drops: GearDrop[] = [];
  if (!g.stage || g.state === 'play') return drops;
  const ctx = { difficulty, story:{ stageId } };
  for (const e of g.enemies) {
    if (e.hp > 0 || e.rewardIndex === undefined) continue;
    const d = rollDrop(g.stage.seed, g.heroes.length + e.rewardIndex, difficulty, e.boss, e.x, e.z,
      dropLevel(ctx,e.boss), legendChance(ctx,e.boss), stageId, rate);
    if (d) drops.push(d);
  }
  return drops;
}

export function valleyGoal(turnGoal: number) { return Math.ceil(turnGoal * 1.25); }

/** 本来の敵は1体につき1回だけ報酬を抽選。取り巻きは戦績・経験値稼ぎに使わせない。 */
export function makeValleyStage(save: SaveData, stageId: string, seed: number): ValleyStage {
  const stage = storyStage(stageId);
  if (!stage) throw new Error('ステージが見つかりません');
  const party = save.team.slice(0,3).map(s=>valleyHero(save,s));
  if (!party.length) throw new Error('編成が空です');
  const chapter = Number(stageId.split('-')[0]);
  const rank = (chapter-1)*6+stage.no-1;
  const boss = BOSS_ARTS[stageId];
  const foes: Spawn[] = [];
  const path = stage.enemies.map((e,i)=>({ ...e,i })).sort((a,b)=>Number(a.i===0 && !!boss)-Number(b.i===0 && !!boss));
  const extra = 2+Math.floor(rank/18);
  const end = 850+(path.length-1)*640;
  for (const [k,enemy] of path.entries()) {
    const def = TANKS[enemy.id];
    const big = !!boss && enemy.i===0;
    const x = 850+k*640;
    const type: Foe = big ? 'dragon' : def.roleClass === 'support' || /mage|shaman|bomber|wisp|witch|summoner/.test(def.id)
      ? 'goblin_bomber' : /archer|gunner|sniper|hunt|harpy|marksman/.test(def.id) ? 'goblin_archer' : 'orc_warrior';
    const base = FOES[type];
    const growth = 1+rank*.021+(enemy.level ?? 1)*.009+(enemy.stars ?? 0)*.035;
    const scale = growth * (boss ? 1 : 1 + Math.max(0,rank-9)*.016);
    const damageScale = scale * (1 + Math.max(0,rank-6)*(boss ? .004 : .010));
    for(let i=0;i<extra;i++) {
      const local = FIELD_FOES[stage.stageId];
      const id: Foe = local ? local[(i+k)%local.length] : (i+k+chapter)%3 ? 'slime' : 'wolf';
      const f = FOES[id];
      foes.push({ id,x:x-300+i*59,z:0,stats:{...f,hp:Math.round(f.hp*scale),power:Math.round(f.power*damageScale),exp:0} });
    }
    foes.push({
      id:type, sprite:big ? 'chapter_boss_'+chapter : enemy.id, x,z:0, boss:big, rewardIndex:enemy.i,
      stats:{ ...base, exp:0, hp:Math.round((big ? 3400 : 260+Math.min(220,def.maxHp*.09))*scale),
        power:Math.round((big ? 70 : base.power*1.8)*damageScale),radius:big ? 83 : 33 },
    });
  }
  const backdrop = (boss && ARENAS[chapter]) || LOCATIONS[stage.stageId] || 'dayMeadow';
  return { name:stageId+'　'+stage.name,party,foes,seed,end,goal:valleyGoal(stage.turnGoal),
    panorama:boss ? 'boss'+String(chapter).padStart(2,'0') : backdrop,
    backdrop, land:LANDS[backdrop],
    bossName:boss?.title,warning:boss?.name,pattern:boss?.pattern,tint:TINT[stage.stageId] ?? '#0000' };
}
