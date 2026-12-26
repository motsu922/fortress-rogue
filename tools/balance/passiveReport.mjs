import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [input, out] = process.argv.slice(2);
const heroes = JSON.parse(readFileSync(input + '.report','utf8'));
const rows = readFileSync(input,'utf8').trim().split('\n').map(line => JSON.parse(line));
const heroMap = new Map(heroes.map(h => [h.id,h]));
const names = ids => ids.map(id => heroMap.get(id).name).join('・');
const pct = (wins, n = 48) => (100 * wins / n).toFixed(1);
const sign = n => (n > 0 ? '+' : '') + n.toFixed(1);
const skills = {
  abyss_knight: '魂の鎖で周囲の敵を攻撃。ボス以外には刻印も付く。',
  seraph_knight: '天翼の聖域で範囲内の味方を守り、敵を焼く。',
  storm_dragoon: '雷雲で敵2体に落雷。雷槍でも雷が連鎖する。',
  star_princess: '流星群で着弾地点を中心に列状に爆撃。',
  flower_fairy: '開花は敵全体が対象。敵ごとの弱体数で威力が伸びる。',
  harmonia: '子守歌で範囲内の敵を眠らせる。ボスには無効。',
  marionetta: '千の糸の号令で味方の使い魔を一斉強化。操り糸は騎士の追撃を1体に集中できる。',
  life_mage: '再燃は範囲攻撃。残りHPが1割なら基礎威力の2.35倍。',
  firework_maker: '夜空の千輪で広く連続爆撃。爆発ごとに巻き込み数で威力が伸びる。',
  flag_captain: '軍旗の号令で範囲内の仲間を最大2人再行動させる。',
  zakar: '冥竜の群れで列を爆撃し、命中した敵が次に受ける一撃を強化。',
  olga: '師の教えで範囲内の仲間の攻撃と爆発範囲を強化し、待ち時間を短縮。',
  shino: '居合い斬りは軌道上の全員。紅月一閃は単体に基礎威力530。通常の居合いは255。',
  glen: '火竜に変身すると竜炎の咆哮で扇状に放射。',
  setsuna: '白狼に変身すると雪嵐の遠吠えで周囲の敵全員を3回攻撃。',
};
const active = heroes.filter(h => h.passive);
const raw = new Map(rows.map(r => [r.id+'/'+r.k+'/'+r.lv,r]));
assert.equal(raw.size, rows.length);
assert.equal(rows.length,(active.length+heroes.length)*48);
for (const h of heroes) {
  if (h.rarity === 'SSR') assert.ok(skills[h.id]);
  for (let k = 0; k < 48; k++) {
    const a = raw.get(h.id+'/'+k+'/1');
    const b = h.passive ? raw.get(h.id+'/'+k+'/5') : a;
    assert.equal(new Set([h.id,...a.pair]).size,3);
    assert.equal(new Set(a.rivals).size,3);
    for (const field of ['seed','stage','pair','rivals']) assert.deepEqual(a[field],b[field]);
    assert.equal(Number(a.win),h.low.outcomes[k]);
    assert.equal(Number(b.win),h.high.outcomes[k]);
    if(k>=32) {
      const c = raw.get(h.id+'/'+(k-32)+'/1');
      for(const field of ['seed','stage','rivals']) assert.deepEqual(a[field],c[field]);
    }
  }
  h.gain = h.high.outcomes.filter((w,i)=>w>h.low.outcomes[i]).length;
  h.loss = h.high.outcomes.filter((w,i)=>w<h.low.outcomes[i]).length;
  h.diff = h.gain - h.loss;
  assert.equal(h.diff,h.high.wins-h.low.wins);
}
const total = f => active.reduce((n,h)=>n+f(h),0);
const num = active.length*48;
const summary = 'パッシブあり'+active.length+'人合計　'+pct(total(h=>h.low.wins),num)+'% → '+pct(total(h=>h.high.wins),num)+'%（'+sign(total(h=>h.diff)*100/num)+'pt）';
const flips = '負けから勝ち '+total(h=>h.gain)+'戦 ／ 勝ちから負け '+total(h=>h.loss)+'戦 ／ 同じ勝敗 '+(num-total(h=>h.gain+h.loss))+'戦';
const bands = ['SS','S','A','B','C','D'];
const info = [
 'ビルド125の対戦ルールで両軍とも強いAI。全員Lv41・赤★6・装備なし。通常の技は上からLv4・4・5（2技なら4・5）。味方と敵のパッシブはLv1で固定。',
 '各条件で共通編成32戦、得意編成16戦。本人のパッシブだけを変更し、同じ相手・地形・シードで再戦。パッシブなしは48戦のみ。4地形。得意編成はゲーム内の編成例から選択。',
 'ティアは既存のチーム評価。共通編成50%、得意編成30%、本人の貢献20%。各編成は勝率60%、勝利時の残りHP20%、決着の速さ20%。SS 75点、S 64点、A 60点、B 53点、C 46点以上、それ未満はD。',
 '1勝で約2.1ポイント変動。得意編成は共通編成のうち16戦の味方を替えて再戦しており、全48戦が独立した抽選ではありません。小差は参考値です。',
 '対戦は頭への一撃必殺が無効。手動の精密操作、ストーリーのボス特効、相手もパッシブを強化した場合の評価は含みません。'
];
mkdirSync(out,{recursive:true});
const put = (file,s) => writeFileSync(join(out,file),s);
const csv = (file,list) => put(file,'\uFEFF'+list.map(row=>row.map(c=>'"'+String(c).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
csv('tier.csv', [['順位','名前','レア','パッシブ','Lv1ティア','最終ティア','Lv1得点','最終得点','Lv1勝数','最終勝数','Lv1勝率%','最終勝率%','勝率差pt','敗→勝','勝→敗','共通32戦の勝数','同条件の共通16戦の勝数','得意16戦の勝数','得意編成','貢献比率%','SSRの技'],
 ...heroes.map((h,i)=>[i+1,h.name,h.rarity,h.passive?'あり':'なし',h.passive?h.low.tier:'',h.high.tier,h.passive?h.low.score.toFixed(2):'',h.high.score.toFixed(2),h.passive?h.low.wins:'',h.high.wins,h.passive?pct(h.low.wins):'',pct(h.high.wins),h.passive?pct(h.diff):'',h.passive?h.gain:'',h.passive?h.loss:'',h.high.baseWins,h.high.matched,h.high.pairWins,names(h.mates),pct(h.high.share,1),skills[h.id]??''])]);
csv('battles.csv',[['英雄','パッシブLv','編成','条件番号','シード','地形','味方','敵','勝利','手番数','残HP割合','貢献割合','与ダメージ','チーム与ダメージ','チーム被ダメージ','チーム回復'],
 ...rows.sort((a,b)=>a.id.localeCompare(b.id)||a.k-b.k||a.lv-b.lv).map(r=>[heroMap.get(r.id).name,heroMap.get(r.id).passive?r.lv:'なし',r.k<32?'共通':'得意',r.k,r.seed,r.stage,names(r.pair),names(r.rivals),Number(r.win),r.turns,r.hp,r.share,r.mine,r.team,r.taken,r.healed])]);
const ranking = bands.map(b=>b+'　'+heroes.filter(h=>h.high.tier===b).map(h=>h.name).join('、')).join('\n');
console.log(summary+'\n'+flips+'\n'+ranking);

const cards = heroes.map((h,i)=>{
  const {low:l,high:r,passive:p} = h;
  const tier=p&&l.tier!==r.tier?l.tier+'→'+r.tier:r.tier;
  const diff=p?sign(h.diff*100/48):'—';
  const note=skills[h.id]?'<p class="skill">'+skills[h.id]+'</p>':'';
  const change=p?'<p>'+p.title+'　'+p.text+'</p><p>勝敗の変化　敗→勝 '+h.gain+'戦　勝→敗 '+h.loss+'戦</p>':'<p>強化対象のパッシブなし。1条件のみ測定。</p>';
  const bar=(v,cls)=>'<span class="bar '+cls+'" style="width:'+pct(v)+'%"></span>';
  return `<details data-tier="${r.tier}" data-rarity="${h.rarity}" data-index="${i}" data-wins="${r.wins}" data-diff="${p?h.diff:-99}" data-name="${h.name}">
  <summary><span class="name"><strong>${h.name}</strong><small>${h.rarity}　${tier}</small></span>
  <span>${p?pct(l.wins):'—'}</span><b>${pct(r.wins)}</b><span class="${h.diff>0?'up':h.diff<0?'down':''}">${diff}</span></summary>
  <section>
  <p>総合 ${p?l.score.toFixed(2)+' → ':''}${r.score.toFixed(2)}点　最終貢献率 ${pct(r.share,1)}%</p>
  ${p?'<div>Lv1　'+l.wins+'勝 ／ 48戦</div>'+bar(l.wins,'low'):''}
  <div>${p?'Lv5':'固定'}　${r.wins}勝 ／ 48戦</div>${bar(r.wins,'high')}
  ${change}
  <p>共通32戦　${p?l.baseWins+' → ':''}${r.baseWins}勝<br>得意16戦　${p?l.pairWins+' → ':''}${r.pairWins}勝</p>
  <p>最終の同条件16戦では共通編成で${r.matched}勝、${names(h.mates)}と組むと${r.pairWins}勝。</p>
  ${note}
  </section></details>`;
}).join('\n');
put('tier.html',`<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>ウィンクルクロニクル｜対戦ティア 125</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101321;color:#f9f7ff;font:15px/1.6 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{margin:auto;max-width:730px;padding:22px 13px 60px}h1{font-size:clamp(21px,5vw,30px);margin:0}header{color:#8bdfce;letter-spacing:.15em;font-size:12px}
p{margin:9px 0}small,footer,.help,.head{color:#bec3dc}small{display:block;font-size:12px}
aside{padding:12px;background:#203044;border-left:3px solid #7ce3cb;border-radius:4px;margin:14px 0;font-size:14px}
nav{display:flex;gap:7px;flex-wrap:wrap;padding:7px 0}select,input{min-width:0;background:#22263c;color:inherit;border:1px solid #555978;padding:9px 5px;font:inherit;border-radius:7px;font-size:14px}input{width:100%}
summary,.head{display:grid;grid-template-columns:1.65fr 1fr 1fr 1fr;text-align:right;align-items:center;list-style:none;padding:8px 9px;gap:3px}
summary{cursor:pointer}summary::-webkit-details-marker{display:none}.name,.head span:first-child{text-align:left}.name{font-size:clamp(13px,3.4vw,16px)}.head{font-size:12px;position:sticky;top:0;background:#101321;z-index:1}
details{background:#1b2035;border-radius:8px;margin-bottom:5px;border-left:3px solid #7882a0}
[data-tier=SS],[data-tier=S]{border-color:#ffc979}[data-tier=A]{border-color:#b19efa}[data-tier=B]{border-color:#72bbf9}
.up,b{color:#7fe4ce}.down{color:#ffaca3}section{border-top:1px solid #343957;padding:9px 13px;font-size:14px}.bar{display:block;height:5px;border-radius:4px;margin:3px 0 8px}.low{background:#a6afd5}.high{background:#7ce3cb}.skill{color:#ffe5a9}
footer,.help{font-size:13px}footer{margin-top:23px}h2{color:#f2efff;font-size:17px}
</style><main>
<header>ARCH CHRONICLE　／　BUILD 125</header>
<h1>対戦ティアとパッシブの効果</h1>
<aside>${summary}<br>${flips}</aside>
<p class="help">全${heroes.length}人・${rows.length.toLocaleString('ja-JP')}戦。名前を押すと得意編成と勝敗の内訳を表示。最終はLv5、パッシブなしは固定です。</p>
<nav>
<input id="q" placeholder="キャラ名で検索" aria-label="キャラ名">
<select id="rarity" aria-label="レアリティ"><option value="">全レア</option><option>SSR</option><option>SR</option><option>R</option></select>
<select id="rank" aria-label="最終ティア"><option value="">全ティア</option>${bands.map(t=>'<option>'+t+'</option>').join('')}</select>
<select id="sort" aria-label="並べ替え"><option value="index">総合順</option><option value="wins">勝率順</option><option value="diff">伸び順</option></select>
</nav>
<div class="head"><span>名前・評価</span><span>Lv1 %</span><span>最終 %</span><span>差 pt</span></div>
<div id="list">${cards}</div><p id="none" hidden>一致する英雄がいません。</p>
<footer><h2>測定条件と読み方</h2>${info.map(x=>'<p>'+x+'</p>').join('')}</footer></main>
<script>
const el=id=>document.getElementById(id),items=[...document.querySelectorAll('details')];
function update(){
 const key=el('sort').value;
 const order=items.slice().sort((a,b)=>key==='index'?a.dataset.index-b.dataset.index:b.dataset[key]-a.dataset[key]);
 for(const item of order){
  const d=item.dataset;
  item.hidden=!!((el('rarity').value&&el('rarity').value!==d.rarity)||(el('rank').value&&el('rank').value!==d.tier)||!d.name.includes(el('q').value.trim()));
  el('list').appendChild(item);
 }
 el('none').hidden=order.some(i=>!i.hidden);
}
document.querySelector('nav').addEventListener('input',update);
</script></html>`.replace(/[ \t]+$/gm, ''));
