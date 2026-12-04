/**
 * iPhone アプリのときに、本物の広告（AdMob の報酬つき動画）と App 内課金（StoreKit）を差し込む（DECISIONS 186）。
 * MONETIZE.enabled が false、またはブラウザ版なら何もしない（ショップはテスト用の仮の画面のまま）。
 * プラグインは使うときに読む（ブラウザ版の起動を重くしない）。
 */
import { MONETIZE, storeProductId } from '../data/monetizeConfig';
import { setMonetizeProvider } from './monetize';
import { isNativeApp } from './native';

export async function installNativeMonetize(): Promise<void> {
  if (!MONETIZE.enabled || !isNativeApp()) return;
  const { AdMob, RewardAdPluginEvents } = await import('@capacitor-community/admob');
  const { NativePurchases, PURCHASE_TYPE } = await import('@capgo/native-purchases');
  try {
    await AdMob.initialize({ initializeForTesting: MONETIZE.admob.testing });
  } catch {
    /* 広告が使えなくても課金は動かす */
  }

  setMonetizeProvider({
    name: 'AdMob + App Store',
    async rewardedAd() {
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
    },
    async purchase(productId: string) {
      try {
        const t = await NativePurchases.purchaseProduct({ productIdentifier: storeProductId(productId), productType: PURCHASE_TYPE.INAPP, quantity: 1, isConsumable: true });
        return !!t?.transactionId;
      } catch {
        return false; // 取り消し・失敗
      }
    },
  });
}
