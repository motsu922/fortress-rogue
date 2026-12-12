/**
 * 本物の広告（AdMob）とアプリ内課金（App Store）の設定（DECISIONS 186・docs/IOS.md の「広告と課金」）。
 * enabled を true にすると、iPhone アプリのときだけ本物に切り替わる（ブラウザ版はずっとテスト用の仮の画面）。
 * 広告の ID は、最初は Google が配っているテスト用（本物のお金は動かない）。AdMob で作った ID に差し替える。
 */
export const MONETIZE = {
  /** 本物に切り替える（アカウントの準備ができたら true） */
  enabled: false,
  /** 広告だけ先に本物（AdMob）にする。課金は enabled が true になるまでテストのまま（DECISIONS 416） */
  ads: true,
  admob: {
    /** 報酬つき動画広告のユニット ID（iOS）。AdMob で作った本物（testing が true のあいだはテスト広告が出る） */
    rewardedIos: 'ca-app-pub-5193181805352704/8936089532',
    /** true のあいだは AdMob にテスト広告を出させる（本番の公開前に false） */
    testing: true,
  },
  /** App Store Connect に登録する商品 ID の先頭（例：'jp.example.arch.' + 'gems_120'） */
  productPrefix: 'jp.motsu.archchronicle.',
} as const;

/** ゲームの中の商品 ID（src/data/shop.ts の GEM_PRODUCTS）→ ストアの商品 ID */
export const storeProductId = (id: string): string => `${MONETIZE.productPrefix}${id}`;
