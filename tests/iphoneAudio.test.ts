import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import { BGM, bgmUrl } from '../src/data/bgm';
import { SFX_IDS, sfxUrl } from '../src/data/sfx';

const batches = vi.hoisted(() => [] as Array<Array<Record<string, unknown>>>);
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'ios', isPluginAvailable: (name: string) => name === 'GameAudio' },
  registerPlugin: () => ({ submit: async ({ commands }: { commands: typeof batches[number] }) => { batches.push(commands); } }),
}));

beforeEach(() => {
  vi.resetModules();
  batches.length = 0;
});

it('iPhoneはWeb Audioを作らず、先バレの2発を1回で予約し、同じ曲を再開しない', async () => {
  const { audio } = await import('../src/audio/audio');
  audio.resume();
  audio.resume();
  audio.playBgm('battle', 'grass');
  audio.playBgm('battle', 'grass');
  audio.summonAlert('rainbow');
  audio.heroChord([220, 440]);
  await Promise.resolve();
  expect(audio.state.ctx).toBe('none');
  expect(batches).toHaveLength(1);
  const commands = batches[0];
  expect(commands.filter(c => c.op === 'resume')).toHaveLength(1);
  expect(commands.filter(c => c.op === 'music')).toEqual([{ op: 'music', song: BGM.grass }]);
  expect(commands.filter(c => c.op === 'sample').map(c => [c.id, c.delay])).toEqual([
    ['summon_alert', 0], ['summon_alert', 0.2],
  ]);
  expect(commands.some(c => c.op === 'synth')).toBe(true);
});

it('溜め音は同じ強さなら1回。消音、復帰、勝利から次の曲まで順に届く', async () => {
  const { audio } = await import('../src/audio/audio');
  const { settings } = await import('../src/ui/settings');
  audio.resume();
  await Promise.resolve();
  batches.length = 0;
  audio.charge(37);
  audio.charge(37);
  settings.sfx = false;
  audio.applySettings();
  audio.click();
  audio.suspend();
  audio.wake();
  settings.sfx = true;
  audio.applySettings();
  audio.jingle(true);
  audio.playTitleBgm();
  await Promise.resolve();
  expect(batches[0].map(c => c.op)).toEqual([
    'charge', 'charge', 'settings', 'suspend', 'resume', 'settings', 'stopMusic', 'music', 'stopMusic', 'music',
  ]);
  expect(batches[0][1].power).toBe(-1);
  expect(batches[0][7].song).toEqual(BGM.win);
  expect(batches[0][9].song).toEqual(BGM.adventure);
});

it('端末の再生形式に合ったBGMと効果音が同梱されている', () => {
  for (const file of [...Object.values(BGM).map(b => bgmUrl(b.id)), ...SFX_IDS.map(sfxUrl)]) {
    const bytes = readFileSync('public/' + file);
    let i = 0;
    while (i < bytes.length && !(bytes[i] === 255 && (bytes[i + 1] & 0xfe) === 0xfa)) i++;
    expect(i, file).toBeLessThan(bytes.length);
    if (file.startsWith('audio/bgm_')) {
      expect((bytes[i + 2] >> 2) & 3, file).toBe(0); // MPEG-1 44.1kHz
      expect(bytes[i + 3] >> 6, file).not.toBe(3); // 2ch
    }
  }
});
