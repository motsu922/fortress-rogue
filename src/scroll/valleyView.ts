import { pixelText } from './pixelDigits';
import { ARMORS } from '../data/foeArmor';
import { alive, clamp, type Point, type SkillTarget, type ScrollBattle, type ScrollEvent, type Shot } from '../core/scrollBattle';
import { DASH, VALLEY, type ValleyLand, type ValleyStage, type ValleyBackdrop } from '../data/scroll';
import { OMEN, OMEN_RULE } from '../data/foeOmen';
import { radiusFor } from '../core/valleyPowers';
import { unit } from '../core/valleyEffects';
import { linkFor } from '../data/links';
import { basicPoint, inSlash, type DrawnAttack } from '../core/drawnAttack';
import { EnemyOutline } from './enemyOutline';
import { MeadowView } from './view';
import { BANK_DEPTH, drawBank, makeBank } from './valleyLayers';
import { ValleyMagic } from './valleyMagic';
import { ThreeField } from './threeField';
import type { Mouth } from './battleParticles';
import { meadowProps, NEAR, PERIOD, UNIT, valleyGround, type Prop } from './valleyArt';

const { PI, sin, cos, round } = Math;
const TAU = 2 * PI;
import { AREA_INK, drawArea, drawFlag } from './areaMarks';
import { ACTION_SEC } from '../data/valleyKit';
import { SkillShow, castPose, type Pose } from './skillShow';
import { ENERGY } from '../data/valleyEnergy';
import { MID_BOSS, midMove } from '../data/midBosses';
import { TILT, ZOOM, fitZoom, ZOOM_NEAR, groundLine, midLine, panoramaFrame, scaleAt, depthAt, project, setZoom, unprojectTerrain } from './valleyCamera';
import { TRIAL_FIELD } from '../data/valleySlopes';
import { liftAt, EMPTY_TERRAIN, onSurface, surfaceHeight } from '../core/valleyTerrain';
import { BOSS_MOVE } from '../data/bossMoves';
import type { LootShow } from './lootShow';
import type { Line } from '../core/victoryTalk';
import type { AnimName } from '../rendering/spriteSheets';
import { POWER_MAX } from '../data/balance';
import { drawHill, drawWall } from './valleyObstacles';
import type { Wall } from '../data/scroll';

/** 決めポーズを最後のコマまで進める秒数、被弾ののけぞりの長さ（scrollBattle の h.hit = .23 と同じ）。DECISIONS 718 */
const POSE_SEC = .65, HIT_TIME = .23;
export { panoramaFrame, project, unproject } from './valleyCamera';

type Ctx = CanvasRenderingContext2D;
function spot(c: Ctx, x: number, y: number, r: number, ink: string) {
  const a = c.createRadialGradient(x, y, 0, x, y, r);
  a.addColorStop(0, ink); a.addColorStop(1, 'transparent');
  c.fillStyle = a; c.fillRect(x-r, y-r, r*2, r*2);
}

// 横画面で頭を切らず、拡大しても手前の味方に被りにくいように足元の前側を基準にする。
export function bossFraming(p: { y:number; k:number }, width:number, height:number, face:number, canvasHeight:number) {
  const scale = Math.min(1.53, (p.y-12)/(height*p.k), canvasHeight*.72/(height*p.k), 553/(width*p.k));
  return { scale, offset: -face*width*.37*(scale-1) };
}

const atmosphere = {
  meadow:{ haze:'#fcdd8c9e', sky:'#ffdfa440', glow:'#ffcd7e66', beam:'#ffdfa318', speck:'#ffeb9b' },
  autumn:{ haze:'#ffc872b8', sky:'#ffab6329', glow:'#ff984959', beam:'#ffdc981e', speck:'#ffd379' },
  ruins:{ haze:'#7065dca8', sky:'#30276438', glow:'#8055ee55', beam:'#8bbfff18', speck:'#8fe5ff' },
  ice:{ haze:'#d5f7ffb8', sky:'#bde8ff36', glow:'#95e8ff5c', beam:'#d6ffff29', speck:'#e1ffff' },
  ash:{ haze:'#e2624ba1', sky:'#270e2826', glow:'#ff422044', beam:'#ff792313', speck:'#ff9149' },
};

// 竜のシートに焼き込まれた、絵の端で切れるブレスのコマを除く。翼と口の動きは残す。
const breathFrames:Record<string,readonly number[]> = {
  chapter_boss_3:  [2,3,3,4,4,5,5,6,6,5,5,4,12,13,14,15],
  chapter_boss_12: [3,4,5,6,7,8,9,9,8,8,7,6,5,4,3,2],
};

// 斜め上から投影した地面・ビルボード・照準はすべて同じカメラを使う。
/** 技名の吹き出しを出す秒数 */
const SHOUT = 1.5;
/** 勝ったあとの会話：話し始めと、次の人が話すまでの間（秒）、吹き出しを置く高さの上限 */
const CHAT = { from: 1.3, gap: .85, top: 270 };
/** 勝ったあとの並び：間隔と奥行き（戦場の座標）、歩き出しと長さ（秒）、寄る倍率、足元の高さ（画面の割合） */
const LINEUP = { gap: 150, depth: 0, from: .35, time: .8, zoom: 1.9, feet: .8 };
/** 残像を置く間隔と、消えるまでの秒数 */
const GHOST = { every: .045, life: .3 };
/** 技のカメラが寄る強さと、見る所の横位置・画面での高さ */
interface Look { k: number; x: number; up: number; low: number; zoom: number; feet?: number }
/** 技のカメラ（秒・仮の値）。寄る→着弾する所へ動く→当たってから少し見せる→戻る。big は大きく寄る費用（DECISIONS 723） */
const SHOT = { lean: .32, pan: .34, stay: .45, back: .3, max: 1.3, zoom: 1.25, big: 4 };

/** 重なりの順（大きいほど奥）。ボスは一番奥、中ボスや大型の敵の体に隠れる英雄はその手前 */
export function frontLayer(b: { x: number; depth: number; boss?: boolean; index?: number }, mids: readonly { x: number; depth: number }[]) {
  if (b.boss) return VALLEY.back + 1;
  if (b.index === undefined) return b.depth;
  return mids.reduce((n, m) => Math.abs(m.x - b.x) < 190 ? Math.min(n, m.depth - .1) : n, b.depth);
}

export class ValleyView extends MeadowView {
  /** 引っ張っている技ボタンの英雄と技 */
  aimSlot?:number; aimHero?:number;
  target?: SkillTarget;
  protected override face = 'bold $px "DotGothic16", sans-serif';
  private readonly terrain;
  protected override readonly enemyOutline = new EnemyOutline();
  private readonly field?:ThreeField;
  private readonly magic: ValleyMagic;
  private readonly groundArt;
  private readonly village;
  private readonly theme: ValleyBackdrop;
  private readonly end: number;
  private readonly focalY: number;
  private readonly middleBank;
  private groundBuffer?:Ctx;
  private readonly nearBank;
  private readonly front:Ctx;
  private readonly opening:HTMLCanvasElement;
  private readonly light;
  private approach=0;
  private readonly land: ValleyLand;
  private punch = { t: 0, x: 0, depth: 0 };
  private shakeTime = 0;
  private shakePower = 0;
  private battle?: ScrollBattle;
  /** 決着の演出中。勝利時はその場で決めポーズを取る */
  finale: 'won' | 'lost' | undefined;
  /** 倒した敵が落とした装備の光の柱（DECISIONS 748） */
  loot?: LootShow;
  /** 勝って決めポーズを始めた時刻（DECISIONS 718） */
  private wonAt: number | undefined;
  /** コンボの一瞬のズーム。at に寄る */
  chainPunch(at: Point) { this.punch = { t: .42, x: at.x, depth: at.depth ?? 0 }; }
  /** 技のカメラ。使った英雄に寄り、着弾する所へ動き、戻る */
  private shot: { hero: number; to: Point; cost: number; t: number; goAt?: number; hitAt?: number; was?: Look } | undefined;
  private look: Look | undefined;
  /** 頭上の技名の吹き出し（英雄の番号ごと） */
  private readonly show = new SkillShow(p => this.surface(p));
  /** 残像：動いた跡に、少し前の姿を残す */
  private ghosts = new Map<number, { at: Point; anim: AnimName; t?: number; pose?: Pose; face: number; sheet: string; age: number }[]>();
  /** 仲間の間の距離に合わせた倍率。ゆっくり追いつく */
  private fit = ZOOM_NEAR;
  /** 先頭と最も手前の仲間の、足元の高さ（上下の中央寄せ用） */
  private rise?: { up: number; low: number };
  private shouts = new Map<number, { name: string; color: string; t: number; stay?: boolean }>();
  private drawShouts(g: ScrollBattle, dt: number) {
    const c = this.ctx;
    const placed: { x: number; y: number; w: number }[] = [];
    for (const [i, s] of this.shouts) {
      s.t += dt;
      const h = g.heroes[i];
      if ((s.t >= SHOUT && !s.stay) || !h?.hp) { this.shouts.delete(i); continue; }
      const p = this.surface(h), pop = s.t < .12 ? .6 + s.t / .12 * .5 : s.t < .2 ? 1.1 - (s.t - .12) / .08 * .1 : 1;
      c.save();
      c.font = this.face.replace('$', '24'); c.textAlign = 'center'; c.textBaseline = 'middle';
      const w = round(c.measureText(s.name).width / 2) + 14, H = 19, foot = p.y - (92 + (h.charge ? 44 : 26)) * p.k;
      // 画面の端と上の表示にかからない所へ。しっぽだけは本人を指す。
      const x = clamp(round(p.x), 100 + w, 1270 - w), y0 = Math.max(s.stay ? CHAT.top : 166, round(foot - H - 11));
      // 会話が並ぶときは、重ならない高さまで上へずらす
      let y = y0;
      if (s.stay) {
        while (y > CHAT.top && placed.some(b => Math.abs(b.x - x) < b.w + w + 8 && Math.abs(b.y - y) < H * 2 + 14)) y -= 4;
        placed.push({ x, y, w });
      }
      const drop = Math.min(46, 12 + y0 - y);
      c.globalAlpha = s.stay ? 1 : clamp((SHOUT - s.t) / .2, 0, 1);
      c.translate(x, y); c.scale(pop, pop);
      const tail = clamp(round(p.x) - x, 16 - w, w - 16);
      const shape = (g: number) => {
        c.beginPath();
        c.moveTo(-w - g + 5, -H - g); c.lineTo(w + g - 5, -H - g); c.lineTo(w + g, -H - g + 5); c.lineTo(w + g, H + g - 5); c.lineTo(w + g - 5, H + g);
        c.lineTo(tail + 8 + g, H + g); c.lineTo(tail, H + drop + g * 1.5); c.lineTo(tail - 8 - g, H + g);
        c.lineTo(-w - g + 5, H + g); c.lineTo(-w - g, H + g - 5); c.lineTo(-w - g, -H - g + 5); c.closePath(); c.fill();
      };
      c.fillStyle = '#1e0f14'; shape(5);
      c.fillStyle = s.color; shape(3);
      c.fillStyle = '#fff6d8'; shape(0);
      c.fillStyle = '#3a1830'; c.fillText(s.name, 0, 1);
      c.restore();
    }
  }
  /** 技のカメラを除いた、ふだんの見る所 */
  private base = 572;
  /** 技を追う。いつも最後に使った仲間へ移る */
  follow(e: ScrollEvent) {
    if (e.helper === undefined || matchMedia('(prefers-reduced-motion:reduce)').matches) return false;
    this.shot = { hero: e.helper, to: { x: e.x, z: e.z, depth: e.depth }, cost: e.n, t: 0, was: this.look };
    return true;
  }
  /** 寄る強さ（0〜1）と、いま見る所 */
  /** 勝ったら、立っている仲間の全員が入るように寄る（DECISIONS 747） */
  private wonFor = 0;
  /** 勝ったあとの会話。1人ずつ間をあけて話し、吹き出しは最後まで残す（DECISIONS 747） */
  private lines: Line[] = [];
  chat(lines: Line[]) { this.lines = lines; this.shouts.clear(); }
  private line = new Map<number, { x: number; depth: number; z: number; to: number }>();
  private cheer(g: ScrollBattle, dt: number): Look | undefined {
    const live = g.heroes.filter(h => h.hp && !h.foe);
    if (!live.length) return;
    this.wonFor += dt;
    this.lines.forEach((l, i) => {
      if (this.wonFor > CHAT.from + i * CHAT.gap && !this.shouts.has(l.hero)) this.shouts.set(l.hero, { name: l.text, color: '#7ec8ff', t: 0, stay: true });
    });
    const ease = (v: number) => { const u = clamp(v, 0, 1); return u * u * (3 - 2 * u); };
    // 3人が横に並んで決めポーズ。左右の順は戦い終わりの並びのまま。
    if (!this.line.size) {
      const order = [...live].sort((a, b) => a.x - b.x), mid = order.reduce((n, h) => n + h.x, 0) / order.length;
      order.forEach((h, i) => this.line.set(h.index, { x: h.x, depth: h.depth, z: h.z, to: mid + (i - (order.length - 1) / 2) * LINEUP.gap }));
    }
    const walk = ease((this.wonFor - LINEUP.from) / LINEUP.time);
    for (const h of live) {
      const l = this.line.get(h.index);
      if (!l) continue;
      h.x = l.x + (l.to - l.x) * walk; h.depth = l.depth + (LINEUP.depth - l.depth) * walk; h.z = l.z * (1 - walk); h.face = 1;
    }
    // 倒れた敵が消えるところまで進める（戦いの時計は止まっているため）
    for (const e of g.enemies) if (e.hp <= 0) e.dead += dt;
    const mid = [...this.line.values()].reduce((n, l) => n + l.to, 0) / this.line.size, up = this.riseOf({ x: mid, depth: LINEUP.depth, z: 0 });
    return { k: ease((this.wonFor - .3) / 1.1), x: mid, up, low: up, zoom: LINEUP.zoom, feet: LINEUP.feet };
  }
  private shotAt(g: ScrollBattle, dt: number): Look | undefined {
    if (this.finale === 'won') return this.cheer(g, dt);
    const s = this.shot;
    if (!s) return;
    s.t += dt;
    // 放つまでは使った英雄を見せ、放ったら着弾する所へ（DECISIONS 725）
    const start = s.goAt ?? Math.max(s.t, .1), last = start + SHOT.max;
    const end = s.t > 3 ? s.t - 1 : Math.min(last, Math.max(start + SHOT.pan + .1, s.hitAt ?? last)) + SHOT.stay;
    if (s.t >= end + SHOT.back || !g.heroes[s.hero]) { this.shot = undefined; return; }
    const ease = (v: number) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
    const h = g.heroes[s.hero];
    if (h.charge && g.powers.picks(h)) s.to = g.powers.goal(h);
    const go = s.goAt === undefined ? 0 : ease((s.t - s.goAt) / SHOT.pan), near = s.cost >= SHOT.big ? 1 : .6;
    const at = { k: near * (1 - ease((s.t - end) / SHOT.back)), x: h.x + (s.to.x - h.x) * go, up: this.riseOf(h) + (this.riseOf(s.to) - this.riseOf(h)) * go, low: 0, zoom: SHOT.zoom };
    at.low = at.up;
    // 前の技を見せている途中からでも、なめらかにつなぐ。
    const u = ease(s.t / (SHOT.lean * .8)), was = s.was ?? { ...at, k: 0 };
    return { k: was.k + (at.k - was.k) * u, x: was.x + (at.x - was.x) * u, up: was.up + (at.up - was.up) * u, low: was.low + (at.low - was.low) * u, zoom: was.zoom + (at.zoom - was.zoom) * u };
  }
  /** 当たった重さの揺れ。小さく短く（px） */
  shake(power: number) { this.shakePower = Math.max(this.shakePower, power); this.shakeTime = .16; }
  constructor(ctx: Ctx, art: MeadowView['art'], land: ValleyLand = 'meadow', stage?: ValleyStage) {
    super(ctx, art);
    this.terrain=stage ? stage.terrain??EMPTY_TERRAIN : TRIAL_FIELD;
    const mouth:Mouth = (origin,dir,undead) => {
      const p=this.surface(origin);
      const frame=art.manifest.units![undead ? 'chapter_boss_12' : 'chapter_boss_3'];
      const fit=bossFraming(p,frame.frameWidth,frame.frameHeight,dir,ctx.canvas.height);
      return { x:origin.x+fit.offset+dir*fit.scale*(undead ? 81 : 60),
        depth:origin.depth, z:fit.scale*(undead ? 122 : 134) };
    };
    this.magic = new ValleyMagic(ctx,p=>this.surface(p),mouth);
    this.theme = stage?.backdrop ?? 'dayMeadow';
    this.land = land;
    this.light=atmosphere[land];
    this.end = stage?.end ?? 7950;
    this.focalY = this.theme==='dayMeadow' ? .329 : .383;
    const arena = stage?.bossName ? stage.end : undefined;
    this.groundArt = valleyGround(land, arena ? arena-224 : undefined);
    this.village = meadowProps(land,this.theme,arena);
    this.middleBank=makeBank(land,false);
    this.nearBank=makeBank(land,true);
    this.field=ThreeField.create({terrain:this.terrain,sky:art.images.panorama, ground:this.groundArt, middle:this.middleBank,
      front:this.nearBank, village:this.village, land,end:this.end,focalY:this.focalY},mouth);
    const front=document.createElement('canvas');
    front.width=1280;front.height=192;
    this.front=front.getContext('2d')!;
    this.opening=document.createElement('canvas');
    this.opening.width=this.opening.height=120;
    const mask=this.opening.getContext('2d')!;
    const fade=mask.createRadialGradient(60,60,0,60,60,60);
    fade.addColorStop(0,'white'); fade.addColorStop(.6,'#ffffffee'); fade.addColorStop(1,'#fff0');
    mask.fillStyle=fade; mask.fillRect(0,0,120,120);
  }
  private silhouettes = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  private focus = 572;
  private blurred = new Map<HTMLCanvasElement, HTMLCanvasElement>();

  /** 実際のコマの間隔と、目標の間隔（秒）。重い端末では背景を粗くする */
  pace(dt: number, target: number) { this.field?.measure(dt, target); }
  lighten() { this.field?.lighten(); this.show.impacts.light=true; }
  /** iPhone は描画面のメモリの合計に上限があり、回収も遅い。戦闘ごとに作った面はすべて幅0にして返す（DECISIONS 768） */
  dispose() {
    this.enemyOutline.dispose(); this.field?.dispose();
    const made = [this.groundArt, this.middleBank, this.nearBank, this.front.canvas, this.opening, this.groundBuffer?.canvas,
      this.village.sails, ...this.village.props.map(p => p.img), ...this.silhouettes.values(), ...this.blurred.values()];
    for (const canvas of made) if (canvas) canvas.width = canvas.height = 0;
    this.silhouettes.clear(); this.blurred.clear();
  }

  override receive(events: ScrollEvent[]) {
    for (const e of events) if (e.kind === 'cast' && e.helper !== undefined && e.skillName) this.shouts.set(e.helper, { name: e.skillName, color: e.color, t: 0 });
    const shot = this.shot;
    this.show.receive(events, this.battle);
    for (const e of events) if (e.kind === 'launch' && shot && e.helper === shot.hero && shot.goAt === undefined) {
      shot.goAt = shot.t; shot.to = { x: e.x, z: e.z, depth: e.depth };
      if (['heal', 'shield', 'rally'].includes(e.heroArt ?? '')) shot.hitAt = shot.t + .3;
    }
    if (shot && shot.hitAt === undefined && shot.goAt !== undefined && events.some(e => e.damage && 'stats' in e.damage.target && Math.hypot(e.x - shot.to.x, (e.depth ?? 0) - (shot.to.depth ?? 0)) < 170)) shot.hitAt = shot.t;
    // 新しい種類（DECISIONS 717）は既存の小さな演出に置き換える。合図だけのものは描かない。
    super.receive(events.flatMap(e => e.kind === 'cast' || e.kind === 'launch' || e.kind === 'combo' || e.kind === 'tell' || e.kind === 'rage' || e.kind === 'down' || e.kind === 'omen' || e.kind === 'dodged' || e.kind === 'mid' ? []
      : e.kind === 'dazed' ? [{ ...e, kind:'spark' as const, n:140 }]
      : e.kind === 'midHit' ? this.midFlash(e)
      : e.kind === 'omenHit' ? [{ ...e, kind:'dirt' as const, n:Math.min(240, e.n * 1.8) }, { ...e, kind:'spark' as const, n:130 }]
      : e.kind === 'break' ? [{ ...e, kind:'energy' as const }, { ...e, kind:'spark' as const, n:150 }]
      : e.kind === 'guard' ? [{ ...e, kind:'spark' as const, n:46, color:'#bfe6ff' }]
      : e.kind === 'wall' ? [{ ...e, kind:'dirt' as const, n:48 }] : [e]));
  }

  override reset() {
    super.reset();
    this.target = undefined;
    this.approach=0;
    this.focus = this.base = 572;
    this.shot = this.look = undefined;
    this.shouts.clear(); this.show.reset(); this.ghosts.clear(); this.midBursts.length = 0;
    this.fit = ZOOM_NEAR; this.rise = undefined;
    this.finale = undefined; this.wonFor = 0; this.lines = []; this.line.clear(); this.loot?.clear();
    this.wonAt = undefined;
    this.punch.t = 0;
  }

  /** 演出・ユニットの z は地表からの距離。投射済みの山なり弾だけは絶対高度で描く。 */
  /** 足元が画面でどれだけ上に出るか（奥行きの縮みと坂を含む。倍率は除く） */
  private riseOf(p:Point) { const d=p.depth??0; return (TILT*d+onSurface(this.terrain,{x:p.x,depth:d,z:0}).z)*scaleAt(d)/ZOOM; }
  private readonly at = (p: Point) => this.surface(p);
  private surface(p:Point) {
    return project(onSurface(this.terrain,p),this.focus,this.ground);
  }

  override screenToWorld(x: number, y: number) {
    return unprojectTerrain(x,y,this.focus,this.ground,this.terrain);
  }

  /** 同じ投影と大きさでタップを判定し、選んだ相手に照準を重ねる。 */
  private targetBox(g: ScrollBattle, b: ScrollBattle['hero'] | ScrollBattle['enemies'][number]) {
    const ally = 'index' in b;
    if (!ally && this.buried(g, b)) return;
    const p = this.surface({ x:b.x, depth:b.depth, z:b.z + (ally ? 0 : b.air) });
    const id = ally ? (b.form ? unit(b)?.fieldForm?.sheet : undefined) ?? b.def.id : b.sprite;
    const frame = this.art.manifest.units![id];
    const fit = !ally && b.boss ? bossFraming(p,frame.frameWidth,frame.frameHeight,b.face,this.ctx.canvas.height) : undefined;
    const k = p.k * (fit?.scale ?? 1);
    const ry = frame.frameHeight * (frame.anchorY ?? 1) * .47 * k;
    const rx = Math.min(frame.frameWidth*.43*k, ry*(fit ? 1.6 : 1.05));
    return { x:p.x+(fit?.offset ?? 0)*p.k, y:p.y-ry, rx, ry };
  }
  private buried(g: ScrollBattle, b: ScrollBattle['enemies'][number]) {
    const m = g.mids.now;
    const shape = m?.e === b && m.go ? midMove(m.move).shape : undefined;
    return shape?.kind === 'leap' && shape.bury;
  }
  targetAt(g: ScrollBattle, x: number, y: number) {
    let best: SkillTarget | undefined, near = Infinity;
    const check = (b: ScrollBattle['hero'] | ScrollBattle['enemies'][number], index: number) => {
      if (!alive(b) || Math.abs(b.x-this.focus) >= 890*ZOOM_NEAR/ZOOM) return;
      const p = this.targetBox(g,b);
      if (!p) return;
      const dx = p.x-x, dy = p.y-y;
      if (Math.hypot(dx/(p.rx+18), dy/(p.ry+18)) > 1) return;
      // 大きなボスと重なっても、手前の小さな仲間を選べるよう中心までの距離で比べる。
      const d = Math.hypot(dx,dy);
      if (d < near) { near = d; best = { kind:'index' in b ? 'mate' : 'foe', index }; }
    };
    g.heroes.forEach(check);
    g.enemies.forEach(check);
    return best;
  }
  private markTarget(g: ScrollBattle) {
    if (!this.target) return;
    const b = g.targetOf(this.target);
    if (!b || g.state !== 'play') { this.target = undefined; return; }
    const p = this.targetBox(g,b);
    if (!p) return;
    const c = this.ctx, gap = 5 + 2*sin(this.clock*5);
    c.save();
    c.translate(round(p.x),round(p.y));
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const x = i*(p.rx+gap), y = j*(p.ry+gap);
      c.moveTo(x-i*14,y); c.lineTo(x,y); c.lineTo(x,y-j*14);
    }
    c.strokeStyle = '#261326'; c.lineWidth = 10; c.stroke();
    c.strokeStyle = '#fff9df'; c.lineWidth = 7; c.stroke();
    c.strokeStyle = this.target.kind === 'foe' ? '#ff363b' : '#16e8a2'; c.lineWidth = 4; c.stroke();
    c.restore();
  }

  /** はじいて回避させる仲間。指で隠れるので、近くでもつかめる */
  grab(g: ScrollBattle, x: number, y: number) {
    const near = (h: ScrollBattle['hero']) => { const p = this.surface(h); return Math.hypot(p.x-x, p.y-38*p.k-y); };
    const h = g.heroes.filter(a => a.hp).sort((a,b) => near(a)-near(b))[0];
    return h && near(h) < 84 ? h : undefined;
  }

  // 城や月を反転・反復させず、遠景の上に地面と立体物を重ねる。
  private horizon(c: Ctx) {
    const image = this.art.images.panorama;
    const band = this.ground-39;
    const f = panoramaFrame(image.width,image.height,band,this.focus,this.end,this.focalY);
    c.save();
    c.imageSmoothingEnabled=true;
    c.drawImage(image,f.x,f.y,f.w,f.h,0,0,1280,band);
    const haze=c.createLinearGradient(0,band-84,0,band);
    haze.addColorStop(0,'#ffffff00'); haze.addColorStop(1,this.light.haze);
    c.fillStyle=haze; c.fillRect(0,band-84,1280,84);
    c.restore();
  }

  private floor(c: Ctx) {
    const w = c.canvas.width, h = c.canvas.height;
    // 同じ奥行きの一列を横に貼る。遠景ほど1行あたりの地面が広くなる。
    for (let i = Math.max(0, this.ground-229); i < h; i += 2) {
      const depth = depthAt(this.ground-i);
      const y = Math.floor(Math.abs(depth-NEAR)/UNIT);
      if (y >= this.groundArt.height) continue;
      const k = scaleAt(depth);
      const rows = Math.max(1, round(1 / (k*TILT)));
      const left = this.focus - 640/k;
      const u = round(((left % PERIOD) + PERIOD) % PERIOD / UNIT);
      const width = Math.min(this.groundArt.width-u, Math.ceil(1280/k/UNIT));
      const span = round(width*k*UNIT);
      c.drawImage(this.groundArt,u,y,width,rows,0,i,span,2);
      if (span < w) c.drawImage(this.groundArt,0,y,Math.ceil((w-span)/k/UNIT),rows,span,i,w-span,2);
    }
  }

  private prop(c: Ctx, obj: Prop, shadow: boolean) {
    const { img } = obj;
    const scale = obj.scale*(obj.depth>0 ? (obj.mill ? .48 : .64) : 1);
    const p = project({ x:obj.x, depth:obj.depth, z:obj.depth>0 ? liftAt(this.terrain,obj) : 0 },this.focus,this.ground);
    const w = round(img.width * scale * p.k), h = round(img.height * scale * p.k);
    const x = round(p.x), y = round(p.y);
    if (x < -w || x > 1280+w || y < 0 || y-h > this.ctx.canvas.height+192) return;
    if (shadow) {
      let mask = this.silhouettes.get(img);
      if (!mask) {
        mask = document.createElement('canvas'); mask.width = img.width; mask.height = img.height;
        const t = mask.getContext('2d')!; t.drawImage(img,0,0); t.globalCompositeOperation = 'source-in';
        t.fillStyle = '#132531'; t.fillRect(0,0,img.width,img.height);
        this.silhouettes.set(img,mask);
      }
      c.save(); c.translate(x,y); c.transform(1,0,-.67,-.36,0,0);
      c.globalAlpha = .43;
      c.drawImage(mask,-round(w/2),-h,w,h);
      c.restore();
      return;
    }
    if (obj.depth < -225) {
      let soft = this.blurred.get(img);
      if (!soft) {
        soft = document.createElement('canvas'); soft.width = img.width; soft.height = img.height;
        const t = soft.getContext('2d')!;
        t.filter = 'blur(1.8px)'; t.drawImage(img,0,0);
        this.blurred.set(img,soft);
      }
      c.drawImage(soft,x-round(w/2),y-h,w,h);
    } else c.drawImage(img,x-round(w/2),y-h,w,h);
    if (obj.mill) {
      c.save(); c.translate(x-w*.058, y-h*.716);
      c.rotate(PI*.17+this.clock*.32);
      c.drawImage(this.village.sails,-w*.47,-w*.47,w*.94,w*.94);
      c.restore();
    }
  }

  private middle(c: Ctx) {
    const h = c.canvas.height;
    this.horizon(c);
    // WebGL が使えない端末だけ、平地と岸をまとめてから地形の断面に沿って転写。
    const flat=this.groundBuffer??=document.createElement('canvas').getContext('2d')!;
    const buffer=flat.canvas;
    if(buffer.width!==1280 || buffer.height!==h+224) {
      buffer.width=1280;buffer.height=h+224;
      flat.imageSmoothingEnabled=false;
    }
    flat.clearRect(0,0,1280,buffer.height);
    this.floor(flat);
    const d=BANK_DEPTH.middle,k=scaleAt(d);
    flat.globalAlpha=.91;
    drawBank(flat,this.middleBank,this.focus,k,this.ground-(TILT*d-23)*k,1.32*k);
    flat.globalAlpha=1;
    const cuts=[0,...[250,120,0,-120,-240,-350].map(v=>round(this.ground-TILT*v*scaleAt(v))),buffer.height];
    for(let x=0;x<1280;x+=8) {
      let last=0;
      for(let i=0;i<cuts.length;i++) {
        const y=cuts[i];
        const depth=clamp(depthAt(this.ground-y),NEAR-108,d),scale=scaleAt(depth);
        const world=this.focus+(x+4-640)/scale;
        const target=round(y-surfaceHeight(this.terrain,world,depth)*scale);
        if(i && target>last) c.drawImage(buffer,x,cuts[i-1],8,y-cuts[i-1],x,last,8,target-last);
        last=target;
      }
    }
    const visible=this.village.props.filter(o=>o.depth>0 && Math.abs(o.x-this.focus)<875*ZOOM_NEAR/ZOOM);
    for (const obj of visible) this.prop(c,obj,true);
    for (const obj of visible) this.prop(c,obj,false);
    const light = c.createLinearGradient(0,0,0,h);
    light.addColorStop(0,this.light.sky); light.addColorStop(.21,'#ffffff06');
    light.addColorStop(.42,'#f7fbdb00'); light.addColorStop(.72,'#1e523c0a'); light.addColorStop(1,'#09253395');
    c.fillStyle = light; c.fillRect(0,0,1280,h);
    // 林の切れ間から道を横切る木陰。
    c.save(); c.translate(-this.focus%1170,0); c.transform(1,0,.83,1,0,0);
    for(let x=-1170;x<2800;x+=1170) {
      const shade = c.createLinearGradient(x,0,x+750,0);
      shade.addColorStop(0,'#17343600'); shade.addColorStop(.23,'#18373f52');
      shade.addColorStop(.4,'#122b3f70'); shade.addColorStop(.52,'#10203720');
      shade.addColorStop(.65,'#16294339'); shade.addColorStop(1,'#16243200');
      c.fillStyle=shade; c.fillRect(x,0,750,h);
    }
    c.restore();
  }

  private foreground(c:Ctx,g:ScrollBattle,aim?:Point) {
    const near=this.front, h=c.canvas.height, top=h-near.canvas.height;
    near.clearRect(0,0,1280,near.canvas.height);
    near.save();
    near.imageSmoothingEnabled=false;
    near.translate(0,-top);
    // 手前の枝葉は横長画面でも同じ高さまでに留める。
    near.save();
    near.translate(0,h-this.ground-236);
    for (const o of this.village.props) {
      if (o.depth<0 && Math.abs(o.x-this.focus)<635*ZOOM_NEAR/ZOOM) this.prop(near,o,false);
    }
    near.restore();
    drawBank(near,this.nearBank,this.focus,scaleAt(BANK_DEPTH.front),h,1.83);
    // 下端だけの小さな描画面で、足元・予告・狙いに重なる部分を局所的に透かす。
    near.globalCompositeOperation='destination-out';
    const clear=(at:Point,r:number)=>{
      const p=this.surface(at);
      const width=r*p.k, height=.66*width;
      if (p.y+height<top || p.x+width<0 || p.x-width>1280) return;
      near.drawImage(this.opening,p.x-width,p.y-height,width*2,height*2);
    };
    for (const b of g.heroes) if (b.hp) clear(b,99);
    for (const e of g.enemies) if (e.awake && e.hp) clear(e,e.boss ? 177 : 76);
    if (g.warning) for (const m of g.marks) clear(m,(g.sweep ? VALLEY.sweep : VALLEY.flame)*1.6);
    if (g.sight) clear({...g.sight.to,z:0},124);
    if (aim) clear(aim,125);
    near.restore();
    c.drawImage(near.canvas,0,top);
  }

  private ring(at: { x: number; depth?: number }, r: number, color: string, stroke: string, weight: number) {
    const c = this.ctx;
    c.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = i * TAU / 64;
      const p = this.surface({ x:at.x+cos(a)*r, depth:(at.depth ?? 0)+sin(a)*r, z:0 });
      c.lineTo(p.x,p.y);
    }
    c.closePath(); c.fillStyle=color; c.fill();
    c.lineWidth=weight; c.strokeStyle=stroke; c.stroke();
  }

  /** 内側が安全な輪。外と内の縁を描き、内から外へ満ちる。安全な所は緑の縁で示す */
  private donut(at: { x: number; depth: number; r: number }, hole: number, color: string, stroke: string, t: number, fill: string) {
    const c = this.ctx;
    const loop = (r: number) => { for (let i = 0; i <= 64; i++) { const a = i*TAU/64, p = this.surface({ x: at.x+cos(a)*r, depth: at.depth+sin(a)*r, z: 0 }); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); } c.closePath(); };
    for (const [r, col] of [[at.r, color], [hole+(at.r-hole)*t, fill]] as const) { c.beginPath(); loop(r); loop(hole); c.fillStyle = col; c.fill('evenodd'); }
    this.ring(at, at.r, '#0000', stroke, 4); this.ring(at, hole, '#7dffb822', '#7dffb8', 4);
  }

  private basicPath(g: ScrollBattle, s: DrawnAttack, flight?: number) {
    const c = this.ctx;
    const ink = g.heroes[s.owner].def.color;
    const at = (t: number) => {
      const point=basicPoint(s,t);
      return s.gravity ? project(point,this.focus,this.ground) : this.surface(point);
    };
    const end = flight ?? 1, start = flight === undefined ? 0 : Math.max(0, end-.28);
    const p = at(end);
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    const count = s.gravity || this.terrain.slope ? 32 : 1;
    for (let i=0;i<=count;i++) {
      const v = at(start+(end-start)*i/count);
      c.lineTo(v.x,v.y);
    }
    c.lineWidth = 7 + s.strength*3; c.strokeStyle = '#221433b8'; c.stroke();
    c.lineWidth -= 3; c.strokeStyle = ink; c.stroke();
    const guide=unit(g.heroes[s.owner])?.guideMult;
    if(guide && s.kind==='arrow') {
      // 着弾点と連鎖経路は常に表示。ミントは精密な白い予測線が長くなる。
      const t=Math.min(1,300*guide/Math.max(1,Math.hypot(s.to.x-s.from.x,s.to.depth-s.from.depth)));
      const a=at(0),b=at(t);
      c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y);
    }
    c.lineWidth = 2; c.strokeStyle = '#fffbe2'; c.stroke();
    spot(c,p.x,p.y,28+24*s.strength,ink+'cc');
    if (flight !== undefined) {
      const r = 13+10*s.strength;
      c.drawImage(this.art.images.orb,p.x-r,p.y-r,2*r,2*r);
    } else {
      if (s.gravity) this.ring(s.to,s.radius,ink+'38','#fff6bf',3);
      c.translate(p.x,p.y);
      c.fillStyle='#fffef1';
      c.beginPath(); c.arc(0,0,4,0,TAU); c.fill();
      for (let i=0;i<4;i++) { c.rotate(PI/2); c.fillRect(8,-2,11,4); }
    }
    c.restore();
  }

  private actors(g: ScrollBattle) {
    const c = this.ctx;
    const P = (p: Point) => project(p,this.focus,this.ground);
    const terrain = g.terrain;
    const view = 890 * ZOOM_NEAR / ZOOM;
    // 高台は足元より先に描く。
    for (const hill of terrain.hills) if (Math.abs(hill.x-this.focus) < view+hill.r) drawHill(c,hill,P,this.land);
    // 奥の英雄を大きな翼で隠さない。足元の位置と予告範囲は元の座標を使う。
    type Body = ScrollBattle['hero'] | ScrollBattle['enemies'][number];
    // 手前に立つ中ボスや大型の敵と重なる英雄は、そのすぐ手前に出す（DECISIONS 757）。
    const mids = g.enemies.filter(e => (e.mid || !e.boss && e.stats.radius >= 60) && !e.waiting && e.dead < .62);
    const layer = (b: Body | Wall) => frontLayer(b, mids);
    const list = [...g.heroes.filter(h => !(h.foe && h.hp && this.finale === 'won')), ...g.enemies.filter(e => !e.waiting)].filter(b => b.dead < .62 && Math.abs(b.x-this.focus)<view)
      .sort((a,b) => layer(b)-layer(a));
    const lift = (b: Body) => liftAt(terrain,b);
    for (const b of list) {
      const p = P({ ...b,z:lift(b) });
      const boss = 'boss' in b && b.boss, r = p.k*(boss ? 139 : 42);
      c.save(); c.translate(p.x,p.y); c.rotate(.31); c.scale(1,.35);
      spot(c,r*.37,0,r*1.27,'#0b151ed6'); c.restore();
      if ('index' in b && b.hp) {
        const cover=unit(b)?.intercept;
        if(cover && b.walking && g.manual && g.hero===b) this.ring(b,cover,'#42ceff20','#9ae6ff',2);
        // 仲間をかばった瞬間は、かばえる範囲を見せる。レオナの旗槍で加速する範囲は、いつも薄く見せる（DECISIONS 771）
        if(cover && b.fx.coverTime>0) drawArea(c,this.at,b,cover,this.clock,{color:'#7fdcff',alpha:b.fx.coverTime/.3});
        const lead=unit(b)?.flagBearer?.radius;
        if(lead) drawArea(c,this.at,b,lead,this.clock,{color:AREA_INK.banner,quiet:true,squash:.6});
        if(b.fx.actions) this.ring(b,39,'#ffc65321','#ffd26e',2);
        if(b.fx.barrier>0) this.ring(b,43,'#5eddff19','#8decff',2);
        if (b.shield) this.ring(b,290,'#51ccff1f','#73cfff',3);
        if (b.buff) this.ring(b,41,'#ffd26240','#ffd262',3);
        this.ring(b,34,'#142d3d36',b.foe ? '#ff4a4ad0' : b.def.color+'a9',2);
      }
    }
    // 雑魚の構え：突進の予告線（伸びていく赤い帯）と、山なりの投げ弾の着弾円。
    for (const e of g.enemies) {
      if (!e.hp || Math.abs(e.x-this.focus) > view) continue;
      if (e.rushTell > 0) {
        const full = e.air ? .4 : .75, t = 1 - e.rushTell / full;
        this.band(e, e.aim, e.stats.radius*.9, '#ff3b2e33', '#ff6a4a', t);
      }
      if (e.boss && g.warning > 0) {
        const move = BOSS_MOVE[g.move];
        const pulse = .5 + .5*sin(this.clock*14);
        this.ring(e,120+pulse*14,move.color+'30',move.color,4);
      }
    }
    this.omenGround(g); this.midGround(g);
    for (const l of g.lobs) {
      const t = l.time / l.duration;
      this.ring(l.to,l.radius,l.kind === 'bomb' ? '#ff591e2e' : '#ff9b2e26','#ffb36a',3);
      this.ring(l.to,l.radius*t,'#ff5b2440','#ffe0a0',2);
      const at = { x:l.from.x+(l.to.x-l.from.x)*t, depth:l.from.depth+(l.to.depth-l.from.depth)*t,
        z:l.from.z+(l.to.z-l.from.z)*t + .5*1500*l.duration*l.duration*t*(1-t) };
      const p = P(at);
      const size = (l.kind === 'bomb' ? 34 : 24)*p.k;
      c.drawImage(this.art.images[l.kind === 'bomb' ? 'bomb' : 'orb'],p.x-size/2,p.y-size/2,size,size);
    }
    if (g.warning) {
      const progress = 1 - g.warning/g.warningMax;
      const radius = g.sweep ? VALLEY.sweep : g.flameRadius;
      if (g.move === 'charge' && g.marks.length > 1 && g.boss) {
        this.band(g.boss, g.marks[g.marks.length-1], radius, '#ef19233a', '#fa4436', progress);
      } else for (const mark of g.marks) {
        this.ring(mark,radius,'#c308254a','#ffceb2',6);
        this.ring(mark,radius,'#ef19232e','#fa4436',3);
        this.ring(mark,radius*progress,'#ff35263a','#ffc773',2);
      }
    }
    for(const z of g.powers.fields) {
      // 効いている範囲と残り時間。雷雲は使い手について動き、炎の道のように重なる物と画面より広い物は薄く描く（DECISIONS 771）
      const at=z.kind==='storm' ? {x:z.h.x,depth:z.h.depth} : {x:z.x,depth:z.depth??0};
      const quiet=z.kind==='storm' || z.kind==='fire' && g.powers.fields.filter(f=>f.h===z.h && f.kind==='fire').length>2;
      drawArea(c,this.at,at,z.radius,this.clock,{color:AREA_INK[z.kind],left:z.time/z.max,quiet,foe:z.h.foe,alpha:clamp(z.time*3,0,1)});
      if(z.kind==='keg') {
        const p=this.surface(z);
        c.drawImage(this.art.images.keg,p.x-18,p.y-40,36,40);
      }
    }
    for(const z of g.links.zones) drawArea(c,this.at,{x:z.at.x,depth:z.at.depth??0},z.radius,this.clock,{color:AREA_INK[z.frost ? 'frost' : 'fire'],left:z.left/ACTION_SEC});
    // 旗は輪の中心の少し奥に立て、布が仲間の頭より上に出るようにする（DECISIONS 770）
    const flags=g.powers.fields.filter(z=>z.kind==='banner').map(z=>({z,x:z.x-34*(z.h.foe ? -1 : 1),depth:Math.min(VALLEY.back,(z.depth??0)+24)}))
      .sort((a,b)=>b.depth-a.depth);
    // 奥の仲間よりは手前に、手前の仲間よりは奥に描く
    const raise=(front:number)=>{ while(flags[0]?.depth>=front) {
      const f=flags.shift()!;
      c.save(); c.globalAlpha=clamp(f.z.time*3,0,1); drawFlag(c,this.surface({...f,z:0}),this.clock,f.z.max-f.z.time,!!f.z.move.w.bannerCall); c.restore();
    } };
    for(const pet of [...g.powers.pets].sort((a,b)=>(b.depth??0)-(a.depth??0))) {
      const img=this.art.images['pet:'+pet.kind], spec=this.art.manifest.familiars?.[pet.kind];
      if(!img||!spec||pet.hp<=0) continue;
      const p=this.surface(pet),anim=spec.animations[pet.wait>.6?'shoot':'idle'];
      const frame=Math.floor(this.clock*anim.fps)%anim.frames;
      const w=spec.frameWidth,h=spec.frameHeight;
      this.ring(pet,22,'#1b112c60','#ffe584',2);
      c.save(); c.translate(round(p.x),round(p.y));c.scale(p.k*pet.h.face,p.k);
      c.drawImage(img,frame*w,anim.row*h,w,h,-round(w/4),-round(h/2),round(w/2),round(h/2));
      c.restore();
    }
    const sight = g.sight;
    if (sight) {
      c.fillStyle='#0d102740';
      c.fillRect(0,0,c.canvas.width,c.canvas.height);
      this.ring(sight.from,40,'#ffea822b',g.heroes[sight.owner].def.color,4);
      for(const {a} of g.links.path(sight)) this.ring(a,48,'#ffdf592b','#ffe57e',5);
      if (sight.kind === 'slash') {
        this.ring(sight.to,34,'#ff64852b','#fff0bb',3);
        for (const e of g.enemies) if (e.awake && e.hp && inSlash(sight,e)) {
          this.ring(e,e.boss ? 78 : 33,'#ff648542','#ff9daf',4);
        }
      }
    }
    // 岩と体を奥から順に重ねる。
    const walls = terrain.walls.filter(w => Math.abs(w.x-this.focus) < view);
    const draws: (Body | Wall)[] = [...list, ...walls].sort((a,b) => layer(b)-layer(a));
    for (const b of draws) {
      raise(b.depth ?? 0);
      if (!('hp' in b)) { drawWall(c,b,P({ x:b.x, depth:b.depth, z:liftAt(terrain,b) }),this.land); continue; }
      const hero = 'index' in b;
      const held = hero ? g.held?.(b).e : b;
      if (held?.frozen && !held.stun && b.hp) this.ring(b,45,'#7be1ff88','#d9ffff',3);
      const guard=hero ? b.fx.cover : undefined;
      const reach=hero ? .66*sin(PI*b.fx.coverTime/.3) : 0;
      const rise = hero ? 0 : b.air;
      const sheetId = hero ? (b.form ? unit(b)?.fieldForm?.sheet : undefined) ?? b.def.id : b.sprite;
      const p=this.surface(guard?{x:b.x+(guard.x-b.x)*reach,depth:b.depth+((guard.depth??0)-b.depth)*reach,z:rise}:{...b,z:rise});
      if(held && b.hp) {
        const f=held.fx, status=f.sleep?'Zzz':f.magnet?'磁×'+f.magnet:f.root?'拘束':f.mark?'◆':'';
        if(status) this.text(status,p.x,p.y-(held.boss?155:66)*p.k,17,'#fffab1','#432754');
      }
      c.save(); c.translate(round(p.x),round(p.y)); c.scale(p.k,p.k);
      if (!hero && b.boss) {
        const frame = this.art.manifest.units![b.sprite];
        const fit = bossFraming(p,frame.frameWidth,frame.frameHeight,b.face,c.canvas.height);
        c.translate(round(fit.offset),0); c.scale(fit.scale,fit.scale);
        if (g.warning > 0) this.windup(g, b);
      }
      c.translate(-round(b.x),-this.ground);
      // 地中や影を渡る間は姿を見せない（DECISIONS 733）
      if (!hero && this.buried(g, b)) c.globalAlpha = 0;
      const act = hero ? this.heroAction(g, b) : b.mid ? this.midAction(g, b) : undefined;
      const anim = act?.anim ?? this.anim(b, hero ? false : b.tell > 0 || b.rushTell > 0 || g.omens.now?.e === b || !!(b.boss && g.warning));
      const sequence = !hero && b.boss && anim==='cast' ? breathFrames[b.sprite] : undefined;
      if(hero && b.fx.hidden) c.globalAlpha=.44;
      if (hero) this.moving(g, b, p, anim, act?.t, sheetId);
      if (held?.fling) {
        // 飛ばされる間はのけぞって回り、落ちたら寝てから起き上がる（DECISIONS 729）
        const f = held.fling, { time, down } = ENERGY.fling, air = f.t < time ? f.t / time : clamp((time + down - f.t) / .16, 0, 1);
        const x = round(b.x), y = this.ground - b.z - held.stats.radius * .6;
        c.translate(x, y); c.rotate((Math.sign(f.speed) || 1) * 1.35 * air); c.translate(-x, -y);
      }
      this.unit(b,sheetId,anim,hero,g.manual && b===g.hero,!hero && b.boss,b.x*.003,sequence,act?.t);
      c.restore();
      if (!hero && b.stats.ai === 'shield' && b.hp) this.guardMark(b, p);
      if (!hero && b.stats.armor && b.hp && !b.fx.bare) this.armorMark(b, p);
      if (!hero && b.hp && (b.broken > 0 || (b.stun ?? 0) > 0 || g.omens.now?.e === b)) this.omenMark(g, b, p);
      if (!hero && (b.mid || b.boss) && b.hp) this.midMark(g, b, p);
      if (!hero && b.boss) this.magic.mouthFlare(this.fx);
    }
    raise(-Infinity);
  }

  /**
   * 英雄のアクション用の動き（DECISIONS 718）：勝利→決めポーズ、ダッシュ中→回避、被弾→のけぞり、引き絞り中→溜め。
   * t はその動きの何割まで進んだか（溜めは引いた強さ）。絵の無い英雄は spriteSheets の代わりの動きになる。
   */
  private heroAction(g: ScrollBattle, b: ScrollBattle['heroes'][number]): { anim: AnimName; t: number } | undefined {
    if (!b.hp) return undefined;
    if (this.finale === 'won') {
      this.wonAt ??= this.clock;
      return { anim: 'pose', t: clamp((this.clock - this.wonAt) / POSE_SEC, 0, .999) };
    }
    // 溜めで動きの前半、放って後半を見せる（DECISIONS 725）
    if (b.charge) return { anim: b.charge.slot === 1 ? 'skill1' : 'skill2', t: .5 * (1 - b.charge.left / b.charge.max) };
    if (g.energy !== undefined && b.swing > 0 && b.casting && b.castSlot) return { anim: b.castSlot === 1 ? 'skill1' : 'skill2', t: clamp(.5 + .5 * (1 - b.swing / ENERGY.cast.swing), 0, .999) };
    if (b.dashTime > 0) return { anim: 'dodge', t: clamp(1 - b.dashTime / DASH.duration, 0, .999) };
    // 技ごとの動き。無い英雄は大技の動きで代用する（DECISIONS 721）
    if (b.swing > 0) return b.casting && b.castSlot ? { anim: b.castSlot === 1 ? 'skill1' : 'skill2', t: clamp(1 - b.swing / .44, 0, .999) } : undefined;
    if (b.hit > 0) return { anim: 'flinch', t: clamp(1 - b.hit / HIT_TIME, 0, .999) };
    if (g.sight && g.sight.owner === b.index) return { anim: 'charge', t: clamp((g.sight.power ?? POWER_MAX) / POWER_MAX, 0, .999) };
    return undefined;
  }

  /** 技と回避の間は体を大きく動かし、通った跡に残像を置く（DECISIONS 725）。c は足元が原点の座標 */
  private moving(g: ScrollBattle, h: ScrollBattle['hero'], p: { x: number; y: number; k: number }, anim: AnimName, t: number | undefined, sheet: string) {
    const c = this.ctx, pose = g.energy === undefined ? undefined : castPose(h), foot = [round(h.x), this.ground] as const;
    const list = this.ghosts.get(h.index) ?? [];
    this.ghosts.set(h.index, list);
    // 本体と残像それぞれの踏み込み先で接地させる。坂でも足が浮いたり埋まったりしない。
    const apply = (q: Pose, face: number, at:Point) => {
      const dx=q.dx*face, depth=at.depth??0;
      const dy=surfaceHeight(this.terrain,at.x+dx,depth)-surfaceHeight(this.terrain,at.x,depth);
      c.translate(foot[0]+dx,foot[1]-dy);
      c.rotate(q.tilt*face); c.scale(q.sx,q.sy); c.translate(-foot[0],-foot[1]);
    };
    const alpha = c.globalAlpha;
    for (const s of list) {
      const q = this.surface(s.at);
      c.save();
      c.translate(foot[0] + (q.x-p.x)/p.k, foot[1] + (q.y-p.y)/p.k); c.translate(-foot[0], -foot[1]);
      if (s.pose) apply(s.pose, s.face, s.at);
      c.globalAlpha = alpha * .5 * (1 - s.age/GHOST.life);
      this.image(s.sheet, s.anim, foot[0], foot[1], s.face, s.t ?? 0);
      c.restore();
    }
    if (pose) apply(pose, h.face, h);
    if ((pose || h.dashTime > 0) && this.clock - (this.ghostAt[h.index] ?? -1) >= GHOST.every) {
      this.ghostAt[h.index] = this.clock;
      list.push({ at: { x: h.x, depth: h.depth, z: h.z }, anim, t, pose, face: h.face, sheet, age: 0 });
    }
  }
  private ghostAt: number[] = [];

  /** ボスの構え。技ごとに体の動きを変え、見て覚えられるようにする（DECISIONS 717）。 */
  private windup(g: ScrollBattle, e: ScrollBattle['enemies'][number]) {
    const c = this.ctx;
    const t = 1 - g.warning / g.warningMax;
    switch (g.move) {
      case 'charge': c.translate(-e.rushX*e.face*24*t, 6*t); c.scale(1+.08*t, 1-.1*t); break;
      case 'sweep': c.rotate(sin(t*PI*6)*.05*t); c.scale(1+.05*t, 1+.05*t); break;
      case 'volley': c.translate(0, -18*t); break;
      case 'summon': c.translate(sin(this.clock*60)*4*t, 0); break;
      default: c.scale(1+.07*t, 1+.07*t);
    }
    c.filter = 'drop-shadow(0 0 ' + round(6+10*t) + 'px ' + BOSS_MOVE[g.move].color + ')';
  }

  /** 防御の種類の印。頭の上に「甲・重・厚」（DECISIONS 721） */
  private armorMark(e: ScrollBattle['enemies'][number], p: { x: number; y: number; k: number }) {
    const c = this.ctx, a = ARMORS[e.stats.armor!.kind];
    const x = p.x - 32*p.k, y = p.y - (e.stats.radius*2 + 14)*p.k;
    c.save();
    c.fillStyle = '#1b2036e8'; c.strokeStyle = a.color; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(x-12,y-12); c.lineTo(x+12,y-12); c.lineTo(x+12,y+3); c.lineTo(x,y+14); c.lineTo(x-12,y+3); c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = a.color; c.font = 'bold 15px "DotGothic16", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(a.name[0], x, y-2);
    c.restore();
  }

  /** 中ボスの技が当たった跡（刃の光・衝撃の輪） */
  private midBursts: { t: number; mid: NonNullable<ScrollEvent['mid']>; color: string }[] = [];
  private midFlash(e: ScrollEvent): ScrollEvent[] {
    const m = e.mid!;
    this.midBursts.push({ t: 0, mid: m, color: e.color });
    const { shape, floor } = midMove(m.move);
    // 帯の技は刃の光だけ、体当たりと着地は土ぼこり、ほかは技の色の光。輪の技は輪にそって散らす。
    const at = (a: { x: number; depth: number }, n: number) => ({ ...e, mid: undefined, kind: shape.kind === 'leap' || shape.kind === 'around' ? 'dirt' as const : floor?.edge === '#ffb04a' ? 'fire' as const : 'magic' as const, x: a.x, depth: a.depth, n });
    return m.areas.filter(a => !a.to).flatMap(a => a.hole
      ? Array.from({ length: 8 }, (_, i) => at({ x: a.x + cos(i*TAU/8)*(a.r+a.hole!)/2, depth: clamp(a.depth + sin(i*TAU/8)*(a.r+a.hole!)/2, VALLEY.front, VALLEY.back) }, 130))
      : [at(a, Math.min(260, a.r * 1.9))]);
  }
  /** 構えは動きの前半で止め、当たる瞬間から後半を流す */
  private midAction(g: ScrollBattle, b: ScrollBattle['enemies'][number]): { anim: AnimName; t: number } | undefined {
    const c = g.mids.now?.e === b ? g.mids.now : undefined;
    if (!b.hp || b.broken > 0) return;
    if (c) return { anim: midMove(c.move).anim, t: c.go ? (midMove(c.move).shape.kind === 'dash' ? .45 + .4*c.go.t/c.go.time : .3) : .4*(1 - c.left/c.max) };
    if (b.swing > .31) return { anim: b.casting ? 'cast' : 'attack', t: .43 + .57*(1 - b.swing/.6) };
  }
  /** 中ボスの予告：届く所が満ちたら当たる。毒の床は残る間ずっと見せる（DECISIONS 730） */
  private midGround(g: ScrollBattle) {
    const c = this.ctx;
    for (const p of g.mids.pools) {
      const fade = Math.min(1, p.left), beat = 1 + .03*sin(this.clock*5 + p.x);
      c.save(); c.globalAlpha = fade;
      this.ring(p, p.r*beat, p.floor.color+'4a', p.floor.edge, 2);
      this.ring(p, p.r*.62*beat, p.floor.edge+'30', '#0000', 1);
      for (let i = 0; i < 5; i++) {
        const u = (this.clock*.55 + i*.21 + p.x*.013) % 1, a = i*2.4 + p.x;
        const q = this.surface({ x: p.x + cos(a)*p.r*.65, depth: p.depth + sin(a)*p.r*.65, z: u*46 });
        c.fillStyle = p.floor.edge; c.globalAlpha = fade*(1-u); c.fillRect(round(q.x)-2, round(q.y)-2, 5, 5);
      }
      c.restore();
    }
    const m = g.mids.now;
    if (m && (!m.go || midMove(m.move).shape.kind === 'leap')) {
      const d = midMove(m.move), t = m.go ? 1 : 1 - m.left/m.max, hot = m.locked && sin(this.clock*34) > 0;
      if (!m.go) this.ring(m.e, m.e.stats.radius + 14 + 5*sin(this.clock*14), d.color+'2e', d.color, 4);
      for (const a of m.areas) {
        if (a.hole) this.donut(a, a.hole, m.locked ? '#ff2a1e42' : d.color+'26', hot ? '#fff3c0' : d.color, t, d.color+'30');
        else if (a.to) this.band(a, a.to, a.r, m.locked ? '#ff2a1e42' : d.color+'26', hot ? '#fff3c0' : d.color, t);
        else { this.ring(a, a.r, m.locked ? '#ff2a1e42' : d.color+'26', hot ? '#fff3c0' : d.color, 4); this.ring(a, a.r*t, d.color+'30', '#ffe9a8', 2); }
      }
    }
    for (const b of this.midBursts) for (const a of b.mid.areas) if (a.to) {
      // 刃の光が根元から先へ走る。
      const end = a.to, u = .22 + .78*b.t/.28;
      const at = (k: number) => this.surface({ x: a.x + (end.x-a.x)*k, depth: a.depth + (end.depth-a.depth)*k, z: 26 }), h = at(Math.min(1, u*1.5)), s = at(Math.max(0, u*1.5 - .55));
      const n = Math.hypot(h.x-s.x, h.y-s.y) || 1, nx = -(h.y-s.y)/n, ny = (h.x-s.x)/n, w = a.r*.8*(1-u);
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1-u*.7;
      for (const [k, col] of [[1, b.color], [.4, '#ffffff']] as const) {
        c.fillStyle = col; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(h.x-(h.x-s.x)*.3+nx*w*k, h.y-(h.y-s.y)*.3+ny*w*k);
        c.lineTo(h.x, h.y); c.lineTo(h.x-(h.x-s.x)*.3-nx*w*k, h.y-(h.y-s.y)*.3-ny*w*k); c.closePath(); c.fill();
      }
      c.restore();
    }
  }
  /** 中ボスとボスの頭上：名前とHP。構えの間は、崩すまでの残り（水色） */
  private midMark(g: ScrollBattle, e: ScrollBattle['enemies'][number], p: { x: number; y: number; k: number }) {
    const c = this.ctx, m = g.mids.now?.e === e && !g.mids.now.go ? g.mids.now : undefined;
    const x = round(p.x), y = round(Math.max(e.boss ? 120 : 196, p.y - (e.boss ? 285 : 150)*p.k)), W = e.boss ? 230 : 150;
    const bar = (dy: number, h: number, f: number, col: string) => {
      c.fillStyle = '#1e0f14'; c.fillRect(x-W/2-3, y+dy-3, W+6, h+6);
      c.fillStyle = '#5a3348'; c.fillRect(x-W/2, y+dy, W, h);
      c.fillStyle = col; c.fillRect(x-W/2, y+dy, round(W*clamp(f,0,1)), h);
    };
    c.save();
    bar(0, 9, e.hp/e.maxHp, e.mid?.angry ? '#ff5a3c' : '#ffb03c');
    if (m) bar(14, 6, 1 - m.got/m.need, '#7fe3ff');
    c.font = this.face.replace('$', '19'); c.textAlign = 'center'; c.textBaseline = 'bottom';
    c.lineWidth = 5; c.strokeStyle = '#2a1222'; c.fillStyle = m ? '#ffd27a' : '#fff0d0';
    const text = m ? '！'+midMove(m.move).name : e.mid ? MID_BOSS[e.mid.id].name : g.bossName;
    c.strokeText(text, x, y-5); c.fillText(text, x, y-5);
    c.restore();
  }

  /** 敵の大技の届く所。狙い撃ちは相手を追い、当たる直前に止まる（DECISIONS 724） */
  private omenGround(g: ScrollBattle) {
    const o = g.omens.now;
    if (!o || o.kind === 'boss') return;
    const t = 1 - o.left / o.max, color = OMEN[o.kind].color;
    this.ring(o.e, 52 + 6*sin(this.clock*14), color+'2e', color, 4);
    if (o.target) {
      const at = o.at ?? o.target, r = OMEN_RULE.radius, blink = o.at && sin(this.clock*34) > 0;
      this.ring(at, r, o.at ? '#ff2a1e55' : '#ff8a1e2e', blink ? '#fff3c0' : color, o.at ? 6 : 4);
      this.ring(at, r*(o.at ? 1 - o.left/OMEN_RULE.lock : 1.9 - .9*t), '#0000', '#ffe9a8', 3);
    } else for (const h of g.heroes) if (h.hp) this.ring(h, 40 + 34*(1-t), '#ff3a2a26', color, 4);
  }

  /** 構えている敵の頭上：残り時間と、崩すまでの量。崩れた敵には星を回す */
  private omenMark(g: ScrollBattle, e: ScrollBattle['enemies'][number], p: { x: number; y: number; k: number }) {
    const c = this.ctx, o = g.omens.now?.e === e ? g.omens.now : undefined;
    const x = round(p.x), y = round(Math.max(210, p.y - (e.boss ? 190 : e.stats.radius*2 + 44)*p.k));
    c.save();
    if (!o) {
      c.font = this.face.replace('$', '22'); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 5; c.strokeStyle = '#3a1830'; c.fillStyle = '#ffe15c';
      for (let i = 0; i < 3; i++) {
        const a = this.clock*5 + i*TAU/3, sx = x + cos(a)*30, sy = y + 18 + sin(a)*8;
        c.strokeText('★', sx, sy); c.fillText('★', sx, sy);
      }
    } else {
      const W = 96, bar = (dy: number, h: number, f: number, col: string) => {
        c.fillStyle = '#1e0f14'; c.fillRect(x-W/2-3, y+dy-3, W+6, h+6);
        c.fillStyle = '#5a3348'; c.fillRect(x-W/2, y+dy, W, h);
        c.fillStyle = col; c.fillRect(x-W/2, y+dy, round(W*clamp(f,0,1)), h);
      };
      bar(0, 9, 1 - o.got/o.need, '#7fe3ff');
      bar(13, 4, o.left/o.max, OMEN[o.kind].color);
      c.font = this.face.replace('$', '20'); c.textAlign = 'center'; c.textBaseline = 'bottom';
      c.lineWidth = 6; c.strokeStyle = '#3a0f18'; c.fillStyle = '#fff0b8';
      const name = OMEN[o.kind].name || '大技';
      c.strokeText('！'+name, x, y-5); c.fillText('！'+name, x, y-5);
    }
    c.restore();
  }

  /** 盾持ちの正面の盾。正面からの直進・近接はほとんど通らない。 */
  private guardMark(e: ScrollBattle['enemies'][number], p: { x: number; y: number; k: number }) {
    const c = this.ctx;
    const x = p.x + e.face*e.stats.radius*1.05*p.k, y = p.y - e.stats.radius*1.1*p.k;
    c.save();
    c.fillStyle = '#9fd8ffcc'; c.strokeStyle = '#21405f'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, y-16*p.k); c.lineTo(x+9*p.k*e.face, y-10*p.k); c.lineTo(x+7*p.k*e.face, y+8*p.k); c.lineTo(x, y+16*p.k);
    c.lineTo(x-7*p.k*e.face, y+8*p.k); c.lineTo(x-9*p.k*e.face, y-10*p.k); c.closePath();
    c.fill(); c.stroke();
    c.restore();
  }

  /** 地面の帯。from から to へ、幅 r。progress だけ明るく伸ばす。 */
  private band(from: { x: number; depth?: number }, to: { x: number; depth?: number }, r: number, fill: string, stroke: string, progress: number) {
    const c = this.ctx;
    const dx = to.x-from.x, dd = (to.depth ?? 0)-(from.depth ?? 0), n = Math.hypot(dx,dd) || 1;
    const nx = -dd/n*r, nd = dx/n*r;
    const quad = (f: number) => {
      const pts=[];
      const steps=Math.max(1,Math.ceil(n*f/30));
      for(const side of [1,-1]) for(let i=0;i<=steps;i++) {
        const t=f*(side===1 ? i : steps-i)/steps;
        pts.push(this.surface({x:from.x+dx*t+nx*side,depth:(from.depth??0)+dd*t+nd*side,z:0}));
      }
      return pts;
    };
    const path = (pts: { x:number; y:number }[]) => { c.beginPath(); pts.forEach((p,i)=>i ? c.lineTo(p.x,p.y) : c.moveTo(p.x,p.y)); c.closePath(); };
    c.save();
    path(quad(1)); c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.strokeStyle = stroke; c.stroke();
    path(quad(Math.max(.02,progress))); c.fillStyle = stroke+'55'; c.fill();
    c.restore();
  }

  private projectile(s: Shot) {
    const c = this.ctx;
    const p = this.surface(s);
    const next = this.surface({x:s.x+s.vx*.05,depth:s.depth+s.vd*.05,z:s.z+s.vz*.05});
    const arrow = s.kind !== 'bomb' && s.kind !== 'bolt';
    const img = this.art.images[arrow ? 'arrow' : s.kind === 'bomb' ? 'bomb' : 'orb'];
    c.save(); c.translate(p.x,p.y); c.scale(p.k,p.k);
    c.rotate(Math.atan2(next.y-p.y,next.x-p.x));
    const trail = c.createLinearGradient(-90,0,0,0);
    const ink = s.flight?.color ?? (s.owner < 0 ? '#ff8334' : s.kind === 'bolt' ? '#d783ff' : '#a7ffda');
    const size=1+(s.flight?.pad??0)/18;
    c.scale(size,size);
    trail.addColorStop(0,'transparent'); trail.addColorStop(1,ink);
    c.fillStyle = trail; c.fillRect(-90,-3,90,6);
    c.globalCompositeOperation='lighter'; spot(c,0,0,40,ink); c.globalCompositeOperation='source-over';
    if (s.kind === 'bullet') { c.fillStyle = '#fff8d0'; c.fillRect(-16,-2,24,4); }
    else if (arrow) c.drawImage(img,-27,-6,54,12);
    else c.drawImage(img,-17,-17,34,34);
    c.restore();
  }

  private lighting(c: Ctx) {
    const h = c.canvas.height;
    c.save(); c.globalCompositeOperation = 'screen';
    spot(c,322,25,580,this.light.glow);
    const x = 205 + sin(this.focus * .002)*196;
    c.save(); c.transform(1,0,.58,1,x-100,0);
    for (const i of [0,215,262,767]) {
      const ray = c.createLinearGradient(i,0,i+147,0);
      ray.addColorStop(0,'#ffefa300'); ray.addColorStop(.48,this.light.beam); ray.addColorStop(1,'#ffefa300');
      c.fillStyle = ray; c.fillRect(i,0,147,h*.76);
    }
    c.restore();
    for (let i = 0; i < 57; i++) {
      const u = ((i*227 - this.clock*12-this.focus*.82)%1380+1380)%1380-50;
      const v = h*.12+(i*167%Math.floor(h*.77))+sin(this.clock*.7+i)*18;
      const t = .5 + .48*sin(this.clock*1.9+i*5);
      c.globalAlpha = t; spot(c,u,v,6+t*6,this.light.speck+'99'); c.fillStyle=this.light.speck; c.fillRect(u,v,3,3);
    }
    c.restore();
    c.save(); c.translate(640,h*.47); c.scale(1,h/1050);
    const vignette = c.createRadialGradient(0,0,343,0,0,840);
    vignette.addColorStop(0,'#19112400'); vignette.addColorStop(.7,'#12112a45'); vignette.addColorStop(1,'#0d0d1bba');
    c.fillStyle=vignette; c.fillRect(-640,-550,1280,1140); c.restore();
  }

  private lightweightEffects(g: ScrollBattle) {
    const c=this.ctx;
    for (const s of g.shots) this.projectile(s);
    for (const s of g.impacts) {
      if (s.orb) {
        this.basicPath(g,s.orb,1-s.delay/s.orb.duration);
        continue;
      }
      this.ring(s,s.radius,'#f6872c36','#ffec8e',2);
      const p = this.surface(s);
      const x=p.x+320*s.delay, y=p.y-1050*s.delay;
      spot(c,x,y,88,'#ff7321ee');
      c.fillStyle='#ff9c38'; c.beginPath(); c.moveTo(x+62,y-172); c.lineTo(x-25,y-8); c.lineTo(x+28,y+5); c.fill();
      c.fillStyle='#ffffab'; c.beginPath(); c.arc(x,y,28,0,TAU); c.fill();
    }
    for (const f of this.fx) {
      if (f.kind==='blast') continue;
      const p = this.surface(f);
      c.save();
      c.translate(round(p.x),round(p.y)); c.scale(p.k,p.k); c.translate(-round(f.x),-round(this.ground-f.z));
      const start = f.from && this.surface(f.from);
      const from = start ? {x:f.x+(start.x-p.x)/p.k,z:f.z-(start.y-p.y)/p.k} : undefined;
      this.effect({...f,from},g);
      c.restore();
    }
  }

  override draw(g: ScrollBattle, dt: number, aim?: Point, realDt = dt) {
    const c = this.ctx;
    this.clock += dt;
    // コンボの一瞬のズーム。ズームは実時間で進む（スロー中も同じ長さ）。
    this.punch.t = Math.max(0, this.punch.t - realDt);
    const swell = this.punch.t > 0 ? sin(this.punch.t / .42 * PI) : 0;
    const look = this.look = this.shotAt(g, realDt);
    this.battle = g;
    this.loot?.tick(g, realDt);
    const xs = g.heroes.filter(h => h.hp).map(h => h.x), lead = g.manual ? g.hero.x : Math.max(...xs);
    // 構えている敵とボスは、答えが要るので必ず画面に入れる。
    const must = g.omens.now?.e ?? g.mids.now?.e ?? g.boss;
    // 地点で戦う間は、画面を止めたまま仲間と敵が全員入る倍率にする（DECISIONS 742）
    const arena = g.arena;
    if (arena !== undefined && xs.length) {
      const foes = g.enemies.filter(e => alive(e) && e.awake).map(e => e.x);
      this.fit += (fitZoom(arena - Math.min(...xs, ...foes), Math.max(...xs, ...foes) - arena + 40) - this.fit) * (1 - Math.exp(-dt * 1.6));
    } else if (xs.length) this.fit += (fitZoom(lead - Math.min(...xs, ...(must && must.x > lead - 700 ? [must.x - 40] : [])), must ? must.x - lead + (must.boss ? 60 : 0) : 0) - this.fit) * (1 - Math.exp(-dt * 2.4));
    const still = this.fit * (1 + .16 * swell);
    this.panelShift += (this.panelFraction-this.panelShift)*(1-Math.exp(-realDt*17));
    if(Math.abs(this.panelShift-this.panelFraction)<.001) this.panelShift=this.panelFraction;
    setZoom((still + (Math.max(still, look?.zoom ?? 0) - still) * (look?.k ?? 0)) * (1-this.panelShift*.64));
    this.shakeTime = Math.max(0, this.shakeTime - realDt);
    c.save();
    if (this.shakeTime > 0) {
      const a = this.shakePower * this.shakeTime / .16;
      c.translate(round((Math.random()*2-1) * a), round((Math.random()*2-1) * a * .7));
    } else this.shakePower = 0;
    this.drawScene(g, dt, aim, swell, look);
    this.show.over(c, g, dt, this.face);
    for (const b of this.midBursts) b.t += dt;
    this.midBursts = this.midBursts.filter(b => b.t < .28);
    for (const [i, list] of this.ghosts) { for (const s of list) s.age += dt; this.ghosts.set(i, list.filter(s => s.age < GHOST.life)); }
    this.drawShouts(g, realDt);
    this.drawGo(g, realDt);
    c.restore();
  }

  /** 次の地点へ進む合図。走り出してから、次の敵と戦い始めるまで出す（DECISIONS 742） */
  private goTime = 0;
  /** 右パネルの占有率。戦闘座標はそのまま、絵の中心だけを空いている側に寄せる。 */
  panelFraction=0;
  private panelShift=0;
  private drawGo(g: ScrollBattle, dt: number) {
    this.goTime = g.going && g.site > 0 ? this.goTime + dt : 0;
    if (!this.goTime) return;
    const c = this.ctx, t = this.goTime, x = 1088 + 10 * sin(t * 9), y = c.canvas.height * .4;
    c.save();
    c.globalAlpha = Math.min(1, t / .15);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.font = this.face.replace('$', '58');
    c.lineWidth = 14; c.strokeStyle = '#26142e'; c.strokeText('GO', x - 34, y);
    c.fillStyle = '#ffe15c'; c.fillText('GO', x - 34, y);
    c.beginPath(); c.moveTo(x + 24, y - 30); c.lineTo(x + 74, y); c.lineTo(x + 24, y + 30); c.closePath();
    c.stroke(); c.fill();
    c.restore();
  }

  private drawScene(g: ScrollBattle, dt: number, aim: Point | undefined, swell: number, look?: Look) {
    const c = this.ctx;
    this.approach += ((g.boss ? 1 : 0)-this.approach)*(1-Math.exp(-dt*3.8));
    // 先頭の仲間を画面の中央に（DECISIONS 726）
    const live = g.heroes.filter(h=>h.hp).map(h=>h.x);
    let center = g.arena ?? clamp(g.manual ? g.hero.x : live.length ? Math.max(...live) : this.base, 300, g.edge+85);
    if (swell) center += (this.punch.x - center) * swell * .6;
    this.base += (center-this.base)*(1-Math.exp(-dt*(g.arena === undefined ? 6 : 3)));
    this.focus = this.base;
    // 上下も先頭の仲間を中央に。奥行きの縮みを含めた足元の高さで合わせる。
    const high=c.canvas.height, living=g.heroes.filter(h=>h.hp);
    const lead=g.manual ? g.hero : living.length ? living.reduce((a,b)=>b.x>a.x ? b : a) : undefined;
    if(lead) {
      const goal=this.riseOf(lead), low=Math.min(...living.map(h=>this.riseOf(h))), near=1-Math.exp(-dt*5);
      this.rise=this.rise ? {up:this.rise.up+(goal-this.rise.up)*near, low:this.rise.low+(low-this.rise.low)*near} : {up:goal,low};
    }
    this.ground=round(this.rise ? midLine(high,this.rise.up,this.rise.low) : groundLine(this.terrain,this.focus,high,this.approach));
    if (look) {
      this.focus += (look.x-this.base)*look.k;
      // 見せたい所を、下の札より上の画面中央へ。
      this.ground=round(this.ground+((look.feet ? high*look.feet+look.up*ZOOM : Math.max(midLine(high,look.up,look.low),high*.34+look.up*ZOOM))-this.ground)*look.k);
    }
    this.focus += 640*this.panelShift/ZOOM;
    this.camera = this.focus-640;
    c.imageSmoothingEnabled = false;
    const rendered=this.field?.draw(c,g,this.fx,this.focus,this.ground,this.clock);
    if (!rendered) this.middle(c);
    if (g.stage) { c.globalAlpha=.5; c.fillStyle=g.stage.tint; c.fillRect(0,0,1280,c.canvas.height); c.globalAlpha=1; }
    if (!rendered) this.magic.draw(g,this.fx);
    // 大技の中心と手前のキャラを残し、画面の端だけを暗くする。
    const special=this.fx.find(f=>f.flower||f.technique==='night_fireworks'||f.technique==='smoke_flash');
    if(special) {
      const p=this.surface(special);
      const shade=c.createRadialGradient(p.x,p.y,78,p.x,p.y,610);
      shade.addColorStop(0,'#140e3600');
      shade.addColorStop(1,'#090423');
      c.save();
      c.globalAlpha=Math.min(1,special.age*10,(.76-special.age)*4)*(g.warning ? .25 : .68);
      c.fillStyle=shade; c.fillRect(0,0,1280,c.canvas.height);
      c.restore();
    }
    this.show.under(c,g,dt);
    const spotAt=(p:Point)=>this.surface(p);
    this.loot?.under(c,spotAt);
    this.actors(g);
    this.loot?.over(c,spotAt,this.face);
    if (!g.sight) for (const h of g.heroes) if (h.pending) {
      c.save();
      c.globalAlpha = .45;
      this.basicPath(g,h.pending);
      c.restore();
    }
    if (!rendered) this.lightweightEffects(g);
    for (const f of this.fx) f.age+=dt;
    this.fx=this.fx.filter(f=>f.age<.76);
    if (!rendered) this.foreground(c,g,aim);
    if (aim) {
      const hero=g.heroes[this.aimHero??g.selected];
      const move=this.aimSlot!==undefined ? hero.def.kit?.moves[this.aimSlot] : undefined;
      const start = this.surface({...hero,z:hero.z+35});
      const p = this.surface({...aim,z:0});
      const breath=move?.w.breath;
      if(breath) {
        const {x,depth}=hero,dx=aim.x-x,dd=(aim.depth??0)-depth;
        const angle=Math.atan2(dd,dx),r=clamp(Math.hypot(dx,dd),breath.minRange,breath.maxRange);
        c.beginPath();c.moveTo(start.x,start.y);
        for(let j=-10;j<=10;j++) {
          const a=angle+j*.1*breath.halfDeg*PI/180;
          const v=this.surface({x:x+cos(a)*r,depth:depth+sin(a)*r,z:34});
          c.lineTo(v.x,v.y);
        }
        c.closePath();c.fillStyle='#ffd05942';c.fill();c.strokeStyle='#ffe69c';c.lineWidth=3;c.stroke();
      } else this.ring(aim,move?radiusFor(move):45,'#ffe97938','#fff6bd',3);
      c.strokeStyle='#fffaaf'; c.lineWidth=4;
      c.beginPath(); c.moveTo(start.x,start.y); c.lineTo(p.x,p.y); c.stroke();
      c.fillStyle='#fff'; c.fillRect(p.x-12,p.y-2,24,4); c.fillRect(p.x-2,p.y-12,4,24);
    }
    this.lighting(c);
    this.markTarget(g);
    this.numbers.draw(c,dt,p=>this.surface(p));
    if (g.sight) {
      this.basicPath(g,g.sight);
      for(const {a} of g.links.path(g.sight)) {
        const p=this.surface(a);
        this.text(linkFor(a.def.id,a.def.base)!.name,p.x,p.y-103*p.k,21,'#fff3a4','#3f2049');
      }
    } else if (g.energy === undefined) {
      // 五連射や散弾で同じ仲間の札を重ねない。
      let shown=0;
      for(let i=this.fx.length-1;i>=0;i--) {
        const f=this.fx[i];
        if(!f.linkName || f.helper===undefined || shown & (1<<f.helper)) continue;
        shown|=1<<f.helper;
        const p=this.surface(f);
        c.save();
        c.globalAlpha=clamp((.74-f.age)*5,0,1);
        this.text((f.linkCount===2?'2コンボ ':'コンボ ')+f.linkName,p.x,p.y-58*p.k-f.age*47,20,'#fff3a4','#412048');
        c.restore();
      }
    }
    if (g.combo >= 5 && !this.finale) pixelText(this.ctx, g.combo + ' HIT', 1173, 160, 3, 'yellow');
  }
}
