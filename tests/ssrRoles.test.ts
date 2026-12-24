import { expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { AI_PROFILES, castValue, searchShots } from '../src/ai/ai';
import { Rng } from '../src/core/rng';
import { HERO_LIST, type TankId } from '../src/data/tanks';
import type { WeaponDef, WeaponId } from '../src/data/weapons';

// SSRごとに、実際に複数を対象にできる技か、単体への決め技を指定する。
// 小さな爆風があるだけで全員を範囲役にしない。新規SSRは技の判定も追加する。
type Check = [WeaponId, (w: WeaponDef, basic: WeaponDef) => boolean];
const lineBombs = (w: WeaponDef) => !!w.airstrike && w.airstrike.bombs >= 2
  && w.airstrike.spacing > 0 && w.airstrike.bomb.damage > 0;
const roles: Partial<Record<TankId, Check>> = {
  abyss_knight: ['soul_chain', w => w.cast === 'soulChain' && w.warhead.blastRadius > 0],
  seraph_knight: ['sanctuary', w => w.instant?.kind === 'sanctuary'],
  storm_dragoon: ['thunder_spear', w => (w.warhead.chain?.count ?? 0) >= 2],
  star_princess: ['airstrike', lineBombs],
  flower_fairy: ['bloom', w => w.cast === 'bloom' && !!w.warhead.bloom],
  harmonia: ['sleep_pollen', w => !!w.warhead.sleep && w.warhead.blastRadius > 0],
  marionetta: ['grand_finale', w => w.cast === 'familiarBoost' && (w.familiarBoost?.mult ?? 0) > 1 && !!w.volleyMult],
  life_mage: ['rekindle', w => (w.warhead.rekindle ?? 0) >= 1 && w.warhead.blastRadius > 0],
  firework_maker: ['night_fireworks', lineBombs],
  flag_captain: ['banner_call', w => w.cast === 'banner' && (w.bannerCall?.count ?? 0) >= 2],
  zakar: ['airstrike', lineBombs],
  olga: ['rally', w => (w.warhead.buff?.radius ?? 0) > 0 && (w.warhead.buff?.attack ?? 0) > 1],
  shino: ['smoke_flash', (w, basic) => !!w.smoke && 'damage' in w.smoke && !!basic.melee
    && w.smoke.damage >= 2 * basic.melee.damage],
  glen: ['flame_wave', w => !!w.breath && w.breath.halfDeg > 0 && w.warhead.damage > 0],
  setsuna: ['blizzard', w => w.cast === 'hail' && (w.warhead.zone?.radius ?? 0) > 0],
};

for (const hero of HERO_LIST.filter(t => t.rarity === 'SSR')) {
  it(hero.name + 'に複数対象の技または単体の決め技がある', () => {
    const role = roles[hero.id];
    if (!role) throw Error(hero.name + 'の対象と効果を確認してください');
    const [id, check] = role;
    expect(hero.weapons).toContain(id);
    const b = new Battle({ mode: 'vsAi', stageId: 'highland', seed: 1, atb: true, units: [
      { tankId: hero.id, team: 0, controller: 'human', name: hero.name },
      { tankId: 'guardian', team: 1, controller: 'ai', difficulty: 'hard', name: '敵' },
    ] });
    expect(check(b.weaponFor(b.tanks[0], id), b.weaponFor(b.tanks[0], hero.weapons[0])), id).toBe(true);
  });
}

function duel(hero: TankId, skillLevels: Partial<Record<WeaponId, number>> = {}, stars = 0) {
  return new Battle({ mode:'vsAi', stageId:'highland', seed:697, playerFirst:true, units:[
    { tankId:hero, team:0, controller:'human', name:'本人', skillLevels, stars },
    { tankId:'guardian', team:1, controller:'human', name:'相手' },
  ] });
}

it('紅月一閃、雷槍、夜空の千輪はLv5で開幕可能。撃ったら次の本人の手番は使えない', () => {
  for (const [id, skill] of [['shino','smoke_flash'], ['storm_dragoon','thunder_spear'], ['firework_maker','night_fireworks']] as const) {
    for (const stars of [0,12]) {
      const waiting = duel(id, {[skill]:4}, stars);
      expect(waiting.usable(waiting.tanks[0], skill)).toBe(false);
      const b = duel(id, {[skill]:5}, stars);
      const me = b.tanks[0];
      expect(b.usable(me, skill)).toBe(true);
      expect(b.apply({type:'weapon', weaponId:skill})).toBe(true);
      expect(b.apply({type:'fire'})).toBe(true);
      expect(b.turnCdLeft(me,skill)).toBe(2); // 次の手番の開始時に1減る。
      if (id === 'shino') expect(me.shield).toBe(Math.round(me.maxHp * .17));
      if (id === 'storm_dragoon') expect(b.weaponFor(me,skill).warhead.chain).toMatchObject({ damage:220, range:235 });
    }
  }
});

it('イグニスの燃え上がる命はHPを消費した上で盾を与え、同じ手番に攻撃できる', () => {
  const b = duel('life_mage', {life_flame:5});
  const me = b.tanks[0], hp = me.hp;
  expect(b.apply({type:'weapon', weaponId:'life_flame'})).toBe(true);
  expect(b.apply({type:'fire'})).toBe(true);
  expect(me.hp).toBeLessThan(hp);
  expect(me.shield).toBe(Math.round(me.maxHp * .16));
  expect(b.usable(me,'flame_bolt')).toBe(true);
});

it('火拳と紅月一閃を放つと次の手番が早まる', () => {
  for (const [id,skill] of [['glen','normal'],['shino','smoke_flash']] as const) {
    const b = duel(id,{[skill]:5});
    const me = b.tanks[0], start = me.nextTime;
    expect(b.apply({type:'weapon',weaponId:skill})).toBe(true);
    const delay = b.delayFor(me,true);
    expect(b.apply({type:'fire'})).toBe(true);
    for(let i=0;i<3000 && b.activeId!==1;i++) b.step();
    expect(b.activeId).toBe(1);
    expect(me.nextTime-start,id).toBe(Math.round(delay*.7));
  }
});

it('直前の紅月一閃による短縮を次の居合いに重ねない', () => {
  const b = duel('shino');
  const me = b.tanks[0], start = me.nextTime, delay = b.delayFor(me,true);
  me.lastWeaponId = 'smoke_flash';
  expect(b.apply({type:'weapon',weaponId:'iai'})).toBe(true);
  expect(b.apply({type:'fire'})).toBe(true);
  for(let i=0;i<3000 && b.activeId!==1;i++) b.step();
  expect(b.activeId).toBe(1);
  expect(me.nextTime-start).toBe(delay);
});

it('投げ旗は足場を広く削り、仲間の手番短縮と進化時の弱体を維持する', () => {
  for (const stars of [0,12]) {
    const b = duel('flag_captain',{},stars);
    const w = b.weaponFor(b.tanks[0],'flag_throw');
    expect(w.flagHaste).toBe(65);
    expect(w.warhead).toMatchObject({blastRadius:36,craterRadius:24});
    if (stars) expect(w.warhead.vuln).toBeCloseTo(.15);
  }
});

it('白狼の庭で次の行動が早まる。ほかの氷使いの待ち時間は変わらない', () => {
  const b = duel('setsuna',{frozen_ground:5});
  const me = b.tanks[0];
  const start = me.nextTime;
  expect(b.apply({type:'weapon',weaponId:'frozen_ground'})).toBe(true);
  const delay = b.delayFor(me,true);
  expect(b.apply({type:'fire'})).toBe(true);
  for (let i=0;i<3000 && b.activeId!==1;i++) b.step();
  expect(b.activeId).toBe(1);
  expect(me.nextTime-start).toBe(Math.round(delay/2));
  const f = duel('frost_witch');
  expect(f.weaponFor(f.tanks[0],'frozen_ground').nextDelayMult).toBeUndefined();
});

it('火竜の巣を撃った手番だけ次の行動が早まり、炎から出れば咆哮は使えない', () => {
  for (const use of [true,false]) {
    const b = duel('glen',{fire_field:5,flame_wave:5});
    const me = b.tanks[0];
    const start=me.nextTime, delay=b.delayFor(me,use);
    expect(b.apply({type:'weapon',weaponId:'fire_field'})).toBe(true);
    expect(b.apply(use ? {type:'fire'} : {type:'endTurn'})).toBe(true);
    for(let i=0;i<3000 && b.activeId!==1;i++) b.step();
    expect(b.activeId).toBe(1);
    expect(me.nextTime-start).toBe(use ? Math.round(delay/2) : delay);
    expect(b.zones.some(z=>z.home && z.radius===110)).toBe(use);
    if (use) {
      expect(b.apply({type:'endTurn'})).toBe(true);
      for (let i=0;i<3000 && b.activeId!==0;i++) b.step();
      expect(b.activeId).toBe(0);
      expect(b.usable(me,'flame_wave')).toBe(true);
    }
    const replay=Battle.replay(b.record().setup,b.commandLog,b.tick);
    expect(replay.stateHash()).toBe(b.stateHash());
    if (use) {
      b.zones.length=0;
      expect(b.usable(me,'flame_wave')).toBe(false);
    }
  }
});

it('イグニスは命に余裕があるときだけ、当たる弾の前に燃え上がる命を選ぶ', () => {
  const b=duel('life_mage',{life_flame:5});
  const [me,foe]=b.tanks;
  for (let x=0;x<b.terrain.width;x++) for (let y=0;y<=310;y++) b.terrain.set(x,y,y<300?0:1);
  Object.assign(me,{x:160,y:300,grounded:true,facing:1});
  Object.assign(foe,{x:390,y:300,grounded:true});
  const plan=()=>searchShots(b,me,AI_PROFILES.hard,new Rng(698));
  const shots=plan();
  expect(shots.some(s=>s.expectedDamage>0)).toBe(true);
  expect(shots[0].weaponId).toBe('life_flame');
  me.hp=1;
  expect(plan().some(s=>s.weaponId==='life_flame')).toBe(false);
});

it('ヴァルゼスの魂の鎖の実効範囲はAIと共通。進化で鎖と爆発の範囲がさらに伸びる', () => {
  const b=duel('abyss_knight',{soul_chain:5});
  const [me,foe]=b.tanks;
  const chain=b.weaponFor(me,'soul_chain');
  const boom=b.weaponFor(me,'abyss_call');
  expect(chain.warhead).toMatchObject({damage:172,blastRadius:264});
  expect(boom.warhead).toMatchObject({damage:322,blastRadius:100});
  Object.assign(foe,{x:me.x+265,y:me.y});
  expect(castValue(b,me,'soulChain')).toBe(0);
  foe.x--;
  expect(castValue(b,me,'soulChain')).toBeGreaterThan(0);
  expect(b.apply({type:'weapon',weaponId:'soul_chain'})).toBe(true);
  expect(b.apply({type:'fire'})).toBe(true);
  expect(foe.soulMark?.sourceId).toBe(me.id);
  expect(foe.hp).toBeLessThan(foe.maxHp);
  const e=duel('abyss_knight',{},12);
  expect(e.weaponFor(e.tanks[0],'soul_chain').warhead.blastRadius).toBeGreaterThan(264);
  expect(e.weaponFor(e.tanks[0],'abyss_call').warhead.blastRadius).toBeGreaterThan(100);
});

it('仲間用の技だけに調整がかかり、門の召喚・竜の弱体・教えの短縮を維持する', () => {
  const z = duel('zakar'), o = duel('olga');
  const gate = z.weaponFor(z.tanks[0], 'meteor');
  expect(z.turrets).toHaveLength(1);
  expect(z.turrets[0]).toMatchObject({ownerId:0, kind:'shadow', turnsLeft:3});
  expect(gate.cooldownTurns).toBe(1);
  expect(gate.warhead.turret?.kind).toBe('shadow');
  expect(gate.warhead.damage).toBe(0);
  expect(z.weaponFor(z.tanks[0], 'airstrike').airstrike?.bomb).toMatchObject({damage:171, vuln:.25});
  expect(o.weaponFor(o.tanks[0], 'thunder').warhead.chain).toMatchObject({damage:146,range:162});
  expect(o.weaponFor(o.tanks[0], 'rally').warhead.buff).toMatchObject({cdCut:2,attack:1.5});
});

it('ハルモニアの子守歌はLv5で開幕から使え、味方の再行動は進化後も一手待つ', () => {
  const b = duel('harmonia', {sleep_pollen:5}, 12);
  expect(b.usable(b.tanks[0], 'sleep_pollen')).toBe(true);
  expect(b.turnCdLeft(b.tanks[0], 'encore')).toBe(1);
  const base = duel('harmonia');
  expect(base.turnCdLeft(base.tanks[0], 'sleep_pollen')).toBe(1);
});

it('ヒバナとアストレアの空爆は進化してもそれぞれの範囲と威力を保つ', () => {
  for (const [id, skill, power, radius] of [['firework_maker','night_fireworks',185,43],['star_princess','airstrike',181,39]] as const) {
    const b = duel(id,{},12);
    const shot = b.weaponFor(b.tanks[0],skill).airstrike!;
    expect(shot.bomb.damage).toBe(power);
    expect(shot.bomb.blastRadius).toBeGreaterThanOrEqual(radius);
  }
});
