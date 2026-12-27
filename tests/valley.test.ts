import { expect, it } from 'vitest';
import { playBot } from './helpers/valleyBot';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import { VALLEY } from '../src/data/scroll';
import { groundLine } from '../src/scroll/valleyCamera';
import { bossFraming, frontLayer, panoramaFrame, project, unproject } from '../src/scroll/valleyView';
import { bankOffset, BANK_DEPTH } from '../src/scroll/valleyLayers';
import { Vector3 } from 'three';
import { EYE, projection } from '../src/scroll/valleyCamera';
import { fragmentHeight } from '../src/scroll/battleParticles';
import { damageStyle, DamagePopups } from '../src/scroll/damagePopups';

it('本編のダメージ表示。雑魚は小さい白と黄、通常は最大HP比、会心は専用配色', () => {
  const g = new ScrollBattle(true);
  const mob = g.enemies[0], boss = g.enemies.find(e=>e.boss)!;
  const pop = { target: mob, amount: 44, weak: false, age: 0 };
  expect(damageStyle(pop)).toMatchObject({ palette:'white', height:24 });
  expect(damageStyle({...pop,weak:true})).toMatchObject({ palette:'yellow', height:24 });
  expect([.05,.1,.25,.45].map(fraction => damageStyle({...pop,target:boss,amount:boss.maxHp*fraction}).palette))
    .toEqual(['white','yellow','orange','red']);
  expect(damageStyle({...pop,target:boss,weak:true})).toMatchObject({ palette:'crit', crit:true });
});

it('見下ろしボスは足元基準で拡大し、横長画面でも奥に移動したときに頭が切れない', () => {
  for (const height of [570,592,720,870]) {
    const ground = Math.round(height*.49+69+62);
    for (const depth of [VALLEY.front,0,VALLEY.back]) {
      const pos = project({x:847,depth,z:0},600,ground);
      for (const h of [200,224,248]) {
        const a = bossFraming(pos,296,h,-1,height);
        const b = bossFraming(pos,296,h,1,height);
        expect(pos.y-h*a.scale*pos.k).toBeGreaterThan(11);
        expect(296*a.scale*pos.k).toBeLessThanOrEqual(554);
        expect(b.offset).toBe(-a.offset);
        if (depth===0) expect(a.scale).toBeGreaterThan(1.34);
      }
    }
  }
});

it('横長の遠景は画角と距離が変わっても画像内を一方向へ進む', () => {
  for (const screen of [570,592,720,870]) for (const boss of [0,62]) {
    const band = Math.round(screen*.49+69+boss)-95;
    let prev=-1;
    for (const focus of [0,465,850,1650,6666,8000]) {
      const f=panoramaFrame(2172,724,band,focus,6600,.383);
      expect(f.x).toBeGreaterThanOrEqual(prev);
      expect(f.x+f.w).toBeLessThanOrEqual(2172);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y+f.h).toBeLessThanOrEqual(724);
      expect(Math.abs(f.h-f.w*band/1280)).toBeLessThan(1);
      prev=f.x;
    }
    expect(prev).toBeGreaterThan(0);
  }
});

it('視差は後景・中景・足元・前景の順に大きくなり、逆走しても境界で飛ばない', () => {
  const camera=(depth:number)=>project({x:0,z:0,depth},0,360).k;
  const far=(focus:number)=>panoramaFrame(2172,724,270,focus,2130,.38);
  const back=(far(700).x-far(600).x)*1280/far(600).w;
  const middle=camera(BANK_DEPTH.middle), front=camera(BANK_DEPTH.front);
  expect(back).toBeGreaterThan(0);
  expect(back).toBeLessThan(100*middle);
  expect(middle).toBeLessThan(camera(0));
  expect(camera(0)).toBeLessThan(front);
  for (const k of [middle,front]) {
    const width=1352;
    for (const x of [-1200,0,465,640/k,1352/k,7950]) {
      const pos=bankOffset(x,k,width);
      expect(pos).toBeGreaterThanOrEqual(-width);
      expect(pos).toBeLessThanOrEqual(0);
      const step=(pos-bankOffset(x+1,k,width)+width)%width;
      expect(step).toBeLessThanOrEqual(Math.ceil(k));
      expect(bankOffset(x+width/k,k,width)).toBe(pos);
    }
  }
});

it('Three.js の投影は攻撃の高さ・奥行き・画面比率が変わっても照準の座標と一致する', () => {
  for (const h of [570,592,720,870]) for (const depth of [VALLEY.front,0,VALLEY.back]) {
    for(const z of [0,78,220]) {
      const ground=Math.round(h*.49+69+62);
      const p=project({x:568,depth,z},728,ground);
      const v=new Vector3(568-728,z,-depth-EYE).applyMatrix4(projection(h,ground));
      expect(640*(v.x+1)).toBeCloseTo(p.x,6);
      expect(h*(1-v.y)/2).toBeCloseTo(p.y,6);
      expect(Math.abs(v.z)).toBeLessThan(1);
    }
  }
});

it('破片は地面で一度だけ小さく跳ね、狙いで停止中は同じ高さを保つ', () => {
  const y=(t:number)=>fragmentHeight(t,.6,100);
  expect(y(0)).toBe(0);
  expect(y(.3)).toBeCloseTo(100);
  expect(y(.6)).toBe(0);
  expect(y(.69)).toBeGreaterThan(0);
  expect(y(.69)).toBeLessThan(11);
  expect(y(.83)).toBe(0);
  expect(y(.3)).toBeCloseTo(100);
});

it('手前も奥も地面を指した場所が着弾点になる', () => {
  for (const center of [570, 4635, 7700]) for (const depth of [VALLEY.front, 0, VALLEY.back]) {
    const p = project({ x: center - 170, depth, z: 0 }, center, 393);
    const at = unproject(p.x,p.y,center,393);
    expect(at.x).toBeCloseTo(center-170);
    expect(at.depth).toBeCloseTo(depth);
  }
  const far = project({ x: 550, depth: VALLEY.back, z: 0 }, 570,393);
  const close = project({ x: 550, depth: VALLEY.front, z: 0 }, 570,393);
  expect(far.k).toBeLessThan(close.k);
  expect(far.y).toBeLessThan(close.y);
});

it('見下ろしでは旧ジャンプ入力が来ても接地したまま移動・回避し、交代時に移動は止まる', () => {
  const g = new ScrollBattle(true);
  g.select(0); g.depthAxis = 1;
  g.input({kind:'jump'}); g.input({kind:'down'});
  expect(g.hero).toMatchObject({grounded:true,z:0,vz:0});
  g.dodge();
  const x = g.hero.x;
  for (let i=0;i<36;i++) g.step();
  expect(g.hero.x).toBe(x);
  expect(g.hero.depth).toBe(VALLEY.back);
  expect(g.hero).toMatchObject({grounded:true,z:0,vz:0});
  g.select(1);
  expect(g.depthAxis).toBe(0);
});

it('同じ横位置の敵を奥行きで区別して隕石を落とす', () => {
  const g = new ScrollBattle(true);
  g.select(2);
  for (const h of g.heroes) h.cooldown = h.skill = 10;
  g.hero.skill = 0;
  const [a,b] = g.enemies;
  a.x = b.x = 610;
  a.depth = VALLEY.back; b.depth = VALLEY.front;
  g.skill(g.hero, a);
  for (let i=0;i<60;i++) g.step();
  expect(a.hp).toBe(0);
  expect(b.hp).toBe(b.maxHp);
});

it('ボスの薙ぎ払いをオートで退避するときも地面を離れない', () => {
  const g = new ScrollBattle(true);
  const boss=g.enemies.find(e=>e.boss)!;
  g.input({kind:'skillAuto',on:false});
  for(const e of g.enemies) if(e!==boss) e.hp=0;
  for(const h of g.heroes) { h.x=boss.x-230; h.cooldown=h.skill=15; }
  for(let i=0;i<4/FIXED_DT && !g.warning;i++) g.step();
  expect(g.warning).toBeGreaterThan(0);
  expect(g.sweep).toBe(true);
  const before=g.heroes[0].x, hurtBefore=g.heroes[0].hurt;
  for(let i=0;i<2/FIXED_DT && g.warning>0;i++) {
    g.step();
    expect(g.heroes.every(h=>h.grounded && h.z===0 && h.vz===0)).toBe(true);
  }
  expect(g.heroes[0].x).toBeLessThan(before);
  expect(g.warning).toBe(0);
  expect(boss.x-g.heroes[0].x).toBeGreaterThan(VALLEY.sweep);
  expect(g.heroes[0].hurt).toBe(hurtBefore);
});

it('竜の予告は発動まで固定され、奥行きだけで円から逃げられる', () => {
  const g = new ScrollBattle(true);
  g.gate = 1;
  const dragon = g.enemies.find(e => e.id === 'dragon')!;
  for (const e of g.enemies) if (e !== dragon) e.hp = 0;
  g.select(0);
  g.hero.x = dragon.x - 300;
  for (const h of g.heroes) h.cooldown = h.skill = 10;
  for (let i=0;i<3/FIXED_DT && !g.warning;i++) g.step();
  expect(g.warning).toBeGreaterThan(0);
  const x = g.hero.x;
  g.depthAxis = 1;
  for(let i=0;i<2/FIXED_DT;i++) g.step();
  expect(g.marks[0].depth).toBe(0);
  expect(g.hero.x).toBe(x);
  expect(g.hero.depth).toBe(VALLEY.back);
  expect(g.hero.hurt).toBe(0);
  // オートの味方も予告の円から外へ歩いて避ける（DECISIONS 717）。
  expect(g.heroes.slice(1).every(h => h.hurt === 0 || h.downBy?.how === 'sig')).toBe(true);
});

it('見下ろし版はオートだけでも進み、引いて撃つ操作を加えると早く進む', () => {
  // オートは人が狙うくらいの間隔なので、手動の引き撃ちが主力（DECISIONS 717）。
  const auto = new ScrollBattle(true);
  for (let i=0;i<60/FIXED_DT && auto.state==='play';i++) auto.step();
  const played = playBot(new ScrollBattle(true), 5, 1.1, 5, 60);
  expect(auto.kills).toBeGreaterThan(10);
  expect(played.kills).toBeGreaterThan(auto.kills);
  expect(auto.heroes.every(h => h.damage > 0)).toBe(true);
});

it('手前の足元は、画面の高さが変わっても下に並ぶ技に隠れない（DECISIONS 723）', () => {
  for (const height of [570, 592, 720, 870]) {
    const ground = groundLine({ walls: [], hills: [] }, 600, height, 0);
    expect(project({ x: 600, depth: VALLEY.front, z: 0 }, 600, ground).y).toBeLessThan(height - 125);
  }
});

it('続けて当たったダメージをまとめず、1発ごとの数字で出す（DECISIONS 753）', () => {
  const foe = new ScrollBattle(true).enemies[0], pops = new DamagePopups();
  for (const n of [30, 40, 50]) pops.add(foe, n, false, true);
  expect((pops as unknown as { entries: { amount: number }[] }).entries.map(p => p.amount)).toEqual([30, 40, 50]);
});

it('回復と毒・炎などの特殊なダメージだけ数字の色を変える（DECISIONS 755）', () => {
  const g = new ScrollBattle(true), foe = g.enemies[0], h = g.heroes[0];
  const pop = { target: foe, amount: 44, weak: false, age: 0 };
  for (const tone of ['heal', 'poison', 'fire', 'ice', 'thunder'] as const) expect(damageStyle({ ...pop, tone }).palette).toBe(tone);
  expect(damageStyle(pop).palette).toBe('white');
  g.events.length = 0;
  h.hp = h.maxHp - 50;
  g.powers.heal(h, h, 30, true);
  expect(g.events.filter(e => e.damage).map(e => [e.kind, e.n, e.damage!.tone])).toEqual([['mend', 30, 'heal']]);
});

it('味方は、重なったボス・中ボスより必ず手前に描く（DECISIONS 757）', () => {
  const mid = { x: 100, depth: -20 }, hero = { x: 150, depth: 30, index: 0 };
  expect(frontLayer(hero, [mid])).toBeLessThan(frontLayer(mid, [mid]));
  expect(frontLayer({ ...hero, x: 500 }, [mid])).toBe(30);
  expect(frontLayer({ ...hero, depth: -40 }, [mid])).toBe(-40);
  expect(frontLayer({ x: 100, depth: -60, boss: true }, [])).toBeGreaterThan(frontLayer({ ...hero, depth: VALLEY.back }, []));
});
