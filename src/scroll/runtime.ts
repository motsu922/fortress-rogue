import { bonusLine } from '../data/partyBonus';
import { MID_BOSS, MID_MOVE, type MidId } from '../data/midBosses';
import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { PORTRAIT_W } from '../data/portraits';
import { DUEL } from '../data/duel';
import { FIXED_DT } from '../data/balance';
import { GATES, PACE, PARTY, PERFECT_EVADE, PERKS, type ValleyHero, type ValleyStage } from '../data/scroll';
import { BOSS_MOVE } from '../data/bossMoves';
import { TANKS } from '../data/tanks';
import { haptic } from '../platform/haptics';
import type { Downed, SkillTarget } from '../core/scrollBattle';
import { ScrollBattle, clamp, type Point } from '../core/scrollBattle';
import { StoryBench, type StoryRoster } from './storyRoster';
import { loadMeadow, loadRelief, url, type MeadowSound } from './assets';
import { MeadowView } from './view';
import { ValleyView } from './valleyView';
import { DuelScene } from './duelScene';
import { TILT } from './valleyCamera';
import { CommandBar } from './commandBar';
import { LootShow, type LootOf } from './lootShow';
import { VICTORY, Victory } from './victory';
import { victoryTalk } from '../core/victoryTalk';
import { ARMORS } from '../data/foeArmor';
import { BREAKERS, ENERGY } from '../data/valleyEnergy';
import { OMEN } from '../data/foeOmen';
import { STYLES, type BattleStyle } from '../data/battleStyles';

const setText = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
const width = (el: Element, ratio: number) => { (el as HTMLElement).style.width = Math.round(ratio * 100) + '%'; };
const fmt = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

/** 前の戦闘で選んだ指示を引き継ぐ（英雄IDごとの作戦と、技をオートに任せるか） */
export interface OrderMemory { styles: Partial<Record<string, BattleStyle>>; skillAuto: boolean; save?: () => void }

interface MeadowOptions {
  roster?:StoryRoster;
  orders?: OrderMemory;
  root: Document | ShadowRoot;
  valley: boolean;
  sound: Pick<MeadowSound, 'enabled' | 'play' | 'sound'> & { /** 勝利の曲。無ければ短い効果音 */ fanfare?: () => void; /** 装備が落ちた音 */ loot?: (tier: number) => void };
  /** 倒した敵が落とす装備。渡すと光の柱を出す */
  loot?: LootOf;
  signal: AbortSignal;
  fps?: () => number;
  /** 画質「低」：立体の背景をはじめから粗く描く */
  light?: boolean;
  home?: () => void;
  backLabel?: string;
  stage?: ValleyStage;
  finish?: (battle: ScrollBattle) => void;
}

/** 顔を赤く点滅させる、残りHPの割合（DECISIONS 723） */
const LOW_HP = .3;
/** public/ui/valley の部品。切り出しは tools/sprites/cut_valley_ui.py */
const UI_ART = ['gauge','card','portrait','tile','round','cost','red','purple','hp','plate'];
/** 単体版とホームの試遊で、同じ戦場・操作・ダメージ表示を使う。 */
export async function mountMeadow({ root, valley, sound, signal, home, fps, light, stage, backLabel, finish, loot, roster, orders = { styles: {}, skillAuto: false } }: MeadowOptions) {
  const byId = (id: string) => root.getElementById(id)!;
  const button = (id: string) => byId(id) as HTMLButtonElement;
  const field = byId('field') as HTMLCanvasElement;
  const panel = byId('panel');
  const context = field.getContext('2d', { alpha: false })!;
  const resume=roster?.journey?.resume;
  const party:ValleyHero[] = resume ? resume.battle.heroes.map(h=>h.def) : [...(stage?.party ?? PARTY)];
  if(roster && stage) {
    byId('loading').textContent=stage.name+'　読み込み中…';
    if(roster.session.cleared) {
      const receipt=document.createElement('p');
      receipt.textContent=roster.session.cleared;
      byId('loading').append(receipt);
    }
  }
  const art = await loadMeadow(resume && stage ? {...stage,party} : stage,valley);
  if (signal.aborted) return;
  await document.fonts.load('40px "Mochiy Pop One"', '0123456789+').catch(() => undefined);
  const icons: { ids: string[]; size: number; cols: number } = await (await fetch(url('sprites/icons/skill_icons.json'), { signal })).json();
  if (signal.aborted) return;
  byId('world').classList.toggle('valley', valley);
  if (valley) {
    // 画面部品の絵（DECISIONS 722）。影の中の style からは相対パスが解けないので、ここで渡す。
    for (const el of [byId('world'), root.getElementById('trial-back')]) for (const id of UI_ART) el?.style.setProperty('--' + id, 'url("' + new URL(url('ui/valley/' + id + '.png'), document.baseURI).href + '")');
    await document.fonts.load('20px "DotGothic16"', 'あ').catch(() => undefined);
  }
  if(signal.aborted) return;
  let battle = resume?.battle ?? new ScrollBattle(valley,stage);
  const view = valley ? new ValleyView(context, art, stage?.land, stage) : new MeadowView(context, art);
  if (loot && view instanceof ValleyView) view.loot = new LootShow(loot, (tier, legend) => {
    sound.loot?.(tier);
    if (tier) view.shake(3 + tier * 2);
    haptic(tier > 1 || legend ? 'heavy' : 'light');
  });
  let bar: CommandBar | undefined;
  /** 対戦：両チームをまとめて描く。指示の札・作戦・回避・狙いは出さない（オート専用。DECISIONS 751） */
  const duel = !!stage?.rivals;
  let scene = duel ? new DuelScene(battle) : undefined;
  byId('world').classList.toggle('duel', duel);
  let paused = false, started = false, previous = 0, rest = 0, icon = -1, screen = '';
  let message = '', until = 0;
  let aim: Point | undefined;
  let aimTouch: number | undefined;
  // 連鎖のスロー、当たった瞬間の止まり、決着の演出（実時間の秒）。
  let stopFor = 0, counterFor = 0, finale = 0, victory: Victory | undefined, skip = false;
  root.addEventListener('pointerdown', () => { if (victory && finale > VICTORY.skip) skip = true; }, { signal, capture: true });
  const downs: string[] = [];
  let guardTold = false;
  const left = new Set<number>(), right = new Set<number>(), hits = new Set<number>();
  if (stage) {
    byId('world').classList.add('story');
    byId('start').querySelector('div')!.textContent = '★ 勝利　★ 全員生存　★ ' + stage.goal + '秒以内';
    byId('loot').hidden = true;
  }
  /** 顔をはじいた直後の click を、作戦の一覧と取り違えない */
  let swiped = false, vertical=false;
  let requestId=0, prepared:{index:number; hero:ValleyHero}|undefined;
  const world=byId('world');
  world.classList.toggle('journey',!!roster?.journey);
  world.classList.toggle('standalone',!roster);
  let receipt:HTMLElement|undefined;
  if(roster?.session.cleared) {
    receipt=document.createElement('div');
    receipt.id='stage-clear';
    receipt.setAttribute('role','status');
    receipt.textContent=roster.session.cleared;
    byId('hud').append(receipt);
  }
  const developments=new Set<number>();
  const bench=roster && stage?.roster && !duel ? new StoryBench({
    world, roster, art, active:()=>party, drawIcon, lowHp:LOW_HP,
    // 二本目の指でメニューを開いても、先に触れた技や回避を指を離した時に発動させない。
    cancelGesture:()=>{ touch=undefined; bar?.cancel(); },
    leave:destination=>{
      if(!roster.journey || !home || !playing() || signal.aborted) return;
      roster.journey.suspend(battle,started,destination);
      home();
    },
    develop:index=>{
      developments.add(index);
      applyDevelopment();
      bench?.finish('');
    },
    request:(index,id)=>{
      const next=roster.build(id,index);
      if(!playing() || !next || !battle.heroes[index]?.hp) {
        bench?.finish('出撃中の仲間を選んでください');
        return;
      }
      const key=++requestId;
      void loadRelief(art,stage,next).then(()=>{
        if(key===requestId && !signal.aborted) prepared={index,hero:next};
      }).catch(()=>{ if(key===requestId) bench?.finish('読み込めませんでした。もう一度お試しください'); });
    }
  }) : undefined;
  if(bench && roster) {
    world.dataset.stage=roster.stageId;
    if(roster.journey) {
      const read=document.createElement('button');
      read.id='read-story';
      read.textContent='物語を読む';
      byId('hud').append(read);
      read.onclick=()=>{
        if(!roster.journey || !home || signal.aborted || started) return;
        roster.journey.suspend(battle,false,roster.journey.read);
        home();
      };
    }
    byId('stage').dataset.number=roster.stageId;
    if(stage) byId('stage').dataset.title=stage.name;
  }
  function cancelRelay() {
    ++requestId; prepared=undefined;
    bench?.cancel();
  }
  // すでに溜めに入った技だけは、指示した時の性能で撃ち終える。
  function applyDevelopment() {
    if(!developments.size || !roster || !playing() || bar?.holding) return;
    let changed=false;
    for(const i of developments) {
      const h=battle.heroes[i];
      if(h.charge) continue;
      const def=roster.build(h.def.id,i);
      if(!def) continue;
      battle.input({kind:'develop',index:i,hero:def});
      developments.delete(i);
      party[i]=h.def;
      const m=roster.members.find(t=>t.id===h.def.id);
      if(m) m.level=h.def.level??1;
      members[i]=card(h.def,i);
      changed=true;
    }
    if(changed) {
      touch=undefined; bar?.cancel(); setupBar();
      sound.sound('select'); haptic('light');
    }
  }
  function enterRelay() {
    if(!prepared || !bench) return;
    const {index,hero}=prepared;
    const outgoing=battle.heroes[index];
    if(!outgoing.hp) { prepared=undefined; bench.finish('倒れた仲間は交代できません'); return; }
    // 既に支払い済みの技は最後まで出す。
    if(outgoing.charge || !playing() || bar?.holding) return;
    prepared=undefined;
    battle.input({kind:'relay', index, hero, style:orders.styles[hero.id]??'balance'});
    if(battle.heroes[index]===outgoing) { bench.finish('今は交代できません'); return; }
    touch=undefined; bar?.cancel();
    party[index]=hero;
    members[index]=card(hero,index);
    setupBar();
    bench.finish(outgoing.def.name+' → '+hero.name+'　'+(battle.bonus?.name??''));
    sound.sound('select'); haptic('medium');
  }
  const card = (p: ValleyHero, i: number, rival = false) => {
    const el = document.createElement('button');
    el.className = 'member';
    el.dataset.hero = p.id;
    el.setAttribute('aria-label', p.name + (valley ? duel ? '' : 'の作戦を選ぶ' : 'を操作'));
    el.innerHTML = '<span class="crop"></span><span class="hp"><i></i></span><b>' + p.name + '</b>';
    if (p.level) { const level=document.createElement('small'); level.textContent='Lv.'+p.level; el.append(level); }
    const portrait = art.images['face' + p.id].cloneNode() as HTMLImageElement;
    const [x,y] = PORTRAIT_FOCUS[p.id] ?? [240,160];
    // 見下ろし版は技の後ろまで大きく描く（顔の中心は CSS の .crop の大きさに合わせる）
    const zoom = valley ? .62 : .36, cx = valley ? 95 : 52, cy = valley ? 70 : 39;
    portrait.style.width = PORTRAIT_W * zoom + 'px';
    portrait.style.left = cx - x * zoom + 'px';
    portrait.style.top = cy - y * zoom + 'px';
    portrait.alt = '';
    el.querySelector('.crop')!.append(portrait);
    byId(rival ? 'rivals' : 'party').append(el);
    if (!duel) el.onclick = () => {
      if (swiped) { swiped = false; return; }
      if(vertical && !started && roster?.journey) { bench?.slot(i); return; }
      if(vertical && bench?.picking) { bench.slot(i); return; }
      if (bar) { start(); bar.open(i); } else select(i);
    };
    return el;
  };
  const members = party.map((p, i) => card(p, i));
  const rivals = (stage?.rivals ?? []).map((p, i) => card(p, i, true));
  const record=!roster && valley && !duel ? document.createElement('section') : null;
  const totals=record?party.map(p=>{
    const line=document.createElement('div');
    line.textContent=p.name;
    const dealt=document.createElement('b'), taken=document.createElement('span');
    line.append(dealt,taken); record.append(line);
    return {dealt,taken};
  }):[];
  if(record){
    record.id='battle-totals';
    const head=document.createElement('div');
    head.innerHTML='<strong>戦績</strong><b>与ダメージ</b><span>被ダメージ</span>';
    record.prepend(head);
    byId('hud').append(record);
  }
  (byId('attack').firstElementChild as HTMLImageElement).src = art.images.sword.src;
  // 小画面で闘技場を開閉した時も、上の戦場を縦につぶさず足元とタップ位置を揃える。
  function fitField() {
    const h = vertical ? field.getBoundingClientRect().height : window.innerHeight;
    const height = clamp(Math.round(h * 1280 / window.innerWidth), 570, 870);
    if (field.height !== height) field.height = height;
  }
  {
    const observer = new ResizeObserver(() => { if (vertical && !signal.aborted) fitField(); });
    observer.observe(field);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  }
  function size() {
    bar?.cancel();
    cancelRelay();
    vertical=window.innerHeight>=window.innerWidth;
    world.classList.toggle('vertical',vertical);
    bench?.show(vertical);
    const factor = window.innerWidth / 1280;
    fitField();
    for (const layer of [byId('hud'), byId('overlay')]) {
      layer.style.height = field.height + 'px';
      layer.style.transform = 'scale(' + factor + ',' + window.innerHeight / field.height + ')';
    }
    const style = byId('world').style;
    for (const side of ['left', 'right', 'bottom']) style.setProperty('--' + side,
      'max(' + (side === 'bottom' ? 21 : 30) + 'px, calc(env(safe-area-inset-' + side + ',0px) / ' + factor + '))');
  }
  function announce(text: string, duration = 2) {
    message = text; until = battle.time + duration;
  }
  const FOE_NAMES: Partial<Record<string,string>> = { slime:'スライム', wolf:'狼', goblin_archer:'ゴブリンの射手', goblin_bomber:'ゴブリンの爆弾兵',
    orc_warrior:'オーク', mob_kinoko:'キノコ坊', mob_dango:'ダンゴムシ騎士', harpy:'ハーピー', goblin_shield:'盾ゴブリン',
    mob_crab:'苔ガニ', mob_frog:'毒ガエル', mob_ram:'角ヒツジ', mob_mole:'岩モグラ', mob_cactus:'サボテン鬼', mob_vulture:'ハゲタカ', mob_mummy:'小ミイラ',
    mob_scarab:'遺跡スカラベ', mob_hermit:'兜ヤドカリ', mob_cannon:'からくり砲', mob_penguin:'槍ペンギン', mob_frost:'氷雪ゴーレム', mob_tanuki:'化け狸',
    mob_lantern:'提灯おばけ', mob_salamander:'火トカゲ', mob_magma:'マグマスライム', mob_harpy:'ハーピー', mob_cloud:'雷雲' };
  function foeName(sprite: string, boss: boolean) {
    if (boss && stage?.bossName) return stage.bossName;
    return MID_BOSS[sprite as MidId]?.name ?? FOE_NAMES[sprite] ?? (TANKS as Record<string,{ name:string } | undefined>)[sprite]?.name ?? '敵';
  }
  /** やられた理由と、次にどうすればよいか（DECISIONS 717）。 */
  function downText(by: Downed) {
    const who = foeName(by.sprite, by.boss);
    switch (by.how) {
      case 'melee': return [who + 'の攻撃', '「守る」の仲間に引きつけてもらおう'];
      case 'rush': return [who + 'の突進', '「遠くから」なら横へよけられる'];
      case 'lob': return [who + 'の投げ弾', '「遠くから」なら着弾前によけられる'];
      case 'mark': return [who + 'の狙い撃ち', OMEN.mark.hint];
      case 'roar': return [who + 'の咆哮', OMEN.roar.hint];
      case 'mid': return [who + 'の' + MID_MOVE[by.move!].name, MID_MOVE[by.move!].hint];
      case 'shot': return [who + 'の飛び道具', '早めに回復か守りの技を指示しよう'];
      case 'sig': return [who + 'の' + (stage?.warning ?? '大技'), BOSS_MOVE.sig.hint];
      default: return [who + 'の' + BOSS_MOVE[by.how].name, BOSS_MOVE[by.how].hint];
    }
  }
  function banner(title: string, sub: string, kind: '' | 'lost' | 'rage', seconds: number) {
    const el = byId('banner');
    el.hidden = false; el.className = kind;
    setText(el.querySelector('b')!, title); setText(el.querySelector('small')!, sub);
    bannerUntil = performance.now() + seconds * 1000;
  }
  let bannerUntil = 0;
  function cutin(i: number, count: number, link: string) {
    const el = byId('cutin');
    const img = el.querySelector('img')!;
    const face = art.images['face' + party[i].id];
    if (face) img.src = face.src;
    setText(el.querySelector('b')!, party[i].name);
    setText(el.querySelector('small')!, count + 'コンボ　' + link);
    el.hidden = true; void (el as HTMLElement).offsetWidth; el.hidden = false;
    cutinUntil = performance.now() + 900;
  }
  let cutinUntil = 0;
  /** 当たった重さ：画面の小さな揺れと、ごく短い止まり（ヒットストップ）と振動。 */
  function hit(shake: number, stop: number, feel: 'light' | 'medium' | 'heavy') {
    if (view instanceof ValleyView) view.shake(shake);
    stopFor = Math.max(stopFor, stop);
    haptic(feel);
  }
  function clearControls() {
    bar?.cancel();
    left.clear(); right.clear(); hits.clear();
    aimTouch = undefined; aim = undefined;
    battle.axis = 0; battle.attacking = false;
    root.querySelectorAll('.press').forEach(el => el.classList.remove('press'));
  }
  function start() {
    if (started) return;
    started = true;
    world.classList.add('started');
    if (home) byId('trial-back').hidden = true;
    sound.play(true);
    if (resume?.started && battle === resume.battle) return;
    if (duel) announce(DUEL.limit + '秒で決着しなければ、残りHPの多い方の勝ち', 3.4);
    else if (battle.bonus) announce(bonusLine(battle.bonus), 3.4);
    else announce(valley ? '敵や仲間をタップしてから、使いたい技を選ぼう！' : '顔をタップして操作を切り替えよう', 3.4);
  }
  /** 覚えておいた作戦を戦闘の始まりに伝える（入力として記録し、再計算でも同じになる） */
  function applyOrders() {
    if (!valley) return;
    battle.input({ kind:'energy' });
    if (duel) return;
    battle.input({ kind:'skillAuto', on:orders.skillAuto });
    for (const h of battle.heroes) battle.input({ kind:'style', index:h.index, style:orders.styles[h.def.id] ?? 'balance' });
  }
  const perkInfo = (i: number) => valley && i === 1 ? '技のエネルギーがたまる速さ ＋' + Math.round((ENERGY.star - 1) * 100) + '%' : PERKS[i].info;
  /** 防御のある敵に初めて会ったとき、倒し方を1回だけ伝える。貫く技が無ければそれも伝える（DECISIONS 721） */
  const armorTold = new Set<string>();
  function armorTips(g: ScrollBattle) {
    if (duel || !started || g.state !== 'play' || paused) return;
    const near = g.enemies.filter(e => e.awake && e.hp > 0);
    for (const e of near) {
      const a = e.stats.armor;
      if (!a || armorTold.has(a.kind)) continue;
      armorTold.add(a.kind);
      announce(ARMORS[a.kind].name + '：' + ARMORS[a.kind].tip, 3);
      return;
    }
    if (armorTold.has('stuck') || !near.length || !near.every(e => e.stats.armor?.kind === 'plate')) return;
    const limit = Math.min(...near.map(e => e.stats.armor!.value));
    if (g.heroes.some(h => h.hp && (BREAKERS.includes(h.def.id) || h.def.kit?.moves.some((_, i) => i && g.powers.blow(h, i) > limit)))) return;
    armorTold.add('stuck');
    announce('重装を貫ける技がない！　「攻める」で威力を上げるか、編成を見直そう', 5);
  }
  function toggleSkills() {
    if (duel || !playing()) return;
    start();
    orders.skillAuto = !battle.skillAuto;
    battle.input({ kind:'skillAuto', on:orders.skillAuto });
    orders.save?.();
    sound.sound('select');
    announce(orders.skillAuto ? '技もおまかせ。指示した技は先に使う' : '技は指示した時だけ使う', 2.2);
  }
  const playing = () => !paused && !battle.choosing && battle.state === 'play';
  function select(i: number) {
    if (paused || battle.choosing || battle.state !== 'play' || (i >= 0 && !battle.heroes[i]?.hp)) return;
    start(); clearControls(); battle.input({kind:'select',index:i}); sound.sound('select');
    announce(i < 0 ? '全員オート' : party[i].name + 'を操作　攻撃は長押し・大技はドラッグで照準', 2.7);
  }
  function restart() {
    clearControls();
    developments.clear();
    const restartStage=roster && stage ? {...stage,party:stage.party.map((h,i)=>roster.build(h.id,i)??h)} : stage;
    battle = new ScrollBattle(valley,restartStage); scene = duel ? new DuelScene(battle) : undefined; armorTold.clear(); applyOrders(); nextLinkSound=nextStop=0; view.reset();
    if(bench) {
      cancelRelay();
      battle.heroes.forEach((h,i)=>{ party[i]=h.def; members[i]=card(h.def,i); });
      setupBar();
    }
    counterFor = stopFor = finale = 0; victory?.remove(); victory = undefined; skip = false; downs.length = 0; guardTold = false;
    byId('banner').hidden = byId('cutin').hidden = true;
    started = false; paused = false; rest = 0; icon = -1; start(); overlay();
  }
  function pause() {
    if (battle.state !== 'play') return;
    if (!started) start();
    cancelRelay();
    paused = !paused;
    clearControls(); sound.play(!paused); overlay();
  }
  function overlay() {
    const g = battle;
    const next = paused ? 'paused' : g.choosing ? 'perk' : g.state;
    if (next === screen) return;
    clearControls();
    screen = next;
    byId('overlay').hidden = next === 'play';
    if (next === 'play') return;
    bench?.close();
    const buttons: [string, () => void][] = [];
    if (next === 'paused') {
      panel.innerHTML = '<h1>ひとやすみ</h1>' + (duel ? '<p>闘技場はおまかせで進みます。編成・装備・技の育て方で勝負しよう</p><p>途中でやめると負けになります</p>' : valley
        ? '<p>敵をタップで全員が集中攻撃。仲間をタップで回復・支援の相手を選ぶ。枠と同じ色の印が付いた技を選ぼう</p>' +
          '<p>同じ相手か地面をタップすると解除。下の顔をタップすると作戦変更</p>' +
          '<p>技は3人共有のエネルギーを使う。強い技ほど高い。足りない時に押すと予約、もう一度で取消</p>' +
          '<p>仲間をスワイプで緊急回避。大技が当たる直前ならジャスト回避！ エネルギー＋'+PERFECT_EVADE.energy+'。別の仲間の技でコンボを狙おう</p>' +
          '<p>技は長押しで説明、戦場へ引っ張ると場所を狙える。2秒以内に別の仲間の技を続けるとコンボ</p>'
        : '<p>左上の仲間をタップで交代。「手動」を押すと全員オート</p><p>攻撃は長押し。技は狙って離すか、タップで発動</p><p>下矢印で足場から降りる。回避中は無敵</p>') +
        (home || duel ? '' : valley ? '<p>1〜6 技の指示　Esc 一時停止</p>'
          : '<p>1〜3 交代　0 オート　← → 移動　↑ ジャンプ</p><p>Z 攻撃　X 大技　C 回避　Esc 一時停止</p>');
      if(bench) {
        const guide=document.createElement('p');
        guide.textContent='連戦中は会話を飛ばして章の最後まで進みます。会話はマップで読めます。交代は決着時、強化・装備は操作時に保存します。装備は枠ごとに引き継ぎます。';
        panel.append(guide);
      }
      if (valley) for (const h of g.heroes) if (h.def.kit?.passive) {
        const line = document.createElement('p');
        line.className = 'kit';
        line.textContent = h.def.name + '　' + h.def.kit.passive + (h.def.kit.unit.landShock ? '　回避の終わりに周囲へ衝撃波' : '');
        panel.append(line);
      }
      if(roster?.arena.state==='fighting') {
        const line=document.createElement('p');
        line.textContent='冒険を離れても、闘技場の試合は最後まで自動で進みます。';
        panel.append(line);
      }
      // 対戦はやり直せない
      if (!duel) buttons.push(['最初から', restart]);
      // 一時停止から開いた場合も、冒険の操作中は戦闘を続ける。
      if (bench && roster?.journey && !vertical) {
        const help=document.createElement('div');
        help.className='pause-help';
        const tips=document.createElement('details');
        const summary=document.createElement('summary');
        summary.textContent='操作と連戦のヒント';
        tips.append(summary,...panel.querySelectorAll('p:not(.kit)'));
        help.append(...panel.querySelectorAll('.kit'),tips);
        panel.append(help);
        buttons.push(['冒険を開く', () => {
          pause();
          bench.open();
        }]);
      }
      buttons.push(['続ける', pause]);
    } else if (next === 'perk') {
      panel.innerHTML = '<h1>断崖の族長を撃破！</h1><p>仲間が復帰し、HPを45%回復</p><p>後半に使う紋章を選ぼう</p><p id="count"></p>';
      PERKS.forEach((p, i) => buttons.push([p.name + '<small>' + perkInfo(i) + '</small>', () => { g.choose(i); overlay(); }]));
    } else {
      // 勝利の曲は、結果の画面まで続ける
      if (g.state !== 'won' || !sound.fanfare) sound.play(false);
      if (finish) { finish(g); return; }
      if (g.state !== 'won') sound.sound('defeat');
      const title = g.state === 'won' ? '風車の丘　踏破！' : '冒険終了';
      panel.innerHTML = '<h1>' + title + '</h1><p>' + fmt(g.time) + '　撃破 ' + g.kills + '体　最大 ' + g.best + ' HIT　' + g.coins + ' G</p>';
      for (const h of g.heroes) {
        const row = document.createElement('div'); row.className = 'result';
        row.append(art.images['face' + party[h.index].id].cloneNode());
        for (const text of [party[h.index].name, '与ダメ ' + h.damage.toLocaleString(), '被ダメ ' + h.hurt]) {
          const cell = document.createElement('span'); cell.textContent = text; row.append(cell);
        }
        panel.append(row);
      }
      buttons.push(['もう一度', restart]);
    }
    if (duel && finish) buttons.unshift(['あきらめる', () => { g.forfeit(); finish(g); }]);
    else if (home && next !== 'perk') buttons.unshift([backLabel ?? 'ホームへ', home]);
    const footer = document.createElement('footer');
    for (const [i, [text, callback]] of buttons.entries()) {
      const el = document.createElement('button');
      el.innerHTML = text; el.onclick = callback;
      if (i === (next === 'perk' ? 0 : buttons.length - 1)) el.className = 'gold';
      footer.append(el);
    }
    panel.append(footer);
  }

  function drawIcon(canvas: HTMLCanvasElement, id: string) {
    const c=canvas.getContext('2d')!;
    c.clearRect(0,0,96,96);
    const single=art.images['icon:'+id];
    if(single) { c.drawImage(single,0,0,96,96); return; }
    const k=icons.ids.indexOf(id);
    if(k>=0) c.drawImage(art.images.skills,k%icons.cols*icons.size,Math.floor(k/icons.cols)*icons.size,icons.size,icons.size,0,0,96,96);
  }
  function updateIcon() {
    const i=battle.selected;
    if(icon===i) return;
    icon=i;
    const c = byId('skill').querySelector('canvas')!.getContext('2d')!;
    c.clearRect(0, 0, 96, 96);
    const special = art.images['art'+party[i].id] ?? (party[i].id === 'shino' ? art.images.iai : undefined);
    if (special) c.drawImage(special, 0, 0, 96, 96);
    else {
      const own = icons.ids.indexOf(party[i].icon ?? '');
      const k = own >= 0 ? own : icons.ids.indexOf(party[i].basic === 'arrow' ? 'wind_arrow' : 'meteor');
      c.drawImage(art.images.skills, k % icons.cols * icons.size, Math.floor(k / icons.cols) * icons.size, icons.size, icons.size, 0, 0, 96, 96);
    }
    setText(byId('skill').querySelector('small')!, party[i].skill);
  }
  function hud() {
    const g = battle;
    byId('start').hidden = started;
    byId('meter').hidden = !started;
    byId('pad').hidden = byId('actions').hidden = !g.manual;
    byId('command').hidden = !bar || (!started && !vertical);
    bench?.update(playing(),i=>battle.heroes[i].hp/battle.heroes[i].maxHp);
    if(receipt && g.time>=4) { receipt.remove(); receipt=undefined; }
    if (bannerUntil && performance.now() > bannerUntil && g.state === 'play') { byId('banner').hidden = true; bannerUntil = 0; }
    if (cutinUntil && performance.now() > cutinUntil) { byId('cutin').hidden = true; cutinUntil = 0; }
    if (valley) armorTips(g);
    const own = valley ? !g.skillAuto : g.manual;
    byId('mode').classList.toggle('manual', own);
    setText(byId('mode'), valley ? own ? '技 指示' : '技 おまかせ' : own ? '手動' : 'AUTO');
    byId('mode').setAttribute('aria-label', valley ? own ? '技をおまかせにする' : '技を自分で指示する' : own ? '全員をオートにする' : '手動操作にする');
    bar?.update(g.focus);
    [...members, ...rivals].forEach((el, i) => {
      const h = i < members.length ? g.heroes[i] : g.rival!.heroes[i - members.length];
      if(vertical && totals[i]) {
        setText(totals[i].dealt,String(h.damage));
        setText(totals[i].taken,String(h.hurt));
      }
      el.disabled = !h.hp;
      el.classList.toggle('selected', g.manual && i === g.selected);
      el.classList.toggle('ready', !valley && !h.skill);
      el.classList.toggle('low', valley && h.hp > 0 && h.hp <= h.maxHp * LOW_HP);
      width(el.querySelector('i')!, h.hp / h.maxHp);
    });
    byId('stage').classList.toggle('danger', !!g.boss);
    // ストーリーの戦闘は、残りの敵の数だけ。ボスのHPは頭上に出す（DECISIONS 735）
    setText(byId('place'), duel ? stage!.name + '　残り ' + Math.max(0, Math.ceil(DUEL.limit - g.time)) + '秒' + (g.rage > 1 ? '　激戦！' : '') : valley ? '残り ' + (g.enemies.length - g.kills) + '/' + g.enemies.length + '体' : g.boss ? g.bossName + '　' + Math.ceil(g.boss.hp * 100 / g.boss.maxHp) + '%' : stage?.name ?? '風車の丘');
    const ratio = g.travel / (stage?.end ?? GATES[1].x);
    width(byId('route').querySelector('i')!, g.boss ? g.boss.hp / g.boss.maxHp : ratio);
    byId('route').querySelector('span')!.style.left = roundPercent(ratio);
    setText(byId('loot').querySelector('span')!, String(g.coins));
    setText(byId('meter').querySelector('span')!, stage ? fmt(g.time)+' / '+fmt(stage.goal) : 'Lv. ' + g.level + '　' + fmt(g.time));
    width(byId('meter').querySelector('i')!, stage ? g.kills/g.enemies.length : g.xp / g.goal);
    setText(byId('meter').querySelector('b')!, '撃破 ' + g.kills + ' / ' + g.enemies.length);
    const msg = byId('message');
    msg.hidden = bar?.picking !== undefined || bar?.holding || (!g.warning && g.time >= until);
    const omen = g.omens.now;
    if (omen && omen.kind !== 'boss' && bar?.picking === undefined && !bar?.holding) msg.hidden = false;
    const mid = !g.warning && !omen ? g.mids.now : undefined;
    if (mid && bar?.picking === undefined && !bar?.holding) msg.hidden = false;
    msg.classList.toggle('warning', !!g.warning || !!omen || !!mid);
    if (!msg.hidden) setText(msg, mid ? MID_MOVE[mid.move].name + '　' + MID_MOVE[mid.move].hint : omen && omen.kind !== 'boss' ? omen.at ? '今だ！　' + omen.target!.def.name + 'をスワイプ'
      : (omen.target ? omen.target.def.name + 'へ' : '全員へ') + OMEN[omen.kind].name + '　' + OMEN[omen.kind].call : g.warning ? (stage ? (g.move === 'sig' ? stage.warning + '　' + (g.tactics ? OMEN.boss.hint : BOSS_MOVE.sig.hint)
      : BOSS_MOVE[g.move].name + '　' + BOSS_MOVE[g.move].hint) : valley ? (g.gate ? '赤い円の外へ逃げよう' : '大薙ぎ　円の外へ逃げるかスワイプで回避') : GATES[g.gate].warning) : message);
    if (g.manual) {
      updateIcon();
      const cool=byId('skill').querySelector('strong')!;
      cool.hidden=!g.hero.skill;
      setText(cool,String(Math.ceil(g.hero.skill)));
      byId('skill').classList.toggle('cool',!!g.hero.skill);
      byId('dash').classList.toggle('cool', g.hero.dash > 0);
    }
    // 決着したら、draw が勝敗の演出を見せてから結果を開く。ここで開くと演出が飛ぶ（DECISIONS 747）
    if (!valley || g.state === 'play') overlay();
    if (screen === 'perk') setText(byId('count'), Math.ceil(g.choosing) + '秒後に剣の紋章を自動選択');
  }
  const roundPercent = (value: number) => Math.min(100, Math.round(value * 100)) + '%';
  function soundIcon() {
    byId('sound').innerHTML = '<svg viewBox="0 0 32 32"><path d="M1 10h7l9-7v26l-9-7H1Z"/><path fill="none" stroke="currentColor" stroke-width="3" d="' +
      (sound.enabled ? 'M21 9q7 7 0 14M25 4q12 12 0 24' : 'M21 10l10 12M31 10L21 22') + '"/></svg>';
  }

  button('go').onclick = start;
  button('pause').onclick = pause;
  button('mode').onclick = () => { if (valley) toggleSkills(); else select(battle.manual ? -1 : battle.selected); };
  button('sound').onclick = () => { sound.enabled = !sound.enabled; sound.play(started && !paused && battle.state === 'play'); soundIcon(); };
  const point = (e: PointerEvent): [number,number] => {
    const r=field.getBoundingClientRect();
    return [(e.clientX-r.left)*field.width/r.width,clamp((e.clientY-r.top)*field.height/r.height,0,field.height)];
  };
  /** 仲間を指ではじくと、その向きへ緊急回避（DECISIONS 724）。戦場の仲間でも、下の顔でもよい */
  const SWIPE = 22;
  let touch: { id: number; x: number; y: number; hero?: number; target?: SkillTarget } | undefined;
  function swipe(e: PointerEvent) {
    if (touch?.id !== e.pointerId || touch.hero === undefined || !playing() || !started) return false;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y, h = battle.heroes[touch.hero];
    if (Math.hypot(dx, dy) < SWIPE) return false;
    touch = undefined;
    if (!h?.hp) return true;
    if (h.dash > 0) { announce(h.def.name + 'の回避は、あと' + Math.ceil(h.dash) + '秒', 1); return true; }
    bar?.close();
    // 画面の上は奥。奥行きは縮んで見えるので、その分を戻す。
    battle.input({ kind:'evade', index:h.index, x:dx, depth:-dy / TILT });
    sound.sound('step'); haptic('light');
    return true;
  }
  field.onpointerdown = e => {
    if (!playing()) return;
    if (!bar) { const hero = view.pick(battle,...point(e)); if (hero) select(hero.index); return; }
    if (touch) return;
    field.setPointerCapture(e.pointerId);
    const v = view as ValleyView, pos = point(e);
    touch = { id:e.pointerId, x:e.clientX, y:e.clientY, hero:v.grab(battle,...pos)?.index, target:v.targetAt(battle,...pos) };
  };
  if (duel) field.onpointerdown = null;
  field.onpointermove = swipe;
  field.onpointerup = e => {
    if (touch?.id !== e.pointerId) return;
    if (swipe(e)) return;
    const { target, x, y } = touch;
    touch = undefined;
    if (!playing() || !started || !(view instanceof ValleyView) || Math.hypot(e.clientX-x,e.clientY-y) >= SWIPE) return;
    bar!.close();
    if (target && !battle.targetOf(target)) return;
    if (target?.kind==='mate' && !battle.heroes.some(h => h.hp && h.def.kit?.moves.some((_,slot) => slot > 0 && battle.powers.accepts(h,slot,target)))) {
      announce('この仲間を指定できる技はありません', 1.4);
      return;
    }
    // 先に選んだ相手は次の技にも使う。予約済みの技の相手は変えない。
    const old = battle.focus;
    const same = target && target.kind === old?.kind && target.index === old.index;
    const next = same ? undefined : target;
    if (!old && !next) return;
    battle.input({kind:'focus',target:next});
    if (next?.kind==='foe') announce('集中攻撃！　もう一度タップで解除',1.1);
    else if (old?.kind==='foe') announce('集中攻撃を解除',.8);
    if (target) { sound.sound('select'); haptic('light'); }
  };
  field.onpointercancel = e => { if (touch?.id === e.pointerId) touch = undefined; };
  function wireMembers() { members.forEach((el, i) => {
    el.onpointerdown = e => {
      swiped = false;
      if (touch || !playing()) return;
      el.setPointerCapture(e.pointerId);
      touch = { id:e.pointerId, x:e.clientX, y:e.clientY, hero:i };
    };
    el.onpointermove = e => { if (swipe(e)) swiped = true; };
    el.onpointerup = e => { if (touch?.id === e.pointerId) { if (swipe(e)) swiped = true; touch = undefined; } };
    el.onpointercancel = e => { if (touch?.id === e.pointerId) touch = undefined; };
  }); }

  function action(key: string, id: number, down: boolean) {
    if (paused || battle.choosing || battle.state !== 'play') return;
    if (down && !battle.manual) select(battle.selected);
    const g = battle;
    const holds = key === 'left' ? left : key === 'right' ? right : key === 'attack' ? hits : null;
    if (holds) {
      if (down) holds.add(id); else holds.delete(id);
      if (key === 'attack' && down) g.input({kind:'attack'});
      byId(key).classList.toggle('press', !!holds.size);
      g.axis = Number(!!right.size) - Number(!!left.size);
      g.attacking = !!hits.size;
    } else if (down) {
      if (key === 'jump' || key === 'down') {
        if (g.hero.grounded) sound.sound('jump');
        g.input({kind:key});
      } else if (key === 'dash') g.input({kind:'dodge'});
      else if (key==='skill' && aimTouch===undefined) {
        if(g.hero.skill) return;
        aimTouch=id;
        aim=g.aim(g.hero);
      }
    } else if (key==='skill' && aimTouch===id) {
      g.input({kind:'skill',at:aim}); aim=undefined; aimTouch=undefined;
    }
  }

  if (!valley) for (const key of ['left', 'right', 'down', 'jump', 'dash', 'attack', 'skill']) {
    const el = byId(key);
    el.onpointerdown = e => {
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      action(key, e.pointerId, true);
    };
    el.onpointermove = e => {
      if (aimTouch === e.pointerId && key==='skill') {
        const box = el.getBoundingClientRect();
        aim = battle.aim(battle.hero, e.clientY < box.top || e.clientX < box.left ? view.screenToWorld(...point(e)) : undefined);
      }
    };
    el.onpointerup = e => action(key, e.pointerId, false);
    el.onpointercancel = el.onlostpointercapture = e => {
      if (e.pointerId === aimTouch) { aimTouch = undefined; aim = undefined; }
      action(key, e.pointerId, false);
    };
  }
  const keys: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', Space: 'jump',
    ArrowDown: 'down', KeyZ: 'attack', KeyX: 'skill', KeyC: 'dash' };
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (bench?.isOpen) {
      if (e.code === 'Escape') bench.close();
      return;
    }
    if (e.code === 'Escape') pause();
    else if (e.code === 'Enter' && !started) start();
    else if (valley) { if (/^Digit[1-6]$/.test(e.code)) bar?.press(Number(e.code.slice(-1)) - 1); }
    else if (/^Digit[0-3]$/.test(e.code)) select(Number(e.key) - 1);
    else if (keys[e.code]) { e.preventDefault(); action(keys[e.code], -1, true); }
  }, { signal });
  window.addEventListener('keyup', e => {
    if (!valley && keys[e.code]) action(keys[e.code], -1, false);
  }, { signal });
  const autoPause = () => { if (started && !paused && battle.state === 'play') pause(); };
  window.addEventListener('blur', autoPause, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); }, { signal });
  window.addEventListener('resize', size, { signal });
  let nextLinkSound=0;
  /** 放った技の最初の1発が当たったか（音と揺れは1回だけ） */
  let told = false, landed=true, heavySkill=false, nextStop=0;
  /** 技のヒットストップ（秒）。最初の1発・高い技・2発目から・盾や回復と、続けて止めない間隔 */
  const STOP = { first: .1, big: .14, more: .04, aid: .06, gap: .16 };
  function step() {
    const previousHero = battle.selected;
    battle.step();
    if (previousHero !== battle.selected) clearControls();
    if (duel && !told && battle.rage > 1) { told = true; banner('激戦！', 'ダメージが増え、回復と盾が弱まっていく', 'rage', 1.8); sound.sound('buff'); }
    // 相手側の技は音と絵だけ。揺れ・止まり・振動は自分側の出来事で付ける
    const far = scene?.rivalEvents() ?? [];
    if (far.some(e => e.kind === 'blast' || e.kind === 'meteor')) sound.sound('explode_s');
    else if (far.some(e => e.kind === 'magic')) sound.sound('magic_cast');
    else if (far.some(e => e.kind === 'slash' || e.kind === 'cut')) sound.sound('slash');
    if (duel && view instanceof ValleyView) for (const e of [...battle.events, ...far]) if (e.kind === 'cast' && e.n >= ENERGY.cast.big) view.follow(e);
    for (const e of battle.events) {
      if(e.quiet) continue;
      switch (e.kind) {
        case 'cut': sound.sound('shino_flash'); break;
        case 'meteor': sound.sound('explode_s'); break;
        case 'blast': if (e.bossArt) { sound.sound(e.bossArt.pattern==='sweep' ? 'slash' : 'explode_s'); hit(7, .06, 'heavy'); } break;
        case 'magic': sound.sound('magic_cast'); break;
        case 'spark':
          if(!e.linkName) sound.sound('bow');
          else {
            if(battle.time>=nextLinkSound) {
              sound.sound('buff');
              nextLinkSound=battle.time+.3;
            }
            // コンボの発動：一瞬寄る。2人目は立ち絵のカットイン（DECISIONS 717）。
            if (view instanceof ValleyView) view.chainPunch(e);
            haptic(e.linkCount === 2 ? 'heavy' : 'medium');
            if (e.linkCount === 2 && e.helper !== undefined) cutin(e.helper, 2, e.linkName);
          }
          break;
        case 'slash': sound.sound('slash'); break;
        case 'combo':
          sound.sound('buff'); haptic(e.linkCount! > 2 ? 'heavy' : 'medium');
          break;
        case 'launch':
          sound.sound(e.n || ['heal', 'shield', 'rally'].includes(e.heroArt ?? '') ? 'magic_cast' : 'slash'); landed = false; heavySkill = e.helper !== undefined && battle.powers.price(battle.heroes[e.helper], battle.heroes[e.helper].castSlot) >= ENERGY.cast.big;
          // 盾・回復・強化は当たる相手がいないので、効いた瞬間に止める
          if (['heal', 'shield', 'rally'].includes(e.heroArt ?? '')) hit(2, STOP.aid, 'light');
          break;
        case 'cast':
          // 溜めの音は鳴らさない。音は放った瞬間（launch）から（DECISIONS 767）
          // 使った英雄に寄ってから着弾する所へ。狙いや作戦を選ぶ間は動かさない（DECISIONS 723）。
          if (view instanceof ValleyView && bar && !bar.holding && bar.picking === undefined) view.follow(e);
          break;
        case 'tell': {
          const move = BOSS_MOVE[battle.move];
          announce((battle.move === 'sig' ? stage?.warning ?? '大技' : move.name) + '　' + move.hint, 1.6);
          break;
        }
        case 'omen': sound.sound('charge'); haptic('medium'); break;
        case 'mid': {
          const m = battle.mids.foe?.mid;
          if (m) { sound.sound('charge'); banner(MID_BOSS[m.id].name, MID_BOSS[m.id].intro, 'rage', 1.9); hit(6, .08, 'heavy'); }
        } break;
        case 'midHit': sound.sound(e.mid && ['fan', 'dash'].includes(MID_MOVE[e.mid.move].shape.kind) ? 'slash' : 'explode_s'); hit(6, .05, 'heavy'); break;
        case 'omenHit': sound.sound('explode_s'); hit(7, .06, 'heavy'); break;
        case 'break': sound.sound('buff'); announce('崩した！　エネルギー＋' + e.n + '　今が攻めどき', 1.8); hit(5, .1, 'heavy'); break;
        case 'dazed': sound.sound('buff'); announce('空ぶりして目を回した！　今が攻めどき', 1.6); break;
        case 'dodged': sound.sound(valley ? 'step' : 'jump'); announce('見事によけた！', 1.2); break;
        case 'perfect':
          counterFor=PERFECT_EVADE.slowSeconds;
          sound.sound('buff'); haptic('medium');
          announce('ジャスト回避！　'+(e.n?'エネルギー＋'+e.n:'エネルギー満タン'),1);
          break;
        case 'rage': banner('怒った！', '技が増えて、間が短くなる', 'rage', 1.6); hit(7, .09, 'heavy'); break;
        case 'down': if (e.down) {
          const [what, tip] = downText(e.down.by);
          const line = party[e.down.hero].name + '：' + what;
          downs.push(line + '　→ ' + tip);
          announce(line + 'でダウン' + (duel ? '' : '　' + tip), 2.6);
          haptic('failure');
        } break;
        case 'guard': if (!guardTold) { guardTold = true; announce('盾で防がれた！　弓や魔法の山なりなら通る', 2.4); } break;
        case 'number':
          if (e.damage && 'stats' in e.damage.target) {
            // 技が効いた瞬間は軽く止める。最初の1発は少し長く、続けて当たる技は間をあけて短く（DECISIONS 729）
            if (e.damage.skill && e.n && !landed) {
              landed = true; nextStop = battle.time + STOP.gap;
              sound.sound('explode_s'); hit(heavySkill ? 9 : 6, heavySkill ? STOP.big : STOP.first, heavySkill ? 'heavy' : 'medium');
            } else if (e.damage.skill && e.n && battle.time >= nextStop) { nextStop = battle.time + STOP.gap; hit(3, STOP.more, 'light'); }
            const t = e.damage.target, heavy = e.damage.critical || e.n >= t.maxHp*.12 || t.hp <= 0;
            if (heavy && (e.damage.skill !== false || t.hp <= 0)) hit(t.hp <= 0 ? 4 : 2.5, t.hp <= 0 ? .07 : .045, 'light');
          } else if (e.damage) hit(4, 0, 'light');
          break;
        case 'boss': sound.sound('charge'); announce(battle.bossName + ' が現れた！', 1.8); break;
        case 'go': sound.sound('buff'); haptic('medium'); break;
        case 'perk': sound.sound('buff'); announce(PERKS[e.n].name + '　' + perkInfo(e.n)); break;
        case 'level': sound.sound('levelup'); announce('LEVEL UP!　Lv. ' + e.n + '　攻撃力アップ・HP回復', 1.6); break;
      }
    }
    scene?.sync();
    view.receive(far.length ? [...battle.events, ...far] : battle.events);
    battle.events.length = 0;
  }
  if (light && view instanceof ValleyView) view.lighten();
  let frame = 0;
  /** 決着したあとの例外の数。演出の途中で転んでも、必ず結果へ進める（DECISIONS 768） */
  let faults = 0;
  function draw(now: number) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(draw);
    try { tick(now); }
    catch (error) {
      setTimeout(() => { throw error; });
      if (battle.state === 'play') return;
      skip = true;
      if (++faults > 1 && finish) finish(battle);
    }
  }
  function tick(now: number) {
    const limit = started || roster?.arena.state==='fighting' ? fps?.() : 20;
    if (limit && now - previous < 1000 / limit - 1) return;
    const dt = Math.min(.075, (now - previous) / 1000);
    previous = now;
    if(!paused) roster?.arena.tick(dt);
    if (started && !paused && view instanceof ValleyView) view.pace(dt, 1 / (limit || 60));
    // 手動の大技はフレーム間の指離しで決着することもある。
    if (battle.state !== 'play') {
      bench?.close();
      // 決着の演出をはさんでから結果へ（DECISIONS 717）。勝ちは最後の一撃に寄って決めポーズ、負けはやられた理由を出す。
      if (valley && view instanceof ValleyView && !skip && finale < (battle.state === 'won' ? VICTORY.end : 2.8)) {
        if (!finale) {
          bench?.update(false,()=>0);
          view.finale = battle.state === 'won' ? 'won' : 'lost';
          // 残った予告円・弾・場の効果を消して、仲間を見せる
          if (battle.state === 'won') battle.settle();
          const last = battle.enemies.filter(e => e.hp <= 0).sort((a,b) => b.dead - a.dead)[0];
          if (battle.state === 'won' && last) { view.chainPunch(last); view.shake(5); }
          clearControls();
          byId('banner').hidden = true;
          if (battle.state === 'won') {
            victory = new Victory(byId('world'), battle.enemies.some(e => e.boss), duel ? stage!.name + 'に勝利　残り ' + Math.max(0, Math.ceil(DUEL.limit - battle.time)) + '秒' : 'タイム ' + fmt(battle.time) + '　撃破 ' + battle.kills, duel ? 'WIN' : undefined);
            byId('world').classList.add('won');
            view.chat(victoryTalk(battle, !!stage && battle.time < stage.goal * .7));
            if (sound.fanfare) sound.fanfare(); else sound.sound('reward');
            haptic('success');
          }
          else { banner(duel ? battle.time >= DUEL.limit ? '時間切れ…' : '敗北…' : '全滅…', duel ? '編成や育成を見直して、また挑もう' : downs.slice(-3).join('\n') || 'もう一度挑戦しよう', 'lost', 3); haptic('failure'); }
          byId('message').hidden = true;
        }
        finale += dt;
        victory?.tick(finale, dt);
        view.draw(scene?.sync() ?? battle, dt * (finale < .8 ? .25 : 1), undefined, dt);
        return;
      }
      byId('banner').hidden = true;
      victory?.remove(); victory = undefined; byId('world').classList.remove('won');
      overlay(); return;
    }
    if (!paused) {
      // ジャスト回避の後は、次の技を指示する余裕を作る。戦闘の判定には固定時間を使う。
      let scale = aim ? .24 : bar && (bar.picking !== undefined || bar.holding) ? PACE.aimSlow : 1;
      if (stopFor > 0) { stopFor = Math.max(0, stopFor - dt); scale = 0; }
      else if (counterFor>0) {
        counterFor=Math.max(0,counterFor-dt);
        scale=Math.min(scale,PERFECT_EVADE.speed);
      }
      if (started || roster?.journey) {
        applyDevelopment();
        enterRelay();
      }
      if (started) {
        rest += dt * scale;
        while (rest >= FIXED_DT && battle.state === 'play') { step(); rest -= FIXED_DT; }
      }
      if (view instanceof ValleyView) {
        const held = bar?.dragged;
        view.aimHero = held?.hero; view.aimSlot = held?.slot;
        view.draw(scene?.sync() ?? battle, dt * scale, bar?.aim, dt);
      }
      else view.draw(battle, dt * scale, aim);
      hud();
    }
  }
  // 札は技の費用を表示するので、エネルギー制にしてから作る。
  if(!resume) applyOrders();
  function setupBar() {
    wireMembers();
    for(const el of members) el.querySelector('em')?.remove();
    bar = new CommandBar({
      root: byId('command'), battle: () => battle, ready: () => playing() && !bench?.isOpen,
      member: i => members[i],
      icon: (canvas, move) => drawIcon(canvas, move.icon),
      style: (index, style) => {
        battle.input({ kind:'style', index, style });
        orders.styles[party[index].id] = style;
        orders.save?.();
        sound.sound('select');
        announce(party[index].name + '　' + STYLES[style].name + '：' + STYLES[style].info, 2.2);
      },
      ground: e => view.screenToWorld(...point(e)),
      order: (index, slot, at) => {
        const h = battle.heroes[index], kind = battle.powers.picks(h,slot);
        const selected = !at && kind ? battle.focus : undefined;
        // 別の陣営を選択中も、予約済みの札はもう一度押して取り消せる。
        const target = h.order?.slot === slot && selected?.kind !== kind ? undefined : selected;
        if (target && (!battle.targetOf(target) || !battle.powers.accepts(h,slot,target))) {
          announce(kind === 'foe' ? '攻撃したい敵をタップしよう' : '支援したい仲間をタップしよう', 1.4);
          return;
        }
        battle.input({ kind:'order', index, slot, at, target });
        const on = h.order?.slot === slot;
        sound.sound('select');
        haptic(on ? 'medium' : 'light');
      },
      sound: () => sound.sound('select'),
    });
    bench?.bind();
  }
  if(valley && !duel) setupBar();
  byId('loading').hidden = true;
  world.hidden = false;
  size(); soundIcon(); hud();
  // 対戦はVSの幕のあと、そのまま始める
  if (duel || roster?.session.cleared || resume?.started) start();
  frame = requestAnimationFrame(draw);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    bench?.dispose();
    if (view instanceof ValleyView) view.dispose();
    victory?.remove();
    sound.play(false);
    field.width = field.height = 0;
  }, { once: true });
}
