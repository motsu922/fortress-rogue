import { readFileSync, existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { replayValley } from '../src/core/valleyReplay';
import { valleyResult } from '../src/core/battleResult';
import { Rng } from '../src/core/rng';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import { STORY_STAGES, storyStage } from '../src/data/story';
import { HERO_LIST } from '../src/data/tanks';
import { addGear, newSave, type SaveData } from '../src/meta/collection';
import { judgeStars, recordStory } from '../src/meta/story';
import { makeValleyStage, valleyDropOf, valleyDrops, valleyHero } from '../src/meta/valleyStory';
import { sources } from '../src/scroll/assets';
import { playBot } from './helpers/valleyBot';

// 引いて撃つプレイヤー役を付けて決着まで進める（DECISIONS 717でオートだけでは長引くため）。
function run(save: SaveData, id: string) {
  const g = playBot(new ScrollBattle(true,makeValleyStage(save,id,123)),5,1.1,5,600);
  expect(g.state,id).not.toBe('play');
  return g;
}

it('編成の順を保つ。レベル、覚醒、装備、通常技と他の2枠の強化が戦闘に届く', () => {
  const save = newSave();
  const slot = save.team[0], unit = save.units.find(u=>u.uid===slot.unit)!;
  const hero = () => valleyHero(save,slot);
  const base = hero();
  expect(base.speed).toBeGreaterThan(1);
  expect(valleyHero(save,{ ...slot, gear:null, pilot:null }).speed).toBe(1);
  unit.xp=99999;
  const grown = hero();
  expect(grown.hp).toBeGreaterThan(base.hp);
  unit.stars++;
  const awakened = hero();
  expect(awakened.power).toBeGreaterThan(grown.power);
  slot.weapon = addGear(save,'w_bow',new Rng(53),'SR',12).uid;
  const armed = hero();
  expect(armed.power).toBeGreaterThan(awakened.power);
  unit.skills.normal = 3;
  expect(hero().power).toBeGreaterThan(armed.power);
  unit.skills.bouncer = 2;
  const second = hero();
  expect(second.kit!.moves[1].power).toBeGreaterThan(armed.kit!.moves[1].power);
  expect(second.kit!.moves[2].power).toBe(armed.kit!.moves[2].power);
  unit.skills.split = 4;
  expect(hero().kit!.moves[2].power).toBeGreaterThan(second.kit!.moves[2].power);
  expect(hero().kit!.moves[1].power).toBe(second.kit!.moves[1].power);
  save.team.reverse();
  const g = new ScrollBattle(true,makeValleyStage(save,'1-1',44));
  expect(g.heroes.map(h=>h.def.id)).toEqual(['medic','guardian','storm']);
  expect(g.heroes[2].def).toEqual(hero());
  expect(g.heroes[1].x).toBeGreaterThan(g.heroes[0].x);
});

it('英雄全員がどの枠でも本人の絵と技を使え、全章の出撃素材が揃う', () => {
  const save = newSave();
  const manifest = JSON.parse(readFileSync('public/sprites/manifest.json','utf8'));
  const icons: string[] = JSON.parse(readFileSync('public/sprites/icons/skill_icons.json','utf8')).ids;
  const files = new Set<string>();
  for (const hero of HERO_LIST) {
    save.team = [{tank:hero.id,pilot:null}];
    const stage = makeValleyStage(save,'1-1',9);
    const p = stage.party[0];
    expect(p.name).toBe(hero.name);
    expect(p.kit!.moves[0].w.warhead.turret?.damage??p.power,hero.id).toBeGreaterThan(0);
    const art = sources(manifest,stage);
    expect(p.kit!.moves.map(m=>m.w.id)).toEqual(hero.weapons);
    for(const m of p.kit!.moves) expect(icons.includes(m.icon)||!!art['icon:'+m.icon],hero.id).toBe(true);
    Object.values(art).forEach(path=>files.add(path));
    const g = new ScrollBattle(true,stage);
    expect(g.hero.skill).toBe(p.kit!.moves.at(-1)!.opening);
    if(g.hero.skill) {
      g.skill();
      expect(g.hero.skills).toBe(0);
    }
  }
  for (const s of STORY_STAGES) Object.values(sources(manifest,makeValleyStage(save,s.id,1))).forEach(path=>files.add(path));
  expect([...files].filter(path=>!existsSync('public/'+path))).toEqual([]);
});

it('見下ろしは出撃先の遠景だけを読み、章の決戦12枚は共有しない', () => {
  const save = newSave();
  const manifest = JSON.parse(readFileSync('public/sprites/manifest.json','utf8'));
  const roads=new Set<string>(), bosses=new Set<string>();
  for (const s of STORY_STAGES) {
    const stage=makeValleyStage(save,s.id,123);
    const assets=sources(manifest,stage);
    expect(assets.panorama).toBe('backgrounds/valley/'+stage.panorama+'.webp');
    expect(assets.far ?? assets.near ?? assets.soil).toBeUndefined();
    (stage.pattern ? bosses : roads).add(assets.panorama);
  }
  expect(roads.size).toBe(6);
  expect(bosses.size).toBe(12);
  expect(new Set([...roads,...bosses]).size).toBe(18);
  expect(sources(manifest,undefined,true).panorama).toBe('backgrounds/valley/dayMeadow.webp');
  expect(sources(manifest).panorama).toBeUndefined();
});

it('ボス全12体の予告点と発動点が一致し、複数箇所でも発動通知は一度だけ', () => {
  const save=newSave();
  for (const s of STORY_STAGES.filter(s=>s.no===6)) {
    const stage=makeValleyStage(save,s.id,123);
    const g=new ScrollBattle(true,stage);
    // 道中を飛ばしてボスの前へ。
    const boss=g.enemies.find(e=>e.boss)!;
    for (const e of g.enemies) if (!e.boss) e.hp=0;
    g.heroes.forEach((h,i)=>{ h.x=boss.x-420-i*60; });
    g.travel=boss.x-420;
    for (let i=0;i<100/FIXED_DT && !g.warning;i++) { g.step(); g.events.length=0; }
    expect(g.warning,s.id).toBeGreaterThan(0);
    const marks=structuredClone(g.marks);
    while (g.warning>0 && g.state==='play') g.step();
    const attacks=g.events.filter(e=>e.bossArt);
    expect(attacks,s.id).toHaveLength(1);
    expect(attacks[0].bossArt).toEqual({pattern:stage.pattern,marks});
    expect(marks.length).toBeGreaterThan(0);
  }
});

it('全72面が進行し、12章のボスを区別。取り巻きは撃破経験値と装備抽選から除外する', () => {
  const save = newSave();
  // 後半の敵は想定レベルに合わせて強いので、上限まで育てた仲間で進める（DECISIONS 746）
  for (const u of save.units) u.xp = 99999;
  const snapshot = structuredClone(save);
  const patterns = new Set<string>();
  const arenas = new Set<string>();
  for (const s of STORY_STAGES) {
    const g = run(save,s.id);
    const result = valleyResult(g);
    const kills = g.enemies.filter(e=>e.rewardIndex!==undefined && !e.hp).length;
    expect(result.tanks.reduce((n,t)=>n+t.stats.kills,0)).toBe(kills);
    expect(valleyDrops(g,{difficulty:s.difficulty,story:{stageId:s.id}},100)).toHaveLength(kills);
    expect(g.enemies.filter(e=>e.rewardIndex!==undefined)).toHaveLength(s.enemies.length);
    if (s.no===6) {
      patterns.add(g.stage!.pattern!);
      arenas.add(g.stage!.backdrop);
      expect(g.enemies.find(e=>e.boss)?.sprite).toBe('chapter_boss_'+s.id.split('-')[0]);
    }
  }
  expect(patterns.size).toBe(12);
  expect(arenas.size).toBeGreaterThanOrEqual(7);
  expect(save).toEqual(snapshot);
},240000);

it('手動の移動・引っ張り・回避・大技とオート復帰もステップとシードで再現できる', () => {
  const g = new ScrollBattle(true,makeValleyStage(newSave(),'1-1',94));
  g.input({kind:'select',index:0});
  g.axis=.38;
  g.depthAxis=-.3;
  for (let i=0;i<65;i++) g.step();
  g.input({kind:'skill',at:g.aim(g.hero)});
  g.input({kind:'dodge'});
  for (let i=0;i<28;i++) g.step();
  g.drawBasic(1,.1,60);
  g.input({kind:'draw',shot:g.sight!});
  for (let i=0;i<102;i++) g.step();
  g.input({kind:'select',index:-1});
  for (let i=0;i<6000 && g.state==='play';i++) g.step();
  const replay = replayValley(JSON.parse(JSON.stringify(g.record())));
  expect(replay.heroes).toEqual(g.heroes);
  expect(valleyResult(replay).record()).toEqual(valleyResult(g).record());
});

it('途中離脱は報酬なし。同じ種と編成なら結果が同じで、★と初回報酬は従来と共有', () => {
  const save = newSave(), id='1-1';
  const unfinished = new ScrollBattle(true,makeValleyStage(save,id,123));
  expect(valleyDrops(unfinished,{difficulty:'easy',story:{stageId:id}})).toEqual([]);
  expect(()=>valleyResult(unfinished)).toThrow();
  const g = run(save,id);
  const result = valleyResult(g);
  expect(result.result).toBe('victory');
  expect(result.record()).toEqual(valleyResult(run(save,id)).record());
  expect(result.contrib.performance([0,1,2]).filter(p=>p.mvp)).toHaveLength(1);
  const common = { win:true, allAlive:true, turns:0 };
  const stars = judgeStars(id,{...common,valley:result.valley}).stars;
  expect(stars).toBe(3);
  expect(judgeStars(id,{...common,valley:{seconds:99,goal:23}}).stars).toBe(2);
  expect(recordStory(save,id,stars).firstThree).toBe(true);
  const classic = judgeStars(id,{...common,turns:storyStage(id)!.turnGoal});
  expect(recordStory(save,id,classic.stars).gems).toBe(0);
});
it('戦闘中に見せる装備と、決着後に受け取る装備は同じ（DECISIONS 748）', () => {
  const stage = makeValleyStage(newSave(), '1-6', 41), ctx = { difficulty: 'easy' as const, story: { stageId: '1-6' } };
  const g = new ScrollBattle(true, stage), shown: string[] = [];
  for (const e of g.enemies) {
    e.hp = 0;
    const d = valleyDropOf(stage, e, ctx, 100);
    if (d) shown.push(d.id + d.rarity + d.lv);
    e.x += 300; e.dead = 5;
  }
  g.state = 'won';
  expect(shown.length).toBeGreaterThan(1);
  expect(valleyDrops(g, ctx, 100).map(d => d.id + d.rarity + d.lv)).toEqual(shown);
});
