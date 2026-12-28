import { styledWeapons } from './basicStyles';
import { DEFAULT_DELAYS } from './delays';
import { evolveWeapon, evolvedWeapons } from './evolutions';
import { weaponIcon } from './icons';
import { passiveOf } from './passives';
import { MAX_SKILL_LEVEL, redStarSkillMult, SKILL_STEP } from './skillLevels';
import { masterSkill } from './skillMastery';
import { weaponLabel, type TankDef } from './tanks';
import { cooldownTurns } from './turns';
import { WEAPONS, scaleWeaponArea, type WeaponDef, type WeaponId } from './weapons';
import { swellDef, swellOf } from './growth';
import { PACE, type BasicKind, type ValleyHero, type ValleySkill } from './scroll';

/** 直進で撃つ弾丸系（DECISIONS 717）。壁で止まるが速く正確 */
const GUNNERS = new Set(['phantom_mirage','iron_gunner','quick_gunner','gambler']);

// ターン間隔と見下ろし戦のHPに合わせる。威力・範囲・弾数は各技の定義から取る。
export const ACTION_SEC = 1.8;
export const BASIC_SCALE = .137;
export const SKILL_SCALE = .36;
export const FORM_ICON = ['iai','smoke_step','smoke_flash','night_fireworks','glen_fist','glen_nest','glen_roar','setsuna_fang','setsuna_garden','setsuna_howl'];
export interface ValleyMove {
  w: WeaponDef; name: string; icon: string; level: number;
  art: ValleySkill; color: string; scale: number; power: number;
  /** scale にレベルの伸びを掛けたもの。攻撃力を通らない固定値（回復・盾・場の量）に使う */
  flat: number;
  opening: number; reuse: number;
}
export interface ValleyKit {
  unit: TankDef; passive?: string; passiveLevel: number; awakened: boolean;
  /** レベルの伸び（data/growth.ts） */
  swell: number;
  moves: ValleyMove[]; form?: ValleyMove;
}
type Levels = Partial<Record<WeaponId|'passive',number>>;

function effect(w:WeaponDef):ValleySkill {
  const a=w.warhead;
  if(w.cast==='hail'||a.freeze) return 'frost';
  if(w.smoke || w.leap || w.melee || w.swap || w.blink || w.hideSelf) return 'cut';
  if(a.heal || a.zone?.kind==='heal' || w.instant?.kind==='sanctuary' || w.cast==='rescue') return 'heal';
  if(w.teamShield || w.selfShield || a.wall || a.vineWall || a.vineBridge) return 'shield';
  if(a.buff || a.ammoMod || w.encoreBuff || w.bannerCall || w.cast==='tune' || a.turret) return 'rally';
  if(w.airstrike || w.meteor || a.cluster || a.keg) return 'meteor';
  if(a.drain || a.poison || a.bloom || w.cast==='soulChain' || w.cast==='abyss') return 'drain';
  if(w.breath || w.cast || a.zone || a.pull || w.instant) return 'burst';
  return 'fan';
}

/** 見下ろしの戦闘では近接で戦う英雄。飛ばす武器を、手に持って突く技として読み替える（レオナの旗槍 749。盾役なのに後ろから撃っていたバルドの剣・ドラクスの銛 763） */
const MELEE=new Set(['flag_captain','baldo','drax_hunter']);
const thrust=(w:WeaponDef):WeaponDef=>({...w,volley:undefined,melee:{damage:w.warhead.damage,reach:40,cooldown:.9}});

export function makeValleyHero(base:TankDef,levels:Levels={},stars=0,level=1,speed=1,awakened=false):ValleyHero {
  const swell=swellOf(level);
  const d=swellDef(base,level);
  const evo=evolvedWeapons(d,stars), style=styledWeapons(d,evo,WEAPONS);
  const passiveLevel=levels.passive??1;
  const move=(base:WeaponDef,slot:number,form=false):ValleyMove=>{
    const id=base.id, lv=levels[id]??1;
    const blast=1+(d.gearFx?.blast??0), area=1+(d.gearFx?.area??0);
    const gear=blast===1 && area===1 ? base : scaleWeaponArea(base,blast,area);
    const w=lv>=MAX_SKILL_LEVEL ? masterSkill(d.id,gear) : gear;
    const turns=cooldownTurns(w,DEFAULT_DELAYS);
    const scale=(1+SKILL_STEP*(lv-1))*redStarSkillMult(stars);
    const stat=d.statSkill?.weapon===id ? d.statSkill : undefined;
    const extra=stat?.kind==='moveSpeed' ? d.moveSpeed*stat.mult*swell : stat?.kind==='defense' ? (d.defense??0)*stat.mult : 0;
    const damage=w.smoke && 'damage' in w.smoke ? w.smoke.damage : w.airstrike?.bomb.damage ??
      w.melee?.damage ?? w.leap?.damage ?? w.warhead.damage;
    const color='#'+(w.fx?.color??0xffcf72).toString(16).padStart(6,'0');
    return { w, name:form ? w.name : weaponLabel(d,id,w.name), icon:weaponIcon(d,id)?.replace(/^icon_/,'')??'normal_archer',
      level:lv, art:effect(w), color, scale, flat:scale*swell, power:(damage*d.firepower+extra)*scale*(slot ? SKILL_SCALE : BASIC_SCALE)*(w.volley||w.split ? .85 : 1),
      // 第2技・第3技は連打できないよう待ち時間を長くする（DECISIONS 717、PACE.skillCd）。
      opening:w.mastery?.effect==='opening'?0:turns*ACTION_SEC*d.delayMult*(slot ? PACE.skillCd : 1),
      reuse:(turns+(slot ? 1 : 0))*ACTION_SEC*d.delayMult*(slot ? PACE.skillCd : 1) };
  };
  const moves=d.weapons.map((id,i)=>move(MELEE.has(d.id) && !i ? thrust(style[id]??WEAPONS[id]) : style[id]??WEAPONS[id],i));
  const normal=d.fieldForm?.normal;
  let form:ValleyMove|undefined;
  if(normal) {
    const base=WEAPONS[normal.move], up=evo.normal;
    form=move({...(up ? evolveWeapon(base,up.name.endsWith('真')?'shin':'kai') : base),
      id:'normal',name:normal.name,description:normal.description},0,true);
  }
  const first=moves[0], last=moves[moves.length-1];
  const basic:BasicKind=first.w.melee||first.w.leap ? 'slash' :
    ['staff','holy','flask','lute','darkstaff'].includes(d.barrelStyle??'') || d.fieldForm || first.w.warhead.turret ? 'orb'
    : GUNNERS.has(d.id) || GUNNERS.has(d.base ?? '') ? 'bullet' : 'arrow';
  const kit:ValleyKit={unit:d,passive:passiveOf(d,passiveLevel)?.title,passiveLevel,awakened,moves,form,swell};
  return {
    id:d.id, base:d.base, name:d.name, level, kit, hp:d.maxHp, armor:d.armor, speed:speed*(d.id==='shino' && passiveLevel>=5 ? 1.1 : 1), gear:d.gearFx,
    // オートは人が狙って撃つくらいの間隔（DECISIONS 717。仮）。手動の引き撃ちが主力。
    basic, power:first.power, reach:basic==='slash'?135:basic==='orb'?520:basic==='bullet'?640:600,
    interval:(first.w.warhead.turret?2.6:basic==='slash' ? 1.9:basic==='orb' ? 2.6:basic==='bullet' ? 2.0:2.3)*d.delayMult,
    art:last.art, skill:last.name, cd:last.reuse, color:last.color, icon:last.icon,
  };
}
