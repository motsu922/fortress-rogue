import { BGM, TITLE_BGM, bgmUrl } from '../data/bgm';
import type { BgmId } from '../data/bgm';
import { settings } from '../ui/settings';
import { COMMON_SFX_IDS, SFX_BASS, SFX_DEFAULT_VOL, SFX_VOL, sfxUrl } from '../data/sfx';
import type { SfxId } from '../data/sfx';
import { iphoneAudio } from './iphone';
import { fetchAudioData } from './fetchAudio';

/**
 * 効果音とBGM。効果音は音源ファイル（public/audio/sfx）を鳴らし、読み込めていない音は WebAudio で合成する。
 * ユーザー操作後に resume() を呼んで AudioContext を有効化する。
 */
class AudioEngine {
  private readonly iphone = iphoneAudio();
  private started = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNext = 0;
  private bgmTrack: 'title' | 'battle' | 'summon' | null = null;
  /** 音源ファイルのBGM（戦闘）。再生中の曲・音源・音量 */
  private bgmFile: BgmId | null = null;
  private bgmSrc: AudioBufferSourceNode | null = null;
  private bgmFileGain: GainNode | null = null;
  private bgmBuffers = new Map<BgmId, Promise<AudioBuffer | null>>();

  /** 戻ったあと「鳴っている」のに音の時計が進まない（無音）と分かった。次に触れた時に音の箱を作り直す（DECISIONS 500） */
  private stalled = false;
  /** 触れても鳴らし直せなかった回数（2回続いたら作り直す） */
  private gestureTries = 0;
  private wakeTimers: number[] = [];

  resume(): void {
    if (this.iphone) {
      if (!this.started) {
        this.started = true;
        this.applySettings();
        this.iphone.send({ op: 'resume' });
        for (const id of COMMON_SFX_IDS) this.preloadSfx(id);
      }
      return;
    }
    if (this.ctx && this.stalled) {
      this.rebuild();
      return;
    }
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      // 出口にリミッター：効果音がたくさん重なっても音が割れない（DECISIONS 447）。
      // 音を作る区切りを大きめにする（latencyHint 'playback'）のは、画面録画の音が 1/50 秒ごとに半分途切れたのでやめた（DECISIONS 448）
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      this.master.connect(limiter);
      limiter.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      // 効果音だけ。端末で鳴らしにくい超低音を抑え、低音とその倍音に厚みを出す。
      const rumble = this.ctx.createBiquadFilter();
      rumble.type = 'highpass';
      rumble.frequency.value = 36;
      const body = this.ctx.createBiquadFilter();
      body.type = 'lowshelf';
      body.frequency.value = 235;
      body.gain.value = 3.5;
      this.sfxBus.connect(rumble).connect(body).connect(this.master);
      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 0.32;
      this.bgmBus.connect(this.master);
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const ctx = this.ctx;
      ctx.addEventListener?.('statechange', () => {
        if (ctx.state === 'running') this.gestureTries = 0;
      });
      for (const id of COMMON_SFX_IDS) this.preloadSfx(id);
    }
    // 'suspended' だけでなく、iPhone の 'interrupted'（裏に回った・電話など）からも戻す（DECISIONS 500）
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    this.applySettings();
  }

  /** アプリが裏に回った時：音を止める */
  suspend(): void {
    if (this.iphone) {
      this.iphone.charge(null);
      if (this.started) this.iphone.send({ op: 'suspend' });
      return;
    }
    this.clearWakeTimers();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
  }
  /**
   * 戻った時：一度でも音を有効にしていれば再開する（iOS は割り込み後 'interrupted' になる）。
   * 戻った直後はまだ音を始められず断られることがあるので、少しあけてもう2回頼む。
   * それでも止まったままなら、次に画面に触れた時（unlock）に鳴らし直す（DECISIONS 500）。
   */
  wake(): void {
    if (this.iphone && this.started) return this.iphone.send({ op: 'resume' });
    const ctx = this.ctx;
    if (!ctx) return;
    this.clearWakeTimers();
    const tryResume = () => {
      if (this.ctx === ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    };
    tryResume();
    this.wakeTimers = [300, 1000].map((ms) => window.setTimeout(tryResume, ms));
    this.wakeTimers.push(window.setTimeout(() => this.checkClock(ctx), 1500));
  }
  private clearWakeTimers() {
    this.wakeTimers.forEach((t) => window.clearTimeout(t));
    this.wakeTimers = [];
  }
  /** 「鳴っている」のに音の時計が進んでいなければ、無音のまま固まっている（次に触れた時に作り直す） */
  private checkClock(ctx: AudioContext) {
    if (this.ctx !== ctx || ctx.state !== 'running' || document.hidden) return;
    const t0 = ctx.currentTime;
    this.wakeTimers.push(
      window.setTimeout(() => {
        if (this.ctx === ctx && ctx.state === 'running' && !document.hidden && ctx.currentTime === t0) this.stalled = true;
      }, 500),
    );
  }
  /**
   * 画面に触れた時（指を離した時）に毎回呼ぶ。止まったままの音を、ユーザー操作の中で鳴らし直す。
   * iPhone は操作の外で頼んだ再開を断ることがあるため（DECISIONS 500）。
   */
  unlock(): void {
    const ctx = this.ctx;
    if (!ctx || document.hidden) return;
    if (this.stalled || (ctx.state !== 'running' && this.gestureTries >= 2)) {
      this.rebuild();
      return;
    }
    if (ctx.state !== 'running') {
      this.gestureTries++;
      void ctx.resume().catch(() => undefined);
      this.wakeTimers.push(window.setTimeout(() => this.checkClock(ctx), 300));
    }
  }
  /**
   * 画面収録の開始・終了で iPhone の音の受け渡しの大きさが変わった時に呼ぶ（DECISIONS 510）。
   * 音の箱は作った時の受け渡しに合わせた蓄えしか持たないので、作り直して今の大きさに合わせる。
   * 鳴っていた BGM は頭から鳴り直す。
   */
  restart(): void {
    if (!this.ctx || document.hidden) return;
    this.rebuild();
  }
  /**
   * 音の箱を作り直す（古い箱は閉じるので、箱はいつも1つ。DECISIONS 455）。
   * 読み込んだ音源はそのまま使い、鳴っていた BGM を最初から鳴らし直す。
   */
  private rebuild() {
    const old = this.ctx;
    const track = this.bgmTrack;
    const file = this.bgmFile;
    this.clearWakeTimers();
    this.charge(null);
    this.stopJingle();
    this.stopBgm();
    this.ctx = null;
    this.bassWave = undefined;
    this.lastBass.clear();
    this.master = this.sfxBus = this.bgmBus = null;
    this.stalled = false;
    this.gestureTries = 0;
    this.jingleUntil = 0; // 古い箱の時計の値なので捨てる
    if (old) void old.close().catch(() => undefined);
    this.resume();
    if (track) this.playBgm(track, file ?? undefined);
  }
  /** 自動テスト用 */
  get state(): { ctx: AudioContextState | 'none'; stalled: boolean } {
    return { ctx: this.ctx ? this.ctx.state : 'none', stalled: this.stalled };
  }

  applySettings(): void {
    if (this.iphone) {
      if (!settings.sfx) this.iphone.charge(null);
      return this.iphone.send({ op: 'settings', sfx: settings.sfx, bgm: settings.bgm });
    }
    if (this.sfxBus) this.sfxBus.gain.value = settings.sfx ? 1 : 0;
    if (this.bgmBus) this.bgmBus.gain.value = settings.bgm ? 0.32 : 0;
  }

  private get ok() {
    return (this.started || !!this.ctx) && settings.sfx;
  }

  // ---------- 効果音の音源 ----------
  private sfxBufs = new Map<SfxId, AudioBuffer>();
  private loadingSfx = new Set<SfxId>();
  /** 画面をまたいで同じ音源を要求しても、読み込み・デコードは一度だけ。 */
  preloadSfx(id: SfxId) {
    if (this.iphone) return this.iphone.send({ op: 'prepare', id });
    const ctx = this.ctx;
    if (!ctx || this.sfxBufs.has(id) || this.loadingSfx.has(id)) return;
    this.loadingSfx.add(id);
    fetchAudioData(sfxUrl(id))
      .then((data) => new Promise<AudioBuffer>((res, rej) => void ctx.decodeAudioData(data, res, rej)))
      .then((b) => void this.sfxBufs.set(id, b))
      .catch(() => undefined)
      .finally(() => this.loadingSfx.delete(id));
  }
  /** 音源を鳴らす。読み込めていなければ null（呼び出し側が合成音で鳴らす） */
  private sample(id: SfxId, vol = 1, rate = 1, when = 0): AudioBufferSourceNode | true | null {
    if (this.iphone) {
      this.iphone.sample(id, vol, rate, when);
      return true;
    }
    if (!this.ctx) return null;
    return this.sampleAt(id, this.ctx.currentTime + when, vol, rate);
  }

  /** 低音に2・3倍の周波数を少し混ぜ、小さなスピーカーでも音程を残す。 */
  private bassWave?: PeriodicWave;
  private lastBass = new Map<SfxId, number>();
  private bassAt(id: SfxId, at: number, vol = 1) {
    const ctx = this.ctx, bus = this.sfxBus;
    if (!ctx || !bus || !settings.sfx || vol <= 0) return;
    // 範囲攻撃の同時ヒットで同じ低音が重なるのを避ける。虹の2音は200ms間隔。
    const last = this.lastBass.get(id);
    if (last !== undefined && Math.abs(at - last) < .045) return;
    this.lastBass.set(id, at);
    const [from, to, sec, level, tail] = SFX_BASS[id];
    const wave = this.bassWave ??= ctx.createPeriodicWave([0, 0, 0, 0], [0, 1, .44, .19]);
    const play = (t: number, hz: number, end: number, dur: number, gain: number) => {
      const osc = ctx.createOscillator(), amp = ctx.createGain();
      osc.setPeriodicWave(wave);
      osc.frequency.setValueAtTime(hz, t);
      osc.frequency.exponentialRampToValueAtTime(end, t + dur * .64);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(gain, t + .006);
      amp.gain.linearRampToValueAtTime(gain * .62, t + dur * .23);
      amp.gain.exponentialRampToValueAtTime(.0001, t + dur);
      osc.connect(amp).connect(bus);
      osc.start(t);
      osc.stop(t + dur + .01);
    };
    play(at, from, to, sec, level * vol);
    if (tail) play(at + sec * .42, tail, tail, sec * .88, level * vol * .62);
  }

  private sampleAt(id: SfxId, startAt: number, vol = 1, rate = 1): AudioBufferSourceNode | null {
    this.bassAt(id, startAt, vol);
    const buf = this.sfxBufs.get(id);
    if (!buf || !this.ctx || !this.sfxBus) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vol * (SFX_VOL[id] ?? SFX_DEFAULT_VOL);
    src.connect(g).connect(this.sfxBus);
    src.start(startAt);
    return src;
  }
  /** 同じ音が続けて鳴ると機械的に聞こえるので、高さを少しだけ揺らす */
  private jitter(amount = 0.06) {
    return 1 + (Math.random() * 2 - 1) * amount;
  }
  /** 読み込んだ効果音の数（テスト用） */
  get sfxLoaded() {
    return this.sfxBufs.size;
  }

  private noise(dur: number, filterFreq: number, gain: number, q = 0.7, sweepTo?: number, type: BiquadFilterType = 'lowpass', when = 0) {
    if (this.iphone) return this.iphone.send({ op: 'synth', shape: type, from: filterFreq, to: sweepTo ?? filterFreq, duration: dur, gain, delay: when, q });
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(filterFreq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus!);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, when = 0, bus?: GainNode) {
    if (this.iphone) return this.iphone.send({ op: 'synth', shape: type, from: f0, to: f1, duration: dur, gain, delay: when });
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfxBus!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** 祭壇の共鳴。抽選の中身と関係なく同じ和音から始める。 */
  crystalChord(high: boolean) {
    if (!this.ok) return;
    const base = high ? 554.37 : 369.99;
    this.tone('triangle', base / 4, base / 4, .66, .097);
    for (const [i, ratio] of [1, 1.5, 2, 3].entries()) {
      this.tone('sine', base * ratio, base * ratio, 1.1, 0.086 / ratio, i * 0.075);
    }
  }

  /** 虹の2音は同じ音声時計から予約し、描画の遅れに左右されないようにする。 */
  summonAlert(color: 'red' | 'rainbow') {
    if (!this.ok) return;
    const repeatSec = 0.2;
    if (this.iphone) {
      this.iphone.sample('summon_alert');
      if (color === 'rainbow') this.iphone.sample('summon_alert', 1, 1, repeatSec);
      return;
    }
    if (!this.ctx) return;
    const start = this.ctx.currentTime;
    if (this.sampleAt('summon_alert', start)) {
      if (color === 'rainbow') this.sampleAt('summon_alert', start + repeatSec);
      return;
    }
    this.synthAlert(this.ctx, 0);
    if (color === 'rainbow') this.synthAlert(this.ctx, repeatSec);
  }

  /** 原音がまだ使えない時も赤と虹で回数を分ける。 */
  private synthAlert(ctx: AudioContext, when: number) {
    this.tone('sine', 960, 325, 0.115, 0.28, when);
    this.tone('triangle', 1650, 720, 0.055, 0.095, when);
    for (const [ratio, delay, volume] of [[1, 0, 0.17], [1.009, 0.009, 0.084], [2, 0, 0.034], [1, 0.155, 0.04]]) {
      const start = ctx.currentTime + when + 0.086 + delay;
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 * ratio, start);
      osc.frequency.exponentialRampToValueAtTime(2130 * ratio, start + 0.073);
      osc.frequency.exponentialRampToValueAtTime(1550 * ratio, start + 0.28);
      osc.frequency.exponentialRampToValueAtTime(1320 * ratio, start + 0.89);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.022);
      gain.gain.exponentialRampToValueAtTime(volume * 0.42, start + 0.21);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.96);
      osc.connect(gain).connect(this.sfxBus!);
      osc.start(start);
      osc.stop(start + 1);
    }
  }

  /** 木の札を叩いたような軽い音 */
  private stepTimer: number | null = null;
  click() {
    if (!this.ok) return;
    if (this.sample('click', 1, this.jitter(0.03))) return;
    this.tone('triangle', 720, 520, 0.06, 0.12);
    this.noise(0.03, 2400, 0.08, 1, 1200, 'bandpass');
  }
  select() {
    if (!this.ok) return;
    if (this.sample('select')) return;
    this.tone('square', 660, 660, 0.05, 0.07);
    this.tone('square', 990, 990, 0.08, 0.07, 0.05);
  }
  tick() {
    if (!this.ok) return;
    this.tone('sine', 196, 147, .047, .031);
    this.tone('triangle', 1100, 1100, 0.015, 0.03);
  }
  /** 弓弦の音（弦が弾ける音＋風切り）。heavy は大技（低い魔力のうなり） */
  shot(heavy: number, kind?: SfxId, launch?: import('../effects/shotFx').LaunchKind) {
    if (!this.ok) return;
    if (launch === 'bow') this.noise(0.16, 2500, 0.07, 1.6, 5700, 'bandpass', 0.025);
    if (launch === 'cannon') this.tone('sine', 118, 43, 0.26, 0.19);
    if (launch === 'gun') this.tone('triangle', 1900, 700, 0.045, 0.045, 0.085);
    if (launch === 'thunder') this.noise(0.12, 5400, 0.11, 1.2, 480, 'bandpass');
    if (launch === 'ice') this.tone('sine', 1880, 2390, 0.18, 0.07);
    if (kind && this.sample(kind, 1, this.jitter())) {
      if (heavy) this.tone('sine', 140, 70, 0.5, 0.3);
      return;
    }
    this.tone('triangle', 380, 190, 0.18, 0.28);
    this.tone('sine', 760, 380, 0.08, 0.08);
    this.noise(0.32, 1400, 0.22, 1.2, 4200, 'bandpass', 0.02);
    if (heavy) this.tone('sine', 140, 70, 0.5, 0.3);
  }
  split() {
    if (!this.ok) return;
    if (this.sample('split', 1, this.jitter())) return;
    this.tone('square', 1400, 500, 0.12, 0.1);
    this.noise(0.12, 5000, 0.2, 2, 1500, 'bandpass');
  }
  explosion(size: number) {
    if (!this.ok) return;
    if (this.sample(size >= 0.6 ? 'explode_l' : 'explode_s', 0.75 + Math.min(1, size) * 0.35, this.jitter(0.05))) return;
    this.noise(0.6 + size * 0.5, 1800, 0.7, 0.5, 60);
    this.tone('sine', 90, 28, 0.5 + size * 0.3, 0.8);
    this.noise(0.15, 6000, 0.25, 0.7, 2000, 'highpass');
  }
  /** 着弾の爆発音に重ねる、投げた物の種類の音 */
  impact(id: SfxId, size: number) {
    if (!this.ok) return;
    this.sample(id, 0.55 + Math.min(1, size) * 0.3, this.jitter(0.04), 0.02);
  }
  hit() {
    if (!this.ok) return;
    if (this.sample('hit', 1, this.jitter())) return;
    this.tone('square', 300, 120, 0.15, 0.15);
  }
  nearMiss() {
    if (!this.ok) return;
    this.tone('sine', 175, 87, .21, .069);
    this.noise(0.18, 4100, 0.11, 2.5, 790, 'bandpass');
  }
  perfect(sharp = false) {
    if (!this.ok) return;
    if (sharp) this.tone('triangle', 2470, 1110, 0.085, 0.13);
    if (this.sample('ultimate')) return;
    const notes = [880, 1108.7, 1318.5, 1760];
    notes.forEach((f, i) => this.tone('square', f, f, 0.16, 0.1, i * 0.06));
    this.tone('triangle', 1760, 1760, 0.6, 0.12, 0.24);
    this.noise(0.4, 8000, 0.2, 1, 3000, 'highpass', 0.02);
  }
  /** 装備のドロップ：光の柱が立つ音（レアほど高く、長く鳴る。0=R 1=SR 2=SSR） */
  drop(tier: number) {
    if (!this.ok) return;
    if (this.sample('drop', 0.8 + tier * 0.15, 1 + tier * 0.06)) return;
    const base = [660, 784, 988][tier] ?? 660;
    const notes = [base, base * 1.25, base * 1.5, ...(tier >= 1 ? [base * 2] : []), ...(tier >= 2 ? [base * 2.5, base * 3] : [])];
    notes.forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.09, i * 0.07));
    this.tone('sine', base / 2, base / 2, 0.7 + tier * 0.3, 0.1);
    this.noise(0.5 + tier * 0.2, 6000, 0.12, 1, 2500, 'highpass', 0.05);
  }
  /** ガチャ演出：カプセル落下 */
  capsule() {
    if (!this.ok) return;
    if (this.sample('chest')) return;
    this.tone('triangle', 1400, 300, 0.5, 0.12);
    this.noise(0.5, 3000, 0.15, 1, 600, 'bandpass');
  }
  /** ガチャ演出：カード公開（レア度で音を変える） */
  reveal(rarity: 'R' | 'SR' | 'SSR') {
    if (!this.ok) return;
    if (this.sample(rarity === 'R' ? 'reveal_r' : rarity === 'SR' ? 'reveal_sr' : 'reveal_ssr')) return;
    if (rarity === 'R') this.tone('square', 660, 880, 0.08, 0.06);
    else if (rarity === 'SR') {
      [784, 988, 1175].forEach((f, i) => this.tone('square', f, f, 0.12, 0.08, i * 0.05));
    } else {
      [1046, 1318, 1568, 2093].forEach((f, i) => this.tone('square', f, f, 0.18, 0.09, i * 0.07));
      this.tone('triangle', 523, 523, 1.0, 0.15, 0.28);
      this.noise(0.8, 9000, 0.25, 1, 4000, 'highpass', 0.05);
    }
  }
  heal() {
    if (!this.ok) return;
    if (this.sample('heal')) return;
    [660, 880, 1320].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.08, i * 0.06));
  }
  buff() {
    if (!this.ok) return;
    if (this.sample('buff')) return;
    [523, 659, 784, 1046].forEach((f, i) => this.tone('square', f, f, 0.1, 0.06, i * 0.05));
  }
  wall() {
    if (!this.ok) return;
    if (this.sample('wall', 1, this.jitter(0.04))) return;
    this.tone('sawtooth', 120, 400, 0.25, 0.12);
    this.noise(0.2, 3000, 0.15, 1, 800, 'bandpass');
  }
  /** 筋の通った低音＋小型スピーカーにも残る倍音。連続ヒットでも最初の一撃だけ。 */
  impactBass(note: number, power = 1) {
    if (!this.ok) return;
    const root = note / 2 ** Math.floor(Math.log2(note / 62));
    this.tone('sine', root * 1.75, root * .72, .44, .24 * power);
    this.tone('triangle', root * 3, root * 2, .24, .105 * power, .018);
    this.tone('sine', root * 1.5, root, .25, .085 * power, .16);
  }
  /** SSRの登場音。既存の発射音と当たり音を残し、短い和音を重ねる。 */
  heroChord(notes: readonly number[]) {
    if (!this.ok) return;
    if (notes[0] >= 250) {
      const low = notes[0] / 2 ** Math.floor(Math.log2(notes[0] / 92));
      this.tone('triangle', low, low, .56, .119);
    }
    for (const [i, hz] of notes.entries()) {
      const bass = hz < 250;
      this.tone(bass ? 'triangle' : 'sine', hz * (bass ? 1.4 : 0.99), hz, 0.38, bass ? 0.13 : 0.065, .055 + i * .075);
    }
  }
  /** 花びらを開く上行の和音。 */
  bloomChime() {
    if (!this.ok) return;
    if (this.sample('bloom')) return;
    this.tone('triangle', 131, 131, .63, .114);
    for (const [i, hz] of [523, 659, 784, 988, 1047, 1568].entries()) {
      this.tone('sine', hz, hz * 1.005, 0.42, 0.095, i * 0.095);
    }
    this.noise(0.62, 460, 0.08, 1, 5200, 'bandpass');
  }
  fireworkWhistle() {
    if (!this.ok) return;
    if (this.sample('firework_launch')) return;
    this.tone('triangle', 82, 164, .33, .116);
    this.tone('sine', 650, 1820, 0.35, 0.1);
    this.noise(0.34, 700, 0.13, 1.6, 3500, 'bandpass');
  }
  fireworkBoom() {
    if (!this.ok) return;
    if (this.sample('firework_burst')) return;
    this.tone('sine', 114, 35, 0.57, 0.55);
    this.noise(0.56, 2400, 0.36, 0.7, 110);
    for (let i = 0; i < 8; i++) this.noise(0.055, 5200, 0.105, 0.7, 2400, 'bandpass', i * 0.06 + 0.1);
  }
  /** SSR の大技の幕開け。白く開く技は聖なる響き、暗く開く技は重い低音。 */
  specialOpen(white: boolean) {
    if (!this.ok) return;
    if (this.sample(white ? 'ssr_light' : 'ssr_dark')) return;
    if (white) for (const [i, hz] of [784, 988, 1175, 1568].entries()) this.tone('sine', hz, hz, 0.5, 0.08, i * 0.06);
    else {
      this.tone('sine', 90, 32, 0.8, 0.5);
      this.noise(0.7, 900, 0.25, 0.6, 120);
    }
  }
  /** シノの紅月一閃：抜刀の金属音（当たれば斬った手応えを重ねる）。 */
  iaiDraw(hit: boolean) {
    if (!this.ok) return;
    if (!this.sample('shino_flash')) return this.slash(hit);
    if (hit) this.sample('slash_hit', 0.8, 1, 0.08);
  }
  airstrike() {
    if (!this.ok) return;
    if (this.sample('airstrike')) return;
    this.noise(1.2, 400, 0.3, 0.8, 2400, 'bandpass');
    this.tone('sawtooth', 80, 160, 1.0, 0.08);
  }
  /** 剣を振る音（当たると重い打撃音も） */
  slash(hit: boolean) {
    if (!this.ok) return;
    if (this.sample('slash', 1, this.jitter())) {
      if (hit && !this.sample('slash_hit', 1, this.jitter(), 0.06)) this.tone('triangle', 220, 90, 0.18, 0.25, 0.06);
      return;
    }
    this.noise(0.16, 3800, 0.24, 2.5, 900, 'bandpass');
    this.tone('sine', 1500, 600, 0.08, 0.06);
    if (hit) this.tone('triangle', 220, 90, 0.18, 0.25);
  }
  jump() {
    if (!this.ok) return;
    if (this.sample('jump', 1, this.jitter())) return;
    this.tone('square', 260, 760, 0.14, 0.08);
    this.noise(0.12, 1200, 0.15, 0.7, 300);
  }
  land(power: number) {
    if (!this.ok) return;
    if (this.sample('land', 0.6 + power * 0.6, this.jitter())) return;
    this.tone('sine', 120, 50, 0.18, 0.3 + power * 0.3);
    this.noise(0.15, 900, 0.2 + power * 0.2, 0.7, 120);
  }
  destroyed() {
    if (!this.ok) return;
    if (this.sample('defeat')) return;
    this.noise(1.4, 1200, 0.8, 0.4, 40);
    this.tone('sawtooth', 220, 30, 1.0, 0.25);
  }
  fall() {
    if (!this.ok) return;
    if (this.sample('fall')) return;
    this.tone('square', 900, 80, 0.9, 0.12);
  }
  turn(mine: boolean) {
    if (!this.ok) return;
    if (this.sample(mine ? 'turn_mine' : 'turn_enemy')) return;
    if (mine) {
      this.tone('square', 523, 523, 0.07, 0.08);
      this.tone('square', 784, 784, 0.12, 0.08, 0.07);
    } else this.tone('triangle', 330, 330, 0.12, 0.1);
  }
  /** 音源だけで鳴らす効果音（合成音の代わりが無いものは、無ければ近い合成音） */
  fx(id: SfxId, vol = 1) {
    if (!this.ok) return;
    if (this.sample(id, vol, this.jitter(0.03))) return;
    if (id === 'thunder' || id === 'ice' || id === 'poison' || id === 'fire') this.split();
    else if (id === 'revive' || id === 'levelup' || id === 'reward') this.heal();
    else if (id === 'link') this.split();
    else if (id === 'turret' || id === 'chest') this.wall();
    else if (id === 'cancel') this.click();
    else if (id === 'bounce') this.hit();
  }
  /** 勝利・敗北の短い曲が鳴り終わる時刻（その間に始めるBGMは、鳴り終わる少し前から） */
  private jingleUntil = 0;
  private jingleSrc: AudioBufferSourceNode | null = null;
  private fanfareAt = -1e9;
  jingle(victory: boolean) {
    if (!this.ok) return;
    // 戦場で鳴らし始めた勝利の曲は、結果の画面でも頭から鳴らし直さない（DECISIONS 747）
    if (victory && performance.now() - this.fanfareAt < 7500) return;
    this.fanfareAt = victory ? performance.now() : -1e9;
    // 音源の曲が読めていれば、BGM を止めてそれを鳴らす（戦闘の初めに読み込んでおく）
    const id: BgmId = victory ? 'win' : 'lose';
    if (this.iphone) {
      this.stopBgm();
      return this.iphone.send({ op: 'music', song: BGM[id] });
    }
    const buf = this.bgmReady.get(id);
    if (buf && this.ctx && this.bgmBus) {
      this.stopBgm();
      const ctx = this.ctx;
      const def = BGM[id];
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = def.vol ?? 1;
      src.connect(g).connect(this.bgmBus);
      const t0 = this.headOf(buf, def);
      src.start(0, t0);
      this.jingleSrc = src;
      this.jingleUntil = ctx.currentTime + def.samples / def.rate;
      return;
    }
    const seq = victory ? [523, 659, 784, 1046, 784, 1046] : [392, 349, 311, 262];
    seq.forEach((f, i) => this.tone(victory ? 'square' : 'triangle', f, f, 0.22, 0.1, i * 0.14));
  }
  private chargeOsc: { osc: OscillatorNode | AudioBufferSourceNode; gain: GainNode } | null = null;
  /** 溜め撃ち：パワーに応じて上昇する音（音源があれば、力をためるうなりをループして高さを上げる） */
  charge(power: number | null) {
    if (this.iphone) return this.iphone.charge(this.ok ? power : null);
    if (!this.ctx) return;
    if (power === null) {
      if (this.chargeOsc) {
        const c = this.chargeOsc;
        c.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        c.osc.stop(this.ctx.currentTime + 0.1);
        this.chargeOsc = null;
      }
      return;
    }
    if (!settings.sfx) return;
    if (!this.chargeOsc) {
      this.bassAt('charge', this.ctx.currentTime);
      const buf = this.sfxBufs.get('charge');
      const gain = this.ctx.createGain();
      if (buf) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        gain.gain.setValueAtTime(0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(SFX_VOL.charge ?? SFX_DEFAULT_VOL, this.ctx.currentTime + 0.08);
        src.connect(gain).connect(this.sfxBus!);
        src.start();
        this.chargeOsc = { osc: src, gain };
      } else {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        gain.gain.value = 0.05;
        osc.connect(gain).connect(this.sfxBus!);
        osc.start();
        this.chargeOsc = { osc, gain };
      }
    }
    const c = this.chargeOsc;
    if (c.osc instanceof AudioBufferSourceNode) c.osc.playbackRate.setTargetAtTime(0.75 + power * 0.006, this.ctx.currentTime, 0.03);
    else c.osc.frequency.setTargetAtTime(110 + power * 3.2, this.ctx.currentTime, 0.03); // 弓を引き絞るきしみ
  }
  /** 歩いている間の足音（土を踏む軽い音を一定間隔で） */
  moveHum(on: boolean) {
    if (!this.ctx && !this.started) return;
    if (on && this.stepTimer === null && settings.sfx) {
      let k = 0;
      const step = () => {
        if (!this.ok) return;
        if (!this.sample('step', 1, (k % 2 ? 0.94 : 1.04) * this.jitter(0.03))) {
          this.noise(0.06, 500 + (k % 2) * 120, 0.22, 0.8, 180);
          this.tone('sine', 110, 70, 0.05, 0.08);
        }
        k++;
      };
      step();
      this.stepTimer = window.setInterval(step, 260);
    } else if (!on && this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  // ---------- BGM（簡易チップチューン・シーケンサ） ----------
  /** BGM を鳴らす。file を渡すと音源ファイルの曲（読み込めなければ合成BGM） */
  playBgm(track: 'title' | 'battle' | 'summon', file?: BgmId) {
    if (!this.ctx && !this.started) return;
    if (this.bgmTrack === track && this.bgmFile === (file ?? null)) return;
    this.stopBgm();
    // 戦闘・召喚を始めるときは、勝利・敗北の曲を待たずに止める
    if (track !== 'title') this.stopJingle();
    this.bgmTrack = track;
    this.bgmFile = file ?? null;
    if (this.iphone) {
      const id = file ?? (track === 'battle' ? 'grass' : track === 'title' ? TITLE_BGM[0] : 'summon');
      return this.iphone.send({ op: 'music', song: BGM[id] });
    }
    if (file) {
      void this.startFile(file);
      return;
    }
    this.startSynth();
  }
  /**
   * タイトル・地図・結果などのBGM。タイトルの曲がもう鳴っていればそのまま続け、
   * そうでなければ（戦闘のあと・はじめ）次のタイトル曲を鳴らす（3曲を順番に）。
   */
  private titleIdx = -1;
  playTitleBgm(next = false) {
    if (!this.ctx && !this.started) return;
    if (!next && this.bgmTrack === 'title' && this.bgmFile && TITLE_BGM.includes(this.bgmFile)) return;
    this.titleIdx = (this.titleIdx + 1) % TITLE_BGM.length;
    this.playBgm('title', TITLE_BGM[this.titleIdx]);
  }
  private startSynth() {
    if (!this.ctx) return;
    this.bgmStep = 0;
    this.bgmNext = this.ctx.currentTime + 0.1;
    this.bgmTimer = window.setInterval(() => this.scheduleBgm(), 50);
  }
  private stopJingle() {
    this.iphone?.send({ op: 'stopJingle' });
    this.jingleUntil = 0;
    const s = this.jingleSrc;
    this.jingleSrc = null;
    if (s && this.ctx) {
      try {
        s.stop(this.ctx.currentTime + 0.05);
      } catch {
        /* もう止まっている */
      }
    }
  }
  /** 曲の頭（元の WAV の 0 の位置）：デコードした音で最初に音が出る所から、元の WAV の lead 分だけ戻す（MP3 の先頭の無音を飛ばす） */
  private headOf(buf: AudioBuffer, def: (typeof BGM)[BgmId]): number {
    const d = buf.getChannelData(0);
    const thr = 300 / 32768;
    let i = 0;
    while (i < d.length && Math.abs(d[i]) <= thr) i++;
    return Math.max(0, i / buf.sampleRate - def.lead / def.rate);
  }
  /** 読み込み終わった曲（勝利・敗北の曲はすぐ鳴らしたいので、ここから同期で取る） */
  private bgmReady = new Map<BgmId, AudioBuffer>();
  stopBgm() {
    this.iphone?.send({ op: 'stopMusic' });
    if (this.bgmTimer !== null) window.clearInterval(this.bgmTimer);
    this.bgmTimer = null;
    this.bgmTrack = null;
    this.bgmFile = null;
    // 音源の曲は少しずつ小さくして止める
    const src = this.bgmSrc;
    const g = this.bgmFileGain;
    if (src && g && this.ctx) {
      const t = this.ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + 0.4);
      try {
        src.stop(t + 0.45);
      } catch {
        /* もう止まっている */
      }
    }
    this.bgmSrc = null;
    this.bgmFileGain = null;
  }
  /** 曲の音源を読み込む（1曲につき1回。失敗したら null） */
  private loadBgm(id: BgmId): Promise<AudioBuffer | null> {
    let p = this.bgmBuffers.get(id);
    if (!p) {
      const ctx = this.ctx!;
      p = fetchAudioData(bgmUrl(id))
        // 古い Safari は Promise を返さないので、コールバックの形で呼ぶ
        .then((data) => new Promise<AudioBuffer>((res, rej) => void ctx.decodeAudioData(data, res, rej)))
        .then((b) => (this.bgmReady.set(id, b), b))
        .catch(() => null);
      this.bgmBuffers.set(id, p);
    }
    return p;
  }
  /** 戦闘で使う曲を先に読み込んでおく */
  preloadBgm(id: BgmId) {
    if (this.iphone) return this.iphone.send({ op: 'prepareMusic', song: BGM[id] });
    if (this.ctx) void this.loadBgm(id);
  }
  private async startFile(id: BgmId) {
    const buf = await this.loadBgm(id);
    if (this.bgmFile !== id || !this.ctx || !this.bgmBus) return; // 読み込み中に別の曲・停止になった
    if (!buf) {
      this.startSynth();
      return;
    }
    const ctx = this.ctx;
    const def = BGM[id];
    // 曲の頭から鳴らし（前奏）、ループの頭（start）〜長さ（samples）を繰り返す
    const head = this.headOf(buf, def);
    const loopStart = head + (def.start ?? 0) / def.rate;
    const loopEnd = Math.min(buf.duration, loopStart + def.samples / def.rate);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = loopStart;
    src.loopEnd = loopEnd;
    const g = ctx.createGain();
    // 合成BGMと同じくらいの大きさに（音源は小さめに録られている）
    const vol = def.vol ?? 1.5;
    // 勝利・敗北の曲が鳴っている間は、鳴り終わる少し前から始める
    const at = Math.max(ctx.currentTime, this.jingleUntil - 0.4);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.6);
    src.connect(g).connect(this.bgmBus);
    src.start(at, head);
    this.bgmSrc = src;
    this.bgmFileGain = g;
  }
  /**
   * 吟遊詩人風のBGM：リュートの分散和音（三角波の短い弾き）・笛の旋律（正弦波）・低音・枠太鼓。
   * タイトルはゆったりしたドリア調、戦闘は速めの短調の行進。
   */
  private scheduleBgm() {
    const ctx = this.ctx!;
    const battle = this.bgmTrack === 'battle';
    const bpm = battle ? 120 : 84;
    const stepDur = 60 / bpm / 4;
    // D ドリア：Dm - C - Dm - Am / 戦闘：Am - G - F - E
    const roots = battle ? [57, 55, 53, 52] : [50, 48, 50, 45];
    const minorOf = (r: number) => (battle ? (r === 57 ? 3 : r === 52 ? 4 : 4) : r === 48 ? 4 : 3);
    // 旋律（16分音符単位で、-1 は休符）。スケール度数
    const scale = battle ? [0, 2, 3, 5, 7, 8, 11, 12] : [0, 2, 3, 5, 7, 9, 10, 12];
    const melody = battle ? [7, -1, 6, 7, 5, -1, 4, -1, 3, -1, 4, 5, 4, -1, 2, -1] : [4, -1, -1, 5, 6, -1, 5, -1, 4, -1, 3, -1, 2, -1, -1, -1];
    const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    const tonic = battle ? 69 : 62;
    while (this.bgmNext < ctx.currentTime + 0.2) {
      const s = this.bgmStep;
      const bar = Math.floor(s / 16) % roots.length;
      const root = roots[bar];
      const when = this.bgmNext - ctx.currentTime;
      // 低音（1拍目と3拍目）
      if (s % 8 === 0) this.tone('triangle', midi(root - 12), midi(root - 12), stepDur * 3.5, 0.3, when, this.bgmBus!);
      // リュートの分散和音
      const chord = [0, 7, 12, minorOf(root) + 12, 7, 12, 19, 12];
      if (s % 2 === 0) this.tone('triangle', midi(root + chord[(s / 2) % 8]), midi(root + chord[(s / 2) % 8]) * 0.995, stepDur * 1.6, 0.09, when, this.bgmBus!);
      // 笛の旋律（2小節で1周、2周目は1オクターブ上げずに少し変える）
      const m = melody[s % 16];
      if (m >= 0 && (battle || Math.floor(s / 16) % 2 === 0)) {
        const deg = scale[(m + (Math.floor(s / 32) % 2 ? 1 : 0)) % scale.length];
        const f = midi(tonic + deg);
        this.tone('sine', f, f, stepDur * 1.8, 0.07, when, this.bgmBus!);
        this.tone('sine', f * 2, f * 2, stepDur * 1.2, 0.012, when, this.bgmBus!);
      }
      // 枠太鼓（戦闘のみ）
      if (battle && (s % 8 === 0 || s % 8 === 6)) {
        const t = ctx.currentTime + when;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 380;
        const g = ctx.createGain();
        g.gain.setValueAtTime(s % 8 === 0 ? 0.5 : 0.3, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        src.connect(f).connect(g).connect(this.bgmBus!);
        src.start(t);
        src.stop(t + 0.16);
      }
      this.bgmStep++;
      this.bgmNext += stepDur;
    }
  }
}

export const audio = new AudioEngine();
/** 自動テスト用：いま鳴っている音源の曲（無ければ null） */
export function currentBgmFile(): { id: BgmId | null; playing: boolean; loop: number[] | null } {
  const a = audio as unknown as { bgmFile: BgmId | null; bgmSrc: AudioBufferSourceNode | null };
  return { id: a.bgmFile, playing: !!a.bgmSrc, loop: a.bgmSrc ? [Math.round(a.bgmSrc.loopStart * 1000) / 1000, Math.round(a.bgmSrc.loopEnd * 1000) / 1000, Math.round((a.bgmSrc.buffer?.duration ?? 0) * 1000) / 1000] : null };
}
if (typeof window !== 'undefined') (window as unknown as { __bgm?: typeof currentBgmFile }).__bgm = currentBgmFile;
