import { BOOKS, MATERIALS } from '../data/materials';
import { passiveOf } from '../data/passives';
import { GEAR_SLOTS, GEAR_SLOT_LABEL, PILOTS } from '../data/pilots';
import type { ValleyHero } from '../data/scroll';
import { TANKS } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import { equipGear, equippedBy, materialCount, slotEquip } from '../meta/collection';
import { canUseBook, useBooks } from '../meta/enhance';
import { gearLv, gearRarity, gearScore, gearSlot, mainText, optText, plusLabel } from '../meta/gear';
import { PROGRESSION, canRaise, maxLevel, raiseSkill, skillLevelOf, skillPointsLeft, unitLevel, xpForLevel } from '../meta/progression';
import { persist, save } from '../meta/store';
import type { StorySession } from '../scroll/storyRoster';

function button(label:string, action:()=>void, sub?:string) {
  const b=document.createElement('button');
  b.textContent=label;
  if(sub) {
    const s=document.createElement('small');
    s.textContent=sub;
    b.append(s);
  }
  b.onclick=action;
  return b;
}

/** 戦闘中の英雄はまだ save.team の英雄と違うことがある。強化は本人へ、装備は枠へ。 */
export function storyCamp(panel:HTMLElement, session:StorySession, hero:ValleyHero, refresh:()=>void) {
  const {slot,part,tab}=session;
  const u=save.units.find(t=>t.tank===hero.id);
  const t=save.team[slot];
  if(!u || !t) return;
  const commit=()=>{ persist(); refresh(); };
  const head=document.createElement('strong');
  const row=document.createElement('div');
  row.className='camp-options';
  panel.append(head,row);
  if(tab==='upgrade') {
    const lv=unitLevel(u);
    const xp=lv>=maxLevel(u)?'レベル上限':'次まで '+(xpForLevel(lv+1)-u.xp)+' XP';
    head.textContent=hero.name+'　Lv.'+lv+'　'+xp+'　技ポイント '+skillPointsLeft(u);
    for(const book of BOOKS) {
      const m=MATERIALS[book];
      const b=button(m.name+' ×'+materialCount(save,book),()=>{
        if(canUseBook(save,u,book) && useBooks(save,u,book).used) commit();
      },'1冊使う　+'+m.xp+' XP');
      b.dataset.book=book;
      b.disabled=!canUseBook(save,u,book);
      row.append(b);
    }
    const moves=document.createElement('div');
    moves.className='camp-skills';
    panel.append(moves);
    const d=TANKS[u.tank];
    const skill=(key:WeaponId|'passive',name:string)=>{
      const level=skillLevelOf(u,key);
      const b=button(name,()=>{ if(raiseSkill(u,key)) commit(); },
        'Lv.'+level+(level<PROGRESSION.skillMax?' → '+(level+1)+'　1pt':'　MAX'));
      b.dataset.skill=key;
      b.disabled=!canRaise(u,key);
      moves.append(b);
    };
    d.weapons.forEach((key,i)=>skill(key,hero.kit!.moves[i].name));
    if(passiveOf(d)) skill('passive','パッシブ・'+d.trait.name);
    return;
  }
  head.textContent=hero.name+'　'+(slot+1)+'枠目の装備　・　装備中と未装備を表示';
  for(const p of GEAR_SLOTS) {
    const b=button(GEAR_SLOT_LABEL[p],()=>{
      session.part=p;
      panel.replaceChildren();
      storyCamp(panel,session,hero,refresh);
    });
    b.dataset.part=p;
    b.setAttribute('aria-pressed',String(part===p));
    row.append(b);
  }
  const list=document.createElement('div');
  list.className='camp-items';
  panel.append(list);
  const current=slotEquip(t,part);
  const items=save.gear.filter(g=>gearSlot(g)===part && (current===g.uid || equippedBy(save,g.uid)<0))
    .sort((a,b)=>Number(b.uid===current)-Number(a.uid===current)||gearScore(b,u.tank)-gearScore(a,u.tank));
  if(!items.length) list.textContent='この枠につけられる'+GEAR_SLOT_LABEL[part]+'がありません';
  for(const g of items) {
    const active=g.uid===current;
    const stats=[mainText(g),...g.opts.map(o=>optText(g,o))];
    const b=button(gearRarity(g)+'　'+PILOTS[g.id].name+plusLabel(g)+'　Lv.'+gearLv(g),()=>{
      if(slotEquip(save.team[slot],part)!==current || (!active && equippedBy(save,g.uid)>=0)) return;
      equipGear(save,slot,part,active?null:g.uid);
      commit();
    },stats.join('　'));
    const label=document.createElement('span');
    label.textContent=active?'外す':'装備する';
    b.dataset.gear=g.uid;
    b.setAttribute('aria-pressed',String(active));
    b.append(label);
    list.append(b);
  }
}
