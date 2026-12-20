import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * アプリを裏に回して戻ったあと音が出なくなる（DECISIONS 500）。
 * iPhone の音の箱（AudioContext）を真似た偽物で、戻った時・触れた時の鳴らし直しを確かめる。
 */
type State = 'suspended' | 'running' | 'interrupted' | 'closed';

class FakeCtx {
  static all: FakeCtx[] = [];
  /** 次の resume() を断る（iPhone で操作の外から頼んだ時の真似） */
  static refuse = false;
  state: State = 'suspended';
  currentTime = 0;
  sampleRate = 48000;
  destination = {};
  closed = false;
  private listeners: (() => void)[] = [];
  constructor() {
    FakeCtx.all.push(this);
  }
  addEventListener(_t: string, f: () => void) {
    this.listeners.push(f);
  }
  private set(s: State) {
    this.state = s;
    this.listeners.forEach((f) => f());
  }
  resume() {
    if (FakeCtx.refuse) return Promise.reject(new Error('NotAllowedError'));
    this.set('running');
    return Promise.resolve();
  }
  suspend() {
    this.set('suspended');
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    this.set('closed');
    return Promise.resolve();
  }
  private node() {
    const n = {
      gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} },
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
      connect: (x: unknown) => x,
    };
    return n;
  }
  createGain() {
    return this.node();
  }
  createBiquadFilter() {
    return { ...this.node(), type: 'lowpass', frequency: { value: 350 } };
  }
  createDynamicsCompressor() {
    return this.node();
  }
  createBuffer(_ch: number, len: number) {
    return { getChannelData: () => new Float32Array(len) };
  }
  decodeAudioData() {}
}

const doc = { hidden: false };

beforeEach(() => {
  vi.useFakeTimers();
  FakeCtx.all = [];
  FakeCtx.refuse = false;
  doc.hidden = false;
  vi.stubGlobal('window', { AudioContext: FakeCtx, setTimeout, clearTimeout, setInterval, clearInterval });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no network in test')));
  vi.resetModules();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function load() {
  const { audio } = await import('../src/audio/audio');
  audio.resume(); // 最初のタップ
  await Promise.resolve();
  return audio;
}

describe('裏に回して戻ったあとの音', () => {
  it('ふつうに戻れば鳴る', async () => {
    const audio = await load();
    expect(audio.state.ctx).toBe('running');
    audio.suspend();
    expect(audio.state.ctx).toBe('suspended');
    audio.wake();
    expect(audio.state.ctx).toBe('running');
  });

  it("'interrupted' のままでも、ボタンを押した時の resume() で戻る（前は 'suspended' の時しか頼まなかった）", async () => {
    const audio = await load();
    const ctx = FakeCtx.all[0];
    ctx.state = 'interrupted';
    audio.resume();
    expect(ctx.state).toBe('running');
  });

  it('戻った直後に断られても、少しあとにもう一度頼む', async () => {
    const audio = await load();
    audio.suspend();
    FakeCtx.refuse = true;
    audio.wake();
    expect(audio.state.ctx).toBe('suspended');
    FakeCtx.refuse = false;
    await vi.advanceTimersByTimeAsync(300);
    expect(audio.state.ctx).toBe('running');
  });

  it('戻ってからずっと断られても、画面に触れた時に鳴らし直す', async () => {
    const audio = await load();
    audio.suspend();
    FakeCtx.refuse = true;
    audio.wake();
    await vi.advanceTimersByTimeAsync(2000);
    expect(audio.state.ctx).toBe('suspended');
    FakeCtx.refuse = false; // 触れた時（ユーザー操作の中）は通る
    audio.unlock();
    expect(audio.state.ctx).toBe('running');
    expect(FakeCtx.all.length).toBe(1); // 作り直さずに済む
  });

  it('触れても2回続けて戻らなければ、音の箱を作り直す（箱は1つのまま）', async () => {
    const audio = await load();
    audio.suspend();
    FakeCtx.refuse = true;
    audio.wake();
    audio.unlock();
    audio.unlock();
    FakeCtx.refuse = false;
    audio.unlock();
    expect(FakeCtx.all.length).toBe(2);
    expect(FakeCtx.all[0].closed).toBe(true);
    expect(audio.state.ctx).toBe('running');
  });

  it('「鳴っている」のに時計が進まない（無音で固まった）ら、次に触れた時に作り直す', async () => {
    const audio = await load();
    audio.suspend();
    audio.wake();
    // 偽物の時計は進まない＝固まっている
    await vi.advanceTimersByTimeAsync(2100);
    expect(audio.state.stalled).toBe(true);
    audio.unlock();
    expect(FakeCtx.all.length).toBe(2);
    expect(FakeCtx.all[0].closed).toBe(true);
    expect(audio.state).toEqual({ ctx: 'running', stalled: false });
  });

  it('時計が進んでいれば作り直さない', async () => {
    const audio = await load();
    audio.suspend();
    audio.wake();
    const ctx = FakeCtx.all[0];
    const tick = setInterval(() => (ctx.currentTime += 0.1), 100);
    await vi.advanceTimersByTimeAsync(2100);
    clearInterval(tick);
    expect(audio.state.stalled).toBe(false);
    audio.unlock();
    expect(FakeCtx.all.length).toBe(1);
  });

  it('裏に回っている間は触れても何もしない', async () => {
    const audio = await load();
    audio.suspend();
    doc.hidden = true;
    audio.unlock();
    expect(audio.state.ctx).toBe('suspended');
  });

  it('画面収録の開始・終了（restart）で音の箱を作り直す（箱は1つのまま。DECISIONS 510）', async () => {
    const audio = await load();
    audio.restart();
    expect(FakeCtx.all.length).toBe(2);
    expect(FakeCtx.all[0].closed).toBe(true);
    expect(audio.state.ctx).toBe('running');
    doc.hidden = true;
    audio.restart(); // 裏に回っている間はしない
    expect(FakeCtx.all.length).toBe(2);
  });

  it('音をまだ一度も鳴らしていなければ restart は何もしない', async () => {
    const { audio } = await import('../src/audio/audio');
    audio.restart();
    expect(FakeCtx.all.length).toBe(0);
  });
});
