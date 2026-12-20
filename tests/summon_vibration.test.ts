import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALERT_END, RITUAL_MS, SUMMON_VIBRATION_MS, planRitual } from '../src/data/summon';
import { vibrateFor } from '../src/platform/haptics';
import { settings } from '../src/ui/settings';

const native = vi.hoisted(() => vi.fn(() => true));
const vibrate = vi.hoisted(() => vi.fn(async (_opts: { duration: number }) => {}));
vi.mock('../src/platform/native', () => ({ isNativeApp: native }));
vi.mock('../src/ui/settings', () => ({ settings: { haptics: true } }));
vi.mock('@capacitor/haptics', () => ({ Haptics: { vibrate } }));

afterEach(() => {
  settings.haptics = true;
  native.mockReturnValue(true);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('召喚の長い振動', () => {
  it('遅い先バレでも祭壇が開く前に収まり、端末へ長さを1回だけ渡す', async () => {
    expect(ALERT_END + 150 + SUMMON_VIBRATION_MS).toBeLessThan(RITUAL_MS);
    const ssr = { rarity: 'SSR' } as const;
    expect(planRitual([ssr], () => 0).vibrateAt).toBeNull();
    expect(planRitual([ssr, ssr], () => 0.95).vibrateAt).not.toBeNull();
    vibrateFor(SUMMON_VIBRATION_MS);
    await vi.waitFor(() => expect(vibrate).toHaveBeenCalledTimes(1));
    expect(vibrate).toHaveBeenCalledWith({ duration: 900 });
  });
  it('設定オフや読み込み中の早送りでは端末を振動させない', async () => {
    const cancel = vibrateFor(SUMMON_VIBRATION_MS);
    cancel?.();
    await vi.dynamicImportSettled();
    settings.haptics = false;
    expect(vibrateFor(SUMMON_VIBRATION_MS)).toBeUndefined();
    expect(vibrate).not.toHaveBeenCalled();
  });
  it('対応ブラウザで早送りしたら振動を止める', () => {
    native.mockReturnValue(false);
    const pulse = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate: pulse });
    vibrateFor(SUMMON_VIBRATION_MS)?.();
    expect(pulse.mock.calls).toEqual([[900], [0]]);
  });
});
