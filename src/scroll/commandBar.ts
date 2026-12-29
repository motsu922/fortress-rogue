import { STYLES, STYLE_IDS, type BattleStyle } from '../data/battleStyles';
import type { Point, ScrollBattle, SkillTarget } from '../core/scrollBattle';
import type { ValleyMove } from '../data/valleyKit';
import { ENERGY, QUIRKS, energyOf } from '../data/valleyEnergy';
import { PERFECT_EVADE } from '../data/scroll';
import { linkFor, linkShort } from '../data/links';
import { skillText } from '../data/skillText';
import { waitFor } from '../core/valleyPowers';

interface Options {
  root: HTMLElement;
  battle: () => ScrollBattle;
  /** 顔・Lv・HP・名前の表示。札の先頭へ移し、押すと作戦を選ぶ */
  member: (index: number) => HTMLButtonElement;
  icon: (canvas: HTMLCanvasElement, move: ValleyMove) => void;
  /** 指示を出せる状態か（一時停止・決着後は受け付けない） */
  ready: () => boolean;
  /** 画面の指の位置を戦場の場所へ */
  ground: (e: PointerEvent) => Point;
  style: (index: number, style: BattleStyle) => void;
  order: (index: number, slot: number, at?: Point) => void;
  sound: () => void;
}
interface Skill { el: HTMLButtonElement; cool: HTMLElement; need: HTMLElement; slot: number; cost: number }
interface Hold { hero: number; slot: number; el: HTMLElement; pointer: number; x: number; y: number; since: number; out: boolean }
const text = (el: Element, value: string) => { if (el.textContent !== value) el.textContent = value; };
const make = (tag: string, value = '') => { const el = document.createElement(tag); el.textContent = value; return el; };
/** 説明文の「技の待ち時間」「手番」を、エネルギーの言い方へ */
const energyText = (s: string) => s.replace(/\n/g, '　')
  .replace(/次の手番(?:を|も)早める/g, 'エネルギーも少したまる').replace(/(?:次の)?手番(?:が|も)早まる/g, 'エネルギーが少したまる').replace(/手番を早め/g, 'エネルギーを少しため');
/** 技ボタンから戦場へ引っ張ったとみなす、指の上への移動（画面の高さに対する割合）と、説明を出す長押しの長さ */
const OUT = .15, LONG = 350;

/** 戦闘中の指示の札：1人ごとに作戦と技。作戦の札を押すと一覧が開く（DECISIONS 721）。 */
export class CommandBar {
  /** 作戦の一覧を開いている相手。-1 は全員 */
  picking?: number;
  /** 引っ張っている技の狙い先 */
  aim?: Point;
  private hold?: Hold;
  private readonly picker = make('div');
  private readonly detail = make('div');
  private readonly energy = make('div');
  private readonly pips: HTMLElement[] = [];
  /** 予約した技が出る量の目印（1人1つ） */
  private readonly marks: HTMLElement[] = [];
  private readonly cards: { box: HTMLElement; style: HTMLButtonElement; skills: Skill[] }[];

  constructor(private readonly o: Options) {
    o.root.replaceChildren();
    const all = this.button('all', '全員の作戦を選ぶ', () => this.open(-1));
    all.append(make('b', '全員'), make('small', '作戦'));
    o.root.append(all);
    this.cards = o.battle().heroes.map((h, i) => {
      const box = make('div');
      box.className = 'command';
      box.dataset.hero = h.def.id;
      const style = o.member(i);
      style.classList.add('style');
      style.append(make('em'));
      box.append(style);
      const skills = (h.def.kit?.moves ?? []).slice(1).map((move, k) => this.skill(box, i, k + 1, move));
      o.root.append(box);
      return { box, style, skills };
    });
    this.picker.id = 'picker'; this.detail.id = 'detail';
    this.picker.hidden = this.detail.hidden = true;
    this.energy.id = 'energy';
    this.energy.setAttribute('aria-label', 'エネルギー');
    for (let i = 0; i < ENERGY.max; i++) { const pip = make('i'); this.pips.push(pip); this.energy.append(pip); }
    this.energy.append(make('b'));
    for (const h of o.battle().heroes) {
      const mark = make('span'), icon = document.createElement('canvas');
      icon.width = icon.height = 96; mark.hidden = true; mark.dataset.hero = h.def.id;
      mark.append(icon); this.marks.push(mark); this.energy.append(mark);
    }
    o.root.append(this.energy, this.picker, this.detail);
  }

  /** 技ボタンを押さえているか（この間は戦いをゆっくりにする） */
  get holding() { return !!this.hold; }
  get dragged() { return this.hold?.out ? this.hold : undefined; }

  private button(kind: string, label: string, run?: () => void) {
    const el = document.createElement('button');
    el.className = kind;
    if (label) el.setAttribute('aria-label', label);
    if (run) el.onclick = run;
    return el;
  }

  private skill(box: HTMLElement, hero: number, slot: number, move: ValleyMove): Skill {
    const h = () => this.o.battle().heroes[hero];
    const cost = this.o.battle().powers.price(h(), slot);
    const el = this.button('order', h().def.name + 'に' + move.name + 'を指示　エネルギー' + cost);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    this.o.icon(canvas, move);
    const cool = make('strong'), need = make('em'), name = make('small', move.name);
    name.classList.toggle('long', move.name.length > 5);
    el.append(canvas, cool, need, name, make('i', String(cost)));
    el.onpointerdown = e => {
      if (!this.o.ready() || this.hold || !h().hp) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      this.close();
      this.hold = { hero, slot, el, pointer: e.pointerId, x: e.clientX, y: e.clientY, since: performance.now(), out: false };
      el.classList.add('press');
    };
    el.onpointermove = e => {
      const d = this.hold;
      if (d?.pointer !== e.pointerId) return;
      // 場所を狙えるのは今すぐ使える技だけ。予約の間に敵も味方も動くため。
      d.out = d.y - e.clientY > window.innerHeight * OUT && !this.o.battle().powers.reason(h(), slot) && (this.o.battle().energy ?? 0) >= this.o.battle().powers.price(h(), slot);
      this.aim = d.out ? this.o.battle().powers.aim(h(), slot, this.o.ground(e)) : undefined;
    };
    el.onpointerup = e => {
      const d = this.hold;
      if (d?.pointer !== e.pointerId) return;
      const at = d.out ? this.o.ground(e) : undefined;
      // 短く押せば指示。長く押して離すと、説明を読むだけで使わない。
      const tap = !d.out && performance.now() - d.since < LONG && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 24;
      this.drop();
      if ((at || tap) && this.o.ready()) this.o.order(hero, slot, at);
    };
    el.onpointercancel = el.onlostpointercapture = e => { if (this.hold?.pointer === e.pointerId) this.drop(); };
    // 読み上げ・キーボードでは click だけが届く。
    el.onclick = e => { if (e.detail === 0 && this.o.ready()) this.o.order(hero, slot); };
    box.append(el);
    return { el, cool, need, slot, cost };
  }
  private drop() {
    this.hold?.el.classList.remove('press');
    this.hold = undefined; this.aim = undefined;
    this.detail.hidden = true;
  }

  /** 仲間の作戦の一覧を開く。同じ相手をもう一度押すと閉じる */
  open(index: number) {
    if (!this.o.ready()) return;
    if (this.picking === index) { this.close(); return; }
    const g = this.o.battle();
    if (index >= 0 && !g.heroes[index]?.hp) return;
    this.drop();
    this.picking = index;
    this.picker.replaceChildren(make('p', (index < 0 ? '全員' : g.heroes[index].def.name) + 'の作戦'), ...STYLE_IDS.map(id => {
      const s = STYLES[id];
      const el = this.button('choice', '作戦　' + s.name, () => {
        if (!this.o.ready()) return;
        for (const h of this.o.battle().heroes) if (index < 0 || h.index === index) this.o.style(h.index, id);
        this.close();
      });
      el.style.setProperty('--ink', s.color);
      el.classList.toggle('on', index < 0 ? g.heroes.every(h => h.style === id) : g.heroes[index].style === id);
      el.append(make('b', s.name));
      if(this.o.root.closest('.journey')) {
        const numbers=make('span');
        for(const [label,value,good] of [['与ダメ',s.deal,s.deal>1],['被ダメ',s.take,s.take<1]] as const){
          const rate=make('i',label+' '+Math.round(100*value)+'%');
          if(value!==1) rate.className=good?'better':'worse';
          numbers.append(rate);
        }
        el.append(numbers);
        el.setAttribute('aria-pressed',String(el.classList.contains('on')));
        el.setAttribute('aria-description','与ダメージ'+Math.round(100*s.deal)+'%　被ダメージ'+Math.round(100*s.take)+'%　'+s.info);
      }
      el.append(make('small', s.info));
      return el;
    }));
    this.picker.hidden = false;
    this.o.sound();
  }
  close() { this.picking = undefined; this.picker.hidden = true; }
  /** 一時停止・画面回転・再戦で、押さえている技と一覧を戻す */
  cancel() { this.drop(); this.close(); }

  /** 左から n 番目の技を指示（キーボード用） */
  press(n: number) {
    const all = this.cards.flatMap((c, hero) => c.skills.map(s => ({ hero, slot: s.slot })));
    if (all[n] && this.o.ready()) this.o.order(all[n].hero, all[n].slot);
  }

  update(target?: SkillTarget) {
    const g = this.o.battle();
    if (this.picking !== undefined && this.picking >= 0 && !g.heroes[this.picking].hp) this.close();
    if (this.hold && !g.heroes[this.hold.hero].hp) this.drop();
    const d = this.hold, reading = !!d && !d.out && performance.now() - d.since >= LONG;
    if (reading && this.detail.hidden) {
      const h = g.heroes[d.hero], m = h.def.kit!.moves[d.slot], r = energyOf(h.def.id, m), link = linkFor(h.def.id, h.def.base);
      this.detail.replaceChildren(make('b', h.def.name + '　' + m.name + ' Lv' + m.level), make('em', 'エネルギー ' + g.powers.price(h, d.slot) + '　' + r.name + '：' + r.info),
        make('p', skillText(h.def.id, m.w.id) ?? energyText(m.w.description)),
        ...(link ? [make('em', 'コンボで次の仲間の技に乗る効果：' + link.name + '（' + linkShort(link) + '）')] : []),
        ...(QUIRKS[h.def.id] ? [make('em', h.def.name + 'の癖：' + QUIRKS[h.def.id])] : []),
        make('small', '短く押すと指示　・　戦場へ引っ張ると場所を狙える'));
    }
    this.detail.hidden = !reading;
    const energy = g.energy ?? 0;
    this.pips.forEach((pip, i) => pip.style.setProperty('--fill', Math.round(Math.max(0, Math.min(1, energy - i)) * 100) + '%'));
    this.energy.classList.toggle('full', energy >= ENERGY.max);
    text(this.energy.querySelector('b')!, String(Math.floor(energy)));
    const tied = g.tied, left = tied ? Math.min(1, (tied.until - g.time) / ENERGY.combo.window) : 0;
    // 予約は指示した順に出る。先の予約の分も足して、出る量に目印を置く。
    const booked = g.heroes.filter(h => h.hp && h.order && !g.powers.reason(h, h.order.slot)).sort((a, b) => a.order!.turn - b.order!.turn);
    const kept = (h: (typeof g.heroes)[number], slot: number) => booked.reduce((n, a) =>
      n + (a !== h && (h.order?.slot !== slot || a.order!.turn < h.order.turn) ? g.powers.price(a, a.order!.slot) : 0), 0);
    this.marks.forEach((mark, i) => {
      const h = g.heroes[i], slot = booked.includes(h) ? h.order!.slot : 0;
      const at = slot ? kept(h, slot) + g.powers.price(h, slot) : 0;
      mark.hidden = !slot || at > ENERGY.max;
      if (mark.hidden) return;
      mark.style.setProperty('--at', String(at));
      if (mark.dataset.slot !== String(slot)) {
        mark.dataset.slot = String(slot);
        this.o.icon(mark.firstElementChild as HTMLCanvasElement, h.def.kit!.moves[slot]);
      }
    });
    this.cards.forEach((c, i) => {
      const h = g.heroes[i], s = STYLES[h.style];
      c.box.classList.toggle('down', !h.hp);
      c.style.disabled = !h.hp;
      const impact=g.evadeIn(h);
      const soon=impact<=.7, perfect=impact<=PERFECT_EVADE.window;
      c.style.classList.toggle('danger',soon);
      c.style.classList.toggle('just',perfect);
      text(c.style.querySelector('em')!, perfect?'今！':soon?'スワイプ':s.name);
      c.style.style.setProperty('--ink', s.color);
      const label = h.def.name + 'の作戦　' + s.name;
      if (c.style.getAttribute('aria-label') !== label) c.style.setAttribute('aria-label', label);
      for (const k of c.skills) {
        const seconds = waitFor(h, k.slot);
        const reason = !h.hp ? '' : seconds > 0 ? String(Math.ceil(seconds)) : g.powers.reason(h, k.slot);
        const queued = h.order?.slot === k.slot;
        // 弁当・サイコロ・背水でコストが動く（DECISIONS 734）。いつもより安い間は緑、高い間は赤。
        const cost = g.powers.price(h, k.slot);
        if (cost !== k.cost) {
          k.cost = cost;
          text(k.el.querySelector('i')!, String(cost));
          k.el.setAttribute('aria-label', h.def.name + 'に' + h.def.kit!.moves[k.slot].name + 'を指示　エネルギー' + cost);
        }
        const list = energyOf(h.def.id, h.def.kit!.moves[k.slot]).cost;
        k.el.classList.toggle('cheap', cost < list); k.el.classList.toggle('dear', cost > list);
        k.el.classList.toggle('mod', !!h.fx.ammo && h.def.kit!.moves[k.slot].power > 0);
        const lack = Math.ceil(k.cost + (h.hp ? kept(h, k.slot) : 0) - energy);
        const poor = lack > 0;
        k.el.disabled = !h.hp;
        const match = !!h.hp && target && g.powers.accepts(h,k.slot,target);
        k.el.classList.toggle('aim-foe', !!match && target.kind === 'foe');
        k.el.classList.toggle('aim-mate', !!match && target.kind === 'mate');
        k.el.classList.toggle('poor', !reason && poor);
        k.el.classList.toggle('queued', queued);
        // つながる技の上に緑の帯。減っていく長さが残り時間（DECISIONS 727）
        const tie = !!h.hp && !reason && !queued && left > 0 && g.powers.comboFor(h).length > 0;
        k.el.classList.toggle('tie', tie);
        if (tie) k.el.style.setProperty('--left', Math.round(left * 100) + '%');
        k.el.classList.toggle('cool', !!reason);
        k.el.classList.toggle('ready', !reason && !poor && !queued && !!h.hp);
        k.cool.hidden = !reason;
        k.cool.classList.toggle('condition', !!reason && seconds <= 0);
        text(k.cool, reason);
        k.need.hidden = !!reason || !poor || !h.hp;
        if (!k.need.hidden) text(k.need, 'あと' + lack);
      }
    });
  }
}
