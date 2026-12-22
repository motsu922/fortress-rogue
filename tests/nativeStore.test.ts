import { expect, it, vi } from 'vitest';
import { installNativeMonetize } from '../src/platform/nativeMonetize';
import { monetizeProvider } from '../src/platform/monetize';
import { MONETIZE } from '../src/data/monetizeConfig';
import { STARTER_TEAM } from '../src/meta/collection';

const sdk = vi.hoisted(() => ({
  initialize: vi.fn(), prepareRewardVideoAd: vi.fn().mockRejectedValue(new Error('offline')),
  purchaseProduct: vi.fn().mockResolvedValue({ transactionId: 'tx1' }), finishTransaction: vi.fn(),
}));
vi.mock('../src/platform/native', () => ({ isNativeApp: () => true }));
vi.mock('@capacitor-community/admob', () => ({
  RewardAdPluginEvents: {}, AdmobConsentStatus: {},
  AdMob: { ...sdk, requestConsentInfo: async () => ({}), trackingAuthorizationStatus: async () => ({}),
    addListener: async () => ({ remove: async () => {} }) },
}));
vi.mock('@capgo/native-purchases', () => ({
  PURCHASE_TYPE: { INAPP: 'inapp' },
  NativePurchases: { ...sdk, configure: async () => {}, getUnfinishedTransactions: async () => ({ transactions: [] }) },
}));

it('新規プレイは初期メンバーのみで始まる', async () => {
  const { save } = await import('../src/meta/store');
  expect(save.units.map(u => u.tank)).toEqual(STARTER_TEAM);
});

it('iOSはストアの取引を受け取り後に完了し、広告は独立した設定を使う', async () => {
  const grant = vi.fn().mockResolvedValue(true);
  await installNativeMonetize(grant);
  const p = monetizeProvider()!;
  await p.rewardedAd('arena');
  expect(sdk.initialize).toHaveBeenCalledWith({ initializeForTesting: MONETIZE.admob.testing });
  expect(sdk.prepareRewardVideoAd).toHaveBeenCalledWith(expect.objectContaining({ isTesting: MONETIZE.admob.testing }));
  expect(await p.purchase?.('gems_120', grant)).toBe(true);
  expect(sdk.purchaseProduct).toHaveBeenCalledWith(expect.objectContaining({ productIdentifier: 'jp.motsu.archchronicle.gems_120' }));
  expect(grant).toHaveBeenCalledWith('gems_120', 'tx1');
  expect(sdk.finishTransaction).toHaveBeenCalledWith({ transactionId: 'tx1' });
  expect(grant.mock.invocationCallOrder[0]).toBeLessThan(sdk.finishTransaction.mock.invocationCallOrder[0]);
});
