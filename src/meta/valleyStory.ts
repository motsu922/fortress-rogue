import type { PilotMods } from '../data/pilots';
import { effectiveTankDef } from '../combat/loadout';
import { applyLevel } from '../data/growth';
import type { ScrollBattle } from '../core/scrollBattle';
import { dropLevel, legendChance, rollDrop, type DropContext, type GearDrop } from './drops';
import { slopingField } from '../data/valleySlopes';
import { BOSS_ARTS } from '../data/bossArts';
import { foeLevel, swellOf } from '../data/growth';
import { makeValleyHero } from '../data/valleyKit';
import { AREA, FIELD_FOES, FOES, PACE, TOUGH, type FoeAi, type FoeStats, type Foe, type Spawn, type ValleyHero, type ValleyStage, type ValleyLand, type ValleyBackdrop } from '../data/scroll';
import { FIELD_MIDS, MID_ANY, MID_BOSS, MID_RULE, type MidId } from '../data/midBosses';
import { armorOf, armoredHp } from '../data/foeArmor';
import { STORY_STAGES, storyStage } from '../data/story';
import { TANKS, type TankDef } from '../data/tanks';
import { slotGearMods, unitById, type SaveData, type TeamSlot } from './collection';
import { lifeBuff } from './workshop';
import { awakening, unitLevel } from './progression';

/** extra：遠征の祝福・秘宝を能力に重ね、移動の速さを掛ける（DECISIONS 716） */
export function valleyHero(save: SaveData, slot: TeamSlot, extra?: { gear?: PilotMods; def?: (d: TankDef) => TankDef; speed?: number }): ValleyHero {
  const id = slot.tank;
  const unit = unitById(save,slot.unit) ?? save.units.find(u=>u.tank===id);
  const level = unit ? unitLevel(unit) : 1;
  const gear = extra?.gear ?? slotGearMods(save,slot);
  const base = applyLevel(effectiveTankDef(id,slot.pilot ?? undefined,unit ? awakening(unit) : 0,0,
    gear,unit?.skills.passive),level);
  const def = extra?.def ? extra.def(base) : base;
  const speed=(gear?.moveRangeMult??1)*(extra?.speed??1);
  const hero=makeValleyHero(def,unit?.skills,unit?.stars,level,speed,!!unit && awakening(unit)>0);
  const buffs=lifeBuff(save,unit?.uid);
  return buffs ? {...hero,life:buffs} : hero;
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

/** 倒した敵1体が落とす装備。種だけで決まるので、戦闘中の光の柱と結果画面の戦利品が必ず一致する（DECISIONS 748） */
export function valleyDropOf(stage: ValleyStage, e: { rewardIndex?: number; boss: boolean; x: number; z: number }, ctx: DropContext, rate = 1): GearDrop | null {
  if (e.rewardIndex === undefined) return null;
  return rollDrop(stage.seed, stage.party.length + e.rewardIndex, ctx.difficulty, e.boss, e.x, e.z,
    dropLevel(ctx,e.boss), legendChance(ctx,e.boss), ctx.story?.stageId, rate);
}
/** 決着したあとに受け取る装備（報酬つきの敵1体につき1回） */
export function valleyDrops(g: ScrollBattle, ctx: DropContext, rate = 1): GearDrop[] {
  const stage = g.stage;
  if (!stage || g.state === 'play') return [];
  return g.enemies.filter(e => e.hp <= 0).map(e => valleyDropOf(stage,e,ctx,rate)).filter(d => d !== null);
}

/** ★の目標時間。引いて撃つ戦いで長くなった分に合わせた（DECISIONS 717。仮） */
export function valleyGoal(stage: { id: string; turnGoal: number }) { return Math.ceil(stage.turnGoal * 3) + stageMids(stage.id).length * MID_RULE.goal; }

/**
 * 中ボス（DECISIONS 730・733）：奇数面は最後、偶数面と決戦の面は途中。7章からは2体出る。after は何組目の後か。
 * 場所に1種類なら、その場所へ来るたびに「場所の中ボス」と「どこにでも出る中ボス」を交代させる。
 */
export function stageMids(stageId: string): { id: MidId; after: number }[] {
  const stage = storyStage(stageId), own = stage && FIELD_MIDS[stage.stageId];
  if (!own) return [];
  const chapter = Number(stageId.split('-')[0]), boss = !!BOSS_ARTS[stageId];
  const visit = STORY_STAGES.filter(s => s.stageId === stage.stageId).findIndex(s => s.id === stageId);
  const pair = own.length > 1 ? own : [own[0], MID_ANY[(chapter+stage.no)%MID_ANY.length]], turn = visit%2;
  const last = stage.enemies.length-1, half = Math.max(0,Math.floor((last-1)/2));
  return chapter >= 7 && !boss ? [{ id:pair[turn],after:half },{ id:pair[1-turn],after:last }]
    : [{ id:pair[turn],after:boss || !(stage.no%2) ? half : last }];
}

/** 物語の面の、敵の攻撃に掛ける倍率（DECISIONS 745） */
export function storyTough(stageId: string) {
  const [c,n] = stageId.split('-').map(Number), t = TOUGH.power[c-1] ?? 1;
  return n === 6 ? Math.max(1,t*(TOUGH.boss[c-1] ?? 1)) : t;
}

/** 敵1体につく取り巻きの数。rank は面の順番（0 = 1-1） */
export const retinueCount = (rank: number) => 2+Math.floor(rank/18);

/** 本来の敵は1体につき1回だけ報酬を抽選。取り巻きは戦績・経験値稼ぎに使わせない。遠征・イベントは tough=1 で土台だけ使う */
export function makeValleyStage(save: SaveData, stageId: string, seed: number, tough = storyTough(stageId)): ValleyStage {
  const stage = storyStage(stageId);
  if (!stage) throw new Error('ステージが見つかりません');
  const party = save.team.slice(0,3).map(s=>valleyHero(save,s));
  if (!party.length) throw new Error('編成が空です');
  const chapter = Number(stageId.split('-')[0]);
  const rank = (chapter-1)*6+stage.no-1;
  const boss = BOSS_ARTS[stageId];
  const foes: Spawn[] = [];
  const path = stage.enemies.map((e,i)=>({ ...e,i })).sort((a,b)=>Number(a.i===0 && !!boss)-Number(b.i===0 && !!boss));
  const extra = retinueCount(rank);
  const mids = stageMids(stageId), last = path.length-1;
  const slot = (k: number) => k+mids.filter(m=>m.after<k).length;
  const at = (n: number) => AREA.first+n*AREA.pitch;
  const end = at(last+mids.length);
  for (const [k,enemy] of path.entries()) {
    const def = TANKS[enemy.id];
    const big = !!boss && enemy.i===0;
    const area = slot(k), x = at(area);
    const type: Foe = big ? 'dragon' : def.roleClass === 'support' || /mage|shaman|bomber|wisp|witch|summoner/.test(def.id)
      ? 'goblin_bomber' : /archer|gunner|sniper|hunt|marksman/.test(def.id) ? 'goblin_archer' : 'orc_warrior';
    const base = FOES[type];
    // 見下ろしの動き（DECISIONS 717）。飛ぶ魔物は空、盾・岩の魔物は正面を守り、それ以外の近接は突進する。
    const ai: FoeAi = big ? 'melee' : def.flying ? 'flier' : /shield|golem|guard|knight|turtle|mimic/.test(def.id) ? 'shield'
      : (base as FoeStats).ai ?? (k % 2 ? 'charger' : 'melee');
    const growth = 1+rank*.021+(enemy.level ?? 1)*.009+(enemy.stars ?? 0)*.035;
    // 戦いが長くなった分、後半の伸びをゆるめる（DECISIONS 717。仮）。
    const scale = growth * (boss ? 1 : 1 + Math.max(0,rank-9)*.008);
    const damageScale = scale * (1 + Math.max(0,rank-6)*(boss ? .003 : .005));
    for(let i=0;i<extra;i++) {
      const local = FIELD_FOES[stage.stageId];
      // 2組目からは空を飛ぶ取り巻きも混ぜる（山なりの爆発が届かず、直進の弾で落とす相手）。
      const flier = rank >= 2 && i === extra-1 && k % 2 === 1;
      const id: Foe = flier ? 'mob_harpy' : local ? local[(i+k)%local.length] : (i+k+chapter)%3 ? 'slime' : 'wolf';
      const f = FOES[id], armor = armorOf(id,rank);
      foes.push({ id,area,x:x-300+i*59,z:0,stats:{...f,armor,hp:armoredHp(armor,Math.round(f.hp*scale*PACE.foeHp),rank,false),power:Math.round(f.power*damageScale*PACE.foePower),exp:0} });
    }
    const armor = big ? undefined : armorOf(enemy.id,rank);
    foes.push({
      id:type, sprite:big ? 'chapter_boss_'+chapter : enemy.id, x,z:0, area, boss:big, rewardIndex:enemy.i,
      stats:{ ...base, ...(ai === 'flier' ? { reach:60, speed:Math.max(base.speed,150) } : {}), ai, armor, exp:0,
        hp:armoredHp(armor,Math.round((big ? 3400*PACE.bossHp : (260+Math.min(220,def.maxHp*.09))*PACE.foeHp)*scale),rank,true),
        power:Math.round((big ? 70 : base.power*1.8)*damageScale*PACE.foePower),radius:big ? 83 : 33 },
    });
  }
  mids.forEach((m,i) => {
    const d = MID_BOSS[m.id], growth = (rank ? 1 : MID_RULE.debut)*(1+rank*.021+(rank>9 ? (rank-9)*.008 : 0));
    foes.push({ id:m.id,mid:m.id,area:m.after+1+i,x:at(m.after+1+i),z:0,stats:{ hp:Math.round(d.hp*growth*(mids.length>1 ? MID_RULE.pair : 1)),power:Math.round(d.power*growth*(1+Math.max(0,rank-6)*.005)*PACE.foePower),
      speed:d.speed,reach:d.reach,radius:d.radius,exp:0 } });
  });
  const backdrop = (boss && ARENAS[chapter]) || LOCATIONS[stage.stageId] || 'dayMeadow';
  // 攻撃は tough、HPはその一部。どちらも、この面に着くころのレベルの伸び（DECISIONS 746）を掛ける。甲殻のHPは「当てる回数」なので伸ばさない
  const swell = swellOf(foeLevel(rank));
  for (const { stats } of foes) if (stats) {
    const shell = stats.armor?.kind === 'shell';
    stats.power = Math.round(stats.power*tough*swell);
    if (!shell) stats.hp = Math.round(stats.hp*(1+(tough-1)*TOUGH.hp)*swell*(tough > 1 ? TOUGH.body[chapter-1] ?? 1 : 1));
    if (stats.armor && !shell) stats.armor = { ...stats.armor, value:Math.round(stats.armor.value*swell) };
  }
  return { name:stageId+'　'+stage.name,party,foes,seed,end,goal:valleyGoal(stage),
    terrain:slopingField(stage.stageId,chapter),
    ...(tough > 1 ? { rest:TOUGH.rest[chapter-1] } : {}),
    panorama:boss ? 'boss'+String(chapter).padStart(2,'0') : backdrop,
    backdrop, land:LANDS[backdrop], ...(chapter === 1 ? { tactics:true } : {}),
    bossName:boss?.title,warning:boss?.name,pattern:boss?.pattern,tint:TINT[stage.stageId] ?? '#0000' };
}
