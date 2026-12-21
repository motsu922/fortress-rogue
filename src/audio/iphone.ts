import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BgmDef } from '../data/bgm';
import { SFX_BASS, SFX_DEFAULT_VOL, SFX_VOL, type BassCue, type SfxId } from '../data/sfx';

type Command =
  | { op: 'resume' | 'suspend' | 'stopMusic' | 'stopJingle' }
  | { op: 'settings'; sfx: boolean; bgm: boolean }
  | { op: 'music' | 'prepareMusic'; song: BgmDef }
  | { op: 'charge'; power: number; gain: number; bass: BassCue }
  | { op: 'prepare'; id: SfxId }
  | { op: 'sample'; id: SfxId; gain: number; rate: number; delay: number; bass: BassCue; volume: number }
  | { op: 'synth'; shape: string; from: number; to: number; duration: number; gain: number; delay: number; q?: number };

interface GameAudio {
  submit(options: { commands: Command[] }): Promise<void>;
}

// 同時に鳴る音は1回の呼び出しにまとめ、端末側で共通の時計を使って予約する。
export function iphoneAudio() {
  if (Capacitor.getPlatform() !== 'ios' || !Capacitor.isPluginAvailable('GameAudio')) return null;
  const plugin = registerPlugin<GameAudio>('GameAudio');
  let pending: Command[] = [];
  let power = -1;
  function send(command: Command) {
    pending.push(command);
    if (pending.length === 1) queueMicrotask(() => {
      const commands = pending;
      pending = [];
      void plugin.submit({ commands }).catch(error => console.error('GameAudio', error));
    });
  }
  return {
    send,
    sample(id: SfxId, volume = 1, rate = 1, delay = 0) {
      send({ op: 'sample', id, volume, rate, delay, gain: volume * (SFX_VOL[id] ?? SFX_DEFAULT_VOL), bass: SFX_BASS[id] });
    },
    charge(value: number | null) {
      const next = value === null ? -1 : Math.round(value);
      if (next === power) return;
      power = next;
      send({ op: 'charge', power, gain: SFX_VOL.charge ?? SFX_DEFAULT_VOL, bass: SFX_BASS.charge });
    },
  };
}
