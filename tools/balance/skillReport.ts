import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { strict as assert } from 'node:assert';
import { skillStats } from '../../src/ui/skillInfo';
import { HERO_LIST, weaponLabel, weaponDescription } from '../../src/data/tanks';
import { getStage } from '../../src/data/stages';
import { HERO_SKILLS } from '../../src/data/heroSkills';
import { HERO_TYPE_LABEL,heroTypeOf } from '../../src/data/heroTypes';
import { WEAPONS } from '../../src/data/weapons';
import { styledWeapons } from '../../src/data/basicStyles';
import { evolvedWeapons } from '../../src/data/evolutions';
import { DEFAULT_DELAYS } from '../../src/data/delays';
import { cooldownTurns } from '../../src/data/turns';
import { masterSkill } from '../../src/data/skillMastery';

type Player = {id:string; name:string; actions:string[]; turns:number; damage:number; contribution:number};
type Match = {index:number; seed:number; stageId:string; result:string; turns:number; players:Player[]};
const [beforeFile, afterFile, directory, snapshotFile] = process.argv.slice(2);
const snapshot: Record<string, {base:string; label:string}> = JSON.parse(readFileSync(snapshotFile,'utf8'));
assert.equal(Object.keys(snapshot).length,HERO_LIST.reduce((n,h)=>n+h.weapons.length,0));
const read = (path:string):Match[] => readFileSync(path,'utf8').trim().split('\n').map(line=>JSON.parse(line)).sort((a,b)=>a.index-b.index);
const old = read(beforeFile), next = read(afterFile);
const focusSsr = process.argv.includes('--ssr');
const notes: Record<string,string> = focusSsr
  ? JSON.parse(readFileSync(process.argv[process.argv.indexOf('--ssr')+1], 'utf8').replace(/^\uFEFF/,'')) : {};
const rounds = next.length / HERO_LIST.length;
assert.equal(old.length,next.length);
assert(rounds > 0 && Number.isInteger(rounds));
for (const [i,g] of next.entries()) {
  const ref = old[i];
  for(const row of [ref,g]){
    assert.equal(row.index,i);
    assert.equal(row.seed,696000+i);
    assert.equal(row.players.length,6);
    assert.equal(new Set(row.players.map(p=>p.id)).size,6);
    assert(['victory','defeat'].includes(row.result),row.result);
  }
  assert.equal(ref.stageId,g.stageId);
  assert.deepEqual(ref.players.map(p=>p.id),g.players.map(p=>p.id));
}
function measure(games:Match[],id:string){
  const rows = games.flatMap(g=>g.players.flatMap((p,i)=>p.id===id?[{p,i,stage:g.stageId,won:g.result===(i<3?'victory':'defeat')}]:[]));
  for(let slot=0;slot<6;slot++)assert.equal(rows.filter(r=>r.i===slot).length,rounds);
  const uses = (skill:string)=>rows.reduce((n,r)=>n+r.p.actions.filter(a=>a===skill).length,0);
  const wins = rows.filter(r=>r.won).length;
  const blanks = rows.filter(r=>r.p.turns>0&&!r.p.actions.length).length;
  const noTurn = rows.filter(r=>r.p.turns===0).length;
  const damage = Math.round(rows.reduce((v,r)=>v+r.p.damage,0)/rows.length);
  const rate = wins*100/rows.length;
  const stages = [...new Set(rows.map(r=>r.stage))].map(id=>{
    const gamesHere = rows.filter(r=>r.stage===id);
    return { name:getStage(id).name, games:gamesHere.length, wins:gamesHere.filter(r=>r.won).length };
  });
  return {wins, uses, blanks, noTurn, damage, rate, stages};
}
const heroes = HERO_LIST.map(h=>{
  const kit = HERO_SKILLS[h.id]!;
  const before = measure(old,h.id), after = measure(next,h.id);
  const skills = styledWeapons(h,evolvedWeapons(h,12),WEAPONS);
  const initial = styledWeapons(h,{},WEAPONS);
  const details = h.weapons.map((id,i)=>{
    const w = skills[id] ?? WEAPONS[id];
    const actual = i===h.weapons.length-1 ? masterSkill(h.id,w) : w;
    const cd = cooldownTurns(actual,DEFAULT_DELAYS);
    const first = actual.mastery?.effect==='opening' ? 0 : cd;
    const primary = initial[id] ?? WEAPONS[id];
    const base = skillStats(primary,{firepower:1,lv:1,turnCd:cooldownTurns(primary,DEFAULT_DELAYS),defense:h.defense}).join('　');
    const label = masterSkill(h.id,primary).mastery.label;
    const prior = snapshot[h.id+'/'+id];
    assert(prior, h.id+'/'+id);
    return {id, base, label, prior, description:weaponDescription(h,primary), name:weaponLabel(h,id,WEAPONS[id].name), first, cd, before:before.uses(id), after:after.uses(id)};
  });
  return {id:h.id, name:h.name, rarity:h.rarity, type:HERO_TYPE_LABEL[heroTypeOf(h.id)!], before, after, details,
    play:kit.play,counter:kit.counter, diff:after.rate-before.rate};
}).sort((x,y)=>y.after.rate-x.after.rate||y.before.rate-x.before.rate);
function overview(k:'before'|'after',games:Match[]){
  const rates=heroes.map(h=>h[k].rate);
  const mean=rates.reduce((s,x)=>s+x,0)/rates.length;
  return {
    sd:Math.sqrt(rates.reduce((s,x)=>s+(x-mean)**2,0)/rates.length).toFixed(1),
    range:(Math.max(...rates)-Math.min(...rates)).toFixed(1),
    turns:(games.reduce((n,g)=>n+g.turns,0)/games.length).toFixed(1),
    blanks:heroes.reduce((n,h)=>n+h[k].blanks,0),
    noTurn:heroes.reduce((n,h)=>n+h[k].noTurn,0),
    wins:games.filter(g=>g.result==='victory').length,draws:games.filter(g=>g.result==='draw').length,
  };
}
const from=overview('before',old), to=overview('after',next);
const n=rounds*6;
const ssr = heroes.filter(h=>h.rarity==='SSR');
const ssrIds = new Set<string>(ssr.map(h=>h.id));
const boosted = ssr.filter(h=>notes[h.id]);
if (focusSsr) {
  assert.equal(boosted.length,Object.keys(notes).length);
  for (const h of heroes) {
    const changed = h.details.some(d=>d.base!==d.prior.base || d.label!==d.prior.label);
    assert.equal(changed,!!notes[h.id],h.name);
  }
}
const byRarity = ['SSR','SR','R'].map(rarity=>{
  const group = heroes.filter(h=>h.rarity===rarity);
  const avg = (k:'before'|'after') => (group.reduce((sum,h)=>sum+h[k].wins,0)*100/(n*group.length)).toFixed(1);
  return {rarity, count:group.length, before:avg('before'), after:avg('after')};
});
function ssrSummary(games:Match[], k:'before'|'after') {
  let more=0, won=0;
  for (const g of games) {
    const total=(i:number)=>g.players.slice(i,i+3).filter(p=>ssrIds.has(p.id)).length;
    const diff=total(0)-total(3);
    if (diff===0) continue;
    more++;
    if ((diff>0)===(g.result==='victory')) won++;
  }
  return { more, won, noTurn:ssr.reduce((s,h)=>s+h[k].noTurn,0),
    boostedWins:boosted.reduce((s,h)=>s+h[k].wins,0) };
}
const a=ssrSummary(old,'before'), b=ssrSummary(next,'after');
const title=focusSsr?'SSR強化の戦績':heroes.length+'人のスキル再設計';
console.log({from,to});
if(focusSsr) console.log({byRarity,a,b,adjusted:boosted.length});
for(const h of heroes) console.log(h.name,h.before.wins,h.after.wins,h.details.map(d=>d.before+'→'+d.after).join(' '));
mkdirSync(directory,{recursive:true});
function csv(file:string, data:(string|number)[][]){
  const lines = data.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(','));
  writeFileSync(join(directory,file),'\ufeff'+lines.join('\n')+'\n');
}
csv('heroes.csv',[
  ['英雄','レア','タイプ','試合数','前の勝数','後の勝数','前の勝率%','後の勝率%','差pt','平均与ダメ前','平均与ダメ後','手番なし前','手番なし後','手番あり発動なし前','手番あり発動なし後','戦い方','対策'],
  ...heroes.map(h=>[h.name,h.rarity,h.type,n,h.before.wins,h.after.wins,h.before.rate.toFixed(1),h.after.rate.toFixed(1),h.diff.toFixed(1),
    h.before.damage,h.after.damage,h.before.noTurn,h.after.noTurn,h.before.blanks,h.after.blanks,h.play,h.counter])
]);
csv('skills.csv',[
  ['英雄','技','ID','使用回数 前','使用回数 後','初回待ち 後','再使用待ち 後','技の説明','進化前の基準値（Lv1 攻撃100）前','進化前の基準値（Lv1 攻撃100）後','進化前のLv5特典 前','進化前のLv5特典 後'],
  ...heroes.flatMap(h=>h.details.map(s=>[h.name,s.name,s.id,s.before,s.after,s.first,s.cd,s.description,s.prior.base,s.base,s.prior.label,s.label]))
]);
csv('games.csv',[
  ['版','シード','地形','勝敗（左側基準）','手番数','左1','左2','左3','右1','右2','右3','左1の行動','左2の行動','左3の行動','右1の行動','右2の行動','右3の行動'],
  ...old.flatMap((g,i)=>[g,next[i]].map((m,j)=>[j?'後':'前',m.seed,m.stageId,m.result,m.turns,...m.players.map(p=>p.name),...m.players.map(p=>p.actions.join(' '))]))
]);

const signed = (x:number) => (x>0?'+':'')+x.toFixed(1);
const changes = (before:string, after:string) => before===after
  ? '<span class="sub">'+(after||'追加の数値なし')+'</span>'
  : '<span class="sub">前　'+(before||'追加の数値なし')+'</span><br><span class="value">後　'+(after||'追加の数値なし')+'</span>';
const rows = heroes.map(h=>`<details data-rarity="${h.rarity}" data-type="${h.type}" data-name="${h.name}" data-diff="${h.diff}">
<summary><span><strong>${h.name}</strong><small>${h.rarity}　${h.type}${focusSsr&&boosted.includes(h)?"　強化":""}</small></span>
<span>${h.before.rate.toFixed(1)}<small>${h.before.wins}勝</small></span>
<b>${h.after.rate.toFixed(1)}<small>${h.after.wins}勝</small></b>
<span class="${h.diff>0?'up':h.diff<0?'down':''}">${signed(h.diff)}</span></summary>
<div class="tray">${notes[h.id]? `<p class="value">${notes[h.id].replaceAll('&','&amp;').replaceAll('<','&lt;')}</p>`:''}<p><b>戦い方</b>　${h.play}</p><p><b>対策</b>　${h.counter}</p>
<table><thead><tr><th>技の使用回数</th><th>前</th><th>後</th><th>初回／再使用</th></tr></thead>
<tbody>${h.details.map(d=>`<tr><td>${d.name}</td><td>${d.before}</td><td${d.after===0?' class="down"':''}>${d.after}</td><td>${d.first}／${d.cd}手番</td></tr>`).join('')}</tbody></table>
<p class="sub">地形別の勝数（前 → 後）<br>${h.after.stages.map((s,i)=>s.name+'　'+h.before.stages[i].wins+' → '+s.wins+' 勝／'+s.games+'戦').join('<br>')}</p>
<div class="sub">進化前の基準値（技Lv1・攻撃100）とLv5特典<br>表示が変わった項目は前後を併記</div>
${h.details.map(d=>`<p><b>${d.name}</b>　${d.description}<br>${changes(d.prior.base,d.base)}<br><span class="sub">Lv5　</span>${changes(d.prior.label,d.label)}</p>`).join('')}
<p class="sub">平均与ダメージ　${h.before.damage} → ${h.after.damage}<br>手番が来なかった試合　${h.before.noTurn} → ${h.after.noTurn}<br>手番が来ても技を使わなかった試合　${h.before.blanks} → ${h.after.blanks}</p></div></details>`).join('\n');
writeFileSync(join(directory,'index.html'),`<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ウィンクルクロニクル｜${title}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#111724;color:#e8edf9;font:15px/1.65 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:780px;margin:auto;padding:26px 14px 60px}h1{font-size:25px;letter-spacing:.04em;margin:4px 0}
.tag{color:#edc782;letter-spacing:.12em;font-size:12px}.sub,small,.labels{color:#acbed7;font-size:12px}small{display:block;font-weight:400}
section{display:flex;gap:6px;margin:15px 0}article{flex:1;background:#1d293f;padding:11px 7px;text-align:center;border-radius:9px}
article strong{font-size:clamp(14px,3.9vw,20px);color:#ffdc9a;white-space:nowrap}
nav{padding:10px 0 5px;position:sticky;top:0;background:#111724}form{display:flex;gap:6px}
input,select{min-width:0;background:#1c2639;color:inherit;border:1px solid #44516a;border-radius:7px;padding:8px 5px;font-size:16px}
input{flex:1;width:90px}select{max-width:34%;font-size:13px}
summary,.labels{display:grid;grid-template-columns:minmax(0,1fr) 16% 16% 18%;align-items:center;text-align:right}
summary{cursor:pointer;padding:10px 0;list-style:none;border-top:1px solid #324058}summary::-webkit-details-marker{display:none}
.labels{margin-top:9px}.labels span:first-child,summary span:first-child{text-align:left}summary b{color:#ffdc9a}
summary strong{font-size:clamp(13px,3.9vw,17px)}summary strong:before{content:"＋ ";color:#8397b9}details[open] summary strong:before{content:"− "}
.tray{padding:1px 12px 6px;background:#1d293f;border-radius:10px;margin-bottom:14px;font-size:14px}
.value{font-size:13px;color:#ffdc9a}.up,.tray b{color:#74dfc9}.down{color:#ffac92}table{width:100%;font-size:13px;border-collapse:collapse;text-align:right}
td,th{padding:5px 0;border-bottom:1px solid #33435b}td:first-child,th:first-child{text-align:left;max-width:120px}th{font-weight:400;color:#acbed7}
.method{color:#adcbef;border:0;background:none;padding:7px 0;font:inherit}.method:after{content:' ＋'}.method[aria-expanded=true]:after{content:' −'}
.tabs{display:flex;gap:7px;margin:0 0 10px}.tabs button{color:inherit;background:#1d293f;flex:1;border:1px solid #41516a;border-radius:8px;padding:7px 3px;font-size:14px;font-weight:600}.tabs button[aria-pressed=true]{color:#191f2b;background:#ffdc9a;border-color:transparent}
.rarity article:first-child{border:1px solid #cba460}.rarity strong{font-size:clamp(13px,3.7vw,19px)}.rarity small:first-child{color:#f0f3ff;font-weight:600}
</style><main>
<div class="tag">ARCH CHRONICLE　／　3対3</div><h1>${title}</h1>
<p>変更前後で各${next.length}戦。各英雄が左右の3枠に各${rounds}回、計${n}戦ずつ出場。名前をタップすると戦い方・対策・技の使用回数が開きます。</p>
${focusSsr?`<section class="rarity">${byRarity.map(r=>`<article><small>${r.rarity}　${r.count}人</small><strong>${r.before} → ${r.after}</strong><small>平均勝率 ％</small></article>`).join('')}</section>
<p>SSRのうち${boosted.length}人の技を強化。SSRの人数に差がある${a.more}戦で、多い側の勝数は${a.won} → ${b.won}勝。SSRが一度も動けなかった出場は${a.noTurn} → ${b.noTurn}件でした。</p>
<p class="sub">勝率はその英雄を含むチームの成績です。強化対象以外の勝率も味方や対戦相手によって変わります。</p>`:`<section><article><small>勝率のばらつき</small><strong>${from.sd} → ${to.sd}</strong><small>標準偏差・pt</small></article>
<article><small>最高と最低の差</small><strong>${from.range} → ${to.range}</strong><small>ポイント</small></article>
<article><small>平均決着</small><strong>${from.turns} → ${to.turns}</strong><small>手番</small></article></section>
<p>延べ${next.length*6}出場のうち、手番が一度も来なかったのは${from.noTurn} → ${to.noTurn}件。手番が来ても技を一度も使わなかったのは${from.blanks} → ${to.blanks}件でした。</p>`}
<button type="button" class="method" aria-expanded="false" aria-controls="rules" onclick="const r=document.getElementById('rules');r.hidden=!r.hidden;this.setAttribute('aria-expanded',String(!r.hidden))">測定条件と表の読み方</button>
<div id="rules" hidden><p class="sub">双方とも強いAI、★12、Lv41、装備なし。最後の技とパッシブはLv5、他の技はLv4。各試合で編成・配置・地形・シードを固定。1勝は約${(100/n).toFixed(1)}ポイント。少数の勝敗差は目安です。以前の固定ペア方式とは条件が異なります。</p>
<p class="sub">技の回数は全${n}戦の発動コマンド。命中数や追撃数は含みません。使用0回の技はAI戦で効果を評価できていません。初回と再使用は調整後の待ち手番です。変身や味方の配置などの発動条件は別途必要です。</p></div>
<nav>${focusSsr?`<div class="tabs" aria-label="レアリティ">${['SSR','SR','R','全員'].map(label=>`<button type="button" aria-pressed="${label==='SSR'}">${label}</button>`).join('')}</div>`:''}<form onsubmit="return false"><input type="search" placeholder="${focusSsr?'英雄名':'名前・レア'}" aria-label="英雄名" id="q">
<select id="role" aria-label="タイプ"><option value="">全タイプ</option><option>攻撃</option><option>守護</option><option>支援</option><option>特殊</option></select>
<select id="sort" aria-label="並べ替え"><option value="wins">勝率順</option><option value="gain">上昇順</option><option value="loss">低下順</option></select></form>
<div class="labels"><span>英雄</span><span>前 %</span><span>後 %</span><span>差 pt</span></div></nav>
<div id="list">${rows}</div><p hidden id="none">一致する英雄がいません。</p></main>
<script>
const el=id=>document.getElementById(id), all=Array.from(document.querySelectorAll('details'));
function update(){
 const q=el('q').value.trim().toUpperCase().normalize('NFKC'),role=el('role').value,sort=el('sort').value;
 const rarity=document.querySelector('.tabs [aria-pressed=true]')?.textContent;
 const ordered=all.slice();
 if(sort!=='wins')ordered.sort((a,b)=>(sort==='gain'?1:-1)*(Number(b.dataset.diff)-Number(a.dataset.diff)));
 for(const d of ordered){
   const showRank=!rarity||rarity==='全員'||d.dataset.rarity===rarity;
   const match=d.dataset.name.includes(q)||(!rarity&&d.dataset.rarity===q);
   d.hidden=!showRank||!match||!!role&&d.dataset.type!==role;
   el('list').appendChild(d);
 }
 el('none').hidden=all.some(d=>!d.hidden);
}
const tabs=document.querySelectorAll('.tabs button');
for(const tab of tabs)tab.addEventListener('click',()=>{
 for(const t of tabs)t.setAttribute('aria-pressed',String(t===tab));
 el('q').value='';update();
});
document.querySelector('form').addEventListener('input',update);
update();
</script></html>`);
