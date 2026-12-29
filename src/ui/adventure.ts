import type Phaser from 'phaser';
import type { ScrollBattle } from '../core/scrollBattle';
import { chapterOf, storyStage } from '../data/story';
import { TANKS } from '../data/tanks';
import { slotGearMods } from '../meta/collection';
import { modeHint, modeOpen, type ModeName } from '../meta/modeUnlock';
import { nextStoryStage, storyUnlocked } from '../meta/story';
import { mailGeneration, persist, save } from '../meta/store';
import { trainingNotice } from '../meta/training';
import { enabledOps } from '../net/ops';
import type { StoryRoster, StorySession } from '../scroll/storyRoster';
import { canUseCloud, openCloud } from './cloudDialog';
import { button, el } from './panelParts';
import { badgeOf, MENU } from './menuDock';
import { hasNews, openOps } from './opsInbox';
import type { BattleConfig } from './services';


type Rest = {
  battle: ScrollBattle;
  started: boolean;
  config: BattleConfig;
  signature: string;
};
let resting: Rest | undefined;
let dialog: 'cloud'|'ops'|'trial'|undefined;
let chain = true;

// 素材の受け取りなどだけなら同じ戦闘を再開する。編成変更・リセット後には持ち越さない。
function signature() {
  return JSON.stringify([mailGeneration,save.story,save.team,save.team.map(s=>[slotGearMods(save,s),save.units.find(u=>u.uid===s.unit)])]);
}

export function takeAdventure() {
  const old = resting;
  resting = undefined;
  return old && old.signature===signature() && storyUnlocked(save,old.config.story!.stageId) ? old : undefined;
}

export function adventureConfig():BattleConfig {
  const stage=storyStage(nextStoryStage(save))!;
  return {
    story:{stageId:stage.id}, difficulty:stage.difficulty, enemyCount:stage.enemies.length,
    boss:!!(stage.boss && TANKS[stage.enemies[0].id]?.boss),
    team:save.team.map(s=>({tankId:s.tank,pilotId:s.pilot,unitUid:s.unit,gearMods:slotGearMods(save,s)})),
  };
}

export function openAdventureDialog(scene: Phaser.Scene, trial:()=>Promise<void>) {
  const current=dialog;
  dialog=undefined;
  if(!current) return false;
  const done=()=>scene.scene.restart({});
  if(current==='ops') openOps(scene);
  else if(current==='cloud') openCloud(scene,done);
  else void trial().finally(done);
  return true;
}

export function journeyPanel(scene: Phaser.Scene, config:BattleConfig, session:StorySession, resume?:Rest) {
  let next:(()=>void)|undefined;
  const stageId=config.story!.stageId;
  const journey:NonNullable<StoryRoster['journey']>={
    resume,
    read:()=>scene.scene.start('Story',{chapter:chapterOf(stageId)?.id, read:stageId}),
    suspend(battle,started,destination) {
      if(next) return;
      resting={battle,started,config,signature:signature()};
      next=destination;
    },
    mount(panel,leave) {
      const row=el('div','','journey-wallet'), grid=el('div','','journey-grid');
      const toggle=button('',()=>{
        chain=session.chain=!session.chain;
        updateChain();
      });
      toggle.dataset.tab='chain';
      function updateChain(){
        toggle.textContent=session.chain?'連戦 ON':'連戦 OFF';
        toggle.setAttribute('aria-pressed',String(session.chain));
      }
      updateChain();
      const image=(src:string)=>{
        const img=el('img');
        img.alt=''; img.draggable=false; img.src='sprites/'+src+'.png';
        return img;
      };
      const money=(kind:'coins'|'gems')=>{
        const amount=el('span',save[kind].toLocaleString('ja-JP'));
        amount.prepend(image('ui/cur_'+kind));
        row.append(amount);
      };
      money('coins'); money('gems'); row.append(toggle);
      const note=el('div','','journey-note');
      note.setAttribute('role','status');
      const counts=new Map<HTMLElement,()=>number>();
      const back={scene:'Title',data:{}};
      const chapter=chapterOf(stageId);
      const covers:Record<string,string> = {
        Story:chapter?.art?'story/'+chapter.art:'ui/menu_bg_day',
        EventHub:'events/daily_weekend', Expedition:'story/ev_relic_altar', Arena:'ui/arena/arena_bg',
      };
      const link=(label:string,icon:string,key:string,data:object={back},mode?:ModeName,badge?:()=>number)=>{
        const locked=mode && !modeOpen(save,mode);
        const b=button(label,()=>{
          if(mode && !modeOpen(save,mode)) {note.textContent=label+'は'+modeHint(mode);note.scrollIntoView({block:'nearest'});return;}
          leave(()=>scene.scene.start(key,data));
        });
        b.dataset.scene=key;
        if(covers[key]) {
          b.classList.add('illustrated');
          b.style.setProperty('--cover','url("./'+covers[key]+'.webp")');
        }
        if(key==='Story') {
          b.replaceChildren(el('span','冒険マップ'),el('b',chapter?.title??stageId));
        } else b.prepend(image('icons/icon_'+icon));
        if(locked) {
          b.classList.add('sealed');
          b.setAttribute('aria-label',label+'　'+modeHint(mode!));
          b.append(el('small',modeHint(mode!).split(' ')[0]));
        } else if(badge) counts.set(b,badge);
        grid.append(b);
      };
      link('冒険マップ','ui_map','Story',{chapter:chapterOf(stageId)?.id});
      link('イベント','menu_event','EventHub',{},'イベント');
      link('遠征','menu_expedition','Expedition',{},'遠征');
      link('ランク戦','menu_trophy','Arena',{},'闘技場');
      link('仲間','menu_party','Select',{edit:true});
      link('訓練','ui_hourglass','Training',{back:{edit:true}},undefined,()=>trainingNotice(save));
      for(const m of MENU) link(m.label,'menu_'+m.id,m.scene,{back},m.id==='summon'?'召喚':undefined,()=>badgeOf(m.id));
      const more=el('div','','journey-more');
      const extra=(label:string,key:NonNullable<typeof dialog>)=>{
        const b=button(label,()=>leave(()=>{dialog=key;scene.scene.start('Title',{});}));
        more.append(b);
        return b;
      };
      if(enabledOps) counts.set(extra('運営便り','ops'),()=>hasNews()?-1:0);
      if(canUseCloud) extra('引き継ぎ','cloud');
      extra('風車の丘','trial');
      function update(){
        for(const [b,get] of counts) {
          const n=get();
          if(n) b.dataset.count=n<0?'!':String(n);
          else delete b.dataset.count;
        }
      }
      update();
      window.addEventListener('arch-mail-ready',update);
      panel.append(row,note,grid,more);
      const notice=save.orb?.notice;
      if(notice) {
        const info=button('魂'+notice.units+'個をオーブの欠片'+notice.shards+'個に交換しました。ショップの「オーブ」で使えます。 閉じる',()=>{
          if(save.orb) delete save.orb.notice;
          persist();info.remove();
        });
        panel.prepend(info);
      }
      return ()=>window.removeEventListener('arch-mail-ready',update);
    },
  };
  session.chain=chain;
  return {journey,open:()=>{if(!next) return false; next(); return true;}};
}
