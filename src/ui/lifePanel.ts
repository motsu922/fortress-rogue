import type Phaser from 'phaser';
import { LIFE, WORKS, type Work } from '../data/life';
import { button, el, face } from './lifeParts';
import { drawWorkshop } from './workshopPanel';
import type { Trade } from '../data/workshop';
import { HERO_LIST, TANKS, type TankId } from '../data/tanks';
import { assignWork, collectWork, inspectLife, nextWorkMs, WORK_SCALE, workLevel, workMs, type LifeState } from '../meta/life';
import { persist, save } from '../meta/store';
import styles from './lifePanel.css?inline';

function time(ms:number) {
  const sec=Math.ceil(ms/1000);
  return Math.floor(sec/60)+'分'+String(sec%60).padStart(2,'0')+'秒';
}
const icon = {
  fishing:'<path d="M6 17Q16 4 28 17Q16 30 6 17L2 22V12Z M12 11L15 6L21 11 M13 22L17 26L20 22"/><circle cx="22" cy="16" r="1.4" fill="#152330"/>',
  mining:'<path d="M4 28L18 10L22 14L8 31Z M5 3Q25 0 30 25Q20 10 5 3Z M20 8L23 4L26 7L23 11Z"/>',
};

/** ホームと戦闘の下段で共用。戦闘中は出撃時の編成と現在の戦列を両方確認する。 */
export type WorkMenu={section?:'gather'|Trade;target?:TankId};
export function mountWorkPanel(panel:HTMLElement,active:readonly TankId[]=[],apply?:(message:string)=>void,menu:WorkMenu={}) {
  const host=el('div');
  panel.append(host);
  const root=host.attachShadow({mode:'open'});
  const area=el('div','',active.length?'compact':'wide');
  root.append(el('style',styles),area);
  const unit=(uid:string|null)=>save.units.find(u=>u.uid===uid);
  let target=menu.target??active[0]??save.team[0].tank;
  type Tab='gather'|Trade;
  function render(tab:Tab,message='',reset=false) {
    menu.section=tab;
    panel.toggleAttribute('data-making',tab!=='gather');
    area.replaceChildren();
    if(reset) panel.scrollTop=0;
    const nav=el('nav','','work-tabs');
    const w=save.life?.workshop;
    for(const [key,label] of [['gather','採集'],['cooking','料理'],['cutting','宝石加工']] as const) {
      const b=button(label,()=>render(key,'',true));
      if(key!=='gather') b.append(el('small',key==='cooking'?'魚 '+(w?.fish??0):'鉱石 '+(w?.ore??0)));
      b.setAttribute('aria-pressed',String(tab===key));
      b.dataset.trade=key;
      nav.append(b);
    }
    area.append(nav);
    if(tab!=='gather') {
      drawWorkshop(area,tab,message,active,target,(msg,id)=>{
        if(id) { menu.target=target=id; panel.scrollTop=0; }
        render(tab,msg);
      },apply);
      return;
    }
    const show=(msg:string)=>render('gather',msg);
    const row=el('div','','sites');
    const notice=el('p',message || 'アプリを閉じても収穫。出撃すると担当を外れます。');
    notice.setAttribute('role','status');
    area.append(row,notice);
    const updates=WORKS.map(key=>{
      const def=LIFE[key];
      const box=el('section','',key);
      const art=el('div','','scene');
      art.style.setProperty('--scene','url("./backgrounds/valley/'+(key==='fishing'?'dayMeadow':'sunsetCanyon')+'.webp")');
      const symbol=el('span','','symbol');
      symbol.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true">'+icon[key]+'</svg>';
      const worker=unit(save.life?.[key].uid??null);
      art.append(worker?face(worker.tank):symbol);
      const badge=el('span','','badge');
      if(worker && !active.length) art.append(badge);
      const label=el('b',def.name), title=el('span',worker?TANKS[worker.tank].name:'担当なし');
      const qty=el('b','','qty'), timer=el('span'), line=el('div','','line');
      line.append(label,title,qty);
      const bar=el('div','','meter'), fill=el('i');
      bar.append(fill);
      const details=el('div','','line details'), product=el('span',key==='fishing'?'料理に使う':'宝石に加工');
      details.append(timer,product);
      const main=el('div','','info');
      main.append(line,bar,details);
      const choose=button(worker?'交代':'任せる',()=>picker(key));
      choose.dataset.assign=key;
      choose.setAttribute('aria-label',def.name+'を'+(worker?'交代':'任せる'));
      const take=button('受取',()=>{
        const n=collectWork(save,key,Date.now());
        if(n) show(persist()?def.product+n+def.counter+'を受け取りました':'保存できませんでした');
      },'take');
      take.setAttribute('aria-label',def.name+'の成果を受け取る');
      take.dataset.collect=key;
      box.append(art,main,choose,take);
      row.append(box);
      return (state:LifeState)=>{
        const s=state[key];
        label.textContent=def.name+(s.uid?' Lv.'+workLevel(state,key,s.uid):'');
        if(s.uid && !active.length) badge.textContent=def.title[Math.floor((workLevel(state,key,s.uid)-1)/2)]+' ・ '+workMs(state,key,s.uid)/60000+'分';
        qty.textContent=def.product+' '+s.stock+'/'+LIFE.storage;
        timer.textContent=s.stock>=LIFE.storage?'満杯・収穫停止':s.uid?'あと '+time(nextWorkMs(state,key)):
          s.progress?'途中から再開できます':def.place+'で'+def.product+'を集める';
        fill.style.width=(s.stock>=LIFE.storage?100:s.progress*100/WORK_SCALE)+'%';
        take.disabled=!s.stock;
      };
    });
    // 画面を離れたら次の更新で止める。毎秒の保存・ボタンの作り直しはしない。
    const tick=()=>{
      if(!row.isConnected) return;
      const state=inspectLife(save,Date.now());
      for(const update of updates) update(state);
      if(WORKS.some(k=>state[k].uid && state[k].stock<LIFE.storage)) setTimeout(tick,1000);
    };
    tick();
  }
  function picker(key:Work) {
    const show=(msg='')=>render('gather',msg,true);
    const state=inspectLife(save,Date.now()),def=LIFE[key];
    const actions=el('div','','actions');
    const current=unit(state[key].uid);
    function change(uid:string|null) {
      if(!assignWork(save,key,uid,Date.now())) { show();return; }
      const u=unit(uid);
      show(persist()?(u?TANKS[u.tank].name+'に'+def.name+'を任せました':'呼び戻しました。集めた分は残ります'):'保存できませんでした');
    }
    actions.append(button('戻る',()=>show()),el('b',def.name+'を任せる'));
    if(current) actions.append(button('呼び戻す',()=>change(null),'stop'));
    const list=el('div','','list');
    area.replaceChildren(actions,list);
    for(const u of save.units) {
      if(save.team.some(t=>t.unit===u.uid) || active.includes(u.tank) || !HERO_LIST.some(t=>t.id===u.tank)) continue;
      const level=workLevel(state,key,u.uid);
      const working=WORKS.find(k=>state[k].uid===u.uid);
      const b=button('',()=>change(u.uid));
      b.dataset.worker=u.uid;
      b.disabled=!!working;
      const rate=workMs(state,key,u.uid)/60000+'分';
      const rank=def.title[Math.floor((level-1)/2)];
      b.append(face(u.tank),el('b',TANKS[u.tank].name),el('small',working?LIFE[working].name+'中':'Lv.'+level+'・'+rate));
      b.setAttribute('aria-label',TANKS[u.tank].name+' '+rank+' '+rate+(working?' '+LIFE[working].name+'中':''));
      list.append(b);
    }
    if(!list.childElementCount) list.append(el('p','控えの仲間がいません。仲間が増えたら任せられます。'));
    else area.append(el('p','収穫'+LIFE.levelEvery+'回ごとに時間を短縮（最大Lv.'+LIFE.minutes.length+'）。'+
      (active.some(id=>!save.team.some(t=>t.tank===id))?' 戦闘で控えに戻った仲間は決着後に選べます。':'')));
  }
  render(menu.section??'gather','',true);
}

/** 画面の外に触れても、後ろの編成や訓練には入力を渡さない。 */
export function openLife(scene:Phaser.Scene) {
  const dialog=el('dialog');
  dialog.id='party-life';
  dialog.setAttribute('aria-label','生活の拠点');
  const host=el('div'),root=host.attachShadow({mode:'open'});
  const panel=el('div','','panel'), head=el('header');
  head.append(el('strong','生活の拠点'),button('閉じる',()=>dialog.close()));
  panel.append(head);
  root.append(el('style',styles),panel);
  dialog.append(el('style','dialog#party-life{border:0;padding:0;background:none;width:min(760px,91vw);max-width:100%;max-height:92dvh;margin:auto;overflow:auto}dialog#party-life::backdrop{background:#0b071aca}'),host);
  document.body.append(dialog);
  const input=scene.input, keyboard=input.keyboard,enabled=input.enabled,keys=keyboard?.enabled;
  const close=()=>{
    scene.events.off('shutdown',close);
    input.enabled=enabled;
    if(keyboard) keyboard.enabled=!!keys;
    dialog.remove();
  };
  scene.events.once('shutdown',close);
  dialog.onclose=close;
  input.enabled=false;
  if(keyboard) keyboard.enabled=false;
  dialog.showModal();
  mountWorkPanel(panel);
}
