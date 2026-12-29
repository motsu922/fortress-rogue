import { effectiveTankDef, gearKeyActive } from '../combat/loadout';
import { GEAR_MAIN } from '../data/gear';
import { GEAR_ART, LEGEND_SHEET } from '../data/gearArt';
import { applyLevel, swellDef } from '../data/growth';
import { GEAR_SLOTS, GEAR_SLOT_LABEL, PILOTS, type GearFx, type GearSlot } from '../data/pilots';
import type { ValleyHero } from '../data/scroll';
import { speedOf } from '../data/turns';
import { equipGear, equippedBy, gearById, slotEquip, slotGearMods, type HeroUnit, type TeamSlot } from '../meta/collection';
import { baseText, effectAmount, effectLabel, gearLv, gearRarity, gearScore, gearSlot, mainText, optText, plusLabel, uniqueInactive, type GearItem } from '../meta/gear';
import { awakening, unitLevel } from '../meta/progression';
import { persist, save } from '../meta/store';
import type { DrawSkill, StorySession } from '../scroll/storyRoster';
import { button, el } from './panelParts';
import { atkValue } from './skillInfo';
import { storyGrowth } from './storyGrowth';

const slotIcon={weapon:'swords',armor:'armor',accessory:'ring'};
function gearPicture(part:GearSlot, g?:GearItem) {
  const index=g?LEGEND_SHEET.indexOf(g.id):-1;
  if(index>=0) {
    const pic=el('span','','gear-art legend');
    pic.style.backgroundPositionX=(index*100/(LEGEND_SHEET.length-1))+'%';
    return pic;
  }
  const pic=el('img','','gear-art');
  pic.alt=''; pic.loading='lazy';
  pic.src='sprites/'+(g && GEAR_ART.has(g.id)?'gear/gear_'+g.id:'icons/icon_ui_'+slotIcon[part])+'.png';
  return pic;
}

/** 実際に選んだ時だけ、交代後の本人と3部位・閃きから装備前後を試算する。 */
function comparison(u:HeroUnit, slot:TeamSlot, part:GearSlot, g?:GearItem) {
  const next={...slot};
  if(part==='accessory') {next.gear=g?.uid??null; next.pilot=g?.id??null;}
  else next[part]=g?.uid??null;
  const stats=(s:TeamSlot)=>{
    const lv=unitLevel(u);
    const base=effectiveTankDef(u.tank,s.pilot??undefined,awakening(u),0,slotGearMods(save,s),u.skills.passive);
    const d=swellDef(applyLevel(base,lv),lv);
    return {basic:[d.maxHp,atkValue(d.firepower),d.defense??0,speedOf(d)],fx:d.gearFx};
  };
  const before=stats(slot),after=stats(next);
  const box=el('div','','gear-compare');
  const previous=gearById(save,slotEquip(slot,part));
  const heading=el('b',g?'付け替えた後の能力':'外した後の能力');
  heading.append(el('small',(previous?PILOTS[previous.id].name:'未装備')+' → '+(g?PILOTS[g.id].name:'未装備')));
  box.append(heading);
  function line(label:string,from:number,to:number,format:(n:number)=>string=String) {
    const row=el('span');
    row.append(el('small',label),el('span',format(from)),el('i','→'),
      el('b',format(to),to>from?'gain':to<from?'loss':''));
    box.append(row);
    return row;
  }
  ['HP','攻撃力','防御力','素早さ'].forEach((label,i)=>line(label,before.basic[i],after.basic[i]));
  // 会心などは表示上の攻撃力だけでは比べられない。戦闘で使う上限適用後の追加効果を表示。
  const keys=Object.keys({...before.fx,...after.fx}) as (keyof GearFx)[];
  for(const k of keys) {
    const key=k==='uKillCd'?'u_killCd':k==='uHeadCd'?'u_headCd':k;
    const from=before.fx?.[k]??0, to=after.fx?.[k]??0;
    if(!gearKeyActive(key,u.tank) || effectAmount(key,from)===effectAmount(key,to)) continue;
    line(effectLabel(key),from,to,n=>n?effectAmount(key,n):'―').className='gear-effect';
  }
  const items=GEAR_SLOTS.map(p=>gearById(save,slotEquip(next,p))).filter((x):x is GearItem=>!!x);
  for(const item of items) if(uniqueInactive(item,items))
    box.append(el('small',PILOTS[item.id].name+'の固有効果は重複のため無効','loss'));
  return box;
}

/** 戦闘中の英雄はまだ save.team の英雄と違うことがある。強化は本人へ、装備は枠へ。 */
export function storyCamp(panel:HTMLElement, session:StorySession, hero:ValleyHero, refresh:()=>void, draw:DrawSkill) {
  const {slot,part,tab}=session;
  const u=save.units.find(t=>t.tank===hero.id);
  const t=save.team[slot];
  if(!u || !t) return;
  const commit=()=>{ persist(); refresh(); };
  if(tab==='upgrade') return storyGrowth(panel,session,u,commit,draw);
  const row=el('div','','camp-options');
  const list=el('div','','camp-items');
  row.setAttribute('aria-label',hero.name+'の装備');
  panel.append(row,list);
  for(const p of GEAR_SLOTS) {
    const b=button(GEAR_SLOT_LABEL[p],()=>{
      session.part=p;
      panel.scrollTop=0;
      panel.replaceChildren();
      storyCamp(panel,session,hero,refresh,draw);
    });
    b.prepend(gearPicture(p,gearById(save,slotEquip(t,p))));
    b.dataset.part=p;
    b.setAttribute('aria-pressed',String(part===p));
    row.append(b);
  }
  const current=slotEquip(t,part);
  const items=save.gear.filter(g=>gearSlot(g)===part && (current===g.uid || equippedBy(save,g.uid)<0))
    .sort((a,b)=>Number(b.uid===current)-Number(a.uid===current)||gearScore(b,u.tank)-gearScore(a,u.tank));
  const title=el('div',hero.name+'の'+GEAR_SLOT_LABEL[part],'camp-heading');
  title.append(el('small',items.length?'名前を押して比較':'未装備'));
  list.append(title);
  if(!items.length){
    const empty=el('div','','gear-empty');
    empty.append(gearPicture(part),el('b','装備できる'+GEAR_SLOT_LABEL[part]+'がありません'),el('small','戦闘やイベントで集めよう'));
    list.append(empty);
  }
  for(const g of items) {
    const active=g.uid===current;
    const entry=el('div','','gear-choice');
    entry.dataset.rarity=gearRarity(g);
    const tag=el('span',gearRarity(g)+'　Lv.'+gearLv(g),'gear-grade');
    const label=el('div');
    label.append(el('b',PILOTS[g.id].name+plusLabel(g)),tag);
    if(active) tag.append(el('em','装備中'));
    const stat=(desc:string,key:string)=>label.append(el('small',desc+(gearKeyActive(key,u.tank)?'':'（対象外）')));
    stat(mainText(g),GEAR_MAIN[g.id].key);
    for(const opt of g.opts) stat(optText(g,opt),opt.k);
    const type=baseText(g);
    if(type) label.append(el('small','基礎　'+type,'gear-base'));
    const info=button('',()=>{
      const open=info.getAttribute('aria-expanded')==='true';
      for(const x of list.querySelectorAll('.gear-compare')) x.remove();
      for(const x of list.querySelectorAll('[aria-expanded=true]')) x.setAttribute('aria-expanded','false');
      if(open) return;
      info.setAttribute('aria-expanded','true');
      entry.append(comparison(u,{...t,tank:u.tank,unit:u.uid},part,active?undefined:g));
      entry.scrollIntoView({block:'nearest'});
    },'gear-info');
    info.setAttribute('aria-expanded','false');
    info.append(gearPicture(part,g),label);
    const action=button(active?'外す':'装備',()=>{
      if(slotEquip(save.team[slot],part)!==current || (!active && equippedBy(save,g.uid)>=0)) return;
      equipGear(save,slot,part,active?null:g.uid);
      panel.scrollTop=0;
      commit();
    },'gear-action');
    action.dataset.gear=g.uid;
    action.setAttribute('aria-label',PILOTS[g.id].name+(active?'を外す':'を装備'));
    action.setAttribute('aria-pressed',String(active));
    entry.append(info,action);
    list.append(entry);
  }
}
