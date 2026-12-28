import { sanitizeSave, type SaveData } from './collection';

export interface CloudLink {
  uid: string;
  stamp: string;
}
export class SaveError extends Error {}
export const conflict = '別の端末で保存が更新されました。自動保存を止めました。クラウドの内容を確認してください。';
export function verifyStamp(actual: string | null, expected: string | null) {
  if (actual !== expected) throw new SaveError(conflict);
}
export function encodeBackup(data: SaveData) {
  // 生年月と他プレイヤーの対戦ログは端末にだけ置く。認証情報・端末の保存番号も含めない。
  const { revision, cloud, mailResetPending, ...game } = data as SaveData & { revision?: number; cloud?: CloudLink; mailResetPending?: boolean };
  const payload = JSON.stringify({
    ...game,
    shop: game.shop && { ...game.shop, birth: undefined },
    pvp: game.pvp && { nickname: game.pvp.nickname, nameA: game.pvp.nameA, nameB: game.pvp.nameB, optOut: game.pvp.optOut },
  });
  if (new TextEncoder().encode(payload).length > 800000)
    throw new SaveError('セーブの容量が大きいため送れません。端末のデータを残してお問い合わせください。');
  return payload;
}
export function decodeBackup(payload: string,now=0): SaveData {
  try {
    const raw = JSON.parse(payload) as SaveData;
    if (
      raw.version !== 1 ||
      !raw.units?.length ||
      !raw.team?.length ||
      !Array.isArray(raw.gear) ||
      !Number.isSafeInteger(raw.gems) ||
      !Number.isSafeInteger(raw.coins) ||
      raw.gems < 0 ||
      raw.coins < 0 ||
      !Number.isSafeInteger(raw.totalPulls) ||
      !Number.isSafeInteger(raw.battlesWon) ||
      !raw.materials ||
      !raw.pity
    )
      throw Error();
    const data = sanitizeSave(raw,now);
    if (
      data.units.length+(data.artisans?.length??0) !== raw.units.length+(raw.artisans?.length??0) ||
      data.gear.length !== raw.gear.length ||
      data.gems !== raw.gems ||
      data.coins !== raw.coins ||
      (raw.shop?.paid ?? 0) !== (data.shop?.paid ?? 0) ||
      (raw.shop?.tx ?? []).some((t) => !data.shop?.tx?.includes(t))
    )
      throw Error();
    return data;
  } catch {
    throw new SaveError('このデータを読み込めません。アプリの更新を確認してください。');
  }
}
export function prepareTransfer(local: SaveData, remote: SaveData) {
  if (
    local.shop?.tx?.some((t) => !remote.shop?.tx?.includes(t)) ||
    (local.shop?.starter && !remote.shop?.starter) ||
    ((local.shop?.paid ?? 0) > 0 && !local.shop?.tx?.length)
  )
    throw new SaveError('この端末にクラウドで確認できない購入があります。上書きせずにサポートへお問い合わせください。');
  const next = { ...remote, shop: remote.shop && { ...remote.shop } };
  if (next.shop) next.shop.birth = local.shop?.birth;
  if (local.pvp?.optOut) next.pvp = { ...next.pvp, optOut: true };
  return next;
}
export function summary(data: SaveData) {
  return (
    'クリア ' +
    Object.keys(data.story?.stars ?? {}).length +
    '面　英雄 ' +
    data.units.length +
    '人　ダイヤ ' +
    data.gems.toLocaleString('ja-JP') +
    '個'
  );
}
