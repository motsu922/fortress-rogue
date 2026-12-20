/**
 * 広告（見ると報酬がもらえる動画）とアプリ内課金の差し込み口（DECISIONS 182）。
 * 本物の広告（AdMob など）・ストアの課金（App Store / Google Play）は、ネイティブのプラグインを入れて
 * setMonetizeProvider で差し替える。差し替えるまでは「テスト」：広告は数秒の仮の画面、購入は確認だけで本物のお金は動かない。
 */
export interface MonetizeProvider {
  /** 表示名（設定・ログ用） */
  name: string;
  /** 報酬つき広告を最後まで見たら true（途中で閉じた・出せなかったら false） */
  rewardedAd(placement: string): Promise<boolean>;
  /**
   * 商品（productId）を買う。無ければ課金はまだテスト（広告だけ本物：DECISIONS 416）。支払いが済んだら grant（受け取り）を呼んでからストアの取引を終える（DECISIONS 299）。
   * grant を呼ぶ前にアプリが落ちても、次の起動の recover で受け取れる。済んだら true（取り消し・失敗は false）
   */
  purchase?(productId: string, grant: GrantHandler): Promise<boolean>;
  /** 終わっていない取引（支払い済みで受け取っていない）を受け取る。起動時に呼ぶ。受け取った数 */
  recover?(grant: GrantHandler): Promise<number>;
  /** ストアの値段（その国の通貨の表示。ゲームの商品 ID → '¥160' など）。取れなければ空 */
  prices?(): Promise<Record<string, string>>;
  /** 広告の同意（プライバシーの選択）をやり直せる地域なら true（設定に「広告のプライバシー設定」を出す） */
  hasPrivacyOptions?(): boolean;
  /** 広告の同意の画面を出す */
  showPrivacyOptions?(): Promise<void>;
}

/** 支払い済みの購入を受け取る（ゲームの商品 ID・ストアの取引 ID）。同じ取引 ID は二度受け取らない */
export type GrantHandler = (productId: string, txId: string) => Promise<boolean>;

let provider: MonetizeProvider | null = null;
export function setMonetizeProvider(p: MonetizeProvider | null): void {
  provider = p;
}
/** 本物の広告・課金が差し込まれていなければ null（ショップはテスト用の仮の画面を出す） */
export function monetizeProvider(): MonetizeProvider | null {
  return provider;
}
