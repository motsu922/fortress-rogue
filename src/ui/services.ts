import type Phaser from 'phaser';
import type { Backdrop } from '../background/pixelBackground';
import type { Difficulty } from '../core/types';
import type { PilotId, PilotMods } from '../data/pilots';
import type { TankId } from '../data/tanks';
import type { MobKind } from '../data/swarm';
import type { DailyEventKind } from '../data/dailyEvents';
import type { WeaponId } from '../data/weapons';

/** シーン間で共有するサービス */
export const services: { bg: Backdrop | null } = { bg: null };

export interface BattleConfig {
  /** 味方の編成（1枠目がリーダー） */
  team: { tankId: TankId; pilotId: PilotId | null; unitUid?: string; gearMods?: PilotMods }[];
  difficulty: Difficulty;
  /** ボスのいる戦闘（報酬の素材が増える） */
  boss?: boolean;
  /** 敵の総数（報酬計算用） */
  enemyCount: number;
  seed?: number;
  /** 敵の並び（イベント）・相手の3人（対戦） */
  enemies?: { tankId: TankId; level?: number; stars?: number; gearMods?: PilotMods; skillLevels?: Partial<Record<WeaponId | 'passive', number>>; mob?: MobKind; splitFrom?: number }[];
  /** ストーリーの戦闘（ステージID） */
  story?: { stageId: string };
  /** 対戦（ランク戦）：相手の強さの段と名前 */
  /** uid があれば、プレイヤーの守りの編成（DECISIONS 352。対戦の釣り合いの表が効く） */
  arena?: { tier: number; name: string; uid?: string; /** 昇格戦：上がる先のランクの段（DECISIONS 464） */ gate?: number };
  /** 週替わりイベント：週の番号と段（DECISIONS 193） */
  event?: { week: number; tier: number; limited?: string };
  dropMultiplier?: number;
  /** 日替わりの収集イベント：種類と段。paid は入場の回数を払ったか（戦闘の始まりで決まる。DECISIONS 470） */
  dailyEvent?: { kind: DailyEventKind; tier: number; paid?: boolean };
}

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;

/**
 * 画面いっぱいに表示する（DECISIONS 201）。ゲームの大きさは端末の縦横比に合わせて 1280×720 より広がる（Phaser の EXPAND）。
 * 戦場は広がった分まで映す。メニューや戦闘の操作盤は今までどおり 1280×720 で組み、カメラをずらして画面の真ん中に置く。
 * uiOffset は、その 1280×720 の枠の左上が画面のどこにあるか（ゲームの座標）。
 */
export function uiOffset(scene: Phaser.Scene): { x: number; y: number } {
  return { x: Math.round((scene.scale.width - LOGICAL_W) / 2), y: Math.round((scene.scale.height - LOGICAL_H) / 2) };
}
/**
 * 画面の左右の端から、角の丸み・ノッチを避けて内側へ寄せる幅（ゲームの座標。DECISIONS 404）。
 * 端末が教えてくれる安全な範囲（CSS の env(safe-area-inset-*)）を使う。埋め込み（iframe）の中などで 0 になるときも、
 * 横長（縦横比 1.9 以上）のタッチ画面は角が丸い端末がほとんどなので、最低 59 CSS ピクセル空ける（iPhone の横向きの安全な範囲と同じ。左右どちらかにダイナミックアイランドが来る。DECISIONS 405）。
 * 1280×720 の枠より外の余り（uiOffset.x）より大きくはしない（枠の中の配置は崩さない）
 */
export function safeInsetX(scene: Phaser.Scene): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  let css = 0;
  try {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)';
    document.body.appendChild(d);
    const cs = getComputedStyle(d);
    css = Math.max(parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0);
    d.remove();
  } catch {
    css = 0;
  }
  const w = window.innerWidth || 1;
  const h = window.innerHeight || 1;
  if ((navigator.maxTouchPoints ?? 0) > 0 && w / h >= 1.9) css = Math.max(css, 59);
  const k = scene.scale.height / h;
  return Math.max(0, Math.min(uiOffset(scene).x, Math.round(css * k)));
}
/** 1280×720 で組んだ画面を、広がった画面の真ん中へ（カメラをずらす） */
export function centerUi(scene: Phaser.Scene): void {
  const cam = scene.cameras?.main;
  if (!cam) return;
  const o = uiOffset(scene);
  cam.setScroll(-o.x, -o.y);
}

/** 一枚絵を画面全体を覆う大きさに（横長の画面では 1280×720 より広く。はみ出た分は切れる） */
export function coverScreen(scene: Phaser.Scene, img: { width: number; height: number; setScale(s: number): unknown }): void {
  img.setScale(Math.max(Math.max(scene.scale.width, LOGICAL_W) / img.width, Math.max(scene.scale.height, LOGICAL_H) / img.height));
}
