import { MATERIALS } from '../data/materials';
import { HERO_LIST, TANKS, type TankId } from '../data/tanks';
import { ARTISANS, DISHES, JEWELS, MEAL_BATTLES, RECIPES, effectText, isDish, type Product, type Trade } from '../data/workshop';
import { persist, save } from '../meta/store';
import { eatDish, emptyWorkshop, equipJewel, exchangeHarvest, makeProduct, mastery } from '../meta/workshop';
import { button, el, face } from './lifeParts';

type Render=(message:string,target?:TankId)=>void;

// 小さい画面でも色と輪郭で区別できるようにする。
function badge(id:Product) {
  const box=el('span','','recipe-icon');
  box.style.color=RECIPES[id].color;
  const dish=id==='grill'?'<path d="M8 18Q18 5 30 18Q18 31 8 18L2 23V13Z"/><path d="M14 14L16 20M19 13L21 19" stroke="#402235" stroke-width="2"/><circle cx="25" cy="17" r="1.5" fill="#432031"/>':
    '<path d="M3 16H29Q28 24 19 26V28H13V26Q4 24 3 16Z"/><path d="M9 13C15 10 6 7 11 4M19 13C24 10 16 8 20 5" stroke="currentColor" fill="none" stroke-width="2"/>';
  const gem='<path d="M2 12L9 4H23L30 12L16 29Z"/><path d="M9 4L2 12H13L16 4H9Z" fill="#fff9"/><path d="M2 12H12L16 29ZM20 12H30L16 29Z" fill="#33103e66"/><path d="M2 12H30" stroke="#fffb"/>';
  box.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">'+(isDish(id)?dish:gem)+'</svg>';
  return box;
}

/** 食べる・着けるときだけ今の戦闘にも通知。作成、対象選び、素材交換は戦闘を止めない。 */
export function drawWorkshop(area:HTMLElement,trade:Trade,message:string,active:readonly TankId[],target:TankId,render:Render,finish:(id:Product,n:number)=>void,apply?:(message:string)=>void) {
  const cook=trade==='cooking',artisan=ARTISANS[trade];
  const w=save.life?.workshop??emptyWorkshop();
  const info=mastery(save,trade);
  const amount=cook?w.fish:w.ore, ingredient=cook?'魚':'鉱石';
  const u=save.units.find(h=>h.tank===target)??save.units[0];
  const equipped=w.sockets.find(s=>s.uid===u.uid)?.jewel;
  const current=cook?w.meal?.dish:equipped;
  const head=el('div','',cook?'maker cook':'maker cut');
  const bio=el('div');
  bio.append(el('b',TANKS[artisan].name+'　腕前Lv.'+info.level),el('small','大成功 '+info.bonus+'%　+'+info.gain+'%'));
  head.append(face(artisan),bio);
  if(cook) {
    const status=el('div','','ongoing');
    status.append(el('b',w.meal?RECIPES[w.meal.dish].name:'味方全員に効果'),
      el('small',w.meal?'残り '+w.meal.left+' 戦':'食べてから '+MEAL_BATTLES+' 戦'));
    head.append(status);
  } else {
    const pick=button('',()=>chooseTarget(area,active,u.tank,render),'wearer');
    pick.dataset.pickJewel='true';
    const txt=el('span');
    txt.append(el('b',TANKS[u.tank].name+' ▾'),el('small',equipped?RECIPES[equipped].name:'装備先を選ぶ'));
    pick.append(face(u.tank),txt);
    head.append(pick);
  }
  const notice=el('p',message,'feedback');
  notice.setAttribute('role','status');
  const list=el('div','','recipes');
  area.append(head,list,notice);
  function commit(msg:string,battle=false) {
    const saved=persist();
    if(battle) apply?.(msg);
    render(saved ? (apply && battle?'':msg) : '保存できませんでした');
  }
  function makeOne(id:Product,vegetables=false) {
    const n=makeProduct(save,id,vegetables);
    if(n) {
      commit((n===2?'大成功！ ':'')+RECIPES[id].name+' ×'+n+' 完成');
      finish(id,n);
    }
  }
  const stock=el('div','','stock');
  stock.append(el('span',cook?'魚 '+w.fish+'　野菜 '+w.vegetables:'鉱石 '+w.ore));
  if(cook) {
    const veg=button('野菜 ×'+RECIPES.soup.cost+' で香草のスープ',()=>makeOne('soup',true));
    veg.disabled=w.vegetables<RECIPES.soup.cost;
    veg.dataset.vegetables='soup';
    stock.append(veg);
  }
  area.insertBefore(stock,list);
  for(const id of cook?DISHES:JEWELS) {
    const def=RECIPES[id], selected=id===current;
    const row=el('div','','recipe');
    row.classList.toggle('selected',selected);
    const label=el('div','','recipe-label');
    label.append(el('b',def.name+' ×'+w.items[id]),el('small',effectText(id)));
    const make=button('',()=>makeOne(id),'make');
    make.dataset.make=id;
    make.disabled=amount<def.cost;
    make.append(el('b',cook?'作る':'加工'),el('small',ingredient+' ×'+def.cost));
    make.setAttribute('aria-label',def.name+'を作る　'+ingredient+def.cost);
    const use=button(selected?(cook?'効果中':'外す'):cook?'食べる':'装備',()=>{
      if(isDish(id)) {
        const serve=()=>{
          if(eatDish(save,id)) commit('全員に'+effectText(id)+'・'+MEAL_BATTLES+'戦',true);
        };
        if(!w.meal) { serve();return; }
        const confirm=el('div','','replace-meal');
        confirm.append(el('span',RECIPES[w.meal.dish].name+'の残り'+w.meal.left+'戦分を終了して'+def.name+'を食べますか？'),
          button('戻る',()=>render('')),button('食べる',serve,'take'));
        list.replaceChildren(confirm);
      } else if(equipJewel(save,u.uid,selected?null:id)) {
        commit(TANKS[u.tank].name+'　'+(selected?def.name+'を外しました':effectText(id)),true);
      }
    },selected?'worn':'take');
    use.dataset.use=id;
    use.disabled=selected?cook:w.items[id]<1;
    row.append(badge(id),label,make,use);
    list.append(row);
  }
  const exchange=el('div','','exchange');
  const item=MATERIALS[cook?'book_s':'stone'];
  const give=button('1つ交換',()=>{
    if(exchangeHarvest(save,cook?'fishing':'mining',1)) commit(item.name+' ×1 を受け取りました');
  });
  give.dataset.exchange=trade;
  give.disabled=!amount;
  const img=el('img');
  img.src='./sprites/items/'+item.id+'.png';img.alt='';
  exchange.append(img,el('span',ingredient+' ×1 → '+item.name+' ×1'),give);
  area.append(exchange,el('p',(info.inherited?'育成引継ぎ +'+info.inherited+'pt。':'')+
    (info.next?'あと'+info.next+'回で腕前アップ。':'腕前は最高です。')+'大成功が100%になると2つ完成。'+
    (cook?'食事の効果は1種類。今の戦闘から数えます。':'宝石は1人1つ。外すと手元に戻ります。')+'闘技場は対象外です。'));
}

function chooseTarget(area:HTMLElement,active:readonly TankId[],target:TankId,render:Render) {
  const party=active.length?active:save.team.map(t=>t.tank);
  const head=el('div','','actions'),list=el('div','','list');
  head.append(button('戻る',()=>render('',target)),el('b','宝石を装備する仲間'));
  area.replaceChildren(head,list);
  head.scrollIntoView({block:'nearest'});
  const heroes=save.units.filter(h=>HERO_LIST.some(t=>t.id===h.tank));
  for(const id of [...new Set([...party,...heroes.map(h=>h.tank)])]) {
    const u=heroes.find(h=>h.tank===id);
    if(!u) continue;
    const gem=save.life?.workshop.sockets.find(s=>s.uid===u.uid)?.jewel;
    const b=button('',()=>render('',id));
    b.dataset.wearer=id;
    b.setAttribute('aria-pressed',String(id===target));
    b.append(face(id),el('b',TANKS[id].name),el('small',(party.includes(id)?'出撃・':'')+(gem?RECIPES[gem].name:'空き')));
    list.append(b);
  }
}
