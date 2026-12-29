import { AWAKEN_ATK, AWAKEN_HP, effectiveTankDef } from '../combat/loadout';
import { evolutionPlan, evoName } from '../data/evolutions';
import { applyLevel, swellDef } from '../data/growth';
import { BOOKS, MATERIALS, type MaterialId } from '../data/materials';
import { passiveOf } from '../data/passives';
import { redStarSkillMult } from '../data/skillLevels';
import { TANKS, weaponLabel } from '../data/tanks';
import { WEAPONS, type WeaponId } from '../data/weapons';
import { GOLD_STAR_MAX, STAR_MAX, materialCount, slotGearMods, soulCount, starLabel, type HeroUnit } from '../meta/collection';
import { booksToCap, canUseBook, planBooks, useBooks, usePointBooks } from '../meta/enhance';
import { levelGuide } from './levelGuide';
import { awakenWithStone, canAwakenWithStone } from '../meta/orb';
import { awakening, canFuse, canRaise, fuse, fusionCost, levelFromXp, maxLevel, maxLevelFor, PROGRESSION, raiseSkill, resetSkills, skillPointsLeft, skillPointsSpent, unitLevel, xpForLevel } from '../meta/progression';
import { save } from '../meta/store';
import { syncTraining } from '../platform/trainingClock';
import type { DrawSkill, StorySession } from '../scroll/storyRoster';
import { button, el } from './panelParts';
import { atkValue } from './skillInfo';
import { skillPreviews } from './skillPreview';

/** 戦闘中の交代は決着まで未保存。選択中の英雄と現在の枠の装備を組み合わせる。 */
export function storyGrowth(panel:HTMLElement, session:StorySession, u:HeroUnit, commit:()=>void, draw:DrawSkill) {
  const tank=TANKS[u.tank], slot={...save.team[session.slot],tank:u.tank,unit:u.uid};
  const lv=unitLevel(u), cap=maxLevel(u), points=skillPointsLeft(u);
  const equipped=effectiveTankDef(u.tank,slot.pilot??undefined,awakening(u),0,slotGearMods(save,slot),u.skills.passive);
  const base=applyLevel(equipped,lv);
  const stats=swellDef(base,lv);
  const root=el('section','','growth');
  panel.append(root);
  let returnTop=0;
  const goBack=()=>{
    session.books=undefined;
    panel.replaceChildren();
    storyGrowth(panel,session,u,commit,draw);
    panel.scrollTop=returnTop;
  };
  function page(title:string) {
    returnTop=panel.scrollTop;
    const bar=el('div','','growth-top');
    bar.append(button('‹ キャラ強化',goBack,'growth-back'),el('b',title));
    root.replaceChildren(bar);
    panel.scrollTop=0;
  }

  if(session.books?.uid===u.uid) {
    page(tank.name+'　Lv'+lv+' / '+cap);
    const from=session.books.startLevel;
    if(lv>from) {
      const prev=swellDef(applyLevel(equipped,from),from);
      const gained=Math.floor(lv/PROGRESSION.levelsPerPoint)-Math.floor(from/PROGRESSION.levelsPerPoint);
      root.append(el('div','Lv'+from+' → '+lv+'　HP +'+(stats.maxHp-prev.maxHp)+'　攻撃力 +'+(atkValue(stats.firepower)-atkValue(prev.firepower))+
        (gained?'　スキルポイント +'+gained:''),'growth-stats'));
    }
    books(root,u,commit);
    return;
  }
  const level=el('div','','growth-level');
  const status=el('div');
  const cur=xpForLevel(lv), next=xpForLevel(Math.min(cap,lv+1));
  const xp=el('progress');
  xp.max=Math.max(1,next-cur);
  xp.value=lv===cap ? xp.max : u.xp-cur;
  xp.setAttribute('aria-label','次のレベルまでの経験値');
  status.append(el('strong',tank.name+'　Lv'+lv+' / '+cap),xp,
    el('small',lv===cap?(u.stars<STAR_MAX?'上限（覚醒で上がる）':'最大レベル'):'あと '+(next-u.xp)+' で Lv'+(lv+1)));
  const train=button('レベル上げ',()=>{
    session.books={uid:u.uid,startLevel:lv};
    page(tank.name+'　Lv'+lv+' / '+cap);
    books(root,u,commit);
  },'growth-train');
  train.append(el('small','経験の書 '+BOOKS.reduce((n,b)=>n+materialCount(save,b),0)+'冊'));
  train.disabled=lv===cap;
  level.append(status,train);
  root.append(level);
  const heading=el('div','','growth-heading');
  heading.append(el('b','スキル'),el('span','残り '+points+' pt'),el('small','技名で詳細'));
  const spent=skillPointsSpent(u);
  if(spent) heading.append(button('振り直し',()=>{
    page('スキルの振り直し');
    root.append(el('p',tank.name+'のスキルとパッシブをLv1に戻し、'+spent+'ポイントを返します。'),
      button('振り直す',()=>{resetSkills(u); commit();},'growth-confirm'));
  },'growth-reset'));
  const list=el('div','','camp-skills');
  root.append(heading,list);
  function badge(icon?:string) {
    if(!icon){
      const img=el('img','','growth-symbol');
      img.alt='';
      img.src='sprites/icons/icon_ui_crystal.png';
      return img;
    }
    const canvas=el('canvas','','growth-symbol');
    canvas.width=canvas.height=96;
    draw(canvas,icon);
    return canvas;
  }
  function skill(key:WeaponId|'passive', name:string, lv:number, change:string, perk:string, kind:string, detail:()=>HTMLElement[], icon?:string) {
    const maxed=lv===PROGRESSION.skillMax;
    const row=el('div','','growth-skill '+kind);
    const raise=()=>{
      if(!raiseSkill(u,key)) return;
      commit();
      const updated=panel.querySelector<HTMLElement>('[data-skill="'+key+'"]')?.closest('.growth-skill');
      updated?.classList.add('raised');
      updated?.scrollIntoView({block:'nearest'});
    };
    const info=button('',()=>{
      page(name);
      const mult=redStarSkillMult(u.stars);
      const red=key!=='passive' && mult>1?'　赤星 ×'+mult.toFixed(2):'';
      const detailBox=el('div','','growth-detail '+kind);
      const title=el('div','','growth-rank');
      title.append(badge(icon),el('b',tank.name+'　Lv'+lv+' / '+PROGRESSION.skillMax+red));
      detailBox.append(title,...detail());
      if(!maxed) {
        const act=button('＋　Lv'+(lv+1)+' に強化　（1 pt）',raise,'growth-confirm');
        act.disabled=!canRaise(u,key);
        if(act.disabled) act.textContent='ポイントは'+PROGRESSION.levelsPerPoint+'レベルごと・覚醒で獲得';
        detailBox.append(act);
      }
      root.append(detailBox);
    },maxed?'growth-info maxed':'growth-info');
    info.dataset.info=key;
    const pips=el('span','','growth-pips');
    for(let i=0;i<PROGRESSION.skillMax;i++) pips.append(el('i','',i<lv?'lit':''));
    pips.append('Lv'+lv);
    const benefit=el('small',key==='passive'?'詳細 ›':maxed?'発動中':'Lv5 特典 ›','growth-perk');
    if(!maxed) benefit.append(el('span',perk));
    info.append(badge(icon),el('b',name),pips,benefit,
      el('span',maxed && key!=='passive'?perk.replace(/^発動中　/,''):change,'growth-diff'));
    const plus=button(maxed?'MAX':'＋',raise,'growth-plus');
    plus.dataset.skill=key;
    plus.setAttribute('aria-label',name+(maxed?'は最大レベル':'を1ポイントで強化'));
    plus.disabled=!canRaise(u,key);
    row.append(info,plus);
    list.append(row);
  }
  for(const row of skillPreviews(u,base)) {
    const perk=(row.lv<PROGRESSION.skillMax?'Lv5で解放　':'発動中　')+row.perk;
    skill(row.wid,row.name,row.lv,row.change,perk,row.sig?'signature':'',()=>[
      el('p',row.description()),el('p','今 Lv'+row.lv+'　'+row.now.join('　'),'growth-rank'),
      ...(row.next.length?[el('p','次 Lv'+(row.lv+1)+'　'+row.next.join('　'),'growth-next')]:[]),
      el('p','★ '+perk),...(row.form?[el('p','変身中　'+row.form)]:[]),
    ],row.icon);
  }
  const passive=passiveOf(tank,u.skills.passive);
  if(passive) {
    const to=passive.lv<PROGRESSION.skillMax?passiveOf(tank,passive.lv+1):null;
    skill('passive',passive.title.replace(/Lv\d+$/,''),passive.lv,passive.value+(to?' → '+to.value:''),passive.label,'passive',()=>[
      el('p','今 Lv'+passive.lv+'　'+passive.text,'growth-rank'),
      ...(to?[el('p','次 Lv'+to.lv+'　'+to.text,'growth-next')]:[]),
      ...(to && to.lv<PROGRESSION.skillMax?[el('p','Lv5で最大　'+passiveOf(tank,PROGRESSION.skillMax)!.text)]:[]),
    ]);
  }
  const soul=soulCount(save,u.tank), need=fusionCost(u);
  const maxed=u.stars>=STAR_MAX, stone=!canFuse(save,u)&&canAwakenWithStone(save,u);
  const stars=starLabel(u.stars)+(maxed?'':' → '+starLabel(u.stars+1));
  const awake=button(maxed?'覚醒は最大':'覚醒',()=>{
    page(tank.name+'の覚醒');
    const gains=[stars,'HP ＋'+Math.round(AWAKEN_HP*100)+'%　攻撃力 ＋'+Math.round(AWAKEN_ATK*100)+'%','スキルポイント ＋1'];
    if(maxLevelFor(u.stars+1)>cap) gains.push('最大レベル '+cap+' → '+maxLevelFor(u.stars+1));
    if(redStarSkillMult(u.stars+1)>redStarSkillMult(u.stars)) gains.push('技の性能 ×'+redStarSkillMult(u.stars)+' → ×'+redStarSkillMult(u.stars+1));
    for(const p of evolutionPlan(tank)) if(p.red===u.stars+1-GOLD_STAR_MAX)
      gains.push(evoName(weaponLabel(tank,p.weapon,WEAPONS[p.weapon].name),p.tier)+'に進化');
    const confirm=button(stone?'覚醒石を1個使って覚醒':soul>=need?'魂を'+need+'個使って覚醒':'魂が足りません',()=>{
      syncTraining();
      if(stone?awakenWithStone(save,u.uid):fuse(save,u.uid)) {panel.scrollTop=0;commit();}
    },'growth-confirm');
    confirm.disabled=!stone&&soul<need;
    root.append(el('p',gains.join('\n'),'growth-rank'),el('p',stone?'覚醒石　所持 '+save.orb!.awaken+'個':tank.name+'の魂　所持 '+soul+'個　必要 '+need+'個'),confirm);
  },'growth-fuse');
  awake.disabled=maxed;
  awake.textContent=maxed?'覚醒MAX':'覚醒';
  awake.append(el('small',starLabel(u.stars)+(maxed?'':stone?' 石あり':'　'+soul+'/'+need)));
  if(stone || canFuse(save,u)) awake.classList.add('ready');
  level.append(awake);
  root.append(el('div','HP '+stats.maxHp+'　攻撃力 '+atkValue(stats.firepower)+'　防御力 '+(stats.defense??0),'growth-stats'));
}

function books(root:HTMLElement,u:HeroUnit,commit:()=>void) {
  const lv=unitLevel(u),cap=maxLevel(u);
  const preview=(xp:number)=>{
    const to=levelFromXp(u.xp+xp,cap);
    return to>lv?'Lv'+to+' へ':'経験値 +'+xp;
  };
  function use(items:{book:MaterialId;count:number}[]) {
    syncTraining();
    for(const {book,count} of items) useBooks(save,u,book,count);
    commit();
  }
  const heading=el('div','','growth-heading');
  heading.append(el('b','経験の書を選ぶ'),el('small',lv===cap?'最大レベル':'あと '+(xpForLevel(lv+1)-u.xp)+' で Lv'+(lv+1)));
  root.append(heading);
  const {support,point}=levelGuide(save,u);
  if (support) root.append(el('div',support,'growth-support'));
  if (point) {
    const goal=el('div','','growth-goal');
    const label=el('div');
    label.append(el('b',point.title),el('small',point.cost));
    const useGoal=button(point.plan.total?point.plan.total+'冊使う':'書が不足',()=>{
      syncTraining();
      usePointBooks(save,u,point.plan);
      commit();
    });
    useGoal.disabled=!point.plan.total;
    goal.append(label,useGoal);
    root.append(goal);
  }
  for(const book of BOOKS) {
    const m=MATERIALS[book], have=materialCount(save,book);
    const count=Math.min(have,booksToCap(u,book)), ok=canUseBook(save,u,book);
    const item=el('div','','growth-book');
    const icon=el('img');
    icon.src='sprites/items/'+book+'.png'; icon.alt='';
    const text=el('div');
    text.append(el('b',m.name),el('small','+'+m.xp+' XP　'+have+'冊'));
    const one=button('1冊',()=>use([{book,count:1}]));
    one.dataset.book=book;
    one.disabled=!ok;
    one.append(el('small',ok?preview(m.xp!):have?'上限':'本がない'));
    const many=button(count>1?count+'冊使う':'まとめて',()=>use([{book,count}]));
    many.disabled=count<2;
    many.append(el('small',count>1?preview(m.xp!*count):'2冊から'));
    item.append(icon,text,one,many);
    root.append(item);
  }
  const plan=planBooks(save,u);
  const auto=button('おまかせで上げる',()=>use(plan.items),'growth-confirm');
  auto.append(el('small',plan.total?'小さい書から '+plan.total+'冊　'+preview(plan.xp):lv===cap?'最大レベル':'戦闘で書を入手'));
  auto.disabled=!plan.total;
  root.append(auto);
}
