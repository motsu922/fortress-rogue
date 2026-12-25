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
import type { BasicKind, ValleyHero, ValleySkill } from './scroll';

// ターン間隔と見下ろし戦のHPに合わせる。威力・範囲・弾数は各技の定義から取る。
export const ACTION_SEC = 1.8;
export const BASIC_SCALE = .137;
export const SKILL_SCALE = .36;
export const FORM_ICON = ['iai','smoke_step','smoke_flash','night_fireworks','glen_fist','glen_nest','glen_roar','setsuna_fang','setsuna_garden','setsuna_howl'];
export interface ValleyMove {
  w: WeaponDef; name: string; icon: string; level: number;
  art: ValleySkill; color: string; scale: number; power: number;
  opening: number; reuse: number;
}
export interface ValleyKit {
  unit: TankDef; passive?: string; passiveLevel: number; awakened: boolean;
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

export function makeValleyHero(d:TankDef,levels:Levels={},stars=0,level=1,speed=1,awakened=false):ValleyHero {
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
    const extra=stat?.kind==='moveSpeed' ? d.moveSpeed*stat.mult : stat?.kind==='defense' ? (d.defense??0)*stat.mult : 0;
    const damage=w.smoke && 'damage' in w.smoke ? w.smoke.damage : w.airstrike?.bomb.damage ??
      w.melee?.damage ?? w.leap?.damage ?? w.warhead.damage;
    const color='#'+(w.fx?.color??0xffcf72).toString(16).padStart(6,'0');
    return { w, name:form ? w.name : weaponLabel(d,id,w.name), icon:weaponIcon(d,id)?.replace(/^icon_/,'')??'normal_archer',
      level:lv, art:effect(w), color, scale, power:(damage*d.firepower+extra)*scale*(slot ? SKILL_SCALE : BASIC_SCALE)*(w.volley||w.split ? .85 : 1),
      opening:w.mastery?.effect==='opening'?0:turns*ACTION_SEC*d.delayMult,
      reuse:(turns+(slot ? 1 : 0))*ACTION_SEC*d.delayMult };
  };
  const moves=d.weapons.map((id,i)=>move(style[id]??WEAPONS[id],i));
  const normal=d.fieldForm?.normal;
  let form:ValleyMove|undefined;
  if(normal) {
    const base=WEAPONS[normal.move], up=evo.normal;
    form=move({...(up ? evolveWeapon(base,up.name.endsWith('真')?'shin':'kai') : base),
      id:'normal',name:normal.name,description:normal.description},0,true);
  }
  const first=moves[0], last=moves[moves.length-1];
  const basic:BasicKind=first.w.melee||first.w.leap ? 'slash' :
    ['staff','holy','flask','lute','darkstaff'].includes(d.barrelStyle??'') || d.fieldForm || first.w.warhead.turret ? 'orb' : 'arrow';
  const kit:ValleyKit={unit:d,passive:passiveOf(d,passiveLevel)?.title,passiveLevel,awakened,moves,form};
  return {
    id:d.id, base:d.base, name:d.name, level, kit, hp:d.maxHp, armor:d.armor, speed, gear:d.gearFx,
    basic, power:first.power, reach:basic==='slash'?135:basic==='orb'?406:475,
    interval:(first.w.warhead.turret?2.3:basic==='slash' ? .52:basic==='orb' ? .81:.56)*d.delayMult,
    art:last.art, skill:last.name, cd:last.reuse, color:last.color, icon:last.icon,
  };
}
