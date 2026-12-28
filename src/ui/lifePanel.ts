import type Phaser from 'phaser';
import { LIFE, WORKS, type Work } from '../data/life';
import { button, el, face } from './lifeParts';
import { lifeField } from './lifeField';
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

/** ホームと戦闘の下段で共用。戦闘中は出撃時の編成と現在の戦列を両方確認する。 */
export type WorkMenu={section?:'gather'|Trade;target?:TankId};
export function mountWorkPanel(panel:HTMLElement,active:readonly TankId[]=[],apply?:(message:string)=>void,menu:WorkMenu={}) {
  const host=el('div','',active.length?'in-battle':'at-home');
  panel.append(host);
  const root=host.attachShadow({mode:'open'});
  const area=el('div','','compact');
  const camp=lifeField(key=>{
    if(key==='fishing'||key==='mining') picker(key);
    else openMenu(key);
  });
  root.append(el('style',styles),camp.field,area);
  const unit=(uid:string|null)=>save.units.find(u=>u.uid===uid);
  let target=menu.target??active[0]??save.team[0].tank;
  type Tab='gather'|Trade;
  let rows:((state:LifeState)=>void)[]=[];
  const workerId=(uid:string|null)=>unit(uid)?.tank;
  function refresh() {
    const state=inspectLife(save,Date.now());
    camp.update(state,workerId);
    for(const update of rows) update(state);
  }
  function toTop() { area.scrollTop=panel.scrollTop=0; }
  // 小さい縦画面は拠点全体がスクロールする。操作を選んだら最初の一段まで見せる。
  function revealControls() {
    if(active.length && panel.scrollHeight>panel.clientHeight) {
      panel.scrollTop=Math.max(0,camp.field.offsetHeight+128-host.clientHeight);
    }
  }
  function openMenu(tab:Tab) {
    render(tab,'',true);
    revealControls();
  }
  function render(tab:Tab,message='',reset=false) {
    menu.section=tab;
    rows=[];
    area.replaceChildren();
    if(reset) toTop();
    const nav=el('nav','','work-tabs');
    const w=save.life?.workshop;
    for(const [key,label] of [['gather','採集'],['cooking','料理'],['cutting','宝石加工']] as const) {
      const b=button(label,()=>openMenu(key));
      if(key!=='gather') b.append(el('small',key==='cooking'?'魚 '+(w?.fish??0):'鉱石 '+(w?.ore??0)));
      b.setAttribute('aria-pressed',String(tab===key));
      b.dataset.trade=key;
      nav.append(b);
    }
    area.append(nav);
    if(tab!=='gather') {
      drawWorkshop(area,tab,message,active,target,(msg,id)=>{
        if(id) menu.target=target=id;
        render(tab,msg,!!id);
        if(id) revealControls();
      },(id,n)=>camp.finish(tab,n,id),apply);
      return;
    }
    const show=(msg:string)=>render('gather',msg);
    const row=el('div','','sites');
    const notice=el('p',message || 'アプリを閉じても収穫。出撃すると担当を外れます。');
    notice.setAttribute('role','status');
    area.append(row,notice);
    rows=WORKS.map(key=>{
      const def=LIFE[key];
      const box=el('section','',key);
      const worker=unit(save.life?.[key].uid??null);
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
        if(n) {
          show(persist()?def.product+n+def.counter+'を受け取りました':'保存できませんでした');
          camp.finish(key,n);
        }
      },'take');
      take.setAttribute('aria-label',def.name+'の成果を受け取る');
      take.dataset.collect=key;
      box.append(main,choose,take);
      row.append(box);
      return (state:LifeState)=>{
        const s=state[key];
        label.textContent=def.name+(s.uid?' Lv.'+workLevel(state,key,s.uid):'');
        if(s.uid && !active.length) product.textContent=def.title[Math.floor((workLevel(state,key,s.uid)-1)/2)]+'・'+workMs(state,key,s.uid)/60000+'分';
        qty.textContent=def.product+' '+s.stock+'/'+LIFE.storage;
        timer.textContent=s.stock>=LIFE.storage?'満杯・収穫停止':s.uid?'あと '+time(nextWorkMs(state,key)):
          s.progress?'途中から再開できます':def.place+'で'+def.product+'を集める';
        fill.style.width=(s.stock>=LIFE.storage?100:s.progress*100/WORK_SCALE)+'%';
        take.disabled=!s.stock;
      };
    });
    refresh();
  }
  function picker(key:Work) {
    rows=[];
    toTop();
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
    revealControls();
  }
  if(menu.section && menu.section!=='gather') refresh();
  render(menu.section??'gather','',true);
  // 料理や担当選びの間も満杯を反映。画面を離れたら更新を止める。
  function tick() {
    if(!host.isConnected) return;
    if(!document.hidden) refresh();
    setTimeout(tick,1000);
  }
  setTimeout(tick,1000);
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
