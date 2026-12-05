"""
生成した曲（前奏・終わりのある1曲）から、途切れずに回るループを探して切り出す。

  python3 tools/audio/loop_bgm.py <入力.mp3> <出力.wav> [--min 60] [--max 150] [--tail 10]

1. 曲を細かく区切って、区切りごとの音の色（周波数の帯ごとの強さ）を出す。
2. 「a の前後数秒」と「b の前後数秒」の音の色が一番よく似ている a < b を探す（b - a は min〜max 秒、
   b は曲の終わり tail 秒より前）。b まで来たら a へ戻ると、同じ所に戻ったように聞こえる。
3. b の位置を波形でずらして a の波形と一番重なる所にし、b の直前を a の直前の音へ少しずつ混ぜる（つなぎ目のプツ音を消す）。
4. 曲の頭〜b（と、その後ろにループの頭の続き 0.5 秒）を書き出し、ループの頭 start（a）と長さ samples（b - a）、最初に音が出る位置 lead を表示する
   （src/data/bgm.ts の BgmDef にそのまま書く）。
"""
import argparse
import subprocess
import sys
import wave

import numpy as np

RATE = 44100


def decode(path: str) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).reshape(-1, 2).astype(np.float32) / 32768


def features(mono: np.ndarray, hop: int, n: int = 4096, bands: int = 48) -> np.ndarray:
    frames = (len(mono) - n) // hop
    win = np.hanning(n).astype(np.float32)
    freqs = np.fft.rfftfreq(n, 1 / RATE)
    edges = np.geomspace(60, 12000, bands + 1)
    idx = np.searchsorted(freqs, edges)
    out = np.zeros((frames, bands), np.float32)
    for i in range(frames):
        sp = np.abs(np.fft.rfft(mono[i * hop:i * hop + n] * win)) ** 2
        cs = np.concatenate([[0], np.cumsum(sp)])
        out[i] = np.log1p((cs[idx[1:]] - cs[idx[:-1]]) / np.maximum(1, idx[1:] - idx[:-1]) * 1e3)
    out -= out.mean(axis=1, keepdims=True)
    out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-6
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('dst')
    ap.add_argument('--min', type=float, default=60)
    ap.add_argument('--max', type=float, default=150)
    ap.add_argument('--tail', type=float, default=10, help='曲の終わりのこの秒数はループに入れない（締めの音・フェード）')
    ap.add_argument('--head', type=float, default=2, help='ループの頭はこの秒数より後')
    ap.add_argument('--ctx', type=float, default=6, help='似ているかを比べる前後の秒数')
    a = ap.parse_args()

    x = decode(a.src)
    mono = x.mean(axis=1)
    hop = 1024
    f = features(mono, hop)
    fps = RATE / hop
    n = len(f)
    S = f @ f.T
    L = int(a.ctx * fps)
    # 対角に沿った移動平均：score[a, b] = mean(S[a+k, b+k]) k ∈ [-L, L)
    best = (-1.0, 0, 0)
    lo, hi = int(a.min * fps), int(a.max * fps)
    end = n - int(a.tail * fps) - L
    # 音の大きさ（ループの両端で大きさがそろっているか）
    rms = np.sqrt(np.convolve(mono ** 2, np.ones(hop) / hop, 'same')[::hop][:n] + 1e-9)
    for d in range(lo, min(hi, n) + 1):
        diag = np.diagonal(S, d)  # diag[i] = S[i, i+d]
        if len(diag) < 2 * L + 1:
            continue
        cs = np.concatenate([[0], np.cumsum(diag)])
        i0 = max(L, int(a.head * fps))
        i1 = min(len(diag) - L, end - d)
        if i1 <= i0:
            continue
        ii = np.arange(i0, i1)
        sc = (cs[ii + L] - cs[ii - L]) / (2 * L)
        lv = np.abs(np.log(rms[ii] / rms[ii + d]))
        sc = sc - 0.15 * lv + 0.0004 * d / fps  # 少しだけ長いループを好む
        j = int(np.argmax(sc))
        if sc[j] > best[0]:
            best = (float(sc[j]), int(ii[j]), int(ii[j] + d))
    score, fa, fb = best
    sa, sb = fa * hop, fb * hop
    # 拍の位置を合わせる：前後4秒の「音の立ち上がり」の並びが一番重なるよう b を ±60ms ずらす
    def onset(c: int) -> np.ndarray:
        h = 128
        seg = mono[c - 4 * RATE:c + 4 * RATE]
        e = np.sqrt(np.convolve(seg ** 2, np.ones(h) / h, 'valid')[::h])
        return np.maximum(0, np.diff(np.log(e + 1e-4)))
    oa = onset(sa)
    bestc, bestd = -2.0, 0
    for dd in range(-int(0.06 * RATE), int(0.06 * RATE), 16):
        ob = onset(sb + dd)
        c = float(np.dot(oa, ob) / (np.linalg.norm(oa) * np.linalg.norm(ob) + 1e-9))
        if c > bestc:
            bestc, bestd = c, dd
    sb += bestd
    # b の直前を a の直前の音へ混ぜる（等パワー）
    C = int(0.08 * RATE)
    t = np.linspace(0, np.pi / 2, C, dtype=np.float32)[:, None]
    y = x[:sb].copy()
    y[sb - C:sb] = x[sb - C:sb] * np.cos(t) + x[sa - C:sa] * np.sin(t)
    # b の後ろに、ループの頭の続きを少し付けておく（MP3 にしたとき頭の位置が数サンプルずれても、ループの終わりが欠けないように）
    y = np.concatenate([y, x[sa:sa + RATE // 2]])
    pcm = (np.clip(y, -1, 1) * 32767).astype(np.int16)
    with wave.open(a.dst, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())
    lead = int(np.argmax(np.abs(pcm[:, 0].astype(np.int32)) > 300))
    print(f'score={score:.3f} beat={bestc:.3f} loop {sa / RATE:.2f}s → {sb / RATE:.2f}s ({(sb - sa) / RATE:.1f}s) of {len(x) / RATE:.1f}s')
    print(f'  start: {sa}, samples: {sb - sa}, rate: {RATE}, lead: {lead}')


if __name__ == '__main__':
    sys.exit(main())
