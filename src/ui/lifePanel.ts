import type Phaser from 'phaser';
import { AREAS, AREA_NAMES, RAID_FOES, RAID_SPREAD, LIFE, WORKS, type Work } from '../data/life';
import { button, el, face } from './lifeParts';
import { lifeField } from './lifeField';
import type { CampSource } from '../scroll/campView';
import { drawWorkshop } from './workshopPanel';
import type { Trade } from '../data/workshop';
import { HERO_LIST, TANKS, type TankId } from '../data/tanks';
import { areaOpen, travelTo, workPower, assignWork, collectWork, inspectLife, nextWorkMs, WORK_SCALE, workLevel, workMs, type LifeState } from '../meta/life';
import { persist, save } from '../meta/store';
import styles from './lifePanel.css?inline';

function time(ms:number) {
  const sec=Math.ceil(ms/1000);
  return Math.floor(sec/60)+'分'+String(sec%60).padStart(2,'0')+'秒';
}

/** ホームと戦闘の下段で共用。戦闘中は出撃時の編成と現在の戦列を両方確認する。 */
export type WorkMenu={section?:Work|Trade;target?:TankId};
export function mountWorkPanel(panel:HTMLElement,active:readonly TankId[]=[],apply?:(message:string)=>void,menu:WorkMenu={},source?:CampSource) {
  const host=el('div','',active.length?'in-battle':'at-home');
  panel.append(host);
  const root=host.attachShadow({mode:'open'});
  const area=el('div','','compact');
  const camp=lifeField(key=>{
    if(key==='cooking'||key==='cutting') openMenu(key);
    else picker(key);
  },source);
  root.append(el('style',styles),camp.field,area);
  const unit=(uid:string|null)=>save.units.find(u=>u.uid===uid);
  let target=menu.target??active[0]??save.team[0].tank;
  type Tab=Work|Trade;
  let rows:((state:LifeState)=>void)[]=[];
  const workerId=(uid:string|null)=>unit(uid)?.tank;
  function refresh() {
    const state=inspectLife(save,Date.now());
    camp.update(menu.section??'fishing',state,workerId);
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
    const same=tab===menu.section;
    render(tab,'',true);
    if(same) revealControls();
  }
  function render(tab:Tab,message='',reset=false) {
    menu.section=tab;
    rows=[];
    area.replaceChildren();
    if(reset) toTop();
    const nav=el('nav','','work-tabs');
    nav.setAttribute('aria-label','仕事場');
    for(const key of [...WORKS,'cooking','cutting'] as const) {
      const label=key==='cooking'?'料理':key==='cutting'?'宝石加工':LIFE[key].name;
      const b=button(label,()=>openMenu(key));
      if(key!=='cooking' && key!=='cutting') {
        const count=el('small');
        b.append(count);
        rows.push(state=>{
          const n=state[key].stock;
          count.textContent=n?String(n):'';
          count.hidden=!n;
          b.setAttribute('aria-label',label+(n?' 未受取'+n:''));
        });
      }
      b.setAttribute('aria-pressed',String(tab===key));
      b.dataset.trade=key;
      nav.append(b);
    }
    area.append(nav);
    if(tab==='cooking'||tab==='cutting') {
      drawWorkshop(area,tab,message,active,target,(msg,id)=>{
        if(id) menu.target=target=id;
        render(tab,msg,!!id);
        if(id) revealControls();
      },(id,n)=>camp.finish(tab,n,id),apply);
    } else gather(tab,message);
    refresh();
  }

  function gather(key:Work,message:string) {
    const show=(msg:string)=>render(key,msg);
    const notice=el('p',message || 'アプリを閉じても収穫。出撃すると担当を外れます。');
    notice.setAttribute('role','status');
    const def=LIFE[key], box=el('section','',key);
    const worker=unit(save.life?.[key].uid??null);
    const label=el('b',def.name), title=el('span',worker?TANKS[worker.tank].name:'担当なし');
    const qty=el('b','','qty'),timer=el('span'),line=el('div','','line');
    line.append(label,title,qty);
    const bar=el('div','','meter'),fill=el('i');
    bar.append(fill);
    const details=el('div','','line details');
    const owned=save.life?.workshop[def.item]??0;
    details.append(timer,el('span','所持 '+def.product+' '+owned));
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
    const move=button('',()=>destinations(key),'destination');
    move.dataset.destinations=key;
    const place=el('b'),hint=el('small');
    move.append(place,hint,el('span','行き先 ▸'));
    const report=el('p','','raid-report');
    area.append(box,move,report,notice);
    rows.push(state=>{
      const s=state[key],level=s.area??0,a=AREAS[level],next=AREAS[level+1];
      label.textContent=def.name+(s.uid?' Lv.'+workLevel(state,key,s.uid):'');
      qty.textContent=def.product+' '+s.stock+'/'+LIFE.storage;
      timer.textContent=s.stock>=LIFE.storage?'満杯・収穫停止':s.uid?'あと '+time(nextWorkMs(state,key)):
        s.progress?'途中から再開できます':def.place+'で'+def.product+'を集める';
      fill.style.width=(s.stock>=LIFE.storage?100:s.progress*100/WORK_SCALE)+'%';
      take.disabled=!s.stock;
      place.textContent=AREA_NAMES[key][level]+' ×'+a.speed;
      hint.textContent=next?(areaOpen(save,level+1)?'次は戦力 '+next.power:'次は '+next.stage+' クリア'):'最上位';
      const r=s.raid;
      report.textContent=r?'前回　'+TANKS[RAID_FOES[key][r.area-1]].name+'の襲撃　'+r.power+' 対 '+r.enemy+
        (r.power>=r.enemy?'　撃退！':'　初級に退避'):'';
      report.hidden=!r;
    });
  }

  function destinations(key:Work) {
    rows=[];toTop();
    const s=inspectLife(save,Date.now())[key],worker=unit(s.uid);
    const power=worker?workPower(worker):0;
    const head=el('div','','actions');
    head.append(button('戻る',()=>render(key,'',true)),el('b',worker?TANKS[worker.tank].name+'　戦力 '+power:'担当を選んでください'),
      button(worker?'交代':'任せる',()=>picker(key)));
    const list=el('div','','destinations');
    for(const [index,a] of AREAS.entries()) {
      const available=areaOpen(save,index),current=index===(s.area??0);
      const go=button('',()=>{
        if(!travelTo(save,key,index,Date.now())) return;
        render(key,persist()?AREA_NAMES[key][index]+'に移動しました':'保存できませんでした',true);
      });
      go.setAttribute('aria-pressed',String(current));
      go.dataset.area=String(index);
      go.disabled=!available||!worker||power<a.power||current;
      go.append(el('b',AREA_NAMES[key][index]),el('small',index?'戦力 '+a.power+'～':'安全'),
        el('small','速さ ×'+a.speed),el('span',current?'現在地':!available?a.stage+' クリア':power<a.power?'戦力不足':'移動'));
      list.append(go);
    }
    area.replaceChildren(head,list,el('p','上位は時々魔物が襲撃。入場時の戦力が必要値＋'+RAID_SPREAD+'以上なら必ず撃退。負けるとその回の収穫を逃し、初級で作業を続けます。'));
    revealControls();
  }
  function picker(key:Work) {
    rows=[];
    toTop();
    const show=(msg='')=>render(key,msg,true);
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
      const low=workPower(u)<AREAS[state[key].area??0].power;
      b.append(el('small','戦力 '+workPower(u)+(low?'・初級へ':'')));
      b.setAttribute('aria-label',TANKS[u.tank].name+' 戦力'+workPower(u)+(low?' 初級へ':'')+' '+rank+' '+rate+(working?' '+LIFE[working].name+'中':''));
      list.append(b);
    }
    if(!list.childElementCount) list.append(el('p','控えの仲間がいません。仲間が増えたら任せられます。'));
    else area.append(el('p','収穫'+LIFE.levelEvery+'回ごとに時間を短縮（最大Lv.'+LIFE.minutes.length+'）。'+
      (active.some(id=>!save.team.some(t=>t.tank===id))?' 戦闘で控えに戻った仲間は決着後に選べます。':'')));
    revealControls();
  }
  render(menu.section??'fishing','',true);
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
