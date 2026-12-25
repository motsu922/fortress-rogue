import type { AimFeedback, AimSensitivity, FineHold } from './aimFine';
import { notifyStored } from '../platform/storageHook';

export interface Settings {
  skipRepeat?: boolean;
  quality: 'high' | 'low';
  sfx: boolean;
  bgm: boolean;
  shake: boolean;
  showFps: boolean;
  /** パワー操作：'charge' = 発射ボタン長押しで溜めて離して撃つ / 'numeric' = 数値を指定して撃つ */
  powerMode: 'charge' | 'numeric';
  // 戦闘の進み方はセミリアルタイムだけ（リアルタイムは DECISIONS 401、ターン制は DECISIONS 402 で廃止）
  /** セミリアルタイムの戦闘速度（1・2・3倍。結果は変わらない） */
  atbSpeed?: number;
  /** 振動（iPhone アプリでは触覚フィードバック） */
  haptics: boolean;
  /** 省電力：スマホの発熱を抑える（メニューは30コマ・背景の描き直しを間引く・画面全体の発光を切る。DECISIONS 321） */
  powerSave?: boolean;
  /** 省電力「強」（DECISIONS 445）：戦闘もずっと 30コマ・敵や味方オートの考える計算を軽く・演出を控えめ。自分で選んだときだけ */
  powerSaveMax?: boolean;
  /** 未設定ならどちらも標準、目盛りは1°ごと（DECISIONS 522） */
  aimSensitivity?: AimSensitivity;
  fineSensitivity?: AimSensitivity;
  fineVibration?: AimFeedback;
  fineSound?: AimFeedback;
  /** 引いた指を止めたら精密狙いに入る。未設定なら標準。 */
  fineHold?: FineHold;
  /** 見下ろし戦闘で選んだ作戦（英雄IDごと）と、技をおまかせにするか（DECISIONS 721） */
  valleyOrders?: { styles: Partial<Record<string, import('../data/battleStyles').BattleStyle>>; skillAuto: boolean };
}

const KEY = 'fortress-rogue.settings.v1';
const DEFAULTS: Settings = { quality: 'high', sfx: true, bgm: true, shake: true, showFps: false, powerMode: 'charge', haptics: true };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = { ...DEFAULTS, ...JSON.parse(raw) } as Settings & { battleMode?: unknown; battleModeChosen?: unknown };
      // 古い設定の「戦闘の進み方」は捨てる（DECISIONS 402）
      delete s.battleMode;
      delete s.battleModeChosen;
      return s;
    }
  } catch {
    /* ストレージ不可でも既定値で動作 */
  }
  const lowEnd = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent) && (navigator.hardwareConcurrency ?? 8) <= 4;
  return { ...DEFAULTS, quality: lowEnd ? 'low' : 'high' };
}

export const settings: Settings = load();

export function saveSettings(): void {
  try {
    const json = JSON.stringify(settings);
    localStorage.setItem(KEY, json);
    notifyStored(KEY, json);
  } catch {
    /* noop */
  }
}

/**
 * いまの戦闘の進み方：いつもセミリアルタイム（DECISIONS 402）。
 * 自動テスト（e2e）だけは、手番の流れを決まった形で確かめるため window.__E2E_TURN_MODE でターン制の進み方を使える
 */
export function battleModeNow(): 'turn' | 'atb' {
  return typeof window !== 'undefined' && (window as unknown as { __E2E_TURN_MODE?: boolean }).__E2E_TURN_MODE ? 'turn' : 'atb';
}

/** スマホ・タブレット（指で触る端末）か */
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || ((navigator.maxTouchPoints ?? 0) > 1 && /Macintosh/.test(navigator.userAgent));
}

/** 省電力が効いているか（自分で選んでいなければ、スマホでは ON） */
export function powerSaveOn(): boolean {
  return settings.powerSave ?? isMobileDevice();
}

/** 省電力「強」が効いているか（DECISIONS 445） */
export function powerSaveMaxOn(): boolean {
  return powerSaveOn() && !!settings.powerSaveMax;
}
