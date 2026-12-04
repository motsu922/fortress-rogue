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
  /** 商品（productId）の購入が済んだら true（取り消し・失敗は false）。受け取りはこの後でゲームが行う */
  purchase(productId: string): Promise<boolean>;
}

let provider: MonetizeProvider | null = null;
export function setMonetizeProvider(p: MonetizeProvider | null): void {
  provider = p;
}
/** 本物の広告・課金が差し込まれていなければ null（ショップはテスト用の仮の画面を出す） */
export function monetizeProvider(): MonetizeProvider | null {
  return provider;
}
