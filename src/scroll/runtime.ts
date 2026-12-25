import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { PORTRAIT_W } from '../data/portraits';
import { normal } from '../core/valleyEffects';
import { waitFor } from '../core/valleyPowers';
import { FIXED_DT } from '../data/balance';
import { GATES, PARTY, PERKS, type ValleyHero, type ValleyStage } from '../data/scroll';
import { ScrollBattle, clamp, type Point } from '../core/scrollBattle';
import { loadMeadow, url, type MeadowSound } from './assets';
import { MeadowView } from './view';
import { ValleyView } from './valleyView';
import { drawPower } from '../ui/aimFine';

const setText = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
const width = (el: Element, ratio: number) => { (el as HTMLElement).style.width = Math.round(ratio * 100) + '%'; };
const fmt = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

interface MeadowOptions {
  root: Document | ShadowRoot;
  valley: boolean;
  sound: Pick<MeadowSound, 'enabled' | 'play' | 'sound'>;
  signal: AbortSignal;
  fps?: () => number;
  home?: () => void;
  backLabel?: string;
  stage?: ValleyStage;
  finish?: (battle: ScrollBattle) => void;
}

/** 単体版とホームの試遊で、同じ戦場・操作・ダメージ表示を使う。 */
export async function mountMeadow({ root, valley, sound, signal, home, fps, stage, backLabel, finish }: MeadowOptions) {
  const byId = (id: string) => root.getElementById(id)!;
  const button = (id: string) => byId(id) as HTMLButtonElement;
  const field = byId('field') as HTMLCanvasElement;
  const panel = byId('panel');
  const context = field.getContext('2d', { alpha: false })!;
  const party: readonly ValleyHero[] = stage?.party ?? PARTY;
  const art = await loadMeadow(stage,valley);
  if (signal.aborted) return;
  await document.fonts.load('40px "Mochiy Pop One"', '0123456789+').catch(() => undefined);
  const icons: { ids: string[]; size: number; cols: number } = await (await fetch(url('sprites/icons/skill_icons.json'), { signal })).json();
  if (signal.aborted) return;
  byId('world').classList.toggle('valley', valley);
  let battle = new ScrollBattle(valley,stage);
  const view = valley ? new ValleyView(context, art, stage?.land, stage) : new MeadowView(context, art);
  const stick = byId('stick');
  let finger: number | undefined;
  const vertical = new Set<string>();
  let paused = false, started = false, previous = 0, rest = 0, icon = -1, screen = '';
  let message = '', until = 0;
  let aim: Point | undefined;
  let aimTouch: number | undefined, aimSlot: number | undefined;
  let pull: { id: number; x: number; y: number; owner: number; tapped?: number; button: boolean; drawn: boolean } | undefined;
  const left = new Set<number>(), right = new Set<number>(), hits = new Set<number>();
  if (stage) {
    byId('world').classList.add('story');
    byId('start').querySelector('div')!.textContent = '★ 勝利　★ 全員生存　★ ' + stage.goal + '秒以内';
    byId('loot').hidden = true;
  }
  const members = party.map((p, i) => {
    const el = document.createElement('button');
    el.className = 'member';
    el.dataset.hero = p.id;
    el.setAttribute('aria-label', p.name + 'を操作');
    el.innerHTML = '<span class="crop"></span><span class="hp"><i></i></span><b>' + p.name + '</b>';
    if (p.level) { const level=document.createElement('small'); level.textContent='Lv.'+p.level; el.append(level); }
    const portrait = art.images['face' + p.id].cloneNode() as HTMLImageElement;
    const [x,y] = PORTRAIT_FOCUS[p.id] ?? [240,160];
    const zoom = .36;
    portrait.style.width = PORTRAIT_W * zoom + 'px';
    portrait.style.left = 52 - x * zoom + 'px';
    portrait.style.top = 39 - y * zoom + 'px';
    portrait.alt = '';
    el.querySelector('.crop')!.append(portrait);
    byId('party').append(el);
    el.onclick = () => select(i);
    return el;
  });
  (byId('attack').firstElementChild as HTMLImageElement).src = art.images.sword.src;
  function size() {
    cancelPull();
    const factor = window.innerWidth / 1280;
    const height = Math.round(window.innerHeight / factor);
    field.height = clamp(height, 570, 870);
    for (const layer of [byId('hud'), byId('overlay')]) {
      layer.style.height = field.height + 'px';
      layer.style.transform = 'scale(' + factor + ',' + window.innerHeight / field.height + ')';
    }
    const style = byId('world').style;
    for (const side of ['left', 'right', 'bottom']) style.setProperty('--' + side,
      'max(' + (side === 'bottom' ? 21 : 30) + 'px, calc(env(safe-area-inset-' + side + ',0px) / ' + factor + '))');
    if (window.innerHeight > window.innerWidth && started && !paused) pause();
  }
  function announce(text: string, duration = 2) {
    message = text; until = battle.time + duration;
  }
  function clearControls() {
    cancelPull();
    left.clear(); right.clear(); hits.clear();
    vertical.clear(); finger = undefined; battle.depthAxis = 0;
    stick.firstElementChild!.removeAttribute('style');
    aimTouch = undefined; aimSlot=undefined; aim = undefined;
    battle.axis = 0; battle.attacking = false;
    root.querySelectorAll('.press').forEach(el => el.classList.remove('press'));
  }
  function start() {
    if (started) return;
    started = true;
    if (home) byId('trial-back').hidden = true;
    sound.play(true);
    announce(valley ? 'キャラを引いて離すと通常攻撃。長く引くほど強く！' : '顔をタップして操作を切り替えよう', 3.2);
  }
  function select(i: number) {
    if (paused || battle.choosing || battle.state !== 'play' || (i >= 0 && !battle.heroes[i]?.hp)) return;
    start(); clearControls(); battle.input({kind:'select',index:i}); sound.sound('select');
    announce(i < 0 ? '全員オート' : party[i].name + (valley ? 'を操作　攻撃ボタンを引いて強さを調整' : 'を操作　攻撃は長押し・大技はドラッグで照準'), 2.7);
  }
  function restart() {
    clearControls();
    battle = new ScrollBattle(valley,stage); nextLinkSound=0; view.reset();
    started = false; paused = false; rest = 0; icon = -1; start(); overlay();
  }
  function pause() {
    if (battle.state !== 'play') return;
    if (!started) start();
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
    const buttons: [string, () => void][] = [];
    if (next === 'paused') {
      const movement = valley ? '左スティックで前後左右に移動' : '下矢印で足場から降りる';
      const keys = valley ? '矢印で移動　空白でジャンプ' : '← → 移動　↑ ジャンプ';
      panel.innerHTML = '<h1>ひとやすみ</h1><p>左上の仲間をタップで交代。「手動」を押すと全員オート</p>' +
        (valley ? '<p>キャラか攻撃ボタンを引いて、反対方向へ通常攻撃</p><p>短く引けば素早く、長く引けば強く。指を戻すと取消</p><p>仲間を通すと連鎖。2人通すとさらに威力＋25％</p>' : '<p>攻撃は長押し</p>') +
        '<p>技は狙って離すか、タップで発動</p><p>' + movement + '。回避中は無敵</p>' +
        (home ? '' : '<p>1〜3 交代　0 オート　' + keys + '</p><p>Z 攻撃　V 技2　X 大技　C 回避　Esc 一時停止</p>');
      const kit=g.hero.def.kit;
      if(kit) {
        const detail=document.createElement('p');
        detail.className='kit';
        detail.textContent=g.hero.def.name+'　'+kit.moves.map(m=>m.name+' Lv'+m.level).join('　');
        panel.append(detail);
        if(kit.passive) {
          const passive=document.createElement('p');
          passive.textContent=kit.passive;
          panel.append(passive);
        }
      }
      buttons.push(['最初から', restart], ['続ける', pause]);
    } else if (next === 'perk') {
      panel.innerHTML = '<h1>断崖の族長を撃破！</h1><p>仲間が復帰し、HPを45%回復</p><p>後半に使う紋章を選ぼう</p><p id="count"></p>';
      PERKS.forEach((p, i) => buttons.push([p.name + '<small>' + p.info + '</small>', () => { g.choose(i); overlay(); }]));
    } else {
      sound.play(false);
      if (finish) { finish(g); return; }
      sound.sound(g.state === 'won' ? 'reward' : 'defeat');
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
    if (home && next !== 'perk') buttons.unshift([backLabel ?? 'ホームへ', home]);
    const footer = document.createElement('footer');
    for (const [i, [text, callback]] of buttons.entries()) {
      const el = document.createElement('button');
      el.innerHTML = text; el.onclick = callback;
      if (i === (next === 'perk' ? 0 : buttons.length - 1)) el.className = 'gold';
      footer.append(el);
    }
    panel.append(footer);
  }

  function updateIcon() {
    const i=battle.selected,h=battle.hero,kit=h.def.kit;
    const key=i+(h.form?10:0);
    if(icon===key) return;
    icon=key;
    if(kit) {
      byId('attack').querySelector('img')!.hidden=true;
      byId('skill2').hidden=kit.moves.length<3;
      kit.moves.forEach((move,index)=>{
        const m=index===0 ? normal(h)! : move;
        const el=byId(index===0?'attack':index===kit.moves.length-1?'skill':'skill2');
        const canvas=el.querySelector('canvas')!;
        canvas.hidden=false;
        const c=canvas.getContext('2d')!;
        c.clearRect(0,0,96,96);
        const single=art.images['icon:'+m.icon];
        if(single) c.drawImage(single,0,0,96,96);
        else {
          const k=icons.ids.indexOf(m.icon);
          c.drawImage(art.images.skills,k%icons.cols*icons.size,Math.floor(k/icons.cols)*icons.size,icons.size,icons.size,0,0,96,96);
        }
        const label=el.querySelector('small')!;
        label.hidden=false;
        setText(label,m.name);
        label.classList.toggle('long',m.name.length>6);
        el.setAttribute('aria-label',m.name+' Lv'+m.level);
      });
      return;
    }
    if (valley) {
      const image = byId('attack').querySelector('img')!;
      image.src = art.images[party[i].basic === 'slash' ? 'sword' : party[i].basic].src;
      image.classList.toggle('arrow',party[i].basic === 'arrow');
    }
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
    byId('mode').classList.toggle('manual', g.manual);
    setText(byId('mode'), g.manual ? '手動' : 'AUTO');
    byId('mode').setAttribute('aria-label', g.manual ? '全員をオートにする' : '手動操作にする');
    members.forEach((el, i) => {
      const h = g.heroes[i];
      el.disabled = !h.hp;
      el.classList.toggle('selected', g.manual && i === g.selected);
      el.classList.toggle('ready',h.def.kit ? !g.powers.reason(h,h.def.kit.moves.length-1) : !h.skill);
      width(el.querySelector('i')!, h.hp / h.maxHp);
    });
    byId('stage').classList.toggle('danger', !!g.boss);
    setText(byId('place'), g.boss ? g.bossName + '　' + Math.ceil(g.boss.hp * 100 / g.boss.maxHp) + '%' : stage?.name ?? '風車の丘');
    const ratio = g.travel / (stage?.end ?? GATES[1].x);
    width(byId('route').querySelector('i')!, g.boss ? g.boss.hp / g.boss.maxHp : ratio);
    byId('route').querySelector('span')!.style.left = roundPercent(ratio);
    setText(byId('loot').querySelector('span')!, String(g.coins));
    setText(byId('meter').querySelector('span')!, stage ? fmt(g.time)+' / '+fmt(stage.goal) : 'Lv. ' + g.level + '　' + fmt(g.time));
    width(byId('meter').querySelector('i')!, stage ? g.kills/g.enemies.length : g.xp / g.goal);
    setText(byId('meter').querySelector('b')!, '撃破 ' + g.kills + ' / ' + g.enemies.length);
    const msg = byId('message');
    // 奥側から跳ぶと頭が説明欄に届く。ボス予告は地面の円と併せて残す。
    msg.hidden = !g.sight && !g.warning && (g.time >= until || (valley && g.heroes.some(h => h.hp && h.z > 64)));
    msg.classList.toggle('warning', !!g.warning && !g.sight);
    msg.classList.toggle('drawing', !!g.sight);
    if (g.sight) {
      const { owner, strength } = g.sight;
      const percent = Math.round(strength*100) + '%';
      msg.style.setProperty('--power',percent);
      msg.style.setProperty('--ink',party[owner].color);
      const count = g.links.path(g.sight).length;
      const label = count===2 ? '2連鎖 ＋25％' : count ? '連鎖' : g.heroes[owner].cooldown > .1 ? '次の一撃' : '通常攻撃';
      setText(msg, party[owner].name + '　' + label + '　強さ ' + percent + '　戻すと取消');
    } else if (!msg.hidden) setText(msg, g.warning ? (stage ? stage.warning + (g.sweep ? '　ジャンプで回避' : '　赤い円から離れよう') : valley && g.gate ? '赤い円の外へ逃げよう' : GATES[g.gate].warning) : message);
    if (g.manual) {
      updateIcon();
      const count=g.hero.def.kit?.moves.length??0;
      for(let i=0;i<(count||1);i++) {
        const el=byId(!count||i===count-1?'skill':i===0?'attack':'skill2');
        const cool=el.querySelector('strong')!;
        const seconds=count ? waitFor(g.hero,i) : g.hero.skill;
        const label=seconds>0 ? String(Math.ceil(seconds)) : count ? g.powers.reason(g.hero,i) : '';
        cool.hidden=!label;
        setText(cool,label);
        cool.classList.toggle('condition',!!label&&!seconds);
        el.classList.toggle('cool',!!label);
      }
      byId('dash').classList.toggle('cool', g.hero.dash > 0);
    }
    overlay();
    if (screen === 'perk') setText(byId('count'), Math.ceil(g.choosing) + '秒後に剣の紋章を自動選択');
  }
  const roundPercent = (value: number) => Math.min(100, Math.round(value * 100)) + '%';
  function soundIcon() {
    byId('sound').innerHTML = '<svg viewBox="0 0 32 32"><path d="M1 10h7l9-7v26l-9-7H1Z"/><path fill="none" stroke="currentColor" stroke-width="3" d="' +
      (sound.enabled ? 'M21 9q7 7 0 14M25 4q12 12 0 24' : 'M21 10l10 12M31 10L21 22') + '"/></svg>';
  }

  button('go').onclick = start;
  button('pause').onclick = pause;
  button('mode').onclick = () => select(battle.manual ? -1 : battle.selected);
  button('sound').onclick = () => { sound.enabled = !sound.enabled; sound.play(started && !paused && battle.state === 'play'); soundIcon(); };
  const point = (e: PointerEvent): [number,number] => [e.clientX * 1280 / window.innerWidth, e.clientY * field.height / window.innerHeight];
  function cancelPull() {
    pull = undefined;
    battle.sight = undefined;
    byId('attack').classList.remove('press');
  }
  function bindPull(el: HTMLElement, attackButton: boolean) {
    el.onpointerdown = e => {
      if (aimTouch !== undefined || pull || paused || battle.choosing || battle.state !== 'play') return;
      const [x,y] = point(e);
      const tapped = attackButton ? undefined : view.pick(battle,x,y)?.index;
      if (!started || !valley) {
        if (tapped !== undefined) select(tapped);
        return;
      }
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      if (attackButton) el.classList.add('press');
      pull = { id:e.pointerId, x, y, owner:tapped ?? battle.selected, tapped, button:attackButton, drawn:false };
    };
    el.onpointermove = e => {
      if (!pull || pull.id !== e.pointerId) return;
      const [x,y] = point(e);
      const dx = pull.x-x, dd = y-pull.y;
      const power = drawPower(Math.hypot(dx,dd));
      if (power && !pull.drawn) {
        pull.drawn = true;
        sound.sound('charge');
      }
      battle.drawBasic(pull.owner, Math.atan2(dd,dx), power);
    };
    el.onpointerup = e => {
      if (!pull || pull.id !== e.pointerId) return;
      const { drawn, tapped, button } = pull;
      if (drawn) {
        if (battle.sight) battle.input({kind:'draw',shot:battle.sight});
      } else if (button) battle.input({kind:'attack'});
      else if (tapped !== undefined) select(tapped);
      cancelPull();
    };
    el.onpointercancel = el.onlostpointercapture = e => {
      if (pull?.id === e.pointerId) cancelPull();
    };
  }
  bindPull(field,false);

  function tilt(e: PointerEvent) {
    if (e.pointerId !== finger) return;
    const rect = stick.getBoundingClientRect();
    const x = (e.clientX - rect.left - rect.width / 2) / rect.width * 3.2;
    const y = (e.clientY - rect.top - rect.height / 2) / rect.height * 3.2;
    const length = Math.hypot(x,y);
    const scale = length < .16 ? 0 : 1 / Math.max(1,length);
    battle.axis = x * scale; battle.depthAxis = -y * scale;
    (stick.firstElementChild as HTMLElement).style.transform = 'translate(' + battle.axis * 50 + 'px,' + -battle.depthAxis * 50 + 'px)';
  }
  stick.onpointerdown = e => {
    if (finger !== undefined) return;
    e.preventDefault(); stick.setPointerCapture(e.pointerId); finger = e.pointerId; tilt(e);
  };
  stick.onpointermove = tilt;
  stick.onpointerup = stick.onlostpointercapture = stick.onpointercancel = e => {
    if (finger !== e.pointerId) return;
    finger = undefined; stick.firstElementChild!.removeAttribute('style');
    battle.axis = 0; battle.depthAxis = 0;
  };

  function action(key: string, id: number, down: boolean) {
    if (paused || battle.choosing || battle.state !== 'play') return;
    if (down && pull) return;
    if (down && !battle.manual) select(battle.selected);
    const g = battle;
    const holds = key === 'left' ? left : key === 'right' ? right : key === 'attack' ? hits : null;
    if (holds) {
      if (down) holds.add(id); else holds.delete(id);
      if (key === 'attack' && down) g.input({kind:'attack'});
      byId(key).classList.toggle('press', !!holds.size);
      if (finger === undefined) g.axis = Number(!!right.size) - Number(!!left.size);
      g.attacking = !!hits.size;
    } else if (down) {
      if (key === 'jump' || key === 'down') {
        if (g.hero.grounded) sound.sound('jump');
        g.input({kind:key});
      } else if (key === 'dash') g.input({kind:'dodge'});
      else if ((key==='skill'||key==='skill2') && aimTouch===undefined) {
        const kit=g.hero.def.kit;
        if(key==='skill2' && (!kit||kit.moves.length<3)) return;
        const slot=kit ? (key==='skill2'?1:kit.moves.length-1) : undefined;
        if(slot!==undefined ? g.powers.reason(g.hero,slot) : g.hero.skill) return;
        aimSlot=slot; aimTouch=id;
        aim=g.aim(g.hero,undefined,slot);
      }
    } else if ((key==='skill'||key==='skill2') && aimTouch===id) {
      g.input({kind:'skill',slot:aimSlot,at:aim}); aim=undefined; aimSlot=undefined; aimTouch=undefined;
    }
  }

  for (const key of ['left', 'right', 'down', 'jump', 'dash', 'attack', 'skill', 'skill2']) {
    const el = byId(key);
    if (valley && key === 'attack') {
      bindPull(el,true);
      continue;
    }
    el.onpointerdown = e => {
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      action(key, e.pointerId, true);
    };
    el.onpointermove = e => {
      if (aimTouch === e.pointerId && (key==='skill'||key==='skill2')) {
        const box = el.getBoundingClientRect();
        aim = battle.aim(battle.hero, e.clientY < box.top || e.clientX < box.left ? view.screenToWorld(...point(e)) : undefined,aimSlot);
      }
    };
    el.onpointerup = e => action(key, e.pointerId, false);
    el.onpointercancel = el.onlostpointercapture = e => {
      if (e.pointerId === aimTouch) { aimTouch = undefined; aim = undefined; }
      action(key, e.pointerId, false);
    };
  }
  const keys: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', Space: 'jump',
    ArrowDown: 'down', KeyZ: 'attack', KeyX: 'skill', KeyV:'skill2', KeyC: 'dash' };
  function depthKey(code: string, down: boolean) {
    if (!valley || (code !== 'ArrowUp' && code !== 'ArrowDown')) return false;
    if (paused || battle.choosing || battle.state !== 'play') return true;
    if (down && !battle.manual) select(battle.selected);
    if (down) vertical.add(code); else vertical.delete(code);
    battle.depthAxis = Number(vertical.has('ArrowUp')) - Number(vertical.has('ArrowDown'));
    return true;
  }
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (depthKey(e.code,true)) { e.preventDefault(); return; }
    if (e.code === 'Escape') pause();
    else if (e.code === 'Enter' && !started) start();
    else if (/^Digit[0-3]$/.test(e.code)) select(Number(e.key) - 1);
    else if (keys[e.code]) { e.preventDefault(); action(keys[e.code], -1, true); }
  }, { signal });
  window.addEventListener('keyup', e => {
    if (!depthKey(e.code,false) && keys[e.code]) action(keys[e.code], -1, false);
  }, { signal });
  const autoPause = () => { if (started && !paused && battle.state === 'play') pause(); };
  window.addEventListener('blur', autoPause, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); }, { signal });
  window.addEventListener('resize', size, { signal });
  let nextLinkSound=0;
  function step() {
    const previousHero = battle.selected;
    battle.step();
    if (previousHero !== battle.selected) clearControls();
    for (const e of battle.events) {
      if(e.quiet) continue;
      switch (e.kind) {
        case 'cut': sound.sound('shino_flash'); break;
        case 'meteor': sound.sound('explode_s'); break;
        case 'blast': if (e.bossArt) sound.sound(e.bossArt.pattern==='sweep' ? 'slash' : 'explode_s'); break;
        case 'magic': sound.sound('magic_cast'); break;
        case 'spark':
          if(!e.linkName) sound.sound('bow');
          else if(battle.time>=nextLinkSound) {
            sound.sound('buff');
            nextLinkSound=battle.time+.3;
          }
          break;
        case 'slash': sound.sound('slash'); break;
        case 'boss': sound.sound('charge'); announce(battle.bossName + ' が現れた！', 1.8); break;
        case 'perk': sound.sound('buff'); announce(PERKS[e.n].name + '　' + PERKS[e.n].info); break;
        case 'level': sound.sound('levelup'); announce('LEVEL UP!　Lv. ' + e.n + '　攻撃力アップ・HP回復', 1.6); break;
      }
    }
    view.receive(battle.events);
    battle.events.length = 0;
  }
  let frame = 0;
  function draw(now: number) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(draw);
    const limit = started ? fps?.() : 24;
    if (limit && now - previous < 1000 / limit - 1) return;
    const dt = Math.min(.075, (now - previous) / 1000);
    previous = now;
    // 手動の大技はフレーム間の指離しで決着することもある。
    if (battle.state !== 'play') { overlay(); return; }
    if (!paused) {
      const scale = battle.sight ? 0 : aim ? .24 : 1;
      if (started) {
        rest += dt * scale;
        while (rest >= FIXED_DT && battle.state === 'play') { step(); rest -= FIXED_DT; }
      }
      if(view instanceof ValleyView) view.aimSlot=aimSlot;
      view.draw(battle, dt * scale, aim);
      hud();
    }
  }
  size(); soundIcon(); hud();
  byId('loading').hidden = true;
  byId('world').hidden = false;
  frame = requestAnimationFrame(draw);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    if (view instanceof ValleyView) view.dispose();
    sound.play(false);
    field.width = field.height = 0;
  }, { once: true });
}
