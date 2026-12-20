/**
 * iPhone アプリのときに、本物の広告（AdMob の報酬つき動画）と App 内課金（StoreKit）を差し込む（DECISIONS 186・299）。
 * ブラウザ版、または MONETIZE.enabled・ads がどちらも false なら何もしない（ショップはテスト用の仮の画面のまま）。
 * ads だけ true なら広告だけ本物で、課金はテストのまま（DECISIONS 416）。
 * プラグインは使うときに読む（ブラウザ版の起動を重くしない）。
 *
 * 起動の順番（審査で見られる所）：
 * 1. 広告の同意（Google の UMP。EU などで必要な地域だけ同意の画面が出る）
 * 2. App Tracking Transparency（「トラッキングを許可しますか？」。まだ聞いていないときだけ）
 * 3. AdMob の初期化
 * 課金は取引を自分で終える：支払い → ゲームが受け取る → 取引を終える。途中で落ちても次の起動で受け取れる。
 */
import { STORE_PRODUCT_IDS } from '../data/shop';
import { MONETIZE, storeProductId } from '../data/monetizeConfig';
import { monetizeProvider, setMonetizeProvider } from './monetize';
import type { GrantHandler } from './monetize';
import { isNativeApp } from './native';

/** ストアの商品 ID → ゲームの商品 ID */
const gameIdOf = (storeId: string): string | null => STORE_PRODUCT_IDS.find((id) => storeProductId(id) === storeId) ?? null;

export async function installNativeMonetize(onGrant: GrantHandler): Promise<void> {
  if ((!MONETIZE.enabled && !MONETIZE.ads) || !isNativeApp()) return;
  const { AdMob, RewardAdPluginEvents, AdmobConsentStatus } = await import('@capacitor-community/admob');

  // ── 広告：同意 → トラッキングの許可 → 初期化（どれが失敗しても課金は動かす）
  let privacyOptions = false;
  let adsReady = false;
  try {
    let info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) info = await AdMob.showConsentForm();
    privacyOptions = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
    const att = await AdMob.trackingAuthorizationStatus();
    if (att.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
    if (info.canRequestAds !== false) {
      await AdMob.initialize({ initializeForTesting: MONETIZE.admob.testing });
      adsReady = true;
    }
  } catch {
    /* 広告が使えなくても課金は動かす */
  }

  const rewardedAd = async (): Promise<boolean> => {
    if (!adsReady) return false;
    let rewarded = false;
    const handles: { remove(): Promise<void> }[] = [];
    try {
      handles.push(await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => (rewarded = true)));
      const closed = new Promise<void>((resolve) => {
        void AdMob.addListener(RewardAdPluginEvents.Dismissed, () => resolve()).then((h) => handles.push(h));
        void AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => resolve()).then((h) => handles.push(h));
      });
      await AdMob.prepareRewardVideoAd({ adId: MONETIZE.admob.rewardedIos, isTesting: MONETIZE.admob.testing });
      await AdMob.showRewardVideoAd();
      await closed;
      return rewarded;
    } catch {
      return rewarded;
    } finally {
      for (const h of handles) void h.remove();
    }
  };
  const hasPrivacyOptions = () => privacyOptions;
  const showPrivacyOptions = async () => {
    try {
      await AdMob.showPrivacyOptionsForm();
    } catch {
      /* 出せなければ何もしない */
    }
  };
  if (!MONETIZE.enabled) {
    // 広告だけ本物。課金はショップのテスト用の確認画面のまま（DECISIONS 416）
    setMonetizeProvider({ name: 'AdMob', rewardedAd, hasPrivacyOptions, showPrivacyOptions });
    return;
  }

  // ── 課金：取引はゲームが受け取ってから終える
  const { NativePurchases, PURCHASE_TYPE } = await import('@capgo/native-purchases');
  try {
    await NativePurchases.configure({ autoFinishTransactions: false });
  } catch {
    // 自動終了を止められない環境では、保存前に決済が確定しないよう購入を開始しない。
    setMonetizeProvider({ name: 'AdMob', rewardedAd, hasPrivacyOptions, showPrivacyOptions, purchase: async () => false });
    return;
  }
  const finish = async (transactionId: string) => {
    try {
      await NativePurchases.finishTransaction({ transactionId });
    } catch {
      /* 次の起動の recover でもう一度終える（受け取りは取引 ID で二重にならない） */
    }
  };

  setMonetizeProvider({
    name: 'AdMob + App Store',
    rewardedAd,
    async purchase(productId: string, grant: GrantHandler) {
      try {
        const t = await NativePurchases.purchaseProduct({ productIdentifier: storeProductId(productId), productType: PURCHASE_TYPE.INAPP, quantity: 1, isConsumable: true });
        if (!t?.transactionId) return false;
        if (!await grant(productId, t.transactionId)) return false;
        await finish(t.transactionId);
        return true;
      } catch {
        return false; // 取り消し・失敗
      }
    },
    async recover(grant: GrantHandler) {
      let n = 0;
      try {
        const { transactions } = await NativePurchases.getUnfinishedTransactions();
        for (const t of transactions) {
          const id = gameIdOf(t.productIdentifier);
          if (!id || !t.transactionId) continue;
          if (!await grant(id, t.transactionId)) continue;
          await finish(t.transactionId);
          n++;
        }
      } catch {
        /* 取れなければ次の起動で */
      }
      return n;
    },
    async prices() {
      try {
        const { products } = await NativePurchases.getProducts({ productIdentifiers: STORE_PRODUCT_IDS.map((id) => storeProductId(id)), productType: PURCHASE_TYPE.INAPP });
        const out: Record<string, string> = {};
        for (const p of products) {
          const id = gameIdOf(p.identifier);
          if (id && p.priceString) out[id] = p.priceString;
        }
        return out;
      } catch {
        return {};
      }
    },
    hasPrivacyOptions,
    showPrivacyOptions,
  });
  // 前回の起動で支払い済みのまま受け取っていない購入
  void monetizeProvider()?.recover?.(onGrant);
}
