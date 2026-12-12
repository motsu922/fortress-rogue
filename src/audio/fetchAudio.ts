/**
 * 音源ファイルを読み込む。iPhone アプリ（Capacitor）は mp3 などのメディアを HTTP ではない応答で返すので、
 * fetch の status が 0（ok が false）になる。中身はちゃんと届いているので、0 も成功として扱う（DECISIONS 408）。
 */
export async function fetchAudioData(url: string, f: typeof fetch = fetch): Promise<ArrayBuffer> {
  const r = await f(url);
  if (!r.ok && r.status !== 0) throw new Error(String(r.status));
  const data = await r.arrayBuffer();
  if (data.byteLength === 0) throw new Error('empty');
  return data;
}
