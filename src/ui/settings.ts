import { notifyStored } from '../platform/storageHook';

export interface Settings {
  quality: 'high' | 'low';
  sfx: boolean;
  bgm: boolean;
  shake: boolean;
  showFps: boolean;
  /** パワー操作：'charge' = 発射ボタン長押しで溜めて離して撃つ / 'numeric' = 数値を指定して撃つ */
  powerMode: 'charge' | 'numeric';
  /**
   * 戦闘の進み方：'realtime' = 全員が同時に動く（わざはクールタイム制） / 'turn' = ターン制 /
   * 'atb' = セミリアルタイム（時間で溜まる行動ゲージ。誰かが動いている間も溜まり続ける。DECISIONS 228・230）
   */
  battleMode: 'realtime' | 'turn' | 'atb';
  /** セミリアルタイムの戦闘速度（1・2・3倍。結果は変わらない） */
  atbSpeed?: number;
  /** 戦闘の進み方を設定画面で自分で選んだか（選んでいなければ既定のセミリアルタイムにする） */
  battleModeChosen?: boolean;
  /** 振動（iPhone アプリでは触覚フィードバック） */
  haptics: boolean;
  /** 省電力：スマホの発熱を抑える（メニューは30コマ・背景の描き直しを間引く・画面全体の発光を切る。DECISIONS 321） */
  powerSave?: boolean;
}

const KEY = 'fortress-rogue.settings.v1';
const DEFAULTS: Settings = { quality: 'high', sfx: true, bgm: true, shake: true, showFps: false, powerMode: 'charge', battleMode: 'atb', haptics: true };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s: Settings = { ...DEFAULTS, ...JSON.parse(raw) };
      // 自分で選んでいない場合は既定のセミリアルタイム（DECISIONS 270）
      if (!s.battleModeChosen) s.battleMode = 'atb';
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

/** いまの戦闘の進み方（?battle=turn|realtime|atb で上書き） */
export function battleModeNow(): 'realtime' | 'turn' | 'atb' {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('battle') : null;
  const m = q ?? settings.battleMode;
  return m === 'turn' || m === 'atb' ? m : 'realtime';
}

/** いまの戦闘の進み方がリアルタイムか。説明文の読み替えに使う（セミリアルタイムは手番の数え方なのでターン制の文） */
export function isRealtimeMode(): boolean {
  return battleModeNow() === 'realtime';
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
