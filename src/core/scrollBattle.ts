import { FIXED_DT as DT, COLLISION_SUBSTEP } from '../data/balance';
import { PERFECT_EVADE } from '../data/scroll';
import { AREA, DASH, SWIPE_COOLDOWN, FOES, FOE_SPRITE, GATES, PACE, TOUGH, PARTY, VALLEY, meadowRoute, type Foe, type ValleyHero, type ValleySkill, type ValleyStage, type FoeStats, type Spawn, type ValleyTerrain } from '../data/scroll';
import { OMEN_RULE, TACTICS } from '../data/foeOmen';
import { MidBosses, type MidArea, type MidState } from './midBoss';
import type { MidMove } from '../data/midBosses';
import type { Aid, Thanks } from './victoryTalk';
import { FoeOmens } from './foeOmen';
import { BASE_CRIT_RATE, GEAR_HEALTHY_HP, GEAR_LOW_HP } from '../data/gear';
import { ValleyLinks, type Flight, type Tie } from './valleyLinks';
import { effectiveTankDef } from '../combat/loadout';
import { MULTI, hitsOf, splitHits } from '../data/multiHit';
import { makeValleyHero, type ValleyMove } from '../data/valleyKit';
import { heroState, enemyState, kind as basicKind, normal, unit, type HeroState, type EnemyState } from './valleyEffects';
import { ValleyPowers, type Area } from './valleyPowers';
import { Rng } from './rng';
import { flatRange, inSlash, isArc, planBasic, powerFor, type DrawnAttack } from './drawnAttack';
import { TRIAL_FIELD } from '../data/valleySlopes';
import { EMPTY_TERRAIN, liftAt, lineBlocked, pushOut, steer, wallAt } from './valleyTerrain';
import { ARMOR, throughArmor } from '../data/foeArmor';
import { ENERGY, energyOf, QUIRK } from '../data/valleyEnergy';
import { partyBonus, type PartyBonus } from '../data/partyBonus';
import { STYLES, STYLE_FX, type BattleStyle } from '../data/battleStyles';
import { DUEL, duelRage } from '../data/duel';
import { BOSS_GAP, BOSS_MOVE, bossRotation, type BossMove } from '../data/bossMoves';

export interface Point { x: number; z: number; depth?: number }
/** 戦闘中は配列の順を変えず、増援を末尾に加える。位置ではなく相手を予約・記録する。 */
export type SkillTarget = { kind:'foe' | 'mate'; index:number };

type ValleyInput =
  | { kind:'select'; index:number }
  | { kind:'attack' | 'jump' | 'down' | 'dodge' }
  /** 仲間を指ではじいた向きへ緊急回避（DECISIONS 724） */
  | { kind:'evade'; index:number; x:number; depth:number }
  | { kind:'focus'; target?:SkillTarget }
  | { kind:'draw'; shot:DrawnAttack }
  /** 発射ボタン・引く指で狙っている英雄（-1で解除）。狙う間は足を止める（DECISIONS 717） */
  | { kind:'hold'; index:number }
  /** 作戦の指示、技の指示（待っている同じ技をもう一度で取消）、技をおまかせにするか（DECISIONS 721） */
  | { kind:'style'; index:number; style:BattleStyle }
  | { kind:'order'; index:number; slot:number; at?:Point; target?:SkillTarget }
  | { kind:'skillAuto'; on:boolean }
  | { kind:'develop'; index:number; hero:ValleyHero }
  | { kind:'relay'; index:number; hero:ValleyHero; style:BattleStyle }
  /** 共有エネルギーの戦闘にする（始まりに1回） */
  | { kind:'energy' }
  | { kind:'skill'; at?:Point; slot?:number }
  | { kind:'move'; x:number; depth:number; attack:boolean };

export interface ValleyRecord {
  stage: ValleyStage;
  ticks: number;
  inputs: { tick:number; action:ValleyInput }[];
}

/** 1発の当たりに付いて回る情報 */
type SkillImpact = { art:ValleySkill; color:string; technique:ValleyMove['w']['id'] };
type Blow = { impact?:SkillImpact; bright: boolean; head: boolean; skill?: boolean; strong: boolean; by?: number[]; tie?: Tie; tuned?: Hero['fx']['tuned']; tone?: HitTone; bloom: boolean };
/** 特殊なダメージと回復の種類。数字の色を変える（DECISIONS 755）。ふつうの攻撃には付けない */
export type HitTone = 'heal' | 'poison' | 'fire' | 'ice' | 'thunder';
export interface Body extends Point {
  depth: number;
  hp: number; maxHp: number; face: number; walking: boolean; hit: number;
  swing: number; casting: boolean; cooldown: number; dead: number;
}
export interface Charge { slot: number; left: number; max: number; full: boolean; paid: number; at?: Point; foe?: Enemy; manual: boolean; by: number[]; count: number;
  /** 指示で決めた狙い（仲間なら番号） */
  picked?: boolean; mate?: number }
/** 続いているコンボ。last が最後に技を使った英雄、by が使った順（重複なし）、until までに次を使えばつながる */
export interface Combo { last: number; by: number[]; count: number; until: number }
export interface Hero extends Body {
  /** 大技の範囲内から自分で避けたか、着弾時に確かめる。 */
  swipe?: { x:number; depth:number; z:number; at:number };
  /** 作戦と、指示されて待っている技（DECISIONS 721） */
  style: BattleStyle; order?: { slot: number; at?: Point; target?: SkillTarget; turn: number };
  /** 癖で得たエネルギーの合計と、1に満たない端数 */
  gained: number; saved: number;
  /** いま使っている技の番号（動きの絵を選ぶ） */
  castSlot: number;
  /** 溜めている技。left が0で発射する（DECISIONS 725） */
  charge?: Charge;
  /** いまの技に乗っているコンボの効果（DECISIONS 727） */
  tie?: Tie;
  fx:HeroState; form:boolean; wait:number[]; dashTime:number;
  def: ValleyHero; healed: number; prevented: number; shield: number; buff: number;
  pending?: DrawnAttack;
  links: number; chainDamage: number; encore: boolean;
  /** 手動の一撃の待ち時間。オートの待ち時間とは別（DECISIONS 717） */
  recover: number;
  /** 最後に受けた攻撃と、倒れたときの原因（やられた理由を画面に出す） */
  lastHit?: Downed; downBy?: Downed;
  /** 歩く速さ。動き出しと止まりに少し重さを付ける（DECISIONS 717） */
  mvx: number; mvd: number;
  /** 対戦の相手の英雄（描画用の写し。DECISIONS 751） */
  foe?: boolean;
  index: number; vz: number; grounded: boolean; skill: number; damage: number;
  hurt: number; kills: number; evade: number; dash: number; skills: number; dashX: number; dashDepth: number;
}
export interface Enemy extends Body {
  fx:EnemyState; slow: number; slowTime: number; vuln: number;
  stats: FoeStats; sprite: string; rewardIndex?: number; frozen: number;
  /** 吹き飛ばされている。speed は横の速さ、rise は一番高い所、t は飛び始めてからの秒数 */
  fling?: { t: number; speed: number; rise: number };
  /** スタンの残り秒（表示用。動けない時間は frozen） */
  stun?: number;
  /** 甲殻の敵が、英雄ごとに最後に削られた時刻 */
  shellHit: number[];
  /** 大技を崩されて動けない残り秒数。この間は受けるダメージが増える（DECISIONS 724） */
  broken: number;
  /** 中ボスの技の順番（DECISIONS 730） */
  mid?: MidState;
  /** 何番目の地点の敵か。waiting の間は、まだ戦場にいない（DECISIONS 742） */
  area: number; waiting: boolean;
  id: Foe; killer?: number; killerHero?: ValleyHero['id']; boss: boolean; awake: boolean; knock: number; tell: number; aim: Point;
  /** 空を飛ぶ高さ（飛ばない敵は0） */
  air: number;
  /** 突進の予告と突進中の残り時間、向き、当てた英雄（ビット） */
  rush: number; rushTell: number; rushX: number; rushDepth: number; rammed: number;
  /** 1ステップの移動量から求めた速さ。オートの山なりの先読みに使う */
  vx: number; vd: number;
  /** 対戦：コマの始まりに写した相手の英雄の位置（DECISIONS 751） */
  seen?: { x: number; depth: number };
}
/** 何にやられたか。sprite は相手の絵（名前は表示側で引く） */
export interface Downed { sprite: string; how: 'melee' | 'rush' | 'lob' | 'shot' | 'mark' | 'roar' | 'mid' | BossMove; boss: boolean; move?: MidMove }
/** 敵の山なりの投げ弾。着弾円を予告し、越えた岩に関係なく落ちる。 */
export interface Lob { from: Point & { depth: number }; to: Point & { depth: number }; time: number; duration: number; power: number; radius: number; kind: 'stone' | 'bomb'; by: string; source?: Enemy }
export interface Shot extends Point {
  releasedBy?: Hero;
  source?:Enemy; bounced?:number; gated?:boolean; limited?: boolean; flight?: Flight;
  vx: number; vz: number; vd: number; depth: number; owner: number; power: number; time: number;
  kind: 'arrow' | 'bolt' | 'wind' | 'stone' | 'bomb' | 'bullet'; hit: Enemy[];
}
type Effect = 'slash' | 'fire' | 'magic' | 'spark' | 'gold' | 'meteor' | 'moon' | 'dirt' | 'holy'
  | 'cut' | 'number' | 'mend' | 'coin' | 'level' | 'blast' | 'evade' | 'boss' | 'perk' | 'guard' | 'rage' | 'tell' | 'wall' | 'down' | 'energy' | 'omen' | 'omenHit' | 'break' | 'dodged'
  /** 技を使った（溜め始め）。from が使った英雄、位置が着弾する所、n が費用（カメラ用） */
  | 'cast'
  /** 技を放った。n が着弾までの秒数（0なら飛ぶ物は無い） */
  | 'launch'
  /** コンボが乗った技を放った。linkCount がつながった数 */
  | 'combo'
  | 'perfect'
  /** 中ボスの登場と、技が当たった所 */
  | 'mid' | 'midHit' | 'dazed'
  /** 地点の敵を一掃して、次の地点へ進める */
  | 'go';
export interface ScrollEvent extends Point {
  kind: Effect; n: number; color: string; from?: Point;
  heroArt?: ValleySkill;
  technique?:import('../data/weapons').WeaponId;
  cone?:number; flower?:boolean; quiet?: boolean;
  /** 使った技の名前（kind 'cast'） */
  skillName?: string;
  linkName?: string; linkCount?: number; helper?: number;
  bossArt?: { pattern: NonNullable<ValleyStage['pattern']>; marks: readonly Point[] };
  damage?: { target: Hero | Enemy; critical: boolean; skill?: boolean; tone?: HitTone; impact?:SkillImpact };
  /** 技の効く範囲と、追いかける相手（kind 'launch'） */
  radius?: number; foe?: Enemy;
  /** 技の効果が届く範囲（kind 'launch'。DECISIONS 771） */
  areas?: readonly Area[];
  mid?: { move: MidMove; areas: readonly MidArea[] };
  /** 倒れた英雄と原因（kind 'down'） */
  down?: { hero: number; by: Downed };
}
interface Impact extends Point { releasedBy?: Hero; delay: number; owner: number; power: number; radius: number; orb?: DrawnAttack; flight?: Flight; tracking?: { target:Enemy; x:number; depth:number } }
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const body = (x: number, z: number, hp: number, face: number): Body => ({
  x, z, depth: 0, hp, maxHp: hp, face, walking: false, hit: 0, swing: 0, casting: false, cooldown: .2, dead: 0,
});
const fighter = (p:ValleyHero, index:number):Hero => ({
  fx:heroState(),form:false,wait:[],dashTime:0,style:'balance' as BattleStyle,gained:0, saved:0, castSlot:0,
  ...body(386 - 114 * index, 0, p.hp, 1), index, def:p, vz:0, grounded:true, skill:index*1.4,
  damage:0, links:0, chainDamage:0, encore:false, recover:0, mvx:0, mvd:0, hurt:0, kills:0, healed:0, prevented:0, shield:0, buff:0,
  evade:0, dash:0, skills:0, dashX:0, dashDepth:0,
});
const middle = (e: Enemy) => e.z + e.air + e.stats.radius;
const gap = (a: Point, b: Point) => (a.depth ?? 0) - (b.depth ?? 0);
const battleOrder = (h: Hero) => h.index + (basicKind(h) === 'slash' ? 0 : 3);
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, gap(a, b));
const near = (a: Point, b: Point) => distance(a, b) + Math.abs(a.z - b.z) * .75;
const raised = (b: Body, dz: number): Point => ({ x: b.x, z: b.z + dz, depth: b.depth });
/** 次の地点で待っている敵は、まだいないものとして扱う */
export const alive = (b: Body & { waiting?: boolean }) => b.hp > 0 && !b.waiting;
/** 対戦の相手の英雄1人分の写し。絵は相手側の英雄をそのまま描く */
const standIn = (h: ValleyHero, rewardIndex: number): Spawn => ({ id:'slime', sprite:h.id, x:0, z:0, rewardIndex,
  stats:{ hp:h.hp, power:h.power, speed:100 * (h.speed ?? 1), reach:h.reach, radius:24, exp:0 } });
function tick(b: Body) {
  b.walking = false;
  b.cooldown -= DT;
  b.hit = Math.max(0, b.hit - DT);
  b.swing = Math.max(0, b.swing - DT);
  if (!alive(b)) b.dead += DT;
}

/** 予告の無いふつうの攻撃 */
const PLAIN_HITS = new Set<string>(['melee','shot','lob','rush']);
/** リアルタイム試作。座標は右・上が正。描画の速度やフレーム落ちに依存しない。 */
export class ScrollBattle {
  readonly heroes: Hero[];
  /**
   * 対戦の相手チームが主役の、左右を裏返したもう1つの戦場（DECISIONS 751）。
   * 相手の英雄は、こちらでは enemies に「写し」として立つ。写しに当てた攻撃は相手側の英雄の守り（盾・かばう・加護）を通す。
   * どちらの英雄も同じ計算で技と癖を使えるので、対戦のための別の判断は要らない。
   */
  readonly rival?: ScrollBattle;
  /** この英雄に掛かっている効果を持つ写し（対戦のみ。描画用） */
  held?(h: Hero): { e: Enemy; links: ValleyLinks };
  readonly route: ReturnType<typeof meadowRoute>;
  readonly enemies: Enemy[];
  readonly events: ScrollEvent[] = [];
  readonly shots: Shot[] = [];
  readonly impacts: Impact[] = [];
  readonly lobs: Lob[] = [];
  readonly terrain: ValleyTerrain;
  /** 狙っている英雄の番号（-1は無し） */
  holding = -1;
  /** 今の一撃が手動か。手動の一撃と技だけが連鎖する（DECISIONS 717） */
  manualNow = false;
  /** 続いているコンボ（エネルギー制のみ） */
  tied?: Combo;
  private marked?: SkillTarget;
  get focus() {
    return this.marked && this.state==='play' && this.targetOf(this.marked) ? this.marked : undefined;
  }
  /** 英雄が自分の判断で技を使うか。false なら指示された技だけ使う（DECISIONS 721） */
  skillAuto = true;
  /** 3人で共有するエネルギー。undefined なら技ごとの待ち時間で使う従来の決まり */
  energy?: number;
  /** 開幕の上限超過分。技の成立後だけ空きへ移す（取り消しでは使わない）。 */
  openingStock = 0;
  refillOpening() {
    if(this.energy===undefined || !this.openingStock) return;
    const n=Math.min(this.openingStock,ENERGY.max-this.energy);
    this.openingStock-=n;
    this.energy+=n;
  }
  private orderTurn = 0;
  private mendWait = 0;
  /** 直進・近接の一撃がどちら側から来たか。盾持ちの正面判定に使う */
  private guardFrom?: number;
  /** ボスの今の技と予告の長さ。怒り（HP半分以下）で技が増え、間が短くなる */
  move: BossMove = 'sig';
  warningMax = 1.55;
  enraged = false;
  private moveIndex = 0;
  readonly random: Rng;
  readonly links = new ValleyLinks(this,(...args)=>this.strike(...args));
  readonly powers = new ValleyPowers(this);
  readonly omens = new FoeOmens(this);
  /** だれがだれを助けたか。勝ったあとの会話に使うだけで、戦いには影響しない（DECISIONS 747） */
  readonly thanks = new Map<string, Thanks>();
  thank(kind: Aid, from: number, to: Hero, n: number) {
    if (from === to.index || !this.heroes[from] || !(n > 0)) return;
    const key = kind + from + ':' + to.index, t = this.thanks.get(key) ?? { kind, from, to: to.index, n: 0 };
    t.n += n; this.thanks.set(key, t);
  }
  /** レオナの号令で、エネルギーが速くたまる間の終わりの時刻（DECISIONS 749） */
  surge = 0;
  readonly mids = new MidBosses(this);
  /** 貴重なエネルギーと敵の大技の決まりで戦うか（DECISIONS 724） */
  get tactics() { return !!this.stage?.tactics && this.energy !== undefined; }
  get energySec() { return this.tactics ? TACTICS.sec : ENERGY.sec; }
  get skillPower() { return this.tactics ? TACTICS.power : 1; }
  sight?: DrawnAttack;
  selected = 0;
  manual = false;
  axis = 0;
  depthAxis = 0;
  attacking = false;
  private queuedAttack = 0;
  private ticks = 0;
  private readonly inputs: ValleyRecord['inputs'] = [];
  private lastMove = { x:0, depth:0, attack:false };
  time = 0;
  travel = 386;
  kills = 0;
  coins = 0;
  level = 1;
  xp = 0;
  goal = 88;
  combo = 0;
  best = 0;
  chain = 0;
  gate = 0;
  boss?: Enemy;
  warning = 0;
  nextWarning = 0;
  zones: number[] = [];
  marks: Point[] = [];
  perk = -1;
  choosing = 0;
  /** 3人のタイプで決まる編成ボーナス（DECISIONS 764） */
  bonus?: PartyBonus;
  /** 交代前に放った弾や設置した場からのダメージは、前の本人の戦績に残す。 */
  readonly relieved: { hero:Hero; seconds:number; hp:number }[] = [];
  private readonly joined = [0,0,0];
  activeTime(h:Hero) { return Math.max(0,this.time-this.joined[h.index]); }

  /** 装備・育成の変更。行動中の状態、戦績、倒れた仲間や消費済みの効果はそのまま。 */
  private develop(index:number, def:ValleyHero) {
    const h=this.heroes[index];
    if(!this.valley || this.rival || !this.stage?.roster?.includes(def.id) || !def.kit || this.state!=='play'
      || this.choosing || !h || h.def.id!==def.id || h.charge || def.hp<=0) return;
    if(h.hp>0) h.hp=Math.max(1,Math.floor(h.hp*def.hp/h.maxHp));
    h.maxHp=def.hp;
    h.def=def;
  }

  private relay(index:number, def:ValleyHero, style:BattleStyle) {
    const old=this.heroes[index];
    if(!this.valley || this.rival || !this.stage?.roster?.includes(def.id) || !def.kit || this.energy===undefined ||
       this.state!=='play' || this.choosing || !old?.hp || old.charge || this.heroes.some(h=>h.def.id===def.id)) return;
    const next=fighter(def,index);
    next.style=style;
    next.x=old.x; next.depth=old.depth; next.z=old.z; next.face=old.face;
    next.hp=Math.max(1,Math.floor(next.maxHp*old.hp/old.maxHp));
    next.skill=0; next.wait=def.kit.moves.slice(1).map(()=>0);
    next.cooldown=old.cooldown; next.dash=old.dash; next.recover=old.recover;
    // 同じ仲間を戻しても1戦1回の復活や踏みとどまりは戻さない。
    const prev=this.relieved.slice().reverse().find(s=>s.hero.def.id===def.id)?.hero;
    if(prev) { next.fx.prayed=prev.fx.prayed; next.fx.endured=prev.fx.endured; next.fx.saved=prev.fx.saved; }
    for(const s of this.shots) if(s.owner===index) s.releasedBy??=old;
    for(const s of this.impacts) if(s.owner===index) s.releasedBy??=old;
    this.relieved.push({hero:old,seconds:this.activeTime(old),hp:old.hp});
    this.joined[index]=this.time;
    // 予告を見て交代しても、敵の追尾や発動そのものは消えない。
    if(this.omens.now?.target===old) this.omens.now.target=next;
    if(this.mids.now?.target===old) this.mids.now.target=next;
    // 直前の連携や勝利後の会話を、入ってきた別の仲間の手柄にしない。
    if(this.tied?.by.includes(index)) this.tied=undefined;
    for(const [key,t] of this.thanks) if(t.from===index || t.to===index) this.thanks.delete(key);
    old.hp=0;
    this.heroes[index]=next;
    this.bonus=partyBonus(this.heroes.map(h=>h.def.id));
    this.emit('holy',raised(next,34),108,next.def.color,undefined,'heal');
  }
  state: 'play' | 'won' | 'lost' = 'play';
  get hero() { return this.heroes[this.selected]; }
  get bossName() { return this.stage?.bossName ?? GATES[Math.min(this.gate,1)].name; }
  get sweep() { return this.stage ? this.move === 'sweep' || (this.move === 'sig' && this.stage.pattern === 'sweep') : !this.gate; }
  /** いまいる地点と、地点ごとの右端。地点の無い戦い（試遊）では空（DECISIONS 742） */
  site = 0;
  private readonly stops: number[] = [];
  /** 次の地点へ走っている間（まだ誰も戦っていない） */
  get going() { return this.stops.length > 0 && this.state === 'play' && !this.enemies.some(e => alive(e) && e.awake); }
  /** 戦っている間の、止めた画面の中央。走っている間は無い */
  get arena() { return this.stops.length && !this.going ? this.stops[this.site] - AREA.view : undefined; }
  get edge() { return this.stops[this.site] ?? this.stage?.end ?? GATES[Math.min(this.gate, GATES.length - 1)].x; }

  constructor(readonly valley = false, readonly stage?: ValleyStage, rival?: ScrollBattle) {
    this.random = new Rng(stage?.seed ?? 700);
    this.terrain = valley ? (stage ? stage.terrain??EMPTY_TERRAIN : TRIAL_FIELD) : EMPTY_TERRAIN;
    const party=stage?.party ?? (valley ? PARTY.map(p=>({
      ...makeValleyHero(effectiveTankDef(p.id)),hp:p.hp,color:p.color,
    })) : PARTY);
    this.bonus = stage && !stage.rivals ? partyBonus(party.map(p => p.id)) : undefined;
    this.heroes = party.map(fighter);
    // 遠征：前の戦闘の残りHPから始める（DECISIONS 716）
    for (const h of this.heroes) if (h.def.startHp !== undefined) h.hp = Math.max(1, Math.round(h.maxHp * h.def.startHp));
    this.route = stage ? { ledges:[], foes:stage.rivals ? stage.rivals.map((h, i) => standIn(h, i)) : stage.foes } : meadowRoute();
    this.enemies = this.route.foes.map(f => {
      const stats = f.stats ?? FOES[f.id];
      return {
        ...body(f.x, f.z, stats.hp, -1), id:f.id, sprite:f.sprite ?? FOE_SPRITE[f.id] ?? f.id, stats, rewardIndex:f.rewardIndex,
        area:f.area ?? 0, waiting:!!f.area,
        ...(f.mid ? { mid:{ id:f.mid, wait:0, turn:0, angry:false } } : {}),
        boss:f.boss ?? GATES.some(g=>g.id===f.id), fx:enemyState(), shellHit:[], broken:0, awake:false, knock:0, slow:0, slowTime:0, vuln:0, tell:0, frozen:0, aim:{ x:0,z:0 },
        air:valley && (stats as FoeStats).ai === 'flier' ? 72 : 0, rush:0, rushTell:0, rushX:0, rushDepth:0, rammed:0, vx:0, vd:0,
      };
    });
    if (stage?.foes.every(f => f.area !== undefined)) for (const f of stage.foes) this.stops[f.area!] = Math.max(this.stops[f.area!] ?? 0, f.x);
    if (!valley) return;
    this.route.ledges.length = 0;
    for (const h of this.heroes) {
      const rank = stage ? this.heroes.filter(a => battleOrder(a) < battleOrder(h)).length : h.index;
      h.depth = VALLEY.formation[rank];
      h.x = 386 - 114 * rank + (rank === 2 ? 78 : 0);
    }
    this.powers.start();
    // 元の上段の敵を奥と手前に振り分け、前衛のすき間から射線を通す。
    const ranks = [36, -117, 166, -46, 97, -164, 12, 178, -83, 93, -159, 18, 121, -90];
    this.enemies.forEach((e, i) => {
      e.z = 0;
      if (!e.boss) e.depth = ranks[i % ranks.length];
      if (!e.air) pushOut(this.terrain, e, e.stats.radius);
    });
    if (!stage?.rivals) return;
    this.rival = rival ?? new ScrollBattle(true, { ...stage, party:stage.rivals, rivals:stage.party, seed:stage.seed ^ 0x5a17 }, this);
    if (rival) return;
    this.reflect(); this.rival.reflect();
  }

  /** 相手の英雄の今の姿を、こちらの戦場の写しに移す */
  private reflect() {
    this.rival!.heroes.forEach((a, i) => {
      const e = this.enemies[i], x = DUEL.field - a.x;
      e.vx = e.seen ? (x - e.seen.x) / DT : 0; e.vd = e.seen ? (a.depth - e.seen.depth) / DT : 0;
      e.x = x; e.depth = a.depth; e.z = a.z; e.face = -a.face; e.hp = a.hp;
      e.seen = { x, depth:a.depth };
      if (a.hp) e.dead = 0;
      // 隠れている英雄は狙えない。範囲の攻撃は当たるかを相手側で決める
      e.awake = a.hp > 0 && !a.fx.hidden;
    });
  }
  /** こちらの技で動かした分（吹き飛ばし・引き寄せ・入れ替え）を、相手側の英雄へ返す */
  private shove() {
    this.rival!.heroes.forEach((a, i) => {
      const e = this.enemies[i];
      if (!a.hp || !e.seen) return;
      a.x = clamp(a.x - (e.x - e.seen.x), 36, DUEL.field + 85);
      a.depth = clamp(a.depth + e.depth - e.seen.depth, VALLEY.front, VALLEY.back);
      if (e.fling) a.z = e.z;
      else if (e.seen && a.z && a.grounded) a.z = 0;
    });
  }
  /** 対戦の1コマ。先に動くチームをコマごとに入れ替えて、左右を公平にする */
  private duel(r: ScrollBattle) {
    const [first, second] = this.ticks % 2 ? [r, this] : [this, r];
    for (const side of [first, second]) {
      if (this.state !== 'play' || r.state !== 'play') break;
      side.reflect(); side.turn(); side.shove();
    }
    this.reflect(); r.reflect();
    if (this.state !== 'play' || r.state !== 'play') {
      this.state = this.state === 'lost' || r.state === 'won' ? 'lost' : 'won';
    } else if (this.time >= DUEL.limit) this.state = this.share() > r.share() ? 'won' : 'lost';
    if (this.state !== 'play') r.state = this.state === 'won' ? 'lost' : 'won';
  }
  /** 途中でやめたら負け */
  forfeit() { if (this.state === 'play') { this.state = 'lost'; if (this.rival) this.rival.state = 'won'; } }
  /** チームの残りHPの割合 */
  share() { return this.heroes.reduce((n, h) => n + h.hp / h.maxHp, 0) / this.heroes.length; }
  /** 対戦の激戦の倍率。対戦でなければ1 */
  get rage() { return this.rival ? duelRage(this.time) : 1; }
  /** 動きを封じる効果の残り時間が減る速さ */
  get wear() { return this.rival ? 1 / DUEL.grip : 1; }

  /** 写しに当てた攻撃を、相手側の英雄の守りに通す。減ったHPだけを手柄にする */
  private duelHit(r: ScrollBattle, e: Enemy, h: Hero, amount: number, o: Blow, scale = 1) {
    const target = r.heroes[this.enemies.indexOf(e)], before = r.heroes.map(a => a.hp);
    target.lastHit = { sprite:h.def.id, how:basicKind(h) === 'slash' ? 'melee' : 'shot', boss:false };
    if (!o.bloom) e.vuln = 0;
    r.powers.damage([target], amount * DUEL.hit * this.rage * (h.def.duel ?? 1), r.enemies[h.index], o.head);
    let sum = 0;
    const fallen: Enemy[] = [];
    r.heroes.forEach((a, i) => {
      const f = this.enemies[i], lost = before[i] - a.hp;
      if (lost <= 0) return;
      sum += lost; f.hp = a.hp;
      this.damageEvent(f, lost, o.bright, o.skill, o.tone, o.impact);
      if (!a.hp) fallen.push(f);
    });
    if (!sum) return;
    h.damage += sum;
    if (o.by?.length) for (const i of o.by) this.heroes[i].chainDamage += sum / o.by.length;
    if (o.strong) e.knock = h.face * 150;
    this.chain = 2;
    this.best = Math.max(this.best, ++this.combo);
    if (o.tie && alive(e)) this.links.touch(o.tie, h, e, sum * scale);
    for (const f of fallen) {
      f.fling = undefined; f.stun = f.frozen = 0;
      this.powers.slain(f, h);
      if (o.tuned) this.quirk(this.heroes[o.tuned.by], QUIRK.mod.gain);
      f.killer = h.index; this.kills++; h.kills++;
    }
    if (r.state === 'lost' && this.state === 'play') this.state = 'won';
  }
  /** 相手の英雄の写し：動きは相手側で決まる。こちらが掛けた効果の時間と、吹き飛ばしだけを進める */
  private updateStandIn(e: Enemy) {
    tick(e);
    if (!alive(e)) return;
    const t = DT * this.wear;
    if (e.stun) e.stun = Math.max(0, e.stun - t);
    if (e.slowTime > 0 && (e.slowTime -= t) <= 0) e.slow = 0;
    if (e.fling) this.flying(e);
    else {
      e.frozen = Math.max(0, e.frozen - t);
      e.x += e.knock * DT; e.knock *= .92;
    }
  }
  /** 相手のスタン・吹き飛ばしで、溜めていた技が止まる。払ったエネルギーは戻る */
  private interrupt(e: Enemy) {
    const r = this.rival, h = r?.heroes[this.enemies.indexOf(e)];
    if (!h?.charge) return;
    r!.gainEnergy(h.charge.paid); h.charge = undefined;
  }

  emit(kind: Effect, at: Point, n = 0, color = '#fff', from?: Point, heroArt?: ValleySkill) {
    this.events.push({ kind, x: at.x, z: at.z, depth: at.depth, n, color, from, heroArt });
  }

  select(index: number) {
    if (this.state !== 'play' || (index >= 0 && !this.heroes[index]?.hp)) return;
    this.sight = undefined;
    this.holding = -1;
    this.manual = index >= 0;
    if (this.manual) this.selected = index;
    this.axis = 0;
    this.depthAxis = 0;
    this.lastMove = { x:0, depth:0, attack:false };
    this.attacking = false;
    this.queuedAttack = 0;
  }

  // 操作だけを固定ステップ単位で保存。オートの判断は再生時に同じシードで計算する。
  private captureMove() {
    if (!this.stage) return;
    const last = this.lastMove;
    if (last.x === this.axis && last.depth === this.depthAxis && last.attack === this.attacking) return;
    this.lastMove = { x:this.axis, depth:this.depthAxis, attack:this.attacking };
    this.inputs.push({ tick:this.ticks, action:{ kind:'move', ...this.lastMove } });
  }

  input(action: ValleyInput) {
    if (this.state !== 'play') return;
    // 対戦はオート専用。指示は受け付けない（DECISIONS 751）
    if (this.rival && action.kind !== 'energy') return;
    if (this.stage && action.kind !== 'move') {
      this.captureMove();
      this.inputs.push({ tick:this.ticks, action });
    }
    switch (action.kind) {
      case 'move': this.axis=action.x; this.depthAxis=action.depth; this.attacking=action.attack; break;
      case 'select': this.select(action.index); break;
      case 'jump': case 'down': this.jump(this.hero,action.kind==='down'); break;
      case 'attack': this.pressAttack(); break;
      case 'dodge': this.dodge(); break;
      case 'evade': this.evade(this.heroes[action.index], action.x, action.depth); break;
      case 'focus':
        if (this.valley && (!action.target || this.targetOf(action.target))) this.marked = action.target;
        break;
      case 'skill': this.manualNow = true; this.skill(this.hero,action.at,action.slot); this.manualNow = false; break;
      case 'hold': this.holding = this.valley && this.heroes[action.index]?.hp ? action.index : -1; break;
      case 'style': { const h=this.heroes[action.index]; if (h) h.style = action.style; break; }
      case 'develop': this.develop(action.index,action.hero); break;
      case 'relay': this.relay(action.index,action.hero,action.style); break;
      case 'energy':
        if (this.energy !== undefined) break;
        this.energy = ENERGY.start + (this.bonus?.start ?? 0);
        // 相手側から自分に送り返すと、効果は1回でも開始入力が2回記録される。
        if (this.rival && this.rival.energy === undefined) this.rival.input({ kind:'energy' });
        for (const h of this.heroes) {
          h.skill = 0; h.wait.fill(0);
          for (const m of h.def.kit?.moves.slice(1) ?? []) if (m.w.mastery?.effect === 'opening') this.energy += ENERGY.opening;
        }
        this.openingStock = Math.max(0, this.energy - ENERGY.max);
        this.energy = Math.min(ENERGY.max, this.energy);
        break;
      case 'skillAuto': this.skillAuto = action.on; break;
      case 'order': {
        const h=this.heroes[action.index], { slot, at }=action;
        if (!h || !alive(h) || !h.def.kit?.moves[slot] || slot < 1) break;
        const target = at ? undefined : action.target;
        if (target && (!this.targetOf(target) || !this.powers.accepts(h, slot, target))) break;
        const old = h.order;
        const cancel = !at && old?.slot === slot && (!target || (target.kind === old.target?.kind && target.index === old.target.index));
        h.order = cancel ? undefined : { slot, at, target, turn:this.orderTurn++ };
        break;
      }
      case 'draw': {
        // 離した瞬間の立ち位置から、引いた向きと強さで撃ち直す（狙う間も時間は少しずつ進むため）。
        const s=action.shot, h=this.heroes[s.owner];
        this.holding = -1;
        this.sight = h && alive(h) && this.valley ? (s.angle === undefined || s.power === undefined ? s : planBasic(h,s.angle,s.power,this.travel,this.edge,this.terrain)) : undefined;
        this.releaseBasic();
        break;
      }
    }
  }

  record(): ValleyRecord | undefined {
    if (!this.stage) return;
    return { stage:this.stage, ticks:this.ticks, inputs:this.inputs.slice() };
  }

  pressAttack() { this.queuedAttack = .12; }

  drawBasic(index: number, angle: number, power: number) {
    const h = this.heroes[index];
    this.sight = this.valley && !this.choosing && this.state === 'play' && h && alive(h) &&
      Number.isFinite(angle) && Number.isFinite(power) && power > 0
      ? planBasic(h,angle,power,this.travel,this.edge,this.terrain) : undefined;
  }

  releaseBasic() {
    const s = this.sight;
    this.sight = undefined;
    if (!s || this.state !== 'play' || this.choosing) return;
    const h = this.heroes[s.owner];
    // 通常攻撃と同じ待ち時間を使う。連続入力でも次の一撃だけを予約する。
    if (alive(h)) h.pending = s;
  }

  choose(i: number) {
    if (this.choosing <= 0 || ![0, 1, 2].includes(i)) return;
    this.perk = i;
    this.choosing = 0;
    for (const h of this.heroes) this.emit('holy', h, 102);
    this.emit('perk', this.hero, i);
  }

  /** 足場への上り下りは横スクロールの試作専用。旧入力の再生もここで判別する。 */
  jump(h = this.hero, down = false) {
    if (this.valley || !alive(h) || !h.grounded || this.state !== 'play') return;
    if (down && h.z > 0) { h.z -= 2; h.vz = -180; }
    else { h.vz = 835; this.emit('dirt', h, 74); }
    h.grounded = false;
  }

  dodge() {
    const h = this.hero;
    if (!alive(h) || h.dash > 0 || this.state !== 'play') return;
    h.pending = undefined;
    h.dash = (this.valley ? DASH.cooldown : 2.1)*(h.def.id==='shino' && unit(h) ? unit(h)!.hookCostMult??1 : 1);
    h.dashTime = this.valley ? DASH.duration : .22;
    h.evade = this.valley ? DASH.invuln : .4;
    h.face = Math.sign(this.axis) || h.face;
    const speed = Math.hypot(this.axis, this.depthAxis);
    h.dashX = speed ? this.axis / speed : h.face;
    h.dashDepth = speed ? this.depthAxis / speed : 0;
    this.emit('evade', h, h.face);
  }

  /** 仲間を指ではじいた向きへ避ける。オートの動きも予約した技もそのまま続く。 */
  private evade(h: Hero | undefined, x: number, depth: number) {
    const n = Math.hypot(x, depth);
    if (!h || !alive(h) || !this.valley || h.dash > 0 || !(n > 1e-3)) return;
    h.pending = undefined;
    if (this.holding === h.index) this.holding = -1;
    h.swipe = { x:h.x, depth:h.depth, z:h.z, at:this.time };
    h.dash = SWIPE_COOLDOWN * (h.def.id==='shino' ? unit(h)?.hookCostMult ?? 1 : 1); h.dashTime = DASH.duration; h.evade = DASH.invuln;
    h.dashX = x / n; h.dashDepth = depth / n;
    if (Math.abs(h.dashX) > .2) h.face = Math.sign(h.dashX);
    this.emit('evade', h, h.face);
  }

  /** 着弾した一撃ごとに判定。重なる予告円・同時回避・多段技で同じ回避を二重に数えない。 */
  perfectEvade(inside: (p:Pick<Body,'x'|'depth'|'z'>)=>boolean) {
    if (this.energy===undefined || this.rival || this.state!=='play') return false;
    let first: Hero | undefined;
    let latest=-Infinity;
    for (const h of this.heroes) {
      const s=h.swipe;
      if (!s || !alive(h) || h.evade<=0 || this.time-s.at>PERFECT_EVADE.window || !inside(s)) continue;
      if (s.at>latest) { first=h; latest=s.at; }
      h.swipe=undefined;
    }
    if (!first) return false;
    // 既存のコンボと溜め中の技を上書きしない。単独でもエネルギーは得られる。
    const until=this.time+ENERGY.combo.window;
    if (!this.tied || this.tied.until<this.time) this.tied={last:first.index,by:[first.index],count:1,until};
    else this.tied.until=Math.max(this.tied.until,until);
    const before=this.energy;
    this.gainEnergy(PERFECT_EVADE.energy);
    this.emit('perfect',first,Math.floor(this.energy)-Math.floor(before),'#72ffeb');
    return true;
  }

  private land(h: Hero) {
    const old = h.z;
    h.vz -= 1870 * DT;
    h.z += h.vz * DT;
    let floor = 0;
    if (h.vz <= 0) for (const p of this.route.ledges) {
      if (h.x >= p.x && h.x <= p.end && old >= p.z && h.z <= p.z) floor = Math.max(floor, p.z);
    }
    h.grounded = h.z <= floor;
    if (h.grounded) {
      if(old>floor && h.vz<0) this.powers.landed(h);
      h.z = floor; h.vz = 0;
    }
  }

  /** blow：これから出す攻撃1回の威力のめやす。防御に合う相手を選ぶのに使う */
  target(h: Hero, ranged: boolean, blow = h.def.power) {
    const focus=this.focus;
    if (focus?.kind==='foe' && this.enemies[focus.index].awake) return this.enemies[focus.index];
    let score = Infinity, target: Enemy | undefined;
    for (const e of this.enemies) {
      if (!alive(e) || !e.awake) continue;
      const d = near(h, e) + (e.x + 36 < h.x ? 100 : 0)
        + (!ranged && e.z > h.z + 85 ? 360 : 0) - (ranged && e.z > 0 ? 122 : 0)
        + this.styleBias(h, e) + this.armorBias(e, blow);
      if (d < score) { score = d; target = e; }
    }
    return target;
  }

  /** 弾かれる重装は後回し、貫けるなら先に。甲殻に大技を使うのは避ける（DECISIONS 721） */
  private armorBias(e: Enemy, blow: number) {
    const a = this.energy === undefined || e.fx.bare ? undefined : e.stats.armor;
    if (a?.kind === 'plate') return blow > a.value ? -220 : 400;
    return a?.kind === 'shell' && blow > 200 ? 260 : 0;
  }

  /** 作戦ごとの狙う相手の好み（小さいほど狙う） */
  private styleBias(h: Hero, e: Enemy) {
    switch (h.style) {
      case 'attack': return (e.hp / e.maxHp - 1) * 160;
      // 仲間に迫っている敵から止める。
      case 'guard': return Math.min(...this.heroes.filter(a => alive(a) && a !== h).map(a => near(a, e)), 400) * .5;
      default: return 0;
    }
  }

  /** 多段ヒットで、これから入ることが決まっているダメージの累計 */
  booked = 0;
  damageEvent(target: Hero | Enemy, n: number, critical: boolean, skill?: boolean, tone?: HitTone, impact?:SkillImpact) {
    this.events.push({ kind: 'number', n, color: '', ...raised(target, 0), damage: { target, critical, skill, tone, impact } });
  }

  /** 回復した量を緑の数字で出す */
  healEvent(target: Hero, n: number) {
    if (n > 0) this.events.push({ kind: 'mend', n, color: '', ...raised(target, 0), damage: { target, critical: false, tone: 'heal' } });
  }

  strike(e: Enemy, h: Hero, raw: number, strong = false, by?: number[], move?:ValleyMove, head=false, tone?:HitTone) {
    if (this.guardFrom !== undefined && alive(e)) raw *= this.guarded(e, this.guardFrom);
    if (!alive(e) || this.state!=='play' || this.choosing) return;
    const gear = h.def.gear;
    // 眠り・弱点の印はこの一撃で消えるので、命中処理より前に判定する。
    const status = gear?.status && this.powers.debuffs(e) > 0 ? gear.status : 0;
    raw=this.powers.damageFor(h,e,raw,move,head);
    if(raw<=0) return;
    const tie = !by?.length && h.tie && h.tie.move === move && this.time < h.tie.until ? h.tie : undefined;
    if (tie) { raw *= tie.mult; by = tie.by; }
    const tuned = move && h.fx.tuned?.move === move && this.time < h.fx.tuned.until ? h.fx.tuned : undefined;
    if (tuned) raw *= tuned.mult;
    raw *= STYLES[h.style].deal * (this.bonus?.power ?? 1) * (move && move !== normal(h) ? this.bonus?.skill ?? 1 : 1);
    const crit = this.random.next() < BASE_CRIT_RATE + (gear?.critRate ?? 0);
    // 飛んでいる間に変身が解けても、変身中に撃った通常攻撃には通常攻撃の補正が乗る。
    const basic = move === h.def.kit?.moves[0] || move === h.def.kit?.form;
    const direct = move ? (basic ? gear?.basicDmg : gear?.skillDmg) ?? 0 : 0;
    const bonus = status + direct + (h.hp >= h.maxHp*GEAR_HEALTHY_HP ? gear?.healthy ?? 0 : 0)
      + (by?.length ? gear?.chainDmg ?? 0 : 0) + (e.boss ? gear?.boss ?? 0 : 0) + (h.hp <= h.maxHp*GEAR_LOW_HP ? gear?.lowAtk ?? 0 : 0)
      + (distance(h,e) > 300 ? gear?.far ?? 0 : distance(h,e) < 135 ? gear?.near ?? 0 : 0);
    const full = Math.round(raw * (1+e.vuln) * (e.broken > 0 ? OMEN_RULE.weak : 1) * (1+bonus) * (1 + (this.level - 1) * .085) * (crit ? 1.6 + (gear?.critDmg ?? 0) : 1));
    const skill = this.energy !== undefined && !!move && move !== normal(h);
    const armor = this.energy === undefined || ((tuned?.pierce || this.pure || e.fx.bare) && e.stats.armor?.kind !== 'shell') ? undefined : e.stats.armor;
    if (armor?.kind === 'shell') {
      // 散弾のように同じ瞬間に当たる弾は、何発でも1回と数える。
      if (this.time - (e.shellHit[h.index] ?? -1) < ARMOR.sameHit[skill ? 1 : 0]) return;
      e.shellHit[h.index] = this.time;
    }
    if (skill) { this.omens.hit(e, h, move, full); this.mids.hit(e, h, move, full); }
    const amount = throughArmor(armor, full, (skill ? energyOf(h.def.id, move).hits * (tuned?.hits ?? 1) : this.energy !== undefined ? ENERGY.basic.shell : 1) * (e.fx.bare ? QUIRK.crack.hits : 1));
    if (!amount) {
      // 重装に弾かれた：弱体の印は使わずに残す（DECISIONS 721）。
      e.hit = .05;
      this.damageEvent(e, 0, false, this.energy === undefined ? undefined : skill);
      return;
    }
    // 多段ヒット：守りと会心は合計で決め、ダメージだけを分けて入れる（DECISIONS 756）。
    const parts = skill ? splitHits(amount, hitsOf(h.def.id, move.w.id)) : [amount];
    // 技の見た目を着弾に結びつける。飛行中の交代や別の技の割り込みにも影響されない。
    const impact=skill && move && !basic ? {art:move.art,color:move.color,technique:move.w.id} : undefined;
    const o = { impact, bright:crit||head, head, skill:this.energy === undefined ? undefined : skill, strong, by, tie, tuned, tone, bloom:!!move?.w.warhead.bloom };
    if (parts.length === 1) { this.deal(e, h, amount, o); return; }
    const before = h.damage, left = Math.max(0, Math.min(e.hp, amount) - parts[0]);
    // 会心の星は、重い最後の1発だけに出す
    this.deal(e, h, parts[0], { ...o, bright:false }, amount);
    parts.slice(1).forEach((n, i) => this.powers.after(MULTI.gap * (i + 1), () => {
      if (!alive(e) || this.state !== 'play' || this.choosing) return;
      this.emit('spark', { x:e.x, depth:e.depth, z:middle(e) }, 60);
      this.deal(e, h, n, { ...o, impact:undefined, bright:o.bright && i === parts.length - 2, tie:undefined, bloom:true });
    }));
    // 吸収など、与えたダメージから決まる効果は、これから入る分も先に数える。対戦は相手の守りを通った割合で見積もる
    this.booked += this.rival ? (h.damage - before) / parts[0] * (amount - parts[0]) : left;
  }

  /** 守りを通ったダメージを、敵のHPに入れる。whole は多段の合計 */
  private deal(e: Enemy, h: Hero, amount: number, o: Blow, whole = amount) {
    const { by, tie, tuned, strong } = o;
    if (this.rival) { this.duelHit(this.rival, e, h, amount, o, whole / amount); return; }
    if (!o.bloom) e.vuln=0;
    const full = Math.min(e.hp, whole);
    const actual=Math.min(e.hp, amount);
    h.damage += actual;
    // 従来の貢献度と同じく、残HPを超えた分を除き、端数は先に通った仲間へ。
    if(by?.length) by.forEach((i,k)=>{
      this.heroes[i].chainDamage+=Math.floor(actual/by.length)+(k<actual%by.length ? 1 : 0);
    });
    e.hp = Math.max(0, e.hp - amount);
    e.hit = .105;
    if (!e.boss && !e.mid) e.knock = h.face * (strong ? 240 : 72);
    this.chain = 2;
    this.best = Math.max(this.best, ++this.combo);
    this.damageEvent(e, amount, o.bright, o.skill, o.tone, o.impact);
    if (tie) this.links.touch(tie, h, e, full);
    if (alive(e)) return;
    e.tell = 0;
    this.powers.slain(e,h);
    if (tuned) this.quirk(this.heroes[tuned.by], QUIRK.mod.gain);
    e.killer = h.index; e.killerHero=h.def.id;
    this.kills++; h.kills++;
    if (this.stage) {
      if (e.boss) { this.warning=0; this.boss=undefined; }
      if (this.kills === this.enemies.length) this.state = 'won';
      return;
    }
    this.xp += e.stats.exp;
    const gold = e.boss ? 75 : this.random.int(2, 6);
    this.coins += gold;
    this.emit('coin', e, gold);
    if (this.xp >= this.goal) {
      this.xp -= this.goal;
      this.goal += 38;
      this.level++;
      for (const hero of this.heroes) if (alive(hero)) {
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * .13));
        this.emit('holy', hero, 125);
      }
      this.emit('level', h, this.level);
    }
    if (e.boss) {
      this.boss = undefined;
      for (const member of this.heroes) member.pending = undefined;
      this.impacts.length = 0;
      this.links.clear(); this.powers.clear();
      this.warning = 0;
      this.gate++;
      this.shots.length = 0;
      if (this.gate === GATES.length) { this.state = 'won'; return; }
      for (const hero of this.heroes) {
        hero.dead = 0;
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * .45));
        hero.skill = 0;
      }
      this.choosing = 6;
    }
  }

  private hurt(h: Hero, value: number, source?: Enemy, head = false, by?: Downed) {
    if (by && h.hp) h.lastHit = by;
    // 予告の無いふつうの攻撃は、1発で受ける量に上限を付ける。打たれ弱い英雄が一瞬で倒れないように（DECISIONS 745）
    if (this.stage && by && PLAIN_HITS.has(by.how)) value = Math.min(value, h.maxHp*TOUGH.cap);
    if(h.def.kit) {this.powers.damage([h],value,source,head);return;}
    if (!alive(h) || h.evade > 0 || h.hit > 0 || this.state !== 'play') return;
    if (by) h.lastHit = by;
    const defense = h.hp <= h.maxHp*GEAR_LOW_HP ? 1-(h.def.gear?.lowDef ?? 0) : 1;
    const incoming = Math.round(value * defense * (h.def.armor ?? 1) * STYLES[h.style].take * (this.perk === 2 ? .6 : 1));
    const guard = this.heroes.find(ally => alive(ally) && ally.shield > 0 && distance(ally,h) <= 290);
    const covered = guard ? Math.round(incoming*.55) : 0;
    if (guard) guard.prevented += covered;
    this.loseHp(h,incoming-covered);
  }

  loseHp(h:Hero,loss:number) {
    if(!h.hp || this.state!=='play') return;
    const amount=Math.min(h.hp,Math.max(0,Math.round(loss)));
    h.hurt += amount;
    h.hp -= amount;
    if (!h.hp) {
      h.pending = undefined; h.order = undefined; h.charge = undefined;
      if (this.holding === h.index) this.holding = -1;
      h.downBy = h.lastHit;
      if (h.downBy) this.events.push({ kind:'down', x:h.x, depth:h.depth, z:0, n:0, color:'#fff', down:{ hero:h.index, by:h.downBy } });
    }
    h.hit = .23;
    this.damageEvent(h, amount, false);
    if (!alive(h) && this.hero === h) {
      const next = this.heroes.find(alive);
      if (!next) this.state = 'lost';
      else {
        const controlled = this.manual;
        this.select(next.index);
        this.manual = controlled;
      }
    }
  }

  fire(from: Point, to: Point, owner: number, kind: Shot['kind'], power: number, speed: number, duration?: number, move?:ValleyMove, shooter?:Hero) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const dd = gap(to, from);
    const f = speed / (Math.hypot(dx, dz, dd) || 1);
    // 連鎖は手動の一撃と手動の技だけ（DECISIONS 717）。オートの弾にも技の効果は付く。
    const flight=this.valley && owner>=0 ? this.links.flight(shooter??this.heroes[owner],from,power,move?.w.warhead.blastRadius??(kind==='bolt'?76:0),move) : undefined;
    const shot:Shot={ ...from, flight, depth: from.depth ?? 0, vx: dx * f, vz: dz * f, vd: dd * f, owner, kind, time: duration ?? 1.28, limited: duration !== undefined, power, hit: [] };
    if(shooter && shooter!==this.heroes[owner]) shot.releasedBy=shooter;
    this.shots.push(shot);
    return shot;
  }

  /** ground：地面での爆発。空を飛ぶ敵には届かない（DECISIONS 717） */
  area(at: Point, radius: number, h: Hero, power: number, strong: boolean, move?:ValleyMove, ground = false, after?:(e:Enemy)=>void) {
    const inside = (e:Enemy) => alive(e) && (e.awake || this.valley) && (!ground || e.air<=40)
      && Math.hypot(e.x-at.x,ground ? 0 : middle(e)-at.z,gap(at,e)) < radius+e.stats.radius;
    const crowd=move?.w.airstrike && unit(h)?.crowdBlast;
    if(crowd) {
      const n=this.enemies.filter(inside).length;
      if(n>=2) power*=crowd[Math.min(2,n-2)];
    }
    for (const e of this.enemies) {
      if (inside(e)) {
        this.wake(e);
        this.strike(e, h, power, strong, undefined, move);
        if(e.hp>0) after?.(e);
      }
    }
  }

  // 指を離すまで着弾点を修正。タップなら最寄りを狙う。
  aim(h: Hero, at?: Point, slot?:number): Point {
    if(h.def.kit) return this.powers.aim(h,slot??h.def.kit.moves.length-1,at);
    const e = this.target(h, true);
    const spot = at ?? (e ? raised(e, e.stats.radius) : { x: h.x + h.face * 300, z: h.z + 36, depth: h.depth });
    if (['heal','shield','rally','burst'].includes(h.def.art)) return raised(h,0);
    const reach = h.def.art === 'cut' ? 340 : 635;
    if (this.valley) {
      const frac = Math.min(1, reach / (distance(spot, h) || 1));
      return {
        x: clamp(h.x + (spot.x - h.x) * frac, 36, this.edge + 85),
        depth: clamp(h.depth + gap(spot, h) * frac, VALLEY.front, VALLEY.back),
        z: 34,
      };
    }
    return { x: clamp(spot.x, Math.max(40, h.x - reach), Math.min(this.edge + 85, h.x + reach)), z: clamp(spot.z, 0, 342) };
  }

  skill(h = this.hero, at?: Point, slot?:number, foe?: Enemy) {
    if(h.def.kit) { this.powers.cast(h,slot??h.def.kit.moves.length-1,at,foe); return; }
    if (h.skill > 0 || !alive(h) || this.state !== 'play') return;
    h.pending = undefined;
    const to = this.aim(h, at), from = raised(h, 40);
    h.face = Math.sign(to.x - h.x) || h.face;
    h.skill = h.def.cd * (this.perk === 1 ? .6 : 1);
    h.skills++;
    h.swing = .44; h.casting = true; h.cooldown = .34;
    const scale = (h.def.skillScale ?? 1) * (h.buff || h.encore ? 1.3 : 1);
    h.encore=false;
    const heal = (ally: Hero, n: number) => {
      if (!alive(ally)) return;
      const count = Math.min(ally.maxHp-ally.hp,Math.round(n * (1+(ally.def.gear?.healRecv ?? 0))));
      ally.hp += count; h.healed += count; this.healEvent(ally, count);
      this.emit('holy',ally,116,h.def.color,undefined,h.def.art);
    };
    if (h.def.art==='heal') {
      for (const ally of this.heroes) heal(ally,185*scale);
    } else if (h.def.art==='shield') {
      h.shield=3.6;
      this.emit('holy',h,188,h.def.color,undefined,'shield');
      this.area(from,192,h,104*scale,true);
    } else if (h.def.art==='rally') {
      for (const ally of this.heroes) if (alive(ally)) {
        ally.buff=4;
        heal(ally,72*scale);
      }
    } else if (h.def.art==='burst') {
      this.emit('blast',h,335);
      this.area(from,335,h,225*scale,true);
    } else if (h.def.art==='frost' || h.def.art==='drain') {
      const before = h.damage;
      this.emit('magic',to,320,h.def.color,from,h.def.art);
      if (h.def.art==='frost') for (const e of this.enemies) {
        if (alive(e) && e.awake && !e.boss && distance(e,to)<=180+e.stats.radius) e.frozen=1.8;
      }
      this.area(to,180,h,165*scale,false);
      if (h.def.art==='drain') heal(h,(h.damage-before)*.28);
    } else if (h.def.art === 'cut') {
      const x = clamp(to.x + 55 * h.face, Math.max(40, this.travel - 440), this.edge + 85);
      this.emit('cut', { ...to, x }, 0, '#ff4d8d', from, 'cut');
      h.evade = .34;
      for (const e of this.enemies) {
        if (!alive(e) || !e.awake) continue;
        const dx = x - from.x, dz = to.z - from.z, dd = gap(to, from);
        const t = clamp(((e.x - from.x) * dx + (middle(e) - from.z) * dz + gap(e, from) * dd) / (dx * dx + dz * dz + dd * dd || 1), 0, 1);
        if (Math.hypot(e.x - from.x - t * dx, middle(e) - from.z - t * dz, gap(e, from) - t * dd) < 98 + e.stats.radius) this.strike(e, h, 220*scale, true);
      }
      // 大型の敵は通り抜けたあと元の側に戻り、絵が重なるのを避ける。
      if (!this.boss || Math.abs(x - this.boss.x) > 132) {
        h.x = x; h.z = this.valley ? 0 : Math.max(0, to.z - 32); h.vz = 0; h.depth = to.depth ?? 0;
      }
      this.emit('moon', h, 168);
    } else if (h.def.art === 'fan') {
      const angle = Math.atan2(this.valley ? gap(to, from) : to.z - from.z, to.x - from.x);
      for (const d of [-.24, -.12, 0, .12, .24]) {
        const ray = this.valley
          ? { x: from.x + Math.cos(angle + d), depth: h.depth + Math.sin(angle + d), z: from.z + (to.z - from.z) / Math.max(60, distance(from, to)) }
          : { x: from.x + Math.cos(angle + d), z: from.z + Math.sin(angle + d) };
        this.fire(from, ray, h.index, 'wind', 78*scale, 810);
      }
      this.emit('spark', from, 94,h.def.color,undefined,'fan');
    } else {
      this.impacts.push({ ...to, z:this.valley ? 0 : to.z, delay: .42, radius: 185, power: 275*scale, owner: h.index });
    }
  }

  private attack(h: Hero, target?: Enemy, draw?: DrawnAttack) {
    const manual = !!draw && !draw.auto;
    if(h.def.kit) {
      // 手動の引き撃ちは自分の待ち時間（recover）で撃てる。オートの間隔とは別（DECISIONS 717）。
      if (manual) { h.recover = draw!.recovery; if (h.wait[0] > 0) h.wait[0] = 0; }
      this.manualNow = manual;
      if (basicKind(h) === 'slash') this.guardFrom = h.x;
      const before = h.cooldown;
      this.powers.basic(h,target,draw);
      if (manual) h.cooldown = Math.max(before, .6);
      this.manualNow = false; this.guardFrom = undefined;
      return;
    }
    const cfg = h.def;
    this.manualNow = manual;
    if (manual) {
      h.recover = draw!.recovery;
      h.cooldown = Math.max(h.cooldown, .6);
    } else h.cooldown = cfg.interval;
    h.swing = Math.min(manual ? h.recover : h.cooldown,.29); h.casting = false;
    const base = draw ? draw.damage : cfg.power * (this.valley ? PACE.autoDamage : 1);
    const power = base * (h.buff || h.encore ? 1.3 : 1) * (this.perk === 0 ? 1.4 : 1);
    h.encore=false;
    const from = raised(h,37);
    if (draw) {
      const {to, strength, duration} = draw;
      h.face = Math.sign(to.x - h.x) || h.face;
      if (draw.kind === 'slash') {
        this.emit('cut', { ...to, z:37 }, 0, cfg.color, from);
        const targets=this.enemies.filter(e=>alive(e) && inSlash(draw,e));
        for (const e of targets) this.wake(e);
        this.guardFrom = h.x;
        if (manual) this.links.slash(h,draw,power,targets);
        else for (const e of targets) this.strike(e,h,power);
        this.guardFrom = undefined;
        h.x = to.x; h.depth = to.depth; h.z = h.vz = 0; h.grounded = true;
        pushOut(this.terrain,h,18);
      } else if (draw.kind === 'bullet') {
        this.fire(from,to,h.index,'bullet',power,Math.hypot(to.x-from.x,to.depth-(from.depth ?? 0))/Math.max(.05,duration),duration);
        this.emit('spark',from,48+strength*30);
      } else {
        this.impacts.push({ ...to, owner:h.index, delay:duration, power, radius:draw.radius, orb:draw,
          flight:manual ? this.links.flight(h,from,power,draw.radius) : undefined });
        if (draw.kind === 'arrow') this.emit('spark',from,40+strength*24);
      }
      this.manualNow = false;
      return;
    }
    this.manualNow = false;
    if (cfg.basic === 'slash') {
      this.emit('slash', { ...from, x: h.x + h.face * 74 }, 160);
      for (const e of this.enemies) {
        const d = (e.x - h.x) * h.face;
        if (alive(e) && (e.awake || this.valley) && d >= -35 && distance(h, e) <= cfg.reach + e.stats.radius && Math.abs(middle(e) - from.z) < 65 + e.stats.radius) {
          this.wake(e);
          this.guardFrom = h.x;
          this.strike(e, h, power);
          this.guardFrom = undefined;
        }
      }
    } else {
      const to = target ? raised(target, target.stats.radius) : { x: h.x + h.face * 360, z: from.z, depth: h.depth };
      this.fire(from, to, h.index, cfg.basic === 'arrow' ? 'arrow' : cfg.basic === 'bullet' ? 'bullet' : 'bolt', power, cfg.basic === 'orb' ? 590 : 790);
    }
  }

  /** 盾持ちは正面からの直進・近接を大きく減らす。山なり（上から）と背後からは通る（DECISIONS 717）。 */
  private guarded(e: Enemy, fromX: number) {
    if (e.stats.ai !== 'shield' || !this.valley) return 1;
    const front = Math.sign(fromX - e.x) === e.face || Math.abs(fromX - e.x) < 8;
    if (!front) return 1;
    this.emit('guard', raised(e, e.stats.radius), 0, '#bfe6ff');
    return .25;
  }

  /** 眠っている敵も、当てれば起きる。遠くから先に撃てる（視界を広げたとき）。 */
  private wake(e: Enemy) {
    if (e.awake || !alive(e)) return;
    e.awake = true;
    // 地点の敵は、1体が気づいたら全員で向かってくる
    if (this.stops.length) for (const o of this.enemies) this.wake(o);
    if (e.mid) this.mids.wake(e);
    if (e.boss) {
      this.boss = e; this.nextWarning = BOSS_GAP.first;
      this.emit('boss', e, this.gate);
    }
  }

  /** オートの一撃。山なりは敵の動きを先読みし、少しだけぶれる（人が狙うくらいの精度）。 */
  private autoShot(h: Hero, target: Enemy) {
    const kind = h.def.basic;
    // 旧引き撃ちでは手動と同じ最小射程を保つ。共有エネルギー戦では足元も狙う。
    const closeAim = this.energy!==undefined;
    const lift = liftAt(this.terrain, h);
    let aimAt: Point = { x: target.x, depth: target.depth, z: 0 };
    let flat = distance(aimAt, h);
    if (isArc(kind)) {
      // 2回の先読みで着弾時刻の位置へ。
      for (let i = 0; i < 2; i++) {
        const plan = planBasic(h, Math.atan2((aimAt.depth ?? 0)-h.depth, aimAt.x-h.x), powerFor(h, flat), this.travel, this.edge, this.terrain, closeAim ? flat : undefined);
        aimAt = { x: target.x + target.vx*plan.duration, depth: target.depth + target.vd*plan.duration, z: 0 };
        flat = flatRange(kind,distance(aimAt,h),lift-liftAt(this.terrain,aimAt)+h.z+37);
      }
    }
    const angle = Math.atan2((aimAt.depth ?? 0)-h.depth, aimAt.x-h.x) + this.random.range(-.05,.05);
    const power = powerFor(h, flat) * this.random.range(.94,1.06);
    const plan = planBasic(h, angle, power, this.travel, this.edge, this.terrain, closeAim ? flat : undefined);
    plan.auto = true;
    plan.damage = h.def.power * PACE.autoDamage;
    this.attack(h, target, plan);
  }

  private updateHero(h: Hero, lead: number) {
    tick(h);
    if (!alive(h)) return;
    // 対戦：相手がこの英雄に掛けた効果
    const held = this.rival?.enemies[h.index];
    if (held && (held.fling || held.frozen > 0 || held.fx.sleep > 0)) { h.cooldown += DT; h.dashTime = 0; h.mvx = h.mvd = 0; return; }
    if (held?.slow) h.cooldown += DT * held.slow * .5;
    h.skill = Math.max(0, h.skill - DT);
    for(let i=0;i<h.wait.length;i++) h.wait[i]=Math.max(0,h.wait[i]-DT);
    h.evade = Math.max(0, h.evade - DT);
    if (h.swipe && this.time-h.swipe.at>PERFECT_EVADE.window) h.swipe=undefined;
    h.dash = Math.max(0, h.dash - DT);
    h.shield = Math.max(0,h.shield-DT);
    h.buff = Math.max(0,h.buff-DT);
    h.recover = Math.max(0,h.recover-DT);
    if (h.charge) {
      h.charge.left -= DT;
      if (h.charge.left <= 0) this.powers.release(h);
      else if (h.dashTime <= 0) { this.land(h); return; }
      if (this.choosing || this.state !== 'play') return;
    }
    if (h.pending) {
      // 発射まで足元を動かさない。オートの行動で引いた一撃を上書きしない。
      this.land(h);
      if (h.recover <= 0) {
        const draw = h.pending;
        h.pending = undefined;
        this.attack(h,undefined,draw.angle === undefined || draw.power === undefined ? draw : planBasic(h,draw.angle,draw.power,this.travel,this.edge,this.terrain));
      }
      return;
    }
    // 狙っている英雄は足を止め、オートの攻撃もしない（DECISIONS 717）。
    if (h.index === this.holding) { this.land(h); return; }
    const controlled = this.manual && h === this.hero;
    const target = this.target(h, basicKind(h) !== 'slash');
    const cfg = h.def;
    const range = target ? distance(target, h) - target.stats.radius : Infinity;
    const inRange = target && range < (h.form?145:cfg.reach) && (basicKind(h) !== 'slash' || Math.abs(middle(target) - h.z - 37) < 60 + target.stats.radius);
    const chase = this.runOrder(h);
    if (this.choosing || this.state !== 'play') return;
    if (!controlled && h.style === 'range') this.slip(h);
    let move = 0;
    if (controlled) {
      move = this.axis;
      if ((this.attacking || this.queuedAttack > 0) && h.cooldown <= 0) {
        this.queuedAttack = 0;
        if (target && !move) h.face = Math.sign(target.x - h.x) || 1;
        const ahead = target && (!move || (target.x - h.x) * move > 0) ? target : undefined;
        if (this.valley && h.def.basic !== 'slash' && ahead) this.autoShot(h, ahead);
        else this.attack(h, ahead);
      }
    } else {
      // 戦列だけを入れ替え、操作ボタン・経験値は編成順に固定する。
      const order = (a: Hero) => (this.stage ? battleOrder(a) : a.index) + STYLES[a.style].rank;
      const offset = this.heroes.filter(ally => alive(ally) && order(ally) < order(h)).length * 110;
      const goal = Math.min(this.edge, lead + (offset ? 0 : h.style === 'attack' ? 80 : 40) - offset, this.manual ? this.hero.x + 350 : Infinity);
      if (target) h.face = Math.sign(target.x - h.x) || 1;
      if (!this.valley) {
        if (this.warning > .23 && this.warning < .43 && this.sweep) this.jump(h);
        if (basicKind(h) === 'slash' && target && target.z - h.z > 78 && range < 135 && target.z <= h.z + 180) this.jump(h);
      }
      const needsHeal = cfg.art==='heal' && this.heroes.some(a=>alive(a) && a.hp < a.maxHp*.83);
      const group = () => this.enemies.filter(e => e.awake && alive(e) && Math.abs(e.x - target!.x) < 250).length >= (this.stage ? 2 : 3);
      if (h.def.kit ? this.skillAuto && this.powers.auto(h,target,range) : this.skillAuto && h.skill <= 0 && h.swing <= 0 && (needsHeal ||
         (target && cfg.art!=='heal' && range < (cfg.basic==='slash' ? 254 : cfg.art==='burst' ? 310 : 454) &&
          (target.boss || group() || (this.stage && this.kills+1===this.enemies.length))))) {
        if(!h.def.kit) this.skill(h);
      } else if (inRange && !this.heroes.some(a => a.charge) && h.cooldown <= 0 && h.recover <= 0 && !(h.wait[0] > 0) && (!h.def.kit || h.swing<=0)) {
        // 直進の弾は岩で止まるので、射線が通るまで撃たずに位置を変える。
        const clear = !this.valley || basicKind(h) !== 'bullet' || !lineBlocked(this.terrain,
          { x:h.x, depth:h.depth, z:liftAt(this.terrain,h)+37 }, { x:target.x, depth:target.depth, z:liftAt(this.terrain,target)+37 });
        if (this.valley && basicKind(h) !== 'slash') { if (clear) this.autoShot(h, target); }
        else this.attack(h, target);
      }
      // 通常攻撃を弾く重装には、おまかせの技が届く所まで寄る。離れて止まると誰も倒せない（DECISIONS 733）。
      const plate = this.energy !== undefined && target?.stats.armor?.kind === 'plate' && !target.fx.bare ? target.stats.armor.value : 0;
      const shy = plate >= h.def.power && range > 440;
      if (this.stage && target && (!inRange || shy) && target.x < h.x-30) move=-1;
      else if (shy && target && target.x > h.x+30) move=1;
      else if (this.boss && offset && h.x > goal + 60) move = -1;
      else if (inRange && (this.rival || basicKind(h) === 'slash' || h.x >= goal - 18)) move = 0;
      else if (h.x < goal - 3) move = 1;
      else if (target && !inRange && h.x < target.x && h.x < lead && (!this.manual || h.x < this.hero.x + 345)) move = 1;
    }
    const wasDashing = h.dashTime > 0;
    h.dashTime=Math.max(0,h.dashTime-DT);
    const dashing = h.dashTime>0;
    if (move && h.swing === 0 && !dashing) h.face = Math.sign(move);
    const speed = (controlled ? 290 : h.x < lead - 260 ? 282 : 194) * (this.going ? AREA.run : 1) * (cfg.speed ?? 1)*(this.powers.inside(h,'bridge')?1.4:1)*(1 - (held?.slow ?? 0));
    if (this.valley) {
      const rank = this.stage ? this.heroes.filter(a=>battleOrder(a)+STYLES[a.style].rank<battleOrder(h)+STYLES[h.style].rank).length : h.index;
      const lane = target && (basicKind(h) === 'slash' || (h.x > target.x - 120 && !inRange)) ? target.depth : VALLEY.formation[rank];
      const forward = controlled ? this.depthAxis : clamp((lane - h.depth) / 28, -1, 1);
      const pace = speed / Math.max(1, Math.hypot(move, forward));
      let mx = dashing ? 810 * h.dashX : move * pace, md = dashing ? 810 * h.dashDepth : forward * pace;
      if (!controlled && !dashing) {
        // 指示された技が届く所まで寄る。「遠くから」は近い敵から離れる（DECISIONS 721）。
        const focus=this.focus;
        const pursue=focus?.kind==='foe' && target===this.enemies[focus.index] && !inRange ? target : undefined;
        const go = chase ? { x:chase.x-h.x, d:chase.depth-h.depth }
          : (h.style === 'range' ? this.retreat(h) : undefined) ?? (pursue && {x:pursue.x-h.x,d:pursue.depth-h.depth});
        const n = go && Math.hypot(go.x, go.d);
        if (go && n) { mx = go.x / n * pace; md = go.d / n * pace; move = Math.sign(go.x); }
      }
      // 薙ぎ払いも予告円の外へ退避。間に合わない時はスワイプの無敵時間でかわす。
      if (!controlled && !dashing && this.warning > 0) {
        const r = (this.sweep ? VALLEY.sweep : this.flameRadius) + 26;
        const m = this.marks.find(p => distance(p, h) < r);
        if (m) {
          let ex = h.x - m.x, ed = h.depth - (m.depth ?? 0);
          if (this.sweep) {
            // 大円は奥行きの端まで達する。ボスの真横や画面端でも左右へ抜ける。
            const side = Math.sign(ex) || -h.face;
            const left = Math.max(36, this.travel - 520);
            ex = m.x + r > this.edge + 85 ? -1 : m.x - r < left ? 1 : side;
            ed = 0;
            move = ex;
          } else if (Math.hypot(ex, ed) < 4) { ex = 0; ed = h.depth > 0 ? -1 : 1; }
          const n = Math.hypot(ex, ed);
          mx = ex / n * pace * 1.15; md = ed / n * pace * 1.15;
        }
      }
      // 中ボスの予告と毒の床からも出る（DECISIONS 730）。
      const out = !controlled && !dashing ? this.mids.escape(h) : undefined;
      if (out) { mx = out.x * pace * 1.15; md = out.d * pace * 1.15; }
      if (held && held.fx.root > 0 && !dashing) mx = md = 0;
      if (!controlled && !dashing && (mx || md)) {
        const n = Math.hypot(mx, md), d = steer(this.terrain, h, mx / n, md / n, 18);
        mx = d.dx * n; md = d.dd * n;
      }
      if (dashing) { h.mvx = mx; h.mvd = md; }
      else {
        // 動き出しは少しためて、止まるときは少し滑る。
        const k = Math.min(1, DT * (mx || md ? 10 : 13));
        h.mvx += (mx - h.mvx) * k; h.mvd += (md - h.mvd) * k;
      }
      h.x += h.mvx * DT;
      h.depth = clamp(h.depth + h.mvd * DT, VALLEY.front, VALLEY.back);
      pushOut(this.terrain, h, 18);
      h.walking = !!move || Math.abs(forward) > .12;
    } else {
      h.walking = !!move;
      h.x += (dashing ? 810 * h.face : move * speed) * DT;
    }
    h.x = clamp(h.x, Math.max(36, this.travel - 520), this.edge + 85);
    this.land(h);
    // ジークの衝撃波は、見下ろしでは回避の終わりに一度だけ発生する。
    if (this.valley && wasDashing && !dashing) this.powers.landed(h);
  }

  /** 英雄の癖でエネルギーを得る。画面で誰のおかげか見せる */
  /** いまのダメージは、重装と厚皮を無視する（ミアズマの毒。DECISIONS 736） */
  pure = false;
  quirk(h: Hero, n: number) {
    if (this.energy === undefined || n <= 0) return;
    // 端数はためておき、1たまるごとに増やす（画面の「＋1」と実際の増え方を揃える）。
    h.saved += n;
    const whole = Math.floor(h.saved + 1e-6);
    if (!whole) return;
    h.saved -= whole;
    h.gained += whole;
    this.gainEnergy(whole);
    this.emit('energy', h, whole, '#ffe15c', h);
    this.events[this.events.length - 1].helper = h.index;
  }
  gainEnergy(n: number) { if (this.energy !== undefined) this.energy = Math.min(ENERGY.max, this.energy + n); }

  targetOf(target: SkillTarget) {
    const b = target.kind === 'foe' ? this.enemies[target.index] : this.heroes[target.index];
    return b && alive(b) ? b : undefined;
  }

  /** 指示された技を、使えるようになり次第出す。届かない間は寄る相手を返す（DECISIONS 721）。 */
  private runOrder(h: Hero): Enemy | Hero | undefined {
    const o = h.order;
    if (!o) return;
    const chosen = o.target && this.targetOf(o.target);
    if (o.target && !chosen) { h.order = undefined; return; }
    if (h.swing > 0 || this.powers.reason(h, o.slot)) return;
    if (this.energy !== undefined) {
      // 先に指示された技の分は残しておく（後から押した安い技に使われ続けないように）。
      const kept = this.heroes.reduce((n, a) => n + (a !== h && a.order && a.order.turn < o.turn && !this.powers.reason(a, a.order.slot) ? this.powers.price(a, a.order.slot) : 0), 0);
      if (this.energy < this.powers.price(h, o.slot) + kept) return;
    }
    let at = o.at, foe: Enemy | undefined;
    const reach = this.powers.reachOf(h, o.slot);
    if (chosen) {
      if ('stats' in chosen) {
        if (!chosen.awake || distance(chosen,h) - chosen.stats.radius > reach) return chosen;
        foe = chosen;
      } else if (distance(chosen,h) > this.powers.aidReach(h, o.slot)) return chosen;
      at = raised(chosen, 34);
    } else if (!at && reach !== Infinity) {
      const target = this.target(h, true, this.powers.blow(h, o.slot));
      if (!target) return;
      if (distance(target, h) - target.stats.radius > reach) return target;
      at = raised(target, 34); foe = target;
    }
    h.order = undefined;
    this.manualNow = true;
    this.skill(h, at, o.slot, foe);
    if (o.target && at) this.powers.pick(h, at, foe ? o.target.index : undefined, foe ? undefined : o.target.index);
    this.manualNow = false;
  }

  /** 「遠くから」：近すぎる敵の反対へ。近接の英雄は次の一撃の用意ができるまで離れる。 */
  private retreat(h: Hero) {
    const melee = basicKind(h) === 'slash';
    if (melee && h.cooldown < .5) return;
    const r = melee ? STYLE_FX.range.melee : STYLE_FX.range.ranged;
    let x = 0, d = 0;
    for (const e of this.enemies) {
      if (!alive(e) || !e.awake) continue;
      const n = distance(e, h) - e.stats.radius;
      if (n >= r) continue;
      const w = (r - n) / (distance(e, h) || 1);
      x += (h.x - e.x) * w; d += (h.depth - e.depth) * w;
    }
    // 画面の端に追い詰められたら奥か手前へ抜ける。
    if (x < 0 && h.x < Math.max(36, this.travel - 520) + 30) { x = 0; d = h.depth > 0 ? -1 : 1; }
    return x || d ? { x, d } : undefined;
  }

  /** 「遠くから」：落ちてくる弾・突進・ボスの技を、当たる直前に回避する。 */
  private slip(h: Hero) {
    if (h.dash > 0 || h.evade > 0 || !this.valley) return;
    const lob = this.lobs.find(l => l.duration - l.time < .22 && distance(h, l.to) < l.radius + 20);
    const rush = this.enemies.find(e => alive(e) && e.rush > 0 && distance(e, h) < e.stats.radius + 95);
    const boss = this.boss && this.warning > 0 && this.warning < .2 &&
      (this.sweep ? distance(this.boss, h) < VALLEY.sweep : this.marks.some(m => distance(m, h) < this.flameRadius + 20)) ? this.boss : undefined;
    const from = lob?.to ?? rush ?? boss;
    if (!from) return;
    let dx = h.x - from.x, dd = h.depth - (from.depth ?? 0);
    if (rush) { dx = -rush.rushDepth; dd = rush.rushX; if (h.depth + dd * 100 > VALLEY.back || h.depth + dd * 100 < VALLEY.front) { dx = -dx; dd = -dd; } }
    const n = Math.hypot(dx, dd);
    h.dash = STYLE_FX.range.dodge;
    h.dashTime = DASH.duration; h.evade = DASH.invuln;
    h.dashX = n > 1e-3 ? dx / n : -h.face; h.dashDepth = n > 1e-3 ? dd / n : 0;
    this.emit('evade', h, h.face);
  }

  /** 予告開始時に固定する。予告とダメージで同じ円の集合を使い、重なっても一度だけ当たる。 */
  private bossMarks(e: Enemy): Point[] {
    const team = this.heroes.filter(alive);
    const mark = (p: Point, dx = 0, dd = 0) => ({ x:p.x+dx, depth:(p.depth ?? 0)+dd, z:0 });
    if (this.sweep) return [mark(e)];
    const rain = team.map(h=>mark(h));
    if (!this.stage) return rain;
    const front = team.reduce((a,b)=>distance(a,e)<distance(b,e) ? a : b);
    const rear = team.reduce((a,b)=>distance(a,e)>distance(b,e) ? a : b);
    const weak = team.reduce((a,b)=>a.hp/a.maxHp < b.hp/b.maxHp ? a : b);
    const centre = { x:team.reduce((x,h)=>x+h.x,0)/team.length,
      depth:team.reduce((d,h)=>d+h.depth,0)/team.length, z:0 };
    const dir = Math.sign(centre.x-e.x) || -1;
    const breath = [1,2,3].flatMap(n=>Array.from({length:n},(_,j)=>
      mark(e,dir*n*118, (j-(n-1)/2)*132)));
    switch (this.stage.pattern) {
      case 'breath': return breath;
      case 'nova': {
        const high = team.reduce((a,b)=>a.z>b.z ? a : b);
        return [mark(high), ...[-1,1].map(i=>mark(high,90*i))];
      }
      case 'fault': return [-2,-1,0,1,2].map(i=>mark(centre,i*130,i%2*36));
      case 'mirror': return [-2,-1,1,2].map(i=>mark(rear,i*85));
      case 'fangs': return [mark(front,-69),mark(front,69)];
      case 'pillars': return [-1,0,1].flatMap(i=>[-1,0,1].map(j=>mark({ ...centre,depth:0 },i*244,j*134)));
      case 'judgement': return [mark(weak),mark(weak,128),mark(weak,-128),mark(weak,0,128),mark(weak,0,-128)];
      case 'rupture': return [0,1,2].map(i=>mark(front,dir*i*142));
      case 'vortex': return [mark(weak),...Array.from({length:6},(_,i)=>
        mark(weak,155*Math.cos(i*Math.PI/3),155*Math.sin(i*Math.PI/3)))];
      case 'extinction': return [...breath,...rain];
      default: return rain;
    }
  }

  /** 技の予告点。突進は帯、落石は味方の足元、薙ぎ払いはボスの周り、得意技は章ごとの形。 */
  private moveMarks(e: Enemy, move: BossMove): Point[] {
    const team = this.heroes.filter(alive);
    const mark = (p: Point, dx = 0, dd = 0) => ({ x:p.x+dx, depth:clamp((p.depth ?? 0)+dd, VALLEY.front, VALLEY.back), z:0 });
    if (move === 'sweep') return [mark(e)];
    if (move === 'volley') return [...team.map(h=>mark(h)), mark(team[0] ?? e, this.random.range(-140,140), this.random.range(-90,90))];
    if (move === 'charge') {
      const t = team.reduce((a,b)=>distance(a,e)<distance(b,e) ? a : b);
      const dx = t.x-e.x, dd = t.depth-e.depth, n = Math.hypot(dx,dd) || 1;
      e.rushX = dx/n; e.rushDepth = dd/n;
      return [1,2,3,4,5,6].map(i=>mark(e, e.rushX*i*105, e.rushDepth*i*105));
    }
    return this.bossMarks(e);
  }

  get flameRadius() { return this.move === 'charge' ? 80 : this.move === 'volley' ? 86 : VALLEY.flame; }

  private inBossMove(e:Enemy,p:Point) {
    if (this.sweep) return distance(e,p) <= (this.valley ? VALLEY.sweep : 495) && p.z < 92;
    const radius=this.valley || this.move==='charge' ? this.flameRadius : 78;
    return (this.move!=='charge' || p.z < 92) && this.marks.some(m => distance(m,p) < radius);
  }

  /** 今いる場所に大技が届くまでの残り時間。召喚・残る床・空振りは促さない。 */
  evadeIn(h:Hero) {
    if (!alive(h) || h.dash>0 || this.rival || this.energy===undefined) return Infinity;
    if (this.boss && this.warning>0 && BOSS_MOVE[this.move].power && this.inBossMove(this.boss,h)) return this.warning;
    const o=this.omens.now;
    if (o && (o.kind==='roar' || o.kind==='mark' && o.at && distance(h,o.at)<OMEN_RULE.radius)) return o.left;
    return this.mids.impactIn(h);
  }

  /** ボスの構えを崩した：技は出ず、次まで間があく */
  /** 勝ったあと、残っている予告・弾・場の効果を片付ける（DECISIONS 747） */
  settle() {
    this.marked=undefined;
    if (this.stage?.rivals && this.rival && this.state === 'won') { const r = this.rival; r.links.clear(); r.powers.clear(); r.shots.length = r.impacts.length = 0; }
    this.calmBoss();
    this.links.clear(); this.powers.clear();
    this.shots.length = this.impacts.length = this.combo = 0;
    this.mids.pools.length = 0; this.mids.now = this.omens.now = undefined;
  }
  calmBoss() { this.warning = 0; this.marks = []; this.zones = []; this.nextWarning = BOSS_GAP.calm; }

  private bossSkill(e: Enemy) {
    if (!this.warning) {
      this.nextWarning -= DT;
      if (this.nextWarning > 0) return;
      if (this.stage) {
        const rotation = bossRotation(this.stage.pattern === 'sweep', this.enraged);
        this.move = rotation[this.moveIndex++ % rotation.length];
      } else this.move = 'sig';
      this.warningMax = this.warning = this.stage ? BOSS_MOVE[this.move].windup * (this.enraged ? .85 : 1) : 1.55;
      this.marks = this.stage ? this.moveMarks(e, this.move) : this.bossMarks(e);
      this.zones = this.marks.map(p => p.x);
      e.tell = 0;
      if (this.tactics && this.move === 'sig') {
        this.warningMax = this.warning = TACTICS.bossWindup;
        this.omens.begin(e, 'boss', this.warning);
      }
      if (this.stage) this.events.push({ kind:'tell', x:e.x, depth:e.depth, z:0, n:0, color:BOSS_MOVE[this.move].color });
    }
    this.warning -= DT;
    if (this.warning > 0) return;
    this.warning = 0;
    e.swing = .55; e.casting = true; e.cooldown = 1.25;
    this.nextWarning = this.stage ? (this.enraged ? BOSS_GAP.enraged : BOSS_GAP.calm) : 3.2;
    const power = this.stage ? e.stats.power * BOSS_MOVE[this.move].power : 0;
    const danger = (p:Point) => this.inBossMove(e,p);
    if (power>0) this.perfectEvade(danger);
    if (this.move === 'summon' && this.stage) {
      this.summon(e);
    } else if (this.move === 'charge' && this.stage) {
      for (const h of this.heroes) if (danger(h)) this.hurt(h, power, e, false, { sprite:e.sprite, how:'charge', boss:true });
      const end = this.marks[this.marks.length-1];
      e.x = clamp(end.x, 36, this.edge + 72); e.depth = end.depth ?? e.depth;
      pushOut(this.terrain, e, 40);
    } else if (this.sweep) {
      const radius = this.valley ? VALLEY.sweep : 495;
      for (const h of this.heroes) if (danger(h)) this.hurt(h, this.stage ? power : 225, e, false, { sprite:e.sprite, how:this.move, boss:true });
      if (!this.valley) this.emit('blast', e, radius);
    } else {
      if (!this.valley) for (const mark of this.marks) this.emit('meteor', mark, 205);
      for (const h of this.heroes) if (danger(h)) this.hurt(h, this.stage ? power : 265, e, false, { sprite:e.sprite, how:this.move, boss:true });
    }
    if (this.valley) {
      // 判定に使った予告点をひとまとめにする。多点攻撃も同じ瞬間に一度だけ鳴らす。
      const pattern = this.move === 'sig' ? this.stage?.pattern ?? (this.sweep ? 'sweep' : 'rain')
        : this.move === 'sweep' ? 'sweep' : this.move === 'charge' ? 'rupture' : this.move === 'volley' ? 'rain' : 'nova';
      if (this.move !== 'summon') this.events.push({ kind:'blast', x:e.x, depth:e.depth, z:0, n:this.sweep ? VALLEY.sweep : this.flameRadius,
        color:'#fff', bossArt:{ pattern, marks:this.marks } });
    }
  }

  /** 手下を2体呼ぶ。報酬は無い。倒さないと勝ちにならない。 */
  private summon(e: Enemy) { this.callFoes(e); }
  callFoes(e: Enemy): Enemy[] {
    const template = this.enemies.find(o => !o.boss && !o.mid && o.rewardIndex === undefined) ?? this.enemies.find(o => !o.boss && !o.mid);
    const stats: FoeStats = template ? { ...template.stats } : { ...FOES.slime };
    const id: Foe = template?.id ?? 'slime';
    const made: Enemy[] = [];
    for (const side of [-1, 1]) {
      const x = clamp(e.x - 90, 36, this.edge), depth = clamp(e.depth + side * 120, VALLEY.front, VALLEY.back);
      const foe: Enemy = {
        ...body(x, 0, stats.hp, -1), depth, id, sprite:template?.sprite ?? id, stats, boss:false, area:this.site, waiting:false, awake:true, knock:0, fx:enemyState(), shellHit:[],
        broken:0, slow:0, slowTime:0, vuln:0, tell:0, frozen:0, aim:{ x:0, z:0 }, air:stats.ai === 'flier' ? 72 : 0,
        rush:0, rushTell:0, rushX:0, rushDepth:0, rammed:0, vx:0, vd:0,
      };
      this.enemies.push(foe); made.push(foe);
      this.emit('holy', { x, depth, z:0 }, 90, '#74e6ff');
    }
    return made;
  }

  /** 敵の山なりの投げ弾。着弾円を予告して落ちる。 */
  private lob(e: Enemy, target: Hero, kind: Lob['kind']) {
    const speed = kind === 'bomb' ? 330 : 420;
    const lead = .4;
    const to = { x:target.x + (target.walking ? Math.sign(target.face)*lead*60 : 0), depth:target.depth, z:0 };
    to.z=liftAt(this.terrain,to);
    const from = { x:e.x, depth:e.depth, z:liftAt(this.terrain,e) + e.stats.radius + 10 };
    const duration = clamp(distance(from, to) / speed, .55, 1.25);
    this.lobs.push({ from, to, time:0, duration, power:e.stats.power, radius:kind === 'bomb' ? 78 : 46, kind, by:e.sprite, source:e });
  }

  private updateLobs() {
    for (let i = this.lobs.length - 1; i >= 0; i--) {
      const l = this.lobs[i];
      l.time += DT;
      if (l.time < l.duration) continue;
      this.lobs.splice(i, 1);
      for (const h of this.heroes) if (alive(h) && distance(h, l.to) < l.radius + 14 && h.z < 70) this.hurt(h, l.power, l.source, false, { sprite:l.by, how:'lob', boss:false });
      this.emit(l.kind === 'bomb' ? 'fire' : 'dirt', {...l.to,z:0}, l.radius * 1.6);
    }
  }

  /** 技で敵を吹き飛ばす。構えていた攻撃も止まる。ボスには効かない（DECISIONS 729） */
  fling(e: Enemy, dir: number, power: number) {
    if (e.boss || e.mid || !alive(e)) return;
    if (this.energy === undefined) { e.knock = dir * power; return; }
    const f = ENERGY.fling, far = clamp(power * f.reach, f.min, f.max);
    e.fling = { t: 0, speed: dir * far / f.time, rise: far * f.height };
    e.knock = e.rush = e.rushTell = e.tell = e.swing = 0;
    this.interrupt(e);
  }
  /** 動けなくして、構えていた攻撃を止める。ボス・中ボスにも効く（DECISIONS 731） */
  stun(e: Enemy, sec: number) {
    if (this.energy === undefined || !alive(e)) return;
    e.frozen = Math.max(e.frozen, sec); e.stun = sec;
    e.rush = e.rushTell = e.tell = 0;
    if (e.boss && this.warning > 0) this.calmBoss();
    this.omens.stop(e); this.mids.stop(e); this.interrupt(e);
  }
  /** 止められる構えの途中か（おまかせがスタンの技を合わせる） */
  winding(e: Enemy) { return !!this.rival?.heroes[this.enemies.indexOf(e)]?.charge || (e.boss && this.warning > 0) || this.omens.now?.e === e || (this.mids.now?.e === e && !this.mids.now.go); }

  private flying(e: Enemy) {
    e.frozen = Math.max(0, e.frozen - DT);
    const f = e.fling!, c = ENERGY.fling, was = f.t;
    f.t += DT;
    if (was < c.time) {
      const u = Math.min(1, f.t / c.time), x = e.x;
      e.x = clamp(e.x + f.speed * DT, 36, this.edge + 72);
      if (!e.air && pushOut(this.terrain, e, e.stats.radius)) { f.speed = 0; e.x = x; }
      e.z = f.rise * 4 * u * (1 - u);
      if (u >= 1) { e.z = 0; this.emit('dirt', { x:e.x, depth:e.depth, z:0 }, 100); }
    } else if (f.t >= c.time + c.down) e.fling = undefined;
  }

  /** 地点の敵がいなくなったら、次の地点を開く（DECISIONS 742） */
  private advance() {
    if (this.site >= this.stops.length - 1 || this.enemies.some(alive)) return;
    this.site++;
    for (const e of this.enemies) if (e.area === this.site) e.waiting = false;
    for (const h of this.heroes) if (alive(h)) {
      const n = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * (this.stage?.rest ?? AREA.rest)));
      h.hp += n; this.healEvent(h, n);
    }
    this.emit('go', { x: this.edge, z: 0 }, this.site);
  }

  private updateEnemy(e: Enemy, lead: number) {
    if (this.rival) { this.updateStandIn(e); return; }
    if (e.waiting) return;
    tick(e);
    if (!alive(e) || (!this.stage && (e.x > this.edge + 99 || e.x < this.travel - 665))) { e.awake = false; return; }
    if (!e.awake) {
      if (this.stops.length ? lead < this.edge - AREA.reach : e.x - lead > (e.mid ? 440 : e.boss ? 630 : 715)) return;
      this.wake(e);
    }
    if (e.stun) e.stun = Math.max(0, e.stun - DT);
    const x0 = e.x, d0 = e.depth;
    if (e.fling) this.flying(e); else this.enemyBrain(e);
    // 吹き飛ばしても、止めた画面と英雄の届く所から出さない
    if (this.stops.length) e.x = Math.min(e.x, Math.max(x0, this.edge + AREA.back));
    e.vx = (e.x - x0) / DT; e.vd = (e.depth - d0) / DT;
  }

  private enemyBrain(e: Enemy) {
    const cfg = e.stats;
    // 空の敵は攻撃の構えと突進の間だけ低く降りる。そこを山なりで狙える（DECISIONS 717）。
    if (cfg.ai === 'flier' && this.valley) {
      const low = e.rushTell > 0 || e.rush > 0 || e.tell > 0 || e.swing > 0;
      e.air += ((low ? 16 : 72) - e.air) * Math.min(1, DT * 9);
    }
    const target = this.heroes.filter(h=>alive(h)&&!h.fx.hidden).sort((a, b) => near(a, e) + STYLES[a.style].aggro - near(b, e) - STYLES[b.style].aggro)[0];
    if (!target) return;
    if (e.slowTime>0 && (e.slowTime-=DT)<=0) e.slow=0;
    if(e.fx.sleep>0) return;
    if (e.frozen>0) { e.frozen=Math.max(0,e.frozen-DT); return; }
    if ((this.omens.now?.e === e && !e.boss) || this.mids.now?.e === e) return;
    if (e.boss) {
      this.bossSkill(e);
      if (this.warning > 0) return;
      if (this.stage && !this.enraged && e.hp <= e.maxHp * .5) {
        this.enraged = true; this.moveIndex = 0; this.nextWarning = Math.min(this.nextWarning, 1.2);
        this.emit('rage', e, 0, '#ff3b30');
      }
    }
    const ai = this.valley ? cfg.ai ?? 'melee' : 'melee';
    const dist = distance(target, e);
    const ranged = cfg.reach >= 300;
    // 突進：予告線を見せてから一直線。岩に当たると止まる。
    if (e.rush > 0) {
      e.rush -= DT;
      const step = 560 * (1 - e.slow) * DT;
      e.x += e.rushX * step; e.depth = clamp(e.depth + e.rushDepth * step, VALLEY.front, VALLEY.back);
      e.walking = true;
      for (const h of this.heroes) if (alive(h) && !(e.rammed & (1 << h.index)) && distance(h, e) < cfg.radius + 24 && h.z < 70) {
        e.rammed |= 1 << h.index;
        this.hurt(h, cfg.power * 1.5, e, false, { sprite:e.sprite, how:'rush', boss:e.boss });
      }
      if ((!e.air && pushOut(this.terrain, e, cfg.radius)) || e.rush <= 0) {
        e.rush = 0; e.swing = .8; e.cooldown = this.random.range(PACE.foeCooldown[0], PACE.foeCooldown[1]);
      }
      return;
    }
    if (e.rushTell > 0) {
      e.rushTell -= DT;
      if (e.rushTell <= 0) { e.rush = ai === 'flier' ? .32 : .55; e.rammed = 0; }
      return;
    }
    if (e.tell > 0) {
      e.tell -= DT;
      if (e.tell > 0) return;
      e.swing = e.boss ? .5 : .26;
      e.casting = false;
      if (ai === 'archer' || ai === 'bomber') this.lob(e, target, ai === 'bomber' ? 'bomb' : 'stone');
      else if (ranged) {
        this.fire(raised(e, cfg.radius), e.aim, -1, (e.id === 'goblin_bomber' || e.id === 'mob_cannon') ? 'bomb' : 'stone', cfg.power, 316).source=e;
      } else if (dist <= cfg.reach + 22 && (e.air || Math.abs(target.z - e.z) < (e.boss ? 120 : 72))) {
        this.hurt(target, cfg.power, e, false, { sprite:e.sprite, how:'melee', boss:e.boss });
      }
      e.cooldown = e.boss ? 1.05 : this.valley && this.stage ? this.random.range(PACE.foeCooldown[0], PACE.foeCooldown[1]) : this.random.range(1, 1.9);
    }
    e.face = Math.sign(target.x - e.x) || -1;
    if (e.z === 0) {
      e.x += e.knock * DT;
      if (this.stage) e.x = clamp(e.x, 36, this.edge + 72);
      e.knock *= .92;
    }
    if (e.swing > 0 || e.hit > 0) return;
    // 突進役は少し離れた所から、射線が空いていれば構える。
    if ((ai === 'charger' || ai === 'flier') && this.stage && e.cooldown <= 0 && dist > 120 && dist < (ai === 'flier' ? 300 : 430)
      && (ai === 'flier' || !lineBlocked(this.terrain, { ...e, z:20 }, { ...target, z:20 }, cfg.radius * .5))) {
      const n = dist || 1;
      e.rushX = (target.x - e.x) / n; e.rushDepth = (target.depth - e.depth) / n;
      e.rushTell = ai === 'flier' ? .4 : .75;
      e.aim = { x:e.x + e.rushX * 560 * .55, depth:e.depth + e.rushDepth * 560 * .55, z:0 };
      return;
    }
    // 射手は距離をとり、待つ間は横へ回り込む。山なりで撃つ。
    const keep = ai === 'archer' ? 300 : ai === 'bomber' ? 240 : 0;
    if (keep && this.valley && dist < keep * .78) {
      this.walk(e, e.x - (target.x - e.x), e.depth - (target.depth - e.depth), .85);
      if (e.cooldown <= 0) { e.tell = .5; e.aim = raised(target, 34); }
      return;
    }
    if (dist <= cfg.reach && (ranged || e.air || Math.abs(target.z - e.z) < (e.boss ? 120 : 72))) {
      if (e.cooldown <= 0) {
        e.tell = e.boss ? .45 : ai === 'archer' || ai === 'bomber' ? .5 : .32;
        e.aim = raised(target, 34);
      } else if (keep && this.valley) {
        // 待つ間は横へ回り込み、狙いを絞らせない（岩がある時はその陰へ）。
        const cover = this.cover(e, target);
        if (cover) this.walk(e, cover.x, cover.depth, .7);
        else {
          const side = (Math.floor(this.time / 1.7 + e.x * .01) & 1) ? 1 : -1, n = dist || 1;
          const px = -(target.depth - e.depth) / n * side, pd = (target.x - e.x) / n * side;
          let sd = e.depth + pd * 60;
          if (sd < VALLEY.front + 20 || sd > VALLEY.back - 20) sd = e.depth - pd * 60;
          this.walk(e, e.x + px * 60, sd, .55);
        }
      }
    } else if (e.z === 0 && dist > cfg.reach - 10 && !e.fx.root) {
      if (this.valley) this.walk(e, target.x, target.depth, 1);
      else {
        const blocked = !e.boss && this.enemies.some(o => o !== e && o.awake && alive(o) && !o.z && (o.x - e.x) * e.face > 0 && (o.x - e.x) * e.face < 52);
        if (!blocked) { e.x += cfg.speed * e.face * DT; e.walking = true; }
      }
    }
  }

  /** 射手が隠れる岩の陰（自分から見て英雄の反対側）。近くに岩が無ければ無し。 */
  private cover(e: Enemy, target: Hero) {
    let best: { x: number; depth: number } | undefined, score = 260;
    for (const w of this.terrain.walls) {
      const d = Math.hypot(w.x - e.x, w.depth - e.depth);
      if (d > score) continue;
      const tx = w.x - target.x, td = w.depth - target.depth, n = Math.hypot(tx, td) || 1;
      best = { x:w.x + tx / n * (w.r + e.stats.radius + 12), depth:clamp(w.depth + td / n * (w.r + e.stats.radius + 12), VALLEY.front, VALLEY.back) };
      score = d;
    }
    return best && Math.hypot(best.x - e.x, best.depth - e.depth) > 8 ? best : undefined;
  }

  private walk(e: Enemy, toX: number, toDepth: number, pace: number) {
    const dist = Math.hypot(toX - e.x, toDepth - e.depth) || 1;
    let dx = (toX - e.x) / dist, dd = (toDepth - e.depth) / dist;
    if (!e.boss) for (const o of this.enemies) {
      if (o === e || !o.awake || !o.hp || Math.abs(o.x - e.x) > 72) continue;
      const r = distance(o, e);
      if (r > 0 && r < 72) {
        dx += (e.x - o.x) / r * (72 - r) / 38;
        dd += (e.depth - o.depth) / r * (72 - r) / 38;
      }
    }
    if (!e.air) {
      const n = Math.hypot(dx, dd) || 1;
      const s = steer(this.terrain, e, dx / n, dd / n, e.stats.radius);
      dx = s.dx; dd = s.dd;
    }
    const step = e.stats.speed * pace * (1-e.slow) * DT / Math.max(1, Math.hypot(dx, dd));
    e.x += dx * step;
    e.depth = clamp(e.depth + dd * step, VALLEY.front, VALLEY.back);
    if (!e.air) pushOut(this.terrain, e, e.stats.radius);
    if (this.stage) e.x = clamp(e.x, 36, this.edge + 72);
    e.walking = true;
  }

  private fly(s: Shot) {
    const alive = this.flyStep(s);
    this.guardFrom = undefined;
    return alive;
  }

  private flyStep(s: Shot) {
    const dt = s.limited ? Math.min(DT,s.time) : DT;
    s.time -= dt;
    if(s.flight) this.links.steer(s,dt);
    const steps = Math.ceil(Math.hypot(s.vx, s.vz, s.vd) * dt / COLLISION_SUBSTEP);
    for (let n = 0; n < steps; n++) {
      s.x += s.vx * dt / steps;
      s.z += s.vz * dt / steps;
      s.depth += s.vd * dt / steps;
      if (s.z < -12 || (!s.limited && s.time <= 0)) return false;
      // 直進の弾は岩の上端より低いと止まる（山なりは impacts・lobs で飛ぶので当たらない）。
      if (this.valley && wallAt(this.terrain, s, s.z+liftAt(this.terrain,s))) {
        this.emit('wall', s, 60, s.owner < 0 ? '#ffb27a' : '#d8f2ff');
        return false;
      }
      if(s.flight) {
        if(!s.gated && this.powers.fields.length) this.powers.gate(s);
        this.links.cross(s.flight,s.owner,s);
        if(s.flight.scatter>1) this.links.split(s);
      }
      if (s.owner >= 0 && this.rival?.powers.intercept({ x:DUEL.field - s.x, depth:s.depth, z:s.z }, s.power * DUEL.hit)) return false;
      if (s.owner < 0) {
        if(this.valley && this.powers.intercept(s,s.power)) return false;
        for (const h of this.heroes) if (alive(h) && !h.fx.hidden && distance(s, h) < 21 && Math.abs(s.z - h.z - 34) < 34) {
          this.hurt(h, s.power, s.source, s.z-h.z>50, s.source ? { sprite:s.source.sprite, how:'shot', boss:s.source.boss } : undefined);
          this.emit(s.kind === 'bomb' ? 'fire' : 'spark', s, 76);
          return false;
        }
      } else for (const e of this.enemies) {
        if ((!e.awake && !this.valley) || !alive(e) || s.hit.includes(e)) continue;
        const r = e.stats.radius;
        const reach=r+4+(s.flight?.pad??0);
        // 直進の弾は空を飛ぶ敵にも届く（高さは地面の敵と同じに見る）。
        const height = this.valley ? e.z + r : middle(e);
        if (distance(e, s) > reach || Math.abs(height - s.z) > reach) continue;
        const h = s.releasedBy ?? this.heroes[s.owner];
        this.wake(e);
        // 直進の弾が来た側（盾持ちの正面判定）。
        if (s.kind !== 'bomb' && s.kind !== 'stone') this.guardFrom = s.x - Math.sign(s.vx || 1) * 12;
        if (s.flight?.by.length || s.flight?.move || s.flight?.prey) {
          const f=s.flight;
          this.links.impact(f,h,{x:s.x,depth:s.depth,z:s.z},e,s.kind==='wind',s.hit);
          this.events.push({kind:'spark',x:s.x,depth:s.depth,z:s.z,n:68,color:f.color??h.def.color,quiet:true});
          if(f.move?.w.bounce && this.powers.bounce(s,e)) continue;
          if(s.kind==='wind'||f.pierce>0) {
            if(f.move?.w.pierceUnits) f.head.damage*=f.move.w.pierceUnits.damageMult;
            if(s.kind!=='wind') f.pierce--;
            s.hit.push(e);
            continue;
          }
        } else if (s.kind === 'bolt') {
          this.emit('magic', s, 124);
          this.area(s, 76, h, s.power, false);
        } else {
          this.strike(e, h, s.power, s.kind === 'wind');
          if (s.kind === 'wind') { s.hit.push(e); continue; }
          this.emit('spark', s, 80);
        }
        return false;
      }
    }
    return s.time > 0;
  }

  step() {
    if (this.state !== 'play') return;
    if (this.rival) this.duel(this.rival); else this.turn();
  }
  private turn() {
    if (this.marked && !this.focus) this.marked=undefined;
    this.captureMove();
    this.ticks++;
    this.time += DT;
    if (this.choosing > 0) {
      if (this.choosing <= DT) this.choose(0);
      else this.choosing -= DT;
      return;
    }
    if(this.valley) {
      this.mendWait += DT;
      if (this.mendWait >= ARMOR.mend) {
        this.mendWait = 0;
        for (const e of this.enemies) if (alive(e) && e.awake && e.stats.armor?.kind === 'shell' && !e.shellHit.some(t => this.time - t < ARMOR.calm)) e.hp = Math.min(e.maxHp, e.hp + 1);
      }
      if (this.energy !== undefined) this.gainEnergy(DT / this.energySec * (this.perk === 1 ? ENERGY.star : 1) * (this.time < this.surge ? QUIRK.surge.mult : 1));
      if (this.bonus?.regen && Math.floor(this.time) > Math.floor(this.time - DT)) this.powers.mendAll(this.bonus.regen);
      this.powers.tick();
      if(this.choosing || this.state!=='play') return;
      this.links.tick();
      if(this.choosing || this.state!=='play') return;
    }
    this.advance();
    if ((this.chain -= DT) <= 0) this.combo = 0;
    this.queuedAttack = Math.max(0, this.queuedAttack - DT);
    const lead = Math.max(...this.heroes.filter(alive).map(h => h.x));
    this.travel = Math.max(this.travel, lead);
    if (this.stage) {
      const left = Math.min(...this.enemies.filter(alive).map(e=>e.x));
      this.travel = Math.min(this.travel, left+430);
    }
    this.mids.tick(); if (this.state !== 'play') return;
    if (this.tactics && !this.rival) { this.omens.tick(); if (this.state !== 'play') return; }
    for (const e of this.enemies) this.updateEnemy(e, lead);
    if (this.state !== 'play') return;
    this.updateLobs();
    if (this.state !== 'play') return;
    for (const h of this.heroes) {
      this.updateHero(h, lead);
      if (this.choosing || this.state !== 'play') return;
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      if (!this.fly(this.shots[i])) this.shots.splice(i, 1);
      if (this.choosing > 0 || this.state !== 'play') return;
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const s = this.impacts[i];
      s.delay -= DT;
      if(s.orb && s.flight) {
        const track=s.tracking;
        if(track && track.target.hp>0 && track.target.awake) {
          // 初期の着弾点を中心に補正量を制限。移動跡が長くても射程外まで飛ばない。
          const dx=track.target.x-track.x, dd=track.target.depth-track.depth;
          const k=Math.min(1,s.flight.homing/Math.max(.001,Math.hypot(dx,dd)));
          s.orb.to.x=s.x=track.x+dx*k;
          s.orb.to.depth=s.depth=track.depth+dd*k;
          s.orb.to.z=liftAt(this.terrain,s.orb.to);
        }
        this.links.advanceOrb(s.flight,s.orb,s.delay);
      }
      if (s.delay > 0) continue;
      this.impacts.splice(i, 1);
      if(s.orb) s.z=0; // 着弾後は地表からの相対座標
      if(s.orb && s.flight && (s.flight.by.length || s.flight.move)) {
        this.links.landOrb(s.flight,s.releasedBy??this.heroes[s.owner],s);
        if(this.choosing || this.state!=='play') return;
        continue;
      }
      if (s.orb) this.emit('magic',s,s.radius*2);
      else this.emit('meteor', { x: s.x, depth: s.depth, z: Math.max(0, s.z - 60) }, 304);
      this.area(s, s.radius, s.releasedBy??this.heroes[s.owner], s.power, !s.orb || (!s.orb.auto && s.orb.strength > .6), undefined, true);
      if (this.choosing || this.state !== 'play') return;
    }
  }
}
