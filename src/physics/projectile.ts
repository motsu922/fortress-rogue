import {
  COLLISION_SUBSTEP,
  GRAVITY,
  POWER_MAX,
  POWER_MIN,
  PROJECTILE_MAX_TIME,
  PROJECTILE_SIDE_MARGIN,
  SELF_HIT_ARM_TIME,
  STRAIGHT_RANGE,
  WIND_ACCEL_PER_UNIT,
} from '../data/balance';
import { LINK_MAX, LINK_PAD, LINK_STACK_POWER, applyLink, linkParts } from '../data/links';
import type { LinkDef } from '../data/links';
import type { WarheadDef, WeaponDef } from '../data/weapons';
import type { Terrain } from '../terrain/terrain';

/** 跳弾が敵に当たったあと、跳ね移れる別の敵までの距離（当たった敵の体の中心から。DECISIONS 301） */
export const BOUNCE_HOP_RANGE = 80;
/** 跳ね移るときの最低の速さ */
const BOUNCE_HOP_MIN_SPEED = 320;

/** 跳弾を (sx,sy) から敵の体の中心 (cx,cy) へ向ける（落ちる分を見込んで少し上へ）。DECISIONS 301・302 */
export function hopToward(p: Projectile, sx: number, sy: number, cx: number, cy: number, speed: number, gravityScale: number): void {
  const dist = Math.max(1, Math.hypot(cx - sx, cy - sy));
  const v = Math.max(speed, BOUNCE_HOP_MIN_SPEED);
  const ft = dist / v;
  p.vx = ((cx - sx) / dist) * v;
  p.vy = ((cy - sy) / dist) * v - 0.5 * GRAVITY * gravityScale * ft;
}

/**
 * 穴・壁際の判定：足もとから PIT_H の高さで左右 PIT_SIDE 以内の両側に地形がある（穴の中）か、
 * WALL_H の高さで片側 WALL_SIDE 以内に地形がある（高い壁のすぐ横）。ゆるい坂では穴にならない
 */
const PIT_SIDE = 70;
/** 穴の中の敵に当たって跳ねるときの速さの上限（横・上） */
const PIT_POP_VX = 30;
const PIT_POP_VY = 200;
const PIT_H = 14;
const WALL_SIDE = 36;
const WALL_H = 24;
function sideWall(terrain: PhysicsEnv['terrain'], t: HitboxView, dir: 1 | -1, reach: number, height: number): boolean {
  const y = Math.round(t.y - height);
  for (let d = t.w / 2 + 2; d <= reach; d += 2) if (terrain.isSolid(Math.round(t.x + dir * d), y)) return true;
  return false;
}
export function enclosed(terrain: PhysicsEnv['terrain'], t: HitboxView): boolean {
  if (sideWall(terrain, t, -1, PIT_SIDE, PIT_H) && sideWall(terrain, t, 1, PIT_SIDE, PIT_H)) return true;
  return sideWall(terrain, t, -1, WALL_SIDE, WALL_H) || sideWall(terrain, t, 1, WALL_SIDE, WALL_H);
}

/**
 * 地形で跳ねたとき、近くの穴（クレーター）・壁際にいる敵へ跳ね戻る先（DECISIONS 302）。
 * 地形を壊して穴を作り、そこへ跳弾を撃つと、穴の壁と敵の間を跳ねて何度も当たる。
 */
export function pitTarget(env: PhysicsEnv, p: Projectile, x: number, y: number): { cx: number; cy: number } | null {
  const ownerTeam = env.tanks.find((t) => t.id === p.ownerId)?.team;
  const f = nearestFoe(env, ownerTeam, (t, cx, cy) => {
    if (t.id === p.ownerId) return Infinity;
    const d = Math.hypot(cx - x, cy - y);
    return d <= BOUNCE_HOP_RANGE && enclosed(env.terrain, t) ? d : Infinity;
  });
  return f ? { cx: f.cx, cy: f.cy } : null;
}

export interface Projectile {
  /** 放射の起点と範囲は発射時に確定。 */
  breath?: import('./breath').BreathCone;
  /** 紅月一閃を投げた時点で消費した影渡りの倍率 */
  smokeBoost?: number;
  rekindleLoss?: number;
  id: number;
  ownerId: number;
  weaponId: WeaponDef['id'];
  generation: number; // 0 = 発射弾, 1 = 分裂子弾
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  prevVy: number;
  warhead: WarheadDef;
  /** 連射：撃つまでの待ち（秒）。待っている間は銃口に止まったまま、見えない */
  hold?: number;
  /** 真っ直ぐな弾の届く距離（px）と、ここまで飛んだ距離（DECISIONS 503） */
  range?: number;
  travel?: number;
  /** 赤星で進化したわざ（無ければ WEAPONS[weaponId]） */
  weapon?: WeaponDef;
  alive: boolean;
  /** 撃った位置（距離ボーナス用。分裂した弾は親から受け継ぐ）（DECISIONS 215） */
  ox?: number;
  oy?: number;
  /** 発射者（パイロット）による風の影響倍率。既定1 */
  windScale?: number;
  /** 貫通弾：残りの地形貫通距離(px) */
  pierceLeft?: number;
  /** 跳弾：残りの跳ね返り回数 */
  bouncesLeft?: number;
  /** 跳弾：いま跳ね返ったばかりの敵（壁で跳ねるまで同じ敵には当たらない。DECISIONS 300） */
  bounceFrom?: number;
  /** 跳弾：跳ね返りで当てた敵（近くの敵へ跳ね移るときは、まだ当てていない敵を選ぶ。DECISIONS 301） */
  bounceHit?: number[];
  /** メテオ弾：急降下済み */
  dived?: boolean;
  /** 敵を貫く弾：もう貫いた敵（同じ敵には1回だけ） */
  passed?: number[];
  /** 扇状攻撃がすでに当たった受け手。 */
  areaRecipients?: number[];
  /** このステップで貫いた敵（advanceProjectiles が取り出して空にする） */
  /** vx・vy：当たった時の弾の速さ（跳ね返る前。頭の判定に使う。DECISIONS 508） */
  passHits?: { x: number; y: number; tankId: number; vx?: number; vy?: number }[];
  /** 仲間投げ：運んでいる仲間 */
  carryId?: number;
  /** 連鎖：通り抜けた味方（同じ味方は1回だけ）と、乗った効果 */
  links?: number[];
  linkDefs?: LinkDef[];
  /** 追尾で曲がった角度の合計（ラジアン。DECISIONS 450） */
  homed?: number;
  /** 使い魔の弾（DECISIONS 449）：置いた本人もほかの味方と同じくすり抜ける（本人の連鎖は撃った時から乗っている） */
  familiar?: boolean;
  /** このステップで起きた連鎖（advanceProjectiles が取り出して空にする） */
  linkHits?: { x: number; y: number; tankId: number }[];
  /** 連鎖で変わった弾：当たり判定の太さの上乗せ・追尾・敵を貫ける数・散弾に分かれる数（advanceProjectiles が分ける） */
  linkPad?: number;
  linkHoming?: { range: number; turnDeg: number };
  linkPierce?: number;
  scatterPending?: number;
  /** 弾の改造（DECISIONS 396）：改造した人（貢献度の取り分用） */
  modBy?: number;
  /** 獲物の印（ノクト）：この敵へ地形を抜けて飛び、近くで少し寄る矢（DECISIONS 371・453） */
  prey?: number;
  /** 星門（アストレア。DECISIONS 380）：いま出てきた門（"組の番号:a|b"）。その門から離れるまで入り直さない */
  gateLock?: string;
  /** 撃った本人の門を通って流星になった */
  meteorized?: boolean;
  /** 蔓の橋（リーフェ。DECISIONS 391）：飛んだ道（x,y,x,y…。着弾前の分だけ残す） */
  vinePath?: number[];
  /** このステップで結晶の壁に跳ね返った所（advanceProjectiles が取り出して空にする。DECISIONS 477） */
  reflectHits?: { x: number; y: number; propId: number }[];
}

/** 星門の1組（アストレア。DECISIONS 380）。a と b のどちらに入っても、もう一方から同じ向き・速さで出る */
export interface GateView {
  id: number;
  ownerId: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  r: number;
  /** 門を通った本人の弾の威力の倍率（スキルLvで伸びる）。無ければ GATE_METEOR.damage */
  meteor?: number;
}
/** 門を通った本人の弾（流星）の威力・爆発の広さの倍率 */
export const GATE_METEOR = { damage: 1.5, blast: 1.3 };

/**
 * 星門：(x,y) が門の中なら、もう一方の門へ移す。移したら true。
 * 出た門から離れるまで（半径の外へ出るまで）は入り直さない。
 */
export function passGate(p: Projectile, gates: readonly GateView[] | undefined, x: number, y: number): boolean {
  if (!gates?.length) return false;
  if (p.gateLock) {
    const [gid, end] = p.gateLock.split(':');
    const g = gates.find((q) => String(q.id) === gid);
    if (g && Math.hypot(x - (end === 'a' ? g.ax : g.bx), y - (end === 'a' ? g.ay : g.by)) <= g.r) return false;
    p.gateLock = undefined;
  }
  for (const g of gates) {
    for (const end of ['a', 'b'] as const) {
      const ex = end === 'a' ? g.ax : g.bx;
      const ey = end === 'a' ? g.ay : g.by;
      if (Math.hypot(x - ex, y - ey) > g.r) continue;
      const ox = end === 'a' ? g.bx : g.ax;
      const oy = end === 'a' ? g.by : g.ay;
      p.x = ox + (x - ex);
      p.y = oy + (y - ey);
      p.gateLock = `${g.id}:${end === 'a' ? 'b' : 'a'}`;
      if (g.ownerId === p.ownerId && !p.meteorized) {
        p.meteorized = true;
        p.warhead = { ...p.warhead, damage: Math.round(p.warhead.damage * (g.meteor ?? GATE_METEOR.damage)), blastRadius: Math.round(p.warhead.blastRadius * GATE_METEOR.blast) };
      }
      return true;
    }
  }
  return false;
}

/** 衝突判定に必要な戦車の矩形情報（読み取り専用ビュー） */
export interface HitboxView {
  id: number;
  x: number; // 接地中心
  y: number; // 接地y
  w: number;
  h: number;
  alive: boolean;
  /** 陣営（同じ陣営の弾はすり抜ける）。無ければ全員に当たる */
  team?: number;
  /** この機体が撃った弾の当たり判定の太さ（px） */
  shotPad?: number;
  /** この機体が撃った弾が敵へ曲がる（ホーミング） */
  homing?: { range: number; turnDeg: number; head?: boolean };
  /** 獲物の印（ノクト）：基本の矢が向かう敵 */
  preyId?: number;
  /** この機体の貫通弾が貫いた敵へのダメージ倍率に足す */
  pierceBonus?: number;
  /** 人が操作している（その弾に、ゆるいエイムアシストがかかる。DECISIONS 237） */
  assist?: boolean;
  /** この機体の貫通弾が貫ける敵の数に足す */
  pierceMaxAdd?: number;
  /** 連鎖：味方の弾がこの体を通り抜けると乗る効果 */
  link?: LinkDef;
  /** 連鎖の判定をこの分だけ太く（魔物：近くを通るだけで連鎖する。DECISIONS 181） */
  linkPad?: number;
}

export interface PhysicsEnv {
  stopsPierce?: (id: number, ownerId: number) => boolean;
  terrain: Terrain;
  tanks: readonly HitboxView[];
  wind: number;
  /** 星門（DECISIONS 380） */
  gates?: readonly GateView[];
  /** 蔓の壁のセル（y * 幅 + x → 置いたキャラの id。DECISIONS 462）：味方の弾は通り抜け、置いた人の連鎖が乗る */
  vines?: ReadonlyMap<number, number>;
  /** 戦場の仕掛け（DECISIONS 477）：弾が当たる物（樽）・弾を跳ね返す結晶の壁・弾を横へ流す突風の帯 */
  blockers?: readonly PropRect[];
  mirrors?: readonly PropRect[];
  gusts?: readonly GustBand[];
}

/** 仕掛けの矩形（x,y は左上） */
export interface PropRect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** 突風の帯（DECISIONS 477）：x0〜x1 の間を飛ぶ弾に、風速 accel の風が足される（全体の風と同じ効き方） */
export interface GustBand {
  x0: number;
  x1: number;
  accel: number;
}
/** 結晶の壁で跳ね返るときの速さの残り */
export const MIRROR_RESTITUTION = 0.92;
const inRect = (r: PropRect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export type Collision =
  | { kind: 'terrain'; x: number; y: number; prevX: number; prevY: number }
  | { kind: 'tank'; x: number; y: number; tankId: number }
  | { kind: 'out'; x: number; y: number; spent?: boolean }
  /** 空中で炸裂（頂点炸裂の弾） */
  | { kind: 'air'; x: number; y: number };

/** 連鎖を弾に乗せる：弾頭の効果と、弾そのもの（大きさ・追尾・貫通・散弾）の変化 */
export function applyLinkToProjectile(p: Projectile, link: LinkDef, spawnScatter = true): void {
  // 複合効果（SSR）は、含まれる効果を全部乗せる
  for (const l of linkParts(link)) {
    p.warhead = applyLink(p.warhead, l);
    if (l.kind === 'size') p.linkPad = (p.linkPad ?? 0) + l.value;
    if (l.kind === 'homing') p.linkHoming = { range: Math.max(p.linkHoming?.range ?? 0, l.value), turnDeg: 140 };
    if (l.kind === 'pierce') p.linkPierce = (p.linkPierce ?? 0) + l.value;
    if (l.kind === 'scatter' && spawnScatter) p.scatterPending = Math.max(p.scatterPending ?? 0, l.value);
  }
}

export function pointInHitbox(t: HitboxView, px: number, py: number, pad = 0): boolean {
  return px >= t.x - t.w / 2 - pad && px <= t.x + t.w / 2 + pad && py >= t.y - t.h - pad && py <= t.y;
}

export function accelerationOf(weapon: WeaponDef, wind: number, windScale = 1): { ax: number; ay: number } {
  return {
    ax: (wind * WIND_ACCEL_PER_UNIT * weapon.windFactor * windScale) / weapon.mass,
    ay: GRAVITY * weapon.gravityScale,
  };
}

/**
 * 銃弾（重力がほとんど効かない真っ直ぐな弾：銃撃・貫通弾・呪いの魔弾など）。
 * 追尾・エイムアシスト・連鎖の追尾で曲げず、強さに関係なくいつも全速で飛ぶ（弱く撃って垂れることもない）。DECISIONS 254
 */
export function isStraightShot(weapon: WeaponDef): boolean {
  return weapon.gravityScale <= 0.1 && !weapon.meteor;
}
/** 真っ直ぐな弾が届く距離（px）。強さ 100 なら無限（今まで通り）（DECISIONS 503） */
export function straightRange(power: number): number {
  if (power >= POWER_MAX) return Infinity;
  const k = Math.max(0, Math.min(1, (power - POWER_MIN) / (POWER_MAX - POWER_MIN)));
  return STRAIGHT_RANGE.MIN + (STRAIGHT_RANGE.MAX - STRAIGHT_RANGE.MIN) * k;
}
/** 発射初速。角度は水平からの仰角(度)、facingで左右。 */
export function launchVelocity(weapon: WeaponDef, angleDeg: number, power: number, facing: 1 | -1) {
  const speed = (weapon.muzzleSpeed * (isStraightShot(weapon) ? 100 : power)) / 100;
  const a = (angleDeg * Math.PI) / 180;
  return { vx: Math.cos(a) * speed * facing, vy: -Math.sin(a) * speed };
}

/** まっすぐ飛ぶ弾が消える高さ：戦場の上の、画面に映る分（BattleScene のカメラの上端 -260 と同じ） */
const STRAIGHT_TOP_MARGIN = 260;

/** 敵の体の中心（HitboxView の中心） */
export function nearestFoe(env: PhysicsEnv, team: number | undefined, pick: (t: HitboxView, cx: number, cy: number) => number): { t: HitboxView; cx: number; cy: number } | null {
  let best: { t: HitboxView; cx: number; cy: number } | null = null;
  let bestD = Infinity;
  for (const t of env.tanks) {
    if (!t.alive || t.team === undefined || t.team === team) continue;
    const cx = t.x;
    const cy = t.y - t.h / 2;
    const d = pick(t, cx, cy);
    if (d < bestD) {
      bestD = d;
      best = { t, cx, cy };
    }
  }
  return best;
}

/**
 * ホーミング：敵の体の中心まで range 以内なら、速さを保ったまま向きを敵へ寄せる（1ステップ最大 turnDeg×dt 度）。
 * 敵が進行方向の前（90°以内）にいる時だけ曲がる（通り過ぎた敵の周りを回らない）。
 */
/**
 * 追尾の効き方（DECISIONS 450）：弾道に沿って少し寄るだけにする。
 * 曲がる速さは turnDeg の turnScale 倍、進む向きから coneDeg 度以内の敵にだけ曲がり、1発で曲がるのは合計 maxTotalDeg 度まで。
 * （それまでは 1秒に 140 度・横 90 度まで曲がり、軌道がはっきり変わって見えた）
 * DECISIONS 454：「もう少し強く」で 0.5・40°・15° → 0.75・55°・25°。
 */
export const HOMING_FEEL = { turnScale: 0.75, coneDeg: 55, maxTotalDeg: 25 };
function steerToward(p: Projectile, env: PhysicsEnv, h: { range: number; turnDeg: number; head?: boolean }, team: number | undefined, dt: number) {
  const budget = (HOMING_FEEL.maxTotalDeg * Math.PI) / 180 - (p.homed ?? 0);
  if (budget <= 0) return;
  const f = nearestFoe(env, team, (_t, cx, cy) => Math.hypot(cx - p.x, cy - p.y));
  if (!f) return;
  // 星の導き：体の中心ではなく頭（上の方）を狙う
  const ty = h.head ? f.t.y - f.t.h + 4 : f.cy;
  const dx = f.cx - p.x;
  const dy = ty - p.y;
  if (Math.hypot(dx, dy) > h.range) return;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 1) return;
  const cur = Math.atan2(p.vy, p.vx);
  let diff = Math.atan2(dy, dx) - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > (HOMING_FEEL.coneDeg * Math.PI) / 180) return;
  const maxTurn = Math.min(budget, ((h.turnDeg * HOMING_FEEL.turnScale * Math.PI) / 180) * dt);
  const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
  p.homed = (p.homed ?? 0) + Math.abs(turn);
  const a = cur + turn;
  p.vx = Math.cos(a) * speed;
  p.vy = Math.sin(a) * speed;
}

/**
 * 獲物の印：獲物の体の真ん中へ寄る（DECISIONS 371）。
 * DECISIONS 453：ほかの追尾と同じく、弾道に沿って少し寄るだけにした（それまでは毎秒320度・どの向きからでも曲がり、遅い矢は速めていた）。
 * 獲物まで range 以内に近づいてから、曲がる速さは毎秒 turnDeg 度、進む向きから coneDeg 度以内の獲物にだけ曲がり、1本で曲がるのは合計 maxTotalDeg 度まで。速さは変えない。
 */
export const PREY_SEEK = { range: 240, turnDeg: 160, coneDeg: 45, maxTotalDeg: 20 };
function steerPrey(p: Projectile, t: HitboxView, dt: number) {
  const budget = (PREY_SEEK.maxTotalDeg * Math.PI) / 180 - (p.homed ?? 0);
  if (budget <= 0) return;
  const dx = t.x - p.x;
  const dy = t.y - t.h / 2 - p.y;
  if (Math.hypot(dx, dy) > PREY_SEEK.range) return;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 1) return;
  const cur = Math.atan2(p.vy, p.vx);
  let diff = Math.atan2(dy, dx) - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > (PREY_SEEK.coneDeg * Math.PI) / 180) return;
  const maxTurn = Math.min(budget, ((PREY_SEEK.turnDeg * Math.PI) / 180) * dt);
  const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
  p.homed = (p.homed ?? 0) + Math.abs(turn);
  const a = cur + turn;
  p.vx = Math.cos(a) * speed;
  p.vy = Math.sin(a) * speed;
}

/**
 * エイムアシスト：人が撃った弾は、敵の近くを通ると少しだけ敵へ曲がる（FPS のエイムアシストのように「うまく狙えた」感じに）。
 * 近いほど強く曲がり、遠くでは曲がらない。真横や後ろの敵へは曲がらない。範囲（px）と、いちばん近いときの曲がる速さ（度/秒）
 */
export const AIM_ASSIST = { range: 220, turnDeg: 110 };
function assistToward(p: Projectile, env: PhysicsEnv, team: number | undefined, dt: number) {
  const f = nearestFoe(env, team, (_t, cx, cy) => Math.hypot(cx - p.x, cy - p.y));
  if (!f) return;
  const dx = f.cx - p.x;
  const dy = f.cy - p.y;
  const d = Math.hypot(dx, dy);
  if (d > AIM_ASSIST.range) return;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 1) return;
  const cur = Math.atan2(p.vy, p.vx);
  let diff = Math.atan2(dy, dx) - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // 進む向きから 70 度より外の敵（もう通り過ぎた・真横）には曲げない
  if (Math.abs(diff) > (70 * Math.PI) / 180) return;
  const k = 1 - d / AIM_ASSIST.range;
  const maxTurn = ((AIM_ASSIST.turnDeg * Math.PI) / 180) * k * dt;
  const a = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
  p.vx = Math.cos(a) * speed;
  p.vy = Math.sin(a) * speed;
}

/**
 * 弾を固定タイムステップ dt だけ進める（半陰的オイラー法）。
 * 1ステップの移動線分を COLLISION_SUBSTEP 以下に分割して判定するため、高速弾でもすり抜けない。
 */
export function stepProjectile(p: Projectile, weapon: WeaponDef, env: PhysicsEnv, dt: number): Collision | null {
  if (p.hold !== undefined && p.hold > 0) {
    p.hold -= dt;
    return null;
  }
  const { ax, ay } = accelerationOf(weapon, env.wind, p.windScale ?? 1);
  p.prevVy = p.vy;
  p.vx += ax * dt;
  // 突風の帯（DECISIONS 477）：帯の中を飛ぶ間だけ、横の風が足される
  if (env.gusts) for (const g of env.gusts) if (p.x >= g.x0 && p.x <= g.x1) p.vx += (accelerationOf(weapon, g.accel, p.windScale ?? 1).ax) * dt;
  p.vy += ay * dt;
  const ownerView = env.tanks.find((t) => t.id === p.ownerId);
  const ownerTeam = ownerView?.team;
  // 追尾：撃ち手の追尾、または連鎖で追尾になった弾
  const homing = p.linkHoming ?? ownerView?.homing;
  const straight = isStraightShot(weapon);
  // 獲物の印（DECISIONS 371）：印の敵がいれば、基本の矢は地形とほかの敵を抜け、その敵の近くで少し寄る（DECISIONS 453）
  if (p.t === 0 && p.generation === 0 && p.prey === undefined && weapon.id === 'normal' && ownerView?.preyId !== undefined) {
    if (env.tanks.some((t) => t.id === ownerView.preyId && t.alive)) p.prey = ownerView.preyId;
  }
  if (p.prey !== undefined) {
    const tgt = env.tanks.find((t) => t.id === p.prey);
    if (tgt?.alive) steerPrey(p, tgt, dt);
    else p.prey = undefined;
  }
  if (p.prey !== undefined) {
    // 獲物へ向かう矢は、ほかに曲げない
  } else if (straight) {
    // 銃弾は曲げない
  } else if (homing && !weapon.meteor && !p.dived) steerToward(p, env, homing, ownerTeam, dt);
  else if (ownerView?.assist && !weapon.meteor && !p.dived && p.carryId === undefined) assistToward(p, env, ownerTeam, dt);
  const x0 = p.x;
  const y0 = p.y;
  const dx = p.vx * dt;
  const dy = p.vy * dt;
  const len = Math.hypot(dx, dy);
  const n = Math.max(1, Math.ceil(len / COLLISION_SUBSTEP));
  const shotPad = (ownerView?.shotPad ?? 0) + (weapon.hitPad ?? 0) + (p.linkPad ?? 0);
  const armed = p.t >= SELF_HIT_ARM_TIME;
  p.t += dt;
  // 真っ直ぐな弾の届く距離（DECISIONS 503）：届く距離まで飛んだら、その場で消える
  if (p.range !== undefined) {
    if ((p.travel ?? 0) >= p.range) return { kind: 'out', x: p.x, y: p.y, spent: true };
    p.travel = (p.travel ?? 0) + len;
  }
  // 飛びすぎた弾は消す。結晶の壁・体での跳ね返りは途中で return するので、ここ（動かす前）でも見る（DECISIONS 492：壁の中に閉じ込められた弾が消えず、手番が進まなかった）
  if (p.t > PROJECTILE_MAX_TIME) return { kind: 'out', x: p.x, y: p.y };
  const terrain = env.terrain;
  const subLen = len / n;
  let freeX = x0;
  let freeY = y0;
  for (let i = 1; i <= n; i++) {
    const sx = x0 + (dx * i) / n;
    const sy = y0 + (dy * i) / n;
    // 星門：門に入ったら、もう一方の門から同じ向き・速さで出る（このステップの残りは次へ）
    if (env.gates && passGate(p, env.gates, sx, sy)) return null;
    for (const tank of env.tanks) {
      if (!tank.alive) continue;
      if (!armed && tank.id === p.ownerId) continue;
      if (p.familiar && tank.id === p.ownerId) continue; // 使い魔の弾は置いた本人に当たらない（DECISIONS 449）
      // 味方（撃った本人以外の同じ陣営）の体はすり抜ける。通り抜けた味方の連鎖が弾に乗る（1発に LINK_MAX 人まで）
      if (tank.id !== p.ownerId && tank.team !== undefined && tank.team === ownerTeam) {
        if (tank.link && !p.carryId && !p.weapon?.smoke && (p.links?.length ?? 0) < LINK_MAX && !p.links?.includes(tank.id) && pointInHitbox(tank, sx, sy, LINK_PAD + (tank.linkPad ?? 0))) {
          p.links = [...(p.links ?? []), tank.id];
          p.linkDefs = [...(p.linkDefs ?? []), tank.link];
          applyLinkToProjectile(p, tank.link);
          // 重ねがけ：2人目の連鎖が乗った弾はさらに強く
          if (p.links.length === 2) p.warhead = { ...p.warhead, damage: Math.round(p.warhead.damage * (1 + LINK_STACK_POWER)) };
          (p.linkHits ??= []).push({ x: sx, y: sy, tankId: tank.id });
        }
        continue;
      }
      if (p.passed?.includes(tank.id)) continue;
      if (p.bounceFrom === tank.id) continue;
      // 獲物へ向かう矢は、獲物にしか当たらない
      if (p.prey !== undefined && tank.id !== p.prey) continue;
      if (pointInHitbox(tank, sx, sy, shotPad)) {
        // 跳ねる弾（DECISIONS 300）：跳ね返りが残っていれば、敵に当てて（直撃ダメージ）跳ね返り、飛び続ける。
        // 壁際など狭い所では、壁と敵の間を跳ねて何度も当たる
        if (weapon.behavior === 'bounce' && tank.id !== p.ownerId && (p.bouncesLeft ?? 0) > 0) {
          (p.passHits ??= []).push({ x: sx, y: sy, tankId: tank.id, vx: p.vx, vy: p.vy });
          const cx = tank.x;
          const cy = tank.y - tank.h / 2;
          let nx = sx - cx;
          let ny = sy - cy;
          // 体の横から当たったら横へ、上下から当たったら上下へ（箱の形に合わせて法線を決める）
          if (Math.abs(nx) / (tank.w / 2 + 1) >= Math.abs(ny) / (tank.h / 2 + 1)) {
            nx = Math.sign(nx || -p.vx || 1);
            ny = 0;
          } else {
            ny = Math.sign(ny || -p.vy || 1);
            nx = 0;
          }
          const dot = p.vx * nx + p.vy * ny;
          const e = weapon.bounce?.restitution ?? 0.7;
          p.bounceHit = [...(p.bounceHit ?? []), tank.id];
          // 近くにまだ当たっていない敵がいれば、そちらへ跳ね移る（固まっていると次々に当たる。DECISIONS 301）
          const hop = nearestFoe(env, ownerTeam, (t, hx, hy) =>
            t.id === tank.id || t.id === p.ownerId || p.bounceHit!.includes(t.id) ? Infinity : Math.hypot(hx - cx, hy - cy) <= BOUNCE_HOP_RANGE ? Math.hypot(hx - sx, hy - sy) : Infinity,
          );
          if (hop) hopToward(p, sx, sy, hop.cx, hop.cy, Math.hypot(p.vx, p.vy) * e, weapon.gravityScale);
          else if (dot < 0) {
            p.vx = (p.vx - 2 * dot * nx) * e;
            p.vy = (p.vy - 2 * dot * ny) * e;
          }
          // 穴の中の敵からは、穴の外へ飛び出さないよう小さく上へ跳ねる（落ちて穴の壁・床で跳ね、また敵へ。DECISIONS 302）
          if (!hop && weapon.gravityScale >= 0.5 && enclosed(env.terrain, tank)) {
            p.vx = Math.max(-PIT_POP_VX, Math.min(PIT_POP_VX, p.vx));
            p.vy = -Math.min(Math.max(Math.abs(p.vy), 150), PIT_POP_VY);
          }
          p.bouncesLeft = (p.bouncesLeft ?? 0) - 1;
          p.bounceFrom = tank.id;
          p.x = freeX;
          p.y = freeY;
          return null;
        }
        // 敵を貫く弾：まだ貫ける数が残っていれば、当たりを記録して飛び続ける
        const pierceMax = (weapon.pierceUnits ? weapon.pierceUnits.max + (ownerView?.pierceMaxAdd ?? 0) : 0) + (p.linkPierce ?? 0);
        if (pierceMax > 0 && tank.id !== p.ownerId && (p.passed?.length ?? 0) < pierceMax && !env.stopsPierce?.(tank.id, p.ownerId)) {
          p.passed = [...(p.passed ?? []), tank.id];
          (p.passHits ??= []).push({ x: sx, y: sy, tankId: tank.id, vx: p.vx, vy: p.vy });
          continue;
        }
        p.x = sx;
        p.y = sy;
        return { kind: 'tank', x: sx, y: sy, tankId: tank.id };
      }
    }
    // 結晶の壁（DECISIONS 477）：当たった面で跳ね返る（体の箱と同じく、横から当たれば横へ、上下なら上下へ）
    if (env.mirrors && p.prey === undefined) {
      // すでに壁の中にいる弾（壁の中で撃った・壁が重なった）は跳ね返さずに抜けさせる（毎回跳ね返ると同じ所に閉じ込められる。DECISIONS 492）
      const m = env.mirrors.find((r) => inRect(r, sx, sy) && !inRect(r, freeX, freeY));
      if (m) {
        const cx = m.x + m.w / 2;
        const cy = m.y + m.h / 2;
        // どの面を越えて入ったかで決める。跳ね返ったあとの向きは必ず壁から離れる向きにする
        // （面の取り違えで壁へ向かったまま戻され、毎回同じ所で止まって手番が進まなかった。DECISIONS 492）
        const outX = freeX < m.x || freeX > m.x + m.w;
        const outY = freeY < m.y || freeY > m.y + m.h;
        const side = outX && outY ? Math.abs(freeX - cx) / (m.w / 2 + 1) >= Math.abs(freeY - cy) / (m.h / 2 + 1) : outX;
        if (side) p.vx = Math.sign(freeX - cx || -p.vx || 1) * Math.abs(p.vx) * MIRROR_RESTITUTION;
        else p.vy = Math.sign(freeY - cy || -p.vy || 1) * Math.abs(p.vy) * MIRROR_RESTITUTION;
        p.x = freeX;
        p.y = freeY;
        (p.reflectHits ??= []).push({ x: sx, y: sy, propId: m.id });
        return null;
      }
    }
    // 樽（DECISIONS 477）：地形と同じく当たって止まる（着いた所で爆風が樽に届いて爆発する）
    if (env.blockers && p.prey === undefined && env.blockers.some((r) => inRect(r, sx, sy))) {
      p.x = sx;
      p.y = sy;
      return { kind: 'terrain', x: sx, y: sy, prevX: freeX, prevY: freeY };
    }
    if (p.prey === undefined && terrain.isSolid(sx, sy)) {
      // 蔓の壁（リーフェ。DECISIONS 462）：味方の弾は通り抜け、置いた人の連鎖が乗る（敵の弾は止まる）
      const vineId = env.vines?.get(Math.floor(sy) * terrain.width + Math.floor(sx));
      if (vineId !== undefined && ownerTeam !== undefined) {
        const vt = env.tanks.find((t) => t.id === vineId);
        if (vt && vt.alive && vt.team === ownerTeam) {
          if (vt.id !== p.ownerId && vt.link && !p.carryId && !p.weapon?.smoke && (p.links?.length ?? 0) < LINK_MAX && !p.links?.includes(vt.id)) {
            p.links = [...(p.links ?? []), vt.id];
            p.linkDefs = [...(p.linkDefs ?? []), vt.link];
            applyLinkToProjectile(p, vt.link);
            if (p.links.length === 2) p.warhead = { ...p.warhead, damage: Math.round(p.warhead.damage * (1 + LINK_STACK_POWER)) };
            (p.linkHits ??= []).push({ x: sx, y: sy, tankId: vt.id });
          }
          freeX = sx;
          freeY = sy;
          continue;
        }
      }
      // 貫通弾は残り距離がある間は地形を通り抜ける
      if ((p.pierceLeft ?? 0) > 0) {
        p.pierceLeft = (p.pierceLeft ?? 0) - subLen;
        continue;
      }
      p.x = sx;
      p.y = sy;
      return { kind: 'terrain', x: sx, y: sy, prevX: freeX, prevY: freeY };
    }
    freeX = sx;
    freeY = sy;
    // まっすぐ飛ぶ弾は、戦場の端（左右）や画面の上を出たらすぐ消える（DECISIONS 430）
    const outStraight = straight && (sx < 0 || sx > terrain.width || sy < -STRAIGHT_TOP_MARGIN);
    if (outStraight || sy > terrain.height + 40 || sx < -PROJECTILE_SIDE_MARGIN || sx > terrain.width + PROJECTILE_SIDE_MARGIN) {
      p.x = sx;
      p.y = sy;
      return { kind: 'out', x: sx, y: sy };
    }
  }
  p.x = x0 + dx;
  p.y = y0 + dy;
  if (p.t > PROJECTILE_MAX_TIME) return { kind: 'out', x: p.x, y: p.y };
  return null;
}
