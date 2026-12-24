import { strict as assert } from 'node:assert';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERO_LIST, TANKS, type TankId, weaponLabel } from '../../src/data/tanks';
import { HERO_TYPE_LABEL, heroTypeOf } from '../../src/data/heroTypes';
import { PVP } from '../../src/data/pvp';
import { HERO_SKILLS } from '../../src/data/heroSkills';
import { PORTRAIT_FOCUS } from '../../src/data/portraitFocus';
import { WEAPONS, type WeaponId } from '../../src/data/weapons';
import { TEAM_EXAMPLES } from '../../src/data/synergies';
import { tierMates } from '../../tests/tierBattle';
import { partyTierScore, type PartyResult } from '../../tests/tierScore';

type Player = {
  id:TankId; name:string; actions:WeaponId[]; turns:number; damage:number;
  contribution:number; remaining:number; maxHp:number;
};
type Game = { index:number; seed:number; stageId:string; result:'victory'|'defeat'; turns:number; players:Player[] };
const [mainFile, pairFile, out] = process.argv.slice(2);
const readGames = (path:string):Game[] => readFileSync(path,'utf8').trim().split('\n')
  .map(s=>JSON.parse(s) as Game).sort((x,y)=>x.index-y.index);
const regular = readGames(mainFile);
const pairs = readGames(pairFile);
const names = HERO_LIST.map(h=>h.name);
const stages = ['canyon','highland','bridge','sky'];
const teamKey = (ids:readonly TankId[])=>[...ids].sort().join('/');
const side = (g:Game,offset:number)=>g.players.slice(offset,offset+3);
const team = (g:Game,offset:number)=>teamKey(side(g,offset).map(p=>p.id));
const group = (g:Game,offset:number)=>side(g,offset).map(p=>p.name).join('・');
const won = (g:Game,i:number)=>g.result===(i<3?'victory':'defeat');
const counts = (keys:readonly string[], key:string)=>keys.filter(x=>x===key).length;
const examples = TEAM_EXAMPLES.map(e=>teamKey(e.members));
assert.equal(new Set(examples).size,examples.length);
assert.equal(regular.length,8*names.length);
assert.equal(pairs.length,8*examples.length);
for (const games of [regular,pairs]) games.forEach((g,i)=>{
  assert.equal(g.index,i);
  assert.equal(g.seed,games===regular?696000+i:698000+Math.floor(i/2));
  assert(g.turns>0 && stages.includes(g.stageId));
  assert(['victory','defeat'].includes(g.result));
  assert.equal(g.players.length,6);
  assert.equal(new Set(g.players.map(p=>p.id)).size,6);
  for (const p of g.players) {
    assert.equal(p.name,TANKS[p.id].name);
    assert(p.remaining>=0 && p.maxHp>0 && Number.isFinite(p.contribution));
  }
});
for (const h of HERO_LIST) {
  for(let i=0;i<6;i++) for(const stage of stages)
    assert.equal(regular.filter(g=>g.players[i].id===h.id && g.stageId===stage).length,2);
}
for (let i=0;i<pairs.length;i+=2) {
  const [a,b]=[pairs[i],pairs[i+1]];
  assert.equal(a.stageId,b.stageId);
  const ids = a.players.map(p=>p.id);
  assert.deepEqual(b.players.map(p=>p.id),[...ids.slice(3),...ids.slice(0,3)]);
}
for (const key of examples) {
  const left = pairs.filter(g=>team(g,0)===key);
  assert.equal(left.length,8);
  assert.equal(new Set(left.map(g=>team(g,3))).size,8);
  for(const stage of stages) assert.equal(left.filter(g=>g.stageId===stage).length,2);
}

// 697の games.csv は全項目を引用し、1試合1行。IDは変換せず当時の表示名と配置を照合する。
const from697 = () => readFileSync('docs/balance/ssr-697/games.csv','utf8').split(/\r?\n/)
  .filter(line=>line.startsWith('"後",')).map(line=>line.slice(1,-1).split('","'));
const changes698: Partial<Record<TankId,string>> = {
  glen:'火竜の巣の足元の半径を72から110に拡大。撃った後の待ち時間を半減し、盾を最大HPの18%に強化。基礎HPは1,550。火の海が必要な条件は維持。',
  life_mage:'燃え上がる命の盾は最大HPの16%。基礎HPを1,270に上げて初手を早め、命の火弾と再燃も強化。オートは強化後に撃てる弾を含めて判断。',
  abyss_knight:'魔剣突撃に最大HP14%の盾。魂の鎖は半径264、威力172。深淵の号令は影1体の爆発を半径100、威力322に強化。いずれも進化前の値。',
};
// 698以降は左右の配置・得意編成を含めて前回の記録と照合する。
const compareDir = process.argv[5];
const previous = new Map<string,{rank:number;tier:string;score:number;pairWins:number;wins:number;mates:string}>();
function readRows(path:string) {
  return readFileSync(path,'utf8').trimEnd().split(/\r?\n/).slice(1)
    .map(line=>line.slice(1,-1).split('","'));
}
function fromTier(dir:string) {
  const battles=readRows(join(dir,'battles.csv'));
  const all=[...regular,...pairs];
  assert.equal(battles.length,all.length);
  for(const [i,g] of all.entries()){
    const row=battles[i];
    assert.deepEqual(row.slice(0,5),[i<regular.length?'通常':'得意',String(g.seed),g.stageId,group(g,0),group(g,3)]);
    assert(['左','右'].includes(row[5]));
    if (!g.players.some(p=>changes[p.id])) {
      assert.equal(row[5],won(g,0)?'左':'右');
      assert.equal(Number(row[6]),g.turns);
      assert.deepEqual(row.slice(14),g.players.map(p=>p.actions.join(' ')));
    }
  }
  for (const row of readRows(join(dir,'tier.csv'))) previous.set(row[2],{
    rank:Number(row[0]),tier:row[1],score:Number(row[5]),pairWins:Number(row[10]),wins:Number(row[7]),mates:row[12]
  });
  assert.equal(previous.size,HERO_LIST.length);
  return battles.slice(0,regular.length).map((row,i)=>[
    '後',row[1],row[2],row[5]==='左'?'victory':'defeat',row[6],
    ...regular[i].players.map(p=>p.name),...row.slice(14)
  ]);
}
const changes: Partial<Record<TankId,string>> = compareDir ? {
  clock_tinker:'ぜんまい兵の基本威力97→76、整備の盾15%→10%。最初の手番と次の行動を遅らせた。仲間の使い魔への攻撃支援は維持。'
} : changes698;
const adjustments: Partial<Record<TankId,string>> = {
  shino:'紅月一閃は最大HPの17%の盾を張り、次の手番までの待ち時間を30%短縮。',
  glen:'初手を早めた。変身前の火拳は最大HPの12%の盾を張り、次の手番までの待ち時間を30%短縮。',
  firework_maker:'初手を早めた。夜空の千輪はLv5で開幕から使用可能。発動後の次の手番は使用不可。',
  storm_dragoon:'初手を早め投げ槍を強化。雷槍の威力は405、連鎖の威力は220、連鎖の距離は235。',
  seraph_knight:'初手と次の行動を早めた。天翔の加護の盾は最大HPの18%。天翼の救援の威力と範囲も強化。',
  setsuna:'初手を早め、氷牙と白狼の庭を強化。白狼の庭を撃つと次の手番までの待ち時間が半分に。雹の半径は25%拡大。',
  flower_fairy:'花粉の範囲を広げ、盾と次の手番までの待ち時間半減を追加。開花の弱体1つごとの加算を151から178、進化後は181から222へ。',
  flag_captain:'投げ旗の爆発半径は24から36、足場を削る半径は12から24に拡大。近くの味方の行動を早める効果は維持。',
  marionetta:'最初の手番を早め、操り糸の威力を140から165に強化。',
};
if (compareDir) for (const h of HERO_LIST) {
  if (h.rarity!=='SSR') continue;
  const tune=PVP.tune[h.id]!;
  changes[h.id]='対戦時の個別補正　火力 ×'+(tune.dmg??1).toFixed(2)+'　HP ×'+(tune.hp??1).toFixed(2)+(adjustments[h.id]?'。'+adjustments[h.id]:'');
}
const prior=compareDir ? fromTier(compareDir) : from697();
assert.equal(prior.length,regular.length);
for (const [i,g] of regular.entries()) {
  const old=prior[i];
  assert.equal(Number(old[1]),g.seed);
  assert.equal(old[2],g.stageId);
  assert.deepEqual(old.slice(5,11),g.players.map(p=>p.name));
  if (!g.players.some(p=>changes[p.id])) {
    assert.equal(old[3],g.result);
    assert.equal(Number(old[4]),g.turns);
    assert.deepEqual(old.slice(11),g.players.map(p=>p.actions.join(' ')));
  }
}
function appearance(g:Game, pos:number):PartyResult {
  const friends=side(g,pos<3?0:3);
  const sum=(field:'contribution'|'remaining'|'maxHp')=>friends.reduce((x,p)=>x+p[field],0);
  return {win:won(g,pos), turns:g.turns, hp:sum('remaining')/sum('maxHp'),
    share:sum('contribution')>0?g.players[pos].contribution/sum('contribution'):0};
}
function evaluate(games:Game[], id:TankId, withMates?:TankId[]) {
  const key=withMates?teamKey([id,...withMates]):undefined;
  const rows=games.flatMap(g=>{
    const pos=g.players.findIndex(p=>p.id===id);
    if(pos<0 || (key && team(g,pos<3?0:3)!==key)) return [];
    return [{g,pos,player:g.players[pos],result:appearance(g,pos)}];
  });
  const results=rows.map(r=>r.result), wins=results.filter(r=>r.win);
  return {rows,results,n:rows.length, wins:wins.length, rate:wins.length/rows.length,
    damage:Math.round(rows.reduce((s,r)=>s+r.player.damage,0)/rows.length),
    idle:rows.filter(r=>!r.player.turns).length,
    hp:wins.length ? wins.reduce((s,w)=>s+w.hp,0)/wins.length : 0,
    turns:wins.length ? wins.reduce((s,w)=>s+w.turns,0)/wins.length : 0,
  };
}

const heroes=HERO_LIST.map(h=>{
  const mates=tierMates(h.id);
  const base=evaluate(regular,h.id), synergy=evaluate(pairs,h.id,mates);
  assert.equal(base.n,48);
  assert.equal(synergy.n,16);
  const score=partyTierScore(base.results,synergy.results);
  const before=base.rows.map(({g,pos})=>({
    win:prior[g.index][3]===(pos<3?'victory':'defeat'),actions:prior[g.index][11+pos].split(' ')
  }));
  const oldWins=before.filter(r=>r.win).length;
  const gained=base.rows.filter((r,i)=>r.result.win && !before[i].win).length;
  const lost=base.rows.filter((r,i)=>!r.result.win && before[i].win).length;
  assert.equal(oldWins + gained - lost, base.wins);
  const old=previous.get(h.name);
  if(compareDir) {
    assert.equal(old?.wins,oldWins);
    assert.equal(old?.mates,mates.map(m=>TANKS[m].name).join('・'));
  }
  const skills=h.weapons.map(id=>({
    name:weaponLabel(h,id,WEAPONS[id].name),
    prev:before.reduce((v,r)=>v+counts(r.actions,id),0),
    uses:base.rows.reduce((v,r)=>v+counts(r.player.actions,id),0),
    pairUses:synergy.rows.reduce((v,r)=>v+counts(r.player.actions,id),0),
  }));
  const [x,y]=PORTRAIT_FOCUS[h.id]??[240,160];
  return {old,id:h.id,name:h.name, rarity:h.rarity,role:HERO_TYPE_LABEL[heroTypeOf(h.id)!],
    oldWins,gained,lost,wins:base.wins,pairWins:synergy.wins,damage:base.damage,idle:base.idle,
    hp:base.hp,turns:base.turns,skills,mates:mates.map(m=>TANKS[m].name).join('・'),
    partners:[h.id,...mates].map(id=>{
      const rows=synergy.rows.map(({g})=>{
        const pos=g.players.findIndex(p=>p.id===id);
        return {turns:g.players[pos].turns,share:appearance(g,pos).share};
      });
      return {name:TANKS[id].name,idle:rows.filter(p=>!p.turns).length,
        share:rows.reduce((v,r)=>v+r.share,0)/rows.length};
    }),
    style:HERO_SKILLS[h.id]!.play,change:changes[h.id],x,y,...score};
}).sort((a,b)=>b.score-a.score || b.wins-a.wins || b.share-a.share);
assert.equal(heroes.reduce((s,h)=>s+h.wins,0),regular.length*3);
assert.equal(heroes.reduce((s,h)=>s+h.gained,0),heroes.reduce((s,h)=>s+h.lost,0));
const pct=(x:number)=>(x*100).toFixed(1);
const csv=(file:string, rows:(string|number)[][])=>writeFileSync(join(out,file),'\ufeff'+rows.map(
  row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\n')+'\n');
mkdirSync(out,{recursive:true});
csv('tier.csv',[
  ['順位','ティア','英雄','レア','タイプ','総合','通常 前48勝数','通常 後48勝数','通常 前%','通常 後%','得意16勝数','得意%','得意編成の仲間','全64戦の貢献比率%','通常点','得意点','貢献点','通常勝利時の残りHP%','通常勝利時の手番数','通常の平均与ダメージ','通常の手番なし','敗→勝','勝→敗',...(compareDir?['前順位','前ティア','前総合','前得意16勝数']:[])],
  ...heroes.map((h,i)=>[i+1,h.tier,h.name,h.rarity,h.role,h.score.toFixed(2),h.oldWins,h.wins,pct(h.oldWins/48),pct(h.wins/48),
    h.pairWins,pct(h.pairWins/16),h.mates,pct(h.share),h.base.toFixed(2),h.pair.toFixed(2),h.contribution.toFixed(2),pct(h.hp),h.turns.toFixed(1),h.damage,h.idle,h.gained,h.lost,...(h.old?[h.old.rank,h.old.tier,h.old.score,h.old.pairWins]:[])]),
]);
csv('battles.csv',[
  ['方式','シード','地形','左','右','勝者','手番数','勝者の残りHP%','左1貢献','左2貢献','左3貢献','右1貢献','右2貢献','右3貢献','左1の行動','左2の行動','左3の行動','右1の行動','右2の行動','右3の行動'],
  ...[...regular,...pairs].map(g=>[g.seed<698000?'通常':'得意',g.seed,g.stageId,group(g,0),group(g,3),won(g,0)?'左':'右',
    g.turns,pct(appearance(g,won(g,0)?0:3).hp),...g.players.map(p=>p.contribution.toFixed(2)),...g.players.map(p=>p.actions.join(' '))]),
]);
const bands=['SS','S','A','B','C','D'];
const ranking=bands.map(t=>t+'　'+heroes.filter(h=>h.tier===t).map(h=>h.name).join('、')).join('\n');
console.log(ranking);
for(const [i,h] of heroes.entries()) if(h.change) console.log(h.name,i+1,h.score.toFixed(2),h.oldWins,h.wins,h.pairWins);
const template=readFileSync('tools/balance/rotationTier.html','utf8');
writeFileSync(join(out,'index.html'),template
  .replace('{{gameCount}}',String(regular.length + pairs.length))
  .replace('/*HEROES*/[]',()=>JSON.stringify(heroes).replaceAll('<','\\u003c')));
